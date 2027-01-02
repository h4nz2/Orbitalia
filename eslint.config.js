import js from "@eslint/js"
import { defineConfig, globalIgnores } from "eslint/config"
import prettier from "eslint-config-prettier"
import reactHooks from "eslint-plugin-react-hooks"
import globals from "globals"
import tseslint from "typescript-eslint"

// The full tier (`pnpm lint`): every rule, with type information. The pre-commit hook
// runs eslint.config.fast.js, which is this list without the typed rules: a rule is
// written here, once (docs/ARCHITECTURE.md, "Stack").

const TYPESCRIPT = ["**/*.{ts,tsx}"]
const UNIT_TESTS = ["**/*.test.ts"]
const E2E = ["e2e/**/*.ts"]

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
	// keep last: turns off every rule that would fight prettier
	prettier,
)
