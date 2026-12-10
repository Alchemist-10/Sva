import type { FeatureCatalog } from "../types";

const en = {
  "circle.title": "Family circle",
} as const;

type K = keyof typeof en;

export const circle: FeatureCatalog<K> = {
  en,
  ml: {
    "circle.title": { text: "കുടുംബ വലയം", reviewed: false },
  },
  hi: {
    "circle.title": { text: "परिवार का घेरा", reviewed: false },
  },
};
