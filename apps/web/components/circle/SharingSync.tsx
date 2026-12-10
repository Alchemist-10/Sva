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
    const ac = new AbortController();
    const ctx: SyncContext = {
      manager,
      session: manager.current(),
      profile: active,
      repos: { plans, doses, observations, sharing },
      signedIn: true,
      signal: ac.signal,
    };
    // A tick is skipped while the previous run is still waiting on the network, so runs never overlap.
    let running = false;
    const run = async () => {
      if (document.visibilityState !== "visible" || running) return;
      running = true;
      try {
        for (const task of SYNC_TASKS) await task(ctx).catch(() => undefined);
      } finally {
        running = false;
      }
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
      ac.abort();
    };
  }, [status, active, plans, doses, observations, sharing, manager]);

  return null;
}
