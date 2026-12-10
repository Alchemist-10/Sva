import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  pgTable,
  smallint,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { bytea, createdAt, inList, pk, textArray, tstz, updatedAt } from "./common";
import { consentEvents } from "./consent";

export const CARE_SCOPES = [
  "view_adherence",
  "view_summary",
  "receive_sos",
  "receive_missed_dose",
  "manage_reminders",
  "edit_emergency_card",
] as const;
export type CareScope = (typeof CARE_SCOPES)[number];

export const CARE_LINK_STATUSES = ["active", "revoked"] as const;

// id is the device profile id (v4 today, v7 later), so it has no default and no
// version constraint.
export const subjects = pgTable(
  "subjects",
  {
    id: uuid("id").primaryKey(),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => user.id),
    claimedByUserId: text("claimed_by_user_id").references(() => user.id),
    displayName: text("display_name").notNull(),
    synthetic: boolean("synthetic").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    erasedAt: tstz("erased_at"),
  },
  (t) => [index("subjects_owner_idx").on(t.ownerUserId).where(sql`${t.erasedAt} IS NULL`)],
);

export const careLinks = pgTable(
  "care_links",
  {
    id: pk(),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id),
    granteeUserId: text("grantee_user_id")
      .notNull()
      .references(() => user.id),
    scopes: text("scopes").array().notNull(),
    status: text("status").notNull().default("active"),
    grantedBy: text("granted_by")
      .notNull()
      .references(() => user.id),
    consentEventId: uuid("consent_event_id")
      .notNull()
      .references(() => consentEvents.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    revokedAt: tstz("revoked_at"),
  },
  (t) => [
    check("care_links_scopes_check", sql`${t.scopes} <@ ${textArray(CARE_SCOPES)}`),
    check("care_links_status_check", inList(`"status"`, CARE_LINK_STATUSES)),
    uniqueIndex("care_links_one_active")
      .on(t.subjectId, t.granteeUserId)
      .where(sql`${t.status} = 'active'`),
    index("care_links_grantee_active_idx")
      .on(t.granteeUserId)
      .where(sql`${t.status} = 'active'`),
  ],
);

export const invites = pgTable(
  "invites",
  {
    id: pk(),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    tokenHash: bytea("token_hash").notNull().unique(),
    shortCodeHash: bytea("short_code_hash").unique(),
    failedAttempts: smallint("failed_attempts").notNull().default(0),
    scopes: text("scopes").array().notNull(),
    inviteeHint: text("invitee_hint"),
    expiresAt: tstz("expires_at").notNull(),
    acceptedBy: text("accepted_by").references(() => user.id),
    acceptedAt: tstz("accepted_at"),
    cancelledAt: tstz("cancelled_at"),
    createdAt: createdAt(),
  },
  (t) => [
    check("invites_scopes_check", sql`${t.scopes} <@ ${textArray(CARE_SCOPES)}`),
    index("invites_open_idx")
      .on(t.subjectId)
      .where(sql`${t.acceptedAt} IS NULL AND ${t.cancelledAt} IS NULL`),
  ],
);
