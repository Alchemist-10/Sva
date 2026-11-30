import type { LocaleCode } from "@/lib/db/profiles";
import manifest from "./phrases.manifest.json";
import phrases from "./phrases.json";

// Spoken and shown verbatim: captions must always match the audio.
// Edit phrases.json, then run scripts/render_phrases.sh.
type Phrase = { lang: string; text: string };

export const WELCOME = Object.fromEntries(
  phrases.phrases.filter((p) => p.id === "welcome").map((p) => [p.locale, { lang: p.lang, text: p.text }]),
) as Record<LocaleCode, Phrase>;

// Pre-rendered MMS audio for exactly this text, or null (then eSpeak is used).
export function prerendered(text: string, locale: string): string | null {
  return manifest.items.find((i) => i.locale === locale && i.text === text)?.file ?? null;
}

export const MMS_ATTRIBUTION = "Natural voice: Meta MMS-TTS, synthetic, CC BY-NC 4.0.";
