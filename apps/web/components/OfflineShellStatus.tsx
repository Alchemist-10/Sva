"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

function subscribe(change: () => void) {
  window.addEventListener("online", change);
  window.addEventListener("offline", change);
  return () => {
    window.removeEventListener("online", change);
    window.removeEventListener("offline", change);
  };
}

function browserStatus() {
  if (!navigator.onLine) return "offline";
  return "serviceWorker" in navigator ? "online" : "unsupported";
}

export function OfflineShellStatus() {
  const status = useSyncExternalStore(subscribe, browserStatus, () => "online");
  const [registrationFailed, setRegistrationFailed] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    let active = true;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      if (active && navigator.onLine) setRegistrationFailed(true);
    });
    return () => { active = false; };
  }, []);

  if (status === "offline") {
    return <p role="status" className="hint">This browser reports no network connection. Saved records stay on this device; the voice status below says whether the local host is still reachable.</p>;
  }
  if (process.env.NODE_ENV === "production" && (status === "unsupported" || registrationFailed)) {
    return <p role="status" className="hint">This browser could not prepare the offline page.</p>;
  }
  return null;
}
