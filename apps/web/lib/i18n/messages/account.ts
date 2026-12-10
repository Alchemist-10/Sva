import type { FeatureCatalog } from "../types";

const en = {
  "account.heading": "Account",
} as const;

type K = keyof typeof en;

export const account: FeatureCatalog<K> = {
  en,
  ml: {
    "account.heading": { text: "അക്കൗണ്ട്", reviewed: false },
  },
  hi: {
    "account.heading": { text: "खाता", reviewed: false },
  },
};
