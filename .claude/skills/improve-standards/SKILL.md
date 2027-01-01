---
name: improve-standards
description: Mine the standards-violation ledger to improve the standards themselves. Reads the ledger files under agent-os/standards-violations/, aggregates violations by standard, and edits agent-os/standards/**/*.md where the evidence reveals an unclear, incomplete, or codebase-contradicted rule — then deletes the ledger files it consumed. This is the consume half of the loop that /review-and-fix-standards, /review-and-fix-tests and /review-all feed.
argument-hint: "[standard-path ...]"
---

# Improve Standards

> Turn accumulated standards violations back into better standards: aggregate the ledger by standard, edit the rules the violations expose, and consume the evidence you acted on.

## Inputs

| Argument | Required | Description |
|----------|----------|-------------|
| `$ARGUMENTS` | no | Limit to specific standard paths (e.g., `frontend/i18n`). If omitted, process every standard present in the ledger |

## Principles

- **The ledger is evidence about the rules, not the code.** The code was already fixed when the violation was logged. Act only on what the violations reveal about the *standard*.
- **Signal over volume.** An `ambiguous`, `gap`, or `contradicts` entry with a reason is direct evidence a rule needs work. A pile of `slip`s is weaker — a much-slipped rule is usually *right but not discoverable*, so add an example or a pointer; don't reword a correct rule.
- **Edit conservatively.** Standards are team source-of-truth. Tighten wording, add the missing case, add a worked example, or reconcile with the codebase — never invent policy the violations don't support.
- **A `contradicts` signal cuts both ways.** The agent fixed the code to match the standard but saw the wider codebase still doing it the old way. Check the codebase before weakening the rule — the standard may be right and the code owes a migration. If so, keep the rule and note the debt; don't soften it.
- **The architecture doc is the contract.** Each standard names the sections of `docs/ARCHITECTURE.md` that explain it. An edit that makes a rule clearer touches the standard alone; an edit that changes what a rule says also changes that section, in the same change, or is left for the owner as a proposal in the report.
- **Consume what you process.** Delete the ledger files you acted on so the same evidence isn't re-counted next run. Git history is the archive.

## Steps

1. **Collect the ledger.** Read every `agent-os/standards-violations/*.md` (or only those with entries touching `$ARGUMENTS` standards, if given). If there are none, report "No violations to process" and stop.
2. **Aggregate by standard.** For each standard, gather its entries with their `signal`s and reasons and a total count. Keep the signal-bearing evidence (`ambiguous`/`gap`/`contradicts`) separate from plain `slip`s — they lead to different edits.
3. **Decide per standard.** A standard earns an edit if it has any signal-bearing entry, or a `slip` count high enough that discoverability is the real problem. A standard with only a stray slip or two → leave it, record as "no change".
4. **Edit the standard.** Resolve the key to its file via `agent-os/standards/index.yml`, read `agent-os/standards/<path>.md`, and apply the *smallest* edit that resolves the evidence: clarify the ambiguous wording, add the uncovered case, add a worked example for a much-slipped rule, or reconcile a rule the codebase contradicts (verify the codebase first per the principle above). Match the standard's existing voice and structure, keep its `(enforced by …)` notes true, and format what you edited with `pnpm exec prettier --write <files>`.
5. **Consume the ledger.** Delete every ledger file whose entries you processed. Leave untouched any file you deliberately skipped (e.g. filtered out by `$ARGUMENTS`).
6. **Report.** Present the summary described in Output.

## Output

- **Summary line**: "Processed N violations across M ledger files → edited K standards".
- **Per standard**: signals seen (counts by type) · the edit made (or "no change — <why>") · one `file:line` from the ledger that motivated it.
- **Ledger**: which run files were consumed (deleted) and which were left, and why.
- **Review surface**: reminder that the standard edits and ledger deletions are staged in the working tree — review via `git diff` and commit/PR yourself. This skill runs no git commits.

## Verification

- Every standard edit cites at least one ledger entry that motivated it — no rule changed without supporting evidence.
- Every consumed ledger file is deleted; every skipped file is still present.
- For any `contradicts` entry acted on, the codebase was checked before the rule was changed.

## Limitations

- Aggregation is a single pass over the ledger so cross-run patterns stay visible in one context; if the ledger ever grows past a single comfortable context, process it in `$ARGUMENTS`-scoped batches by standard.
