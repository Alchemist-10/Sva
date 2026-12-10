import { sql } from "drizzle-orm";
import { check, index, pgTable, text } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { inList, pk, tstz } from "./common";

export const RELAY_SOURCES = ["telegram"] as const;
export const RELAY_KINDS = ["text", "voice_transcript"] as const;

// Transient hand-off of text sent to the Telegram bot until the device claims it.
// Text only, never audio; rows are deleted on claim or expiry.
export const inboxRelay = pgTable(
  "inbox_relay",
  {
    id: pk(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    source: text("source").notNull().default("telegram"),
    kind: text("kind").notNull(),
    body: text("body").notNull(),
    locale: text("locale"),
    receivedAt: tstz("received_at").notNull().defaultNow(),
    expiresAt: tstz("expires_at")
      .notNull()
      .default(sql`now() + interval '7 days'`),
    claimedAt: tstz("claimed_at"),
  },
  (t) => [
    check("inbox_relay_source_check", inList(`"source"`, RELAY_SOURCES)),
    check("inbox_relay_kind_check", inList(`"kind"`, RELAY_KINDS)),
    check("inbox_relay_body_check", sql`char_length(${t.body}) BETWEEN 1 AND 4000`),
    index("inbox_relay_unclaimed_idx").on(t.userId).where(sql`${t.claimedAt} IS NULL`),
  ],
);
