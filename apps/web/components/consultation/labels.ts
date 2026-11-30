import type { TranscriptSegment } from "@sva/contracts";
import type { ConsultationDraft } from "@/lib/consultation/model";

export const LOCALE_NAMES = { "en-IN": "English", "ml-IN": "മലയാളം", "hi-IN": "हिन्दी" } as const;
export const LANG = { "en-IN": "en", "ml-IN": "ml", "hi-IN": "hi" } as const;

export const sourceLabel = (d: Pick<ConsultationDraft, "source">) =>
  d.source === "fixture"
    ? "Demo fixture (fictional script)"
    : d.source === "local"
      ? "Recording, transcribed by Sva"
      : d.source === "cloud"
        ? "Recording, transcribed by Sarvam (cloud)"
        : "Manual entry";

export const retentionLabel = (d: Pick<ConsultationDraft, "retained">) =>
  d.retained ? "Kept on this device, not encrypted" : "Not kept: discarded when you reload or leave this page";

export function speakerLabel(s: Pick<TranscriptSegment, "speaker" | "attributionSource">): string {
  if (s.speaker === "unknown") return "Unknown speaker";
  const who = s.speaker === "doctor" ? "Doctor" : "Patient";
  return s.attributionSource === "user_labeled" ? `${who} (labeled by you)` : who;
}

export const formatTime = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
