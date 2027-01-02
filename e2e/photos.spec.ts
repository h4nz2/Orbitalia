/**
 * Photographs from NASA's and ESA's servers (#77): nothing is asked of anybody else's server
 * until a world is selected or approached, and the help page credits every picture. That a blocked
 * picture leaves no hole is tested where pictures are shown (#78, #79).
 */
import {
	blockPhotoHosts,
	photoCatalogue,
	watchForeignRequests,
	watchPhotoRequests,
} from "./support/photos"
import { cameraAtRest } from "./support/scene"
import { expect, test, type Page } from "./support/test"

const thumb = photoCatalogue.photos[0].source.sizes.thumb

/** How many of the scripts the page loads hold the catalogue, and how many a language's words. */
const watchPhotoScripts = (page: Page) => {
	const bodies: Promise<string>[] = []
	page.on("response", (response) => {
		if (response.request().resourceType() === "script")
			bodies.push(response.text().catch(() => ""))
	})
	return async () => {
		const scripts = await Promise.all(bodies)
		return {
			catalogue: scripts.filter((script) => script.includes(thumb.url)).length,
			// the key of a place's name: in the catalogue the place is a value
			words: scripts.filter((script) =>
				/["'`]gale-crater["'`]\]?:/.test(script),
			).length,
		}
	}
}

/** Puts a picture on the page and says how it went: its pixels, or that it failed. */
const load = (page: Page, url: string) =>
	page.evaluate(
		(src) =>
			new Promise<{ width: number; height: number } | "failed">((done) => {
				const image = new Image()
				image.onload = () =>
					done({ width: image.naturalWidth, height: image.naturalHeight })
				image.onerror = () => done("failed")
				image.src = src
			}),
		url,
	)

test("the overview asks nobody else's server for anything, and loads no catalogue of photographs", async ({
	page,
	baseURL,
}) => {
	const foreign = watchForeignRequests(page, baseURL!)
	const scripts = watchPhotoScripts(page)
	await page.goto("/solar_system?lang=en")
	await page.waitForFunction(() => window.__orbitalia !== undefined)
	await cameraAtRest(page)
	await page.waitForLoadState("networkidle")
	expect(foreign).toEqual([])
	expect(await scripts()).toEqual({ catalogue: 0, words: 0 })
})

test("the help page lists every photograph with its credit and licence", async ({
	page,
	baseURL,
}) => {
	const foreign = watchForeignRequests(page, baseURL!)
	const scripts = watchPhotoScripts(page)
	await page.goto("/help?lang=en&topic=credits")
	const group = page.locator("[data-credits=photos]")
	await expect(group).toContainText(
		"straight from NASA’s and ESA’s servers when you fly close to a world or open its photographs",
	)
	// every row is in the page, also while a long list is folded
	await expect(group.locator("li")).toHaveCount(photoCatalogue.photos.length)
	const folded = group.locator("summary")
	if ((await folded.count()) > 0) await folded.click()
	const hubble = group.locator("[data-credit=photo-mars-hubble]")
	await expect(hubble).toContainText("Mars through a telescope")
	await expect(hubble).toContainText("J. Bell (ASU), and M. Wolff")
	await expect(
		hubble.getByRole("link", { name: "Mars through a telescope" }),
	).toHaveAttribute("href", "https://esahubble.org/images/heic1609a/")
	await expect(
		hubble.getByRole("link", { name: "Licence: CC BY 4.0" }),
	).toHaveAttribute("href", "https://esahubble.org/copyright/")
	// the list names the pictures, it does not load them
	expect(foreign).toEqual([])
	// the catalogue came with its English words, and with no other language's
	expect(await scripts()).toEqual({ catalogue: 1, words: 1 })
})

test.describe("the tests' image servers", () => {
	test("answer with a placeholder in the recorded shape, in every browser context", async ({
		page,
		browser,
	}) => {
		const other = await browser.newContext()
		for (const where of [page, await other.newPage()]) {
			await where.goto("/help?lang=en")
			const asked = watchPhotoRequests(where)
			const size = await load(where, thumb.url)
			expect(size).not.toBe("failed")
			const { width, height } = size as { width: number; height: number }
			expect(width / height).toBeCloseTo(thumb.width / thumb.height, 1)
			expect(asked).toEqual([thumb.url])
			// what the catalogue does not have is not there
			expect(await load(where, "https://images-assets.nasa.gov/none.jpg")).toBe(
				"failed",
			)
		}
		await other.close()
	})

	test("can be blocked", async ({ page }) => {
		await blockPhotoHosts(page)
		await page.goto("/help?lang=en")
		expect(await load(page, thumb.url)).toBe("failed")
	})
})
