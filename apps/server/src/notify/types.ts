export type Channel = "push" | "telegram" | "whatsapp" | "email" | "sms";
export type TemplateId = "generic_update" | "missed_dose" | "sos_alert" | "daily_digest" | "link_joined";
export type Locale = "en" | "ml" | "hi";
export type ParamValue = string | number | boolean;
export type Params = Record<string, ParamValue>;

export interface OutboxMessage {
  channel: Channel;
  recipientUserId: string;
  subjectId?: string;
  template: TemplateId;
  params: Params;
  priority?: number;
  dedupeKey: string;
  notBefore?: Date;
}

export interface RenderedMessage {
  template: TemplateId;
  title: string;
  body: string;
  priority: number;
}

export type SendResult = { ok: true } | { ok: false; retryable: boolean; reason: string };

export const CHANNELS: readonly Channel[] = ["push", "telegram", "whatsapp", "email", "sms"];
export const TEMPLATE_IDS: readonly TemplateId[] = ["generic_update", "missed_dose", "sos_alert", "daily_digest", "link_joined"];
export const LOCALES: readonly Locale[] = ["en", "ml", "hi"];

// Accepts "ml", "ml-IN" or null; anything unknown falls back to English.
export function toLocale(v: string | null | undefined): Locale {
  const p = (v ?? "").slice(0, 2).toLowerCase();
  return (LOCALES as readonly string[]).includes(p) ? (p as Locale) : "en";
}
