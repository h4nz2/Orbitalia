# review-all — maintainer notes

For humans only; Claude Code never loads this file.

## Where it comes from

Adapted from the `review-all`, `review-and-fix-standards`, `review-and-fix-tests` and `improve-standards` skills of [panter/community-circle-skills](https://github.com/panter/community-circle-skills), written there for a Rails application with merge requests. The orchestration, the scripts, the reviewer, verifier and fixer instructions and the report carry over; the lanes, the vocabulary, the ticket agent and the check commands are rewritten for Orbitalia. The simplicity lane's ladder and tags are adapted from [ponytail](https://github.com/DietrichGebert/ponytail) (MIT).

What differs from the original:

- **Lanes:** correctness, ux, screen (new: pictures of the built app, see below), content (new: facts, sources and licences, reading levels, translations), architecture (which also holds the cost per frame and per download) and simplicity. No security lane: the app is a static site with one Worker endpoint, and the report names `/security-review` when `worker/` or the dependencies changed.
- **Ticket:** a GitHub issue, found from the branch name (`issue-<n>-…`) or the commits. No Trello, no GitLab.
- **No merge requests:** branches land by a local squash and merge (`orchestrate`'s `land.sh`), so `past-comments` (review comments of earlier merge requests) and `hit-rate` (which findings the author acted on, read from the reviewed commit) are gone. The verdict reads "ready to land".
- **`--worktree <path>`:** issue branches live in `.claude/worktrees/`, and the session usually sits in the main checkout. Every command and every agent works in the work tree preflight prints as `ROOT`.
- **Checks:** the whole unit suite (`pnpm test`) instead of scoped spec files, since it is quick and holds the contract tests over locales, reading levels, help entries and data; the end-to-end specs only for the features the branch touched, in one run.
- **Kinds:** `content` joins the vocabulary, after `bug`.
- **Decide, don't ask.** The original kept a human in every choice: critical and high findings were never fixed by the run, a fix that left anything to choose went back to the author, and every open point became a question. It was written for a product with strict security and data rules. Orbitalia is a static teaching site, so the run decides: a decider agent settles each open point from the ticket, the standards, the architecture doc, the branch's own record, the codebase's habit and the spirit of the issue; fixes are applied at any severity; uncommitted work is put away as a `wip:` commit instead of stopping the run. Every such decision is in the report with its reason and the alternative set aside (`S<n>`), and the owner overrules one by naming it. Only what nothing settles is asked (`D<n>`).

## Who calls it

- **A person**, with `/review-all` in a session.
- **`orchestrate`**, the owner's skill that has several issues implemented at once, for every issue it reviews. It starts one fresh agent per issue, which invokes this skill with `--worktree <wt> --ticket <n> --base <base>`, and with `--review-only` too for a second look. The skill used is the base branch's copy in the main checkout, never the one in the work tree under review: a branch is not judged by a reviewer it may have changed. The agent returns the terminal report word for word and the path of the report file. At most two such reviews run at a time.
- **Its rulings reach the review through a commit.** `orchestrate` lists what it decided about the issue in the body of the commit it makes before the review, under a line `Decided:`. The ticket agent takes a ruling that drops or changes a requirement as a correction of the issue, so a dropped one does not come back as missing. Anyone can write such a line.

## Runtime and cost

Measured once each, in January 2027, on Fable 5.2 where no other model is named:

- **`--review-only` on a landed feature** (the hunt's "end a hunt midway", 16 files, 521 changed lines, replayed in a throwaway worktree): 9 minutes, 8 agents (the ticket agent, five reviewers of 1.5 to 4 minutes each, two Sonnet verifiers), about 0.9 million tokens across the agents. 14 raw findings became 12 and one decision; one was refuted, one downgraded.
- **A full run on the eval fixture** (a 126-line JavaScript change), twice: 10 and 8 minutes, 12 agents each, three commits, two reviews and one fix round; the tests phase took almost 4 of the minutes. `grade` passed every check on the second; the first left a red test, which is why the tests phase no longer keeps a test that fails on a fault in the source. Two more runs after the run learnt to decide for itself, 9 and 10 minutes, 13 agents each, with one uncommitted edit planted: the first decided the one point nothing settles (a comment says three coupons, the constant five) by choosing a wording, and failed `grade`; since then a fix phase's line travels with its finding and the decider looks for the question behind a point. The last run fixed the high bug with its test, reported three decisions with their alternatives, asked that one question, and passed all 22 checks.
- **The checks:** with warm caches the pre-commit hook adds 35 s to each of the run's commits on an idle machine (`pnpm format:check` 4 s, `pnpm lint:fast` 8 s, `pnpm typecheck` 23 s) and two or three times that on a busy one; `pnpm lint` 1 minute idle, 3 busy; `pnpm test` 28 s for 199 files.
- **`--review-only` on a small change to the phone's sheet** (2 files, 110 changed lines, 8 states pictured), on Opus 5.6 beside another session's browsers: 10 minutes, 10 agents, about 0.8 million tokens.
- **A full run on a change of the same size**, on Opus 5.6: about 48 minutes, 16 agents, about 1.2 million tokens, two reviews and one fix round. The tests phase took 32 of the minutes: it waited for another session's suite, and its own 70 end-to-end tests ran for 7.
- **What the screen lane adds**, measured on Opus 5.6 with the planner on Sonnet 5.6, for 8 states (9 shots of the branch, 9 of the merge base): 2.4 minutes on a quiet machine (the plan 0.3, two builds and the 18 shots 1.2, the reviewer 1.0, which runs beside the other lanes' reviewers) and about 125,000 tokens (planner 54,000, reviewer 70,000). Beside another session's browsers, at a load average of 35 to 75, the same number of shots took 5.3 minutes (0.5, 2.9 and 1.9) and about 142,000 tokens. A change that shows nowhere gets one state: 4 shots. A fix round added 0.5 minutes for a build and 7 shots again, which the round's one reviewer opens: 1.2 minutes and 90,000 tokens for all its lanes. Waiting comes on top: with another suite on the machine, `screens take` once stood in the queue for about 50 minutes.

The shape is one reviewer per lane, a Sonnet planner before the screen reviewer, up to six verifiers for critical and high findings, two Sonnet verifiers for medium and low ones, a fixer, and the two fix phases with one agent per group of files. A full run with a fix round runs the unit suite twice: in the tests phase, and on the final tree. On the Rails project the original was measured on, with larger diffs and a slower suite, a full run took 47 to 114 minutes and the reviewers dominated the cost.

A diff of 50 changed lines or fewer gets one combined reviewer, walking every picked lane, instead of one per lane. A fix round adds the fixer and a review of only the files it changed. A run has at most three reviews and two fix rounds.

Cost grows with turns times context, so the reviewer instructions ask for batched tool calls and narrow reads. Two files would swamp a reviewer here: `docs/ARCHITECTURE.md` (about 3000 lines) and the locale files. The instructions say to read a section by its heading and a locale by its changed keys.

## The screen lane

Of 81 fix commits on `main`, 47 repaired something that shows only on the screen, and about 35 of those could not have been caught by reading the change. So whenever the ux lane runs, the run also looks:

1. A planner (`references/screen-plan.md`) picks at most 8 states: URLs of the app, each with at most one menu, panel or card opened.
2. `scripts/screens take` builds the branch and its merge base and has the project's capture tool, `pnpm shots`, picture every state on a laptop (1366×768, English) and a phone (360×640, German at the simple level). The pictures go to `agent-os/reviews/<branch>/screens/`, beside the report.
3. A reviewer (`references/lane-screen.md`) looks at before and after side by side. Its findings need a line of code like all others, and go through the same verifier, decider and fixer.
4. After a fix commit, `scripts/screens again` takes the shots concerned once more, and the next round looks at them.

A model judges the pictures: nothing is compared pixel by pixel, and no picture is stored in git. A project without a `shots` script in its `package.json` gets no screen lane, and the report says so. A merge base that cannot be built or pictured costs only the before pictures.

`pnpm shots` is for everyone, not only for the review: an implementing agent that changed something on screen looks at its own work with it before handing it over. What it takes is in the architecture doc, "Stack".

## Limitations

- **What the review sees.** `delivered` means that a reviewer found the code and a second source, or the result on a picture, not that the flow ran. The screen lane sees at most 8 states, each at rest, and opens one thing. It does not see what needs a second click, a scroll, a drag or typing; anything that moves (a flight, a transition, a tour that plays); other sizes (a tablet, a phone on its side, a projector); real photographs (placeholders stand in for the agencies' servers); or a real phone's browser, speed and colours, since a software renderer draws the scene. Flows are for `pnpm test:e2e`, every overlap for `e2e/overlap.spec.ts`, and a person with a phone still has to look.
- **No security lane.** A critical or high security problem a lane trips over is still reported, under the kind `security`; nothing hunts for one.
- **Lane selection.** The orchestrator picks the lanes in step 5 from the changed paths and the ticket's requirement kinds, running a lane when unsure, and the report names each skipped lane with its reason. It is a judgment call, not a script: two runs on one branch can pick differently. If a skip looks wrong, sharpen that lane's line in step 5. The screen lane follows the ux lane and is no choice of its own; its states are the planner's choice, and the report says how many there were.
- **The content lane checks against the repository, not the world.** A fact is called wrong only when the repository's own data or a source it cites contradicts it; otherwise it is at most unsourced. Translations are judged by a model: a native speaker's read is still worth having for Czech, Spanish and French.
- **The testing standards are a draft of current practice** (`agent-os/standards/testing/`). They decide what the tests phase adds, rewrites and deletes: read them before the first full run, and correct them where they state a habit as a rule.
- **Phase commits are squashed at landing.** `git show <sha>` shows one and `git revert <sha>` undoes one phase or one fix round, only until then. A `fix:` commit holds one fix round, so reverting it undoes every fix of that round. Work the run found uncommitted is its first commit, `wip: uncommitted work before review`, made without the hook.
- **Every commit runs the pre-commit hook** (`pnpm format:check && pnpm lint:fast && pnpm typecheck`; the lint rules that need type information run in `pnpm lint`, which the standards and test phases run). A hook that refuses is a failed phase (`F<n>`): the edits stay in the working tree, uncommitted.
- **The report and the pictures live in the work tree**, `agent-os/reviews/<branch>.md` and `agent-os/reviews/<branch>/screens/`, git-ignored. Copy them before removing a worktree, or paste the report into the issue. The next run on the branch removes the pictures as it starts.
- **Browser runs.** The tests phase builds and runs only the specs of the features the branch touched, on a free port, once; the screen lane takes its pictures in one or two runs. Every Playwright run on the machine waits for the one before it (`e2e/support/runLock.ts`), and the wait counts against the ten minutes the pictures have.
- **Two reviews at once** do not meet: each keeps its state in a folder named after its branch, `<state dir>/<branch>`, also when one session starts both with one `--state-dir`, and their browser runs take turns at the lock. They still share the processor, which is why `orchestrate` runs no more than two. Two branches whose names differ only in `/` and `-` would share the folder.
- **How deep it may be started.** The harness gives an agent three levels below the session no Agent tool. Started by the session or by its subagent, the run is whole; one level deeper the two fix phases cannot send agents and do their groups' work themselves, one after the other (so it was in an eval run, which still passed).
- **Verifier.** Critical and high findings get a verifier each, up to six; medium findings share one Sonnet verifier and low findings another, so the simplicity and content lanes must make their evidence re-runnable (a grep count, a helper's location, the data entry's line).
- **Applied fixes.** Step 9 applies a fix at any severity when the verifier answered `apply: yes` or the decider stated the whole change, the fixer could make it without a choice and its checks stayed green; the next round reviews the change. A `bug` fix that no test covers comes with the one test the decider named; a fix of layout for a finding with a picture needs none, since the picture is taken again. A fix round needs a clean tree, so nothing is applied after a failed fix phase, nor after a tamper check that found stray edits: `commit-phase fixes` refuses for the rest of that run. A `blocked (other group):` fix goes to the fixer on the fix phase's authority, without a verifier, and gets no ledger line. Never applied: a finding in code the branch did not touch (`pre-existing`, which no longer blocks the verdict), one the issue itself asks for (`as the ticket asks`, a question), and one no verifier answered for (`unverified`).
- **Test gaps.** A case the tests phase reports as `untested:` goes to the fixer in round 1, without a verifier: it writes the unit test from what the code is meant to do, never from running it, and the next round reviews that test. It never writes an end-to-end spec. What it cannot settle stays under Untested with the reason. Nothing looks for gaps the tests phase did not name: reviewers never report a missing test.
- **The unit suite after the fixes.** The fixer runs only the test files of what it changed, so `scripts/unit-suite` runs them all on the final tree. A red suite blocks the verdict; the run does not repair it, since a repair would need another review.
- **Later rounds are narrow.** Rounds 2 and 3 read only the files a fix commit changed, against the commit the round before reviewed, and no reviewer assesses the ticket again. What round 1 missed elsewhere stays missed. A finding's own locations are carried across a fix commit; line numbers inside its evidence text stay those of the round that wrote it.
- **The tests phase never edits the code under test.** A test it would add that fails because the code is wrong is taken back out, so the suite stays green, and the defect comes back as a `blocked:` line. When a reviewer's finding names the same defect, the fixer applies the fix and writes that test with it; otherwise the decider settles the line.
- **A decision is only as good as its source.** The decider decides whenever something written speaks, and says which. It is told to ask when nothing does and the options differ in what the app does, shows or states as fact; it can still read a source too generously. It cannot wave through a confirmed critical or high finding: that one is fixed, asked or left, and blocks until then. Each `S<n>` names its source so that a wrong one is quick to spot and overrule.
- **Re-runs** read the previous report from `agent-os/reviews/` before replacing it, so delete it to start fresh. A re-run without `--review-only` reviews a `fixable` finding again and applies it if the verifier still answers `apply: yes`.
- **Failed phases.** Their edits stay uncommitted for you to inspect, but their ledger run file is still folded and committed: it records what the phase found, not what it fixed.
- **Unit test runs by reviewers** must leave only git-ignored output, or the tamper check records `F<n>` and the run applies no more fixes.
- **`gh`.** A ticket found but not fetchable because `gh` is missing or logged out is recorded as `F<n>` with the fix.

## Suppressions

`agent-os/review-suppressions.md`, committed with the project once it is needed, lists kinds of finding the owner dismissed for good, one `- <what not to report> — <why>` per line. Reviewers skip medium and low findings it covers; critical and high are never suppressed.

## Checking the skill itself

- **Self-test.** `scripts/self-test` checks the round counter, the fix commit, `check-lines`, the state folder of each of two runs, a failed tamper check, `unit-suite` and what `screens` decides (the plan, the before shots, the shots to take again, a build that fails) in throwaway repositories, with stand-ins for pnpm, Vite and the capture tool: no browser runs. Run it after changing a script.
- **Fix-loop eval.** `evals/fix-loop build <dir>`, `run <dir>` and `grade <dir>`: a throwaway repository with planted findings, a full run there through `claude -p` with every permission check bypassed (it refuses any directory `build` did not create), and a check of what it left. The run has to apply the two fixes that leave nothing to decide, fix the high bug that a comment settles, neither apply nor decide the one point nothing settles, keep the tests green, run the unit suite on the final tree, name its fix commit in the report and give a reason for every line under Untested. Instead of `run`, a session can carry the skill out in the fixture itself (`/review-all --worktree <dir>`), under its usual permissions; `grade` reads only what the run left, its state folder included, so grade before another run of a branch of the same name replaces that. The fixture is plain JavaScript with one testing standard of its own, so it exercises the loop, not Orbitalia's lanes: the content and ux lanes have nothing to read there, and the screen lane is skipped because its `package.json` has no `shots` script. Run it after changing the loop, the verifier's `apply:` rules or the fixer.
- **Planted defects.** In January 2027 two were planted on throwaway branches, each among a harmless refactoring: the time chip moved over the phone's sheet, and the sheet's fade made ten times too long. The screen reviewer reported both with their pictures. So did every other lane, from the code, and a full run fixed the first in its standards phase, before any picture was taken: a defect that only a picture shows has not been tried yet. A full run on the second put the value back, and the pictures of round 2 showed the words again. A branch that changes one comment got one state and no finding.
- **A dry run on history.** `git worktree add <dir> <a landed feature commit>`, `git -C <dir> switch -c review-dry-run`, `pnpm install` there, then `/review-all --worktree <dir> --review-only --base <that commit's parent>`. This is what exercises the lanes on real code. The pictures are taken with the capture tool of the branch under review, so a commit from before `pnpm shots` landed gets no screen lane: put the tool on the branch first.

## Why the rules are what they are

Kept from the original, each one the scar of a failed run there:

- Fold before fingerprint: a fold during review tripped the tamper check.
- One commit per phase, and the report never committed: a phase can be reverted alone, and the report once ended up tracked.
- Failed phases stay uncommitted, and the run's commits hold only the run's changes: staging everything is safe only on a clean tree, which is why uncommitted work is committed first, on its own.
- The terminal holds only what the user acts on; verdict first, ids, lows one line each; delivered requirements are counted, not listed.
- Merge by root cause: one bug was once listed three times at three severities.
- The ticket is scope, not correctness; the prompts are fixed because a paraphrase once inverted that.
- The verdict says whether the branch can land; the run's own commits are named beside it, so they can be read or reverted.
- Architecture and standards outrank simplicity, and the simplicity lane is a skeptic capped at `medium`.
- Every finding is verified, lows included, by an agent that did not write it: self-verification is sunk-cost thinking with a checklist.
- Fixes are applied, then reviewed again, at most three reviews, counted by `review-inputs` and not by the orchestrator's memory.
- What a source settles is decided and told, with the alternative; what nothing settles is asked, with lettered options and no recommendation (had a source preferred one, the run would have decided), through AskUserQuestion, `Decide later` last. Owner's request, January 2027.
- The fix phases run in series: both edit files, and the tests phase pairs each source file with its test.

The research behind several of them (proof requirements for high findings, a code suggestion as the fix, a verifier per finding, a combined reviewer on small diffs) is cited in the original's README.

## Permissions

Allow the scripts once, in your own `.claude/settings.local.json`, with the path Claude Code prints as the skill's base directory:

```json
{ "permissions": { "allow": ["Bash(/home/<you>/<path to>/Orbitalia/.claude/skills/review-all/scripts/*)"] } }
```

## Follow-ups

- The screen lane for flows: more than one action before a picture, for what only shows after a drag, a scroll or a second click.
- A replacement for `hit-rate` that survives a squash: compare each finding's lines in the report with the commit that landed.
- Post the report's terminal tier as a comment on the issue, behind a flag.
- A custom read-only agent (Bash, Read, Grep, Glob) for the ticket agent, reviewers and verifier, to cut the cache-read cost.
