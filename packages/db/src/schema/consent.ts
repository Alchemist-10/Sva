import { check, index, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { subjects } from "./care";
import { bytea, inList, pk, tstz } from "./common";

export const CONSENT_ACTIONS = ["granted", "withdrawn"] as const;
export const CONSENT_CHANNELS = ["web", "android", "telegram", "assisted"] as const;

// Append-only: rows are never updated or deleted, including on erasure, because they
// are the proof of what a person agreed to and when.
export const consentEvents = pgTable(
  "consent_events",
  {
    id: pk(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    subjectId: uuid("subject_id").references(() => subjects.id),
    purpose: text("purpose").notNull(),
    action: text("action").notNull(),
    noticeVersion: text("notice_version").notNull(),
    noticeLocale: text("notice_locale").notNull(),
    noticeHash: bytea("notice_hash").notNull(),
    channel: text("channel").notNull(),
    onBehalfOf: text("on_behalf_of").references(() => user.id),
    recordedAt: tstz("recorded_at").notNull().defaultNow(),
  },
  (t) => [
    check("consent_events_action_check", inList(`"action"`, CONSENT_ACTIONS)),
    check("consent_events_channel_check", inList(`"channel"`, CONSENT_CHANNELS)),
    index("consent_events_user_idx").on(t.userId, t.purpose, t.recordedAt.desc()),
    index("consent_events_subject_idx").on(t.subjectId, t.purpose, t.recordedAt.desc()),
  ],
);
