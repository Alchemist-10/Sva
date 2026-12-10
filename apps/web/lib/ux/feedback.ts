// Non-visual feedback. Both helpers are silent by default; they only act on a user gesture the
// caller has already made, and they stay out of the way when the user asks for reduced motion.

export type HapticKind = "confirm" | "step" | "warn";
export type ToneKind = "listen_start" | "listen_stop";

const PATTERNS: Record<HapticKind, number | number[]> = { confirm: 12, step: 6, warn: [18, 40, 18] };
const TONES: Record<ToneKind, number> = { listen_start: 660, listen_stop: 440 };

// Web has no haptic API everywhere; where it is missing this is a no-op. A native build can
// replace the body with its own bridge without changing callers.
export function triggerHaptic(kind: HapticKind): void {
  if (prefersReducedMotion()) return;
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  navigator.vibrate(PATTERNS[kind]);
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// A short, quiet earcon so a spoken listen state is also audible. Off unless the caller passes enabled.
export function playTone(kind: ToneKind, enabled: boolean): void {
  if (!enabled || prefersReducedMotion() || typeof AudioContext === "undefined") return;
  const ctx = new AudioContext();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = TONES[kind];
  gain.gain.value = 0.04;
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.12);
  osc.onended = () => void ctx.close();
}
