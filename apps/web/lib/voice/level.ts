import { useEffect, type RefObject } from "react";

const ATTACK = 0.5;
const RELEASE = 0.15;
const FRAME_MS = 33;

export function rmsFromTimeDomain(bytes: Uint8Array): number {
  if (bytes.length === 0) return 0;
  let sum = 0;
  for (const b of bytes) {
    const v = (b - 128) / 128;
    sum += v * v;
  }
  return Math.min(1, Math.sqrt(sum / bytes.length));
}

export function smoothLevel(prev: number, next: number): number {
  const k = next > prev ? ATTACK : RELEASE;
  return prev + (next - prev) * k;
}

type AudioContextCtor = new () => AudioContext;

function audioContextCtor(): AudioContextCtor | null {
  if (typeof window === "undefined") return null;
  if (typeof AudioContext === "function") return AudioContext;
  const legacy: unknown = Reflect.get(window, "webkitAudioContext");
  return typeof legacy === "function" ? (legacy as AudioContextCtor) : null;
}

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// createMediaElementSource throws if called twice for one element, so meters on
// the same element share its node; the last one to stop closes the context.
type Shared = { ctx: AudioContext; node: MediaElementAudioSourceNode; users: number };
const elementSources = new WeakMap<HTMLAudioElement, Shared>();

const isStream = (s: MediaStream | HTMLAudioElement): s is MediaStream => "getTracks" in s;

export type AudioLevelMeter = { read(): number; stop(): void };

export function createAudioLevelMeter(opts: { source: MediaStream | HTMLAudioElement }): AudioLevelMeter | null {
  const Ctor = audioContextCtor();
  if (!Ctor) return null;
  const { source } = opts;
  let ctx: AudioContext;
  let node: AudioNode;
  let shared: Shared | null = null;
  try {
    if (isStream(source)) {
      ctx = new Ctor();
      node = ctx.createMediaStreamSource(source);
    } else {
      const known = elementSources.get(source);
      if (known && known.ctx.state !== "closed") {
        shared = known;
      } else {
        const c = new Ctor();
        const el = c.createMediaElementSource(source);
        el.connect(c.destination);
        shared = { ctx: c, node: el, users: 0 };
        elementSources.set(source, shared);
      }
      shared.users += 1;
      ctx = shared.ctx;
      node = shared.node;
    }
  } catch {
    return null;
  }
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  node.connect(analyser);
  const buf = new Uint8Array(analyser.fftSize);
  let stopped = false;
  return {
    read() {
      if (stopped) return 0;
      analyser.getByteTimeDomainData(buf);
      return rmsFromTimeDomain(buf);
    },
    stop() {
      if (stopped) return;
      stopped = true;
      try {
        node.disconnect(analyser);
        analyser.disconnect();
      } catch {
        // already disconnected
      }
      // Never stop stream tracks: the recorder owns them.
      if (shared) {
        shared.users -= 1;
        if (shared.users > 0) return;
        if (!isStream(source)) elementSources.delete(source);
      }
      ctx.close().catch(() => undefined);
    },
  };
}

export function useAyuLevel(ref: RefObject<SVGSVGElement | null>, source: MediaStream | HTMLAudioElement | null, active: boolean): void {
  useEffect(() => {
    const el = ref.current;
    if (!el || !source || !active || prefersReducedMotion()) return;
    const meter = createAudioLevelMeter({ source });
    if (!meter) return;
    let raf = 0;
    let last = 0;
    let level = 0;
    const tick = (t: number) => {
      raf = 0;
      if (document.visibilityState !== "visible") return;
      if (t - last >= FRAME_MS) {
        last = t;
        level = smoothLevel(level, meter.read());
        el.style.setProperty("--level", level.toFixed(3));
      }
      raf = requestAnimationFrame(tick);
    };
    const onVis = () => {
      if (document.visibilityState === "visible" && !raf) raf = requestAnimationFrame(tick);
    };
    document.addEventListener("visibilitychange", onVis);
    onVis();
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      if (raf) cancelAnimationFrame(raf);
      el.style.removeProperty("--level");
      meter.stop();
    };
  }, [ref, source, active]);
}
