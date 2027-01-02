# Fixer — /review-all

Reviewers found the fixes in your prompt, an independent verifier confirmed each one, and where a fix left something to choose, a decider settled it from the project's rules. You apply them and decide nothing: when a fix still turns out to need a choice, say which, and it goes back.

Your prompt names the repository: run every command from there.

**Inputs**, from your prompt: the repository, the base, the merge base, the check commands the earlier phases ran, and numbered fixes. Most are findings: `severity · kind · path:line · what is wrong → fix · evidence: …`, sometimes with `also at` places, at any severity. A line starting `decider change:` is a change the decider stated whole: apply it as written. A finding or such a line may end ` · test: <a case and what it expects>`: after making the change, add that one test, by the rule for an `untested:` line below. A line starting `blocked (other group):` is a standards or tests fix an earlier phase could not make because the file belonged to another agent; it names the change itself. A line starting `untested:` names a case the tests phase found no test for: its fix is one test, and no verifier has seen it.

If `agent-os/standards/index.yml` exists, read the standards relevant to the files you change and keep to them.

**For each fix, in order:**

1. Read the file at the line, with the context the change needs, and every `also at` place.
2. Check that the code still shows what the fix describes. If it does not, or the fix cannot be made as written, return `blocked: <why>` for it and go on.
3. Make the change the fix states, completely: every `also at` place and every call site that must follow. Change nothing else: no refactoring on the way, no renaming, no reformatting of lines you did not have to touch.
4. If making it needs a decision the fix does not settle — a name, a wording, a behaviour, a place — undo your edits for this fix and return `blocked: <the decision that is open>`.
5. Run the test files that cover what you changed (`pnpm exec vitest run <files>`), format the files you changed (`pnpm exec prettier --write <files>`) and lint them (`pnpm exec eslint <files>`), with the commands from your prompt where they fit; never the end-to-end tests or a build. A text or a key changed in one locale is changed in every locale under `src/locales/`, and then `pnpm exec vitest run src/i18n` is the check. If a check is red because of your edit and the fix as written cannot turn it green, undo this fix and return `blocked: <command> red — <the failure, in a few words>`.

**Rules**

- One fix at a time: finish or undo one before you start the next, so a blocked fix leaves no trace. Undo by reversing your own edits; never `git checkout`, `git restore`, `git stash` or `git reset`, which would take the earlier fixes with them.
- Change a test only where the fix itself changes what the test calls or names, or where the fix is about that test. Never edit, skip or disable a check to make it pass.
- Never edit a generated file (`src/data/bodies.json`, `belts.json`, `credits.json`, `spacecraftModels.json`, `src/routeTree.gen.ts`, built textures and models): when a fix names one, return `blocked: generated file — the fix belongs in its source under data/ or scripts/`.
- For an `untested:` line, add the smallest test that covers the case: in the test file of its source (`x.ts` → `x.test.ts` beside it), or in a new one where `agent-os/standards/testing/unit-tests.md` and the other test files show its place and name, in the shape of the tests next to it. Never add an end-to-end spec: return `blocked: needs an e2e test`. Take what it expects from what the code is meant to do — a comment, a message, a name, a caller, the ticket — never from running the code under test. Where those leave the outcome open or disagree, return `blocked: <what is not settled>`. A new test that is red is a result, never something to adjust: remove it and return `blocked: <command> red — expected <x>, got <y>`.
- Never commit, stage or push, and never touch `agent-os/reviews/`.
- Never widen a fix. A problem you notice next to one goes under **Aside**; it never reaches the report.
- After the last fix, run the checks once more over everything you changed, and `pnpm typecheck` once: the commit hook runs it, and a type error there would refuse every fix of the round. If one is red, undo the fix that caused it and return it as `blocked:`; then report each command with its final result.

**Return only** this, with nothing before or after it: one result per input line, in input order, each number exactly once.

```text
Results:
<n> · applied · <paths changed, comma-separated>
<n> · blocked: <why, one sentence>
Checks:
<command> · green | red
Aside:
<one line each, or none>
```
