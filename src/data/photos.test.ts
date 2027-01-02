/** The lookups over the photographs (#77); the record itself is tested in scripts/lib/photos.test.ts. */
import { describe, expect, it } from "vitest"

import {
	craftSubject,
	loadPhotoCatalogue,
	noPhotoReason,
	photoById,
	photoCatalogueLoaded,
	photoLookup,
	photos,
	photosAsOf,
	photosFrom,
	photosOf,
	photosTakenBy,
	placesOf,
	portraitOf,
} from "./photos"
import type { Photo, PhotosFile } from "./photosSchema"

// before anything has asked for the catalogue, every lookup finds nothing
const before = {
	loaded: photoCatalogueLoaded(),
	photos,
	photoById,
	photosAsOf,
	of: photosOf("mars"),
	portrait: portraitOf("mars"),
	places: placesOf("mars"),
}
await loadPhotoCatalogue()

const photo = (id: string, changes: Partial<Photo>): Photo => ({
	...photos.find(({ id }) => id === "mars-hubble")!,
	id,
	place: undefined,
	...changes,
})
const place = (id: string, priority: number) => ({
	id,
	subject: "mars",
	lat: 0,
	lonEast: 0,
	priority,
})

const file: PhotosFile = {
	asOf: "2027-01-01",
	photos: [
		photo("sunset", { view: "from", place: "b" }),
		photo("disc", { taken: { by: "hubble" } }),
		photo("hill", { place: "a" }),
		photo("dune", { view: "from", place: "b" }),
		photo("storm", { subject: "jupiter", taken: { by: "juno" } }),
		photo("clean-room", { subject: "craft:juno", taken: { by: "nasa" } }),
	],
	places: [place("b", 2), place("a", 1)],
	none: [{ subject: "juno", reason: "no-free-image" }],
}
const ids = (list: readonly { id: string }[]) => list.map(({ id }) => id)

describe("photoLookup", () => {
	const lookup = photoLookup(file)

	it("tells pictures of a world from pictures taken there, in the order they are shown", () => {
		expect(ids(lookup.photosOf("mars"))).toEqual(["disc", "hill"])
		expect(ids(lookup.photosFrom("mars"))).toEqual(["sunset", "dune"])
		expect(lookup.photosOf("venus")).toEqual([])
		expect(lookup.photosFrom("jupiter")).toEqual([])
	})

	it("gives the first picture of a world as its portrait", () => {
		expect(lookup.portraitOf("mars")?.id).toBe("disc")
		expect(lookup.portraitOf("venus")).toBeUndefined()
	})

	it("lists what a craft took, of any world", () => {
		expect(ids(lookup.photosTakenBy("juno"))).toEqual(["storm"])
		expect(lookup.photosTakenBy("cassini")).toEqual([])
		// the subject id of a craft's own card names it just as well
		expect(lookup.photosTakenBy("craft:juno")).toBe(
			lookup.photosTakenBy("juno"),
		)
	})

	it("keeps the asteroid Juno and the spacecraft Juno apart", () => {
		expect(ids(lookup.photosOf(craftSubject("juno")))).toEqual(["clean-room"])
		expect(lookup.photosOf("juno")).toEqual([])
		expect(lookup.noPhotoReason("juno")).toBe("no-free-image")
		expect(lookup.noPhotoReason(craftSubject("juno"))).toBeUndefined()
	})

	it("lists a world's places by priority, each with its photographs", () => {
		const places = lookup.placesOf("mars")
		expect(ids(places)).toEqual(["a", "b"])
		expect(places.map((entry) => ids(entry.photos))).toEqual([
			["hill"],
			["sunset", "dune"],
		])
		expect(lookup.placesOf("venus")).toEqual([])
	})

	it("gives the same arrays on every call, so a component can depend on them", () => {
		expect(lookup.photosOf("mars")).toBe(lookup.photosOf("mars"))
		expect(lookup.photosOf("venus")).toBe(lookup.photosOf("venus"))
		expect(lookup.placesOf("mars")).toBe(lookup.placesOf("mars"))
	})
})

describe("the catalogue", () => {
	it("is empty until it is loaded, then there for every importer", async () => {
		expect(before).toEqual({
			loaded: false,
			photos: [],
			photoById: new Map(),
			photosAsOf: "",
			of: [],
			portrait: undefined,
			places: [],
		})
		expect(photoCatalogueLoaded()).toBe(true)
		expect(photos.length).toBeGreaterThan(0)
		expect(photoById.size).toBe(photos.length)
		// once is enough
		expect(loadPhotoCatalogue()).toBe(loadPhotoCatalogue())
	})

	it("has Mars as the worked example: pictures of it, from it, and places", () => {
		expect(photosAsOf).toMatch(/^\d{4}-\d{2}-\d{2}$/)
		expect(portraitOf("mars")?.id).toBe("mars-hubble")
		expect(photosOf("mars").length).toBeGreaterThanOrEqual(3)
		expect(photosFrom("mars").length).toBeGreaterThanOrEqual(6)
		expect(placesOf("mars")[0].id).toBe("gale-crater")
		expect(placesOf("mars")[0].photos.length).toBeGreaterThanOrEqual(3)
		expect(photoById.get("mars-earth-evening-star")?.marks).toHaveLength(1)
		expect(noPhotoReason("mars")).toBeUndefined()
		expect(photosTakenBy("curiosity").length).toBeGreaterThanOrEqual(3)
	})

	it("stores the Pale Blue Dot once, for Earth's card and Voyager 1's (#82)", () => {
		const dot = photoById.get("earth-pale-blue-dot")
		expect(dot).toBeDefined()
		expect(photosOf("earth")).toContain(dot)
		expect(photosTakenBy("voyager1")).toContain(dot)
		expect(
			photos.filter(({ source }) => source.id === dot!.source.id),
		).toHaveLength(1)
	})
})
