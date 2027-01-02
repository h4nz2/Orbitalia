---
name: review-and-fix-standards
description: Review the current branch's changes against the project standards in agent-os/standards/ and fix the violations. Groups the changed files by area (scene, interface, styles, simulation, stores, i18n and locales, data and scripts, worker, docs) and dispatches a parallel review-and-fix agent per group, so a large change is fully covered without context overflow. Picks each group's standards from agent-os/standards/index.yml; accepts explicit standard paths. Records every violation to a per-run ledger under agent-os/standards-violations/ that /improve-standards later mines to refine the standards themselves.
argument-hint: "[--base <ref>] [standard-path ...]"
---

# Review and Fix Standards

> Partition the branch's changes into groups by area, dispatch a parallel agent to review and fix each group against its relevant `agent-os/standards/`, then report consolidated, audit-ready results.

## Inputs

| Argument | Required | Description |
|----------|----------|-------------|
| `--base <ref>` | no | Branch, remote ref or commit to diff against. Default: `main` |
| `[standard-path ...]` | no | Specific standards to check (e.g., `scene/render-loop`, `frontend/i18n`), applied to every group. If omitted, each group's standards are picked from the index |

## Principles

- **One repository root.** Work in the repository the caller names, else the session's directory: every command starts with `cd '<root>'`, and every agent you dispatch is told the root. A branch in a worktree under `.claude/worktrees/` is never fixed from the main checkout.
- **The standards are the repository's own.** Read `agent-os/standards/index.yml` in the root and nowhere else: never the standards of the repository this skill's files live in. Without that file there is nothing to enforce: report "No standards in this repository: nothing checked", which is not a clean bill, and stop.
- **The orchestrator never loads the full diff.** Each agent fetches its own scoped diff (`git diff <base>...HEAD -- <its files>`). This is the root-cause fix for the context overflow that makes whole-branch reviews skim past violations — it is non-negotiable.
- **One focused context per group.** Size each group so its diff plus its standards fit comfortably in a single agent's context. Nothing gets skimmed under context pressure.
- **Review only touched lines.** Flag violations introduced by new or modified lines only — never pre-existing code the branch did not change.
- **Reference standards by path, never inline.** Pass `@agent-os/standards/...` paths to agents; each reads only the ones for its group.
- **No silent drops.** The final report shows the full partition — every group, its files, its standards, its agent — so coverage is auditable end to end.

## Steps

1. **List changed files and their sizes.** Run `git diff <base>...HEAD --stat` — one bounded line per file with added/removed counts and **no file content**, so you can size groups without loading the diff. If there are no changes, report "No changes to review" and stop.
2. **Partition into review groups.** Group the changed files by area, and for each group select the relevant standards from `agent-os/standards/index.yml` by their descriptions, as `@agent-os/standards/...` path references — do **not** read their content here. (If standard paths were passed, use those for every group.) The usual pairing:

   | Group | Files | Standards |
   |---|---|---|
   | scene | what draws or moves in the Canvas: `src/features/solarSystem/{scene,bodies,camera,rings,lighting,light,smallBodies,spacecraft,labels,frame,intro}/` | `scene/render-loop`, `scene/camera-ownership`, `frontend/components`, `frontend/i18n` |
   | interface | other `.tsx` and their helpers under `src/features/`, `src/primitives/`, `src/providers/`, `src/routes/`, `src/hooks/` | `frontend/components`, `frontend/i18n`, `frontend/reading-levels`, `frontend/quiet-hud`, `frontend/phones-and-touch`, `frontend/hints`, `frontend/help-page`, `frontend/routing-and-url` |
   | styles | `*.css` | `frontend/phones-and-touch`, `frontend/components` |
   | simulation | `src/sim/` | `sim/pure-simulation` |
   | stores | `src/store/` | `state/stores`, `frontend/routing-and-url` |
   | i18n and locales | `src/i18n/`, `src/locales/` (every locale of one resource in the same group) | `frontend/i18n`, `frontend/reading-levels`, `frontend/help-page`, `data/content-and-sources` |
   | data and scripts | `data/`, `scripts/`, `src/data/` | `data/static-data`, `data/content-and-sources` |
   | worker | `worker/` | whatever the index names for it, else none |
   | docs | `docs/`, `*.md` | `docs/architecture-doc` |

   Test files (`*.test.ts`, `e2e/`) belong to `/review-and-fix-tests`: list them in the partition as "tests phase" and give them no agent. Generated files (`src/routeTree.gen.ts`, `src/data/bodies.json`, `belts.json`, `credits.json`, `spacecraftModels.json`, everything under `public/assets/`) get no agent either: list them as "generated". Split any group too large for one focused context into batches sized from the per-file change counts in the step 1 `--stat` output combined with the standards volume — never a fixed file count, since three large files can overflow while thirty one-line changes will not — keeping related files together (a component with its CSS module and its helper, the five locales of one resource). If a file matches no standard, keep it in the partition marked "no applicable standards" so it surfaces in the coverage map rather than vanishing.
3. **Dispatch one review-and-fix agent per group, in parallel.** Read `$SKILL_DIR/references/review-agent-prompt.md`, fill in each group's files, standard `@`-paths, the base and the repository root, and pass it as the prompt to a **general-purpose** agent via the Agent tool, with `run_in_background: false` (it needs edit and shell tools to fix and lint in place — a read-only agent would silently no-op every fix). Send **all** Agent calls in a single message so the agents run concurrently, and go on only when every one has reported. Skip groups marked "no applicable standards" — there is nothing for an agent to enforce.
4. **Aggregate the reports.** Collect each agent's structured report. Hold only file lists, standard paths, and the compact reports — never re-load the diffs or file contents into your own context.
5. **Run the project-wide check**, once: `pnpm format:check && pnpm lint && pnpm typecheck`, the pre-commit hook's own line, and `pnpm check:data` when a file under `data/` or `scripts/` changed. (In a repository without one of these scripts in its `package.json`, leave that one out and say so.) If it fails, dispatch a focused fix agent for the failing files rather than pulling all errors inline, then re-run until clean.
6. **Record violations to the ledger.** If any group reported fixes, write one run file to `agent-os/standards-violations/` (create the directory if absent). Name it `<branch>-<timestamp>.md` from `git rev-parse --abbrev-ref HEAD | tr / -` and `date -u +%Y%m%dT%H%M%SZ`. Start with run metadata (branch, base, `git rev-parse --short HEAD`, timestamp, files-reviewed count), then every fix **grouped by standard** (`## frontend/i18n`), each line copied verbatim from the agents' reports you already hold: `- file:line · signal · what was wrong → what changed [· reason]`. Do not re-load any diff or file content — write only the compact reports from step 4. A clean run (no violations) writes **nothing**. This ledger is the input to `/improve-standards`.
7. **Report.** Present the consolidated, audit-ready summary described in Output.

## Output

A structured report with:

- **Summary line**: "Reviewed X files in Y groups against Z standards — N violations found and fixed".
- **Coverage map**: every group with its files, the standards checked (or "no applicable standards", "tests phase", "generated"), and the agent that covered it — so no file or standard is silently skipped.
- **Fixes applied** (if any): grouped by standard, each as `file:line · what was wrong → what changed`, so the report plus `git diff` is a complete audit and revert surface.
- **Decided** (if any): each choice an agent made where a standard left one, as `file:line · what was open → what was chosen · because: <source> · alternative: <other option> — <why not>`, so the owner can overrule it.
- **Not fixed** (if any): each violation an agent could not fix, with its reason; a choice appears here only when nothing written settles it.
- **Clean bill** (if none): confirmation that the changes follow all applicable standards.
- **Checks**: each command of step 5 with its result.
- **Ledger**: the run file written to `agent-os/standards-violations/`, or a note that a clean run wrote nothing.

## Verification

- Every changed file from step 1 appears in exactly one group in the coverage map — nothing dropped.
- `pnpm format:check && pnpm lint && pnpm typecheck` passes after the fixes, with no newly added `eslint-disable`, `@ts-ignore` or `@ts-expect-error`.
- Each reported fix cites a real `file:line` matching the current branch.
- No generated file and no test file was edited.
- If violations were found, a run file exists under `agent-os/standards-violations/` and every recorded fix carries a `signal`.

## Limitations

- Standards are enforced per group, so a violation visible only across two files in different groups (a store field and the component that should read it through a selector; a feature and its missing help entry) can slip through. `/review-all`'s lanes read across groups.
- A rule a standard marks `(enforced by …)` is left to that test or lint rule.
- Nothing is committed: the caller decides.
