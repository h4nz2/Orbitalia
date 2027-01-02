/**
 * When the photographs' markers show (#79; docs/ARCHITECTURE.md, "Photographs
 * on the worlds"). Pure: ./photoSpots.ts applies these every frame, and every
 * number a rule depends on has its name here.
 */
import type { Body } from "@/data"
import type { Photo } from "@/data/photos"
import { maxSpinStepDays, type SpinMode } from "@/sim"

/** Most places one world can show markers for (label slots); its first ones by priority. */
export const PHOTO_SPOT_SLOTS = 16

/**
 * "Close" is a disc of at least this share of the canvas's height, in radius.
 * The framing a world opens with draws it at 0.204 of the height on every
 * screen (6 radii away through a 45° lens), so the markers never show by
 * themselves, and zooming in to about 0.8 of that distance brings them: 200 px
 * on a 1366x768 laptop, 281 px at 1920x1080.
 */
export const SPOT_MIN_DISC_SHARE = 0.26
/**
 * The same on a screen held upright, whose narrow side is the width: the whole
 * disc should still fit across when the markers come. 190 px on a
 * 390x844 phone (its opening framing: 172 px), a zoom to 0.9.
 */
export const SPOT_MIN_DISC_SHARE_UPRIGHT = 0.225
/** Smallest disc radius with room for a marker, px, however low the screen (a phone on its side). */
export const SPOT_MIN_DISC_PX = 120
/** Markers on screen stay until the disc is this much smaller than it had to be, so a zoom resting on the limit does not blink. */
export const SPOT_DISC_HYSTERESIS = 0.04
/** An open photograph, and the markers round it, stay until the disc is below this share of the limit. */
export const OPEN_SPOT_DISC_SHARE = 0.65
/**
 * In the dock an open photograph is judged by the camera's distance instead, a
 * multiple of the world's own framing: a phone's sheet pulled up with it makes
 * the camera frame the world into a thinner band (#61), down to a disc of 60 px,
 * which must not close what is being read. The multiple is the viewer's own
 * zoom; at this one `OPEN_SPOT_DISC_SHARE` closes it on a laptop.
 */
export const OPEN_SPOT_DOCK_DISTANCE = 1.2

/** The disc radius (px) from which a world shows its markers on a `width` x `height` canvas. */
export const spotMinDiscPx = (width: number, height: number): number =>
	Math.max(
		SPOT_MIN_DISC_PX,
		(width < height ? SPOT_MIN_DISC_SHARE_UPRIGHT : SPOT_MIN_DISC_SHARE) *
			height,
	)

/** Whether a world drawn `discPx` in radius is close enough for its markers. */
export const isCloseEnough = (
	discPx: number,
	width: number,
	height: number,
	wasShown: boolean,
	open = false,
): boolean =>
	discPx >=
	spotMinDiscPx(width, height) *
		(open ? OPEN_SPOT_DISC_SHARE : wasShown ? 1 - SPOT_DISC_HYSTERESIS : 1)

/**
 * Whether the camera is near enough for a photograph open in the dock to stay;
 * `distance` is the settled shot's, unknown while the camera is on its way.
 */
export const isNearEnoughForDock = (distance: number | undefined): boolean =>
	distance === undefined || distance <= OPEN_SPOT_DOCK_DISTANCE

/** Facing (the cosine of `PlaceOnScreen`) below which a place is at the disc's edge: no marker. */
export const SPOT_LIMB_HIDE = 0.15
/** Facing from which its marker is fully drawn; between the two it fades. */
export const SPOT_LIMB_FULL = 0.4
/** How much of a marker is left just before it goes. */
export const SPOT_LIMB_LEAST = 0.3

/** How much of a marker shows by where its place faces: 0 (gone) to 1. */
export function limbOpacity(facing: number): number {
	if (!(facing >= SPOT_LIMB_HIDE)) return 0
	const t = (facing - SPOT_LIMB_HIDE) / (SPOT_LIMB_FULL - SPOT_LIMB_HIDE)
	return Math.min(1, SPOT_LIMB_LEAST + (1 - SPOT_LIMB_LEAST) * t)
}

/** A world turning faster than this on screen hides its markers, degrees per second. */
export const SPOT_MAX_TURN_DEG_PER_S = 3
/** The markers come back once the world has been slow for this long, ms (a stepped or stuttering clock does not blink them). */
export const SPOT_TURN_HOLD_MS = 300

const TURN = 2 * Math.PI

/** What a turn rate is measured between: two drawn frames of one world. */
export interface TurnSample {
	/** Spin angle as drawn, radians. */
	angle: number
	/** The time that angle stands for (`spinJD`; a locked moon's: `jd`), days. */
	days: number
	/** Real time, ms. */
	ms: number
}

/**
 * How fast a world is drawn turning between two frames, degrees per real
 * second, whatever turns it: a fast clock, a date glide, a spin mode. From the
 * drawn angles; where more than half a turn went by between the frames those
 * say nothing (a wheel in a film standing still), and the period does.
 */
export function turnDegPerS(
	from: TurnSample,
	to: TurnSample,
	periodHours: number | null,
): number {
	const seconds = (to.ms - from.ms) / 1000
	if (!(seconds > 0)) return 0
	const turns =
		periodHours === null || periodHours === 0
			? 0
			: (Math.abs(to.days - from.days) * 24) / Math.abs(periodHours)
	if (turns > 0.5) return (turns * 360) / seconds
	const raw = Math.abs(to.angle - from.angle) % TURN
	return ((Math.min(raw, TURN - raw) / TURN) * 360) / seconds
}

/** How fast a clock at `warp` simulated seconds per second draws a world turning in this spin mode, degrees per second. */
export function clockTurnDegPerS(
	rotation: Pick<Body["rotation"], "periodHours" | "synchronous">,
	warp: number,
	mode: SpinMode,
): number {
	const { periodHours } = rotation
	if (periodHours === null || periodHours === 0) return 0
	const days = Math.abs(warp) / 86_400
	// a locked moon follows its planet whatever the spin mode
	const drawn =
		rotation.synchronous === true
			? days
			: Math.min(days, maxSpinStepDays(mode, 1000))
	return (drawn * 24 * 360) / Math.abs(periodHours)
}

/** The worlds without ground to stand a marker on: the Sun and the giants, whatever the data says. */
const WITHOUT_GROUND: ReadonlySet<string> = new Set([
	"sun",
	"jupiter",
	"saturn",
	"uranus",
	"neptune",
])

/**
 * Whether the app knows where longitude 0 of a world is, so that a place can
 * be put on it: from the IAU's pole and prime meridian, or because the world
 * is locked and its meridian faces its planet. Not known for most small bodies
 * (Eros, Bennu, the comets), nor for the moons that tumble or whose turn is not
 * in the data: they are drawn turned some way or other.
 */
export const hasKnownMeridian = (
	rotation: Pick<
		Body["rotation"],
		"periodHours" | "primeMeridianDeg" | "poleRaDeg" | "synchronous"
	>,
): boolean =>
	rotation.periodHours !== null &&
	(rotation.synchronous === true ||
		(rotation.primeMeridianDeg !== undefined &&
			rotation.poleRaDeg !== undefined))

/** Whether a world can have markers at all: it has ground, and its places can be found on it. */
export const canHaveSpots = (body: Pick<Body, "id" | "rotation">): boolean =>
	!WITHOUT_GROUND.has(body.id) && hasKnownMeridian(body.rotation)

/**
 * The photograph that stands for a place in the marker's round frame: the
 * first one that may be cropped. A share-alike picture is only ever shown
 * whole (docs/ARCHITECTURE.md, "Photographs"); a place with nothing else
 * shows a camera.
 */
export const thumbnailOf = (photos: readonly Photo[]): Photo | undefined =>
	photos.find((photo) => !photo.licence.includes("-SA"))
