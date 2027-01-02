/**
 * Writes `manifest.json` beside the pictures of `pnpm shots`, one entry per
 * shot in the list's order, and decides how the run ends: a shot that failed
 * says so there, and the run counts as passed once every shot was attempted.
 */
import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { stripVTControlCharacters } from "node:util"

import type {
	FullResult,
	Reporter,
	Suite,
	TestResult,
} from "@playwright/test/reporter"

import { runsNoTests } from "../support/runLock"

import { OUT, SHOTS } from "./list"

/** Why a shot failed, on one line: the message and what it waited for, without the whole log. */
const failureOf = (result: TestResult | undefined): string =>
	stripVTControlCharacters(result?.error?.message ?? "not attempted")
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line !== "")
		.slice(0, 3)
		.join(" ")

const attempted = (result: TestResult | undefined): result is TestResult =>
	result !== undefined &&
	result.status !== "interrupted" &&
	result.status !== "skipped"

export default class Manifest implements Reporter {
	private suite: Suite | undefined

	onBegin(_config: unknown, suite: Suite) {
		this.suite = suite
	}

	async onEnd(run: FullResult): Promise<{ status: FullResult["status"] }> {
		if (runsNoTests(process.argv)) return { status: run.status }
		const results = new Map(
			this.suite
				?.allTests()
				.map((test) => [test.title, test.results.at(-1)] as const),
		)
		const shots = SHOTS.map(({ entry, title, file }) => {
			const result = results.get(title)
			const notes = (type: string) =>
				(result?.annotations ?? [])
					.filter((annotation) => annotation.type === type)
					.map((annotation) => annotation.description ?? "")
			const ok = result?.status === "passed"
			return {
				...entry,
				url: notes("url").at(0) ?? entry.url,
				ok,
				...(ok ? { file } : { failure: failureOf(result) }),
				errors: notes("error"),
			}
		})
		await mkdir(OUT, { recursive: true })
		await writeFile(
			path.join(OUT, "manifest.json"),
			`${JSON.stringify({ shots }, null, "\t")}\n`,
		)
		const all = SHOTS.every(({ title }) => attempted(results.get(title)))
		return { status: all ? "passed" : run.status }
	}
}
