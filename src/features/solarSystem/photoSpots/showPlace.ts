/**
 * "Show this photograph's place" (#79): turns the world so that the place
 * faces the viewer, and opens its marker on that photograph. The one action
 * behind the card's "Show where" (./ShowWhere.tsx) and a link to a placed
 * photograph (`photos/PhotoLink.tsx`), whose own view comes first.
 */
import { photoById, placesOf } from "@/data/photos"
import { bodyById } from "@/data"
import { usePhotoSpotsStore } from "@/store/photoSpots"
import { useSimStore } from "@/store/sim"
import { useTourStore } from "@/store/tour"

import { prefersReducedMotion } from "../present/media"
import { panelFloats } from "./panel"
import { canHaveSpots } from "./rules"

/** Where a photograph's marker is: its world, its place and its turn there; null when it has none. */
export function spotOfPhoto(
	photoId: string,
): { bodyId: string; placeId: string; index: number } | null {
	const photo = photoById.get(photoId)
	if (photo?.place === undefined) return null
	const body = bodyById.get(photo.subject)
	if (body === undefined || !canHaveSpots(body)) return null
	const place = placesOf(body.id).find((entry) => entry.id === photo.place)
	const index = place?.photos.findIndex((entry) => entry.id === photoId) ?? -1
	return place === undefined || index < 0
		? null
		: { bodyId: body.id, placeId: place.id, index }
}

export interface ShowPlaceOptions {
	/**
	 * Open the photograph too (default): beside its marker once that stands
	 * there, in the dock at once, so a phone's sheet makes room for the turn.
	 * False only turns the world.
	 */
	open?: boolean
	/** Jump instead of flying; by default when the viewer prefers reduced motion. */
	instant?: boolean
}

/**
 * Shows where a photograph was taken; false when it has no place the app can
 * show. The layer is switched on if it was off. A clock that spins the world
 * too fast to see the place is paused. No step of the view history, unless it
 * goes to another world.
 */
export function showPhotoPlace(
	photoId: string,
	{ open = true, instant = prefersReducedMotion() }: ShowPlaceOptions = {},
): boolean {
	const spot = spotOfPhoto(photoId)
	if (spot === null) return false
	const sim = useSimStore.getState()
	if (!sim.showPhotoSpots) sim.setShowPhotoSpots(true)
	const spots = usePhotoSpotsStore.getState()
	const beside = panelFloats()
	if (open && !beside) spots.show(spot.bodyId, spot.placeId, spot.index)
	spots.setWish({
		bodyId: spot.bodyId,
		placeId: spot.placeId,
		index: open && beside ? spot.index : null,
		turn: true,
		instant,
	})
	return true
}

/**
 * A link to a placed photograph, whose card opens on it (#78), with the layer
 * on and its world in view. A tour has its own camera.
 *
 * - `turn`, for a link that says nothing of the camera (`turnsToPlace`): the
 *   world turns to the place, in one jump like the rest of a link (on the way
 *   there it goes straight to the place), and the photograph opens beside its
 *   marker.
 * - Not for one that does, as every address the app writes, nor for Back: the
 *   view that was shared comes back as it was, camera and clock, and the
 *   photograph opens beside its marker only if its place is in sight there.
 *
 * In a phone's sheet the card keeps its place either way. Returns whether
 * there is anything to show.
 */
export function showLinkedPlace(photoId: string, turn: boolean): boolean {
	const { showPhotoSpots, view, transition } = useSimStore.getState()
	const spot = spotOfPhoto(photoId)
	if (
		spot === null ||
		!showPhotoSpots ||
		view.kind !== "body" ||
		view.id !== spot.bodyId ||
		useTourStore.getState().tour !== null
	)
		return false
	if (!turn) {
		if (!panelFloats()) return false
		usePhotoSpotsStore
			.getState()
			.setWish({ ...spot, turn: false, instant: true })
		return true
	}
	return showPhotoPlace(photoId, {
		open: panelFloats(),
		instant: transition === null || prefersReducedMotion(),
	})
}
