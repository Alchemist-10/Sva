import type { FeatureCatalog } from "../types";

const en = {
  "today.title": "Today",
} as const;

type K = keyof typeof en;

export const today: FeatureCatalog<K> = {
  en,
  ml: {
    "today.title": { text: "ഇന്ന്", reviewed: false },
  },
  hi: {
    "today.title": { text: "आज", reviewed: false },
  },
};
