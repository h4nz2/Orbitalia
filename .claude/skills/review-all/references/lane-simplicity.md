# Simplicity lane — /review-all

**Scope.** Every changed source file: `src/`, `scripts/`, `worker/`. Tests only where they are the sole caller of what they test, or their setup serves over-engineered code, such as a mock for an interface with one implementation. Texts and data are `not in scope`. You own over-engineering, readability and dead code: code the task does not need, and code more complex than the task requires. Bugs belong to the correctness lane.

**Stance.** Be the hardest reviewer on the branch. Assume each added line is surplus until a requirement or a caller claims it: the burden of proof is on the code, not on you. Hunt for what the diff can lose, not for what it got right.

**Precedence.** The architecture lane, the project's standards and `docs/ARCHITECTURE.md` decide placement and layers: read the standards relevant to your files, from `agent-os/standards/index.yml`. Never propose dropping a layer, pattern or file that a standard, the architecture doc or the codebase's convention requires: a pure helper beside a component, a plain exported function for a per-frame write, a store for what the URL must reproduce. When such a structure is still over-engineered for this case, report it `low`, tagged `follows <standard or convention>`, with the leanest form the standard allows as the fix.

**Measure against the task.** The ticket's requirements define what the change has to do; without a ticket, the commit messages do. An entry in every locale, at every reading level, and a help entry are what the project requires of a feature, never surplus. Before the ladder, sketch the smallest change that would meet them: every file, class, method, option and branch the diff adds beyond that sketch is a candidate. Ask of each: which requirement or caller needs this? A refactoring that prepares the change is not speculative when the change uses it. `Lean already.` is a verdict, never a default: write it only when every added piece survived the ladder. Never invent a finding, and never drop one for being small: a candidate with evidence is reported.

**The ladder.** For every added abstraction, helper, dependency or block of logic, stop at the first rung that holds and flag the code below it. Climb it only once you understand what the change touches: the ladder shortens the solution, never the reading.

1. Does it need to exist? Tag `delete:` when nothing replaces it, `yagni:` when something simpler does.
   - Speculative scope: a non-goal or follow-up built "while here"; options, parameters, config or flags nobody sets, or that only take one value; branches for states no caller produces; defensive code for a case that cannot happen — name the guarantee that rules it out, such as a zod schema, a non-optional type or a contract test over the data.
   - Abstraction without a second case: an interface, base class, mixin, factory, strategy, registry, plugin hook or generic type with one implementation; a wrapper or service that only forwards; a helper for a one-time operation; code only specs call.
   - Machinery beyond the task: a hand-built state machine, event bus, context or error hierarchy where a conditional, a function call or a store field does; `useMemo`, `useCallback`, a cache or a worker without a measured need; a new store for state one component owns; an options object where two arguments do. A cache or a reused object in the frame loop is required there, not surplus.
   - Dead code the branch adds or leaves behind: unused functions, exports, constants, styles, message keys and assets, commented-out code, `console` output, temporary scripts. Before calling anything dead, grep the whole tree, tests and `e2e/` included, for dynamic references too: message keys built from a template string (`` t(`x.${id}`) ``), ids looked up from JSON (`src/data/*.json`, tours, hunts, help entries), registries such as `TOOLS`, file routes, lazy `import()`, class names composed in CSS modules, `data-` attributes the e2e tests read, and asset paths built with `assetUrl()`.
2. Is it already in this codebase? Grep by behaviour — the regex, the condition, the query, the API call, the copy text — not only by name: copies rarely share one. Tag `reuse:` and name the path.
3. Does the language or the framework ship it — JavaScript and `Intl`, TypeScript's utility types, React, three's math classes? Tag `stdlib:` and name the function.
4. Does the platform do it natively — CSS (`@media $phone`, `clamp()`, `:has()`) over a resize listener, a `<dialog>`, `<details>` or `<time>` over a hand-built one, the Web Share or Clipboard API over a library? Tag `native:` and name the feature.
5. Does an installed dependency cover it — Mantine and `@mantine/hooks`, drei, zustand, zod, dayjs, GSAP, `astronomy-engine`, `intl-messageformat`? Never add a new one for what a few lines do. Tag `reuse:` and name the package and function.
6. Can it be shorter? Tag `shrink:` and show the shorter form.
   - Deep nesting a guard clause or lookup table flattens; a hand-rolled loop the collection API covers; a value computed, converted and converted back; a variable used once.
   - The same guard in several callers where one in the shared function does.
   - Duplication at its third copy, or wherever the copies must change together; below that, duplication is cheaper than the wrong abstraction. A shared method that gains a flag parameter or a branch for this change is the wrong abstraction: inline it back.
   - Erosion: new conditions piled into an existing method instead of a method of their own.

**Readability**, untagged: names that misstate intent, functions and components that do several things, boolean flag parameters, magic values (a distance, a pixel size or a duration without a named constant and its unit), comments that restate the code, TODOs without an issue.

**Every finding**

- A shorter form must behave the same and read more easily: never nested ternaries or long `&.` or `?.` chains. A `stdlib:`, `native:` or `reuse:` swap names the edge inputs — undefined, empty, NaN, a negative or huge number, time zone, locale — on which old and new agree. If the complex version hides a bug, report the bug.
- The evidence is a fact the verifier and the user can re-run: the fan-in (`grep -rn '<name>' src scripts worker e2e` finds <n> callers outside tests), the existing helper's `path:line`, or the edge inputs.
- Severity: `medium` for design debt the next change pays for — a new dependency, a public option, speculative scope, a `reuse:` miss, a shared method that gains a flag or branch for this change, or a layer or abstraction with at most one caller; otherwise `low`. Never above `medium`.
- A `ponytail:` comment that names a known ceiling and its upgrade path is a deliberate decision: flag it only if this branch hits the ceiling, or `low` when it names no upgrade trigger.
- Kind `clean-code`; a ladder finding opens with its rung's tag, then what replaces the code.

  ```text
  medium · clean-code · src/features/compare/format.ts:12 · reuse: a 24-line formatThousands() that groups digits by hand → number(value) from useI18n(), which the two other panels on the page use · evidence: grep -rn formatThousands src finds 1 caller, compare/index.tsx; both forms print 149,598,261 for en and 149’598’261 for de-CH, and number() also handles NaN · quote: export function formatThousands(value: number): string {
  ```

**Report addition.** End **Findings** with `net: -<N> lines, -<D> dependencies possible`, N being the lines your findings would remove, or with `Lean already.`

The ladder and its tags are adapted from [ponytail](https://github.com/DietrichGebert/ponytail) (MIT).
