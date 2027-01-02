/**
 * Takes the pictures of `pnpm shots`, each in a page of its own: opens the
 * address, waits until the screen has settled as ../overlap.spec.ts does, and
 * saves what the screen shows. What a shot saw is noted in its test's
 * annotations, which ./manifest.ts collects.
 */
import { rmSync } from "node:fs"
import path from "node:path"

import { stubTurnstile, stubWorker } from "../support/feedback"
import { nextFrames } from "../support/scene"
import { address } from "../support/screens"
import {
	holdFor,
	inPlaceAtOnce,
	runsFast,
	settled,
	stopClock,
	WAIT_MS,
} from "../support/settled"
import { expect, test, type Page } from "../support/test"

import { ACTIONS, OUT, SHOT_DEVICES, SHOTS } from "./list"

/** Counts what the page has asked for and not yet got (the worlds' textures, the photographs). */
function watchRequests(page: Page): () => number {
	const open = new Set<unknown>()
	page.on("request", (request) => open.add(request))
	page.on("requestfinished", (request) => open.delete(request))
	page.on("requestfailed", (request) => open.delete(request))
	return () => open.size
}

for (const { title, file, shot, wrong } of SHOTS)
	test.describe(() => {
		test.use(shot === undefined ? {} : SHOT_DEVICES[shot.device])

		test(title, async ({ page }, testInfo) => {
			if (shot === undefined || wrong !== undefined) throw new Error(wrong)
			const picture = path.join(OUT, file)
			// a shot that fails leaves no picture of an earlier run behind
			rmSync(picture, { force: true })

			const note = (type: "url" | "error", description: string) =>
				testInfo.annotations.push({ type, description })
			page.on("pageerror", (error) => note("error", error.message))
			page.on("console", (message) => {
				if (message.type() === "error")
					note("error", `${message.text()} (${message.location().url})`)
			})
			const requests = watchRequests(page)

			page.setDefaultTimeout(WAIT_MS)
			await page.addInitScript(inPlaceAtOnce)
			await stubTurnstile(page)
			await stubWorker(page)

			const url = address(shot.url, shot)
			note("url", url)
			await page.goto(url)
			await holdFor(url)?.(page)
			await settled(page, { url })
			if (shot.then !== undefined) {
				await ACTIONS[shot.then](page)
				await settled(page, { url })
			}
			// a fast clock is stopped, as the names never stand still under it; but
			// the note that it is too fast to follow shows only while it runs
			if (
				(await runsFast(page)) &&
				!(await page.locator("[data-too-fast]").isVisible())
			)
				await stopClock(page)
			// `settled` reads texts and boxes, a picture also shows what was still
			// loading: a few frames more draw it
			await expect.poll(requests, { timeout: WAIT_MS }).toBe(0)
			await nextFrames(page)

			await page.screenshot({ path: picture, animations: "disabled" })
		})
	})
