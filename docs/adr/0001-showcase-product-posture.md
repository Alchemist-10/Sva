---
status: accepted
date: 2026-12-10
---

# Sva moves from hackathon demo to showcase product

Sva was built for a one-day hackathon round under rules that fit that round: synthetic data only, keyless `docker compose up` for judges, no server database, no accounts, no deployment, a Hugging Face Space as the public link. Sva 1.0 is a product we show to judges who are likely end users, and to partners, and it is used by invited testers. We replace the demo-era rules with product rules and keep every medical-safety rule.

## What changes

- Invited testers may use Sva. Data stays synthetic or self-entered and non-clinical until the clinical and legal gates in `SPEC.md` section 12 pass. The UI no longer says "demo"; it says "early access" where a limitation must be stated.
- A small Sva server with accounts exists (ADR 0004, 0005). Health records stay on the device.
- One production host on Azure (ADR 0006). The Hugging Face Space, its workflows and every "hosted demo" code path are removed.
- `docker compose up --build` without keys still starts a working local stack (contributors and judges who clone keep this), but it is a developer convenience, not the product.
- Consented external providers are allowed for quality (ADR 0008, 0009).

## What does not change

No diagnosis, no prescribing, no dose changes or catch-up advice, verification before any medication becomes active, consent before any recording, visible processing place, no hidden capture, no health content in logs, no third-party tracking. The loosened rules are listed in ADR 0014.
