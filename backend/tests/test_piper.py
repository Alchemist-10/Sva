import asyncio
import os
import struct
import threading
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.providers import piper as piper_mod
from app.providers.espeak import SpeakFailure
from app.providers.piper import VOICE_FILES, LocalPiper, LocalSpeech
from app.providers.registry import REGISTRY, register
from sva_contracts import ErrorEnvelope

TINY_PCM = b"\x00\x00" * 100


class FakeVoice:
    mode = "ok"
    gate: threading.Event | None = None
    loaded: list[str] = []
    calls: list[str] = []

    def __init__(self, stem: str):
        self.stem = stem

    @classmethod
    def load(cls, model, config_path=None):
        stem = Path(model).name.removesuffix(".onnx")
        if cls.mode == "broken-load" and stem.startswith("ml_IN"):
            raise RuntimeError("bad model")
        cls.loaded.append(stem)
        return cls(stem)

    def synthesize_wav(self, text, wav_file):
        FakeVoice.calls.append(text)
        if FakeVoice.gate is not None:
            FakeVoice.gate.wait(5)
        if FakeVoice.mode == "raise":
            raise RuntimeError(f"failed on {text}")
        if FakeVoice.mode == "garbage":
            wav_file._file.write(b"not audio")  # noqa: SLF001 - simulates a corrupt writer
            return
        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(22050)
        wav_file.writeframes(TINY_PCM * (50000 if FakeVoice.mode == "huge" else 1))


class FakeEspeak:
    name = "espeak-ng"
    mode = "local"

    def __init__(self, ready: bool = True):
        self.ready = ready
        self.calls: list[tuple[str, str]] = []

    def state(self):
        return "ready" if self.ready else "unavailable"

    def is_busy(self):
        return False

    async def synthesize(self, text, locale):
        self.calls.append((text, locale))
        return b"RIFF" + bytes(4) + b"WAVE" + bytes(32)


@pytest.fixture(autouse=True)
def fake_piper(monkeypatch):
    FakeVoice.mode, FakeVoice.gate, FakeVoice.loaded, FakeVoice.calls = "ok", None, [], []
    monkeypatch.setattr(piper_mod, "PiperVoice", FakeVoice)


ALL_STEMS = tuple(VOICE_FILES.values())


def voice_dir(tmp_path, stems=ALL_STEMS):
    for stem in stems:
        (tmp_path / f"{stem}.onnx").write_bytes(b"x")
        (tmp_path / f"{stem}.onnx.json").write_text("{}")
    return str(tmp_path)


def started(model_dir: str) -> LocalPiper:
    p = LocalPiper(model_dir)
    p.start()
    assert p._load is not None  # noqa: SLF001
    p._load.result(5)  # noqa: SLF001
    return p


def run(coro):
    return asyncio.run(coro)


def test_locale_to_voice_file_map(tmp_path):
    assert VOICE_FILES == {"en-IN": "en_GB-alba-medium", "ml-IN": "ml_IN-meera-medium", "hi-IN": "hi_IN-priyamvada-medium"}
    p = started(voice_dir(tmp_path))
    for locale, stem in VOICE_FILES.items():
        wav = run(p.synthesize("Hello", locale))
        assert wav[:4] == b"RIFF" and wav[8:12] == b"WAVE"
        assert stem in FakeVoice.loaded


def test_unknown_locale_is_unsupported(tmp_path):
    p = started(voice_dir(tmp_path))
    with pytest.raises(SpeakFailure) as e:
        run(p.synthesize("hi", "ta-IN"))
    assert (e.value.code, e.value.status, e.value.retryable) == ("UNSUPPORTED_LOCALE", 422, False)


@pytest.mark.parametrize("text", ["", "   ", "\u0007​ "])
def test_empty_or_control_text_is_invalid(tmp_path, text):
    p = started(voice_dir(tmp_path))
    with pytest.raises(SpeakFailure) as e:
        run(p.synthesize(text, "en-IN"))
    assert e.value.code == "INVALID_INPUT"
    assert FakeVoice.calls == []


def test_text_over_500_chars_is_invalid(tmp_path):
    p = started(voice_dir(tmp_path))
    with pytest.raises(SpeakFailure) as e:
        run(p.synthesize("x" * 501, "en-IN"))
    assert e.value.code == "INVALID_INPUT"


def test_second_concurrent_call_is_busy(tmp_path):
    p = started(voice_dir(tmp_path))
    speech = LocalSpeech(p, FakeEspeak())  # type: ignore[arg-type]
    FakeVoice.gate = threading.Event()

    async def both():
        first = asyncio.create_task(speech.synthesize("one", "en-IN"))
        await asyncio.sleep(0.05)
        with pytest.raises(SpeakFailure) as e:
            await speech.synthesize("two", "en-IN")
        assert FakeVoice.gate is not None
        FakeVoice.gate.set()
        return e.value, await first

    busy, (wav, engine) = run(both())
    assert (busy.code, busy.status, busy.retryable) == ("BUSY", 429, True)
    assert engine == "piper" and wav[:4] == b"RIFF"
    assert FakeVoice.calls == ["one"]


def test_timeout_is_provider_timeout_and_keeps_slot(tmp_path, monkeypatch):
    monkeypatch.setattr(piper_mod, "TIMEOUT_SECONDS", 0.05)
    p = started(voice_dir(tmp_path))
    FakeVoice.gate = threading.Event()
    with pytest.raises(SpeakFailure) as e:
        run(p.synthesize("slow", "en-IN"))
    assert (e.value.code, e.value.status, e.value.retryable) == ("PROVIDER_TIMEOUT", 504, True)
    assert p.is_busy()
    FakeVoice.gate.set()


@pytest.mark.parametrize("mode", ["garbage", "huge", "raise"])
def test_bad_output_is_internal_error_without_text(tmp_path, mode):
    p = started(voice_dir(tmp_path))
    FakeVoice.mode = mode
    with pytest.raises(SpeakFailure) as e:
        run(p.synthesize("secret patient text", "en-IN"))
    assert e.value.code == "INTERNAL_ERROR"
    assert "secret" not in str(e.value)


def test_falls_back_to_espeak_when_voice_missing(tmp_path):
    p = started(voice_dir(tmp_path, [VOICE_FILES["en-IN"], VOICE_FILES["hi-IN"]]))
    es = FakeEspeak()
    speech = LocalSpeech(p, es)  # type: ignore[arg-type]
    assert run(speech.synthesize("hello", "en-IN"))[1] == "piper"
    wav, engine = run(speech.synthesize("നമസ്കാരം", "ml-IN"))
    assert engine == "espeak" and es.calls == [("നമസ്കാരം", "ml-IN")]
    assert speech.name == "espeak-ng"


def test_falls_back_to_espeak_when_voice_fails_to_load(tmp_path):
    FakeVoice.mode = "broken-load"
    p = started(voice_dir(tmp_path))
    speech = LocalSpeech(p, FakeEspeak())  # type: ignore[arg-type]
    assert run(speech.synthesize("നമസ്കാരം", "ml-IN"))[1] == "espeak"


def test_falls_back_to_espeak_when_piper_throws(tmp_path):
    p = started(voice_dir(tmp_path))
    es = FakeEspeak()
    FakeVoice.mode = "raise"
    assert run(LocalSpeech(p, es).synthesize("hello", "hi-IN"))[1] == "espeak"  # type: ignore[arg-type]
    assert es.calls == [("hello", "hi-IN")]


def test_does_not_fall_back_on_invalid_input_or_locale(tmp_path):
    es = FakeEspeak()
    speech = LocalSpeech(started(voice_dir(tmp_path)), es)  # type: ignore[arg-type]
    for text, locale in (("\u0007", "en-IN"), ("hi", "ta-IN")):
        with pytest.raises(SpeakFailure):
            run(speech.synthesize(text, locale))
    assert es.calls == []


def test_state_and_name(tmp_path):
    full = LocalSpeech(started(voice_dir(tmp_path)), FakeEspeak(False))  # type: ignore[arg-type]
    assert (full.state(), full.name) == ("ready", "piper")
    none = LocalSpeech(started(str(tmp_path / "missing")), FakeEspeak(True))  # type: ignore[arg-type]
    assert (none.piper.state(), none.state(), none.name) == ("unavailable", "ready", "espeak-ng")
    dead = LocalSpeech(started(str(tmp_path / "missing")), FakeEspeak(False))  # type: ignore[arg-type]
    assert dead.state() == "unavailable"
    unstarted = LocalPiper(str(tmp_path))
    assert unstarted.state() == "unavailable"


def client(model_dir: str) -> TestClient:
    s = Settings(stt_provider="local", tts_provider="local", extraction_provider="rules",
                 allow_external=False, whisper_model_dir="/nonexistent", piper_model_dir=model_dir)
    return TestClient(create_app(s), raise_server_exceptions=False)


@pytest.fixture
def fake_espeak_registry():
    original = REGISTRY["tts"]["local"]
    es = FakeEspeak()
    register("tts", "local", lambda s: LocalSpeech(LocalPiper(s.piper_model_dir), es))  # type: ignore[arg-type]
    yield es
    register("tts", "local", original)


@pytest.mark.parametrize("locale", ["en-IN", "ml-IN", "hi-IN"])
def test_speak_route_reports_piper(tmp_path, fake_espeak_registry, locale):
    with client(voice_dir(tmp_path)) as c:
        r = c.post("/v1/speak", json={"text": "hello", "locale": locale})
        assert r.status_code == 200
        assert r.headers["content-type"] == "audio/wav"
        assert r.headers["x-sva-voice"] == "piper"
        assert c.get("/health").json()["tts"]["provider"] == "piper"


def test_speak_route_falls_back_when_model_dir_missing(tmp_path, fake_espeak_registry):
    with client(str(tmp_path / "missing")) as c:
        r = c.post("/v1/speak", json={"text": "hello", "locale": "ml-IN"})
        assert r.status_code == 200
        assert r.headers["x-sva-voice"] == "espeak"
        tts = c.get("/health").json()["tts"]
        assert (tts["provider"], tts["state"]) == ("espeak-ng", "ready")


def test_speak_route_error_hides_text(tmp_path, monkeypatch):
    original = REGISTRY["tts"]["local"]
    register("tts", "local", lambda s: LocalSpeech(LocalPiper(s.piper_model_dir), FakeEspeak(False)))  # type: ignore[arg-type]
    monkeypatch.setattr(piper_mod, "TIMEOUT_SECONDS", 0.05)
    FakeVoice.gate = threading.Event()
    try:
        with client(voice_dir(tmp_path)) as c:
            r = c.post("/v1/speak", json={"text": "secret patient text", "locale": "en-IN"})
            assert r.status_code == 504
            assert ErrorEnvelope.model_validate(r.json()).error.code == "PROVIDER_TIMEOUT"
            assert "secret" not in r.text
            busy = c.post("/v1/speak", json={"text": "again", "locale": "en-IN"})
            assert busy.status_code == 429
    finally:
        FakeVoice.gate.set()
        register("tts", "local", original)


REAL_DIR = os.environ.get("PIPER_MODEL_DIR", "/models/piper")


@pytest.mark.skipif(not Path(REAL_DIR).is_dir(), reason="Piper voices not present (runs in the API image)")
@pytest.mark.parametrize("locale", ["en-IN", "ml-IN", "hi-IN"])
def test_real_piper_synthesizes(locale, monkeypatch):
    from piper_tts import PiperVoice

    monkeypatch.setattr(piper_mod, "PiperVoice", PiperVoice)
    text = {"en-IN": "Hello, I am Ayu.", "ml-IN": "നമസ്കാരം, ഞാൻ ആയു.", "hi-IN": "नमस्ते, मैं आयु हूँ।"}[locale]
    p = started(REAL_DIR)
    wav = run(p.synthesize(text, locale))
    assert wav[:4] == b"RIFF" and wav[8:12] == b"WAVE"
    rate = struct.unpack("<I", wav[24:28])[0]
    assert len(wav) - 44 > rate  # more than 0.5 s of 16-bit mono audio
