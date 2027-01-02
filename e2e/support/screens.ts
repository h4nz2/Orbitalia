/**
 * The screens that are looked at whole: on which devices, and at which
 * address. Shared by the guard against overlaps (../overlap.spec.ts) and the
 * capture tool (../shots/), so that both see the same screens.
 */

const phone = (width: number, height: number) => ({
	viewport: { width, height },
	hasTouch: true,
	isMobile: true,
})

/** Each device as Playwright's `use` options. */
export const DEVICES = {
	"360x640": phone(360, 640),
	"390x844": phone(390, 844),
	"1366x768": {
		viewport: { width: 1366, height: 768 },
		hasTouch: false,
		isMobile: false,
	},
}

export type Size = keyof typeof DEVICES

/**
 * A date for the links that bring none, so the planets and their names stand
 * in the same places every day (24 Oct 2026).
 */
const PINNED_JD = "2461337.5"

/** The address that opens a link in a language, and at a reading level if one is given. */
export function address(
	link: string,
	{ lang, reading }: { lang: string; reading?: string },
): string {
	const url = new URL(link, "http://x")
	if (url.pathname === "/solar_system" && !url.searchParams.has("t"))
		url.searchParams.set("t", PINNED_JD)
	url.searchParams.set("lang", lang)
	if (reading !== undefined) url.searchParams.set("reading", reading)
	return `${url.pathname}${url.search}${url.hash}`
}
