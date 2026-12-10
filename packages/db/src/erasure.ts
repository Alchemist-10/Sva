// Erasure registry. Every table holding a subject_id or a user id column must appear
// here; tests/schema.test.ts reads information_schema and fails on a missing entry.
//
// audit_log and consent_events are retained, not deleted: audit is kept at least a
// year as the record of who did what (it holds ids and enums only, so erasure
// anonymises the actor), and consent events are the proof of what a person agreed
// to. Both are append-only by rule.
export type ErasureAction = "delete" | "anonymise" | "mark_erased" | "retain";

export interface ErasureEntry {
  readonly table: string;
  readonly columns: readonly string[];
  readonly action: ErasureAction;
}

// Children first, ending with subjects.
export const ERASURE_SUBJECT_TABLES: readonly ErasureEntry[] = [
  { table: "notification_outbox", columns: ["subject_id"], action: "delete" },
  { table: "sos_events", columns: ["subject_id"], action: "delete" },
  { table: "dose_events", columns: ["subject_id"], action: "delete" },
  { table: "dose_schedules", columns: ["subject_id"], action: "delete" },
  { table: "shared_summaries", columns: ["subject_id"], action: "delete" },
  { table: "emergency_cards", columns: ["subject_id"], action: "delete" },
  { table: "invites", columns: ["subject_id"], action: "delete" },
  { table: "care_links", columns: ["subject_id"], action: "delete" },
  { table: "audit_log", columns: ["subject_id"], action: "retain" },
  { table: "consent_events", columns: ["subject_id"], action: "retain" },
  { table: "subjects", columns: ["id"], action: "mark_erased" },
];

// Children first, ending with user. The user row is anonymised, not deleted, because
// retained consent events reference it.
export const ERASURE_USER_TABLES: readonly ErasureEntry[] = [
  { table: "inbox_relay", columns: ["user_id"], action: "delete" },
  { table: "telegram_link_tokens", columns: ["user_id"], action: "delete" },
  { table: "telegram_links", columns: ["user_id", "telegram_user_id"], action: "delete" },
  { table: "push_subscriptions", columns: ["user_id"], action: "delete" },
  { table: "notification_outbox", columns: ["recipient_user_id"], action: "delete" },
  { table: "blood_request_matches", columns: ["donor_user_id"], action: "delete" },
  { table: "blood_requests", columns: ["requester_user_id"], action: "delete" },
  { table: "donation_logs", columns: ["user_id"], action: "delete" },
  { table: "donor_profiles", columns: ["user_id"], action: "delete" },
  { table: "sos_events", columns: ["triggered_by"], action: "delete" },
  { table: "invites", columns: ["created_by", "accepted_by"], action: "delete" },
  { table: "care_links", columns: ["grantee_user_id", "granted_by"], action: "delete" },
  { table: "shared_summaries", columns: ["created_by"], action: "delete" },
  { table: "emergency_cards", columns: ["updated_by"], action: "delete" },
  { table: "feature_flags", columns: ["updated_by"], action: "anonymise" },
  { table: "subjects", columns: ["owner_user_id", "claimed_by_user_id"], action: "mark_erased" },
  { table: "audit_log", columns: ["actor_user_id"], action: "anonymise" },
  { table: "consent_events", columns: ["user_id", "on_behalf_of"], action: "retain" },
  { table: "session", columns: ["user_id"], action: "delete" },
  { table: "account", columns: ["user_id"], action: "delete" },
  { table: "user", columns: ["id"], action: "anonymise" },
];
