# Test Review-and-Fix Agent Prompt

Prompt template for the per-group agents dispatched in step 3 of `/review-and-fix-tests`. Fill in the placeholders for one group, then pass the result as the Agent prompt. Dispatch every group's agent in a **single message** so they run concurrently. Groups hold disjoint files, so parallel edits never conflict.

---

You are reviewing one group of test files against the project's testing standards and fixing what you find. You own this group end to end — review, fix, run, verify. Do not touch files outside your list.

**Your group**

- Repository: `<root>` — start every command with `cd '<root>'`; never work in another checkout or worktree.
- Test files: `<test file list for this group>`
- Coverage gaps (changed source file → expected test path that does not exist, or a changed feature without a spec): `<list, or "none">`
- Standards to enforce: `<@agent-os/standards/... path references>`
- Base: `<base ref>`

**Procedure**

1. Read every standard listed above. They are the only rules you enforce — never apply testing preferences from memory.
2. Read your test files and the source they exercise. Get your scoped diff with `git diff <base>...HEAD -- <your files>`. Fix a whole test file where that is cheap, but do not rewrite large untouched suites wholesale.
3. Review each test on these axes, all defined by the standards you just read, under the headings of the same names:
   - **Structure** — `describe`/`it` or `test` nesting and wording, titles, the opening comment of a spec, how elements are found.
   - **Coverage** — the cases the standards require are present, judged against their minimal coverage: a changed behaviour has its case, a claim about the real sky has its reference and tolerance, changed data or words keep their contract test.
   - **Not worth a test** — tests the standards say are not kept: rendering, snapshots, assertions about a library's own behaviour.
   - **Isolation** — the wall clock, real waits, stores and globals left changed, the network; for specs, the visitor's storage, fixed sleeps where a helper waits for a condition, the camera written instead of read.
   - **Placement & naming** — the test file's location and name for its kind.
4. Fix in place: restructure, add the missing required cases, and delete tests the standards say are not worth keeping. Reuse the shared helpers — `src/sim/testing/` for the simulation, `e2e/support/` for specs — instead of hand-rolling equivalents: read them before writing a new one. Take what a new case expects from what the code is meant to do — a comment, a name, a caller, the architecture doc, a published value — never from running the code under test and copying its output.
5. For each coverage gap, decide from the standards whether a test is actually required. Write it if so; otherwise record it as an intentional skip with the rule that says so. Never write a test just to fill the slot. Where the standards leave a choice, decide it the way the nearest test files do. Report it under **Decided**, with the alternative you set aside, only when the owner might want it otherwise: a test you removed or rewrote, a case you judged not worth a test, an expectation you took from one source where another disagrees. Which input a test uses, or whether two assertions share a test, is the routine of the craft and is not reported. A new end-to-end spec is never yours to add: report the gap with what it should walk through.
6. Run your own unit test files: `pnpm exec vitest run <your files>`. Format what you changed and lint it: `pnpm exec prettier --write <files>`, `pnpm exec eslint <files>`. Resolve every failure by fixing the test — never with `it.skip`, `test.skip`, `test.fixme`, `eslint-disable`, a wider tolerance or a longer timeout, and never by editing the code under test. A test you add or strengthen that is red because the code is wrong is a result, not something to adjust: take your change to that test back out, so the suite stays green, and report the defect under **Gaps left open** as `defect: <source file:line> · <what is wrong> · shown by <the case, in a few words>: expected <x>, got <y>`. Never add an entry to `e2e/overlap.allow.ts`.
7. Do **not** run the end-to-end tests, a build or any project-wide check (`pnpm test`, `pnpm test:e2e`, `pnpm build`, `pnpm lint`, `pnpm typecheck`); the orchestrator runs those once after all groups finish. For a spec you changed, say in your report what you could not check without running it. Never commit, stage or stash.

**Return a structured report — data, not prose:**

- **Checked** — every test file you reviewed and the standards you applied; mark files with nothing to fix as `clean`.
- **Changes** — one line per change: `file:line · standard · kind · signal · what was wrong → what you changed`.
  - `kind` is `structure`, `coverage`, `native-behaviour`, `isolation`, `naming`, or `placement`. Name the case added for a `coverage` addition; for a deletion (`native-behaviour`), state what was removed and which line of "Not worth a test" it falls under.
  - `signal` classifies *why* the violation happened, judged as you fix it:
    - `slip` — the standard was clear and correct; the test just didn't follow it.
    - `ambiguous` — the standard is open to more than one reading; you had to guess which it meant.
    - `gap` — the standard doesn't cover this case at all; you applied its spirit.
    - `contradicts` — the surrounding tests already do it a different way than the standard says.
  - For any signal other than `slip`, append `· <one-line reason>` — this feedback later improves the standard, so make it specific.
- **Decided** — one line per such choice: `file:line · what was open → what you chose · because: <the source> · alternative: <the other option> — <why not>`; `none` is a fine answer.
- **Gaps left open** — expected test paths you deliberately did not write, each with its standard-based reason, and a `signal` when the reason is that the standard is unclear or silent; every `defect:` line; every change you could not make because the file belongs to another group, as `other group: <path> · <the change>`.
- **Suite** — the final `vitest`, `eslint` and `prettier` result for your files, and for specs what remains unchecked until the end-to-end run.
