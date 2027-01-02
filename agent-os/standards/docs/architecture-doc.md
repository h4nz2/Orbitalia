# Architecture document and done

`docs/ARCHITECTURE.md` is the shared contract for people and agents. It is only worth following while it is true, so a
change keeps it true, and "done" means the same checks for everyone.

Explained in `docs/ARCHITECTURE.md`: "Stack", "Directory layout", "Conventions", "Standards and the review before landing",
"HUD layout", "Help page".

## Rules

- A change that alters something `docs/ARCHITECTURE.md` describes (a name, a number, a file, a rule, a behaviour)
  updates that passage in the same change set.
- That includes the lists the document keeps: directories, generated files and stores ("Directory layout"), libraries
  and scripts ("Stack"), the store's fields and the search params ("Store"), and the `SimFrame`, the frame order and the
  scene's components ("Rendering and runtime contract").
- A user-facing feature that is added, changed or removed updates its help entry in the same change, in every locale
  and reading level: see `frontend/help-page`.
- A new control goes behind an existing entry point, on a laptop and on a phone: see `frontend/quiet-hud` and
  `frontend/phones-and-touch`.
- Formatting, the lint rules that need no type information (`pnpm lint:fast`) and types pass before a commit (enforced
  by `.husky/pre-commit`). The hook does not run the typed lint rules: only `pnpm lint` runs every rule.
- A lint report is fixed. A line where the code is right and the rule is wrong is exempt with
  `// eslint-disable-next-line <rule> -- <reason>`; no comment for a whole file, none without a reason (enforced by
  `eslint.config.js`).
- `eslint-suppressions.json` only shrinks: no new entry, and no number in its guard goes up (enforced by
  `scripts/lint/suppressions.test.ts`). Only a new rule may bring the reports it finds on its first day.
- Done means `pnpm typecheck && pnpm lint && pnpm test && pnpm build` pass, plus `pnpm test:e2e` when the UI changed.
  There is no CI: the hook does not run the tests, so run them yourself.
- After a change to `data/`, `scripts/` or the textures, `pnpm check:data` passes too.
- A fixed overlap leaves the allow-list `e2e/overlap.allow.ts` in the same change (enforced by
  `e2e/overlap.spec.ts`).
- A rule that changes in `docs/ARCHITECTURE.md` changes in its standard under `agent-os/standards/` in the same change
  set, and a new convention gets its line in both; a new standard is listed in `agent-os/standards/index.yml`.
- An agent does not commit; the orchestrator commits. The one exception is `/review-all`, which commits its own phases
  on the issue branch it reviews.

## Example

The spacecraft layer's switch and its `?spacecraft=true` (#70) came as one change set:

```text
src/store/spacecraft.ts           the layer's state
src/store/simSearch.ts            the search param
src/store/urlSync.ts              its place in the link
docs/ARCHITECTURE.md              the param and the layer's behaviour
src/locales/<locale>/ui.json      the switch's words, in every locale
src/locales/<locale>/help.json    the help entry's words, in every locale
e2e/spacecraft.spec.ts            the test of the new behaviour
```

## Out of scope

- What a help entry contains: `frontend/help-page`
- Which tests a change needs: `testing/unit-tests` and `testing/e2e`
- Rebuilding generated data: `data/static-data`
