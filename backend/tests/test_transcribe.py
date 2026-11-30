import io
import json
import threading
import time
import uuid
import wave
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from starlette.datastructures import UploadFile

import app.main as main
from app.config import Settings
from app.providers import whisper
from app.transcribe import MAX_MULTIPART_BYTES, MAX_UPLOAD_BYTES
from sva_contracts import ErrorEnvelope, TranscribeResponse


def wav(sample_count: int = 16_000, *, silent: bool = False) -> bytes:
    output = io.BytesIO()
    with wave.open(output, "wb") as audio:
        audio.setparams((1, 2, 16_000, 0, "NONE", "not compressed"))
        audio.writeframes((b"\x00\x00" if silent else b"\x00\x01") * sample_count)
    return output.getvalue()


class Model:
    def transcribe(self, audio, **options):
        assert audio.size > 0
        assert options["task"] == "transcribe" and options["vad_filter"] is True
        segment = SimpleNamespace(text=" What do I take today?", start=0.1, end=0.8, avg_logprob=-1.2)
        return iter([segment]), SimpleNamespace(language="en", language_probability=0.9)


@pytest.fixture
def service(tmp_path, monkeypatch):
    calls = []
    model = Model()

    def load(path):
        calls.append(path)
        return model

    monkeypatch.setattr(whisper, "_load_model", load)
    settings = Settings("local", "local", "rules", False, str(tmp_path))
    with TestClient(main.create_app(settings)) as client:
        deadline = time.monotonic() + 2
        while client.get("/health").json()["stt"]["state"] != "ready":
            assert time.monotonic() < deadline
            time.sleep(0.01)
        yield client, model
    assert calls == [str(tmp_path)]


def upload(client, audio=None, media="audio/wav", **overrides):
    metadata = {
        "purpose": "consultation", "sessionId": str(uuid.uuid4()), "localeHint": None,
        "processing": "local", "participantAttestation": True, "externalProcessingConsent": False,
        **overrides,
    }
    clip = audio if audio is not None else wav()
    return client.post("/v1/transcribe", data={"metadata": json.dumps(metadata)}, files={"audio": ("clip", clip, media)})


def assert_error(response, status, code):
    assert response.status_code == status, response.text
    assert response.headers["cache-control"] == "no-store"
    assert ErrorEnvelope.model_validate(response.json()).error.code == code


def test_transcript_contract_and_hint_not_reported_as_detection(service):
    client, _ = service
    response = upload(client)
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    result = TranscribeResponse.model_validate(response.json())
    assert result.source == "local" and result.localeDetected == "en-IN" and result.durationMs == 1000
    assert result.segments[0].text == " What do I take today?"
    assert result.segments[0].speaker == "unknown" and result.segments[0].attributionSource == "none"
    assert result.warnings[0].code == "LOW_TRANSCRIPT_QUALITY"
    assert upload(client, localeHint="en-IN").json()["localeDetected"] is None


@pytest.mark.parametrize(("overrides", "status", "code"), [
    ({"participantAttestation": False}, 403, "CONSENT_REQUIRED"),
    ({"processing": "cloud"}, 403, "CONSENT_REQUIRED"),
    ({"processing": "cloud", "externalProcessingConsent": True}, 503, "PROVIDER_UNAVAILABLE"),
    ({"unexpected": "not-a-wire-field"}, 400, "INVALID_INPUT"),
])
def test_metadata_failures(service, overrides, status, code):
    client, _ = service
    assert_error(upload(client, **overrides), status, code)


@pytest.mark.parametrize(("clip", "media"), [(b"not a wave", "audio/wav"), (b"", "audio/wav"), (None, "text/plain")])
def test_unsupported_media(service, clip, media):
    client, _ = service
    assert_error(upload(client, clip, media), 415, "UNSUPPORTED_MEDIA")


def test_silence_and_decoded_command_limit(service):
    client, _ = service
    assert_error(upload(client, wav(silent=True)), 422, "NO_SPEECH")
    assert_error(upload(client, wav(30 * 16_000 + 1), purpose="command"), 413, "AUDIO_TOO_LONG")


def test_file_and_chunked_multipart_limits(service):
    client, _ = service
    assert_error(upload(client, b"x" * (MAX_UPLOAD_BYTES + 1)), 413, "AUDIO_TOO_LONG")

    def chunks():
        yield b"--test-boundary\r\nContent-Disposition: form-data; name=audio; filename=clip.wav\r\n\r\n"
        for _ in range(MAX_MULTIPART_BYTES // (1024 * 1024) + 1):
            yield b"\x00" * (1024 * 1024)

    response = client.post("/v1/transcribe", content=chunks(), headers={"Content-Type": "multipart/form-data; boundary=test-boundary"})
    assert_error(response, 413, "AUDIO_TOO_LONG")


def test_spooled_upload_is_closed_before_inference(service, monkeypatch):
    client, model = service
    opened = []
    original_read = UploadFile.read
    original_transcribe = model.transcribe

    async def inspect_read(upload_file, size=-1):
        opened.append(upload_file.file)
        return await original_read(upload_file, size)

    def inspect_transcribe(samples, **options):
        assert len(opened) == 1 and opened[0].closed
        return original_transcribe(samples, **options)

    monkeypatch.setattr(UploadFile, "read", inspect_read)
    monkeypatch.setattr(model, "transcribe", inspect_transcribe)
    response = upload(client, wav(600_000))
    assert response.status_code == 200
    assert opened[0].closed


def test_unavailable_model_and_local_readiness(tmp_path):
    settings = Settings("local", "local", "rules", False, str(tmp_path))
    with TestClient(main.create_app(settings)) as client:
        assert_error(upload(client), 503, "MODEL_UNAVAILABLE")
        assert client.get("/health").json()["stt"]["state"] == "unavailable"
        assert client.get("/v1/capabilities").json()["stt"]["locales"] == []


def test_timeout_keeps_native_worker_reserved_until_it_completes(service, monkeypatch):
    client, model = service
    started = threading.Event()
    release = threading.Event()
    original = model.transcribe

    def slow(*args, **kwargs):
        started.set()
        assert release.wait(5)
        return original(*args, **kwargs)

    monkeypatch.setattr(model, "transcribe", slow)
    monkeypatch.setattr(main, "REQUEST_TIMEOUT_SECONDS", 0.25)
    with ThreadPoolExecutor() as requests:
        first = requests.submit(upload, client)
        try:
            assert started.wait(2)
            assert_error(upload(client), 429, "BUSY")
            assert_error(first.result(timeout=2), 504, "PROVIDER_TIMEOUT")
            assert_error(upload(client), 429, "BUSY")
        finally:
            release.set()
    deadline = time.monotonic() + 2
    while (response := upload(client)).status_code == 429:
        assert time.monotonic() < deadline
        time.sleep(0.01)
    assert response.status_code == 200


def test_provider_failure_does_not_echo_audio_or_exception(service, monkeypatch, caplog):
    client, model = service

    def fail(*args, **kwargs):
        raise RuntimeError("private provider input XYZ123")

    monkeypatch.setattr(model, "transcribe", fail)
    response = upload(client)
    assert_error(response, 500, "INTERNAL_ERROR")
    assert "XYZ123" not in response.text and "XYZ123" not in caplog.text


@pytest.mark.parametrize(("samples", "budget"), [(43_200, 226), (16_000 * 6, 424), (16_000 * 19, 440)])
def test_decoding_is_greedy_without_fallback_and_bounded_by_clip_length(service, monkeypatch, samples, budget):
    client, model = service
    seen = []
    original_transcribe = model.transcribe

    def inspect_transcribe(audio, **options):
        seen.append(options)
        return original_transcribe(audio, **options)

    monkeypatch.setattr(model, "transcribe", inspect_transcribe)
    for _ in range(2):
        response = upload(client, wav(samples), localeHint="ml-IN")
        assert response.status_code == 200
    assert len(seen) == 2 and seen[0] == seen[1]
    options = seen[0]
    assert options["temperature"] == 0.0 and not isinstance(options["temperature"], (list, tuple))
    assert options["condition_on_previous_text"] is False and options["beam_size"] == 1 and options["vad_filter"] is True
    assert options["max_new_tokens"] == budget == whisper.token_budget(samples)
    assert "compression_ratio_threshold" not in options and "no_speech_threshold" not in options
