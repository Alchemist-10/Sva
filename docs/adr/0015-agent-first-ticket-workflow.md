---
status: accepted
date: 2026-12-10
---

# Work runs as self-contained GitHub issues that stateless agents pick up cold

Four people run coding agents from different providers, often cheaper models with no shared memory. The hackathon protocol (sync loops every 10 minutes, long claim comments) was not followed under pressure. Each implementation issue now carries everything an agent needs: context, files it owns, files it may read, inputs it depends on, outputs it must produce, step outline, acceptance checks, exact commands and what is out of scope. Ordering lives in GitHub's native blocked-by links; grouping lives in milestones and parent issues (sub-issues). Claiming is: assign yourself, post one short comment, branch `issue/<n>-<slug>`, open a PR with `Closes #<n>`. `AGENTS.md` explains the cold-start procedure.

## Consequences

- Tickets are written so that two unblocked tickets never edit the same file, except append-only registries (message catalogs per feature, CHANGELOG `Unreleased`, `docs/learnings.md`) whose conflicts are trivial.
- Shared contracts (`contracts/`, `packages/db` schema, `compose.yaml`, Caddyfile, lockfiles) each have a foundation ticket; later tickets consume them and request changes through the owning milestone's follow-up ticket rather than editing them in passing.
