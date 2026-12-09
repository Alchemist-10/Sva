---
status: accepted
date: 2026-12-10
---

# Safety rules: what 1.0 loosens and what stays fixed

Fixed: no diagnosis, no prescribing, no dose or frequency changes, no catch-up advice, verification against a prescription or clinician before any medication becomes active, consent before recording, no claim of emergency monitoring, Sva never replaces calling 112.

Allowed in 1.0:
- **LLM-assisted proposals** (extraction, OCR clean-up) that land as unverified proposals with evidence (ADR 0008).
- **Readings shown as charts against the user's own entries**, with no "high/normal" labels, no targets unless a verified care plan states one, and no interpretation.
- **Caregivers see adherence and the shared summary** with the patient's consent (ADR 0005).
- **Cited reference guides** (schemes, blood eligibility, scam warning signs, hospital checklists) answered only from a curated corpus with source and "last verified" date; Ayu refuses when the corpus has no answer.

Allowed later, each behind its own research ticket on sources and liability: general health information Q&A, and drug-interaction or duplicate-medicine warnings from a licensed drug database (warnings only, always "ask your doctor or pharmacist").
