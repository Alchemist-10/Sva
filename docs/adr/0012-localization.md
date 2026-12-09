---
status: accepted
date: 2026-12-10
---

# Typed message catalogs per feature, chosen language stored per profile

Every user-visible string moves into typed TypeScript catalogs (`apps/web/lib/i18n/messages/<feature>.ts`, one object per locale: `en`, `ml`, `hi`) with a small `t()` built on `Intl` (plural rules, dates, numbers). One file per feature lets parallel tickets add strings without merge conflicts. The interface language is chosen at onboarding, stored on the profile and changeable in Settings; Ayu's spoken language follows it. Machine-drafted strings (build-time Sarvam Translate or an LLM) ship marked `reviewed: false` until a fluent reviewer approves them; medicine names and source text are never translated.

## Considered options

- **next-intl or i18next**: rejected; routing-based locale handling does not fit a static export with per-profile language, and the app needs only three locales.
