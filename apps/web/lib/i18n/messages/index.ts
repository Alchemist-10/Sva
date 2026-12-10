import type { FeatureCatalog } from "../types";
import { account } from "./account";
import { circle } from "./circle";
import { circleView } from "./circleView";
import { consultation } from "./consultation";
import { language } from "./language";
import { adherence } from "./adherence";
import { readings } from "./readings";
import { receipt } from "./receipt";
import { sharing } from "./sharing";
import { shell } from "./shell";
import { today } from "./today";
import { ux } from "./ux";
import { visit } from "./visit";

// Register each feature catalog here; feature keys are prefixed with the feature name so spreads never collide.
const CATALOGS = [
  shell,
  language,
  account,
  consultation,
  receipt,
  today,
  visit,
  readings,
  adherence,
  ux,
  circle,
  sharing,
  circleView,
] as const;

type Keys<C> = C extends FeatureCatalog<infer K> ? K : never;
export type MessageKey = Keys<(typeof CATALOGS)[number]>;

export const MESSAGES: FeatureCatalog<MessageKey> = {
  en: Object.assign({}, ...CATALOGS.map((c) => c.en)),
  ml: Object.assign({}, ...CATALOGS.map((c) => c.ml)),
  hi: Object.assign({}, ...CATALOGS.map((c) => c.hi)),
};
