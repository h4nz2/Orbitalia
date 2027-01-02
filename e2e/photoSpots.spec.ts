import type { Locator, Page } from "@playwright/test"

import { expect, test } from "./support/test"

import { openLayers } from "./support/hud"
import {
	blockPhotoHosts,
	photoCatalogue,
	watchPhotoRequests,
} from "./support/photos"
import { cameraAtRest, labelsAtRest } from "./support/scene"

// The photographs on the worlds (#79): markers where the pictures were taken,
// once the focused world is close, and the photograph beside its place. The
// date is pinned and the clock stands still, so Mars is always turned the same.

// software WebGL is slow
test.describe.configure({ timeout: 180_000 })

const MARS = "focus=mars&t=2461337.5&paused=true"
/** Close, Gale Crater left and Olympus Mons right of the middle. */
const CLOSE = `${MARS}&cam=35_15_0.6`

const placeOf = (id: string) =>
	photoCatalogue.places.find((place) => place.id === id)!
const photosAt = (id: string) =>
	photoCatalogue.photos.filter((photo) => photo.place === id)

const spot = (page: Page, id: string) =>
	page.locator(`[data-photo-spot="${id}"]`)
const marker = (page: Page, id: string) => spot(page, id).getByRole("button")
const shownSpots = (page: Page) =>
	page.locator('[data-photo-spot][data-visible="true"]')
const panel = (page: Page) => page.locator("[data-dock-panel=photo]")
/** A laptop's panel stands beside its marker: until it has been placed it is there, but transparent. */
const beside = (page: Page) =>
	expect(page.locator("[data-photo-panel]")).toHaveAttribute(
		"data-placed",
		"true",
	)
const card = (page: Page) => page.getByTestId("body-card")
const craftCard = (page: Page) => page.locator("section[data-craft]")
/** The card's open photographs (#78), and the one on show. */
const cardPhotos = (page: Page) => page.getByTestId("card-photographs")
const onCard = (page: Page) => cardPhotos(page).locator("[data-photo]")
const showWhere = (page: Page) =>
	cardPhotos(page).getByRole("button", { name: "Show where" })
/** How squarely a place faces the viewer: 1 in the middle of the disc. */
const facing = (page: Page, id: string) => {
	const { subject, lat, lonEast } = placeOf(id)
	return page.evaluate(
		([subject, lat, lonEast]) =>
			window.__orbitalia!.placeScreenOf(subject, lat, lonEast)?.facing ?? -1,
		[subject, lat, lonEast] as const,
	)
}
/** Where the camera came to rest, as `cam` in a link has it. */
const camera = (page: Page) =>
	page.evaluate(() => window.__orbitalia!.store.getState().shot)
const shot = (azimuthDeg: number, elevationDeg: number, distance: number) => ({
	azimuthDeg,
	elevationDeg,
	distance,
})
const focusOf = (page: Page) =>
	page.evaluate(() => window.__orbitalia!.store.getState().focusId)

async function open(page: Page, search: string) {
	await page.goto(`/solar_system?${search}`)
	await page.waitForFunction(() => window.__orbitalia !== undefined, null, {
		timeout: 60_000,
	})
	await settled(page)
}

/** The camera stands still, and so do the markers. */
async function settled(page: Page) {
	await cameraAtRest(page)
	await labelsAtRest(page)
}

/** How far the foot of a marker's stem is from its place on the globe, px. */
async function offItsPlace(page: Page, id: string): Promise<number> {
	const { subject, lat, lonEast } = placeOf(id)
	// both in one go: no frame is drawn between the two
	return page.evaluate(
		([id, subject, lat, lonEast]) => {
			const at = window.__orbitalia!.placeScreenOf(subject, lat, lonEast)!
			// on the canvas, as the place is: the page slides in as it opens, both with it
			const canvas = document.querySelector("canvas")!.getBoundingClientRect()
			const box = document
				.querySelector(`[data-photo-spot="${id}"]`)!
				.getBoundingClientRect()
			return Math.hypot(
				box.x + box.width / 2 - canvas.x - at.x,
				box.bottom - canvas.y - at.y,
			)
		},
		[id, subject, lat, lonEast] as const,
	)
}

/** Whole pixels: the layout rounds, and half the box's width is half a pixel more. */
const ON_ITS_PLACE_PX = 1.5

const apart = async (a: Locator, b: Locator): Promise<boolean> => {
	const [p, q] = [(await a.boundingBox())!, (await b.boundingBox())!]
	return (
		p.x + p.width <= q.x ||
		q.x + q.width <= p.x ||
		p.y + p.height <= q.y ||
		q.y + q.height <= p.y
	)
}

/** Everything of the interface that is on screen all the time. */
const INTERFACE = [
	"[data-testid=where]",
	"[data-testid=corner]",
	"[data-testid=time-bar]",
	"[data-testid=entry-bar]",
	"[data-info]",
]

test.describe("on a laptop", () => {
	test.use({ viewport: { width: 1366, height: 768 } })

	test("the markers stand on their places, and stay on them as Mars is turned by hand", async ({
		page,
	}) => {
		await open(page, CLOSE)
		const ids = ["gale-crater", "utopia-planitia", "olympus-mons"]
		for (const id of ids) {
			await expect(spot(page, id)).toHaveAttribute("data-visible", "true")
			expect(await offItsPlace(page, id), id).toBeLessThan(ON_ITS_PLACE_PX)
		}
		await expect(marker(page, "gale-crater")).toHaveAccessibleName(
			`Gale Crater, ${photosAt("gale-crater").length} photographs`,
		)
		await expect(spot(page, "gale-crater")).toContainText(
			`Gale Crater · ${photosAt("gale-crater").length}`,
		)
		await expect(spot(page, "olympus-mons")).toHaveText("Olympus Mons")

		// a drag that starts on a marker turns Mars like any other (80 px: 37 degrees), and opens nothing
		const azimuth = () =>
			page.evaluate(() => window.__orbitalia!.camera().azimuthDeg)
		const before = await azimuth()
		const from = (await marker(page, "utopia-planitia").boundingBox())!
		const [x, y] = [from.x + from.width / 2, from.y + from.height - 20]
		await page.mouse.move(x, y)
		await page.mouse.down()
		await page.mouse.move(x + 40, y + 10, { steps: 4 })
		await page.mouse.move(x + 80, y + 10, { steps: 4 })
		await page.mouse.up()
		await settled(page)
		expect(before - (await azimuth())).toBeGreaterThan(30)
		await expect(panel(page)).toHaveCount(0)
		for (const id of ids)
			if ((await spot(page, id).getAttribute("data-visible")) === "true")
				expect(await offItsPlace(page, id), id).toBeLessThan(ON_ITS_PLACE_PX)

		// so does the wheel over one
		const distance = () =>
			page.evaluate(() => window.__orbitalia!.camera().distance)
		const near = await distance()
		await marker(page, "utopia-planitia").hover()
		await page.mouse.wheel(0, -200)
		await expect.poll(distance).toBeLessThan(near * 0.99)
	})

	test("they come only from close, and go with the distance, a fast clock and the switch; no thumbnail is asked for before", async ({
		page,
	}) => {
		const asked = watchPhotoRequests(page)
		const thumbs = new Set(
			photoCatalogue.photos
				.filter((photo) => photo.place !== undefined)
				.map((photo) => photo.source.sizes.thumb.url),
		)
		const askedThumbs = () => asked.filter((url) => thumbs.has(url))
		// the framing Mars opens with
		await open(page, MARS)
		await expect(spot(page, "gale-crater")).toBeAttached()
		await expect(shownSpots(page)).toHaveCount(0)
		expect(askedThumbs()).toEqual([])

		const zoom = (distance: number) =>
			page.evaluate((distance) => {
				window.__orbitalia!.store.getState().focus("mars", {
					shot: { azimuthDeg: 35, elevationDeg: 15, distance },
					durationMs: 0,
				})
			}, distance)
		await zoom(0.6)
		await expect(spot(page, "gale-crater")).toHaveAttribute(
			"data-visible",
			"true",
		)
		await expect.poll(() => askedThumbs().length).toBeGreaterThan(0)
		await zoom(1)
		await expect(shownSpots(page)).toHaveCount(0)
		await zoom(0.6)
		await expect(shownSpots(page)).not.toHaveCount(0)

		// a day a second spins Mars round once a second
		await page.evaluate(() => {
			const store = window.__orbitalia!.store.getState()
			store.setTimeWarp(86_400)
			store.setPaused(false)
		})
		await expect(shownSpots(page)).toHaveCount(0)
		await page.evaluate(() => {
			const store = window.__orbitalia!.store.getState()
			store.setPaused(true)
			store.setSimTime(2461337.5)
		})
		await expect(spot(page, "gale-crater")).toHaveAttribute(
			"data-visible",
			"true",
		)

		const layers = await openLayers(page)
		const toggle = layers.getByRole("switch", { name: "Photographs" })
		await expect(toggle).toBeChecked()
		await toggle.press("Space")
		await expect(page.locator("[data-photo-spot]")).toHaveCount(0)
		await expect(page).toHaveURL(/photoSpots=false/)
		await toggle.press("Space")
		await expect(spot(page, "gale-crater")).toHaveAttribute(
			"data-visible",
			"true",
		)
		await expect(page).not.toHaveURL(/photoSpots/)
	})

	test("a link keeps them switched off, and the names' switch leaves them on", async ({
		page,
	}) => {
		await open(page, `${CLOSE}&labels=false`)
		await expect(spot(page, "gale-crater")).toHaveAttribute(
			"data-visible",
			"true",
		)
		await expect(
			page.locator('[data-body="mars"][data-visible="true"]'),
		).toHaveCount(0)
		await open(page, `${CLOSE}&photoSpots=false`)
		await expect(page.locator("[data-photo-spot]")).toHaveCount(0)
	})

	test("a click opens the photograph beside its place, clear of every panel; the arrows step, × and Escape close", async ({
		page,
	}) => {
		await open(page, CLOSE)
		await marker(page, "gale-crater").click()
		await beside(page)
		// the keyboard is in the panel, as in any other
		await expect(
			panel(page).getByRole("heading", { name: "Gale Crater", exact: true }),
		).toBeFocused()
		// Mars stays: no marker, no world focused or let go of
		expect(await focusOf(page)).toBe("mars")
		await expect(panel(page)).toContainText("Gale Crater")
		await expect(panel(page).locator("[data-photo-coordinates]")).toHaveText(
			"4.6° S, 137.4° E",
		)
		const count = photosAt("gale-crater").length
		const position = panel(page).locator("[data-photo-position]")
		await expect(position).toHaveText(`1 / ${count}`)

		// beside the marker, on the side away from the middle of the disc
		const box = (await panel(page).boundingBox())!
		const at = (await spot(page, "gale-crater").boundingBox())!
		expect(box.width).toBe(320)
		expect(box.x + box.width).toBeLessThanOrEqual(at.x)
		expect(at.x - (box.x + box.width)).toBeLessThan(20)
		const frame = panel(page).locator("[data-photo-frame]")
		expect(await frame.boundingBox()).toMatchObject({ width: 302 })
		for (const other of INTERFACE)
			expect(await apart(panel(page), page.locator(other)), other).toBe(true)
		for (const other of await shownSpots(page).all())
			expect(await apart(panel(page), other)).toBe(true)

		// round and round
		const shown = panel(page).locator("[data-photo]")
		const first = await shown.getAttribute("data-photo")
		await page.getByRole("button", { name: "Next photograph" }).click()
		await expect(position).toHaveText(`2 / ${count}`)
		await expect(shown).not.toHaveAttribute("data-photo", first!)
		await page.getByRole("button", { name: "Previous photograph" }).click()
		await page.getByRole("button", { name: "Previous photograph" }).click()
		await expect(position).toHaveText(`${count} / ${count}`)

		// another marker replaces it, on its own side
		await marker(page, "olympus-mons").click()
		await expect(panel(page)).toHaveCount(1)
		await expect(panel(page)).toContainText("Olympus Mons from above")
		await expect(position).toHaveCount(0)
		await expect
			.poll(async () => (await panel(page).boundingBox())!.x)
			.toBeGreaterThan((await spot(page, "olympus-mons").boundingBox())!.x)

		await panel(page).getByRole("button", { name: /close/i }).click()
		await expect(panel(page)).toHaveCount(0)
		await expect(marker(page, "olympus-mons")).toBeFocused()

		// with the keyboard: Enter opens it, Escape closes it and stays at Mars
		await page.keyboard.press("Enter")
		await beside(page)
		await page.keyboard.press("Escape")
		await expect(panel(page)).toHaveCount(0)
		expect(await focusOf(page)).toBe("mars")
		// and only then is it the way out
		await page.keyboard.press("Escape")
		await expect.poll(() => focusOf(page)).toBe("sun")
	})

	test("a dock panel in its way closes, and it closes with its marker", async ({
		page,
	}) => {
		await open(page, CLOSE)
		await openLayers(page)
		// the far side of the disc from the dock: both stay
		await marker(page, "gale-crater").click()
		await beside(page)
		await expect(page.locator("[data-dock-panel=layers]")).toBeVisible()
		expect(
			await apart(panel(page), page.locator("[data-dock-panel=layers]")),
		).toBe(true)
		await page.keyboard.press("Escape")
		// beside the dock: Layers makes way
		await marker(page, "olympus-mons").click()
		await beside(page)
		await expect(page.locator("[data-dock-panel=layers]")).toHaveCount(0)
		for (const other of INTERFACE)
			expect(await apart(panel(page), page.locator(other)), other).toBe(true)
		// back out to where no markers are
		await page.evaluate(() =>
			window
				.__orbitalia!.store.getState()
				.focus("mars", { shot: { distance: 1.5 }, durationMs: 0 }),
		)
		await expect(panel(page)).toHaveCount(0)
		expect(await focusOf(page)).toBe("mars")
	})

	test("with the names off too, the switch closes the open photograph", async ({
		page,
	}) => {
		await open(page, `${CLOSE}&labels=false`)
		await marker(page, "gale-crater").click()
		await beside(page)
		const layers = await openLayers(page)
		await layers.getByRole("switch", { name: "Photographs" }).press("Space")
		await expect(page.locator("[data-photo-spot]")).toHaveCount(0)
		await expect(panel(page)).toHaveCount(0)
	})

	test("Show where on the card turns Mars to the place and opens the photograph there, the layer switched on again", async ({
		page,
	}) => {
		// Olympus Mons's side: Gale Crater is far from the middle
		await open(
			page,
			`${MARS}&cam=84_0_1&photoSpots=false&photo=mars-curiosity-selfie`,
		)
		await expect(onCard(page)).toHaveAttribute(
			"data-photo",
			"mars-curiosity-selfie",
		)
		// with the layer off the link leaves the camera where it put it
		await settled(page)
		expect(await facing(page, "gale-crater")).toBeLessThan(0.3)
		await expect(panel(page)).toHaveCount(0)

		await showWhere(page).click()
		await beside(page)
		await settled(page)
		expect(await facing(page, "gale-crater")).toBeGreaterThan(0.99)
		await expect(panel(page)).toContainText("Gale Crater")
		await expect(panel(page).locator("[data-photo]")).toHaveAttribute(
			"data-photo",
			"mars-curiosity-selfie",
		)
		await expect(page).not.toHaveURL(/photoSpots/)
		// clear of the card, which stays open beside it
		await expect(cardPhotos(page)).toBeVisible()
		for (const other of INTERFACE)
			expect(await apart(panel(page), page.locator(other)), other).toBe(true)
		// closing it gives the keyboard back to the button
		await page.keyboard.press("Escape")
		await expect(panel(page)).toHaveCount(0)
		await expect(showWhere(page)).toBeFocused()
		expect(await focusOf(page)).toBe("mars")
	})

	test("there is no Show where for a photograph of no place, nor on a world without markers", async ({
		page,
	}) => {
		const onEros = photosAt("near-landing-site")[0]
		for (const [world, id] of [
			["mars", "mars-hubble"],
			["eros", onEros.id],
		] as const) {
			await open(page, `focus=${world}&t=2461337.5&paused=true&photo=${id}`)
			await expect(onCard(page)).toHaveAttribute("data-photo", id)
			await expect(showWhere(page)).toHaveCount(0)
		}
	})

	test("a link to a placed photograph without a camera opens the card on it, turns the world and opens its marker; the address then holds the view", async ({
		page,
	}) => {
		await open(page, `${MARS}&photo=mars-curiosity-selfie`)
		await expect(onCard(page)).toHaveAttribute(
			"data-photo",
			"mars-curiosity-selfie",
		)
		await beside(page)
		await settled(page)
		await expect(panel(page).locator("[data-photo]")).toHaveAttribute(
			"data-photo",
			"mars-curiosity-selfie",
		)
		expect(await facing(page, "gale-crater")).toBeGreaterThan(0.99)
		for (const other of INTERFACE)
			expect(await apart(panel(page), page.locator(other)), other).toBe(true)
		await expect(page).toHaveURL(/photo=mars-curiosity-selfie/)

		// reloaded, it is the same view, the photograph open at its place
		await expect(page).toHaveURL(/cam=/)
		const before = await camera(page)
		await page.reload()
		await page.waitForFunction(() => window.__orbitalia !== undefined)
		await beside(page)
		await settled(page)
		expect(await camera(page)).toEqual(before)
	})

	test("a link with a camera keeps it and the clock, and opens the marker only where the place is in sight", async ({
		page,
	}) => {
		const clock = () =>
			page.evaluate(() => {
				const { paused, timeWarp } = window.__orbitalia!.store.getState()
				return { paused, timeWarp }
			})
		// the Moon from afar with a fast clock, its card open on Apollo 11
		await open(
			page,
			"focus=moon&t=2461337.5&warp=1000000&cam=10_15_3&photo=moon-apollo11-astronaut",
		)
		await expect(onCard(page)).toHaveAttribute(
			"data-photo",
			"moon-apollo11-astronaut",
		)
		expect(await camera(page)).toEqual(shot(10, 15, 3))
		expect(await clock()).toEqual({ paused: false, timeWarp: 1_000_000 })
		await expect(panel(page)).toHaveCount(0)

		// Mars close, Gale Crater on the far side: the viewer stays where the link put them
		const selfie = "photo=mars-curiosity-selfie"
		await open(page, `${MARS}&cam=173_5_0.6&${selfie}`)
		await expect(onCard(page)).toHaveAttribute(
			"data-photo",
			"mars-curiosity-selfie",
		)
		await settled(page)
		expect(await facing(page, "gale-crater")).toBeLessThan(0)
		expect(await camera(page)).toEqual(shot(173, 5, 0.6))
		await expect(panel(page)).toHaveCount(0)

		// and with the crater in sight, off the middle: its photograph opens there
		await open(page, `${CLOSE}&${selfie}`)
		await beside(page)
		await settled(page)
		expect(await camera(page)).toEqual(shot(35, 15, 0.6))
		expect(await facing(page, "gale-crater")).toBeLessThan(0.95)
		await expect(panel(page).locator("[data-photo]")).toHaveAttribute(
			"data-photo",
			"mars-curiosity-selfie",
		)
		await expect(cardPhotos(page)).toBeVisible()
	})

	test("the spacecraft's name in a marker's photograph leads to the spacecraft, and Back to the moon", async ({
		page,
	}) => {
		await open(page, "focus=io&t=2461337.5&paused=true&photo=io-loki-plume")
		await beside(page)
		await settled(page)
		await panel(page).getByRole("button", { name: "Voyager 1" }).click()
		await expect(craftCard(page)).toHaveAttribute("data-craft", "voyager1")
		// it is far from Io: the photograph goes with its world
		await expect(panel(page)).toHaveCount(0)
		await settled(page)
		await page.getByTestId("back-button").click()
		await expect.poll(() => focusOf(page)).toBe("io")
		await expect(craftCard(page)).toHaveCount(0)
	})

	test("Show where on a spacecraft's card flies to the world and opens the photograph at its place", async ({
		page,
	}) => {
		await open(
			page,
			"focus=saturn&t=2461337.5&paused=true&craft=cassini&photo=mimas-herschel",
		)
		await expect(craftCard(page)).toHaveAttribute("data-craft", "cassini")
		await expect(onCard(page)).toHaveAttribute("data-photo", "mimas-herschel")
		// the link itself stays at Saturn
		expect(await focusOf(page)).toBe("saturn")
		await showWhere(page).click()
		await beside(page)
		await settled(page)
		expect(await focusOf(page)).toBe("mimas")
		expect(await facing(page, "herschel-crater")).toBeGreaterThan(0.99)
		await expect(panel(page).locator("[data-photo]")).toHaveAttribute(
			"data-photo",
			"mimas-herschel",
		)
	})

	test("the Apollo 11 site's marker stands on its place, on the side of the Moon that faces Earth", async ({
		page,
	}) => {
		const site = () => spot(page, "apollo11-site")
		// from behind the Moon, Earth right behind it: the site is round the other side
		await open(page, "focus=moon&t=2461337.5&paused=true&cam=91.4_3_0.6")
		await expect(site()).toBeAttached()
		const [moon, earth] = await page.evaluate(() =>
			["moon", "earth"].map((id) => window.__orbitalia!.screenOf(id)!),
		)
		expect(Math.hypot(earth.x - moon.x, earth.y - moon.y)).toBeLessThan(10)
		await settled(page)
		await expect(site()).toHaveAttribute("data-visible", "false")

		// from Earth's side
		await page.evaluate(() =>
			window.__orbitalia!.store.getState().focus("moon", {
				shot: { azimuthDeg: -88.6, elevationDeg: -3, distance: 0.6 },
				durationMs: 0,
			}),
		)
		await expect(site()).toHaveAttribute("data-visible", "true")
		await settled(page)
		expect(await offItsPlace(page, "apollo11-site")).toBeLessThan(
			ON_ITS_PLACE_PX,
		)
		await expect(site()).toContainText(`· ${photosAt("apollo11-site").length}`)
	})

	test("where the agencies' servers are blocked there is no broken picture", async ({
		page,
	}) => {
		await blockPhotoHosts(page)
		await open(page, CLOSE)
		await expect(
			spot(page, "gale-crater").locator("svg"),
			"a camera in the ring",
		).toBeVisible()
		await expect(page.locator("[data-photo-spot] img")).toHaveCount(0)
		await marker(page, "gale-crater").click()
		await expect(panel(page)).toContainText("could not be loaded")
		await expect(panel(page).locator("img")).toHaveCount(0)
		await expect(
			panel(page).getByRole("button", { name: "Try again" }),
		).toBeVisible()
	})
})

test.describe("on a tablet held upright", () => {
	test.use({ viewport: { width: 768, height: 1024 }, hasTouch: true })

	test("Show where opens the photograph although the card leaves its marker no room at first", async ({
		page,
	}) => {
		await open(
			page,
			`${MARS}&cam=84_0_1&photoSpots=false&photo=mars-curiosity-selfie`,
		)
		await expect(onCard(page)).toHaveAttribute(
			"data-photo",
			"mars-curiosity-selfie",
		)
		await showWhere(page).tap()
		await beside(page)
		await settled(page)
		expect(await facing(page, "gale-crater")).toBeGreaterThan(0.99)
		await expect(panel(page).locator("[data-photo]")).toHaveAttribute(
			"data-photo",
			"mars-curiosity-selfie",
		)
		// it stays, its marker with it, and so does the card, clear of the photograph
		await expect(spot(page, "gale-crater")).toHaveAttribute(
			"data-visible",
			"true",
		)
		await expect(cardPhotos(page)).toBeVisible()
		for (const other of INTERFACE)
			expect(await apart(panel(page), page.locator(other)), other).toBe(true)
	})
})

test.describe("on a phone", () => {
	test.use({
		viewport: { width: 390, height: 844 },
		hasTouch: true,
		isMobile: true,
	})

	test("a tap opens the photograph in the sheet, and × brings Mars's card back", async ({
		page,
	}) => {
		await open(page, `${MARS}&cam=15_15_0.75`)
		await expect(shownSpots(page)).toHaveCount(3)
		// the card's sheet has risen, and Mars stands above it
		await settled(page)
		for (const other of await shownSpots(page).all()) {
			const button = (await other.getByRole("button").boundingBox())!
			expect(button.width).toBeGreaterThanOrEqual(44)
			expect(button.height).toBeGreaterThanOrEqual(44)
		}
		expect(await offItsPlace(page, "gale-crater")).toBeLessThan(ON_ITS_PLACE_PX)
		const card = page.getByTestId("body-card")
		await expect(card).toBeVisible()

		await marker(page, "gale-crater").tap()
		await expect(panel(page)).toBeVisible()
		await expect(panel(page)).toHaveAttribute("data-sheet-shown", "")
		await expect(panel(page)).toHaveAttribute("data-sheet-kind", "panel")
		await expect(card).toBeHidden()
		await expect(page.locator("[data-photo-panel]")).toHaveCount(0)
		// the controls stay, and so does Mars
		await expect(page.getByTestId("hud")).toBeVisible()
		expect(await focusOf(page)).toBe("mars")
		await settled(page)
		// the sheet rising made Mars smaller, which is no reason to close it
		await expect(panel(page)).toBeVisible()

		const next = panel(page).getByRole("button", { name: "Next photograph" })
		const arrow = (await next.boundingBox())!
		expect(arrow.width).toBeGreaterThanOrEqual(44)
		expect(arrow.height).toBeGreaterThanOrEqual(44)
		// in view at the sheet's half height, and the picture with it
		await expect(next).toBeInViewport({ ratio: 1 })
		await expect(panel(page).locator("[data-photo-frame]")).toBeInViewport({
			ratio: 1,
		})
		await next.tap()
		await expect(panel(page).locator("[data-photo-position]")).toHaveText(
			`2 / ${photosAt("gale-crater").length}`,
		)

		await panel(page).locator("[data-sheet-close]").tap()
		await expect(panel(page)).toHaveCount(0)
		await expect(card).toBeVisible()
		expect(await focusOf(page)).toBe("mars")
	})

	const sheetAt = (page: Page, height: "small" | "half" | "full") =>
		expect(page.getByTestId("sheet")).toHaveAttribute(
			"data-sheet-height",
			height,
		)

	test("the sheet pulled to full height on a small phone keeps the photograph that is being read", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 360, height: 640 })
		await open(page, `${MARS}&cam=15_15_0.75`)
		await marker(page, "gale-crater").tap()
		await expect(panel(page)).toBeVisible()
		await sheetAt(page, "half")
		await page.getByTestId("sheet-handle").tap()
		await sheetAt(page, "full")
		// the camera frames Mars anew only once the sheet has come to rest: small above it
		await expect
			.poll(() =>
				page.evaluate(() => window.__orbitalia!.screenOf("mars")!.discPx),
			)
			.toBeLessThan(90)
		await settled(page)
		// well past the moment it would have closed in
		// eslint-disable-next-line playwright/no-wait-for-timeout -- shows that nothing happens: the camera does not close in
		await page.waitForTimeout(1500)
		await expect(panel(page)).toContainText("Gale Crater")
		await expect(
			panel(page).getByRole("heading", { name: "A blue sunset on Mars" }),
		).toBeInViewport({ ratio: 1 })
	})

	test("the spacecraft's name in a marker's photograph gives the sheet to its card, also where nothing flies", async ({
		page,
	}) => {
		// Cassini ended in 2017: the camera stays at Mimas
		await open(page, "focus=mimas&t=2461337.5&paused=true&photo=mimas-herschel")
		await spot(page, "herschel-crater").getByRole("button").tap()
		await expect(panel(page)).toBeVisible()
		await settled(page)
		await page.getByTestId("sheet-handle").tap()
		await sheetAt(page, "full")
		await panel(page).getByRole("button", { name: "Cassini" }).tap()
		await expect(panel(page)).toHaveCount(0)
		await expect(craftCard(page)).toBeVisible()
		await expect(craftCard(page)).toHaveAttribute("data-craft", "cassini")
		expect(await focusOf(page)).toBe("mimas")
	})

	test("a link to a placed photograph turns Mars and leaves the sheet to the card; Show where, at full height, gives it to the photograph", async ({
		page,
	}) => {
		await open(page, `${MARS}&photo=mars-curiosity-selfie`)
		await expect(onCard(page)).toHaveAttribute(
			"data-photo",
			"mars-curiosity-selfie",
		)
		await expect.poll(() => facing(page, "gale-crater")).toBeGreaterThan(0.99)
		await settled(page)
		await sheetAt(page, "half")
		await expect(panel(page)).toHaveCount(0)
		await expect(card(page)).toBeVisible()
		// no room for it at half
		await expect(showWhere(page)).toBeHidden()

		await page.getByTestId("sheet-handle").tap()
		await sheetAt(page, "full")
		await expect(showWhere(page)).toBeInViewport({ ratio: 1 })
		expect(
			(await showWhere(page).boundingBox())!.height,
		).toBeGreaterThanOrEqual(44)
		// Mars turned away: the place is out of sight
		await page.evaluate(() =>
			window.__orbitalia!.store.getState().focus("mars", {
				shot: { azimuthDeg: 173, elevationDeg: 5, distance: 1 },
				durationMs: 0,
			}),
		)
		await expect.poll(() => facing(page, "gale-crater")).toBeLessThan(0)
		await showWhere(page).tap()
		await expect(panel(page)).toBeVisible()
		await expect(card(page)).toBeHidden()
		await sheetAt(page, "half")
		await settled(page)
		expect(await facing(page, "gale-crater")).toBeGreaterThan(0.99)
		await expect(spot(page, "gale-crater")).toHaveAttribute(
			"data-visible",
			"true",
		)
		await expect(panel(page).locator("[data-photo]")).toHaveAttribute(
			"data-photo",
			"mars-curiosity-selfie",
		)
		await panel(page).locator("[data-sheet-close]").tap()
		await expect(panel(page)).toHaveCount(0)
		await expect(card(page)).toBeVisible()
	})
})
