/**
 * A card's photographs in their groups (#78, #82), over a made-up catalogue: a world with both
 * kinds, a moon that is only a dot, spacecraft with pictures they took and without, the two Junos.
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
	worldToName,
} from "./groups"
import { isShownAlone, namesLicence } from "./licence"
import { linkedPhotograph } from "./linkedPhotograph"

vi.mock("@/data/photos.json", async (importOriginal) => {
	const size = { url: "https://x.test/a.jpg", width: 4, height: 3, bytes: 1 }
	const photo = (
		id: string,
		subject: string,
		by = "hubble",
		view: "of" | "from" = "of",
		kind: "photo" | "dot" = "photo",
		picture = id,
	): Photo => ({
		id,
		subject,
		view,
		kind,
		source: {
			library: "nasa-images",
			id: picture,
			page: "https://images.nasa.gov/details/x",
			sizes: { thumb: size, view: size, full: size },
		},
		credit: "NASA",
		short: "NASA",
		licence: "Public domain",
		licenceUrl: "https://www.nasa.gov/",
		taken: { by },
		fit: "crop",
	})
	const file: PhotosFile = {
		asOf: "2027-01-01",
		photos: [
			photo("earth-dot", "earth", "voyager1"),
			photo("disc", "mars"),
			photo("canyon", "mars"),
			photo("sunset", "mars", "curiosity", "from"),
			photo("storm", "jupiter", "juno"),
			photo("metis-dot", "metis", "galileo", "of", "dot"),
			photo("probe-built", "voyager1", "photographer"),
			photo("family", "voyager1", "voyager1", "from"),
			photo("pioneer-launch", "pioneer10", "photographer"),
			photo("uranus-rings", "uranus", "jwst"),
			photo("bianca", "bianca", "jwst", "of", "photo", "uranus-rings"),
			photo("neptune", "neptune", "jwst"),
			photo("puck", "puck", "jwst", "of", "photo", "uranus-rings"),
			photo("rock", "juno"),
			photo("probe-launch", "craft:juno", "photographer"),
		],
		places: [],
		none: [{ subject: "adrastea", reason: "never-photographed" }],
	}
	return {
		...(await importOriginal<object>()),
		default: file,
	}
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
		const shown = (subject: string) =>
			groups(subject).map(({ label, photographs }) => [label, ids(photographs)])
		expect(shown("craft:juno")).toEqual([
			["Photographs of Juno · 1", ["probe-launch"]],
			["Taken by Juno · 1", ["storm"]],
		])
		expect(shown("juno")).toEqual([["Photographs of Juno · 1", ["rock"]]])
	})

	it("has the pictures of a spacecraft and the ones it took, a world's and its own alike", () => {
		expect(
			groups("voyager1").map(({ id, label, photographs }) => [
				id,
				label,
				ids(photographs),
			]),
		).toEqual([
			["of", "Photographs of Voyager 1 · 1", ["probe-built"]],
			["by", "Taken by Voyager 1 · 2", ["earth-dot", "family"]],
		])
		// one that took none has the one group
		expect(groups("pioneer10").map(({ id }) => id)).toEqual(["of"])
	})

	it("shows one entry on the world's card and on the spacecraft's, never a copy", () => {
		const [onEarth] = groups("earth")[0].photographs
		const [onVoyager] = groups("voyager1")[1].photographs
		expect(onVoyager).toBe(onEarth)
		expect(onVoyager).toBe(photoById.get("earth-dot"))
	})

	it("shows a picture of several worlds once among those a spacecraft took, and on each world's card", () => {
		const [taken] = groups("jwst")
		expect(taken.label).toBe("Taken by the James Webb Space Telescope · 2")
		expect(ids(taken.photographs)).toEqual(["uranus-rings", "neptune"])
		expect(ids(groups("bianca")[0].photographs)).toEqual(["bianca"])
		expect(ids(groups("puck")[0].photographs)).toEqual(["puck"])
	})
})

describe("the line under a photograph", () => {
	it("names the world on the card of the spacecraft that took it, and only there", () => {
		const world = (id: string, card: string) =>
			worldToName(photoById.get(id)!, card)
		expect(world("earth-dot", "voyager1")).toBe("earth")
		expect(world("earth-dot", "earth")).toBeUndefined()
		// of no world: the spacecraft's own
		expect(world("family", "voyager1")).toBeUndefined()
		expect(world("probe-built", "voyager1")).toBeUndefined()
		expect(world("storm", "craft:juno")).toBe("jupiter")
		expect(world("rock", "juno")).toBeUndefined()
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
		expect(at("ArrowRight")!.id).toBe("sunset")
		expect(at("ArrowLeft")!.id).toBe("disc")
		expect(at("Home")!.id).toBe("disc")
		expect(at("End")!.id).toBe("sunset")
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
		// a world's photograph on the card of the spacecraft that took it, or on the world's
		expect(asked("earth-dot", "voyager1")).toBe("open")
		expect(asked("earth-dot", "earth")).toBe("open")
		expect(asked("storm", "craft:juno")).toBe("open")
		// what a spacecraft took of no world
		expect(asked("family", "voyager1")).toBe("open")
	})

	it("opens as the entry that stands for the same picture on its spacecraft's card", () => {
		expect(asked("uranus-rings", "jwst")).toBe("open")
		expect(asked("bianca", "jwst")).toEqual({ as: "uranus-rings" })
		expect(asked("puck", "jwst")).toEqual({ as: "uranus-rings" })
		expect(asked("bianca", "bianca")).toBe("open")
		// another world's card has its own entries only
		expect(asked("bianca", "uranus")).toBe("drop")
	})

	it("goes to its world or spacecraft when there is no card", () => {
		expect(asked("sunset", null)).toEqual({ goTo: "mars" })
		expect(asked("earth-dot", null)).toEqual({ goTo: "earth" })
		expect(asked("probe-launch", null)).toEqual({ goTo: "craft:juno" })
		expect(asked("family", null)).toEqual({ goTo: "voyager1" })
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
		// taken by the spacecraft, not by the asteroid that shares its id
		expect(asked("storm", "juno")).toBe("drop")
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
