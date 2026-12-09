---
status: accepted
date: 2026-12-10
---

# One static UI build ships as PWA and Android APK; iPhone uses the PWA

Sva's UI is a client-rendered Next.js app over IndexedDB, and it already builds as a static export (the Hugging Face Space used one). We make the static export the only UI build and ship it three ways: the installable PWA served by Caddy, an Android APK that bundles the same files in Capacitor, and the PWA installed to the iPhone home screen. The APK exists because Android exact alarms and reliable local notifications are the only way to make medication reminders work when the app is closed; the PWA cannot (Notification Triggers is dead, periodic background sync is unreliable). Source: `docs/research/platform-targets.md`.

## Considered options

- **Capacitor with `server.url` pointing at the hosted site**: rejected, Capacitor documents it as not for production, and it breaks offline.
- **Trusted Web Activity (Bubblewrap)**: rejected, no native alarms.
- **Expo / React Native**: rejected, full UI rewrite.
- **Tauri or Electron desktop**: rejected, the PWA install covers desktop.
- **Native iOS app**: deferred, needs the paid Apple program for anything beyond a 7-day personal install (ADR 0003).

## Consequences

- `next.config.ts` uses `output: "export"`. No Next route handlers, middleware, `headers()` or cookies at runtime. Security headers (CSP and others) move to Caddy.
- The UI calls the API through one `apiUrl()` helper. Same origin on the web; an absolute HTTPS origin inside the APK. Auth uses bearer tokens so both work (ADR 0005).
- A `lib/platform` seam picks web or native implementations (notifications, share, camera, haptics) at runtime.
- Capacitor 9 needs Node 24 for the build; the web engines field moves to Node 24.
- The APK is built and signed in GitHub Actions and attached to a GitHub Release. The Android package name is `in.sva.app` and is never changed after the first install.
