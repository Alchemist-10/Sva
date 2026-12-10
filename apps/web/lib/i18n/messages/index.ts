import type { FeatureCatalog } from "../types";
import { account } from "./account";
import { language } from "./language";
import { shell } from "./shell";

// Register each feature catalog here; feature keys are prefixed with the feature name so spreads never collide.
const CATALOGS = [shell, language, account] as const;

type Keys<C> = C extends FeatureCatalog<infer K> ? K : never;
export type MessageKey = Keys<(typeof CATALOGS)[number]>;

export const MESSAGES: FeatureCatalog<MessageKey> = {
  en: Object.assign({}, ...CATALOGS.map((c) => c.en)),
  ml: Object.assign({}, ...CATALOGS.map((c) => c.ml)),
  hi: Object.assign({}, ...CATALOGS.map((c) => c.hi)),
};
