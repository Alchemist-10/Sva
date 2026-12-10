"""Sva wire and evidence contracts, version 1.

Mirrored exactly by contracts/ts/src/index.ts. Both runtimes are checked
against the shared fixtures in contracts/fixtures. Every key is required;
absence of a clinical value is expressed explicitly (null or status
"missing"), never by omitting a key. Unknown keys are rejected.
"""

from __future__ import annotations

import datetime as dt
from typing import TYPE_CHECKING, Annotated, Any, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    model_validator,
)

SCHEMA_VERSION = "1.0"

UUID_RE = r"^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$"
DATE_RE = r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"
INSTANT_RE = r"^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](\.[0-9]{1,3})?Z$"
MAX_SAFE_INT = 2**53 - 1
TIME_RE = r"^([01][0-9]|2[0-3]):[0-5][0-9]$"
TZ_RE = r"^(UTC|[A-Za-z]+(/[A-Za-z0-9_+-]+)+)$"


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False, frozen=True)


def _valid_date(v: str) -> str:
    dt.date.fromisoformat(v[:10])
    return v


Uuid = Annotated[str, StringConstraints(pattern=UUID_RE)]
LocalDate = Annotated[str, StringConstraints(pattern=DATE_RE)]
Instant = Annotated[str, StringConstraints(pattern=INSTANT_RE), AfterValidator(_valid_date)]
LocalTime = Annotated[str, StringConstraints(pattern=TIME_RE)]
Timezone = Annotated[str, StringConstraints(pattern=TZ_RE, max_length=64)]
ShortText = Annotated[str, StringConstraints(min_length=1, max_length=200)]
Revision = Annotated[int, Field(ge=1, le=MAX_SAFE_INT)]
NonNegInt = Annotated[int, Field(ge=0, le=MAX_SAFE_INT)]

Locale = Literal["en-IN", "ml-IN", "hi-IN"]
TranscriptSource = Literal["local", "cloud", "fixture", "manual"]
SpeechSource = Literal["local", "cloud", "fixture"]
ProcessingMode = Literal["local", "cloud"]
Speaker = Literal["unknown", "doctor", "patient"]
AttributionSource = Literal["none", "user_labeled"]
Weekday = Literal["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
Frequency = Literal["daily", "twice_daily", "weekly"]

ErrorCode = Literal[
    "INVALID_INPUT", "CONSENT_REQUIRED", "UNSUPPORTED_MEDIA", "AUDIO_TOO_LONG",
    "NO_SPEECH", "MODEL_UNAVAILABLE", "PROVIDER_TIMEOUT", "PROVIDER_UNAVAILABLE",
    "UNSUPPORTED_LOCALE", "EXTRACTION_UNCERTAIN", "BUSY", "INTERNAL_ERROR",
]
WarningCode = Literal[
    "POSSIBLE_SILENCE", "LOW_TRANSCRIPT_QUALITY", "LOCALE_UNCERTAIN",
    "OVERLAPPING_SPEECH_POSSIBLE", "UNSUPPORTED_PHRASE", "AMBIGUOUS_VALUE", "TRUNCATED",
]
UncertaintyFlag = Literal[
    "SPEAKER_UNKNOWN", "AMBIGUOUS_NUMBER", "UNSUPPORTED_SCHEDULE",
    "MISSING_CRITICAL_FIELD", "CONFLICT", "LOW_TRANSCRIPT_QUALITY",
]
CandidateState = Literal["draft", "needs_review", "verified", "applied", "rejected"]
VerificationMethod = Literal["prescription_checked", "clinician_confirmed"]

CANDIDATE_TRANSITIONS: dict[str, tuple[str, ...]] = {
    "draft": ("needs_review", "rejected"),
    "needs_review": ("verified", "rejected"),
    "verified": ("applied", "needs_review", "rejected"),
    "applied": (),
    "rejected": (),
}

CRITICAL_FIELDS: dict[str, tuple[str, ...]] = {
    "medication": ("name", "strength", "dose", "frequency", "weekday", "mealTiming", "explicitTimes", "startDate"),
    "follow_up": ("date", "time", "facility"),
    "measurement_task": ("metric", "frequency", "timing"),
    "note": (),
}


def can_transition(src: str, dst: str) -> bool:
    return dst in CANDIDATE_TRANSITIONS.get(src, ())


def cp_len(s: str) -> int:
    return len(s)


# ---------------------------------------------------------------- errors


class ErrorBody(Strict):
    code: ErrorCode
    message: ShortText
    retryable: bool

    @model_validator(mode="after")
    def _single_line(self) -> ErrorBody:
        if "\n" in self.message or "\r" in self.message:
            raise ValueError("error message must be a single line")
        return self


class ErrorEnvelope(Strict):
    error: ErrorBody
    requestId: Uuid


# ---------------------------------------------------------------- health / capabilities


class ProviderStatus(Strict):
    provider: Literal["faster-whisper", "piper", "espeak-ng", "rules", "sarvam", "llm", "none"]
    mode: Literal["local", "cloud", "none"]
    state: Literal["ready", "starting", "unavailable", "disabled"]


class Health(Strict):
    schemaVersion: Literal["1.0"]
    status: Literal["ready", "starting", "unavailable"]
    stt: ProviderStatus
    tts: ProviderStatus
    extraction: ProviderStatus

    @model_validator(mode="after")
    def _ready_matches(self) -> Health:
        all_ready = all(p.state == "ready" for p in (self.stt, self.tts, self.extraction))
        if self.status == "ready" and not all_ready:
            raise ValueError("status ready requires every mandatory provider ready")
        return self


class Limits(Strict):
    maxUploadBytes: Annotated[int, Field(ge=1, le=20 * 1024 * 1024)]
    maxConsultationSeconds: Annotated[int, Field(ge=1, le=120)]
    maxCommandSeconds: Annotated[int, Field(ge=1, le=30)]
    maxSpeakChars: Annotated[int, Field(ge=1, le=500)]


class SpeechCapability(Strict):
    status: ProviderStatus
    locales: list[Locale]


class Capabilities(Strict):
    schemaVersion: Literal["1.0"]
    stt: SpeechCapability
    tts: SpeechCapability
    extraction: ProviderStatus
    fixturesAvailable: bool
    externalProvidersAllowed: bool
    limits: Limits

    @model_validator(mode="after")
    def _cloud_needs_flag(self) -> Capabilities:
        clouds = [p for p in (self.stt.status, self.tts.status, self.extraction) if p.mode == "cloud" and p.state != "disabled"]
        if clouds and not self.externalProvidersAllowed:
            raise ValueError("cloud provider enabled while external providers are disallowed")
        return self


# ---------------------------------------------------------------- speech


class TranscribeMetadata(Strict):
    """JSON `metadata` part of the multipart POST /v1/transcribe request."""

    purpose: Literal["consultation", "command"]
    sessionId: Uuid
    localeHint: Locale | None
    processing: ProcessingMode
    participantAttestation: bool
    externalProcessingConsent: bool

    @model_validator(mode="after")
    def _consent(self) -> TranscribeMetadata:
        if self.purpose == "consultation" and not self.participantAttestation:
            raise ValueError("consultation capture requires all-participants attestation")
        if self.processing == "cloud" and not self.externalProcessingConsent:
            raise ValueError("cloud processing requires separate external consent")
        return self


class TranscriptSegment(Strict):
    id: Uuid
    text: Annotated[str, StringConstraints(min_length=1, max_length=5000)]
    startMs: NonNegInt | None
    endMs: NonNegInt | None
    speaker: Speaker
    attributionSource: AttributionSource

    @model_validator(mode="after")
    def _timing_and_attribution(self) -> TranscriptSegment:
        if (self.startMs is None) != (self.endMs is None):
            raise ValueError("startMs and endMs must both be null or both set")
        if self.startMs is not None and self.endMs is not None and self.endMs < self.startMs:
            raise ValueError("endMs before startMs")
        if (self.speaker == "unknown") != (self.attributionSource == "none"):
            raise ValueError("a known speaker requires user labeling; unknown speaker has no attribution")
        return self


class SpeechWarning(Strict):
    code: WarningCode
    segmentId: Uuid | None


def _unique_ids(segments: list[TranscriptSegment]) -> None:
    ids = [s.id for s in segments]
    if len(ids) != len(set(ids)):
        raise ValueError("duplicate segment id")


class TranscribeResponse(Strict):
    schemaVersion: Literal["1.0"]
    requestId: Uuid
    source: SpeechSource
    localeDetected: Locale | None
    durationMs: NonNegInt | None
    segments: list[TranscriptSegment]
    warnings: list[SpeechWarning]

    @model_validator(mode="after")
    def _no_inferred_speaker(self) -> TranscribeResponse:
        _unique_ids(self.segments)
        if any(s.speaker != "unknown" for s in self.segments):
            raise ValueError("speech providers must not attribute speakers")
        return self


class SpeakRequest(Strict):
    text: Annotated[str, StringConstraints(min_length=1, max_length=500)]
    locale: Locale


# ---------------------------------------------------------------- transcript revisions


class TranscriptRevision(Strict):
    """Client-held transcript. revision starts at 1 and increments on every edit."""

    consultationId: Uuid
    profileId: Uuid
    revision: Revision
    source: TranscriptSource
    locale: Locale
    segments: Annotated[list[TranscriptSegment], Field(min_length=1)]

    @model_validator(mode="after")
    def _ids(self) -> TranscriptRevision:
        _unique_ids(self.segments)
        return self


# ---------------------------------------------------------------- evidence and fields


class Evidence(Strict):
    """Exact transcript span. Offsets are Unicode code points, endChar exclusive."""

    segmentId: Uuid
    revision: Revision
    startChar: NonNegInt
    endChar: NonNegInt
    quote: Annotated[str, StringConstraints(min_length=1, max_length=1000)]

    @model_validator(mode="after")
    def _span(self) -> Evidence:
        if self.endChar - self.startChar != cp_len(self.quote):
            raise ValueError("span length must equal quote length in code points")
        return self


FieldStatus = Literal["present", "missing", "ambiguous"]
FieldOrigin = Literal["extraction", "user_edit"]


class _FieldBase(Strict):
    status: FieldStatus
    origin: FieldOrigin
    evidence: Evidence | None

    if TYPE_CHECKING:
        value: Any

    @model_validator(mode="after")
    def _status(self):
        v = self.value
        if self.status == "present" and v is None:
            raise ValueError("present field needs a value")
        if self.status != "present" and v is not None:
            raise ValueError("missing or ambiguous field must not carry a value")
        if self.status == "missing" and self.evidence is not None:
            raise ValueError("missing field has no evidence")
        if self.status == "present" and self.origin == "extraction" and self.evidence is None:
            raise ValueError("extracted value requires evidence")
        return self


class Quantity(Strict):
    value: Annotated[float, Field(gt=0)]
    unit: Annotated[str, StringConstraints(min_length=1, max_length=32)]
    raw: ShortText


class MealTiming(Strict):
    relation: Literal["before", "after", "with"]
    meal: Literal["breakfast", "lunch", "dinner", "food"]


class TextField(_FieldBase):
    value: ShortText | None


class QuantityField(_FieldBase):
    value: Quantity | None


class FrequencyField(_FieldBase):
    value: Frequency | None


class WeekdayField(_FieldBase):
    value: Weekday | None


class MealTimingField(_FieldBase):
    value: MealTiming | None


class TimesField(_FieldBase):
    value: Annotated[list[LocalTime], Field(min_length=1, max_length=4)] | None


class DateField(_FieldBase):
    value: LocalDate | None

    @model_validator(mode="after")
    def _real_date(self) -> DateField:
        if self.value is not None:
            _valid_date(self.value)
        return self


class TimeField(_FieldBase):
    value: LocalTime | None


# ---------------------------------------------------------------- candidates


class _ProposalBase(Strict):
    id: Uuid
    uncertainty: list[UncertaintyFlag]


class MedicationProposal(_ProposalBase):
    kind: Literal["medication"]
    name: TextField
    strength: QuantityField
    dose: QuantityField
    frequency: FrequencyField
    weekday: WeekdayField
    mealTiming: MealTimingField
    explicitTimes: TimesField
    startDate: DateField


class FollowUpProposal(_ProposalBase):
    kind: Literal["follow_up"]
    date: DateField
    time: TimeField
    facility: TextField


class MeasurementTaskProposal(_ProposalBase):
    kind: Literal["measurement_task"]
    metric: TextField
    frequency: FrequencyField
    timing: TextField


class NoteProposal(_ProposalBase):
    kind: Literal["note"]
    noteKind: Literal["lifestyle", "patient_statement", "uncertain"]
    text: ShortText
    evidence: Evidence


Proposal = Annotated[
    MedicationProposal | FollowUpProposal | MeasurementTaskProposal | NoteProposal,
    Field(discriminator="kind"),
]


def proposal_fields(p) -> list[tuple[str, _FieldBase]]:
    return [(k, getattr(p, k)) for k in CRITICAL_FIELDS[p.kind]]


def proposal_evidence(p) -> list[Evidence]:
    if p.kind == "note":
        return [p.evidence]
    return [f.evidence for _, f in proposal_fields(p) if f.evidence is not None]


PassageIndex = Annotated[int, Field(ge=0, lt=100)]


class AnswerQuery(Strict):
    text: Annotated[str, StringConstraints(min_length=1, max_length=240)]
    candidates: Annotated[list[PassageIndex], Field(min_length=1, max_length=100)]


class QuestionMatchesRequest(Strict):
    questions: Annotated[list[AnswerQuery], Field(min_length=1, max_length=10)]
    passages: Annotated[
        list[Annotated[str, StringConstraints(min_length=1, max_length=1000)]],
        Field(min_length=1, max_length=100),
    ]

    @model_validator(mode="after")
    def _valid_candidates(self) -> QuestionMatchesRequest:
        if any(len(set(query.candidates)) != len(query.candidates)
               or max(query.candidates) >= len(self.passages) for query in self.questions):
            raise ValueError("candidate indexes must refer to distinct passages")
        return self


class QuestionMatchesResponse(Strict):
    matches: Annotated[list[PassageIndex | None], Field(min_length=1, max_length=10)]


class ExtractRequest(Strict):
    sessionId: Uuid
    revision: Revision
    locale: Locale
    segments: Annotated[list[TranscriptSegment], Field(min_length=1)]
    sessionLocalDate: LocalDate
    timezone: Timezone

    @model_validator(mode="after")
    def _check(self) -> ExtractRequest:
        _unique_ids(self.segments)
        _valid_date(self.sessionLocalDate)
        return self


class ExtractResponse(Strict):
    schemaVersion: Literal["1.0"]
    requestId: Uuid
    revision: Revision
    mode: Literal["rules", "llm"]
    candidates: list[Proposal]
    warnings: list[SpeechWarning]

    @model_validator(mode="after")
    def _check(self) -> ExtractResponse:
        for c in self.candidates:
            if c.kind != "note" and any(f.origin != "extraction" for _, f in proposal_fields(c)):
                raise ValueError("extractor output cannot claim user edits")
            if any(e.revision != self.revision for e in proposal_evidence(c)):
                raise ValueError("evidence revision differs from extracted revision")
        return self


class Verification(Strict):
    method: VerificationMethod
    verifiedAt: Instant
    attestedFields: list[str]


class CandidateRecord(Strict):
    """Client-side review record wrapping an extractor or manual proposal."""

    profileId: Uuid
    consultationId: Uuid
    version: Revision
    state: CandidateState
    attribution: Speaker
    attributionSource: AttributionSource
    proposal: Proposal
    verification: Verification | None

    @model_validator(mode="after")
    def _check(self) -> CandidateRecord:
        if (self.attribution == "unknown") != (self.attributionSource == "none"):
            raise ValueError("a known speaker requires user labeling")
        verified = self.state in ("verified", "applied")
        if verified != (self.verification is not None):
            raise ValueError("verification is required exactly for verified or applied states")
        if verified:
            _check_verifiable(self)
        return self


def _check_verifiable(r: CandidateRecord) -> None:
    p = r.proposal
    if p.kind == "note":
        raise ValueError("notes are kept for review and cannot be verified into the plan")
    if r.attribution != "doctor":
        raise ValueError("only instructions attributed to the clinician can be verified")
    fields = dict(proposal_fields(p))
    if any(f.status == "ambiguous" for f in fields.values()):
        raise ValueError("ambiguous field blocks verification")
    if set(p.uncertainty) & {"CONFLICT", "UNSUPPORTED_SCHEDULE"}:
        raise ValueError("conflicting or unsupported instructions stay pending")
    if r.verification is None or set(r.verification.attestedFields) != set(fields):
        raise ValueError("every critical field must be individually attested")
    need = {"medication": ["name", "dose", "frequency"], "follow_up": ["date"], "measurement_task": ["metric", "frequency"]}[p.kind]
    if p.kind == "medication":
        slots = {"daily": 1, "twice_daily": 2, "weekly": 1}.get(p.frequency.value or "")
        if p.explicitTimes.value is not None and len(p.explicitTimes.value) != slots:
            raise ValueError("explicit times must match the frequency")
        if p.frequency.value == "twice_daily" and p.explicitTimes.status != "present":
            raise ValueError("twice daily needs explicit slots")
        if p.frequency.value == "weekly":
            need.append("weekday")
        if p.mealTiming.status != "present" and p.explicitTimes.status != "present":
            raise ValueError("medication timing is required")
    if any(fields[k].status != "present" for k in need):
        raise ValueError("missing critical field blocks verification")


class ConsultationReview(Strict):
    """Persisted review document binding candidates to one transcript revision."""

    consultationId: Uuid
    profileId: Uuid
    transcript: TranscriptRevision
    candidates: list[CandidateRecord]

    @model_validator(mode="after")
    def _check(self) -> ConsultationReview:
        t = self.transcript
        if t.profileId != self.profileId or t.consultationId != self.consultationId:
            raise ValueError("transcript belongs to another profile or consultation")
        texts = {s.id: s.text for s in t.segments}
        speakers = {s.id: s.speaker for s in t.segments}
        for c in self.candidates:
            if c.profileId != self.profileId or c.consultationId != self.consultationId:
                raise ValueError("candidate belongs to another profile or consultation")
            for e in proposal_evidence(c.proposal):
                check_evidence(e, t.revision, texts)
                if c.state in ("verified", "applied") and speakers[e.segmentId] != "doctor":
                    raise ValueError("verified evidence must come from a clinician-labeled segment")
        ids = [c.proposal.id for c in self.candidates]
        if len(ids) != len(set(ids)):
            raise ValueError("duplicate candidate id")
        return self


def check_evidence(e: Evidence, revision: int, texts: dict[str, str]) -> None:
    if e.revision != revision:
        raise ValueError("evidence from a different transcript revision")
    if e.segmentId not in texts:
        raise ValueError("evidence references an unknown segment")
    if e.endChar > cp_len(texts[e.segmentId]) or texts[e.segmentId][e.startChar:e.endChar] != e.quote:
        raise ValueError("evidence quote does not match transcript span")


# ---------------------------------------------------------------- intents

IntentName = Literal[
    "QUERY_TODAY", "QUERY_NEXT_APPOINTMENT", "QUERY_CONSULTATION", "LOG_DOSE",
    "SNOOZE_REMINDER", "LOG_OBSERVATION", "LOG_SYMPTOM", "START_CONSULTATION",
    "SWITCH_PROFILE", "CONFIRM_ACTION", "CANCEL_ACTION", "UNSUPPORTED", "URGENT_HELP",
]
Clarification = Literal[
    "WHICH_DOSE", "WHICH_PROFILE", "UNIT_REQUIRED", "METRIC_REQUIRED",
    "TIME_REQUIRED", "ONSET_REQUIRED", "REPHRASE",
]
DaySlot = Literal["morning", "afternoon", "evening", "night"]
RefId = Annotated[str, StringConstraints(pattern=r"^[a-z0-9]{1,8}$")]


class AllowedRef(Strict):
    ref: RefId
    label: ShortText


class PendingContext(Strict):
    intent: IntentName
    awaiting: Literal["confirmation", "disambiguation", "unit", "metric", "time", "onset"]


class IntentRequest(Strict):
    sessionId: Uuid
    utterance: Annotated[str, StringConstraints(min_length=1, max_length=500)]
    locale: Locale
    pending: PendingContext | None
    allowed: Annotated[list[AllowedRef], Field(max_length=10)]


class NoSlots(Strict):
    pass


class LogDoseSlots(Strict):
    ref: RefId | None
    daySlot: DaySlot | None
    medicationRaw: ShortText | None


class SnoozeSlots(Strict):
    minutes: Annotated[int, Field(ge=1, le=1440)] | None


class ObservationSlots(Strict):
    metricRaw: ShortText | None
    value: float | None
    valueRaw: ShortText | None
    unit: ShortText | None


class SymptomSlots(Strict):
    description: ShortText
    onsetRaw: ShortText | None


class SwitchProfileSlots(Strict):
    profileRaw: ShortText | None


class UnsupportedSlots(Strict):
    reason: Literal["clinical_advice", "dose_change", "out_of_scope", "unrecognized"]


class _IntentBase(Strict):
    clarification: Clarification | None


class QueryToday(_IntentBase):
    intent: Literal["QUERY_TODAY"]
    slots: NoSlots


class QueryNextAppointment(_IntentBase):
    intent: Literal["QUERY_NEXT_APPOINTMENT"]
    slots: NoSlots


class QueryConsultation(_IntentBase):
    intent: Literal["QUERY_CONSULTATION"]
    slots: NoSlots


class StartConsultation(_IntentBase):
    intent: Literal["START_CONSULTATION"]
    slots: NoSlots


class ConfirmAction(_IntentBase):
    intent: Literal["CONFIRM_ACTION"]
    slots: NoSlots


class CancelAction(_IntentBase):
    intent: Literal["CANCEL_ACTION"]
    slots: NoSlots


class UrgentHelp(_IntentBase):
    intent: Literal["URGENT_HELP"]
    slots: NoSlots


class LogDose(_IntentBase):
    intent: Literal["LOG_DOSE"]
    slots: LogDoseSlots


class SnoozeReminder(_IntentBase):
    intent: Literal["SNOOZE_REMINDER"]
    slots: SnoozeSlots


class LogObservation(_IntentBase):
    intent: Literal["LOG_OBSERVATION"]
    slots: ObservationSlots

    @model_validator(mode="after")
    def _unit(self) -> LogObservation:
        if self.slots.value is not None and self.slots.unit is None and self.clarification is None:
            raise ValueError("a value without an explicit unit must request clarification")
        return self


class LogSymptom(_IntentBase):
    intent: Literal["LOG_SYMPTOM"]
    slots: SymptomSlots


class SwitchProfile(_IntentBase):
    intent: Literal["SWITCH_PROFILE"]
    slots: SwitchProfileSlots


class Unsupported(_IntentBase):
    intent: Literal["UNSUPPORTED"]
    slots: UnsupportedSlots


IntentResult = Annotated[
    QueryToday | QueryNextAppointment | QueryConsultation | LogDose | SnoozeReminder | LogObservation | LogSymptom | StartConsultation | SwitchProfile | ConfirmAction | CancelAction | Unsupported | UrgentHelp,
    Field(discriminator="intent"),
]


class IntentResponse(Strict):
    schemaVersion: Literal["1.0"]
    requestId: Uuid
    result: IntentResult


SCHEMAS: dict[str, type[BaseModel]] = {
    m.__name__: m
    for m in (
        ErrorEnvelope, Health, Capabilities, TranscribeMetadata, TranscribeResponse,
        SpeakRequest, TranscriptRevision, Evidence, ExtractRequest, ExtractResponse,
        QuestionMatchesRequest, QuestionMatchesResponse,
        CandidateRecord, ConsultationReview, IntentRequest, IntentResponse,
    )
}
