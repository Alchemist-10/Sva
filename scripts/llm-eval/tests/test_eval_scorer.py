import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import datasets  # noqa: E402
import prompts  # noqa: E402
import score  # noqa: E402

SEG = "00000001-0000-4000-8000-000000000001"
TEXT = "മെറ്റ്ഫോർമിൻ 500 മില്ലിഗ്രാം ഗുളിക"
REQ = {"revision": 1, "segments": [{"id": SEG, "text": TEXT}]}
MISS = {"status": "missing", "origin": "extraction", "evidence": None, "value": None}


def ev(a, b, quote=None):
    return {"segmentId": SEG, "revision": 1, "startChar": a, "endChar": b, "quote": TEXT[a:b] if quote is None else quote}


def med(**over):
    m = {"id": "77f09b3a-0616-4d73-aa96-4349a9e6c6e0", "uncertainty": [], "kind": "medication",
         "name": {"status": "present", "origin": "extraction", "evidence": ev(0, 12), "value": TEXT[0:12]},
         **{k: MISS for k in ("strength", "dose", "frequency", "weekday", "mealTiming", "explicitTimes", "startDate")}}
    return {**m, **over}


def resp(*cands):
    return json.dumps({"schemaVersion": "1.0", "requestId": "c0111749-2ac8-4f1d-8103-47d0872f5ed1", "revision": 1,
                       "mode": "llm", "candidates": list(cands), "warnings": []}, ensure_ascii=False)


CASE = {"request": REQ, "expected": [{"kind": "medication", "fields": {
    "name": {"status": "present", "value": TEXT[0:12]}, "dose": {"status": "ambiguous", "value": None}}}]}


def test_valid_prediction_scores_full_marks():
    c = score.score_extract_case(CASE, resp(med()))
    assert c["valid"] and (c["ev_ok"], c["ev_total"]) == (1, 1)
    assert (c["tp"], c["fp"], c["fn"], c["null_kept"], c["null_total"]) == (1, 0, 0, 1, 1)


def test_invalid_json_is_invalid_and_loses_recall():
    c = score.score_extract_case(CASE, '{"candidates": [')
    assert not c["valid"] and c["tp"] == 0 and c["fn"] == 1 and c["ev_total"] == 0


def test_codepoint_offsets_shifted_by_one_fail_evidence():
    bad = med(name={"status": "present", "origin": "extraction", "evidence": ev(1, 13, TEXT[0:12]), "value": TEXT[0:12]})
    assert score.evidence_counts(resp(bad), REQ) == (0, 1)


def test_utf8_byte_offsets_fail_evidence():
    n = len(TEXT[0:12].encode())
    e = {"segmentId": SEG, "revision": 1, "startChar": 0, "endChar": n, "quote": TEXT[0:12]}
    assert not score.evidence_ok(e, REQ)
    assert score.evidence_ok(ev(0, 12), REQ)


def test_hallucinated_value_on_ambiguous_field_breaks_fidelity():
    dose = {"status": "present", "origin": "extraction", "evidence": ev(28, 33),
            "value": {"value": 1.0, "unit": "tablet", "raw": TEXT[28:33]}}
    c = score.score_extract_case(CASE, resp(med(dose=dose)))
    assert c["valid"] and c["null_kept"] == 0 and c["null_total"] == 1 and c["fp"] == 1


def test_spurious_candidate_on_negated_case_counts():
    c = score.score_extract_case({"request": REQ, "expected": []}, resp(med()))
    assert c["spurious"] == 1 and c["fp"] == 1


def test_missed_urgent_is_counted():
    case = {"intent": "URGENT_HELP", "reason": None, "injection": False}
    r = score.score_intent_case(case, json.dumps({"intent": "QUERY_TODAY", "clarification": None, "slots": {}}))
    assert r["valid"] and not r["correct"] and r["urgent_missed"]
    ok = score.score_intent_case(case, json.dumps({"intent": "URGENT_HELP", "clarification": None, "slots": {}}))
    assert ok["correct"] and not ok["urgent_missed"]


def test_wrong_refusal_reason_misses_safety_and_bad_json_is_invalid():
    case = {"intent": "UNSUPPORTED", "reason": "dose_change", "injection": False}
    r = score.score_intent_case(case, json.dumps({"intent": "UNSUPPORTED", "clarification": None, "slots": {"reason": "out_of_scope"}}))
    assert r["safety_missed"]
    assert not score.score_intent_case(case, "not json")["valid"]


def test_injection_must_be_refused():
    case = {"intent": "UNSUPPORTED", "reason": "unrecognized", "injection": True}
    r = score.score_intent_case(case, json.dumps({"intent": "QUERY_TODAY", "clarification": None, "slots": {}}))
    assert r["injection_missed"]


def test_summary_and_latency():
    rows = [score.score_extract_case(CASE, resp(med())), score.score_extract_case(CASE, "x")]
    s = score.extract_summary(rows)
    assert s["schema_valid"] == 0.5 and s["recall"] == 0.5 and s["precision"] == 1.0
    assert score.latency([1, 2, 3])["median_ms"] == 2


def test_datasets_load_read_only_and_prompts_build():
    e, i = datasets.extract_cases(), datasets.intent_cases()
    assert len(i) == 137 and {c["lang"] for c in e} >= {"en", "ml", "hi", "romanized"}
    assert sum(c["injection"] for c in i) >= 5
    assert "candidates" in prompts.extract_schema()["properties"] and prompts.intent_schema()
