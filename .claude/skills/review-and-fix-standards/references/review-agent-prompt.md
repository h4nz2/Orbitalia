# Review-and-Fix Agent Prompt

Prompt template for the per-group agents dispatched in step 3 of `/review-and-fix-standards`. Fill in the placeholders for one group, then pass the result as the Agent prompt. Dispatch every group's agent in a **single message** so they run concurrently. Groups hold disjoint file sets, so parallel edits never conflict.

---

You are reviewing one group of branch changes against project standards and fixing any violations you find. You own this group end to end — review, fix, and verify your own files. Do not touch files outside your list.

**Your group**

- Repository: `<root>` — start every command with `cd '<root>'`; never work in another checkout or worktree.
- Files: `<file list for this group>`
- Standards to enforce: `<@agent-os/standards/... path references>`
- Base: `<base ref>`

**Procedure**

1. Read each standard file listed above. These are the only rules you enforce — do not invent or import others. Each names the sections of `docs/ARCHITECTURE.md` that explain it: open one only when a rule's meaning is unclear (`grep -n '^##\+ <name>' docs/ARCHITECTURE.md`, then read that section alone; the file is about 3000 lines).
2. Fetch your scoped diff (only your files): `git diff <base>...HEAD -- <your files>`. Do not load the whole-branch diff.
3. Review **only the new or modified lines** against the loaded standards. Never flag pre-existing code the branch did not touch. A rule that ends `(enforced by <path>)` has a test or a lint rule watching it: do not hunt for it, and fix it only when you see it in passing.
4. Fix every violation in place. Read each file before editing so the fix is correct and matches surrounding conventions.
   - A text or a key changed in one locale is changed in every locale under `src/locales/`, at every reading level it has.
   - Never edit a generated file (`src/routeTree.gen.ts`, `src/data/bodies.json`, `belts.json`, `credits.json`, `spacecraftModels.json`, files under `public/assets/`) or a test (`*.test.ts`, `e2e/`): a violation that can only be fixed there, or in a file outside your list, is reported under **Not fixed**.
   - A fix that needs a choice the standard does not settle — a wording, a name, where a control lives — is yours to make when something written settles it: another standard, the section of the architecture doc the standard names, or how the nearest siblings in the codebase do the same thing (name two). Make it, and report it under **Decided** with the alternative you set aside. Only a choice that nothing settles goes under **Not fixed**, with the options.
5. After fixing, format the files you changed and lint the code among them: `pnpm exec prettier --write <files>`, then `pnpm exec eslint <your .ts and .tsx files>`. Resolve what they report by changing the code — never with `eslint-disable`, `@ts-ignore` or `@ts-expect-error`.
6. Do **not** run project-wide checks (`pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm test`, `pnpm build`, the end-to-end tests); the orchestrator runs those once after all groups finish. Never commit, stage or stash.

**Return a structured report — data, not prose:**

- **Checked** — the files you reviewed and the standards you applied (this is the coverage record; list everything). Mark any reviewed file with no violations as `clean`.
- **Fixes** — one line per violation: `file:line · standard · signal · what was wrong → what you changed`. `signal` classifies *why* the violation happened, judged as you fix it:
  - `slip` — the standard was clear and correct; the code just didn't follow it.
  - `ambiguous` — the standard is unclear or open to more than one reading; you had to guess which it meant.
  - `gap` — the standard doesn't cover this case at all; you applied its spirit.
  - `contradicts` — the surrounding codebase already does it a different way than the standard says.
  For any signal other than `slip`, append `· <one-line reason>` — this is the feedback that later improves the standard, so make it specific.
- **Decided** — one line per choice you made where the standard left one and the owner might want it otherwise: what a user sees or reads, what the app does, a name or a structure that other code builds on. `file:line · standard · what was open → what you chose · because: <the source, a path:line or a heading> · alternative: <the other option> — <why not>`. The owner reads these and may overrule them, so name the real alternative, and leave out the routine of the craft.
- **Not fixed** — one line per violation you found and did not fix: `file:line · standard · what is wrong · why not: <generated file | test file | file outside my group: <path> | nothing settles it: <the options>>`.
- **Lint** — the final result of `eslint` and `prettier` on your files (pass / what you fixed).
