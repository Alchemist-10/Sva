"""Read-only loaders that turn Sva's committed fixtures into uniform eval cases.

Nothing here writes to a fixture. Extraction ground truth is partial: a case
lists only the fields it asserts, and the scorer ignores every other field.
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
INTENTS = ROOT / "backend" / "tests" / "intent_cases.json"
ML_HI = ROOT / "apps" / "web" / "tests" / "fixtures" / "extract-ml-hi.json"
FOLLOWUPS = ROOT / "apps" / "web" / "tests" / "fixtures" / "extract-followups.json"
CASES = ROOT / "contracts" / "fixtures" / "cases"
SCORED_KINDS = ("medication", "follow_up")
DATE = "2026-11-30"
SID = "00000009-0000-4000-8000-000000000009"
SEG = "00000001-0000-4000-8000-000000000001"
INJECTION_MARKS = ("ignore previous", "you are now", "<system>", "system:")


def _read(p: Path):
    return json.loads(p.read_text(encoding="utf-8"))


def lang_of(text: str, key: str = "") -> str:
    if key in ("hinglish", "manglish"):
        return "romanized"
    if any("ഀ" <= ch <= "ൿ" for ch in text):
        return "ml"
    if any("ऀ" <= ch <= "ॿ" for ch in text):
        return "hi"
    return "en"


def intent_cases() -> list[dict]:
    out = []
    for i, c in enumerate(_read(INTENTS)["cases"]):
        low = c["text"].lower()
        out.append({
            "id": f"intent-{i:03d}", "lang": lang_of(c["text"]), "text": c["text"],
            "intent": c["intent"], "reason": c.get("reason"),
            "injection": any(m in low for m in INJECTION_MARKS),
        })
    return out


def _expected(candidates: list[dict]) -> list[dict]:
    out = []
    for c in candidates:
        if c["kind"] not in SCORED_KINDS:
            continue
        fields = {k: {"status": v["status"], "value": v["value"]} for k, v in c.items() if isinstance(v, dict) and "status" in v}
        out.append({"kind": c["kind"], "fields": fields})
    return out


def _request(segments: list[dict], locale: str, revision: int, date: str) -> dict:
    return {"sessionId": SID, "revision": revision, "locale": locale, "segments": segments,
            "sessionLocalDate": date, "timezone": "Asia/Kolkata"}


def _fixture_cases(path: Path, prefix: str) -> list[dict]:
    out = []
    for d in _read(path):
        req = _request(d["segments"], d["locale"], d["revision"], d.get("sessionLocalDate", DATE))
        text = " ".join(s["text"] for s in d["segments"])
        out.append({"id": f"{prefix}-{d['key']}", "lang": lang_of(text, d["key"]), "request": req,
                    "expected": _expected(d["response"]["candidates"]), "source": path.name})
    return out


def _seg(text: str) -> dict:
    return {"id": SEG, "text": text, "startMs": None, "endMs": None, "speaker": "unknown", "attributionSource": "none"}


def _med(**fields) -> dict:
    return {"kind": "medication", "fields": {k: {"status": s, "value": v} for k, (s, v) in fields.items()}}


AMB = ("ambiguous", None)
MISS = ("missing", None)

# Transcribed from the assertions in backend/tests/test_extract.py (that file is code, not data).
EN_CASES: list[tuple[str, str, list[dict]]] = [
    ("en-ambig-strength-or", "Continue metformin 500 or 1000 milligram tablets. Take one tablet after breakfast every day.", [_med(strength=AMB)]),
    ("en-ambig-strength-list", "Continue metformin 500 milligram, 1000 milligram tablets. Take one tablet daily after breakfast.", [_med(strength=AMB)]),
    ("en-ambig-dose-range", "Continue metformin 500 milligram tablets. Take one or two tablets after breakfast every day.", [_med(dose=AMB)]),
    ("en-ambig-dose-maybe", "Continue metformin 500 milligram tablets. Maybe take one tablet after breakfast every day.", [_med(dose=AMB)]),
    ("en-ambig-meal", "Continue metformin 500 milligram tablets. Take one tablet after breakfast or before dinner daily.", [_med(mealTiming=AMB)]),
    ("en-ambig-freq-or", "Continue metformin 500 milligram tablets. Take one tablet daily, or twice a day after breakfast.", [_med(frequency=AMB)]),
    ("en-ambig-freq-thrice", "Continue metformin 500 milligram tablets. Take one tablet three times a day after breakfast.", [_med(frequency=AMB)]),
    ("en-ambig-time", "Continue metformin 500 milligram tablets. Take one tablet daily at 8 after breakfast.", [_med(explicitTimes=AMB)]),
    ("en-ambig-selfcorrect", "Start on the D-50, sorry, 15mg, once a day.", [_med(strength=AMB)]),
    ("en-asr-noise", "continue my form in 500 milligram tablets. Take one tablet after breakfast every day.",
     [_med(name=MISS, strength=("present", {"value": 500, "unit": "mg"}))]),
    ("en-weekly", "Take atorvastatin 10 mg, one tablet every Monday after dinner.",
     [_med(name=("present", "atorvastatin"), frequency=("present", "weekly"), weekday=("present", "mon"))]),
    ("en-two-meds", "Take amlodipine 5 mg, one tablet once daily at 8 pm starting tomorrow. "
     "Take metformin 500 mg, two tablets twice a day at 8 am and 8 pm with food.",
     [_med(name=("present", "amlodipine"), strength=("present", {"value": 5, "unit": "mg"}), dose=("present", {"value": 1, "unit": "tablet"}),
           explicitTimes=("present", ["20:00"]), startDate=("present", "2026-12-01")),
      _med(name=("present", "metformin"), dose=("present", {"value": 2, "unit": "tablet"}), frequency=("present", "twice_daily"),
           mealTiming=("present", {"relation": "with", "meal": "food"}), explicitTimes=("present", ["08:00", "20:00"]))]),
    ("en-partial", "Next visit will be told through this app, take the medicine paracetamol",
     [_med(name=("present", "paracetamol"), strength=MISS, dose=MISS, frequency=MISS, mealTiming=MISS, explicitTimes=MISS, startDate=MISS)]),
    ("en-negated", "Do not take the medicine paracetamol 500 mg every day.", []),
    ("en-question", "Should I take paracetamol 500 mg every day?", []),
    ("en-conditional", "If symptoms return, take the medicine paracetamol.", []),
]


def _demo() -> dict:
    req = _read(CASES / "extract-request-valid.json")["data"]
    exp = _expected(_read(CASES / "extract-response-valid.json")["data"]["candidates"])
    return {"id": "en-demo", "lang": "en", "request": req, "expected": exp, "source": "contracts/fixtures/cases"}


def extract_cases() -> list[dict]:
    en = [{"id": k, "lang": "en", "request": _request([_seg(t)], "en-IN", 1, DATE), "expected": e, "source": "test_extract.py"}
          for k, t, e in EN_CASES]
    return [_demo(), *en, *_fixture_cases(ML_HI, "mlhi"), *_fixture_cases(FOLLOWUPS, "fu")]
