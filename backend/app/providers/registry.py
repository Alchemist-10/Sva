"""Provider registration points.

Each capability (stt, tts, extraction) maps a configured name to a factory.
A provider reports its own state; nothing here claims readiness on its
behalf. Local speech uses Whisper for transcription and Piper, falling back to
eSpeak NG, for synthesis. Rules extraction (`providers/rules.py`) is deterministic and local. Cloud adapters are
`disabled` unless ALLOW_EXTERNAL_PROVIDERS=true, and are never a silent
fallback for a local provider.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Literal, Protocol

from sva_contracts import ProviderStatus

from ..config import Settings
from .espeak import LocalEspeak
from .piper import LocalPiper, LocalSpeech
from .rules import RulesExtractor
from .whisper import LocalWhisper

Capability = Literal["stt", "tts", "extraction"]
ProviderName = Literal["faster-whisper", "piper", "espeak-ng", "rules", "sarvam", "llm", "none"]
State = Literal["ready", "starting", "unavailable", "disabled"]


class Provider(Protocol):
    @property
    def name(self) -> ProviderName: ...

    @property
    def mode(self) -> Literal["local", "cloud", "none"]: ...

    def state(self) -> State: ...


@dataclass(frozen=True)
class Placeholder:
    """Registered but not implemented in this build."""

    name: ProviderName
    mode: Literal["local", "cloud", "none"]

    def state(self) -> State:
        return "unavailable"


@dataclass(frozen=True)
class Disabled:
    name: ProviderName
    mode: Literal["local", "cloud", "none"]

    def state(self) -> State:
        return "disabled"


Factory = Callable[[Settings], Provider]

REGISTRY: dict[Capability, dict[str, Factory]] = {
    "stt": {
        "local": lambda s: LocalWhisper(s.whisper_model_dir),
        "sarvam": lambda s: Placeholder("sarvam", "cloud") if s.allow_external else Disabled("sarvam", "cloud"),
    },
    "tts": {
        "local": lambda s: LocalSpeech(LocalPiper(s.piper_model_dir), LocalEspeak()),
        "sarvam": lambda s: Placeholder("sarvam", "cloud") if s.allow_external else Disabled("sarvam", "cloud"),
    },
    "extraction": {
        "rules": lambda s: RulesExtractor(),
        "llm": lambda s: Placeholder("llm", "cloud") if s.allow_external else Disabled("llm", "cloud"),
    },
}


def register(cap: Capability, name: str, factory: Factory) -> None:
    REGISTRY[cap][name] = factory


def resolve(cap: Capability, s: Settings) -> Provider:
    name = {"stt": s.stt_provider, "tts": s.tts_provider, "extraction": s.extraction_provider}[cap]
    factory = REGISTRY[cap].get(name)
    if factory is None:
        return Disabled("none", "none")
    return factory(s)


def status(p: Provider) -> ProviderStatus:
    return ProviderStatus(provider=p.name, mode=p.mode, state=p.state())
