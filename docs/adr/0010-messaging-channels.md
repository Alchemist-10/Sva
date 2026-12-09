---
status: accepted
date: 2026-12-10
---

# Telegram is the bot channel; no WhatsApp automation on a personal number

Caregiver updates, SOS alerts, reminders to relatives, older users' voice-note quick help and blood requests use, in order: in-app (status pill, inbox), Web Push (and native notifications in the APK), and a Telegram bot. Telegram is free, has no ban risk for bots, delivers voice notes as Ogg Opus that our STT already decodes, and supports single-use deep-link tokens for account linking. Source: `docs/research/messaging-channels.md`.

## Considered options

- **Personal WhatsApp number through an unofficial connector (OpenClaw/Baileys style)**: rejected. It violates WhatsApp's terms, risks banning the number, and is unstable. It must never appear in the judged flow.
- **WhatsApp Business Cloud API**: free test number with up to 5 allowlisted recipients works without a company, but Meta's business policy restricts health information and production needs business verification and templates. 1.0 uses it only for an optional, clearly labelled demo of content-free nudges ("Open Sva: you have an update"), plus `wa.me` share links the user sends themselves.
- **SMS**: needs DLT registration in India. Deferred; it is the planned SOS fallback later.

## Consequences

Bot messages carry the minimum (no diagnoses, no full records); Telegram bots are not end-to-end encrypted, and the UI says so when linking. Every outbound message goes through the `notification_outbox` table with per-recipient consent and an audit row.
