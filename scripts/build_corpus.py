"""Render fixtures/audio/corpus.json into synthetic Opus clips and manifest.json.

Runs inside the container started by scripts/build_corpus.sh (eSpeak NG and
ffmpeg from Debian bookworm). Text reaches eSpeak on stdin with a fixed argv;
nothing is shell-interpolated. Mixing is plain 16-bit PCM arithmetic so the
output is reproducible for a given eSpeak/ffmpeg version.
"""

import array
import hashlib
import json
import pathlib
import subprocess
import sys
import tempfile
import wave

RATE = 16000
GAP_MS = 600
ROOT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
AUDIO = ROOT / "fixtures" / "audio"
GENERATOR = "scripts/build_corpus.py"


def run(argv, stdin=None):
    return subprocess.run(argv, input=stdin, check=True, capture_output=True).stdout


def pkg_version(name):
    return run(["dpkg-query", "-W", "-f=${Version}", name]).decode()


def to_pcm(wav_in, tmp):
    out = tmp / "resampled.wav"
    run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav_in), "-ar", str(RATE), "-ac", "1", "-sample_fmt", "s16", str(out)])
    with wave.open(str(out)) as w:
        return array.array("h", w.readframes(w.getnframes()))


def speak(text, voice, tmp):
    raw = tmp / "espeak.wav"
    run(["espeak-ng", "-v", voice, "-s", "145", "--stdin", "-w", str(raw)], stdin=text.encode("utf-8"))
    return to_pcm(raw, tmp)


def silence(ms):
    return array.array("h", bytes(2 * RATE * ms // 1000))


def mix(a, b, offset):
    n = max(len(a), offset + len(b))
    out = array.array("h", bytes(2 * n))
    for i, v in enumerate(a):
        out[i] = v
    for i, v in enumerate(b):
        out[offset + i] = max(-32768, min(32767, out[offset + i] + v))
    return out


def noise(kind, amplitude, seed, samples, tmp):
    out = tmp / "noise.wav"
    src = f"anoisesrc=color={kind}:amplitude={amplitude}:seed={seed}:sample_rate={RATE}:nb_samples=1024"
    run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", src, "-t", f"{samples / RATE:.4f}", "-ac", "1", "-sample_fmt", "s16", str(out)])
    with wave.open(str(out)) as w:
        return array.array("h", w.readframes(w.getnframes()))[:samples]


def render(item, clean, tmp):
    gen = item.get("generate", {"type": "speech"})
    if gen["type"] == "silence":
        return silence(gen["seconds"] * 1000)
    if gen["type"] == "noise":
        base = clean[gen["source"]]
        return mix(base, noise(gen["noise"], gen["amplitude"], gen["seed"], len(base), tmp), 0)
    parts = [speak(s["text"], s["voice"], tmp) for s in item["segments"]]
    if gen["type"] == "overlap":
        return mix(parts[0], parts[1], RATE * gen["offsetMs"] // 1000)
    pcm = array.array("h")
    for i, p in enumerate(parts):
        if i:
            pcm.extend(silence(GAP_MS))
        pcm.extend(p)
    return pcm


def encode(pcm, dest, tmp):
    wav = tmp / "final.wav"
    with wave.open(str(wav), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(pcm.tobytes())
    run(["ffmpeg", "-y", "-loglevel", "error", "-fflags", "+bitexact", "-i", str(wav), "-map_metadata", "-1",
         "-c:a", "libopus", "-b:a", "24k", "-flags:a", "+bitexact", "-fflags", "+bitexact", str(dest)])


def provenance(item, versions):
    if item.get("generate", {}).get("type") == "silence":
        kind = "generated_signal"
    elif item.get("generate", {}).get("type") == "noise":
        kind = "synthetic_tts_with_generated_noise"
    else:
        kind = "synthetic_tts"
    return {
        "kind": kind,
        "humanVoice": False,
        "consent": "not applicable: synthetic speech, no person recorded",
        "engine": f"espeak-ng {versions['espeak-ng']}",
        "ffmpeg": versions["ffmpeg"],
        "voices": sorted({s["voice"] for s in item["segments"]}),
        "generator": GENERATOR,
        "generate": item.get("generate", {"type": "speech", "gapMs": GAP_MS}),
    }


def main():
    corpus = json.loads((AUDIO / "corpus.json").read_text(encoding="utf-8"))
    versions = {p: pkg_version(p) for p in ("espeak-ng", "ffmpeg")}
    clips = AUDIO / "clips"
    clips.mkdir(exist_ok=True)
    clean, entries = {}, []
    with tempfile.TemporaryDirectory() as t:
        tmp = pathlib.Path(t)
        for item in corpus["items"]:
            pcm = render(item, clean, tmp)
            clean[item["id"]] = pcm
            dest = clips / f"{item['id']}.ogg"
            encode(pcm, dest, tmp)
            data = dest.read_bytes()
            entries.append({
                "id": item["id"],
                "file": f"clips/{dest.name}",
                "mime": "audio/ogg; codecs=opus",
                "sha256": hashlib.sha256(data).hexdigest(),
                "bytes": len(data),
                "durationMs": len(pcm) * 1000 // RATE,
                "group": item["group"],
                "purpose": item["purpose"],
                "locale": item["locale"],
                "synthetic": True,
                "provenance": provenance(item, versions),
                "script": item["segments"],
                "expectedTranscript": " ".join(s["text"] for s in item["segments"]),
                "expected": item["expected"],
                "tags": item["tags"],
                "limitations": item["limitations"],
                "review": {"fluentReview": "pending", "reviewer": None, "reviewedAt": None},
            })
    manifest = {
        "version": corpus["version"],
        "note": corpus["note"],
        "sessionLocalDate": corpus["sessionLocalDate"],
        "timezone": corpus["timezone"],
        "items": entries,
    }
    (AUDIO / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"rendered {len(entries)} clips")


if __name__ == "__main__":
    main()
