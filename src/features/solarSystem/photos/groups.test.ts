/**
 * A card's photographs in their groups (#78), over a made-up catalogue: a world with both kinds, a
 * moon that is only a dot, a share-alike picture, the two Junos.
 */
import { beforeAll, describe, expect, it, vi } from "vitest"

import { loadPhotoCatalogue, photoById } from "@/data/photos"
import {
	PHOTO_LICENCES,
	SHARE_ALIKE_LICENCES,
	type Photo,
	type PhotosFile,
} from "@/data/photosSchema"
import { createI18n } from "@/i18n"

import {
	allPhotographs,
	groupOf,
	headerPhotograph,
	keyTarget,
	photoGroups,
	stepPhotograph,
} from "./groups"
import { isShownAlone, namesLicence } from "./licence"
import { linkedPhotograph } from "./linkedPhotograph"

vi.mock("@/data/photos.json", () => {
	const size = { url: "https://x.test/a.jpg", width: 4, height: 3, bytes: 1 }
	const photo = (
		id: string,
		subject: string,
		view: "of" | "from" = "of",
		kind: "photo" | "dot" = "photo",
	): Photo => ({
		id,
		subject,
		view,
		kind,
		source: {
			library: "nasa-images",
			id,
			page: "https://images.nasa.gov/details/x",
			sizes: { thumb: size, view: size, full: size },
		},
		credit: "NASA",
		short: "NASA",
		licence: "Public domain",
		licenceUrl: "https://www.nasa.gov/",
		taken: { by: "voyager1" },
		fit: "crop",
	})
	const file: PhotosFile = {
		asOf: "2027-01-01",
		photos: [
			photo("disc", "mars"),
			photo("canyon", "mars"),
			photo("sunset", "mars", "from"),
			photo("metis-dot", "metis", "of", "dot"),
			photo("probe-built", "voyager1"),
			photo("rock", "juno"),
			photo("probe-launch", "craft:juno"),
		],
		places: [],
		none: [{ subject: "adrastea", reason: "never-photographed" }],
	}
	return { default: file }
})

const i18n = createI18n({ locale: "en" })
const groups = (subject: string) => photoGroups(subject, i18n)
const ids = (list: readonly Photo[]) => list.map(({ id }) => id)

beforeAll(loadPhotoCatalogue)

describe("photoGroups", () => {
	it("has the pictures of a world and the ones taken from it, each tab with its count", () => {
		expect(
			groups("mars").map(({ id, label, photographs }) => [
				id,
				label,
				ids(photographs),
			]),
		).toEqual([
			["of", "Photographs of Mars · 2", ["disc", "canyon"]],
			["from", "Seen from Mars · 1", ["sunset"]],
		])
	})

	it("leaves out a group with nothing in it", () => {
		expect(groups("metis").map(({ id }) => id)).toEqual(["of"])
		expect(groups("adrastea")).toEqual([])
	})

	it("tells the spacecraft Juno from the asteroid, and never shows its catalogue name", () => {
		const [craft] = groups("craft:juno")
		expect(ids(craft.photographs)).toEqual(["probe-launch"])
		expect(craft.label).toBe("Photographs of Juno · 1")
		expect(ids(groups("juno")[0].photographs)).toEqual(["rock"])
		expect(ids(groups("voyager1")[0].photographs)).toEqual(["probe-built"])
	})
})

describe("turning the photographs", () => {
	it("goes through all of them, round the ends", () => {
		const all = allPhotographs(groups("mars"))
		expect(ids(all)).toEqual(["disc", "canyon", "sunset"])
		expect(stepPhotograph(all, "canyon", 1)?.id).toBe("sunset")
		expect(stepPhotograph(all, "sunset", 1)?.id).toBe("disc")
		expect(stepPhotograph(all, "disc", -1)?.id).toBe("sunset")
		expect(stepPhotograph([], "disc", 1)).toBeUndefined()
	})

	it("counts a photograph that is in two groups once", () => {
		const [of, from] = groups("mars")
		const twice = {
			...from,
			photographs: [...from.photographs, ...of.photographs],
		}
		expect(ids(allPhotographs([of, twice]))).toEqual([
			"disc",
			"canyon",
			"sunset",
		])
		// the tab pressed last has it, else the first that does
		expect(groupOf([of, twice], "disc", "from")?.id).toBe("from")
		expect(groupOf([of, twice], "disc", null)?.id).toBe("of")
		expect(groupOf([of, twice], "sunset", "of")?.id).toBe("from")
	})

	it("moves along the row with the arrow keys and leaves the other keys alone", () => {
		const all = allPhotographs(groups("mars"))
		const at = (key: string) => keyTarget(key, all, "canyon")
		expect((at("ArrowRight") as Photo).id).toBe("sunset")
		expect((at("ArrowLeft") as Photo).id).toBe("disc")
		expect((at("Home") as Photo).id).toBe("disc")
		expect((at("End") as Photo).id).toBe("sunset")
		expect(at("Escape")).toBeNull()
		expect(at("h")).toBeNull()
	})
})

describe("the small picture on the card", () => {
	it("is the portrait, and there is none without a photograph", () => {
		expect(headerPhotograph("mars", groups("mars"))?.id).toBe("disc")
		expect(headerPhotograph("adrastea", groups("adrastea"))).toBeUndefined()
	})
})

describe("a link's photograph", () => {
	const asked = (id: string, card: string | null, overview = card === null) =>
		linkedPhotograph(photoById.get(id), { card, overview }, i18n)

	it("opens on the card that has it", () => {
		expect(asked("sunset", "mars")).toBe("open")
		expect(asked("probe-launch", "craft:juno")).toBe("open")
	})

	it("goes to its world or spacecraft when there is no card", () => {
		expect(asked("sunset", null)).toEqual({ goTo: "mars" })
		expect(asked("probe-launch", null)).toEqual({ goTo: "craft:juno" })
	})

	it("brings a spacecraft's card back over the view the link names, without going anywhere", () => {
		// the craft chosen beside Jupiter, or beside the asteroid that shares its id
		expect(asked("probe-launch", "mars")).toEqual({ choose: "juno" })
		expect(asked("probe-launch", "juno")).toEqual({ choose: "juno" })
		// over a place between the worlds
		expect(asked("probe-launch", null, false)).toEqual({ choose: "juno" })
		// a world's photograph still goes to its world
		expect(asked("sunset", null, false)).toEqual({ goTo: "mars" })
	})

	it("is dropped when nobody knows it, or another world's card is on screen", () => {
		expect(asked("no-such-photograph", "mars")).toBe("drop")
		expect(asked("sunset", "metis")).toBe("drop")
		// the card of the spacecraft the link names
		expect(asked("probe-launch", "voyager1")).toBe("drop")
		expect(asked("sunset", "voyager1")).toBe("drop")
	})
})

describe("what a licence asks for", () => {
	it("a share-alike picture stands alone", () => {
		expect(
			PHOTO_LICENCES.filter((licence) => isShownAlone({ licence })),
		).toEqual(SHARE_ALIKE_LICENCES)
	})

	it("every licence is named beside the picture but the ones that ask for nothing", () => {
		expect(
			PHOTO_LICENCES.filter((licence) => !namesLicence({ licence })),
		).toEqual(["Public domain", "CC0"])
	})
})
