import type { FeatureCatalog } from "../types";

const en = {
  "sharing.title": "What your family sees",
} as const;

type K = keyof typeof en;

export const sharing: FeatureCatalog<K> = {
  en,
  ml: {
    "sharing.title": { text: "നിങ്ങളുടെ കുടുംബം കാണുന്നത്", reviewed: false },
  },
  hi: {
    "sharing.title": { text: "आपका परिवार क्या देखता है", reviewed: false },
  },
};
