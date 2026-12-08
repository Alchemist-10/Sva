import os

import pytest
from fastapi.testclient import TestClient
from sva_contracts import QuestionMatchesRequest

from app.main import create_app
from app.providers.answer_ranker import AnswerRanker, best_match


HINGLISH = "Follow-up ke liye do hafte baad aaiye."
STT_QUOTE = "कोलो अब के लिए दो हफ़्ते बाद आए"
QUESTION = "When should I come back?"


def test_ranker_can_decline_to_suggest_an_answer():
    assert best_match([0.855, 0.79], [0, 1]) == 0
    assert best_match([0.79], [0]) is None
    assert best_match([0.855, 0.84], [0, 1]) is None
    assert best_match([0.855, 0.79], [1]) is None


def test_endpoint_validates_request_and_returns_only_passage_indexes(monkeypatch):
    from sva_contracts import QuestionMatchesResponse

    def fake_match(self, request):
        assert request.passages == [HINGLISH]
        return QuestionMatchesResponse(matches=[0])

    monkeypatch.setattr(AnswerRanker, "match", fake_match)
    with TestClient(create_app()) as client:
        invalid = client.post("/v1/question-matches", json={
            "questions": [{"text": QUESTION, "candidates": [1]}], "passages": [HINGLISH],
        })
        assert invalid.status_code == 422
        valid = client.post("/v1/question-matches", json={
            "questions": [{"text": QUESTION, "candidates": [0]}], "passages": [HINGLISH],
        })
        assert valid.status_code == 200
        assert valid.json() == {"matches": [0]}
        assert valid.headers["cache-control"] == "no-store"


@pytest.mark.skipif(not os.environ.get("ANSWER_MODEL_DIR"), reason="set ANSWER_MODEL_DIR to test the packaged E5 model")
def test_real_e5_finds_hinglish_and_transcribed_hindi():
    ranker = AnswerRanker(os.environ["ANSWER_MODEL_DIR"])
    for quote in (HINGLISH, STT_QUOTE, "कॉलो अब के लिए दो हफ्ते बाद आई"):
        request = QuestionMatchesRequest.model_validate({
            "questions": [{"text": QUESTION, "candidates": [0, 1, 2]}],
            "passages": [quote, "Bring your previous report.", "We can talk about follow-up at the end."],
        })
        assert ranker.match(request).matches == [0]
