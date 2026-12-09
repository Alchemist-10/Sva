"""Local eSpeak NG text-to-speech (SPEC ADR-003).

Text reaches eSpeak on stdin with a fixed argv: no shell, no SSML (`-m` is
never passed), so user text cannot become a flag or markup. One synthesis
runs at a time; a second request gets BUSY instead of queueing.
"""

from __future__ import annotations

import asyncio
import shutil
import subprocess
import unicodedata
from dataclasses import dataclass, field
from typing import Literal

VOICES = {"en-IN": "en-gb", "ml-IN": "ml", "hi-IN": "hi"}
RATE_WPM = "140"
TIMEOUT_SECONDS = 15.0
MAX_WAV_BYTES = 8 * 1024 * 1024


class SpeakFailure(Exception):
    def __init__(self, code: str, message: str, status: int, retryable: bool):
        super().__init__(message)
        self.code, self.status, self.retryable = code, status, retryable


def clean_text(text: str) -> str:
    """Drop control and format characters except line breaks; collapse whitespace."""
    kept = "".join(c if c == "\n" or unicodedata.category(c)[0] != "C" or c in "‌‍" else " " for c in text)
    return " ".join(kept.split())


@dataclass
class LocalEspeak:
    binary: str = "espeak-ng"
    name: Literal["espeak-ng"] = "espeak-ng"
    mode: Literal["local"] = "local"
    _ready: bool | None = field(default=None, init=False)
    _slot: asyncio.Lock = field(default_factory=asyncio.Lock, init=False)

    def _path(self) -> str | None:
        return shutil.which(self.binary)

    def state(self) -> Literal["ready", "unavailable"]:
        if self._ready is None:
            self._ready = self._check_voices()
        return "ready" if self._ready else "unavailable"

    def _check_voices(self) -> bool:
        path = self._path()
        if path is None:
            return False
        try:
            out = subprocess.run([path, "--voices"], capture_output=True, timeout=10, check=True).stdout.decode("utf-8", "replace")
        except (OSError, subprocess.SubprocessError):
            return False
        names = {cols[1] for cols in (line.split() for line in out.splitlines()[1:]) if len(cols) > 1}
        return set(VOICES.values()) <= names

    def is_busy(self) -> bool:
        return self._slot.locked()

    async def synthesize(self, text: str, locale: str) -> bytes:
        voice = VOICES.get(locale)
        path = self._path()
        if voice is None:
            raise SpeakFailure("UNSUPPORTED_LOCALE", "This language is not supported for speech.", 422, False)
        if path is None or self.state() != "ready":
            raise SpeakFailure("PROVIDER_UNAVAILABLE", "Local speech is unavailable.", 503, True)
        spoken = clean_text(text)
        if not spoken:
            raise SpeakFailure("INVALID_INPUT", "There is no text to speak.", 422, False)
        if self._slot.locked():
            raise SpeakFailure("BUSY", "Ayu is already speaking. Try again in a moment.", 429, True)
        async with self._slot:
            return await asyncio.to_thread(self._run, path, voice, spoken)

    def _run(self, path: str, voice: str, text: str) -> bytes:
        try:
            r = subprocess.run(
                [path, "-v", voice, "-s", RATE_WPM, "--stdin", "--stdout"],
                input=text.encode("utf-8"),
                capture_output=True,
                timeout=TIMEOUT_SECONDS,
                check=True,
                env={"PATH": "/usr/bin:/bin", "LANG": "C.UTF-8"},
            )
        except subprocess.TimeoutExpired as e:
            raise SpeakFailure("PROVIDER_TIMEOUT", "Speech took too long. Try a shorter text.", 504, True) from e
        except (OSError, subprocess.CalledProcessError) as e:
            raise SpeakFailure("INTERNAL_ERROR", "Speech failed. Text is still shown.", 500, True) from e
        wav = r.stdout
        if len(wav) < 44 or wav[:4] != b"RIFF" or wav[8:12] != b"WAVE" or len(wav) > MAX_WAV_BYTES:
            raise SpeakFailure("INTERNAL_ERROR", "Speech failed. Text is still shown.", 500, True)
        return wav
