import type { Db } from "@sva/db";
import type { Locale, Params, TemplateId } from "../types";
import { en } from "./en";
import { hi } from "./hi";
import { ml } from "./ml";
import type { TemplateTable } from "./types";

export type { TemplateEntry, TemplateTable } from "./types";

export const TEMPLATES: Record<Locale, TemplateTable> = { en, ml, hi };

// Variables each template needs. Loaders supply a display name and a formatted time or
// counts only, never a medicine name or a reading.
export const TEMPLATE_VARS: Record<TemplateId, readonly string[]> = {
  generic_update: [],
  missed_dose: ["name", "time"],
  sos_alert: ["name", "time"],
  daily_digest: ["name", "taken", "total"],
  link_joined: ["name"],
};

export class TemplateError extends Error {}

const SLOT = /\{([a-zA-Z][A-Za-z0-9_]*)\}/g;

function fill(s: string, vars: Params): string {
  return s.replace(SLOT, (_m, k: string) => {
    const v = vars[k];
    if (v === undefined) throw new TemplateError(`missing template var ${k}`);
    return String(v);
  });
}

export function renderTemplate(id: TemplateId, locale: Locale, vars: Params): { title: string; body: string } {
  const e = TEMPLATES[locale][id];
  return { title: fill(e.title, vars), body: fill(e.text, vars) };
}

export interface VarsSource {
  template: TemplateId;
  params: Params;
  recipientUserId: string | null;
  subjectId: string | null;
  locale: Locale;
}

export type VarsLoader = (db: Db, msg: VarsSource) => Promise<Params>;

const loaders = new Map<TemplateId, VarsLoader>();

export function registerVarsLoader(id: TemplateId, loader: VarsLoader): () => void {
  loaders.set(id, loader);
  return () => {
    if (loaders.get(id) === loader) loaders.delete(id);
  };
}

export async function resolveVars(db: Db, msg: VarsSource): Promise<Params> {
  const l = loaders.get(msg.template);
  return l ? l(db, msg) : msg.params;
}
