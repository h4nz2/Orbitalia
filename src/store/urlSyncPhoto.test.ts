/**
 * The photograph on the card in the address (#78): the sync as the page runs it
 * (`connectSimUrl`) on a memory history with the real stores. What the card does
 * (its section mounting and leaving) is played by the store's `show` and `hide`.
 */
import { afterEach, describe, expect, it } from "vitest"
import {
	createMemoryHistory,
	defaultParseSearch,
	defaultStringifySearch,
	type RouterHistory,
} from "@tanstack/react-router"

import { HOME_SHOT, formatShot } from "./navigation"
import { usePhotosStore } from "./photos"
import { useSimStore } from "./sim"
import { simSearchSchema, type SimSearch } from "./simSearch"
import { useSpacecraftStore } from "./spacecraft"
import {
	connectSimUrl,
	craftFlownTo,
	craftOverView,
	photoCraftFromSearch,
	turnsToPlace,
	waypointFromSearch,
	type UrlSyncRouter,
} from "./urlSync"
import { onArrive } from "./viewHistory"

let history: RouterHistory
const nothingOpen = () => {
	// no page is open: nothing to disconnect
}
let disconnect: () => void = nothingOpen

const photos = () => usePhotosStore.getState()
const address = (): SimSearch =>
	simSearchSchema.parse(defaultParseSearch(history.location.search))

function open(search: string) {
	history = createMemoryHistory({ initialEntries: [`/solar_system${search}`] })
	const navigate = (options: { search: SimSearch; replace?: boolean }) => {
		const path = `/solar_system${defaultStringifySearch(options.search)}`
		if (options.replace === true) history.replace(path)
		else history.push(path)
		return Promise.resolve()
	}
	disconnect = connectSimUrl(
		{ history, navigate: navigate as unknown as UrlSyncRouter["navigate"] },
		{ current: address() },
	)
}

/** Lets the task end: a step closes in a microtask (viewHistory.ts). */
const taskEnd = async () => {
	for (let i = 0; i < 5; i++) await Promise.resolve()
}

afterEach(() => {
	disconnect()
	disconnect = nothingOpen
	useSimStore.setState(useSimStore.getInitialState(), true)
	usePhotosStore.setState(usePhotosStore.getInitialState(), true)
	useSpacecraftStore.setState(useSpacecraftStore.getInitialState(), true)
})

describe("photo=<id> in the address", () => {
	it("is written while a photograph is shown, in place, and goes when the photographs fold", () => {
		open("?focus=mars")
		const entries = history.length
		expect(address().photo).toBeUndefined()
		photos().show("mars", "mars-hubble")
		expect(address()).toMatchObject({ focus: "mars", photo: "mars-hubble" })
		photos().show("mars", "mars-frost")
		expect(address().photo).toBe("mars-frost")
		photos().hide("mars")
		expect(address().photo).toBeUndefined()
		// no step for Back (#46)
		expect(history.length).toBe(entries)
	})

	it("is asked for on arrival, and stays in the address until the card has it", () => {
		open("?focus=mars&photo=mars-frost")
		expect(photos().wanted).toBe("mars-frost")
		expect(address().photo).toBe("mars-frost")
		photos().show("mars", "mars-frost")
		expect(photos().wanted).toBeNull()
		expect(address().photo).toBe("mars-frost")
	})

	it("brings the camera along, also the one a world opens with: without a camera a link turns the world (#79)", () => {
		open("?focus=mars")
		useSimStore.getState().publishShot(HOME_SHOT)
		expect(address().cam).toBeUndefined()
		photos().show("mars", "mars-hubble")
		expect(address().cam).toBe(formatShot(HOME_SHOT))
		photos().hide("mars")
		expect(address().cam).toBeUndefined()
	})

	it("turns its world to the place only from a link that says nothing of the camera, never on Back (#79)", async () => {
		const photo = "mars-frost"
		const turns = (search: SimSearch) => turnsToPlace({ ...search, photo })
		expect(turns({ focus: "mars" })).toBe(true)
		expect(turns({})).toBe(true)
		expect(turns({ focus: "mars", cam: "nowhere" })).toBe(true)
		// the overview's camera, and the link names no world: it goes to Mars anyway
		expect(turns({ cam: "84_0_2" })).toBe(true)
		expect(turns({ focus: "mars", cam: "84_0_0.6" })).toBe(false)
		// a spacecraft's card is only chosen over the view (#82)
		expect(turns({ focus: "mars", craft: "voyager1" })).toBe(false)

		open(`?focus=mars&photo=${photo}`)
		expect(photos().turns).toBe(true)
		// nothing of the camera is written while it is looked up
		useSimStore.getState().publishShot(HOME_SHOT)
		expect(address().cam).toBeUndefined()
		photos().show("mars", photo)
		expect(address().cam).toBe(formatShot(HOME_SHOT))
		await taskEnd()
		useSimStore.getState().setFocus("venus")
		await taskEnd()
		history.back()
		await taskEnd()
		expect(photos()).toMatchObject({ wanted: photo, turns: false })
	})

	it("is dropped with a wish nobody can meet", () => {
		open("?focus=mars&photo=no-such-photograph")
		photos().want(null)
		expect(address().photo).toBeUndefined()
	})

	it("does not follow to the next world, which is the one step", async () => {
		open("?focus=mars")
		photos().show("mars", "mars-frost")
		await taskEnd()
		const entries = history.length
		// the step is written before the card of the next world is there
		useSimStore.getState().setFocus("venus")
		await taskEnd()
		expect(history.length).toBe(entries + 1)
		expect(address()).toMatchObject({ focus: "venus" })
		expect(address().photo).toBeUndefined()
		photos().show("venus", "venus-clouds")
		photos().hide("mars")
		expect(address().photo).toBe("venus-clouds")
		expect(history.length).toBe(entries + 1)
	})

	it("is asked for again by Back to an entry that has one, and by no other", async () => {
		const unregister = onArrive((to) => {
			if (to.kind === "view") useSimStore.getState().goTo(to.view)
		})
		open("?focus=mars")
		photos().show("mars", "mars-frost")
		await taskEnd()
		useSimStore.getState().setFocus("venus")
		await taskEnd()
		photos().hide("mars")
		useSimStore.getState().setFocus("earth")
		await taskEnd()
		history.back()
		await taskEnd()
		expect(address()).toMatchObject({ focus: "venus" })
		expect(photos().wanted).toBeNull()
		history.back()
		await taskEnd()
		expect(address()).toMatchObject({ focus: "mars", photo: "mars-frost" })
		expect(photos().wanted).toBe("mars-frost")
		unregister()
	})

	it("a new arrival without one forgets the last wish", () => {
		photos().want("mars-frost")
		open("?focus=mars")
		expect(photos().wanted).toBeNull()
	})
})

describe("craft=<id> beside it: the photograph on a spacecraft's card (#82)", () => {
	const DOT = "earth-pale-blue-dot"
	const craft = () => useSpacecraftStore.getState()

	it("is written while the card shows a photograph, and goes when the photographs fold", () => {
		open("?focus=earth")
		photos().show("earth", DOT)
		expect(address().craft).toBeUndefined()
		photos().hide("earth")
		craft().selectCraft("voyager1")
		expect(address().craft).toBeUndefined()
		photos().show("voyager1", DOT)
		expect(address()).toMatchObject({
			focus: "earth",
			craft: "voyager1",
			photo: DOT,
		})
		expect(address().follow).toBeUndefined()
		photos().hide("voyager1")
		expect(address()).toMatchObject({ focus: "earth" })
		expect(address().craft).toBeUndefined()
		expect(address().photo).toBeUndefined()
	})

	it("stays there on arrival until CraftLink has chosen it, and while its photograph is looked up", () => {
		open(`?focus=jupiter&cam=0_45_20&craft=juno&photo=jupiter-pole-juno`)
		expect(address().craft).toBe("juno")
		craft().selectCraft("juno")
		expect(useSimStore.getState().focusId).toBe("jupiter")
		expect(photos().wanted).toBe("jupiter-pole-juno")
		expect(address()).toMatchObject({
			focus: "jupiter",
			craft: "juno",
			photo: "jupiter-pole-juno",
		})
	})

	it("stays in the address of a link without a view until the spacecraft is flown to", () => {
		open(`?craft=voyager1&photo=${DOT}`)
		// CraftLink's to choose, once the trajectories are here
		expect(craft().selectedCraftId).toBeNull()
		expect(address()).toMatchObject({ craft: "voyager1", photo: DOT })
		photos().want(null)
		expect(address().craft).toBeUndefined()
	})

	it("is read only beside a photograph, for a known spacecraft that is not followed", () => {
		expect(photoCraftFromSearch({ craft: "voyager1", photo: DOT })).toBe(
			"voyager1",
		)
		expect(photoCraftFromSearch({ craft: "voyager1" })).toBeNull()
		expect(photoCraftFromSearch({ craft: "enterprise", photo: DOT })).toBeNull()
		expect(
			photoCraftFromSearch({ craft: "voyager1", follow: true, photo: DOT }),
		).toBeNull()
	})

	it("is only chosen by a link that says where the camera is, and flown to by any other", () => {
		const named = (search: SimSearch) => [
			craftOverView(search),
			craftFlownTo(search),
		]
		const link = { craft: "voyager1", photo: DOT }
		const chosen = ["voyager1", null]
		const flownTo = [null, "voyager1"]
		expect(named({ ...link, focus: "earth" })).toEqual(chosen)
		expect(named({ ...link, cam: "20_30_2" })).toEqual(chosen)
		// a stop has a camera of its own, the overview's stops too
		expect(named({ ...link, tour: "grandTour", stop: 11 })).toEqual(chosen)
		expect(named(link)).toEqual(flownTo)
		expect(named({ ...link, tour: "no-such-tour" })).toEqual(flownTo)
		expect(named({ ...link, cam: "nowhere" })).toEqual(flownTo)
		// `craft` alone flies, whatever else the link says (#43)
		expect(named({ craft: "voyager1" })).toEqual(flownTo)
		expect(named({ craft: "voyager1", focus: "earth" })).toEqual(flownTo)
		// followed (#57), unknown, none
		expect(named({ ...link, follow: true })).toEqual([null, null])
		expect(named({ ...link, craft: "enterprise" })).toEqual([null, null])
		expect(named({ photo: DOT })).toEqual([null, null])
	})

	it("brings back the overview it was chosen over: the camera goes with it, at its home too", () => {
		open("?spacecraft=true")
		const sim = useSimStore.getState()
		sim.jumpTo({ kind: "overview" }, HOME_SHOT)
		useSimStore.getState().finishMove()
		expect(address().cam).toBeUndefined()
		// its marker pressed: chosen, nothing flies
		craft().selectCraft("voyager1")
		photos().show("voyager1", DOT)
		expect(address()).toMatchObject({ craft: "voyager1", photo: DOT })
		expect(address().cam).toBe("0_45_1")
		expect(craftOverView(address())).toBe("voyager1")
		photos().hide("voyager1")
		expect(address().cam).toBeUndefined()
	})

	it("is where Back returns to an entry of an earlier visit", () => {
		const at = (search: SimSearch) => waypointFromSearch(search)
		expect(at({ focus: "earth", craft: "voyager1", photo: DOT })).toMatchObject(
			{ kind: "view", craftId: "voyager1" },
		)
		expect(at({ focus: "earth", photo: DOT })).toMatchObject({ craftId: null })
	})
})
