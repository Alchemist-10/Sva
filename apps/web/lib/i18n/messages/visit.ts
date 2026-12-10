import type { FeatureCatalog } from "../types";

const en = {
  "visit.title": "Visits",
} as const;

type K = keyof typeof en;

export const visit: FeatureCatalog<K> = {
  en,
  ml: {
    "visit.title": { text: "സന്ദർശനങ്ങൾ", reviewed: false },
  },
  hi: {
    "visit.title": { text: "विज़िट", reviewed: false },
  },
};
