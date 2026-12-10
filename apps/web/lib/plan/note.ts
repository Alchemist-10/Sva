import { cpLen, type Evidence, NoteProposal, type TranscriptRevision } from "@sva/contracts";
import type { z } from "zod";
import type { MessageKey } from "../i18n/messages";
import { createT, type TFunction } from "../i18n/t";

export type NoteProposal = z.infer<typeof NoteProposal>;
export type NoteKind = NoteProposal["noteKind"];

export const NOTE_KIND_KEYS: Record<NoteKind, MessageKey> = {
  lifestyle: "receipt.noteKind.lifestyle",
  patient_statement: "receipt.noteKind.patient_statement",
  uncertain: "receipt.noteKind.uncertain",
};
export const noteKindLabel = (k: NoteKind, tr: TFunction = createT("en-IN")): string => tr(NOTE_KIND_KEYS[k]);

// The note text is the exact quote, never a paraphrase, so it must fit the contract's 200 code points.
export const NOTE_MAX = 200;

export function buildNote(id: string, noteKind: NoteKind, evidence: Evidence, speaker: string) {
  return NoteProposal.safeParse({
    id,
    kind: "note",
    uncertainty: speaker === "unknown" ? ["SPEAKER_UNKNOWN"] : [],
    noteKind,
    text: evidence.quote,
    evidence,
  });
}

// A note is never verified: it stays needs_review and keeps the speaker exactly as labeled.
export function noteRecord(t: TranscriptRevision, p: NoteProposal) {
  const seg = t.segments.find((s) => s.id === p.evidence.segmentId);
  const speaker = seg?.speaker ?? "unknown";
  return {
    profileId: t.profileId,
    consultationId: t.consultationId,
    version: 1,
    state: "needs_review" as const,
    attribution: speaker,
    attributionSource: speaker === "unknown" ? ("none" as const) : ("user_labeled" as const),
    proposal: p,
    verification: null,
  };
}

export const PATIENT_LABEL_NEEDED = "a patient statement needs a patient-labeled paragraph";

// Reasons the note can't be kept yet, in plain language. Empty list = ready.
export function noteBlockers(t: TranscriptRevision, kind: NoteKind | "", e: Evidence | null, tr: TFunction = createT("en-IN")): string[] {
  const out: string[] = [];
  if (!e) out.push(tr("receipt.note.selectButton"));
  else if (cpLen(e.quote) > NOTE_MAX) out.push(tr("receipt.note.maxChars", { max: NOTE_MAX }));
  if (!kind) out.push(tr("receipt.note.chooseKind"));
  if (e && kind === "patient_statement" && t.segments.find((s) => s.id === e.segmentId)?.speaker !== "patient")
    out.push(explainNote(PATIENT_LABEL_NEEDED, tr));
  return out;
}

const EXPLAIN: [RegExp, MessageKey][] = [
  [/patient-labeled/, "receipt.explain.notePatient"],
  [/quote does not match|different transcript revision|unknown segment|current transcript revision/, "receipt.explain.staleText"],
  [/another profile/, "receipt.explain.noteOther"],
];

export const explainNote = (msg: string, tr: TFunction = createT("en-IN")) =>
  tr(EXPLAIN.find(([re]) => re.test(msg))?.[1] ?? "receipt.explain.noteFallback");
