// Sva wire and evidence contracts, version 1.
// Mirrors contracts/python/sva_contracts/models.py exactly; both are checked
// against contracts/fixtures. Every key is required and unknown keys are
// rejected. Lengths and evidence offsets count Unicode code points, not
// UTF-16 units, so astral characters agree with Python.
import { z } from "zod";

export const SCHEMA_VERSION = "1.0" as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const DATE_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const INSTANT_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](\.[0-9]{1,3})?Z$/;
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const TIME_RE = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const TZ_RE = /^(UTC|[A-Za-z]+(\/[A-Za-z0-9_+-]+)+)$/;

export const cpLen = (s: string): number => Array.from(s).length;
export const cpSlice = (s: string, a: number, b: number): string => Array.from(s).slice(a, b).join("");

const text = (min: number, max: number) =>
  z.string().refine((s) => !LONE_SURROGATE.test(s) && cpLen(s) >= min && cpLen(s) <= max, `length must be ${min}..${max} code points`);

const isRealDate = (s: string): boolean => {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  const t = new Date(0);
  t.setUTCFullYear(y, m - 1, d);
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};

const Uuid = z.string().regex(UUID_RE);
const LocalDate = z.string().regex(DATE_RE).refine(isRealDate, "not a calendar date");
const Instant = z.string().regex(INSTANT_RE).refine(isRealDate, "not a calendar date");
const LocalTime = z.string().regex(TIME_RE);
const Timezone = z.string().max(64).regex(TZ_RE);
const ShortText = text(1, 200);
const Revision = z.number().int().min(1);
const NonNegInt = z.number().int().min(0);

export const Locale = z.enum(["en-IN", "ml-IN", "hi-IN"]);
export const TranscriptSource = z.enum(["local", "cloud", "fixture", "manual"]);
const SpeechSource = z.enum(["local", "cloud", "fixture"]);
const ProcessingMode = z.enum(["local", "cloud"]);
export const Speaker = z.enum(["unknown", "doctor", "patient"]);
const AttributionSource = z.enum(["none", "user_labeled"]);
const Weekday = z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);
const Frequency = z.enum(["daily", "twice_daily", "weekly"]);

export const ErrorCode = z.enum([
  "INVALID_INPUT", "CONSENT_REQUIRED", "UNSUPPORTED_MEDIA", "AUDIO_TOO_LONG",
  "NO_SPEECH", "MODEL_UNAVAILABLE", "PROVIDER_TIMEOUT", "PROVIDER_UNAVAILABLE",
  "UNSUPPORTED_LOCALE", "EXTRACTION_UNCERTAIN", "BUSY", "INTERNAL_ERROR",
]);
export const WarningCode = z.enum([
  "POSSIBLE_SILENCE", "LOW_TRANSCRIPT_QUALITY", "LOCALE_UNCERTAIN",
  "OVERLAPPING_SPEECH_POSSIBLE", "UNSUPPORTED_PHRASE", "AMBIGUOUS_VALUE", "TRUNCATED",
]);
export const UncertaintyFlag = z.enum([
  "SPEAKER_UNKNOWN", "AMBIGUOUS_NUMBER", "UNSUPPORTED_SCHEDULE",
  "MISSING_CRITICAL_FIELD", "CONFLICT", "LOW_TRANSCRIPT_QUALITY",
]);
export const CandidateState = z.enum(["draft", "needs_review", "verified", "applied", "rejected"]);
export type CandidateState = z.infer<typeof CandidateState>;
const VerificationMethod = z.enum(["prescription_checked", "clinician_confirmed"]);

export const CANDIDATE_TRANSITIONS: Record<CandidateState, readonly CandidateState[]> = {
  draft: ["needs_review", "rejected"],
  needs_review: ["verified", "rejected"],
  verified: ["applied", "needs_review", "rejected"],
  applied: [],
  rejected: [],
};

export const CRITICAL_FIELDS = {
  medication: ["name", "strength", "dose", "frequency", "weekday", "mealTiming", "explicitTimes", "startDate"],
  follow_up: ["date", "time", "facility"],
  measurement_task: ["metric", "frequency", "timing"],
  note: [],
} as const;

export const canTransition = (src: string, dst: string): boolean =>
  (CANDIDATE_TRANSITIONS[src as CandidateState] ?? []).includes(dst as CandidateState);

// ---------------------------------------------------------------- errors

export const ErrorEnvelope = z.strictObject({
  error: z
    .strictObject({ code: ErrorCode, message: ShortText, retryable: z.boolean() })
    .refine((e) => !/[\r\n]/.test(e.message), "error message must be a single line"),
  requestId: Uuid,
});

// ---------------------------------------------------------------- health / capabilities

const ProviderStatus = z.strictObject({
  provider: z.enum(["faster-whisper", "piper", "espeak-ng", "rules", "sarvam", "llm", "none"]),
  mode: z.enum(["local", "cloud", "none"]),
  state: z.enum(["ready", "starting", "unavailable", "disabled"]),
});

export const Health = z
  .strictObject({
    schemaVersion: z.literal("1.0"),
    status: z.enum(["ready", "starting", "unavailable"]),
    stt: ProviderStatus,
    tts: ProviderStatus,
    extraction: ProviderStatus,
  })
  .refine(
    (h) => h.status !== "ready" || [h.stt, h.tts, h.extraction].every((p) => p.state === "ready"),
    "status ready requires every mandatory provider ready",
  );

const SpeechCapability = z.strictObject({ status: ProviderStatus, locales: z.array(Locale) });

export const Capabilities = z
  .strictObject({
    schemaVersion: z.literal("1.0"),
    stt: SpeechCapability,
    tts: SpeechCapability,
    extraction: ProviderStatus,
    fixturesAvailable: z.boolean(),
    externalProvidersAllowed: z.boolean(),
    limits: z.strictObject({
      maxUploadBytes: z.number().int().min(1).max(20 * 1024 * 1024),
      maxConsultationSeconds: z.number().int().min(1).max(120),
      maxCommandSeconds: z.number().int().min(1).max(30),
      maxSpeakChars: z.number().int().min(1).max(500),
    }),
  })
  .refine(
    (c) =>
      c.externalProvidersAllowed ||
      ![c.stt.status, c.tts.status, c.extraction].some((p) => p.mode === "cloud" && p.state !== "disabled"),
    "cloud provider enabled while external providers are disallowed",
  );

// ---------------------------------------------------------------- speech

export const TranscribeMetadata = z
  .strictObject({
    purpose: z.enum(["consultation", "command"]),
    sessionId: Uuid,
    localeHint: Locale.nullable(),
    processing: ProcessingMode,
    participantAttestation: z.boolean(),
    externalProcessingConsent: z.boolean(),
  })
  .refine((m) => m.purpose !== "consultation" || m.participantAttestation, "consultation capture requires all-participants attestation")
  .refine((m) => m.processing !== "cloud" || m.externalProcessingConsent, "cloud processing requires separate external consent");

export const TranscriptSegment = z
  .strictObject({
    id: Uuid,
    text: text(1, 5000),
    startMs: NonNegInt.nullable(),
    endMs: NonNegInt.nullable(),
    speaker: Speaker,
    attributionSource: AttributionSource,
  })
  .refine((s) => (s.startMs === null) === (s.endMs === null), "startMs and endMs must both be null or both set")
  .refine((s) => s.startMs === null || s.endMs === null || s.endMs >= s.startMs, "endMs before startMs")
  .refine((s) => (s.speaker === "unknown") === (s.attributionSource === "none"), "a known speaker requires user labeling");
export type TranscriptSegment = z.infer<typeof TranscriptSegment>;

const SpeechWarning = z.strictObject({ code: WarningCode, segmentId: Uuid.nullable() });

const uniqueIds = (xs: { id: string }[]): boolean => new Set(xs.map((x) => x.id)).size === xs.length;

export const TranscribeResponse = z
  .strictObject({
    schemaVersion: z.literal("1.0"),
    requestId: Uuid,
    source: SpeechSource,
    localeDetected: Locale.nullable(),
    durationMs: NonNegInt.nullable(),
    segments: z.array(TranscriptSegment),
    warnings: z.array(SpeechWarning),
  })
  .refine((r) => uniqueIds(r.segments), "duplicate segment id")
  .refine((r) => r.segments.every((s) => s.speaker === "unknown"), "speech providers must not attribute speakers");

export const SpeakRequest = z.strictObject({ text: text(1, 500), locale: Locale });

// ---------------------------------------------------------------- transcript revisions

export const TranscriptRevision = z
  .strictObject({
    consultationId: Uuid,
    profileId: Uuid,
    revision: Revision,
    source: TranscriptSource,
    locale: Locale,
    segments: z.array(TranscriptSegment).min(1),
  })
  .refine((t) => uniqueIds(t.segments), "duplicate segment id");
export type TranscriptRevision = z.infer<typeof TranscriptRevision>;

// ---------------------------------------------------------------- evidence and fields

export const Evidence = z
  .strictObject({
    segmentId: Uuid,
    revision: Revision,
    startChar: NonNegInt,
    endChar: NonNegInt,
    quote: text(1, 1000),
  })
  .refine((e) => e.endChar - e.startChar === cpLen(e.quote), "span length must equal quote length in code points");
export type Evidence = z.infer<typeof Evidence>;

const FieldStatus = z.enum(["present", "missing", "ambiguous"]);
const FieldOrigin = z.enum(["extraction", "user_edit"]);

type FieldShape = { status: string; origin: string; evidence: Evidence | null; value: unknown };

const fieldProblem = (f: FieldShape): string | null => {
  if (f.status === "present" && f.value === null) return "present field needs a value";
  if (f.status !== "present" && f.value !== null) return "missing or ambiguous field must not carry a value";
  if (f.status === "missing" && f.evidence !== null) return "missing field has no evidence";
  if (f.status === "present" && f.origin === "extraction" && f.evidence === null) return "extracted value requires evidence";
  return null;
};

const field = <T extends z.ZodType>(value: T) =>
  z
    .strictObject({ status: FieldStatus, origin: FieldOrigin, evidence: Evidence.nullable(), value: value.nullable() })
    .superRefine((f, ctx) => {
      const p = fieldProblem(f as FieldShape);
      if (p) ctx.addIssue({ code: "custom", message: p });
    });

const Quantity = z.strictObject({
  value: z.number().finite().gt(0),
  unit: text(1, 32),
  raw: ShortText,
});
const MealTiming = z.strictObject({
  relation: z.enum(["before", "after", "with"]),
  meal: z.enum(["breakfast", "lunch", "dinner", "food"]),
});

const TextField = field(ShortText);
const QuantityField = field(Quantity);
const FrequencyField = field(Frequency);

// ---------------------------------------------------------------- candidates

const base = { id: Uuid, uncertainty: z.array(UncertaintyFlag) };

export const MedicationProposal = z.strictObject({
  ...base,
  kind: z.literal("medication"),
  name: TextField,
  strength: QuantityField,
  dose: QuantityField,
  frequency: FrequencyField,
  weekday: field(Weekday),
  mealTiming: field(MealTiming),
  explicitTimes: field(z.array(LocalTime).min(1).max(4)),
  startDate: field(LocalDate),
});
export const FollowUpProposal = z.strictObject({
  ...base,
  kind: z.literal("follow_up"),
  date: field(LocalDate),
  time: field(LocalTime),
  facility: TextField,
});
export const MeasurementTaskProposal = z.strictObject({
  ...base,
  kind: z.literal("measurement_task"),
  metric: TextField,
  frequency: FrequencyField,
  timing: TextField,
});
export const NoteProposal = z.strictObject({
  ...base,
  kind: z.literal("note"),
  noteKind: z.enum(["lifestyle", "patient_statement", "uncertain"]),
  text: ShortText,
  evidence: Evidence,
});

export const Proposal = z.discriminatedUnion("kind", [
  MedicationProposal,
  FollowUpProposal,
  MeasurementTaskProposal,
  NoteProposal,
]);
export type Proposal = z.infer<typeof Proposal>;

export const proposalFields = (p: Proposal): [string, FieldShape][] =>
  (CRITICAL_FIELDS[p.kind] as readonly string[]).map((k) => [k, (p as unknown as Record<string, FieldShape>)[k]]);

export const proposalEvidence = (p: Proposal): Evidence[] =>
  p.kind === "note"
    ? [p.evidence]
    : proposalFields(p).flatMap(([, f]) => (f.evidence ? [f.evidence] : []));

const PassageIndex = z.number().int().min(0).lt(100);
export const QuestionMatchesRequest = z.strictObject({
  questions: z.array(z.strictObject({
    text: text(1, 240),
    candidates: z.array(PassageIndex).min(1).max(100),
  })).min(1).max(10),
  passages: z.array(text(1, 1000)).min(1).max(100),
}).refine(({ questions, passages }) => questions.every(({ candidates }) =>
  new Set(candidates).size === candidates.length && candidates.every((index) => index < passages.length)),
  "candidate indexes must refer to distinct passages");
export const QuestionMatchesResponse = z.strictObject({
  matches: z.array(PassageIndex.nullable()).min(1).max(10),
});

export const ExtractRequest = z
  .strictObject({
    sessionId: Uuid,
    revision: Revision,
    locale: Locale,
    segments: z.array(TranscriptSegment).min(1),
    sessionLocalDate: LocalDate,
    timezone: Timezone,
  })
  .refine((r) => uniqueIds(r.segments), "duplicate segment id");

export const ExtractResponse = z
  .strictObject({
    schemaVersion: z.literal("1.0"),
    requestId: Uuid,
    revision: Revision,
    mode: z.enum(["rules", "llm"]),
    candidates: z.array(Proposal),
    warnings: z.array(SpeechWarning),
  })
  .refine(
    (r) => r.candidates.every((c) => proposalFields(c).every(([, f]) => f.origin === "extraction")),
    "extractor output cannot claim user edits",
  )
  .refine(
    (r) => r.candidates.every((c) => proposalEvidence(c).every((e) => e.revision === r.revision)),
    "evidence revision differs from extracted revision",
  );

const Verification = z.strictObject({
  method: VerificationMethod,
  verifiedAt: Instant,
  attestedFields: z.array(z.string()),
});

const REQUIRED_PRESENT = { medication: ["name", "dose", "frequency"], follow_up: ["date"], measurement_task: ["metric", "frequency"] };

const verifyProblem = (r: {
  attribution: string;
  proposal: Proposal;
  verification: z.infer<typeof Verification>;
}): string | null => {
  const p = r.proposal;
  if (p.kind === "note") return "notes are kept for review and cannot be verified into the plan";
  if (r.attribution !== "doctor") return "only instructions attributed to the clinician can be verified";
  const fields = Object.fromEntries(proposalFields(p));
  if (Object.values(fields).some((f) => f.status === "ambiguous")) return "ambiguous field blocks verification";
  if (p.uncertainty.some((u) => u === "CONFLICT" || u === "UNSUPPORTED_SCHEDULE"))
    return "conflicting or unsupported instructions stay pending";
  const attested = new Set(r.verification.attestedFields);
  const keys = Object.keys(fields);
  if (attested.size !== keys.length || !keys.every((k) => attested.has(k))) return "every critical field must be individually attested";
  const need = [...REQUIRED_PRESENT[p.kind]];
  if (p.kind === "medication") {
    const slots = p.frequency.value === null ? undefined : { daily: 1, twice_daily: 2, weekly: 1 }[p.frequency.value];
    if (p.explicitTimes.value !== null && p.explicitTimes.value.length !== slots) return "explicit times must match the frequency";
    if (p.frequency.value === "twice_daily" && p.explicitTimes.status !== "present") return "twice daily needs explicit slots";
    if (p.frequency.value === "weekly") need.push("weekday");
    if (p.mealTiming.status !== "present" && p.explicitTimes.status !== "present") return "medication timing is required";
  }
  if (need.some((k) => fields[k].status !== "present")) return "missing critical field blocks verification";
  return null;
};

export const CandidateRecord = z
  .strictObject({
    profileId: Uuid,
    consultationId: Uuid,
    version: Revision,
    state: CandidateState,
    attribution: Speaker,
    attributionSource: AttributionSource,
    proposal: Proposal,
    verification: Verification.nullable(),
  })
  .superRefine((r, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    if ((r.attribution === "unknown") !== (r.attributionSource === "none")) return fail("a known speaker requires user labeling");
    const verified = r.state === "verified" || r.state === "applied";
    if (verified !== (r.verification !== null)) return fail("verification is required exactly for verified or applied states");
    if (r.verification) {
      const p = verifyProblem({ ...r, verification: r.verification });
      if (p) fail(p);
    }
  });
export type CandidateRecord = z.infer<typeof CandidateRecord>;

export const evidenceProblem = (e: Evidence, revision: number, texts: Map<string, string>): string | null => {
  if (e.revision !== revision) return "evidence from a different transcript revision";
  const t = texts.get(e.segmentId);
  if (t === undefined) return "evidence references an unknown segment";
  if (e.endChar > cpLen(t) || cpSlice(t, e.startChar, e.endChar) !== e.quote) return "evidence quote does not match transcript span";
  return null;
};

export const ConsultationReview = z
  .strictObject({
    consultationId: Uuid,
    profileId: Uuid,
    transcript: TranscriptRevision,
    candidates: z.array(CandidateRecord),
  })
  .superRefine((r, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    const t = r.transcript;
    if (t.profileId !== r.profileId || t.consultationId !== r.consultationId)
      return fail("transcript belongs to another profile or consultation");
    const texts = new Map(t.segments.map((s) => [s.id, s.text]));
    const speakers = new Map(t.segments.map((s) => [s.id, s.speaker]));
    for (const c of r.candidates) {
      if (c.profileId !== r.profileId || c.consultationId !== r.consultationId)
        return fail("candidate belongs to another profile or consultation");
      for (const e of proposalEvidence(c.proposal)) {
        const p = evidenceProblem(e, t.revision, texts);
        if (p) return fail(p);
        if ((c.state === "verified" || c.state === "applied") && speakers.get(e.segmentId) !== "doctor")
          return fail("verified evidence must come from a clinician-labeled segment");
      }
    }
    if (!uniqueIds(r.candidates.map((c) => c.proposal))) fail("duplicate candidate id");
  });
export type ConsultationReview = z.infer<typeof ConsultationReview>;

// ---------------------------------------------------------------- intents

export const IntentName = z.enum([
  "QUERY_TODAY", "QUERY_NEXT_APPOINTMENT", "QUERY_CONSULTATION", "LOG_DOSE",
  "SNOOZE_REMINDER", "LOG_OBSERVATION", "LOG_SYMPTOM", "START_CONSULTATION",
  "SWITCH_PROFILE", "CONFIRM_ACTION", "CANCEL_ACTION", "UNSUPPORTED", "URGENT_HELP",
]);
const Clarification = z.enum([
  "WHICH_DOSE", "WHICH_PROFILE", "UNIT_REQUIRED", "METRIC_REQUIRED",
  "TIME_REQUIRED", "ONSET_REQUIRED", "REPHRASE",
]);
const DaySlot = z.enum(["morning", "afternoon", "evening", "night"]);
const RefId = z.string().regex(/^[a-z0-9]{1,8}$/);

export const IntentRequest = z.strictObject({
  sessionId: Uuid,
  utterance: text(1, 500),
  locale: Locale,
  pending: z
    .strictObject({
      intent: IntentName,
      awaiting: z.enum(["confirmation", "disambiguation", "unit", "metric", "time", "onset"]),
    })
    .nullable(),
  allowed: z.array(z.strictObject({ ref: RefId, label: ShortText })).max(10),
});

const intent = <N extends string, S extends z.ZodType>(name: N, slots: S) =>
  z.strictObject({ intent: z.literal(name), clarification: Clarification.nullable(), slots });
const NoSlots = z.strictObject({});

export const IntentResult = z.discriminatedUnion("intent", [
  intent("QUERY_TODAY", NoSlots),
  intent("QUERY_NEXT_APPOINTMENT", NoSlots),
  intent("QUERY_CONSULTATION", NoSlots),
  intent("LOG_DOSE", z.strictObject({ ref: RefId.nullable(), daySlot: DaySlot.nullable(), medicationRaw: ShortText.nullable() })),
  intent("SNOOZE_REMINDER", z.strictObject({ minutes: z.number().int().min(1).max(1440).nullable() })),
  intent(
    "LOG_OBSERVATION",
    z.strictObject({
      metricRaw: ShortText.nullable(),
      value: z.number().finite().nullable(),
      valueRaw: ShortText.nullable(),
      unit: ShortText.nullable(),
    }),
  ).refine(
    (o) => o.slots.value === null || o.slots.unit !== null || o.clarification !== null,
    "a value without an explicit unit must request clarification",
  ),
  intent("LOG_SYMPTOM", z.strictObject({ description: ShortText, onsetRaw: ShortText.nullable() })),
  intent("START_CONSULTATION", NoSlots),
  intent("SWITCH_PROFILE", z.strictObject({ profileRaw: ShortText.nullable() })),
  intent("CONFIRM_ACTION", NoSlots),
  intent("CANCEL_ACTION", NoSlots),
  intent("UNSUPPORTED", z.strictObject({ reason: z.enum(["clinical_advice", "dose_change", "out_of_scope", "unrecognized"]) })),
  intent("URGENT_HELP", NoSlots),
]);
export type IntentResult = z.infer<typeof IntentResult>;

export const IntentResponse = z.strictObject({
  schemaVersion: z.literal("1.0"),
  requestId: Uuid,
  result: IntentResult,
});

export const SCHEMAS = {
  ErrorEnvelope,
  Health,
  Capabilities,
  TranscribeMetadata,
  TranscribeResponse,
  SpeakRequest,
  TranscriptRevision,
  Evidence,
  ExtractRequest,
  ExtractResponse,
  QuestionMatchesRequest,
  QuestionMatchesResponse,
  CandidateRecord,
  ConsultationReview,
  IntentRequest,
  IntentResponse,
} as const;

export * from "./server/index";
export * from "./blood/compatibility";
