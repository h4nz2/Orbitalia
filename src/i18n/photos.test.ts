/**
 * The contract of the photographs' words (#77): every photograph, place and maker of
 * src/data/photos.json has its words in every locale, and nothing else is listed. Simple texts
 * are held to the rules of #51 in simpleLevel.test.ts.
 */
import { describe, expect, it } from "vitest"

import { photos } from "@/data/photos"
import photosJson from "@/data/photos.json"
import type { Photo } from "@/data/photosSchema"
import { spacecraftById } from "@/data/spacecraft"

import { LOCALES, READING_LEVELS } from "./catalog"
import { createI18n } from "./core"
import {
	PhotoContentFile,
	loadPhotos,
	photoContent,
	photoMaker,
	photoOrigin,
	photoPlaceName,
	photoSubjectName,
	photoText,
	photosReady,
} from "./photos"

// a German reader needs German and English, and gets nothing else
const readyAtFirst = photosReady(["de", "en"])
await loadPhotos(["en"])
const english = photoContent.get("en")!
const afterEnglish = {
	locales: [...photoContent.keys()],
	english: photosReady(["en"]),
}
await loadPhotos(LOCALES)

const makerIds = [
	...new Set(
		photos
			.map((photo) => photo.taken.by)
			.filter((by) => !spacecraftById.has(by)),
	),
].sort()
const placeIds = photosJson.places.map((place) => place.id).sort()
/** Which keys and reading levels a value has. */
const shape = (value: unknown): unknown =>
	value !== null && typeof value === "object"
		? Object.fromEntries(
				Object.entries(value)
					.sort(([a], [b]) => a.localeCompare(b))
					.map(([key, inner]) => [key, shape(inner)]),
			)
		: typeof value

describe.each(LOCALES)("the photographs' words, locale %s", (locale) => {
	const file = photoContent.get(locale)

	it("exist and match the schema", () => {
		expect(file, `src/locales/${locale}/photos.json is missing`).toBeDefined()
		const result = PhotoContentFile.safeParse(file)
		expect(result.success ? [] : result.error.issues).toEqual([])
	})

	it("cover every photograph and nothing else (a dot may do without)", () => {
		const written = Object.keys(file?.photos ?? {})
		const known = new Set(photos.map((photo) => photo.id))
		expect(written.filter((id) => !known.has(id))).toEqual([])
		expect(
			photos
				.filter((photo) => photo.kind !== "dot" && !written.includes(photo.id))
				.map((photo) => photo.id),
		).toEqual([])
	})

	it("name exactly the places and the makers in use", () => {
		expect(Object.keys(file?.places ?? {}).sort()).toEqual(placeIds)
		expect(Object.keys(file?.makers ?? {}).sort()).toEqual(makerIds)
	})

	it("name every mark that points at no world", () => {
		for (const photo of photos) {
			const named = Object.keys(file?.photos[photo.id]?.marks ?? {})
			const marks = photo.marks ?? []
			const nameless = marks.filter((mark) => mark.body === undefined)
			for (const mark of nameless) expect(named, photo.id).toContain(mark.key)
			const keys = marks.map((mark) => mark.key)
			for (const key of named) expect(keys, photo.id).toContain(key)
		}
	})

	it("mirror English: the same keys and reading levels", () => {
		expect(shape(file)).toEqual(shape(english))
	})

	it("say something at every reading level, a dot of light too", () => {
		for (const readingLevel of READING_LEVELS) {
			const i18n = createI18n({ locale, readingLevel })
			for (const photo of photos) {
				const text = photoText(photo, i18n)
				expect(text.title, photo.id).not.toBe(photo.id)
				expect(text.title, photo.id).not.toMatch(/\.$/)
				expect(text.caption.length, photo.id).toBeGreaterThan(20)
				expect(text.alt.length, photo.id).toBeGreaterThan(10)
			}
		}
	})
})

const dot: Photo = {
	...photos.find(({ id }) => id === "mars-hubble")!,
	id: "phobos-made-up-dot",
	subject: "phobos",
	kind: "dot",
	taken: { by: "voyager2", date: "2003-02-05", precision: "day" },
	marks: [
		{ key: "it", body: "phobos", x: 10, y: 20 },
		{ key: "craft", body: "craft:juno", x: 30, y: 40 },
	],
}

describe("a dot without words of its own", () => {
	it("gets them from its name, the instrument and the year", () => {
		const text = photoText(dot, createI18n({ locale: "en" }))
		expect(text.title).toBe("Phobos, a dot of light")
		expect(text.caption).toContain("Phobos is only a point of light")
		// the year as a year, not as the quantity 2,003
		expect(text.caption).toContain("Taken by: Voyager 2, 2003.")
		expect(text.alt).toContain("Phobos")
	})

	it("leaves the year out where the agency gives none", () => {
		for (const locale of LOCALES) {
			const text = photoText(
				{ ...dot, taken: { by: "voyager2" } },
				createI18n({ locale }),
			)
			expect(text.caption, locale).toContain("Voyager 2")
			expect(text.caption, locale).not.toMatch(/none|[,(] *[.)]/)
		}
	})

	it("has no year at the simple level, in any language", () => {
		for (const locale of LOCALES) {
			const text = photoText(
				dot,
				createI18n({ locale, readingLevel: "simple" }),
			)
			for (const words of [text.title, text.caption, text.alt]) {
				expect(words, locale).not.toMatch(/2003|photos\.dot/)
				expect(words, locale).not.toBe("")
			}
		}
	})

	it("names its marks after the worlds and craft they point at", () => {
		const { marks } = photoText(dot, createI18n({ locale: "en" }))
		expect(marks).toEqual([
			{ key: "it", name: "Phobos", x: 10, y: 20 },
			{ key: "craft", name: "Juno", x: 30, y: 40 },
		])
	})
})

describe("photoText", () => {
	const byId = (id: string) => photos.find((photo) => photo.id === id)!

	it("reads the words at the reading level", () => {
		const sunset = byId("mars-gusev-sunset")
		const standard = photoText(sunset, createI18n({ locale: "en" }))
		const simple = photoText(
			sunset,
			createI18n({ locale: "en", readingLevel: "simple" }),
		)
		expect(standard.title).toBe("Sunset over Gusev Crater")
		expect(standard.caption).toContain("489th")
		expect(simple.caption).not.toContain("489th")
		// a field written once serves every level
		expect(simple.title).toBe(standard.title)
	})

	it("names a mark after the world in the reader's language", () => {
		const evening = byId("mars-earth-evening-star")
		const { marks } = photoText(evening, createI18n({ locale: "de" }))
		expect(marks[0]).toMatchObject({ key: "earth", name: "Erde" })
	})
})

describe("photoOrigin", () => {
	const at = (changes: Partial<Photo>, locale = "en") =>
		photoOrigin(
			{ ...photos.find(({ id }) => id === "mars-hubble")!, ...changes },
			createI18n({ locale }),
		)

	it("says who, where and when, as parts", () => {
		const sunset = photos.find((photo) => photo.id === "mars-blue-sunset")!
		expect(photoOrigin(sunset, createI18n({ locale: "en" }))).toEqual({
			who: { name: "Curiosity rover" },
			where: { placeId: "gale-crater", name: "Gale Crater" },
			when: {
				text: "April 15, 2015",
				dateTime: "2015-04-15",
				precision: "day",
			},
		})
	})

	it("links one of the app's ten craft, and only those", () => {
		expect(at({ taken: { by: "juno" } }).who).toEqual({
			name: "Juno",
			craftId: "juno",
		})
		expect(at({}).who).toEqual({ name: "Hubble Space Telescope" })
	})

	it("leaves out a place or a date the picture has none of", () => {
		const origin = at({ taken: { by: "hubble" } })
		expect(Object.keys(origin)).toEqual(["who"])
	})

	it("writes the date as precisely as it is known, in every language", () => {
		const when = (date: string, precision: "month" | "year", locale: string) =>
			at({ taken: { by: "hubble", date, precision } }, locale).when?.text
		expect(when("2015-04", "month", "en")).toBe("April 2015")
		expect(when("2015-04", "month", "cs")).toBe("duben 2015")
		for (const locale of LOCALES)
			expect(when("1980", "year", locale)).toBe("1980")
	})
})

describe("loading", () => {
	it("fetches the catalogue and the words of the reader's languages only", () => {
		expect(readyAtFirst).toBe(false)
		expect(afterEnglish).toEqual({ locales: ["en"], english: true })
	})

	it("has every locale's words once they were asked for", () => {
		for (const locale of LOCALES)
			expect(photosReady(createI18n({ locale }).chain), locale).toBe(true)
	})
})

describe("names", () => {
	const i18n = createI18n({ locale: "en" })
	it("fall back to the id for what nobody named", () => {
		expect(photoPlaceName("atlantis", i18n)).toBe("atlantis")
		expect(photoMaker("sputnik", i18n)).toEqual({ name: "sputnik" })
	})
	it("find a world and a craft by their subject ids", () => {
		expect(photoSubjectName("juno", i18n)).toBe("Juno")
		expect(photoSubjectName("craft:juno", i18n)).toBe("Juno")
		expect(photoSubjectName("jwst", i18n)).toBe("James Webb Space Telescope")
	})
})
