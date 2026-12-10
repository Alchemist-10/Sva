"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { detectInstallPlatform, requestPersistentStorage, type StoragePersistStatus } from "@/lib/platform/storage";

// Chromium's install event. It is not in lib.dom and Safari never fires it, so the shape is declared here.
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const subscribeNothing = () => () => undefined;

export function InstallPrompt() {
  // The platform is read from the browser, never stored; the server render sees null and shows no platform text.
  const platform = useSyncExternalStore(subscribeNothing, detectInstallPlatform, () => null);
  const [offer, setOffer] = useState<BeforeInstallPromptEvent | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setOffer(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setOffer(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = async () => {
    const pending = offer;
    if (!pending) return;
    // The browser allows one prompt per event, so the button goes before the prompt opens.
    setOffer(null);
    try {
      await pending.prompt();
      const choice = await pending.userChoice;
      setNote(choice.outcome === "accepted" ? "Sva is being added to this device." : "Install was cancelled. You can use the steps on the install page instead.");
    } catch {
      setNote("This browser did not open the install prompt. Use the steps on the install page.");
    }
  };

  return (
    <section className="section" aria-labelledby="install-heading">
      <h2 id="install-heading" className="section-heading">
        Install Sva
      </h2>
      {platform === "standalone" ? (
        <p className="hint">Sva is open as an installed app on this device.</p>
      ) : (
        <>
          {offer && (
            <div className="actions">
              <button type="button" className="button button-primary" onClick={install}>
                Install Sva
              </button>
            </div>
          )}
          {platform === "ios-safari" && <p className="hint">On iPhone, add Sva to your Home Screen from Safari before you add any records.</p>}
          <p className="hint">
            <Link href="/install">Step-by-step install and device storage</Link>
          </p>
        </>
      )}
      {note && (
        <p className="hint" role="status">
          {note}
        </p>
      )}
    </section>
  );
}

const RESULT: Record<StoragePersistStatus, string> = {
  persisted:
    "Granted. The browser has agreed to keep this site's saved data under normal storage pressure. That is not a guarantee: the browser can still clear it when the device is very short of space, or if you clear site data.",
  "not-persisted":
    "Not granted. The browser did not agree to keep this site's saved data persistently right now, so it may be cleared under storage pressure. Export a JSON backup in Settings.",
  unsupported: "This browser cannot report storage protection. Export a JSON backup in Settings so you keep a copy.",
};

export function StoragePersistenceCheck() {
  const [result, setResult] = useState<StoragePersistStatus | null>(null);
  const [busy, setBusy] = useState(false);

  const check = async () => {
    setBusy(true);
    setResult(await requestPersistentStorage());
    setBusy(false);
  };

  return (
    <section className="section" aria-labelledby="storage-heading">
      <h2 id="storage-heading" className="section-heading">
        Device storage protection
      </h2>
      <p className="hint">
        Asks the browser to keep the records saved in Sva (persistent storage). It is not a guarantee. Export a JSON backup in Settings from time to time.
      </p>
      <div className="actions">
        <button type="button" className="button" disabled={busy} onClick={check}>
          {busy ? "Checking storage protection" : "Check device storage protection"}
        </button>
      </div>
      {result && (
        <p className="hint" role="status">
          {RESULT[result]}
        </p>
      )}
      <p className="hint">
        <Link href="/settings">Open Settings to export a JSON backup</Link>
      </p>
    </section>
  );
}
