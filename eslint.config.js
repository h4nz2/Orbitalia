import js from "@eslint/js"
import { defineConfig, globalIgnores } from "eslint/config"
import prettier from "eslint-config-prettier"
import reactHooks from "eslint-plugin-react-hooks"
import globals from "globals"
import tseslint from "typescript-eslint"

// the plugins of the blocks at the end
import comments from "@eslint-community/eslint-plugin-eslint-comments/configs"
import react from "@eslint-react/eslint-plugin"
import vitest from "@vitest/eslint-plugin"
import jsxA11y from "eslint-plugin-jsx-a11y-x"
import playwright from "eslint-plugin-playwright"

// The full tier (`pnpm lint`): every rule, with type information. The pre-commit hook
// runs eslint.config.fast.js, which is this list without the typed rules: a rule is
// written here, once (docs/ARCHITECTURE.md, "Stack").

const TYPESCRIPT = ["**/*.{ts,tsx}"]
const UNIT_TESTS = ["**/*.test.ts"]
const E2E = ["e2e/**/*.ts"]
const APP = ["src/**/*.{ts,tsx}"]

/**
 * A plugin's preset with each rule it turns on as an error. Most presets only warn about some,
 * and a warning stops a commit as well (`--max-warnings 0`).
 */
const asErrors = (preset) => ({
	...preset,
	rules: Object.fromEntries(
		Object.entries(preset.rules).map(([rule, entry]) => {
			const [severity, ...options] = [entry].flat()
			return [rule, [severity === "off" ? "off" : "error", ...options]]
		}),
	),
})

export default defineConfig(
	globalIgnores([
		"dist",
		"node_modules",
		"src/routeTree.gen.ts",
		"playwright-report",
		"test-results",
		".claude",
	]),
	js.configs.recommended,
	tseslint.configs.strictTypeChecked,
	tseslint.configs.stylisticTypeChecked,
	reactHooks.configs.flat["recommended-latest"],
	{
		languageOptions: {
			globals: { ...globals.browser, ...globals.node },
		},
		linterOptions: { reportUnusedDisableDirectives: "error" },
		rules: {
			// the presets, where a setting differs from theirs
			"@typescript-eslint/no-confusing-void-expression": [
				"error",
				{ ignoreArrowShorthand: true },
			],
			// off on purpose: it reports guards the code needs at run time (a lookup in a
			// record, navigator.clipboard). It can come back with noUncheckedIndexedAccess.
			"@typescript-eslint/no-unnecessary-condition": "off",
			// the options replace the preset's, so its `false`s are repeated
			"@typescript-eslint/restrict-template-expressions": [
				"error",
				{
					allowAny: false,
					allowArray: false,
					allowBoolean: false,
					allowNever: false,
					allowNullish: false,
					allowNumber: true,
					allowRegExp: false,
				},
			],
			// the plugin's preset only warns about these three
			"react-hooks/exhaustive-deps": "error",
			"react-hooks/incompatible-library": "error",
			"react-hooks/unsupported-syntax": "error",

			// beyond the presets: typescript-eslint
			"@typescript-eslint/consistent-type-exports": "error",
			"@typescript-eslint/consistent-type-imports": [
				"error",
				{ fixStyle: "inline-type-imports" },
			],
			"@typescript-eslint/default-param-last": "error",
			"@typescript-eslint/method-signature-style": ["error", "property"],
			"@typescript-eslint/no-import-type-side-effects": "error",
			"@typescript-eslint/no-shadow": "error",
			"@typescript-eslint/no-unnecessary-qualifier": "error",
			"@typescript-eslint/prefer-readonly": "error",
			"@typescript-eslint/promise-function-async": [
				"error",
				{ checkArrowFunctions: false },
			],
			"@typescript-eslint/require-array-sort-compare": "error",
			"@typescript-eslint/strict-boolean-expressions": "error",
			"@typescript-eslint/switch-exhaustiveness-check": [
				"error",
				{ considerDefaultExhaustiveForUnions: true },
			],

			// beyond the presets: ESLint's own
			"array-callback-return": "error",
			"default-case-last": "error",
			eqeqeq: ["error", "always", { null: "ignore" }],
			"no-console": "error",
			"no-constructor-return": "error",
			"no-else-return": "error",
			"no-implicit-coercion": "error",
			"no-lonely-if": "error",
			"no-loop-func": "error",
			"no-nested-ternary": "error",
			"no-promise-executor-return": "error",
			"no-self-compare": "error",
			"no-template-curly-in-string": "error",
			"no-unmodified-loop-condition": "error",
			"no-unneeded-ternary": "error",
			"no-unreachable-loop": "error",
			"no-useless-rename": "error",
			"object-shorthand": "error",
			"prefer-template": "error",
		},
	},
	{
		files: TYPESCRIPT,
		languageOptions: {
			parserOptions: {
				projectService: true,
				tsconfigRootDir: import.meta.dirname,
			},
		},
	},
	// tsconfig.json does not know the JavaScript config files: no types, no typed rules
	{
		ignores: TYPESCRIPT,
		extends: [tseslint.configs.disableTypeChecked],
	},
	// the app and the Worker wait for things together; scripts and tests go step by step
	{
		files: ["src/**/*.{ts,tsx}", "worker/**/*.ts"],
		ignores: UNIT_TESTS,
		rules: { "no-await-in-loop": "error" },
	},
	// in a test a missing value may throw: that fails the test
	{
		files: [...UNIT_TESTS, ...E2E],
		rules: { "@typescript-eslint/no-non-null-assertion": "off" },
	},
	// page.evaluate((id) => …, id) hands a variable over under its own name
	{
		files: E2E,
		rules: { "@typescript-eslint/no-shadow": "off" },
	},
	// the solar system's camera has one owner (docs/ARCHITECTURE.md, "Navigation"):
	// features ask the store for a view instead of creating controls of their own
	{
		files: ["src/features/solarSystem/**/*.{ts,tsx}"],
		ignores: ["src/features/solarSystem/camera/**"],
		rules: {
			"no-restricted-imports": [
				"error",
				{
					paths: [
						{
							name: "@react-three/drei",
							importNames: [
								"CameraControls",
								"CameraControlsImpl",
								"OrbitControls",
								"MapControls",
								"TrackballControls",
								"ArcballControls",
								"FlyControls",
								"FirstPersonControls",
								"PointerLockControls",
								"PresentationControls",
								"Bounds",
							],
							message:
								"The camera has one owner (features/solarSystem/camera). Ask the store for a view instead: focus(id), overview(), goTo(view).",
						},
					],
				},
			],
		},
	},
	// every spec has the agencies' image servers answered for it (docs/ARCHITECTURE.md,
	// "Photographs"): no test may depend on NASA or ESA being up
	{
		files: E2E,
		ignores: ["e2e/support/test.ts"],
		rules: {
			"no-restricted-imports": [
				"error",
				{
					paths: [
						{
							name: "@playwright/test",
							importNames: ["test", "expect"],
							message:
								"Import test and expect from ./support/test, which answers NASA's and ESA's image servers with placeholders.",
						},
					],
				},
			],
		},
	},
	// a disable comment names its rule and its reason, and never covers a whole file
	{
		extends: [comments.recommended],
		rules: {
			"@eslint-community/eslint-comments/no-unlimited-disable": "error",
			"@eslint-community/eslint-comments/require-description": "error",
		},
	},
	// React and accessibility: React lives in the app alone
	{
		files: APP,
		extends: [
			asErrors(react.configs["recommended-typescript"]),
			asErrors(jsxA11y.configs.recommended),
		],
		rules: {
			// names are for the standards to settle
			"@eslint-react/naming-convention-context-name": "off",
			"@eslint-react/naming-convention-id-name": "off",
			"@eslint-react/naming-convention-ref-name": "off",
		},
	},
	// agent-os/standards/testing/unit-tests.md
	{
		files: UNIT_TESTS,
		extends: [asErrors(vitest.configs.recommended)],
		rules: {
			"vitest/consistent-test-it": ["error", { fn: "it" }],
			"vitest/expect-expect": [
				"error",
				{ assertFunctionNames: ["expect", "expect*"] },
			],
			"vitest/max-nested-describe": ["error", { max: 2 }],
			"vitest/no-disabled-tests": "error",
			"vitest/no-focused-tests": "error",
			"vitest/no-identical-title": "error",
			"vitest/prefer-hooks-on-top": "error",
			// expect(value, message): the message names the item of a loop
			"vitest/valid-expect": ["error", { maxArgs: 2 }],
			"vitest/valid-title": [
				"error",
				{
					mustNotMatch: {
						it: [
							"^[Ss]hould\\b",
							"Say what it does, in the present tense (testing/unit-tests).",
						],
					},
				},
			],
			// off on purpose: a loop over data checks only the entries that have the field
			"vitest/no-conditional-expect": "off",
		},
	},
	// agent-os/standards/testing/e2e.md. The helpers' own tests run in Vitest (above).
	{
		files: E2E,
		ignores: UNIT_TESTS,
		extends: [asErrors(playwright.configs["flat/recommended"])],
		rules: {
			// the suite's own assertion helpers, by name or as expectTidy, expectInReach, …
			"playwright/expect-expect": [
				"error",
				{
					assertFunctionNames: ["chooserInView", "clueFolded"],
					assertFunctionPatterns: ["^expect[A-Z]"],
				},
			],
			"playwright/no-skipped-test": ["error", { disallowFixme: true }],
			"playwright/valid-title": ["error", { disallowedWords: ["should"] }],
			// off on purpose: the specs find elements by `data-` attributes, and ask what
			// the scene holds before they check it
			"playwright/no-conditional-expect": "off",
			"playwright/no-conditional-in-test": "off",
			"playwright/no-raw-locators": "off",
		},
	},
	// keep last: turns off every rule that would fight prettier
	prettier,
)
