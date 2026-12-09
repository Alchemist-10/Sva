# Running Sva on a friend's iPhone without a paid Apple Developer account

Date: 2026-12-10. Location: India (not EU). Lead has a Mac.

## Question

What are all viable ways, as of Dec 2026, to run Sva on a friend's iPhone without the paid Apple Developer Program, and what are the limits of each? What to use for the hackathon showcase and what later.

## Short answer

- Recommended for the showcase: **PWA via Safari "Add to Home Screen"**, served over HTTPS from the Azure VM. Zero Apple account, zero 7-day expiry, works on any iPhone on iOS 16.4+ in India. Web push works (standalone only). Caveat: mic permission re-prompting and iOS 26 audio bugs in standalone PWAs; test on the friend's exact iOS version first.
- Fallback / "real app" option: **Xcode Personal Team + Capacitor build** installed from the lead's Mac. Free, but the profile expires every 7 days, max 3 apps and 3 devices per account, phone must be cabled (or Wi-Fi paired) to the Mac to reinstall. Good for a demo-day install, bad for a tester who keeps the phone for weeks.
- **AltStore / SideStore** automate the 7-day re-sign but are still bound by the same free-account limits (3 apps incl. the store itself, 10 App IDs per week). They add fragility on iOS 26 (VPN/anisette dependencies). Not worth it for a showcase; consider only if the friend must keep a native build for weeks.
- **TestFlight, ad hoc, enterprise all require a paid account.** Official fee is 99 USD/year in local currency where available; forum reports say about INR 8,700, and several India users report payment failures. Not verified from an Apple price page.
- Free provisioning cannot do APNs push (no Push Notifications capability); local notifications via UNUserNotificationCenter do not need any entitlement (Inference, see below), so a Capacitor build can still do dose reminders locally.
- No Apple policy change makes sideloading or alternative marketplaces available in India as of Dec 2026. The CCI antitrust case is ongoing and unresolved. Brazil got alternative marketplaces in iOS 26.5; India did not.
- Later (production): pay the 99 USD for TestFlight (up to external testers) and App Store, or ship Android APK plus PWA for iOS.

## 1. Xcode free Personal Team

Verified (Apple, compare-memberships page):
- Up to 10 App IDs, expiring after 7 days.
- Up to 3 registered devices, expiring after 7 days.
- Up to 3 apps installed per device. Profiles expire 7 days from issuance; rebuild and reinstall after expiry.

Other points:
- Friend's device under the lead's free Apple ID: yes, any iPhone can be registered to the Personal Team when it is connected to the Mac running Xcode and chosen as the run destination (Xcode registers the device automatically). The friend does not need to give their Apple ID or password. The lead's Apple ID is used for signing. Counts against the lead's 3-device cap. (Inference from standard Xcode behavior; consistent with Apple's "3 devices" limit, not separately quoted from an Apple page.)
- Physical connection: needed for the initial install. After enabling "Connect via network" in Xcode's Devices window, later reinstalls can be wireless on the same Wi-Fi, but the Mac must be present at each 7-day renewal. (Inference.)
- Developer Mode: required on iOS 16+ for developer-signed builds. Settings > Privacy & Security > Developer Mode > on > restart > confirm with passcode. The option only appears after the phone has been connected to Xcode once (Apple documentation; fetched summary).
- Trust: after first install, Settings > General > VPN & Device Management > trust the lead's developer profile. (Inference, standard flow.)
- Blocked capabilities on a Personal Team (secondary source, verify in Xcode): Push Notifications, Associated Domains, and generally anything needing a paid portal service. App Groups and iCloud are unreliable or blocked. Background Modes declared in Info.plist do not need membership, but modes that depend on push do. Apple's own capability page could not be fetched in readable form, so treat this list as Inference; Xcode shows the error at signing time.
- Bundle ID must be unique to the lead's team; changing it consumes another of the 10 weekly App IDs.

## 2. AltStore, SideStore, Sideloadly

All of them re-sign the IPA with a free Apple ID, so they inherit the Personal Team limits (7 days, 3 apps, 10 App IDs per week).

- **AltStore Classic**: needs AltServer on a Mac/PC on the same Wi-Fi for installs and background refresh. Verified (AltStore FAQ): apps expire after 7 days, AltStore refreshes in the background, 3 sideloaded apps at once, "Refresh All" manual. A 2.3b1 beta (23 May 2026) adds on-device install and refresh without a computer, but it is limited to Patreon supporters, requires iOS 17.4+, and needs a manually entered anisette server URL (AlternativeTo report, secondary).
- **SideStore**: computer needed only for initial setup. Re-signs with your personal certificate and refreshes in the background using an on-device loopback VPN (LocalDevVPN, formerly StosVPN). Verified (SideStore docs): 3 apps including SideStore itself, 10 App IDs per week; paid 99 USD account lifts the 3-app limit and extends expiry to 365 days. A GitHub issue reports refresh failing on iOS 26.4 with SideStore 0.6.2 ("not connected to WiFi and/or StosVPN"); a single report, not confirmed widespread.
- **Sideloadly**: Mac/PC desktop tool, same free-account limits, no auto refresh unless the computer is on the same network. Not researched from a primary source; treat as Inference.
- Risks: anisette servers are third-party and can go down; Apple has historically broken these tools in point releases; installing someone else's signing tooling means entering the lead's Apple ID into it. Use a throwaway Apple ID.
- EU-only AltStore PAL is irrelevant in India.

## 3. PWA on iOS Safari

Verified (WebKit blog, Web Push for web apps on iOS):
- Web Push works on iOS/iPadOS 16.4+ only for sites added to the Home Screen with a manifest whose `display` is `standalone` or `fullscreen`.
- Permission prompt must come from a direct user gesture (a button tap).
- No Apple Developer Program membership needed. Allow `*.push.apple.com` if you filter endpoints.
- User controls per-app in Settings > Notifications. Each push must show a user-visible notification (silent push is not allowed; a badge alone does not count per WebKit badging post).

Storage (verified, WebKit tracking prevention page and storage policy post):
- ITP deletes script-writable storage, including IndexedDB and service worker caches, after 7 days without user interaction for sites in Safari. The Home Screen web app's first-party domain is exempt from that removal.
- Home Screen apps get a separate storage container from Safari, so data entered in Safari is not carried into the installed app. Install first, then create data in the installed app.
- Eviction under disk pressure is still LRU; call `navigator.storage.persist()` (WebKit grants it by heuristics, e.g. when opened as a Home Screen app). Not guaranteed.
- Quota for a Home Screen app is the same as a browser app per WebKit's post.
- A WebKit bug reported in 2026 says IndexedDB readwrite transactions can stop completing in an installed PWA on iOS 26 after subscribing to web push and navigating (unconfirmed; bugs.webkit.org 315804). Test Sva's IndexedDB writes after enabling push.

Microphone (getUserMedia in standalone mode):
- Works in standalone, but permission re-prompting is a long-standing WebKit issue (WebKit bug 215884: prompt recurs when route/hash changes). Forum and bug reports for iOS 26 also describe audio capture and MediaRecorder failing after relaunching a Home Screen app, and a getUserMedia audio NotAllowedError after a media-services reset (reported fixed in iOS 26.1 beta 2). No official fix found. Treat voice in standalone PWA as the main risk for the demo; must be tested on the actual friend's phone and iOS version before demo day.
- Sva's push-to-talk with a single page (no hash routing) reduces repeated prompts. Inference.

Other limits:
- No EU PWA standalone support (iOS 17.4 change); irrelevant in India.
- No background timers; alarms are unreliable unless delivered by web push from the server (needs the account server's notification outbox).
- Installing requires Safari specifically (iOS 16.4 to 25 offered Add to Home Screen only in Safari; newer versions allow other browsers; verify on the device).
- HTTPS required for mic and push, so the Azure VM needs a domain and TLS (e.g. Caddy with Let's Encrypt).

## 4. TestFlight, ad hoc, enterprise

- Apple Developer Program: 99 USD/year, local currency where available (Apple, whats-included). India enrollment is via the Apple Developer app only. INR price is reported as about 8,700 on forums, not confirmed on an Apple page, and several threads report payment failures in India.
- TestFlight is a benefit of App Store Connect access, hence paid membership. Ad hoc provisioning (up to 100 devices per year) and the Enterprise Program (299 USD, requires organization verification) are also paid. The Apple page fetched did not spell out ad hoc limits; the 100-device figure is from general Apple knowledge (Inference).
- Free Apple Accounts cannot use any of these. Fee waivers exist for nonprofits, accredited educational institutions and government entities; a student team is not automatically eligible (an enrolled-institution route might be, ask the college).

## 5. Capacitor iOS with free provisioning

What works (Capacitor local notifications docs, verified): the plugin requests notification permission and schedules local notifications; the only entitlement-gated options are `interruptionLevel: 'critical'` (Critical Alerts entitlement) and `timeSensitive` (Time Sensitive capability). No push entitlement is needed for local notifications. Inference: Apple's `UNUserNotificationCenter` local notifications work on Personal Team builds because only remote push needs `aps-environment`; I did not find an Apple page stating this explicitly. Verify on device.

What Sva loses on free provisioning:
- APNs remote push (Capacitor Push Notifications plugin). Telegram and the server outbox would be the caregiver channel instead.
- Time-sensitive and critical alert levels (reminders may be muted by Focus).
- Associated Domains (universal links), App Groups for extensions/widgets, iCloud, HealthKit is also a restricted capability (Inference).
- The 7-day expiry: the app stops launching until reinstalled. Local data inside the app container is preserved on reinstall over the same bundle ID if the app is not deleted (Inference); deleting the app removes IndexedDB.
- Local notifications scheduled in advance still fire if the app profile has not expired, but not after expiry.
- iOS caps pending local notifications at 64 per app (general Apple behavior, not on the fetched Capacitor page): schedule rolling windows of doses.

Other Capacitor notes (Inference, verify): WKWebView needs `NSMicrophoneUsageDescription` in Info.plist; getUserMedia in a Capacitor WKWebView works on recent iOS and the permission is stored per app, avoiding the standalone-PWA re-prompt problem. IndexedDB in WKWebView is stored in the app container, subject to the same disk-pressure eviction, and `capacitor://localhost` is a secure context. This makes a Capacitor build the more reliable voice surface, at the cost of the 7-day treadmill.

## 6. Apple policy 2025 to 2026, India

- Verified (secondary news, Business Standard and MacRumors): the Competition Commission of India case on App Store dominance continues; India refused to let Apple pause the case (May 2026); Apple agreed to provide financial data (June 2026) and in June filed to have findings discarded. No final order or Apple announcement allows sideloading or alternative marketplaces in India.
- Brazil received alternative marketplaces from iOS 26.5 after a CADE settlement; EU keeps DMA rules. These do not apply to an Indian iPhone.
- Inference: do not plan around an India sideloading change before launch.

## Recommendation

Showcase (now):
1. Primary: PWA on the friend's iPhone via the HTTPS Azure URL. Make the installed app the only place data is created. Rehearse the full voice loop on that phone and iOS version at least two days before.
2. Backup on the same day: Personal Team Capacitor install from the lead's Mac, done the day of the showcase (fresh 7-day window). Only if the PWA voice test fails.
3. Skip AltStore / SideStore / Sideloadly for the showcase.

Later:
- If iOS is a real target: pay the 99 USD (about INR 8,700, verify at enrollment), use TestFlight for external testers, and a Capacitor build with APNs for caregiver pushes.
- Android APK and PWA remain the zero-cost paths.

## Step-by-step: PWA on the friend's iPhone

Prerequisites: iPhone on iOS 16.4 or later, Sva served over HTTPS at a stable URL, `manifest.webmanifest` with `display: "standalone"`, icons, and a registered service worker.

1. On the iPhone, open the HTTPS URL in Safari (not an in-app browser).
2. Tap Share, then "Add to Home Screen", keep "Open as Web App" on if shown, tap Add.
3. Close Safari. Launch Sva from the new Home Screen icon (data lives in this container only).
4. Complete consent. Tap the mic button; allow microphone when iOS prompts. If it re-prompts on each navigation, avoid hash/route changes during a recording.
5. For reminders: tap an in-app "Enable notifications" button (must be a user gesture), allow. Confirm in Settings > Notifications > Sva.
6. Call `navigator.storage.persist()` at first launch and keep the app opened at least occasionally.
7. Test: record a synthetic consultation, kill and relaunch the app, confirm data persisted and mic still works. Then send a test web push from the server.

Step-by-step fallback: Capacitor via Personal Team (Mac)
1. `npm i @capacitor/core @capacitor/ios @capacitor/local-notifications` then `npx cap add ios` and `npx cap sync ios`.
2. `npx cap open ios`. In Xcode: Signing & Capabilities > Team > the lead's Apple ID (Personal Team). Set a unique bundle ID. Remove any Push or Associated Domains capability.
3. Add `NSMicrophoneUsageDescription` to Info.plist.
4. On the iPhone, connect by cable, tap Trust. Enable Settings > Privacy & Security > Developer Mode, restart, confirm.
5. In Xcode choose the iPhone as destination and Run. On the iPhone: Settings > General > VPN & Device Management > trust the lead's profile.
6. Repeat step 5 within 7 days to keep it alive.

## Risks and unknowns

- iOS 26 standalone-PWA microphone behavior is the largest unknown; sources are bug reports and forum threads, not Apple docs.
- Free-capability list is secondary-sourced; Apple's capabilities page was not retrievable as text.
- INR price unconfirmed on an Apple page; India payments reported failing in several threads.
- AltStore 2.3b1 details come from one news write-up; SideStore iOS 26.4 breakage from one issue.
- "Friend's device under lead's Apple ID" and wireless reinstall behavior are Inference from standard Xcode behavior.
- No information found on friend's iOS version; features differ below 16.4.

## Sources (all accessed 2026-12-10)

- https://developer.apple.com/support/compare-memberships/ : Personal Team limits (10 App IDs, 3 devices, 3 apps, 7 days).
- https://developer.apple.com/programs/whats-included/ : 99 USD fee, 299 USD enterprise, push in membership.
- https://developer.apple.com/support/enrollment/ : India enrollment through Apple Developer app, fee in local currency (via search summary).
- https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device : Developer Mode steps.
- https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/ : web push requirements, no membership needed.
- https://webkit.org/blog/14112/webkit-features-for-safari-17-0/ : fetched page was actually the badging post; badge requires notification permission and Home Screen app.
- https://webkit.org/tracking-prevention/ : 7-day cap, Home Screen app exemption, IndexedDB included.
- https://webkit.org/blog/14403/updates-to-storage-policy/ : quotas, persist().
- https://bugs.webkit.org/show_bug.cgi?id=215884 and https://bugs.webkit.org/show_bug.cgi?id=315804 : standalone getUserMedia re-prompt; IndexedDB after push in iOS 26 (search results, not opened in full).
- https://faq.altstore.io/altstore-classic/your-altstore.md : 7-day expiry, 3 apps.
- https://docs.sidestore.io/docs/faq : LocalDevVPN, 3 apps, 10 App IDs per week.
- https://alternativeto.net/news/2026/5/altstore-launches-on-device-app-sideloading-without-a-computer-or-altserver/ : AltStore Classic 2.3b1.
- https://github.com/SideStore/SideStore/issues/1237 : iOS 26.4 refresh failure report (search result).
- https://capacitorjs.com/docs/apis/local-notifications : local notification permissions and entitlement-gated options.
- https://www.macrumors.com/2026/05/19/india-refuses-to-let-apple-pause-app-store-case/ and https://www.business-standard.com/amp/technology/tech-news/apple-vs-cci-india-s-probe-app-store-changes-126060400690_1.html : CCI case status (search results).
- https://developer.apple.com/forums/thread/835350 : India payment failure reports, about INR 8,700 (forum, anecdotal).
