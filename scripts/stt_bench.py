#!/usr/bin/env python3
"""Speech model benchmark for #32: faster-whisper candidates on the Malayalam, Hindi and English fixtures.

Measurement only. Each model runs in its own child process (so peak RSS is per model) on CPU int8 with
the decoding parameters read from backend/app/providers/whisper.py, plus one extra run with
temperature=0. CER/WER, script and clip list come from scripts/indic_journey.py and the fixture
manifest. Optional human recordings: bench/human/<locale>-<id>.(wav|ogg|m4a|webm) with a sidecar
<locale>-<id>.txt holding the reference text (locale is ml, hi or en, optionally with -IN).
--human-dir reads another folder instead (for example the main checkout's bench/human/).

Needs faster-whisper 1.2.1 (same as backend/requirements.txt) in the running interpreter.
Usage: python scripts/stt_bench.py --models-dir <dir> [--human-dir bench/human] [--only <regex>] [--repeats 3]
Writes results/stt-bench/<UTC>/{results.json,summary.md}.
"""

from __future__ import annotations

import argparse
import ast
import datetime as dt
import json
import os
import platform
import re
import resource
import statistics
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from indic_journey import err_rates, script_of  # noqa: E402

FIX = ROOT / "fixtures" / "audio"
HUMAN = ROOT / "bench" / "human"
WHISPER_PY = ROOT / "backend" / "app" / "providers" / "whisper.py"
LANG = {"en-IN": "en", "ml-IN": "ml", "hi-IN": "hi"}
SEED = 32
AUDIO_EXT = (".wav", ".ogg", ".m4a", ".webm")

# Candidate list (config in one place). "langs" limits a language-tuned model to its clips plus English.
MODELS = [
    {"label": "base", "repo": "Systran/faster-whisper-base", "revision": "ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66",
     "license": "MIT", "dir": "Systran__faster-whisper-base", "langs": None, "converted": False},
    {"label": "small", "repo": "Systran/faster-whisper-small", "revision": "536b0662742c02347bc0e980a01041f333bce120",
     "license": "MIT", "dir": "Systran__faster-whisper-small", "langs": None, "converted": False},
    {"label": "medium", "repo": "Systran/faster-whisper-medium", "revision": "08e178d48790749d25932bbc082711ddcfdfbc4f",
     "license": "MIT", "dir": "Systran__faster-whisper-medium", "langs": None, "converted": False},
    {"label": "ml-vrclc-small", "repo": "vrclc/Whisper-small-Malayalam", "revision": "1cbdfda14b7f2f237fc5044f63a49754aa1c1374",
     "license": "Apache-2.0", "dir": "vrclc__Whisper-small-Malayalam__ct2", "langs": ["ml-IN"], "converted": True},
    {"label": "ml-arjunshaji-small-v6", "repo": "arjunshajitech/whisper-small-malayalam-v6", "revision": "0afa018c20975941593b596eb732861e63cf45d6",
     "license": "Apache-2.0", "dir": "arjunshajitech__whisper-small-malayalam-v6__ct2", "langs": ["ml-IN"], "converted": True},
    {"label": "hi-vasista22-small", "repo": "vasista22/whisper-hindi-small", "revision": "fb4a24afc20c42906deed31c3689e4be31da41fe",
     "license": "Apache-2.0", "dir": "vasista22__whisper-hindi-small__ct2", "langs": ["hi-IN"], "converted": True},
    {"label": "hi-artpark-vaani-small", "repo": "ARTPARK-IISc/whisper-small-vaani-hindi", "revision": "180a5e6775eab19b9c195d44f5486e0c1c73d0ac",
     "license": "Apache-2.0", "dir": "ARTPARK-IISc__whisper-small-vaani-hindi__ct2", "langs": ["hi-IN"], "converted": True},
    # What main ships since #63/#64 for ml-IN/hi-IN hints (backend/Dockerfile pins). onnx-asr 0.12.0, not faster-whisper.
    {"label": "indicconformer-ml", "repo": "OpenVoiceOS/ai4bharat-indicconformer-ml-onnx", "revision": "e3c79c0a33835432119fd27bf7d53a40138a6401",
     "license": "MIT (model card)", "dir": "indicconformer-ml", "langs": ["ml-IN"], "converted": False, "noEnglish": True},
    {"label": "indicconformer-hi", "repo": "OpenVoiceOS/ai4bharat-indicconformer-hi-onnx", "revision": "8960b8611af5b8c375d442d52907360176410c8b",
     "license": "MIT (model card)", "dir": "indicconformer-hi", "langs": ["hi-IN"], "converted": False, "noEnglish": True},
]
INDIC_CHUNK_S = 20


def production_params() -> tuple[dict, dict]:
    """Literal keyword arguments of WhisperModel(...) and model.transcribe(...) in the production provider."""
    tree = ast.parse(WHISPER_PY.read_text())
    load, dec = {}, {}
    for node in ast.walk(tree):
        if not isinstance(node, ast.Call):
            continue
        name = node.func.attr if isinstance(node.func, ast.Attribute) else getattr(node.func, "id", None)
        tgt = load if name == "WhisperModel" else dec if name == "transcribe" and isinstance(node.func, ast.Attribute) else None
        if tgt is None:
            continue
        for kw in node.keywords:
            try:
                tgt[kw.arg] = ast.literal_eval(kw.value)
            except ValueError:
                pass
    for k in ("local_files_only", "device", "compute_type"):
        load.pop(k, None)
    return load, dec


def group_of(item_id: str, locale: str) -> str:
    if "codemix" in item_id:
        return "codemix"
    return {"ml-IN": "ml", "hi-IN": "hi", "en-IN": "en"}[locale]


def fixture_clips() -> list[dict]:
    man = json.loads((FIX / "manifest.json").read_text())
    out = []
    for it in man["items"]:
        if it["id"].startswith("edge-"):
            continue
        out.append({"id": it["id"], "path": str(FIX / it["file"]), "locale": it["locale"], "ref": it["expectedTranscript"],
                    "group": group_of(it["id"], it["locale"]), "voice": "mms" if ".mms" in it["id"] else "espeak",
                    "durationMs": it["durationMs"], "source": "fixture"})
    return out


def human_clips(d: Path) -> list[dict]:
    if not d.is_dir():
        return []
    out = []
    for p in sorted(d.iterdir()):
        m = re.fullmatch(r"(ml|hi|en)(?:-IN)?-(.+)", p.stem)
        if p.suffix.lower() not in AUDIO_EXT or not m or not p.with_suffix(".txt").is_file():
            continue
        loc = m.group(1) + "-IN"
        out.append({"id": p.stem, "path": str(p), "locale": loc, "ref": p.with_suffix(".txt").read_text(encoding="utf-8").strip(),
                    "group": group_of(p.stem, loc), "voice": "human", "durationMs": None, "source": "human"})
    return out


def dir_size(d: Path) -> int:
    return sum(f.stat().st_size for f in d.rglob("*") if f.is_file() and ".cache" not in f.parts)


def rss_mib() -> float:
    return round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024, 1)


def worker(model_dir: str, clips_path: str, repeats: int) -> None:
    os.environ["ORT_DISABLE_TELEMETRY"] = "1"
    from faster_whisper import WhisperModel, decode_audio

    load_kw, dec = production_params()
    clips = json.loads(Path(clips_path).read_text())
    rss0 = rss_mib()
    t = time.perf_counter()
    indic = (Path(model_dir) / "model.int8.onnx").is_file()
    if indic:
        # Same call and 20 s chunking as backend/app/providers/indic.py (CTC, no sampling, no language arg).
        import onnx_asr

        asr = onnx_asr.load_model("nemo-conformer-ctc", model_dir, quantization="int8")
        load_kw, dec = {"model": "nemo-conformer-ctc", "quantization": "int8"}, {"chunkSeconds": INDIC_CHUNK_S}

        def run(audio, lang, **kw):
            parts = [asr.recognize(audio[i:i + INDIC_CHUNK_S * 16000], sample_rate=16000) for i in range(0, len(audio), INDIC_CHUNK_S * 16000)]
            return " ".join(p for p in parts if p.strip())
    else:
        model = WhisperModel(model_dir, device="cpu", compute_type="int8", local_files_only=True, **load_kw)

        def run(audio, lang, **kw):
            segs, _ = model.transcribe(audio, language=lang, **kw)
            return "".join(s.text for s in segs).strip()
    load_s = round(time.perf_counter() - t, 2)
    rss_load = rss_mib()
    t0 = dict(dec) if indic else {**dec, "temperature": 0.0, "condition_on_previous_text": False}
    configs = {"production": (dict(dec), repeats), "temp0": (t0, 1)}
    rows = []
    for c in clips:
        audio = decode_audio(c["path"], sampling_rate=16000)
        dur = len(audio) / 16000
        r = {"id": c["id"], "audioSeconds": round(dur, 3), "runs": {}}
        for name, (kw, n) in configs.items():
            runs = []
            for _ in range(n):
                t = time.perf_counter()
                text = run(audio, LANG[c["locale"]], **kw)
                sec = time.perf_counter() - t
                runs.append({"text": text, "seconds": round(sec, 3), "rtf": round(sec / dur, 3) if dur else None})
            r["runs"][name] = runs
        rows.append(r)
        print(f"  {c['id']}: {r['runs']['production'][0]['seconds']}s {r['runs']['production'][0]['text'][:70]!r}", file=sys.stderr, flush=True)
    print(json.dumps({"loadSeconds": load_s, "rssBeforeLoadMiB": rss0, "rssAfterLoadMiB": rss_load, "peakRssMiB": rss_mib(),
                      "loadParams": load_kw, "decodeParams": {k: v for k, v in configs["production"][0].items()},
                      "temp0Params": configs["temp0"][0], "clips": rows}))


def score(clip: dict, runs: list[dict]) -> dict:
    want = script_of(clip["ref"])
    cers, wers, ok = [], [], 0
    for x in runs:
        c, w = err_rates(clip["ref"], x["text"])
        cers.append(c)
        wers.append(w)
        ok += script_of(x["text"]) == want
    secs = [x["seconds"] for x in runs]
    return {"cer": cers[0], "wer": wers[0], "cerMean": round(statistics.mean(cers), 4) if cers[0] is not None else None,
            "script": script_of(runs[0]["text"]), "wantScript": want, "scriptOk": ok, "n": len(runs),
            "distinct": len({x["text"] for x in runs}), "medianS": round(statistics.median(secs), 3), "maxS": max(secs),
            "rtfMedian": round(statistics.median([x["rtf"] for x in runs if x["rtf"] is not None] or [0]), 3)}


def hardware() -> dict:
    cpu = next((l.split(":", 1)[1].strip() for l in Path("/proc/cpuinfo").read_text().splitlines() if l.startswith("model name")), platform.processor())
    mem = next((int(l.split()[1]) for l in Path("/proc/meminfo").read_text().splitlines() if l.startswith("MemTotal")), 0)
    os_name = next((l.split("=", 1)[1].strip('"') for l in Path("/etc/os-release").read_text().splitlines() if l.startswith("PRETTY_NAME")), None)
    import ctranslate2
    import faster_whisper
    return {"cpu": cpu, "logicalCores": os.cpu_count(), "ramGiB": round(mem / 1024 / 1024, 1), "os": os_name,
            "kernel": platform.release(), "python": platform.python_version(), "fasterWhisper": faster_whisper.__version__,
            "ctranslate2": ctranslate2.__version__, "gpu": "none used (device=cpu)"}


def agg(rows: list[dict]) -> dict:
    p = [r["production"] for r in rows if r["production"]["cer"] is not None]
    if not p:
        return {}
    return {"clips": len(p), "cer": round(statistics.mean(x["cer"] for x in p), 3), "wer": round(statistics.mean(x["wer"] for x in p), 3),
            "cerTemp0": round(statistics.mean(r["temp0"]["cer"] for r in rows if r["temp0"]["cer"] is not None), 3),
            "scriptOkPct": round(100 * sum(x["scriptOk"] for x in p) / sum(x["n"] for x in p)),
            "medianS": round(statistics.median(x["medianS"] for x in p), 2), "maxS": max(x["maxS"] for x in p),
            "rtf": round(statistics.median(x["rtfMedian"] for x in p), 2),
            "varying": sum(x["distinct"] > 1 for x in p)}


def summary(meta: dict) -> str:
    L = [f"# STT model benchmark `{meta['stamp']}`", "",
         "Synthetic voices (eSpeak NG, Meta MMS-TTS) are weak evidence. Human recordings, if any, are in their own table.", "",
         f"Hardware: {meta['hardware']['cpu']}, {meta['hardware']['logicalCores']} logical cores, {meta['hardware']['ramGiB']} GiB RAM, "
         f"{meta['hardware']['os']} (kernel {meta['hardware']['kernel']}). faster-whisper {meta['hardware']['fasterWhisper']}, "
         f"ctranslate2 {meta['hardware']['ctranslate2']}. Seed {SEED} (no sampling is seeded by the library; see notes).", "",
         f"Production load params: `{meta['loadParams']}`. Production decode params: `{meta['decodeParams']}`. "
         f"Extra run: `{meta['temp0Params']}` (1 repeat). Production run: {meta['repeats']} repeats.", "",
         "## Models", "", "| Model | Repo | Revision | License | Disk MiB | Load s | Peak RSS MiB |", "| --- | --- | --- | --- | --- | --- | --- |"]
    for m in meta["models"]:
        L.append(f"| {m['label']} | [{m['repo']}](https://huggingface.co/{m['repo']}) | `{(m['revision'] or '')[:12]}` | {m['license']} | "
                 f"{m.get('diskMiB')} | {m.get('loadSeconds')} | {m.get('peakRssMiB')} |")
    for src in ("fixture", "human"):
        for g in ("ml", "hi", "codemix", "en"):
            for voice in (["espeak", "mms"] if src == "fixture" else ["human"]):
                block = [(m, agg([r for r in m.get("rows", []) if r["group"] == g and r["voice"] == voice])) for m in meta["models"]]
                block = [(m, a) for m, a in block if a]
                if not block:
                    continue
                L += ["", f"## {src} / {g} / {voice}", "",
                      "| Model | Clips | CER | WER | CER temp=0 | Script ok % | Median s | Max s | RTF | Varying clips |",
                      "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |"]
                L += [f"| {m['label']} | {a['clips']} | {a['cer']} | {a['wer']} | {a['cerTemp0']} | {a['scriptOkPct']} | {a['medianS']} | "
                      f"{a['maxS']} | {a['rtf']} | {a['varying']} |" for m, a in block]
    L += ["", "## Per clip (first production run)", "", "| Model | Clip | CER | Script | Median s | Transcript |", "| --- | --- | --- | --- | --- | --- |"]
    for m in meta["models"]:
        for r in m.get("rows", []):
            t = r["texts"]["production"][0].replace("|", "/")[:90]
            L.append(f"| {m['label']} | {r['id']} | {r['production']['cer']} | {r['production']['script']} | {r['production']['medianS']} | {t} |")
    return "\n".join(L) + "\n"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--models-dir", required=True)
    ap.add_argument("--only", default=None, help="regex on model label")
    ap.add_argument("--repeats", type=int, default=3)
    ap.add_argument("--human-dir", default=str(HUMAN), help="folder of <locale>-<id>.(wav|ogg|m4a|webm) + .txt")
    ap.add_argument("--worker", nargs=2, metavar=("MODEL_DIR", "CLIPS_JSON"))
    a = ap.parse_args()
    if a.worker:
        worker(a.worker[0], a.worker[1], a.repeats)
        return
    stamp = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out = ROOT / "results" / "stt-bench" / stamp
    out.mkdir(parents=True, exist_ok=True)
    clips = fixture_clips() + human_clips(Path(a.human_dir))
    load_kw, dec = production_params()
    meta = {"stamp": stamp, "seed": SEED, "repeats": a.repeats, "hardware": hardware(), "loadParams": load_kw, "decodeParams": dec,
            "temp0Params": {**dec, "temperature": 0.0, "condition_on_previous_text": False}, "humanDir": "/".join(Path(a.human_dir).parts[-2:]),"humanClips": sum(c["source"] == "human" for c in clips),
            "models": []}
    for m in MODELS:
        if a.only and not re.search(a.only, m["label"]):
            continue
        d = Path(a.models_dir) / m["dir"]
        entry = dict(m)
        meta["models"].append(entry)
        if not (d / "model.bin").is_file() and not (d / "model.int8.onnx").is_file():
            entry["error"] = f"missing {d}"
            print(f"skip {m['label']}: {entry['error']}", flush=True)
            continue
        en = not m.get("noEnglish")
        sel = [c for c in clips if m["langs"] is None or c["locale"] in m["langs"] or (en and c["locale"] == "en-IN")]
        cp = out / f".clips-{m['label']}.json"
        cp.write_text(json.dumps(sel, ensure_ascii=False))
        print(f"== {m['label']} ({len(sel)} clips)", flush=True)
        p = subprocess.run([sys.executable, __file__, "--models-dir", a.models_dir, "--repeats", str(a.repeats), "--worker", str(d), str(cp)],
                           capture_output=True, text=True)
        cp.unlink()
        sys.stderr.write(p.stderr[-4000:])
        if p.returncode != 0:
            entry["error"] = p.stderr[-2000:]
            continue
        res = json.loads(p.stdout.strip().splitlines()[-1])
        entry.update({k: res[k] for k in ("loadSeconds", "rssBeforeLoadMiB", "rssAfterLoadMiB", "peakRssMiB")})
        entry["diskMiB"] = round(dir_size(d) / 2**20, 1)
        by = {c["id"]: c for c in sel}
        entry["rows"] = []
        for r in res["clips"]:
            c = by[r["id"]]
            entry["rows"].append({"id": c["id"], "group": c["group"], "voice": c["voice"], "locale": c["locale"], "source": c["source"],
                                  "ref": c["ref"], "audioSeconds": r["audioSeconds"],
                                  "production": score(c, r["runs"]["production"]), "temp0": score(c, r["runs"]["temp0"]),
                                  "texts": {k: [x["text"] for x in v] for k, v in r["runs"].items()},
                                  "seconds": {k: [x["seconds"] for x in v] for k, v in r["runs"].items()}})
        (out / "results.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1))
        (out / "summary.md").write_text(summary(meta))
    (out / "results.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1))
    (out / "summary.md").write_text(summary(meta))
    print(out)


if __name__ == "__main__":
    main()
