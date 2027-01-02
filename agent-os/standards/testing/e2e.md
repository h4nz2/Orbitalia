# End-to-end tests (Playwright)

Governs `e2e/`: specs that drive the built app in Chromium with software WebGL, where one frame can take a second.

Explained in `docs/ARCHITECTURE.md`: "Stack", "Conventions", "HUD layout", "Size classes, finger sizes and screen edges", "Help page".

## Rules

### Structure

- A spec opens with a comment (above or below the imports): what the feature promises the viewer, and its issue number.
- Tests are flat `test(...)` calls. `test.describe` groups only a device or a kind of visit, is titled by it ("on a
  phone", "a first visit") and holds the matching `test.use(...)`.
- A title is a present-tense sentence about what the viewer sees or does, never "should" (enforced by
  `eslint.config.js`).
- One test walks a whole flow with several `expect`s, because every test loads a scene; do not split it by assertion.
- Find elements by role and accessible name, test id or `data-` attribute, not by CSS class (enforced by
  `eslint.config.js`).

### Required coverage

- A user-facing feature has a spec that walks its main flow through the real controls.
- A feature laid out differently on a phone has a test of that arrangement with touch, in its own spec or in the phone
  spec for that part (`phoneSheet`, `phoneTop`, `phonePanels`, `phoneFraming`, `studentsFirst`, `devices`).
- A new help entry needs no spec change for its link: `e2e/help.spec.ts` clicks every "try it" and `e2e/overlap.spec.ts`
  looks at every link's screen, both read from `src/data/help.json`.
- An overlap that is not in `e2e/overlap.allow.ts` fails (enforced by `e2e/overlap.spec.ts`). A fixed overlap leaves the
  allow-list in the same change; a new one is fixed, not listed.
- Controls on a touch screen are checked with `smallControls` (`e2e/support/touch.ts`): at least 44 px a side.
- Cases of a pure helper belong in its unit test; the spec shows that the result reaches the screen.

### Not worth a test

- That a Mantine control works by itself, or a comparison with a stored screenshot (`toHaveScreenshot`; enforced by
  `eslint.config.js`). Pixels are read only for what exists nowhere but on the canvas (rings, lighting, spacecraft
  models).
- `pnpm shots` (`e2e/shots/`) is a tool, not a test: its pictures are looked at, by a person or a reviewing agent, never
  compared with stored ones and never committed.

### Isolation

- Every test is a returning visitor (`storageState` in `playwright.config.ts`). A first visit clears it itself:
  `test.use({ storageState: { cookies: [], origins: [] } })`, or by removing the one key it is about.
- Open the state under test by its URL; add `t=<Julian date>` when the result depends on where the planets are.
- Phones set `viewport` and `hasTouch: true` with `test.use` or `browser.newContext`, usually 390x844 and 360x640.
- Read the scene through `window.__orbitalia` and `data-` attributes. Setup may call a store action; the camera is read,
  never written.
- Wait for a condition, not a time: `cameraAtRest`, `labelsAtRest`, `menuAtRest`, `nextFrames` (`e2e/support/scene.ts`),
  `pageInPlace` (`e2e/support/hud.ts`), `expect.poll` or a retrying `expect`. `waitForTimeout` is only for showing that
  nothing happens meanwhile, or for pacing a dispatched gesture, and its disable comment says which of the two
  (enforced by `eslint.config.js`).
- Nor for the network to fall silent: `networkidle` says nothing about the scene. Wait for what the test needs (enforced
  by `eslint.config.js`).
- Compare the boxes of several elements through `boxesAtOnce`, not separate `boundingBox()` calls: the page slides in.
- Heavy specs raise their limit with `test.slow()` or `test.describe.configure({ timeout })`, not with retries.
- No outside service: Turnstile and `/api/feedback` are stubbed with `page.route` (`e2e/support/feedback.ts`), and
  `test` and `expect` come from `./support/test`, which answers NASA's and ESA's image servers (enforced by
  `eslint.config.js`).
- `skipDrawing` (`e2e/support/noDrawing.ts`) is only for a spec that never looks at pixels.

### Placement and naming

- `e2e/<feature>.spec.ts`, in camelCase. Helpers used by several specs live in `e2e/support/`; reach controls behind an
  entry point through `openLayers`, `openScale`, `openTime`, `openTool` and `expandCard` (`e2e/support/hud.ts`).

### Commands

- `pnpm build` first (the server serves `dist/`), then `E2E_PORT=<free port> pnpm exec playwright test <spec>`.
- One run at a time on a machine, because more browsers slow each other past their timeouts: a second run prints that it
  waits, and starts when the first ends (enforced by `e2e/support/runLock.ts`, which every Playwright config calls).
- A run starts its own server and fails on a port that is taken, which may serve another checkout's build (enforced by
  `playwright.config.ts`). `E2E_NO_LOCK=1` turns both off: only for a person who knows what else runs.
- A failing test is never skipped, loosened or deleted to get green. No `.only`, `.skip` or `.fixme` (enforced by
  `eslint.config.js`).

## Example

From `e2e/quietHud.spec.ts` (shortened):

```ts
test.describe("on a phone", () => {
	test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

	test("the scene keeps the middle and panels come up from the bottom, one at a time", async ({
		page,
	}) => {
		await ready(page, "/solar_system?focus=earth&lang=en")
		expect(await unobstructed(page)).toBeGreaterThanOrEqual(0.75)
		await openLayers(page)
		await expect(page.getByTestId("body-card")).toBeHidden()
	})
})
```
