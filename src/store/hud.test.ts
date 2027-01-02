/** The card's one open section (#42, #78): folded, its facts, its photographs. */
import { beforeEach, describe, expect, it } from "vitest"

import { useHudStore } from "./hud"

const hud = () => useHudStore.getState()
const initial = useHudStore.getState()

beforeEach(() => useHudStore.setState(initial, true))

describe("the card's section", () => {
	it("starts folded and opens one section at a time", () => {
		hud().setCardPhotographs(true)
		expect(hud()).toMatchObject({ cardSection: null, cardExpanded: false })
		hud().setCardSection("facts")
		expect(hud()).toMatchObject({ cardSection: "facts", cardExpanded: true })
		hud().setCardSection("photographs")
		expect(hud()).toMatchObject({
			cardSection: "photographs",
			cardExpanded: true,
		})
		hud().setCardSection(null)
		expect(hud()).toMatchObject({ cardSection: null, cardExpanded: false })
	})

	it("holds from world to world; one without photographs is folded and keeps the choice", () => {
		hud().setCardPhotographs(true)
		hud().setCardSection("photographs")
		// a moon nobody has photographed
		hud().setCardPhotographs(false)
		expect(hud()).toMatchObject({
			cardSection: "photographs",
			cardExpanded: false,
		})
		// the next world has some
		hud().setCardPhotographs(true)
		expect(hud()).toMatchObject({
			cardSection: "photographs",
			cardExpanded: true,
		})
	})

	it("keeps the facts open whether a world has photographs or not", () => {
		hud().setCardSection("facts")
		hud().setCardPhotographs(true)
		hud().setCardPhotographs(false)
		expect(hud()).toMatchObject({ cardSection: "facts", cardExpanded: true })
	})
})

describe("photographs that cannot be shown", () => {
	it("are no longer chosen, and raising the sheet unfolds the facts", () => {
		hud().setCardPhotographs(true)
		hud().setCardSection("photographs")
		hud().giveUpPhotographs()
		expect(hud()).toMatchObject({ cardSection: null, cardExpanded: false })
		// the next world starts folded
		hud().setCardPhotographs(true)
		expect(hud().cardExpanded).toBe(false)
		hud().setCardExpanded(true)
		expect(hud().cardSection).toBe("facts")
	})

	it("leave open facts alone", () => {
		hud().setCardSection("facts")
		hud().giveUpPhotographs()
		expect(hud()).toMatchObject({ cardSection: "facts", cardExpanded: true })
	})
})

describe("the phone's sheet moving the card", () => {
	it("folds it, and unfolds the facts of a card nobody has opened", () => {
		hud().setCardExpanded(true)
		expect(hud().cardSection).toBe("facts")
		hud().setCardExpanded(false)
		expect(hud()).toMatchObject({ cardSection: null, cardExpanded: false })
	})

	it("unfolds the section it showed last", () => {
		hud().setCardPhotographs(true)
		hud().setCardSection("photographs")
		hud().setCardExpanded(false)
		hud().setCardExpanded(true)
		expect(hud().cardSection).toBe("photographs")
	})

	it("unfolds the facts of a world without photographs", () => {
		hud().setCardPhotographs(true)
		hud().setCardSection("photographs")
		hud().setCardPhotographs(false)
		hud().setCardExpanded(true)
		expect(hud()).toMatchObject({ cardSection: "facts", cardExpanded: true })
	})
})
