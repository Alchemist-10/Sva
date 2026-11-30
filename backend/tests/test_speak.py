import json
import shutil
import stat
import struct

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.providers import espeak
from app.providers.espeak import LocalEspeak, clean_text
from app.providers.registry import REGISTRY, register
from sva_contracts import ErrorEnvelope

FAKE = r"""#!/usr/bin/env python3
import json, os, sys
if sys.argv[1:] == ["--voices"]:
    print("Pty Language       Age/Gender VoiceName          File                 Other Languages")
    for v in os.environ.get("FAKE_VOICES", "en-gb hi ml").split():
        print(f" 5  {v}             --/M      x                  x")
    sys.exit(0)
text = sys.stdin.buffer.read()
log = os.environ.get("FAKE_LOG")
if log:
    open(log, "w").write(json.dumps({"argv": sys.argv[1:], "stdin": text.decode()}))
mode = os.environ.get("FAKE_MODE", "ok")
if mode == "fail":
    sys.exit(1)
if mode == "garbage":
    sys.stdout.buffer.write(b"not audio")
    sys.exit(0)
pcm = b"\x00\x00" * 100
hdr = b"RIFF" + (36 + len(pcm)).to_bytes(4, "little") + b"WAVEfmt " + bytes(20) + b"data" + len(pcm).to_bytes(4, "little")
sys.stdout.buffer.write(hdr + pcm)
"""


@pytest.fixture
def fake(tmp_path, monkeypatch):
    p = tmp_path / "espeak-ng"
    p.write_text(FAKE)
    p.chmod(p.stat().st_mode | stat.S_IEXEC)
    log = tmp_path / "log.json"
    monkeypatch.setenv("FAKE_LOG", str(log))
    # The provider passes a fixed minimal env; let the fake see test variables.
    real_run = espeak.subprocess.run

    def run(argv, **kw):
        if "env" in kw:
            kw["env"] = None
        return real_run(argv, **kw)

    monkeypatch.setattr(espeak.subprocess, "run", run)
    original = REGISTRY["tts"]["local"]
    register("tts", "local", lambda s: LocalEspeak(binary=str(p)))
    yield log
    register("tts", "local", original)


def client():
    s = Settings(stt_provider="local", tts_provider="local", extraction_provider="rules",
                 allow_external=False, whisper_model_dir="/nonexistent")
    return TestClient(create_app(s), raise_server_exceptions=False)


@pytest.mark.parametrize("locale,voice", [("en-IN", "en-gb"), ("ml-IN", "ml"), ("hi-IN", "hi")])
def test_speak_returns_wav_with_fixed_args_and_stdin(fake, locale, voice):
    text = "--help -m <speak>hello</speak> $(rm -rf /)"
    r = client().post("/v1/speak", json={"text": text, "locale": locale})
    assert r.status_code == 200
    assert r.headers["content-type"] == "audio/wav"
    assert r.headers["cache-control"] == "no-store"
    assert r.content[:4] == b"RIFF"
    call = json.loads(fake.read_text())
    assert call["argv"] == ["-v", voice, "-s", "140", "--stdin", "--stdout"]
    assert call["stdin"] == text


def test_health_reports_tts_ready_when_voices_installed(fake):
    h = client().get("/health").json()
    assert (h["tts"]["provider"], h["tts"]["state"]) == ("espeak-ng", "ready")
    caps = client().get("/v1/capabilities").json()
    assert caps["tts"]["locales"] == ["en-IN", "ml-IN", "hi-IN"]


def test_missing_voice_means_unavailable(fake, monkeypatch):
    monkeypatch.setenv("FAKE_VOICES", "en-gb hi")
    c = client()
    assert c.get("/health").json()["tts"]["state"] == "unavailable"
    r = c.post("/v1/speak", json={"text": "hi", "locale": "en-IN"})
    assert r.status_code == 503
    assert ErrorEnvelope.model_validate(r.json()).error.code == "PROVIDER_UNAVAILABLE"


def test_missing_binary_means_unavailable():
    original = REGISTRY["tts"]["local"]
    register("tts", "local", lambda s: LocalEspeak(binary="/nonexistent/espeak-ng"))
    try:
        c = client()
        assert c.get("/health").json()["tts"]["state"] == "unavailable"
        assert c.post("/v1/speak", json={"text": "hi", "locale": "en-IN"}).status_code == 503
    finally:
        register("tts", "local", original)


@pytest.mark.parametrize("body,status,code", [
    ({"text": "", "locale": "en-IN"}, 422, "INVALID_INPUT"),
    ({"text": "x" * 501, "locale": "en-IN"}, 422, "INVALID_INPUT"),
    ({"text": "hi", "locale": "ta-IN"}, 422, "INVALID_INPUT"),
    ({"text": "hi", "locale": "en-IN", "voice": "x"}, 422, "INVALID_INPUT"),
    ({"text": "\u0007​ ", "locale": "en-IN"}, 422, "INVALID_INPUT"),
])
def test_rejects_invalid_requests(fake, body, status, code):
    r = client().post("/v1/speak", json=body)
    assert r.status_code == status
    env = ErrorEnvelope.model_validate(r.json())
    assert env.error.code == code
    assert r.headers["cache-control"] == "no-store"


def test_rejects_non_json_and_oversized_body(fake):
    c = client()
    assert c.post("/v1/speak", content=b"text=hi", headers={"content-type": "text/plain"}).status_code == 415
    big = json.dumps({"text": "x" * 9000, "locale": "en-IN"})
    assert c.post("/v1/speak", content=big, headers={"content-type": "application/json"}).status_code == 413


@pytest.mark.parametrize("mode", ["fail", "garbage"])
def test_engine_failure_is_sanitized(fake, monkeypatch, mode):
    monkeypatch.setenv("FAKE_MODE", mode)
    r = client().post("/v1/speak", json={"text": "secret patient text", "locale": "en-IN"})
    assert r.status_code == 500
    assert "secret" not in r.text
    assert ErrorEnvelope.model_validate(r.json()).error.retryable is True


def test_clean_text_keeps_indic_joiners_and_drops_controls():
    assert clean_text("a\u0007b​c") == "a b c"
    assert clean_text("ന്‍മ") == "ന്‍മ"
    assert clean_text("  one\n two  ") == "one two"


@pytest.mark.skipif(shutil.which("espeak-ng") is None, reason="real eSpeak NG not installed (runs in the API image)")
@pytest.mark.parametrize("locale", ["en-IN", "ml-IN", "hi-IN"])
def test_real_espeak_synthesizes(locale):
    text = {"en-IN": "Hello, I am Ayu.", "ml-IN": "നമസ്കാരം, ഞാൻ ആയു.", "hi-IN": "नमस्ते, मैं आयु हूँ।"}[locale]
    r = client().post("/v1/speak", json={"text": text, "locale": locale})
    assert r.status_code == 200
    wav = r.content
    assert wav[:4] == b"RIFF" and wav[8:12] == b"WAVE"
    rate = struct.unpack("<I", wav[24:28])[0]
    assert rate == 22050
    assert len(wav) > 44 + rate  # more than half a second of 16-bit audio
