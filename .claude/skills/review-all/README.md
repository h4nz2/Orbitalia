# review-all — maintainer notes

For humans only; Claude Code never loads this file.

## Where it comes from

Adapted from the `review-all`, `review-and-fix-standards`, `review-and-fix-tests` and `improve-standards` skills of [panter/community-circle-skills](https://github.com/panter/community-circle-skills), written there for a Rails application with merge requests. The orchestration, the scripts, the reviewer, verifier and fixer instructions and the report carry over; the lanes, the vocabulary, the ticket agent and the check commands are rewritten for Orbitalia. The simplicity lane's ladder and tags are adapted from [ponytail](https://github.com/DietrichGebert/ponytail) (MIT).

What differs from the original:

- **Lanes:** correctness, ux, content (new: facts, sources and licences, reading levels, translations), architecture (which also holds the cost per frame and per download) and simplicity. No security lane: the app is a static site with one Worker endpoint, and the report names `/security-review` when `worker/` or the dependencies changed.
- **Ticket:** a GitHub issue, found from the branch name (`issue-<n>-…`) or the commits. No Trello, no GitLab.
- **No merge requests:** branches land by a local squash and merge (`orchestrate`'s `land.sh`), so `past-comments` (review comments of earlier merge requests) and `hit-rate` (which findings the author acted on, read from the reviewed commit) are gone. The verdict reads "ready to land".
- **`--worktree <path>`:** issue branches live in `.claude/worktrees/`, and the session usually sits in the main checkout. Every command and every agent works in the work tree preflight prints as `ROOT`.
- **Checks:** the whole unit suite (`pnpm test`) instead of scoped spec files, since it is quick and holds the contract tests over locales, reading levels, help entries and data; the end-to-end specs only for the features the branch touched, in one run.
- **Kinds:** `content` joins the vocabulary, after `bug`.

## Runtime and cost

Measured once each, in January 2027, on Fable 5.2:

- **`--review-only` on a landed feature** (the hunt's "end a hunt midway", 16 files, 521 changed lines, replayed in a throwaway worktree): 9 minutes, 8 agents (the ticket agent, five reviewers of 1.5 to 4 minutes each, two Sonnet verifiers), about 0.9 million tokens across the agents. 14 raw findings became 12 and one decision; one was refuted, one downgraded.
- **A full run on the eval fixture** (a 126-line JavaScript change), twice: 10 and 8 minutes, 12 agents each, three commits, two reviews and one fix round; the tests phase took almost 4 of the minutes. `grade` passed every check on the second; the first left a red test, which is why the tests phase no longer keeps a test that fails on a fault in the source.
- **The checks:** `pnpm format:check` 17 s, `pnpm lint` 24 s, `pnpm typecheck` 21 s, so the pre-commit hook adds about a minute to each of the run's commits; `pnpm test` 28 s for 199 files. An end-to-end run is not measured yet, and a full run on an Orbitalia branch neither.

The shape is one reviewer per lane, up to six verifiers for critical and high findings, two Sonnet verifiers for medium and low ones, a fixer, and the two fix phases with one agent per group of files. That is far more than the single reviewer `orchestrate` sends per issue: use it for the changes that deserve it. On the Rails project the original was measured on, with larger diffs and a slower suite, a full run took 47 to 114 minutes and the reviewers dominated the cost.

A diff of 50 changed lines or fewer gets one combined reviewer, walking every picked lane, instead of one per lane. A fix round adds the fixer and a review of only the files it changed. A run has at most three reviews and two fix rounds.

Cost grows with turns times context, so the reviewer instructions ask for batched tool calls and narrow reads. Two files would swamp a reviewer here: `docs/ARCHITECTURE.md` (about 3000 lines) and the locale files. The instructions say to read a section by its heading and a locale by its changed keys.

## Limitations

- **Static review.** `delivered` means a reviewer found the code and a second source, not that the flow ran. The UX lane never looks at the screen, which is where a 3D scene, a phone layout and an overlap show. `e2e/overlap.spec.ts` and a person with a phone still have to.
- **No security lane.** A critical or high security problem a lane trips over is still reported, under the kind `security`; nothing hunts for one.
- **Lane selection.** The orchestrator picks the lanes in step 5 from the changed paths and the ticket's requirement kinds, running a lane when unsure, and the report names each skipped lane with its reason. It is a judgment call, not a script: two runs on one branch can pick differently. If a skip looks wrong, sharpen that lane's line in step 5.
- **The content lane checks against the repository, not the world.** A fact is called wrong only when the repository's own data or a source it cites contradicts it; otherwise it is at most unsourced. Translations are judged by a model: a native speaker's read is still worth having for Czech, Spanish and French.
- **The testing standards are a draft of current practice** (`agent-os/standards/testing/`). They decide what the tests phase adds, rewrites and deletes: read them before the first full run, and correct them where they state a habit as a rule.
- **Phase commits are squashed at landing.** Read each with `git show <sha>` before the branch lands; `git revert <sha>` undoes one phase or one fix round only until then. A `fix:` commit holds one fix round, so reverting it undoes every fix of that round.
- **Every commit runs the pre-commit hook** (`pnpm format:check && pnpm lint && pnpm typecheck`). A hook that refuses is a failed phase (`F<n>`): the edits stay in the working tree, uncommitted.
- **The report lives in the work tree**, `agent-os/reviews/<branch>.md`, git-ignored. Copy it before removing a worktree, or paste it into the issue.
- **End-to-end runs.** The tests phase builds and runs only the specs of the features the branch touched, on a free port, once. Nothing guards against another run on the same machine at the same time: do not start two full reviews at once.
- **Verifier.** Critical and high findings get a verifier each, up to six; medium findings share one Sonnet verifier and low findings another, so the simplicity and content lanes must make their evidence re-runnable (a grep count, a helper's location, the data entry's line).
- **Applied fixes.** Step 8 applies a `medium` or `low` fix only when the verifier answered `apply: yes`, the fixer could make it without a choice and its checks stayed green; the next round reviews the change. Critical and high findings are never applied. A text the user reads is applied only when the finding gives the replacement for every locale and reading level. The fixer writes no test for a fix. A fix round needs a clean tree, so nothing is applied after a failed fix phase. A `blocked (other group):` fix goes to the fixer on the fix phase's authority, without a verifier, and gets no ledger line.
- **Test gaps.** A case the tests phase reports as `untested:` goes to the fixer in round 1, without a verifier: it writes the unit test from what the code is meant to do, never from running it, and the next round reviews that test. It never writes an end-to-end spec. What it cannot settle stays under Untested with the reason. Nothing looks for gaps the tests phase did not name: reviewers never report a missing test.
- **Later rounds are narrow.** Rounds 2 and 3 read only the files a fix commit changed, against the commit the round before reviewed, and no reviewer assesses the ticket again. What round 1 missed elsewhere stays missed. A finding's own locations are carried across a fix commit; line numbers inside its evidence text stay those of the round that wrote it.
- **The tests phase never edits the code under test.** A test it would add that fails because the code is wrong is taken back out, so the suite stays green, and the defect comes back as a `blocked:` line: a decision in the report, unless a reviewer's finding already names it. The test itself is yours to write with the fix.
- **Related findings stay apart.** Two findings that need one joint answer (two halves of one layout problem) are listed as two, each `left to you`, and nothing turns a verifier's "this is a product choice" into a decision the run asks about.
- **Re-runs** read the previous report from `agent-os/reviews/` before replacing it, so delete it to start fresh. A re-run without `--review-only` reviews a `fixable` finding again and applies it if the verifier still answers `apply: yes`.
- **Failed phases.** Their edits stay uncommitted for you to inspect, but their ledger run file is still folded and committed: it records what the phase found, not what it fixed.
- **Unit test runs by reviewers** must leave only git-ignored output, or the tamper check records `F<n>`.
- **`gh`.** A ticket found but not fetchable because `gh` is missing or logged out is recorded as `F<n>` with the fix.

## Suppressions

`agent-os/review-suppressions.md`, committed with the project once it is needed, lists kinds of finding the owner dismissed for good, one `- <what not to report> — <why>` per line. Reviewers skip medium and low findings it covers; critical and high are never suppressed.

## Checking the skill itself

- **Self-test.** `scripts/self-test` checks the round counter, the fix commit and `check-lines --since` in a throwaway repository. Run it after changing a script.
- **Fix-loop eval.** `evals/fix-loop build <dir>`, `run <dir>` and `grade <dir>`: a throwaway repository with planted findings, a full run there through `claude -p` with every permission check bypassed (it refuses any directory `build` did not create), and a check of what it left. The run has to apply the two fixes that leave nothing to decide, leave the open decision and the high finding alone, keep the tests green, name its fix commit in the report and give a reason for every line under Untested. Instead of `run`, a session can carry the skill out in the fixture itself (`/review-all --worktree <dir>`), under its usual permissions; `grade` reads only what the run left. The fixture is plain JavaScript with one testing standard of its own, so it exercises the loop, not Orbitalia's lanes: the content and ux lanes have nothing to read there. Run it after changing the loop, the verifier's `apply:` rules or the fixer.
- **A dry run on history.** `git worktree add <dir> <a landed feature commit>`, `git -C <dir> switch -c review-dry-run`, `pnpm install` there, then `/review-all --worktree <dir> --review-only --base <that commit's parent>`. This is what exercises the lanes on real code.

## Why the rules are what they are

Kept from the original, each one the scar of a failed run there:

- Fold before fingerprint: a fold during review tripped the tamper check.
- One commit per phase, and the report never committed: a phase can be reverted alone, and the report once ended up tracked.
- Failed phases stay uncommitted, and a dirty tree stops a full run: staging everything is safe only on a clean tree.
- The terminal holds only what the user acts on; verdict first, ids, lows one line each; delivered requirements are counted, not listed.
- Merge by root cause: one bug was once listed three times at three severities.
- The ticket is scope, not correctness; the prompts are fixed because a paraphrase once inverted that.
- The verdict is a pre-read: a human always reads the diff.
- Architecture and standards outrank simplicity, and the simplicity lane is a skeptic capped at `medium`.
- Every finding is verified, lows included, by an agent that did not write it: self-verification is sunk-cost thinking with a checklist.
- Fixes that leave nothing to decide are applied, then reviewed again, at most three reviews, counted by `review-inputs` and not by the orchestrator's memory.
- Options under each decision, lettered, a recommendation only with a checkable reason; decisions asked through AskUserQuestion, `Decide later` last.
- The fix phases run in series: both edit files, and the tests phase pairs each source file with its test.

The research behind several of them (proof requirements for high findings, a code suggestion as the fix, a verifier per finding, a combined reviewer on small diffs) is cited in the original's README.

## Permissions

Allow the scripts once, in your own `.claude/settings.local.json`, with the path Claude Code prints as the skill's base directory:

```json
{ "permissions": { "allow": ["Bash(/home/<you>/<path to>/Orbitalia/.claude/skills/review-all/scripts/*)"] } }
```

## Follow-ups

- Measure a run on Orbitalia, and write the numbers above.
- A lane that looks: a reviewer that opens the built app, on a laptop and a phone viewport, for the flows the ux lane can only read.
- A replacement for `hit-rate` that survives a squash: compare each finding's lines in the report with the commit that landed.
- Post the report's terminal tier as a comment on the issue, behind a flag.
- A custom read-only agent (Bash, Read, Grep, Glob) for the ticket agent, reviewers and verifier, to cut the cache-read cost.
