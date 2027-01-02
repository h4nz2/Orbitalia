import { expect, test, type Browser, type Page } from "./support/test"

import { cameraAtRest } from "./support/scene"

// The first ten seconds (#30): a first-time visitor gets the opening (close on
// Earth in true scale, pull back, the switch to Everything visible) and a
// hand-over with hints and a pulsing Earth; a returning visitor and a shared
// link never do. Slow enough to read, at the viewer's own pace (#49): every
// caption holds for its reading time, Space or a tap pauses it, Next steps it.
// It counts as seen once it has ended, and a link of the untouched overview is
// a plain arrival that plays it for a newcomer (#69).
// playwright.config.ts makes every visitor a returning one; these tests clear
// that to arrive for the first time.

test.describe.configure({ timeout: 180_000 })

const firstVisit = { storageState: { cookies: [], origins: [] } }

const handle = async (page: Page) =>
	page.waitForFunction(() => window.__orbitalia !== undefined, null, {
		timeout: 60_000,
	})

const state = (page: Page) =>
	page.evaluate(() => {
		const { view, selectedId, sequence, transition, paused } =
			window.__orbitalia!.store.getState()
		const scale = window.__orbitalia!.scale.getState()
		return {
			view,
			selectedId,
			sequence:
				sequence === null
					? null
					: {
							index: sequence.index,
							phase: sequence.phase,
							paused: sequence.paused === true,
						},
			steps: sequence?.steps.map((step) => step.durationMs ?? null) ?? null,
			holds: sequence?.steps.map((step) => step.holdMs ?? 0) ?? null,
			transition: transition !== null,
			scale: scale.targetId,
			preset: scale.presetId,
			/** The clock's own pause (the time bar), not the opening's. */
			clockPaused: paused,
		}
	})

const seen = (page: Page) =>
	page.evaluate(() => window.localStorage.getItem("orbitalia.introSeen"))

interface OpeningLog {
	steps: { index: number; view: string; scale: string; planned: number }[]
	/** Each caption as it is rendered (the whole card, and its title and detail), and when (performance.now(), ms). */
	captions: { beat: string; text: string; caption: string; at: number }[]
	/** When the hand-over hints appeared. */
	hintsAt: number | null
}

/**
 * Records every beat as it happens (the sequence's steps, frame by frame, and
 * the captions as they are rendered), so a slow machine that races through a
 * short hold cannot make a check miss it.
 */
const recordOpening = (page: Page) =>
	page.addInitScript(() => {
		const log: OpeningLog = { steps: [], captions: [], hintsAt: null }
		;(window as unknown as { __openingLog: OpeningLog }).__openingLog = log
		let lastIndex = -1
		const tick = () => {
			const handle = window.__orbitalia
			const state = handle?.store.getState()
			const sequence = state?.sequence
			if (handle && state && sequence && sequence.index !== lastIndex) {
				lastIndex = sequence.index
				log.steps.push({
					index: sequence.index,
					view: state.view.kind === "body" ? state.view.id : state.view.kind,
					scale: String(handle.scale.getState().targetId),
					planned: sequence.steps.reduce(
						(ms, step) => ms + (step.durationMs ?? 0) + (step.holdMs ?? 0),
						0,
					),
				})
			}
			requestAnimationFrame(tick)
		}
		requestAnimationFrame(tick)
		let lastBeat: string | null = null
		new MutationObserver(() => {
			const card = document.querySelector("[data-testid=intro]")
			const beat = card?.getAttribute("data-beat") ?? null
			if (card && beat !== null && beat !== lastBeat) {
				lastBeat = beat
				log.captions.push({
					beat,
					text: card.textContent ?? "",
					caption: [...card.querySelectorAll("p")]
						.map((p) => p.textContent)
						.join(" "),
					at: performance.now(),
				})
			}
			if (
				log.hintsAt === null &&
				document.querySelector("[data-testid=intro-hints]") !== null
			) {
				log.hintsAt = performance.now()
			}
		}).observe(document, {
			subtree: true,
			childList: true,
			attributes: true,
			characterData: true,
		})
	})

const opening = (page: Page) =>
	page.evaluate(
		() => (window as unknown as { __openingLog: OpeningLog }).__openingLog,
	)

/** How long reading `text` aloud at a calm pace takes (#49): 1.5 s + 0.45 s a word, at least 3.5 s. */
const toRead = (text: string) =>
	Math.max(
		3500,
		1500 +
			450 *
				text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length,
	)

const skip = (page: Page) => page.getByTestId("intro-skip")
const next = (page: Page) => page.getByTestId("intro-next")
const pause = (page: Page) => page.getByTestId("intro-pause")
const paused = (page: Page) => page.getByTestId("intro-paused")
const card = (page: Page) => page.getByTestId("intro")
const hints = (page: Page) => page.getByTestId("intro-hints")

/** Waits until the caption of `beat` is on screen. */
const onBeat = (page: Page, beat: string) =>
	expect(card(page)).toHaveAttribute("data-beat", beat, { timeout: 60_000 })

/** Holds the opening on its first caption (the card's pause; ← back to it if a slow machine has moved on). */
const heldOnEarth = async (page: Page) => {
	await expect(pause(page)).toBeVisible({ timeout: 60_000 })
	await pause(page).tap()
	await expect(paused(page)).toBeVisible()
	const until = Date.now() + 60_000
	while ((await card(page).getAttribute("data-beat")) !== "earth") {
		if (Date.now() > until)
			throw new Error("the opening never went back to its first caption")
		await page.keyboard.press("ArrowLeft")
	}
}

/** Boxes on the scene's canvas, and where `id` is drawn on it, read together with the canvas's own box. */
const picture = (page: Page, id: string) =>
	page.evaluate((id) => {
		const canvas = document.querySelector("canvas")!.getBoundingClientRect()
		const box = (element: Element) => {
			const { top, bottom } = element.getBoundingClientRect()
			return { top: top - canvas.y, bottom: bottom - canvas.y }
		}
		const shown = [...document.querySelectorAll("[data-sheet-top]")].filter(
			(element) => element.getClientRects().length > 0,
		)
		return {
			width: canvas.width,
			band: box(document.querySelector("[data-free-area]")!),
			topRow: Math.max(...shown.map((element) => box(element).bottom)),
			caption: box(document.querySelector("[data-testid=intro]")!),
			at: window.__orbitalia!.screenOf(id)!,
		}
	}, id)

/** At rest on this beat: the band runs from under the top row to the caption, and `id` stands in its middle. */
const inTheBand = async (page: Page, id: string) => {
	await cameraAtRest(page)
	const { width, band, topRow, caption, at } = await picture(page, id)
	// the grid's gap, under the top row and above the caption, on a phone on its side
	expect(band.top - topRow).toBeGreaterThanOrEqual(-1)
	expect(band.top - topRow).toBeLessThan(16)
	expect(caption.top - band.bottom).toBeGreaterThanOrEqual(-1)
	expect(caption.top - band.bottom).toBeLessThan(16)
	// (the free area is kept to whole pixels)
	expect(Math.abs(at.y - (band.top + band.bottom) / 2)).toBeLessThan(1.5)
	expect(Math.abs(at.x - width / 2)).toBeLessThan(1.5)
	return { width, band, at }
}

/**
 * On from the Earth beat, held: what each beat is about stands in the middle of
 * the band, Earth with the Moon in sight, and the Sun from the inner planets on.
 * Returns the last beat's band.
 */
const throughTheBeats = async (page: Page) => {
	await next(page).tap()
	await onBeat(page, "moon")
	const { band } = await inTheBand(page, "earth")
	const { at: moon } = await picture(page, "moon")
	expect(moon.y).toBeGreaterThan(band.top)
	expect(moon.y).toBeLessThan(band.bottom)
	let last = band
	for (const beat of ["inner", "system", "scale"]) {
		await next(page).tap()
		await onBeat(page, beat)
		last = (await inTheBand(page, "sun")).band
	}
	return last
}

/** How far the band's foot is from the time chip's top, px: the sheet's band at rest (the hints don't count). */
const bandFromChip = (page: Page) =>
	page.evaluate(() => {
		const band = document
			.querySelector("[data-free-area]")!
			.getBoundingClientRect().bottom
		const chip = document
			.querySelector("[data-testid=time-chip]")!
			.closest("[data-sheet-above]")!
			.getBoundingClientRect().top
		return Math.abs(band - chip)
	})

test.describe("a first visit", () => {
	test.use(firstVisit)

	test("opens close on Earth, pulls back in true scale and hands over in the default view", async ({
		page,
	}) => {
		await recordOpening(page)
		await page.goto("/solar_system")
		// skippable from the very first frame
		await expect(skip(page)).toBeVisible({ timeout: 60_000 })
		await handle(page)
		// seen once it has ended, not while it plays (#69)
		expect(await seen(page)).toBeNull()

		// the first caption runs its course; the middle three are stepped with Next (what a
		// natural hold looks like is measured on the first and the last); the last runs out
		await onBeat(page, "moon")
		for (const beat of ["inner", "system", "scale"]) {
			await next(page).click()
			await onBeat(page, beat)
		}

		// hand-over: the overview a reset shows, in Everything visible, with hints and Earth pulsing
		await expect(hints(page)).toBeVisible({ timeout: 60_000 })
		await expect(card(page)).toHaveCount(0)
		expect(await seen(page)).toBe("1")

		// every beat played, in order: Earth and the Moon, the inner planets and the
		// whole system in true scale, then the switch to Everything visible
		const log = await opening(page)
		expect(log.steps.map((step) => step.index)).toEqual([0, 1, 2, 3, 4])
		expect(log.steps.map((step) => step.view)).toEqual([
			"earth",
			"earth",
			"overview",
			"overview",
			"overview",
		])
		expect(log.steps.map((step) => step.scale)).toEqual([
			"trueScale",
			"trueScale",
			"trueScale",
			"trueScale",
			"everythingVisible",
		])
		// slow enough to read (#49): close to a minute in all, every caption with its reading time
		expect(log.steps[0].planned).toBeGreaterThan(30_000)
		expect(log.captions.map((caption) => caption.beat)).toEqual([
			"earth",
			"moon",
			"inner",
			"system",
			"scale",
		])
		expect(log.captions[0].text).toContain("This is Earth.")
		expect(log.captions[1].text).toContain("30 Earths")
		// the first and the last caption stayed up at least as long as reading them aloud takes
		expect(log.captions[1].at - log.captions[0].at).toBeGreaterThan(
			toRead(log.captions[0].caption),
		)
		expect(log.hintsAt! - log.captions[4].at).toBeGreaterThan(
			toRead(log.captions[4].caption),
		)

		const end = await state(page)
		expect(end.view).toEqual({ kind: "overview" })
		expect(end.sequence).toBeNull()
		expect(end.scale).toBe("everythingVisible")
		await expect(page).not.toHaveURL(/[?&](focus|scale|cam)=/)
		await expect(hints(page)).toContainText("Click a planet to fly there")
		await expect(page.getByTestId("intro-pulse")).toHaveCSS(
			"visibility",
			"visible",
		)
		// Earth pulses where Earth is
		const earth = await page.evaluate(() =>
			window.__orbitalia!.screenOf("earth"),
		)
		const ring = await page.getByTestId("intro-pulse").boundingBox()
		expect(earth).not.toBeNull()
		expect(ring).not.toBeNull()
		expect(Math.abs(ring!.x + ring!.width / 2 - earth!.x)).toBeLessThan(
			ring!.width,
		)
		expect(Math.abs(ring!.y + ring!.height / 2 - earth!.y)).toBeLessThan(
			ring!.height,
		)

		// picking a planet stops the pulse
		await page.evaluate(() =>
			window.__orbitalia!.store.getState().setFocus("mars"),
		)
		await expect(page.getByTestId("intro-pulse")).toHaveCSS(
			"visibility",
			"hidden",
		)

		// a returning visitor goes straight to the overview
		await page.goto("/solar_system")
		await handle(page)
		await expect(page.getByTestId("intro")).toHaveCount(0)
		expect((await state(page)).sequence).toBeNull()
	})

	test("Skip ends it at once, from the first frame", async ({ page }) => {
		await page.goto("/solar_system")
		await expect(skip(page)).toBeVisible({ timeout: 60_000 })
		// not seen while it plays (#69)
		expect(await seen(page)).toBeNull()
		await skip(page).click()
		await expect(card(page)).toHaveCount(0)
		await expect(hints(page)).toBeVisible()
		expect(await seen(page)).toBe("1")
		await handle(page)
		const after = await state(page)
		expect(after.sequence).toBeNull()
		expect(after.view).toEqual({ kind: "overview" })
		expect(after.preset).toBe("everythingVisible")
		// and the quick look's question follows, as after a whole opening (#44)
		await expect(page.getByTestId("quick-look-ask")).toBeVisible()
	})

	test("pauses on a caption with Space, a tap or the button, and steps on with Next", async ({
		page,
	}) => {
		await page.goto("/solar_system?lang=en")
		await handle(page)
		await expect(pause(page)).toHaveAccessibleName("Pause")

		// Space holds the opening on its caption, and never pauses the clock underneath
		await page.keyboard.press("Space")
		await expect(paused(page)).toBeVisible()
		await expect(paused(page)).toHaveText("Paused")
		await expect(pause(page)).toHaveAccessibleName("Continue")
		let now = await state(page)
		// (the first caption, unless a very slow machine took ten seconds to press a key)
		const at = now.sequence!.index
		expect(now.sequence).toMatchObject({ paused: true })
		expect(now.clockPaused).toBe(false)
		// it stays put: the hold is not running out behind the viewer's back
		await page.waitForFunction(
			() => window.__orbitalia!.store.getState().sequence?.phase === "waiting",
		)
		expect(
			await page.evaluate(
				() => window.__orbitalia!.store.getState().sequence?.holdUntil,
			),
		).toBeNull()
		await page.keyboard.press("Space")
		await expect(paused(page)).toHaveCount(0)
		now = await state(page)
		expect(now.sequence).toMatchObject({ index: at, paused: false })
		expect(now.clockPaused).toBe(false)

		// a tap on the scene (on Earth, while it is the close-up): it pauses, it does not fly anywhere
		const box = (await page.locator("canvas").first().boundingBox())!
		await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.4)
		await expect(paused(page)).toBeVisible()
		now = await state(page)
		expect(now.selectedId).toBeNull()
		expect(now.sequence).toMatchObject({ index: at, paused: true })

		// Next steps on and the pause holds on the next beat; the button carries on
		const beats = ["earth", "moon", "inner", "system", "scale"]
		await next(page).click()
		await onBeat(page, beats[at + 1])
		await expect(paused(page)).toBeVisible()
		await pause(page).click()
		await expect(paused(page)).toHaveCount(0)
		// the right arrow is Next too
		await page.keyboard.press("ArrowRight")
		await onBeat(page, beats[at + 2])
		expect((await state(page)).sequence?.index).toBe(at + 2)
		for (const beat of beats.slice(at + 3)) {
			await next(page).click()
			await onBeat(page, beat)
		}
		await expect
			.poll(async () => (await state(page)).scale)
			.toBe("everythingVisible")
		// Next on the last beat ends the opening: the hand-over, then the quick look's question
		await next(page).click()
		await expect(card(page)).toHaveCount(0)
		await expect(hints(page)).toBeVisible()
		const end = await state(page)
		expect(end.sequence).toBeNull()
		expect(end.view).toEqual({ kind: "overview" })
		await expect(page.getByTestId("quick-look-ask")).toBeVisible()
	})

	test("paused, the viewer can look around without ending it, and Skip still works", async ({
		page,
	}) => {
		await page.goto("/solar_system?lang=en")
		await handle(page)
		await onBeat(page, "earth")
		await pause(page).click()
		await expect(paused(page)).toBeVisible()
		const box = (await page.locator("canvas").first().boundingBox())!
		const x = box.x + box.width * 0.3
		const y = box.y + box.height * 0.4
		await page.mouse.move(x, y)
		await page.mouse.down()
		await page.mouse.move(x + 120, y - 30, { steps: 6 })
		await page.mouse.up()
		// the drag turned the view and was not taken for a tap
		await expect(paused(page)).toBeVisible()
		expect((await state(page)).sequence).toMatchObject({
			index: 0,
			paused: true,
		})
		await skip(page).click()
		await expect(card(page)).toHaveCount(0)
		const after = await state(page)
		expect(after.sequence).toBeNull()
		expect(after.view).toEqual({ kind: "overview" })
		expect(after.preset).toBe("everythingVisible")
	})

	test("a shared link opens exactly where it was taken, and the opening waits for a plain visit", async ({
		page,
	}) => {
		await page.goto("/solar_system?focus=jupiter&cam=-40_15_2")
		await handle(page)
		await page.waitForFunction(
			() => window.__orbitalia!.store.getState().transition === null,
		)
		await expect(page.getByTestId("intro")).toHaveCount(0)
		const view = await state(page)
		expect(view.view).toEqual({ kind: "body", id: "jupiter" })
		expect(view.sequence).toBeNull()
		expect(view.scale).toBe("everythingVisible")
		expect(await seen(page)).toBeNull()

		// a world alone is a view too (#69): never the opening, nor the quick look's question
		await page.goto("/solar_system?focus=jupiter&lang=en")
		await handle(page)
		await cameraAtRest(page)
		await expect(page.getByTestId("intro")).toHaveCount(0)
		await expect(skip(page)).toHaveCount(0)
		await expect(page.getByTestId("quick-look-ask")).toHaveCount(0)
		expect((await state(page)).view).toEqual({ kind: "body", id: "jupiter" })
		expect(await seen(page)).toBeNull()
	})

	test("the untouched overview's address holds no time, and opens the opening for a newcomer (#69)", async ({
		page,
		browser,
	}) => {
		await page.goto("/solar_system?lang=en")
		await skip(page).click({ timeout: 60_000 })
		await expect(hints(page)).toBeVisible()
		await handle(page)
		await cameraAtRest(page)
		// a few seconds on the overview without touching anything: the clock shows
		// now, so the address carries neither a time nor anything else of a view
		// eslint-disable-next-line playwright/no-wait-for-timeout -- shows that nothing happens: no time is written into the address
		await page.waitForTimeout(3000)
		const link = new URL(page.url())
		expect(link.searchParams.has("t")).toBe(false)
		expect(
			[...link.searchParams.keys()].filter(
				(key) => key !== "lang" && key !== "reading",
			),
		).toEqual([])

		// someone who never opened Orbitalia scans it: the opening, then the quick look's question
		const context = await browser.newContext(firstVisit)
		const newcomer = await context.newPage()
		await newcomer.goto(link.toString())
		await expect(skip(newcomer)).toBeVisible({ timeout: 60_000 })
		await expect(card(newcomer)).toBeVisible()
		await skip(newcomer).click()
		await expect(newcomer.getByTestId("quick-look-ask")).toBeVisible()
		await context.close()
	})

	test("closed during the second caption, it plays again next time (#69)", async ({
		page,
		context,
	}) => {
		await page.goto("/solar_system?lang=en")
		await handle(page)
		await onBeat(page, "earth")
		await next(page).click()
		await onBeat(page, "moon")
		expect(await seen(page)).toBeNull()
		await page.close()

		const again = await context.newPage()
		await again.goto("/solar_system?lang=en")
		await expect(skip(again)).toBeVisible({ timeout: 60_000 })
		await expect(card(again)).toBeVisible()
		expect(await seen(again)).toBeNull()
		await skip(again).click()
		await expect(hints(again)).toBeVisible()
		expect(await seen(again)).toBe("1")
	})

	test("a drag takes over: the opening ends and the planets grow back", async ({
		page,
	}) => {
		await page.goto("/solar_system")
		await handle(page)
		// somewhere in the pull-back
		await page.waitForFunction(
			() => (window.__orbitalia!.store.getState().sequence?.index ?? 0) >= 1,
			null,
			{ timeout: 60_000, polling: "raf" },
		)
		// the stop the opening was heading to when the drag took over: noted by the
		// store itself, since a loaded machine may move on to the next stop between
		// any reading taken here and the drag
		await page.evaluate(() => {
			const probe = window as unknown as { heading?: unknown }
			window.__orbitalia!.store.subscribe((now, previous) => {
				if (now.sequence !== null || previous.sequence !== null) {
					probe.heading = now.view
				}
			})
		})
		const box = (await page.locator("canvas").first().boundingBox())!
		const x = box.x + box.width * 0.3
		const y = box.y + box.height * 0.4
		await page.mouse.move(x, y)
		await page.mouse.down()
		await page.mouse.move(x + 120, y - 30, { steps: 6 })
		await page.mouse.up()
		await expect(card(page)).toHaveCount(0)
		await expect(hints(page)).toBeVisible()
		const after = await state(page)
		expect(after.sequence).toBeNull()
		expect(after.scale).toBe("everythingVisible")
		const before = (await page.evaluate(
			() => (window as unknown as { heading?: unknown }).heading,
		)) as typeof after.view
		// the stop it was heading to is still where the camera arrives: nothing flew away
		if (before.kind === "body") expect(after.view).toEqual(before)
		else expect(after.view.kind).not.toBe("body")
	})

	test("with reduced motion the shots are cuts, held just as long to read", async ({
		page,
	}) => {
		await page.emulateMedia({ reducedMotion: "reduce" })
		await page.goto("/solar_system")
		await handle(page)
		await expect(skip(page)).toBeVisible()
		const start = await state(page)
		expect(start.steps).toEqual([0, 0, 0, 0, 0])
		// the same reading time: no beat under 3.5 s, well over half a minute in all
		for (const hold of start.holds!) expect(hold).toBeGreaterThanOrEqual(3500)
		expect(start.holds!.reduce((ms, hold) => ms + hold, 0)).toBeGreaterThan(
			30_000,
		)
		// held on its caption, so a hold that runs out on a slow machine never
		// overtakes a click; Next steps on and the pause holds on the next beat
		await pause(page).click()
		await expect(paused(page)).toBeVisible()
		const beats = ["earth", "moon", "inner", "system", "scale"]
		let at = (await state(page)).sequence!.index
		const stepTo = async (beat: string) => {
			while (at < beats.indexOf(beat)) {
				await next(page).click()
				at += 1
				await onBeat(page, beats[at])
			}
		}
		await stepTo("inner")
		expect(
			(await page.evaluate(() => window.__orbitalia!.camera())).durationMs ?? 0,
		).toBe(0)
		await stepTo("scale")
		expect((await state(page)).preset).toBe("everythingVisible")
		await next(page).click()
		await expect(hints(page)).toBeVisible({ timeout: 60_000 })
		expect((await state(page)).preset).toBe("everythingVisible")
	})

	test("on a phone, in German at the simple level", async ({ browser }) => {
		const context = await browser.newContext({
			viewport: { width: 390, height: 844 },
			isMobile: true,
			hasTouch: true,
		})
		const page = await context.newPage()
		await recordOpening(page)
		await page.goto("/solar_system?lang=de&reading=simple")
		const button = skip(page)
		await expect(button).toBeVisible({ timeout: 60_000 })
		expect((await opening(page)).captions[0].text).toContain(
			"Das ist die Erde.",
		)
		await expect(button).toHaveText("Überspringen")
		await expect(next(page)).toHaveText("Weiter")
		// every control fits on the phone's screen
		for (const control of [button, next(page), pause(page)]) {
			const box = (await control.boundingBox())!
			expect(box.x).toBeGreaterThanOrEqual(0)
			expect(box.x + box.width).toBeLessThanOrEqual(390)
			expect(box.y + box.height).toBeLessThanOrEqual(844)
		}
		// a tap on the picture holds it, another carries on
		await page.touchscreen.tap(195, 300)
		await expect(paused(page)).toHaveText("Angehalten")
		await page.touchscreen.tap(195, 300)
		await expect(paused(page)).toHaveCount(0)
		await button.tap()
		await expect(hints(page)).toContainText(
			"Tippe auf einen Planeten, um ihn zu besuchen",
		)
		await expect(hints(page)).toContainText("Mit zwei Fingern zoomen")
		await context.close()
	})

	/** Opens the opening on a touch screen of this size, held on its first beat so a slow machine never races it. */
	const heldOpening = async (
		browser: Browser,
		viewport: { width: number; height: number },
	) => {
		const context = await browser.newContext({
			viewport,
			isMobile: true,
			hasTouch: true,
		})
		const page = await context.newPage()
		await page.goto("/solar_system?lang=en")
		await handle(page)
		await heldOnEarth(page)
		return { context, page }
	}

	for (const viewport of [
		{ width: 390, height: 844 },
		{ width: 360, height: 640 },
	])
		test(`on a phone held upright, ${viewport.width} x ${viewport.height}, what it is about stands in the middle of what can be seen`, async ({
			browser,
		}) => {
			const { context, page } = await heldOpening(browser, viewport)
			const earth = await inTheBand(page, "earth")
			// whole: in the width, and clear of the top row and the caption
			expect(earth.at.x - earth.at.discPx).toBeGreaterThanOrEqual(0)
			expect(earth.at.x + earth.at.discPx).toBeLessThanOrEqual(earth.width)
			expect(earth.at.y - earth.at.discPx).toBeGreaterThanOrEqual(
				earth.band.top,
			)
			expect(earth.at.y + earth.at.discPx).toBeLessThanOrEqual(
				earth.band.bottom,
			)

			// the caption grows with the longer words, and the band ends at it
			const last = await throughTheBeats(page)
			expect(last.bottom).toBeLessThan(earth.band.bottom)

			// the hand-over: the sheet is back, and the band is the sheet's
			await skip(page).tap()
			await expect(hints(page)).toBeVisible({ timeout: 60_000 })
			await expect
				.poll(() => bandFromChip(page), { timeout: 30_000 })
				.toBeLessThan(2)
			await context.close()
		})

	test("on a phone, holding the opening moves nothing: the caption, and with it the band, keep their height", async ({
		browser,
	}) => {
		const context = await browser.newContext({
			viewport: { width: 390, height: 844 },
			isMobile: true,
			hasTouch: true,
		})
		const page = await context.newPage()
		await page.goto("/solar_system?lang=en")
		await expect(pause(page)).toBeVisible({ timeout: 60_000 })
		const playing = (await card(page).boundingBox())!.height
		await pause(page).tap()
		await expect(paused(page)).toBeVisible()
		expect((await card(page).boundingBox())!.height).toBeCloseTo(playing, 0)
		await context.close()
	})

	test("on a phone on its side the caption keeps clear of Earth too", async ({
		browser,
	}) => {
		const { context, page } = await heldOpening(browser, {
			width: 844,
			height: 390,
		})
		const earth = await inTheBand(page, "earth")
		expect(earth.at.y - earth.at.discPx).toBeGreaterThanOrEqual(earth.band.top)
		expect(earth.at.y + earth.at.discPx).toBeLessThanOrEqual(earth.band.bottom)
		await throughTheBeats(page)
		await context.close()
	})

	test("an upright tablet frames the whole canvas, the caption clear of Earth", async ({
		browser,
	}) => {
		const { context, page } = await heldOpening(browser, {
			width: 820,
			height: 1180,
		})
		await cameraAtRest(page)
		const { at, caption } = await picture(page, "earth")
		expect(
			await page.evaluate(() => window.__orbitalia!.camera().pivotLift),
		).toBe(0)
		expect(at.x).toBeCloseTo(410, 0)
		expect(at.y).toBeCloseTo(590, 0)
		expect(at.y + at.discPx).toBeLessThan(caption.top)
		await context.close()
	})
})

test("on an upright phone, replayed from More it is framed the same, and Escape brings the sheet's band back", async ({
	browser,
}) => {
	const context = await browser.newContext({
		viewport: { width: 390, height: 844 },
		isMobile: true,
		hasTouch: true,
	})
	const page = await context.newPage()
	await page.goto("/solar_system?lang=en")
	await handle(page)
	await expect(page.getByTestId("intro")).toHaveCount(0)
	await page.getByTestId("more-menu").tap()
	await page.getByRole("button", { name: "Play the opening again" }).tap()
	await heldOnEarth(page)
	await inTheBand(page, "earth")
	await page.keyboard.press("Escape")
	await expect(card(page)).toHaveCount(0)
	await expect
		.poll(() => bandFromChip(page), { timeout: 30_000 })
		.toBeLessThan(2)
	await context.close()
})

test("a returning visitor replays it from the Help menu, and Escape ends it", async ({
	page,
}) => {
	await page.goto("/solar_system")
	await handle(page)
	await expect(page.getByTestId("intro")).toHaveCount(0)
	await page.getByTestId("intro-menu").click()
	await page.getByRole("menuitem", { name: "Play the opening again" }).click()
	await expect(card(page)).toBeVisible()
	// the replay starts over, close on Earth, in true scale
	const replay = await state(page)
	expect(replay.sequence?.index ?? 99).toBeLessThanOrEqual(2)
	expect(replay.scale).toBe("trueScale")
	await page.keyboard.press("Escape")
	await expect(card(page)).toHaveCount(0)
	const after = await state(page)
	expect(after.view).toEqual({ kind: "overview" })
	expect(after.preset).toBe("everythingVisible")
})
