---
status: accepted
date: 2026-12-10
---

# iPhone testers use the home-screen PWA; free Xcode provisioning is a fallback

We have a Mac and no paid Apple Developer account. iPhone testers install Sva from Safari with "Add to Home Screen" from the HTTPS production URL. This needs no Apple account, does not expire, supports web push on iOS 16.4+ in standalone mode, and keeps IndexedDB out of Safari's 7-day eviction. Source: `docs/research/ios-distribution.md`.

## Considered options

- **Xcode free Personal Team + Capacitor iOS**: works, but the profile expires every 7 days, allows 3 apps per device, needs the phone cabled to the Mac and Developer Mode on, and blocks remote push. Kept as a documented fallback for showing native alarms on an iPhone.
- **AltStore, SideStore, Sideloadly**: same free-account limits plus fragile refresh on iOS 26. Rejected.
- **TestFlight, ad hoc, enterprise**: all need the paid program (USD 99 per year). Revisit if iOS becomes a real target.
- **Alternative marketplaces**: not available in India.

## Consequences

The iPhone microphone in a standalone PWA re-prompts and has open iOS 26 audio bug reports. The showcase checklist includes a full voice-loop test on the actual iPhone at least two days before.
