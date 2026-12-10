import { careLinks, emergencyCards, newId, sharedSummaries, subjects } from "@sva/db";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AuthUser } from "../src/auth/middleware";
import type { DbTx } from "../src/dbtx";
import { acceptInvite, createInvite } from "../src/services/care";
import { upsertSummary } from "../src/services/summary";
import { BASE_URL, SECRET, createTestCtx, createTestUser, type TestCtx } from "./helpers/auth";

// The test connection is a superuser, which bypasses RLS even when forced, so every check
// switches to the non-superuser sva_app role inside a transaction.
describe.skipIf(!BASE_URL)("row-level security backstop", () => {
  let t: TestCtx;
  const uid: Record<string, string> = {};
  const subj: Record<string, string> = {};
  const as = (who: string): AuthUser => ({ id: uid[who]!, email: "x@example.test", name: null, role: "user", locale: null, timezone: null });

  class Rollback extends Error {}
  async function asApp<T>(settings: { user?: string; system?: boolean }, fn: (tx: DbTx) => Promise<T>): Promise<T> {
    let out: T | undefined;
    await t.db
      .transaction(async (tx) => {
        await tx.execute(sql`SET LOCAL ROLE sva_app`);
        if (settings.user) await tx.execute(sql`SELECT set_config('app.user_id', ${settings.user}, true)`);
        if (settings.system) await tx.execute(sql`SELECT set_config('app.system', 'true', true)`);
        out = await fn(tx);
        throw new Rollback();
      })
      .catch((e: unknown) => {
        if (!(e instanceof Rollback)) throw e;
      });
    return out as T;
  }
  const ids = async (tx: DbTx, table: "shared_summaries" | "emergency_cards" | "care_links") => {
    const r = await tx.execute<{ subject_id: string }>(sql`SELECT subject_id::text FROM ${sql.identifier(table)} ORDER BY subject_id`);
    return r.rows.map((x) => x.subject_id).sort();
  };

  beforeAll(async () => {
    t = await createTestCtx();
    for (const w of ["owner", "owner2", "carer", "stranger"]) uid[w] = await createTestUser(t.db);
    for (const [k, o] of [["a", "owner"], ["b", "owner2"]] as const) {
      subj[k] = newId();
      await t.db.insert(subjects).values({ id: subj[k]!, ownerUserId: uid[o]!, displayName: "Synthetic", synthetic: true });
      await t.db.transaction((tx) =>
        upsertSummary(tx, { user: as(o) }, subj[k]!, {
          schemaVersion: "1.0",
          subjectId: subj[k]!,
          localDate: "2026-12-10",
          timezone: "Asia/Kolkata",
          generatedAt: "2026-12-10T08:30:00Z",
          doses: [],
          nextFollowUp: null,
          readings: null,
          emergencyCard: null,
        }),
      );
      await t.db.insert(emergencyCards).values({ subjectId: subj[k]!, fields: {}, schemaVersion: 1, updatedBy: uid[o]! });
    }
    const inv = await t.db.transaction((tx) => createInvite(tx, { user: as("owner") }, SECRET, { subjectId: subj.a!, scopes: ["view_summary"] }));
    await acceptInvite(t.db, { user: as("carer") }, SECRET, inv.token);
  });
  afterAll(() => t?.close());

  it("forces RLS on the three shared tables", async () => {
    const r = await t.db.execute<{ relname: string; on: boolean; forced: boolean }>(
      sql`SELECT relname, relrowsecurity AS on, relforcerowsecurity AS forced FROM pg_class
          WHERE relname IN ('shared_summaries', 'emergency_cards', 'care_links') ORDER BY relname`,
    );
    expect(r.rows).toEqual([
      { relname: "care_links", on: true, forced: true },
      { relname: "emergency_cards", on: true, forced: true },
      { relname: "shared_summaries", on: true, forced: true },
    ]);
  });

  it("fails closed when app.user_id is unset", async () => {
    const seen = await asApp({}, async (tx) => [await ids(tx, "shared_summaries"), await ids(tx, "emergency_cards"), await ids(tx, "care_links")]);
    expect(seen).toEqual([[], [], []]);
  });

  it("shows an unrelated user nothing", async () => {
    const seen = await asApp({ user: uid.stranger }, async (tx) => [await ids(tx, "shared_summaries"), await ids(tx, "emergency_cards"), await ids(tx, "care_links")]);
    expect(seen).toEqual([[], [], []]);
  });

  it("shows a linked caregiver only the linked subject", async () => {
    const seen = await asApp({ user: uid.carer }, async (tx) => [await ids(tx, "shared_summaries"), await ids(tx, "emergency_cards"), await ids(tx, "care_links")]);
    expect(seen).toEqual([[subj.a], [subj.a], [subj.a]]);
  });

  it("shows an owner only their own subject", async () => {
    const seen = await asApp({ user: uid.owner2 }, async (tx) => [await ids(tx, "shared_summaries"), await ids(tx, "care_links")]);
    expect(seen).toEqual([[subj.b], []]);
  });

  it("hides the summary once the link is revoked", async () => {
    await t.db.update(careLinks).set({ status: "revoked", revokedAt: new Date() }).where(eq(careLinks.granteeUserId, uid.carer!));
    expect(await asApp({ user: uid.carer }, (tx) => ids(tx, "shared_summaries"))).toEqual([]);
    await t.db.update(careLinks).set({ status: "active", revokedAt: null }).where(eq(careLinks.granteeUserId, uid.carer!));
  });

  it("blocks a caregiver from writing a summary", async () => {
    const n = await asApp({ user: uid.carer }, async (tx) => {
      const r = await tx.update(sharedSummaries).set({ revokedAt: new Date() }).where(eq(sharedSummaries.subjectId, subj.a!)).returning({ id: sharedSummaries.id });
      return r.length;
    });
    expect(n).toBe(0);
  });

  it("lets the owner publish through the real service under sva_app", async () => {
    const n = await asApp({}, async (tx) => {
      await upsertSummary(tx, { user: as("owner") }, subj.a!, {
        schemaVersion: "1.0",
        subjectId: subj.a!,
        localDate: "2026-12-11",
        timezone: "Asia/Kolkata",
        generatedAt: "2026-12-11T08:30:00Z",
        doses: [],
        nextFollowUp: null,
        readings: null,
        emergencyCard: null,
      });
      return (await ids(tx, "shared_summaries")).length;
    });
    expect(n).toBe(1);
  });

  it("lets system jobs read everything with app.system", async () => {
    const seen = await asApp({ system: true }, (tx) => ids(tx, "shared_summaries"));
    expect(seen).toEqual([subj.a, subj.b].sort());
  });
});
