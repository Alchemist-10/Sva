import { cpLen, type Evidence, NoteProposal, type TranscriptRevision } from "@sva/contracts";
import type { z } from "zod";

export type NoteProposal = z.infer<typeof NoteProposal>;
export type NoteKind = NoteProposal["noteKind"];

export const NOTE_KINDS: Record<NoteKind, string> = {
  lifestyle: "Lifestyle advice",
  patient_statement: "Patient's own statement",
  uncertain: "Uncertain or unresolved instruction",
};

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
export function noteBlockers(t: TranscriptRevision, kind: NoteKind | "", e: Evidence | null): string[] {
  const out: string[] = [];
  if (!e) out.push("Select the exact words in the transcript, then press Use selected words.");
  else if (cpLen(e.quote) > NOTE_MAX) out.push(`Select ${NOTE_MAX} characters or fewer for one note.`);
  if (!kind) out.push("Choose what kind of note this is.");
  if (e && kind === "patient_statement" && t.segments.find((s) => s.id === e.segmentId)?.speaker !== "patient")
    out.push(explainNote(PATIENT_LABEL_NEEDED));
  return out;
}

const EXPLAIN: [RegExp, string][] = [
  [/patient-labeled/, "Label the paragraph as Patient in the transcript to keep it as the patient's own statement."],
  [/quote does not match|different transcript revision|unknown segment|current transcript revision/, "The selected text no longer matches the transcript. Select it again."],
  [/another profile/, "This note belongs to another profile. Nothing was saved."],
];

export const explainNote = (msg: string) => EXPLAIN.find(([re]) => re.test(msg))?.[1] ?? "This note couldn't be kept. Nothing was saved.";
