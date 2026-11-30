import io
import json
import uuid
import wave

import httpx
import pytest
from fastapi.testclient import TestClient

import app.main as main
from app.config import Settings
from app.providers.sarvam import SarvamSTT

SECRET = "sk-test-not-a-real-key"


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


def client_for(tmp_path, monkeypatch, handler=None, *, allow=True, key=SECRET):
    seen = []

    def recording(request):
        seen.append(request)
        return handler(request) if handler else httpx.Response(200, json={"transcript": "", "language_code": None})

    transport = httpx.MockTransport(recording)
    monkeypatch.setattr(main, "SarvamSTT", lambda k: SarvamSTT(k, transport=transport))
    settings = Settings("local", "local", "rules", allow, str(tmp_path), sarvam_api_key=key)
    return TestClient(main.create_app(settings)), seen


def post(client, meta, audio=None):
    return client.post("/v1/transcribe", data={"metadata": meta},
                       files={"audio": ("clip.wav", audio or wav(1), "audio/wav")})


def test_cloud_without_key_is_unavailable(tmp_path, monkeypatch):
    client, seen = client_for(tmp_path, monkeypatch, key="")
    response = post(client, metadata())
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "PROVIDER_UNAVAILABLE"
    assert seen == []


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


def test_auth_failure_is_sanitized(tmp_path, monkeypatch):
    client, _ = client_for(tmp_path, monkeypatch, lambda r: httpx.Response(401, text=f"bad key {SECRET}"))
    response = post(client, metadata())
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "PROVIDER_UNAVAILABLE"
    assert response.json()["error"]["retryable"] is False
    assert SECRET not in response.text


def test_rate_limit_is_retryable(tmp_path, monkeypatch):
    client, _ = client_for(tmp_path, monkeypatch, lambda r: httpx.Response(429))
    response = post(client, metadata())
    assert response.status_code == 503
    assert response.json()["error"]["retryable"] is True


def test_network_error_does_not_echo_details(tmp_path, monkeypatch):
    def handler(request):
        raise httpx.ConnectError(f"refused {SECRET}", request=request)

    client, _ = client_for(tmp_path, monkeypatch, handler)
    response = post(client, metadata())
    assert response.status_code == 503
    assert response.json()["error"]["retryable"] is True
    assert SECRET not in response.text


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


@pytest.mark.parametrize(("allow", "key", "expected"), [(True, SECRET, True), (False, SECRET, False), (True, "", False)])
def test_capabilities_flag_requires_consent_flag_and_key(tmp_path, monkeypatch, allow, key, expected):
    client, _ = client_for(tmp_path, monkeypatch, allow=allow, key=key)
    body = client.get("/v1/capabilities").json()
    assert body["externalProvidersAllowed"] is expected
    assert body["stt"]["status"]["mode"] == "local"


def test_settings_repr_hides_key():
    assert SECRET not in repr(Settings("local", "local", "rules", True, "/x", sarvam_api_key=SECRET))
