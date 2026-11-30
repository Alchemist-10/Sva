# Issue tracker

Sva tracks work in GitHub Issues for `moneytosms/Sva`. Use `rtk gh` when available and follow [AGENTS.md §5](../../AGENTS.md) for authorization, claims, dependencies, progress, and closure.

- Find tickets with `gh issue list` and read their bodies and comments with `gh issue view <number> --comments`.
- Publish lead-approved tickets with `gh issue create --title "<title>" --body-file <file>`.
- Post authorized updates with `gh issue comment <number> --body-file <file>`. Use `gh issue edit` for permitted assignee or label changes.
- Record dependencies in GitHub and check them before claiming work. Review related pull requests with `gh pr list` and `gh pr view <number>`.

**PRs as a request surface: no.**
