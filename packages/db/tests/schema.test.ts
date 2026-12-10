import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, ERASURE_SUBJECT_TABLES, ERASURE_USER_TABLES, migrate, newId, seedFeatureFlags } from "../src/index";
import { BASE_URL, createTempDb, type TempDb } from "./helpers/db";

const EXPECTED_TABLES = [
  "account", "audit_log", "blood_request_matches", "blood_requests", "care_links",
  "consent_events", "donation_logs", "donor_profiles", "dose_events", "dose_schedules",
  "emergency_cards", "feature_flags", "inbox_relay", "invites", "jwks",
  "notification_outbox", "push_subscriptions", "session", "shared_summaries", "sos_events",
  "subjects", "telegram_link_tokens", "telegram_links", "user", "verification",
].sort();

const HASH = Buffer.alloc(32, 1);

describe.skipIf(!BASE_URL)("server schema", () => {
  let t: TempDb;
  let q: TempDb["client"]["query"];

  async function mkUser(role = "user"): Promise<string> {
    const id = newId();
    await t.client.query(
      `INSERT INTO "user" (id, name, email, role) VALUES ($1, 'Test', $2, $3)`,
      [id, `${id}@example.test`, role],
    );
    return id;
  }
  async function mkSubject(owner: string, id = newId()): Promise<string> {
    await t.client.query(
      `INSERT INTO subjects (id, owner_user_id, display_name) VALUES ($1, $2, 'Amma')`,
      [id, owner],
    );
    return id;
  }
  async function mkConsent(user: string, subject: string | null): Promise<string> {
    const r = await t.client.query<{ id: string }>(
      `INSERT INTO consent_events (user_id, subject_id, purpose, action, notice_version, notice_locale, notice_hash, channel)
       VALUES ($1, $2, 'care_link', 'granted', 'v1', 'en-IN', $3, 'web') RETURNING id`,
      [user, subject, HASH],
    );
    return r.rows[0]!.id;
  }
  async function mkLink(subject: string, grantee: string, owner: string, consent: string, scopes: string[], status = "active") {
    return t.client.query(
      `INSERT INTO care_links (subject_id, grantee_user_id, scopes, status, granted_by, consent_event_id)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [subject, grantee, scopes, status, owner, consent],
    );
  }

  beforeAll(async () => {
    t = await createTempDb();
    q = t.client.query.bind(t.client);
  });
  afterAll(async () => {
    await t?.drop();
  });

  it("creates every expected table", async () => {
    const r = await q<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
    );
    expect(r.rows.map((x) => x.table_name).sort()).toEqual(EXPECTED_TABLES);
  });

  it("uses uuidv7 defaults for generated ids", async () => {
    const u = await mkUser();
    const s = await mkSubject(u);
    const id = await mkConsent(u, s);
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
  });

  it("rejects a role outside user and admin", async () => {
    await expect(mkUser("caregiver")).rejects.toThrow(/user_role_check/);
    await expect(mkUser("admin")).resolves.toBeTypeOf("string");
  });

  it("rejects scopes outside the catalogue and bad statuses", async () => {
    const owner = await mkUser();
    const g = await mkUser();
    const s = await mkSubject(owner);
    const c = await mkConsent(owner, s);
    await expect(mkLink(s, g, owner, c, ["view_summary", "read_everything"])).rejects.toThrow(/care_links_scopes_check/);
    await expect(mkLink(s, g, owner, c, ["view_summary"], "paused")).rejects.toThrow(/care_links_status_check/);
    await expect(
      q(
        `INSERT INTO invites (subject_id, created_by, token_hash, scopes, expires_at) VALUES ($1, $2, $3, $4, now())`,
        [s, owner, HASH, ["admin"]],
      ),
    ).rejects.toThrow(/invites_scopes_check/);
  });

  it("allows one active link per subject and grantee, plus any revoked ones", async () => {
    const owner = await mkUser();
    const g = await mkUser();
    const s = await mkSubject(owner);
    const c = await mkConsent(owner, s);
    await mkLink(s, g, owner, c, ["view_summary"]);
    await expect(mkLink(s, g, owner, c, ["receive_sos"])).rejects.toThrow(/care_links_one_active/);
    await expect(mkLink(s, g, owner, c, ["receive_sos"], "revoked")).resolves.toBeDefined();
    await expect(mkLink(s, g, owner, c, ["receive_sos"], "revoked")).resolves.toBeDefined();
  });

  it("accepts v4 and v7 subject ids", async () => {
    const owner = await mkUser();
    await expect(mkSubject(owner, randomUUID())).resolves.toBeTypeOf("string");
    await expect(mkSubject(owner, newId())).resolves.toBeTypeOf("string");
  });

  it("rejects a blood group outside the eight groups", async () => {
    const u = await mkUser();
    const c = await mkConsent(u, null);
    const ins = (bg: string) =>
      q(
        `INSERT INTO donor_profiles (user_id, blood_group, district_code, sex_at_birth, consent_event_id) VALUES ($1, $2, 'KL-KTM', 'female', $3)`,
        [u, bg, c],
      );
    await expect(ins("C+")).rejects.toThrow(/donor_profiles_blood_group_check/);
    await expect(ins("AB-")).resolves.toBeDefined();
  });

  it("enforces the remaining enum and range checks", async () => {
    const u = await mkUser();
    const s = await mkSubject(u);
    await expect(
      q(`INSERT INTO sos_events (subject_id, client_event_id, triggered_by, send_after, approx_lat) VALUES ($1, $2, $3, now(), 9.59)`, [s, newId(), u]),
    ).rejects.toThrow(/sos_events_location_check/);
    await expect(
      q(`INSERT INTO dose_schedules (subject_id, plan_key, medicine_label, slot_key, remind_at_local, timezone, delay_minutes) VALUES ($1, 'p', 'm', 'morning', '08:00', 'Asia/Kolkata', 10)`, [s]),
    ).rejects.toThrow(/dose_schedules_delay_check/);
    await expect(
      q(`INSERT INTO telegram_links (user_id, telegram_user_id, chat_id, digest_time) VALUES ($1, 1, 1, '24:00')`, [u]),
    ).rejects.toThrow(/telegram_links_digest_time_check/);
    await expect(q(`INSERT INTO inbox_relay (user_id, kind, body) VALUES ($1, 'text', '')`, [u])).rejects.toThrow(/inbox_relay_body_check/);
    await expect(q(`INSERT INTO inbox_relay (user_id, kind, body) VALUES ($1, 'audio', 'hi')`, [u])).rejects.toThrow(/inbox_relay_kind_check/);
    await expect(q(`INSERT INTO audit_log (action, outcome) VALUES ('x', 'maybe')`)).rejects.toThrow(/audit_log_outcome_check/);
    await expect(
      q(`INSERT INTO notification_outbox (dedupe_key, channel, template) VALUES ('k', 'pigeon', 't')`),
    ).rejects.toThrow(/notification_outbox_channel_check/);
  });

  it("lists every subject and user column in the erasure registry", async () => {
    const r = await q<{ table_name: string; column_name: string }>(
      `SELECT c.table_name, c.column_name FROM information_schema.columns c
       JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
       WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
         AND (c.column_name = 'subject_id' OR c.column_name LIKE '%user_id')`,
    );
    const has = (list: typeof ERASURE_SUBJECT_TABLES, table: string, col: string) =>
      list.some((e) => e.table === table && e.columns.includes(col));
    const missing = r.rows.filter(({ table_name: tb, column_name: col }) =>
      col === "subject_id" ? !has(ERASURE_SUBJECT_TABLES, tb, col) : !has(ERASURE_USER_TABLES, tb, col),
    );
    expect(missing).toEqual([]);
    expect(r.rows.length).toBeGreaterThan(15);
  });

  it("migrates idempotently and seeds flags idempotently", async () => {
    await migrate(t.url);
    const n = await q<{ n: string }>(`SELECT count(*)::text AS n FROM drizzle.__drizzle_migrations`);
    // A second run applies nothing new: one row per journal entry.
    const journal = JSON.parse(readFileSync(new URL("../migrations/meta/_journal.json", import.meta.url), "utf8")) as { entries: unknown[] };
    expect(n.rows[0]?.n).toBe(String(journal.entries.length));
    const { db, close } = createDb(t.url, { max: 2 });
    try {
      await seedFeatureFlags(db);
      await q(`UPDATE feature_flags SET enabled = true WHERE key = 'telegram_bot'`);
      await seedFeatureFlags(db);
      const f = await q<{ key: string; enabled: boolean }>(`SELECT key, enabled FROM feature_flags ORDER BY key`);
      expect(f.rows).toEqual([
        { key: "donor_circle", enabled: false },
        { key: "telegram_bot", enabled: true },
        { key: "whatsapp_demo", enabled: false },
      ]);
    } finally {
      await close();
    }
  });
});
