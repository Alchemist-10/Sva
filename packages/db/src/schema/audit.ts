import { boolean, check, index, jsonb, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { bytea, inList, pk, tstz, updatedAt } from "./common";

export const AUDIT_OUTCOMES = ["ok", "denied", "error"] as const;

// Append-only. meta holds ids and enums only, never health content. No foreign keys
// so rows outlive the accounts they mention; erasure anonymises actor_user_id.
export const auditLog = pgTable(
  "audit_log",
  {
    id: pk(),
    at: tstz("at").notNull().defaultNow(),
    actorUserId: text("actor_user_id"),
    actorRole: text("actor_role"),
    action: text("action").notNull(),
    subjectId: uuid("subject_id"),
    resourceType: text("resource_type"),
    resourceId: text("resource_id"),
    requestId: text("request_id"),
    outcome: text("outcome").notNull(),
    ipHash: bytea("ip_hash"),
    meta: jsonb("meta").notNull().default({}),
  },
  (t) => [
    check("audit_log_outcome_check", inList(`"outcome"`, AUDIT_OUTCOMES)),
    index("audit_log_subject_idx").on(t.subjectId, t.at.desc()),
    index("audit_log_actor_idx").on(t.actorUserId, t.at.desc()),
    index("audit_log_at_brin").using("brin", t.at),
  ],
);

export const featureFlags = pgTable("feature_flags", {
  key: text("key").primaryKey(),
  enabled: boolean("enabled").notNull().default(false),
  description: text("description"),
  updatedBy: text("updated_by").references(() => user.id),
  updatedAt: updatedAt(),
});
