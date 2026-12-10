import { ListLinksResponse, PutSummaryRequest, SharedFollowUp, SharedReading } from "@sva/contracts";
import { z } from "zod";
import { accountFetch } from "@/lib/account/client";
import type { DoseRepository } from "@/lib/db/doses";
import type { ObservationRepository } from "@/lib/db/observations";
import type { PlanRepository } from "@/lib/db/plans";
import type { Profile } from "@/lib/db/profiles";
import { type SharingRecord, SharingRejected, type SharingRepository } from "@/lib/db/sharing";
import { localDateIn } from "@/lib/plan/dates";
import { todaysOccurrences } from "@/lib/plan/occurrences";
import { StaleSessionError, type Session, type SessionManager } from "@/lib/session/session";
import { buildSharedSummary, summaryHash, type SummaryInput } from "./summary";

export type SummaryRepos = {
  plans: PlanRepository;
  doses: DoseRepository;
  observations: ObservationRepository;
  sharing: SharingRepository;
};

export type PublishStatus = "published" | "unchanged" | "skipped" | "failed";
export type PublishResult = { status: PublishStatus; reason?: string; retryable?: boolean };

export type SyncContext = {
  manager: SessionManager;
  // Captured when the loop tick started; a later profile switch makes it stale.
  session: Session;
  profile: Profile;
  repos: SummaryRepos;
  signedIn: boolean;
  // Aborted when the sync view goes away; a request cut short this way is not recorded as an error.
  signal?: AbortSignal;
};

// Gathers the same inputs TodayDoses uses, plus the follow-up and readings the owner may share.
export async function loadSummaryInput(repos: SummaryRepos, profile: Profile, now: Date): Promise<SummaryInput> {
  const id = profile.id;
  const [plans, reports, prefs, snoozes, followUps, observations, sharing] = await Promise.all([
    repos.plans.listActive(id),
    repos.doses.reports(id),
    repos.doses.reminderPrefs(id),
    repos.doses.snoozes(id),
    repos.plans.listFollowUps(id),
    repos.observations.list(id),
    repos.sharing.get(id),
  ]);
  const today = localDateIn(now, profile.timezone);
  const upcoming = followUps
    .filter((f) => (f.status === "reminder" || f.status === "confirmed_booking") && f.localDate >= today)
    .sort((a, b) => a.localDate.localeCompare(b.localDate) || (a.localTime ?? "").localeCompare(b.localTime ?? ""))[0];
  const nextFollowUp = upcoming
    ? SharedFollowUp.parse({ date: upcoming.localDate, time: upcoming.localTime, facility: upcoming.facility })
    : null;
  const readings: z.infer<typeof SharedReading>[] | null = sharing.shareReadings
    ? observations.map((o) => ({ metric: o.metric, value: o.valueRaw, unit: o.unit, recordedAt: o.measuredAt }))
    : null;
  return {
    subjectId: id,
    now,
    timeZone: profile.timezone,
    occurrences: todaysOccurrences(plans, reports, prefs, now, profile.timezone, snoozes),
    medicineLabels: Object.fromEntries(plans.map((p) => [p.id, p.nameRaw])),
    nextFollowUp,
    readings,
    shareReadings: sharing.shareReadings,
  };
}

const skipped = (reason: string): PublishResult => ({ status: "skipped", reason });

async function buildHashed(repos: SummaryRepos, profile: Profile, now: Date) {
  const summary = buildSharedSummary(await loadSummaryInput(repos, profile, now));
  return { summary, hash: await summaryHash(summary) };
}

// Sends the shared summary for `profileId` when it changed. Results for a profile that is no
// longer active are dropped; a failure is recorded as a short code and retried by the next loop.
export async function publishSummary(ctx: SyncContext, profileId: string, opts: { now?: Date } = {}): Promise<PublishResult> {
  if (!ctx.signedIn) return skipped("signed_out");
  if (ctx.profile.id !== profileId || ctx.manager.current().profileId !== profileId) return skipped("profile_changed");
  try {
    return await publishOnce(ctx, profileId, opts.now ?? new Date());
  } catch (e) {
    if (e instanceof StaleSessionError || e instanceof SharingRejected) return skipped("profile_changed");
    throw e;
  }
}

async function publishOnce(ctx: SyncContext, profileId: string, now: Date): Promise<PublishResult> {
  const { repos, manager, session } = ctx;

  const built = await buildHashed(repos, ctx.profile, now).catch(() => null);
  if (!built) return failWith(ctx, profileId, "invalid_summary", false);
  const { summary, hash } = built;
  const record: SharingRecord = await repos.sharing.get(profileId);
  if (record.lastPayloadHash === hash) return { status: "unchanged" };

  const links = await manager.guard(session, accountFetch(`/api/v1/subjects/${encodeURIComponent(profileId)}/links`, ListLinksResponse, { signal: ctx.signal }));
  if (!links.ok) {
    if (links.code === "NOT_FOUND") return skipped("no_active_link");
    return failWith(ctx, profileId, links.code, links.retryable);
  }
  if (!links.data.links.some((l) => l.status === "active")) return skipped("no_active_link");

  const body = PutSummaryRequest.parse({ summary });
  const put = await manager.guard(session, accountFetch(`/api/v1/subjects/${encodeURIComponent(profileId)}/summary`, z.undefined(), { method: "PUT", body, signal: ctx.signal }));
  if (!put.ok) return failWith(ctx, profileId, put.code, put.retryable);

  await manager.guard(session, repos.sharing.recordPublish(profileId, { hash, at: now }));
  return { status: "published" };
}

async function failWith(ctx: SyncContext, profileId: string, code: string, retryable: boolean): Promise<PublishResult> {
  if (ctx.signal?.aborted) return skipped("aborted");
  try {
    await ctx.manager.guard(ctx.session, ctx.repos.sharing.recordError(profileId, code));
  } catch (e) {
    if (e instanceof StaleSessionError || e instanceof SharingRejected) return skipped("profile_changed");
    throw e;
  }
  return { status: "failed", reason: code, retryable };
}
