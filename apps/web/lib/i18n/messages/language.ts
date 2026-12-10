import type { FeatureCatalog } from "../types";

const en = {
  "language.heading": "Language",
  "language.screen": "Screen language",
  "language.voice": "Ayu's voice language",
  "language.voiceHint": "Ayu's voice can use a different language from the screen.",
} as const;

type K = keyof typeof en;

export const language: FeatureCatalog<K> = {
  en,
  ml: {
    "language.heading": { text: "ഭാഷ", reviewed: false },
    "language.screen": { text: "സ്ക്രീൻ ഭാഷ", reviewed: false },
    "language.voice": { text: "Ayu-യുടെ ശബ്ദത്തിന്റെ ഭാഷ", reviewed: false },
    "language.voiceHint": { text: "Ayu-യുടെ ശബ്ദം സ്ക്രീനിലെ ഭാഷയിൽനിന്ന് വേറെ ഭാഷയിൽ ആകാം.", reviewed: false },
  },
  hi: {
    "language.heading": { text: "भाषा", reviewed: false },
    "language.screen": { text: "स्क्रीन की भाषा", reviewed: false },
    "language.voice": { text: "Ayu की आवाज़ की भाषा", reviewed: false },
    "language.voiceHint": { text: "Ayu की आवाज़ स्क्रीन की भाषा से अलग हो सकती है।", reviewed: false },
  },
};
