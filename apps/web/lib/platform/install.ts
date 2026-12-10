// Chromium fires beforeinstallprompt once, early in page load, and Safari never fires it.
// The listeners are added once for the whole app, so the offer is kept whatever route is
// open when Settings or the install page mounts later. It lives in memory only.

// Not in lib.dom, so the shape is declared here.
export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

type InstallListener = () => void;

let offer: BeforeInstallPromptEvent | null = null;
let started = false;
const listeners = new Set<InstallListener>();

function notify() {
  listeners.forEach((listener) => listener());
}

export function startInstallCapture() {
  if (started || typeof window === "undefined") return;
  started = true;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    offer = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    offer = null;
    notify();
  });
}

export function subscribeInstallOffer(listener: InstallListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getInstallOffer(): BeforeInstallPromptEvent | null {
  return offer;
}

export function clearInstallOffer() {
  offer = null;
  notify();
}
