import type { TranscriptSegment } from "@sva/contracts";
import { MAX_SEGMENT_CHARS, MAX_SEGMENTS } from "./model";

// Removes control and bidi-override characters (kept: newline, tab, ZWJ/ZWNJ for Indic scripts).
export function cleanText(s: string): string {
  return s
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f‎‏‪-‮⁦-⁩﻿]/g, "")
    .trim();
}

export function newSegment(text: string): TranscriptSegment {
  return { id: crypto.randomUUID(), text, startMs: null, endMs: null, speaker: "unknown", attributionSource: "none" };
}

export type ParseResult = { ok: true; segments: TranscriptSegment[] } | { ok: false; error: string };

// One segment per paragraph (blank-line separated); a single paragraph becomes one segment.
export function segmentsFromText(raw: string): ParseResult {
  const parts = cleanText(raw)
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return { ok: false, error: "Type or paste the transcript first." };
  if (parts.length > MAX_SEGMENTS) return { ok: false, error: `Use at most ${MAX_SEGMENTS} paragraphs.` };
  if (parts.some((p) => [...p].length > MAX_SEGMENT_CHARS))
    return { ok: false, error: `Each paragraph can have at most ${MAX_SEGMENT_CHARS} characters.` };
  return { ok: true, segments: parts.map(newSegment) };
}

// Edited segment keeps its id; user-chosen speaker labels are marked user_labeled.
export function editSegment(seg: TranscriptSegment, text: string, speaker: TranscriptSegment["speaker"]): TranscriptSegment {
  return {
    ...seg,
    text: cleanText(text),
    speaker,
    attributionSource: speaker === "unknown" ? "none" : "user_labeled",
  };
}

export const sameSegments = (a: TranscriptSegment[], b: TranscriptSegment[]) =>
  a.length === b.length && a.every((s, i) => s.id === b[i].id && s.text === b[i].text && s.speaker === b[i].speaker);
