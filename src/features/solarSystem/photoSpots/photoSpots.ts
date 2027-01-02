/**
 * The photographs' markers, every frame (#79; docs/ARCHITECTURE.md,
 * "Photographs on the worlds"): a `LabelExtension` that stands each place's
 * marker on its exact point of the focused world, so markers and names share
 * one layout (#74) and never lie over each other.
 *
 * - **Which:** the places of the world in focus, as `PhotoSpotLayer` rendered
 *   them (`hold`), by the catalogue's priority; the layout places at most
 *   `layout.density.photoSpots` of them.
 * - **When** (./rules.ts): the switch is on, the world is close and drawn
 *   turning slowly, the place faces the viewer, and nothing else has the
 *   screen (the opening, the quick look, a hunt's clue).
 * - **The open photograph** (`usePhotoSpotsStore`): its marker comes before
 *   every other; its panel stands beside it (./panelPlace.ts) where the screen
 *   has room (`panelFloats`), and it closes once its marker has been gone for
 *   `OPEN_GRACE_MS`, the time the camera is on its way not counted.
 * - **A wish to be shown a place** (./showPlace.ts): the camera turns the
 *   world to it, then its photograph opens, if it is to stand beside it; with
 *   the camera left alone it opens only if the place is in sight. Whether the
 *   layout had room for its marker does not matter: open, it is `pinned`.
 *
 * Nothing here renders React: positions go through the label board, the fade
 * towards the disc's edge into a CSS variable of the marker's element.
 */
import { Vector3, type PerspectiveCamera } from "three"

import { placesOf, type PlaceWithPhotos } from "@/data/photos"
import { useHuntStore } from "@/store/hunt"
import { usePhotoSpotsStore, type PlaceWish } from "@/store/photoSpots"
import { useSimStore } from "@/store/sim"
import { useSpinStore } from "@/store/spin"
import { useTourStore } from "@/store/tour"

import { DOCK_ENTRIES } from "../dock/exclusive"
import { useIntroStore } from "../intro/intro"
import {
	BUDGET,
	SIDE,
	isKeptOut,
	putOnSide,
	setMovingKeepOut,
	type LabelLayout,
} from "../labels/layout"
import type { LabelExtension } from "../labels/project"
import { isQuickLook } from "../quickLook/quickLook"
import type { SimFrame } from "../scene/simFrame"
import { panelFloats, photoPanel } from "./panel"
import { isNear, placePanel, type PanelSide, type Rect } from "./panelPlace"
import {
	createWorldTurn,
	placeDirection,
	placeOnScreen,
	shotOver,
	turnWorld,
	type PlaceOnScreen,
	type WorldTurn,
} from "./place"
import {
	PHOTO_SPOT_SLOTS,
	SPOT_LIMB_HIDE,
	SPOT_MAX_TURN_DEG_PER_S,
	SPOT_TURN_HOLD_MS,
	canHaveSpots,
	clockTurnDegPerS,
	isCloseEnough,
	isNearEnoughForDock,
	limbOpacity,
	turnDegPerS,
	type TurnSample,
} from "./rules"

/** An open photograph closes once its marker has been gone for this long, ms. */
export const OPEN_GRACE_MS = 700
/** How close "show this place" brings the camera at least, as a multiple of the default framing: markers show here on every screen. */
export const SHOW_PLACE_DISTANCE = 0.55
/** A place that has not come in sight by then is not opened any more, ms. */
export const WISH_TIMEOUT_MS = 10_000
/** How often the panel looks where the interface's own panels are, ms. */
const ROOM_INTERVAL_MS = 250

/**
 * Rank of the `k`-th place's marker (lower first; `labelRank`): before every
 * body's name. A moon's goes, and the focused world's own steps to another
 * side of its disc, pointed at or not: a marker stands on one point, a name
 * has eight sides. The one whose photograph is open comes before everything but
 * a flash's label.
 */
export const spotRank = (k: number, bodyCount: number, open: boolean): number =>
	(open ? -4.5 : -3.5) * bodyCount + k / 1000

/** Something else has the screen: the opening, the quick look, or a hunt's clue (whose answer a marker could give away). */
function stepsAside(): boolean {
	if (useIntroStore.getState().status === "playing") return true
	if (isQuickLook(useTourStore.getState().tour?.id)) return true
	const hunt = useHuntStore.getState()
	return hunt.open && hunt.key !== null && !hunt.choosing
}

export interface PhotoSpots extends LabelExtension {
	/** The places whose elements are in the slots, in slot order (`PhotoSpotLayer`'s, after it rendered); null: none. */
	hold: (bodyId: string | null, places: readonly PlaceWithPhotos[]) => void
}

/**
 * @param elements the label board's, for the fade of each marker
 * @param firstSlot the first of `PHOTO_SPOT_SLOTS` label slots
 * @param panelSelector what an open photograph's panel keeps clear of (`keepOutSelector`)
 */
export function createPhotoSpots(
	frame: SimFrame,
	elements: readonly (HTMLElement | null)[],
	firstSlot: number,
	panelSelector: string,
	now: () => number = () => performance.now(),
): PhotoSpots {
	let heldId: string | null = null
	let places: readonly PlaceWithPhotos[] = []
	let fresh = false

	// the world in focus: how it is turned, and how fast it was last drawn turning
	let worldId: string | null = null
	let world: WorldTurn | null = null
	let sampled = false
	let last: TurnSample = { angle: 0, days: 0, ms: 0 }
	let next: TurnSample = { angle: 0, days: 0, ms: 0 }
	let fastUntil = -Infinity
	let shown = false

	let goneSince: number | null = null
	let wishTaken: PlaceWish | null = null
	let wishAt = 0
	const panel = createPanelMover(panelSelector)

	const on: PlaceOnScreen = { x: 0, y: 0, depth: 0, facing: 0 }
	const direction = new Vector3()
	const centre = new Vector3()
	const fades = new Float64Array(PHOTO_SPOT_SLOTS).fill(Number.NaN)

	/** Turns the world in focus and notes whether it is drawn turning too fast. */
	const followWorld = (id: string | null, at: number) => {
		if (id !== worldId) {
			worldId = id
			const turned = id === null ? null : createWorldTurn(frame, id)
			world = turned !== null && canHaveSpots(turned.body) ? turned : null
			sampled = false
			shown = false
		}
		if (world === null) return
		next.angle = turnWorld(world, frame)
		next.days = world.spin.parentIndex < 0 ? frame.spinJD : frame.jd
		next.ms = at
		const { periodHours } = world.body.rotation
		if (
			sampled &&
			turnDegPerS(last, next, periodHours) > SPOT_MAX_TURN_DEG_PER_S
		) {
			fastUntil = at + SPOT_TURN_HOLD_MS
		}
		sampled = true
		const spare = last
		last = next
		next = spare
	}

	/** Takes up a wish to be shown a place: turns the camera to it, unless that is to stay. */
	const followWish = (at: number) => {
		const { wish, setWish } = usePhotoSpotsStore.getState()
		if (wish === null) {
			wishTaken = null
			return
		}
		const sim = useSimStore.getState()
		const there = sim.view.kind === "body" && sim.view.id === wish.bodyId
		if (wish !== wishTaken) {
			wishTaken = wish
			wishAt = at
			const target = createWorldTurn(frame, wish.bodyId)
			const place = placesOf(wish.bodyId).find((p) => p.id === wish.placeId)
			if (
				target === null ||
				place === undefined ||
				!canHaveSpots(target.body)
			) {
				setWish(null)
				return
			}
			const { rotation } = target.body
			const spinsAway =
				!sim.paused &&
				clockTurnDegPerS(rotation, sim.timeWarp, useSpinStore.getState().mode) >
					SPOT_MAX_TURN_DEG_PER_S
			if (!wish.turn) {
				if (spinsAway || !there) setWish(null)
				return
			}
			// it would be round the other side before the camera is there
			if (spinsAway) sim.setPaused(true)
			placeDirection(target, place, direction)
			// turning the world in view is no step of the view history; going to another is
			if (!there) sim.markStep()
			sim.focus(wish.bodyId, {
				shot: {
					...shotOver(direction),
					distance: Math.min(
						SHOW_PLACE_DISTANCE,
						there ? (sim.shot?.distance ?? Infinity) : Infinity,
					),
				},
				...(wish.instant ? { durationMs: 0 } : {}),
			})
			if (wish.index === null) setWish(null)
			return
		}
		if (!there || at - wishAt > WISH_TIMEOUT_MS) setWish(null)
	}

	/**
	 * Opens the wished photograph once the camera and the clock have arrived and
	 * its place is in sight, its marker placed or not (a panel it would touch
	 * drops it). Where the camera was left alone, a place out of sight then is
	 * none to wait for: it must not pop up as the viewer turns the world later.
	 */
	const meetWish = (inSight: boolean, at: number) => {
		const { wish, setWish, show } = usePhotoSpotsStore.getState()
		if (wish === null || wish !== wishTaken || heldId !== wish.bodyId) return
		const { transition, clock } = useSimStore.getState()
		if (transition !== null || clock.glide !== null || at < fastUntil) return
		if (inSight) show(wish.bodyId, wish.placeId, wish.index ?? 0)
		else if (!wish.turn) setWish(null)
	}

	/** The fade towards the disc's edge, on the marker itself: the board owns its element's opacity. */
	const writeFade = (k: number, fade: number) => {
		const step = Math.round(fade * 20) / 20
		if (fades[k] === step) return
		fades[k] = step
		elements[firstSlot + k]?.style.setProperty("--spot-fade", String(step))
	}

	/** Whether a moon passing in front covers the point `on`. */
	const behindAMoon = (layout: LabelLayout): boolean => {
		for (let o = 0; o < layout.orderLength; o++) {
			const j = layout.order[o]
			if (j >= frame.bodies.length || j === world?.index) continue
			if (layout.depth[j] >= on.depth) continue
			const away = Math.hypot(on.x - layout.cx[j], on.y - layout.cy[j])
			if (away < layout.radius[j]) return true
		}
		return false
	}

	return {
		hold(bodyId, held) {
			heldId = bodyId
			places = held.slice(0, PHOTO_SPOT_SLOTS)
			fresh = true
		},
		fill(layout: LabelLayout, camera: PerspectiveCamera, pxPerUnit: number) {
			const at = now()
			if (fresh) {
				fresh = false
				const end = Math.min(layout.count, firstSlot + PHOTO_SPOT_SLOTS)
				layout.visible.fill(0, firstSlot, end)
				layout.opacity.fill(0, firstSlot, end)
				fades.fill(Number.NaN)
			}
			followWish(at)

			const sim = useSimStore.getState()
			const spots = usePhotoSpotsStore.getState()
			const id = sim.view.kind === "body" ? sim.view.id : null
			followWorld(id, at)

			let { open } = spots
			if (open !== null && (open.bodyId !== id || !sim.showPhotoSpots)) {
				spots.close()
				open = null
			}

			let discPx = 0
			if (world !== null) {
				const r = frame.renderRadius(world.index)
				const d = frame
					.renderPosition(world.index, centre)
					.distanceTo(camera.position)
				discPx = d > r ? (pxPerUnit * r) / Math.sqrt(d * d - r * r) : Infinity
			}
			const allowed =
				world !== null &&
				sim.showPhotoSpots &&
				heldId === id &&
				at >= fastUntil &&
				!stepsAside()
			shown =
				allowed &&
				isCloseEnough(
					discPx,
					layout.viewportWidth,
					layout.viewportHeight,
					shown,
					open !== null,
				)
			// the one open in the dock also where the sheet has made the world small
			const openShown =
				shown ||
				(allowed &&
					open !== null &&
					!panelFloats() &&
					isNearEnoughForDock(sim.shot?.distance))

			const { eligible, visible, opacity, width, height } = layout
			const n = frame.bodies.length
			const { wish } = usePhotoSpotsStore.getState()
			let openMarker: Rect | null = null
			let wishInSight = false
			for (let k = 0; k < PHOTO_SPOT_SLOTS; k++) {
				const slot = firstSlot + k
				if (slot >= layout.count) break
				eligible[slot] = 0
				if (world === null || heldId !== id || k >= places.length) {
					visible[slot] = 0
					opacity[slot] = 0
					continue
				}
				const place = places[k]
				// placed last frame: now its thumbnail may be asked for
				if (visible[slot] === 1 && !spots.seen.has(place.id))
					spots.markSeen(place.id)
				placeDirection(world, place, direction)
				const ahead = placeOnScreen(
					frame,
					world.index,
					direction,
					camera,
					layout.viewportWidth,
					layout.viewportHeight,
					on,
				)
				// the marker stands on its point: the box's bottom centre
				layout.cx[slot] = on.x
				layout.cy[slot] = on.y - height[slot] / 2
				layout.depth[slot] = on.depth
				layout.radius[slot] = 0
				layout.centred[slot] = 1
				layout.budgeted[slot] = BUDGET.photoSpots
				const isOpen = open?.placeId === place.id
				const inSight =
					(isOpen ? openShown : shown) &&
					ahead &&
					on.facing >= SPOT_LIMB_HIDE &&
					!behindAMoon(layout)
				const onScreen =
					on.x >= 0 &&
					on.x <= layout.viewportWidth &&
					on.y >= 0 &&
					on.y <= layout.viewportHeight
				const covered = isKeptOut(layout, on.x, on.y)
				// the open one shows its point though a panel's edge lies over its picture
				layout.pinned[slot] = isOpen && !covered ? 1 : 0
				const isWished = wish?.placeId === place.id
				if (isWished) {
					// turned to, it opens wherever it stands; otherwise not from behind a panel
					wishInSight = inSight && onScreen && (wish.turn || !covered)
				}
				if (isOpen && inSight && onScreen) {
					openMarker = {
						x: on.x - width[slot] / 2,
						y: on.y - height[slot],
						width: width[slot],
						height: height[slot],
					}
				}
				if (!inSight || (!isOpen && covered)) {
					visible[slot] = 0
					// fading out: it stays on its point
					if (ahead && opacity[slot] > 0)
						putOnSide(layout, slot, SIDE.centre, 0)
					else opacity[slot] = 0
					continue
				}
				writeFade(k, limbOpacity(on.facing))
				// the one to be opened next has to come up
				layout.rank[slot] = spotRank(k, n, isOpen || isWished)
				eligible[slot] = 1
				layout.order[layout.orderLength++] = slot
			}

			meetWish(wishInSight, at)

			// the open photograph goes a moment after its marker; on the way to it the marker may yet come
			if (open === null || openMarker !== null || sim.transition !== null)
				goneSince = null
			else if (goneSince === null) goneSince = at
			else if (at - goneSince > OPEN_GRACE_MS) {
				goneSince = null
				spots.close()
				open = null
			}
			if (open === null) panel.leave(layout)
			else if (openMarker !== null && world !== null) {
				const room = panel.move(
					layout,
					open.placeId,
					openMarker,
					layout.cx[world.index],
					at,
				)
				if (!room) spots.close()
			}
		},
	}
}

/** Whether one of the dock's panels is open (a tour's card is not one). */
const openDockEntries = () =>
	DOCK_ENTRIES.filter((entry) => entry.id !== "photo" && entry.isOpen())

/**
 * Moves the panel (./panel.ts) beside the open marker. A dock panel in its
 * place when it opens closes, the photograph being the last thing asked for;
 * one opened later that leaves it no room closes the photograph instead.
 */
function createPanelMover(selector: string) {
	let placeId: string | null = null
	let side: PanelSide | null = null
	let readAt = -Infinity
	let interfaceRects: Rect[] = []
	let dockRects: Rect[] = []

	/** Where the interface's panels are now, the dock's apart. */
	const readRoom = (element: HTMLElement, at: number) => {
		readAt = at
		interfaceRects = []
		dockRects = []
		const origin = (
			element.offsetParent ?? document.documentElement
		).getBoundingClientRect()
		for (const other of document.querySelectorAll(selector)) {
			if (element.contains(other)) continue
			const box = other.getBoundingClientRect()
			if (box.width <= 0 || box.height <= 0) continue
			const inDock = other.closest("[data-dock]") !== null
			const rects = inDock ? dockRects : interfaceRects
			rects.push({
				x: box.left - origin.left,
				y: box.top - origin.top,
				width: box.width,
				height: box.height,
			})
		}
	}

	return {
		leave(layout: LabelLayout): void {
			if (placeId === null) return
			placeId = null
			side = null
			setMovingKeepOut(layout, null)
		},
		/** Returns false when a dock panel opened since has taken its room: the photograph closes. */
		move(
			layout: LabelLayout,
			openId: string,
			marker: Rect,
			discX: number,
			at: number,
		): boolean {
			const { element, width, height } = photoPanel
			if (element === null || width <= 0 || !panelFloats()) {
				setMovingKeepOut(layout, null)
				return true
			}
			const request = {
				marker,
				discX,
				width,
				height,
				viewport: {
					width: layout.viewportWidth,
					height: layout.viewportHeight,
				},
				side,
			}
			if (openId !== placeId) {
				placeId = openId
				readRoom(element, at)
				const ideal = placePanel({
					...request,
					side: null,
					keepOut: interfaceRects,
				})
				const entries = openDockEntries()
				if (
					entries.length > 0 &&
					dockRects.some((rect) => isNear({ ...ideal, width, height }, rect))
				) {
					for (const entry of entries) entry.close()
					// gone from the page by the next frame, which looks again
					readAt = -Infinity
					return true
				}
			}
			if (at - readAt > ROOM_INTERVAL_MS) readRoom(element, at)
			const spot = placePanel({
				...request,
				keepOut: [...interfaceRects, ...dockRects],
			})
			if (!spot.clear && openDockEntries().length > 0) return false
			side = spot.side
			const x = Math.round(spot.x)
			const y = Math.round(spot.y)
			const transform = `translate(${x}px, ${y}px)`
			if (element.style.transform !== transform)
				element.style.transform = transform
			if (element.dataset.placed !== "true") element.dataset.placed = "true"
			setMovingKeepOut(layout, { x, y, width, height })
			return true
		},
	}
}
