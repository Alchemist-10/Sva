"use client";

import { useEffect } from "react";
import { useProfiles } from "@/components/ProfileProvider";
import { useAccount } from "@/lib/account/useAccount";
import type { SyncContext } from "@/lib/sharing/publish";
import { SYNC_TASKS } from "@/lib/sharing/tasks";

const INTERVAL_MS = 60_000;

// Foreground-only sync for the caregiver summary (#148). Renders nothing. Tasks run now and every
// 60 s while the page is visible; a hidden page schedules nothing. Results go through the session
// guard inside each task, so a profile switch or sign-out drops them.
export function SharingSync() {
  const { active, plans, doses, observations, sharing, session: manager } = useProfiles();
  const { status } = useAccount();

  useEffect(() => {
    if (status !== "signed_in" || !active || !plans || !doses || !observations || !sharing) return;
    const ctx: SyncContext = {
      manager,
      session: manager.current(),
      profile: active,
      repos: { plans, doses, observations, sharing },
      signedIn: true,
    };
    const run = () => {
      if (document.visibilityState !== "visible") return;
      for (const task of SYNC_TASKS) task(ctx).catch(() => undefined);
    };
    let timer: ReturnType<typeof setInterval> | null = null;
    const stop = () => {
      if (timer !== null) clearInterval(timer);
      timer = null;
    };
    const sync = () => {
      if (document.visibilityState !== "visible") {
        stop();
        return;
      }
      if (timer === null) timer = setInterval(run, INTERVAL_MS);
      run();
    };
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      document.removeEventListener("visibilitychange", sync);
      stop();
    };
  }, [status, active, plans, doses, observations, sharing, manager]);

  return null;
}
