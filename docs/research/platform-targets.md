# Delivery targets for Sva 1.0 (PWA, Android, iOS, desktop)

Researched 2026-12-10. All "verified" items cite a source fetched that day. "Inference" marks my reasoning, not a source claim.

## Question

Best delivery targets for Sva 1.0 and how to build them from the existing Next.js 16 app (apps/web, `output: "standalone"`, same-origin `/api/*` proxy route handlers, hand-written `public/sw.js`, IndexedDB data) with minimal rework.

## Short answer

- Ship the PWA first (already half there: hand-written `sw.js` that caches only the public shell). Add `app/manifest.ts`, icons, `navigator.storage.persist()`, and Web Push (VAPID) for Android and iOS 16.4+ installed-only. Keep the hand-written `sw.js`; do not adopt Serwist (see section 2).
- Android: use Capacitor (current: `@capacitor/core` and `@capacitor/android` 9.1.1, `@capacitor/local-notifications` 9.0.0). Do NOT use remote-URL mode (`server.url`); Capacitor docs say it is for live reload and "not intended for use in production". Bundle a static export (`output: "export"`) and call the Azure API over HTTPS with CORS and bearer tokens.
- Exact medication alarms need `SCHEDULE_EXACT_ALARM` (user grants "Alarms & reminders"), not `USE_EXACT_ALARM`. Play policy limits `USE_EXACT_ALARM` to alarm, timer and calendar apps; medication reminders are not listed, and a wrong declaration blocks publishing. For sideloaded APK this does not matter, but the permission still must be handled.
- TWA (Bubblewrap/PWABuilder) is the cheapest APK but cannot do native alarms, and its alarm story is the same as the PWA's (Web Push only). Reject for 1.0 because closed-app reminders are the core Android value. Expo/React Native: reject (full rewrite).
- Sideload APK: sign with your own keystore, build in GitHub Actions on `ubuntu-latest` with Gradle, no Android Studio. Android developer verification starts 2026-09-30 in Brazil, Indonesia, Singapore, Thailand; global in 2027. India is not in the first wave, but register a free "limited distribution" account (up to 50 devices, no fee, no government ID) now.
- iOS: Capacitor needs Xcode 27 and a Mac; note only. Fall back to the iOS PWA (home screen, Web Push, no alarms).
- Desktop: PWA install is enough. Do not build Tauri or Electron for 1.0.
- Decisions to make now (section 7): API base URL abstraction, bearer-token auth (not cookies), static-export compatibility of every page, a `platform` module that hides Capacitor vs web, and a single reminder-scheduler interface with web and native implementations.

## 1. What the repo has today (read-only)

Verified from files in repo:

- `apps/web/package.json`: Next 16.4.6, React 19.3.1, engines node >=22.12. No PWA or Capacitor deps.
- `apps/web/next.config.ts`: `output: "standalone"`, async `headers()` (CSP with `connect-src 'self'`, `Permissions-Policy: microphone=(self), camera=()`). Note `camera=()` blocks OCR camera capture in the browser; it must change when OCR lands.
- `apps/web/public/sw.js`: caches only `/` plus `/_next/static/**` and two fonts; no push, notification, sync or fetch handler for other routes. Nothing in it is Serwist-compatible by default (custom prune and digest logic).
- No `manifest` file found in the three files I was asked to read; confirm with `ls apps/web/app apps/web/public` before adding.

## 2. PWA

### Manifest and install

- Next 16 supports `app/manifest.ts` (name, short_name, start_url, `display: 'standalone'`, colors, 192 and 512 PNG icons). Source: Next.js PWA guide (lastUpdated 2026-11-23).
- Browsers prompt automatically on HTTPS with a valid manifest; `beforeinstallprompt` "does not work on Safari iOS", so Next docs advise against a custom install button. iOS needs Share, Add to Home Screen. Same source.
- Inference: show a small, optional "Install" hint: on Chromium use `beforeinstallprompt` if it fires; on iOS Safari show static instructions when `navigator.standalone` is false and the UA is iOS. Detect installed with `matchMedia('(display-mode: standalone)')`.

### Web Push

- Next docs flow: `web-push generate-vapid-keys`; `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`; SW `push` and `notificationclick` handlers. The doc sample stores subscriptions in a module variable and says this is not persistent: store them in the new Postgres.
- iOS/iPadOS: Web Push works only for sites added to the Home Screen with a manifest `display` of `standalone` or `fullscreen`, iOS/iPadOS 16.4+. Permission must be requested from a user gesture. No Apple Developer membership needed. Badging API supported. Source: WebKit blog 13878. (The post does not mention VAPID or EU specifics; I did not verify EU behaviour.)
- Inference: push is best-effort delivery, not a medication alarm. Use it for caregiver alerts and "dose due" nudges, and label it that way (AGENTS.md already forbids promising PWA alarms).

### Notification Triggers (scheduled local notifications)

- Chrome status page: origin trial "Complete", launch "Not started", and a banner says development of the API has ended. Android Chrome fired triggers without network; desktop only while Chrome runs. Source: developer.chrome.com/docs/web-platform/notification-triggers.
- Verdict: dead end. Never ship on it. Not in Safari or Firefox (inference from the status above; I did not fetch a compat table).

### Periodic background sync

- MDN: experimental, limited availability, not Baseline. In Chrome the permission is granted only to an installed PWA and depends on site engagement; interval is a hint, not a guarantee.
- Verdict: do not rely on it. At most an opportunistic Android-Chrome refresh of the shell.

### IndexedDB persistence

- `navigator.storage.persist()`: Baseline widely available, secure context only, not in Workers; browser may refuse. Source: MDN StorageManager.persist.
- Safari 17+: quota is 60% of disk per origin for browser, 15% for other apps (home-screen web apps get the same as browser); `persist()` is granted by heuristics such as being a Home Screen web app. Source: WebKit blog 14403. That article does not state any 7-day eviction rule; my memory is that WebKit's 7-day cap for script-writable storage exempts Home Screen web apps (Inference, unverified today).
- Action: call `persist()` after the first profile is created and after install; show the result in Settings; offer the existing JSON export as backup. This matters more than any other PWA item because all health data lives in IndexedDB.

### Microphone in standalone

- Inference/known behaviour: `getUserMedia` works in installed Chromium PWAs on HTTPS. iOS standalone WebApps support `getUserMedia` since iOS 13.4 but re-prompt more often; test on a real device. I did not fetch a primary source for this; treat as a test item.
- `Permissions-Policy: microphone=(self)` already set.

### Serwist vs hand-written sw.js

- Serwist has an `@serwist/turbopack` package (install `@serwist/turbopack esbuild-wasm serwist`, route handler plus `SerwistProvider`) per Serwist docs, but I found no release note confirming it works on Next 16 builds, and a community template disables the SW in dev to avoid Turbopack friction. Source: serwist docs and search (unverified compatibility).
- Recommendation: keep hand-written `sw.js`. It already implements a deliberate "public shell only, never cache health data" policy with a unit test (`tests/offline-shell.test.ts`); Serwist's default precache and runtime caching would work against that policy. Add `push` and `notificationclick` handlers to the same file, with generic notification text (no health content, per AGENTS.md). Revisit Serwist only if you want runtime image caching for the landing page.
- Constraint: `/sw.js` should be served `Cache-Control: no-cache`; Next docs show a `headers()` example for it. Add that header.

## 3. Android

### Options compared

| | Capacitor 9 (bundled static) | Capacitor remote `server.url` | TWA (Bubblewrap / PWABuilder) | Expo / React Native |
|---|---|---|---|---|
| Rework | Medium (static export, API base URL) | Low | Lowest | Full rewrite |
| Native exact alarms | Yes (plugin) | Yes | No | Yes |
| Works offline (UI) | Yes, assets in APK | No (needs server) | SW shell only | Yes |
| IndexedDB survives | In WebView storage | In WebView storage (origin = server) | In Chrome storage | n/a (rewrite) |
| Docs stance | Supported | "not intended for use in production" | Supported | n/a |
| Native APIs (SMS/call intent, share, camera) | Plugins | Plugins | Browser APIs only | Native |

Sources: Capacitor config docs (server.url); Chrome TWA overview and quick start (TWA runs in Chrome 72+, falls back to Custom Tab if Digital Asset Links verification fails, host app has no access to web content, cookies or localStorage; Bubblewrap CLI: `bubblewrap init --manifest=<url>`, `bubblewrap build`).

### Capacitor version and toolchain (verified 2026-12-10)

- `@capacitor/core` 9.1.1, `@capacitor/android` 9.1.1 (peer `@capacitor/core ^9.1.0`), `@capacitor/local-notifications` 9.0.0 (npm registry).
- Capacitor 9 requires: Node 24+, Android Studio 2026.1.4+ (only for IDE use), minSdk 26, compileSdk and targetSdk 37, AGP 9.4.1, Gradle 9.8.2, Xcode 27 and iOS 16+ for iOS. JDK version is not stated on the upgrade page. R8 is on by default for release builds; edge-to-edge enabled in `MainActivity`; apps targeting API 37 need `ACCESS_LOCAL_NETWORK` for local network access. Source: capacitorjs.com/docs/updating/9-0.
- Conflict to resolve: `apps/web` says `engines.node >=22.12`, Capacitor 9 needs Node 24. Bump engines and CI Node to 24 for the mobile job (or the whole repo).
- Capacitor 8 (previous major) is an option only if Node 24 is a blocker; I did not verify Capacitor 8 requirements.

### Remote URL mode vs static export + remote API

Facts:
- Config docs: `server.url` "intended for use with live-reload servers", "not intended for use in production". `allowNavigation`, `cleartext` carry the same warning. `androidScheme` defaults to `https`.
- Static export unsupported features (Next docs, lastUpdated 2026-12-02): route handlers that use Request, cookies, rewrites, redirects, `headers()`, proxy, server actions, dynamic routes without `generateStaticParams`, default image loader, Cache Components. Route handlers allowed only as `GET` with `dynamic = 'force-static'`.
- A Capacitor forum thread reports setting `server.url` or `hostname` removes the secure context and breaks `getUserMedia` unless `androidScheme` is https (community source, not primary; treat as a test item).

Analysis (Inference):
- Remote-URL mode keeps all current code but the app is a thin browser shell, fails offline (conflicts with local-first), and "WebView of a website" apps risk Play's minimum-functionality review. Also the WebView origin becomes the server, so IndexedDB is tied to the Azure hostname and a domain change loses all patient data.
- Static export fits Sva well: pages are client components talking to IndexedDB, and server-only code is just `/api/*` proxy handlers. In export mode drop those handlers and call the FastAPI service directly at `https://<api-host>`.
- Consequences to plan for:
  - CORS: Capacitor Android origin is `https://localhost` (default scheme), iOS `capacitor://localhost`. Add both plus the web origin to FastAPI CORS allowlist with explicit headers (`Authorization`, `Content-Type`).
  - Cookies: requests from `https://localhost` to `https://api.example` are cross-site; third-party cookie rules make cookie auth fragile. Use bearer access tokens (short-lived) plus refresh token.
  - Token storage: `localStorage` is weak; use a Keystore/Keychain-backed secure storage plugin on native (I did not evaluate specific plugins), memory plus httpOnly refresh cookie on web. AGENTS.md also forbids health data in localStorage; tokens are not health data but keep them out too.
  - CSP: `headers()` does not run in static export. Move CSP into a `<meta http-equiv>` for the native build or accept Capacitor's WebView defaults; `connect-src` must include the API origin.
  - Service worker: do not register `sw.js` inside Capacitor (assets are local); gate on `Capacitor.isNativePlatform()`.
  - Dev: Capacitor 9 changed live reload to `cap run --url`.

### Native features

| Need | Approach | Status |
|---|---|---|
| Exact medication alarms | `@capacitor/local-notifications` 9.0.0 | see below |
| Microphone | Capacitor `BridgeWebChromeClient` handles `AUDIO_CAPTURE`: adds `RECORD_AUDIO` and `MODIFY_AUDIO_SETTINGS`, launches runtime prompt, grants only if all granted (source: Capacitor GitHub). Declare both in `AndroidManifest.xml`. | verified in source |
| SOS call / SMS | `tel:` and `sms:` URIs via `window.location` / `@capacitor/app-launcher` `openUrl`. App Launcher docs accept "a known URLScheme or app package name"; `canOpenUrl` on Android 11+ needs `<queries>` entries. They do not mention tel/sms explicitly. `tel:` opens the dialer pre-filled (user presses call); direct call or silent SMS needs `CALL_PHONE`/`SEND_SMS`, which Play restricts heavily. Use the dialer/composer only. | Inference for tel/sms; test on device |
| Share sheet | `@capacitor/share` (not fetched) or `navigator.share` in WebView | not verified |
| Camera / OCR | `@capacitor/camera` or `<input type=file capture>`; on web, change `Permissions-Policy camera=()` | not verified |
| Background audio | Not needed (turn-based voice); avoid, needs foreground service | Inference |
| Storage | WebView IndexedDB works; persist via `navigator.storage.persist()`; also keep JSON export | Inference |
| Push (FCM) | `@capacitor/push-notifications` needs a Firebase project and `google-services.json`; for 1.0 prefer local notifications plus Telegram/in-app, not FCM | Inference |

### Exact alarms: policy and behaviour

Verified:
- Android 14 changes: `SCHEDULE_EXACT_ALARM` is denied by default for new installs targeting Android 13+ that are not calendar or alarm-clock apps; restore from backup also leaves it denied; apps upgrading from earlier keep it. Calendar and alarm clock apps may declare `USE_EXACT_ALARM` (granted at install), but "Apps will not be able to publish a version... with this permission in the manifest unless they qualify". Source: developer.android.com/about/versions/14/changes/schedule-exact-alarms.
- Play policy page (answer 13161072): `USE_EXACT_ALARM` only if "core functionality supports the need for an exact alarm"; acceptable: alarm or timer apps and calendar apps with event notifications; violators "disallowed from publishing". `SCHEDULE_EXACT_ALARM` is the alternative, user-granted. The page does not mention medication reminders and gives no declaration deadline.
- AlarmManager docs: inexact alarms can slip up to about 1 hour on Android 12+ (Doze, battery saver); alarms are cleared on shutdown (need `RECEIVE_BOOT_COMPLETED` receiver); the permission can be revoked and then exact alarms are cancelled; check `canScheduleExactAlarms()`, listen for `ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED`. Source: developer.android.com alarms/schedule.
- Capacitor plugin: `SCHEDULE_EXACT_ALARM` in manifest needed for exact scheduling on Android 12+; `checkExactNotificationSetting()` and `changeExactNotificationSetting()` exist; as of 8.3.0 `isExactNotification` defaults true, `schedule()` opens "Alarms & reminders" settings if missing, else falls back to inexact with a `warning`; `isExactMandatory`; `allowWhileIdle` notifications fire at most once per 9 minutes per app. Source: capacitorjs.com/docs/apis/local-notifications. (The plugin page lists no Android 15/16 specifics; I did not verify any Android 15 or 16 exact-alarm changes, no primary source fetched.)

Recommendation (Inference):
- Declare `SCHEDULE_EXACT_ALARM`, not `USE_EXACT_ALARM`. Medication reminders are plausibly a "user-intentioned" exact use but are not in Play's allowed list for the auto-granted permission; confirm with Play support before any Play listing.
- Flow: on first reminder setup call `checkExactNotificationSetting()`; if denied, explain in plain language and call `changeExactNotificationSetting()`; if still denied, say reminders may arrive up to about an hour late. Re-check on app resume (`App.appStateChange`) and reschedule everything (also after boot, timezone change).
- Compute reminders from the domain layer (existing slot logic) and push a rolling window (for example next 7 days, ids derived from occurrence IDs) to the native scheduler on every foreground; the app still treats reports as self-reported (no "missed").
- Keep copy generic on the lock screen (no medicine names), consistent with the privacy rules.
- Vendor battery killers (Xiaomi, Oppo, Samsung) can still suppress alarms; add an in-app "battery optimisation" guidance step (Inference; not sourced).

### Distribution: sideload APK and signing

- Build without Android Studio: `npm ci && npm run build:mobile && npx cap sync android && cd android && ./gradlew assembleRelease` on a GitHub-hosted `ubuntu-latest` runner with `actions/setup-node` (Node 24), `actions/setup-java`, and the Android SDK (preinstalled on hosted Ubuntu runners; Inference). Sign with `apksigner` using a keystore from a base64 repository secret; upload the APK as a workflow artifact or release asset. Pin Capacitor 9's required Gradle/AGP (above). JDK version for Capacitor 9 unverified: check `android/` template after `npx cap add android`.
- Sideload users enable "Install unknown apps". Keep the same keystore forever; losing it breaks updates (verification and signature match).
- Android developer verification (developer.android.com/developer-verification, 2026-12-10): effective 2026-09-30 in Brazil, Indonesia, Singapore, Thailand for certified devices on Android 8+; "expanded globally for all apps on certified Android devices in 2027". Unregistered package names then cannot be installed. A "power user advanced flow" and ADB remain. Limited distribution account (students, hobbyists): free, up to 50 devices authorised by QR or link, no government ID, requires Google account with 2FA and a Google payments profile. Source: developer.android.com/developer-verification/guides/limited-distribution.
- Recommendation: register the package name (for example `app.sva.health`, choose once, it is permanent) under a limited distribution account now. It fits "invited testers", and 50 devices is enough for a hackathon showcase. If you later go commercial or exceed 50 devices, move to a full account.
- Play Store (optional, not 1.0): personal accounts created after 2023-11-13 must run a closed test with at least 12 testers for 14 continuous days before production (Play Help 14151465). Health app declaration and medication-reminder specifics not verified.

## 4. iOS via Capacitor (note only)

- Capacitor 9 needs Xcode 27 (a Mac) and iOS 16+; the boot code moves to a SwiftUI `App` struct and SPM builds from `node_modules/@capacitor/ios`. Without a paid Apple account you can only sideload to your own devices with short-lived provisioning; a separate agent covers free sideloading.
- Plugin note: Capacitor 9 Push Notifications drops the iOS `alert` presentation option.
- iOS fallback for a friend's phone: installed PWA (Share, Add to Home Screen), iOS 16.4+ for Web Push; no closed-app scheduled alarms; mic works in Safari; WebGPU is on by default in Safari iOS 26+ per caniuse.

## 5. Desktop

- PWA install covers Chrome/Edge on Windows, macOS, Linux; no extra work beyond the manifest.
- Tauri 2 uses the system WebView (WebView2, WKWebView, WebKitGTK) and has small bundles; Electron bundles Chromium. Sources disagree on benchmark numbers and I found no primary doc on mic permission handling in either. Both would need the same static-export decision as Capacitor (Tauri) or a bundled Node server (Electron).
- Recommendation (Inference): skip both. The audience is patients and caregivers on phones; desktop is only for judges and admins, where a PWA or plain browser is enough. Revisit if a clinic kiosk requirement appears.

## 6. Feature availability matrix

Legend: Y yes, P partial/best-effort, N no. Mostly Inference built from sources above; "test" means verify on a real device.

| Feature | Desktop PWA | Android PWA (Chrome) | iOS PWA (Home Screen) | Android Capacitor APK | iOS Capacitor |
|---|---|---|---|---|---|
| Reminders with app closed | N | P (Web Push only; Triggers API dead) | P (Web Push only) | Y (local exact alarms, needs permission) | Y (local notifications, not verified here) |
| Push notifications | Y | Y | Y (16.4+, installed only) | Y via FCM, or local | Y via APNs (paid account) |
| Microphone | Y | Y | Y (test) | Y (RECORD_AUDIO prompt) | Y |
| Offline UI | Y (shell) | Y (shell) | Y (shell) | Y (bundled assets) | Y |
| IndexedDB durability | P (persist heuristics) | P (persist heuristics) | P (Safari heuristics) | P (WebView storage, still evictable by uninstall) | P |
| Camera for OCR | Y (needs Permissions-Policy change) | Y | Y | Y (plugin or input capture) | Y |
| tel:/sms: SOS | N | P (dialer/composer) | P | Y (dialer/composer) | P |
| Share sheet | P | Y (Web Share) | Y | Y | Y |
| On-device ML (WebGPU) | Y (Chrome/Edge) | Y, Chrome for Android listed as supported (caniuse) | Y, Safari 26+ | Depends on WebView; not in caniuse page, test | Safari/WKWebView 26+, test |
| Sideload without store | n/a | n/a | via Home Screen | Y (signed APK) | Hard (see iOS agent) |

## 7. Recommended order of work

1. PWA basics (1 to 2 days): `app/manifest.ts` and icons; `/sw.js` no-cache header; `navigator.storage.persist()` plus status in Settings; install hint; push and notificationclick in `sw.js`; VAPID keys and subscription table in the new Postgres.
2. Platform seam (do before step 3): create `lib/platform/` with `isNative()`, `apiBase()`, `scheduler` (web and native), `openDialer(number)`, `openSms(number, body)`, `share()`. Components never import `@capacitor/*` directly.
3. API base URL: replace hard-coded `/api/...` in client code with `apiUrl(path)`. Web keeps same-origin (proxy routes stay); native uses `NEXT_PUBLIC_API_BASE` (public URL, not secret). Per AGENTS.md the browser must not learn `API_INTERNAL_URL`; a separate public API host for native is a new, deliberate exposure: put it behind the same rate limits and auth.
4. Static-export build target: second config path, for example `BUILD_TARGET=mobile next build` sets `output: "export"` and excludes `app/api/**`. Audit every page for dynamic routes and request-bound code; `headers()`, rewrites and proxy do not apply. Run it in CI as a check now so it never rots.
5. Auth: bearer access token plus rotating refresh token; CORS allowlist for `https://localhost`, `capacitor://localhost` and the web origin. No cookie dependency in the native path.
6. Capacitor Android: `npm i @capacitor/core @capacitor/cli @capacitor/android @capacitor/local-notifications` (all 9.x), `npx cap add android`, `webDir: "out"`, manifest permissions (`RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`, `POST_NOTIFICATIONS`, `SCHEDULE_EXACT_ALARM`, `RECEIVE_BOOT_COMPLETED`), Node 24 CI.
7. Native reminders: implement scheduler with exact-alarm permission flow, resync on foreground, boot and timezone change.
8. GitHub Actions: build, sign, upload APK; document keystore backup; register package name in Android Developer Console (limited distribution).
9. SOS: dialer and SMS composer buttons using emergency contacts from the account server (tel: pre-filled only).
10. Later: OCR camera, on-device ML, Telegram. iOS Capacitor only if a Mac and a free-provisioning path exist.

Code decisions to make now to avoid rework:
- Single `apiUrl()` wrapper and one `fetch` helper that attaches the bearer token.
- No `cookies()`, server actions or request-bound route handlers in pages that must ship in the static export.
- Keep domain and reminder logic pure and shared; the platform layer only adapts "schedule these occurrences".
- Stable, deterministic notification IDs derived from occurrence IDs (already a design rule) so native reschedule is idempotent.
- Fix the Android package name and web origin early: both anchor IndexedDB and signing identity; changing either orphans user data.

## Risks and unknowns

- Capacitor 9 is very new relative to the plugin ecosystem; third-party plugins (secure storage, SMS) may lag. Verify each before adopting.
- Play policy for medication reminders and `USE_EXACT_ALARM` unconfirmed; no deadline found. Ask Play support or avoid Play for 1.0.
- Android 15/16 exact-alarm behaviour changes not verified (no primary source fetched).
- India is not yet in the Android verification enforcement list, but "2027 global" is vague; register early.
- Serwist/Next 16 compatibility unverified; decision does not depend on it.
- iOS standalone microphone and Safari IndexedDB eviction for Home Screen apps need device tests.
- Vendor battery optimisation can still delay alarms despite the exact-alarm permission.
- A separate public API host (needed for the static-export route) increases exposed attack surface compared with today's internal-only upstream.
- Many search results for Tauri/Electron were secondary blogs; no primary comparison done.

## Sources (all accessed 2026-12-10)

- https://capacitorjs.com/docs/updating/9-0 : Capacitor 9 requirements and breaking changes.
- https://registry.npmjs.org/@capacitor/core/latest , https://registry.npmjs.org/@capacitor/android/latest , https://registry.npmjs.org/@capacitor/local-notifications/latest : latest versions 9.1.1, 9.1.1, 9.0.0.
- https://capacitorjs.com/docs/config : `server.url` not for production, androidScheme, cleartext.
- https://capacitorjs.com/docs/apis/local-notifications : exact alarm options and methods.
- https://capacitorjs.com/docs/apis/app-launcher : openUrl/canOpenUrl, Android `queries`.
- https://raw.githubusercontent.com/ionic-team/capacitor/main/android/capacitor/src/main/java/com/getcapacitor/BridgeWebChromeClient.java : mic permission handling.
- https://developer.android.com/about/versions/14/changes/schedule-exact-alarms : Android 14 exact alarm change, USE_EXACT_ALARM.
- https://support.google.com/googleplay/android-developer/answer/13161072 : Play exact alarm policy.
- https://developer.android.com/develop/background-work/services/alarms/schedule : alarm types, permissions, boot behaviour.
- https://developer.android.com/developer-verification and /guides/limited-distribution : verification timeline, limited accounts.
- https://support.google.com/googleplay/android-developer/answer/14151465 : closed testing requirement.
- https://developer.chrome.com/docs/android/trusted-web-activity/overview and /quick-start : TWA and Bubblewrap.
- https://nextjs.org/docs/app/guides/progressive-web-apps : manifest, push, install, static export note.
- https://nextjs.org/docs/app/guides/static-exports : static export unsupported features.
- https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/ : iOS Web Push requirements.
- https://webkit.org/blog/14403/updates-to-storage-policy/ : Safari storage quotas and persist.
- https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist : persist().
- https://developer.mozilla.org/en-US/docs/Web/API/Web_Periodic_Background_Synchronization_API : periodic sync status.
- https://developer.chrome.com/docs/web-platform/notification-triggers : Notification Triggers status.
- https://caniuse.com/webgpu : WebGPU support.
- Serwist Turbopack docs (via search result serwist.pages.dev/docs/next/turbo) : setup only, compatibility unconfirmed.
- Tauri/Electron comparisons via search results (secondary, dev.to and similar): not relied on.
