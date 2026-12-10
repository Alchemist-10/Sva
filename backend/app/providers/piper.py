"""Local Piper text-to-speech with eSpeak NG as the last-resort fallback.

Piper runs in-process (ONNX on CPU), so text never reaches argv or a shell.
Voices load once in a worker thread at API startup. One synthesis runs at a
time; a second request gets BUSY instead of queueing, and a timed-out call
keeps the slot until its worker actually returns.
"""

from __future__ import annotations

import asyncio
import io
import wave
from concurrent.futures import Future, ThreadPoolExecutor
from pathlib import Path
from typing import Literal

from piper_tts import PiperVoice

from .espeak import (
    MAX_WAV_BYTES,
    TIMEOUT_SECONDS,
    LocalEspeak,
    SpeakFailure,
    clean_text,
)

# There is no en_IN Piper voice; en-IN speaks with the en_GB alba voice.
VOICE_FILES = {"en-IN": "en_GB-alba-medium", "ml-IN": "ml_IN-meera-medium", "hi-IN": "hi_IN-priyamvada-medium"}
MAX_CHARS = 500
Engine = Literal["piper", "espeak"]


def _failed() -> SpeakFailure:
    return SpeakFailure("INTERNAL_ERROR", "Speech failed. Text is still shown.", 500, True)


def _load_voices(model_dir: str) -> dict[str, PiperVoice]:
    voices: dict[str, PiperVoice] = {}
    for locale, stem in VOICE_FILES.items():
        model = Path(model_dir) / f"{stem}.onnx"
        config = Path(model_dir) / f"{stem}.onnx.json"
        if not (model.is_file() and config.is_file()):
            continue
        try:
            voices[locale] = PiperVoice.load(model, config_path=config)
        except Exception:  # noqa: BLE001 - a broken voice file leaves that locale to eSpeak
            continue
    return voices


def _synthesize(voice: PiperVoice, text: str) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wav_file:
        voice.synthesize_wav(text, wav_file)
    return buf.getvalue()


class LocalPiper:
    name: Literal["piper"] = "piper"
    mode: Literal["local"] = "local"

    def __init__(self, model_dir: str):
        self._model_dir = model_dir
        self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="sva-piper")
        self._load: Future[dict[str, PiperVoice]] | None = None
        self._job: Future[bytes] | None = None

    def start(self) -> None:
        if self._load is None:
            self._load = self._executor.submit(_load_voices, self._model_dir)

    def close(self) -> None:
        self._executor.shutdown(wait=False, cancel_futures=True)

    def _voices(self) -> dict[str, PiperVoice]:
        if self._load is None or not self._load.done() or self._load.cancelled() or self._load.exception() is not None:
            return {}
        return self._load.result()

    def state(self) -> Literal["starting", "unavailable", "ready"]:
        if self._load is not None and not self._load.done():
            return "starting"
        return "ready" if self._voices() else "unavailable"

    def locales(self) -> set[str]:
        return set(self._voices())

    def is_busy(self) -> bool:
        return self._job is not None and not self._job.done()

    async def synthesize(self, text: str, locale: str) -> bytes:
        if locale not in VOICE_FILES:
            raise SpeakFailure("UNSUPPORTED_LOCALE", "This language is not supported for speech.", 422, False)
        spoken = clean_text(text)
        if not spoken:
            raise SpeakFailure("INVALID_INPUT", "There is no text to speak.", 422, False)
        if len(spoken) > MAX_CHARS:
            raise SpeakFailure("INVALID_INPUT", "The text is too long to speak.", 422, False)
        voice = self._voices().get(locale)
        if voice is None:
            raise SpeakFailure("PROVIDER_UNAVAILABLE", "Local speech is unavailable.", 503, True)
        if self.is_busy():
            raise SpeakFailure("BUSY", "Ayu is already speaking. Try again in a moment.", 429, True)
        self._job = self._executor.submit(_synthesize, voice, spoken)
        try:
            wav = await asyncio.wait_for(asyncio.shield(asyncio.wrap_future(self._job)), TIMEOUT_SECONDS)
        except TimeoutError as e:
            raise SpeakFailure("PROVIDER_TIMEOUT", "Speech took too long. Try a shorter text.", 504, True) from e
        except Exception as e:  # noqa: BLE001 - native errors can carry input text; never pass them on
            raise _failed() from e
        if len(wav) < 44 or wav[:4] != b"RIFF" or wav[8:12] != b"WAVE" or len(wav) > MAX_WAV_BYTES:
            raise _failed()
        return wav


class LocalSpeech:
    """Piper first, eSpeak NG when Piper has no voice for the locale or fails."""

    mode: Literal["local"] = "local"

    def __init__(self, piper: LocalPiper, espeak: LocalEspeak):
        self.piper, self.espeak = piper, espeak

    @property
    def name(self) -> Literal["piper", "espeak-ng"]:
        return "piper" if self.piper.locales() == set(VOICE_FILES) else "espeak-ng"

    def start(self) -> None:
        self.piper.start()

    def close(self) -> None:
        self.piper.close()

    def state(self) -> Literal["starting", "unavailable", "ready"]:
        states = {self.piper.state(), self.espeak.state()}
        return "ready" if "ready" in states else "starting" if "starting" in states else "unavailable"

    def is_busy(self) -> bool:
        return self.piper.is_busy() or self.espeak.is_busy()

    async def synthesize(self, text: str, locale: str) -> tuple[bytes, Engine]:
        if self.is_busy():
            raise SpeakFailure("BUSY", "Ayu is already speaking. Try again in a moment.", 429, True)
        try:
            return await self.piper.synthesize(text, locale), "piper"
        except SpeakFailure as f:
            if f.code not in ("PROVIDER_UNAVAILABLE", "INTERNAL_ERROR"):
                raise
        return await self.espeak.synthesize(text, locale), "espeak"
