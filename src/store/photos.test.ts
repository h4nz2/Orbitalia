/** Which photograph the card shows (#78), and how the address carries it. */
import { beforeEach, describe, expect, it } from "vitest"

import { OVERVIEW } from "./navigation"
import {
	cardSubject,
	photoCraftSearch,
	photoSearch,
	photoToShow,
	usePhotosStore,
} from "./photos"

const store = () => usePhotosStore.getState()

beforeEach(() =>
	usePhotosStore.setState({ shown: null, last: {}, wanted: null }),
)

describe("photoToShow", () => {
	const ids = ["disc", "canyon", "sunset"]

	it("is the first photograph, until the card has shown another", () => {
		expect(photoToShow("mars", ids, store())).toBe("disc")
		store().show("mars", "canyon")
		store().hide("mars")
		expect(photoToShow("mars", ids, store())).toBe("canyon")
		// another card's is its own affair
		expect(photoToShow("venus", ["clouds"], store())).toBe("clouds")
	})

	it("is the one a link wants, when the card has it", () => {
		store().show("mars", "canyon")
		store().want("sunset")
		expect(photoToShow("mars", ids, store())).toBe("sunset")
		store().want("storm")
		expect(photoToShow("mars", ids, store())).toBe("canyon")
	})

	it("is nothing for a card without photographs", () => {
		expect(photoToShow("mars", [], store())).toBeUndefined()
	})
})

describe("the store", () => {
	it("knows what is on show and on which card", () => {
		store().show("mars", "disc")
		expect(store().shown).toEqual({ card: "mars", photo: "disc" })
		// the card before it goes after the next one has come
		store().show("venus", "clouds")
		store().hide("mars")
		expect(store().shown).toEqual({ card: "venus", photo: "clouds" })
		store().hide("venus")
		expect(store().shown).toBeNull()
	})

	it("settles a wish with the photograph wanted, not with another", () => {
		store().want("sunset")
		store().show("mars", "disc")
		expect(store().wanted).toBe("sunset")
		store().show("mars", "sunset")
		expect(store().wanted).toBeNull()
	})

	it("settles a wish for the photograph already on show", () => {
		store().show("mars", "disc")
		store().want("disc")
		store().show("mars", "disc")
		expect(store().wanted).toBeNull()
	})
})

describe("cardSubject", () => {
	const none = { selectedCraftId: null }

	it("is the chosen world, else the one in view, and nothing in the overview", () => {
		const mars = { kind: "body", id: "mars" } as const
		expect(cardSubject({ selectedId: "io", view: mars }, none)).toBe("io")
		expect(cardSubject({ selectedId: null, view: mars }, none)).toBe("mars")
		expect(cardSubject({ selectedId: null, view: OVERVIEW }, none)).toBeNull()
	})

	it("is the chosen spacecraft, the two Junos told apart", () => {
		const overview = { selectedId: null, view: OVERVIEW }
		expect(cardSubject(overview, { selectedCraftId: "voyager1" })).toBe(
			"voyager1",
		)
		expect(cardSubject(overview, { selectedCraftId: "juno" })).toBe(
			"craft:juno",
		)
		expect(cardSubject({ ...overview, selectedId: "juno" }, none)).toBe("juno")
	})
})

describe("photoSearch", () => {
	const shown = { card: "mars", photo: "disc" }

	it("writes the photograph on show on the card on screen", () => {
		expect(photoSearch({ shown, wanted: null }, "mars")).toBe("disc")
		expect(photoSearch({ shown, wanted: null }, "venus")).toBeUndefined()
		expect(photoSearch({ shown: null, wanted: null }, "mars")).toBeUndefined()
	})

	it("keeps the one a link asked for until it is settled", () => {
		expect(photoSearch({ shown: null, wanted: "sunset" }, null)).toBe("sunset")
	})
})

describe("photoCraftSearch", () => {
	it("names the spacecraft whose card shows the photograph", () => {
		const settled = { wanted: null }
		const craft = (photo: string | undefined, chosen: string | null) =>
			photoCraftSearch(settled, photo, chosen, undefined)
		expect(craft("earth-dot", "voyager1")).toBe("voyager1")
		// on a world's card, and with no photograph open
		expect(craft("earth-dot", null)).toBeUndefined()
		expect(craft(undefined, "voyager1")).toBeUndefined()
		// one a link named goes with the wish
		expect(
			photoCraftSearch(settled, "earth-dot", null, "voyager1"),
		).toBeUndefined()
	})

	it("keeps the one a link named until its card is there", () => {
		expect(
			photoCraftSearch({ wanted: "earth-dot" }, "earth-dot", null, "voyager1"),
		).toBe("voyager1")
	})
})
