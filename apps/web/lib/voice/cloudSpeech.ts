// Per-tab opt-ins for Sarvam recording and playback. Both are memory-only and
// require the server to allow external providers.
import { Capabilities } from "@sva/contracts";
import { apiUrl } from "@/lib/platform/api";

let cloudSpeech = false;
let cloudPlayback = false;
let serverAllowed = false;
let sarvamKey = "";

export const SARVAM_KEY_MAX = 200;
const KEY_PATTERN = /^[\x20-\x7e]+$/;

export function readCloudSpeech(): boolean {
  return cloudSpeech;
}

export function writeCloudSpeech(on: boolean): void {
  cloudSpeech = on;
}

export function readCloudPlayback(): boolean {
  return cloudPlayback;
}

export function writeCloudPlayback(on: boolean): void {
  cloudPlayback = on;
}

// Read at each request, so a toggle or a capability check applies without remounting the caller.
export function cloudSpeechActive(): boolean {
  return cloudSpeech && serverAllowed;
}

export function readSarvamKey(): string {
  return sarvamKey;
}

// Rejects anything that is not 1 to 200 printable ASCII characters; an empty value clears the key.
export function writeSarvamKey(key: string): boolean {
  const k = key.trim();
  if (k.length === 0) {
    sarvamKey = "";
    return true;
  }
  if (k.length > SARVAM_KEY_MAX || !KEY_PATTERN.test(k)) return false;
  sarvamKey = k;
  return true;
}

// Only the user's own key, and only when set; the caller decides whether cloud applies at all.
export function sarvamKeyHeaders(): Record<string, string> {
  return sarvamKey ? { "X-Sarvam-Key": sarvamKey } : {};
}

// Playback requires its own opt-in, independently of recording.
export function cloudSpeechHeaders(): Record<string, string> {
  return cloudPlayback && serverAllowed ? { "X-Sva-External-Consent": "true", ...sarvamKeyHeaders() } : {};
}

// False on any failure, so an unknown server state never enables cloud.
// An aborted check (a component unmounting) leaves the last known server state in place.
export async function cloudAvailable(fetcher: typeof fetch, signal?: AbortSignal): Promise<boolean> {
  let ok = false;
  try {
    const r = await fetcher(apiUrl("/api/capabilities"), { cache: "no-store", signal });
    const c = Capabilities.safeParse(await r.json());
    ok = c.success && c.data.externalProvidersAllowed;
  } catch {
    ok = false;
  }
  if (!signal?.aborted) serverAllowed = ok;
  return ok;
}
