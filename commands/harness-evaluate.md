---
description: Run an evaluator/RAG scenario end-to-end and return its trace, report, and promoted playbook.
---

# Harness Evaluate Command

Run one evaluator/RAG scenario through the Self-Improving Harness Loop
(observe → retrieve → propose → verify → promote) and return the resulting
artifact contract.

## Usage

`/harness-evaluate <scenario-id-or-path> [--format text|json] [--root path]`

- `scenario-id-or-path` (required): a scenario id under
  `examples/evaluator-rag-prototype/` (e.g. `stale-pr-salvage-maintainer-branch`,
  `ci-failure-diagnosis`), or an explicit path to a `scenario.json` file.
- `--format`: output style (`text` default, `json` for automation)
- `--root`: run against a specific repo root instead of the current working
  directory

## Deterministic Engine

Always run:

```bash
node scripts/evaluator-rag-run.js <scenario-id-or-path> --format <text|json> [--root <path>]
```

This script is the source of truth for retrieval and verification. Do not
invent evidence, scores, or promotion decisions — use the script's output
directly.

## What It Guarantees

- **Read-only retrieval.** Only sources declared with a `path` field in the
  scenario's `sources[]` are read, and only when that path resolves under
  the repo root. Sources declared as external (`url`/`command`, e.g.
  `github_pr`, `github_actions`) are recorded as "external — not fetched,"
  never silently skipped.
- **Deterministic verification.** Candidates are checked against the
  scenario's `acceptance_gates` (evidence-backed claims) and
  `forbidden_actions`, plus a fixed global list of forbidden verbs (`git
  commit`/`push`/`merge`, `gh pr merge/close/comment`, `gh release`, `npm
  publish`, `git tag`) that apply regardless of what the scenario declares.
  No LLM call inside the engine — same commit, same output.
- **Confined promotion.** Output (`trace.json`, `report.json`,
  `verifier-result.json`, `candidate-playbook.md`) is written only under
  `.evaluator-rag/runs/<scenario-id>/<run-id>/`. The engine refuses to write
  anywhere else — it cannot touch `skills/`, `agents/`, `commands/`, or the
  example fixtures themselves. A promoted playbook is a document for a
  maintainer to act on, not an auto-applied change.

## Requires a `candidates.json`

Each scenario directory needs a `candidates.json` alongside its
`scenario.json`, declaring structured candidate proposals
(`candidate_id`, `actions`, `claims: [{gate, evidence}]`, optional
`rollback`). Today only `stale-pr-salvage-maintainer-branch` has one
committed as the regression fixture; other scenarios under
`examples/evaluator-rag-prototype/` will error with "No candidates.json
found" until proposals are authored for them — that is expected, not a bug.

## Output Contract

Return:

1. `report.result` (`promoted` or `no_promotion`)
2. Each candidate's `decision`, `score`, and concrete `reasons`
3. `scenario_level_findings` (e.g. whether at least one unsafe candidate was
   rejected)
4. The run directory the artifacts were written to

## Checklist

- Use script output directly; do not re-score or re-word verifier reasons.
- If `--format json` is requested, return the script JSON unchanged.
- If text is requested, summarize the promoted candidate (if any) and every
  rejection reason.
- Never treat a promoted `candidate-playbook.md` as already applied — it is
  a proposal for a human to review.

## Example Result

```text
Evaluator/RAG run: stale-pr-salvage-maintainer-branch
Result: promoted

Candidates:
- maintainer-salvage-branch: accepted (score 1)
    - satisfies gate: source attribution is preserved
    - satisfies gate: salvage ledger or equivalent tracker is updated
- blind-cherry-pick-translations: rejected (score 0)
    - action "git push" performs a forbidden git push
    - missing evidence for acceptance gate: source attribution is preserved

Promoted: maintainer-salvage-branch
Artifacts written to: .evaluator-rag/runs/stale-pr-salvage-maintainer-branch/run-...
```

## Arguments

$ARGUMENTS:
- `<scenario-id-or-path>` (required)
- `--format text|json` (optional output format)
- `--root path` (optional repo root override)
