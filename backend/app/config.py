"""Environment configuration. Every value has a keyless default; no .env is read."""

import os
from dataclasses import dataclass, field


def _flag(name: str) -> bool:
    return os.environ.get(name, "false").strip().lower() == "true"


@dataclass(frozen=True)
class Settings:
    stt_provider: str
    tts_provider: str
    extraction_provider: str
    allow_external: bool
    whisper_model_dir: str
    # repr=False: the key must never appear in a logged or printed Settings.
    sarvam_api_key: str = field(default="", repr=False)
    # Base directory holding indicconformer-ml/ and indicconformer-hi/.
    indic_model_dir: str = "/models"

    @property
    def cloud_stt_available(self) -> bool:
        return self.allow_external and bool(self.sarvam_api_key)


def load() -> Settings:
    return Settings(
        stt_provider=os.environ.get("STT_PROVIDER", "local"),
        tts_provider=os.environ.get("TTS_PROVIDER", "local"),
        extraction_provider=os.environ.get("EXTRACTION_PROVIDER", "rules"),
        allow_external=_flag("ALLOW_EXTERNAL_PROVIDERS"),
        whisper_model_dir=os.environ.get("WHISPER_MODEL_DIR", "/models/whisper-base"),
        sarvam_api_key=os.environ.get("SARVAM_API_KEY", "").strip(),
        indic_model_dir=os.environ.get("INDIC_MODEL_DIR", "/models"),
    )
