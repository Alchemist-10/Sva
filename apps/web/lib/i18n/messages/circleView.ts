import type { FeatureCatalog } from "../types";

const en = {
  "circleView.title": "People you care for",
} as const;

type K = keyof typeof en;

export const circleView: FeatureCatalog<K> = {
  en,
  ml: {
    "circleView.title": { text: "നിങ്ങൾ പരിപാലിക്കുന്നവർ", reviewed: false },
  },
  hi: {
    "circleView.title": { text: "वे लोग जिनकी आप देखभाल करते हैं", reviewed: false },
  },
};
