/**
 * The guard of the photographs (#77): data/photos.json is complete and on the allow-lists, and
 * every world and every craft has a photograph, a reason why not, or is still pending. Nothing
 * here asks the network.
 */
import { describe, expect, it } from "vitest"

import { readFileSync } from "node:fs"

import builtJson from "../../src/data/photos.json"
import {
	FULL_MAX_BYTES,
	PHOTO_HOSTS,
	PHOTO_LICENCES,
	PHOTO_SIZES,
	THUMB_MAX_BYTES,
	PhotoEntry,
	PhotosFile,
	type PhotosSourceFile,
} from "../../src/data/photosSchema"
import {
	SHARED_SUBJECT_IDS,
	craftOfSubject,
	craftSubject,
} from "../../src/data/photoSubjects"
import bodiesJson from "../../src/data/bodies.json"

import { appPhotos, buildPhotos, parsePhotos, photoProblems } from "./photos"

const readJson = (path: string): unknown =>
	JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"))

const record = readJson("../../data/photos.json")
const craftIds = (
	readJson("../../data/spacecraft.json") as { craft: { id: string }[] }
).craft.map((craft) => craft.id)
const bodyIds = bodiesJson.map((body) => body.id)

const size = (name: string, width: number, bytes: number) => ({
	url: `https://images-assets.nasa.gov/image/PIA1/PIA1~${name}.jpg`,
	width,
	height: width,
	bytes,
})
const photo = {
	id: "vesta-whole",
	subject: "vesta",
	view: "of",
	kind: "photo",
	source: {
		library: "nasa-images",
		id: "PIA1",
		page: "https://images.nasa.gov/details/PIA1",
		sizes: {
			thumb: size("thumb", 640, 40_000),
			view: size("medium", 1280, 90_000),
			full: size("orig", 4000, 2_000_000),
		},
	},
	credit: "NASA/JPL-Caltech",
	short: "NASA/JPL-Caltech",
	licence: "Public domain",
	licenceUrl: "https://www.nasa.gov/",
	licenceLine: "NASA/JPL-Caltech",
	taken: { by: "dawn", date: "2011-07-24", precision: "day" },
	fit: "whole",
} satisfies PhotoEntry
const esa = {
	...photo,
	source: {
		library: "esa",
		id: "1",
		page: "https://www.esa.int/ESA_Multimedia/Images/1",
		sizes: {
			thumb: {
				...photo.source.sizes.thumb,
				url: "https://media.esa.int/1.jpg",
			},
			view: { ...photo.source.sizes.view, url: "https://media.esa.int/1.jpg" },
			full: { ...photo.source.sizes.full, url: "https://media.esa.int/1.png" },
		},
	},
	licence: "CC BY-SA 3.0 IGO",
} satisfies PhotoEntry

const problemsOf = (entry: object): string[] => {
	const parsed = PhotoEntry.safeParse(entry)
	return parsed.success
		? []
		: parsed.error.issues.map((issue) => issue.path.join("."))
}

describe("data/photos.json", () => {
	it("is complete: every field, licence, host and size, and every world and craft accounted for", () => {
		const file = parsePhotos(record)
		expect(photoProblems(file, { bodyIds, craftIds })).toEqual([])
	})

	it("uses only the licences and servers on the allow-lists", () => {
		const { photos } = parsePhotos(record)
		expect(photos.length).toBeGreaterThan(0)
		for (const entry of photos) {
			expect([...PHOTO_LICENCES], entry.id).toContain(entry.licence)
			for (const name of PHOTO_SIZES) {
				const { url } = entry.source.sizes[name]
				expect([...PHOTO_HOSTS], entry.id).toContain(new URL(url).hostname)
			}
			expect(entry.source.sizes.thumb.bytes, entry.id).toBeLessThanOrEqual(
				THUMB_MAX_BYTES,
			)
		}
	})

	it("is what src/data/photos.json was built from (else run pnpm build:data)", () => {
		expect(builtJson).toEqual(buildPhotos(record, { bodyIds, craftIds }))
		expect(PhotosFile.safeParse(builtJson).success).toBe(true)
		expect(JSON.stringify(builtJson)).not.toMatch(/licenceLine|"note"|pending/)
	})

	it("keeps the two Junos apart: no other id is a world's and a craft's", () => {
		expect(craftIds.filter((id) => bodyIds.includes(id))).toEqual(
			SHARED_SUBJECT_IDS,
		)
		for (const id of craftIds) expect(craftOfSubject(craftSubject(id))).toBe(id)
		expect(craftSubject("juno")).toBe("craft:juno")
		expect(craftSubject("voyager1")).toBe("voyager1")
	})
})

describe("the record of one photograph", () => {
	it("accepts a complete entry", () => {
		expect(problemsOf(photo)).toEqual([])
		expect(problemsOf(esa)).toEqual([])
	})

	it.each([
		"CC BY-NC 4.0",
		"CC BY-NC-SA 4.0",
		"CC BY-ND 4.0",
		"ESA Standard Licence",
		"public domain",
		"",
	])("refuses the licence “%s”", (licence) => {
		expect(problemsOf({ ...photo, licence })).toEqual(["licence"])
	})

	it("refuses pictures from anywhere but the library's own server", () => {
		const from = (url: string) => ({
			...photo,
			source: {
				...photo.source,
				sizes: {
					...photo.source.sizes,
					view: { ...photo.source.sizes.view, url },
				},
			},
		})
		for (const url of [
			"https://upload.wikimedia.org/vesta.jpg",
			"https://images-assets.nasa.gov.example.com/vesta.jpg",
			"https://cdn.esahubble.org/vesta.jpg",
			"https://science.nasa.gov/vesta.jpg",
		])
			expect(problemsOf(from(url)), url).toEqual(["source.sizes.view.url"])
		expect(
			problemsOf(from("http://images-assets.nasa.gov/vesta.jpg")),
		).not.toEqual([])
		// browsers cannot show a TIFF
		expect(
			problemsOf(from("https://images-assets.nasa.gov/vesta.tif")),
		).not.toEqual([])
		expect(
			problemsOf({
				...photo,
				source: { ...photo.source, page: "https://example.com/PIA1" },
			}),
		).toEqual(["source.page"])
	})

	it("takes a picture of science.nasa.gov from its two servers, with their queries", () => {
		const science = (url: string) => ({
			...photo,
			source: {
				library: "nasa-science",
				id: "bennu",
				page: "https://science.nasa.gov/resource/bennu/",
				sizes: {
					thumb: { ...photo.source.sizes.thumb, url },
					view: { ...photo.source.sizes.view, url },
					full: { ...photo.source.sizes.full, url },
				},
			},
		})
		for (const url of [
			"https://assets.science.nasa.gov/dynamicimage/bennu.png?w=640&h=640",
			"https://science.nasa.gov/wp-content/uploads/2023/11/bennu.jpg",
		])
			expect(problemsOf(science(url)), url).toEqual([])
		expect(
			problemsOf(science("https://science.nasa.gov/bennu.tif?as=.jpg")),
		).not.toEqual([])
	})

	it("refuses a thumbnail or a largest size over its limit", () => {
		const weighing = (which: "thumb" | "full", bytes: number) => {
			const sizes = {
				...photo.source.sizes,
				[which]: { ...photo.source.sizes[which], bytes },
			}
			return problemsOf({ ...photo, source: { ...photo.source, sizes } })
		}
		expect(weighing("thumb", THUMB_MAX_BYTES)).toEqual([])
		expect(weighing("thumb", THUMB_MAX_BYTES + 1)).toEqual([
			"source.sizes.thumb.bytes",
		])
		expect(weighing("full", FULL_MAX_BYTES)).toEqual([])
		expect(weighing("full", FULL_MAX_BYTES + 1)).toEqual([
			"source.sizes.full.bytes",
		])
	})

	it("shows share-alike pictures whole, with nothing drawn into them", () => {
		const marks = [{ key: "spot", x: 10, y: 20 }]
		expect(problemsOf({ ...esa, fit: "crop" })).toEqual(["fit"])
		expect(problemsOf({ ...esa, marks })).toEqual(["marks"])
		expect(problemsOf({ ...esa, focus: { x: 1, y: 1 } })).toEqual(["focus"])
		expect(problemsOf({ ...photo, marks })).toEqual([])
	})

	it("takes a date only as precise as it says, and only a real one", () => {
		const taken = (date: string, precision: string) =>
			problemsOf({ ...photo, taken: { by: "dawn", date, precision } })
		expect(taken("2011-07", "month")).toEqual([])
		expect(taken("2011", "year")).toEqual([])
		expect(taken("2011", "day")).toEqual(["taken.date"])
		expect(taken("2011-07-24", "year")).toEqual(["taken.date"])
		expect(taken("2011-02-30", "day")).toEqual(["taken.date"])
		expect(taken("2011-13", "month")).toEqual(["taken.date"])
	})

	it("takes neither date nor precision where the agency gives none, never one alone", () => {
		const taken = (when: object) =>
			problemsOf({ ...photo, taken: { by: "dawn", ...when } })
		expect(taken({})).toEqual([])
		expect(taken({ date: "2011" })).toEqual(["taken.date"])
		expect(taken({ precision: "year" })).toEqual(["taken.date"])
	})

	it("refuses fields it does not know, and two marks with one key", () => {
		expect(problemsOf({ ...photo, license: "CC0" })).not.toEqual([])
		const mark = { key: "spot", x: 10, y: 20 }
		expect(problemsOf({ ...photo, marks: [mark, mark] })).toEqual(["marks"])
	})

	it("names the entry when it stops the build", () => {
		const broken = { ...photo, licence: "CC BY-NC 4.0" }
		expect(() =>
			parsePhotos({
				asOf: "2027-01-01",
				photos: [broken],
				places: [],
				none: [],
				pending: [],
			}),
		).toThrow(/photos "vesta-whole" licence/)
	})
})

describe("photoProblems", () => {
	const ids = { bodyIds: ["sun", "vesta", "juno"], craftIds: ["juno"] }
	const file = (changes: Partial<PhotosSourceFile> = {}): PhotosSourceFile => ({
		asOf: "2027-01-01",
		photos: [photo],
		places: [],
		none: [{ subject: "juno", reason: "no-free-image", note: "ESO's" }],
		pending: ["sun", "craft:juno"],
		...changes,
	})
	const problems = (changes?: Partial<PhotosSourceFile>) =>
		photoProblems(file(changes), ids).join("\n")

	it("accepts a photograph, a reason or a place on the pending list", () => {
		expect(problems()).toBe("")
	})

	it("takes a picture of the spacecraft Juno beside a reason for the asteroid Juno", () => {
		const craft = { ...photo, id: "juno-clean-room", subject: "craft:juno" }
		expect(problems({ photos: [photo, craft], pending: ["sun"] })).toBe("")
		// written without its prefix it would be the asteroid's, and both halves say so
		const mistaken = problems({
			photos: [photo, { ...craft, subject: "juno" }],
			pending: ["sun"],
		})
		expect(mistaken).toMatch(/none "juno": there is a photograph of it/)
		expect(mistaken).toMatch(/"craft:juno" has no photograph of it/)
	})

	it("asks for a world or craft that is none of the three", () => {
		expect(problems({ pending: ["craft:juno"] })).toMatch(/"sun" has no photo/)
		expect(problems({ pending: ["sun"] })).toMatch(/"craft:juno" has no photo/)
		// a picture from a world is not a picture of it
		expect(problems({ photos: [{ ...photo, view: "from" }] })).toMatch(
			/"vesta" has no photograph of it/,
		)
	})

	it("makes the pending list shrink", () => {
		expect(problems({ pending: ["sun", "craft:juno", "vesta"] })).toMatch(
			/"vesta": it is covered, remove it from pending/,
		)
		expect(problems({ pending: ["sun", "craft:juno", "juno"] })).toMatch(
			/"juno": it is covered, remove it from pending/,
		)
		expect(problems({ pending: ["sun", "craft:juno", "nemesis"] })).toMatch(
			/"nemesis": unknown subject/,
		)
	})

	it("refuses a reason for a world that has a photograph", () => {
		const none = [
			...file().none,
			{ subject: "vesta", reason: "never-photographed" as const, note: "x" },
		]
		expect(problems({ none })).toMatch(/none "vesta": there is a photograph/)
	})

	it("wants the sizes to grow: thumb, view, full", () => {
		const sized = (thumb: number, view: number, full: number) => {
			const { sizes } = photo.source
			return problems({
				photos: [
					{
						...photo,
						source: {
							...photo.source,
							sizes: {
								thumb: { ...sizes.thumb, width: thumb },
								view: { ...sizes.view, width: view },
								full: { ...sizes.full, width: full },
							},
						},
					},
				],
			})
		}
		expect(sized(640, 1280, 4000)).toBe("")
		// a small picture uses one file for two sizes, or for all
		expect(sized(640, 640, 640)).toBe("")
		expect(sized(640, 1280, 600)).toMatch(
			/full \(600 px\) is narrower than view \(1280 px\)/,
		)
		expect(sized(640, 320, 4000)).toMatch(
			/view \(320 px\) is narrower than thumb \(640 px\)/,
		)
	})

	it("finds repeated ids, unknown subjects and marks, and places that do not fit", () => {
		expect(problems({ photos: [photo, photo] })).toMatch(/the id is used twice/)
		expect(
			problems({ photos: [photo, { ...photo, id: "x", subject: "x" }] }),
		).toMatch(/unknown subject "x"/)
		expect(
			problems({
				photos: [{ ...photo, marks: [{ key: "a", body: "x", x: 1, y: 1 }] }],
			}),
		).toMatch(/a mark points at unknown "x"/)
		expect(problems({ photos: [{ ...photo, place: "rheasilvia" }] })).toMatch(
			/unknown place "rheasilvia"/,
		)
		const place = {
			id: "rheasilvia",
			subject: "vesta",
			lat: -75,
			lonEast: 301,
			priority: 1,
			source: "https://planetarynames.wr.usgs.gov/Feature/1",
		}
		expect(problems({ places: [place] })).toMatch(/no photograph uses it/)
		expect(
			problems({
				photos: [{ ...photo, place: "rheasilvia" }],
				places: [{ ...place, subject: "sun" }],
			}),
		).toMatch(/is on sun[\s\S]*sun has no solid ground/)
	})
})

describe("what the build writes", () => {
	const file: PhotosSourceFile = {
		asOf: "2027-01-01",
		photos: [{ ...photo, note: "from the caption" }],
		places: [],
		none: [{ subject: "juno", reason: "no-free-image", note: "ESO's" }],
		pending: ["sun"],
	}

	it("leaves out what only the maintainers need", () => {
		const built = appPhotos(file)
		expect(PhotosFile.safeParse(built).success).toBe(true)
		expect(built.photos[0]).not.toHaveProperty("licenceLine")
		expect(built.photos[0]).not.toHaveProperty("note")
		expect(built.none).toEqual([{ subject: "juno", reason: "no-free-image" }])
		expect(built).not.toHaveProperty("pending")
	})

	it("keeps credit, licence and page, which the help page lists", () => {
		expect(appPhotos(file).photos[0]).toMatchObject({
			credit: "NASA/JPL-Caltech",
			licence: "Public domain",
			licenceUrl: "https://www.nasa.gov/",
			source: { page: "https://images.nasa.gov/details/PIA1" },
		})
	})
})
