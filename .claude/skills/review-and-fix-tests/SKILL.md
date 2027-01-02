---
name: review-and-fix-tests
description: Review the tests affected by the current branch against the project's testing standards (agent-os/standards/testing/) and fix them — structure, required coverage, tests not worth keeping, isolation, placement. Covers the Vitest unit tests and the Playwright specs. Partitions the test files into groups and dispatches a parallel review-and-fix agent per group, so a large change is covered without context overflow, then runs the unit suite and the touched end-to-end specs once. Accepts explicit test paths. Records every violation to a per-run ledger under agent-os/standards-violations/ that /improve-standards later mines.
argument-hint: "[--base <ref>] [test-path ...]"
---

# Review and Fix Tests

> Bring the tests affected by the current branch in line with the project's testing standards — restructure them, fill the required coverage, drop tests that are not worth keeping, and leave the suites green.

## Inputs

| Argument | Required | Description |
|----------|----------|-------------|
| `--base <ref>` | no | Branch, remote ref or commit to diff against. Default: `main` |
| `[test-path ...]` | no | Test files, directories, or globs to review. If omitted, the worklist is derived from the current branch (step 1) |

## Principles

- **One repository root.** Work in the repository the caller names, else the session's directory: every command starts with `cd '<root>'`, and every agent you dispatch is told the root. A branch in a worktree under `.claude/worktrees/` is never fixed from the main checkout.
- **The orchestrator never loads test or diff content.** Each agent fetches its own files — this is what stops a whole-branch pass from skimming under context pressure.
- **The standards are the only rule set, and the repository's own.** Pass them as `@agent-os/standards/...` paths; never restate testing rules in this skill or in a prompt. They are read from `agent-os/standards/` in the root and nowhere else: never from the repository this skill's files live in. Without `agent-os/standards/testing/` there, align nothing: build the worklist, dispatch no agent, run step 5, and report "No testing standards in this repository: nothing aligned" with the coverage gaps as they are.
- **Tests only.** This phase never edits the code under test. A test that shows the code is wrong is not kept red and not made to pass: its change comes back out and the defect is reported.
- **A missing test is a finding, not silence.** Changed source with no test enters the worklist as a gap and is reported even when no test is written for it.
- **Minimal coverage, not maximal.** Additions are the cases the standards require, never a comprehensive suite.
- **Every fix is feedback.** Each change carries a signal classifying *why* the standard was missed, so the ledger improves the standard and not just the code.
- **Green at the end.** A restructured test that no longer runs is a regression, not a fix.
- **One end-to-end run, by you.** Every Playwright test loads a software-rendered scene, and several runs at once push each other past their timeouts. Agents never start one.

## Steps

1. **Build the worklist.** If test paths were passed, use them. Otherwise run `git diff <base>...HEAD --name-only` and take:
   - every changed `*.test.ts` and every changed file under `e2e/`;
   - for each changed source file under `src/`, `scripts/lib/` and `worker/`, the unit test the standard maps it to: `x.ts` → `x.test.ts` beside it, `X.tsx` → `X.test.ts` beside it when that file exists (it tests the pure functions the component file exports; a missing one is not a gap);
   - for each changed feature folder (`src/features/<feature>/`, `src/features/solarSystem/<feature>/`), its spec `e2e/<feature>.spec.ts` when that file exists.

   Record mapped unit test paths that do not exist as **coverage gaps**, and a changed feature without any spec as an **e2e gap**; the agents judge from the standards whether each needs a test. Leave out generated files, `index.ts` re-exports, JSON and CSS. If the worklist is empty, report "No tests to review" and stop.
2. **Partition into groups.** Group by kind — simulation (`src/sim/`), stores, i18n and the contract tests over locales and data (`src/i18n/`, `src/data/`, `src/features/help/`), feature helpers, scripts and worker, end-to-end specs — keeping each source file with its test. Size groups from the `git diff <base>...HEAD --stat` line counts, never a fixed file count, and split any group too large for one focused context. For each group select the standards to enforce: always `@agent-os/standards/testing/unit-tests.md` for unit tests and `@agent-os/standards/testing/e2e.md` for specs, plus the standards from `agent-os/standards/index.yml` that cover the code under test. Do not read their content here.
3. **Dispatch one agent per group, in parallel.** Read `$SKILL_DIR/references/test-agent-prompt.md`, fill in the group's test files, coverage gaps, standard `@`-paths, the base and the repository root, and pass it as the prompt to a **general-purpose** agent via the Agent tool, with `run_in_background: false` — it must be able to edit files and run commands. Send all Agent calls in a single message, and go on only when every one has reported.
4. **Aggregate the reports.** Hold only the compact reports — never re-load test content or diffs into your own context.
5. **Run the affected suites once**, in this order; on a failure, dispatch a focused fix agent for the failing test files rather than pulling the output inline, with the agent prompt's own rule for a test that is red because the code is wrong, then re-run until green. (In a repository without one of these scripts in its `package.json`, leave that one out and say so.)
   1. `pnpm format:check && pnpm lint && pnpm typecheck`.
   2. `pnpm test`: the whole unit suite. It is quick, and it holds the contract tests over locales, reading levels, help entries and data that a change elsewhere can break.
   3. `pnpm check:data`, when a file under `data/` or `scripts/` changed.
   4. The end-to-end specs in the worklist, when there are any: `pnpm build`, then `E2E_PORT=<a free port> pnpm exec playwright test <those spec files>`. A free port: `node -e "const s=require('net').createServer().listen(0,()=>{console.log(s.address().port);s.close()})"`. Never the whole `e2e/` directory. While another end-to-end run holds the machine, this one prints that it waits and starts when that one ends: give the call the Bash tool's longest `timeout`, and never start a second one beside it. A spec that is red for a reason the branch did not cause is reported as such, with its failure: never loosened, and never settled by switching branches or stashing.
6. **Record violations to the ledger.** If any group reported changes, write one run file to `agent-os/standards-violations/` (create the directory if absent), named `<branch>-<timestamp>.md` from `git rev-parse --abbrev-ref HEAD | tr / -` and `date -u +%Y%m%dT%H%M%SZ`. Open with run metadata (branch, base, `git rev-parse --short HEAD`, scope, timestamp, test files reviewed), then every change **grouped by standard** (`## testing/unit-tests`), each line copied verbatim from the reports you already hold: `- file:line · kind · signal · what was wrong → what changed [· reason]`. Close with a `## Notes` section listing standards that produced no findings and any gap left open because the standard itself is unclear or silent. Write only the compact reports — never re-load a diff or test file. A clean run writes nothing.
7. **Report.** Present the consolidated summary described in Output.

## Output

- **Summary line**: "Reviewed X test files in Y groups — S structural fixes, A tests added, D removed, G gaps left open".
- **Coverage map**: every group with its test files, the standards applied, and the agent that covered it — so nothing is silently skipped.
- **Changes**: grouped by kind (`structure`, `coverage`, `native-behaviour`, `isolation`, `naming`, `placement`), each as `file:line · what was wrong → what changed`, so the report plus `git diff` is a complete audit and revert surface. `native-behaviour` is what the standards list under "Not worth a test".
- **Decided** (if any): each choice an agent made where the standards left one, with its source and the alternative it set aside.
- **Gaps left open**: expected test paths deliberately not written, each with its standard-based reason, plus any source file still without a test, and every `defect:` line: a fault in the source that a test showed and this phase left alone.
- **Suite result**: the final outcome of every command of step 5, with the spec files the end-to-end run covered.
- **Ledger**: the run file written to `agent-os/standards-violations/`, or a note that a clean run wrote nothing.

## Verification

- Every worklist entry from step 1 appears in exactly one group in the coverage map.
- `pnpm test` passes, and so do the end-to-end specs of the worklist, or each red one is reported with its failure.
- `pnpm format:check && pnpm lint && pnpm typecheck` passes with no newly added `eslint-disable`, `@ts-expect-error`, `it.skip`, `test.skip`, `test.fixme` or `.only`.
- Every reported change cites a real `file:line` on the current branch.
- No test was deleted without a removal reason in the report, and no entry was added to `e2e/overlap.allow.ts`.
- If changes were reported, a run file exists under `agent-os/standards-violations/` and every recorded line carries a `signal`.

## Limitations

- Scoped to the branch's tests — it is not a whole-suite audit, and the end-to-end run covers only the specs in the worklist: `pnpm test:e2e` as a whole stays with the integration pass.
- Coverage judgement follows the standards' minimal coverage, so it fills required cases rather than chasing branch coverage.
- Groups are reviewed independently, so duplication of the same scenario across two groups can survive.
- Nothing is committed: the caller decides.
