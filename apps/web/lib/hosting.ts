"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

// The public demo runs on a free Hugging Face Space; Compose runs on the user's own machine.
// Judged from the page's own host so the processing copy stays truthful in both.
export function isHostedDemo(hostname: string): boolean {
  return hostname.endsWith(".hf.space");
}

export function useHostedDemo(): boolean {
  return useSyncExternalStore(noop, () => isHostedDemo(window.location.hostname), () => false);
}

export function processingPlace(hosted: boolean): string {
  return hosted ? "Sva's speech service on this demo's free Hugging Face server" : "the Sva speech service running on this computer";
}
