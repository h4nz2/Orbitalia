# Unit tests (Vitest)

Governs every `*.test.ts` under `src/`, `scripts/`, `worker/` and `e2e/support/`. They run in node, without a DOM.

Explained in `docs/ARCHITECTURE.md`: "Stack", "Conventions", "Simulation", "Resources", "Help page".

## Rules

### Structure

- Import `describe`, `expect` and `it` from `vitest`; use `it`, never `test` (enforced by `eslint.config.js`). Every
  file has a top-level `describe` (enforced by `eslint.config.js`).
- A `describe` names the function or store under test (`"computePositions"`), or the behaviour in words with its
  issue (`"a tap on the sky (#59)"`). One level is the norm; nest only to group a large subject or for `describe.each`.
- An `it` title is a present-tense sentence about the behaviour ("keeps the focus visible while the moons are
  hidden"). It never starts with "should" (enforced by `eslint.config.js`). Several `expect`s that show one behaviour
  stay in one `it`.
- Cases over languages or scale presets iterate the exported list (`LOCALES`, `SCALE_PRESET_IDS`), never a copied one.
- An `expect` inside a loop passes the item as its message: `expect(shown, id).toBe(true)` (enforced by
  `eslint.config.js` for new tests; the tests of before the rule stay as they are, in the lint baseline). A loop
  around `it` needs none: the title names the item.
- Inputs that differ in one field come from one base object or builder with overrides (`{ ...calm, hunt: true }`).

### Required coverage

- Every module of `src/sim` has a sibling test (`index.ts` and `testing/` excepted).
- Logic in `src/store`, `src/i18n`, feature `.ts` helpers, `scripts/lib` and `worker/` is tested by its sibling or by a
  test of the same feature that imports it. Changed behaviour gets a case, with the input it must ignore or reject.
- A claim about the real sky is checked against `astronomy-engine` (`src/sim/testing/ephemeris.ts`) or a published
  value, with the tolerance written in the assertion (`toBeLessThan(2.5)`, `toBeCloseTo(18.6, 1)`).
- Changed data or words keep their contract test green; a new kind of field or rule extends it:
  - locales: `src/i18n/locales.test.ts`, `bodies.test.ts`, `spacecraft.test.ts`, `screenCorners.test.ts`
  - simple reading level: `src/i18n/simpleLevel.test.ts`; help: `src/features/help/help.test.ts`
  - tours: `src/data/tours.test.ts`; hunts: `src/features/solarSystem/hunt/hunts.test.ts`
  - sky events: `src/data/skyEvents.test.ts`; dictionary: `src/features/solarDictionary/stories.test.ts`
  - bodies and spacecraft: `src/data/bodies.test.ts`, `spacecraft.test.ts`, `spacecraftModels.test.ts`
- Not reported as untested: what a component renders, hook bodies, `index.ts` re-exports, `src/routeTree.gen.ts`, GLSL
  strings, and the entry scripts directly in `scripts/`. A pure function exported from a `.tsx` file is tested in
  `X.test.ts` (`scene/Markers.test.ts`, `rings/Rings.test.ts`).

### Not worth a test

- Rendering a component, snapshots (both enforced by `eslint.config.js`), or assertions about Mantine, three, zustand
  or router behaviour alone.
- Keep these, however short: shipped JSON matches its schema, a search schema drops invalid values, a store's defaults
  (`src/store/lighting.test.ts`), and a JavaScript twin of a shader's maths.

### Isolation

- A `src/sim` test passes the instant in: `J2000_JD + n` or `dateToJD(new Date("2026-09-25T12:00:00Z"))`. It never calls
  `Date.now()` or `new Date()` without an argument (enforced by `eslint.config.js`).
- Elsewhere the wall clock is read only when "now" is the subject, within a tolerance or pinned with
  `vi.useFakeTimers({ toFake: ["Date"], now })`. Delays use fake timers, never a real wait.
- A test that changes a store puts it back in `afterEach` or `beforeEach`, normally with
  `useXStore.setState(useXStore.getInitialState(), true)`.
- Fake timers and globals stubbed in a test or hook are undone in `afterEach` (`vi.useRealTimers()`,
  `vi.unstubAllGlobals()`).
- Use the real stores, data and simulation. `vi.mock` only replaces single exports and spreads `importOriginal`
  (enforced by `eslint.config.js`).
- No network: outside calls are handed in as arguments (`worker/feedback.test.ts` passes its own verifier and mailer).

### Placement and naming

- `x.ts` has `x.test.ts` beside it; a further topic is `x.<topic>.test.ts` (`director.flight.test.ts`). A contract over
  several modules is named after the feature or data file (`hunts.test.ts`). `.test.tsx` files are not collected.
- Helpers shared by tests of the simulation live in `src/sim/testing/`, which the app never imports
  (enforced by `eslint.config.js`).

### Commands

- One file: `pnpm exec vitest run <file>`. All: `pnpm test`.
- A failing test is never skipped, loosened or deleted to get green: fix the code, or the expectation if it is wrong.
  No `.only` and no `.skip` (enforced by `eslint.config.js`).

## Example

From `src/features/solarSystem/present/skyTap.test.ts` (shortened):

```ts
describe("a tap on the sky (#59)", () => {
	it("hides the controls on a touch screen, by finger or pen", () => {
		expect(skyTapHides(calm)).toBe(true)
		expect(skyTapHides({ ...calm, pointer: "pen" })).toBe(true)
	})
})
```
