# apps/web/lib/i18n/AGENTS.md

Typed per-feature message catalogs and `Intl` helpers (ADR 0012). No external i18n package.

## Layout

- `types.ts`: `LocaleCode`, `ShortLocale`, `PluralForms`, `EnMessageValue`, `TranslatedMessageValue`, `FeatureCatalog<K>`.
- `t.ts`: `translate(catalog, key, locale, vars?)`, `createT(locale, catalog?)`, `formatDate`, `formatTime`, `formatDateTime`, `formatNumber`.
- `context.tsx`: `LocaleProvider`, `useLocale()`, `useT()`, `useI18n()`, `useLocaleState()`. Locale is `active?.locale ?? "en-IN"` from `useProfiles()`, or an override (`setOverrideLocale`, `overrideLocale` prop) for pre-profile UI. `AppShell` mounts the provider with `value={useLocaleState()}` because it needs `t` itself.
- `messages/<feature>.ts`: one exported `FeatureCatalog` per file, keys prefixed `<feature>.`, type-only imports. Register it in `CATALOGS` in `messages/index.ts`.

## Rules

- `en` values are a string or `{ one, other }`. Every `ml` and `hi` entry is `{ text, reviewed }` or `{ one, other, reviewed }`. Machine drafts ship `reviewed: false`; only a fluent reviewer flips it.
- Missing or empty `ml`/`hi` text falls back to `en`, never to the raw key.
- Plurals: pass `count` in vars; selection uses `Intl.PluralRules` (Hindi treats 0 as `one`).
- Keys are static string literals (`t("shell.nav.today")`), never built with `+`. Never concatenate translated fragments; use `{placeholder}` and keep the same placeholders in every locale.
- Never translate medicine names, transcript or source text, or the brand names Sva and Ayu.

## Check

`node scripts/check-i18n.mjs` from the repo root, or `npm run check:i18n` from `apps/web`. It checks key parity, placeholder parity and boolean `reviewed` for every catalog, and fails on English prose in JSX text or `aria-label`/`placeholder`/`title`/`alt` literals under `MIGRATED_DIRS` (in the script; currently `apps/web/components/shell`). Feature migration tickets append their directory there. Tests: `npx vitest run tests/i18n.test.ts`.
