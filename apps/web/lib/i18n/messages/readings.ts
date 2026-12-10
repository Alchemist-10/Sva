import type { FeatureCatalog } from "../types";

const en = {
  "readings.title": "Readings",
} as const;

type K = keyof typeof en;

export const readings: FeatureCatalog<K> = {
  en,
  ml: {
    "readings.title": { text: "റീഡിംഗുകൾ", reviewed: false },
  },
  hi: {
    "readings.title": { text: "रीडिंग", reviewed: false },
  },
};
