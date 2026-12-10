import type { FeatureCatalog } from "../types";

const en = {
  "language.heading": "Language",
} as const;

type K = keyof typeof en;

export const language: FeatureCatalog<K> = {
  en,
  ml: {
    "language.heading": { text: "ഭാഷ", reviewed: false },
  },
  hi: {
    "language.heading": { text: "भाषा", reviewed: false },
  },
};
