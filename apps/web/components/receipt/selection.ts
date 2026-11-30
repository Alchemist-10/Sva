import type { Evidence, TranscriptRevision } from "@sva/contracts";
import { evidenceFromSelection } from "@/lib/plan/medication";

// The current text selection as Evidence, if it lies inside one transcript paragraph.
export function selectionIn(transcript: TranscriptRevision): Evidence | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  const el = (range.startContainer.parentElement ?? null)?.closest<HTMLElement>("[data-segment-id]");
  const endEl = (range.endContainer.parentElement ?? null)?.closest<HTMLElement>("[data-segment-id]");
  if (!el || el !== endEl) return null;
  const seg = transcript.segments.find((s) => s.id === el.dataset.segmentId);
  if (!seg) return null;
  const pre = document.createRange();
  pre.selectNodeContents(el);
  pre.setEnd(range.startContainer, range.startOffset);
  const start = pre.toString().length;
  return evidenceFromSelection(seg.text, start, start + range.toString().length, seg.id, transcript.revision);
}
