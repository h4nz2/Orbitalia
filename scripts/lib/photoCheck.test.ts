/** The rules of `pnpm check:photos` (#77), on made-up answers: no test asks the network. */
import { describe, expect, it } from "vitest"

import type { PhotoEntry } from "../../src/data/photosSchema"

import {
	contradiction,
	licenceStands,
	licenceUrlOf,
	mapLimited,
	nasaCreditText,
	plainText,
	selectPhotos,
	sizeProblems,
	sizeUrls,
} from "./photoCheck"

const recorded = {
	url: "https://images-assets.nasa.gov/a.jpg",
	width: 640,
	height: 480,
	bytes: 40_000,
}
const answer = {
	status: 206,
	type: "image/jpeg",
	bytes: 40_000,
	width: 640,
	height: 480,
}

describe("sizeProblems", () => {
	it("is content with the recorded picture, packed a little differently", () => {
		expect(sizeProblems("thumb", recorded, answer)).toEqual([])
		expect(
			sizeProblems("thumb", recorded, {
				...answer,
				status: 200,
				bytes: 43_900,
			}),
		).toEqual([])
	})

	it("reports a picture that is gone, or is no picture", () => {
		expect(sizeProblems("view", recorded, { ...answer, status: 404 })).toEqual([
			"view: HTTP 404 (https://images-assets.nasa.gov/a.jpg)",
		])
		expect(
			sizeProblems("view", recorded, { ...answer, type: "text/html" }),
		).toEqual(["view: not an image but text/html"])
		expect(
			sizeProblems("view", recorded, {
				...answer,
				width: undefined,
				height: undefined,
			}),
		).toEqual(["view: cannot be read as an image"])
		expect(
			sizeProblems("view", recorded, { ...answer, height: undefined }),
		).toEqual(["view: cannot be read as an image"])
	})

	it("lets a copy science.nasa.gov makes on request weigh what it likes, not change its pixels", () => {
		const science = "https://assets.science.nasa.gov/dynamicimage/bennu.jpg"
		const resized = { ...recorded, url: `${science}?w=640` }
		const heavier = { ...answer, bytes: 60_000 }
		expect(sizeProblems("thumb", resized, heavier)).toEqual([])
		expect(
			sizeProblems("thumb", resized, { ...heavier, width: 320 }),
		).toHaveLength(1)
		expect(
			sizeProblems("thumb", { ...recorded, url: science }, heavier),
		).toHaveLength(1)
	})

	it("reports other pixels, another file size and a thumbnail over the limit", () => {
		expect(sizeProblems("full", recorded, { ...answer, width: 641 })).toEqual([
			"full: 641×480 px, recorded 640×480",
		])
		expect(
			sizeProblems("full", recorded, { ...answer, bytes: 45_000 }),
		).toHaveLength(1)
		expect(
			sizeProblems(
				"thumb",
				{ ...recorded, bytes: 99_000 },
				{ ...answer, bytes: 100_500 },
			),
		).toEqual(["thumb: 100500 bytes, more than the limit of 100000"])
	})
})

describe("the licence line", () => {
	it("reads a page as text", () => {
		expect(
			plainText(
				"<style>p{}</style><p>Credit:&nbsp;NASA &amp; <a href='#'>ESA</a>,\n\tJ.&#32;Bell &#x28;ASU&#41;</p><script>x</script>",
			),
		).toBe("Credit: NASA & ESA , J. Bell (ASU)")
		expect(plainText("&unknown; &#99999999;")).toBe("&unknown; &#99999999;")
	})

	it("is found whatever markup and spaces surround it", () => {
		const page = "<div><p>NASA, ESA, and <b>M. Wolff</b> (SSI)</p></div>"
		expect(licenceStands("NASA, ESA, and M. Wolff (SSI)", page)).toBe(true)
		expect(licenceStands("NASA, ESA, and J. Bell (ASU)", page)).toBe(false)
	})

	it("does not stand as a part of a credit that has grown", () => {
		const line = "NASA/JPL-Caltech/SwRI/MSSS"
		for (const grown of [
			`${line}/Gerald Eichstädt`,
			`${line} / Gerald Eichstädt`,
			`${line} & Gerald Eichstädt`,
			`${line} and Gerald Eichstädt`,
			`${line}, and Gerald Eichstädt`,
			`${line}2`,
			`Gerald Eichstädt/${line}`,
		])
			expect(licenceStands(line, `Credit: ${grown}`), grown).toBe(false)
		expect(licenceStands("NASA/JPL", "NASA/JPL-Caltech")).toBe(false)
		for (const same of [
			`Credit: ${line}`,
			`Credit: ${line}. It shows Jupiter.`,
			`${line} and processed on Earth`,
			`${line}/A. Person, and elsewhere ${line}`,
		])
			expect(licenceStands(line, same), same).toBe(true)
	})

	it("is read from NASA's record, or from the ESA page itself", () => {
		const page = "https://esahubble.org/images/heic1609a/"
		expect(licenceUrlOf({ library: "esa-hubble", id: "heic1609a", page })).toBe(
			page,
		)
		expect(
			licenceUrlOf({
				library: "nasa-images",
				id: "a b",
				page: "https://images.nasa.gov/details/a%20b",
			}),
		).toBe("https://images-api.nasa.gov/search?nasa_id=a%20b")
	})

	it("is looked for in the credit and the caption of the right picture", () => {
		const item = (nasa_id: string, secondary_creator?: string) => ({
			data: [{ nasa_id, secondary_creator, description: "A volcano." }],
		})
		const found = { collection: { items: [item("PIA1", "x"), item("PIA2")] } }
		expect(nasaCreditText(found, "PIA1")).toBe("x\nA volcano.")
		expect(nasaCreditText(found, "PIA2")).toBe("A volcano.")
		expect(nasaCreditText(found, "PIA3")).toBeUndefined()
		// an old picture without a credit line still names its centre
		const old = {
			collection: { items: [{ data: [{ nasa_id: "sts1", center: "JSC" }] }] },
		}
		expect(nasaCreditText(old, "sts1")).toBe("JSC")
		expect(nasaCreditText({}, "PIA1")).toBeUndefined()
	})
})

describe("contradiction", () => {
	it("finds another licence at the end of a caption", () => {
		const juno =
			"Credits: Enhanced image by Gerald Eichstädt and Sean Doran (CC BY-NC-SA) based on images provided courtesy of NASA/JPL-Caltech/SwRI/MSSS"
		expect(contradiction("Public domain", juno)).toBe("BY-NC-SA")
		expect(contradiction("CC BY 3.0", juno)).toBe("BY-NC-SA")
		expect(
			contradiction("Public domain", "Image processing by A. Person CC BY 3.0"),
		).toBe("CC BY 3.0")
		expect(contradiction("Public domain", "Image © A. Person")).toBe("©")
	})

	it.each([
		["CC BY 4.0", "Processing by A. Person, CC BY-SA 4.0", "CC BY-SA 4.0"],
		["CC BY-SA 4.0", "Processing by A. Person, CC BY 4.0", "CC BY 4.0"],
		["CC BY 4.0", "Processing by A. Person, CC BY 3.0", "CC BY 3.0"],
		["CC BY 4.0", "Processing by A. Person, CC-BY-SA", "CC-BY-SA"],
		["CC0", "Processing by A. Person, CC BY 4.0", "CC BY 4.0"],
		["Public domain", "Processing by A. Person, CC0", "CC0"],
		[
			"CC BY 3.0",
			"Under the Creative Commons Attribution-ShareAlike 3.0 licence",
			"Creative Commons Attribution-ShareAlike 3.0",
		],
		[
			"CC BY 3.0",
			'By A. Person (<a href="https://creativecommons.org/licenses/by-sa/3.0/">licence</a>)',
			"creativecommons.org/licenses/by-sa/3.0",
		],
	] as const)("finds that %s is not “%s”", (licence, caption, found) => {
		expect(contradiction(licence, caption)).toBe(found)
	})

	it("is content with the recorded licence, however the caption writes it", () => {
		for (const caption of [
			"CC BY 4.0",
			"CC-BY 4.0",
			"CC BY",
			"Creative Commons Attribution 4.0 International",
			'<a href="https://creativecommons.org/licenses/by/4.0/">licence</a>',
		])
			expect(contradiction("CC BY 4.0", caption), caption).toBeUndefined()
		expect(
			contradiction("CC BY-SA 3.0 IGO", "ESA, CC BY-SA 3.0 IGO"),
		).toBeUndefined()
	})

	it("has nothing to say about a plain credit or the recorded licence", () => {
		expect(
			contradiction("Public domain", "NASA/JPL. Seen by the orbiter."),
		).toBeUndefined()
		expect(
			contradiction("CC BY 3.0", "Processing by A. Person CC BY 3.0"),
		).toBeUndefined()
	})
})

describe("going through the catalogue", () => {
	const photos = [
		{ id: "mars-a", subject: "mars", source: { id: "PIA1" } },
		{ id: "io-a", subject: "io", source: { id: "PIA2" } },
	] as unknown as PhotoEntry[]

	it("takes all of it, or what the arguments name", () => {
		expect(selectPhotos(photos, []).chosen).toHaveLength(2)
		for (const name of ["mars", "mars-a", "PIA1"])
			expect(selectPhotos(photos, [name]).chosen).toEqual([photos[0]])
		expect(selectPhotos(photos, ["io", "nemesis"])).toEqual({
			chosen: [photos[1]],
			unknown: ["nemesis"],
		})
	})

	it("asks for a file that serves two sizes once", () => {
		const sizes = {
			thumb: recorded,
			view: { ...recorded, url: "https://images-assets.nasa.gov/b.jpg" },
			full: { ...recorded, url: "https://images-assets.nasa.gov/b.jpg" },
		}
		expect(sizeUrls({ source: { sizes } } as unknown as PhotoEntry)).toEqual([
			"https://images-assets.nasa.gov/a.jpg",
			"https://images-assets.nasa.gov/b.jpg",
		])
	})

	it("never does more at once than allowed, and keeps the order", async () => {
		let running = 0
		let most = 0
		const results = await mapLimited([5, 1, 3, 2, 4], 2, async (n) => {
			most = Math.max(most, ++running)
			await new Promise((done) => {
				setTimeout(done, n)
			})
			running--
			return n * 10
		})
		expect(results).toEqual([50, 10, 30, 20, 40])
		expect(most).toBe(2)
		expect(await mapLimited([], 2, () => Promise.resolve(1))).toEqual([])
	})
})
