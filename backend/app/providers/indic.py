"""Local IndicConformer (ONNX int8, CPU) for Malayalam and Hindi. Whisper stays for en-IN and auto-detect.

The model has no timestamps, so audio is recognized in fixed chunks and each chunk becomes one segment.
"""

from __future__ import annotations

import asyncio
import os
import uuid
from concurrent.futures import Future, ThreadPoolExecutor
from pathlib import Path
from time import monotonic
from typing import TYPE_CHECKING, Any, Literal, Protocol, cast

from sva_contracts import SCHEMA_VERSION, Locale, TranscribeResponse, TranscriptSegment

from .whisper import SAMPLE_RATE, SpeechFailure, busy, decode_audio, timed_out

if TYPE_CHECKING:
    class Asr(Protocol):
        def recognize(self, samples: Any, *, sample_rate: int = ...) -> str: ...

# shortcut: hard 20 s cuts can split a word at the boundary, upgrade to VAD-based segmentation.
CHUNK_SAMPLES = 20 * SAMPLE_RATE
MODELS: dict[Locale, str] = {"ml-IN": "indicconformer-ml", "hi-IN": "indicconformer-hi"}
FILES = ("config.json", "model.int8.onnx", "vocab.txt")


def _load_models(base_dir: str) -> dict[Locale, Asr] | None:
    paths = {locale: Path(base_dir) / folder for locale, folder in MODELS.items()}
    if not all((path / file).is_file() for path in paths.values() for file in FILES):
        return None
    try:
        # ONNX Runtime must not send telemetry; set before its first import.
        os.environ["ORT_DISABLE_TELEMETRY"] = "1"
        import onnx_asr

        return cast(
            "dict[Locale, Asr]",
            {
                locale: onnx_asr.load_model("nemo-conformer-ctc", str(path), quantization="int8")
                for locale, path in paths.items()
            },
        )
    except (OSError, RuntimeError, ValueError):
        return None


def _recognize(models: dict[Locale, Asr], locale: Locale, samples, deadline: float) -> list[TranscriptSegment]:
    model = models[locale]
    segments: list[TranscriptSegment] = []
    for start in range(0, len(samples), CHUNK_SAMPLES):
        if monotonic() >= deadline:
            raise timed_out()
        end = min(start + CHUNK_SAMPLES, len(samples))
        text = model.recognize(samples[start:end], sample_rate=SAMPLE_RATE)
        if not text.strip():
            continue
        segments.append(TranscriptSegment(
            id=str(uuid.uuid4()), text=text, startMs=round(start * 1000 / SAMPLE_RATE),
            endMs=round(end * 1000 / SAMPLE_RATE), speaker="unknown", attributionSource="none",
        ))
    return segments


def _transcribe(
    models: dict[Locale, Asr], audio: bytes, media_type: str, max_seconds: int, locale: Locale, deadline: float
) -> TranscribeResponse:
    samples = decode_audio(audio, media_type, max_seconds, deadline)
    segments = _recognize(models, locale, samples, deadline) if samples.any() else []
    if not segments:
        raise SpeechFailure("NO_SPEECH", "No clear speech was found. Try recording again or enter the transcript.", 422)
    return TranscribeResponse(
        schemaVersion=SCHEMA_VERSION, requestId=str(uuid.uuid4()), source="local", localeDetected=None,
        durationMs=round(len(samples) * 1000 / SAMPLE_RATE), segments=segments, warnings=[],
    )


class LocalIndic:
    def __init__(self, base_dir: str):
        self._base_dir = base_dir
        self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="sva-indic")
        self._load: Future[dict[Locale, Asr] | None] | None = None
        self._job: Future[TranscribeResponse] | None = None

    def start(self) -> None:
        if self._load is None:
            self._load = self._executor.submit(_load_models, self._base_dir)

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
        self, audio: bytes, media_type: str, max_seconds: int, locale: Locale, deadline: float
    ) -> TranscribeResponse:
        if self.state() != "ready" or self._load is None:
            raise SpeechFailure("MODEL_UNAVAILABLE", "The local speech model is unavailable. Try again shortly.", 503, True)
        if self.is_busy():
            raise busy()
        models = self._load.result()
        assert models is not None
        # A timed-out native call keeps the slot until its worker actually returns.
        self._job = self._executor.submit(_transcribe, models, audio, media_type, max_seconds, locale, deadline)
        return await asyncio.wrap_future(self._job)
