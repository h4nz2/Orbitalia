/**
 * Photographs on a card (#78): the small picture beside the name, the photographs it unfolds, the
 * large view, the link, and what happens without them. The image servers are answered from here
 * (./support/photos.ts), so the pictures are plain colours in the recorded shape.
 */
import { unobstructed } from "./support/hud"
import {
	blockPhotoHosts,
	photoCatalogue,
	watchPhotoRequests,
} from "./support/photos"
import { cameraAtRest } from "./support/scene"
import { expect, test, type Page } from "./support/test"
import { smallControls } from "./support/touch"

test.describe.configure({ timeout: 120_000 })

const LAPTOP = { width: 1366, height: 768 }
const PHONE = { width: 390, height: 844 }
/** A day on which nothing special happens: the card does not depend on it. */
const WHEN = "t=2461000.5&paused=true&lang=en"

const of = photoCatalogue.photos.filter(
	({ subject, view }) => subject === "mars" && view === "of",
)
const from = photoCatalogue.photos.filter(
	({ subject, view }) => subject === "mars" && view === "from",
)
const count = of.length + from.length
const SUNSET = "mars-blue-sunset"

const ready = async (page: Page, search: string) => {
	await page.goto(`/solar_system?${[search, WHEN].filter(Boolean).join("&")}`)
	await page.waitForFunction(() => window.__orbitalia !== undefined, null, {
		timeout: 60_000,
	})
	await cameraAtRest(page)
}

const card = (page: Page) => page.getByTestId("body-card")
const opener = (page: Page) => page.getByTestId("card-photos")
const section = (page: Page) => page.getByTestId("card-photographs")
/** The photograph in the section's frame. */
const shown = (page: Page) => section(page).locator("[data-photo]")
/** A spacecraft's card. */
const craftCard = (page: Page) => page.locator("section[data-craft]")
/** How many photographs of `subject` itself the catalogue has. */
const countOf = (id: string) =>
	photoCatalogue.photos.filter(
		({ subject, view }) => subject === id && view === "of",
	).length
/** How many one of the ten spacecraft took, which its card has as well (#82). */
const takenBy = (craftId: string) =>
	photoCatalogue.photos.filter(({ taken }) => taken.by === craftId).length
const goTo = (page: Page, id: string) =>
	page.evaluate((to) => window.__orbitalia!.store.getState().setFocus(to), id)
const inAddress = (page: Page) => new URL(page.url()).searchParams.get("photo")
const focusId = (page: Page) =>
	page.evaluate(() => window.__orbitalia!.store.getState().focusId)
/** Pictures on the page that the browser could not show. */
const brokenPictures = (page: Page) =>
	page.evaluate(
		() =>
			[...document.images].filter(
				(image) => image.complete && image.naturalWidth === 0,
			).length,
	)

test.describe("on a laptop", () => {
	test.use({ viewport: LAPTOP })

	test("the card starts with one small photograph, asked for only once the world is there", async ({
		page,
	}) => {
		const asked = watchPhotoRequests(page)
		await ready(page, "")
		expect(asked).toEqual([])
		await page.evaluate(() =>
			window.__orbitalia!.store.getState().setFocus("mars"),
		)
		await expect(opener(page)).toHaveAccessibleName(
			`Photographs of Mars: ${count}`,
		)
		await expect(opener(page)).toHaveAccessibleDescription(/Real pictures/)
		const picture = opener(page).locator("img")
		await expect(picture).toHaveAttribute("data-photo-status", "loaded")
		await expect(picture).toHaveAttribute("referrerpolicy", "no-referrer")
		await expect(picture).toHaveAttribute("loading", "lazy")
		expect(asked).toEqual([of[0].source.sizes.thumb.url])
		await cameraAtRest(page)
		const box = (await opener(page).boundingBox())!
		expect([box.width, box.height]).toEqual([56, 44])
		// left of the name, and the card no taller than its one sentence makes it
		const name = (await card(page).getByRole("heading").boundingBox())!
		expect(box.x + box.width).toBeLessThanOrEqual(name.x)
		expect((await card(page).boundingBox())!.height).toBeLessThanOrEqual(52)
		await expect(section(page)).toHaveCount(0)
		expect(await unobstructed(page)).toBeGreaterThanOrEqual(0.8)
	})

	test("one click unfolds the photographs in place of the facts; the arrow folds them", async ({
		page,
	}) => {
		await ready(page, "focus=mars")
		const arrow = card(page).getByTestId("card-toggle")
		await arrow.click()
		await expect(card(page).locator("[data-fact]").first()).toBeVisible()
		await opener(page).click()
		await expect(opener(page)).toHaveAttribute("aria-expanded", "true")
		await expect(card(page).locator("[data-fact]")).toHaveCount(0)
		const picture = shown(page)
		await expect(picture).toHaveAttribute("data-photo", of[0].id)
		const box = (await picture.boundingBox())!
		expect(Math.abs(box.width / box.height - 16 / 9)).toBeLessThan(0.02)
		expect(box.width).toBeGreaterThan(430)
		expect(box.width).toBeLessThanOrEqual(442)
		await expect(picture.locator("img")).toHaveAttribute("alt", /.{20,}/)
		await expect(picture.getByTestId("photo-short-credit")).toHaveText(
			of[0].short,
		)
		await expect(section(page).getByRole("heading")).toHaveText(
			"Mars through a telescope",
		)
		await expect(section(page).getByTestId("photo-origin")).toHaveText(
			/^Hubble Space Telescope · .*2016$/,
		)
		await expect(section(page).getByTestId("photo-caption")).toContainText(
			"Hubble",
		)
		// not in the public domain: its licence, with the way to it
		await expect(section(page).getByTestId("photo-licence")).toHaveAttribute(
			"href",
			of[0].licenceUrl,
		)
		// the card ends above the time bar
		const info = (await page.locator("[data-info]").boundingBox())!
		const bar = (await page.getByTestId("time-bar").boundingBox())!
		expect(info.y + info.height).toBeLessThanOrEqual(bar.y)
		await expect(arrow).toHaveAccessibleName("Hide photographs")
		await arrow.click()
		await expect(section(page)).toHaveCount(0)
		await expect(card(page).locator("[data-fact]")).toHaveCount(0)
		// and the small picture is its own way back
		await opener(page).click()
		await expect(section(page)).toBeVisible()
		await opener(page).click()
		await expect(section(page)).toHaveCount(0)
	})

	test("the tabs, the row and its arrow keys choose the photograph, never another world", async ({
		page,
	}) => {
		await ready(page, "focus=mars")
		await opener(page).click()
		await section(page).getByText(`Seen from Mars · ${from.length}`).click()
		await expect(shown(page)).toHaveAttribute("data-photo", from[0].id)
		expect(inAddress(page)).toBe(from[0].id)
		const row = section(page).getByTestId("photo-row")
		const choices = row.getByRole("radio")
		await expect(choices).toHaveCount(from.length)
		const second = (await choices.nth(1).boundingBox())!
		expect([second.width, second.height]).toEqual([64, 48])
		await choices.nth(1).click()
		await expect(shown(page)).toHaveAttribute("data-photo", from[1].id)
		await page.keyboard.press("ArrowRight")
		await expect(shown(page)).toHaveAttribute("data-photo", from[2].id)
		await expect(choices.nth(2)).toBeFocused()
		await expect(choices.nth(2)).toBeChecked()
		await page.keyboard.press("ArrowLeft")
		await page.keyboard.press("ArrowLeft")
		await expect(shown(page)).toHaveAttribute("data-photo", from[0].id)
		// round the end, and the last one scrolled into the row
		await page.keyboard.press("ArrowLeft")
		await expect(shown(page)).toHaveAttribute("data-photo", from.at(-1)!.id)
		await expect(choices.last()).toBeInViewport({ ratio: 0.99 })
		expect(await focusId(page)).toBe("mars")
		// on the tabs the arrows change the tab
		await section(page).getByRole("radio", { checked: true }).first().focus()
		await page.keyboard.press("ArrowLeft")
		await expect(shown(page)).toHaveAttribute("data-photo", of[0].id)
		expect(await focusId(page)).toBe("mars")
		// Escape keeps its one meaning: the way out
		await page.keyboard.press("Escape")
		await expect(card(page)).toHaveCount(0)
		await expect.poll(() => inAddress(page)).toBeNull()
	})

	test("while a tour runs the arrow keys on the tabs and the row still choose the photograph, not the stop", async ({
		page,
	}) => {
		await ready(page, "tour=grandTour&stop=5")
		const tour = page.locator("[data-tour-card]")
		await expect(tour).toHaveAttribute("data-stop", "earth")
		await expect(card(page)).toHaveAttribute("data-card-body", "earth")
		await opener(page).click()
		const ids = (view: string) =>
			photoCatalogue.photos
				.filter((photo) => photo.subject === "earth" && photo.view === view)
				.map(({ id }) => id)
		await expect(shown(page)).toHaveAttribute("data-photo", ids("of")[0])
		const row = section(page).getByTestId("photo-row").getByRole("radio")
		await row.first().focus()
		await page.keyboard.press("ArrowRight")
		await expect(shown(page)).toHaveAttribute("data-photo", ids("of")[1])
		await page.keyboard.press("ArrowLeft")
		await expect(shown(page)).toHaveAttribute("data-photo", ids("of")[0])
		// the tabs are the first radios of the section
		await section(page).getByRole("radio", { checked: true }).first().focus()
		await page.keyboard.press("ArrowRight")
		await expect(shown(page)).toHaveAttribute("data-photo", ids("from")[0])
		await page.keyboard.press("ArrowLeft")
		await expect(shown(page)).toHaveAttribute("data-photo", ids("of")[0])
		await expect(tour).toHaveAttribute("data-stop", "earth")
		expect(await focusId(page)).toBe("earth")
	})

	test("a mark rings what it points at, where it lies in the crop", async ({
		page,
	}) => {
		const marked = from.find(({ marks }) => marks !== undefined)!
		await ready(page, `focus=mars&photo=${marked.id}`)
		const mark = shown(page).locator("[data-mark]")
		await expect(mark).toHaveText("Earth")
		const box = (await shown(page).boundingBox())!
		const ring = (await mark.boundingBox())!
		// a picture wider than 16:9 is cut at its sides, a taller one at its top and foot
		const { width, height } = marked.source.sizes.view
		const scale = Math.max(box.width / width, box.height / height)
		const place = (room: number, length: number, focus: number, at: number) =>
			((room - length * scale) * focus) / 100 + (length * scale * at) / 100
		const focus = marked.focus ?? { x: 50, y: 50 }
		const { x, y } = marked.marks![0]
		expect(
			Math.abs(
				ring.x + ring.width / 2 - box.x - place(box.width, width, focus.x, x),
			),
		).toBeLessThan(1.5)
		expect(
			Math.abs(
				ring.y +
					ring.height / 2 -
					box.y -
					place(box.height, height, focus.y, y),
			),
		).toBeLessThan(1.5)
	})

	test("larger: as big as the screen allows, with the full credit; Escape goes back to the button", async ({
		page,
	}) => {
		await ready(page, `focus=mars&photo=${SUNSET}`)
		const larger = section(page).getByTestId("photo-larger")
		await expect(larger).toHaveAccessibleName("Show the photograph larger")
		await larger.click()
		const dialog = page.getByRole("dialog", { name: "A blue sunset on Mars" })
		await expect(dialog).toBeVisible()
		const photo = from.find(({ id }) => id === SUNSET)!
		await expect(dialog.locator("[data-photo] img").first()).toHaveAttribute(
			"src",
			photo.source.sizes.view.url,
		)
		const frame = dialog.locator("[data-photo]")
		await expect(frame).toHaveAttribute("data-fit", "whole")
		await expect
			.poll(async () => (await frame.boundingBox())!.height)
			.toBeGreaterThan(LAPTOP.height * 0.65)
		await expect(dialog.getByTestId("photo-credit")).toHaveText(
			`Photograph: ${photo.credit}`,
		)
		await expect(dialog.getByTestId("photo-licence")).toHaveAttribute(
			"href",
			photo.licenceUrl,
		)
		await expect(dialog.getByTestId("photo-page")).toHaveAttribute(
			"href",
			photo.source.page,
		)
		// the scene's keys do not reach it: no other world under the picture
		await page.keyboard.press("ArrowRight")
		expect(await focusId(page)).toBe("mars")
		await page.keyboard.press("Escape")
		await expect(dialog).toHaveCount(0)
		await expect(larger).toBeFocused()
		// the photographs are still open, on the same world
		await expect(shown(page)).toHaveAttribute("data-photo", SUNSET)
		expect(await focusId(page)).toBe("mars")
	})

	test("a link opens the card on its photograph, and following it is no step for Back", async ({
		page,
	}) => {
		await ready(page, `focus=mars&photo=${SUNSET}`)
		await expect(shown(page)).toHaveAttribute("data-photo", SUNSET)
		expect(inAddress(page)).toBe(SUNSET)
		const entries = await page.evaluate(() => history.length)
		await section(page)
			.getByRole("radio", { checked: true })
			.last()
			.press("End")
		await expect(shown(page)).toHaveAttribute("data-photo", from.at(-1)!.id)
		await expect.poll(() => inAddress(page)).toBe(from.at(-1)!.id)
		expect(await page.evaluate(() => history.length)).toBe(entries)
		await opener(page).click()
		await expect.poll(() => inAddress(page)).toBeNull()
		expect(await page.evaluate(() => history.length)).toBe(entries)
		// opened again it is where it was left
		await opener(page).click()
		await expect(shown(page)).toHaveAttribute("data-photo", from.at(-1)!.id)
	})

	test("a link that names no world goes to the photograph's; one nobody knows is dropped", async ({
		page,
	}) => {
		await ready(page, `photo=${SUNSET}`)
		await expect(shown(page)).toHaveAttribute("data-photo", SUNSET)
		expect(await focusId(page)).toBe("mars")
		await ready(page, "focus=mars&photo=no-such-photograph")
		await expect(opener(page)).toBeVisible()
		await expect.poll(() => inAddress(page)).toBeNull()
		await expect(section(page)).toHaveCount(0)
	})

	test("the Share panel's link carries the photograph", async ({ page }) => {
		await ready(page, `focus=mars&photo=${SUNSET}`)
		await expect(shown(page)).toHaveAttribute("data-photo", SUNSET)
		await page.getByRole("button", { name: "Share", exact: true }).click()
		const link = page
			.getByRole("dialog", { name: "Share", exact: true })
			.getByRole("textbox", { name: "Link to this view" })
		const { searchParams } = new URL(await link.inputValue())
		expect(searchParams.get("focus")).toBe("mars")
		expect(searchParams.get("photo")).toBe(SUNSET)
	})

	test("a spacecraft chosen over another world: its photograph's address leads back to its card, the camera staying", async ({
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
		// Juno on its way round Jupiter, in view
		await ready(page, "focus=jupiter&cam=0_45_20&spacecraft=true")
		const name = page.locator("span[data-craft=juno]")
		await expect(name).toHaveAttribute("data-visible", "true")
		const at = (await name.boundingBox())!
		await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2)
		await expect(craftCard(page)).toHaveAttribute("data-craft", "juno")
		await opener(page).click()
		await section(page)
			.getByTestId("photo-row")
			.getByRole("radio")
			.nth(1)
			.click()
		const photo = (await shown(page).getAttribute("data-photo"))!
		await expect.poll(() => inAddress(page)).toBe(photo)
		const { searchParams } = new URL(page.url())
		expect(searchParams.get("focus")).toBe("jupiter")
		expect(searchParams.get("craft")).toBe("juno")
		const before = await camera()

		await page.reload()
		await page.waitForFunction(() => window.__orbitalia !== undefined, null, {
			timeout: 60_000,
		})
		await expect(craftCard(page)).toHaveAttribute("data-craft", "juno")
		await expect(shown(page)).toHaveAttribute("data-photo", photo)
		await cameraAtRest(page)
		expect(await focusId(page)).toBe("jupiter")
		expect(await camera()).toEqual(before)
		expect(inAddress(page)).toBe(photo)
	})

	test("the header stays while the camera moves; the photographs step back like the facts", async ({
		page,
	}) => {
		await ready(page, `focus=mars&photo=${SUNSET}`)
		await expect(section(page)).toBeVisible()
		await page.mouse.move(1000, 400)
		const opacity = (testId: string) =>
			page
				.getByTestId(testId)
				.evaluate((element) => Number(getComputedStyle(element).opacity))
		await page.evaluate(() => {
			document.documentElement.dataset.camera = "moving"
		})
		await expect.poll(() => opacity("card-photographs")).toBeCloseTo(0.35)
		expect(await opacity("card-photos")).toBe(1)
	})

	test("presenting, the words grow and the small picture does not; H hides it all", async ({
		page,
	}) => {
		const size = () =>
			section(page)
				.getByTestId("photo-caption")
				.evaluate((element) => parseFloat(getComputedStyle(element).fontSize))
		await ready(page, `focus=mars&photo=${SUNSET}`)
		await expect(section(page)).toBeVisible()
		const before = await size()
		await ready(page, `focus=mars&photo=${SUNSET}&present=true`)
		await expect(section(page)).toBeVisible()
		expect(await size()).toBeGreaterThan(before)
		expect((await opener(page).boundingBox())!.width).toBe(56)
		await page.keyboard.press("h")
		await expect(section(page)).toBeHidden()
		await expect(opener(page)).toBeHidden()
	})

	test("a moon that is only a point of light says so; a single photograph has no tabs and no row", async ({
		page,
	}) => {
		await ready(page, "focus=dysnomia")
		await expect(opener(page)).toHaveAccessibleName("Photograph of Dysnomia: 1")
		await opener(page).click()
		await expect(shown(page)).toHaveAttribute("data-photo", "dysnomia-hubble")
		// all of it, with a ring round the dot
		await expect(shown(page)).toHaveAttribute("data-fit", "whole")
		await expect(shown(page).locator("[data-mark=dysnomia]")).toBeVisible()
		await expect(section(page).getByTestId("photo-dot")).toHaveText(
			"This point of light is the best picture there is of Dysnomia.",
		)
		await expect(section(page).getByRole("radiogroup")).toHaveCount(0)
		// a picture that shows more than a dot does not say it
		await goTo(page, "mars")
		await expect(shown(page)).toHaveAttribute("data-photo", of[0].id)
		await expect(section(page).getByTestId("photo-dot")).toHaveCount(0)
	})

	test("a world without a photograph: no small picture, the facts say why, and the choice waits for the next world", async ({
		page,
	}) => {
		const note = card(page).getByTestId("no-photograph-note")
		await ready(page, "focus=mars")
		await opener(page).click()
		await expect(section(page)).toBeVisible()
		await goTo(page, "carme")
		await expect(card(page)).toHaveAttribute("data-card-body", "carme")
		await expect(opener(page)).toHaveCount(0)
		await expect(section(page)).toHaveCount(0)
		await expect(card(page).locator("[data-fact]")).toHaveCount(0)
		// photographs were chosen, so the next world that has some opens on them
		await goTo(page, "io")
		await expect(shown(page)).toHaveAttribute("data-photo", "io-global")
		await goTo(page, "carme")
		await card(page).getByTestId("card-toggle").click()
		await expect(note).toHaveText(
			"No photographs: nobody has photographed Carme up close yet.",
		)
		await goTo(page, "elara")
		await expect(note).toHaveText(
			"No photographs: no picture of Elara is free for everyone to show.",
		)
		// and a world that has some says nothing of the kind
		await goTo(page, "io")
		await expect(opener(page)).toBeVisible()
		await expect(card(page).locator("[data-fact]").first()).toBeVisible()
		await expect(note).toHaveCount(0)
	})

	test("nothing lies over a share-alike picture: its credit and licence stand under it", async ({
		page,
	}) => {
		const shared = photoCatalogue.photos.find(({ licence }) =>
			licence.startsWith("CC BY-SA"),
		)!
		await ready(page, `focus=${shared.subject}&photo=${shared.id}`)
		await expect(shown(page)).toHaveAttribute("data-photo", shared.id)
		await expect(shown(page)).toHaveAttribute("data-fit", "whole")
		await expect(shown(page).locator("[data-mark]")).toHaveCount(0)
		await expect(shown(page).getByTestId("photo-short-credit")).toHaveCount(0)
		const credit = section(page).getByTestId("photo-short-credit")
		await expect(credit).toHaveText(shared.short)
		await expect(section(page).getByTestId("photo-licence")).toHaveAttribute(
			"href",
			shared.licenceUrl,
		)
		const frame = (await shown(page).boundingBox())!
		expect((await credit.boundingBox())!.y).toBeGreaterThanOrEqual(
			frame.y + frame.height,
		)
		// the picture keeps clear of the button beside it
		const right = await shown(page)
			.locator("img")
			.evaluate(
				(image) =>
					image.getBoundingClientRect().right -
					parseFloat(getComputedStyle(image).paddingRight),
			)
		const button = (await section(page)
			.getByTestId("photo-larger")
			.boundingBox())!
		expect(right).toBeLessThanOrEqual(button.x)
	})

	test("a spacecraft's card has its own photographs, in place of its facts", async ({
		page,
	}) => {
		const record = "voyager1-golden-record"
		const voyagers = countOf("voyager1")
		await ready(page, "craft=voyager1")
		await expect(craftCard(page)).toHaveAttribute("data-craft", "voyager1")
		await expect(opener(page)).toHaveAccessibleName(
			`Photographs of Voyager 1: ${voyagers + takenBy("voyager1")}`,
		)
		await expect(craftCard(page).locator("dl")).toBeVisible()
		await opener(page).click()
		await expect(section(page)).toHaveAccessibleName("Photographs: Voyager 1")
		await expect(craftCard(page).locator("dl")).toHaveCount(0)
		const choices = section(page).getByTestId("photo-row").getByRole("radio")
		await expect(choices).toHaveCount(voyagers)
		await choices.first().press("End")
		await expect.poll(() => inAddress(page)).not.toBeNull()
		await expect(craftCard(page)).toHaveAttribute("data-craft", "voyager1")
		await opener(page).click()
		await expect(section(page)).toHaveCount(0)
		await expect(craftCard(page).locator("dl")).toBeVisible()
		await expect.poll(() => inAddress(page)).toBeNull()
		// a link to the photograph alone finds the spacecraft
		await ready(page, `photo=${record}`)
		await expect(craftCard(page)).toHaveAttribute("data-craft", "voyager1")
		await expect(shown(page)).toHaveAttribute("data-photo", record)
		// the spacecraft Juno is not the asteroid Juno, which nobody may show
		await ready(page, "craft=juno")
		await expect(opener(page)).toHaveAccessibleName(
			`Photographs of Juno: ${countOf("craft:juno") + takenBy("juno")}`,
		)
		await ready(page, "focus=juno")
		await card(page).getByTestId("card-toggle").click()
		await expect(card(page).getByTestId("no-photograph-note")).toBeVisible()
		await expect(opener(page)).toHaveCount(0)
	})

	test("with the image servers blocked the card is as it was without photographs", async ({
		page,
	}) => {
		await blockPhotoHosts(page)
		const asked = watchPhotoRequests(page)
		await ready(page, `focus=mars&photo=${SUNSET}`)
		await expect(card(page)).toBeVisible()
		// the catalogue is here and the small picture was tried
		await expect.poll(() => asked).toContain(of[0].source.sizes.thumb.url)
		await expect(opener(page)).toHaveCount(0)
		await expect(section(page)).toHaveCount(0)
		await expect(card(page).locator("img")).toHaveCount(0)
		expect(await brokenPictures(page)).toBe(0)
		// nor does the link's wish live on: the address forgets it, the next world never unfolds
		await expect.poll(() => inAddress(page)).toBeNull()
		await page.evaluate(() => {
			const seen = { unfolded: false }
			Object.assign(window, { seen })
			new MutationObserver(() => {
				if (document.querySelector("[data-testid=card-photographs]") !== null)
					seen.unfolded = true
			}).observe(document.body, { childList: true, subtree: true })
		})
		await goTo(page, "io")
		const io = photoCatalogue.photos.find(({ id }) => id === "io-global")!
		await expect.poll(() => asked).toContain(io.source.sizes.thumb.url)
		await expect(card(page)).toHaveAttribute("data-card-body", "io")
		await expect(opener(page)).toHaveCount(0)
		expect(
			await page.evaluate(
				() => (window as unknown as { seen: { unfolded: boolean } }).seen,
			),
		).toEqual({ unfolded: false })
		// the facts open as ever
		await card(page).getByTestId("card-toggle").click()
		await expect(card(page).locator("[data-fact]").first()).toBeVisible()
	})

	test("one picture that fails says so and can be asked for again", async ({
		page,
	}) => {
		const { url } = from.find(({ id }) => id === SUNSET)!.source.sizes.view
		await page.route(url, (route) => route.abort())
		await ready(page, `focus=mars&photo=${SUNSET}`)
		await expect(shown(page)).toContainText("could not be loaded")
		expect(await brokenPictures(page)).toBe(0)
		await page.unroute(url)
		await shown(page).getByRole("button", { name: "Try again" }).click()
		await expect(shown(page).locator("img")).toHaveAttribute(
			"data-photo-status",
			"loaded",
		)
	})
})

test.describe("on a phone held upright", () => {
	test.use({ viewport: PHONE, hasTouch: true, isMobile: true })

	const sheet = (page: Page) => page.getByTestId("sheet")
	const restsAt = async (page: Page, height: "small" | "half" | "full") => {
		await expect(sheet(page)).toHaveAttribute("data-sheet-height", height)
		await page.waitForFunction(() => {
			const content = document.querySelector<HTMLElement>(
				"[data-testid=sheet-content]",
			)!
			const now = content.getBoundingClientRect().height
			return Math.abs(now - parseFloat(content.style.height)) < 0.5
		})
	}
	/** A finger from (x, y) by (dx, dy), as Chromium's touch events. */
	const drag = async (
		page: Page,
		{ x, y }: { x: number; y: number },
		{ dx = 0, dy = 0 }: { dx?: number; dy?: number },
	) => {
		const cdp = await page.context().newCDPSession(page)
		const steps = 10
		for (let i = 0; i <= steps; i++) {
			await cdp.send("Input.dispatchTouchEvent", {
				type: i === 0 ? "touchStart" : "touchMove",
				touchPoints: [
					{ x: x + (dx * i) / steps, y: y + (dy * i) / steps, id: 1 },
				],
			})
			// eslint-disable-next-line playwright/no-wait-for-timeout -- paces a gesture: a finger moves a step a frame
			await page.waitForTimeout(16)
		}
		await cdp.send("Input.dispatchTouchEvent", {
			type: "touchEnd",
			touchPoints: [],
		})
		await cdp.detach()
	}

	test("a tap raises the sheet to half: the picture, its title and its line, with arrows on it", async ({
		page,
	}) => {
		await ready(page, "focus=mars")
		await restsAt(page, "small")
		const box = (await opener(page).boundingBox())!
		expect([box.width, box.height]).toEqual([44, 44])
		await opener(page).tap()
		await restsAt(page, "half")
		const foot = await page
			.getByTestId("sheet-content")
			.evaluate((element) => element.getBoundingClientRect().bottom)
		const bottomOf = async (locator: ReturnType<typeof section>) => {
			const at = (await locator.boundingBox())!
			return at.y + at.height
		}
		expect(await bottomOf(shown(page))).toBeLessThan(foot)
		expect(await bottomOf(section(page).getByRole("heading"))).toBeLessThan(
			foot,
		)
		expect(
			await bottomOf(section(page).getByTestId("photo-origin")),
		).toBeLessThan(foot)
		expect(await smallControls(page)).toEqual([])

		const place = section(page).getByTestId("photo-place")
		await expect(place).toHaveText(`1 / ${count}`)
		const next = section(page).getByRole("button", { name: "Next photograph" })
		const all = [...of, ...from]
		for (let n = 2; n <= of.length + 1; n++) {
			await next.tap()
			await expect(place).toHaveText(`${n} / ${count}`)
		}
		await expect(shown(page)).toHaveAttribute("data-photo", from[0].id)
		const previous = section(page).getByRole("button", {
			name: "Previous photograph",
		})
		await previous.tap()
		await expect(shown(page)).toHaveAttribute(
			"data-photo",
			all[of.length - 1].id,
		)
	})

	for (const size of [
		PHONE,
		{ width: 390, height: 664 },
		{ width: 360, height: 640 },
	])
		test(`at half on ${size.width}x${size.height} the line who took it, where and when is clear of the fade, a share-alike picture's credit too`, async ({
			page,
		}) => {
			await page.setViewportSize(size)
			for (const [world, id] of [
				["mars", "mars-earth-evening-star"],
				["67p", "67p-two-lobes"],
			] as const) {
				await ready(page, `focus=${world}&photo=${id}`)
				await restsAt(page, "half")
				await expect(shown(page)).toHaveAttribute("data-photo", id)
				const clear = await page
					.getByTestId("sheet-content")
					.evaluate((area) => {
						const fade = area.hasAttribute("data-sheet-more")
							? 1.5 *
								parseFloat(getComputedStyle(document.documentElement).fontSize)
							: 0
						return area.getBoundingClientRect().bottom - fade
					})
				const box = async (testId: string) =>
					(await section(page).getByTestId(testId).boundingBox())!
				const line = await box("photo-origin")
				expect(line.y + line.height, id).toBeLessThanOrEqual(clear)
				const picture = (await shown(page).boundingBox())!
				const credit = await box("photo-short-credit")
				if (world === "67p") {
					expect(credit.y).toBeGreaterThanOrEqual(
						picture.y + picture.height - 1,
					)
					expect(credit.y + credit.height).toBeLessThan(line.y)
				}
				// the buttons are on the picture, none over another
				expect(await smallControls(page)).toEqual([])
				const buttons = await Promise.all(
					[
						"Previous photograph",
						"Next photograph",
						"Show the photograph larger",
					].map(
						async (name) =>
							(await section(page)
								.getByRole("button", { name })
								.boundingBox())!,
					),
				)
				for (const [i, a] of buttons.entries()) {
					expect(a.y).toBeGreaterThanOrEqual(picture.y)
					expect(a.y + a.height).toBeLessThanOrEqual(picture.y + picture.height)
					for (const b of buttons.slice(i + 1))
						expect(
							a.x + a.width <= b.x ||
								b.x + b.width <= a.x ||
								a.y + a.height <= b.y ||
								b.y + b.height <= a.y,
						).toBe(true)
				}
			}
		})

	test("full height has the sentences and the small pictures; small folds them again", async ({
		page,
	}) => {
		await ready(page, `focus=mars&photo=${SUNSET}`)
		await restsAt(page, "half")
		await expect(shown(page)).toHaveAttribute("data-photo", SUNSET)
		const handle = page.getByTestId("sheet-handle")
		await handle.tap()
		await restsAt(page, "full")
		await expect(section(page).getByTestId("photo-caption")).toBeInViewport({
			ratio: 1,
		})
		await expect(section(page).getByTestId("photo-row")).toBeInViewport()
		expect(await smallControls(page)).toEqual([])
		await handle.tap()
		await restsAt(page, "small")
		await expect(section(page)).toHaveCount(0)
		await expect.poll(() => inAddress(page)).toBeNull()
		// up again on what it showed
		await handle.tap()
		await restsAt(page, "half")
		await expect(shown(page)).toHaveAttribute("data-photo", SUNSET)
	})

	test("a sideways swipe over the photograph changes world, and the sheet stays usable", async ({
		page,
	}) => {
		await ready(page, `focus=mars&photo=${SUNSET}`)
		await restsAt(page, "half")
		const box = (await shown(page).boundingBox())!
		const middle = { x: box.x + box.width / 2, y: box.y + 60 }
		await drag(page, middle, { dx: -150 })
		await expect.poll(() => focusId(page)).toBe("jupiter")
		await expect(card(page)).toHaveAttribute("data-card-body", "jupiter")
		await expect(section(page).locator(`[data-photo=${SUNSET}]`)).toHaveCount(0)
		await expect.poll(() => inAddress(page)).not.toBe(SUNSET)
		await cameraAtRest(page)
		const at = (await card(page).getByRole("heading").first().boundingBox())!
		await drag(page, { x: at.x + 20, y: at.y + 10 }, { dx: 150 })
		// back on Mars the choice still holds
		await expect.poll(() => focusId(page)).toBe("mars")
		await restsAt(page, "half")
		await expect(shown(page)).toHaveAttribute("data-photo", SUNSET)
		await cameraAtRest(page)
		// this card came open, it was never small: the handle still goes up before it folds
		await page.getByTestId("sheet-handle").tap()
		await restsAt(page, "full")
		// a pull down folds the card, it does not close it
		const handle = (await page.getByTestId("sheet-handle").boundingBox())!
		const content = (await page.getByTestId("sheet-content").boundingBox())!
		await drag(
			page,
			{ x: handle.x + handle.width / 2, y: handle.y + handle.height / 2 },
			{ dy: content.height - 110 },
		)
		await restsAt(page, "small")
		await expect(card(page)).toBeVisible()
	})

	test("a spacecraft's card: a tap raises the sheet to its photographs, the next one goes back to its facts", async ({
		page,
	}) => {
		const facts = craftCard(page).locator("dl")
		await ready(page, "craft=voyager1")
		await restsAt(page, "small")
		await opener(page).tap()
		await restsAt(page, "half")
		await expect(section(page).getByTestId("photo-place")).toHaveText(
			`1 / ${countOf("voyager1") + takenBy("voyager1")}`,
		)
		// the picture, its title and its line above the sheet's foot, as on a world's card
		const foot = await page
			.getByTestId("sheet-content")
			.evaluate((element) => element.getBoundingClientRect().bottom)
		const line = (await section(page)
			.getByTestId("photo-origin")
			.boundingBox())!
		expect(line.y + line.height).toBeLessThan(foot)
		expect(await smallControls(page)).toEqual([])
		// no arrow on this card: the small picture is the way back to the facts, the sheet stays up
		await opener(page).tap()
		await expect(section(page)).toHaveCount(0)
		await expect(facts).toBeInViewport()
		await restsAt(page, "half")
	})

	test("the large photograph fills the phone", async ({ page }) => {
		await ready(page, `focus=mars&photo=${SUNSET}`)
		await restsAt(page, "half")
		await section(page).getByTestId("photo-larger").tap()
		const dialog = page.getByRole("dialog")
		await expect
			.poll(async () => (await dialog.boundingBox())?.width)
			.toBe(PHONE.width)
		expect(await smallControls(page)).toEqual([])
		await dialog.getByRole("button", { name: "Close the photograph" }).tap()
		await expect(dialog).toHaveCount(0)
		await expect(shown(page)).toHaveAttribute("data-photo", SUNSET)
	})
})
