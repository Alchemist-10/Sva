---
status: accepted
date: 2026-12-10
---

# Better Auth with email codes; caregiver access is a scoped link, not a role

Accounts use Better Auth (Auth.js is maintenance-only, Lucia is deprecated). Sign-in is an email one-time code first, Telegram login second, passkeys later; phone OTP waits for DLT SMS registration. Sessions are bearer tokens so the same API serves the web PWA and the Capacitor APK. Signing in is optional: every on-device feature works without an account; an account is needed only to link caregivers, receive alerts, use the Telegram bot or join the donor circle.

Authorization: the only global role is `admin` (seeded from `SVA_ADMIN_EMAILS` once the email is verified; at least one admin always exists in production). Patient and caregiver are relationships: a `care_links` row grants a caregiver account scopes on one subject (`view_summary`, `view_adherence`, `receive_sos`, `receive_missed_dose`, `edit_emergency_card`). The subject's owner holds all scopes implicitly. One `can(user, action, subjectId)` function decides every request; Postgres row-level security is a backstop on shared-data tables. Admins manage accounts, invites and service health and never read shared summaries. Revocation is a timestamped state change, never a delete. FastAPI verifies the same JWT via JWKS when it needs identity (rate limits), and never touches the account database.
