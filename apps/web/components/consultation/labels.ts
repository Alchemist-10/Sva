import type { TranscriptSegment } from "@sva/contracts";
import type { ConsultationDraft } from "@/lib/consultation/model";
import { createT, type TFunction } from "@/lib/i18n/t";
import type { LocaleCode } from "@/lib/i18n/types";

export const LOCALE_NAMES = { "en-IN": "English", "ml-IN": "മലയാളം", "hi-IN": "हिन्दी" } as const;
export const LANG = { "en-IN": "en", "ml-IN": "ml", "hi-IN": "hi" } as const;

// English is the default so callers outside a locale-aware tree keep the same wording.
const english = createT("en-IN");

export const sourceLabel = (d: Pick<ConsultationDraft, "source">, t: TFunction = english) =>
  d.source === "fixture"
    ? t("consultation.source.fixture")
    : d.source === "local"
      ? t("consultation.source.local")
      : d.source === "cloud"
        ? t("consultation.source.cloud")
        : t("consultation.source.manual");

export const retentionLabel = (d: Pick<ConsultationDraft, "retained">, t: TFunction = english) =>
  d.retained ? t("consultation.retention.kept") : t("consultation.retention.discarded");

export function speakerLabel(s: Pick<TranscriptSegment, "speaker" | "attributionSource">, t: TFunction = english): string {
  if (s.speaker === "unknown") return t("consultation.speaker.unknown");
  const who = s.speaker === "doctor" ? t("consultation.speaker.doctor") : t("consultation.speaker.patient");
  return s.attributionSource === "user_labeled" ? t("consultation.speaker.labeled", { who }) : who;
}

export const formatTime = (iso: string, locale: LocaleCode = "en-IN") =>
  new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
