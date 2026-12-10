import type { FeatureCatalog } from "../types";

const en = {
  "ux.help.title": "Help",
} as const;

type K = keyof typeof en;

export const ux: FeatureCatalog<K> = {
  en,
  ml: {
    "ux.help.title": { text: "സഹായം", reviewed: false },
  },
  hi: {
    "ux.help.title": { text: "सहायता", reviewed: false },
  },
};
