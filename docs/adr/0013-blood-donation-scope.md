---
status: accepted
date: 2026-12-10
---

# Blood donation: an opt-in Sva donor circle with background matching, recognition only

The hackathon winner (Rakt Khoj) matched blood requests to eligible donors over WhatsApp. eRaktKosh has no public donor API and scraping it is out of bounds, so Sva matches only among its own users who opt in as donors. A donor stores blood group, district, last donation date and sex at birth (needed for the 90-day men / 120-day women interval in the National Standards for Blood Centres 2022). A requester (signed in) creates a time-bound request (group, units, hospital, district). The server matches in the background: compatible group, same district, out of cooldown, notifications allowed; it notifies matching donors through their channel (push, Telegram). A donor's contact is revealed to the requester only after the donor accepts. Source: `docs/research/civic-health-features.md`.

## Rules

- No payment, gifts or discounts in any form ("cash or kind" is a paid donor). Recognition only: badges, certificates, thank-you cards.
- The eligibility self-check cites the national standard and always ends "the blood centre decides".
- Requests expire (default 24 h), are rate-limited per account, and carry a "never pay for blood" notice.
- Pointers to Kerala Police Pol-Blood and eRaktKosh blood-bank search are always shown; Sva is an addition, not a replacement.

## Consequences

Donor opt-in data is server-side personal data: separate consent, one-tap withdrawal with erasure, district-level location only (no live GPS stored).
