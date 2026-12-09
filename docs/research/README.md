# Research for Sva 1.0

Research done on 2026-12-10 for the 1.0 planning session. Each file answers one question with primary sources and access dates, and labels inference separately from verified fact. This page is the summary; follow the links for evidence. Re-verify anything version-, price- or policy-specific before relying on it later.

## Summary by question

| Question | Answer in one line | File | Decision |
| --- | --- | --- | --- |
| Can we run Sva on a friend's iPhone without a paid Apple account? | Yes, as a home-screen PWA from the HTTPS URL (web push on iOS 16.4+ standalone, no expiry). Free Xcode provisioning works but expires every 7 days, 3 apps per device, no remote push. AltStore/SideStore are fragile on iOS 26. TestFlight needs the paid program. | [ios-distribution.md](ios-distribution.md) | ADR 0003 |
| Can we use a WhatsApp connector (OpenClaw / "openbot" style) on a personal number? | No. Unofficial connectors (Baileys) violate WhatsApp terms and risk a ban. The official Cloud API test number is free for 5 allowlisted recipients, but Meta's business policy restricts health information. Telegram is free, ban-free and handles voice notes. | [messaging-channels.md](messaging-channels.md) | ADR 0010 |
| Which on-device LLMs fit, and is the VM an option? | No phone-sized model has verified Malayalam/Hindi quality; Gemma 4 E2B (Apache-2.0, April 2026) is the best candidate and needs our own eval. Chrome's Prompt API and Apple Intelligence lack Hindi and Malayalam. No LLM on the 4 GB VM. Sarvam is the consented cloud fallback. | [on-device-llm.md](on-device-llm.md) | ADR 0008 |
| How do we make voice smoother and better sounding? | Silero VAD in the browser for auto end of turn and barge-in; keep Whisper + IndicConformer on the server; Piper voices for ml/hi/en locally; Sarvam saaras:v4 / bulbul:v4-flash or Azure Speech F0 with consent; speak sentence by sentence. | [voice-pipeline.md](voice-pipeline.md) | ADR 0009 |
| Which delivery targets? | PWA everywhere plus a Capacitor 9 Android APK built from a static export (exact alarms for reminders). No TWA, Expo, Tauri or Electron. Android developer verification rolls out globally in 2027; register a free limited-distribution account. | [platform-targets.md](platform-targets.md) | ADR 0002 |
| What database, auth and RBAC avoid later migrations? | PostgreSQL 18 + Drizzle for accounts and sharing only; Better Auth (email codes, bearer); caregiver access as scoped links; server subject id equals the device profile id; UUIDv7 and revision stamps in IndexedDB now; future sync as an encrypted change log. | [data-auth.md](data-auth.md) | ADR 0004, 0005 |
| How do we host on Azure for Students without running out? | One B2als_v2 VM (about USD 27/month 24x7) with Compose and Caddy; free Flexible Server B1ms if the region allows; five guardrails from spending limit to a VM cost-guard cron. | [azure-deploy-cost.md](azure-deploy-cost.md), [../deploy/azure.md](../deploy/azure.md) | ADR 0006 |
| Which ideas from the "Build What Moves India" finalists fit Sva? | Emergency context card, scam check plus 1930 report card, hospital and scheme checklists, document wallet ("enter once"), donor eligibility self-check, opt-in donor circle with matching, cited scheme guide, curated Kerala places. Drop live blood stock, scraped donor databases and price comparison. | [civic-health-features.md](civic-health-features.md) | ADR 0013, 0014 |
| How do agents produce an animated Ayu and a heavy landing page? | Keep SVG + CSS Ayu with an audio-level variable; Blender 5.2 LTS headless renders on the Mac, ffmpeg encodes; Astro landing with GSAP and CSS scroll-driven animations; no Lottie, Rive or three.js in 1.0. | [visual-assets-pipeline.md](visual-assets-pipeline.md) | ADR 0011 |
| What do incumbents (Eka, 1mg, Apollo, Practo) and ABDM imply? | Records, reminders, family profiles and ABHA are table stakes; no confirmed patient-side spoken regional-language flow exists; ABDM PHR certification is unclear, so mock only. | [market-landscape.md](market-landscape.md) | SPEC 12.2 |

## Recent news that shaped the plan (as found on 2026-12-10)

- India DPDP Rules notified November 2025; most obligations commence around May 2027 (secondary sources; verify against the Gazette before real-patient use).
- Gemma 4 E2B/E4B released 2026-04-02 under Apache-2.0; no published Indic scores.
- Capacitor 9.1 requires Node 24 and Android compileSdk 37; Google's Android developer verification enforcement began 2026-09-30 in four countries, global in 2027.
- Better Auth joined Vercel on 2026-07-07 and remains open source; Auth.js is in security-maintenance mode under the Better Auth team; Lucia is deprecated.
- WhatsApp Business pricing in India moved to per-message rates (utility and service around INR 0.115 from 2026-10-01, secondary source).
- Blender 5.2 is the current LTS (support to July 2028); CSS scroll-driven animations reached Baseline in October 2026; GSAP and its plugins are free under GSAP's standard licence.
- iOS 26: reports of microphone and audio issues in standalone PWAs; SideStore refresh failures on 26.4; alternative app marketplaces opened in Brazil (iOS 26.5), not India.

## Open research (tracked as tickets)

OCR bake-off (M3-01), blood compatibility second source (M4-02), Gemma Indic eval (M5-05), Piper licences and quality (M1-03), budget CLI on student offers and region policy (M0-11).
