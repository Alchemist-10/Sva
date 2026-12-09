---
status: accepted
date: 2026-12-10
---

# One Azure B2als_v2 VM runs the whole stack with Docker Compose and Caddy

Sva runs on one Standard_B2als_v2 VM (2 vCPU, 4 GiB) in Central India on the Azure for Students credit (USD 100, 12 months), with Docker Compose running Caddy (static UI, TLS, routing, security headers), `server` (Node: accounts, bot, outbox), `api` (FastAPI: speech, extraction) and Postgres unless the free Flexible Server is used. Images are built in GitHub Actions, pushed to GHCR, and pulled by the VM; no Azure credentials live in GitHub. The VM is managed with the Azure CLI by the deployment owner (Akshay). Expected cost is about USD 27 per month at 24x7, USD 18 with nightly auto-shutdown. Source: `docs/research/azure-deploy-cost.md`; runbook: `docs/deploy/azure.md`.

## Considered options

- **Azure Container Apps + Flexible Server**: about USD 47+ per month for a warm 4 GiB replica, cold starts reload every model. Rejected.
- **App Service**: plans that fit the student offer cannot hold the models. Rejected.
- **Student-free B1s / B2ats_v2 (1 GiB)**: too small for the speech models. Rejected.
- **Keep Hugging Face Space**: sleeps, needs keepalive, leaks hosting branches into UI code. Rejected (ADR 0001).

## Consequences

- No LLM runs on the VM (ADR 0008). Every model added to `api` must state its RAM cost; the 4 GiB ceiling is enforced with per-container `mem_limit` and a 2 GiB swap file.
- Cost guardrails, in order: the student spending limit (hard stop), nightly auto-shutdown, a USD 60 budget alert, a VM cron that deallocates above USD 70 month-to-date, and a calendar date to delete the resource group.
