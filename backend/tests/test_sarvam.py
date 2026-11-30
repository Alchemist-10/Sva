import base64
import io
import json
import shutil
import time
import uuid
import wave
from types import SimpleNamespace

import httpx
import pytest
from fastapi.testclient import TestClient

import app.main as main
from app.config import Settings
from app.providers import whisper
from app.providers.sarvam import SarvamSTT, SarvamTTS

SECRET = "sk-test-not-a-real-key"
USER_KEY = "sk-user-not-a-real-key"


def wav(seconds: float) -> bytes:
    output = io.BytesIO()
    with wave.open(output, "wb") as audio:
        audio.setparams((1, 2, 16_000, 0, "NONE", "not compressed"))
        audio.writeframes(b"\x00\x01" * int(16_000 * seconds))
    return output.getvalue()


def metadata(processing="cloud", consent=True, hint=None, purpose="command", attested=False):
    return json.dumps({
        "purpose": purpose, "sessionId": str(uuid.uuid4()), "localeHint": hint, "processing": processing,
        "participantAttestation": attested, "externalProcessingConsent": consent,
    })


class LocalModel:
    def transcribe(self, audio, **options):
        segment = SimpleNamespace(text=" local words", start=0.0, end=0.5, avg_logprob=-0.5)
        return iter([segment]), SimpleNamespace(language="en", language_probability=0.9)


def client_for(tmp_path, monkeypatch, handler=None, *, allow=True, key=SECRET):
    seen = []

    def recording(request):
        seen.append(request)
        return handler(request) if handler else httpx.Response(200, json={"transcript": "", "language_code": None})

    transport = httpx.MockTransport(recording)
    monkeypatch.setattr(main, "SarvamSTT", lambda k: SarvamSTT(k, transport=transport))
    monkeypatch.setattr(main, "SarvamTTS", lambda k: SarvamTTS(k, transport=transport))
    monkeypatch.setattr(whisper, "_load_model", lambda path: LocalModel())
    settings = Settings("local", "local", "rules", allow, str(tmp_path), sarvam_api_key=key)
    return TestClient(main.create_app(settings)), seen


def wait_ready(client):
    """Call inside `with client:` so the lifespan loads the fake local Whisper model first."""
    for _ in range(500):
        if client.get("/health").json()["stt"]["state"] == "ready":
            return
        time.sleep(0.01)
    raise AssertionError("local model did not load")


def post(client, meta, audio=None, headers=None):
    return client.post("/v1/transcribe", data={"metadata": meta}, headers=headers or {},
                       files={"audio": ("clip.wav", audio or wav(1), "audio/wav")})


def test_cloud_without_consent_is_forbidden(tmp_path, monkeypatch):
    client, seen = client_for(tmp_path, monkeypatch)
    response = post(client, metadata(consent=False))
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "CONSENT_REQUIRED"
    assert seen == []


def test_cloud_transcribes_with_hinted_language(tmp_path, monkeypatch):
    def handler(request):
        assert request.headers["api-subscription-key"] == SECRET
        assert b'name="language_code"' in request.content and b"ml-IN" in request.content
        return httpx.Response(200, json={"request_id": "r", "transcript": "മരുന്ന് കഴിച്ചോ", "language_code": "ml-IN"})

    client, seen = client_for(tmp_path, monkeypatch, handler)
    response = post(client, metadata(hint="ml-IN"))
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["source"] == "cloud"
    assert body["localeDetected"] is None
    assert body["segments"][0]["text"] == "മരുന്ന് കഴിച്ചോ"
    assert body["segments"][0]["speaker"] == "unknown"
    assert len(seen) == 1


def test_cloud_detects_locale_without_hint(tmp_path, monkeypatch):
    def handler(request):
        assert b"unknown" in request.content
        return httpx.Response(200, json={"transcript": "namaste", "language_code": "hi-IN"})

    client, _ = client_for(tmp_path, monkeypatch, handler)
    body = post(client, metadata()).json()
    assert body["localeDetected"] == "hi-IN"
    assert body["warnings"] == []


def test_byo_key_header_replaces_missing_server_key(tmp_path, monkeypatch):
    def handler(request):
        assert request.headers["api-subscription-key"] == USER_KEY
        return httpx.Response(200, json={"transcript": "hello", "language_code": "en-IN"})

    client, seen = client_for(tmp_path, monkeypatch, handler, key="")
    response = post(client, metadata(hint="en-IN"), headers={"X-Sarvam-Key": USER_KEY})
    assert response.status_code == 200, response.text
    assert response.json()["source"] == "cloud"
    assert len(seen) == 1


@pytest.mark.parametrize("bad", ["bad key with space", "k" * 201])
def test_invalid_key_header_is_rejected_without_echo(tmp_path, monkeypatch, bad):
    client, seen = client_for(tmp_path, monkeypatch)
    response = post(client, metadata(), headers={"X-Sarvam-Key": bad})
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "INVALID_INPUT"
    assert bad not in response.text
    assert seen == []


@pytest.mark.parametrize("status", [401, 402, 403, 429, 503])
def test_cloud_failure_falls_back_to_local(tmp_path, monkeypatch, status):
    def handler(request):
        return httpx.Response(status, json={"error": {"code": "insufficient_quota_error", "message": f"bad {SECRET}"}})

    client, seen = client_for(tmp_path, monkeypatch, handler)
    with client:
        wait_ready(client)
        response = post(client, metadata())
    assert response.status_code == 200, response.text
    assert response.json()["source"] == "local"
    assert SECRET not in response.text
    assert len(seen) == 1


def test_no_key_uses_local_without_calling_sarvam(tmp_path, monkeypatch):
    client, seen = client_for(tmp_path, monkeypatch, key="")
    with client:
        wait_ready(client)
        response = post(client, metadata())
    assert response.status_code == 200, response.text
    assert response.json()["source"] == "local"
    assert seen == []


def test_cloud_without_allow_uses_local(tmp_path, monkeypatch):
    client, seen = client_for(tmp_path, monkeypatch, allow=False)
    with client:
        wait_ready(client)
        response = post(client, metadata())
    assert response.json()["source"] == "local"
    assert seen == []


def test_empty_transcript_is_no_speech(tmp_path, monkeypatch):
    client, _ = client_for(tmp_path, monkeypatch, lambda r: httpx.Response(200, json={"transcript": "  ", "language_code": "en-IN"}))
    response = post(client, metadata(hint="en-IN"))
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "NO_SPEECH"


def test_long_clip_is_split_into_chunks_with_offsets(tmp_path, monkeypatch):
    client, seen = client_for(tmp_path, monkeypatch, lambda r: httpx.Response(200, json={"transcript": "ok", "language_code": "en-IN"}))
    response = post(client, metadata(purpose="consultation", attested=True), wav(45))
    assert response.status_code == 200, response.text
    assert len(seen) == 2
    assert [(s["startMs"], s["endMs"]) for s in response.json()["segments"]] == [(0, 29_000), (29_000, 45_000)]


def test_local_default_is_unchanged(tmp_path, monkeypatch):
    client, seen = client_for(tmp_path, monkeypatch, allow=False, key="")
    assert client.get("/v1/capabilities").json()["externalProvidersAllowed"] is False
    response = post(client, metadata())
    assert response.status_code == 503
    assert seen == []


@pytest.mark.parametrize(("allow", "key", "expected"), [(True, SECRET, True), (False, SECRET, False), (True, "", True), (False, "", False)])
def test_capabilities_flag_follows_allow_external(tmp_path, monkeypatch, allow, key, expected):
    client, _ = client_for(tmp_path, monkeypatch, allow=allow, key=key)
    body = client.get("/v1/capabilities").json()
    assert body["externalProvidersAllowed"] is expected
    assert body["stt"]["status"]["mode"] == "local"


def test_settings_repr_hides_key():
    assert SECRET not in repr(Settings("local", "local", "rules", True, "/x", sarvam_api_key=SECRET))


def speak_wav() -> str:
    pcm = b"\x00\x00" * 100
    header = b"RIFF" + (36 + len(pcm)).to_bytes(4, "little") + b"WAVEfmt " + bytes(20) + b"data" + len(pcm).to_bytes(4, "little")
    return base64.b64encode(header + pcm).decode()


SPEAK = {"text": "Take your medicine.", "locale": "hi-IN"}
CONSENT = {"X-Sva-External-Consent": "true"}


def test_speak_without_consent_never_calls_sarvam(tmp_path, monkeypatch):
    client, seen = client_for(tmp_path, monkeypatch)
    response = client.post("/v1/speak", json=SPEAK, headers={"X-Sarvam-Key": USER_KEY})
    assert seen == []
    assert response.headers.get("X-Sva-Voice") != "sarvam"


def test_speak_with_consent_returns_sarvam_wav(tmp_path, monkeypatch):
    def handler(request):
        assert request.url == "https://api.sarvam.ai/text-to-speech"
        assert request.headers["api-subscription-key"] == USER_KEY
        payload = json.loads(request.content)
        assert payload["language_code"] == "hi-IN" and payload["model"] == "bulbul:v4-flash"
        assert "speaker" not in payload
        return httpx.Response(200, json={"request_id": "r", "audios": [speak_wav()]})

    client, seen = client_for(tmp_path, monkeypatch, handler, key="")
    response = client.post("/v1/speak", json=SPEAK, headers={**CONSENT, "X-Sarvam-Key": USER_KEY})
    assert response.status_code == 200, response.text
    assert response.headers["X-Sva-Voice"] == "sarvam"
    assert response.headers["Cache-Control"] == "no-store"
    assert response.content[:4] == b"RIFF" and response.content[8:12] == b"WAVE"
    assert len(seen) == 1


@pytest.mark.parametrize("reply", [httpx.Response(402), httpx.Response(200, json={"audios": ["bm90IHdhdg=="]})])
def test_sarvam_speech_failure_falls_back_to_espeak(tmp_path, monkeypatch, reply):
    client, seen = client_for(tmp_path, monkeypatch, lambda r: reply)
    response = client.post("/v1/speak", json=SPEAK, headers=CONSENT)
    assert len(seen) == 1
    assert SECRET not in response.text
    assert response.headers.get("X-Sva-Voice") != "sarvam"


@pytest.mark.skipif(shutil.which("espeak-ng") is None, reason="real eSpeak NG not installed (runs in the API image)")
def test_sarvam_failure_speaks_with_espeak(tmp_path, monkeypatch):
    client, _ = client_for(tmp_path, monkeypatch, lambda r: httpx.Response(403), key=SECRET)
    response = client.post("/v1/speak", json=SPEAK, headers=CONSENT)
    assert response.status_code == 200, response.text
    assert response.headers["X-Sva-Voice"] == "espeak"
    assert response.content[:4] == b"RIFF"
