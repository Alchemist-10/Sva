import type { TemplateId } from "../types";

export interface TemplateEntry {
  title: string;
  text: string;
  // false until a native speaker has reviewed the wording.
  reviewed: boolean;
}

export type TemplateTable = Record<TemplateId, TemplateEntry>;
