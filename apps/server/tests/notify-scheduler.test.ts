import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runJobIfDue, scheduleEvery, scheduledJobs } from "../src/notify/scheduler";
import { BASE_URL, createTestCtx, type TestCtx } from "./helpers/auth";
import { at, T0 } from "./helpers/notify";

describe("scheduleEvery", () => {
  it("registers and unregisters; rejects bad names", () => {
    const off = scheduleEvery("tmp_job", 60_000, async () => {});
    expect(scheduledJobs().map((j) => j.name)).toContain("tmp_job");
    off();
    expect(scheduledJobs().map((j) => j.name)).not.toContain("tmp_job");
    expect(() => scheduleEvery("Bad Name", 60_000, async () => {})).toThrow();
  });
});

describe.skipIf(!BASE_URL)("runJobIfDue", () => {
  let t: TestCtx;
  beforeAll(async () => {
    t = await createTestCtx();
  });
  afterAll(async () => t?.close());

  it("runs once per interval across two simultaneous instances", async () => {
    let n = 0;
    const job = { name: "digest_test", intervalMs: 60_000, fn: async () => {
      n++;
      await new Promise((r) => setTimeout(r, 20));
    } };
    const r = await Promise.all([runJobIfDue(t.db, job, T0), runJobIfDue(t.db, job, at(1000))]);
    expect(r.filter(Boolean)).toHaveLength(1);
    expect(n).toBe(1);
    expect(await runJobIfDue(t.db, job, at(30_000))).toBe(false);
    expect(n).toBe(1);
    expect(await runJobIfDue(t.db, job, at(60_000))).toBe(true);
    expect(n).toBe(2);
  });

  it("a failing job does not mark the bucket done", async () => {
    let n = 0;
    const job = { name: "flaky_test", intervalMs: 60_000, fn: async () => {
      n++;
      if (n === 1) throw new Error("boom");
    } };
    await expect(runJobIfDue(t.db, job, T0)).rejects.toThrow();
    expect(await runJobIfDue(t.db, job, T0)).toBe(true);
  });
});
