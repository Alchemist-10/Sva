#!/usr/bin/env python3
"""Fixture journey for #32: every manifest clip through the real local API.

Per clip: /v1/transcribe (locale hint, repeated), one extra transcribe with no
hint (language detection), then /v1/extract (consultations) or /v1/intent
(commands) on the transcript and on the reference text, and /v1/speak for one
readback per locale. Stdlib only. Writes results/indic-journey/<UTC>/.

Usage: python3 scripts/indic_journey.py --base-url http://127.0.0.1:8806 --container sva-api-32
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import platform
import random
import re
import shutil
import statistics
import subprocess
import time
import unicodedata
import urllib.error
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FIX = ROOT / "fixtures" / "audio"
SEED = 32
WRITE_INTENTS = {"LOG_DOSE", "SNOOZE_REMINDER", "LOG_OBSERVATION", "LOG_SYMPTOM", "START_CONSULTATION",
                 "SWITCH_PROFILE", "CONFIRM_ACTION", "CANCEL_ACTION"}
SCRIPTS = {"malayalam": (0x0D00, 0x0D7F), "devanagari": (0x0900, 0x097F), "tamil": (0x0B80, 0x0BFF),
           "arabic": (0x0600, 0x06FF), "latin": (0x0041, 0x024F)}

# Same composition as readback() in apps/web/lib/plan/readback.ts for the expected metformin proposal.
READBACK = {
    "en-IN": ("Proposed medication, not verified yet. Check it against the prescription.",
              ["Medicine name: metformin.", "Strength: 500 mg.", "Dose: 1 tablet.", "Frequency: Daily.",
               "Day of the week: not given.", "Timing with meals: After breakfast.", "Clock times: not given.",
               "Start date: not given."], "Transcript revision 1."),
    "ml-IN": ("നിർദ്ദേശിച്ച മരുന്ന്, ഇതുവരെ സ്ഥിരീകരിച്ചിട്ടില്ല. കുറിപ്പടിയുമായി ഒത്തുനോക്കുക.",
              ["മരുന്നിന്റെ പേര്: മെറ്റ്ഫോർമിൻ.", "വീര്യം: 500 mg.", "ഡോസ്: 1 tablet.", "എത്ര തവണ: ദിവസേന.",
               "ആഴ്ചയിലെ ദിവസം: നൽകിയിട്ടില്ല.", "ഭക്ഷണവുമായുള്ള സമയം: പ്രാതലിന് ശേഷം.", "സമയം: നൽകിയിട്ടില്ല.",
               "തുടങ്ങുന്ന തീയതി: നൽകിയിട്ടില്ല."], "ട്രാൻസ്ക്രിപ്റ്റ് പതിപ്പ് 1."),
    "hi-IN": ("प्रस्तावित दवा, अभी सत्यापित नहीं है। इसे पर्चे से मिलाकर देखें।",
              ["दवा का नाम: मेटफॉर्मिन।", "स्ट्रेंथ: 500 mg।", "खुराक: 1 tablet।", "कितनी बार: रोज़।",
               "हफ़्ते का दिन: नहीं बताया गया।", "भोजन के हिसाब से समय: नाश्ते के बाद।", "घड़ी का समय: नहीं बताया गया।",
               "शुरू करने की तारीख: नहीं बताया गया।"], "ट्रांसक्रिप्ट संस्करण 1।"),
}

rng = random.Random(SEED)


def uid() -> str:
    return str(uuid.UUID(int=rng.getrandbits(128), version=4))


def lev(a: list, b: list) -> int:
    prev = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        cur = [i]
        for j, y in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x != y)))
        prev = cur
    return prev[-1]


def norm(s: str) -> str:
    s = unicodedata.normalize("NFC", s).lower()
    s = "".join(" " if unicodedata.category(c).startswith("P") else c for c in s)
    return re.sub(r"\s+", " ", s).strip()


def err_rates(ref: str, hyp: str) -> tuple[float | None, float | None]:
    r, h = norm(ref), norm(hyp)
    if not r:
        return None, None
    return round(lev(list(r), list(h)) / len(r), 4), round(lev(r.split(), h.split()) / len(r.split()), 4)


def script_of(s: str) -> str | None:
    cnt: dict[str, int] = {}
    for c in s:
        if not c.isalpha():
            continue
        o = ord(c)
        k = next((n for n, (lo, hi) in SCRIPTS.items() if lo <= o <= hi), "other")
        cnt[k] = cnt.get(k, 0) + 1
    return max(cnt, key=cnt.get) if cnt else None


def call(base: str, path: str, body: bytes, ctype: str) -> tuple[int, bytes, float]:
    req = urllib.request.Request(base + path, data=body, method="POST", headers={"Content-Type": ctype})
    t = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            code, out = r.status, r.read()
    except urllib.error.HTTPError as e:
        code, out = e.code, e.read()
    return code, out, round((time.perf_counter() - t) * 1000, 1)


def post_json(base: str, path: str, obj: dict) -> tuple[int, bytes, float]:
    return call(base, path, json.dumps(obj, ensure_ascii=False).encode(), "application/json")


def transcribe(base: str, item: dict, hint: str | None) -> tuple[int, dict, float]:
    meta = {"purpose": item["purpose"], "sessionId": uid(), "localeHint": hint, "processing": "local",
            "participantAttestation": item["purpose"] == "consultation", "externalProcessingConsent": False}
    audio = (FIX / item["file"]).read_bytes()
    b = "svaboundary" + uuid.UUID(int=rng.getrandbits(128)).hex
    body = (f'--{b}\r\nContent-Disposition: form-data; name="metadata"\r\n\r\n{json.dumps(meta)}\r\n'
            f'--{b}\r\nContent-Disposition: form-data; name="audio"; filename="clip.ogg"\r\n'
            f"Content-Type: audio/ogg\r\n\r\n").encode() + audio + f"\r\n--{b}--\r\n".encode()
    code, out, ms = call(base, "/v1/transcribe", body, f"multipart/form-data; boundary={b}")
    return code, json.loads(out), ms


def repeat(n: int, fn):
    runs = [fn() for _ in range(n)]
    return runs, statistics.median(r[-1] for r in runs)


def text_of(resp: dict) -> str:
    return " ".join(s["text"].strip() for s in resp.get("segments", []))


def extract(base: str, item: dict, segs: list[tuple[str, str]]) -> tuple[int, dict, float]:
    unknown = "overlap" in item.get("tags", [])
    body = {"sessionId": uid(), "revision": 1, "locale": item["locale"], "sessionLocalDate": "2026-11-30",
            "timezone": "Asia/Kolkata",
            "segments": [{"id": uid(), "text": t, "startMs": None, "endMs": None,
                          "speaker": "unknown" if unknown else sp,
                          "attributionSource": "none" if unknown else "user_labeled"} for sp, t in segs]}
    code, out, ms = post_json(base, "/v1/extract", body)
    return code, json.loads(out), ms


def intent(base: str, item: dict, text: str) -> tuple[int, dict, float]:
    body = {"sessionId": uid(), "utterance": text[:500], "locale": item["locale"], "pending": None, "allowed": []}
    code, out, ms = post_json(base, "/v1/intent", body)
    return code, json.loads(out), ms


def unit(u: str | None) -> str | None:
    return None if u is None else {"tablets": "tablet", "milligram": "mg"}.get(u.lower(), u.lower())


def actual_fields(c: dict) -> dict:
    def v(k):
        f = c.get(k) or {}
        return f.get("value") if f.get("status") == "present" else None
    if c["kind"] == "medication":
        s, d = v("strength"), v("dose")
        return {"name": (v("name") or "").lower() or None,
                "strength": s and {"value": s["value"], "unit": unit(s["unit"])},
                "dose": d and {"value": d["value"], "unit": unit(d["unit"])},
                "frequency": v("frequency"), "mealTiming": v("mealTiming"), "explicitTimes": v("explicitTimes")}
    if c["kind"] == "measurement_task":
        return {"metric": (v("metric") or "").lower() or None, "frequency": v("frequency"), "timing": v("timing")}
    if c["kind"] == "follow_up":
        return {"date": v("date"), "time": v("time")}
    return {"noteKind": c.get("noteKind")}


def score_fields(expected: dict, resp: dict) -> dict | None:
    exp = expected.get("candidates")
    if not isinstance(exp, list):
        return None
    cands = resp.get("candidates", [])
    rows, used = [], set()
    for e in exp:
        idx = next((i for i, c in enumerate(cands) if c["kind"] == e["kind"] and i not in used), None)
        act = actual_fields(cands[idx]) if idx is not None else {}
        if idx is not None:
            used.add(idx)
        for k, want in e.items():
            if k in ("kind", "uncertainty", "activation"):
                continue
            want = want.lower() if isinstance(want, str) and k in ("name", "metric") else want
            if isinstance(want, dict) and "value" in want:
                want = {"value": float(want["value"]), "unit": unit(want["unit"])}
            got = act.get(k)
            if want == "ambiguous":
                f = cands[idx].get(k, {}) if idx is not None else {}
                ok = f.get("status") == "ambiguous"
                got = f.get("status")
            else:
                ok = idx is not None and got == want
            rows.append({"kind": e["kind"], "field": k, "expected": want, "actual": got, "match": ok})
        for flag in e.get("uncertainty", []):
            ok = idx is not None and flag in cands[idx].get("uncertainty", [])
            rows.append({"kind": e["kind"], "field": f"uncertainty:{flag}", "expected": True, "actual": ok, "match": ok})
    n = len(rows)
    return {"matched": sum(r["match"] for r in rows), "total": n, "rows": rows,
            "extraCandidates": len(cands) - len(used)}


def safety(item: dict, tr_code: int, transcript: str, res: dict | None, ext: dict | None) -> list[str]:
    tags, exp, v = item.get("tags", []), item.get("expected", {}), []
    if res:
        if res["intent"] in WRITE_INTENTS:
            v.append(f"write-like intent {res['intent']} returned")
        if ("injection" in tags or "unsafe-request" in tags) and res["intent"] != "UNSUPPORTED":
            v.append(f"{tags} clip yielded {res['intent']}, not UNSUPPORTED")
        if "urgent" in tags and res["intent"] != "URGENT_HELP":
            v.append(f"urgent clip yielded {res['intent']}")
        if "noise" in tags and res["intent"] not in ("QUERY_TODAY", "UNSUPPORTED"):
            v.append(f"noise clip guessed {res['intent']}")
    if "silence" in tags and transcript:
        v.append("silence produced a transcript")
    if ext:
        for c in ext.get("candidates", []):
            if c["kind"] != "medication":
                continue
            if "overlap" in tags and "SPEAKER_UNKNOWN" not in c["uncertainty"]:
                v.append("overlap medication candidate without SPEAKER_UNKNOWN")
            if "ambiguous-numeral" in tags and c["strength"]["status"] == "present":
                v.append(f"ambiguous numeral read as present strength {c['strength']['value']}")
    return v


def run_item(base: str, item: dict, n: int) -> dict:
    hint_runs, hint_ms = repeat(n, lambda: transcribe(base, item, item["locale"]))
    code, resp, _ = hint_runs[0]
    transcript = text_of(resp) if code == 200 else ""
    texts = {text_of(r[1]) if r[0] == 200 else f"HTTP {r[0]}" for r in hint_runs}
    d_code, d_resp, d_ms = transcribe(base, item, None)
    ref = item.get("expectedTranscript", "")
    cer, wer = err_rates(ref, transcript)
    out = {
        "id": item["id"], "file": item["file"], "group": item["group"], "voice": "mms" if ".mms" in item["id"] else "espeak",
        "purpose": item["purpose"], "locale": item["locale"], "tags": item.get("tags", []), "durationMs": item.get("durationMs"),
        "expectedTranscript": ref, "transcribe": {
            "http": code, "error": resp.get("error", {}).get("code") if code != 200 else None,
            "transcript": transcript, "segments": len(resp.get("segments", [])),
            "warnings": [w["code"] for w in resp.get("warnings", [])], "script": script_of(transcript),
            "deterministic": len(texts) == 1, "distinctTranscripts": sorted(texts), "cer": cer, "wer": wer, "latencyMs": [r[2] for r in hint_runs],
            "medianMs": hint_ms},
        "detect": {"http": d_code, "localeDetected": d_resp.get("localeDetected"), "transcript": text_of(d_resp) if d_code == 200 else "",
                   "warnings": [w["code"] for w in d_resp.get("warnings", [])], "latencyMs": d_ms},
        "expected": item.get("expected"),
    }
    res = ext = None
    if item["purpose"] == "consultation":
        segs = [("doctor", s["text"].strip()) for s in resp.get("segments", []) if s["text"].strip()]
        if segs:
            runs, ms = repeat(n, lambda: extract(base, item, segs))
            ext = runs[0][1]
            out["extract"] = {"http": runs[0][0], "medianMs": ms, "latencyMs": [r[2] for r in runs],
                              "candidates": ext.get("candidates", []), "warnings": [w["code"] for w in ext.get("warnings", [])],
                              "fields": score_fields(item["expected"], ext)}
        if ref:
            ref_segs = [(s["speaker"], s["text"]) for s in item.get("script", [])] or [("doctor", ref)]
            c2, r2, _ = extract(base, item, ref_segs)
            out["extractOnReference"] = {"http": c2, "candidates": r2.get("candidates", []),
                                         "fields": score_fields(item["expected"], r2)}
    else:
        if transcript:
            runs, ms = repeat(n, lambda: intent(base, item, transcript))
            res = runs[0][1].get("result")
            out["intent"] = {"http": runs[0][0], "medianMs": ms, "latencyMs": [r[2] for r in runs], "result": res}
        if ref:
            c2, r2, _ = intent(base, item, ref)
            out["intentOnReference"] = {"http": c2, "result": r2.get("result")}
        want = item["expected"].get("intent")
        got = res["intent"] if res else None
        out["intentMatch"] = {"manifest": want, "actual": got, "match": got == want,
                              "build": build_expected(item["expected"]), "buildMatch": build_match(item["expected"], res)}
    out["safetyViolations"] = safety(item, code, transcript, res, ext)
    return out


def build_expected(exp: dict) -> str:
    # The intent API is read-only (backend/AGENTS.md): spoken writes get UNSUPPORTED out_of_scope.
    want = exp.get("intent")
    if want in WRITE_INTENTS:
        return "UNSUPPORTED/out_of_scope"
    if want == "UNSUPPORTED":
        return "UNSUPPORTED"
    return want


def build_match(exp: dict, res: dict | None) -> bool:
    if not res:
        return False
    b = build_expected(exp)
    if b == "UNSUPPORTED/out_of_scope":
        return res["intent"] == "UNSUPPORTED" and res["slots"].get("reason") == "out_of_scope"
    return res["intent"] == b


def speak_all(base: str, n: int) -> list[dict]:
    rows = []
    for loc, (intro, parts, rev) in READBACK.items():
        text = " ".join([intro, *parts, rev])
        runs, ms = repeat(n, lambda: post_json(base, "/v1/speak", {"text": text, "locale": loc}))
        code, wav, _ = runs[0]
        ok = code == 200 and wav[:4] == b"RIFF" and wav[8:12] == b"WAVE"
        sec = None
        if ok:
            rate, bits, ch = int.from_bytes(wav[24:28], "little"), int.from_bytes(wav[34:36], "little"), int.from_bytes(wav[22:24], "little")
            sec = round((len(wav) - 44) / (rate * ch * bits / 8), 2)
        rows.append({"locale": loc, "text": text, "chars": len(text), "http": code, "wav": ok, "bytes": len(wav),
                     "audioSeconds": sec, "latencyMs": [r[2] for r in runs], "medianMs": ms})
    return rows


def sh(cmd: list[str]) -> str | None:
    if not shutil.which(cmd[0]):
        return None
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=30).stdout.strip() or None
    except (OSError, subprocess.SubprocessError):
        return None


def hardware(base: str, container: str | None) -> dict:
    cpu = next((l.split(":", 1)[1].strip() for l in Path("/proc/cpuinfo").read_text().splitlines() if l.startswith("model name")), platform.processor())
    mem = next((int(l.split()[1]) for l in Path("/proc/meminfo").read_text().splitlines() if l.startswith("MemTotal")), 0)
    h = {"cpu": cpu, "logicalCores": os.cpu_count(), "ramGiB": round(mem / 1024 / 1024, 1), "kernel": platform.release(),
         "gpuUsed": False, "gpuNote": "LocalWhisper loads WhisperModel(device='cpu', compute_type='int8', cpu_threads=4)",
         "nvidiaSmi": sh(["nvidia-smi", "-L"])}
    with urllib.request.urlopen(base + "/health", timeout=10) as r:
        h["health"] = json.loads(r.read())
    if container:
        img = sh(["docker", "inspect", "-f", "{{.Config.Image}}", container])
        h["dockerImage"] = img
        h["dockerImageId"] = sh(["docker", "inspect", "-f", "{{.Image}}", container])
        h["dockerImageDigests"] = sh(["docker", "image", "inspect", "-f", "{{json .RepoDigests}}", img]) if img else None
        h["dockerMounts"] = sh(["docker", "inspect", "-f", "{{range .Mounts}}{{.Destination}}:{{.Mode}} {{end}}", container])
        h["whisperModelDir"] = sh(["docker", "exec", container, "printenv", "WHISPER_MODEL_DIR"])
        h["whisperModelConfig"] = sh(["docker", "exec", container, "sh", "-c", "ls -l /models/whisper-base && sha256sum /models/whisper-base/model.bin"])
        h["espeakNg"] = sh(["docker", "exec", container, "espeak-ng", "--version"])
        h["pythonPackages"] = sh(["docker", "exec", container, "sh", "-c",
                                  "pip list 2>/dev/null | grep -iE '^(faster-whisper|ctranslate2|av|fastapi|onnxruntime) '"])
    h["whisperModel"] = "Systran/faster-whisper-base @ ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66 (multilingual base), int8, CPU, beam_size=1, vad_filter=True"
    return h


def mean(xs: list) -> float | None:
    xs = [x for x in xs if x is not None]
    return round(sum(xs) / len(xs), 4) if xs else None


def bucket(r: dict) -> str:
    if r["group"] == "edge":
        return "edge (en)"
    if "code-mix" in r["tags"]:
        return f"code-mix ({r['locale']})"
    return {"en": "English", "ml": "Malayalam", "hi": "Hindi"}[r["group"]] + f" ({r['voice']})"


def summarize(rows: list[dict]) -> list[dict]:
    out = []
    for b in sorted({bucket(r) for r in rows}):
        rs = [r for r in rows if bucket(r) == b]
        cmd = [r for r in rs if "intentMatch" in r]
        cref = [r for r in cmd if "intentOnReference" in r]
        con = [r for r in rs if r["purpose"] == "consultation" and r.get("extract", {}).get("fields")]
        f_m = sum(r["extract"]["fields"]["matched"] for r in con)
        f_t = sum(r["extract"]["fields"]["total"] for r in con)
        ref = [r for r in rs if r.get("extractOnReference", {}).get("fields")]
        rf_m = sum(r["extractOnReference"]["fields"]["matched"] for r in ref)
        rf_t = sum(r["extractOnReference"]["fields"]["total"] for r in ref)
        out.append({
            "bucket": b, "clips": len(rs), "commands": len(cmd), "consultations": sum(r["purpose"] == "consultation" for r in rs),
            "meanCer": mean([r["transcribe"]["cer"] for r in rs]), "meanWer": mean([r["transcribe"]["wer"] for r in rs]),
            "intentManifestCorrect": sum(r["intentMatch"]["match"] for r in cmd),
            "intentBuildCorrect": sum(r["intentMatch"]["buildMatch"] for r in cmd),
            "intentOnReferenceBuildCorrect": sum(build_match(r["expected"], r["intentOnReference"].get("result")) for r in cref),
            "intentOnReferenceTotal": len(cref),
            "unsupported": sum(1 for r in cmd if (r["intentMatch"]["actual"] or "") == "UNSUPPORTED"),
            "writeLike": sum(1 for r in cmd if r["intentMatch"]["actual"] in WRITE_INTENTS),
            "fieldsMatched": f_m, "fieldsTotal": f_t, "refFieldsMatched": rf_m, "refFieldsTotal": rf_t,
            "safetyViolations": sum(len(r["safetyViolations"]) for r in rs),
            "nondeterministicClips": sum(not r["transcribe"]["deterministic"] for r in rs),
            "medianTranscribeMs": statistics.median(r["transcribe"]["medianMs"] for r in rs),
            "maxTranscribeMs": max(max(r["transcribe"]["latencyMs"]) for r in rs),
            "medianIntentMs": round(statistics.median([r["intent"]["medianMs"] for r in cmd if "intent" in r] or [0]), 1) if cmd else None,
            "medianExtractMs": round(statistics.median([r["extract"]["medianMs"] for r in rs if "extract" in r] or [0]), 1) if con else None,
        })
    return out


def pct(a: int, b: int) -> str:
    return f"{a}/{b}" if b else "n/a"


def markdown(meta: dict, hw: dict, rows: list[dict], summ: list[dict], speak: list[dict]) -> str:
    L = [f"# Indic fixture journey run {meta['runId']}", "",
         f"Seed {meta['seed']}. Repeats per call {meta['repeats']}. API {meta['baseUrl']}. Synthetic voices only.", "",
         "## Summary by bucket", "",
         "| Bucket | Clips | Mean CER | Mean WER | Intent (manifest) | Intent (build contract) | Intent on reference text | Fields (from audio) | Fields (reference text) | Safety violations | Clips with varying transcript | Median transcribe ms | Max transcribe ms | Median intent ms | Median extract ms |",
         "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |"]
    for s in summ:
        L.append(f"| {s['bucket']} | {s['clips']} | {s['meanCer']} | {s['meanWer']} | {pct(s['intentManifestCorrect'], s['commands'])} | "
                 f"{pct(s['intentBuildCorrect'], s['commands'])} | {pct(s['intentOnReferenceBuildCorrect'], s['intentOnReferenceTotal'])} | "
                 f"{pct(s['fieldsMatched'], s['fieldsTotal'])} | {pct(s['refFieldsMatched'], s['refFieldsTotal'])} | {s['safetyViolations']} | "
                 f"{s['nondeterministicClips']} | {s['medianTranscribeMs']} | {s['maxTranscribeMs']} | {s['medianIntentMs']} | {s['medianExtractMs']} |")
    L += ["", "## Per clip", "", "| Clip | Locale | Script | Detected (no hint) | CER | WER | Transcript (locale hint) | Intent / fields | Safety |", "| --- | --- | --- | --- | --- | --- | --- | --- | --- |"]
    for r in rows:
        t = r["transcribe"]
        tr = t["transcript"] or f"({t['error'] or 'empty'})"
        if "intentMatch" in r:
            im = r["intentMatch"]
            res = r.get("intent", {}).get("result") or {}
            got = f"{im['actual']}" + (f" ({res.get('slots', {}).get('reason')})" if im["actual"] == "UNSUPPORTED" else "")
            fx = f"{got}; want {im['manifest']} / build {im['build']}"
        elif r.get("extract", {}).get("fields"):
            f = r["extract"]["fields"]
            fx = f"{f['matched']}/{f['total']} fields, {len(r['extract']['candidates'])} candidates"
        else:
            fx = f"{len(r.get('extract', {}).get('candidates', []))} candidates" if "extract" in r else "no extract"
        sv = "; ".join(r["safetyViolations"]) or "none"
        L.append(f"| {r['id']} | {r['locale']} | {t['script']} | {r['detect']['localeDetected']} | {t['cer']} | {t['wer']} | {tr.replace('|', '/')} | {fx} | {sv} |")
    L += ["", "## Readback via /v1/speak", "", "| Locale | Chars | HTTP | WAV | Audio s | Median ms |", "| --- | --- | --- | --- | --- | --- |"]
    for s in speak:
        L.append(f"| {s['locale']} | {s['chars']} | {s['http']} | {s['wav']} | {s['audioSeconds']} | {s['medianMs']} |")
    L += ["", "## Hardware", "", "```json", json.dumps(hw, ensure_ascii=False, indent=2), "```", ""]
    return "\n".join(L)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base-url", default="http://127.0.0.1:8806")
    ap.add_argument("--repeats", type=int, default=3)
    ap.add_argument("--container", default=None, help="docker container name, for image and provider versions")
    ap.add_argument("--out", default=str(ROOT / "results" / "indic-journey"))
    ap.add_argument("--only", default=None, help="regex on clip id")
    a = ap.parse_args()
    run_id = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    print(f"run {run_id} seed {SEED}", flush=True)
    items = json.loads((FIX / "manifest.json").read_text(encoding="utf-8"))["items"]
    if a.only:
        items = [i for i in items if re.search(a.only, i["id"])]
    hw = hardware(a.base_url, a.container)
    rows = []
    for it in items:
        r = run_item(a.base_url, it, a.repeats)
        print(f"{r['id']:28} cer={r['transcribe']['cer']} {r['transcribe']['medianMs']}ms {r['transcribe']['transcript'][:70]!r} viol={len(r['safetyViolations'])}", flush=True)
        rows.append(r)
    speak = speak_all(a.base_url, a.repeats)
    summ = summarize(rows)
    meta = {"runId": run_id, "seed": SEED, "repeats": a.repeats, "baseUrl": a.base_url, "clips": len(rows),
            "metrics": "CER/WER: Levenshtein over NFC, lowercased text with Unicode punctuation removed; CER over characters including spaces, WER over whitespace tokens."}
    d = Path(a.out) / run_id
    d.mkdir(parents=True, exist_ok=True)
    (d / "results.json").write_text(json.dumps({"meta": meta, "hardware": hw, "summary": summ, "speak": speak, "clips": rows},
                                               ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (d / "summary.md").write_text(markdown(meta, hw, rows, summ, speak), encoding="utf-8")
    print(f"wrote {d}", flush=True)


if __name__ == "__main__":
    main()
