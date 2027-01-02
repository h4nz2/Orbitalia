# Orbitalia architecture (rebuild, September 2026)

A true-scale, interactive 3D model of the solar system (Sun, planets, moons, and since #23 dwarf planets, asteroids,
comets and the two belts) plus the visual dictionary, the walk, the comparison and the help page,
shipped as a client-only static site. This is the shared contract for humans and agents working on the rebuild: follow
it, and if it must change, change it in the same change set.

## Stack

- Vite + React 19 + TypeScript, pnpm, Node 22 (`.nvmrc`). The compiler runs with `strict`, `noImplicitOverride`,
  `noImplicitReturns` and `noFallthroughCasesInSwitch`.
- TanStack Router, file routes in `src/routes`. URLs stay `/solar_system`, `/solar_dictionary`, plus `/solar_walk` (#25), `/compare` (#24), `/help` (#43) and `/feedback`; `/` redirects to `/solar_system` with its search (#45, see "The way in and the way back"). Search params are
  zod-validated and invalid values fall back to defaults (`/solar_dictionary?entity=<0..8>&texture=<base|topo|specular|clouds>&section=<madeOf|weather|names>`).
- 3D: `three`, `@react-three/fiber` 9, `@react-three/drei` 10, `@react-three/postprocessing` 3.
- UI: Mantine 9 + CSS modules (no emotion, `createStyles` or `sx`), `@tabler/icons-react`. Animation: `gsap`. State: `zustand`.
  CSS modules get `$phone` and `$touch` (`@media $phone { … }`) from `postcss.config.js` (postcss-simple-vars, #58).
- Data: static JSON validated with zod at build time. No GraphQL, no database; the one endpoint is the feedback
  form's (`worker/`).
- Tests: Vitest (`*.test.ts` under `src/`, `scripts/`, `worker/` and `e2e/support/`); Playwright smoke tests (`e2e/`,
  against `vite preview`). Only one Playwright run at a time on a machine, whatever its checkout or port: the config
  takes a lock while it loads (`takeRunLock` in `e2e/support/runLock.ts`, a folder in the system's temp directory), the
  next run prints whom it waits for, and the lock of a run that was killed is taken over. A run starts its own server
  and fails when its port is taken. `E2E_NO_LOCK=1` switches the lock off and reuses a server on the port.
  `astronomy-engine` is the tests' reference ephemeris and, since #36, the observing astronomy of Sky tonight.
- Pictures of screens, for a person or `/review-all` to look at: `SHOTS_LIST=<shots.json> SHOTS_OUT=<folder> pnpm shots`
  (`e2e/shots/`, run by Playwright with a config of its own, under the same lock and on the same `E2E_PORT`) opens each
  address of the list in `dist/`, or in the built folder `SHOTS_DIST` names, waits until the screen has settled as
  `e2e/overlap.spec.ts` does, and saves it as `<id>.<device>.png`. A shot is
  `{ id, url, device: "laptop" | "phone", lang, reading?, then? }`: 1366×768 with a mouse or 360×640 with touch, and
  `then` is one thing to open first (`openPanel layers`, `openTool sky`, `expandCard`; all of them in `ACTIONS`,
  `e2e/shots/list.ts`). `manifest.json` beside the pictures says for each shot which address it opened, whether it
  succeeded or why not, and what errors the console showed. A shot that fails does not stop the others: the run exits
  with 0 once every shot was attempted.
- ESLint 10 flat config: typescript-eslint's `strictTypeChecked` and `stylisticTypeChecked`, react-hooks, the rules
  `eslint.config.js` adds and the project's own (`scripts/lint/projectRules.js`, see "Conventions"); Prettier (tabs, no
  semicolons). One rule set in two tiers, and every rule is an error:
  - `pnpm lint` is the whole truth: every rule, with type information, over the whole repository, without a cache. It
    takes one minute on an idle machine, three on a busy one, and close to 6 GB (three threads), so it runs before a
    pull request, not at every commit.
  - `pnpm lint:fast` is what the hook runs: `eslint.config.fast.js`, which is `eslint.config.js` without the rules that
    need type information, with a cache per file (`node_modules/.cache/`). So it holds only rules that look at one file
    at a time. A rule is added to `eslint.config.js`, never to the fast file.
  - The plugins, each with its recommended rules as errors and the exceptions `eslint.config.js` names:
    `eslint-plugin-playwright` on `e2e/`, `@vitest/eslint-plugin` on the unit tests (`**/*.test.ts`, those under
    `e2e/support/` too), `@eslint-react/eslint-plugin` and `eslint-plugin-jsx-a11y-x` (accessibility; the fork of
    `eslint-plugin-jsx-a11y` that accepts ESLint 10) on `src/`, and `@eslint-community/eslint-plugin-eslint-comments`
    everywhere. None of their rules in use needs type information, so the hook runs them all.
- Hosting: static `dist/` on Cloudflare Workers at https://orbitalia.app (`wrangler.jsonc`: SPA fallback for deep
  links, custom domain route). The only server code is `worker/index.ts`, which runs for `/api/*` alone (the feedback
  form, see "Feedback"); every other request is a static asset. Deploy by hand: `pnpm build && npx wrangler deploy`
  (`wrangler` is a pinned devDependency). `VITE_BASE` sets Vite `base` for serving from a sub path.
- No CI: the husky pre-commit hook runs `pnpm format:check && pnpm lint:fast && pnpm typecheck`. It does not see the
  typed lint rules: run `pnpm lint` yourself before a pull request, and `pnpm test`, `pnpm check:data` and
  `pnpm test:e2e` before deploying.
- Known noise: fiber 9.8 logs a `THREE.Clock` deprecation once per `<Canvas>` mount. Do not pin `three` down for it.

## Directory layout

```
data/ourDB.json              raw source (le-systeme-solaire.net export + curated fields); only solarDictionary.ts imports it
data/rings/<planet>.json     ring systems the source lacks or gets wrong (Jupiter, Saturn, Uranus, Neptune), with their sources
                             (small bodies' JPL elements and the belts' zones are curated in ourDB.json itself, #23)
data/moon-surfaces.json      every moon's surface: real maps (source, credit, licence, processing) and painted recipes (#37)
data/moon-surfaces.built.json  generated by gen:surfaces: each surface's mean colour and file size
data/planet-textures.json    every other texture (Sun, planets, small-body stand-ins): source, credit, licence, processing
data/photos.json             every real photograph (#77): address at NASA or ESA, credit, licence, when and by what; who has none and why.
                             pnpm build:data -> src/data/photos.json; pnpm check:photos (scripts/check-photos.ts) asks the servers
scripts/build-bodies.ts      data/ -> src/data/bodies.json (pnpm build:data); the pure, tested mapping lives in scripts/lib/
scripts/gen-ring-textures.ts data/rings -> public/assets/textures/<planet>/rings/ (pnpm gen:rings)
data/spacecraft.json         curated spacecraft catalogue (#35); scripts/build-spacecraft.ts + JPL Horizons -> src/data/spacecraft*.json (pnpm build:spacecraft)
data/spacecraft-models.json  NASA's 3D models of the craft (#72): source, credit, licence, normalisation, size; scripts/gen-spacecraft-models.ts
                             -> public/assets/models/spacecraft/<model>.glb (pnpm gen:models); pnpm build:data -> src/data/spacecraftModels.json,
                             read by src/data/spacecraftModels.ts
scripts/gen-moon-surfaces.ts data/moon-surfaces.json -> public/assets/textures/<planet>/satellites/<id>.jpg (pnpm gen:surfaces)
scripts/gen-planet-textures.ts  data/planet-textures.json -> public/assets/textures/<body>/*.jpg (run by pnpm gen:surfaces)
scripts/lint/                projectRules.js: the project's own lint rules, and projectRules.test.ts, which shows that each fires;
                             suppressions.test.ts guards the baseline, eslint-suppressions.json
src/routes/                  file routes; src/routeTree.gen.ts is generated and committed
e2e/                         the Playwright specs, one per feature; support/ holds what several share
e2e/shots/                   pnpm shots: takes pictures of screens to look at (see "Stack"); no tests
worker/                      the Cloudflare Worker for /api/* (feedback.ts: POST /api/feedback, tested in feedback.test.ts)
.github/ISSUE_TEMPLATE/      the GitHub issue forms (bug, idea) and the chooser's links (Discussions, the app's form)
src/providers/               Mantine theme (touch.css: finger sizes, fit.css: dropdowns that fit, #58), I18nProvider, GSAP transition context, Layout
src/utils/sizeClasses.*      the phone and touch size classes (#58), read by CSS (postcss.config.js) and code (hooks/useSizeClass.ts)
src/i18n/                    languages and reading levels (see i18n); body content in bodies.ts ("@/i18n/bodies")
src/locales/                 translation resources: config.json, <locale>/ui.json, <locale>/bodies.json, <locale>/photos.json, …
src/data/                    bodies.json, belts.json (#23), credits.json (image sources + licences, #37 and planet textures; 3D models, #72), spacecraftModels.json (#72),
                             photos.json (loaded on first use) + photos.ts (lookups) + photosSchema.ts (#77), schema.ts (zod), index.ts (lookups), solarDictionary.ts (dictionary adapter),
                             tours.ts + tours/*.json (guided tours, #28)
src/sim/                     pure simulation, no React or three objects (import from "@/sim"); testing/ is test-only
src/data/skyEvents.json      the sky events (#41): real instants and the check that each happens in the simulation
src/data/worlds.json         the dictionary's stories (#53): layers, air, temperatures, nicknames, names, discovery, each with its source
src/store/                   sim.ts, navigation.ts, flight.ts, scale.ts, lighting.ts, spin.ts, trails.ts, light.ts, hunt.ts,
                             hud.ts (the quiet HUD, #42), freeArea.ts (the part of the screen the scene is seen in, #61), presentation.ts, postcard.ts, sound.ts, birthday.ts, skyTonight.ts, tour.ts, photos.ts (the photograph on the card, #78), simSearch.ts (URL schema),
                             urlSync.ts, viewHistory.ts (Back, #46)
src/features/                solarDictionary/, solarSystem/ (index.tsx, back/ (#46), scene/, bodies/, camera/, dock/, frame/, hunt/, intro/, labels/, lighting/, light/, photos/ (the card's photographs, #78), postcard/, present/, rings/, sheet/ (#60, #62),
                             smallBodies/ (#23), sound/, tours/, ui/, birthday/, skyTonight/, walk/ (the walk's ways in, #48)),
                             solarWalk/ (the basketball solar system, #25), compare/ (side by side, #24), help/ (the help page, #43),
                             feedback/ (the feedback page, its schema shared with the Worker, the error page)
src/primitives/hint/         hover hints for every control (#39, see Hints)
src/primitives/photo/        <PhotoImage>, the one place that requests a photograph (#77, see Photographs)
src/GSAPAnimation/ hooks/ primitives/ utils/   shared bits (hooks/useBackToSolarSystem.ts: every page's way back, #45)
public/assets/textures/      pruned; unreferenced tiered variants are kept for later phases
public/assets/sounds/        the real space recordings (#32) and their CREDITS.md (sources, licences)
public/assets/models/        spacecraft/<model>.glb: the craft's 3D models, generated by pnpm gen:models (#72)
agent-os/standards/          the checkable rules of this document, one short file per topic, listed in index.yml
agent-os/standards-violations/  what the review's fix phases corrected, per branch; /improve-standards consumes it
agent-os/reviews/            /review-all's reports, one per branch (git-ignored)
.claude/skills/              the project's Claude Code skills: review-all, review-and-fix-standards, review-and-fix-tests,
                             improve-standards (see "Standards and the review before landing")
```

## Conventions

- Path alias `@/*` -> `src/*`. Public assets are URL strings built with `assetUrl()` (`src/utils/assetUrl.ts`), never
  imported, so `VITE_BASE` sub paths work.
- Function components, `export default` at the bottom, props types exported next to the component.
- CSS modules or Mantine style props; dark scheme, primary `orange.7`. No SSR leftovers (`next/*`, `ssr: false`, mount gates).
- Per-frame motion never goes through React state: `useFrame` and mutate refs.
- Every user-facing string goes through i18n (`useI18n().t`, see i18n) with an entry in every shipped locale; numbers,
  units and dates through its formatters, body names through `bodyName`/`useBodyName`, never `body.name`.
- **The HUD stays quiet (#42, see "HUD layout").** A new feature puts its control behind an existing entry point
  (Tours, Layers, Scale, Tools, the time popover, the Present menu, a body's card), never as a new permanent panel on
  the scene. A tool that needs a panel registers in the Tools menu (`dock/ToolsMenu.tsx` `TOOLS`; on a phone held
  upright the same entry is a tile, placed by `PHONE_ORDER`, #62) and renders into the dock, one panel at a time
  (`dock/exclusive.ts`). Its help entry says where it lives. A move with no button of its own (#62: dragging the
  sheet, a tap on the sky, a swipe of the card) is shown once in the phone's gesture hint and named in its help entry.
- **Phones and fingers (#58, see "Size classes, finger sizes and screen edges").** The arrangement follows the
  screen's size: `@media $phone` (narrower than 600 px or lower than 480 px) and `@media $touch` (the primary
  pointer is a finger), defined once in `src/utils/sizeClasses.json`; code uses `usePhone`/`useTouch`. Under `$touch`
  every control is at least 44×44 px. A new control says where it lives on a phone (behind the same entry points;
  the teacher's corner is More there, #59; nothing new permanently on screen), and help texts name the control, never
  a screen corner.
- Every toggle, and every choice that changes the scene and is not self-explanatory, has a hint: wrap it in
  `<Hint text={t("…hint.x")}>` (see Hints). No `title=` attributes and no Mantine `Tooltip` for this.
- **The standards that a selector or an import ban can hold are lint rules** (`scripts/lint/projectRules.js`): who may
  write the camera, the clock or the URL, what `src/sim` may import, no literal text in JSX, … Each message says what to
  do instead and names its standard, and `scripts/lint/projectRules.test.ts` has a sample that every selector must report
  and one that must pass. Every `no-restricted-…` entry goes there, because a second block in `eslint.config.js` would
  replace the first for the files they share. A rule that comes in with reports in the baseline is reported under a
  name of its own (`ownName`, as `orbitalia/<name>`), because the baseline counts a file's reports by rule.
- **A lint report is fixed, not silenced.** Only where the code is right and the rule is wrong for that line is the line
  exempt, and it says why: `// eslint-disable-next-line <rule> -- <reason>`. Never a comment for a whole file, never one
  without a reason (the lint checks both), never `@ts-expect-error`. An exception a standard itself makes (a folder, a
  file) goes into the rule's `except` in `scripts/lint/projectRules.js`, or its block in `eslint.config.js`.
- **The lint baseline only shrinks.** `eslint-suppressions.json` holds the reports that were there when
  `strict-boolean-expressions`, `no-nested-ternary` and, in `e2e/`, `playwright/no-networkidle`,
  `playwright/no-force-option` and `playwright/no-wait-for-timeout` came in, and the `title=`, the `Tooltip`s and the
  missing `reason`s that wait for words in five locales; new code has none. It also holds the 502 `expect`s inside a
  loop without the item as their message (`orbitalia/loop-expect-names-item`) in the tests that were there before that
  rule: they stay as they are, and a new one is an error (ESLint then lists the old ones of that file with it).
  After fixing one, run `pnpm lint --prune-suppressions` and lower the number in `scripts/lint/suppressions.test.ts`,
  which guards the file.
  A `waitForTimeout` that shows that nothing happens, or that paces a gesture, is not in the baseline: it is exempt on
  its line, with a reason that says which of the two it is.
- Nobody commits; the orchestrator commits at the end of each phase. The one exception is `/review-all`, which commits
  its own phases on the issue branch it reviews (see "Standards and the review before landing").
- Done means `pnpm typecheck && pnpm lint && pnpm test && pnpm build` pass (plus `pnpm test:e2e` when the UI changed).

## Standards and the review before landing (`agent-os/`, `.claude/skills/`)

This document explains; `agent-os/standards/` holds what can be checked on a changed line: one short file per topic
(its rules, one example, the sections here that explain them), listed in `agent-os/standards/index.yml`. A rule that
changes here changes in its standard in the same change set, and the reverse. A rule that a test or a lint rule already
guards says so (`enforced by …`).

Four Claude Code skills in `.claude/skills/` work from the standards:

- `/review-all [--worktree <path>] [--review-only]` reviews an issue branch before it lands. It fixes coding standards
  (`/review-and-fix-standards`) and tests (`/review-and-fix-tests`), one commit each; reviews the branch against its
  GitHub issue in up to six lanes (correctness, ux, screen, content, architecture, simplicity), with an independent
  verifier for every finding; applies the fixes, at any severity, and reviews those again, three reviews at most; and
  writes its report to `agent-os/reviews/<branch>.md`, which git ignores. It pushes nothing and touches no issue.
- `orchestrate`, the owner's own skill for implementing several issues at once, runs this review for the issues it
  reviews: a fresh agent per issue, at most two at a time. Each run keeps its state in a folder named after its branch,
  and their browser runs take turns (see "Stack"). What the orchestrator ruled about an issue stands under `Decided:`
  in the body of the commit before the review, and counts as a correction of the issue.
- It decides instead of asking. Where a fix or a finding leaves a choice, a decider settles it from the issue, the
  standards, this document, the branch's own record, the codebase's habit and the spirit of the issue, and the report
  lists each decision with its reason and the alternative set aside (`S<n>`), to be overruled by naming it. Only what
  nothing settles is asked, once, at the end (`D<n>`). A confirmed critical or high finding is fixed or blocks the
  landing: no decision waves it through.
- Its commits (`style: fix coding-standards violations`, `test: align tests with testing standards`,
  `chore: fold standards-violations ledgers for <branch>`, `fix: apply review findings`) are made on the issue branch,
  pass the pre-commit hook, and are squashed when the branch lands. Work it finds uncommitted there is committed first,
  as `wip: uncommitted work before review`.
- What the fix phases corrected is logged per branch in `agent-os/standards-violations/`, with the reason the rule was
  missed (`slip`, `ambiguous`, `gap`, `contradicts`). `/improve-standards` turns those logs into clearer standards and
  deletes them.
- It reads code, texts and data, runs the unit suite and the touched e2e specs, and looks at the screen: for a change
  that can alter what is shown, the screen lane has `pnpm shots` (see "Stack") picture at most eight states of the
  branch's build and of its merge base's, on a laptop and on a phone, and a reviewer compares before and after. The
  pictures lie beside the report, in `agent-os/reviews/<branch>/screens/`. It does not click through flows, so
  `pnpm test:e2e` stays the check of a flow. It has no security lane: after a change to `worker/` or the dependencies,
  run `/security-review`. Once it has applied fixes, it runs the unit suite again on the final tree.

The skill's maintainer notes, with its limits and what a run costs: `.claude/skills/review-all/README.md`.

## Data model (`src/data/schema.ts`)

```ts
type BodyKind =
	"star" | "planet" | "dwarfPlanet" | "moon" | "asteroid" | "comet" // #23 added the small kinds

interface Orbit {
	semiMajorAxisKm: number
	eccentricity: number
	inclinationDeg: number // to the ecliptic
	longAscNodeDeg: number
	argPeriapsisDeg: number
	meanAnomalyDeg: number // at epochJD
	periodDays: number // sidereal
	epochJD: number // 2451545.0 (J2000)
	phaseSynthetic?: boolean // node/periapsis/anomaly spread deterministically from hash(id)
	precession?: { nodeDegPerDay: number; argPeriapsisDegPerDay: number } // secular turning (the Moon only)
}

interface Body {
	id: string // unique slug: "sun", "earth", "io", "s2003j24"
	name: string
	kind: BodyKind
	parentId: string | null // null only for the Sun
	radiusKm: number
	radiusEstimated?: boolean
	massKg: number | null
	orbit: Orbit | null // null only for the Sun
	rotation: {
		periodHours: number | null // sidereal; negative = retrograde (the only retrograde encoding)
		axialTiltDeg: number // to the IAU north pole, 0..90
		poleRaDeg?: number // IAU 2015 pole + W0 at J2000 (Sun, planets, Moon)
		poleDecDeg?: number
		primeMeridianDeg?: number
		synchronous?: true // tidally locked: the prime meridian faces the parent
	}
	textures: {
		base: string
		topo?: string
		specular?: string
		clouds?: string
		night?: string
	}
	appearance?: { tint?: string; veiled?: true; color?: string } // #17 tint/veil (no moon uses them since #37); color = the map's mean colour (#37)
	surface?: { kind: "map" | "painted" | "haze"; source: string; filled?: true } // moons only (#37, see Moon surfaces)
	rings: {
		innerRadiusKm: number
		outerRadiusKm: number
		textures: { alpha: string; color: string }
	} | null
	tail?: {
		// a comet's activity and tails (#23, #55), a presentation hint like rings; sources in data/ourDB.json
		onsetKm: number // wakes up inside this distance from the Sun
		fullKm: number // fully active inside this one
		ionLengthKm: number // longest gas tail observed (0: none, as 67P)
		dustLengthKm: number // longest dust tail observed (0: none, as Encke)
		lagDays?: number // more active after perihelion: answers to where it was this many days earlier
	}
	info: Record<string, unknown> // dictionary fields passed through; a source 0 ("unknown") is dropped
	featured?: true // a moon with a story, shown by default (data/featured-moons.json; see Moons)
}

interface Belt {
	// src/data/belts.json (#23): not bodies, a field of dots
	id: string // "asteroidbelt", "kuiperbelt"
	name: string
	parentId: string // "sun"
	dots: number // how many are drawn
	color: string
	members: { count: number; minDiameterKm: number } // the real population the dots stand for
	meanSeparationKm: number // typical distance between neighbouring members
	extentKm: [number, number] // a body with its semi-major axis in here is "in the belt" (HUD)
	zones: {
		share: number
		semiMajorAxisKm: [number, number]
		eccentricity: [number, number]
		inclinationSigmaDeg: number
		perihelionMinKm?: number
	}[]
}
```

`bodies.json` holds physics and presentation hints only, as an array in topological order (parents first): the Sun, the
8 planets, their moons, then (#23, appended so existing indices stay put) the dwarf planets, asteroids and comets by
semi-major axis and the dwarf planets' moons. Editorial content
lives in the i18n resources (#11), keyed by body `id`, so a new body is added by data alone and its story as content.

`src/data/bodies.json` and `src/data/belts.json` are committed, deterministic build artifacts. `pnpm check:data`
(rebuild + `git diff --exit-code`) shows whether they are stale, so rebuild after changing `data/`, `scripts/` or the
textures.

Build rules (`scripts/lib/`):

- Moons are merged from the source's `moons` (API export) and `satellites` (curated) arrays by normalized English name;
  `ISS` is skipped; curated-only moons are built from their curated fields; a missing period is derived from Kepler's
  third law (`info.periodDerived`). Every moon's texture, `surface` and `appearance.color` come from
  `data/moon-surfaces.json` (see Moon surfaces); a moon without one, or a missing image, stops the build.
- Moon phases are all 0 in the source, so they are spread from `hash(id)` and flagged `phaseSynthetic`. Only the Moon,
  the Galileans and Phoebe (JPL mean elements, #17) have real (curated) phases.
- Retrograde spin is normalized to one encoding: tilt to the IAU pole (`180 - obliquity`) plus a negative period.
- IAU poles and prime meridians (WGCCRE 2015 at J2000) for the Sun, planets and Moon come from `scripts/lib/iau.ts`,
  with Mars's and Neptune's periodic terms evaluated at J2000 (the constant terms alone put Mars's pole 1.5 deg off).
  Their periods come from the IAU rate W1, not the source's rounded ones (Earth 23.9345 h drifts 4 deg by 2026).
- Tidal locking (`synchronousRotation`): a moon whose period matches its orbit is `synchronous`; a regular moon
  (inside the Laplace radius) without a period is assumed locked with its orbital period (`info.rotationAssumed`).
  Irregular moons without a period and Hyperion (`rotationChaotic` in the source: it tumbles) keep `null`: no spin.
- Moon inclinations refer to the Laplace plane: inside the planet's Laplace radius they are rotated from the planet's
  equator into the ecliptic (`frames.ts`), so regular moons and rings are coplanar; outside it they are kept as ecliptic.
- Featured moons (#17): `data/featured-moons.json` (planet id -> moon id -> the story in one line) flags moons
  `featured`; an unknown id or a wrong planet stops the build. A curated `tint` / `veiled` on a moon's source record
  becomes its `appearance`.
- Rings: all four from `data/rings/` (`EXTERNAL_RING_PLANETS`; the source's Jupiter ring was an opaque Saturn-like
  texture, replaced by the halo, main and Amalthea gossamer rings; Saturn's strips of unknown origin are replaced by
  its measured profile: C, B, A and F rings with the Maxwell, Huygens, Encke and Keeler gaps, opacity
  `1 - exp(-optical depth)`, sources in the file's `sources`). Strips run
  u = 0 (inner) to u = 1 (outer), gray level = face-on opacity. Every ring lies within 3 planet radii (the moon curve's
  knee, so rings stay true to their planet in every preset; Jupiter's Thebe gossamer ring, out to 3.2, is left out;
  Poster's knee is 2.65, just outside Jupiter's 2.59-radius ring, and hides the ring moons, see Scale).
  A missing ring texture fails the build.
- Small bodies (#23): `dwarfPlanets` (Ceres was moved there from `asteroids`), `asteroids` and `comets` are emitted
  with their kind, but only with real elements (`hasRealElements`: a semi-major axis, a period and a phase not all 0);
  the rest of the source (most asteroids, Shoemaker-Levy 9, Hyakutake) is skipped and counted, never placed at a
  made-up phase. The emitted ones carry osculating J2000-ecliptic elements from the JPL Small-Body Database with their
  own `epochJD` (Halley: epoch moved to its 1986-02-09 perihelion, period the mean to the 2061-07-28 return; Pluto's
  moons from JPL Horizons). Small bodies without a map get a stand-in texture (`SMALL_BODY_TEXTURES`: neutral rock,
  darker for comet nuclei; the source's Pluto map on Eris, Haumea and Makemake was dropped). Pluto's IAU pole is the
  north-side one with a negative rate (the report gives the positive pole) and its map was turned to match
  (`public/assets/textures/pluto/pluto.jpg`). A comet's curated `tail` (#55: `onsetAu`,
  `fullAu`, `ionLengthKm`, `dustLengthKm`, optional `lagDays`, each with a link or citation in `tail.sources`) becomes
  `tail` in km (`tailOf`); a missing value, `fullAu >= onsetAu`, no tail at all or a value without its source stops
  the build. The belts come from the
  curated `asteroidBelt` / `kuiperBelt` records (zones in AU, converted to km; shares must sum to 1).
- Corrections to the source (typos, planet J2000 elements from JPL/Standish, the Moon and Galileans' elements, the
  Moon's precession rates from Meeus ch. 47 and its true sidereal month 27.321661 d, Hyperion's eccentricity 0.105 from JPL
  SAT441) are made in `data/ourDB.json` itself. Sanity checks (Kepler period, density) warn on stderr.

## Simulation (`src/sim`, pure and unit-tested)

- Time is a Julian Date (`simTimeJD`, `J2000 = 2451545.0`). The clock (`clock.ts`, #9) is an immutable `SimTimeline`
  `{ anchorJD, anchorMs, rate, glide }` evaluated as `anchorJD + (realMs - anchorMs) * rate / MS_PER_DAY`: nothing
  accumulates per frame, so time is frame-rate independent and does not drift. Rate is simulated seconds per real
  second (negative runs backwards). `retimeTimeline` re-anchors on a rate change, `jumpTimeline` jumps,
  `glideTimeline` eases to a target (up to 2.5 s, log of the distance). `skipFrameGap` counts at most 250 ms of a frame
  gap (hidden tab, sleep) except at rate 1, so a clock showing the present keeps showing it.
- "Now" (`live.ts`, #69): `isLive(clock, now)` is the one definition of a clock showing the present: not paused,
  `timeWarp` exactly 1, within `LIVE_TOLERANCE_DAYS` (2 minutes) of the wall clock handed in. The URL sync leaves `t`
  out while it holds, the comparison opens at the present, and a tour that returns on exit goes back to "now".
  `performance.now()` stands still while a laptop sleeps, so a live clock would wake up a night behind (no longer
  live, and the address would take a `t`): `resumeLive` puts a clock that was live at the previous frame back on the
  wall clock after a gap of more than `LIVE_RESUME_GAP_MS` (2 s) on the wall clock, an instant jump with no step and
  no change of speed or pause. The store's `tick(realMs, wallMs)` applies it (SimClock passes `Date.now()`); the
  first frame after the page comes back into view is such a gap, so no `visibilitychange` listener is needed. A
  clock that was not live (paused, fast, a chosen moment) is left alone.
- Units: 1 scene unit = 1000 km (`toUnits`, `toKm` in `units.ts`); nothing else hard-codes the scale.
- Frame: three.js is Y-up; ecliptic (xe, ye, ze) maps to scene (xe, ze, -ye), so the ecliptic is the XZ plane (`kepler.ts`).
- `propagate(orbit, jd, out)` gives the parent-centric position in km (Newton iteration, e up to 0.99), including
  Kepler's second law. `computePositions(bodies, jd, out)` fills world positions in topological order, in doubles.
- Precession (#22): an orbit with `precession` turns linearly (node and argument of periapsis), its mean anomaly slower
  by their sum, so `periodDays` stays the sidereal period of the mean longitude. `orbitAt(orbit, jd)` is the fixed
  ellipse the body is on at `jd`; `propagate` uses it and orbit lines resample from it every 0.05 deg of turn. Only the
  Moon has it (node 18.6 yr, perigee 8.85 yr): without it the Moon drifts 16 deg off by 2045 and eclipses land on the
  wrong dates; with it, real eclipses happen within about three hours of the real ones.
- Rotation (`rotation.ts`): `spinAxis` (IAU pole, else the orbit normal tilted by `axialTiltDeg`), `equatorNode` (zero
  of the prime meridian), `rotationAngle(rotation, jd)` (unwrapped, sign from the period) and `synchronousAngle` (the
  angle that turns the prime meridian toward a direction). Spin speed is `spin.ts`; see Rotation below.
- Per-frame callers build the index once (`buildIndex`) and pass reused `out` arrays: the frame loop allocates nothing.
- Accuracy: planets within 0.2 deg / 0.15 % of astronomy-engine over J2000 +- 2000 d (`positions.test.ts`); the Moon
  within 2.5 deg over 2000-2045 (`precession.test.ts`; evection and variation are not modelled) and the Galileans within
  a few degrees; everything else has fictitious phases.

## Scale (`src/sim/scale.ts`, `src/store/scale.ts`; #8)

The simulation and every fact shown as text use true kilometres. Only what is drawn goes through the scale engine,
which applies independent, named lies ("display space"):

```ts
interface SizeCurve {
	exponent: number
} // drawn radius = rootRadius * (radius / rootRadius) ** exponent
interface DistanceCurve {
	knee: number
	exponent: number
	gain: number
	anchors?: [trueRadii, drawnRadii][] // #54: drawn distances pinned one by one
	anchorWeight?: number // 0..1, default 1 with anchors
} // parent radii -> drawn parent radii
interface ScaleSettings {
	bodySize: SizeCurve
	moonSize?: SizeCurve // #54: moons against their parent; absent = bodySize
	orbitDistance: DistanceCurve
	moonDistance: DistanceCurve
	overviewFit?: number // #54: 0 (absent) the shared overview fit, 1 the tight one; a framing hint, not a lie
}
```

- **Presets are named data on top of true scale**: frozen `ScaleSettings` in `SCALE_PRESETS`, listed in
  `SCALE_PRESET_IDS` (iterate it; every preset-wide test does). A new preset is a new entry, never a code path.
- The Sun always keeps its true size. `orbitDistance` places the root's children, `moonDistance` everything deeper
  (`childDistanceCurve` decides by depth, never by kind). `moonSize` sizes those deeper bodies against their parent
  (`displayMoonRadiusKm`: parent's drawn radius x `(r / rParent) ** exponent`); absent, they follow `bodySize`, and
  equal exponents are computed the root's way, so every preset but Poster draws exactly what it drew before #54.
- A distance curve is the identity up to `knee`, then `knee * (1 + gain * ((x / knee) ** exponent - 1))`: monotone and
  never below `min(x, knee)`, so nothing is drawn inside its parent.
- **Anchored curves** (#54): with `anchors`, beyond the knee the curve is a monotone cubic (Fritsch-Carlson slopes) in
  the log of the true distance through `(knee, knee)` and every anchor, and past the last anchor a straight line in
  the log at the last slope (dwarf planets, comets and spacecraft keep their order). No power law can space a poster:
  Venus and Earth are only 1.35x apart, Mars and Jupiter 3.4x, so a log-like curve leaves Venus and Earth touching
  long before Earth is big enough to see from the overview. `anchorWeight` w blends `power ** (1 - w) * anchored ** w`
  (geometric, so monotone); `interpolateScale` moves w, which is how a switch to or from Poster animates.
  `unmapDistance` inverts it by bisection in the log; `anchorSpline` (the nodes and slopes) feeds the belt shader.
- The one rule: display position = parent's display position + the true parent -> child direction, rescaled to
  `parentDrawnRadius * curve(trueDistance / parentTrueRadius)` (`displayOffset`, `computeDisplayPositions`). Directions
  are true in every preset; anything measured between non-parent/child bodies must use true positions.
- Derived visuals have no factors of their own: meshes, orbit lines, markers, camera framing and body-attached lengths
  (`displayBodyLengthKm`) all derive from the drawn radius and `displayOffset`. Non-body objects near an anchor body map
  through the same `displayOffset`.

| preset              | bodySize | orbitDistance (knee, exp, gain) | moonDistance (knee, exp, gain) | reads as                                                  |
| ------------------- | -------- | ------------------------------- | ------------------------------ | --------------------------------------------------------- |
| `trueScale`         | 1        | 1, 1, 1                         | 3, 1, 1                        | real sizes and distances; planets are specks              |
| `textbook`          | 1        | 1, 0.53, 0.12                   | 3, 0.2, 1                      | sizes true to each other, distances squeezed hard         |
| `bigPlanets`        | 0.5      | 1, 1, 1                         | 3, 0.2, 2                      | enlarged bodies at real distances: still lost in space    |
| `everythingVisible` | 0.5      | 1, 0.52, 1                      | 3, 0.2, 2                      | **the default**: small bodies enlarged, orbits pulled in  |
| `poster` (#54)      | 0.28     | 1, anchored (see below)         | 2.65, 0.05, 1.76               | the classroom poster: every planet a disc in the overview |

`scale.test.ts` guards the non-true presets (orbit order kept, moon systems separated, rings and ring moons true to
proportion); `poster.test.ts` (sim and camera) guards Poster. `interpolateScale` blends presets for animated changes;
also `presetOf`, `sameScale`, `isValidScale`, `sizeExaggeration`, `distanceFactor`. `scene/ScaleSync.tsx` pushes the
store into the SimFrame and sets `data-scale-preset` on the canvas (`custom` mid-switch). On a scale change the camera
keeps the framed body's on-screen size (in the overview: the whole drawn planetary system, so a switch to or from
Poster glides the camera between the two overview fits).

**Poster** (#54), the most distorted preset: every planet a recognisable disc in the whole-system view, in true order of
size and distance. `moonSize` 1 (moons true to their planet's drawn size), `overviewFit` 1, the planets on anchors at
their semi-major axes (in solar radii: Mercury 1.54, Venus 2.43, Earth 3.56, Mars 4.94, Jupiter 7.06, Saturn 9.43,
Uranus 11.82, Neptune 13.69; the power law under them is Everything visible's, so a switch between the two only moves
the planets in). What it guarantees (tested, at the default overview on 1366x768, each planet wherever it is on its
orbit): Earth at least 12 px across (12.2-13.9; 11.4 at 1280x720, 17 at 1080p), Jupiter 22-29 px and Saturn 20-29 px
the biggest, Saturn's rings more than twice Jupiter across, the Sun 48 px and inside Mercury's orbit, every planet a
drawn Earth radius clear of the Sun and of its neighbours' paths, every disc on screen. Its texts state sizes 5 to 60x
too big and distances 50 to 500x too close (Earth 29x and 60x), checked against `bodyDistortion`.

- **Its moon rule differs**, for a reason: the shared rule (every moon system, long tail included, within half the gap
  to the neighbouring orbits) cannot hold with a 12 px Earth. A 12 px Earth is 2.2 % of the drawn system's radius;
  moon systems start at the moon curve's knee (about 3 planet radii, where rings and ring moons stay true), so half
  gaps would need about 7 planet radii per giant on each side, and the planets would no longer fit (the best Earth
  under the shared rule, with any curve and the shared framing, is about 6 px). So in Poster the **featured** moons stay clear of the
  neighbouring planets' orbits with 5 % to spare (the full gap: only the focus family's moon orbits are drawn), major
  moons stay apart as everywhere, featured moons stay outside the rings, and the **long tail is hidden**
  (`HIDES_LONG_TAIL`; see Moons). Ring moons, part of the long tail, are not in their ring gaps there (the knee is
  below them), which no one sees.
- **Its overview is framed tight** (`overviewFit` 1, `camera/framing.ts` `tightFitDistance`): the drawn orbits seen
  from the home elevation, their near edge at 85 % of the half-height (the time bar's room), their sides at 90 % of
  the half-width, instead of the shared sphere x 1.3. Tilting the camera steeper than 45 deg brings the near edge
  closer to the bottom; the other presets' overview is unchanged (only the drawn disc of the farthest planet is now
  part of every preset's overview radius, a fraction of a pixel outside Poster). On an upright screen every preset
  takes this tight fit, from the steeper upright home elevation, into the band a phone's HUD leaves free (#61, see
  "Framing what is free").

### Scale presets, the experience (#21)

- **The grid** (`src/sim/scaleLies.ts`): sizes and distances are separate lies. Every preset is one cell of
  sizes `true | enlarged` x distances `true | squeezed` (`SCALE_LIES`, `presetForLies`): `trueScale` (true/true),
  `textbook` (true/squeezed), `bigPlanets` (enlarged/true), `everythingVisible` (enlarged/squeezed). The squeeze is
  tuned to the sizes, so the grid names presets rather than mixing factors. `bodyDistortion` gives drawn over
  true size and distance from the parent, in kilometres: the numbers the honesty statement shows. **Poster** (#54)
  sits beside the grid: it tells Everything visible's lies (enlarged/squeezed), harder, but is not their cell
  (`isGridPreset` false, `presetForLies` never returns it).
- **The store** (`useScaleStore`): `scale`, `presetId` (null mid-switch or for a console mix), `targetId` (the
  preset the user chose, from the click on), `transition`. `switchTo(id, nowMs, durationMs = SCALE_TRANSITION_MS)`
  animates from whatever is on screen (a switch can turn around mid-way), `setPreset` jumps (links, reduced
  motion), `stepTransition(nowMs)` eases (`easeInOutSine`, 2.5 s) and lands on the preset's frozen object.
  `scene/ScaleTransition.tsx` steps it in `useFrame` at priority -2, before SimClock and the camera director.
- **The panel** (`ui/ScalePanel.tsx`, in the dock behind the Scale entry point since #42, which names the preset on screen): the four named presets
  (True scale, Textbook, Everything visible, Poster: from the truth to the most distorted lie; a long name wraps), the Sizes and
  Distances switches (the only way to `bigPlanets`; while Poster is on they show no cell, and flipping one leaves
  Poster for the cell it picks from Poster's enlarged/squeezed: Sizes Real is Textbook, Distances Real is Big
  planets), the preset's one-line summary ("Not to scale!"; Poster's states its factors) and the
  honesty statement (`ui/scaleStatement.ts`): two sentences about the selected body, else the focus, else Earth
  ("Earth is drawn 10x too big." / "... 13x too close to the Sun."), factors rounded to two significant digits,
  within 5 % of 1 said as "real". Every string has simple/standard/advanced variants in every locale; German picks
  articles and cases by `subjectId`/`parentId` selects. In `trueScale`/`bigPlanets` a line points at the markers.
  At the bottom, in every preset, the walk's card (#48, `walk/WalkOffer.tsx` `ScaleWalkOffer`, independent of the
  preset list; see "The walk's ways in").
- **Keys:** the presenter's S (#29) cycles Everything visible, Textbook, True scale; Poster is one click in the panel
  (S from Poster goes to Everything visible).
- **URL, not storage:** `?scale=<preset id>` (absent = the default, unknown ids ignored; `?scale=poster`), written at the click;
  a link opens in its preset without animating. Nothing is kept in localStorage: every fresh visit starts in
  Everything visible, so the switch to true scale stays the lesson.
- **True scale's navigation aid** is the marker layer (a dot for every body, on by default) plus labels, the focus
  picker and the overview button; there is no extra "find Earth" widget.

### The basketball solar system (`src/features/solarWalk`, route `/solar_walk`; #25)

True scale taken out onto the school field: "if the Sun were a basketball, Earth is a pinhead 26 m away".

- **Not a second model.** `walk.ts` (pure) measures #21's true scale with a new ruler: every length is what
  the engine draws under `TRUE_SCALE` (`bodyDistortion`), times one factor that makes the Sun's diameter the
  chosen object's (`SUN_OBJECTS`: orange 8 cm, football 22 cm, basketball 24 cm (default), exercise ball 1 m).
  `walk.test.ts` checks it against published values (Earth 2.2 mm at 25.8 m, Neptune 776 m, 1 AU = 107.5 Sun
  diameters, the nearest star 6,900 km) and that every model length is the true km times the same factor.
- **Stops:** the Sun at the start, the planets by mean distance (semi-major axis) with the leg from the previous
  stop, their big moons (radius >= 1000 km: the Moon, the Galileans, Titan, Triton) and the nearest star (Proxima
  Centauri, `NEAREST_STAR`; not a body of the app). Sizes are compared with the nearest everyday thing on a log
  scale (`THINGS`: typical diameters from a grain of fine sand to a football, never off by more than 1.5x; since
  #51 the app's one shared set, in `@/i18n` quantities, with an exercise ball and a house on top for the
  "If Earth were an orange" comparisons; names under `quantity.thing.*`).
- **Landmarks** (`LANDMARKS`: football pitch 105 m, running-track lap 400 m): distances in landmark lengths and a
  marker where the first one ends. Teachers pick names, never type numbers.
- **Text:** `walkText.ts` builds every sentence from `I18n` (tested in en/de at each level); lengths through
  `lengths.ts` (`formatLength`: mm/cm/m/km, two significant digits below 10, whole numbers up to 999,
  "149.6 million km" for true values, "1 : 5.8 billion" for the scale). At the simple level (#51, `walkLength`)
  a length above 100 m is counted in football pitches ("7.5 football pitches"), and the true values, the scale
  ratio and the landmarks' metres stay out.
- **Views:** the walk (a path of stop cards, the default) and a table (projectable). Printing always prints the
  table: controls hidden, black on white, a tick column, bodies up to 30 mm drawn at their model size in CSS mm.
- **URL:** `?sun=<object>&landmark=pitch|track|none&view=walk|table&focus=<body>` (`search.ts`, zod only, so the route chunk
  stays light); defaults are left out.
- **Opened on a body** (`?focus=<id>`, #48): `WALK_FOCUS_IDS` (the Sun, the planets, the seven big moons; held to
  the walk by `walk.test.ts`, anything else is dropped) marks that line (`data-focused`; its stop gets
  `aria-current="location"`, a big moon's stop is its planet's, `stopOf`) and scrolls it to the middle of the view on
  show, walk or table. Printing ignores it.
- **Links with the 3D model:** see "The walk's ways in" below for the ways here; every stop opens
  `/solar_system?scale=trueScale&focus=<id>`; Back returns to where the visitor left (`useBackToSolarSystem`), or
  to true scale when the page was opened from a link.

### The walk's ways in (`features/solarSystem/walk`; #48)

The walk is the strongest scale lesson the app has, so the solar system offers it wherever size and distance come
up, each time named for the idea ("Shrink the Sun to a basketball and walk the solar system"), never for the page.
From the default view it is at most two actions away from three places (`e2e/walkFindable.spec.ts`):

- **Tools** → "Walk the solar system" (`dock/ToolsMenu.tsx`, its own icon, right after Side by side; #45).
- **The Scale panel**, in every preset: `WalkCard` (an icon and one line, `solarSystem.scale.walk`), rendered by
  `ScaleWalkOffer` at the panel's end and independent of the preset list, so a new preset needs nothing here.
- **A world's card**: under its authored comparison (unfolded), `solarSystem.card.walk` opens
  `/solar_walk?focus=<id>` on that world, for the bodies the walk has (`isWalkFocusId`); others get no link.
- **Tours**: the grand tour's first stop (where it says the planets are drawn too big) and How big's last stop
  carry `"link": "solarWalk"`; the quick look's true-scale step mentions it.
- **One tip, once** (`walk/walkNudge.ts`, `useWalkNudgeStore`): the viewer's own first switch to True scale (the
  Scale panel's presets and lies, `chooseScale`; the S key) shows "Where did the planets go?" and the card. Inside
  the Scale panel when it is open, else as a small panel in the dock (`WalkNudge`, never a panel of its own on the
  scene, #42). Shown once per browser (`orbitalia.walkNudgeShown`, written when it appears, guarded; blocked storage:
  once per visit); never for a tour, the quick look, the opening or a link, never while presenting or while a tour
  talks. It goes on its close button, after 20 s, when the scale leaves True scale, when presenting or a tour starts,
  and with the page. `playwright.config.ts` presets the key, as it does the opening's.

## Navigation (`src/store/navigation.ts`, `features/solarSystem/camera`; #10)

The camera director is the only code that touches the camera, controls or render origin; features ask the store for a
view (an ESLint rule keeps drei camera controls inside `camera/`). The navigation slice lives in `useSimStore`:

```
selectedId: string | null   drives info panels, labels, the URL; never moves the camera
view: View                  { kind: "overview" } | { kind: "body", id } | { kind: "point", anchorId, offsetKm }
                            | { kind: "craft", id, anchorId }
                            (a point: offsetKm is TRUE km from the anchor, drawn through the scale engine; #15;
                            a craft: the spacecraft followed, anchorId its neighbourhood, kept current; #57)
focusId: string             body the view is centred on (the Sun for the overview, a point's or a craft's anchor)
frameId: string             body the reference frame holds still (#31): the Sun (Sun-centred) or focusId
shot: CameraShot | null     { azimuthDeg, elevationDeg, distance } at rest; distance is a multiple of the default framing
transition, sequence        the running move and the running tour
panning: boolean            a pan (or its damped glide) is moving the pivot right now
step: number                counts the steps Back can undo (#46, see "Back: the view history")
viewMode(state)             "overview" | "focused" | "free" | "following" | "transit"
```

Actions: `select`, `setFocus` (click: select + focus; a flight from another body, see Flights), `focus`, `overview`, `goTo(view, request?)`, `jumpTo`, `reset`
(the way out), `skip`, `finishMove` (skip the move, stay in the sequence), `anchorFrame(id, request?)` / `releaseFrame()` (#31), `markStep()` (#46: what follows in this task is a step;
`setFocus`, `anchorFrame` and `releaseFrame` mark themselves), and sequences (`playSequence`, `goToStep`,
`nextStep`, `resumeSequence`, `stopSequence`, `setSequencePaused(paused, now?)`: #49's pause, where a step still
arrives and then waits, resuming holds what was left of its hold, stepping keeps it paused, and input while paused
does not interrupt). A request carries a partial `shot`, `durationMs`, a `profile` and a
`fit` region (`{ km, around }`: frame a sphere of `km` TRUE km around the centre, drawn as a distance from body
`around` is; overrides the shot's distance), an `eye` (#41: `{ anchorId, offsetKm }`, TRUE km from a body, drawn
like a point view: the camera stands there and looks at the view's centre, and the director keeps it there every frame
while the bodies move, until the user takes the camera; overrides the shot) and a `lensDeg` (#41: the vertical field of
view on arrival, animated in log space with the move; any request without one returns to the normal 45 deg; a `fit`
uses the arriving lens). `finishMove`/`skip` keep both. Invalid views and unknown bodies are ignored.
Camera-rig callbacks, not for features: `settle`, `userInput`, `publishShot`, `settleAt`, `setPanning`, `tickSequence`.

Director (`camera/director.ts`, unit-tested frame by frame):

- Every request starts a new move from wherever the camera is, so retargeting mid-flight never snaps back. Both pivots
  and the arrival distance are re-read every frame.
- User input during a move takes over distance and direction while the pivot still glides home; it also interrupts
  automatic sequence steps. A press counts once it moves past the tap allowance or a second finger lands
  (`scene/tap.ts` `isPressGrab`, #49): a tap is not a grab, so a tap during a sequence leaves it running (and pauses
  the opening); a wheel always counts. A pan while settled is folded into a pending pan (nothing moves on screen) and committed
  when released (see Re-centring).
- A non-finite camera or a view of a missing body resets to the overview.
- A followed spacecraft (#57) is read every frame from the craft frame (`CraftLocator`, handed in by `CameraRig`);
  see "Following and watching a spacecraft".
- Profiles (`camera/profiles.ts`): the default `smooth` is van Wijk and Nuij's zoom-and-pan (`camera/pose.ts`), 0.8–3 s;
  `fly` is the flight between bodies (see Flights). A profile may add `lift` to its sample and its own `durationMs`.
- `window.__orbitalia` (`camera/debugHandle.ts`) exposes `camera()` (`director.snapshot()`) and the store for the
  console and e2e tests. Read the camera, never write it.

### Flights: fly between planets (`camera/profiles.ts`, `src/store/flight.ts`; #18)

- **When:** `setFocus` from a body, or from a point near another body, requests `profile: FLIGHT_PROFILE` ("fly"); from
  the overview it only descends (`smooth`). Every selection path (click, label, picker search, arrow keys, the centre
  badge) goes through `setFocus`, so all of them fly.
- **Shape** (`flightPlan`, `flightProfile`, pure): pull back until the gap fits the narrow side of the view
  `FLIGHT_TOP_FIT` (2.4) times (portrait phones included, the band a phone's HUD leaves free as the view, #61; never
  lower than either end), travel at that height, descend.
  Distance is eased in log space over the climb and the descent (up to `FLIGHT_ZOOM_SHARE` = 25 % of the time each, in
  proportion to their e-folds); the pivot crosses over [`travelStart`, `travelEnd`] = halfway up to halfway down, eased,
  so the phases flow into one move and over 90 % of the crossing happens at the top. The camera rises to at least
  `LIFT_ELEVATION_DEG` (50°) above the plane mid-flight (`lift`), so the crossing is seen from above and never end-on:
  the orbits, planets and labels passing beneath are what moves in frame. 2.5–5 s (`FLIGHT_MIN_MS`..`FLIGHT_MAX_MS`,
  2.2 s + 120 ms per e-fold of zoom). Both pivots are re-read every frame (the destination is met where it is on
  arrival); interruptions, hand-over and Escape are the director's as for every move. With `prefers-reduced-motion`
  a flight jumps.
- **No panel of its own:** the camera's move is what shows the gap. As in any move, Escape leaves the flight and a drag
  takes over direction and distance while it still arrives. Screen readers hear the destination through the live region
  as the flight is asked for (`present/flightAnnouncer.ts`); a presenter's command that flies announces in the same tick
  and the region renders only the last announcement, so its words are the ones read.
- **Record** (`useFlightStore`, written only by the director), which the flight's sound follows (`sound/events.ts`): on
  departure `depart(...)` with `toId`, `durationMs`, `travelStart` and `travelEnd`. Any other move calls
  `transitionStarted`: one landing on the flight's destination (a skip, a re-frame) keeps it as arrived, anything else
  drops it. `travelledAt` is the pivot's own easing over the crossing.
- **For tours and the opening (#28, #30):** the step `flightStep("neptune", { holdMs })` is a body view with
  `profile: FLIGHT_PROFILE`; it flies like a user's flight, and `durationMs` on the step overrides the
  automatic length. Outside a sequence, `focus(id, { profile: FLIGHT_PROFILE })` does the same. `finishMove()` skips
  the current move of a sequence without ending it (`skip()` still ends the whole sequence).

### The first ten seconds: the opening (`features/solarSystem/intro`; #30)

- **What plays:** on a first visit, close on Earth (from its sunlit side, `sunlitAzimuthDeg`) in **true scale**, then
  pull back: the Moon's orbit, the inner planets, the whole system (Earth far below a pixel, the markers showing where
  the planets are), and finally the animated switch to Everything visible ("so we draw them bigger and closer"). It
  ends on exactly the overview a reset shows, in the default preset (`introSteps` in `intro/script.ts`, pure; the
  screen's home shot is handed in as `home`, steeper on an upright screen, #61).
- **Slow enough to read (#49):** every caption stays up, fully faded in and with the camera and the scale still, for
  `readingMs` = max(3.5 s, 1.5 s + 0.45 s a word) (reading aloud at a calm pace, about 130 words a minute). The words
  are those of the caption's longest translation (title and detail) at the reading level the opening starts in
  (`captionReadingMs(level)` in `intro/captions.ts`, worked out from the texts, so a longer translation gets its time
  without anyone typing a number; `startIntro(level)` is given the level by `IntroController` and the Help menu). A
  beat's hold is that reading time plus whatever is still settling when the camera arrives: the caption's fade
  (`CAPTION_FADE_MS`, 600 ms, set inline on the caption), and in the last beat the 2.5 s scale switch (`settleMs`).
  Moves: 2.6, 3.2 and 2.8 s; there is no cap. With the present texts: about 54 s at standard, 51 s at simple, 62 s at
  advanced (42 s at standard with `prefers-reduced-motion`: the same shots as cuts, the scale switch a jump, no fade,
  the same reading time). Captions stay short: title and detail at most 20 words (24 at advanced) in every locale.
  `captions.test.ts` holds every caption in every locale and level to both rules.
- **At the viewer's own pace (#49):** Space, a tap on the scene or the card's pause button hold the opening on the
  caption on screen (`toggleIntroPause` → the sequence's own `setSequencePaused`; "Paused" shows in the card, the
  segment stops filling); again carries on with the rest of the hold. "Next" or → goes on to the next beat
  (`nextBeat` → `nextStep`; after the last one the opening ends as if it ran out), ← back one (true scale again
  before the last beat); a paused opening stays paused while stepped. `intro/pace.ts` (installed by
  `IntroController`) listens on the window in the capture phase while it plays, so Space never also pauses the clock
  (`ui/TimeControls`), the arrows never cycle the focus (`ui/FocusPicker`), and a tap on the canvas (`isTapClick`)
  never flies to a body or resets; a focused button keeps its own Space. PageDown/PageUp step it through the
  presenter's keys (#29) as well.
- **Mechanism:** a plain `playSequence` (one step per beat, explicit `durationMs`/`holdMs`, `fit` regions for the Moon
  and the inner planets). The scale is the one non-camera cue: `intro/intro.ts` (`useIntroStore`, `watchIntro`)
  watches the sequence and switches the scale at the last beat (`useScaleStore.switchTo`). Tours (#28) should do the
  same for their own cues; there is no second player.
- **Framed on a phone (#61):** what the opening is about stands in the middle of what can be seen, whole and clear of
  the caption. On an upright phone the sheet is away (`display: none`) and the caption's card stands in its place, so
  the band ("Framing what is free") runs from under the top row to the caption's top; it follows the caption's height,
  which changes with a beat's words, and since a beat's words change as its move starts, that glide is part of the
  move. On a phone on its side the caption has the time bar's empty row while it plays, so the open row
  (`dock/FreeArea.tsx`) ends above it. At the hand-over the sheet comes back, the band is the sheet's and the camera
  glides to it; the hints don't count towards the band. Elsewhere the whole canvas is framed, as everywhere.
- **Never in the way:** anything that interrupts a sequence ends the opening at once (a drag, wheel or pinch, a body
  chosen in the picker, Escape, the home button, the Skip button, another sequence); an interrupted opening's
  sequence is stopped, never left for a tour player to resume. While it is paused a drag only looks around (a paused
  sequence is not interrupted by input); Skip, Escape and the picker still end it. An early end restores Everything
  visible (1 s ease after a camera grab, a jump after Skip/Escape) unless the viewer picked a scale themselves, which
  is kept. The HUD is dimmed while it plays (`html[data-intro="playing"]`), still usable (hover or focus brings a
  panel back).
- **Once per device, never over a link:** it plays on arrival only when no simulation parameter is in the URL
  (`hasExplicitView`: any key of `simSearchSchema`; `lang`/`reading` do not count) and localStorage
  `orbitalia.introSeen` is unset (guarded, nothing is sent anywhere). A link with a view opens exactly there.
- **Seen once it has ended (#69):** the key is written in `endIntro`, the one place every end goes through (it ran
  out, Next on the last beat, Skip, Escape, a drag, a world chosen, the viewer's own scale), not when it starts. A
  tab closed mid-way, or the page left (`cancelIntro`, which stops the sequence without ending it), leaves it unset,
  so it plays again next time. Blocked storage: it plays on every visit, as before.
- **The live overview is a plain arrival (#69):** a clock that only shows "now" writes no `t` (see Store, the URL),
  so the untouched overview's address is `/solar_system?lang=…&reading=…`, and a link of it (the class QR code of
  the Share panel's "This view" included) plays the opening for a newcomer, then the quick look's question. Anything
  chosen (a world, a camera, a date, a speed, a layer, a tour, a tool) is still a view.
- **Replayed deliberately** from the Help menu (`intro/IntroMenu.tsx`: since #43 the chevron of the Help
  split button beside the language menu, with the help page first; on a phone the same items are under More, #59), which also shows the hints again, and by
  `?intro=play` (the help page's link, and the Share panel's fresh start, #69; an instruction, never written back),
  which plays it for everyone, returning visitors included. e2e: `playwright.config.ts` presets the key so every test is a returning visitor;
  `e2e/intro.spec.ts` clears it.
- **Hand-over** (`status: "handover"`): the hints (`IntroHints.tsx`: drag to look around, scroll or pinch to zoom,
  click or tap a planet; touch words for `pointer: coarse`) fade 3 s after the first camera input or after 10 s, and
  Earth pulses (`IntroPulse.tsx`, placed every frame by `IntroPulseTracker.tsx` in the Canvas with #16's
  `placeRing`) until a body is selected or focused, at most 45 s. Captions and hints sit in the HUD grid's open middle
  row, right above the bottom panels (`.intro` in `SolarSystem.module.css`). Strings: `solarSystem.intro.*`.
- **After the hand-over** comes the quick look's question (#44, below).

### The quick look: onboarding (`features/solarSystem/quickLook`, `src/data/quickLook.json`; #44)

A first-time visitor is asked once, after the opening hands over, whether they want a quick look at what the app
can do: five features shown working in the scene (fly to a planet, true scale, time travel, comparing worlds, light
crawling), a step for teachers on presentation mode (it shows where Present is and what it does, never turns it on),
and the help page. About a minute, moving on by itself.

- **Asked once** (`quickLook.ts`): `watchQuickLook` sees the opening go from `playing` to `handover` and calls `ask()`,
  which stores `orbitalia.quickLookAsked` in local storage when the question appears (ignored = no; it goes away
  after 30 s). Blocked storage: a module flag asks at most once per visit. Never while presenting or while another
  tour runs; never over a shared link, because the opening itself never plays over one (`hasExplicitView`). It
  follows every opening that hands over, so a link of the live overview (#69) and the Share panel's fresh start
  (`?intro=play`) ask it too, on a device not asked before.
- **Played on the tour player (#28)**: `script.ts` validates `src/data/quickLook.json` (tour stops plus `spot`,
  `flash`, `compare`) and builds a `Tour` (`quickLook`, `returnOnExit`, never listed, never in a link). The watcher
  adds each step's extras: `useQuickLookStore.spot` (mirrored to `data-quick-look-spot` on `<html>`; the glow in
  `QuickLook.module.css` rings the real control: the picker, Scale, the time bar, the card's Compare, Tools,
  Present, Help — a soft ring, not an arrow, per #30; on a phone Present and Help are under More, which glows for both,
  #59, and the time is the chip, #60), and `flash` sends #27's flash.
- **UI** (`QuickLook.tsx`): `QuickLookController` (watcher, glow, `?look=play`), `QuickLookAsk` and `QuickLookCard`
  in the HUD's dock (#42). The card: "n of N", the step's words (`solarSystem.quickLook.steps.<id>` at every reading
  level), the comparison drawing (`features/compare/Stage`, lazy) where the step has one, dots, Back, autoplay,
  Next / Finish, "Skip the rest" and ×; the last step links to `/help`. `TourCard` stays out of its way. The tour
  player's keys (arrows, PageUp/Down) step it.
- **Always a calm way out**: Skip, Finish, × and Escape leave through `exitTour` (`returnOnExit`: back to where the
  viewer was, which after the opening is the overview, now, 1x, Everything visible) and clear the flash and the glow;
  a world clicked mid-way ends it there but puts speed, scale and layers back (`leaveToExplore`; the spacecraft layer
  too, #70, unless the viewer went off to a craft).
- **Replay**: the Help chevron's (on a phone, More's) "Take the quick look again", and `?look=play` (the help page's try-it link; an
  instruction, never written back).

### Re-centring and free movement (`camera/recentre.ts`, `camera/input.ts`; #15)

- Gestures: orbit = left button / one finger; dolly = wheel, trackpad scroll, pinch, ctrl+wheel, middle button; pan =
  right button (trackpad two-finger click-drag), Shift + left (`shiftDragPans`), two fingers together, three fingers.
  Pans are camera-controls' `SCREEN_PAN`: the pivot slides parallel to the ecliptic, like dragging a map.
- A pan is committed after the controls' update once released and the glide is within 1e-4 of the camera distance of
  its end (not on camera-controls' `rest`, which fires mid-drag and uses an absolute 10 km threshold). The rest of the
  glide is folded in, so the commit moves nothing on screen. Then:
  - **Snap** (`snapTarget`): if the screen centre is on a drawn body's disc or within `SNAP_FOV_FRACTION` (1.2 % of the
    vertical fov, about 11 px) of a drawn body, the pivot glides onto it (450 ms, distance kept). The view it came from
    is kept when that is the body (a pan that never left the planet snaps back; a small pan in the overview stays the
    overview); the Sun means the overview. Camera gestures never change the selection.
  - **Point** otherwise: anchored to the innermost body whose drawn Hill sphere (at least 4 drawn radii; the Sun owns
    everything) holds it (`neighbourhoodOf`), offset stored in TRUE km (`pointOffsetKm`, via `trueOffset` /
    `unmapDistance` in `src/sim/scale.ts`) and drawn with `pointDisplayKm`, so it keeps its place under every preset.
- Limits follow the centre: a point uses its anchor's `minViewDistance`; a point anchored to the Sun is framed
  (`defaultDistance`) like the overview.
- HUD: `ui/CentreMarker.tsx` (crosshair on the pivot while `panning` or free: the canvas centre, on a phone the
  middle of the free band, #61), `ui/CentreBadge.tsx` ("Free view
  near Mars" + "Centre on Mars", or "in interplanetary space" + "Back to overview"); the picker shows no body while free.
  `ui/centre.ts` holds `freeCentreId` (stable selector) and the strings.
- Building on it: #16 clicks call `setFocus` (see Picking); #31 anchors the frame to `focusId` (a point's anchor).

### Anchored reference frame (`src/sim/referenceFrame.ts`, `features/solarSystem/frame/`; #31)

"Hold Earth still": everything is drawn relative to a body, which stays fixed on screen, and the planets' paths
become the sky's motions (the Sun's yearly circle, Mercury's and Venus's flowers, Mars's retrograde loop).

- **Model.** `frameId` in the navigation slice: the Sun (Sun-centred, the default) or the focus. An anchored frame
  follows the focus (centring Mars holds Mars still); the overview, `reset()` (home button, Escape) and
  `releaseFrame()` return to the Sun. `anchorFrame(id, request)` anchors and centres on `id` (a point already near it
  stays). The frame is non-rotating: its axes stay fixed to the stars, like the sky.
- **Drawing (re-rooting).** The scale engine keeps directions true only from parent to child, so an anchored frame
  re-roots the one rule at the anchor's top-level body P (the root's child it belongs to; a moon's planet): P stays
  where it is drawn, every other top-level body goes to `P + framedOffset(true(body) - true(P))` (`orbitDistance`
  in root radii), moons ride along. Every direction seen from P is its true sky direction in every preset; the Sun
  lands exactly where it was; at true scale nothing changes. `applyReferenceFrame` runs inside `updateSimFrame` /
  `setSimFrameScale` from `SimFrame.frameBlend` (anchors + weights), so everything drawn (meshes, markers, labels,
  framing) follows without knowing about frames. Lighting stays in true km, unaffected.
- **Blend.** `frame/ReferenceFrameSync.tsx` (useFrame -1.5, before SimClock) eases `frameBlend` to the store's frame
  over `FRAME_BLEND_MS` (1.2 s, cross-fading two anchors); the first frame lands at once (deep links).
  `anchoredWeight` / `anchorWeight` read it: orbit lines around the Sun (and their names) fade out as it rises.
- **Camera.** Through the director only: a `fit` request frames the preset's region; a pan while anchored lands back
  on the body held still or becomes a point anchored to it (never a new frame, never the Sun's neighbourhood).
- **Clicks** (#16's `scene/picking.ts`): while a body is held still, a click on another body selects it
  (`bodyClickAction` "select": its trail brightens, the badge reads its motion) instead of flying there, and a click
  on empty space only deselects it (as everywhere since #47); the picker and "Hold ... still" move the frame on
  purpose, the badge, the home button and Escape leave it.
- **Trails** (`frame/trails.ts`, `frame/Trails.tsx`): one line per top-level body (the Sun and the planets) but P,
  relative to P, as a pure function of time: the window `trailWindow(jd, sinceJD)` (the last `TRAIL_LENGTH_DAYS`,
  two years; from `sinceJD` after "Restart the trails", `src/store/trails.ts`) sampled on whole Julian days plus the
  exact current position as the head. Slid incrementally, recomputed after a jump; runs backwards; the tail fades,
  the selected or hovered body's trail is brighter. Samples are TRUE offsets drawn with `framedOffset`.
- **HUD.** `frame/FrameMenu.tsx` in the picker panel always names the frame ("Sun-centred", "Seen from Earth") and
  offers the presets (`frame/presets.ts`: Sun-centred; Seen from Earth: the planets = Earth, Mars selected, top-down
  fit of 2.7 AU, 1 month/s; Seen from Earth: the Moon = Earth, Moon selected, Moon's orbit, 1 day/s) and "Hold
  <focus> still". `frame/FrameBadge.tsx` (top centre while anchored) names the frame, explains it, reads the sky
  from the anchor (`frame/sky.ts`: forwards / stationary / retrograde from the ecliptic longitude rate, or the phase
  of a body of the same family) beside a map of the same moment from above the Sun (`frame/inset.ts`, true
  proportions, line of sight) or the phase disc, and holds "Back to Sun-centred" and "Restart the trails".
  Strings: `solarSystem.frame.*`.

### Framing what is free: phones (`src/store/freeArea.ts`, `camera/framing.ts`, `camera/lift.ts`, `dock/FreeArea.tsx`; #61)

On a phone the HUD stacks its controls in bands at the top (the one row of where and More, #59) and the bottom (on an
upright phone the sheet with the time chip above it, #60; on its side the paired rows of #58), so the camera centres
what it looks at in the band between them and fits it there.
Elsewhere (laptops, tablets, a phone on its side) nothing covers the scene in bands and the framing is the whole
canvas, exactly as before.

- **The free area** (`useFreeAreaStore`, `src/store/freeArea.ts`): `{ width, height, top, bottom }`, CSS px of the
  canvas and of what covers it at its top and bottom (0 where nothing covers it in bands). Whoever covers the screen
  writes it; nothing else does. On an upright phone that is the sheet (#60, "The phone's sheet"); on a phone on its
  side it is `dock/FreeArea.tsx`, an empty, invisible cell of the HUD grid that the
  phone's arrangement puts in its open row (`.free` in `SolarSystem.module.css`, `display: none` outside the phone
  media query; on a phone on its side, #58, the paired rows' middle row across the width, the card at its left and
  a panel at its right, so the body is centred between them): its box is exactly what can be seen, read against the
  page, never the window: every page slides in as it opens (`FadeInOutUp`), the canvas and the HUD together. It is
  measured at mount (a layout effect, before the first frame) and by a `ResizeObserver` on the cell, the page and
  every piece of the HUD (a `MutationObserver` adds new ones), never per frame; hiding the controls (#29) leaves the whole canvas. `insetShares(area)` turns it into
  shares of the height and never leaves less than `MIN_FREE_SHARE` (15 %) between them (a band round the free
  band's centre, kept on the canvas): a thinner band would shrink the subject to a speck. A cover as high as the
  whole canvas is no measurement (nothing that stops under the top row reads that way, only a box that isn't there):
  no insets, the picture in the middle.
- **The sheet's band (#60).** On an upright phone `sheet/Sheet.tsx` writes `{ width, height, top, bottom }`: the
  bottom of the top row (`[data-sheet-top]`: where, More, the badges under them) and the top of the time chip
  (`[data-sheet-above]`; the gesture hint above it while it shows, #62) or of the sheet, whichever is higher,
  measured from the canvas's bottom. What has no box counts as nothing: while the opening plays the sheet is
  `display: none` and the caption's card, `data-sheet-above` too, is the band's foot ("The first ten seconds"). It
  writes when the sheet comes to rest (after a snap's `transitionend`, or at most `SNAP_WAIT_MS` later on a busy
  machine), when the screen or the top row resizes, when the controls hide or show, and when the opening's caption
  appears or changes height; never during a drag. `dock/FreeArea.tsx`
  renders nothing there (`useUprightPhone()`), so there is one writer at a time, and `SheetBand` draws an invisible
  `[data-free-area]` box over the band that was written, for tests. Every reader (the director, the hunt, the moon
  system shot) picks it up with no other change.
- **The lens of the band** (`lensOf(fovDeg, aspect, insets)`): the band as a camera of its own, with the canvas's
  pixels per radian: its vertical field `2 atan(tan(fov / 2) x share)` and aspect `aspect / share`, plus `upright`
  (the canvas is taller than wide) and `banded`. `defaultDistance`, `overviewDistance`, `fitDistanceIn` and the
  flight's top fit (`fillInput`) all frame into it, so `distance: 1` means "whole, in what can be seen" on every
  screen.
- **The pivot drawn off-centre** (`camera/lift.ts`): the director gives the camera a view offset (`camera.view`, kept
  in shares of a 1 x 1 view so a resize never leaves it stale) that draws the pivot `pivotLift(insets)` =
  `(bottom - top) / 2` of the height above the canvas's centre: the band's middle. It is a shift of the picture,
  never a zoom, so everything that projects through the camera follows by itself: labels and their picking (#20),
  body picking and the generous targets (#16, the raycaster unprojects through the offset), markers, hover and
  selection rings, the opening's pulse, the hunt's spot, spacecraft markers, `screenOf`. A pan's snap (#15) tests
  the pivot, which is where it is drawn. The `CameraSnapshot` carries `pivotLift`, and `CameraRig` writes it to
  `--pivot-lift` on `<html>` (`writePivotLift`, only when it moves) for the centre marker (`ui/CentreMarker`), which
  therefore sits on the pivot in the middle of the band.
- **Following the band** (`director.ts` `followFreeArea`, `followFraming`): every frame the director eases its
  insets toward the store's (time constant `FREE_AREA_EASE_S` = 0.12 s, about half a second to arrive; at once
  for the first `FREE_AREA_SETTLE_MS` after the first frame, while the page measures itself, and with
  `prefers-reduced-motion`). A settled camera keeps its distance as a multiple of the default framing whenever the
  lens or the band changes, as it does on a scale change: the card unfolded, a panel opened, the phone turned, a
  window resized, and what was framed whole stays whole. The shot in the store (and the URL's `cam`) keeps its
  multiple, so nothing churns. A running move reads the default every frame anyway. A followed spacecraft keeps its
  fixed distance; an eye (#41) keeps its place.
- **Fit narrow screens** (`bodyFramingRadii`): a body is framed from `FRAMING_RADII` (6) drawn radii, or farther
  where that would not fit: the body within `BODY_FIT_SHARE` (90 %) of the band's half-width and half-height, its
  rings (`ringRatioOf` / `framedRingRatio`: the outer edge in planet radii, true in every preset) within that share
  of the width, and in a band (a phone) of its height too. A ring is a disc tilted to the line of sight, so a
  laptop, whose narrow side is the height, frames rings by the width alone: every laptop and landscape screen keeps
  6 radii for every body (tested for 16:9, 16:10, 4:3 and a phone on its side). On a 390 x 844 phone Saturn backs
  off to about 14 radii, its rings across 90 % of the width. Only rings that read clearly count (#62): a ring
  system marked `faint` in its data (`data/rings/<planet>.json` -> `rings.faint`: normal optical depth below 0.1,
  Jupiter's and Neptune's, drawn far brighter than they are so they can be seen at all) is left out of the fit and
  may run off the sides, so a student's Jupiter link shows Jupiter across 87 % of a 390 px phone (the size of every
  ringless planet) instead of 34 % for its gossamer rings. Saturn's and Uranus's (tipped on its side, a teaching
  point) keep fitting. The moon system shot (`ui/moonSystem.ts`) and the hunt divide by the planet's framing
  (`planetFramingRadii`, the same `framedRingRatio`), not by 6.
- **The whole system on an upright screen** (`UPRIGHT_HOME_SHOT`, `homeShot()`, `defaultShotOf(view)` in
  `src/store/navigation.ts`): on a canvas taller than wide the overview's home shot looks down from 65 deg instead
  of 45, and every preset takes the tight fit (`tightFitDistance`, as Poster does on a laptop) into the band: the
  orbits fill 90 % of the width and, seen more steeply, over a third of a 390 x 844 phone's height (37 %; a quarter
  before), every planet in the band, in every preset (`framing.test.ts`). `reset`, `overview`, `releaseFrame`, Back
  to the overview, a tour's overview stop, the opening's last beats (`introSteps({ home })`) and a link without
  `cam` all use the screen's home shot; the URL leaves out the home shot of the screen it is written on
  (`defaultShotOf`), so a phone's home overview opens as the laptop's home overview on a laptop and the other way
  round. A link whose overview camera was moved keeps its angles. When the screen turns between upright and wide
  while the overview rests at the old shape's home shot, the director glides to the new one (`rehome`); a camera
  the viewer turned is left alone. Body views keep `HOME_SHOT` (45 deg) everywhere. Laptops: unchanged.
- **A link made on a laptop** carries its camera as a multiple of the default framing, which on a phone is the
  phone's: `cam=35_20_1` (Saturn turned on a laptop) opens on a phone with the same angles, Saturn and its rings
  whole across the width and above the card, without rewriting the link. A link zoomed in on the laptop
  (`distance` < 1) keeps that zoom relative to the phone's framing, so its subject may overflow the narrow side.
- **Pictures** (#33) have no HUD: `snapshotScene` renders the picture with the lens centred again and moves the
  names down with the scene, so the subject is in the middle of the picture.
- **Hunt** (#52): on a phone the clue's panel is part of the bottom stack, so the start view frames the whole
  system (or the moon system) in the band above the clue; `clearanceOf(width, height, dock, insets)` then measures
  room from the band's centre, not the dock.
- Tests: `framing.test.ts` (the lens, laptops unchanged, rings across an upright phone, a body whole above an
  unfolded card, the upright overview in every preset, an upright tablet), `director.freeArea.test.ts` (the lift
  from the first frame, the glide and the distance following a new band, the upright home shot, turning the
  screen), `src/store/freeArea.test.ts`, `startView.test.ts`; `e2e/phoneFraming.spec.ts` on 390 x 844 and 360 x 640.
  The e2e tests compare boxes on the canvas (`onCanvas`, the coordinates of `screenOf`), not the page's
  `boundingBox`: the page's entrance slide (40 px over 2 s, much longer on a loaded machine) moves the canvas and
  the HUD together, and `cameraAtRest` also waits for the pivot's lift to settle.

### Back: the view history (`src/store/viewHistory.ts`, `features/solarSystem/back`; #46)

Back returns to where you just were: the body, spacecraft or point in space that was in view, at the camera distance
and angle it was left at. It is one step; the overview button is the way out, all the way to the overview.

- **Steps are browser history entries.** A step is a change of what is in view that Back can undo; everything else
  rewrites the entry on screen (`replace`), as before. So the Back button, Backspace, the browser's back and the
  phone's back gesture do the same, Forward re-applies a step, and from the first view of the visit the browser's
  back leaves the page as it always did. The address of every entry still describes its view.
- **What is a step** (marked with `markStep()` before it changes anything): choosing a body or spacecraft (a click
  or tap on it or its label, `scene/BodyPicking.tsx` `activateBody`; the picker, search, arrow keys, a swipe of the
  card on a phone (#62) and the centre badge through `setFocus`; a craft's marker, `spacecraft/facts.ts` `showCraft`; a comet's watch; the presenter's
  digits, Page Up/Down and 0), the flight that comes with it, the way out (`ui/OverviewButton.tsx` `wayOut`: the
  house and Escape; the centre badge's "Back to overview"), a stop of a menu tour or sky event (`tours/player.ts`
  `enterStop`), a spacecraft's milestone (`showEvent`), a hunt's "Show me" and holding a body still (`anchorFrame`,
  `releaseFrame`), an Easy hunt clue's start view (#52), "Back to the start" (R / Home), following a spacecraft
  and watching one of its passages (#57), and leaving a sky event, which flies back to where it began. Not
  steps: dragging, zooming, panning, time, layers and the scale; arriving on a link (the URL seeding, `?craft=`,
  a link onto a tour stop: `withoutSteps`); a tour another feature plays (the quick look, #44); anything while
  the opening plays (#30, #49: `watchIntro` sets `held` through `holdSteps`, so its reset and beats, and a choice
  that ends it, leave no entry, and Back and Backspace do nothing meanwhile).
- **One entry per step** (`createRecorder`, driven by `urlSync.ts`): the first mark of a task keeps the view being
  left as a `Waypoint` and holds the URL writes; at the end of the task (a microtask) the address is written once,
  pushed when the waypoint changed (`state.orbitaliaStep` makes an entry of a step the address cannot show, a
  spacecraft chosen), else in place. So a click that selects and flies is one entry, however many actions it took.
- **Waypoints** (`waypointOf`): `{ kind: "view", view, shot, frameId, selectedId, craftId, tour }`, the camera as it
  last came to rest; or `{ kind: "tourStop", tour: { id, index } }` while the camera is on a menu tour or sky event.
  They are kept by the entry's place in the browser history (TanStack's `__TSR_index`) in `useViewHistoryStore`,
  for this visit: the entry left by a step, back or forward keeps the scene exactly as it was left. Each entry's key
  is kept too, so an entry another page wrote over (a link from the help page) is told apart; an entry with no
  record (after a reload) is read from its address (`waypointFromSearch`). The Back button is enabled while the
  entry behind is a view of the solar system (`canGoBack`), or a tour is past its first stop.
- **Going back** (`back/back.ts` `returnTo`, registered with `onArrive` by the Back button): back or forward between
  two entries of the solar system goes to the entry's waypoint. A view flies there (#18's flight between two
  bodies, a glide otherwise; a jump with `prefers-reduced-motion`) with its shot, held body, selection and
  spacecraft; going back to before a tour leaves the tour (`exitTour`). A tour stop is the tour's own move:
  `previousStop` (or `goToStop`) while the tour is open, else the tour begun again on that stop (`startTour`,
  `startEvent`).
- **During a tour** Back is the stop before (`goBack` → `tourBack`). The tour card's Back, the left arrow and Page Up
  use `tourBack` too: through the browser's history when the entry behind is that stop, else `previousStop`, so the
  browser's back and the app's agree on where Back goes.
- **UI** (`back/BackButton.tsx`): the arrow before the overview button in the where panel (#42), shown disabled
  (`aria-disabled`, still hoverable) with a hint saying why when there is nothing to go back to. Backspace is a
  presenter key (`present/keys.ts`; text fields keep theirs) and in the shortcut list. Strings: `solarSystem.back.*`.
- **Following a spacecraft (#57)** is a waypoint of its own, `{ kind: "follow", craftId, shot }` (the neighbourhood
  the craft is in is the camera rig's), read from `craft=<id>&follow=true` for an entry with no record; starting to
  follow (Follow, Watch) is a step, and going back to it follows the craft again from where the camera was left.

## Lighting (`src/sim/lighting.ts`, `features/solarSystem/lighting/`, `src/store/lighting.ts`; #22)

The single authority on how anything is lit. The Sun (the root body) is the only light source; there are no three.js
lights (the spacecraft models, the scene's only lit materials, carry their own: see "Spacecraft", Models in the scene). Everything is decided in TRUE km (`positionsKm`, `radiusKm`), never in display space, so the terminator, phases
and eclipses are the real ones in every scale preset (a moon drawn 10x too big never casts a 10x bigger shadow).

- Direction: each body is lit from the true Sun direction from its centre (`uSunKm`). A fragment of the drawn sphere
  stands for the true surface point in the same direction (`normal * radiusKm`), so a true shadow lands on the same
  spot of the enlarged globe.
- Shading (`sunlightShader.ts`): Lambert x the Sun's visible fraction x `SUN_INTENSITY` 1.6, ACES tone mapping, no
  distance falloff (a 900x dimmer Neptune would be a black disc). The night side keeps `NIGHT_LEVEL` (4.5 % "starlight")
  and a faint cool rim, and shows `textures.night` (Earth's city lights): not physical, deliberately legible.
- Eclipses are analytic: `sunVisibleFraction(point, sun, sunRadius, casters)` is the visible share of the Sun's disc
  (exact lens area of the angular discs: umbra, penumbra, annular), casters multiply. The shader's `sunVisibility()` is a
  line-by-line port; keep them in step (the TypeScript one is tested, including the 2024-04-08 solar and 2025-03-14
  lunar eclipses). Casters (`occluderCandidates`): a moon's planet and siblings, a planet's moons; the Sun casts and
  receives nothing. `selectOccluders` keeps up to `MAX_OCCLUDERS` (4) that can reach the body this frame; hidden bodies
  cast no shadow.
- Uniforms: one `SunlightUniforms` per body (`createSunlightUniforms`), rewritten in BodyMesh's `useFrame` by
  `updateSunlight`. Materials share the uniform OBJECTS (`createSunlitMaterial`, passed as a `<primitive>`): R3F's
  `<shaderMaterial uniforms>` copies each uniform and would freeze scalars at mount.
- "Always lit" (`useLightingStore.alwaysLit`, a HUD switch labelled by `solarSystem.layers.alwaysLit`; not persisted): lit from the viewer, no night, no shadows.
- Phases and seasons are consequences, not features (`phaseAngle`, `illuminatedFraction` give the numbers).
- Building on it: anything lit by the Sun (#23, #35) includes `SUNLIGHT_PARS`, shares its body's uniforms and calls
  `sunVisibility(p)` with `p` in that body's true frame (centre at origin, true km); `sunlightCasterVisibility(p, caster)`
  adds one caster of its own (the rings use it for the planet). Rings are the worked example (see Rings).

## Rotation (`src/sim/rotation.ts`, `src/sim/spin.ts`, `bodies/orientation.ts`, `src/store/spin.ts`; #13)

`bodies/orientation.ts` is the one authority on how a body is oriented; nothing else builds a body's frame.

- Pole frame (`bodyOrientation(body)`, constant): +X = `equatorNode`, +Y = `spinAxis` (the IAU north pole, so north-up
  maps stay upright and Uranus lies on its side with its north pole 82 deg from the ecliptic pole), +Z = X x Y. Its
  XZ plane is the equator. BodyMesh's `<group>` carries it; the textured mesh inside is the only thing that spins.
  Anything that follows the tilt but not the spin (#12 rings, an equator line) is a child of that group or applies the
  same quaternion. In the pure/shader world the pole is `spinAxis()` in scene axes (e.g. for ring shadows).
- Spin (`bodySpinAngle(body, createBodySpin(body, i, frame), frame)`): an angle about local +Y, positive = prograde.
  Normally `rotationAngle(rotation, frame.spinJD)`. A `synchronous` body instead turns its prime meridian toward its
  parent from the TRUE positions each frame (exact, eccentric orbits and the Moon's precession included), in every
  spin mode. `bodySurfaceOrientation(pole, angle)` composes both for surface-fixed things (a city, a landing site).
- Texture alignment: three's SphereGeometry puts u = 0.5 (longitude 0) on local +X, east on -Z, north on +Y; with the
  IAU W0 and the W1-derived periods the noon Sun is over Greenwich at 12:00 UTC, and the tilt gives the subsolar
  latitude of the seasons (+-23.44 deg at Earth's solstices; `orientation.test.ts`).
- Spin speed: all non-synchronous spin reads one spin time, `frame.spinJD`, written by `scene/SpinClock.tsx`
  (priority -0.9, after SimClock) from `advanceSpinClock`. It follows the simulation clock (pause stops it, reverse
  reverses it). Named modes (`SPIN_MODES`, `useSpinStore`; `ui/SpinControl.tsx` under the time controls):
  `realistic` (default: spinJD = simTimeJD, the true orientation for the date), `slowed` / `slow` (the spin rate is
  capped so one Earth turn takes at least 4 s / 30 s of real time; below the cap it is the true rate; every body is
  slowed by the same factor, so Jupiter stays 2.4x Earth and Venus stays backwards), `stopped`. The cap is applied to
  the frame's step, so it is frame-rate independent and a date jump turns bodies by at most one frame's worth. In a
  capped mode spinJD falls behind and day/night no longer match the date; the HUD says so, and `realistic` snaps back.
  Time warp and spin are therefore independent: warp sets orbital speed, the spin mode only ever slows spin down.
- The mode is not persisted or in the URL (like "Always lit"): every visit opens with the true spin. The canvas
  carries `data-spin-mode`.

## Moons (#17)

Moons are natural satellites only. The data holds 183 (Earth 1, Mars 2, Jupiter 57, Saturn 82, Uranus 27, Neptune
14); most are rocks a few kilometres across with provisional names. Drawing them all as equals buries Titan among
specks and ties an orbit tangle round Jupiter and Saturn, so the rule is **curated by story, not by size**:

- **Featured moons** (`Body.featured`, listed with their one-line story in `data/featured-moons.json`): a moon is
  featured when it has a story a student can repeat. 24 today: the Moon; Phobos, Deimos; Io, Europa, Ganymede,
  Callisto; Mimas, Enceladus, Tethys, Dione, Rhea, Titan, Hyperion, Iapetus, Phoebe; Miranda, Ariel, Umbriel,
  Titania, Oberon; Proteus, Triton, Nereid. Every featured moon must have authored content (name, tagline,
  description, facts, comparisons) at every reading level in every locale (`src/i18n/bodies.test.ts`). To feature
  a moon: add it to the JSON, write its content, `pnpm build:data`.
- **The long tail** (every other moon) is drawn only while `showAllMoons` is on: the "All moons" switch
  (`allMoons=true` in the URL, off by default, needs the Moons switch), or "Show 53 smaller moons" in a planet's
  card. A scale in `HIDES_LONG_TAIL` (Poster, #54) hides it whatever the switch says: the scale store keeps the sim
  store's `longTailHidden` in step with the chosen preset (from the click on), `allMoonsShown` is the effective
  switch, All moons is disabled with a reason in its hint, and the card says how many moons are hidden instead of
  offering them; the choice comes back with the next preset. A focused moon is always drawn. `isBodyShown` (store/sim.ts) is the one rule, so meshes, orbit lines,
  markers, picking, labels, shadows, the too-fast warning and the arrow keys (`focusRing`) all follow it.
- **Appear when meaningful**: a moon's orbit line fades in with its drawn size on screen
  (`bodies/moonOrbitFade.ts`: hidden below 14 px radius, full from 48 px), so from the overview (any preset) moon
  systems are clean dots and approaching a planet draws its system in. Long-tail orbits are drawn at 40 % of a
  featured orbit's opacity, so the swarm stays behind the story. Moon dots and names stay limited to the focus
  family (Markers, Labels); names rank featured moons first (`MOON_LABEL_BUDGET` 10: all 9 of Saturn's; fewer on a
  phone, #74, see Labels).
- **Moon distances** are the scale engine's `moonDistance` curve (see Scale), not a second model; moon sizes its
  `bodySize`, or in Poster `moonSize` (true to the planet's drawn size).
- **Card** (`ui/MoonSystem.tsx`, `ui/moonSystem.ts`): a planet's card lists its featured moons (a click flies
  there), "See the whole moon system" (`goTo` the planet with a shot fitting the outermost drawn orbit,
  `moonSystemShotDistance`, from 35 deg elevation) and the long-tail switch; a moon's card has "Read its story"
  (the authored description; moons have no dictionary entry) and a way back to its planet. The FocusPicker lists
  featured moons first. The card scrolls on wide screens instead of running off a 720 px projector.
- **Appearance**: every moon has its own surface map (see Moon surfaces, #37).
- **Tidal locking** is #13's (Rotation). Hyperion tumbles.
- **Performance budget** (a mid-range laptop, integrated GPU, 1080p): at most ~60 draw calls per frame by default and
  ~250 with All moons on, and no per-frame allocation. Moons drawn under half a pixel (`isDiscVisible`) and moon orbit
  lines faded out are neither drawn nor updated. Measured at 1280x720 in headless Chromium by counting WebGL draw
  calls (September 2026): overview 26 (All moons: 26), Jupiter 26 (All moons: 159), Saturn 37 (All moons: 184). The
  software-GL frame times there only compare views; the overview with All moons on is the slowest (about 4x the
  default overview) and is the one to profile first if a real laptop struggles.

## Moon surfaces (`data/moon-surfaces.json`, `scripts/gen-moon-surfaces.ts`, `scripts/lib/paint.ts`; #37)

Every moon has its own equirectangular map at `public/assets/textures/<planet>/satellites/<id>.jpg`; no moon but
the Moon wears the Moon's face. `data/moon-surfaces.json` is the single record of where each one comes from:

- **`sources`**: every image source with its title, full `credit`, a `short` credit for the moon's card, landing
  `url`, download `file`, `licence` + `licenceUrl` and a `note`. Only redistributable licences are allowed (public
  domain, MIT, or "No known restrictions" for Phil Stooke's maps archived in NASA's PDS, flagged for review).
  `pnpm build:data` writes the sources in use, with the bodies showing each, to **`src/data/credits.json`**
  (`imageCredits` / `creditById` from `@/data`, schema `ImageCredit`): the help page's credits (#43) read it.
- **`maps`**: real spacecraft maps (USGS Astrogeology mosaics, NASA/JPL Photojournal Cassini colour maps, the JPL/USGS
  Voyager 2 maps of Uranus's moons, NASA SVS for the Moon). `pnpm gen:surfaces` downloads each once into `.cache/`
  (gitignored), shrinks it (2048 px wide for the Galileans and Triton, 1024 for the rest), rolls it so the prime
  meridian is the centre column (`centreLonEast` 180 -> 0: the app's texture convention, see Rotation; the leading
  hemisphere of a locked moon lands on 90 W, tested in `bodies/surfaceAlignment.test.ts`), completes no-data areas
  (`fill`: push-pull brightness plus terrain borrowed from the other hemisphere, `fillGaps`), colours a grey mosaic
  from `darkHue` to `hue` or keeps `colour` of a colour map's (enhanced) colours, and sets the mean brightness from
  the geometric `albedo` (`albedoToLevel`, compressed so coal-dark Phoebe stays visible and ordered below Umbriel,
  Ariel and Enceladus). `unseen` marks moons partly never photographed (Uranus's five, Triton): the card says so.
- **`painted`** and **`families`**: moons no spacecraft has mapped get a painted surface from a recipe (pattern
  `cratered` / `smooth` / `haze`, `albedo`, `hue`, `darkHue`) and a `basis` saying what it rests on. The long tail
  is grouped by family (Himalia group, Carme group, Norse group, Uranus's inner moons, ...; every moon listed
  exactly once); a seed from the moon's id (`fnv1a32`) makes each member its own map with a small brightness jitter,
  so relatives look alike but never identical (tested). Colours err towards plausible and dull. Titan is `haze`: its
  orange haze as seen in visible light.
- Output: JPEG q80, 512 px for the long tail (~9 KB each), about 3 MB for all 183 moons. The generator also writes
  `data/moon-surfaces.built.json` (mean colour, width, bytes; a test holds the download budget). Rerun
  `pnpm gen:surfaces [--only id,id]` then `pnpm build:data` after changing the catalogue; the output is deterministic.
- **Loading** (`bodies/surfaceLoad.ts`): a moon's map is requested only once its disc is `SURFACE_LOAD_PX` (4 px)
  in radius on screen; until then, and while it loads, the moon is drawn in `appearance.color`. Planets and the Sun
  load as before. The default overview therefore fetches no moon maps.
- **Card**: `ui/SurfaceNote.tsx` under a moon's story says "Surface map: <short credit>", that part was never
  photographed and is filled in, that the surface is painted from what is known, or that Titan's is haze.

## Planet textures (`data/planet-textures.json`, `scripts/gen-planet-textures.ts`, `scripts/lib/planetTextures.ts`)

Every image under `public/assets/textures/` is accounted for: a moon's surface (Moon surfaces), a ring strip
(`data/rings/`, Rings), or an entry of `data/planet-textures.json`, keyed by its public path. A test
(`planetTextures.test.ts`) walks the folder and fails on any other file, so nothing of unknown origin can be added.

- **`sources`**: as for the moons (title, credit, short credit for the card, landing `url`, download `file`,
  `licence` + `licenceUrl`, `note`); only public domain and MIT. Real maps: SDO/AIA 304 Å synoptic map (the Sun),
  MESSENGER basemap and USGS colour relief (Mercury), USGS Magellan colour topography (Venus's Terrain view), NASA
  Blue Marble, Black Marble, clouds and GEBCO topography (Earth; the Oceans mask is the topography's sea level), the
  Viking MDIM 2.1 mosaic recoloured by NASA Ames and the MOLA colour relief (Mars), Cassini's PIA07782 (Jupiter),
  the Dawn/DLR mosaic (Vesta) and the New Horizons mosaic (Pluto, `turn`ed for #23's north-side pole); the
  small bodies' stand-ins (`asteroid.jpg`, `asteroid_dark.jpg`) are painted.
- **`textures`**: a `map` is read (`format`: a whole `image`; `tiff`, one overview page of a huge USGS TIFF read over
  HTTP byte ranges by `scripts/lib/tiff.ts`, so a 1 GB mosaic costs a few MB; `fits`; an ISIS `isis` cube, both in
  `scripts/lib/formats.ts`), turned so the prime meridian is the centre column (`centreLonEast`), then `keep`
  (as published), coloured from `darkHue` to `hue` at the brightness of `albedo` or `level` (after `power`), or made
  a mask (`below`). The Sun's synoptic map is built over a 27-day rotation, so its edges are blended (`seam`) and
  its never-seen poles mirrored in from 70° (`maxLat`, `mirrorPoles`). A `painted` texture is a moon-style
  `recipe` or cloud `bands` (`paintBands`: colour stops by latitude, zonal turbulence, `spots` for storms) with a
  `basis`: Saturn, Uranus and Neptune have no openly licensed global map, so they are painted after Cassini,
  Voyager 2 and Hubble photos (Uranus and Neptune in true colour, Irwin et al. 2024). Venus is painted as its
  visible-light cloud deck and `veiled`; its Magellan radar surface is the Terrain view in the dictionary.
- Output: JPEG q82 (Earth's day and night maps 4096 px, the rest 2048 or less), about 5 MB in all (a test caps it at 6 MB). `pnpm gen:surfaces
[--only earth,saturn]` regenerates (sources cached in `.cache/surfaces/`), then `pnpm build:data`.
- Build (`applyPlanetTextures`): every Sun and planet texture must be in the catalogue (else the build stops); its
  source joins `src/data/credits.json` ahead of the moons' sources (one entry per source, `bodies` listing all
  users), and the base texture sets the body's `surface` (`map`, `painted`, or `haze` when veiled).
- **Card**: `ui/WorldSurfaceNote.tsx`, the last line of a Sun or planet card: "Surface map: <short credit>", the Sun
  in ultraviolet light, painted bands, or Venus's clouds (strings `solarSystem.surface.{sun,bands,clouds}`).

## Photographs (`data/photos.json`, `src/data/photos.ts`, `src/i18n/photos.ts`, `src/primitives/photo`; #77)

What a camera saw, beside what the app draws. The pictures are **loaded from NASA's and ESA's servers at runtime**: none
is in the repository or served by orbitalia.app. The catalogue, `data/photos.json`, holds where each one is, whose it is
and under which licence; `src/data/photosSchema.ts` (zod) documents every field.

- **The record.** `photos`: `id`; `subject` (a body id or a craft id); `view`, `of` (a picture of it, from anywhere) or
  `from` (the camera stood on it or was at it, and looks at its ground, its sky or away); `kind`, `photo`, `mosaic` or
  `dot` (the subject is a point of light); `source` (library, the library's id, the picture's own page, and the address,
  pixel size and file size of a `thumb`, a `view` about 1,000 px wide and the `full` one); `credit` exactly as the agency
  writes it, a `short` one for the picture's corner, `licence`, `licenceUrl` and `licenceLine`, the exact line it was read
  from; `taken.by` (one of the ten craft by its id, else a maker named in the locales) and, when the agency says,
  `taken.date` with its `precision` (a release date never stands in for it); `place`; `fit`, `focus` and `marks` (named
  rings, in % of the picture). `places`: spots on solid ground (planetocentric latitude, east longitude 0 to 360,
  `priority`, and where the figures are published); several photographs share one. `none`: a world or craft without a
  photograph of it, `never-photographed` or `no-free-image`, with a note. Within a subject the order is the order they
  are shown in, and the first `of` is its **portrait**, the card's thumbnail: the whole world, recognisable at 56×44 px.
- **The two Junos.** The asteroid and the spacecraft share the id `juno`. In the catalogue `juno` is the asteroid and
  `craft:juno` the spacecraft (`craftSubject(craftId)`; every other craft is its plain id). `taken.by` is always the craft.
- **Licences: an allow-list** (`PHOTO_LICENCES`): public domain, CC0, CC BY 3.0 and 4.0, CC BY-SA 3.0 IGO and 4.0.
  Nothing with NC or ND, and not ESA's "standard licence". The licence is read on the picture's own page, never assumed
  from the site: a credit or caption that names a person, or says "©" or "image processing by", decides, and such
  lines hide at a caption's end. **Share-alike pictures are shown whole**, with credit and a link to the licence: no
  crop, no focus, nothing drawn into them (the schema refuses it). Every picture shows its credit, and one that is not
  in the public domain a link to its licence.
- **Servers: an allow-list** (`PHOTO_LIBRARIES`, `PHOTO_HOSTS`): `images-assets.nasa.gov`, `assets.science.nasa.gov` and
  `science.nasa.gov` (a captioned picture NASA's Image and Video Library lacks), `cdn.esahubble.org`, `cdn.esawebb.org`
  and `media.esa.int` (where the pictures on www.esa.int redirect to: record the final address). Nobody else is asked.
- **What counts as a photograph:** light from the real object, recorded by a camera or telescope. Stitched,
  colour-processed and false-colour pictures count when the agency's caption says so (then ours does too). Artist's
  impressions, simulations, radar maps, elevation models and renders do not. No recognisable faces (an astronaut behind a
  visor is fine), no picture whose subject is an agency's insignia.
- **Sizes:** `thumb`, `view` and `full` never get narrower in that order, `full` is at most 8 MB (`FULL_MAX_BYTES`) and
  **thumbnails are at most 100 kB** (`THUMB_MAX_BYTES`). Not less, because the smallest rendition in NASA's library is
  640 px wide: of 724 pictures looked up for the catalogue, 32 % have none of at most 50 kB and 4 % none of at most 100.
- **Every world and craft is accounted for.** `photoProblems` (`scripts/lib/photos.ts`, run by the build and by
  `pnpm test`) asks for a photograph `of` each of the 218 bodies and 10 craft, or a `none`. `pending` lists the ones
  nobody has looked for yet; an id that is covered must leave it, so it only shrinks, and with it empty the guard is
  complete. It is not part of the built file.
- **Words** (`src/locales/<locale>/photos.json`): `photos.<id>.{title, caption, alt, marks?}` (one value or one per
  reading level, plain text), `places.<id>`, `makers.<id>`. A mark with a `body` is named after it. A `dot` may have no
  words: `photos.dot.*` of `ui.json` make them from its name, the instrument and the year (no year at `simple`).
  `src/i18n/photos.test.ts` is the contract, `simpleLevel.test.ts` checks the simple texts.
- **Loaded on first use.** Neither the catalogue nor any words ride with the scene: `src/data/photos.json` and each
  locale's `photos.json` are chunks of their own, and importing the helpers below does not pull them in. A component
  calls **`usePhotosReady(wanted?)`** (`@/i18n/photos`) once a world is selected or approached: it loads the catalogue
  and the words of the reader's locale chain (their language, and English as the fallback), returns `true` when both are
  here, and `false` again after a switch of the language until the new words are. While it is `false` the lookups find
  nothing, so show nothing of the photographs; an id from a link (`photo=`) can only be judged once it is `true`. If the
  network fails it stays `false` and the next component that asks tries again. Outside React: `loadPhotos(i18n.chain)`.
  `e2e/photos.spec.ts` checks that the overview loads neither, and the help page no language but the reader's.
- **Reading it.** `@/data/photos`: `photosOf`, `photosFrom`, `portraitOf`, `placesOf` (by priority, each with its
  photographs), `noPhotoReason`, all by subject; `photosTakenBy` (a craft's id or its subject), `photoById`, `photos`
  (live bindings: read them when needed, do not keep a copy from before the load). `@/i18n/photos`: `photoText` (title,
  caption, alt, named marks) and `photoOrigin`, the line "who · where · when" as parts (the craft's id when a view can
  link to it; the date to its precision, `i18n.dateUTC`; a place or date that is not known is absent).
- **The picture.** `<PhotoImage photo size alt>` is the only thing that requests a photograph, and mounting it is what does:
  mount it once a world is selected or approached, never in the overview (`e2e/photos.spec.ts` checks that loading
  `/solar_system` asks nobody else's server for anything). It is lazy, sends no referrer and has its size from the data,
  so nothing jumps. **A picture that fails renders nothing**; `usePhotoStatus(photo, size)` (`loading`, `loaded`,
  `failed`, shared per address) tells the caller, who hides the frame or says that the picture could not be loaded;
  `photoStatus.retry()` lets failed ones load again. `photoFit(photo)` is the CSS for a box: cropped around the focus, or
  whole.
- **On a card (#78, `features/solarSystem/photos/`).** A world's card and a spacecraft's are the same to it: each calls
  `useCardPhotographs(subject)` and places `<PhotoThumb>` in its header and `<PhotoSection>` in place of its facts.
  - **The small picture** (`PhotoThumb`): the portrait at `thumb`, 56×44 px (44×44 on a phone held upright; px, so
    presenting does not grow it), a camera and the count of all its photographs. Until the catalogue is here, without a
    photograph, and when that one picture fails or is blocked there is no small picture, no way to open the
    photographs, and the card is as it was; the card opened again tries a failed one again.
  - **Groups are the tabs** (`groups.ts`, pure): `photoGroups(subject, i18n)` lists `{ id, label, photographs }`, for a
    world `of` and `from`, for a spacecraft `of` and `by` (#82, "Taken by Voyager 1": every photograph whose `taken.by`
    it is, `photosTakenBy`, a world's and its own alike, in the catalogue's order; the very entries the worlds' cards
    show, so nothing is stored twice). Each picture is there once: one of several worlds is an entry of each of them
    (Webb's Uranus of nine), the first by `source.id` stands for it, and a link to another opens on that one
    (`shownAs`). So the tab counts pictures. Another kind of picture is another entry there and nothing else. An empty group is
    left out, and one group draws no tabs. A photograph may be in two groups: it counts once.
  - **From a photograph to its spacecraft** (#82): in `PhotoOrigin` the name of one of the ten is `CraftName`, a button
    that chooses it as the spacecraft list does (`showCraft`: the layer on, its card, a step for Back) and can stand in
    any line that names a craft. Any other maker, and the craft on its own card (`card`), is plain text;
    there the line names the photograph's world instead (`worldToName`: "Voyager 1 · Earth · February 14, 1990"). Under a
    finger its 44 px are padding that its margins take back, so the line, a row of the sheet's grid at half, grows by
    nothing.
  - **The section** (`PhotoSection`): the picture in a 16:9 box as wide as the card (`PhotoFrame`: `photoFit`'s crop or
    whole on black), the title, `PhotoOrigin` ("who · where · when", with `ShowWhere` at its end for a photograph of a place, #79), the
    caption, for a `dot` the line that it is the best picture there is, and `PhotoRow`, 64×48 px pictures of the group as
    a radio group: the arrow keys move along it and go no further. `frame.ts` (pure) says where the picture and its
    `marks` lie in a box of any shape; a mark the crop cuts away is not drawn, one near the edge keeps its whole ring
    in the box.
  - **The licence** (`licence.ts`): over a share-alike picture nothing is drawn, no credit, no button (it keeps clear of
    them in its box; the small picture's camera sits under it); its credit and licence are a line right under it. Others
    have the short credit on the picture, and a link to the licence under the caption unless they are in the public domain.
  - **Larger** (`PhotoLightbox`): a Mantine modal with the `full` picture over the `view` one (which stays if the large
    one fails), whole, with the full credit, the licence and the picture's page. Full screen on a phone. It keeps the
    scene's keys from firing; Escape closes it and the focus returns to the button.
  - **Which photograph is on show** is `src/store/photos.ts`'s to know: `shown` (card and photograph, null while none is
    open), `last` (per card, so a card opens again where it was left) and `wanted`. To open a card on a photograph, go to
    its world and `want(id)`; `PhotoLink` unfolds it.
  - **In the address**: `photo=<id>` while one is shown, in place, no step for Back; it goes as the photographs fold or
    the world changes. On a spacecraft's card `craft=<id>` goes with it (#82, `photoCraftSearch`): a world's photograph
    is on two cards, and the address says which. On arrival `connectSimUrl` only asks for the photograph (`wanted`), and
    `CraftLink` chooses the spacecraft, after a tour's stop has selected its own world. The camera stays when the link
    says where it is: a view, `cam`, or a tour's stop (`craftOverView`), and every address the app writes does, so `cam`
    is written with a photograph even at the home shot a link leaves out otherwise (`keepShot`; not while it is only
    wanted, as a link that flies to a spacecraft has no camera yet). Any other link flies to the spacecraft
    (`craftFlownTo`), and `PhotoLink` waits for its card, or for whichever the viewer opens first. It judges the
    photograph once the catalogue is here: open on the card on screen, go to its
    world or spacecraft when the link names none, drop an id nobody knows or one that is not on the card named. A
    spacecraft's own photograph over another view without `craft` (`focus=jupiter&photo=<Juno's>`) brings its card back
    as well (`linkedPhotograph.ts`, pure). A photograph of a place turns its world there as well when the link has neither a
    `cam` nor a spacecraft's card (#79, `turnsToPlace`, "Photographs on the worlds"). Back to an entry that names a photograph asks for it again (the camera is the entry's), and so does Back
    to the start (#29) for the lesson's. When the header's picture fails, the choice and the wish are both given up
    (`giveUpPhotographs`), so no later world unfolds on nothing and the address is clean.
  - **No photograph**: `NoPhotographNote`, the last line of the facts beside where the surface comes from, says why
    (`noPhotoReason`).
  - Tests: `groups.test.ts`, `frame.test.ts`, `store/photos.test.ts`, `store/hud.test.ts`, `store/urlSyncPhoto.test.ts`,
    `e2e/photoCard.spec.ts`, `e2e/craftPhotos.spec.ts`.
- **Credits.** The catalogue holds credit, licence and page itself, and the help page lists every photograph from it (see
  Help page). They are not in `src/data/credits.json`, which the scene loads for its surface maps.
- **`pnpm check:photos [id or world ...]`** asks the servers, by hand, now and then and after adding pictures. It reports
  every entry, changes nothing and exits 1 when something is off. What it checks (`scripts/lib/photoCheck.ts`):
  - each size answers as an image with the recorded pixel size, and a file size within 10 % of the recorded one (not for
    the copies science.nasa.gov makes on request); a thumbnail is under its limit;
  - `licenceLine` stands word for word in NASA's record of the picture (its credit fields, its centre, its caption and
    title), or for the other libraries on its page, and not as a part of a longer credit ("…/SwRI/MSSS" does not stand in
    "…/SwRI/MSSS/A. Person"). A picture without any credit line is recorded with NASA's centre ("JSC");
  - for NASA's Image and Video Library only: the caption names no licence with NC or ND, no Creative Commons licence
    other than the recorded one (its terms, and its version where the caption gives one), and, when the record says
    public domain, none at all, no "©" and no "all rights reserved".

  It does not read a caption for "courtesy of" or "image processing by": that stays with whoever adds the picture. No
  test asks the network.

- **e2e.** Every spec imports `test` and `expect` from `e2e/support/test.ts` (ESLint refuses Playwright's own), which
  answers the image servers for every page with placeholders in the recorded shape, made on the spot (never an agency's
  picture), and with a 404 for an address the catalogue lacks. `e2e/support/photos.ts`: `blockPhotoHosts(page)` for the
  blocked case, `watchPhotoRequests(page)`, `watchForeignRequests(page, baseURL)`, `photoCatalogue`.
- **Add a photograph:** open its own page and read the whole caption; check that it is a photograph and that the licence
  is on the list. Add the entry to `data/photos.json` (worlds in the order of `bodies.json`, craft last; measure the
  sizes, never guess), take the subject off `pending`, and write its words in every locale with a simple variant where
  the standard text has a year, a number above 100 or a hard word. Then `pnpm build:data`, `pnpm test` and
  `pnpm check:photos <id>`.

## Rings (`src/sim/rings.ts`, `features/solarSystem/rings/`, `lighting/ring*.ts`; #12)

Driven by data alone: a body with `rings` gets them (Jupiter, Saturn, Uranus, Neptune), nobody else does.

- Placement: `rings/Rings.tsx` is a child of BodyMesh's pole-frame group (see Rotation), so the rings lie in the
  equator and follow the tilt, never the spin (Uranus's stand almost on edge to the ecliptic). The annulus is built in
  planet radii (`createRingGeometry`, 256 segments, outer polygon circumscribed, both edges cut exactly by radius in
  the shader) and scaled every frame by `frame.renderRadius(i)` like the sphere: `displayBodyLengthKm`, true
  proportion to the planet in every preset, never detached.
- Textures (`rings/ringTextures.ts`): the two strips are read once per ring system (`loadRingTextures`, cached, React
  `use`) and baked into 1-texel-high textures with hand-built mip chains: `color` = opacity-weighted mean colour (sRGB)
  - mean opacity in A; `peak` = the highest opacity over the footprint. The shader draws `max(mean, 0.6 * peak)`, so a
    ring a few km wide (Uranus's) stays a faint line at any zoom instead of averaging away.
- Optics (`src/sim/rings.ts`, ported to GLSL in `lighting/ringPars.ts`; keep in step): opacity is face-on; crossed at
  cosine `mu` to the pole it is `1 - (1 - opacity)^(1/mu)` (`slantOpacity`, mu >= 0.02). So a ring seen nearly edge-on
  is a dense bright line. Exactly edge-on the sheet covers no pixel: a rim at the outer radius (`RING_EDGE`, an open
  cylinder extruded `RING_EDGE_PX` = 1.5 px along the pole in the vertex shader, needs `uViewportHeight`) draws the
  line with the whole system's mean opacity and fades out once |cos| > `RING_EDGE_FADE` (0.03).
- Depth: the rings write no depth and sit `RING_DEPTH_BIAS` behind their plane in the log depth buffer, so the orbit
  lines of ring moons (coplanar) draw over them instead of dashing through.
- Lighting (`lighting/ringShader.ts`, `ringMaterial.ts`): the ring material spreads the PLANET's sunlight uniforms (the
  same objects) and adds its strips; transparent, `depthWrite` off, double-sided. A ring point is `p` = the local point x
  `radiusKm / drawnRadius` in scene axes; it gets `sunVisibility(p)` (the planet's moons) x the planet as a caster at
  the origin: the planet's shadow on the rings. The lit face is `RING_BRIGHTNESS`, dimmed toward `RING_GRAZING_LIGHT`
  as the Sun reaches the ring plane (equinox); the unlit face lets light through thin rings and stays dark behind
  dense ones (`RING_BACKLIT_DENSE`). Dark rings are brightened in the shader to `RING_MIN_LUMINANCE`, never in the data.
  "Always lit": lit from the viewer, no shadows.
- The rings' shadow on the planet: `createSunlitMaterial({ ringShadow })` sets `USE_RING_SHADOW`; the body shader
  intersects the ray from the surface point toward the Sun with the ring plane (the pole is the sphere's local +Y,
  which the spin leaves alone) and multiplies the sunlight by the slant transmittance of the mean opacity there
  (`ringShadowTransmittance`). Ringless bodies compile none of it, and neither do planets whose ring file says
  `"castsShadow": false` (Jupiter, Neptune): their rings are drawn far more opaque than they are (optical depth
  1e-6 to 0.1), so their real shadow is invisible and the exaggerated one drew dark lines across the planet.
- Faint rings: the same two ring files say `"faint": true` (`Rings.faint` in `src/data/schema.ts`: normal optical
  depth below 0.1; Uranus's narrow rings reach 0.3 to 2.5, Saturn's main rings more than 1). It is about seeing,
  not shadows: the camera's framing on a narrow screen does not back off to fit faint rings (#62, see "Framing
  what is free").
- Picking: the ring sheet is a real scene target, nearer than `BodyPicking`'s "empty space": a click on the rings is
  `activateBody(planet)` and hovering them hovers the planet, so a click on Saturn's rings never resets the view.

## Small bodies (`src/sim/comet.ts`, `src/sim/belts.ts`, `features/solarSystem/smallBodies/`; #23)

Dwarf planets, asteroids and comets are ordinary bodies (kinds `dwarfPlanet`, `asteroid`, `comet`): placed, scaled,
lit, labelled, picked and framed by the rules every body follows (the scale engine goes by depth, never by kind).
Only these kind rules exist, all additive:

- **The "Small bodies" layer** (`showSmallBodies`, off by default, `?smallBodies=true` while on; a HUD switch).
  `isBodyShown` hides small bodies and their moons (`isSmallBody` in `@/data`) while it is off, except the focus's own
  system: picking Pluto in the focus picker shows Pluto and Charon without switching the layer. The belts, the comet
  tails and the HUD legend follow the layer. Decision: the planets' overview stays exactly as legible as before; the
  small bodies are one switch (or one pick) away.
- Labels: tiers Sun, planets, dwarf planets, comets, then moons and asteroids (asteroids share the moons' budget).
  Orbit lines: an asteroid's only while focused or selected (`isOrbitDrawn`); colours per kind (`ORBIT_COLORS`).
  Markers: a colour per kind. Trails (#31): the Sun and the planets only. Picker: groups "Dwarf planets" (each with its
  moons), "Asteroids", "Comets"; Left/Right cycle within a kind. Card facts: small bodies are measured in our Moon, a
  distance with e >= 0.5 is a range (`sunlightRange`).
- Very elongated orbits (e >= `TRUE_ANOMALY_SAMPLING_E` 0.9: Halley, Hale-Bopp, NEOWISE) are sampled at uniform
  true anomalies (`bodies/OrbitLine.tsx`), so the hairpin round the Sun stays round; everything else is unchanged.

**Comets** (#23; checked against real comets in #55, findings and screenshots on that issue). `src/sim/comet.ts`
is the whole model, in true km, driven by each comet's observed `tail` data:

- **Activity** `cometActivity(tail, r)`: 0 from the comet's own `onsetKm` out (Hale-Bopp 13 AU, Halley 6, 67P 4.3,
  NEOWISE 3, Encke 1.63), 1 from its `fullKm` in, between them `(full / r)^4` lowered to start from 0 at the onset
  (`ACTIVITY_POWER`, fitted to Halley's tail lengths on its way in, 1985/86). `activityAt(orbit, tail, jd)` uses the
  distance `lagDays` earlier: Halley (11 d) and 67P (20 d) are more active after perihelion than before; the others
  are symmetric (Hale-Bopp's light curve was; NEOWISE's +4 d and Encke's changing asymmetry are too weak to model).
- **Lengths** `ionTailLengthKm`, `dustTailLengthKm`: the longest tail observed times the activity, so they grow and
  saturate at the observed length (Hale-Bopp's ion tail 148 million km; Encke has no dust tail, 67P no ion tail).
  True scale gets no minimum length: it stays honest (only the on-screen width has a minimum).
- **Direction**: `antiSunDirection` from the TRUE positions (the Sun direction of #22's lighting). The gas tail is
  straight along it. The dust tail is a syndyne: `grainOffsetKm` follows a grain of `DUST_BETA` (0.5) that left the
  nucleus with the comet's velocity, on its own Kepler orbit under (1 - beta) of the Sun's pull
  (`propagateState`, universal variables), so it curves back along the orbit, slightly far out and strongly at a
  close perihelion (NEOWISE). `dustAgeDays` picks the oldest grain for the tail's length; a unit test matches the
  grains against a step-by-step integration.
- `nextPerihelionJD` / `previousPerihelionJD`.

`smallBodies/cometTail.ts` draws it: the gas tail and the dust tail's 22 grains (`writeDustShape`, worked out again
only once the clock has moved `DUST_REFRESH_DAYS`, so a paused or slow clock costs nothing), every point mapped with
`mapTruePointKm` (the planets' rule and the anchored frames of #31): the tails point away from the drawn Sun in every
preset and are their true length at true scale. The coma's drawn radius is its true one (1e5 km x `comaGrowth`) as
drawn there, but never less than `COMA_NUCLEUS_RADII` (4) drawn radii of the nucleus, so it surrounds the enlarged nucleus
in every preset (the presets come from `SCALE_PRESET_IDS` in the tests). Each tail starts with a fade-in from the
nucleus's drawn surface and is at full strength from the coma's edge, where its length is counted from; a tail of
length 0 folds into the nucleus. Where those two lie in true km is solved, not extrapolated (`trueReachKm`, a few secant
steps from the 1e5 km probe's guess): Poster (#54) draws a nucleus so big that its surface lies millions of true km
out, where the drawn scale differs from the probe's by a few per cent. `CometTails.tsx` draws camera-facing additive ribbons (gas `#4d8dff`, dust
`#ffe2a8`; never thinner than 1.5 / 3 px; no wider at the start than the coma) whose opacity follows the activity
(`tailBrightness`, its square root) and a coma sprite (`comaGrowth`, its fourth root, for its size and glow, so the
head shows long before the tails, as Hale-Bopp's did beyond Jupiter; at least 3 px), for every shown body with `tail`.
`cometWatch.ts`: "Watch it pass the Sun" selects and centres the comet (fit: its perihelion distance around the
Sun, so the Sun is in the frame), glides to where it wakes up (its onset inbound, plus its lag; or stays,
mid-passage) and runs at the speed preset that shows the whole passage in about 90 s; comets returning after 2999
(Hale-Bopp, NEOWISE) replay their last passage. The card (`smallBodyText.ts`) gives the longer tail's true length,
"waking up" while it is under 100,000 km, and otherwise where the comet will wake up.

**Belts.** `src/data/belts.json` describes each belt by zones (the main belt's four between the Kirkwood gaps; the
Kuiper belt's plutinos, cold and hot classical belt and scattered disc). `src/sim/belts.ts` turns a belt into dots
once, deterministically (`seededRandom(hashSeed(id))`): a, e, |normal| inclination, random node, periapsis and phase,
mean motion from the parent's mass; `beltDotPositionKm` is the double-precision twin of the shader. `Belts.tsx`
draws one `Points` per belt; `beltShader.ts` solves Kepler per dot on the GPU (8 Newton steps), maps the true
position with the root's `orbitDistance` curve (its power law, plus an anchored curve's nodes and slopes as uniform arrays,
`BELT_SPLINE_NODES` 12, and its share; #54) and blends the anchored frames exactly like `applyReferenceFrame`
(`updateBeltUniforms` feeds the root's and anchors' drawn and true positions; a unit test re-implements the shader
in JS and matches `mapTruePointKm` in every preset and frame). 10,000 dots, no per-frame CPU work beyond a few
uniforms. Dots are `BELT_DOT_PX` (2.2 px) at 45 % opacity whatever the zoom: flying into the belt shows a sparse
scatter, never a rock field. The belt's name sits on its middle circle, centred there like an orbit's name, while
that circle is 70 px .. 1.2 viewports on screen: on the viewer's left, or where that is taken on the right, the far or
the near side or between them (`BELT_SPOTS`). It is part of the label layout since #74 (`smallBodies/beltLabels.ts`, ranked after the
planets' names; see Labels).

**Honesty in the HUD** (`SmallBodyNotes.tsx`, `smallBodyText.ts`, strings under `solarSystem.smallBodies.*`): the
overview card, while the layer is on, and the card of a belt member (semi-major axis within the belt's `extentKm`)
say what a dot stands for (`members.count / dots`: about 380 asteroids over 1 km), how far apart neighbours are
(`meanSeparationKm`, in Earth–Moon distances) and that the dots are drawn far too big; a comet's card says where it
is (falling in / heading out), its tail's true length and direction ("so now the tail goes first"), its next (or
last) perihelion, and offers the watch button.

## Floating origin

GPU positions are float32, so the render origin is the camera's pivot in display space:
`renderPos(b) = toUnits(display(b) - origin)`, computed in doubles every frame. The controls always target (0, 0, 0).
The canvas uses a logarithmic depth buffer. Orbit lines are rebuilt relative to the origin when it moves, so nothing
near the camera jitters.

## Store (`src/store/sim.ts`)

```
simTimeJD, timeWarp, paused, clock, lastTickMs    time; change only through the actions below
hoverId, showOrbits, showLabels, showMoons, showAllMoons (#17), longTailHidden (#54, the scale's), showMarkers, showOrbitLabels, showSmallBodies (#23)
...NavigationSlice
setTimeWarp(n), togglePause(), setPaused(b)       re-anchor the clock: nothing moves at the change
setSimTime(jd)                                    instant jump
travelTo(jd, durationMs?), setNow()               glide; arrival is clock.glide === null
tick(realMs)                                      SimClock only
WARP_PRESETS                                      speeds (plain numbers): 1x, 1 min/s, 1 h/s, 1 day/s, 1 week/s,
                                                  1 month/s, 1 year/s, 10 years/s
```

Anything positioned in time is a pure function of a JD, never of frames. In `useFrame` read `useSimStore.getState()`;
React UI subscribes with selectors, and reads the clock only through `useThrottledSimTime()` (10 Hz).

URL: `/solar_system?focus=io&sel=europa&cam=<az_el_dist>&t=<jd>&warp=<n>&moons=false&scale=trueScale` (`scale`: see
Scale presets). `smallBodies=true` while the small bodies are shown (#23, off by default), and so is
`spacecraft=true` (#70, the spacecraft layer of `useSpacecraftStore`, see Spacecraft). The layer switches `orbits`,
`labels`, `moons`, `markers`, `photoSpots` (#79) (`LAYER_PARAMS` in `urlSync.ts`) are written as `=false` while off; the orbit names,
off by default, as `orbitNames=true` while on, and so is `allMoons=true` (#17, the long tail of moons); `frame=<id>` while a body is held still (#31); `tour=<id>&stop=<n>` (and `autoplay=true`) while a guided tour runs (#28); `craft=<id>&follow=true` while a spacecraft is followed (#57, with `focus` naming the neighbourhood it is in); `photo=<id>` while the card shows a photograph (#78, see Photographs), with `craft=<id>` when it is a spacecraft's card (#82). Defaults (overview, home shot `0_45_1`, `warp=1`, a switch that is on)
are left out (the home shot not with a `photo`: #79, #82); a link without a switch turns it on. `simSearch.ts` drops invalid or blank values (never coerces them to
0). `useSimUrlSync()` runs once, in `<UrlSync />` rendered before `<Scene />`: it seeds the store before the Canvas
mounts (no `t` means the wall clock at mount), then writes back with `replace: true`, `t` at most once per second and
only while paused or at |warp| <= 60, and never while a birth date is entered (#26, see Birthday). A clock that only
shows "now" is not part of a view (#69): while it is live (`isLive`, `src/sim/live.ts`: 1x, within 2 minutes of the
wall clock) no `t` is written, so the untouched overview's link is a plain arrival (see "The first ten seconds")
and opens at the viewer's own now. Crossing that line writes at once, in place (a pause or a speed change as
always; a time travel away from now, or Now back to it, without waiting for the throttle), and a clock that goes
straight from now to a fast speed, where `t` is otherwise not mirrored, writes the moment it left, so a link taken
at 1 day/s keeps its date. `searchFromState` takes the wall clock as a parameter (pure, tested). The hook's body is `connectSimUrl` (the
router's history and `navigate` handed in), so `urlSyncLive.test.ts` runs the live bookkeeping (the crossing write,
a step holding it, the throttle while not live, a sleeping laptop) on a memory history. The arrival's
instructions (`light`, `birthday`, `sky`, `intro`, `look`), which the first `t` used to drop, are a reason to write of
their own (`holdsInstruction`), so a reload never acts on them again. A step (#46) is
written once at its end, as a new history entry (see "Back: the view history"). Once the address is another
page's (Compare, Help, the browser's back), while that page is still loading, nothing is written: a write then would
take the browser straight back to the solar system.
`?birthday=true` opens the birthday panel, `?sky=true` the sky tonight panel (#36; never written back); `?hunt=` the
scavenger hunt (see Scavenger hunt). `paused=true` (written
while paused, so a prepared moment opens standing still), `present=true` and `contrast=high` belong to #29 (see
Presentation; `presentationSearch` in `src/store/presentation.ts`, merged into the same write).

## Rendering and runtime contract (`src/features/solarSystem`)

Everything under the Canvas shares one mutable `SimFrame` through context, created once per Canvas, mutated every frame,
never causing re-renders:

```ts
// scene/simFrame.ts
export interface SimFrame {
	bodies: readonly Body[]
	index: ReadonlyMap<string, number>
	positionsKm: Float64Array // true positions (physics only)
	displayKm: Float64Array // display positions (what is drawn)
	displayRadiiKm: Float64Array // drawn radii, rewritten on a scale change
	originKm: Float64Array // render origin in display km, written by the camera director
	jd: number
	spinJD: number // spin time (see Rotation); written by SpinClock only
	scale: ScaleSettings // change with setSimFrameScale only
	scaleVersion: number // bumps on scale change; cache scale-derived geometry on it
	frameBlend: FrameBlend // anchored reference frames and their weights (#31), written by ReferenceFrameSync
	topIndex: Int32Array // top-level body (the root's child) of every body
	renderPosition(i: number, out: Vector3): Vector3
	renderPositionOf(id: string, out: Vector3): Vector3
	renderRadius(i: number): number
}
export function createSimFrame(bodies: readonly Body[], jd?: number, scale?: ScaleSettings): SimFrame
export function updateSimFrame(frame: SimFrame, jd: number, originIndex?: number): void
export function setSimFrameScale(frame: SimFrame, scale: ScaleSettings): void
export const useSimFrame = (): SimFrame // throws outside the provider
```

- Frame order: `SimClock` (`useFrame` priority -1) ticks the store and updates the SimFrame, `SpinClock` (-0.9) writes
  `spinJD`; the camera director
  (-0.5) writes the origin and the camera; everything else draws at the default priority and only reads.
- Per-frame writes live in exported plain functions taking the objects they mutate (`updateSimFrame`,
  `updateOrbitBuffers`, `fillMarkers`) to satisfy `react-hooks/immutability` without `eslint-disable`. No allocations
  in the frame loop.
- Canvas: `dpr={[1, 2]}`, logarithmic depth buffer, near 1e-5, far 1e9, fov 45 (`camera/framing.ts`), background
  `#0b0d12`. No three.js lights (see Lighting; the spacecraft models' own aside, #73); the Sun is unlit (`toneMapped={false}`). Bloom arrives in Phase 6.
- Bodies (`bodies/BodyMesh.tsx`): a group per body (the pole frame, see Rotation), scaling one of three shared unit spheres (64/32/16 segments for
  Sun and planets / moons / estimated moons) by the drawn radius; lazy sRGB textures behind a per-body Suspense; every
  body but the Sun uses the sunlit material (see Lighting).
- Rings: see Rings. A child of the body's pole-frame group, sharing its sunlight uniforms.
- Orbit lines (`bodies/OrbitLine.tsx`): 256 samples plus one anchor vertex written from the body's own position, so the
  line always passes through its body. Rebuilt on scale or large origin/parent moves; otherwise only the anchor updates.
  Use `LineBasicMaterial` on a raw `<threeLine>` registered with `extend({ ThreeLine: Line })` (without it any re-render
  throws). Not drei `<Line>`: it lacks logdepth and depth-fights. Headless SwiftShader drops the focused orbit in
  close-ups; not an app bug.
- Markers: one `Points` layer (4 px round dots, no depth test) so nothing vanishes at true scale; a dot hides once its
  body is wider than 6 px, and moon dots show only within the focused family (`isMoonDotShown`). The dots are drawn
  only; picking is `BodyPicking`'s (see Picking). Labels join the same picking (see Labels).
- Camera (`camera/framing.ts`, `camera/input.ts`): `minDistance = max(1.2 R, R + 2 near)` of the drawn radius, bodies
  framed from 6 radii (farther where the body or its rings would not fit, #61), the overview fits the drawn planetary
  system (the farthest aphelion plus that planet's drawn disc) x 1.3 from azimuth 0 / elevation 45, Poster tighter
  (`overviewFit`, see Scale), an upright screen tight from 65 deg (#61), all of it into the band a phone's HUD leaves
  free with the pivot drawn in its middle (see "Framing what is free"), a followed spacecraft from
  a fixed `CRAFT_FRAMING_DISTANCE` (a million drawn km; its closest dolly 100 km; #57). Orbit with
  left button or one finger; dolly with wheel, pinch (ctrl+wheel via `pinchAsDolly`) or middle button; pan with the right
  button, Shift + left, two or three fingers (see Re-centring). A point's zoom limits are its anchor's.
- Visibility: `isBodyShown(body, state)` is the one rule for meshes, orbits and markers (featured moons, the long tail
  only with `showAllMoons`; see Moons); hiding moons never hides the focus, hiding the small bodies (#23) never hides
  the focus's system.
- HUD (`ui/`, `dock/`, plain React over the Canvas, selectors only, never the SimFrame; where each piece sits is "HUD
  layout" below): `OverviewButton`, `FocusPicker`, `FrameMenu` (#31), `BodyInfo` (the focused view's card, see Picking),
  `TimeControls` (the time bar; `SpinControl`, the speed presets and Now in its popover), `CentreBadge` and
  `CentreMarker` (#15), `TeacherBar` (#29, the top-right corner: Present,
  Share, hide, then `SoundControl` (#32), Help (#43) and `LanguageMenu`; on a phone `MoreMenu` instead, #59), `EntryBar` (Tours, Layers → `SceneToggles`,
  Scale → `ScalePanel` (#21), Tools). Escape, the overview button and a click on empty space call `reset()`; the card's close button only clears the selection and hides the focused body's card (`useHudStore.cardClosedFor`) until another body is focused or selected, the camera staying put. The clock shows the locale's date format inside
  `<time dateTime="2026-09-24T10:35Z">`; warp labels come from the value (`ui/warp.ts` `warpParts`).
  Keys (ignored in fields and with modifiers): Space pause (the opening's own pause while it plays, #49), `+`/`-` next faster/slower preset (direction kept),
  ArrowLeft/Right cycle siblings (step the opening or a tour while one plays), M sound on/mute (#32); the presenter's keys (PageUp/Down, digits, letters) are #29's (see Presentation).
- Page (`index.tsx`): `<UrlSync />`, then `scene/Scene.tsx` (Canvas + `SimFrameContext`, `ScaleSync`,
  `ScaleTransition`, `ReferenceFrameSync`, `SimClock`, `SpinClock`, `HoverCursor`, `Bodies`, `OrbitLines`, `Trails`, `Markers`, `Belts`, `CometTails`, `LightFront`, `Labels`, `BodyPicking`, `CameraRig`,
  `HighlightTracker`, `SceneCapture` (#33), `SoundProbe` (#32), later `Effects`; then the `LabelLayer` beside the Canvas), `ui/BodyHighlight`, and the HUD.

## Picking: click a body to focus on it (`scene/picking.ts`, `scene/BodyPicking.tsx`; #16)

One invisible object (`BodyPicking`, a `<group>` with its own `raycast`) is the scene's only click and hover target;
meshes and marker dots have no handlers. Its raycast asks `pickBody` (pure, unit-tested) and always reports a hit: a
body, or "empty space" at `CAMERA_FAR`, so other clickable scene objects (nearer) still win and stop propagation. The
labels' own picking (#20) reports its hits at distance 0, so a label beats the body picker; a label tap goes through
`<Labels onActivate={activateBody}>`, the same action as a tap on the body, and a hovered label sets `hoverId`, so the
hover ring, name and cursor apply to labels too. The photographs' markers (#79) are buttons over the canvas: a click on
one never reaches the picker (see "Photographs on the worlds").

- **Disc**: the ray passes through the drawn sphere of a body drawn at least as big as the target; the nearest wins.
- **Generous target**: a body drawn smaller than `TARGET_RADIUS_PX` (mouse 12, pen 16, touch 24; by
  `currentPointerKind()` in `scene/tap.ts`) is hit anywhere within that radius of its centre, whatever its drawn size.
  A visible disc (radius >= 2 px) right under the pointer wins, then the Sun and planets beat moons, then the nearest
  edge; a small body in front of a big disc beats the disc, one behind it is hidden. Moons get a
  target only while their marker dot is drawn or their disc is at least 1 px (`hasGenerousTarget`), so a click into
  apparently empty space never flies to an invisible moon.
- **Click on a body** (`bodyClickAction`): `setFocus` (select + fly, framing 6 drawn radii, tracked); the focus after
  the camera was dollied beyond `REFRAME_DISTANCE` x its framing flies back to the close-up; the framed, selected
  focus does nothing. **Click on empty space** (`emptyClickAction`) **never moves the camera** (#47): leaving a body
  is always deliberate (the way out, Escape, or choosing another body). It only lets go of a body selected besides
  the one in view (`select(null)`; in the overview, a free view or while a body is held still, its card closes or
  gives way to the focused body's); the focused body stays selected, so its card stays and the planet filling the
  view never turns into a click target. Nothing on a near miss (within `NEAR_MISS_FACTOR` x the target
  radius of a drawn edge) or while a sequence (tour) runs. On a touch screen a tap with no such job hides the
  controls (#59, `present/skyTap.ts`, see "The phone's top row, More and a tap on the sky"); for that, a big disc's near miss is only one target
  radius off its plain edge (`isNearAnyBody`'s `discs`), a dot keeps the full one. While an Easy hunt clue is on screen (#52,
  `useHuntStore.assist`) the target radius is `EASY_TARGET_FACTOR` (2) times larger.
- **Only taps count** (`scene/tap.ts` `isTapEvent`, used by every clickable thing in the scene; the pure
  `createPressTracker` is fed by window listeners and unit-tested): the press may wander at most `TAP_MAX_TRAVEL_PX`
  (mouse 4, pen 8, touch 12) from where it went down at any moment, for as long as it is held. Never a tap: a press
  during which a second pointer went down (`isPrimary` false; the end of a pinch, one finger lifting after the
  other, or a tap beside a resting thumb), and the click that brought the window into focus (`isFocusPress`: the
  page had no focus at `pointerdown`, or the window's `focus` event came within `FOCUS_CLICK_MS` = 500 ms before the
  press or while it was held; the two arrive in either order). The camera director asks the same tracker
  (`isPressGrab`, #49): a press takes the camera only once it wanders past the allowance or a second finger lands.
- **During the opening** a tap anywhere on the scene pauses it instead and never reaches the picker, and the hover
  ring stays hidden (`intro/pace.ts`, #49).
- **Hover**: `hoverId` follows the pointer, but never for a finger or while a button is held (an orbit drag).
  `HoverCursor` shows `cursor: pointer` for click targets (`isClickTarget` = `bodyClickAction` is not `none`).
  `ui/BodyHighlight.tsx` renders a white ring with the body's name and "Click to fly there" around the hovered target,
  and an orange ring around the selected body while its disc is under 40 px; `scene/HighlightTracker.tsx` places both
  every frame straight on the DOM (`scene/highlight.ts` `placeRing`, `applyRing`), never through React state.
- **The focused view's card** (`ui/BodyInfo.tsx`): the selection, else the focused body; name, tagline, the first
  authored comparison, headline facts and a link to the dictionary entry (`ui/dictionaryEntry.ts`: Sun 0, planets
  1..8), "Compare with…" (#24), plus a close button (`reset`). Facts are comparative first (`ui/bodyFacts.ts`, `solarSystem.facts.*`): size in
  Earths (Earth and moons in our Moon), a planet's distance as sunlight travel time, a moon's as how many of its
  planet fit into the gap, the year in Earth years or laps per Earth year, the spin (#13's rotation period and tidal-lock note), weight relative to Earth; the exact
  number sits under each. In the overview or a free view the card is a hint that planets can be clicked. On phones
  (< 600 px) the card sits above the time controls with its facts folded behind a toggle.
- `window.__orbitalia.screenOf(id)` gives a body's screen position and drawn radius, and `.scale` the scale store, for
  the console and e2e tests.
- Building on it: #17 moons (focus is how they are seen), #18 fly (clicks call `setFocus`, which flies from a
  focused body; see Flights), #24 compare ("Compare with…" in the card's header, see Comparison),
  #28/#29/#34 (select or focus through the store).

## Labels (`features/solarSystem/labels`; #20)

Names are DOM text over the Canvas (crisp, translated through `@/i18n/bodies`, styled in `Labels.module.css`), laid
out in screen space every frame. Every text drawn in the scene goes through this one layout (#74): the bodies' and
orbits' names, the spacecraft's, the belts' and the light flash's label. Three parts share one `LabelBoard` created in
`Scene.tsx`:

```
layout.ts      pure: candidates, priority, placement, fading, picking (LabelLayout: typed arrays per slot)
project.ts     per frame: projects SimFrame drawn positions/radii through the camera, eligibility, then placeLabels
orbitAnchor.ts where an orbit's name goes (the orbit line's own samples, leftmost point on screen)
Labels.tsx     in the Canvas: the useFrame loop (layout, fade, write DOM) and the scene-picking hook
LabelLayer.tsx beside the Canvas: one <span data-body> per body (+ <span data-orbit> while orbit names are on)
board.ts       the DOM side: attach, measure (offsetWidth), writeLabels (transform/opacity only when changed),
               keepOutSelector / measureKeepOut (the panels names keep out from under)
activate.ts    what a tap on a label does (default: setFocus, the same as a tap on the body)
```

Slots: `0..n-1` are the bodies' names, `n..2n-1` their orbits' names (`orbitSlot`, `slotBody`), then one range per
`LabelExtension` (`fillLabelLayout(..., extensions)`, `<Labels extensions>`): the spacecraft's names
(`spacecraft/craftLabels.ts`, #35), the belts' (`smallBodies/beltLabels.ts`), the light flash's label
(`light/frontLabel.ts`) and the photographs' markers (`photoSpots/photoSpots.ts`, #79, the next section). An extension projects its own anchors after the bodies, sets their geometry, rank and
eligibility and appends them to the order; occlusion, sorting, placement, fading and the keep-out then treat them like
any body's name. Its element attaches to the board like the bodies' (`attachLabel`; `measureLabel` for a text that
changes by itself, such as the flash's clock, measured again only when the text's length changes: its digits are
tabular). Extension labels pick themselves (a craft's marker picking, the flash's
own button); the scene's label picking answers only for bodies.

- **Anchor:** `frame.renderPosition(i)` projected, offset by the drawn disc (`frame.renderRadius(i)` as an angular
  radius, at least the 2 px marker dot). Nothing has its own scale factor, so a label stays on its body in every
  preset and through preset changes.
- **Candidates** (`isLabelCandidate`): the Sun and planets always; moons only in the focus family (the marker rule),
  or while hovered/selected; hidden moons never (except the focus).
- **Eligible:** in front of the camera, not behind a nearer larger disc (`isOccluded`), not under a HUD panel
  (`isKeptOut`), and a moon of a planet that is still a dot (<= 24 px radius) at least 10 px clear of it
  (`isClearOfParent`): moons' names fade in as the camera approaches.
- **Priority** (`labelRank`): the light flash's label while a flash is out (`frontLabelRank`, above everything: the
  viewer just asked for it, and it holds the stop button), then the photographs' markers (`spotRank`, #79), then hovered, selected, focus, then Sun, planets, the belts'
  names (`beltLabelRank`), the other bodies (dwarf planets,
  comets, moons), larger first within each tier, then the spacecraft's names, then the orbits'.
- **Placement** (`placeLabels`): greedy in priority order; 8 positions round the disc (right, left, below, above,
  diagonals; last frame's side first; the flash's label tries above the front first, where it always sat), never on
  its own disc, inside the viewport, never over another label or a HUD panel, first try clear of every dot (<= 24 px),
  else only of labelled ones. A name centred on a line has spots instead of sides (`LabelLayout.centred` = how many,
  `spotX/Y`, `spot`; `MAX_LABEL_SPOTS`), tried the same way, last frame's first: an orbit's one, a belt's eight along
  its circle (the viewer's left, right, the far and the near side, then the four between; a spot behind the camera or
  under a panel is NaN). So "Asteroid belt" no longer lies on the Sun's name with the small bodies on, nor "Kuiper
  belt" on Haumea's, and both still show. The keep-out (`setKeepOut`, re-read every 0.25 s, `keepOutSelector`) is every HUD
  `.panel`, everything in the dock whatever its own class (`[data-dock] > *`: the birthday and sky-tonight panels
  bring their own styles; #74 found Neptune's name half under the birthday panel) and the whole of a phone's sheet.
  Only a `pinned` label, the marker of the open photograph (#79), stays with a panel's edge over it.
  No free position: hidden. 2 px hysteresis against flicker (a shown label survives that much overlap where it is;
  one that appears or moves to another side needs that much clear space); 0.2 s fades (`fadeLabels`).
- **Density:** at most `MOON_LABEL_BUDGET` (10) moon names at once (featured moons first, then largest; #17); the hovered, selected or focused
  moon and moons drawn >= 8 px radius are extra. Orbit names rank after every body name and share the moon budget; a faded-out moon orbit (see Moons) gets no name.
  **By screen size** (#74, `labelDensity(width, height)` into `layout.density` once per frame, from the screen's
  area, not the size class, so a phone sideways counts as upright): from `FULL_DENSITY_AREA_PX` (800,000 px², about a laptop's browser window, 1280 x 625)
  up every name above shows, exactly as before. Below it the moon budget shrinks with the area
  (`round(10 x area / 800,000)`, at least 2): 3 at 360 x 640, 4 at 390 x 844, 10 again on a 768 x 1024 tablet. A
  screen under `SMALL_SCREEN_AREA_PX` (500,000 px²: every phone, the largest 430 x 932 included, no tablet) also names
  the orbits of the focus's family only (`isOrbitFamily`: the focus, its moons, and for a moon its planet and sister
  moons; in the overview every orbit round the Sun) and at most `SMALL_SCREEN_CRAFT_NAMES` (2) spacecraft besides the
  selected, hovered or followed one, the nearest to the focus (or the followed craft) first; a craft named last frame
  keeps its name unless another is more than 10 % nearer (`CRAFT_PICK_HYSTERESIS`), so two at about the same distance
  do not swap; the rest fade out beside their markers.
- **Size:** CSS, relative to the viewport (planets 13..19 px, moons 12..16 px, orbits 11..15 px), never the zoom.
  Light text with a dark multi-layer halo for contrast on black space and bright planet faces alike; the Sun
  and moons take their marker colours, the selection is orange, hover underlines.
- **Picking:** the layer is `pointer-events: none` (drags and wheel zooms that start on a label still reach the
  camera). `Labels.tsx` adds a `<group raycast>` that hit-tests the label boxes (`pickLabel`, 3 px slack) and reports
  a hit at distance 0 with `index` = body index, so labels win over what they are drawn over and share the markers'
  hover, cursor and tap (`isTapEvent`) handling. `<Labels onActivate>` is the hook for #16 (`activateBody`).
- **Switches:** `showLabels` (the Labels switch; `setShowLabels(false)` hides every name at once, e.g. for #30/#33,
  the belts' names and the flash's label included since #74: the flash's clock and stop button stay in the light
  chip and panel; the layout still runs for the photographs' markers, which are no names, with
  `LabelFrameState.showLabels` false, and an extension that holds names shows none then), `showOrbitLabels` (Orbit names; needs orbits and labels on).
- **Pictures** (#52): while an Easy hunt clue is on screen (`useHuntStore.assist`) the Sun, the planets and the
  featured moons of the planet in view carry their `ui/BodyPicture` before the name (`labelPicture`; the text in a
  `[data-label-text]` span, which the postcard reads), and the layer measures again.
- **For later issues:** `[data-body=<id>][data-visible=true]` marks a shown name (tests, tours); a feature that
  needs a body named can select or hover it (top priority). A new text in the scene is a `LabelExtension` with slots of
  its own (`Scene.tsx`), never a free-floating element: e2e/sceneNames.spec.ts and the overlap guard (#76) check that
  no two names overlap on a phone.

## Photographs on the worlds (`features/solarSystem/photoSpots`, `src/store/photoSpots.ts`; #79)

Fly close to a world and its photographs stand on the ground: for each place of the catalogue (`placesOf`, see
Photographs) a round thumbnail on a stem whose foot is the exact point. A click opens the photograph beside its place.

```
place.ts          pure: (body, latitude, east longitude, spin) -> direction; then through the camera -> screen point, facing
rules.ts          pure: when markers show, with every number named; which worlds can have any (canHaveSpots)
photoSpots.ts     per frame: the LabelExtension that stands the markers on their points, opens, moves and closes the panel
panelPlace.ts     pure: where the panel stands beside its marker
PhotoSpotLayer.tsx beside the Canvas: one button per place, in a label slot; loads the catalogue once a world is in focus
PhotoPanel.tsx    the open photograph: PhotoFloat (beside its place) or PhotoDockSlot (the dock, a phone's sheet)
panel.ts          which of the two (panelFloats: at least 700 x 560 px), and the floating panel's element and size
passToScene.ts    a drag, a pinch or the wheel that starts on a marker goes on to the canvas
showPlace.ts      showPhotoPlace(photoId, { open, instant }): turn the world to a photograph's place and open it; showLinkedPlace
ShowWhere.tsx     "Show where", the button on a card's photograph (#78)
```

- **The point.** `placeDirection` goes through the same pole frame and spin angle `BodyMesh` turns the map by
  (`bodies/orientation.ts`), read at the frame's `spinJD`, never at the clock's `jd`: a place stays on its spot of the
  map in every spin mode. Longitude 0 (the centre of every map) is the sphere's local +X, 90° east is -Z, north +Y.
  `place.test.ts` pins Olympus Mons and Gale Crater against Mars's map and the Apollo 11 site facing the Earth.
  **Pluto** is published by the pole the app holds as its south (its map is turned by 180° to match,
  `scripts/lib/iau.ts`): `onTheMap` converts. `placeOnScreen` also gives `facing`, the cosine between the ground's
  "up" and the line to the viewer: 1 in the middle of the disc, 0 on its edge.
  `window.__orbitalia.placeScreenOf(body, lat, lonEast)` is the same for the console and e2e.
- **Which worlds** (`canHaveSpots`): one with ground (never the Sun or a giant planet, whatever the data says) whose
  longitude 0 the app knows, from the IAU's pole and prime meridian or because it is locked to its planet
  (`hasKnownMeridian`). **Eros, Bennu, 67P and Arrokoth get none**: their shape is drawn turned some way or other, so a
  marker would stand on the wrong ground. Their photographs stay in the card. (Of the worlds with places in the
  catalogue that is Eros alone; `rules.test.ts` holds the list.) Ceres has its markers: its pole and meridian are
  published, so each stands in the right direction, though the ground drawn under it is a painted stand-in
  (`asteroid.jpg`) and not its own. Titan's stands on its haze.
- **When** (`rules.ts`): the switch is on and the world is the one in focus (`view.kind` is `body`), and
  - its disc is at least `SPOT_MIN_DISC_SHARE` (0.26) of the canvas's height in radius, on a screen held upright
    `SPOT_MIN_DISC_SHARE_UPRIGHT` (0.225), and never under `SPOT_MIN_DISC_PX` (120 px). A share, because the framing a
    world opens with is one: 155 px on a 1366 x 768 laptop, where markers come from 200 px, and 170 px at 390 x 844,
    where they come from 190. So they never show by themselves, and a modest zoom brings them;
  - the place faces the viewer: gone below a `facing` of 0.15, whole from 0.4, fading between;
  - it is drawn turning at most `SPOT_MAX_TURN_DEG_PER_S` (3°), measured on the drawn angle, so fast clocks, date
    glides and the spin modes all count;
  - nothing else has the screen: the opening, the quick look, a hunt's clue (a marker could give its answer away).
    While the camera moves they dim with the rest of the interface. A moon passing in front hides them.
- **Never a crowd:** `LabelDensity.photoSpots`, five at once and three on a small screen, by the catalogue's
  `priority`, in a budget of their own (`BUDGET.photoSpots`), and never over each other or a name. They rank before
  every body's name: a marker stands on one point, a name has eight sides. The one that is open comes first and is kept
  while it is in sight. At most `PHOTO_SPOT_SLOTS` (16) places per world have a slot. The board owns a slot's opacity, so
  the fade at the disc's edge is a CSS variable (`--spot-fade`) on an element inside it.
- **The thumbnail** is the place's first picture that may be cropped (`thumbnailOf`: a share-alike one is only shown
  whole), asked for once its marker has been on screen (`seen`), so nothing is requested from afar. Without one, or when
  it cannot be loaded, the ring holds a camera.
- **Clicks.** A marker is a button over the canvas: a click opens its photograph (the open one's closes it) and
  reaches neither the picker nor the sky's tap. Only taps count (`isTapClick`). A drag, a pinch or the wheel that starts
  on one moves the camera as it does beside it; the browser's own drag of a picture is prevented, which would end it.
- **Beside its place** (`PhotoFloat`; laptops and tablets): a `DockPanel` 320 px wide on the side of the marker away
  from the middle of the disc, on screen and clear of every panel of the interface (`placePanel`, the names'
  `keepOutSelector`), moved with the place every frame. It is no dock panel: one of the dock's stays open beside it
  unless it stands in the way, then it closes; one opened later that leaves no room closes the photograph. Names
  make way for it (`setMovingKeepOut`, written every frame, as the other panels are only measured now and then).
- **In the dock** (`PhotoDockSlot`; phones and small windows): one of the dock's panels (`DOCK_ENTRIES`, `photo`), on an
  upright phone the sheet's, in the card's place; × brings the card back. There the arrows stand beside the
  picture and its height follows the screen's, so picture, arrows, credit and count are in view at half height.
- **It closes** with × and Escape (Escape closes it first and only then is the way out), by another marker, with the
  switch or the world (`PhotoSpotLayer`, also when the names are off too and no frame looks after the markers), and once
  its marker has been gone for `OPEN_GRACE_MS` (700 ms: turned away, a fast clock, a zoom out), the time the camera is on
  its way not counted. A zoom out means a disc under `OPEN_SPOT_DISC_SHARE` (0.65) of the limit. In the dock it means the
  camera's distance, over `OPEN_SPOT_DOCK_DISTANCE` (1.2) of the default framing: a phone's sheet pulled up makes the world
  much smaller (#61) without the viewer having zoomed, so there the photograph stays and only its own marker with it.
- **What it says:** the place and its coordinates (not at `simple`: figures past 100), the picture by its `fit`, the short
  credit and, unless it is in the public domain, a link to the licence under it (never in the picture), the title, the whole
  caption (its second sentence often says how the colours were made), who and when; "1 / 3" and arrows for several. One of
  the app's spacecraft is a `CraftName` there (#82): pressed, it flies to the craft, which closes the photograph with its
  world; in the dock it is closed at once, as the craft's card opens under it and not every craft can be flown to.
- **State.** The switch is a layer like the others (`showPhotoSpots` in the sim store; Layers → Photographs; on by default,
  `photoSpots=false` in a link; a tour records and restores it and a stop can set it, `layers.photoSpots`). What is
  open, the wish to be shown a place and the thumbnails asked for are in `usePhotoSpotsStore`.
- **Showing a place** (`showPhotoPlace`): switches the layer on, pauses a clock that spins the world too fast, turns
  the camera to straight above the place (`shotOver`; at 0.55 of the default framing, where markers show on every
  screen, or as near as it already is) and opens the photograph: beside its marker once the camera is there and the place
  in sight, in the dock at once, so a phone's sheet goes to half and leaves the turn in view. It does not wait for the
  layout to place the marker: on an upright tablet the place ends up 12 px beside the open card, whose edge drops the
  marker's box. Open, it is `pinned` (`LabelLayout`): drawn while its point is in sight though a panel's edge lies over
  its picture, there without its name, which the photograph's panel has. No step of the view history unless it goes to another
  world. Two things ask for it:
  - **"Show where"** on the card (`ShowWhere`, at the end of a photograph's line): for a photograph of a place on a world
    that has markers, nothing otherwise (`spotOfPhoto`). On an upright phone only at the sheet's full height: at half the
    line has no room for a finger's button. The photograph takes the sheet there, and × brings the card back.
  - **A link** with `photo=<id>` (`showLinkedPlace`, called by `photos/PhotoLink.tsx` as the card opens on it; also a reload
    and "Back to the start"), when the layer is on, its world is the one in view and no tour runs. **With a `cam`** for
    that world, or with a spacecraft's card (`craft=<id>`, #82), the view comes back as it was shared, as it does on Back:
    the camera and the clock stay as the link has them, and the photograph opens beside its marker only if its place is
    in sight once they have arrived (facing, close, slow, not under a panel); if not, the wish is dropped, so it never
    pops up later. **Without one** (`turnsToPlace`; `turns` in the photos store) the world turns to the place, in one
    jump like the rest of a link, and the photograph opens. The address therefore has a `cam` with every photograph on
    show, also the default framing it leaves out otherwise (`keepShot`): only a link made by hand turns the world. Where
    the photograph would open in the dock the card keeps its place either way.
- **Tests:** the pure files have theirs; `e2e/photoSpots.spec.ts` holds the markers to their places on a laptop and a
  phone, after a turn by hand too.

## Time controls (`features/solarSystem/ui`; #14)

Everything goes through the clock actions of #9; nothing here touches the clock directly.

- `TimeControls.tsx`: reverse / pause / play as one group with exactly one pressed (`aria-pressed`); reverse and
  play un-pause and set the sign of `timeWarp` (`withDirection` in `ui/warp.ts`), pause keeps speed and direction.
  The speed presets (a SegmentedControl, a Select below 720 px) set the magnitude and keep the direction: each
  step multiplies the speed, so the row is the non-linear scale. A speed that is no preset (from a URL) is shown as
  an extra item.
- `TimeTravel.tsx`: the HUD date is a button opening "Travel in time": named moments (`ui/moments.ts`, ids and UTC
  instants; the text is in the locales under `solarSystem.time.moments.<id>`) and a `@mantine/dates` calendar
  (`DayPicker.tsx`, loaded lazily; 1000-01-01..2999-12-31, a picked day is reached at 12:00 UTC). Every label of the calendar comes from `Intl` in
  the active format locale (`calendarLabels`, `firstDayOfWeek` in `ui/timeTravel.ts`), so a new locale needs no
  date locale data. Both use `travelAndStop(jd)`: pause, then `travelTo` — the glide lands paused, so the moment
  stays on screen and its `t` goes into the link. Tours (#28) and birthdays (#26) should reuse it.
- **On an upright phone** (#60, `sheet/TimeChip.tsx`) the time bar gives way to the time chip above the sheet: play
  or pause, then the speed with a short date, which opens `TimePanel` (a `DockPanel`, so one at a time and at half
  height) holding `TimeSheetControls`: reverse / pause / play, the date (time travel), the notes, then
  `TimeSettings` (Now, the speeds, the spin) inline. The chip carries the keys (`useTimeKeys`: Space, +, -) in the
  bar's place, so they never act twice. Hiding the controls hides the chip; at full height it tucks into the
  sheet's strip, its date left out so it clears the handle.
- **The date keeps its width** (#71), so the buttons beside it never move while time runs. The time bar and the
  time chip show `formatClockUTC` (`src/i18n/format.ts`): the date with a two-digit day where the month is a word
  ("01. Mai 2026", "May 01, 2026"; Czech, whose month is a number, keeps "1. 5. 2026"), split before the hour.
  Its least width is the locale's widest date of the year (`clockWidths`: every month on the 28th at 23:59,
  worked out once per format locale) in `ch`, which is exact in the monospaced font the date uses: every glyph a
  date has there (digits, letters such as "ä", "é", "û", punctuation, spaces) is as wide as "0", and Chromium
  rounds `ch` up, never down. The time bar sets it on the whole; on a phone (the date over the time) the date and
  the time each get their own; the chip's short date the date's. Years outside 1000–9999 and years BC may still
  widen it once. Sentences, cards and the postcard keep `formatDateTimeUTC` ("May 1, 2026"). `e2e/timeBar.spec.ts`
  opens paused links on short and long dates in every language and finds the buttons within a pixel.
- `TooFastHint.tsx` / `ui/tooFast.ts`: the wagon-wheel warning. When the fastest body in view (planets, plus the
  focused family's moons while shown) laps more than a sixth of an orbit per drawn frame (`TOO_FAST_LAPS_PER_FRAME`,
  frame rate measured by `useFrameRate()` from the ticks), a line under the presets names it and its laps per second.
  Nothing is capped or hidden in the scene; positions stay true.

## Spacecraft (`features/solarSystem/spacecraft`, `src/sim/spacecraft.ts`, `src/data/spacecraft*`; #35)

Ten real missions: Voyager 1 and 2, Pioneer 10 and 11, New Horizons, Cassini, Parker Solar Probe, JWST, Juno,
Europa Clipper. They are not bodies (no mass, radius or orbit elements in `bodies.json`) but points placed through
the scale engine like any other non-body object.

**Data.** `data/spacecraft.json` is the curated source: Horizons id, launch, data range, mission end (`null` while
operating; `silent` = still flying unheard, `destroyed` = gone), events (flybys, orbit insertions, the heliopause...),
forced centres (JWST stays Earth-centred) and orbit phases (drawn as a local track). `pnpm build:spacecraft`
(`scripts/build-spacecraft.ts`, pure parts in `scripts/lib/spacecraft/`, tested) needs the network once; Horizons
responses are cached in `node_modules/.cache/orbitalia-horizons`. It writes:

```
src/data/spacecraft.json              the catalogue (+ flyby times and distances from the data), a few kB, eager
src/data/spacecraftTrajectories.json  craft id -> segments (compact, .prettierignore), ~0.5 MB, loaded on demand (#73: the
                                      first time the layer is shown or the spacecraft list opened, never on a visit without a craft)
src/data/spacecraftCheck.json         dropped Horizons states with their tolerance, for the unit tests only
```

- Source: NASA/JPL Horizons (https://ssd.jpl.nasa.gov/horizons/), geometric states, ecliptic and equinox of J2000,
  km and km/s, UT time tags; reconstructed from tracking where flown, Horizons' predictions beyond (the
  Voyagers' solution is fitted to tracking up to 1992 and extrapolated since; the Pioneers' likewise).
- Coverage: from launch (the first Horizons state, minutes after lift-off) to Voyager 2099-12-31, Pioneers and
  New Horizons 2049-12-31, Cassini 2017-09-15 (entry into Saturn), Parker 2029-12-31, JWST 2031-09-20, Juno
  2028-09-30, Europa Clipper 2030-04-12 (Jupiter arrival). Outside that range a craft is not drawn and the panel
  says so ("not launched yet", "no data for this date").
- Sampling: daily Sun-centred states; within 1.5 Hill radii of a planet, planet-centred states (hourly); wherever a
  step turns the craft more than 0.2 rad around its centre, denser states down to 1 minute (perijoves, perihelia,
  launches). Samples that cubic Hermite interpolation (`src/sim/hermite.ts`, position and velocity) rebuilds within
  max(1 km, 1e-3 x distance from the centre) are dropped: about 8,000 of 615,000 states are kept.
- Accuracy: the interpolation tolerance above against Horizons (tested with the check points), plus Horizons' own
  uncertainty (arcseconds for the Voyagers today; "historical purposes" quality for the Pioneers). The planets come
  from the app's Kepler model (a few 0.1 deg off JPL), so near a planet the craft is placed relative to the MODEL
  planet: a flyby passes the drawn planet at its true miss distance (Voyager 2: 29,240 km from Neptune's centre).

**Placement (`src/sim/spacecraft.ts`, pure).** A trajectory is segments of states relative to a centre: the Sun
(the root) or a planet (a direct child of the root). The TRUE position at `jd` = centre + interpolated offset;
inside a planet segment's inner radius (1 Hill radius) only it counts, beyond its outer radius (1.5) only the Sun's,
between them the two blend by a smoothstep of the distance. Readouts (distances, signal time = distance to Earth /
c, speed relative to the anchor) use the true positions. `craftPhase`: `planned` before launch, `active`, then the
mission end's kind. `craftStateAt` is the one function that places a craft (the marker, every path vertex, a
camera that follows one, #57): true position and drawn position.

**Drawing a planet passage (`src/sim/flyby.ts`, pure; #56).** Away from planets the drawn position is the true one
through the Sun-centred map (`displayOffset` with `orbitDistance`). Near one the two maps disagree: the planet is
drawn far bigger than the Sun-centred map draws its neighbourhood (100 to 800 times in Everything visible, up to
13,000 in Poster), and mapping the planet-centred offset with the moon curve alone bent straight legs into a V and
kinked where the maps met. So each passage (`CraftEncounter`: a flyby, a departure from Earth after any parking
orbit, an arrival into orbit, or a forced centre like JWST's) is drawn as a copy of its osculating hyperbola:

- Shape: the drawn curve follows the true direction of motion point by point under a local stretch: the planet's
  scale (`k`, the moon curve's factor at the closest approach, so it is drawn where the moons' orbits are drawn,
  on the right side of each) near the planet, relaxing to the Sun-centred map's far out, whose part of the legs
  goes through the map itself (not its linearisation: Poster's anchored curve changes its local scale too quickly).
  So the drawn flyby turns by the true angle, passes closest at the true instant, and its legs end up where the
  Sun-centred map draws them. Integrals of the shape and pace weights along the hyperbola are tabulated once per
  trajectory (`FlybyTable`); a scale only rescales them (`prepareFlyby`, memoised per encounter and scale).
- Pace: the drawn craft travels its (much bigger) drawn curve at about the speed the Sun-centred map gives it, so
  time near the planet runs slower for the drawing (in slow motion; moons keep the clock's pace). Without this the
  path in the Sun's frame showed the planet-centred turn and then a turn back (hooks; a zigzag for Parker braking
  at Venus). `drawnPhaseAt` gives the true instant the drawing shows.
- Window: a passage owns the time until the craft is as near the next planet in Hill radii, at most 0.4 of its
  orbit around the Sun (Parker's windows would span several). If the slowdown would put the drawing out of step
  by more than a quarter of that, the passage is drawn more compactly (a tighter but still smooth turn), then
  the legs catch up by running up to 5 times faster than the craft for a while, and only then is the slowdown cut.
  That is Poster's case (its windows are short for planets drawn that big); the other presets need none of it.
- Hand-over: the rest (the drawn flyby's breadth, any lag) blends into the Sun-centred placement by a smoothstep of
  the drawing's distance, from where the slowdown is over and the Sun-centred map draws the leg two breadths clear
  of the planet (a search through the map) to the window's edge. Bound phases (a parking orbit, the orbits after
  an insertion, JWST) are drawn like moons, with the moon curve in real time, as the local track is.
- At true scale every stretch is 1: the drawing is the true path. Tested over `SCALE_PRESET_IDS`
  (`src/sim/flyby.test.ts`, `src/data/spacecraft.test.ts`): the bend within 2 degrees, the closest approach the true
  one scaled (outside the drawn planet, on the right side of every featured moon's drawn orbit), no turn the
  Sun-centred map's drawing of the same path does not have (curvature x distance from the planet under 10; a
  few Poster passages, short windows for planets drawn that big, are allowed tight bends up to 40), and no jump
  where a segment or a passage begins or ends.
- Known limits: an arrival keeps the real near-cusp of its heliocentric path (Juno's speed round the Sun nearly
  vanishes as Jupiter overtakes it); in Poster the Sun-centred map itself puts a craft months from a planet inside
  its drawn moon system (Voyager 2 a year after Jupiter, Parker's later passes of Venus, which are not flybys); a
  craft's meeting with a moon (Voyager 1 and Titan, Voyager 2 and Triton) is not drawn at the drawn moon, which
  runs at the clock's pace while the drawing slows.

**Scene.** `Scene.tsx` creates a `CraftFrame` (`spacecraft/craftFrame.ts`) beside the SimFrame; `SpacecraftScene`
updates it at `useFrame` priority -0.9 (after SimClock, before the director) and draws:

- markers (`CraftMarkers.tsx`): 9 px cyan diamonds with a dark rim (bodies are round dots), dimmer for a silent
  craft; hidden near a planet that is still a dot until 10 px clear of it (the moon-name rule), unless selected or
  hovered; angular picking; 12 px pick radius (smaller than #16's finger target, so a tap beside a planet stays the planet's), out to a model's core radius on screen where one is drawn (#73, see "Models in the scene"); hover shows the pointer, a tap selects. A diamond fades out as its craft's model fades in (RGBA colours, `CraftFrame.modelBlend`).
- models (`CraftModels.tsx`, #73): NASA's model of the craft wherever it would be seen; see "Models in the scene" below.
- paths (`CraftPaths.tsx`, for the selected and hovered craft, or all with "Show every path"): the cruise path in
  the Sun's frame with each vertex placed where the planets were at that time (rebuilt on a scale change; extra
  vertices along each drawn passage, `flybyPathTimes`), bright
  up to the craft and dim beyond; during an orbit phase (Cassini, Juno, JWST) a local track of +-`trackDays`
  around where the planet is now instead; milestone rings at the events on the selected craft's path.
- names: a `LabelExtension` (`craftLabels.ts`) owns the label slots after the bodies' and orbits'
  (`labelSlotCount(n)` on) and joins #20's layout pass, so craft names obey the same placement, keep-out, fading
  and collision rules and never overlap a body's name. Rank: hovered craft first, selected above any body, else
  after every body and before orbit names. `SpacecraftLabelLayer.tsx` renders `<span data-craft>` into the shared
  board (cyan text); the marker's raycast also picks the names. On a phone (#74, `labelDensity`) only the selected,
  hovered or followed craft and the two nearest the focus are named; a laptop names every craft on screen.

**Store (`src/store/spacecraft.ts`).** `showSpacecraft` (off), `showAllPaths` (off), `selectedCraftId`,
`hoverCraftId`, `trajectoriesReady`. Selecting a craft clears the body selection; choosing a body or any request for
the overview (home, Escape) clears the craft. The layer is hidden until someone asks for it (#70): its switch (Layers →
Spacecraft and Tools → Real spacecraft, one field), or choosing a craft: `selectCraft(id)` with an id also sets
`showSpacecraft`, and every way of choosing one goes through it (the list, `CraftLink`, following, `showEvent` /
`watchEvent`, a tour stop's `follow`, a sky event's craft, Back, Back to the start, a marker), so a chosen craft is
never invisible. Once on it stays on until it is turned off; turning it off clears the selection and the hover. The
layer is mirrored in the URL as `spacecraft=true` (only `true` is written, like `smallBodies`; read on arrival before
a followed craft is chosen, so a link with a craft in it shows the layer either way and writes `spacecraft=true` from
then on); `?craft=<id>` selects and shows one on arrival (#43, `CraftLink.tsx`); following one is the view itself
(`craft=<id>&follow=true`, #57), and with `photo` it is the card the photograph is on (#82, see Photographs). A tour
records the layer in its baseline (`TourBaseline.spacecraft`) and a tour that
returns on exit puts it back (`restoreLayers` in `tours/player.ts`, also the quick look's `leaveToExplore`). A tour
stop can show it with `layers.spacecraft` (the grand tour's "Beyond Neptune", whose narration names Voyager 1).

**HUD.** `SpacecraftList` (`spacecraft/SpacecraftMenu.tsx`; Tools → Real spacecraft, a panel of the dock since #42): layer switch (the same
field as Layers → Spacecraft, `ui/SceneToggles.tsx`, #70), "Show every path", every craft
with its tagline and status at the simulation date; picking one selects it and flies there (`showCraft`: a point
view at the craft, anchored to its neighbourhood, framed so the Sun or the planet stays in view); the follow button
beside it rides along (#57).
`SpacecraftInfo` replaces `BodyInfo` while a craft is selected: status lamp, launch, distance from the Sun and
Earth, signal time, speed (the nearest planet too while following), "Show" and "Follow", the reading-level
description and the milestones; a milestone glides time there (`travelAndStop`) and focuses the planet (or the
craft's position), and "Watch" beside a flyby or an arrival plays it (#57). Its numbers are true positions at the
instant the drawing shows (`craftFacts(craft, jd, scale)` through `drawnPhaseAt`: in a passage's slow motion they
describe the craft on screen, not one days away). Events after `asOf` are marked "planned"; positions at a future
date "predicted".

### Following and watching a spacecraft (`src/sim/follow.ts`, `spacecraft/facts.ts`; #57)

- **Follow** (the card's "Follow", the list's follow button; `followCraft`, a step of the view history): the view
  `{ kind: "craft", id, anchorId }`. The director reads the craft's drawn position every frame
  (`createCraftLocator` in `spacecraft/craftFrame.ts`, handed to it by `CameraRig`), so the craft stays centred at
  any speed, forwards and backwards. The camera keeps its own direction (the stars stay put, the planet sweeps past)
  and its own distance: a followed craft's `distance: 1` is the fixed `CRAFT_FRAMING_DISTANCE` (a million drawn km)
  and its closest dolly a fixed 100 km, so nothing jumps when the craft moves between a planet's neighbourhood and
  open space. The view's `anchorId` follows the craft's neighbourhood (`settleAt`, so the zoom's moons and names are
  the ones round it). Orbit and zoom as round a planet; no pan (camera-controls' `truckSpeed` 0), so the craft
  cannot be dragged off centre. While the craft is not drawn (before launch, after its end, its data still loading)
  the pivot waits where it was last seen. Following starts at "Show"'s framing near a planet and half the craft's
  drawn distance from the Sun between the planets, releases a held body (#31), always shows the craft's marker, name
  and path, and ends with the way out, Escape, a world chosen (picker or click) or Back; dragging does not end it.
- **The spot**: the focus picker names the craft in cyan beside a pulsing follow mark (`data-following`), with a
  hint on how to stop; choosing a world there ends the ride.
- **Smooth** (`src/data/spacecraftFollow.test.ts`, every craft, every preset): the followed point's drawn velocity
  has no jolt at any hand-over (segment edges, a passage's window, the end of its planet-centred drawing; 1 min and
  1 h steps) and changes by under 25 % a step through every hand-over band. By #56's design an orbit insertion
  (Cassini, Juno) switches from the slowed passage to the bound drawing in real time, so the craft speeds up at once
  there; in Poster the legs' catch-up runs the drawn craft up to about 17 times faster for a while, smoothly. On a
  scale change the director scales its distance by the change of `craftLengthScale` (drawn over true distance: the
  moon curve's at the craft's distance from the planet drawing it, blended in the log by that drawing's weight,
  `CraftState.drawnWeight`, with the Sun-centred map's), so the drawing round the craft keeps its size on screen.
- **The passage relative to its planet**: in the Sun's frame #56's drawn passage is a gentle curve, so while a
  followed craft passes a planet `CraftPaths` also draws the passage relative to it (`passageTimes`, `fillPassage`
  in `src/sim/spacecraft.ts`: the craft's drawn offset from the drawn planet along the drawn hyperbola, out to the
  hand-over or `PASSAGE_REACH` = 30 drawn closest approaches), round where the planet is now, like a moon's orbit
  line: the true turn shows. It passes through the marker (flown part bright, the rest at 0.6), fades in and out
  with the drawing's weight and before either end of its stretch, and the cruise path dims to 40 % meanwhile. Not
  the anchored frame (#31): holding the planet still redraws the whole scene round it, fades the cruise path out,
  blends for 1.2 s at each end of every passage and changes the badge and the link; the extra line stays local.
- **Watch** (beside every flyby, orbit insertion and arrival milestone; `watchEvent`, a step): `watchPlan` takes
  the passage as the stretch within `WATCH_REACH` (4) closest approaches of what it passes (a planet's hyperbola;
  for a moon, Pluto or Arrokoth the closest approach measured from the true positions; JWST's L2 a day either side),
  finds the clock times at which the drawing shows its start, closest approach and end (`clockTimeOf`, the inverse
  of `drawnPhaseAt`: near a planet the drawing runs slower than the clock, 3 to 500 times in Everything visible and
  up to 5,000 times in Poster), and
  picks the speed of `WATCH_WARPS` (whole minutes to months per second, at most 1.5 times apart) that shows it
  closest to 30 s. Time glides to the start and runs on (a jump with reduced motion), the camera follows, framed so
  the closest approach and what it passes are in view, seen for a flyby near the plane of the planets from 65°
  above it with the planet to the right of the craft at closest approach (away from the card), a steeper one from
  above its own plane. Tested for every flyby and arrival in the data in every preset: 20 to 40 s on screen,
  measured by stepping the clock through `drawnPhaseAt`.
- **Shareable**: `?craft=<id>&follow=true` (plus `focus`, the neighbourhood, so the scene opens there while the
  trajectories load, and `cam`, `t`, `warp` as for any view), validated in `simSearch.ts`; the URL sync opens it as
  the view (a jump, never a step; `CraftLink` leaves follow links alone). Presentation's "Back to the start" (#29)
  restores it, and a tour stop's `follow` field (#28) rides along too.
- Known limits: the orbit insertion's jump in speed (above); the clock still reads the slowed drawing's own time
  while the card describes the phase shown; turned towards a planet drawn close to the craft, the camera can end up
  inside it (no collision); a craft's moon flybys and New Horizons at Pluto are watched at the true instants, not
  where the drawn moons or the drawn Pluto are (#56's limit).

**Models (`data/spacecraft-models.json`, `scripts/gen-spacecraft-models.ts`, `src/data/spacecraftModels.ts`; #72).**
Every craft has NASA's own 3D model, drawn by #73: Voyager Probe (B) for both Voyagers, Pioneer 10 for both Pioneers,
Cassini-Huygens (A), James Webb Space Telescope (B), Juno (A) and Parker Solar Probe from NASA 3D Resources
(github.com/nasa/NASA-3D-Resources, NASA Ames), New Horizons and Europa Clipper from NASA Science's 3D models (NASA
VTAD). The catalogue records each source (landing page, file, repo path, credit, licence: NASA media are not
copyrighted; credit NASA, no insignia; the file pinned: a GitHub file to a commit of nasa/NASA-3D-Resources, every
file to its `sha256`), what the generator does to it, the craft's longest dimension `sizeM` with the
published figures it was checked against, and which model each craft wears when (`from` inclusive, `until`
exclusive: Cassini wears `cassini-no-huygens` from Huygens' release, 2004-12-25 02:00 UTC).

- Normalised, so the scene needs no per-craft fiddling: origin at the centre of the bus, 1 unit = 1 metre, +Z the axis
  that must point (`points`: `earth` for the high-gain antenna of Voyager, Pioneer, Cassini, Juno and New Horizons;
  `sun` for Parker's heat shield, JWST's sunshield (away from the mirror) and Europa Clipper's solar arrays), +Y a
  stable second axis (`axes` says which: a magnetometer boom, JWST's line of sight, New Horizons' RTG, Clipper's
  high-gain antenna). The transform is baked into the vertices; the GLB's nodes carry only quantization. Juno spins
  about +Z (`spinRpm` 2, its rate in science orbit).
- `pnpm gen:models [--only voyager,juno]` downloads each source once into
  `node_modules/.cache/orbitalia-models/<source>-<sha256>.glb` and checks the download, and the cached copy on every
  later run, against the catalogue's `sha256`: a mismatch stops it with an error naming the source, so the models are
  only ever made from the bytes the catalogue was written for (a new hash is a new cache file). An unknown model or a
  bare `--only` stops it too. NASA's GLBs are Draco-compressed; three's bundled Draco decoder reads them, no extra
  dependency. It leaves out the meshes in `remove` (each named node's own mesh, its children stay; a name must match
  exactly one node), bakes the normalisation, merges duplicates, welds, simplifies (meshoptimizer, within
  `simplify` x `sizeM` metres anywhere on the craft, loose bits below that pruned, shared edges between parts
  locked; `exact` parts untouched, `permissive` across texture seams; CAD-style models with one normal per face get
  normals rebuilt with a `creaseAngle`), joins parts by material, drops normal maps except `normalMaps`, paints over
  insignia (`paintOver`: the NASA logotype on a sticker in Voyager's texture), re-encodes textures as WebP at most
  `textureSize` px (coordinates beyond 0..1 rescaled with KHR_texture_transform so they quantize) and writes the
  geometry quantized and meshopt-compressed. Deterministic; it prints each file's size before and after and fails on
  a file over 300 KB, all over 2 MB, or a model whose longest side is more than 5 % off `sizeM`.
- Budget (tested in `src/data/spacecraftModels.test.ts`): about 1.6 MB for the nine files, the largest Europa Clipper
  at 271 KB. Load with three's GLTFLoader + three-stdlib's `MeshoptDecoder` (the WebAssembly inside; drei's `useGLTF`
  sets both up). The test decodes every meshopt-compressed buffer view with that very decoder (`decodeGltfBuffer` of
  the three-stdlib drei depends on, found through drei), so an encoder that writes something the app's decoder cannot
  read fails the test, not the app.
- `src/data/spacecraftModels.ts` is the single place the scene needs: `craftModelAt(craftId, jd)` (id, `url` through
  `assetUrl`, `sizeM`, `points`, `spinRpm`), `craftModels(craftId)` for preloading, `modelUrl(craftId, jd)`. It reads
  only `src/data/spacecraftModels.json`, the slim copy `pnpm build:data` writes (per craft its models with id, file,
  `sizeM`, `points`, `spinRpm`, `from`/`until`; `pnpm check:data` and the test say when it is stale), so the
  generator's catalogue, notes and sources stay out of the bundle.
- Credits: each source joins `src/data/credits.json` through `pnpm build:data` (`kind: "model"`, `bodies` = the craft
  wearing it), listed on the help page under "Spacecraft models".

**Models in the scene (`spacecraft/CraftModels.tsx`, `modelSize.ts`, `attitude.ts`, `modelCache.ts`, `drawnSize.ts`;
#73).** A real craft is 3 to 30 m across: even where the drawing is stretched most it would be far below a pixel. So
each craft is drawn as its model, larger on purpose, and its card says by how much.

- **Which:** the selected or followed craft, and any other whose model would be bigger on screen than its diamond;
  only while the layer is on; never in true scale (from the click on True scale: there the craft would be its true
  size, and true scale stays true). Diamond and model cross-fade over `MODEL_FADE_S` (0.2 s; at once with reduced
  motion). The diamond stays while the file loads, for good if it fails, and while a planet, a big moon or the Sun
  stands between the camera and the craft (the model is depth-tested; the diamond, drawn over everything, marks
  where the craft is, as before). Every craft's name keeps #20's layout, beside the model (`modelRadiusPx` is its
  label radius). A tap selects it within its model's core radius on screen, at least the diamond's 12 px
  (`craftPickRadiusPx`: the angular picking, no mesh raycast), not its whole length: Voyager's booms and
  Cassini's magnetometer reach over the planet beside it, and a tap there is the planet's. Within 12 px the hit
  counts before everything, as the diamond's did; farther out it counts where the craft is (`craftHitDistance`),
  so a planet or a moon in front of it takes the tap.
- **Size** (`modelSize`, pure): two lengths. The longest (`sizeM`, boom tip to boom tip) is what must stay small
  beside a planet and on the screen; the core (twice the distance within which 80 % of the model's surface lies,
  measured once the file has loaded: Voyager 0.41 of its 16.9 m, Pioneer and Cassini 0.33, JWST 0.55, Juno 0.75) is
  what a person sees: Voyager 48 px from boom tip to boom tip is a 10 px dish. In order: (1) the core is
  `MODEL_DRAWN_KM` (30,000 drawn km) long, so dollying in makes it bigger; (2) the chosen craft's core is at least
  `MODEL_MIN_PX` (48 px) from the follow framing out, until the camera is more than twice the craft's drawn distance
  from the Sun away; (3) near the Sun, a planet or a dwarf planet (within 12 of its drawn radii, fading out by 24)
  or a moon of 1,000 km or more (within 3 radii, by 6) the whole model is at most 0.4 of that body's drawn diameter,
  and so it is near what a flyby or arrival of the data passes, wherever that is drawn, within `PASSAGE_HOURS` (2 h,
  fading out by 4) of the moment the craft passes it closest as drawn (Watch's `trueJD`: for a moon or Pluto, whose
  model positions are not the real ones, hours off the milestone's date); this wins over (2): at a closest approach
  the craft is clearly smaller than what it passes; (4) the whole
  model is at most 40 % of the shorter side of the screen; (5) a model whose core is under 10 px is a diamond (9 px
  back), the chosen craft's not while the whole of it is 18 px or more. Rule (3) is `bodyLimitKm` (pure, in
  `modelSize.ts`): the scene hands it which bodies' layers are on (a hidden body limits nothing), the passages'
  closest approaches (worked out once by `watchPlan` from the true positions, so they hold in every preset) and
  the drawing's phase (`drawnPhaseAt`). Tested (`modelSize.test.ts`) for every
  flyby and arrival in the data in every preset but true scale, as Watch frames its closest approach on 1366x768,
  through that same function: the passage holds in full there, the core is at least 48 px or a body holds the
  whole model to its limit, and the model is under half the disc of what it passes, or the diamond. Where both cannot hold the body wins, down to the diamond: where #56 draws a
  moon's, Pluto's or Arrokoth's passage away from the drawn body, which is then a small disc (Voyager 1 at Titan and
  Voyager 2 at Triton in every preset, New Horizons at Pluto and Arrokoth in all but Poster), and Europa Clipper
  meeting Ganymede on its arrival in Everything visible; Cassini 10 drawn radii from Jupiter is a 22 px model.
- **Honest:** the card's `DrawnStatement` (`SpacecraftInfo.tsx`): "Drawn about 510,000 times bigger than it is. At
  its real size it would be far smaller than a pixel." The factor is the drawn length in true kilometres round the
  craft (over `craftLengthScale`, #57) over `sizeM`, two significant digits, in words from a million ("37 billion";
  French and Spanish say "de fois", "de veces" then, through a `form` select); at `simple` "more than 100" and "far
  too small to see". As a diamond (true scale, far out, behind a planet): "Shown as a marker: at its real size it
  would be far too small to see." The scene hands the number over through `useCraftDrawnStore` at most every 250 ms
  and only when the rounded figure changes (no per-frame React state). On a phone it is in the card in the sheet.
- **Facing** (`craftAttitude`, pure): +Z at Earth or the Sun (`points`) as drawn, from the craft's drawn position;
  +Y as close to ecliptic north as +Z allows (no flip; pointing at a pole, the roll held before). A simplification:
  real attitudes vary by mission phase (a camera turned to a moon, a burn). Juno spins about +Z at `spinRpm` (2)
  with the clock, capped like the planets' slowed spin (#13): at most one turn per 4 s of real time, 30 s in Slow,
  none in Stopped (`CRAFT_MIN_SECONDS_PER_TURN`; true to the clock it would strobe at almost any speed). Cassini's
  two models are fetched together and the model changes at Huygens' release.
- **Light:** the models are the only lit materials in the scene, so their light lives with them and is the scene's
  only three.js light: a point light where the Sun is drawn (no falloff; from the viewer with "Always lit"), plus
  a small generated room (`RoomEnvironment` through PMREM, nothing fetched) reflected at 0.35 as fill, so foil and
  Europa Clipper's fully metallic panels show their shape; 0.7 with high contrast (#29), 0.25 with "Always lit". No
  shadows or eclipses on a craft.
- **Loading** (`modelCache.ts`): three's own GLTFLoader and MeshoptDecoder (no Draco), each in its own chunk,
  fetched with the first model; a file is fetched the first time the size rule wants its model and cached for the
  session; each craft gets its own copy with its own materials (for its fade; geometry and textures shared),
  always in the transparent pass (double-sided parts in one pass) so a fade never recompiles. A new copy's shaders
  are compiled before it fades in, with the light it is drawn in (`precompile`: `compileAsync` in the background,
  `compile` where that is missing): the diamond stays a moment longer instead of the scene stalling on the
  model's first frame. The frame loop allocates nothing (objects reused, no closures or `find` per frame). 3,300 to 19,500
  triangles a model, 3 to 34 draw calls. Not drei's `useGLTF`: the frame loop needs "loading"
  and "failed" as values, not a Suspense or an error boundary.
- **For tests:** a hidden `<span data-craft-model={id} data-state="model|loading|diamond" data-px data-core-px>`
  per craft in the label layer (`modelProbe.ts`; the whole model's and its core's length on screen), written
  when it changes, at most every `PROBE_WRITE_MS` (250 ms).
- Known limits: no shadow or eclipse on a craft; the real attitude is not modelled; JWST at L2 is held to 0.4 of
  Earth's drawn diameter (about 20 px at Watch's framing in Everything visible: dolly in to see it bigger); a
  craft passing inside a drawn moon (Juno at Europa in Everything visible, #56) is hidden in it.

**Content.** `src/locales/<locale>/spacecraft.json` (`@/i18n/spacecraft`: `useSpacecraftText`,
`spacecraftName`): name, tagline and a description at every reading level, tested for every locale. UI strings
under `solarSystem.spacecraft.*`; event targets that are not bodies (Pluto, Arrokoth, L2) under
`solarSystem.spacecraft.target.*`.

**Adding a craft:** add it to `data/spacecraft.json` (a planet-centred orbit phase gets an `orbits` entry), run
`pnpm build:spacecraft`, add its content to every `spacecraft.json` locale, give it a model in
`data/spacecraft-models.json` (a new source with its file's `sha256`; then `pnpm gen:models` and `pnpm build:data`),
run `pnpm test`.

## Presentation: teacher mode (`features/solarSystem/present`, `src/store/presentation.ts`; #29)

A teacher at a projector with a class: legible from the back, controllable from the keyboard or a presenter remote,
no chrome if wanted, and a prepared view that opens exactly as it was left. Everything a lesson needs is already in
the URL, so "save the lesson" is the link itself (plus `paused`, `present`, `contrast`); there is no second mechanism.

- **State** (`usePresentationStore`): `presenting` (projector mode, `?present=true`), `highContrast`
  (`?contrast=high`; `prefers-contrast: more` also turns the styles on), `chromeHidden` (never in the URL: a link
  must never open without its way back; reset when the page unmounts), `helpOpen`, `qrOpen`, `startSearch` (the
  search the page was opened with, seeded by `urlSync.ts`), `announcement` (for the live region).
- **Document attributes** (`present/usePresentationDocument.ts`): `data-presenting`, `data-contrast="high"`,
  `data-chrome="hidden"` and `data-idle` on `<html>`, so styles reach Mantine's portals. `present/presentation.css`
  grows the root font size (112.5 %, 125 % from 1600x900 up: everything in rem grows), overrides Mantine's colour
  variables for high contrast (tokens tested for WCAG AAA in `present/contrast.test.ts`) and hides open menus with the
  controls. Feature CSS modules key on the same attributes with `:global(html[data-...])` (panels, labels, scale
  panel, centre marker, birthday panel). Projector mode keeps the quiet layout of #42 (see "HUD layout"), hides the
  scale panel's description and lie switches (the statements stay, larger), and makes the labels about a third
  larger. Presenting also preloads the lazy panels.
- **Hiding never unmounts** the HUD (`:global(html[data-chrome="hidden"]) .hud { display: none }`): the HUD's own keys
  (Space, +/-, Left/Right, Escape) keep working. Since #42 hiding is for everyone: H, or the crossed-out eye in the
  top-right corner (`present/TeacherBar.tsx` `HideButton`; on a phone "Hide the controls" under More), with or
  without presenting, and on a touch screen a tap on the sky (#59). `PresentationLayer` (outside the HUD) keeps a
  "Show the controls" button that appears on pointer movement or focus, and hides an idle pointer; on a touch screen
  a tap anywhere brings the controls back too.
- **Keys** (`present/keys.ts` pure mapping, `present/commands.ts` actions, `present/usePresenterKeys.ts` listener):
  PageDown/PageUp next/previous (presenter remotes), 0 the whole system, 1-8 the planets from the Sun, Backspace
  Back (#46), R/Home back to the start, S next named scale preset, L names, H controls, F full screen, P projector, C contrast, ? the shortcut
  list. Ctrl/Cmd/Alt combinations are never taken; text fields and open lists keep their keys, radio buttons and
  switches do not (a clicked speed preset never leaves the keys dead); inside a modal dialog only "?" counts, and
  Escape in a modal closes only the modal (`ui/OverviewButton.tsx`). Each command returns a sentence for the polite
  live region, so screen-reader users hear what a key did with the controls hidden. With `prefers-reduced-motion`
  key-driven moves jump (`durationMs: 0`) and the scale switches without animating.
- **Back to the start** (`present/restoreStart.ts`): re-applies `startSearch` through the store actions (view,
  frame, camera, selection, speed, pause, time glide, layers, the spacecraft layer (#70: `spacecraft=true`, or a
  followed craft, which shows it; a craft chosen since is deselected first, so its card goes even when the link
  shows the layer; the lesson's own, beside a photograph, is chosen again, #82), animated scale); without a link that is the opening
  state (overview, now, 1x), and a link taken while the clock showed the present (no `t`, #69) comes back to "now".
  Presentation settings are left alone: they belong to the room, not the lesson. A
  guided tour opened since ends (`exitTour`); a link that itself opened on a tour stop starts that tour on that stop
  again, with the restored scene as its baseline.
- **Sharing** (`present/SharePanel.tsx`, lazy): the current address with a copy button (`useClipboard`) and a QR
  code (`uqr` encodes, `present/qr.ts` draws one SVG path), small in the popover and large for the class
  (`ClassQr`, a modal outside the popover).
  - **The moment on screen (#69).** "This view" is `viewLink` (`present/shareLink.ts`): the address with `t` set to
    the moment on screen, written as the router writes it, unless the clock is live or a birth date hides the time
    (then the address as it is). At a fast clock the address keeps the moment the clock left "now", so a link taken
    a minute later at 1 day/s would otherwise open two months off; this pins what the viewer sees, as `postcardLink`
    does. It is read when a link is taken (`currentViewLink`): the panel and the class code each mount as they open
    and re-read it whenever the address changes, never per frame (a QR code that changes under the camera cannot be
    scanned). More's "Share" sends the same link through the share sheet.
  - **This view or a fresh start (#69).** A `SegmentedControl` at the top of the panel ("This view" by default,
    each option with its hint) chooses what the link opens: the address on screen, or a fresh start,
    `<origin><VITE_BASE>solar_system?lang=<on screen>&reading=<on screen>&intro=play` and nothing else
    (`present/shareLink.ts` `freshStartLink`): the opening for everyone, returning visitors included, then the
    quick look's question for anyone not asked before. The address field, the copy button, the small code and the
    class code (whose title and label say which) all follow it. The choice is `useShareStore`, kept while the page
    is open and never stored. On a phone it lives in More's "Link and QR code" page; More's "Share" (the phone's
    share sheet, #59) always sends the view. Since the live overview carries no `t`, "This view" of the untouched
    overview welcomes newcomers too; the fresh start is for a class whatever is on screen.
  - **The class code takes the panel's place (#50).** Opening it closes the popover (`ShareMenu` holds it open);
    closing it puts the focus on Share, it does not reopen the panel (the dialog mounts open, so `ShareMenu` returns
    the focus itself). The modal sits at Mantine's `max` z-index, above every HUD popover and menu, so nothing
    covers the code or its white margin; only hints go higher. "?" replaces it with the shortcut list: one dialog
    at a time. `e2e/presentation.spec.ts` hit-tests its corners, finder squares and centre (click-through layers
    included) on a laptop, a phone, and a laptop and a full-HD projector presenting.
  - **Coarse modules** (`qr.ts` `QR_OPTIONS`): error correction L, boosted to whatever the version holds for
    free. A screen is never crumpled or stained (the printed postcard keeps M); what fails at the back of a room is
    a module too small for the camera. A classroom link is 88 to 157 characters (`lang` and `reading` are always
    in it), and L draws it one or two versions smaller than M: 37 modules instead of 41 for the issue's
    `focus=jupiter`, 49 instead of 53 for a prepared lesson. The link itself is already at the precision the view
    needs (angles 0.1°: an edge-on ring shows half a degree; the distance to 3 digits; the time to about 9 s, so
    the clock shows the same minute), so it is not trimmed further.
- **Second screen**: the layout is viewport-relative; `present/DprSync.tsx` in the Canvas re-applies the `dpr` range
  when the device pixel ratio changes (dragging the window to a projector), which the Canvas otherwise reads once.
  `e2e/presentation.spec.ts` drags a real window to a second, sharper screen and back (CDP `Emulation.addScreen`,
  headless only). An emulated ratio (`Emulation.setDeviceMetricsOverride`) cannot test this: it changes
  `devicePixelRatio` without firing any `matchMedia` listener.
- **For #28 (tours):** PageDown/PageUp already step a running `playSequence` (`presenterStep`: next, resume after an
  interruption, previous); a tour played through the navigation model is presentable from a remote with no extra
  code. Number keys stay the planets unless a tour decides otherwise. **For #32 (sound):** it must start muted.

## HUD layout: the quiet interface (`features/solarSystem/dock`, `src/store/hud.ts`; #42)

While someone looks around, space owns the screen. At 1366x768 with a planet focused at least 80 % of the scene is
unobstructed (`e2e/quietHud.spec.ts` measures it). Every control is at most two actions away.

- **Always on screen** (`SolarSystem.module.css`, a grid over the canvas; this is the laptop and tablet arrangement,
  phones stack the same pieces, see "Size classes, finger sizes and screen edges"):
  - top left, "where": Back (#46, one step back), the overview button (the way out), the focus picker (the name;
    a followed spacecraft's name with the follow mark, #57) and the point of view (#31; on a phone narrower than
    358 px under More, #75);
    under them the frame badge (#31), the light's running clock while a flash is out (#27/#38) and the body card;
  - top centre: the free-view badge (#15), only in a free view;
  - top right, the corner: Present (tinted, easy to find), Share, hide the controls, sound, Help, language (on a
    phone, all of it is More at the end of the one top row, #59: see "The phone's top row, More and a tap on the
    sky");
  - bottom: the time bar (reverse/pause/play, the date → time travel, the speed button → a popover with Now, the
    speed presets and the spin), with the too-fast / not-to-the-clock notes under it
    (on an upright phone the time chip above the sheet, #60);
  - bottom right, the entry points (`dock/Dock.tsx` `EntryBar`): Tours (#28), Layers, Scale (named after the
    preset on screen, so the honest word stays visible), Tools (`dock/ToolsMenu.tsx`: light, tonight's sky, spacecraft,
    birthday, hunt, side by side, the walk, the dictionary, picture; it scrolls on a short screen; on an upright phone
    a panel of tiles in the sheet, #62, "Students first").
- **The dock** (right column, above the entry points; on an upright phone the sheet, #60, "The phone's sheet") holds
  one panel at a time: Layers, Scale and the spacecraft list (`useHudStore.panel`) or a tool with its own store
  (light, birthday, sky tonight, hunt), and on a phone a marker's photograph (#79; on a laptop it stands beside its place instead). `dock/exclusive.ts` `keepOneOpen` closes the previous one whichever way the
  next one opened (button, Tools menu, link, key; on an upright phone the time controls are one of them too); a new
  tool adds one `DockEntry` there. `DockPanel` is the shell
  (title, close, focus moves in on open and back to the opener on close). On a phone on its side the HUD's open row
  holds an empty, invisible cell (`dock/FreeArea.tsx`) that tells the camera which part of the screen the scene is
  seen in (#61, "Framing what is free"); on an upright phone the sheet tells it. The tour card (#28) sits in the dock too,
  under the panel, and so does the walk's one-time tip while the Scale panel is closed (#48). On phones a dock panel or a tour takes the body card's place.
- **The body card starts small**: a small photograph of it where there is one (#78), name, one sentence, Compare, the
  unfold arrow and close. It unfolds **one section at a time**: the facts (moons, stories with the comparison's way to
  the walk, #48, recordings) with the arrow, the photographs with the small picture; the arrow folds whichever is open.
  The choice is one value, `useHudStore.cardSection` (null, `facts`, `photographs`), and holds from body to body while
  the page is open: a world without photographs shows its card folded and leaves the choice for the next one that has
  some. `cardExpanded` follows from it and from `cardPhotographs` (the card on screen has some). The small picture makes
  the folded card wider by itself, never taller (its words wrap where they did); with the photographs open the card is
  26rem wide and leaves out the sentence. Both sections are `data-card-details`, so they dim while the camera moves and
  the header does not. A spacecraft's card has no arrow: its small picture alone shows the photographs in place of the
  rest, and folds them; on a phone held upright it goes back to the facts and the sheet stays up, since raising the
  sheet again unfolds what it showed last. See "Photographs", "On a card".
- **Stepping back while the camera moves**: `camera/motion.ts` `MotionWatch` (fed by `CameraRig` every frame:
  the pose round the pivot changing, or a transition running; a camera following its body while time runs counts
  as still; the distance as a multiple of the framing, `CameraDirector.framingDistance()`, so a re-frame the
  interface caused itself, the band of #61 following a phone's sheet (#60), a resize, a turned screen or a scale
  switch, is no camera move and never dims the panel just opened) sets `useHudStore.cameraMoving`; `dock/Dock.tsx` mirrors it to `data-camera="moving"` on `<html>`.
  The CSS dims every panel to 35 % except `data-steady` ones (the where panel, the time bar, the card's header) and
  the tour card; inside steady panels only `data-dim` parts dim (point of view, speed). Hover or
  focus brings a panel back at once; nothing hides, there is no idle timer, and reduced motion drops the fade.
- **The rule for new features** (also in Conventions and `CLAUDE.md`): put the control behind an existing entry
  point; a panel goes into the dock through Tools; never a new permanent panel. Update the help entry's "how" with
  where it lives, naming the control or entry point ("under Tools"), never a screen corner. On a phone it lives behind
  the same entry points (the corner's are under More, #59) and is finger-sized under `$touch` (#58); on an upright
  phone a panel opens in the sheet (#60): a `DockPanel` needs nothing more, other content gives its root a
  `data-sheet-kind`, its one-line part `data-sheet-summary` (a `<header>` counts) and its × `data-sheet-close`.

### Size classes, finger sizes and screen edges (#58)

The arrangement follows the screen's size, never the kind of device (Android's window size classes; Apple keeps
the same features at every size and shows fewer at once). Laptops with a mouse look exactly as before.

- **One definition** (`src/utils/sizeClasses.json`): `phone` = `(max-width: 599px), (max-height: 479px)`, an upright
  phone and a phone on its side (a compact width or height); `touch` = `(pointer: coarse)`, the _primary_ pointer is
  a finger (phones, tablets; a touchscreen laptop with a mouse stays fine). CSS modules write `@media $phone { … }`
  and `@media $touch { … }` (postcss-simple-vars; `postcss.config.js` reads the JSON); code uses `usePhone()` /
  `useTouch()` (`@/hooks/useSizeClass`, live on rotation, resizing and split screen) or `isPhone()` / `isTouch()`
  (`@/utils/sizeClasses`). `uprightPhone` = `(max-width: 599px) and (orientation: portrait)` (#60, `$uprightPhone`,
  `useUprightPhone()`, `isUprightPhone()`) is the phone held upright, the one with the bottom sheet. Do not write `max-width: 599px` again. Breakpoints that say when one row stops fitting
  (719 px for the speed presets, 899, 1099, 1199 px, the walk's and the help table's 40em) are not size classes and stay.
- **The phone arrangement**: upright, three rows: the "where" panel with More (#59, see below), the scene, and the
  sheet with the time chip above it (#60, "The phone's sheet"). A phone on its side keeps #58's arrangement with
  its rows paired: the name beside More, the time bar (the date over the time, so it keeps to one row) beside the
  entry points, the card rising at the left and a panel at the right, so the body in the centre stays in view.
- **Finger sizes** (`src/providers/touch.css`, loaded by the Mantine provider): under `$touch` every control is at
  least 44×44 px (`--touch-target`; WCAG 2.5.5, Apple). The sheet lifts Mantine's size scales (ActionIcon, Button,
  CloseButton, inputs, SegmentedControl, Switch, Checkbox, Slider, Menu and Combobox items, the date pickers), so a
  Mantine control needs nothing. A control a module styles itself (the tour's and the quick look's dots, the moons on
  the card, chips, links that stand alone) adds its own `@media $touch` rule with `var(--touch-target)`, drawing the
  same small dot in the middle of a 44 px target where the look is a dot. Exempt: links inside running text (WCAG's
  inline exception) and the scene's labels and markers (they pick with generous radii, #16, #20). Tablets keep the
  laptop arrangement with these sizes; where the corner's half of the top row is too narrow (an upright iPad) it
  wraps onto a second line, a split button wrapping as one (`.split`).
- **Screen edges**: `index.html` keeps `viewport-fit=cover`, so the scene runs under the notch, the rounded corners
  and the home indicator. The HUD's padding (`--hud-pad`), the other pages' padding and fixed bars (`CornerBar`, the
  dictionary's Back and columns, "Show the controls") and full-screen dialogs use
  `max(<padding>, env(safe-area-inset-*))`. Browser emulation reports every inset as 0: only a real phone shows it.
- **Everything fits the screen** (`src/providers/fit.css`, `Styles.tsx`): every Mantine Popover and Menu measures
  the room beside its button (Floating UI's `size` middleware as a theme default, `--dropdown-max-height`) and
  scrolls when it is taller; a popover with an arrow sets `data-own-scroll` and scrolls inside, keeping its arrow.
- **Help texts name the control, not the corner** ("Press Layers", "the house button", "the arrow next to Help (on
  a phone, More)"), so one text fits every arrangement; `src/i18n/screenCorners.test.ts` fails on a screen
  corner in any locale ("top right", "unten rechts", "en haut à droite", "vpravo nahoře", …).
- **Tests**: `e2e/devices.spec.ts` on a 390×844 and a 360×640 phone, a phone on its side (844×390) and an iPad
  (768×1024), all with touch, and a 1366×768 laptop with a mouse: the pointer and the size class match the device,
  the unobstructed share (#42) with Earth's card small and unfolded, no panel over another or off the screen, the
  Layers switches all reachable, every control at least 44 px on the touch screens (`e2e/support/touch.ts`
  `smallControls`) and the laptop still dense, the arrangement switching live as a phone turns, and every other page
  at phone and iPad size. One spec, not whole-suite projects: every test drives a software-WebGL scene.
- **Nothing overlaps** (#76; `e2e/overlap.spec.ts`, `e2e/support/overlap.ts`, `e2e/overlap.allow.ts`): every "try
  it" link of the help page (read from `src/data/help.json`, so a new entry is checked without touching the spec;
  entries that share a link, or links that differ only in their date, are one screen), and the quick look two steps
  in, a flight under way, a card unfolded, and on the phones the gesture hint and the Share panel (More → Link and QR
  code), on a 360×640 phone with touch in English and in German at the simple level (the longest words), a 390×844
  phone with touch in English and a 1366×768 laptop in English. Each screen waits until it has settled (the camera
  at rest, every fade over, nothing loading, no text or control moving for 5 frames, the scene's names still for
  0.6 s, longer than the label layout's 0.25 s look at the panels; what plays by itself is held: the opening paused
  on its first caption, the quick look's autoplay off), then every pair of visible texts and controls is compared.
  The devices, the pinned date (`e2e/support/screens.ts`) and that wait (`e2e/support/settled.ts`) are shared with
  `pnpm shots`.
  Every wait has a 20 s bound (60 s for a page and its scene to load) and every screen a 90 s one: a stuck screen
  reports itself and the others still get their look. A link without a date gets one (`t`), so the names stand in
  the same places every day; the page's entrance slide is put at its end at once; screens share a page, eight at a
  time, each opened with a fresh load (a warm cache).
  - **The scene runs but draws nothing** (`e2e/support/noDrawing.ts` `skipDrawing`, an init script of this spec
    alone): every WebGL context is made without antialiasing and its draw calls do nothing (`drawArrays`,
    `drawElements`, their instanced and ranged forms, and the instancing and multi-draw extensions' own), so software
    WebGL skips the rasterising that was most of a screen's time. Safe because the guard never looks at a pixel: it
    reads the page's text and boxes, and the names are DOM placed from the camera's projection. The frame loop keeps
    running, so the camera, the label layout and every wait settle as they do on screen, and shaders still compile
    and textures still upload. Nothing on the guard's screens reads the canvas back: only the postcard does
    (`postcard/capture.ts`), at a click the guard never makes. Every other spec draws for real (the rings', the
    lighting's and the spacecraft models' pixel counts need it). `OVERLAP_DRAW=1` draws the scene here too, to
    compare: on 64 screens the findings came out the same both ways, but for the light flash, looked at elsewhere on
    its way as any two runs do. A failure's picture shows the page and the names over an empty sky. No Playwright
    trace either (it would record every screen of a test; a failure saves its own picture). The whole guard, 182
    screens, takes about 3.9 min at two workers (6.5 min when it landed, drawing).
  - **The rules:** visible is displayed, not hidden, at least 0.15 opaque and not `aria-hidden` (the scene's names
    count all the same); a text counts by its line boxes, a control by its whole box, which is what a finger hits
    (the sheet's handle is 44 px tall however thin it is drawn), and a control's own words are part of it; every box
    is cut to its clipping ancestors, so a scroller's content counts only where it shows (a scroller's edge cuts
    lines as any scrolling list does); an element never overlaps its own ancestor or descendant; more than 3 px each
    way is an overlap. What is opaque and on top hides what lies under it: a sticky bar of the same scroller (the
    sheet's header and foot), an open menu or popover, any other opaque box holding others (a panel, never a
    control). A text wholly under one is hidden, not overlapped: content scrolling under the sheet's foot is no
    overlap. But a line a bar or a panel slices through, more than 3 px of it on each side, is a finding of its own
    (`cut`): a sliced line, or a name half under a panel, looks broken. A menu slices nothing, nor does a scroller
    that fades its words out before the bar below them (a CSS mask: the sheet's `data-sheet-more`, #75; a sticky
    header still can). A control under a panel, or partly under a bar, is out of a finger's reach (`covered`);
    wholly behind its own scroller's bar it is scrolled away (the sheet's foot, #62). A text or a control drawn over
    a panel it does not belong to overlaps it, unless it is meant to lie over the page (a menu) or passes over as
    the panel's scroller's sticky bar does. A text past the screen's edge
    where nothing scrolls it into view fails too (a scroller with more in it: any upright; sideways only one
    narrower than the screen, as a page never scrolls sideways). During a flight the scene's names are left out
    (they move between two looks); with a clock faster than an hour a second the interface is looked at as it runs
    (the too-fast note shows only then) and the names once the clock is paused and they stand still. A flight that
    has landed before the look fails the screen: the moment was missed.
  - **Reading a failure:** it names the screen (size, language, address) and, for each problem, both pieces as a
    selector path with their words, the overlap's size and which one is on top (or how much of a line or a control
    is under what), and saves a picture beside the results with the boxes outlined and numbered (its path is in the
    message). A CSS module's class appears without its hash (`p.text`); `[class*="_text_"]` matches it.
    `OVERLAP_LOG=<file>` appends every screen's findings as JSON lines, to look at them all.
  - **The allow-list** holds the overlaps known when the guard landed, each with the issue that fixes it: an entry
    names its two pieces by CSS selector (the piece itself or an ancestor matches), the screens it occurs on and,
    where it needs to, its sizes and languages. The guard fails on every overlap not listed, on a listed one that no
    longer occurs on a screen it names, and on a listed piece missing from a screen it names, so the list only
    shrinks and no entry outlives its pieces: a fix removes its entry in the same change, and a new overlap is
    fixed, not listed.

### The phone's top row, More and a tap on the sky (`present/MoreMenu.tsx`, `present/skyTap.ts`; #59)

On a phone the teacher's corner served a projector (projector text, high contrast, keyboard keys, full screen) and
took a second row of six bare icons. The phone keeps one quiet row instead, and a way to clear the screen.

- **One row at the top** (`$phone`, upright and on its side): Back, the way out, the name box, the point of view, and
  **More**: an icon with its word ("More", "Mehr", "Více", "Más", "Plus"), never a bare ☰ (hidden navigation gets
  used about half as often). `index.tsx` `Corner` renders `MoreMenu` instead of `TeacherBar` while `usePhone()`; the
  phone grid's first row is `"picker corner"`, so More sits where the corner was on a phone on its side. 62 px of
  top instead of 124 px on a 390 x 844 phone, and the free band (#61) grows with it. Laptops and tablets keep the
  corner, split buttons included.
- **The row gives way before anything overlaps** (#75): its buttons keep their 44 px side by side (no gaps, thin
  panels: 0.125rem), and the name box is the one flexible piece (`flex: 1 1 0`, `min-width: 0`, the follow mark's
  and the chevron's sections 1.5rem and 1.25rem), so it shrinks first and nothing runs into More. Measured in every
  language (More's word is at most 77 px wide), the name box with the point of view beside it is too narrow for
  "Voyager 1" with its follow mark below 354 px: there (`frame/placement.ts`, `(max-width: 357px)`, a few px to
  spare for other fonts; not a size class) the point of view leaves the row and is More's first item, "Point of
  view: Sun-centred ›", opening a page inside More with the presets and "Hold … still" (`frame/FrameMenu.tsx`
  `FrameChoices`, finger-sized; a choice closes More). At 320 px the name box still shows "Voyager 1" whole; at
  360 px and wider the point of view stays in the row. Its help entry says "on a narrow phone, under More".
- **More** is a popover anchored at it (scrolling when taller than its room, `providers/fit.css`). Groups, every item
  with words: Share (the phone's share sheet where `navigator.share` exists, then "Link and QR code"), sound (a
  "Sound on" switch, "Sound settings"), the language and reading level, Help (the page, the opening, the quick look,
  the movement hints, feedback), "Hide the controls", and presenting (projector text, high contrast, "Back to the
  start", and full screen: "Full screen" where `document.fullscreenEnabled`; on an iPhone in Safari not opened from
  the Home Screen, a page on adding Orbitalia to the Home Screen, the only full screen there; opened from it,
  neither: `present/fullscreen.ts` `fullscreenOffer`). With a finger (`useTouch()`) there are no keyboard keys and
  no "Keyboard shortcuts"; a narrow window with a mouse gets both. Everything of the corner is at most two taps
  away: More, then the item. The share panel, the sound settings, the languages and the Home Screen steps open as a
  page inside More with a "Back" (focus moves to it, and back to the item that opened it).
- **Share** (`present/nativeShare.ts`): the title and the address of the view, like the share panel's link, sent
  from inside the tap (browsers want a user gesture). Sent: More closes. Cancelled (`AbortError`): silent, More stays.
  Impossible after all (`canShare` false, `NotAllowedError`): the share panel instead. The class QR code takes
  More's place as it takes the panel's (#50), and closing it gives the focus back to More.
- **More stays a popover at the top** (#60 decided): its button is up there. `MorePanel` is More's content alone
  (`onClose`, `onQr`), should it ever open in the sheet.
- **A tap on the sky hides the controls** on a touch screen (`$touch`: phones and tablets; the tap's own pointer must
  not be a mouse), and the next tap anywhere brings them back (Apple's "going full screen"). `scene/BodyPicking.tsx`
  calls `onSkyTap` when a tap on empty space had no other job: letting go of a second selected body (#47) comes
  first, then lowering the phone's sheet from half or full to small (#60, by finger or mouse; `skyTapAction`), and a tap that might have been meant for a body (`nearBody`: the full near miss round a dot, one target
  radius round a big disc's plain edge) does nothing. `skyTapHides` (pure, unit-tested) also says no while the
  opening plays or its hints are up, while the hunt's panel is up (the clue is the point), while the quick look asks
  or plays, when the press closed a menu, a popover or a hint, or took the gesture hint away (#62)
  (`pressDismisses`, noted at `pointerdown` in the capture phase, before Mantine closes them), and with the controls
  already hidden. During a tour it hides; hiding
  never stops the time or the tour.
- **The tap that brings them back** (`useSkyTap`, installed by `PresentationLayer`): a capture-phase `click` listener
  on the window that, while hidden and on a touch screen, takes any tap (`isTapClick`: the travel allowance, the end
  of a pinch and a focus click are never taps) before the scene's own click, so it never selects or focuses a body
  and never moves the camera; a drag still turns the view. The "Show the controls" button keeps its own click, and
  stays for keyboards and screen readers; both say what happened in the live region. While hidden the framing takes
  the whole canvas (#61), so the planet glides to the middle and back: its angles and its distance as a multiple of
  the framing never change. A mouse never hides by clicking the sky, and a teacher presenting with hidden controls
  still clicks planets to fly there.
- **Tests:** `e2e/phonePanels.spec.ts` (the row at 320, 360 and 390 px, and 844 x 390 on its side, in English and German: no box over another,
  "Neptune" and "Voyager 1" whole, the point of view under More at 320 px and working), `e2e/phoneTop.spec.ts`
  (390 x 844 and 360 x 640: one row, More's items, finger sizes, no keys, two taps;
  the share sheet stubbed, cancelled and missing; an iPhone user agent without the Fullscreen API, and opened from
  the Home Screen; twenty taps on the sky that hide and restore and never change the camera's angles, its framing
  multiple or the selection; a hidden tap on Mars or its moons; the deselect that comes first; a tap closing a popover;
  a tour; the iPad's corner; a laptop that never hides; a narrow laptop window), `skyTap.test.ts`,
  `fullscreen.test.ts`, `nativeShare.test.ts`, `picking.test.ts` (the disc reach), `e2e/devices.spec.ts`.

### The phone's sheet (`sheet/Sheet.tsx`, `sheet/heights.ts`, `src/store/sheet.ts`; #60)

Map apps solved a phone's bottom long ago: one sheet that rests at a few heights, one thing at a time, with the
content behind it still usable (Apple's sheets, Android's supporting pane, NASA's Eyes). On a phone held upright
(`$uprightPhone`) the body card, a dock panel (Layers, Scale, the spacecraft list, the light, tonight's sky, the
birthday, the hunt, a marker's photograph (#79), and Tools as tiles since #62), the tour card (and a sky event's), the quick look and the time
controls share it; More stays a popover at the top. Laptops, tablets and a phone on its side keep the dock.

- **One tree, two arrangements.** `index.tsx` always renders `Sheet` around the card's place, the dock and the
  bottom row; `.sheet` and `.sheetContent` are `display: contents` except on an upright phone, so those elements
  keep their grid places everywhere else and nothing remounts as a phone turns (a panel open upright is still open
  on its side). Upright the HUD grid has three rows (the top row, the open row with the free view's badge and the
  opening's captions, the sheet). The sheet: the handle's strip, the content (one thing, with a set height that
  scrolls inside), and the entry buttons as its bottom row at every height. The time chip floats above it (`.time`,
  `[data-sheet-above]`).
- **The handle has a strip of its own** (#75, `heights.ts` `HANDLE_PX`, `HANDLE_RISE_PX`, `STRIP_PX`,
  `handleSpan`; `Sheet.tsx` sets the strip's height and the handle's top from them): at small and half the 44 px
  target (px like the strip, so projector mode's larger rem, #29, never pushes it over the header; tested with
  `?present=true`) reaches 8 px above the sheet, into the gap under the time chip (which floats 0.5rem above it), never over
  the chip, and the other 36 px are the strip, so it ends where the content begins and lies over no header and no
  one-line summary; at full it sits inside the 60 px strip beside the chip. A tap 10 px above the sheet is the
  scene's. The sheet is no taller for it: what it shows has no top padding of its own in the sheet (the strip is
  its room), the card no bottom padding, and the entry row no padding (131 px at small with Earth's card on a
  360 x 640 phone, as before).
- **One at a time.** The sheet watches the dock's children (a `MutationObserver`): whatever appeared last is on
  show (`data-sheet-shown`; the CSS hides the others and the card), and when the dock is empty, the card. Opening a
  panel still closes the one before (`dock/exclusive.ts`); a tour starting puts the time controls away. A new thing
  opens at its kind's height (`DEFAULT_HEIGHT`: the card small, a panel and the time half, a tour stop half, the hunt's
  clue small, the quick look half); the kind is `data-sheet-kind` on its root (`DockPanel` says "panel" or its `kind`).
  An element that turns into another kind counts as new (a second `MutationObserver`): the hunt's chooser is a panel,
  its clue is `hunt`, so picking a hunt ends at small with the clue folded and End hunt or "Choose another hunt" at
  half. Content marked `data-sheet-whole` (the Tools tiles, `DockPanel whole`, the hunt's chooser, whose cards lie
  below 44 % of the screen) is shown whole at half, up to under the top row and the chip's room (`CHIP_ROOM_REM`), so
  it scrolls only if it is taller than that (the chooser's first card is its `data-sheet-main`); a panel's `data-sheet-main` (#62) is brought into view as it opens (see "Students
  first"). The next world's card after a swipe keeps the sheet's height.
- **Three heights** (`heights.ts`, pure, unit-tested; content px): `small` shows one line of it: a panel's header
  (`:scope > header` or `[data-sheet-summary]`), and what folds itself (`data-sheet-folds`: the card, a tour, a sky
  event, the hunt) folded, its fold and the sheet's height being one and the same both ways (`cardExpanded`, the
  tour's and the hunt's `collapsed`): the card's arrow and its small picture (#78) raise the sheet to half, lowering it
  folds the card, and raising it again unfolds the section it showed last. A
  folded hunt keeps its hint button and leaves out its stars. `half` is the whole sheet at `HALF_SHARE` (44 %) of
  the screen, `full` stops under the top row (the grid's gaps kept), which stays in view. Content shorter than a
  height shows whole at it, and equal heights count once. The content is the one scroller in the sheet: a panel's
  body scrolls for itself only on a laptop or a phone on its side (`--panel-body-overflow`), and `.sheet .sheetContent *`
  takes away any `overscroll-behavior: contain`, which would end a finger's scroll even at a box with nothing to scroll
  and leave the content unmoved. Headers stick to the top while the content scrolls, over a control's own layers (`z-index: 4`; a slider's
  thumb is 3, a segmented control's labels 2), and a
  card's own way on (`data-sheet-footer`: a tour's Back and Next) sticks to its foot, and never rests across a
  control or a line of text above it: where the foot would cut one (a tour stop's autoplay and link at half on a
  390 x 844 phone, a line of its words on a 360 x 640 one), the content stops a little lower, so it waits wholly
  behind the foot, a scroll away (`clearOfFoot`; never higher: half keeps its share for the scene). The stop is
  measured with the content at its top, where it opens, not where the reader has scrolled to, so a resize later
  (the top row, the time chip) never moves it by a line under their eyes; and once a snap is over (its
  `transitionend`, at the latest `SNAP_WAIT_MS`), never on each of its frames. Without a foot
  the edge is the content's bottom over the entry buttons, and at half it never cuts a line of text (a panel's
  list of buttons keeps its rows). Lines are measured as line boxes (`Sheet.tsx` `linesOf`: a `Range` per text,
  one box per line, the leading included, so lines that follow each other touch); a control keeps 4 px of room
  above the edge unless that room would cut the one right above it (a list), and the content is never lowered by
  more than `MAX_LOWER_PX` (96): past that the fade does the work. Full stays under the top row where nothing
  sticks to its foot. The tour's words have no scroller of their own in the sheet. The snap is a 240 ms height
  transition, none with reduced motion or during a drag.
- **Words fade before the edge** (#75): while more of the content lies hidden below what shows,
  `data-sheet-more` is on the content and a mask fades the last 1.5rem above the edge the words pass under: a
  sticky foot's top (`--sheet-fade-end`, the foot's height from the bottom) while the words run under it, else
  the content's bottom over the entry buttons. A foot back in its own place (the words scrolled to their end)
  fades nothing, and so does content that fits; never at small, where the sheet shows exactly its one line.
  `Sheet.tsx` `hiddenBelow` sets it on every scroll, rest and snap's end. A data attribute, not a scroll-driven
  mask, so Safari and Chromium behave alike; the mask switches and never animates, so reduced motion needs nothing
  more. No line is ever sliced by a hard edge, and the fade says there is more.
- **Photographs in it** (#78): at half the card's photographs show the picture, its title and its line, clear of the
  fade on every phone: the section is a grid whose first four rows (picture, a share-alike picture's credit, title,
  line) share a fixed height, and the picture takes what the words leave, down to one row of 44 px buttons
  (`Photos.module.css`, `--at-half`; under 96 px Larger stands beside the arrow). At full the picture at 16:9, the sentences, the tabs and the row of small pictures. Previous and next are 44 px buttons on the
  picture, with "4 / 9", through every group. There is no swipe between photographs: a sideways finger on the picture
  is still the next world (see "Students first"), only a row of small pictures longer than the screen scrolls sideways.
  A link's photograph waits for the sheet to rest (`whenSheetRests`) before it unfolds, since a new card first rests small.
- **Moving it.** The handle is a 44 px button drawn as a bar: a tap (Enter, Space) steps up and from full back to
  small, ArrowUp / ArrowDown raise and lower, Home / End go to the ends (for what is unfolded, small is the height it
  folds to, `foldedNow`, so an open card, tour stop or clue goes up to full before it folds); its name says the height ("Panel height:
  half") and its hint how to move it. A drag on the handle or the header (pointer events, `touch-action: none`)
  moves it both ways; on the content only a touch that starts with the content scrolled to its top and moves down
  does (touch events, so it can `preventDefault` the scroll; scrolling inside never moves the sheet). Released, it
  rests at the next height after a flick (`FLICK_PX_PER_MS`, measured over the last 120 ms, so a finger that
  stopped first flicks nothing), else at the nearest; pulled well below small it presses the shown thing's ×
  (`data-sheet-close`), except a tour or the quick look, whose × is their own way out. The click a drag leaves on a
  button is swallowed; the next press clears that. The sheet takes its own events, so a drag never reaches the
  scene, and the scene stays fully usable above a small or half sheet.
- **A tap on the sky** (#59) with the sheet at half or full lowers it to small first (`skyTapAction` "lower"; a
  finger or a mouse); at small it hides the controls, as before.
- **Back and Escape** (decided): no sheet state is a step of the view history, so the phone's back gesture keeps
  stepping through views (#46). Escape keeps its one meaning on every screen, the way out to the whole system
  (#45): it does not lower the sheet first (only a marker's photograph it closes first, as on a laptop, #79). The sheet lowers and closes with its handle (keys included), its ×, a
  drag and a tap on the sky; a phone rarely has a keyboard, and a keyboard user has the handle's arrows.
- **Accessibility:** the handle is a real button with its height in its name; a `DockPanel` moves the focus to its
  title as it opens and back to its opener as it closes (the time controls give it back to the chip); every control
  in the sheet is 44 px.
- **The band** (#61): the sheet is its one writer on an upright phone (see "Framing what is free"). With a hunt's
  clue at small on a 360 x 640 phone every world "Look and find" asks for is in sight above it (#61's open limit).
- **#62** builds the students' side on it: links that open ready, the gesture hint, the swipe between worlds and
  Tools as tiles (see "Students first").
- **Tests:** `e2e/phonePanels.spec.ts` (390 x 844 and 360 x 640: no line cut by the foot at rest in a tour stop,
  a quick look step and a sky event, the fade while the words go on (always there on the 360 x 640 phone) and none
  at their end, a panel's words over the entry buttons; the main action of tonight's sky, the birthday, the flash
  and the delay above the fade; the handle's target over no header part and not the chip at small, half and full,
  in presentation mode too, and a tap 10 px above the sheet the scene's), `e2e/phoneSheet.spec.ts` (390 x 844 and 360 x 640: the scene shares, two rows in the sheet, half for
  panels, the card and tours, the handle by tap, keys and its name, drags by handle and header, the pull from the
  content's top and no drag while it scrolls, closing, the scene never moving, the chip, the sky's lowering, the
  band at rest and never during a drag, turning the phone, the hunt's worlds above the clue, Earth at half; laptops
  and tablets have no sheet; a finger's real scroll on the hunt's chooser, from its cards to the Start of your own
  hunt and back, on the clue with its hints and on the birthday, tonight's sky and the spacecraft list; the chooser
  on a phone on its side; every way into the chooser at half with a card in view, a picked hunt's clue at small, also
  from full, and at the home azimuth; End hunt from full; nothing in the content but `overscroll-behavior: auto`; a
  panel's own scroller on a laptop), `heights.test.ts`, `skyTap.test.ts`.

### Students first: a shared link on a phone (`sheet/gestureHint.ts`, `sheet/swipe.ts`, `dock/ToolsMenu.tsx`; #62)

Students open their teacher's links and the class QR code (#29, #50) on their own phones, held upright, and come
first when they and other viewers compete. Every kind of link is as likely as the others; each opens with the shared
thing ready in the sheet (#60), its main action in the lower half of the screen (thumb reach), and nothing to close
first: a link skips the opening and the quick look (#30, #44), and nothing else comes in front of the sheet.

- **What a link opens** (at `DEFAULT_HEIGHT`, #60): a tour stop at half with Back and Next stuck to the sheet's foot;
  a hunt's clue at small, its hint button with it, the worlds to find in the band (#61); a planet's or a moon's card
  small (a laptop-made `cam=` frames the same, #61; Jupiter and Neptune as big as a ringless planet, their faint
  rings running off the sides, see "Framing what is free"); a spacecraft's card small (following it too); a tool's panel at
  half (the light's flash and its signal delay, the birthday, tonight's sky). A panel brings its main action into
  view as it opens (`data-sheet-main`, `Sheet.tsx` `revealMain`: the flash's source and Send, the delay's
  destination and times, the birthday's calendar, the sky's "Are you near …?"), scrolling the words above it out of
  the way, so it is ready on a 360 x 640 phone too. It is placed once the content's stop is known (`clearOfFoot`),
  at the height the sheet rests at, above the fade with 8 px to spare (#75), so it never rests in the fade; in the sheet the light panel's words have no scroller of their
  own (`--light-panel-body-max: none`). Labels keep out of the whole sheet (`labels/Labels.tsx`), and the flash's ×
  on its label is a 44 px target on touch.
- **The tour on an upright phone** (`tours/TourCard.tsx`): the dots give their line(s) to the stop's words. The
  header says "3 / 11" (`solarSystem.tours.progress`) over a thin bar (`role=progressbar`, its text "Stop 3 of 11"),
  the tour's name wraps rather than being cut, and autoplay and the link sit under the words, so Back and Next have
  the foot to themselves (in German at 360 px they no longer squeeze). Jumping to a stop by its dot is a laptop's and
  a tablet's: they, and a phone on its side, keep the dots.
- **Swiping between worlds** (`sheet/swipe.ts`, pure, and `Sheet.tsx`): a sideways finger on a world's card in the
  sheet (`data-card-body`, touch only: a pointer that is not a mouse, or the content's touch events) flies to the
  next world or the one before, exactly as ArrowRight / ArrowLeft (`ui/focusCycle.ts` `cycleFocus`, from the world on
  the card, `ui/cardBody.ts`): the planets in order from the Sun, a planet's moons among themselves. To the left is
  the next world, outwards, like a carousel. It needs `SWIPE_PX` (48) sideways and `SWIPE_RATIO` (1.5) times as much
  sideways as up or down (`swipeDirection`); the axis is decided in the first 6 px, so an upright move stays the
  sheet's and a swipe never moves the sheet. The card follows the finger by 40 % (at most 72 px, `followPx`) and
  springs back in 200 ms; with reduced motion it does neither. `setFocus` marks the step, so Back (#46) returns; the
  click a swipe leaves on a button is swallowed; the next world's card keeps the sheet's height. The card is
  `touch-action: pan-y` in the sheet, its header `none`. Off on laptops, tablets and a phone on its side (no sheet
  there).
- **Tools as tiles** (`dock/ToolsMenu.tsx` `ToolTiles`, `ToolsButton`): on an upright phone Tools toggles
  `useHudStore.panel = "tools"`, a `DockPanel whole` in the sheet (one at a time through `keepOneOpen`), with a 3 x 3
  grid of tiles: the tool's icon over its name, in the menu's own words (so every help entry's "Tools, then …" fits
  both; a long German word carries a soft hyphen, `Licht­geschwindigkeit`), never cut, on two or three lines
  where a language needs them, each at least 64 px tall. What you do with a phone in your hand comes first
  (`PHONE_ORDER`: the hunt, your birthday, tonight's sky, a picture, side by side, then the light, spacecraft, the
  walk, the dictionary); a tool missing from it still gets a tile, last. Tiles keep `data-tool` and do what the
  menu's items do (`useRunTool`); a long press says what the tool does (`<Hint>`). All nine are in view without
  scrolling at 390 x 844 and at 360 x 640, in every language and level (at most 334 px of content, so on a 360 x 640
  phone the panel rises above half). Turned on its side, the phone gets the menu again. `e2e/support/hud.ts`
  `openTool` works with both.
- **The gesture hint** (`sheet/gestureHint.ts`, `sheet/GestureHint.tsx`): three moves have no button: dragging the
  sheet's handle, a tap on the sky that hides the controls (#59), and the swipe. A short card shows them once, on a
  phone held upright with a finger (`isUprightPhone() && isTouch()`), in every language and at both levels
  (`solarSystem.gestures.*`).
  - **Once:** localStorage `orbitalia.gestureHintShown`, set when it appears; with storage blocked, once per visit.
    `playwright.config.ts` presets it, as it does `introSeen`; `e2e/studentsFirst.spec.ts` clears it.
  - **When** (`watchGestureHint`; every change starts the wait again): the sheet shows a world's card
    (`useSheetStore.world`), where all three moves can be tried, and the scene (`useHudStore.sceneOn`, set by the
    camera rig's first frame) has been at rest (`cameraMoving` false, no drag) for `REST_MS` (2 s). On a link to a
    planet or a moon that is soon after it opened; over a tour, a hunt or a tool it waits until the card is back (over
    the hunt the sky's tap hides nothing and there is no card, and on a 360 x 640 phone it would leave no room to
    find the answer). A first visit without a link waits for the opening, its hints and the quick look, and for a
    world to be chosen. Never while presenting, never with the controls hidden, never on a laptop, a tablet or a
    phone on its side.
  - **Where:** the foot of the open row, right above the time chip (`.gestures` in `SolarSystem.module.css`), never
    over the sheet, its handle or what it holds. It is `data-sheet-above`, so the band the camera frames into (#61)
    ends at its top while it shows: it covers no world. It is more opaque than a panel, so its words read over a
    planet.
  - **Until:** its OK ("Got it"; its hint says it will not come back) or ×, or one of its moves: a drag of the sheet
    or a tap on its handle (`Sheet.tsx`), a swipe of the card, a tap on the sky. The sky's tap only takes it away:
    `[data-gesture-hint]` is in `present/skyTap.ts` `DISMISSIBLE`, and `onSkyTap` returns "none" after
    `dismissGestureHint()`, so that tap neither hides the controls nor lowers the sheet. It also goes when the card
    makes way, presenting starts or the controls hide.
- **Children's words fit** (German at the simple level, 360 x 640): the card's header puts the tagline on a line of
  its own under the name and the buttons when either would wrap beside them (`useTaglinePlace` in `ui/BodyInfo.tsx`
  measures and sets `data-tagline`, so a short tagline keeps the compact header and the scene its share), and
  Compare says "Compare" there (`solarSystem.card.compareShort`), and only shows its scales where a name needs the
  word's room beside the small photograph (`data-compare="icon"`, #78; its name stays); the hunt's and the tour's names wrap; the phone's
  entry buttons are as wide as their words need (`flex: 1 1 auto`: "Herramientas" whole). `e2e/studentsFirst.spec.ts`
  `truncated` finds text wider than its box, or ellipsised, in the card's header, the time chip, More, the entry row,
  the tiles, the tour's header and foot, the hunt and the gesture hint.
- **Tests:** `e2e/studentsFirst.spec.ts` (390 x 844 and 360 x 640, touch: every kind of link, its main action in the
  lower half and topmost, nothing in the way, finger sizes; the swipe to Mars and to Venus, Back, the card following
  and springing back, an upright or short move that is no swipe; the tiles: order, size, no scroll, a tile opening
  the hunt; the compact progress; a tour stop's autoplay and link never half under Back and Next, at rest or
  scrolled to the end, in English and German at the simple level; German at the simple level with nothing cut off;
  the gesture hint once, clear of
  the sheet, the band above it, OK, the sky's tap that neither hides nor lowers, the swipe, waiting over a hunt; a
  laptop and a tablet with no hint, the menu and the dots), `swipe.test.ts`, `gestureHint.test.ts`,
  `skyTap.test.ts`.

### The way in and the way back (#45)

The solar system is the app: there is no start page or main menu.

- **The bare address opens it.** `src/routes/index.tsx` redirects `/` to `/solar_system` (`replace`, keeping the
  search, so `/?lang=de&reading=simple` still works). A first visit gets the opening (#30) and the quick look (#44)
  there, since a redirect carries no simulation parameter (`hasExplicitView`).
- **Everything the old menu offered is at most two actions away:** Tours (an entry point), and in Tools tonight's
  sky, your birthday, the hunt, side by side, the walk and the dictionary. Tools → the dictionary opens the entry of
  whatever is in view (`ui/dictionaryEntry.ts` `nearestDictionaryEntry`: the body, else the world it circles, else
  the Sun).
- **Inside the solar system, the way back to the overview** is the overview button (top left, its hint says so)
  and Escape, from anywhere (a photograph open beside its place closes first, #79); a click on empty space never moves the camera (#47, see Picking). One step back is
  Back, the arrow beside it (#46, see "Back: the view history").
- **Every other page leads back** (`hooks/useBackToSolarSystem.ts`; the dictionary, the walk, the comparison and
  help, each with the same left-arrow "Back" button): the browser's back when the visitor came from
  inside the app, so they land exactly where they left (every view is in its address); a page opened straight from
  a link goes to a sensible view instead (the dictionary: its world; the walk: true scale; the comparison: its first
  body; help: the overview). The not-found page links to `/solar_system`.

## Birthday (`features/solarSystem/birthday`, `src/store/birthday.ts`; #26)

"Your birthday in space": a birth date picked in a calendar (never typed) gives the age on every planet, the next
birthday there as a date (and a trip to it), local days lived, the distance Earth carried you around the Sun, and the
weight on the Sun, the planets and the seven large moons.

- Maths (`birthday.ts`, pure): a year is the sidereal `orbit.periodDays`; a birthday on a planet is
  `birthJD + n * year`, the instant it is back where it was at the birth. On Earth ages count calendar birthdays (29 Feb falls on
  28 Feb). A birth date is a calendar day that stands for its noon UTC (`arrivalJD`, the instant the planets fly to).
  Solar day: `1 / solar = 24 / rotation.periodHours - 1 / year` (sign = retrograde). Gravity: the curated
  `info.gravity` (the dictionary's number), else `G M / R^2`; weight = kg x g / g(Earth). Distance: Earth's orbit
  length (Ramanujan) x orbits since birth.
- UI: Tools → Your birthday opens it (#42); `Birthday.tsx` has the panel slot, rendered in the HUD's dock; `BirthdayPanel.tsx` (lazy, with
  `@mantine/dates`) is a non-modal panel of the dock (a sheet on phones) so the scene stays visible. Picking
  a date `travelAndStop`s there; each planet's next birthday is a button that does the same.
  `/solar_system?birthday=true` opens it (the help page's link).
- Privacy: `useBirthdayStore` is memory only (no storage, nothing sent). While a birth date is entered the URL
  carries no `t` (`hidesTimeInUrl`, read by `urlSync.ts`), because the clock then shows the birth date. "Save as
  picture" is the postcard of the view (#33, see Postcard) with the ages and distance from `card.ts` (`cardText`)
  as its extra facts, and today's date, never the birth date.

## Postcard (`features/solarSystem/postcard`, `src/store/postcard.ts`; #33)

"Take a picture" (the camera button in the teacher bar, beside the language menu): the view as it is on screen, with no HUD, stamped and
handed to the visitor. Everything happens on the device: no upload, no server, no storage.

- **Capture** (`capture.ts`, `SceneCapture.tsx` in the Canvas): no `preserveDrawingBuffer` and nothing per frame.
  At the click `snapshotScene` renders the scene once more, synchronously, and copies the drawing buffer before
  the browser clears it; that render uses a pixel ratio raised until the long side is at least
  `CAPTURE_LONG_SIDE` (1920 px, at most `CAPTURE_MAX_SIDE` 4096; `captureRatio`) and put back at once (the next
  animation frame redraws, nothing flickers). Labels are DOM: `readLabels` reads the label layer
  (`[data-label-layer]`) as painted (text, box, computed font, colour, opacity) and `draw.ts` paints them back with a
  halo. Only the canvas and the names are taken; HUD panels, hover rings and badges never are. On a phone the screen
  draws the subject in the band its HUD leaves free (#61); the picture has no HUD, so that one render centres the
  lens again (`setPivotLift(camera, 0)`, put back at once) and the names move down with the scene.
- **Snapshot** (`takePostcard(extra?)` in `take.ts`, call it from the click): the shot, the simulation JD, the subject
  (`postcardSubject`: the selection, else the focused body), the drawn scale preset, `hideDate`
  (`hidesTimeInUrl`: a birth date is entered) and `postcardLink` (the page URL with `t` pinned to the moment on
  screen, or without `t` while hidden) go into `usePostcardStore`; `PostcardSlot` then opens the lazy dialog.
- **Text** (`postcard.ts`, pure): title (body name, else "Our solar system"), the UTC date (none while hidden),
  the caption (the body's tagline; the visitor may edit it), the preset's scale statement
  (`solarSystem.postcard.scaleNote.*`: a copy passed around never pretends to be to scale), the app's name and the
  file name `orbitalia-<subject>-<YYYY-MM-DD>.png`. Strings: `solarSystem.postcard.*`.
- **Drawing** (`draw.ts`, Canvas 2D): the picture in a dark mount with a hairline, the stamp below (accent line,
  title, date, caption, extra rows in 4 columns beside a landscape picture or 2 below a portrait one, note, scale
  statement, app name) and a QR code of the link (`qr.ts`, `uqr`, error correction M, loaded with the dialog).
  All sizes derive from `postcardUnit` (a 34th of the picture's short side, at least a 62nd of its long side).
- **Dialog** (`PostcardDialog.tsx`, a Mantine modal; full screen on phones): preview, caption, switches for the
  names and the QR code, then Save picture (download), Copy picture (`ClipboardItem`, where supported), Share (the Web
  Share API with a file, where `canShare` allows: phones) and Copy link. Escape closes the dialog only: the
  overview button's Escape ignores keys inside a modal dialog (`aria-modal`).
- **For other features:** `takePostcard(extra)` with a `PostcardExtra` (`title`, `caption`, `date` (null: none),
  `rows` of `{ id, label, value, color? }`, `note`, `fileName`) stamps a feature's own facts under the view; the
  birthday panel is the worked example; `facts` (sentences) and `scaleNote` (a page with a scale of its own) too. A page
  without the 3D scene draws its own `SceneShot` (`image` canvas, `ratio`, `labels`), calls
  `usePostcardStore.getState().show(...)` and renders `<PostcardButton onTake>` and `<PostcardSlot />`: the
  comparison is the worked example (`features/compare/picture.ts`).

## The dictionary (`features/solarDictionary`, route `/solar_dictionary`; #53)

One page per world for the Sun and the eight planets (decided 6 Oct 2026: no dwarf planets or moons): a turning
globe with its surface maps, the key numbers compared with Earth (`utils/getSidebarLabels.ts`), the tagline and
description, and the stories a reader opens.

- **Sections the reader opens** (`components/WorldStories.tsx`, a Mantine `Accordion`, one open at a time, closed
  panels unmounted): _Made of_, _Weather_ and _Names_. The open one is URL state (`?section=madeOf|weather|names`,
  `search.ts`) and stays open from world to world, so a class can go through the planets' weather one by one. On a
  desktop they sit under the description in the right-hand column, which scrolls; from 900 px down to a phone the
  description is hidden and the sections form a bottom sheet (at most 55 % of the height) under the globe.
- **On a phone** (`$phone`, #75) the page is one column that scrolls, nothing over anything. The page is its own
  scroller, one screen high (`height: 100dvh; overflow-y: auto`, like the help page: the body never scrolls,
  `index.html`), so a finger and a wheel both move it. The way back and the corner stay fixed at the top on an
  opaque band the width of the screen (`.page::before`), whose last 0.75rem fades: what scrolls up passes under
  it, never sliced between the two buttons. Under it the nine worlds in one row in the page's flow, never over the
  facts' headings, which scrolls sideways where nine 44 px targets do not fit (snapping to a world, the chosen one
  brought to the row's middle, `Navbar.tsx`); its ends fade over a dot and a half where more worlds lie past them
  (`data-more-start`, `data-more-end`), so the last dot in view always fades and the row says it goes on (the help
  entry says so too); the globe in a box of its own (`Stage.module.css` `.globe`,
  `min(36dvh, 20rem)`, the camera closer so it fills it); the facts in one column at a size a student reads (the
  value 1.125rem, its sentence 0.9375rem, the label 0.8125rem, no letter-spaced micro type and no bars); then the
  tagline and description (shown again: the page scrolls) and the sections, in the flow below the facts. A
  section a link opens waits there (the page does not jump past the globe); one the reader opens comes up to the
  top, clear of the fixed bars (`scroll-margin-top`). Laptops and tablets are unchanged.
- **Made of** (`MadeOf.tsx`): the cut-away picture (`CutAway.tsx`, an inline SVG drawn from the layer data: the
  world's outside in its `surface` colour with a quarter cut away, one wedge per layer from `outer` and `color`; a
  layer never thinner than `MIN_BAND` of the radius so a crust shows, which its note says), the legend (the layers'
  thickness from the body model's radius, not at the simple level), what it is made of, its air (the gases and their
  shares, not at the simple level) and how heavy it is: mass in Earths and mean density from the body model's mass and
  mean radius (`utils/heft.ts`), told as "would it float in a bathtub" (only Saturn does). The SVG is `role="img"`
  with a `<title>` and a `<desc>` that lists the layers.
- **Weather** (`Weather.tsx`): both ends of the range with what they are (`TEMPERATURE_RANGES`: day and night,
  warmest and coldest, the measured records, the clouds and near the core, the clouds and higher up where no core
  temperature is published (Saturn, Neptune), the surface and the core, or the same day and night for Venus), then
  why. **Names** (`Names.tsx`): each nickname with its picture and how it came about, where the name comes from, the
  story of this language's own name where it has one (`localName`, only the active locale's, never borrowed: Erde,
  Země, Tierra, Terre, the Romance weekdays, the old Czech planet names), and how it was found. Each section ends
  with links to its sources. At the simple level every section leads with a picture or an icon (`icons.ts`).
- **Facts are data, with their sources.** `src/data/worlds.json` (zod schema `src/data/worlds.ts`) holds per world
  the layers (`outer` as a fraction of the mean radius, colours), the gases (percent by volume or by atoms, where
  the source gives shares), the temperatures (`{ c }` or `{ k }`, as the source states them), the nicknames (id,
  icon), the discovery (`ancient`, `home`, `telescope` or `predicted`, with its year), the locales whose own name has
  a story, and for every fact its `sources`: the public pages that state it (NASA fact sheets and NASA Science, the
  WMO records, Juno and Cassini results, etymological dictionaries: etymonline, DWDS, SSJČ, RAE, CNRTL). The giants'
  layer boundaries are model estimates and their texts say so. Mass and density stay in the body model;
  `heft.sources` says where they are stated. The words are `src/locales/<locale>/worlds.json` (`worldText.ts`:
  `layers`, `gases`, `worlds.<id>.{madeOf, air, weather, nicknames.<id>.{name, story}, name, localName?,
discovery}`), plain text, one value or one per reading level. No text may state a fact its sources do not.
- **Quantities follow the reading level through one function** (`utils/quantity.ts` `levelQuantity`, #51's rule):
  temperatures through `@/i18n`'s `formatTemperature` (the app's one word ladder at simple, "Hotter than an oven",
  capitalized as a value of its own; °C at standard; kelvin with °C at advanced), powers of ten through
  `formatScientific`; what stays here is the dictionary's own: mass in Earths with the Sun and Earth as special
  cases (at simple never above 100: "heavier than 100 Earths put together"), density against water (buckets of
  water at simple), layer thickness in km, not at simple. The sidebar's average temperature uses it too.
- **The contract** (`stories.test.ts`): every world has layers for its picture, its air, a range the right way
  round, a nickname, a name origin and a discovery, each with https sources; every locale has exactly the facts'
  worlds, nicknames, layers and gases, every story at every reading level, a local name story exactly where the data
  lists that locale, simple texts without numbers above 100 or units, and the year of every discovery in its standard
  text. `e2e/dictionary.spec.ts` opens the sections, and on a phone (390 x 844, 360 x 640, 844 x 390) scrolls the
  page with a wheel and a finger (CDP touch events; nothing clicks); `e2e/phonePanels.spec.ts` checks the phone's
  column at 390 x 844, 360 x 640 (German at the simple level too) and 844 x 390: no text over another at the top,
  the middle and the end, the way back and the corner on the band, the dots in one row above the facts and their
  faded ends, the facts' sizes, the sections after the facts. Adding a world's story: its facts in `worlds.json`, its words
  in every locale.
- **Entry:** Tools → the dictionary (the world in view, #45) and "Read more in the dictionary" on a world's card
  (`ui/dictionaryEntry.ts`: Sun 0, planets 1..8).

## Comparison (`features/compare`, route `/compare`; #24)

Two or more bodies side by side at true relative size, independent of where they are, with comparisons a class can
discuss. A page of its own (plain DOM, no WebGL: light on phones, crisp on a projector, easy to screenshot), so the
whole comparison is its link: `/compare?bodies=earth,jupiter,saturn&t=<jd>` (`search.ts`; `t` absent = now).

- **The list** (`selection.ts`, pure): `bodies[0]` and `[1]` are the pair the facts talk about, further ids are drawn
  alongside (at most `MAX_COMPARE` = 10). A missing or short list is completed (`completeBodies`, `defaultPartner`:
  Earth for the Sun and planets, the Sun for Earth, our Moon for moons, Earth for the Moon) and written back to the
  URL. Pickers reuse the focus picker's `focusOptions`. A click on a drawn body outside the pair `promote`s it into
  the pair.
- **Ideas** (#40) are pure data, `COMPARE_PRESETS`: a body list (its link), a group (`COMPARE_PRESET_GROUPS`: sizes,
  moons, surprises; `compare.ideaGroups.<group>`), and the fact that makes its point (`lead`, a `PairFactKey`). Text:
  title `compare.presets.<id>`, one-line teaser `compare.teasers.<id>` (every locale and reading level). The page
  recognises an idea by its **set** of bodies (`presetFor`: swapping or promoting keeps it, adding or removing a body
  leaves it) and then names it above the facts and passes `lead` to `pairFacts` (also for the postcard). New idea =
  one entry + its strings; `ideas.test.ts` checks each teaser's claims against the data.
- **The drawing** (`layout.ts` pure, `Stage.tsx`): one scale (px per km) for every body, the largest at which the
  tallest body fits the height and every slot (at least the label's width) fits the width; if even the narrowest slots
  do not fit, the row scrolls sideways. Order of the system (`drawOrder`: the Sun, each planet with its moons). Each
  globe is a disc painted with `textures.base` (half the map across it) and a CSS shade, turned by `axialTiltDeg`;
  rings are a radial gradient seen from `RING_OPENING` (Saturn's A/B/C rings and Cassini Division by radius, the others
  a faint band). A body under `MIN_VISIBLE_PX` across is circled and named in the caption, never enlarged. Slots carry
  `data-body`, `data-role` (`first`/`second`/`extra`) and `data-radius-px` for tests.
- **The facts** (`compareFacts.ts`, pure, `FactsPanel.tsx`): `pairFacts(a, b, i18n, { jd, live })` gives size,
  volume, mass, weight (on Earth when it is one of the two, else on the first), year (both round the Sun) or orbit
  (both round one planet), solar day (a moon's under its planet's year: our Moon 29.5 days), the strange calendars
  (Mercury's day longer than its year, Venus turning slower than it orbits), and the true distance at `jd` in light
  time (with the closest/farthest range for siblings and parent/child). Physics reuses #26's `surfaceGravity`,
  `solarDayDays`, `hasNoSurface`, `formatBigNumber` and #16's `roughly`. Sentences are `compare.facts.*` with simple
  and advanced variants; German picks articles and prepositions by `<role>Id` selects. Under the facts, each body's
  first authored comparison (#11).
- **Postcard** (#33, `picture.ts`): the camera button in the header redraws the stage with Canvas 2D from the same
  `layoutStage` at 1920 x 1080 (textures, shade, tilt, `ringStops` from `Stage.tsx`, circled tiny bodies; names and
  sizes as the postcard's labels) and stamps the pair's comparisons under it (see Postcard).
- **Entry:** the focused body's card (`ui/BodyInfo.tsx`) has "Compare with…" in its header (always in view, also while a
  phone folds the facts); it opens the body with its default partner at the moment on screen (`links.ts`
  `compareSearchFor`: `t` unless the clock shows the present, `isLive` in `src/sim/live.ts`, shared with the URL
  sync and the tours since #69). "Back" returns through the history, else to
  `/solar_system?focus=<first>`.

## Scavenger hunt (`features/solarSystem/hunt`, `src/store/hunt.ts`; #34, #52)

Clues a class solves by finding a world in the scene and selecting it: the exploration is the point, the selection
is the receipt. No score, no timer, no ranking, no failure state; a star for every find.

- **Content is data.** `src/data/hunts.json` holds the question bank (`id`, `difficulty` easy/medium/hard,
  `answers`: body ids, any of which solves it; optional `frame`: the body that must be held still, #31; for Easy
  clues `picture`, the body whose picture shows what to look for, and `at`, the planet the camera visits first for
  a clue about its moons) and the ready-made hunts (`id`, question ids in order). A hunt's difficulty is its
  hardest clue's (`difficultyOf`); each clue keeps its own, so a teacher's own hunt may mix them. The words live in
  `src/locales/<locale>/hunts.json` (`hunts.<id>.{title, description}`, `questions.<id>.{clue, hints[], found}`;
  plain text, one value or one per reading level, like `bodies.json`; read by `hunt/text.ts`). `hunt/hunts.test.ts`
  is the contract: answers are real bodies; Medium and Tricky clues and discoveries are written for every level,
  with simple-level hints; Easy hunts have 3–5 Easy clues (at least two of 5), each with a picture of its one
  answer, two hints, one short sentence per clue, hint and discovery, no number above 20, and `at` exactly for the
  moon clues; at least two hints everywhere, the last naming the answer. A new clue or hunt is an edit of those
  three files.
- **Difficulty is a real choice** (#52): Easy (ages 6–8), Medium (9–11), Tricky (12+; `hard` in the data). The
  chooser's segmented control filters the hunt cards (`huntsOf`); it opens on `DEFAULT_DIFFICULTY` for the reading
  level (simple → Easy, standard and advanced → Tricky) and keeps the viewer's pick while the page is open
  (`useHuntStore.difficulty`, not stored). "Make your own hunt" lists the whole bank under the three levels.
- **Easy clues are answered by looking** (`hunt/startView.ts`): when an Easy clue is asked, the hunt asks the
  navigation store for its start view (the camera keeps one owner): `reset()` to the overview, or for `at` the
  planet with the featured moons out to the one beyond the answer (`framedMoons`, `moonSystemShot`'s direction),
  names on, Moons on. Both are framed clear of the docked panel: `clearanceOf` measures the dock (on a phone, #61:
  the camera frames the band above the clue's panel, and the clearance is that band; picked from the chooser, the
  sheet is on its way down, so the shot waits for the band of where it rests, `whenSheetRests`, at most 2 s, and not
  at all without a sheet); the overview stays
  the home view when the answer and its name are clear, else it turns round the Sun the least that brings them into
  the clear (`overviewShot`, `overviewPx`; the planets keep their size, which matters in Poster, #54) and backs off
  only when no turn is enough; a moon system backs off as far as its orbits need (`moonsShotDistance`). Reduced
  motion jumps. The start view is one step of Back (#46, `markStep` in `goToStart`), like a tour stop: Back returns
  to where the viewer was before the clue, and a clue asked where the camera already is leaves no entry (the
  recorder writes in place, tested with the real recorder in `startView.test.ts`). "Show me" is a step too.
- **Help while an Easy clue is on screen** (`useHuntStore.assist`, set by the panel): the labels carry a picture
  beside the name for the Sun, the planets and the moons of the planet in view (`labels/LabelLayer.tsx`
  `labelPicture`), so a child matches the clue's picture; small targets are twice as large
  (`scene/BodyPicking.tsx`, `EASY_TARGET_FACTOR`; an empty click never moves the camera for anyone, #47).
- **Pictures** (`ui/BodyPicture.tsx`): a body's own surface map on a shaded disc (the comparison's globes, #24),
  with Saturn's bright rings; no image files of their own. Sized by the font size. Used by the clue, the Easy hunt
  cards, the sticker of a find, the finish and the labels.
- **Hints show rather than tell at Easy** (`hunt/spot.ts`, `HuntSpot.tsx` in the HUD, `HuntSpotTracker.tsx` in the
  Canvas placing it every frame like #30's pulse): the first lights up a part of the sky with the answer off its
  centre (`areaPlacement`), the second makes the answer pulse, then "Show me". Every clue has simple-level hint
  texts; reduced motion keeps the circle and ring still.
- **Read aloud** (`hunt/speech.ts`): a speaker beside the clue (with "We are at Jupiter." for an `at` clue), each
  hint, the discovery and the finish reads it with the browser's own voice for the language (`pickVoice`: the
  locale's region, then the browser's languages in order, then the default voice, then a local one; unit-tested).
  No voice for the language: no speaker. The voice is part of the app's sound (#32): it speaks only while sound is
  on, muting stops it (`useSoundStore` subscription). A speaker press asks for sound like Listen; starting an Easy
  hunt by a click asks for it too unless the viewer muted sound in this visit (`useSoundStore.muted`), and then
  every Easy clue, hint, find and the finish are read out as they appear. A hunt opened from a link stays silent
  until a speaker is pressed.
- **Answering** (`hunt/watch.ts`): the hunt watches `selectedId` (and `frameId`) in the sim store; it has no picking
  of its own, so a click, a label (#20) or the picker (#16) all answer. A selection that already answers a new clue
  is let go (`select(null)`), so every answer is a fresh choice. A miss only sets kind words (`guessOf`: "other",
  "warm" on the planet of a moon that answers, "almost" for the right body outside the clue's frame). Hints
  escalate; after the last one "Show me" (`showAnswer`) flies there (or applies the matching #31 preset), which
  solves the clue.
- **Rewards**: one star per clue in the header (bigger at Easy), a star popping out with a burst of sparks on every
  find and, at Easy, a sticker of the world; #32's chime when sound is on; reduced motion drops the animation. The
  finish shows a star per clue, the worlds found (with their pictures) and "Make a certificate"
  (`hunt/certificate.ts`): the postcard of the view (#33) with the hunt, today's date and every world found as rows,
  to save, copy or share like any postcard.
- **Store** (`useHuntStore`): the hunt `key`, `step`, `hints`, `phase` (asking/found), `found` bodies, plus panel
  state, `difficulty` and `assist`. Progress (only the first five) is kept in sessionStorage (a reload mid-lesson
  keeps it; nothing leaves the device). `browse` shows the chooser and keeps the hunt, so it can be carried on (the
  finish, a `?hunt=true` link); `cancel` ends it: progress and its stored copy gone, the panel open on the chooser,
  `difficulty` kept (`EndHunt` sets it to the hunt's level first when the viewer has picked none). Ending moves no
  camera: `Play` and `Asking` unmounting stop the voice, the watching, the spot and the assist; the URL follows to
  `?hunt=true`, replacing its entry, so Back keeps its steps.
- **UI**: Tools → Scavenger hunt opens it (#42); `hunt/Hunt.tsx` has the panel slot, in the dock;
  `HuntPanel.tsx` (lazy) is a panel of the dock like the birthday panel and carries the HUD `.panel` class, so
  labels avoid it: the chooser (difficulty, hunt cards, "Make your own hunt" from the whole bank), then the stars,
  the clue in large type (larger at Easy, with its picture), hints, the discovery text and a finish. It folds to the
  clue alone. "End hunt" under the clue or find (`EndHunt`; not folded, not on the finish) is the way to another
  hunt: at once with no star yet; with one it asks in its own place, Keep playing first and in focus (a double tap
  falls on it), with the speaker beside an Easy clue, and the question closes when the clue or phase moves on. The panel's × only closes: reopening carries on. The chooser opens at its top,
  whichever box had scrolled the hunt (its body, or the phone's sheet at the height it rested at); on an upright phone
  at half, its cards in view, and a picked hunt's clue at small (`data-sheet-kind`, "The phone's sheet"). In projector mode
  (#29) everything grows with the root font; the e2e test checks an Easy clue at 1366 x 768 there.
- **Links**: `?hunt=true` opens the chooser, `?hunt=<hunt id>` or `?hunt=<question ids joined by ".">` (a teacher's
  own hunt, `resolveHunt`) opens that hunt. The route keeps `hunt` on every navigation (`retainSearchParams`), so
  the store mirror in `urlSync.ts` leaves it alone; the panel sets and clears it. "Share" builds
  `/solar_system?hunt=…&lang=…&reading=…` only, so every student starts the same hunt in the teacher's language.
- **Tests**: `hunts.test.ts` (the bank and its words, Easy rules, answering), `speech.test.ts` (voice choice, sound
  gating), `spot.test.ts`, `startView.test.ts`; `e2e/hunt.spec.ts` with `e2e/support/speech.ts` standing in for the
  voices headless Chromium lacks.

## Light travel (`src/sim/light.ts`, `src/store/light.ts`, `features/solarSystem/light/`; #27)

Every light time comes from TRUE positions; only the drawn front goes through the scale engine.

- Pure (`src/sim/light.ts`): `SPEED_OF_LIGHT_KM_S`, `lightSeconds`, `frontRadiusKm(emitJD, jd)` (c x simulation
  time since the flash, 0 before it), `truePositionAt` (one body's true position at any JD), `arrivalJD` (solves
  |pos(t) - origin| = c (t - emitJD): the light meets a body where it is on arrival), `distanceBetweenKm`,
  `neighbourhoodRadiusKm` (Hill sphere, at least 4 radii) and `distanceRangeKm` (the min/max over both orbits, e.g.
  Mars 3 to 22 light-minutes from Earth).
- Store (`useLightStore`): `pulse` = `{ emitterId, emitJD }` only; the front is a function of the clock, so it
  pauses, speeds up and runs backwards with everything else. `send()` also sets the clock to 1x forwards (real time
  is the lesson; faster is a deliberate click in the time controls, and the panel says the clock still counts true
  travel time). Panel state (`open`, `tab`, emitter, delay target). Not persisted or in the URL.
- Drawing (`light/lightFront.ts`, `LightFront.tsx`, in the Canvas after the markers): the circle where the light
  sphere cuts the plane through its source, centred on where the source was when it sent the flash (fixed in the
  Sun-centred frame), plus a faint glow fan and a DOM label ("Light · 4 min 12 s") riding on it toward the next body
  it reaches. The label is in the label layout since #74 (`light/frontLabel.ts`, a `LabelExtension`; see Labels):
  `LightFront` writes the point it rides on (`FrontLabelAnchor`) every frame, the layout places the label beside that
  point (above it first) ahead of every other name, keeps it from under the panels and fades it; `FrontLabelLayer`
  (DOM beside the Canvas) writes its clock 10 times a second, measures it again when its width changes, and fades its
  inside with the front (below 15 % it gives its place back to the other names). Its stop button is part of the
  label's box, beside the words and never over them, so no other name is drawn over it; on touch the button is a
  44 px target with the small circle drawn at its start.
  Each point is drawn like a body: anchor's drawn position + `displayOffset` of its true
  offset from the anchor. The anchor is the Sun (the planets' rule, so the front crosses every drawn planet exactly
  on arrival in every preset), except while the front is inside the source planet's neighbourhood (a planet, or a
  moon's planet): then that planet with the moons' rule, so the Earth -> Moon flash crosses the drawn Moon at 1.3 s.
  That early front fades out over the outer 40 % of the neighbourhood, where the two rules disagree (in every preset
  but true scale, where both are the identity). In an anchored frame (#31) a Sun-anchored point moves like a planet
  at that place would (`framedOffset` from each anchor, weighted; `mapTruePointKm`), so arrivals stay on time.
- Panel (`light/LightPanel.tsx`; Tools → Speed of light opens it in the dock since #42, `LightSlot mode="panel"`;
  while it is closed and a flash is out, `LightSlot mode="chip"` shows the running clock and its stop button under the picker): Flash (source picker, running clock, distance covered, clock note with "Back to real time",
  arrivals `pulseArrivals` announced in an `aria-live` line), Signal delay (from Earth to any body: picked, or the
  scene selection; one way, round trip, live distance, range, what it means for a rover), Farther out (Proxima
  Centauri, the galactic centre, Andromeda). Durations: `formatDuration` in `light/lightTravel.ts` (ICU units under
  `solarSystem.light.duration.*`, abbreviated at standard/advanced, spelled out at simple).
- Turning it off (#38): `flashState(seconds, pastPlanetsSeconds(pulse))` (`lightTravel.ts`) gives the flash's phase
  from the clock alone: travelling, then "leaving" once it has passed every planet (label "Beyond the planets · …"),
  lingering for `FLASH_LINGER` and fading over `FLASH_FADE` (fractions of the time to pass the planets), then
  ended. The pulse stays in the store, so running time backwards brings it back. While the flash is on screen it can
  be stopped (`clear()`) from the closed light button (an x beside the clock), from the x on the front's label, from
  a button under every tab of the open panel, and with the presenter key X (#29).

## Help page (`features/help`, route `/help`; #43)

Every user-facing feature, what it is, why it is worth using, how to use it and a "try it" link that opens the app with
the feature ready; then the controls and shortcuts (mouse, touch, keyboard) and the credits with their licences.
**Keeping it current is a rule** (`CLAUDE.md`): a change that adds, changes or removes a user-facing feature updates its
entry, in every locale and reading level, in the same change.

- **Content is data.** `src/data/help.json` holds the groups in page order (`lookingAround`, `time`, `sizeDistance`,
  `light`, `comparing`, `teachers`, `games`, `community`: the way people think, not the code), the entries (`id`, `group`, `try`: an
  app path with its search params, never `lang`/`reading`), the rows of the controls table and the credits (`name`,
  `url`, `section` data/maps/photos/models/sounds/software/app, `licence` id). The words live in `src/locales/<locale>/help.json`
  (`entries.<id>.{title, what, why, how[]}`, `groups`, `controls.<id>.{action, mouse?, touch?, keys?}`,
  `creditSections`, `credits`, `licences`), plain text, one value or one per reading level like `hunts.json`, read by
  `content.ts` (`entryText`, `groupText`, ...; no body data, so the page's chunk stays light).
- **Add an entry** (no code): an object in `help.json` `entries` (in page order within its group) and its
  `title`/`what`/`why`/`how` in every locale's `help.json`, with a `simple` and a `standard` value for `what`, `why` and
  `how` (the teachers' group may stay standard only); `how` steps quote the on-screen labels of that locale (the simple
  label at the simple level). If the feature has no URL state, add a param that opens it (as `?birthday=true`,
  `?light=flash`) rather than a link that needs extra clicks. Then `pnpm test` and the e2e suite.
- **The contract:** `help.test.ts` validates both files, holds every locale to English's keys and reading levels,
  requires the simple level outside the teachers' group, and checks every `try` link: a real page, every param
  surviving that page's own zod schema unchanged, and meaning something (known body ids, scale preset, camera, hunt,
  comparison bodies). `e2e/help.spec.ts` clicks every "try it" on the page and fails on any console or page error.
- **Links** (`links.ts`): `parseTryLink` parses a `try` with the router's `defaultParseSearch` into a `<Link>`'s `to`
  and `search`; the root route keeps the viewer's `lang` and `reading`. `/help?q=` is the search (every word, in the
  reader's language, case and accents folded), `/help?topic=<entry | group | controls | about | credits>` scrolls there and
  highlights it (for #44's last step; the shortcut list's link uses `topic=controls`).
- **One click from every screen, in one place:** `HelpButton` beside the language menu, top right: in the solar
  system's teacher bar (on a phone, More's Help group, #59), and `CornerBar` (help + language, fixed top right) on every page without the HUD (dictionary,
  walk, comparison, not found). A new page renders `<CornerBar />`, and a way back (`useBackToSolarSystem`, #45).
- **About** (#45): what the start page used to say (the name, "To the stars!", who made it) is the page's "About
  Orbitalia" section (`help.about.*` in `ui.json`), before the credits.
- **On the scene** the Help button opens the page in one click; its chevron (#30's `IntroMenu`) holds the page again,
  "Play the opening again" and "Show how to move around". `?intro=play` replays the opening (the `opening` entry).
  On a phone both are under More (#59): the page first in its Help group, then the rest of the menu.
- `?light=flash|delay|beyond` on `/solar_system` (`light/LightLink.tsx`) opens the light panel on that tab, `flash`
  with a flash already sent from the Sun: an instruction only, dropped from the URL like `birthday`.
  `?craft=<spacecraft id>` (`spacecraft/CraftLink.tsx`) selects a spacecraft (#35) and flies to it once its
  trajectory has loaded, the same kind of instruction; with `&follow=true` it is the follow view itself (#57, the
  `rideAlong` entry's link opens Voyager 1 shortly before Jupiter at Watch's speed), and with `&photo=` the card a
  photograph is on (#82).
- Every image source is credited one by one under "Surface maps", read from `src/data/credits.json` (the Sun's and
  the planets' textures from `data/planet-textures.json`, the moons' from `data/moon-surfaces.json`); the ring models
  are credited under "Data", the spacecraft's 3D models (`kind: "model"`, #72) under "Spacecraft models".
- Every photograph (#77) is credited under "Photographs", straight from its catalogue, with a link to its page and to its
  licence. That needs the catalogue, its words and the worlds' names, so `PhotoCredits.tsx` is a chunk of its own, loaded
  after the page; from `LONG_CREDIT_LIST` rows on the list starts folded (`<details>`, so every row is in the page and the
  browser's search finds it). A new licence needs a line in `IMAGE_LICENCE_IDS` (`content.ts`).

## Feedback (`features/feedback`, route `/feedback`, `worker/`)

Reporting a bug, sending an idea or just a word is welcome, and the app says so without ever interrupting: no
popups, no prompts, nothing timed. The way in waits where people already look for help.

- **Ways in:** the Help menu on the scene (the chevron, on a phone More: "Send feedback", with the view on screen as
  `from`), the help
  page (the "Make Orbitalia better" group's entry and the About section, with GitHub and Discussions), one sentence on
  the quick look's last step, the not-found page ("Report a broken link") and the error page
  (`feedback/AppError.tsx`, the router's `defaultErrorComponent`: plain elements, as it may render outside the
  providers; "Tell us what happened" attaches the broken view). Never during presentation, never as a panel.
- **The page** (`feedback/index.tsx`, `?kind=bug|idea|other&from=<app path>`, `search.ts` zod only): the kind, the
  message, an optional email ("only if you would like an answer"; the simple level says to ask a grown-up first), the
  view to attach (checked; shown as a path), what else is sent (browser, screen size, language, reading level, app
  version: `__APP_VERSION__` from `vite.config.ts`, the package version and the commit), then Turnstile and Send.
  Under the form, the other ways: the GitHub issue form for the kind, Discussions, the address, the code.
- **Turnstile** (`feedback/Turnstile.tsx`): the script loads only on this page (`render=explicit`). The site key is the
  orbitalia.app widget's on that host and Cloudflare's always-passing test key anywhere else (localhost, previews,
  forks). A token is good for one try: a failed send remounts the widget. If the script cannot load (a school
  filter), the page offers the address instead.
- **The Worker** (`worker/feedback.ts`, `POST /api/feedback`): reads at most 32 kB, validates with the same zod schema
  as the page (`feedback/schema.ts`: `FeedbackRequest`, strict), checks the token with Turnstile's siteverify, then
  mails the report with the `send_email` binding (`FEEDBACK_EMAIL`) from feedback@orbitalia.app to `FEEDBACK_TO`,
  replying to the sender's email when given. Mail, not a GitHub issue: children use the form, and what they type must
  not become public. The mail ends with a link that opens it as a GitHub issue (title, body, label; never the email)
  for a maintainer to file after a look. Answers `{ ok: true }` or `{ ok: false, error }` with `invalid` (400, 413),
  `challenge` (403), `send` (502) or `method` (405).
- **Cloudflare setup** (once): Email Routing on orbitalia.app forwards feedback@orbitalia.app to the maintainer's
  inbox, which is also the verified destination the Worker sends to; the Turnstile widget "Orbitalia feedback"
  (managed, orbitalia.app); the secrets `TURNSTILE_SECRET` and `FEEDBACK_TO` (`npx wrangler secret put`). The inbox
  address is a secret so it stays out of the repository.
- **Locally:** `pnpm dev` has no Worker (the form shows its error and the address). For the whole thing, copy
  `.dev.vars.example` to `.dev.vars` and run `pnpm build && npx wrangler dev` (the mail is logged, not sent).
- **Tests:** `worker/feedback.test.ts` (validation, Turnstile, the mail and the issue link); `e2e/feedback.spec.ts`
  with Turnstile and the Worker stubbed (`e2e/support/feedback.ts`; `help.spec.ts` stubs Turnstile too).
- **GitHub:** the issue forms in `.github/ISSUE_TEMPLATE/` (bug, idea; the chooser links Discussions and the app's
  form), Discussions (Q&A, Ideas, Show and tell, …) and `CONTRIBUTING.md`.

## Sound (`features/solarSystem/sound`, `src/store/sound.ts`; #32)

Sound is optional decoration and never carries information: everything it marks is also on screen. The classroom
rule decides the defaults: **off until asked, never a surprise**.

- **Store** (`useSoundStore`): `enabled` (the one master switch; false is total silence), `volume` (0..1, default
  0.5), `ambient`, `cues` (layer switches, default on), `playing` (a recording id). `enabled` starts false on every
  fresh visit and is kept in **sessionStorage** only: a reload mid-lesson keeps it, a new tab or tomorrow's lesson
  starts silent. Volume and layers are preferences in localStorage (`orbitalia.sound`) and never switch sound on.
  `mute()` silences everything at once, recordings included (the speaker button, the M key; #29 can call it).
  `setPlaying(id)` turns sound on in the same update: pressing Listen is asking for sound. `muted` (memory only)
  says the viewer turned sound off in this visit, so a feature that may turn it on by itself (an Easy hunt asking
  for its voice, #52) leaves it off.
- **Speech** (#52, `hunt/speech.ts`): the hunt's read-aloud uses the Web Speech API, not the AudioContext, but
  follows the same switch: it speaks only while `enabled`, and every mute cancels it.
- **Engine** (`sound/engine.ts`): one AudioContext, created and resumed only by `unlockAudio()`, which the UI calls
  inside its own click/key handlers (browser autoplay rules). Buses `ambient`, `cues`, `recordings` → `master`
  (volume, `volumeGain` = 0.6 v², faded with `setTargetAtTime`, never stepped) → a limiter → speakers. While sound
  is off or the tab is hidden the context is suspended (no audio thread work). `getEngine()` is null until unlocked,
  so every cue before that is a silent no-op. `window.__orbitaliaSound.contextState()` is for e2e tests.
- **Director** (`sound/SoundDirector.tsx`, rendered once on the page, renders nothing): applies the store to the
  engine (fades, ambient on/off with a 3 s linger, ducking the bed under a recording), binds M (sound on/mute,
  ignored in fields and with modifiers), and, after a reload with sound on, waits for the first pointerdown/keydown
  before resuming. `toggleSound()` is the one on/off action for buttons and keys.
- **Ambient bed** (`sound/synth.ts` `AmbientBed`, `mix.ts` `ambientMix(au)`): a low A-major drone under a low-pass
  plus a deep rumble (warm) crossfaded with a band of drifting air and two faint beating tones (cold), by the
  camera's distance from the Sun on a log scale: all warm inside Mercury's orbit (0.39 AU), all cold at Neptune
  (30 AU), then thinning to half level by 1000 AU. `sound/SoundProbe.tsx` (in the Canvas, every 250 ms and only
  while the bed plays) turns the camera's drawn distance from the drawn Sun into the true distance it stands for
  (`equivalentTrueKm`, log-interpolated between the planets' drawn and true distances), so the bed means the same
  place in every scale preset.
- **Cues** (`sound/events.ts` decides when, `synth.ts` how; all synthesized, no files): `watchSoundEvents(cues)`
  subscribes to the existing stores, so no feature calls audio code. A flight (#18, `useFlightStore`) whooshes
  (band-passed noise shaped by the flight's own `travelStart`/`travelEnd`, `whooshShape`, panned across the
  crossing) and stops on a skip, retarget or Escape; flights under 0.8 s (reduced motion) are silent. A settled
  move onto a body (`transition` → null, `view.kind === "body"`) rings the body's note (`bodyNoteHz`: a pentatonic
  scale falling from Mercury to Neptune, the Sun lowest, moons an octave above their planet). Pause/play (#14)
  tick; a time glide (#14, #26) sweeps up into the future or down into the past; a hunt clue solved and a hunt
  finished (#34) ring; light from a flash reaching a body (#27, `pulseArrivals`) rings that body, at most 2 per
  frame. Deliberately silent: hover, a wrong guess in the hunt, a selection that does not move the camera.
- **Recordings** (`sound/recordings.ts`, files in `public/assets/sounds/`, credits and licences in
  `public/assets/sounds/CREDITS.md`): real spacecraft measurements from the University of Iowa (space-audio.org,
  CC BY 4.0; Saturn's page CC BY 3.0) for the Sun (Cassini, type III radio bursts), Earth (Injun 3, chorus),
  Jupiter (Voyager 1, lightning whistlers) and Saturn (Cassini, kilometric radiation). 60–120 kB mono MP3s,
  loudness-matched, fetched only on Listen (`player.ts` `playRecording`, an `<audio>` element routed into the
  recordings bus). Words in `solarSystem.sound.recording.<id>.{title, what}` at every level; each `what` starts
  by saying it is not sound, and the settings popover adds why space is silent (`solarSystem.sound.honest`).
- **UI**: `SoundControl` (beside the language button: a speaker that toggles, `aria-pressed`, crossed out and grey
  while off, and a chevron popover with the master switch, volume slider, the two layers and all recordings
  (`SoundSettings`); on a phone, #59, both are under More: a "Sound on" switch, and the same settings as a page);
  `BodyRecording` in the body card under the facts (Listen/Stop, the explanation and the credit with the licence
  linked to its source, always visible so nothing depends on hearing it).

## Hints (`src/primitives/hint`; #39)

What a control does and why you would want it, in one sentence, where the control is: one shared mechanism for every
switch, option, and HUD button in the solar system page. Hints are also the seed text of each control's help entry
(#43).

```tsx
import { Hint, hintKey } from "@/primitives/hint"

<Hint text={t("solarSystem.layers.hint.orbits")}><Switch label={t("solarSystem.layers.orbits")} … /></Hint>
<Hint text={t("…hint.allMoons")} reason={showMoons ? undefined : t("…reason.allMoons")}><Switch disabled={!showMoons} … /></Hint>
<Hint options={{ trueScale: t(…), textbook: t(…) }}><SegmentedControl data={…} /></Hint>  // keyed by radio value
<Hint options={{ pause: t(…), play: t(…) }}><ActionIcon.Group><ActionIcon {...hintKey("pause")} />…</ActionIcon.Group></Hint>
```

- **Help page (#43):** the entry `hints` (group Looking around) and the controls row `hint` describe the mechanism; a
  hint sentence is the natural seed of its control's help entry.
- **Adding a control:** wrap it in `<Hint text>`, add the text under the feature's `hint` namespace in every locale
  (plain = standard level, plus `@simple`; `@advanced` where an older reader gains something), and, if it can be
  disabled, a `reason` saying what to turn on first. That is all: no ids, no props on the control.
- **Zone:** `<Hint>` wraps its children in a `display: contents` span, so it adds no box: flex gaps, grids and
  `ActionIcon.Group`'s first/last-child borders stay as they were. It wraps a `Popover`/`Menu` from outside (the
  target gets the hint; events from the portaled dropdown are ignored because they are not DOM descendants).
- **Triggers** (`controller.ts`, pure and unit-tested with fake timers): mouse/pen hover after 500 ms (the next hint
  opens at once within 400 ms of one closing, so moving along a row does not wait again); keyboard focus after 250 ms,
  only when `:focus-visible` and not within 1 s of a pointer press (a tapped text field is always focus-visible);
  touch: a **long press** (500 ms, 10 px slop) shows it, and the click that ends the long press is swallowed in the
  capture phase before React sees it, so a plain tap still just toggles and a long press never does. The long-press
  hint stays until the next touch anywhere. A mouse press hides the hint until the pointer leaves; Escape, scrolling
  and resizing dismiss it. The hint is `pointer-events: none`: in a dense panel it lies over the neighbouring row,
  which must stay clickable, so it is not "hoverable" in the WCAG 1.4.13 sense (it stays while the pointer is on
  the control, and its text is always the control's description). One hint is open in the whole page. The zone also blocks the browser's long-press callout and text selection.
- **Placement** (`placement.ts`, pure and unit-tested): above the control when it fits, else below, else the roomier
  side; centred and clamped into the viewport, 8 px from the control, never overlapping it. The anchor is the whole
  control (the union of the zone's children: a Switch's track and label) or, for options, the option's label/button.
- **Accessibility:** each hint is a `role="tooltip"` element portaled to `<body>` and kept in the DOM while hidden;
  the control's `aria-describedby` points at it permanently (appended to any description the control already has),
  so screen readers read it on focus whether or not it is showing, disabled switches included. A disabled switch's
  `reason` is part of that description. Disabled controls stay out of the tab order (the platform convention), so
  keyboard users meet their reason through the screen reader or by hovering; the enabling switch sits right before.
- **Look:** dark box, `sm` text; `html[data-presenting]` makes it larger (`md`, on top of the projector's bigger root
  font), `html[data-contrast="high"]` white on black with a white border, `html[data-chrome="hidden"]` hides it.
- **Where it is used:** the scene layer switches, the scale presets and the Sizes/Distances lies (presets reuse
  `solarSystem.scale.summary.*`), the spin modes (reusing `solarSystem.spin.hint.*`, one per mode), reverse / pause /
  play / Now / the speed presets, the point-of-view menu, the Present, Share and Layers buttons, the projector and
  high-contrast switches, the postcard's switches and button, the birthday, hunt and light buttons, the hunt's difficulty
  choice, speakers and certificate (#52), the two "stop the flash" buttons (#38), the sound toggle and its settings button (#32), the sky-tonight launcher and "Show me in space" (#36), the Help menu (#30), the opening's pause and Next (#49), the spacecraft menu, its two switches and "Show" (#35), "Follow" (card and list, with a disabled `reason`),
  "Watch" and the followed spot (#57), the tours menu and the tour card's autoplay toggle (#28), the Help button (every page) and its "more" chevron (#43), Overview, and Back (#46, with a disabled `reason`), More
  and its Share, "Link and QR code", sound, language, hiding, presenting and Home Screen items (#59), the sheet's
  handle and the time chip's two buttons (#60), the Tools tiles (each says what its tool does) and the gesture
  hint's OK and × (#62). The tour card's share button keeps its Mantine `Tooltip`: it doubles as the "Link copied" confirmation. Plain tabs (the light
  panel's, the birthday panel's) have none, by design. A switch that already shows a Mantine `description` under
  its label is explained in place; wrap it in `<Hint>` only to add something the description does not say (the
  projector switch) or a disabled `reason` (high contrast), as the sound panel's switches show.

## Guided tours (`src/data/tours`, `src/store/tour.ts`, `features/solarSystem/tours/`; #28)

A tour is content, not code: an ordered list of stops, each a scene (view, camera, date, speed, scale, layers, the
body held still) plus narration. Adding one is data only; `src/data/tours/README.md` is the authors' guide.

- **Data.** `src/data/tours/<id>.json` (schema `TourFile` in `src/data/tours.ts`, zod; `TOURS` in menu order,
  `tourById`; a file that fails the schema is left out). Speeds, scales and moves are names, never numbers
  (`TOUR_SPEEDS` map onto the #14 presets). Words: `src/locales/<locale>/tours.json`, tour id -> `title`,
  `summary`, `stops.<stopId>.{title, text, link}`, each plain or per reading level like `bodies.json`
  (`tours/text.ts`: `tourWords`, `stopWords`, `useTourWords`). `src/data/tours.test.ts` is the contract: schema,
  known bodies/moments/presets, `frame` only on the body in view, words for every stop in every locale, and the
  shipped tours at every reading level.
- **Plan** (`tours/plan.ts`, pure): `stopStep` turns a stop into a `SequenceStep` (the overview gets the screen's
  home shot, `homeShot()`, #61;
  `fit` in AU or km; `move` fly / glide / jump, flying by default between two bodies; `camera.light` picks the
  azimuth that sees the body lit as asked from the TRUE Sun direction at the stop's date, `sunlitAzimuthDeg`).
  `stopSettings` folds scale, speed and layers forward from the tour's baseline (the scene when it started), so
  any stop can be entered on its own and looks as it did in order; the spacecraft layer (`layers.spacecraft`,
  #70; its own store, so `StopSettings.spacecraft` beside `TOUR_LAYER_FIELDS`) folds forward from null instead:
  until a stop sets it, the layer stays as the viewer has it, so a tour never hides craft someone chose to see; `frame`, `select` and `follow` (ride along with a
  spacecraft, #57: the stop's view is the craft, `view` names its neighbourhood) belong to one stop.
  `autoHoldMs`: the stop's `autoSeconds`, else the narration read aloud (330 ms a word + 3 s, 7..40 s).
- **Player** (`tours/player.ts`; `useTourStore` in `src/store/tour.ts` is its plain state: `tour`, `index`,
  `steps`, `auto`, `baseline` (the spacecraft layer too, #70: a stop that follows a craft shows it, and it stays on
  after the tour like the other layers), `collapsed`). `startTour(tour | id, { startAt, auto, jump })`, `nextStop` (after the
  last: `exitTour`), `previousStop`, `goToStop`, `resumeTour`, `setTourAuto`, `exitTour`. Entering a stop applies,
  in order: scale (`switchTo`, `setPreset` when jumping), layers, speed, the date (`travelTo` / `setNow`; only the
  stop's own date when going forward, the latest one when re-entering), the frame (`anchorFrame` /
  `releaseFrame`, before the camera so the sequence keeps it) and trails, then the camera: `playSequence(steps,
index)` with no holds (stops wait for the presenter; `finishMove()` when jumping), then the selection. Nothing
  touches the camera or the clock directly. Any `Tour` object plays, so #30's opening can use the player with
  its own card; only menu tours are written to the URL.
- **Leaving and coming back.** `tourStatus(sequence, tour)`: `playing` while `sequence.steps` is the tour's;
  `exploring` when the sequence was interrupted (a click on a body); `left` when it was ended (Escape, the home
  button, another sequence). The tour itself only ends with `exitTour` (the card's close button, Finish, #29's
  back to the start (R / Home), which reopens it only when the lesson link was a tour link; a tour
  still set when the page mounts again without `?tour=` is ended there, never on unmount, which would write the URL). `resumeTour()` re-enters the stop and so restores its whole scene. A drag at a waiting stop does not
  interrupt (#10). `followSequence()` gives the stop its scene when something else moved the sequence
  (`nextStep()`).
- **UI.** `TourMenu` (the "Tours" button in the picker panel: title, summary, stops and minutes per tour).
  `TourCard` (a `.panel` in the HUD's dock, above the entry points, #42; on phones it takes the body card's place): tour and stop counter, heading and narration (`aria-live`), the
  "exploring" note with "Back to the tour", a dot per stop, Back / Next (Finish), autoplay, copy a link to the stop
  (`?tour=&stop=` with the language only), fold, close. On an upright phone (#62) "3 / 11" and a thin bar replace
  the dots, and autoplay and the link sit under the words (see "Students first"). Type grows with the viewport for projectors.
  `TourSync` (after `UrlSync`): opens `?tour=<id>&stop=<n>&autoplay=true` as a jump, follows the sequence, runs
  autoplay (a timer on a waiting stop; the camera coming to rest after a look around restarts it; the last stop
  never auto-finishes), and the presenter keys in the capture phase while a tour exists: ArrowRight / PageDown
  next, ArrowLeft / PageUp back (so arrows step the tour instead of cycling bodies).
- **Sky events (#41) extend the format:** `time: { "event": id }` (the instant the simulation shows the event best),
  `camera.from: "earth"` (stand on the Earth looking at the body in view; at an event's time, where it is seen best)
  with `camera.fov` (the lens in degrees), and `returnOnExit` (leaving goes back to the scene before the tour; the
  baseline then carries `scene`). See Sky events.
- **Back (#46):** entering a stop of a menu tour or sky event is a step of the view history (a link opening on a
  stop, `jump`, and a tour another feature plays are not); the card's Back and the left arrow / Page Up are
  `back/back.ts` `tourBack`, the previous stop through the browser's history where it can (see "Back: the view
  history").
- **For #29 (presentation mode):** call the player functions (`nextStop`, `previousStop`, `resumeTour`,
  `exitTour`, `startTour`) rather than `nextStep()`; `[data-tour-card]` marks the card for hiding the chrome.

## Sky events (`src/data/skyEvents.*`, `src/sim/skyEvents.ts`, `features/solarSystem/events/`; #41)

Eclipses, transits, planet gatherings, close approaches of Mars, moons' shadows, ring-plane crossings and the named
moments of #14 (one list, not two), each staged in one action with a viewpoint from which it reads at a glance.

- **The list is data** (`src/data/skyEvents.json`, zod `SkyEventSchema`): `id`, `group` (`EVENT_GROUPS`: solar and lunar
  eclipses, transits, gatherings, close approaches, shadows and rings, history), `utc` (the REAL instant: greatest
  eclipse, mid-transit, closest approach, ...) and a `check` saying what must be seen (`EventCheck`); discoveries and
  missions name what to show (`space.body`/`fitAu`/`craft`, `earth.body`/`fovDeg`). Words: `src/locales/<l>/events.json`
  (`title`, `where`, `look` at every reading level; `events/text.ts`), UI strings `solarSystem.events.*`.
  `ui/moments.ts` keeps #14's `MOMENTS` API (their ids are events now) for tours' `{ "moment": id }`.
- **It really happens in the scene** (`src/sim/skyEvents.ts`, pure, TRUE km): `measureEvent(geometry, check, jd)`
  measures a check (the Moon's shadow axis on the Earth, total or annular by apparent sizes, via `sunVisibleFraction`;
  the Moon's depth in the umbra; a planet's separation from the Sun seen from the Earth; separations; the span of
  ecliptic longitudes; distance; a moon's shadow on its planet; the Earth's elevation above a ring plane;
  elongation). `bestInstant` finds, within `SEARCH_WINDOW_DAYS` of the real instant, where the SIMULATION shows the
  event best (a coarse scan, then a golden section); the event is shown there (`events/instant.ts` `eventJD`, cached)
  while the card gives the real time and says how far apart the two are ("shown 1.5 hours early": the Moon lacks
  evection). `src/data/skyEvents.test.ts` is the contract: every event agrees with astronomy-engine (its real instant,
  kind, separation or distance) and happens in the app's simulation within `TOLERANCE_HOURS` (eclipses 3.5 h,
  transits 6 h, conjunctions 1 day, close approaches 12 h, Io's shadow 1 h, ring crossings 3 days), at a true minimum
  inside the window. An event the model cannot reproduce (the total eclipse of 2015, the partial lunar eclipse of
  January 2028) is not listed. The list reaches into the future in every group (tested).
- **Staged as a tour** (`events/staging.ts` `eventTour`): an event is a #28 tour (id `event-<id>`, `returnOnExit`)
  whose stops are its views. `space` sets `time: { event }`, `speed: paused`, `scale: trueScale` (shadows, sizes and
  gaps are real only there) and the layers, and frames the view from space by the check (straight down onto the point
  of greatest eclipse; side-on to the Sun-Earth-Moon line; top-down over the Sun for transits, gatherings and Mars; the
  planet from near the Sun's direction for a moon's shadow; the rings from 25 deg above their plane). `earth` is
  `camera: { from: "earth", fov }`: the plan (`tours/plan.ts`) turns it into an `eye` on the Earth's surface
  (`earthObserverKm`: at an event's instant the path of totality, the point under the Moon or under the Sun; else the
  point facing the body) and a `lensDeg` (2 deg for a solar eclipse, 0.9 for a transit, 0.02 for every Mars approach
  so their sizes compare, the arc of a gathering). Played by #28's player, so presenter keys step the views, the scene
  can be explored and resumed, and `?tour=event-solar2024&stop=2` is its link (`TourSync`, `urlSync`).
- **Leaving is one action**: `returnOnExit` (new in the tour format) makes `exitTour` restore the `TourBaseline.scene`
  captured at the start (view, camera, frame, selection, the time or "now", speed, pause, scale, layers, the spacecraft
  layer, #70, which an event about a craft turns on); one event
  after another keeps the first one's baseline. "Now" is `currentScene`'s `atNow`: `isLive` (`src/sim/live.ts`),
  within 2 minutes of the wall clock at 1x since #69 (it was its own 1-minute check before).
- **Drawn for it**: `events/Corona.tsx`, the Sun's corona, fades in only while the drawn Moon covers the drawn Sun seen
  from the camera (`coveredShare` >= 97 %), so a total eclipse from the Earth is a black Moon in a pearly ring;
  `REFRACTED_GLOW` (`lighting/bodyLighting.ts`, uniform `uUmbraGlow`) lights a body in its parent's umbra with the
  sunlight the parent's air bends into it: the Moon turns red in a total lunar eclipse (only the Earth has an entry).
- **UI**: `events/EventList.tsx` in "Travel in time" (the Sky events tab, grouped, "Coming up" badges);
  `events/EventCard.tsx` in the tour card's place (`[data-tour-card]`; #28's `TourCard` steps aside for event tours):
  the group, title, real date and where it could be seen, what to look for, From space / From Earth, the view's hint,
  the true-scale and model-time notes, "Back to the event" after looking around, copy link, Leave.

## Sky tonight (`features/solarSystem/skyTonight`, `src/store/skyTonight.ts`; #36)

"What is in the sky tonight": the Moon and the planets a person standing outside can see tonight from a place, when,
where (compass point, height in words and in fists at arm's length), how bright, with what (eyes, binoculars,
telescope), why the hidden ones are hidden, and the geometry behind each sighting.

- **Astronomy: astronomy-engine at runtime** (a dependency since #36, loaded only in the panel's lazy chunk, about
  39 kB gzip with the city list). The simulation's Kepler model draws the planets within 0.1 deg of it in 2025-2030
  (`sky.test.ts` checks the angle from the Sun agrees within 0.5 deg, so "Show me in space" draws what the list says),
  but leaves the Moon up to 2.4 deg out (no evection or variation): a quarter of an hour on a moonrise. Observing needs
  more than positions anyway: precession and nutation to the equator of date, the Moon's topocentric parallax,
  refraction, rise and set searches, twilight and visual magnitudes, all tested in the library. The simulation stays
  the one model for everything drawn.
- **Pure core** (`sky.ts`): `skyTonight(place, nowMs)` finds the night going on or the next one (`nightAround`: sunset
  to sunrise; the next 24 h in a polar night; nothing under the midnight sun), samples it every 10 min, and per body
  takes the longest stretch in which it is at least 5 deg up (the Moon 1 deg) while the Sun is low enough for its
  brightness (`sunLimit`: Venus at -3 deg, Saturn -7, Uranus -12, the Moon at sunset); edges refined to a minute.
  It returns `from`/`until`, `fromDusk`/`untilDawn`, the position when first seen and at its highest, magnitude,
  `brightness`, `aid` (eyes to mag 4.5, binoculars to 7.5), elongation and side, or a `reason` (`sunGlare` under 20
  deg, `twilight` under 50, `brightSky` in a white night, `daytime`), plus the Moon's phase (#31's `Phase`) and the next
  full and new moon. The Sun's altitude is geometric (sunset -0.833, civil dusk -6), bodies' refracted.
- **Words** (`text.ts`, pure, `solarSystem.sky.*`): times in the place's time zone rounded to 5 min in the locale's
  clock; `where` is one ICU select over height and compass point; the youngest readers get one position, the others
  the highest point too, advanced readers altitude, azimuth and magnitude. `whyCase` picks the explanation: `far`
  (135 deg and more: opposite the Sun), `evening`/`morning`, `near` (under 45), `moon`.
- **Places** (`places.ts`): about 310 cities (densely in the shipped languages' countries: CH, DE, AT, CZ, ES, FR;
  every continent), picked as country, then city; country names from `Intl.DisplayNames`, city names per language
  in the data (German in the rows, Czech, Spanish and French in `EXONYMS`: Curych, Ginebra, Vienne). `suggestedCity`
  guesses from the device's time zone (legacy zone names mapped), else the language's region, else London.
- **Location and privacy.** Children use the app, so: the panel never opens by itself (Tools, or a link with
  `?sky=true`); it asks before it shows anything, offering the time-zone guess as a question to confirm with one tap
  ("Are you near Zurich?"), the country and city lists, and "Use my device's location", which first explains (the
  simple level says "ask a grown-up first") and calls the Geolocation API only on a second tap, with low accuracy.
  A device position is rounded to 0.1 deg (about 10 km) on arrival and named by the nearest listed city. The place lives
  in `useSkyTonightStore` in memory only: never in the URL, storage or any request (there is no server); "Change place"
  or closing the page forgets it.
- **Why, in 3D** (`explain.ts`): `showWhy(id, ms)` holds Earth still (#31's `anchorFrame`, so the Sun and the planet
  are drawn at their true directions from Earth in every preset), from straight above, fitting the Sun and the planet
  (the Moon's orbit for the Moon), selects the body and `travelAndStop`s to the moment the list says to look.
- **UI**: Tools → Tonight's sky opens it (#42); `SkyTonight.tsx` (`openSky` and the slot, in the dock; eager and small)
  and the lazy `SkyTonightPanel.tsx`, a panel of the dock like the birthday and hunt panels; opening one closes the
  others (`dock/exclusive.ts`). The Moon's disc is turned round south of
  the equator. "Now" is the wall clock at opening, not the simulation clock.

## i18n: languages and reading levels (`src/i18n`, `src/locales`)

Two axes: the **locale** (language) and the **reading level** (`simple` 6–11 (#51: comparisons instead of big
numbers, see "Quantities at each reading level"), `standard` 12–15 and the default, `advanced` 16+). Shipped locales: English (`en`, the reference and fallback), German (`de`, standard German
orthography), Czech (`cs`), Spanish (`es`, neutral international Spanish, "tú") and French (`fr`, "tu").
Body names: the Sun, the planets and the major moons are translated ("Erde", "Země", "Tierra", "Terre"); every other
body keeps its catalogue name, and provisional designations (`S/2003 J 2`) are never translated.

### Resources (`src/locales`, no code)

```
src/locales/config.json          { defaultLocale, readingLevels (menu order), defaultReadingLevel }
src/locales/<locale>/ui.json     UI strings: a tree of ICU MessageFormat messages
src/locales/<locale>/bodies.json editorial body content, keyed by body id (src/data/bodies.json)
src/locales/<locale>/hunts.json  the scavenger hunt's clues, hints and discoveries (#34, see Scavenger hunt)
src/locales/<locale>/help.json   the help page's words (#43, see Help page)
src/locales/<locale>/worlds.json the dictionary's stories (#53, see The dictionary)
src/locales/<locale>/photos.json the photographs' titles, captions and alt texts (#77, see Photographs)
```

- Messages are ICU MessageFormat (plural, select, `{n, number}`, `{n, number, ::percent}`); never build sentences
  by concatenation. A plural must list every category of the language (`one`/`other` in en/de,
  `one`/`many`/`other` in es/fr, `one`/`few`/`many`/`other` in cs; the tests check).
- A reading-level variant is a sibling key with an `@level` suffix; the plain key serves the default level and every
  level without its own text: `"orbitalPeriod": "Orbital period", "orbitalPeriod@simple": "Time for one lap"`.
- Lookup falls back along the locale chain (`de-CH` -> `de` -> `en`) and, within a locale, from the level variant
  to the plain text; the language wins over the level (German standard text before English simple text).
- Grammar that differs per language gets its data as arguments: e.g. `{parentId, select, sun {…} other {…}}` in
  English lets German pick "zur Sonne" / "zum Jupiter". A locale may use only arguments the English message uses
  (in any of its level variants), so English declares such arguments with an `other`-only select.
- `bodies.json`: per body `name`, `tagline`, `description`, `facts[]`, `comparisons[]`; each text field is either
  one value for all levels or `{ "simple": …, "standard": …, "advanced": … }` (the default level required). Plain text,
  not ICU. The Sun and the eight planets have every field at every level in every locale (tested); moons without
  content get a generated description from their data (`bodies.fallback.moonDescription`). Every featured moon (#17,
  see Moons) has every field at every level in every locale (tested).
- **Writing at `simple` (#51):** short sentences, one idea each; no number above 100 (years included: "long, long
  ago", "when your grandparents were young"), no thousands, millions or billions, no km for big distances, no AU,
  K, °C, m/s² or scientific notation. A quantity becomes a word ("hotter than an oven", "colder than any freezer")
  or a comparison on the shared yardsticks: Earth ("11 Earths side by side", "almost 30 of our years", "you would
  weigh less than half as much"), a long human life (80 years), and one size scale built from the walk's objects
  (#25), _if Earth were an orange_: the Sun as tall as a house and about 9 football pitches away, Jupiter almost an
  exercise ball, Saturn a little smaller, Uranus and Neptune a bit bigger than a basketball, Venus a slightly
  smaller orange, Mars a table tennis ball, Mercury and the biggest moons a walnut, the Moon a cherry 30 oranges
  away (Io and Europa a cherry too), Pluto, Eris and Triton a marble, the mid-sized moons a pea, then a peppercorn,
  a pinhead, a poppy seed, a grain of salt or sand. Hard words are swapped ("path" for orbit, "air" for atmosphere,
  "fountain" for geyser, "pull" for gravity) or explained where they stand ("craters, round holes from crashing
  space rocks"). A plain field whose text breaks this gets a `simple` variant.
- `src/i18n/locales.test.ts` and `bodies.test.ts` are the contract: every locale has exactly English's keys and
  variants, parses, uses only known arguments and complete plurals, and mirrors English's body content structure.

### Using it (code)

```ts
const { t, number, quantity, dateTimeUTC, significant, locale, readingLevel } =
	useI18n() // "@/i18n"
t("solarSystem.time.now") // MessageKey is typed from src/locales/en/ui.json
t("dictionary.compare.sizeBigger", { count: 1321 }) // plural + number formatted for the locale
quantity(365.256, "day", "long") // "365.3 days" / "365,3 Tage" (Intl units, no strings needed)
const name = useBodyName()
name("earth") // "@/i18n/bodies": "Earth" / "Erde"
const text = useBodyText("mars") // { name, tagline, description, facts, comparisons, authored }
createI18n({ locale: "de", readingLevel: "simple" }) // the same object outside React (tests, pure helpers)
```

Pure helpers take the `I18n` object (or its `chain`) as a parameter rather than calling the hook. `@/i18n/bodies`
is kept out of the `@/i18n` barrel so the eager root chunk does not pull in the body data. Sizes, distances,
durations, temperatures, weights and counts go through the level-aware quantities below, never through
`number`/`quantity` alone. `useI18n()` works inside
the R3F `<Canvas>` (fiber 9 bridges context); outside the provider it returns English/standard.

### Quantities at each reading level (`src/i18n/quantities.ts`, `simpleRules.ts`; #51)

`simple` is written for ages 6–11, who cannot picture "149.6 million km" or "5,778 K". **The rule, for every
simple-level text and every number the code shows at `simple`:** no number above **100** (`SIMPLE_LIMIT`; years
count too: "long ago", not "in 1610"), no thousands, millions or billions, no km for big distances, no AU, K,
m/s², °C or scientific notation. Small numbers a child can picture stay ("11 Earths wide", "2 moons", "4 hours",
"22 km"), rounded to halves below 10 and whole numbers above (`childNumber`); above 100 a sentence says "more than
100". Instead: words (tiny … gigantic; hotter than an oven, colder than any freezer), Earth as the yardstick, and
the walk's everyday objects (#25) on the scale the simple texts use, **Earth as an orange** (the Moon a cherry,
Jupiter about an exercise ball, the Sun as big as a house). `standard` and `advanced` keep their exact numbers;
temperatures are °C at `standard` and kelvin only at `advanced`. Formatted calendar dates (the clock, a birthday,
a launch day) are dates, not quantities, and stay.

Every feature formats through these (pure, `I18n` in, a phrase without final punctuation out; fragments in lower
case, clauses with a capital, `capitalized` for a value on its own; messages under `quantity.*` in `ui.json`, the
units of time in `quantity.unit.*`, so a Czech "za 1 sekundu" or a German "dauert 27 Tage" reads right):

| Helper                                                                             | simple                                                                                                                             | standard / advanced            |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `formatCount(n)`, `countArgs(n)`                                                   | "11", "2.5", "more than 100" (`{count}` for the plural, `{n}` to show)                                                             | the number                     |
| `formatTemperature(t)`, `formatTemperatureRange(min, max)`                         | "colder than any freezer", "far hotter than any fire", "from … to …" (`temperatureWord`; `t` in K, `{ c }` or `{ k }`)             | "−63 °C" / "210 K (−63 °C)"    |
| `formatSize(km)`, `sizeWord`                                                       | "huge" (tiny/small/big/huge/gigantic, against Earth)                                                                               | "139,822 km"                   |
| `sizeVsEarth(km)`                                                                  | "11 Earths wide", "so small that 4 of them would fit across Earth"                                                                 | same, exact                    |
| `everydaySize(body)`, `everydayThing`, `THINGS`, `EARTH_AS`                        | "If Earth were as small as an orange, Jupiter would be as big as an exercise ball"                                                 | same                           |
| `distanceInWords(km)`, `formatDistance(km)`                                        | "as far as 30 Earths in a row", "4 times as far as the Moon is from Earth", "about half / 5 times as far as Earth is from the Sun" | "384,000 km", "628 million km" |
| `durationInWords(s)`                                                               | "8.5 minutes", "4 months", "12 years", "9 long human lives" (80 years each), "longer than there have been people"                  | (features keep their own)      |
| `dayVsEarth(days)`, `yearVsEarth(days)`                                            | "A day there lasts as long as 10 days at home", "In one year at home, 4 years go by there"                                         | same, exact                    |
| `weightVsEarth(ratio)`, `formatWeight(kg)`, `massVsEarth(kg)`, `formatSpeed(km/s)` | "You would weigh twice as much as at home", "more than 100 kg", "weighs as much as more than 100 Earths", "17 km every second"     | exact                          |

A feature with its own exact format branches with `isSimple(i18n)` and calls the helper at `simple` (light travel,
the compare page, the spacecraft card, the dictionary, the birthday, the scale notice, the
walk's lengths above 100 m in football pitches). A message whose number can pass 100 at `simple` gets an
`@simple` variant that shows `{n}` (and keeps `{count}` for the plural); the code passes `countArgs(value, i18n)`.

**The guard** (`src/i18n/simpleLevel.test.ts`, the check itself in `simpleRules.ts` `simpleProblems(text,
locale)`, reusable by other tests): every simple-level text of every locale and resource (`ui`, `bodies`, `hunts`,
`tours`, `help`, `events`, `spacecraft`; the `@simple` variant, else the text the level falls back to; catalogue
`name`s and the help page's credits and licences aside) and the simple-level output of the helpers and of every
feature that shows a number. The prose rewrite is tracked in its `PENDING` list per locale and resource; a listed
resource that is already clean fails, so the list only shrinks. `ui.json` is never pending; its keys the code never
shows at `simple` (the exact `units.*`, the kelvin note) are listed in `NEVER_AT_SIMPLE`.

### State, URL and page metadata

- The URL always states both: `?lang=de&reading=simple` on every route (root `validateSearch`,
  `src/i18n/search.ts`); the root route's `retainSearchParams` middleware keeps them on every `Link` and `navigate`,
  so feature code never passes them. A missing or unknown value is replaced at once (`replace: true`): whatever a
  teacher sees, the address bar reproduces for the class.
- Resolution: URL > the viewer's saved choice (localStorage `orbitalia.locale` / `orbitalia.readingLevel`, written only by the
  switcher) > `navigator.languages` (locale only) > config defaults. Numbers and dates use the browser's regional
  variant of the same language (`de` text, `de-CH` formatting: 149’598’261), never another language's rules.
- `LanguageMenu` (`placement="corner"` on pages without a HUD) switches both. `I18nProvider` sets `<html lang>`, the
  title, the description and application-name metas, and swaps the manifest link for a localized copy of
  `public/manifest.json` (data: URL, `start_url` with `?lang=`).

### How to

- **Add a string:** add the key to `src/locales/en/ui.json` (under the feature's namespace), the same key to every
  other locale, then `t("feature.key")`. Run `pnpm test`: `locales.test.ts` lists anything missing.
- **Add a reading-level variant:** add `"key@simple"` (etc.) in every locale. A simple text keeps the rule of
  "Quantities at each reading level" (no number above 100, no big-number words, no scientific units);
  `pnpm test` (`simpleLevel.test.ts`) names any line that breaks it.
- **Add a locale** (e.g. French): copy `src/locales/en/` to `src/locales/fr/`, translate both files (`locale.name` is
  the language's own name, "Français"), run `pnpm test`. No code changes; the switcher lists it automatically.
  A regional variant (`de-CH`, e.g. for ss instead of ß) may be a folder with only the keys that differ once the tests
  allow partial overlays (today every locale must be complete).
- **Add a reading level:** add its id to `config.json` `readingLevels`, its name and description under
  `i18n.readingLevel.<id>` in every `ui.json`, and its texts in the Sun/planet entries of every `bodies.json`.
- **Add body content:** add fields under the body id in every locale's `bodies.json`.
