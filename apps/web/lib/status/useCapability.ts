"use client";

import { useSyncExternalStore } from "react";
import { type Capability, CapabilityMonitor, CHECKING } from "./capability";

// One monitor per page: every voice entry point reads the same result, and the
// poll runs only while at least one of them is mounted and the page is visible.
let shared: CapabilityMonitor | null = null;

function monitor(): CapabilityMonitor {
  shared ??= new CapabilityMonitor({
    fetch: (...a) => fetch(...a),
    online: () => navigator.onLine,
    visible: () => document.visibilityState === "visible",
    on: (target, type, fn) => {
      const t = target === "window" ? window : document;
      t.addEventListener(type, fn);
      return () => t.removeEventListener(type, fn);
    },
    setTimer: (fn, ms) => window.setTimeout(fn, ms),
    clearTimer: (id) => window.clearTimeout(id as number),
    now: () => Date.now(),
  });
  return shared;
}

const serverSnapshot = () => CHECKING;
const serverSubscribe = () => () => {};

export function useCapability(): Capability & { recheck: () => void } {
  const m = typeof window === "undefined" ? null : monitor();
  const cap = useSyncExternalStore(m?.subscribe ?? serverSubscribe, m?.snapshot ?? serverSnapshot, serverSnapshot);
  return { ...cap, recheck: () => void m?.recheck() };
}
