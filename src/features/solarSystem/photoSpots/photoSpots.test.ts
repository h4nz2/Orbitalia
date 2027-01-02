import {
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vitest"
import { PerspectiveCamera, Vector3 } from "three"

import { bodies } from "@/data"
import { loadPhotoCatalogue, placesOf } from "@/data/photos"
import type { PlaceWithPhotos } from "@/data/photos"
import { TOURS } from "@/data/tours"
import { degToRad } from "@/sim"
import { isoToJD } from "@/sim/spacecraft"
import { useHuntStore } from "@/store/hunt"
import { usePhotoSpotsStore } from "@/store/photoSpots"
import { useSimStore } from "@/store/sim"
import { useTourStore } from "@/store/tour"

import {
	PHOTO_SPOT_BUDGET,
	SMALL_SCREEN_PHOTO_SPOTS,
	createLabelLayout,
	staticLabelRanks,
	type LabelLayout,
} from "../labels/layout"
import { fillLabelLayout, labelSlotCount } from "../labels/project"
import { createSimFrame, updateSimFrame } from "../scene/simFrame"
import { createWorldTurn, placeDirection } from "./place"
import {
	OPEN_GRACE_MS,
	SHOW_PLACE_DISTANCE,
	WISH_TIMEOUT_MS,
	createPhotoSpots,
} from "./photoSpots"
import {
	OPEN_SPOT_DOCK_DISTANCE,
	PHOTO_SPOT_SLOTS,
	SPOT_TURN_HOLD_MS,
} from "./rules"
import { showLinkedPlace, showPhotoPlace, spotOfPhoto } from "./showPlace"

const JD = isoToJD("2026-10-24T00:00Z")
const ranks = staticLabelRanks(bodies)
const firstSlot = labelSlotCount(bodies.length)
const MARS_DAY = 24.622962143 / 24

/** The scene's label pass, by hand: a camera round one world, and a clock the test moves. */
function scene(id: string, width = 1366, height = 768) {
	const frame = createSimFrame(bodies, JD)
	updateSimFrame(frame, JD)
	const layout = createLabelLayout(firstSlot + PHOTO_SPOT_SLOTS)
	layout.width.fill(60)
	layout.height.fill(16)
	layout.width.fill(82, firstSlot)
	layout.height.fill(73, firstSlot)
	let at = 1000
	const spots = createPhotoSpots(frame, [], firstSlot, "", () => at)
	const camera = new PerspectiveCamera(45, width / height, 1e-5, 1e9)
	const world = createWorldTurn(frame, id)!
	const hold = (places: readonly PlaceWithPhotos[] = placesOf(id)) =>
		spots.hold(id, places)
	hold()
	return {
		frame,
		layout,
		hold,
		/** Looks straight down on a place from `radii` (4 is close, 6 the opening framing). */
		lookAt(place: { lat: number; lonEast: number }, radii = 4) {
			const centre = frame.renderPosition(world.index, new Vector3())
			camera.position
				.copy(centre)
				.addScaledVector(
					placeDirection(world, place),
					radii * frame.renderRadius(world.index),
				)
			camera.lookAt(centre)
			camera.updateMatrixWorld()
		},
		/** One frame, `ms` after the last; returns the places whose markers are placed. */
		tick(ms = 16): string[] {
			at += ms
			const sim = useSimStore.getState()
			fillLabelLayout(
				layout,
				frame,
				camera,
				width,
				height,
				sim,
				ranks,
				undefined,
				[spots],
			)
			const places = placesOf(id)
			return Array.from({ length: PHOTO_SPOT_SLOTS }, (_, k) => k)
				.filter((k) => layout.visible[firstSlot + k] === 1)
				.map((k) => places[k]?.id ?? `slot ${k}`)
		},
	}
}

/**
 * A screen with room for the panel beside its marker. Without a window, as in
 * these tests, a photograph opens in the dock, as on a phone.
 */
const onALaptop = () =>
	vi.stubGlobal("window", {
		matchMedia: (query: string) => ({ matches: query.includes("min-width") }),
	})

/** A panel over the left `px` of the screen, as the board measures them. */
const coverLeft = (layout: LabelLayout, px: number) => {
	layout.keepOut.set([0, 0, px, layout.viewportHeight])
	layout.keepOutLength = 1
}

/** The camera has arrived. */
const settle = () => {
	const sim = useSimStore.getState()
	if (sim.transition !== null) sim.settle(sim.transition.id)
}

const place = (id: string) => placesOf("mars").find((p) => p.id === id)!

beforeAll(() => loadPhotoCatalogue())
beforeEach(() => {
	useSimStore.setState({
		showPhotoSpots: true,
		showLabels: true,
		paused: false,
		timeWarp: 1,
	})
	useSimStore.getState().jumpTo({ kind: "body", id: "mars" })
	settle()
	usePhotoSpotsStore.setState({ open: null, wish: null, seen: new Set() })
})
afterEach(() => {
	vi.unstubAllGlobals()
	useHuntStore.setState({ open: false, key: null })
	useSimStore.getState().reset()
})

describe("when the markers show", () => {
	it("stand on their points: the box's bottom centre", () => {
		const mars = scene("mars")
		mars.lookAt(place("gale-crater"))
		expect(mars.tick()).toContain("gale-crater")
		const { layout } = mars
		const slot = firstSlot + placesOf("mars").indexOf(place("gale-crater"))
		expect(layout.x[slot] + 41).toBeCloseTo(1366 / 2, 3)
		expect(layout.y[slot] + 73).toBeCloseTo(768 / 2, 3)
	})

	it("only from close, and not in the framing a world opens with", () => {
		const mars = scene("mars")
		mars.lookAt(place("gale-crater"), 6)
		expect(mars.tick()).toEqual([])
		mars.lookAt(place("gale-crater"), 4)
		expect(mars.tick()).not.toEqual([])
		mars.lookAt(place("gale-crater"), 6)
		expect(mars.tick()).toEqual([])
	})

	it("only where the place faces the viewer", () => {
		const mars = scene("mars")
		// Gale Crater's far side: Olympus Mons is 89° from it, Jezero Crater 60°
		mars.lookAt({ lat: 4.59, lonEast: 317.44 })
		expect(mars.tick()).not.toContain("gale-crater")
		expect(mars.tick()).not.toContain("utopia-planitia")
	})

	it("only on the world in focus, with the switch on", () => {
		const mars = scene("mars")
		mars.lookAt(place("gale-crater"))
		useSimStore.getState().setShowPhotoSpots(false)
		expect(mars.tick()).toEqual([])
		useSimStore.getState().setShowPhotoSpots(true)
		expect(mars.tick()).not.toEqual([])
		useSimStore.getState().jumpTo({ kind: "body", id: "phobos" })
		expect(mars.tick()).toEqual([])
	})

	it("not while the world is drawn spinning, and again a moment after", () => {
		const mars = scene("mars")
		const centre = () => {
			const world = createWorldTurn(mars.frame, "mars")!
			const at = mars.frame.renderPosition(world.index, new Vector3())
			return { world, at }
		}
		mars.lookAt(place("gale-crater"))
		mars.tick()
		expect(mars.tick()).toContain("gale-crater")
		// 1° in 16 ms is 62° a second
		mars.frame.spinJD += MARS_DAY / 360
		expect(mars.tick()).toEqual([])
		expect(mars.tick()).toEqual([])
		expect(mars.tick(SPOT_TURN_HOLD_MS + 16)).not.toEqual([])
		// a turn a minute's clock makes in a second is no spinning
		mars.frame.spinJD += 60 / 86_400
		expect(mars.tick(1000)).not.toEqual([])
		expect(centre().world.angle).toBeGreaterThan(0)
	})

	it("with the names switched off too, and then no name shows", () => {
		const mars = scene("mars")
		mars.lookAt(place("gale-crater"))
		mars.tick()
		useSimStore.getState().setShowLabels(false)
		expect(mars.tick()).toContain("gale-crater")
		expect(
			bodies.filter((_, i) => mars.layout.visible[i] === 1).map((b) => b.id),
		).toEqual([])
	})

	it("not while a hunt asks its clue", () => {
		const mars = scene("mars")
		mars.lookAt(place("gale-crater"))
		useHuntStore.setState({ open: true, key: "any", choosing: false })
		expect(mars.tick()).toEqual([])
		useHuntStore.setState({ choosing: true })
		expect(mars.tick()).not.toEqual([])
	})
})

describe("never a crowd", () => {
	// seven places spread over the middle of the disc, the first the most worth showing
	const crowd = (): PlaceWithPhotos[] => {
		const gale = place("gale-crater")
		return [
			[-4.59, 137.44],
			[25, 120],
			[25, 155],
			[-35, 120],
			[-35, 155],
			[-5, 105],
			[-5, 170],
		].map(([lat, lonEast], k) => ({ ...gale, id: `p${k}`, lat, lonEast }))
	}
	const placed = (width: number, height: number) => {
		const mars = scene("mars", width, height)
		mars.hold(crowd())
		mars.layout.width.fill(44, firstSlot)
		mars.layout.height.fill(50, firstSlot)
		mars.lookAt(place("gale-crater"), 4.5)
		mars.tick()
		return Array.from(
			mars.layout.visible.slice(firstSlot, firstSlot + PHOTO_SPOT_SLOTS),
		)
	}

	it("shows five at most on a laptop and three on a phone, by priority", () => {
		const laptop = placed(1366, 768)
		expect(laptop.filter(Boolean)).toHaveLength(PHOTO_SPOT_BUDGET)
		expect(laptop.slice(0, 5)).toEqual([1, 1, 1, 1, 1])
		const phone = placed(390, 844)
		expect(phone.filter(Boolean)).toHaveLength(SMALL_SCREEN_PHOTO_SPOTS)
		expect(phone.slice(0, 3)).toEqual([1, 1, 1])
	})
})

describe("an open photograph", () => {
	const open = () => usePhotoSpotsStore.getState().open

	it("stays while its marker does, and closes a moment after it has gone", () => {
		onALaptop()
		const mars = scene("mars")
		mars.lookAt(place("gale-crater"))
		mars.tick()
		usePhotoSpotsStore.getState().show("mars", "gale-crater")
		mars.tick()
		expect(open()).not.toBeNull()
		// turned away, for less than the grace: back again
		mars.lookAt({ lat: 4.59, lonEast: 317.44 })
		mars.tick()
		mars.tick(OPEN_GRACE_MS / 2)
		expect(open()).not.toBeNull()
		mars.lookAt(place("gale-crater"))
		mars.tick(OPEN_GRACE_MS)
		expect(open()).not.toBeNull()
		// zoomed out, for good
		mars.lookAt(place("gale-crater"), 12)
		mars.tick()
		mars.tick(OPEN_GRACE_MS + 1)
		expect(open()).toBeNull()
	})

	it("in the dock goes by the viewer's zoom: a sheet pulled up makes the world small, and closes nothing", () => {
		// a small phone, Mars 59 px in radius above the sheet at full height
		const mars = scene("mars", 360, 640)
		const pulledUp = 13
		usePhotoSpotsStore.getState().show("mars", "gale-crater")
		mars.lookAt(place("gale-crater"), pulledUp)
		const shot = { azimuthDeg: 0, elevationDeg: 0 }
		useSimStore.getState().publishShot({ ...shot, distance: 0.75 })
		// its marker stays with it, and no other comes
		mars.tick()
		expect(mars.tick(OPEN_GRACE_MS + 1)).toEqual(["gale-crater"])
		mars.tick(OPEN_GRACE_MS + 1)
		expect(open()).not.toBeNull()
		// the viewer's own zoom out closes it
		useSimStore
			.getState()
			.publishShot({ ...shot, distance: OPEN_SPOT_DOCK_DISTANCE + 0.1 })
		mars.tick()
		mars.tick(OPEN_GRACE_MS + 1)
		expect(open()).toBeNull()
	})

	it("closes at once with the switch, or on another world", () => {
		const mars = scene("mars")
		mars.lookAt(place("gale-crater"))
		usePhotoSpotsStore.getState().show("mars", "gale-crater")
		useSimStore.getState().setShowPhotoSpots(false)
		mars.tick()
		expect(open()).toBeNull()
		useSimStore.getState().setShowPhotoSpots(true)
		usePhotoSpotsStore.getState().show("mars", "gale-crater")
		useSimStore.getState().jumpTo({ kind: "body", id: "earth" })
		mars.tick()
		expect(open()).toBeNull()
	})

	it("steps round and round through the place's photographs", () => {
		const { show, step } = usePhotoSpotsStore.getState()
		show("mars", "gale-crater")
		step(1, 3)
		expect(open()?.index).toBe(1)
		step(1, 3)
		step(1, 3)
		expect(open()?.index).toBe(0)
		step(-1, 3)
		expect(open()?.index).toBe(2)
	})
})

describe("showing a photograph's place", () => {
	it("knows which photographs have a marker", () => {
		expect(spotOfPhoto("mars-frost")).toEqual({
			bodyId: "mars",
			placeId: "utopia-planitia",
			index: 0,
		})
		const [, second] = place("gale-crater").photos
		expect(spotOfPhoto(second.id)).toMatchObject({
			placeId: "gale-crater",
			index: 1,
		})
		// the portrait is of no particular place
		expect(spotOfPhoto("mars-hubble")).toBeNull()
		expect(spotOfPhoto("nothing")).toBeNull()
		expect(showPhotoPlace("mars-hubble")).toBe(false)
	})

	it("turns the camera over the place, close enough, and switches the layer on", () => {
		const mars = scene("mars")
		mars.lookAt(place("gale-crater"), 6)
		useSimStore.getState().setShowPhotoSpots(false)
		const steps = useSimStore.getState().step
		expect(showPhotoPlace("mars-olympus-mons")).toBe(true)
		mars.tick()
		const sim = useSimStore.getState()
		expect(sim.showPhotoSpots).toBe(true)
		// turning the world in view is no step back
		expect(sim.step).toBe(steps)
		const shot = sim.transition!.shot!
		expect(shot.distance).toBe(SHOW_PLACE_DISTANCE)
		// the shot's direction is the place's
		const azimuth = degToRad(shot.azimuthDeg!)
		const elevation = degToRad(shot.elevationDeg!)
		const world = createWorldTurn(mars.frame, "mars")!
		const direction = placeDirection(world, place("olympus-mons"))
		expect(
			Math.sin(azimuth) * Math.cos(elevation) * direction.x +
				Math.sin(elevation) * direction.y +
				Math.cos(azimuth) * Math.cos(elevation) * direction.z,
		).toBeCloseTo(1, 9)
	})

	it("beside its marker opens the photograph once that stands there", () => {
		onALaptop()
		const mars = scene("mars")
		mars.lookAt(place("olympus-mons"), 6)
		showPhotoPlace("mars-olympus-mons")
		mars.tick()
		expect(usePhotoSpotsStore.getState().open).toBeNull()
		settle()
		mars.lookAt(place("olympus-mons"), 3.5)
		mars.tick()
		mars.tick()
		expect(usePhotoSpotsStore.getState()).toMatchObject({
			open: { bodyId: "mars", placeId: "olympus-mons", index: 0 },
			wish: null,
		})
	})

	it("in the dock opens it at once, and keeps it while the world turns", () => {
		const mars = scene("mars")
		const spots = usePhotoSpotsStore.getState
		// the place is round the other side
		mars.lookAt({ lat: 4.59, lonEast: 317.44 }, 6)
		showPhotoPlace("mars-blue-sunset")
		const open = { bodyId: "mars", placeId: "gale-crater" }
		expect(spots().open).toMatchObject(open)
		mars.tick()
		expect(spots().wish).toBeNull()
		mars.tick(OPEN_GRACE_MS * 3)
		expect(spots().open).toMatchObject(open)
		settle()
		mars.lookAt(place("gale-crater"), 3.5)
		mars.tick()
		mars.tick(OPEN_GRACE_MS + 1)
		expect(spots().open).toMatchObject(open)
	})

	it("gives up when the viewer goes elsewhere, or the place never comes in sight", () => {
		onALaptop()
		const mars = scene("mars")
		mars.lookAt(place("gale-crater"), 6)
		showPhotoPlace("mars-frost")
		mars.tick()
		useSimStore.getState().jumpTo({ kind: "body", id: "earth" })
		mars.tick()
		expect(usePhotoSpotsStore.getState().wish).toBeNull()
		useSimStore.getState().jumpTo({ kind: "body", id: "mars" })
		showPhotoPlace("mars-frost")
		mars.tick()
		mars.tick(WISH_TIMEOUT_MS + 1)
		expect(usePhotoSpotsStore.getState().wish).toBeNull()
	})

	it("pauses a clock that would spin the place away, and leaves a slow one", () => {
		const mars = scene("mars")
		mars.lookAt(place("gale-crater"), 6)
		useSimStore.getState().setTimeWarp(60)
		showPhotoPlace("mars-frost")
		mars.tick()
		expect(useSimStore.getState().paused).toBe(false)
		useSimStore.getState().setTimeWarp(86_400)
		showPhotoPlace("mars-frost")
		mars.tick()
		expect(useSimStore.getState().paused).toBe(true)
	})

	it("only turns the world when asked to open nothing", () => {
		const mars = scene("mars")
		mars.lookAt(place("gale-crater"), 6)
		showPhotoPlace("mars-frost", { open: false, instant: true })
		mars.tick()
		expect(usePhotoSpotsStore.getState().wish).toBeNull()
		expect(useSimStore.getState().transition?.durationMs).toBe(0)
	})

	it("opens the photograph of the place it turned to also where a panel leaves its marker no room", () => {
		onALaptop()
		const mars = scene("mars", 768, 1024)
		const spots = usePhotoSpotsStore.getState
		mars.lookAt(place("gale-crater"), 6)
		showPhotoPlace("mars-curiosity-selfie")
		mars.tick()
		settle()
		// the open card ends 12 px short of the middle of the screen, where the place now is
		coverLeft(mars.layout, 372)
		mars.lookAt(place("gale-crater"), 3.5)
		expect(mars.tick()).not.toContain("gale-crater")
		expect(spots()).toMatchObject({
			open: { bodyId: "mars", placeId: "gale-crater" },
			wish: null,
		})
		// open, its marker shows the place, with the card's edge over its picture
		expect(mars.tick()).toContain("gale-crater")
		mars.tick(OPEN_GRACE_MS + 1)
		mars.tick(OPEN_GRACE_MS + 1)
		expect(spots().open).not.toBeNull()
		// not with its very point under the card
		coverLeft(mars.layout, 400)
		expect(mars.tick()).not.toContain("gale-crater")
	})
})

describe("a link to a placed photograph", () => {
	const spots = usePhotoSpotsStore.getState
	// what `turnsToPlace` makes of it (store/urlSyncPhoto.test.ts)
	const noCamera = true
	const withCamera = false

	it("without a camera turns the world in view in one jump, and opens the photograph only beside its marker", () => {
		// a phone: the card keeps the sheet
		expect(showLinkedPlace("mars-frost", noCamera)).toBe(true)
		expect(spots().open).toBeNull()
		expect(spots().wish).toMatchObject({
			index: null,
			turn: true,
			instant: true,
		})
		onALaptop()
		expect(showLinkedPlace("mars-frost", noCamera)).toBe(true)
		expect(spots().wish).toMatchObject({
			placeId: "utopia-planitia",
			index: 0,
			turn: true,
			instant: true,
		})
		// on the way to Mars it flies on to the place
		useSimStore.getState().setFocus("earth")
		useSimStore.getState().setFocus("mars")
		expect(showLinkedPlace("mars-frost", noCamera)).toBe(true)
		expect(spots().wish?.instant).toBe(false)
	})

	it("with a camera keeps it and the clock, and opens the photograph when its place is in sight", () => {
		onALaptop()
		const mars = scene("mars")
		mars.lookAt(place("utopia-planitia"), 3.5)
		const before = useSimStore.getState()
		expect(showLinkedPlace("mars-frost", withCamera)).toBe(true)
		mars.tick()
		mars.tick()
		expect(spots()).toMatchObject({
			open: { bodyId: "mars", placeId: "utopia-planitia", index: 0 },
			wish: null,
		})
		const after = useSimStore.getState()
		expect(after.transition).toBeNull()
		expect(after.shot).toBe(before.shot)
		expect(after.paused).toBe(false)
	})

	it("with a camera that shows the place from behind, from afar or under a panel opens nothing, then or later", () => {
		onALaptop()
		const mars = scene("mars")
		const opensNothing = () => {
			showLinkedPlace("mars-frost", withCamera)
			mars.tick()
			mars.tick()
			expect(spots()).toMatchObject({ open: null, wish: null })
			expect(useSimStore.getState().transition).toBeNull()
		}
		const { lat, lonEast } = place("utopia-planitia")
		mars.lookAt({ lat: -lat, lonEast: lonEast + 180 }, 3.5)
		opensNothing()
		// the viewer turns Mars to it afterwards
		mars.lookAt(place("utopia-planitia"), 3.5)
		mars.tick()
		expect(spots().open).toBeNull()
		mars.lookAt(place("utopia-planitia"), 18)
		mars.tick()
		opensNothing()
		mars.lookAt(place("utopia-planitia"), 3.5)
		coverLeft(mars.layout, 800)
		opensNothing()
	})

	it("with a camera and a clock that spins the place away leaves the clock running and opens nothing", () => {
		onALaptop()
		const mars = scene("mars")
		mars.lookAt(place("utopia-planitia"), 3.5)
		useSimStore.getState().setTimeWarp(1_000_000)
		showLinkedPlace("mars-frost", withCamera)
		mars.tick()
		mars.tick()
		expect(useSimStore.getState()).toMatchObject({
			paused: false,
			timeWarp: 1_000_000,
			transition: null,
		})
		expect(spots()).toMatchObject({ open: null, wish: null })
	})

	it("with a camera waits for the flight and the date's glide to end (Back to the start)", () => {
		onALaptop()
		const mars = scene("mars")
		mars.lookAt(place("utopia-planitia"), 3.5)
		useSimStore.getState().focus("mars", { shot: { distance: 0.6 } })
		useSimStore.getState().travelTo(JD)
		showLinkedPlace("mars-frost", withCamera)
		mars.tick()
		expect(spots().open).toBeNull()
		settle()
		mars.tick()
		expect(spots()).toMatchObject({ open: null, wish: { turn: false } })
		useSimStore.getState().setSimTime(JD)
		mars.tick()
		expect(spots().open).toMatchObject({ placeId: "utopia-planitia" })
	})

	it("with a camera does nothing on a phone, where the card keeps the sheet", () => {
		expect(showLinkedPlace("mars-frost", withCamera)).toBe(false)
		expect(spots()).toMatchObject({ open: null, wish: null })
	})

	it("does nothing with the layer off, without a place, or while another world is in view", () => {
		useSimStore.getState().setShowPhotoSpots(false)
		expect(showLinkedPlace("mars-frost", noCamera)).toBe(false)
		expect(useSimStore.getState().showPhotoSpots).toBe(false)
		useSimStore.getState().setShowPhotoSpots(true)
		expect(showLinkedPlace("mars-hubble", noCamera)).toBe(false)
		useSimStore.getState().jumpTo({ kind: "body", id: "earth" })
		expect(showLinkedPlace("mars-frost", noCamera)).toBe(false)
		expect(spots().wish).toBeNull()
	})

	it("does nothing while a tour runs, which has its own camera", () => {
		onALaptop()
		useTourStore.setState({ tour: TOURS[0] })
		for (const turn of [noCamera, withCamera])
			expect(showLinkedPlace("mars-frost", turn)).toBe(false)
		expect(spots()).toMatchObject({ open: null, wish: null })
		useTourStore.setState({ tour: null })
		expect(showLinkedPlace("mars-frost", noCamera)).toBe(true)
	})
})
