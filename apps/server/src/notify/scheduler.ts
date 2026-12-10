import { auditLog, type Db } from "@sva/db";
import { and, eq, sql } from "drizzle-orm";
import type { Logger } from "../log";
import { startWorker, type WorkerDeps } from "./worker";

export interface Job {
  name: string;
  intervalMs: number;
  fn: (now: Date) => Promise<void>;
}

const NAME = /^[a-z0-9_]{1,40}$/;
const jobs = new Map<string, Job>();

export function scheduleEvery(name: string, intervalMs: number, fn: (now: Date) => Promise<void>): () => void {
  if (!NAME.test(name)) throw new Error("job name must be lowercase ids");
  if (!Number.isInteger(intervalMs) || intervalMs < 1000) throw new Error("interval must be at least 1 s");
  const job = { name, intervalMs, fn };
  jobs.set(name, job);
  return () => {
    if (jobs.get(name) === job) jobs.delete(name);
  };
}

export function scheduledJobs(): Job[] {
  return [...jobs.values()];
}

// Runs the job at most once per interval bucket across instances: the advisory lock
// serialises instances and a `notify.job_run` audit row marks the bucket as done.
export async function runJobIfDue(db: Db, job: Job, now: Date): Promise<boolean> {
  const bucket = `${job.name}:${Math.floor(now.getTime() / job.intervalMs)}`;
  return db.transaction(async (tx) => {
    const l = await tx.execute<{ ok: boolean }>(sql`SELECT pg_try_advisory_xact_lock(hashtext(${`sva:job:${job.name}`})) AS ok`);
    if (!l.rows[0]?.ok) return false;
    const done = await tx
      .select({ id: auditLog.id })
      .from(auditLog)
      .where(and(eq(auditLog.action, "notify.job_run"), eq(auditLog.resourceType, "job"), eq(auditLog.resourceId, bucket)))
      .limit(1);
    if (done.length) return false;
    await job.fn(now);
    await tx.insert(auditLog).values({ action: "notify.job_run", outcome: "ok", resourceType: "job", resourceId: bucket, meta: { job: job.name } });
    return true;
  });
}

export interface RuntimeDeps extends WorkerDeps {
  env: { NOTIFY_WORKER?: "on" | "off"; NODE_ENV: string };
  logger: Logger;
}

export function startNotifyRuntime(deps: RuntimeDeps): { stop(): Promise<void> } {
  if (deps.env.NOTIFY_WORKER === "off" || deps.env.NODE_ENV === "test") return { stop: async () => {} };
  const worker = startWorker(deps);
  const now = deps.now ?? (() => new Date());
  let busy: Promise<unknown> = Promise.resolve();
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    busy = (async () => {
      for (const j of scheduledJobs()) {
        await runJobIfDue(deps.db, j, now()).catch(() => deps.logger.error("scheduled job failed", { meta: { job: j.name } }));
      }
    })().finally(() => {
      running = false;
    });
  }, 5_000);
  return {
    async stop() {
      clearInterval(timer);
      await Promise.all([worker.stop(), busy]);
    },
  };
}
