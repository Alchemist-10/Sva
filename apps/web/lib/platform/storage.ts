// Browser storage protection and install-platform detection. Nothing here writes
// to localStorage or sessionStorage: the install prompt keeps its state in React only.

export type StoragePersistStatus = "persisted" | "not-persisted" | "unsupported";

export interface StorageStatus {
  persist: StoragePersistStatus;
  usageBytes: number | null;
  quotaBytes: number | null;
}

export type InstallPlatform = "standalone" | "ios-safari" | "android-chromium" | "desktop";

function storageManager(): StorageManager | null {
  if (typeof navigator === "undefined" || !navigator.storage) return null;
  return navigator.storage;
}

// Asks the browser to keep this origin's data under storage pressure. The browser decides; a
// refusal is reported as not-persisted, never as a guarantee either way.
export async function requestPersistentStorage(): Promise<StoragePersistStatus> {
  const manager = storageManager();
  if (!manager || typeof manager.persist !== "function") return "unsupported";
  try {
    return (await manager.persist()) ? "persisted" : "not-persisted";
  } catch {
    return "unsupported";
  }
}

// Reads the current grant without asking for one, plus the usage estimate when the browser gives it.
export async function getStorageStatus(): Promise<StorageStatus> {
  const manager = storageManager();
  if (!manager || typeof manager.persisted !== "function") return { persist: "unsupported", usageBytes: null, quotaBytes: null };
  let persist: StoragePersistStatus;
  try {
    persist = (await manager.persisted()) ? "persisted" : "not-persisted";
  } catch {
    persist = "unsupported";
  }
  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;
  if (typeof manager.estimate === "function") {
    try {
      const estimate = await manager.estimate();
      usageBytes = estimate.usage ?? null;
      quotaBytes = estimate.quota ?? null;
    } catch {
      // The estimate is optional detail; the persistence state above stands on its own.
    }
  }
  return { persist, usageBytes, quotaBytes };
}

// Safari on iOS only offers Add to Home Screen through its share sheet, and every iOS browser
// runs on WebKit, so all iOS browsers get the iPhone steps.
export function detectInstallPlatform(): InstallPlatform {
  // Non-browser callers (prerender) get the desktop guidance; components read this after hydration.
  if (typeof window === "undefined" || typeof navigator === "undefined") return "desktop";
  const standaloneQuery = typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches;
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (standaloneQuery || iosStandalone) return "standalone";
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios-safari";
  if (/Android/.test(ua)) return "android-chromium";
  return "desktop";
}
