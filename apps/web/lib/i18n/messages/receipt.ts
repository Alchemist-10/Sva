import type { FeatureCatalog } from "../types";

const en = {
  "receipt.title": "Review",
} as const;

type K = keyof typeof en;

export const receipt: FeatureCatalog<K> = {
  en,
  ml: {
    "receipt.title": { text: "പരിശോധന", reviewed: false },
  },
  hi: {
    "receipt.title": { text: "समीक्षा", reviewed: false },
  },
};
