import type { FeatureCatalog } from "../types";

const en = {
  "adherence.title": "Last 14 days",
} as const;

type K = keyof typeof en;

export const adherence: FeatureCatalog<K> = {
  en,
  ml: {
    "adherence.title": { text: "കഴിഞ്ഞ 14 ദിവസം", reviewed: false },
  },
  hi: {
    "adherence.title": { text: "पिछले 14 दिन", reviewed: false },
  },
};
