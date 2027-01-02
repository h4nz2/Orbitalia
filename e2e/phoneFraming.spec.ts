/**
 * Phones: the planet in the part of the screen you can see (#61). On an
 * upright phone the camera centres and fits what it looks at in the band the
 * HUD leaves free between its top and bottom stacks, fits a ringed planet
 * across the width (rings that read clearly: Saturn's and Uranus's, not
 * Jupiter's and Neptune's faint ones, #62), and looks down more steeply on
 * the whole system; taps still land on what they aim at. A laptop's framing
 * is unchanged.
 */
import { mkdirSync } from "node:fs"
import path from "node:path"

import { expect, test, type Page } from "./support/test"

import { bandSettled, expandCard, openLayers } from "./support/hud"
import { cameraAtRest, labelsAtRest, nextFrames } from "./support/scene"
import { stubSpeech } from "./support/speech"

const screenshotDir = path.join("test-results", "phone-framing")
const shot = async (page: Page, name: string) => {
	mkdirSync(screenshotDir, { recursive: true })
	await page.screenshot({ path: path.join(screenshotDir, `${name}.png`) })
}

// software WebGL is slow; the hunt flies between five clues
test.describe.configure({ timeout: 180_000 })

/** The rings' outer edge in planet radii (data/rings, `ringRatioOf`). */
const SATURN_RINGS = 140220 / 58232
const URANUS_RINGS = 51500 / 25362

const PLANETS = [
	"mercury",
	"venus",
	"earth",
	"mars",
	"jupiter",
	"saturn",
	"uranus",
	"neptune",
]

const ready = async (page: Page, url: string) => {
	await page.goto(url)
	await page.waitForFunction(() => window.__orbitalia !== undefined, null, {
		timeout: 30_000,
	})
	await cameraAtRest(page)
}

/**
 * `ready`, with the world's card on an upright phone as it stays. Its small
 * photograph (#78) comes with the catalogue, a moment after the card: beside
 * it Saturn's sentence needs a line of its own, so the sheet grows and the
 * camera follows the smaller band.
 */
const readyWithCard = async (page: Page, url: string) => {
	await ready(page, url)
	await expect(page.getByTestId("card-photos")).toBeVisible()
	await bandSettled(page)
}

interface Placement {
	x: number
	y: number
	discPx: number
}

const screenOf = (page: Page, id: string): Promise<Placement | null> =>
	page.evaluate((id) => window.__orbitalia!.screenOf(id), id)

/**
 * An element's box on the scene's canvas: the coordinates `screenOf` and the
 * camera use, read together with the canvas's own box in one go. Every page
 * slides in from below as it opens (`FadeInOutUp`, 40 px over 2 s, far longer
 * on a busy machine), the canvas and the HUD together, so a box in page
 * coordinates (`boundingBox`) can be pixels off the scene for a while.
 */
const onCanvas = (page: Page, selector: string) =>
	page.evaluate((selector) => {
		const canvas = document.querySelector("canvas")!.getBoundingClientRect()
		const box = document.querySelector(selector)?.getBoundingClientRect()
		return box === undefined
			? null
			: {
					x: box.x - canvas.x,
					y: box.y - canvas.y,
					width: box.width,
					height: box.height,
				}
	}, selector)

/** The band the HUD leaves free (the phone's open row, dock/FreeArea.tsx), px on the canvas. */
const freeBand = async (page: Page) => {
	const box = await onCanvas(page, "[data-free-area]")
	expect(box, "the phone's HUD leaves a band free").not.toBeNull()
	expect(box!.height, "the phone's HUD leaves a band free").toBeGreaterThan(0)
	return { top: box!.y, bottom: box!.y + box!.height }
}

/** The top of the body card, px on the canvas. */
const cardTop = async (page: Page) =>
	(await onCanvas(page, '[data-testid="body-card"]'))!.y

test.describe("on an upright phone", () => {
	test.use({
		viewport: { width: 390, height: 844 },
		hasTouch: true,
		isMobile: true,
	})

	test("Earth with its card unfolded is whole above the card, and the pivot in the band", async ({
		page,
	}) => {
		await readyWithCard(page, "/solar_system?focus=earth&lang=en")
		const unfolding = await freeBand(page)
		await expandCard(page)
		await expect(page.getByTestId("card-toggle")).toHaveAttribute(
			"aria-expanded",
			"true",
		)
		// the sheet writes the band once it has come to rest (#60), and the camera glides after that
		await expect
			.poll(async () => (await freeBand(page)).bottom)
			.toBeLessThan(unfolding.bottom - 20)
		await cameraAtRest(page, 10)
		const band = await freeBand(page)
		const earth = (await screenOf(page, "earth"))!
		expect(earth).not.toBeNull()
		expect(earth.y - earth.discPx).toBeGreaterThanOrEqual(band.top - 1)
		expect(earth.y + earth.discPx).toBeLessThanOrEqual(band.bottom + 1)
		expect(earth.y + earth.discPx).toBeLessThan(await cardTop(page))
		// drawn in the middle of the band (the free area is kept to whole pixels)
		expect(Math.abs(earth.y - (band.top + band.bottom) / 2)).toBeLessThan(1.5)
		await shot(page, "earth-unfolded")

		// folded again: Earth grows back into the larger band, still whole. The
		// sheet writes the band once it has come to rest (#60), which a busy
		// machine may take longer than the camera's ten frames at rest
		await page.getByTestId("card-toggle").tap()
		await expect
			.poll(async () => (await freeBand(page)).bottom)
			.toBeGreaterThan(band.bottom + 20)
		await cameraAtRest(page, 10)
		const folded = await freeBand(page)
		const back = (await screenOf(page, "earth"))!
		expect(back.discPx).toBeGreaterThan(earth.discPx)
		expect(back.y - back.discPx).toBeGreaterThanOrEqual(folded.top - 1)
		expect(back.y + back.discPx).toBeLessThanOrEqual(folded.bottom + 1)
		// the link keeps its camera: nothing in it changed with the card
		expect(new URL(page.url()).searchParams.get("cam")).toBeNull()
	})

	test("Saturn and its rings fit the width, above the card", async ({
		page,
	}) => {
		await readyWithCard(page, "/solar_system?focus=saturn&lang=en")
		const saturn = (await screenOf(page, "saturn"))!
		const rings = SATURN_RINGS * saturn.discPx
		expect(saturn.x - rings).toBeGreaterThanOrEqual(0)
		expect(saturn.x + rings).toBeLessThanOrEqual(390)
		// rings across nine tenths of the width, not shrunk further
		expect(2 * rings).toBeGreaterThan(0.85 * 390)
		const band = await freeBand(page)
		expect(saturn.y + saturn.discPx).toBeLessThan(await cardTop(page))
		expect(Math.abs(saturn.y - (band.top + band.bottom) / 2)).toBeLessThan(1.5)
		await shot(page, "saturn")
	})

	test("Jupiter and Neptune are as big as a planet without rings: their faint rings may run off; Uranus's fit", async ({
		page,
	}) => {
		// a planet without rings: the size every planet is framed at, unless its rings must fit
		await readyWithCard(page, "/solar_system?focus=earth&lang=en")
		const earth = (await screenOf(page, "earth"))!
		for (const id of ["jupiter", "neptune"]) {
			await readyWithCard(page, `/solar_system?focus=${id}&lang=en`)
			const planet = (await screenOf(page, id))!
			expect(planet.discPx / earth.discPx, id).toBeGreaterThan(0.97)
			expect(planet.discPx / earth.discPx, id).toBeLessThan(1.03)
			// most of the width, whole, above the card
			expect(2 * planet.discPx, id).toBeGreaterThan(0.75 * 390)
			expect(planet.x - planet.discPx, id).toBeGreaterThanOrEqual(0)
			expect(planet.x + planet.discPx, id).toBeLessThanOrEqual(390)
			expect(planet.y + planet.discPx, id).toBeLessThan(await cardTop(page))
			await shot(page, id)
		}
		// Uranus's narrow rings are a teaching point: they still fit across
		await readyWithCard(page, "/solar_system?focus=uranus&lang=en")
		const uranus = (await screenOf(page, "uranus"))!
		const rings = URANUS_RINGS * uranus.discPx
		expect(uranus.x - rings).toBeGreaterThanOrEqual(0)
		expect(uranus.x + rings).toBeLessThanOrEqual(390)
		expect(2 * rings).toBeGreaterThan(0.85 * 390)
		expect(uranus.discPx).toBeLessThan(earth.discPx)
	})

	test("a link to Saturn made on a laptop, its camera included, opens whole on the phone", async ({
		browser,
		page,
	}) => {
		// the teacher's laptop: Saturn, turned to a view of its own
		const laptop = await browser.newContext({
			viewport: { width: 1366, height: 768 },
		})
		const teacher = await laptop.newPage()
		await ready(teacher, "/solar_system?focus=saturn&lang=en")
		const before = (await screenOf(teacher, "saturn"))!
		await teacher.evaluate(() =>
			window
				.__orbitalia!.store.getState()
				.goTo(
					{ kind: "body", id: "saturn" },
					{ shot: { azimuthDeg: 35, elevationDeg: 20 } },
				),
		)
		await cameraAtRest(teacher)
		await expect
			.poll(() => new URL(teacher.url()).searchParams.get("cam"))
			.toBe("35_20_1")
		const link = new URL(teacher.url())
		// a laptop frames Saturn as it always did (6 drawn radii)
		expect((await screenOf(teacher, "saturn"))!.discPx).toBeCloseTo(
			before.discPx,
			0,
		)
		await laptop.close()

		// a student's phone
		await readyWithCard(page, `${link.pathname}${link.search}`)
		expect(new URL(page.url()).searchParams.get("cam")).toBe("35_20_1")
		const saturn = (await screenOf(page, "saturn"))!
		const rings = SATURN_RINGS * saturn.discPx
		expect(saturn.x - rings).toBeGreaterThanOrEqual(0)
		expect(saturn.x + rings).toBeLessThanOrEqual(390)
		expect(saturn.y + saturn.discPx).toBeLessThan(await cardTop(page))
		const camera = await page.evaluate(() => window.__orbitalia!.camera())
		expect(camera.azimuthDeg).toBeCloseTo(35, 3)
		expect(camera.elevationDeg).toBeCloseTo(20, 3)
		await shot(page, "laptop-link-saturn")
	})

	test("the whole system uses the height: the orbits over a third of it, every planet in the band", async ({
		page,
	}) => {
		test.slow()
		for (const scale of ["everythingVisible", "poster", "trueScale"]) {
			await ready(page, `/solar_system?scale=${scale}&paused=true&lang=en`)
			const camera = await page.evaluate(() => window.__orbitalia!.camera())
			// looked at from the steeper home shot, which the link leaves out
			expect(camera.elevationDeg, scale).toBeCloseTo(65, 3)
			expect(new URL(page.url()).searchParams.get("cam"), scale).toBeNull()
			const band = await freeBand(page)
			for (const id of PLANETS) {
				const at = await screenOf(page, id)
				expect(at, `${scale}: ${id} on screen`).not.toBeNull()
				expect(at!.x, `${scale}: ${id}`).toBeGreaterThanOrEqual(0)
				expect(at!.x, `${scale}: ${id}`).toBeLessThanOrEqual(390)
				expect(at!.y, `${scale}: ${id}`).toBeGreaterThanOrEqual(band.top)
				expect(at!.y, `${scale}: ${id}`).toBeLessThanOrEqual(band.bottom)
			}
			if (scale === "everythingVisible") await shot(page, "overview")
			// Neptune round its orbit (the outermost): its path spans the height
			const ys = await page.evaluate(async () => {
				const handle = window.__orbitalia!
				const state = handle.store.getState()
				const start = state.simTimeJD
				const frame = () =>
					new Promise((resolve) => {
						requestAnimationFrame(() => requestAnimationFrame(resolve))
					})
				const out: number[] = []
				for (let k = 0; k < 12; k++) {
					state.setSimTime(start + (k * 60190) / 12)
					await frame()
					out.push(handle.screenOf("neptune")?.y ?? Number.NaN)
				}
				state.setSimTime(start)
				return out
			})
			const span = Math.max(...ys) - Math.min(...ys)
			expect(
				span,
				`${scale}: Neptune's orbit across the height`,
			).toBeGreaterThan(844 / 3)
		}
	})

	test("taps on bodies and names land with the scene drawn off-centre", async ({
		page,
	}) => {
		await ready(page, "/solar_system?lang=en&paused=true")
		expect(
			await page.evaluate(() => window.__orbitalia!.camera().pivotLift),
		).toBeGreaterThan(0)
		const jupiter = (await screenOf(page, "jupiter"))!
		// screenOf is on the canvas: the tap goes where the canvas is on the page
		const canvas = (await page.locator("canvas").first().boundingBox())!
		await page.touchscreen.tap(canvas.x + jupiter.x, canvas.y + jupiter.y)
		await expect
			.poll(() =>
				page.evaluate(() => window.__orbitalia!.store.getState().selectedId),
			)
			.toBe("jupiter")
		await cameraAtRest(page)
		// the way out, then a tap on a name
		await page.getByRole("button", { name: "Back to overview" }).tap()
		await cameraAtRest(page)
		await labelsAtRest(page)
		const label = page.locator('[data-label-layer] [data-body="saturn"]')
		await expect(label).toHaveAttribute("data-visible", "true")
		const box = (await label.boundingBox())!
		await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
		await expect
			.poll(() =>
				page.evaluate(() => window.__orbitalia!.store.getState().view),
			)
			.toEqual({ kind: "body", id: "saturn" })
	})

	test("the centre marker sits on the pivot, in the middle of the band", async ({
		page,
	}) => {
		await ready(page, "/solar_system?focus=mars&at=0_40_0&lang=en")
		// a panel from the bottom raises the band, and the pivot with it (in a
		// free view the top stack, with the badge, about balances the bottom one)
		await openLayers(page)
		await cameraAtRest(page, 10)
		await expect(page.getByTestId("centre-marker")).toHaveAttribute(
			"data-visible",
			"true",
		)
		// the marker, the canvas and the camera's lift, read in the same frame
		const centre = () =>
			page.evaluate(() => {
				const canvas = document.querySelector("canvas")!.getBoundingClientRect()
				const marker = document
					.querySelector('[data-testid="centre-marker"]')!
					.getBoundingClientRect()
				const lift = window.__orbitalia!.camera().pivotLift
				return {
					lifted: lift > 0.05,
					onPivot:
						Math.abs(
							marker.y +
								marker.height / 2 -
								canvas.y -
								canvas.height * (0.5 - lift),
						) < 1.5,
					centred:
						Math.abs(
							marker.x + marker.width / 2 - canvas.x - canvas.width / 2,
						) < 1.5,
				}
			})
		await expect
			.poll(centre)
			.toEqual({ lifted: true, onPivot: true, centred: true })
	})

	test("a sheet with no box counts as no sheet: the band runs to the screen's foot, and back", async ({
		page,
	}) => {
		await ready(page, "/solar_system?lang=en")
		const withSheet = await freeBand(page)
		await page.evaluate(() => {
			document.querySelector<HTMLElement>(
				"[data-testid=sheet]",
			)!.style.display = "none"
		})
		await expect
			.poll(async () => (await freeBand(page)).bottom, { timeout: 30_000 })
			.toBeGreaterThan(843)
		expect((await freeBand(page)).top).toBeCloseTo(withSheet.top, 0)
		await cameraAtRest(page)
		const lift = await page.evaluate(
			() => window.__orbitalia!.camera().pivotLift,
		)
		expect(lift).toBeCloseTo(-withSheet.top / 2 / 844, 3)

		await page.evaluate(() => {
			document.querySelector<HTMLElement>(
				"[data-testid=sheet]",
			)!.style.display = ""
		})
		await expect
			.poll(async () => (await freeBand(page)).bottom, { timeout: 30_000 })
			.toBeCloseTo(withSheet.bottom, 0)
	})

	test("Look and find: every world a clue asks for is in sight while the clue is up", async ({
		page,
	}) => {
		test.slow()
		await stubSpeech(page)
		await ready(page, "/solar_system?hunt=lookAndFind&lang=en&reading=simple")
		const panel = page.locator("#hunt-panel")
		for (const answer of ["earth", "mars", "jupiter", "saturn", "moon"]) {
			await expect(page.getByTestId("hunt-clue")).toBeVisible()
			await cameraAtRest(page, 10)
			await nextFrames(page)
			const at = (await screenOf(page, answer))!
			expect(at, `${answer} on screen`).not.toBeNull()
			const clue = (await onCanvas(page, "#hunt-panel"))!
			expect(at.y, `${answer} above the clue`).toBeLessThan(clue.y)
			const hit = await page.evaluate(
				([x, y]) => {
					const canvas = document
						.querySelector("canvas")!
						.getBoundingClientRect()
					return document.elementFromPoint(canvas.x + x, canvas.y + y)?.tagName
				},
				[at.x, at.y],
			)
			expect(hit, `${answer} is not under a panel`).toBe("CANVAS")
			if (answer === "earth") await shot(page, "hunt-clue")
			// found (through the store: in the overview a spacecraft's marker beside
			// Earth may take a finger's tap, which is not what this test is about)
			await page.evaluate(
				(id) => window.__orbitalia!.store.getState().setFocus(id),
				answer,
			)
			await expect(page.getByTestId("hunt-found")).toBeVisible()
			if (answer !== "moon") {
				await panel.getByRole("button", { name: "Next clue" }).tap()
				await expect(page.getByTestId("hunt-found")).toHaveCount(0)
			}
		}
	})
})

test.describe("on a small phone", () => {
	test.use({
		viewport: { width: 360, height: 640 },
		hasTouch: true,
		isMobile: true,
	})

	test("Saturn's rings fit the width and the system fits the band", async ({
		page,
	}) => {
		await readyWithCard(page, "/solar_system?focus=saturn&lang=en")
		const saturn = (await screenOf(page, "saturn"))!
		const rings = SATURN_RINGS * saturn.discPx
		expect(saturn.x - rings).toBeGreaterThanOrEqual(0)
		expect(saturn.x + rings).toBeLessThanOrEqual(360)
		expect(saturn.y + saturn.discPx).toBeLessThan(await cardTop(page))

		await page.getByRole("button", { name: "Back to overview" }).tap()
		await cameraAtRest(page)
		const band = await freeBand(page)
		for (const id of PLANETS) {
			const at = (await screenOf(page, id))!
			expect(at, id).not.toBeNull()
			expect(at.y, id).toBeGreaterThanOrEqual(band.top)
			expect(at.y, id).toBeLessThanOrEqual(band.bottom)
		}
	})
})

test("a laptop keeps its framing: centred, the home shot at 45 degrees", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1366, height: 768 })
	await ready(page, "/solar_system?lang=en")
	const camera = await page.evaluate(() => window.__orbitalia!.camera())
	expect(camera.elevationDeg).toBeCloseTo(45, 6)
	expect(camera.pivotLift).toBe(0)
	await expect(page.locator("[data-free-area]")).toBeHidden()
	const sun = (await screenOf(page, "sun"))!
	expect(sun.x).toBeCloseTo(683, 0)
	expect(sun.y).toBeCloseTo(384, 0)
})
