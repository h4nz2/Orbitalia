/**
 * Waits until a whole screen has come to rest, whatever its link opened: for
 * what looks at a screen as it stands (../overlap.spec.ts reads its boxes,
 * ../shots/ takes its picture). A spec about one feature waits for that
 * feature instead (./scene.ts, ./hud.ts).
 */
import { pageInPlace } from "./hud"
import { layoutAtRest, namesAtRest } from "./overlap"
import { cameraAtRest } from "./scene"
import { expect, type Page } from "./test"

/** The longest any one wait may take (set it as the page's default timeout). */
export const WAIT_MS = 20_000

/** A clock faster than this moves the names too fast to judge in one look. */
const FAST_WARP = 3600

/** Holds the opening on its first caption (Space or the card's pause; ← back to it if it moved on). */
async function firstCaption(page: Page) {
	const card = page.getByTestId("intro")
	await card.waitFor({ timeout: 60_000 })
	await page.getByTestId("intro-pause").click()
	await expect(card).toHaveAttribute("data-paused", "true")
	const until = Date.now() + WAIT_MS
	while ((await card.getAttribute("data-beat")) !== "earth") {
		if (Date.now() > until)
			throw new Error("the opening never went back to its first caption")
		await page.keyboard.press("ArrowLeft")
	}
}

/** The quick look holds still on its first step: its autoplay off (Back to the first step if it moved on). */
export async function quickLookHeld(page: Page) {
	const auto = page.getByTestId("quick-look-auto")
	await auto.waitFor({ timeout: 60_000 })
	if ((await auto.getAttribute("aria-pressed")) === "true") await auto.click()
	await expect(auto).toHaveAttribute("aria-pressed", "false")
	const count = page.getByTestId("quick-look-count")
	const until = Date.now() + WAIT_MS
	while (!/^1\D/.test((await count.textContent()) ?? "")) {
		if (Date.now() > until)
			throw new Error("the quick look never went back to its first step")
		await quickLookButton(page, "first").click()
	}
}

/** The quick look's Back (`first`) or Next (`last`), at its foot. */
export const quickLookButton = (page: Page, which: "first" | "last") =>
	page.getByTestId("quick-look").locator("[data-sheet-footer] button")[which]()

const HOLD: Record<string, (page: Page) => Promise<void>> = {
	"intro=play": firstCaption,
	"look=play": quickLookHeld,
	// the card opens on a photograph once the catalogue has loaded (#78)
	"photo=": (page) => page.getByTestId("card-photographs").waitFor(),
}

/**
 * What to do as soon as a link's page is up, before `settled`: a link that
 * plays something on its own is held still first, so it is the same screen
 * every time. Undefined for a link that comes to rest by itself.
 */
export const holdFor = (url: string) =>
	Object.entries(HOLD).find(([part]) => url.includes(part))?.[1]

/**
 * The page's entrance (`FadeInOutUp`: up 40 px and in from transparent over
 * 2.5 s, as every page opens) is put at its end at once: a look judges
 * where the page comes to rest, and the slide alone would be most of each
 * screen's time. Its end is exactly what the slide leaves behind
 * (`GSAPAnimation/AnimateInOut.tsx`): `translate(0px, 0px)` on its wrapper,
 * the one outside every `main` (still a containing block for the page's
 * fixed parts), and `overflow: auto` on every `main`. An init script.
 */
export const inPlaceAtOnce = () =>
	document.addEventListener("DOMContentLoaded", () => {
		const style = document.createElement("style")
		style.textContent = [
			"div:has(> main):not(main *) { transform: translate(0px, 0px) !important; opacity: 1 !important; }",
			"main { overflow: auto !important; }",
		].join("\n")
		document.head.append(style)
	})

/** Every finite CSS animation and transition has ended (a sheet's snap, a fade, a menu's entrance). */
const animationsDone = (page: Page) =>
	page.waitForFunction(
		() =>
			document.getAnimations().every((animation) => {
				const end = animation.effect?.getComputedTiming().endTime
				return (
					animation.playState !== "running" ||
					end === undefined ||
					!Number.isFinite(Number(end))
				)
			}),
		null,
		{ timeout: WAIT_MS },
	)

/** Whether the clock runs fast enough to move the names between two looks. */
export const runsFast = (page: Page) =>
	page.evaluate((fast) => {
		const state = window.__orbitalia?.store.getState()
		return (
			state !== undefined && !state.paused && Math.abs(state.timeWarp) > fast
		)
	}, FAST_WARP)

/** Stops the clock (the store's pause, as the time bar's button does) and waits until the names stand still. */
export async function stopClock(page: Page) {
	await page.evaluate(() =>
		window.__orbitalia?.store.getState().setPaused(true),
	)
	await layoutAtRest(page)
	await namesAtRest(page)
}

/**
 * Waits until the screen `url` opened has settled: the scene and the camera at
 * rest, the page in place, every fade over, the names placed (but under a fast
 * clock, which moves them on: `runsFast`, `stopClock`). `moving`: a moment that
 * passes, looked at as soon as it is there, not when the scene rests.
 */
export async function settled(
	page: Page,
	{ url, moving = false }: { url: string; moving?: boolean },
) {
	const solar = new URL(url, "http://x").pathname === "/solar_system"
	if (solar) {
		await page.waitForFunction(() => window.__orbitalia !== undefined, null, {
			timeout: 60_000,
		})
		if (!moving) await cameraAtRest(page)
	}
	// the page is up (every page but help has the help button, under More on a phone) and nothing is still loading
	await page.waitForFunction(
		() =>
			document.querySelector(
				"[data-testid=help-button], [data-testid=more-menu], [data-testid=help-page]",
			) !== null &&
			[...document.querySelectorAll(".mantine-Loader-root")].every(
				(loader) => !loader.checkVisibility(),
			),
		null,
		{ timeout: 60_000 },
	)
	await pageInPlace(page)
	await page.evaluate(() => document.fonts.ready.then(() => undefined))
	await animationsDone(page)
	if (moving) return
	await layoutAtRest(page)
	// last: the names keep out from under the panels as they now stand
	if (solar && !(await runsFast(page))) await namesAtRest(page)
}
