import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
	free,
	type Holder,
	isStale,
	processStart,
	readHolder,
	retire,
	runsNoTests,
	take,
	waitingLine,
} from "./runLock"

const holder: Holder = {
	pid: 4242,
	started: "1000",
	cwd: "/work/orbitalia",
	since: 1_798_000_000_000,
}

describe("isStale", () => {
	it("is stale once the holder's process is gone", () => {
		expect(isStale(holder, undefined)).toBe(true)
	})

	it("is stale when a later process was given the same pid", () => {
		expect(isStale(holder, "2000")).toBe(true)
	})

	it("holds while the process runs, also where its start is not known", () => {
		expect(isStale(holder, "1000")).toBe(false)
		expect(isStale(holder, "")).toBe(false)
		expect(isStale({ ...holder, started: "" }, "1000")).toBe(false)
	})
})

describe("processStart", () => {
	it("tells a running process from one that is gone", () => {
		expect(processStart(process.pid)).toBeDefined()
		// above the highest pid any system gives out
		expect(processStart(2 ** 30)).toBeUndefined()
	})
})

describe("waitingLine", () => {
	it("names the holder's pid and folder", () => {
		expect(waitingLine(holder)).toContain("pid 4242 in /work/orbitalia")
	})
})

describe("runsNoTests", () => {
	it("lets a listing and an editor's server pass, and holds every run", () => {
		expect(runsNoTests(["node", "cli.js", "test", "--list"])).toBe(true)
		expect(runsNoTests(["node", "cli.js", "test-server"])).toBe(true)
		expect(runsNoTests(["node", "cli.js", "test", "smoke"])).toBe(false)
		expect(runsNoTests(["node", "cli.js", "test", "--ui"])).toBe(false)
	})
})

describe("the lock's folder", () => {
	let dir: string
	let lock: string
	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), "run-lock-test-"))
		lock = join(dir, "e2e.lock")
	})
	afterEach(() => rmSync(dir, { recursive: true }))

	it("is taken by one run, names it, and leaves nothing behind when freed", () => {
		const me = take(lock)
		expect(me?.pid).toBe(process.pid)
		expect(readHolder(lock)).toEqual(me)
		expect(take(lock)).toBeUndefined()
		free(lock, me!)
		expect(readdirSync(dir)).toEqual([])
	})

	it("is not freed by a run that no longer holds it", () => {
		take(lock)
		free(lock, holder)
		expect(existsSync(lock)).toBe(true)
	})

	it("is taken from a dead holder once, by the first run that finds it", () => {
		const dead = take(lock)!
		expect(retire(lock, dead)).toHaveLength(1)
		const next = take(lock)
		expect(retire(lock, dead)).toEqual([])
		expect(readHolder(lock)).toEqual(next)
	})
})
