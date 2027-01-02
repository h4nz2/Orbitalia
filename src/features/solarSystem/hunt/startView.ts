/**
 * Where an Easy clue is asked from (#52): "Easy clues ask only for what can
 * be seen from where the hunt starts". That is the overview, with the names
 * on, or for a clue about moons the planet with its moons around it ("We are
 * at Jupiter."). Either way the answer is framed clear of the hunt panel in
 * the dock, so it is on screen without a single drag. The hunt asks the
 * navigation store for the view, like every feature: the camera has one
 * owner. On a phone the camera already frames everything in the band the
 * HUD leaves free above the clue (#61), so the clearance is that band.
 */
import { bodyById, moonsOf, sun, type Body } from "@/data"
import {
	childDistanceCurve,
	degToRad,
	displayDistanceKm,
	propagate,
	toUnits,
	type ScaleSettings,
	type Vec3,
} from "@/sim"
import {
	NO_INSETS,
	insetShares,
	useFreeAreaStore,
	type Insets,
} from "@/store/freeArea"
import { HOME_SHOT, homeShot } from "@/store/navigation"
import { useScaleStore } from "@/store/scale"
import { useSimStore } from "@/store/sim"

import { CAMERA_FOV_DEG, overviewDistance } from "../camera/framing"
import { prefersReducedMotion } from "../present/media"
import {
	SYSTEM_MARGIN,
	moonSystemShot,
	planetFramingRadii,
} from "../ui/moonSystem"
import type { HuntQuestion } from "./hunts"

/**
 * How far from where the camera draws its pivot (the centre of a `width` x
 * `height` screen, or of the band `insets` leave free on a phone, #61) the
 * scene is free of docked panels, px, towards each side.
 */
export interface Clearance {
	width: number
	height: number
	/** The HUD's bands at the top and bottom (shares of the height; a phone, #61). */
	insets: Insets
	left: number
	right: number
	up: number
	down: number
}

/** Room kept at the top and bottom for the HUD's bars (the picker, the time bar), px. */
export const BAR_ROOM_PX = 72
/** Room between the answer and a panel's edge, px. */
export const EDGE_ROOM_PX = 24

/**
 * The clearance left by the dock at `dock` (its rectangle on the screen;
 * null when empty): beside it (a panel at the right) or above it (a sheet
 * from the bottom), whichever leaves more. With `insets` (a phone, #61) the
 * camera frames the band between the HUD's stacks, the dock among them, and
 * the clearance is that band round its centre.
 */
export function clearanceOf(
	width: number,
	height: number,
	dock: { left: number; top: number } | null,
	insets: Insets = NO_INSETS,
): Clearance {
	const side = width / 2 - EDGE_ROOM_PX
	if (insets.top > 0 || insets.bottom > 0) {
		const band = Math.max(
			1,
			(height * (1 - insets.top - insets.bottom)) / 2 - EDGE_ROOM_PX,
		)
		return {
			width,
			height,
			insets,
			left: side,
			right: side,
			up: band,
			down: band,
		}
	}
	const bars = height / 2 - BAR_ROOM_PX
	const free = {
		width,
		height,
		insets: NO_INSETS,
		left: side,
		right: side,
		up: bars,
		down: bars,
	}
	if (dock === null) return free
	const beside = {
		...free,
		right: Math.max(1, Math.min(side, dock.left - width / 2 - EDGE_ROOM_PX)),
	}
	const above = {
		...free,
		down: Math.max(1, Math.min(bars, dock.top - height / 2 - EDGE_ROOM_PX)),
	}
	return roomOf(beside) >= roomOf(above) ? beside : above
}

/** The smallest of the four sides: what a round region about the centre can use. */
const roomOf = (clear: Clearance): number =>
	Math.min(clear.left, clear.right, clear.up, clear.down)

/**
 * The camera distance (in the units of `radius`) from which a sphere of
 * `radius` round the centre of the screen stays inside `clear`.
 */
export function clearFitDistance(
	radius: number,
	clear: Clearance,
	fovDeg = CAMERA_FOV_DEG,
): number {
	const tanHalf = Math.tan(degToRad(fovDeg) / 2)
	return (
		radius / Math.sin(Math.atan((tanHalf * roomOf(clear)) / (clear.height / 2)))
	)
}

/** Where `body` is drawn round the Sun at `jd`, scene units (the Sun itself: the origin). */
export function drawnPosition(
	body: Body,
	scale: ScaleSettings,
	jd: number,
): Vec3 {
	if (body.orbit === null || body.parentId !== sun.id)
		return { x: 0, y: 0, z: 0 }
	const p = propagate(body.orbit, jd)
	const km = Math.hypot(p.x, p.y, p.z)
	if (km === 0) return p
	const drawn =
		toUnits(
			displayDistanceKm(km, sun.radiusKm, sun.radiusKm, scale.orbitDistance),
		) / km
	return { x: p.x * drawn, y: p.y * drawn, z: p.z * drawn }
}

/**
 * Where a point drawn at `at` (scene units round the Sun) appears in the
 * overview, px from where the Sun is drawn on a screen `height` high (right
 * and down positive), the camera `distance` away at `elevationDeg` (the home
 * shot's) and at `azimuthDeg` (about +Y from +Z, the camera's convention).
 */
export function overviewPx(
	at: Vec3,
	distance: number,
	height: number,
	azimuthDeg = HOME_SHOT.azimuthDeg,
	fovDeg = CAMERA_FOV_DEG,
	elevationDeg = HOME_SHOT.elevationDeg,
): { x: number; y: number } {
	const azimuth = degToRad(azimuthDeg)
	// turned into the frame of a camera at azimuth 0, which looks from +z
	const x = at.x * Math.cos(azimuth) - at.z * Math.sin(azimuth)
	const z = at.x * Math.sin(azimuth) + at.z * Math.cos(azimuth)
	const elevation = degToRad(elevationDeg)
	const sin = Math.sin(elevation)
	const cos = Math.cos(elevation)
	const depth = Math.max(1e-9, distance - (z * cos + at.y * sin))
	const px = height / 2 / (depth * Math.tan(degToRad(fovDeg) / 2))
	return { x: x * px, y: (z * sin - at.y * cos) * px }
}

/** A name's room beside its body, px. */
export interface LabelRoom {
	width: number
	height: number
}

/**
 * The overview's shot distance (a multiple of the default, 1) from
 * `azimuthDeg` that keeps each point in `answers` (drawn positions) and a
 * name of `label` px beside it clear of the panels: 1 unless a panel would
 * cover one.
 */
export function overviewShotDistance(
	answers: readonly Vec3[],
	scale: ScaleSettings,
	clear: Clearance,
	label: LabelRoom = { width: 0, height: 0 },
	azimuthDeg = HOME_SHOT.azimuthDeg,
): number {
	const base = overviewDistance(
		scale,
		CAMERA_FOV_DEG,
		clear.width / clear.height,
		clear.insets,
	)
	// the overview a reset shows on this screen (#61: steeper on an upright one)
	const { elevationDeg } = homeShot(clear.height > clear.width)
	let distance = 1
	for (const at of answers) {
		const { x, y } = overviewPx(
			at,
			base,
			clear.height,
			azimuthDeg,
			CAMERA_FOV_DEG,
			elevationDeg,
		)
		const across = x >= 0 ? clear.right : clear.left
		const along = y >= 0 ? clear.down : clear.up
		// backing off by k divides the offset by about k; the name keeps its size
		const roomX = Math.max(1, across - label.width)
		const roomY = Math.max(1, along - label.height)
		distance = Math.max(distance, Math.abs(x) / roomX, Math.abs(y) / roomY)
	}
	return distance
}

/** The turns tried, nearest the home view first, degrees. */
const TURNS = Array.from({ length: 18 }, (_, i) => [i * 10, -(i + 1) * 10])
	.flat()
	.concat(180)

/**
 * The overview an Easy clue is asked from: the home view when the answer is
 * clear of the panels; else the system turned round the Sun the least that
 * brings the answer and its name into the clear (the planets keep their size,
 * which matters most in Poster, #54); backed off only when no turn is enough.
 */
export function overviewShot(
	answers: readonly Vec3[],
	scale: ScaleSettings,
	clear: Clearance,
	label: LabelRoom = { width: 0, height: 0 },
): { azimuthDeg: number; distance: number } {
	let best = { azimuthDeg: HOME_SHOT.azimuthDeg, distance: Infinity }
	for (const turn of TURNS) {
		const azimuthDeg = HOME_SHOT.azimuthDeg + turn
		const distance = overviewShotDistance(
			answers,
			scale,
			clear,
			label,
			azimuthDeg,
		)
		if (distance <= 1) return { azimuthDeg, distance: 1 }
		if (distance < best.distance) best = { azimuthDeg, distance }
	}
	return best
}

/**
 * The moons framed for a clue about `answers` at `planet`: the featured
 * moons out to the first one beyond the answers, so the answer has company
 * to be told apart from, and big enough to see.
 */
export function framedMoons(planet: Body, answers: readonly string[]): Body[] {
	const featured = moonsOf(planet.id).filter((moon) => moon.featured)
	const last = Math.max(
		...answers.map((id) => featured.findIndex((moon) => moon.id === id)),
	)
	return last < 0 ? featured : featured.slice(0, last + 2)
}

/** The shot distance (default framings of `planet`) that keeps `moons` clear of the panel. */
export function moonsShotDistance(
	planet: Body,
	moons: readonly Body[],
	scale: ScaleSettings,
	clear: Clearance,
): number {
	const curve = childDistanceCurve(scale, planet.parentId === null)
	let radii = 0
	for (const moon of moons) {
		if (moon.orbit === null) continue
		const apoapsisKm =
			moon.orbit.semiMajorAxisKm * (1 + moon.orbit.eccentricity)
		radii = Math.max(
			radii,
			displayDistanceKm(apoapsisKm, planet.radiusKm, 1, curve),
		)
	}
	if (radii === 0) return 1
	return Math.max(
		1,
		clearFitDistance(SYSTEM_MARGIN * radii, clear) /
			planetFramingRadii(planet, clear.width / clear.height, clear.insets),
	)
}

/**
 * The room the answer's name takes beside it, px: its label as drawn now,
 * plus the picture an Easy clue adds (about two letters wide).
 */
function labelRoom(id: string): LabelRoom {
	const label = document.querySelector<HTMLElement>(
		`[data-label-layer] [data-body="${id}"]`,
	)
	const font =
		label === null ? 16 : parseFloat(getComputedStyle(label).fontSize)
	return {
		// eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing -- 0 is a label that is not laid out (hidden): its width is guessed like a missing one's
		width: (label?.offsetWidth || 4 * font) + 2.4 * font,
		height: 1.6 * font,
	}
}

/** The screen's clearance now: the viewport beside the dock's panels, or the band a phone's HUD leaves free (#61). */
function clearanceNow(): Clearance {
	const { area } = useFreeAreaStore.getState()
	const width = area.width || window.innerWidth || 1
	const height = area.height || window.innerHeight || 1
	const dock = document.querySelector<HTMLElement>('[data-testid="dock"]')
	const rect = dock?.getBoundingClientRect()
	return clearanceOf(
		width,
		height,
		rect === undefined || rect.width === 0 || rect.height === 0 ? null : rect,
		insetShares(area),
	)
}

/**
 * Takes the camera to where an Easy clue is asked from: names on, nothing
 * selected, the Sun in the middle; then the overview, or the planet `at`
 * with its moons (the Moons layer on). Reduced motion jumps. It is one step
 * of the view history (#46), like a tour stop: Back returns to where the
 * viewer was before the clue; a clue asked where the camera already is
 * leaves no entry (the recorder writes in place when nothing changed).
 */
export function goToStart(question: HuntQuestion, sim = useSimStore): void {
	sim.getState().markStep()
	const store = sim.getState()
	const scale = useScaleStore.getState().scale
	const clear = clearanceNow()
	const jump = prefersReducedMotion()
	if (!store.showLabels) store.setShowLabels(true)
	const planet = question.at === undefined ? null : bodyById.get(question.at)
	if (planet === null || planet === undefined) {
		const answers = question.answers.flatMap((id) => {
			const body = bodyById.get(id)
			return body === undefined
				? []
				: [drawnPosition(body, scale, store.simTimeJD)]
		})
		store.reset()
		const shot = overviewShot(
			answers,
			scale,
			clear,
			labelRoom(question.answers[0]),
		)
		if (shot.distance > 1 || shot.azimuthDeg !== HOME_SHOT.azimuthDeg || jump) {
			sim.getState().overview({
				shot,
				durationMs: jump ? 0 : undefined,
			})
		}
		return
	}
	if (!store.showMoons) store.setShowMoons(true)
	store.reset()
	const moons = framedMoons(planet, question.answers)
	const shot = moonSystemShot(
		planet,
		moons,
		scale,
		clear.width / clear.height,
		store.simTimeJD,
		clear.insets,
	)
	sim.getState().goTo(
		{ kind: "body", id: planet.id },
		{
			shot: {
				...shot,
				distance: Math.max(
					shot.distance,
					moonsShotDistance(planet, moons, scale, clear),
				),
			},
			durationMs: jump ? 0 : undefined,
		},
	)
}
