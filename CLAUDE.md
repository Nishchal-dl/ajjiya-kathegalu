## Git

- Never work on or commit to `main`. Start every piece of work on a new branch cut from the latest `main` (`git fetch origin`, then `git switch -c <branch> origin/main`).
- Never add a co-author to commits: no `Co-Authored-By` trailer.

## Agent skills

### Issue tracker

Issues and specs live in this repo's GitHub Issues, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root, created when first needed. See `docs/agents/domain.md`.
