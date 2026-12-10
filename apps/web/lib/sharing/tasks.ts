import { publishSummary, type SyncContext } from "./publish";

export type { SyncContext };

// Each task is one piece of foreground sync. A task must check its result against the session
// before storing anything; SharingSync runs them in order and ignores their errors.
export type SyncTask = (ctx: SyncContext) => Promise<void>;

const summaryTask: SyncTask = (ctx) => publishSummary(ctx, ctx.profile.id).then(() => undefined);

export const SYNC_TASKS: SyncTask[] = [summaryTask];
