"""Environment configuration. Every value has a keyless default; no .env is read."""

import os
from dataclasses import dataclass


def _flag(name: str) -> bool:
    return os.environ.get(name, "false").strip().lower() == "true"


@dataclass(frozen=True)
class Settings:
    stt_provider: str
    tts_provider: str
    extraction_provider: str
    allow_external: bool
    whisper_model_dir: str


def load() -> Settings:
    return Settings(
        stt_provider=os.environ.get("STT_PROVIDER", "local"),
        tts_provider=os.environ.get("TTS_PROVIDER", "local"),
        extraction_provider=os.environ.get("EXTRACTION_PROVIDER", "rules"),
        allow_external=_flag("ALLOW_EXTERNAL_PROVIDERS"),
        whisper_model_dir=os.environ.get("WHISPER_MODEL_DIR", "/models/whisper-base"),
    )
