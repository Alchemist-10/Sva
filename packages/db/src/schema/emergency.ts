import { sql } from "drizzle-orm";
import { check, integer, jsonb, numeric, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { subjects } from "./care";
import { createdAt, inList, pk, tstz, updatedAt } from "./common";
import { consentEvents } from "./consent";

export const emergencyCards = pgTable("emergency_cards", {
  subjectId: uuid("subject_id")
    .primaryKey()
    .references(() => subjects.id),
  fields: jsonb("fields").notNull(),
  schemaVersion: integer("schema_version").notNull(),
  updatedBy: text("updated_by")
    .notNull()
    .references(() => user.id),
  updatedAt: updatedAt(),
});

// One current summary per subject and kind, replaced by upsert on each publish.
export const sharedSummaries = pgTable(
  "shared_summaries",
  {
    id: pk(),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    consentEventId: uuid("consent_event_id")
      .notNull()
      .references(() => consentEvents.id),
    kind: text("kind").notNull().default("daily"),
    schemaVersion: integer("schema_version").notNull(),
    payload: jsonb("payload").notNull(),
    publishedAt: tstz("published_at").notNull().defaultNow(),
    expiresAt: tstz("expires_at").notNull(),
    revokedAt: tstz("revoked_at"),
  },
  (t) => [uniqueIndex("shared_summaries_subject_kind").on(t.subjectId, t.kind)],
);

export const SOS_STATUSES = ["pending", "sent", "cancelled"] as const;

export const sosEvents = pgTable(
  "sos_events",
  {
    id: pk(),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id),
    clientEventId: uuid("client_event_id").notNull(),
    triggeredBy: text("triggered_by")
      .notNull()
      .references(() => user.id),
    status: text("status").notNull().default("pending"),
    sendAfter: tstz("send_after").notNull(),
    cancelledAt: tstz("cancelled_at"),
    approxLat: numeric("approx_lat", { precision: 5, scale: 2 }),
    approxLng: numeric("approx_lng", { precision: 5, scale: 2 }),
    createdAt: createdAt(),
  },
  (t) => [
    check("sos_events_status_check", inList(`"status"`, SOS_STATUSES)),
    check(
      "sos_events_location_check",
      sql`(${t.approxLat} IS NULL) = (${t.approxLng} IS NULL)`,
    ),
    uniqueIndex("sos_events_subject_client").on(t.subjectId, t.clientEventId),
  ],
);
