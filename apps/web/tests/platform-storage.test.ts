import { afterEach, describe, expect, it, vi } from "vitest";
import manifest from "@/app/manifest";
import { detectInstallPlatform, getStorageStatus, requestPersistentStorage } from "@/lib/platform/storage";

function stubStorage(storage: Partial<StorageManager> | undefined) {
  vi.stubGlobal("navigator", { storage, userAgent: "", maxTouchPoints: 0 });
}

function stubBrowser(options: { userAgent: string; maxTouchPoints?: number; standalone?: boolean; displayStandalone?: boolean }) {
  vi.stubGlobal("window", {
    matchMedia: () => ({ matches: options.displayStandalone === true }),
  });
  vi.stubGlobal("navigator", {
    userAgent: options.userAgent,
    maxTouchPoints: options.maxTouchPoints ?? 0,
    standalone: options.standalone,
    storage: undefined,
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("requestPersistentStorage", () => {
  it("reports persisted when the browser grants persistence", async () => {
    stubStorage({ persist: async () => true });
    await expect(requestPersistentStorage()).resolves.toBe("persisted");
  });

  it("reports not-persisted when the browser declines, without claiming a guarantee", async () => {
    stubStorage({ persist: async () => false });
    await expect(requestPersistentStorage()).resolves.toBe("not-persisted");
  });

  it("reports unsupported when the storage manager is missing", async () => {
    stubStorage(undefined);
    await expect(requestPersistentStorage()).resolves.toBe("unsupported");
  });

  it("reports unsupported when the request throws", async () => {
    stubStorage({
      persist: async () => {
        throw new Error("denied");
      },
    });
    await expect(requestPersistentStorage()).resolves.toBe("unsupported");
  });
});

describe("getStorageStatus", () => {
  it("reads the grant and usage estimate without requesting persistence", async () => {
    const persist = vi.fn(async () => true);
    stubStorage({
      persisted: async () => true,
      persist,
      estimate: async () => ({ usage: 1024, quota: 4096 }),
    });
    await expect(getStorageStatus()).resolves.toEqual({ persist: "persisted", usageBytes: 1024, quotaBytes: 4096 });
    expect(persist).not.toHaveBeenCalled();
  });

  it("reports not-persisted with null estimate when estimate is unavailable", async () => {
    stubStorage({ persisted: async () => false });
    await expect(getStorageStatus()).resolves.toEqual({ persist: "not-persisted", usageBytes: null, quotaBytes: null });
  });

  it("reports unsupported when persisted() is missing", async () => {
    stubStorage({});
    await expect(getStorageStatus()).resolves.toEqual({ persist: "unsupported", usageBytes: null, quotaBytes: null });
  });
});

describe("detectInstallPlatform", () => {
  it("returns standalone when launched from the home screen (display-mode)", () => {
    stubBrowser({ userAgent: "Mozilla/5.0 (Linux; Android 14)", displayStandalone: true });
    expect(detectInstallPlatform()).toBe("standalone");
  });

  it("returns standalone for iOS navigator.standalone", () => {
    stubBrowser({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)", standalone: true });
    expect(detectInstallPlatform()).toBe("standalone");
  });

  it("returns ios-safari for an iPhone browser", () => {
    stubBrowser({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1" });
    expect(detectInstallPlatform()).toBe("ios-safari");
  });

  it("returns ios-safari for iPadOS that reports a desktop Macintosh user agent", () => {
    stubBrowser({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15", maxTouchPoints: 5 });
    expect(detectInstallPlatform()).toBe("ios-safari");
  });

  it("returns android-chromium for an Android browser", () => {
    stubBrowser({ userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36" });
    expect(detectInstallPlatform()).toBe("android-chromium");
  });

  it("returns desktop for a desktop browser", () => {
    stubBrowser({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120.0 Safari/537.36" });
    expect(detectInstallPlatform()).toBe("desktop");
  });
});

describe("app/manifest", () => {
  it("declares standalone display, start URL, and maskable icon", () => {
    const data = manifest();
    expect(data.name).toBe("Sva");
    expect(data.start_url).toBe("/");
    expect(data.display).toBe("standalone");
    expect(data.icons?.map((icon) => icon.src)).toEqual([
      "/icons/icon-192.png",
      "/icons/icon-512.png",
      "/icons/icon-maskable-512.png",
    ]);
    expect(data.icons?.some((icon) => icon.purpose === "maskable")).toBe(true);
  });
});

describe("lib/platform/install", () => {
  // The module keeps its listeners and offer at module scope, so each test loads a fresh copy.
  async function loadInstall() {
    vi.resetModules();
    return import("@/lib/platform/install");
  }

  function installEvent() {
    return Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: async () => undefined,
      userChoice: Promise.resolve({ outcome: "dismissed" as const, platform: "web" }),
    });
  }

  it("stores the beforeinstallprompt offer and cancels the browser's own prompt", async () => {
    const target = new EventTarget();
    vi.stubGlobal("window", target);
    const install = await loadInstall();
    install.startInstallCapture();
    const event = installEvent();
    target.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(install.getInstallOffer()).toBe(event);
  });

  it("notifies subscribers and stops after unsubscribe", async () => {
    const target = new EventTarget();
    vi.stubGlobal("window", target);
    const install = await loadInstall();
    install.startInstallCapture();
    const listener = vi.fn();
    const unsubscribe = install.subscribeInstallOffer(listener);
    target.dispatchEvent(installEvent());
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    target.dispatchEvent(installEvent());
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("clears the offer when the app is installed", async () => {
    const target = new EventTarget();
    vi.stubGlobal("window", target);
    const install = await loadInstall();
    install.startInstallCapture();
    target.dispatchEvent(installEvent());
    target.dispatchEvent(new Event("appinstalled"));
    expect(install.getInstallOffer()).toBeNull();
  });

  it("adds its window listeners once however often capture is started", async () => {
    const target = new EventTarget();
    const add = vi.spyOn(target, "addEventListener");
    vi.stubGlobal("window", target);
    const install = await loadInstall();
    install.startInstallCapture();
    install.startInstallCapture();
    expect(add).toHaveBeenCalledTimes(2);
  });
});
