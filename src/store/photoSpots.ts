/**
 * The photographs on the worlds (#79; docs/ARCHITECTURE.md, "Photographs on
 * the worlds"): which place's photograph is open beside its marker (or in a
 * phone's sheet), and the wish to be shown one.
 *
 * The layer switch is a scene layer like the others (`showPhotoSpots` in
 * ./sim.ts, `photoSpots=false` in a link). Where the markers are and whether
 * they show is worked out every frame by
 * `features/solarSystem/photoSpots/photoSpots.ts`, which also closes the
 * photograph when its marker goes. Which photograph the *card* shows is not
 * here: that is the card's own store (#78).
 */
import { create } from "zustand"

/** A place's photograph on show: which place, and which of its photographs. */
export interface OpenPhotoSpot {
	readonly bodyId: string
	readonly placeId: string
	/** Index into the place's photographs (`placesOf`). */
	readonly index: number
}

/** "Show this place": the scene takes it up on its next frame. */
export interface PlaceWish {
	readonly bodyId: string
	readonly placeId: string
	/** The photograph to open once the camera is there; null: only turn the world. */
	readonly index: number | null
	/**
	 * Turn the world to the place (and pause a clock that would spin it away).
	 * False: the camera and the clock stay as they are, and the photograph opens
	 * only if its place is in sight (a link that carries its own view).
	 */
	readonly turn: boolean
	/** Jump instead of flying (a link opening, reduced motion). */
	readonly instant: boolean
}

export interface PhotoSpotsState {
	open: OpenPhotoSpot | null
	wish: PlaceWish | null
	/**
	 * The places whose marker has been on screen: only their thumbnails are
	 * ever asked of the agencies' servers.
	 */
	seen: ReadonlySet<string>
	/** Opens a place's photograph, in place of any other. */
	show: (bodyId: string, placeId: string, index?: number) => void
	/** The next (1) or previous (-1) of the place's `count` photographs, round and round. */
	step: (by: 1 | -1, count: number) => void
	close: () => void
	setWish: (wish: PlaceWish | null) => void
	markSeen: (placeId: string) => void
}

export const usePhotoSpotsStore = create<PhotoSpotsState>()((set, get) => ({
	open: null,
	wish: null,
	seen: new Set(),
	show: (bodyId, placeId, index = 0) =>
		set({ open: { bodyId, placeId, index }, wish: null }),
	step: (by, count) => {
		const { open } = get()
		if (open === null || count < 1) return
		set({ open: { ...open, index: (open.index + by + count) % count } })
	},
	close: () => {
		if (get().open !== null) set({ open: null })
	},
	setWish: (wish) => {
		if (get().wish !== wish) set({ wish })
	},
	markSeen: (placeId) => {
		const { seen } = get()
		if (!seen.has(placeId)) set({ seen: new Set([...seen, placeId]) })
	},
}))

export default usePhotoSpotsStore
