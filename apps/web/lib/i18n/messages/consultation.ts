import type { FeatureCatalog } from "../types";

const en = {
  "consultation.title": "Consultation",
} as const;

type K = keyof typeof en;

export const consultation: FeatureCatalog<K> = {
  en,
  ml: {
    "consultation.title": { text: "കൺസൾട്ടേഷൻ", reviewed: false },
  },
  hi: {
    "consultation.title": { text: "परामर्श", reviewed: false },
  },
};
