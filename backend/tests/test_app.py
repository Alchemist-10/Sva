from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.providers.espeak import LocalEspeak
from app.providers.registry import register
from sva_contracts import Capabilities, ErrorEnvelope, Health


def settings(**kw):
    base = dict(stt_provider="local", tts_provider="local", extraction_provider="rules",
                allow_external=False, whisper_model_dir="/models/whisper-base")
    return Settings(**{**base, **kw})


def client(**kw):
    return TestClient(create_app(settings(**kw)), raise_server_exceptions=False)


def test_livez():
    r = client().get("/livez")
    assert r.status_code == 200 and r.json() == {"alive": True}


def test_health_reports_unavailable_local_providers(monkeypatch):
    monkeypatch.setattr(LocalEspeak, "_path", lambda self: None)
    r = client().get("/health")
    assert r.status_code == 503
    h = Health.model_validate(r.json())
    assert h.status == "unavailable"
    assert (h.stt.provider, h.stt.state) == ("faster-whisper", "unavailable")
    assert (h.tts.provider, h.tts.state) == ("espeak-ng", "unavailable")
    assert r.headers["cache-control"] == "no-store"


def test_health_ready_only_when_every_provider_ready():
    class Ready:
        name, mode = "rules", "local"

        def state(self):
            return "ready"

    for cap in ("stt", "tts", "extraction"):
        register(cap, "fake", lambda s: Ready())
    r = client(stt_provider="fake", tts_provider="fake", extraction_provider="fake").get("/health")
    assert r.status_code == 200 and r.json()["status"] == "ready"


def test_cloud_disabled_without_opt_in():
    caps = Capabilities.model_validate(client(stt_provider="sarvam").get("/v1/capabilities").json())
    assert caps.stt.status.state == "disabled"
    assert caps.externalProvidersAllowed is False
    assert caps.stt.locales == []


def test_unknown_provider_is_not_a_silent_fallback():
    h = Health.model_validate(client(stt_provider="nonsense").get("/health").json())
    assert (h.stt.provider, h.stt.state) == ("none", "disabled")


def test_errors_use_sanitized_envelope():
    r = client().get("/nope")
    assert r.status_code == 404
    env = ErrorEnvelope.model_validate(r.json())
    assert env.error.code == "INVALID_INPUT"
    assert "nope" not in r.text


def test_no_interactive_docs_exposed():
    c = client()
    assert c.get("/docs").status_code == 404
    assert c.get("/openapi.json").status_code == 404
