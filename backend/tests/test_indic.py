import io
import json
import os
import time
import uuid
import wave
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

import app.main as main
from app.config import Settings
from app.providers import indic, whisper
from sva_contracts import ErrorEnvelope, TranscribeResponse

REPO = Path(__file__).resolve().parents[2]


def wav(sample_count: int = 16_000, *, silent: bool = False) -> bytes:
    output = io.BytesIO()
    with wave.open(output, "wb") as audio:
        audio.setparams((1, 2, 16_000, 0, "NONE", "not compressed"))
        audio.writeframes((b"\x00\x00" if silent else b"\x00\x01") * sample_count)
    return output.getvalue()


class WhisperModel:
    def transcribe(self, audio, **options):
        segment = SimpleNamespace(text=" english", start=0.0, end=0.5, avg_logprob=-0.1)
        return iter([segment]), SimpleNamespace(language="en", language_probability=0.9)


class FakeAsr:
    def __init__(self, text):
        self.text = text
        self.lengths = []

    def recognize(self, samples, sample_rate):
        assert sample_rate == 16_000 and samples.dtype.name == "float32"
        self.lengths.append(len(samples))
        return self.text


def wait_for(condition):
    deadline = time.monotonic() + 2
    while not condition():
        assert time.monotonic() < deadline
        time.sleep(0.01)


@pytest.fixture
def service(tmp_path, monkeypatch):
    monkeypatch.setattr(whisper, "_load_model", lambda path: WhisperModel())
    models = {"ml-IN": FakeAsr("മലയാളം"), "hi-IN": FakeAsr("हिंदी")}
    monkeypatch.setattr(indic, "_load_models", lambda base: models)
    instances = []

    class Recording(indic.LocalIndic):
        def __init__(self, base_dir):
            super().__init__(base_dir)
            instances.append(self)

    monkeypatch.setattr(main, "LocalIndic", Recording)
    settings = Settings("local", "local", "rules", False, str(tmp_path), indic_model_dir=str(tmp_path))
    with TestClient(main.create_app(settings)) as client:
        wait_for(lambda: client.get("/health").json()["stt"]["state"] == "ready")
        wait_for(lambda: instances[0].state() == "ready")
        yield client, models


def upload(client, audio=None, locale=None):
    metadata = {
        "purpose": "consultation", "sessionId": str(uuid.uuid4()), "localeHint": locale,
        "processing": "local", "participantAttestation": True, "externalProcessingConsent": False,
    }
    clip = audio if audio is not None else wav()
    return client.post("/v1/transcribe", data={"metadata": json.dumps(metadata)}, files={"audio": ("clip", clip, "audio/wav")})


@pytest.mark.parametrize(("locale", "text"), [("ml-IN", "മലയാളം"), ("hi-IN", "हिंदी")])
def test_indic_locales_use_indicconformer(service, locale, text):
    client, _ = service
    response = upload(client, locale=locale)
    assert response.status_code == 200, response.text
    result = TranscribeResponse.model_validate(response.json())
    assert result.segments[0].text == text
    assert result.localeDetected is None and result.source == "local"
    assert result.segments[0].speaker == "unknown" and result.segments[0].attributionSource == "none"


@pytest.mark.parametrize("locale", ["en-IN", None])
def test_english_and_auto_detect_stay_on_whisper(service, locale):
    client, models = service
    response = upload(client, locale=locale)
    assert response.status_code == 200, response.text
    assert response.json()["segments"][0]["text"] == " english"
    assert models["ml-IN"].lengths == [] and models["hi-IN"].lengths == []


def test_long_audio_is_chunked_with_offsets(service):
    client, models = service
    response = upload(client, audio=wav(45 * 16_000), locale="ml-IN")
    assert response.status_code == 200, response.text
    spans = [(s["startMs"], s["endMs"]) for s in response.json()["segments"]]
    assert spans == [(0, 20_000), (20_000, 40_000), (40_000, 45_000)]
    assert models["ml-IN"].lengths == [320_000, 320_000, 80_000]


def test_silent_or_empty_text_is_no_speech(service):
    client, models = service
    response = upload(client, audio=wav(silent=True), locale="hi-IN")
    assert response.status_code == 422
    assert ErrorEnvelope.model_validate(response.json()).error.code == "NO_SPEECH"
    models["hi-IN"].text = "   "
    response = upload(client, locale="hi-IN")
    assert response.status_code == 422
    assert ErrorEnvelope.model_validate(response.json()).error.code == "NO_SPEECH"


def test_unavailable_indic_falls_back_to_whisper(tmp_path, monkeypatch):
    monkeypatch.setattr(whisper, "_load_model", lambda path: WhisperModel())
    monkeypatch.setattr(indic, "_load_models", lambda base: None)
    settings = Settings("local", "local", "rules", False, str(tmp_path), indic_model_dir=str(tmp_path))
    with TestClient(main.create_app(settings)) as client:
        wait_for(lambda: client.get("/health").json()["stt"]["state"] == "ready")
        response = upload(client, locale="ml-IN")
    assert response.status_code == 200, response.text
    assert response.json()["segments"][0]["text"] == " english"


def test_missing_model_files_are_unavailable(tmp_path):
    provider = indic.LocalIndic(str(tmp_path))
    provider.start()
    wait_for(lambda: provider.state() != "starting")
    assert provider.state() == "unavailable"
    provider.close()


@pytest.mark.skipif("INDIC_MODEL_DIR" not in os.environ, reason="set INDIC_MODEL_DIR to a dir with indicconformer-ml/")
def test_real_malayalam_clip_yields_malayalam_script():
    models = indic._load_models(os.environ["INDIC_MODEL_DIR"])
    assert models is not None
    clip = (REPO / "fixtures" / "audio" / "clips" / "ml-intent-symptom.mms.ogg").read_bytes()
    result = indic._transcribe(models, clip, "audio/ogg", 120, "ml-IN", time.monotonic() + 60)
    text = "".join(segment.text for segment in result.segments)
    assert any("ഀ" <= char <= "ൿ" for char in text), text


def test_ml_request_while_indic_loads_asks_for_retry(tmp_path, monkeypatch):
    import threading

    gate = threading.Event()
    monkeypatch.setattr(whisper, "_load_model", lambda path: WhisperModel())
    monkeypatch.setattr(indic, "_load_models", lambda base: gate.wait(10) and None)
    settings = Settings("local", "local", "rules", False, str(tmp_path), indic_model_dir=str(tmp_path))
    with TestClient(main.create_app(settings)) as client:
        wait_for(lambda: client.get("/health").json()["stt"]["state"] == "ready")
        response = upload(client, locale="ml-IN")
        gate.set()
    assert response.status_code == 503
    assert ErrorEnvelope.model_validate(response.json()).error.code == "MODEL_UNAVAILABLE"
