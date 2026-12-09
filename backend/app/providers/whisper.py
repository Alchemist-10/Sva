"""Local Whisper inference with one worker and bounded, in-memory audio decoding."""

from __future__ import annotations

import asyncio
import math
import os
import uuid
from concurrent.futures import Future, ThreadPoolExecutor
from io import BytesIO
from pathlib import Path
from time import monotonic
from typing import TYPE_CHECKING, Literal

import av
import numpy as np
from av.error import FFmpegError
from numpy.typing import NDArray

from sva_contracts import (
    SCHEMA_VERSION,
    ErrorCode,
    Locale,
    SpeechWarning,
    TranscribeResponse,
    TranscriptSegment,
)

if TYPE_CHECKING:
    from faster_whisper import WhisperModel

SAMPLE_RATE = 16_000
MEDIA_FORMATS = {
    "audio/webm": "matroska,webm",
    "audio/ogg": "ogg",
    "audio/wav": "wav",
    "audio/x-wav": "wav",
    "audio/mp4": "mov",
    "audio/x-m4a": "mov",
}
LANGUAGES: dict[Locale, str] = {"en-IN": "en", "ml-IN": "ml", "hi-IN": "hi"}
LOCALES: dict[str, Locale] = {language: locale for locale, language in LANGUAGES.items()}
# Decoding is greedy at temperature 0 with no fallback, so the same clip gives the same
# transcript and a looping decode is not retried at higher temperatures. New tokens per
# 30 s window are bounded by the clip length: correct Malayalam fixture text is up to
# 35 tokens per second, so 64 + 60 per second leaves room while a 3 s clip cannot run
# to the model's 448 token limit. 440 keeps the 3 token prompt within that limit.
MAX_NEW_TOKENS = 440
TOKENS_PER_SECOND = 60


def token_budget(sample_count: int) -> int:
    window = min(sample_count, 30 * SAMPLE_RATE)
    return min(MAX_NEW_TOKENS, 64 + math.ceil(TOKENS_PER_SECOND * window / SAMPLE_RATE))


class SpeechFailure(Exception):
    def __init__(self, code: ErrorCode, message: str, status: int, retryable: bool = False):
        super().__init__(message)
        self.code = code
        self.status = status
        self.retryable = retryable


def timed_out() -> SpeechFailure:
    return SpeechFailure("PROVIDER_TIMEOUT", "Transcription took too long. Try a shorter clip.", 504, True)


def busy() -> SpeechFailure:
    return SpeechFailure("BUSY", "Voice processing is busy. Try again shortly.", 429, True)


def unsupported_media() -> SpeechFailure:
    return SpeechFailure("UNSUPPORTED_MEDIA", "Upload a valid WebM, Ogg, WAV or MP4 audio clip.", 415)


def decode_audio(audio: bytes, media_type: str, max_seconds: int, deadline: float) -> NDArray[np.float32]:
    """Decode only an allowed audio container. Stop before retaining excess decoded samples."""
    chunks: list[NDArray[np.int16]] = []
    sample_count = 0
    resampler = av.AudioResampler(format="s16", layout="mono", rate=SAMPLE_RATE)
    try:
        with av.open(BytesIO(audio), mode="r", format=MEDIA_FORMATS[media_type]) as container:
            if len(container.streams) != 1 or len(container.streams.audio) != 1:
                raise unsupported_media()

            def append_frames(frames: list[av.AudioFrame]) -> None:
                nonlocal sample_count
                for frame in frames:
                    sample_count += frame.samples
                    if sample_count > max_seconds * SAMPLE_RATE:
                        raise SpeechFailure("AUDIO_TOO_LONG", "Record a shorter clip.", 413)
                    chunks.append(frame.to_ndarray()[0])

            for frame in container.decode(audio=0):
                if monotonic() >= deadline:
                    raise timed_out()
                append_frames(resampler.resample(frame))
            append_frames(resampler.resample(None))
    except (FFmpegError, ValueError, OverflowError) as exc:
        raise unsupported_media() from exc

    if not chunks:
        raise unsupported_media()
    return np.concatenate(chunks).astype(np.float32) / 32768.0


def _load_model(model_dir: str) -> WhisperModel | None:
    # The bundled tokenizer prevents faster-whisper from trying a remote tokenizer fallback.
    path = Path(model_dir)
    if not all((path / file).is_file() for file in ("config.json", "model.bin", "tokenizer.json", "vocabulary.txt")):
        return None
    try:
        # Whisper's voice-activity detector must initialize ONNX Runtime without telemetry.
        os.environ["ORT_DISABLE_TELEMETRY"] = "1"
        from faster_whisper import WhisperModel

        return WhisperModel(str(path), device="cpu", compute_type="int8", local_files_only=True, cpu_threads=4)
    except (OSError, RuntimeError, ValueError):
        return None


class LocalWhisper:
    name: Literal["faster-whisper"] = "faster-whisper"
    mode: Literal["local"] = "local"

    def __init__(self, model_dir: str):
        self._model_dir = model_dir
        self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="sva-whisper")
        self._load: Future[WhisperModel | None] | None = None
        self._job: Future[TranscribeResponse] | None = None

    def start(self) -> None:
        if self._load is None:
            self._load = self._executor.submit(_load_model, self._model_dir)

    def close(self) -> None:
        self._executor.shutdown(wait=False, cancel_futures=True)

    def state(self) -> Literal["starting", "unavailable", "ready"]:
        if self._load is None or self._load.cancelled():
            return "unavailable"
        if not self._load.done():
            return "starting"
        return "ready" if self._load.exception() is None and self._load.result() is not None else "unavailable"

    def is_busy(self) -> bool:
        return self._job is not None and not self._job.done()

    async def transcribe(
        self, audio: bytes, media_type: str, max_seconds: int, locale_hint: Locale | None, deadline: float
    ) -> TranscribeResponse:
        if self.state() != "ready" or self._load is None:
            raise SpeechFailure("MODEL_UNAVAILABLE", "The local speech model is unavailable. Try again shortly.", 503, True)
        if self.is_busy():
            raise busy()
        model = self._load.result()
        assert model is not None
        # A timed-out native call keeps the slot until its worker actually returns.
        self._job = self._executor.submit(_transcribe, model, audio, media_type, max_seconds, locale_hint, deadline)
        return await asyncio.wrap_future(self._job)


def _transcribe(
    model: WhisperModel, audio: bytes, media_type: str, max_seconds: int, locale_hint: Locale | None, deadline: float
) -> TranscribeResponse:
    samples = decode_audio(audio, media_type, max_seconds, deadline)
    duration_ms = round(len(samples) * 1000 / SAMPLE_RATE)
    segments: list[TranscriptSegment] = []
    warnings: list[SpeechWarning] = []
    locale_detected = None
    if samples.any():
        if monotonic() >= deadline:
            raise timed_out()
        recognized, info = model.transcribe(
            samples,
            language=LANGUAGES.get(locale_hint) if locale_hint else None,
            task="transcribe",
            vad_filter=True,
            beam_size=1,
            condition_on_previous_text=False,
            temperature=0.0,
            max_new_tokens=token_budget(len(samples)),
        )
        if locale_hint is None:
            if info.language_probability >= 0.5:
                locale_detected = LOCALES.get(info.language)
            if locale_detected is None:
                warnings.append(SpeechWarning(code="LOCALE_UNCERTAIN", segmentId=None))
        for segment in recognized:
            if monotonic() >= deadline:
                raise timed_out()
            if not segment.text.strip():
                continue
            segment_id = str(uuid.uuid4())
            segments.append(TranscriptSegment(
                id=segment_id, text=segment.text, startMs=round(segment.start * 1000),
                endMs=round(segment.end * 1000), speaker="unknown", attributionSource="none",
            ))
            if segment.avg_logprob < -1.0:
                warnings.append(SpeechWarning(code="LOW_TRANSCRIPT_QUALITY", segmentId=segment_id))
    if not segments:
        raise SpeechFailure("NO_SPEECH", "No clear speech was found. Try recording again or enter the transcript.", 422)
    return TranscribeResponse(
        schemaVersion=SCHEMA_VERSION, requestId=str(uuid.uuid4()), source="local", localeDetected=locale_detected,
        durationMs=duration_ms, segments=segments, warnings=warnings,
    )
