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

import { usePhotosStore } from "./photos"
import { useSimStore } from "./sim"
import { simSearchSchema, type SimSearch } from "./simSearch"
import { connectSimUrl, type UrlSyncRouter } from "./urlSync"

let history: RouterHistory
let disconnect: () => void = () => {}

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
	disconnect = () => {}
	useSimStore.setState(useSimStore.getInitialState(), true)
	usePhotosStore.setState(usePhotosStore.getInitialState(), true)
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

	it("a new arrival without one forgets the last wish", () => {
		photos().want("mars-frost")
		open("?focus=mars")
		expect(photos().wanted).toBeNull()
	})
})
