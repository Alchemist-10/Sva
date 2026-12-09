"""Opt-in Sarvam cloud speech-to-text. Only reached after the request's external-processing consent."""

from __future__ import annotations

import base64
import io
import re
import uuid
import wave
from time import monotonic
from typing import Literal

import httpx
import numpy as np
from numpy.typing import NDArray

from sva_contracts import (
    SCHEMA_VERSION,
    Locale,
    SpeechWarning,
    TranscribeResponse,
    TranscriptSegment,
)

from .whisper import SAMPLE_RATE, SpeechFailure, decode_audio, timed_out

API_URL = "https://api.sarvam.ai/speech-to-text"
MODEL = "saaras:v4"
# Sync REST accepts short clips only; 29 s keeps each request under the assumed 30 s cap.
CHUNK_SAMPLES = 29 * SAMPLE_RATE
LANGUAGES: dict[str, Locale] = {"en-IN": "en-IN", "ml-IN": "ml-IN", "hi-IN": "hi-IN"}
KEY_HEADER = "x-sarvam-key"
_KEY_FORMAT = re.compile(r"[!-~]{1,200}")
TTS_URL = "https://api.sarvam.ai/text-to-speech"
TTS_MODEL = "bulbul:v4-flash"
TTS_TIMEOUT_SECONDS = 15.0
MAX_TTS_WAV_BYTES = 5 * 1024 * 1024


def _wav16(samples: NDArray[np.float32]) -> bytes:
    pcm = (np.clip(samples, -1.0, 1.0) * 32767).astype("<i2")
    output = io.BytesIO()
    with wave.open(output, "wb") as audio:
        audio.setparams((1, 2, SAMPLE_RATE, 0, "NONE", "not compressed"))
        audio.writeframes(pcm.tobytes())
    return output.getvalue()


def _unavailable(retryable: bool) -> SpeechFailure:
    return SpeechFailure("PROVIDER_UNAVAILABLE", "External voice processing is unavailable. Try again or use local speech.", 503, retryable)


def request_key(headers, server_key: str) -> str:
    """The user's X-Sarvam-Key (kept in client memory) replaces the server key when non-empty. Never echoed."""
    supplied = headers.get(KEY_HEADER, "").strip()
    if not supplied:
        return server_key
    if _KEY_FORMAT.fullmatch(supplied) is None:
        raise SpeechFailure("INVALID_INPUT", "The Sarvam key is not in a valid format.", 400)
    return supplied


class SarvamSTT:
    name: Literal["sarvam"] = "sarvam"
    mode: Literal["cloud"] = "cloud"

    def __init__(self, api_key: str, transport: httpx.AsyncBaseTransport | None = None):
        self._api_key = api_key
        self._transport = transport  # test seam (httpx.MockTransport)

    async def transcribe(
        self, audio: bytes, media_type: str, max_seconds: int, locale_hint: Locale | None, deadline: float
    ) -> TranscribeResponse:
        samples = decode_audio(audio, media_type, max_seconds, deadline)
        segments: list[TranscriptSegment] = []
        language: str | None = None
        async with httpx.AsyncClient(transport=self._transport) as client:
            for offset in range(0, len(samples), CHUNK_SAMPLES):
                chunk = samples[offset:offset + CHUNK_SAMPLES]
                start_ms = round(offset * 1000 / SAMPLE_RATE)
                end_ms = round((offset + len(chunk)) * 1000 / SAMPLE_RATE)
                text, detected = await self._post(client, chunk, locale_hint, deadline)
                language = language or detected
                if text.strip():
                    segments.append(TranscriptSegment(
                        id=str(uuid.uuid4()), text=text, startMs=start_ms, endMs=end_ms,
                        speaker="unknown", attributionSource="none",
                    ))
        if not segments:
            raise SpeechFailure("NO_SPEECH", "No clear speech was found. Try recording again or enter the transcript.", 422)
        warnings: list[SpeechWarning] = []
        locale_detected = None
        if locale_hint is None:
            locale_detected = LANGUAGES.get(language or "")
            if locale_detected is None:
                warnings.append(SpeechWarning(code="LOCALE_UNCERTAIN", segmentId=None))
        return TranscribeResponse(
            schemaVersion=SCHEMA_VERSION, requestId=str(uuid.uuid4()), source="cloud", localeDetected=locale_detected,
            durationMs=round(len(samples) * 1000 / SAMPLE_RATE), segments=segments, warnings=warnings,
        )

    async def _post(
        self, client: httpx.AsyncClient, chunk: NDArray[np.float32], locale_hint: Locale | None, deadline: float
    ) -> tuple[str, str | None]:
        remaining = deadline - monotonic()
        if remaining <= 0:
            raise timed_out()
        data = {"model": MODEL, "mode": "transcribe", "language_code": locale_hint or "unknown"}
        files = {"file": ("clip.wav", _wav16(chunk), "audio/wav")}
        try:
            response = await client.post(
                API_URL, headers={"api-subscription-key": self._api_key}, data=data, files=files, timeout=remaining,
            )
        except httpx.TimeoutException as exc:
            raise timed_out() from exc
        except httpx.HTTPError as exc:
            # Transport errors can echo the request URL or headers; never surface their text.
            raise _unavailable(True) from exc
        if response.status_code in (401, 403):
            raise _unavailable(False)
        if response.status_code == 429 or response.status_code >= 500:
            raise _unavailable(True)
        if response.status_code >= 400:
            raise _unavailable(False)
        try:
            body = response.json()
            text, language = body["transcript"], body.get("language_code")
        except (ValueError, KeyError, TypeError) as exc:
            raise _unavailable(True) from exc
        if not isinstance(text, str) or not (language is None or isinstance(language, str)):
            raise _unavailable(True)
        return text, language


class SarvamTTS:
    """Opt-in Sarvam voice. Callers must check the per-request consent header before using it."""

    def __init__(self, api_key: str, transport: httpx.AsyncBaseTransport | None = None):
        self._api_key = api_key
        self._transport = transport  # test seam (httpx.MockTransport)

    async def synthesize(self, text: str, locale: Locale) -> bytes:
        payload = {"text": text, "language_code": locale, "model": TTS_MODEL, "speech_sample_rate": 22050, "output_audio_codec": "wav"}
        try:
            async with httpx.AsyncClient(transport=self._transport, timeout=TTS_TIMEOUT_SECONDS) as client:
                response = await client.post(TTS_URL, headers={"api-subscription-key": self._api_key}, json=payload)
        except httpx.HTTPError as exc:
            raise _unavailable(True) from exc
        if response.status_code != 200:
            raise _unavailable(response.status_code == 429 or response.status_code >= 500)
        try:
            audio = base64.b64decode(response.json()["audios"][0], validate=True)
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            raise _unavailable(True) from exc
        if len(audio) > MAX_TTS_WAV_BYTES or audio[:4] != b"RIFF" or audio[8:12] != b"WAVE":
            raise _unavailable(True)
        return audio
