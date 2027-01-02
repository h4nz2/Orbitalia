import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { describe, expect, it } from "vitest"

/**
 * `eslint-suppressions.json` is the baseline: reports that were there when a rule came in and
 * that nobody can fix without a judgment about behaviour, and the tests that were there before
 * `orbitalia/loop-expect-names-item`, which the owner wants left as they are. It only shrinks.
 * After fixing one, run `pnpm lint --prune-suppressions` and lower the number here; a number
 * never goes up.
 */

/** Rules the baseline may hold in any file, each with all the reports it has left. */
const CEILINGS: Record<string, number> = {
	"@typescript-eslint/strict-boolean-expressions": 58,
	"no-nested-ternary": 92,
	// an `expect` in a loop without the item as its message, in the tests of before the rule
	"orbitalia/loop-expect-names-item": 502,
	"playwright/no-force-option": 22,
	"playwright/no-networkidle": 20,
	// only the waits that neither show that nothing happens nor pace a gesture
	"playwright/no-wait-for-timeout": 10,
}

/**
 * Ids that many of the project's own rules share, so a total says too little: the baseline may
 * hold them only in these files, each with the reports it has left.
 */
const FILES: Record<string, Record<string, number>> = {
	// a Tooltip that explains a control: the `<Hint>` in its place needs words in every locale
	"no-restricted-imports": {
		"src/features/compare/Pickers.tsx": 1,
		"src/features/solarSystem/birthday/BirthdayPanel.tsx": 1,
		"src/features/solarSystem/hunt/HuntPanel.tsx": 1,
	},
	// a `title=`, and in SpacecraftInfo a disabled control without a `reason`: words again
	"no-restricted-syntax": {
		"src/features/compare/index.tsx": 1,
		"src/features/solarSystem/birthday/BirthdayPanel.tsx": 1,
		"src/features/solarSystem/spacecraft/SpacecraftInfo.tsx": 2,
		"src/features/solarSystem/ui/BodyInfo.tsx": 2,
		"src/features/solarSystem/ui/MoonSystem.tsx": 1,
		"src/features/solarSystem/ui/TimeTravel.tsx": 1,
		"src/features/solarWalk/index.tsx": 1,
	},
}

interface Entry {
	file: string
	rule: string
	count: number
}

const root = join(__dirname, "..", "..")

const baseline = JSON.parse(
	readFileSync(join(root, "eslint-suppressions.json"), "utf8"),
) as Record<string, Record<string, { count: number }>>

const entries: Entry[] = Object.entries(baseline).flatMap(([file, rules]) =>
	Object.entries(rules).map(([rule, { count }]) => ({ file, rule, count })),
)

const entriesOf = (rule: string) =>
	entries.filter((entry) => entry.rule === rule)

describe("the lint baseline (eslint-suppressions.json)", () => {
	it("holds only the rules it was made for", () => {
		const allowed = [...Object.keys(CEILINGS), ...Object.keys(FILES)]
		expect(entries.filter(({ rule }) => !allowed.includes(rule))).toEqual([])
	})

	it.each(Object.entries(CEILINGS))(
		"has exactly the reports of %s that are left",
		(rule, ceiling) => {
			const total = entriesOf(rule).reduce((sum, { count }) => sum + count, 0)
			expect(total, "fewer: lower the ceiling; more: fix the new report").toBe(
				ceiling,
			)
		},
	)

	it.each(Object.entries(FILES))(
		"has %s only in the files that still hold a report",
		(rule, files) => {
			const held = Object.fromEntries(
				entriesOf(rule).map(({ file, count }) => [file, count]),
			)
			expect(held).toEqual(files)
		},
	)

	it("names no file that is gone", () => {
		const gone = Object.keys(baseline).filter(
			(file) => !existsSync(join(root, file)),
		)
		expect(gone).toEqual([])
	})
})
