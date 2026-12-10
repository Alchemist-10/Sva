import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { subjects } from "./care";
import { bytea, createdAt, inList, pk, tstz } from "./common";

export const PUSH_PLATFORMS = ["android", "ios", "desktop"] as const;

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: pk(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    platform: text("platform").notNull(),
    createdAt: createdAt(),
    lastSeenAt: tstz("last_seen_at").notNull().defaultNow(),
    revokedAt: tstz("revoked_at"),
  },
  (t) => [check("push_subscriptions_platform_check", inList(`"platform"`, PUSH_PLATFORMS))],
);

export const telegramLinks = pgTable(
  "telegram_links",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id),
    telegramUserId: bigint("telegram_user_id", { mode: "bigint" }).notNull().unique(),
    chatId: bigint("chat_id", { mode: "bigint" }).notNull(),
    digestTime: text("digest_time").notNull().default("08:00"),
    linkedAt: tstz("linked_at").notNull().defaultNow(),
    unlinkedAt: tstz("unlinked_at"),
    mutedUntil: tstz("muted_until"),
  },
  (t) => [
    check(
      "telegram_links_digest_time_check",
      sql`${t.digestTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`,
    ),
  ],
);

export const telegramLinkTokens = pgTable("telegram_link_tokens", {
  id: pk(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id),
  tokenHash: bytea("token_hash").notNull().unique(),
  expiresAt: tstz("expires_at").notNull(),
  usedAt: tstz("used_at"),
});

export const OUTBOX_CHANNELS = ["telegram", "push", "email", "whatsapp", "sms"] as const;
export const OUTBOX_STATUSES = ["pending", "sending", "sent", "failed", "dead", "cancelled"] as const;

export const notificationOutbox = pgTable(
  "notification_outbox",
  {
    id: pk(),
    dedupeKey: text("dedupe_key").notNull().unique(),
    channel: text("channel").notNull(),
    recipientUserId: text("recipient_user_id").references(() => user.id),
    subjectId: uuid("subject_id").references(() => subjects.id),
    template: text("template").notNull(),
    params: jsonb("params").notNull().default({}),
    priority: smallint("priority").notNull().default(5),
    status: text("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: tstz("next_attempt_at").notNull().defaultNow(),
    lockedAt: tstz("locked_at"),
    sentAt: tstz("sent_at"),
    lastError: text("last_error"),
    locale: text("locale"),
    createdAt: createdAt(),
  },
  (t) => [
    check("notification_outbox_channel_check", inList(`"channel"`, OUTBOX_CHANNELS)),
    check("notification_outbox_status_check", inList(`"status"`, OUTBOX_STATUSES)),
    index("outbox_due")
      .on(t.priority, t.nextAttemptAt)
      .where(sql`${t.status} IN ('pending', 'failed')`),
  ],
);
