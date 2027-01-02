/**
 * The spacecraft and their photographs (#82): the pictures each one took on its card, the way from
 * a world's photograph to the spacecraft that took it and Back, and the links to both. The card's
 * photographs themselves are ./photoCard.spec.ts's.
 */
import { photoCatalogue } from "./support/photos"
import { cameraAtRest } from "./support/scene"
import { expect, test, type Page } from "./support/test"
import { smallControls } from "./support/touch"

test.describe.configure({ timeout: 120_000 })

/** A day after Cassini's end: its card opens and the camera has nowhere to go. */
const WHEN = "t=2461000.5&paused=true&lang=en"
const DOT = "earth-pale-blue-dot"
const SATURN = "saturn-equinox-cassini"

const ready = async (page: Page, search: string) => {
	await page.goto(`/solar_system?${search}&${WHEN}`)
	await page.waitForFunction(() => window.__orbitalia !== undefined, null, {
		timeout: 60_000,
	})
	await cameraAtRest(page)
}

const card = (page: Page) => page.getByTestId("body-card")
const craftCard = (page: Page) => page.locator("section[data-craft]")
const opener = (page: Page) => page.getByTestId("card-photos")
const section = (page: Page) => page.getByTestId("card-photographs")
const shown = (page: Page) => section(page).locator("[data-photo]")
const origin = (page: Page) => section(page).getByTestId("photo-origin")
const choices = (page: Page) =>
	section(page).getByTestId("photo-row").getByRole("radio")
const tab = (page: Page, name: string) =>
	section(page).getByRole("radio", { name, exact: true })
const params = (page: Page) => new URL(page.url()).searchParams
const focusId = (page: Page) =>
	page.evaluate(() => window.__orbitalia!.store.getState().focusId)

const photographsOf = (subject: string) =>
	photoCatalogue.photos.filter(
		(photo) => photo.subject === subject && photo.view === "of",
	)
/** What a spacecraft took, each picture once (one of several worlds is an entry of each). */
const takenBy = (craftId: string) =>
	photoCatalogue.photos
		.filter(({ taken }) => taken.by === craftId)
		.filter(
			({ source }, i, all) =>
				all.findIndex((other) => other.source.id === source.id) === i,
		)

const SCREENS = [
	{ name: "on a laptop", use: { viewport: { width: 1366, height: 768 } } },
	{
		name: "on a phone held upright",
		use: {
			viewport: { width: 390, height: 844 },
			hasTouch: true,
			isMobile: true,
		},
	},
]

for (const { name, use } of SCREENS)
	test.describe(name, () => {
		test.use(use)

		const press = (page: Page) =>
			"hasTouch" in use
				? origin(page).getByRole("button").tap()
				: origin(page).getByRole("button").click()

		test("Voyager 1's card lists the Pale Blue Dot under Taken by; Earth's card has the same photograph", async ({
			page,
		}) => {
			const of = photographsOf("voyager1")
			const by = takenBy("voyager1")
			await ready(page, `craft=voyager1&photo=${DOT}`)
			await expect(craftCard(page)).toHaveAttribute("data-craft", "voyager1")
			await expect(shown(page)).toHaveAttribute("data-photo", DOT)
			await expect(opener(page)).toHaveAccessibleName(
				`Photographs of Voyager 1: ${of.length + by.length}`,
			)
			await expect(
				tab(page, `Photographs of Voyager 1 · ${of.length}`),
			).not.toBeChecked()
			await expect(tab(page, `Taken by Voyager 1 · ${by.length}`)).toBeChecked()
			await expect(choices(page)).toHaveCount(by.length)
			// the line names the world, and the spacecraft is no way to its own card
			await expect(origin(page)).toHaveText(
				"Voyager 1 · Earth · February 14, 1990",
			)
			await expect(origin(page).getByRole("button")).toHaveCount(0)
			expect(params(page).get("craft")).toBe("voyager1")
			expect(params(page).get("photo")).toBe(DOT)
			const title = await section(page).getByRole("heading").textContent()

			await ready(page, `focus=earth&photo=${DOT}`)
			await expect(card(page)).toBeVisible()
			await expect(craftCard(page)).toHaveCount(0)
			await expect(shown(page)).toHaveAttribute("data-photo", DOT)
			await expect(section(page).getByRole("heading")).toHaveText(title!)
			await expect(origin(page)).toHaveText("Voyager 1 · February 14, 1990")
			expect(params(page).has("craft")).toBe(false)
		})

		test("the spacecraft's name under a photograph of Saturn leads to its card, and Back to the photograph", async ({
			page,
		}) => {
			await ready(page, `focus=saturn&photo=${SATURN}`)
			await expect(shown(page)).toHaveAttribute("data-photo", SATURN)
			const link = origin(page).getByRole("button", { name: "Cassini" })
			await expect(link).toHaveAccessibleDescription(
				/Goes to the spacecraft that took this photograph/,
			)
			if ("hasTouch" in use) expect(await smallControls(page)).toEqual([])
			await press(page)
			await expect(craftCard(page)).toHaveAttribute("data-craft", "cassini")
			await expect.poll(() => params(page).get("spacecraft")).toBe("true")
			// beside the scene the photographs stay open from card to card; a phone's sheet rests small
			if (!("hasTouch" in use))
				await expect.poll(() => params(page).get("craft")).toBe("cassini")

			await page.goBack()
			await expect(craftCard(page)).toHaveCount(0)
			await expect(card(page)).toBeVisible()
			expect(await focusId(page)).toBe("saturn")
			await expect(shown(page)).toHaveAttribute("data-photo", SATURN)
			await expect.poll(() => params(page).get("photo")).toBe(SATURN)
			expect(params(page).has("craft")).toBe(false)
		})
	})

test.describe("on a phone held upright", () => {
	test.use({
		viewport: { width: 390, height: 844 },
		hasTouch: true,
		isMobile: true,
	})

	for (const size of [
		{ width: 390, height: 844 },
		{ width: 390, height: 664 },
		{ width: 360, height: 640 },
	])
		test(`at half on ${size.width}x${size.height} the spacecraft's name is a finger's target in a line no taller, clear of the fade and the arrows`, async ({
			page,
		}) => {
			await page.setViewportSize(size)
			/** Where the line ends and how tall it is, and where the fade at the sheet's foot begins. */
			const line = async () => {
				await expect(page.getByTestId("sheet")).toHaveAttribute(
					"data-sheet-height",
					"half",
				)
				const clear = () =>
					page.getByTestId("sheet-content").evaluate((area) => {
						const fade = area.hasAttribute("data-sheet-more")
							? 1.5 *
								parseFloat(getComputedStyle(document.documentElement).fontSize)
							: 0
						return area.getBoundingClientRect().bottom - fade
					})
				const room = async () => {
					const box = (await origin(page).boundingBox())!
					return (await clear()) - (box.y + box.height)
				}
				// the sheet is still rising when it says half
				await expect.poll(room).toBeGreaterThanOrEqual(0)
				return (await origin(page).boundingBox())!
			}
			await ready(page, `focus=saturn&photo=${SATURN}`)
			await expect(shown(page)).toHaveAttribute("data-photo", SATURN)
			expect((await line()).height).toBeLessThanOrEqual(19)
			expect(await smallControls(page)).toEqual([])
			const link = (await origin(page).getByRole("button").boundingBox())!
			for (const name of ["Previous photograph", "Next photograph"]) {
				const arrow = (await section(page)
					.getByRole("button", { name })
					.boundingBox())!
				expect(arrow.y + arrow.height, name).toBeLessThanOrEqual(link.y)
			}
			// the longest name, with a world behind it
			await ready(page, "craft=jwst&photo=uranus-webb-rings")
			await expect(origin(page)).toHaveText(
				"James Webb Space Telescope · Uranus · September 4, 2023",
			)
			await line()
		})
})

test.describe("on a laptop", () => {
	test.use({ viewport: { width: 1366, height: 768 } })

	test("the keyboard reaches the spacecraft's name; a telescope's or a rover's is plain text", async ({
		page,
	}) => {
		await ready(page, `focus=saturn&photo=${SATURN}`)
		const link = origin(page).getByRole("button", { name: "Cassini" })
		await link.focus()
		await page.keyboard.press("Enter")
		await expect(craftCard(page)).toHaveAttribute("data-craft", "cassini")
		await ready(page, "focus=mars&photo=mars-blue-sunset")
		await expect(origin(page)).toContainText("Curiosity rover")
		await expect(origin(page).getByRole("button")).toHaveCount(0)
	})

	test("the name leads to the card from the large photograph too, which closes", async ({
		page,
	}) => {
		await ready(page, `focus=saturn&photo=${SATURN}`)
		await section(page).getByTestId("photo-larger").click()
		const larger = page.getByRole("dialog")
		await larger.getByRole("button", { name: "Cassini" }).click()
		await expect(craftCard(page)).toHaveAttribute("data-craft", "cassini")
		await expect(larger).toHaveCount(0)
	})

	test("a photograph on a spacecraft's card over another world: the address leads back to both, the camera staying", async ({
		page,
	}) => {
		const camera = () =>
			page.evaluate(() => {
				const { azimuthDeg, elevationDeg, distance } =
					window.__orbitalia!.camera()
				return [azimuthDeg, elevationDeg, distance].map((value) =>
					Number(value.toPrecision(3)),
				)
			})
		await ready(
			page,
			"focus=jupiter&cam=0_45_20&craft=juno&photo=ganymede-juno",
		)
		await expect(craftCard(page)).toHaveAttribute("data-craft", "juno")
		await expect(shown(page)).toHaveAttribute("data-photo", "ganymede-juno")
		await expect(origin(page)).toHaveText("Juno · Ganymede · June 7, 2021")
		expect(await focusId(page)).toBe("jupiter")
		const before = await camera()
		await choices(page).first().click()
		await expect
			.poll(() => params(page).get("photo"))
			.toBe(takenBy("juno")[0].id)
		await page.reload()
		await expect(craftCard(page)).toHaveAttribute("data-craft", "juno", {
			timeout: 60_000,
		})
		await expect(shown(page)).toHaveAttribute(
			"data-photo",
			takenBy("juno")[0].id,
		)
		await cameraAtRest(page)
		expect(await focusId(page)).toBe("jupiter")
		expect(await camera()).toEqual(before)
		// folded, the address names neither
		await opener(page).click()
		await expect.poll(() => params(page).has("photo")).toBe(false)
		expect(params(page).has("craft")).toBe(false)
	})

	/** Chooses a spacecraft as a press on its marker does: nothing flies. */
	const chooseMarker = async (page: Page, id: string) => {
		const name = page.locator(`span[data-craft=${id}]`)
		await expect(name).toHaveAttribute("data-visible", "true")
		const at = (await name.boundingBox())!
		await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2)
		await expect(craftCard(page)).toHaveAttribute("data-craft", id)
	}
	const scene = (page: Page) =>
		page.evaluate(() => {
			const { azimuthDeg, elevationDeg, distance } =
				window.__orbitalia!.camera()
			return {
				view: window.__orbitalia!.store.getState().view.kind,
				camera: [azimuthDeg, elevationDeg, distance].map((value) =>
					Number(value.toPrecision(3)),
				),
			}
		})
	const reloaded = async (page: Page) => {
		await page.reload()
		await page.waitForFunction(() => window.__orbitalia !== undefined, null, {
			timeout: 60_000,
		})
		await cameraAtRest(page)
	}

	test("a spacecraft chosen over the overview: the address brings the overview back, not a flight", async ({
		page,
	}) => {
		await ready(page, "spacecraft=true")
		await chooseMarker(page, "voyager1")
		await opener(page).click()
		await section(page)
			.getByText(`Taken by Voyager 1 · ${takenBy("voyager1").length}`, {
				exact: true,
			})
			.click()
		await expect.poll(() => params(page).get("photo")).toBe(DOT)
		await cameraAtRest(page)
		const before = await scene(page)
		expect(before.view).toBe("overview")
		await reloaded(page)
		await expect(craftCard(page)).toHaveAttribute("data-craft", "voyager1")
		await expect(shown(page)).toHaveAttribute("data-photo", DOT)
		expect(await scene(page)).toEqual(before)
	})

	test("during a tour: the address brings back the stop with the spacecraft's card, and moving on forgets it", async ({
		page,
	}) => {
		await ready(page, "tour=grandTour&stop=8&photo=saturn-equinox-cassini")
		await expect(shown(page)).toHaveAttribute("data-photo", SATURN)
		await origin(page).getByRole("button", { name: "Cassini" }).click()
		await expect(craftCard(page)).toHaveAttribute("data-craft", "cassini")
		await expect.poll(() => params(page).get("craft")).toBe("cassini")
		// a picture that is on no card of Saturn's
		await section(page)
			.getByText(`Taken by Cassini · ${takenBy("cassini").length}`, {
				exact: true,
			})
			.click()
		const photo = (await shown(page).getAttribute("data-photo"))!
		await expect.poll(() => params(page).get("photo")).toBe(photo)
		await cameraAtRest(page)
		const before = await scene(page)

		await reloaded(page)
		await expect(page.getByTestId("tour-count")).toHaveText("Stop 8 of 11")
		await expect(craftCard(page)).toHaveAttribute("data-craft", "cassini")
		await expect(shown(page)).toHaveAttribute("data-photo", photo)
		expect(await scene(page)).toEqual(before)

		await page.evaluate(() =>
			window.__orbitalia!.store.getState().setFocus("mars"),
		)
		await expect(card(page)).toBeVisible()
		await expect.poll(() => params(page).has("craft")).toBe(false)
		await expect.poll(() => params(page).get("focus")).toBe("mars")
	})

	test("at the tour's last stop, an overview, the address keeps the stop's camera", async ({
		page,
	}) => {
		await ready(page, "tour=grandTour&stop=11")
		await expect(page.getByTestId("tour-count")).toHaveText("Stop 11 of 11")
		await page.evaluate(() => document.fonts.ready)
		await chooseMarker(page, "voyager1")
		await opener(page).click()
		await expect.poll(() => params(page).get("craft")).toBe("voyager1")
		const photo = (await shown(page).getAttribute("data-photo"))!
		await cameraAtRest(page)
		const before = await scene(page)
		expect(before.view).toBe("overview")
		await reloaded(page)
		await expect(page.getByTestId("tour-count")).toHaveText("Stop 11 of 11")
		await expect(craftCard(page)).toHaveAttribute("data-craft", "voyager1")
		await expect(shown(page)).toHaveAttribute("data-photo", photo)
		expect(await scene(page)).toEqual(before)
	})

	test("Webb's picture of Uranus and its moons is there once; a moon's link opens on it", async ({
		page,
	}) => {
		const by = takenBy("jwst")
		await ready(page, "craft=jwst&photo=bianca-webb")
		await expect(shown(page)).toHaveAttribute("data-photo", "uranus-webb-rings")
		await expect(
			tab(page, `Taken by the James Webb Space Telescope · ${by.length}`),
		).toBeChecked()
		await expect(choices(page)).toHaveCount(by.length)
		await expect.poll(() => params(page).get("photo")).toBe("uranus-webb-rings")
		// the moon's own card keeps its own
		await ready(page, "focus=bianca&photo=bianca-webb")
		await expect(shown(page)).toHaveAttribute("data-photo", "bianca-webb")
	})

	test("a picture a spacecraft took of no world opens on its card from its own link", async ({
		page,
	}) => {
		const family = "voyager1-family-portrait"
		await ready(page, `photo=${family}`)
		await expect(craftCard(page)).toHaveAttribute("data-craft", "voyager1")
		await expect(shown(page)).toHaveAttribute("data-photo", family)
		await expect(origin(page)).toHaveText("Voyager 1 · February 14, 1990")
	})

	test("the spacecraft Juno's pictures are not the asteroid Juno's", async ({
		page,
	}) => {
		const by = takenBy("juno")
		await ready(page, `craft=juno&photo=${by[0].id}`)
		await expect(tab(page, `Taken by Juno · ${by.length}`)).toBeChecked()
		await expect(section(page)).not.toContainText("craft:")
		await ready(page, "focus=juno")
		await expect(card(page)).toBeVisible()
		await card(page).getByTestId("card-toggle").click()
		await expect(card(page).getByTestId("no-photograph-note")).toBeVisible()
		await expect(opener(page)).toHaveCount(0)
	})
})
