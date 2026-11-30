"""#33: health content and audio never reach logs or stdout, and every reply is no-store.

Each endpoint gets a recognizable synthetic sentinel (text and audio bytes). The
app runs with every logger at DEBUG and stdout/stderr captured at the file
descriptor level, so subprocess output (eSpeak) is included too. Failure paths
put the sentinel into the provider's exception text to check it is not echoed.
"""

import io
import json
import logging
import stat
import time
import uuid
import wave
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

import app.main as main
from app.config import Settings
from app.providers import espeak, whisper
from app.providers.espeak import LocalEspeak
from app.providers.registry import REGISTRY, register

SENTINEL = "Zorbitol 731 milligram Quillmere"
AUDIO_MARK = b"SVAAUDIOSENTINEL"
SESSION = "00000002-0000-4000-8000-000000000002"
IDS = [f"0000000{i}-0000-4000-8000-00000000000{i}" for i in range(1, 4)]

FAKE_ESPEAK = r"""#!/usr/bin/env python3
import os, sys
if sys.argv[1:] == ["--voices"]:
    print("Pty Language       Age/Gender VoiceName          File                 Other Languages")
    for v in "en-gb hi ml".split():
        print(f" 5  {v}             --/M      x                  x")
    sys.exit(0)
text = sys.stdin.buffer.read()
if os.environ.get("FAKE_MODE") == "fail":
    sys.stderr.write("engine error near: " + text.decode())
    sys.exit(1)
pcm = b"\x00\x00" * 100
hdr = b"RIFF" + (36 + len(pcm)).to_bytes(4, "little") + b"WAVEfmt " + bytes(20) + b"data" + len(pcm).to_bytes(4, "little")
sys.stdout.buffer.write(hdr + pcm)
"""


def wav_with_mark() -> bytes:
    out = io.BytesIO()
    with wave.open(out, "wb") as audio:
        audio.setparams((1, 2, 16_000, 0, "NONE", "not compressed"))
        audio.writeframes(AUDIO_MARK * 2_000)
    return out.getvalue()


class Model:
    fail = False

    def transcribe(self, audio, **options):
        if self.fail:
            raise RuntimeError(f"decoder choked on {SENTINEL}")
        segment = SimpleNamespace(text=f" {SENTINEL}", start=0.1, end=0.8, avg_logprob=-0.2)
        return iter([segment]), SimpleNamespace(language="en", language_probability=0.9)


@pytest.fixture
def api(tmp_path, monkeypatch):
    for name in [None, "uvicorn", "uvicorn.error", "uvicorn.access", "fastapi", "httpx", "app"]:
        logging.getLogger(name).setLevel(logging.DEBUG)
    model = Model()
    monkeypatch.setattr(whisper, "_load_model", lambda path: model)
    binary = tmp_path / "espeak-ng"
    binary.write_text(FAKE_ESPEAK)
    binary.chmod(binary.stat().st_mode | stat.S_IEXEC)
    real_run = espeak.subprocess.run

    def run(argv, **kw):
        kw["env"] = None
        return real_run(argv, **kw)

    monkeypatch.setattr(espeak.subprocess, "run", run)
    original = REGISTRY["tts"]["local"]
    register("tts", "local", lambda s: LocalEspeak(binary=str(binary)))
    settings = Settings("local", "local", "rules", False, str(tmp_path))
    try:
        with TestClient(main.create_app(settings), raise_server_exceptions=False) as client:
            deadline = time.monotonic() + 2
            while client.get("/health").json()["stt"]["state"] != "ready":
                assert time.monotonic() < deadline
                time.sleep(0.01)
            yield client, model
    finally:
        register("tts", "local", original)


def transcribe(client):
    metadata = {"purpose": "consultation", "sessionId": str(uuid.uuid4()), "localeHint": None, "processing": "local",
                "participantAttestation": True, "externalProcessingConsent": False}
    return client.post("/v1/transcribe", data={"metadata": json.dumps(metadata)}, files={"audio": ("clip", wav_with_mark(), "audio/wav")})


def extract(client):
    seg = {"id": IDS[0], "text": f"Doctor said take {SENTINEL} after breakfast every day.", "startMs": None, "endMs": None,
           "speaker": "doctor", "attributionSource": "user_labeled"}
    body = {"sessionId": IDS[1], "revision": 1, "locale": "en-IN", "segments": [seg], "sessionLocalDate": "2026-11-30", "timezone": "Asia/Kolkata"}
    return client.post("/v1/extract", json=body)


def intent(client, text=f"What is due today {SENTINEL}"):
    return client.post("/v1/intent", json={"sessionId": SESSION, "utterance": text, "locale": "en-IN", "pending": None, "allowed": []})


def speak(client):
    return client.post("/v1/speak", json={"text": f"Take {SENTINEL} now.", "locale": "en-IN"})


def leaks(caplog, capfd) -> list[str]:
    out, err = capfd.readouterr()
    texts = [r.getMessage() + " " + repr(r.args) + " " + str(r.exc_info) for r in caplog.records] + [out, err]
    needles = [SENTINEL, "Zorbitol", "Quillmere", AUDIO_MARK.decode(), AUDIO_MARK.hex()]
    return [n for t in texts for n in needles if n in t]


def test_success_paths_log_nothing_and_are_no_store(api, caplog, capfd):
    client, _ = api
    caplog.set_level(logging.DEBUG)
    responses = {"transcribe": transcribe(client), "extract": extract(client), "intent": intent(client), "speak": speak(client)}
    for name, r in responses.items():
        assert r.status_code == 200, (name, r.status_code)
        assert r.headers["cache-control"] == "no-store", name
    # The sentinel round-trips in the bodies, so the check below is meaningful.
    assert SENTINEL in responses["transcribe"].text
    assert responses["speak"].headers["content-type"] == "audio/wav"
    assert leaks(caplog, capfd) == []


def test_failure_paths_log_nothing_echo_nothing_and_are_no_store(api, caplog, capfd, monkeypatch):
    client, model = api
    caplog.set_level(logging.DEBUG)
    model.fail = True
    monkeypatch.setenv("FAKE_MODE", "fail")
    responses = [
        transcribe(client),
        speak(client),
        intent(client, "x" * 5000 + SENTINEL),
        client.post("/v1/extract", content=f"{SENTINEL}".encode(), headers={"content-type": "application/json"}),
        client.post("/v1/intent", content=f"not json {SENTINEL}".encode(), headers={"content-type": "text/plain"}),
    ]
    for r in responses:
        assert r.status_code >= 400
        assert r.headers["cache-control"] == "no-store"
        assert SENTINEL not in r.text and "Zorbitol" not in r.text
    assert leaks(caplog, capfd) == []


def test_health_and_capabilities_are_no_store(api):
    client, _ = api
    for path in ["/livez", "/health", "/v1/capabilities"]:
        assert client.get(path).headers["cache-control"] == "no-store"


def test_the_leak_check_sees_planted_log_lines_and_output(caplog, capfd):
    caplog.set_level(logging.DEBUG)
    logging.getLogger("app").debug("utterance=%s", SENTINEL)
    print(AUDIO_MARK.hex())
    assert len(leaks(caplog, capfd)) >= 2
