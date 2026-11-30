// Per-tab opt-in for Sarvam cloud speech. Memory only (the privacy gate bans web storage), so consent
// is given again after a reload. Recording uses cloud only when this is on AND the server reports a configured provider.
import { Capabilities } from "@sva/contracts";

let cloudSpeech = false;

export function readCloudSpeech(): boolean {
  return cloudSpeech;
}

export function writeCloudSpeech(on: boolean): void {
  cloudSpeech = on;
}

// False on any failure, so an unknown server state never enables cloud.
export async function cloudAvailable(fetcher: typeof fetch, signal?: AbortSignal): Promise<boolean> {
  try {
    const r = await fetcher("/api/capabilities", { cache: "no-store", signal });
    const c = Capabilities.safeParse(await r.json());
    return c.success && c.data.externalProvidersAllowed;
  } catch {
    return false;
  }
}
