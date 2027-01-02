import { existsSync } from "node:fs"
import { join } from "node:path"

import { ESLint, type Linter } from "eslint"
import { beforeAll, describe, expect, it } from "vitest"

import { SCALE_PRESET_IDS } from "../../src/sim"

/**
 * The project's own lint rules fire: every rule of projectRules.js has samples it must report,
 * one for each of its selectors and bans at least, and samples it must let pass. They run
 * through the fast tier, because the typed one cannot lint a file that is not on disk.
 */

interface ProjectRule {
	standards: string[]
	message: string
	syntax?: string[]
	imports?: ({ name: string } | { regex: string })[]
	globals?: string[]
}

// the configuration is JavaScript, outside tsconfig.json: it has no types to import
const { PROJECT_RULES, messageOf } = (await import(
	new URL("./projectRules.js", import.meta.url).href
)) as {
	PROJECT_RULES: Record<string, ProjectRule>
	messageOf: (rule: ProjectRule) => string
}

/** A file, which need not exist, and what stands in it. */
type Sample = readonly [file: string, code: string]

const SCENE = "src/features/solarSystem"
const PANEL = `${SCENE}/ui/Sample.tsx`
const PAGE = "src/features/compare/Sample.tsx"
const SIM = "src/sim/sample.ts"
const SPEC = "e2e/sample.spec.ts"
const UNIT_TEST = "src/store/sample.test.ts"

const on = (file: string, ...codes: string[]): Sample[] =>
	codes.map((code) => [file, code])

/** Samples of a unit test that must pass: each has the `describe` that such a file needs. */
const onATest = (file: string, ...codes: string[]): Sample[] =>
	on(file, ...codes.map((code) => `${code}\ndescribe("sample", () => {})`))

const SAMPLES: Record<string, { reported: Sample[]; passes: Sample[] }> = {
	"dictionary-source": {
		reported: on(
			PAGE,
			'import ourDB from "../../../data/ourDB.json"',
			'const load = () => import("../../../data/ourDB.json")',
		),
		passes: [
			...on(PAGE, 'import { solarDictionary } from "@/data/solarDictionary"'),
			["src/data/solarDictionary.ts", 'import db from "../../data/ourDB.json"'],
		],
	},
	"data-through-lookups": {
		reported: on(
			PAGE,
			'import bodies from "@/data/bodies.json"',
			'const load = () => import("@/data/credits.json")',
		),
		passes: [
			...on(
				PAGE,
				'import { getBody } from "@/data"',
				'import help from "@/data/help.json"',
			),
			["src/data/index.ts", 'import belts from "./belts.json"'],
		],
	},
	"function-components": {
		reported: on(
			PANEL,
			"class Panel extends Component {}",
			"const Panel = class extends React.PureComponent {}",
		),
		passes: on(
			PANEL,
			"const Panel = () => null",
			"class Loader extends TextureLoader {}",
		),
	},
	"css-modules": {
		reported: on(
			PANEL,
			'import styled from "@emotion/styled"',
			'import { createStyles } from "@mantine/core"',
			"const a = <Box sx={{ color }} />",
		),
		passes: on(
			PANEL,
			'import classes from "./Sample.module.css"',
			'import { Box } from "@mantine/core"',
			'const a = <Box c="dimmed" className={classes.root} />',
		),
	},
	"dark-only": {
		reported: on(
			PANEL,
			'import { useMantineColorScheme } from "@mantine/core"',
			'import { useColorScheme } from "@mantine/hooks"',
		),
		passes: on(
			PANEL,
			'import { useMantineTheme } from "@mantine/core"',
			'import { useDebouncedValue } from "@mantine/hooks"',
		),
	},
	"chosen-libraries": {
		reported: on(
			PANEL,
			'import { FaMoon } from "react-icons/fa"',
			'import { motion } from "framer-motion"',
			'import { atom } from "jotai"',
		),
		passes: on(
			PANEL,
			'import { IconMoon } from "@tabler/icons-react"',
			'import gsap from "gsap"',
			'import { create } from "zustand"',
		),
	},
	"asset-url": {
		reported: on(
			PANEL,
			'const a = <img src="/assets/textures/mars/mars.jpg" alt={name} />',
			`const style = { backgroundImage: "url('/assets/textures/mars/mars.jpg')" }`,
			`const style = { backgroundImage: \`url("/assets/textures/\${id}.jpg")\` }`,
		),
		passes: on(
			PANEL,
			'const a = <img src={assetUrl("/assets/textures/mars/mars.jpg")} alt={name} />',
			`const url = assetUrl(\`/assets/textures/\${id}.jpg\`)`,
			`const style = { backgroundImage: \`url("\${assetUrl(texture)}")\` }`,
			'const file = "assets/sounds/earth-chorus.mp3"',
		),
	},
	"no-title-attribute": {
		reported: on(
			PANEL,
			"const a = <ActionIcon title={label} />",
			"const a = <span title={label}>*</span>",
			"const a = <h2 title={label}>{name}</h2>",
		),
		passes: on(
			PANEL,
			"const a = <Hint text={label}><ActionIcon aria-label={label} /></Hint>",
			"const a = <DockPanel title={label} />",
			"const a = <iframe title={label} />",
		),
	},
	"no-tooltip": {
		reported: on(PANEL, 'import { Button, Tooltip } from "@mantine/core"'),
		passes: [
			...on(PANEL, 'import { Hint } from "@/primitives/hint"'),
			[
				`${SCENE}/tours/TourCard.tsx`,
				'import { Tooltip } from "@mantine/core"',
			],
		],
	},
	"disabled-reason": {
		reported: on(
			PANEL,
			"const a = <Hint text={text}><Switch disabled={!showMoons} /></Hint>",
		),
		passes: on(
			PANEL,
			"const a = <Hint text={text} reason={reason}><Switch disabled={!showMoons} /></Hint>",
			"const a = <Hint text={text}><Switch checked={checked} /></Hint>",
		),
	},
	"hint-outside": {
		reported: on(
			PANEL,
			"const a = <Popover><Popover.Target><Hint text={text}><Button /></Hint></Popover.Target></Popover>",
		),
		passes: on(
			PANEL,
			"const a = <Hint text={text}><Popover><Popover.Target><Button /></Popover.Target></Popover></Hint>",
			"const a = <Popover><Popover.Dropdown><Hint text={text}><Switch /></Hint></Popover.Dropdown></Popover>",
		),
	},
	"no-literal-text": {
		reported: on(
			PANEL,
			"const a = <p>Show the moons</p>",
			'const a = <p>{"Größe"}</p>',
			'const a = <button aria-label="Close" />',
			'const a = <input placeholder={"Search"} />',
		),
		passes: on(
			PANEL,
			'const a = <p>{t("solarSystem.layers.moons")}</p>',
			'const a = <span>{" · "}</span>',
			"const a = <span>42 %</span>",
			'const a = <img alt="" src={src} />',
			'const a = <Button variant="subtle" aria-label={t("app.close")} />',
		),
	},
	"format-locale": {
		reported: on(
			PANEL,
			"const a = value.toLocaleString()",
			"const a = new Intl.NumberFormat()",
			'const a = date.toLocaleDateString("en-GB")',
			"const a = new Intl.DateTimeFormat(undefined, options)",
		),
		passes: on(
			PANEL,
			"const a = new Intl.NumberFormat(i18n.formatLocale, options)",
			"const a = i18n.number(value)",
			"const a = text.toLocaleLowerCase()",
		),
	},
	"body-names": {
		reported: on(
			PANEL,
			"const a = body.name",
			"const a = body?.name",
			"const a = getBody(id).name",
		),
		passes: on(
			PANEL,
			"const a = bodyName(body.id, i18n.chain)",
			"const a = text.name",
			"const a = body.id",
		),
	},
	"bodies-outside-barrel": {
		reported: on(
			"src/i18n/index.ts",
			'export { bodyName } from "./bodies"',
			'export * from "./bodies"',
			'import { bodyName } from "./bodies"',
		),
		passes: [
			...on("src/i18n/index.ts", 'export { LOCALES } from "./catalog"'),
			["src/i18n/photos.ts", 'import { bodyName } from "./bodies"'],
		],
	},
	"language-stays-out-of-links": {
		reported: on(
			PAGE,
			'const a = <Link to="/help" search={{ lang }} />',
			'navigate({ to: "/help", search: { reading: "simple" } })',
			'router.navigate({ to: "/help", search: (old) => ({ ...old, lang }) })',
		),
		passes: on(
			PAGE,
			'const a = <Link to="/help" search={{ topic: "hints" }} />',
			'navigate({ to: "/help", search: { topic } })',
			"const i18n = createI18n({ reading })",
		),
	},
	"free-area-writers": {
		reported: on(
			PANEL,
			"useFreeAreaStore.getState().setArea(area)",
			"const setArea = useFreeAreaStore((state) => state.setArea)",
			"useFreeAreaStore.setState({ area })",
		),
		passes: [
			...on(PANEL, "const area = useFreeAreaStore((state) => state.area)"),
			[`${SCENE}/sheet/Sheet.tsx`, "useFreeAreaStore.getState().setArea(area)"],
			[
				`${SCENE}/dock/FreeArea.tsx`,
				"useFreeAreaStore.getState().setArea(area)",
			],
		],
	},
	"no-sim-frame-in-hud": {
		reported: on(PANEL, 'import { useSimFrame } from "../scene/simFrame"'),
		passes: [
			[
				`${SCENE}/labels/Labels.tsx`,
				'import { useSimFrame } from "../scene/simFrame"',
			],
			...on(PANEL, 'import { createSimFrame } from "../scene/simFrame"'),
		],
	},
	"light-search-schemas": {
		reported: [
			["src/features/solarWalk/search.ts", 'import { getBody } from "@/data"'],
			["src/i18n/search.ts", 'import { useSimStore } from "@/store/sim"'],
		],
		passes: on(
			"src/features/solarWalk/search.ts",
			'import { z } from "zod"',
			'import type { Body } from "@/data"',
			'import { simSearchSchema } from "@/store/simSearch"',
			'import { FEEDBACK_KINDS } from "./schema"',
		),
	},
	"url-numbers": {
		reported: on(
			"src/store/simSearch.ts",
			"const t = z.coerce.number().optional().catch(undefined)",
			"const t = z.number().optional().catch(undefined)",
			"const t = z.preprocess(trim, z.coerce.number())",
		),
		passes: on(
			"src/store/simSearch.ts",
			"const t = z.preprocess(urlNumber, z.coerce.number().optional()).catch(undefined)",
			"const warp = z.preprocess(urlNumber, z.coerce.number().refine((w) => w !== 0))",
		),
	},
	"camera-controls": {
		reported: [
			...on(PANEL, 'import { OrbitControls } from "@react-three/drei"'),
			[
				`${SCENE}/ui/sample.test.ts`,
				'import { CameraControls } from "@react-three/drei"',
			],
		],
		passes: [
			...on(PANEL, 'import { useTexture } from "@react-three/drei"'),
			[
				`${SCENE}/camera/CameraRig.tsx`,
				'import { CameraControlsImpl } from "@react-three/drei"',
			],
		],
	},
	"camera-writes": {
		reported: on(
			PANEL,
			"camera.fov = 40",
			"state.camera.fov = 40",
			"camera.position.x = 0",
			"state.camera.position.x = 0",
			"camera.lookAt(0, 0, 0)",
			"camera.setViewOffset(w, h, 0, 0, w, h)",
			"camera.position.set(0, 20000, 20000)",
			"frame.originKm = origin",
			"frame.originKm[0] = 0",
			"frame.originKm.set(origin)",
		),
		passes: [
			...on(
				PANEL,
				"camera.updateMatrixWorld()",
				"const distance = at.distanceTo(camera.position)",
				"light.position.copy(camera.position)",
				"const x = frame.originKm[0]",
				"useSimStore.getState().setFocus(id)",
			),
			[`${SCENE}/camera/director.ts`, "camera.position.set(0, 0, 0)"],
		],
	},
	"camera-rig-callbacks": {
		reported: on(
			PANEL,
			"useSimStore.getState().settle(id)",
			"const { userInput } = useSimStore.getState()",
		),
		passes: [
			...on(
				PANEL,
				"useSimStore.getState().goTo(view)",
				"let settle = setTimeout(rest, 100)",
			),
			[`${SCENE}/camera/director.ts`, "state.settle(pending.id, now)"],
		],
	},
	"flight-writers": {
		reported: on(
			PANEL,
			"useFlightStore.getState().depart(departure)",
			"useFlightStore.setState({ flight: null })",
		),
		passes: [
			...on(PANEL, "const flight = useFlightStore((state) => state.flight)"),
			[`${SCENE}/camera/director.ts`, "log.depart(departure)"],
		],
	},
	"no-debug-handle": {
		reported: on(PANEL, "const { camera } = window.__orbitalia"),
		passes: [
			...on(PANEL, "window.__orbitaliaSound = probe"),
			[`${SCENE}/camera/debugHandle.ts`, "window.__orbitalia = handle"],
		],
	},
	"frame-priority": {
		reported: [[`${SCENE}/rings/Rings.tsx`, "useFrame(() => update(), -1)"]],
		passes: [
			[`${SCENE}/rings/Rings.tsx`, "useFrame(() => update())"],
			[`${SCENE}/scene/SimClock.tsx`, "useFrame(() => update(), -1)"],
		],
	},
	"frame-scale": {
		reported: on(
			PANEL,
			"frame.scale = scale",
			"this.frame.scale = scale",
			"setSimFrameScale(frame, scale)",
		),
		passes: [
			...on(PANEL, "const curve = childDistanceCurve(frame.scale, root)"),
			[`${SCENE}/scene/ScaleSync.tsx`, "setSimFrameScale(frame, scale)"],
		],
	},
	"raw-orbit-lines": {
		reported: [
			[
				`${SCENE}/bodies/Sample.tsx`,
				'import { Line } from "@react-three/drei"',
			],
		],
		passes: [[`${SCENE}/bodies/Sample.tsx`, 'import { Line } from "three"']],
	},
	"no-lights": {
		reported: on(
			`${SCENE}/bodies/Sample.tsx`,
			"const a = <ambientLight intensity={0.2} />",
			"const light = new PointLight(0xffffff)",
			"const light = new THREE.DirectionalLight(0xffffff)",
		),
		passes: [
			...on(
				`${SCENE}/bodies/Sample.tsx`,
				"const a = <primitive object={material} />",
				"const a = <LightFront />",
			),
			[
				`${SCENE}/spacecraft/CraftModels.tsx`,
				"const light = new PointLight(0xffffff)",
			],
		],
	},
	"sim-imports": {
		reported: on(
			SIM,
			'import { Vector3 } from "three"',
			'import { useSimStore } from "@/store/sim"',
			'import { useSimStore } from "../store/sim"',
			'import { getBody } from "@/data"',
		),
		passes: on(
			SIM,
			'import type { Body } from "@/data"',
			'import { type Body } from "@/data/schema"',
			'import { toKm } from "./units"',
		),
	},
	"sim-clock": {
		reported: on(
			SIM,
			"const now = performance.now()",
			"const now = new Date()",
		),
		passes: on(
			SIM,
			"const jd = dateToJD(date)",
			"const day = new Date(ms)",
			"const ms = Date.parse(text)",
		),
	},
	"sim-test-helpers": {
		reported: [
			...on(PAGE, 'import { separationDeg } from "@/sim/testing/ephemeris"'),
			["worker/sample.ts", 'const load = () => import("../src/sim/testing/x")'],
		],
		passes: [
			...onATest(
				"src/sim/sample.test.ts",
				'import { length } from "./testing/ephemeris"',
			),
			["src/sim/testing/sample.ts", 'import { length } from "../testing/x"'],
		],
	},
	"no-preset-branches": {
		// the selector names the presets: a new one must be added to it
		reported: SCALE_PRESET_IDS.flatMap((id) =>
			on(
				PANEL,
				`if (presetId === "${id}") draw()`,
				`switch (presetId) { case "${id}": draw() }`,
			),
		),
		passes: on(
			PANEL,
			"const preset = SCALE_PRESETS[presetId]",
			'setPreset("poster")',
			"if (isTrueScale(scale)) draw()",
		),
	},
	"curve-by-depth": {
		reported: on(
			"src/sim/scale.ts",
			'const curve = body.kind === "moon" ? moons : planets',
			"const { kind } = body",
		),
		passes: on(
			"src/sim/scale.ts",
			"const curve = childDistanceCurve(scale, body.parentId === null)",
		),
	},
	"store-selectors": {
		reported: on(PANEL, "const { paused } = useSimStore()"),
		passes: on(
			PANEL,
			"const paused = useSimStore((state) => state.paused)",
			"const { paused } = useSimStore.getState()",
		),
	},
	"throttled-clock": {
		reported: on(
			PANEL,
			"const jd = useSimStore((state) => state.simTimeJD)",
			"const jd = useSimStore(({ simTimeJD }) => simTimeJD)",
		),
		passes: on(
			PANEL,
			"const jd = useThrottledSimTime()",
			"const jd = useSimStore.getState().simTimeJD",
		),
	},
	"clock-actions": {
		reported: on(PANEL, "useSimStore.setState({ paused: true })"),
		passes: on(
			PANEL,
			"useSimStore.getState().setPaused(true)",
			"useSimStore.setState({ showMoons: true })",
		),
	},
	"zod-alone": {
		reported: on(
			"src/store/simSearch.ts",
			'import { SCALE_PRESET_IDS } from "@/sim"',
			'import type { Body } from "@/data"',
		),
		passes: on("src/store/simSearch.ts", 'import { z } from "zod"'),
	},
	"url-sync-alone": {
		reported: on(
			PANEL,
			"navigate({ search: { focus: id } })",
			"router.navigate({ search: { focus: id } })",
			'history.replaceState(null, "", url)',
			'window.history.pushState(null, "", url)',
		),
		passes: [
			...on(
				PANEL,
				'navigate({ to: "/compare", search: { ids } })',
				"router.history.back()",
			),
			[`${SCENE}/hunt/Hunt.tsx`, "navigate({ search: { hunt } })"],
		],
	},
	"guarded-storage": {
		reported: on(
			PANEL,
			'localStorage.setItem("orbitalia.x", "1")',
			"const on = window.sessionStorage.getItem(KEY)",
		),
		passes: [
			...on(PANEL, 'writePreference(WALK_NUDGE_KEY, "1")'),
			["src/store/sound.ts", "const on = sessionStorage.getItem(KEY)"],
		],
	},
	"language-switcher-keys": {
		reported: on(
			PANEL,
			'import { LOCALE_STORAGE_KEY } from "@/i18n/storage"',
			'writePreference("orbitalia.readingLevel", "simple")',
		),
		passes: [
			...on(PANEL, 'import { writePreference } from "@/i18n/storage"'),
			[
				"src/i18n/I18nProvider.tsx",
				'import { LOCALE_STORAGE_KEY } from "./storage"',
			],
		],
	},
	"playwright-with-placeholders": {
		reported: on(SPEC, 'import { expect, test } from "@playwright/test"'),
		passes: [
			...on(
				SPEC,
				'import { expect, test } from "./support/test"',
				'import type { Page } from "@playwright/test"',
			),
			["e2e/support/test.ts", 'import { test } from "@playwright/test"'],
		],
	},
	"no-class-locators": {
		reported: on(
			SPEC,
			'const row = page.locator(".mantine-Switch-root")',
			'const row = page.locator("li > .row")',
			`const row = page.locator(\`\${panel} > [class*='_body_']\`)`,
		),
		passes: on(
			SPEC,
			'const row = page.locator("[data-dock-panel=sky]")',
			'const row = item.locator("..")',
			"const row = page.locator(`img[src$='mars.jpg']`)",
		),
	},
	"no-stored-screenshots": {
		reported: on(SPEC, "await expect(page).toHaveScreenshot()"),
		passes: on(SPEC, "const png = await page.screenshot()"),
	},
	"top-level-describe": {
		reported: on(
			UNIT_TEST,
			'it("adds", () => { expect(1 + 1).toBe(2) })',
			'const suite = () => describe("sample", () => {})',
			'if (ready) describe("sample", () => {})',
		),
		passes: [
			...on(
				UNIT_TEST,
				'describe("sample", () => {})',
				'describe.skip("sample", () => {})',
				'describe.each([1, 2])("sample %i", () => {})',
				'const one = 1\ndescribe("first", () => {})\ndescribe("second", () => {})',
			),
			// the specs are Playwright's, and the code is no test
			...on(SPEC, 'test("adds", () => {})'),
			...on(SIM, "export const one = 1"),
		],
	},
	"loop-expect-names-item": {
		reported: on(
			UNIT_TEST,
			'it("shows all", () => { for (const id of ids) expect(shown(id)).toBe(true) })',
			'it.each(levels)("shows all at %s", (level) => { ids.forEach((id) => { expect(shown(id, level)).toBe(true) }) })',
			'it("ends", () => { while (t < end) { expect(step(t)).toBeLessThan(1); t += 1 } })',
			"const expectAll = (ids: string[]) => { for (const id of ids) expect(shown(id)).toBe(true) }",
		),
		passes: [
			...onATest(
				UNIT_TEST,
				'it("shows all", () => { for (const id of ids) expect(shown(id), id).toBe(true) })',
				'it("shows one", () => { expect(shown("mars")).toBe(true) })',
				// the title names the item
				"for (const id of ids) it(id, () => { expect(shown(id)).toBe(true) })",
				"const expectAll = (ids: string[]) => { for (const id of ids) expect(shown(id), id).toBe(true) }",
			),
			// a Playwright spec is not a unit test
			...on(
				SPEC,
				"for (const id of ids) await expect(page.getByTestId(id)).toBeVisible()",
			),
		],
	},
	"no-rendering-in-unit-tests": {
		reported: on(
			UNIT_TEST,
			'import { render } from "@testing-library/react"',
			"expect(text).toMatchInlineSnapshot()",
		),
		passes: onATest(UNIT_TEST, "expect(text).toBe(words)"),
	},
	"sim-tests-pass-the-instant": {
		reported: on(
			"src/sim/sample.test.ts",
			"const jd = dateToJD(new Date())",
			"const now = Date.now()",
		),
		passes: [
			...onATest(
				"src/sim/sample.test.ts",
				'const jd = dateToJD(new Date("2026-09-25T12:00:00Z"))',
			),
			...onATest(UNIT_TEST, "const now = new Date()"),
		],
	},
	"mock-single-exports": {
		reported: on(UNIT_TEST, 'vi.mock("@/data", () => ({ bodies: [] }))'),
		passes: onATest(
			UNIT_TEST,
			'vi.mock("./tap", async (importOriginal) => ({ ...(await importOriginal()), isTap: () => true }))',
		),
	},
}

const root = join(import.meta.dirname, "..", "..")
const fastTier = (overrideConfig?: Linter.Config) =>
	new ESLint({
		cwd: root,
		overrideConfigFile: join(root, "eslint.config.fast.js"),
		overrideConfig,
	})

/** What the project's rules say of a sample: the `no-restricted-…` ones and those with a name of their own. */
const reports = async (
	eslint: ESLint,
	[file, code]: Sample,
): Promise<string[]> => {
	const [{ messages }] = await eslint.lintText(code, {
		filePath: join(root, file),
	})
	// a sample that does not parse, or a file that ESLint ignores, would pass for nothing
	const unread = messages.filter(({ ruleId }) => ruleId === null)
	expect(unread, `${file}: ${code}`).toEqual([])
	return messages
		.filter(({ ruleId }) => /^(no-restricted-|orbitalia\/)/.test(ruleId ?? ""))
		.map(({ message }) => message)
}

/**
 * The selectors and bans of a rule, each reported as itself: under the rule's one message a
 * dead selector would hide behind the others.
 */
const checksOf = ({
	syntax = [],
	imports = [],
	globals = [],
}: ProjectRule) => ({
	syntax: syntax.map((selector) => ({ selector, message: selector })),
	imports: imports.map((entry) => ({
		...entry,
		message: JSON.stringify(entry),
	})),
	globals: globals.map((name) => ({ name, message: name })),
})

const all = Object.values(PROJECT_RULES).map(checksOf)
/** ESLint refuses the same selector twice, and two rules share the ones of the clock. */
const onlyOnce = <T extends { message: string }>(checks: T[]): T[] => [
	...new Map(checks.map((check) => [check.message, check])).values(),
]
const allImports = all.flatMap(({ imports }) => imports)

/** Every check of every rule, for every file. */
const asThemselves: Linter.Config = {
	rules: {
		"no-restricted-syntax": [
			"error",
			...onlyOnce(all.flatMap(({ syntax }) => syntax)),
		],
		"no-restricted-imports": [
			"error",
			{
				paths: allImports.filter((entry) => "name" in entry),
				patterns: allImports.filter((entry) => "regex" in entry),
			},
		],
		"no-restricted-globals": [
			"error",
			{
				globals: all.flatMap(({ globals }) => globals),
				checkGlobalObject: true,
			},
		],
	},
}

// the first lint loads the configuration: 8 seconds, and more on a busy machine
describe("the project's own lint rules", { timeout: 60_000 }, () => {
	const eslint = fastTier()
	const eachCheck = fastTier(asThemselves)
	beforeAll(() => reports(eslint, [PANEL, "const a = 1"]), 120_000)

	it("have samples, each of them", () => {
		expect(Object.keys(SAMPLES).sort()).toEqual(
			Object.keys(PROJECT_RULES).sort(),
		)
	})

	it.each(Object.keys(PROJECT_RULES))(
		"%s reports what it forbids and lets the right way pass",
		async (name) => {
			const message = messageOf(PROJECT_RULES[name])
			for (const sample of SAMPLES[name].reported)
				expect(await reports(eslint, sample), sample.join(": ")).toContainEqual(
					expect.stringContaining(message),
				)
			for (const sample of SAMPLES[name].passes)
				expect(await reports(eslint, sample), sample.join(": ")).toEqual([])
		},
	)

	it.each(Object.entries(PROJECT_RULES))(
		"%s needs every one of its selectors and bans",
		async (name, rule) => {
			const seen: string[] = []
			for (const sample of SAMPLES[name].reported)
				seen.push(...(await reports(eachCheck, sample)))
			for (const { message } of Object.values(checksOf(rule)).flat())
				expect(seen, message).toContainEqual(expect.stringContaining(message))
		},
	)

	it("keep every other rule in a file that one of them excepts", async () => {
		for (const [name, sample] of [
			["no-title-attribute", [`${SCENE}/dock/FreeArea.tsx`, "<b title={a} />"]],
			["camera-writes", [`${SCENE}/hunt/Hunt.tsx`, "camera.fov = 40"]],
			["store-selectors", ["src/store/sound.ts", "useSimStore()"]],
			[
				"no-tooltip",
				["src/i18n/X.tsx", 'import { Tooltip } from "@mantine/core"'],
			],
			["sim-clock", ["src/sim/scale.ts", "const now = Date.now()"]],
		] as [string, Sample][])
			expect(await reports(eslint, sample), name).toEqual([
				expect.stringContaining(messageOf(PROJECT_RULES[name])),
			])
	})

	it("name a standard that is there", () => {
		for (const [name, { standards }] of Object.entries(PROJECT_RULES))
			for (const standard of standards)
				expect(
					existsSync(join(root, "agent-os", "standards", `${standard}.md`)),
					`${name}: ${standard}`,
				).toBe(true)
	})
})
