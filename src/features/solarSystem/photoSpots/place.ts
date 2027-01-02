/**
 * Where a place on a world is, in the scene and on screen (#79;
 * docs/ARCHITECTURE.md, "Photographs on the worlds"). Two pure steps:
 *
 * 1. `placeDirection`: latitude and east longitude to a direction from the
 *    world's centre, through the same pole frame and spin angle `BodyMesh`
 *    turns the textured sphere by (`bodies/orientation.ts`), so a place stays
 *    on its spot of the map in every spin mode: the spin is read at the
 *    frame's `spinJD`, never at the clock's `jd`.
 * 2. `placeOnScreen`: that direction at the drawn radius round the drawn
 *    centre, through the camera: the screen point, the distance, and how
 *    squarely the place faces the viewer.
 *
 * Longitude 0 (the centre of every map) is the sphere's local +X, 90° east is
 * -Z and the north pole +Y.
 */
import { Quaternion, Vector3, type PerspectiveCamera } from "three"

import type { Body } from "@/data"
import { degToRad } from "@/sim"

import {
	bodyOrientation,
	bodySpinAngle,
	bodySurfaceOrientation,
	createBodySpin,
	type BodySpin,
} from "../bodies/orientation"
import type { SimFrame } from "../scene/simFrame"

/** A spot on a world: planetocentric latitude and east longitude, degrees. */
export interface PlaceCoordinates {
	readonly lat: number
	readonly lonEast: number
}

/**
 * Worlds the app holds by the other pole than the one their coordinates are
 * published for: Pluto, whose published north (the pole it turns
 * counterclockwise about) lies south of the planets' plane. The app keeps the
 * pole on the north side and turned Pluto's map by 180° to match
 * (`scripts/lib/iau.ts`, `turn` in data/planet-textures.json), so a published
 * place is found at the opposite latitude and with the longitude reversed.
 */
const HELD_BY_THE_OTHER_POLE: ReadonlySet<string> = new Set(["pluto"])

/** A published place in the coordinates of the world's map as the app draws it. */
export const onTheMap = (
	bodyId: string,
	{ lat, lonEast }: PlaceCoordinates,
): PlaceCoordinates =>
	HELD_BY_THE_OTHER_POLE.has(bodyId)
		? { lat: -lat, lonEast: (360 - lonEast) % 360 }
		: { lat, lonEast }

/** How a world is turned: its pole frame (constant) and its spin, read by `turnWorld`. */
export interface WorldTurn {
	readonly body: Body
	readonly index: number
	readonly pole: Quaternion
	readonly spin: BodySpin
	/** Surface to scene, as of the last `turnWorld`. */
	readonly surface: Quaternion
	/** The spin angle of the last `turnWorld`, radians about the pole. */
	angle: number
}

/** What a turned world is read from. */
export type TurnFrame = Pick<
	SimFrame,
	"bodies" | "index" | "positionsKm" | "spinJD"
>

/** The turn of the world `id` right now, or null for an id that is no body. */
export function createWorldTurn(
	frame: TurnFrame,
	id: string,
): WorldTurn | null {
	const index = frame.index.get(id)
	if (index === undefined) return null
	const body = frame.bodies[index]
	const world: WorldTurn = {
		body,
		index,
		pole: bodyOrientation(body),
		spin: createBodySpin(body, index, frame),
		surface: new Quaternion(),
		angle: 0,
	}
	turnWorld(world, frame)
	return world
}

/** Turns `world` as it is drawn in `frame`; returns the spin angle (radians). */
export function turnWorld(world: WorldTurn, frame: TurnFrame): number {
	world.angle = bodySpinAngle(world.body, world.spin, frame)
	bodySurfaceOrientation(world.pole, world.angle, world.surface)
	return world.angle
}

/**
 * Unit vector, scene axes, from the world's centre to the place (in its
 * published coordinates), as the world was last turned.
 */
export function placeDirection(
	world: Pick<WorldTurn, "surface" | "body">,
	place: PlaceCoordinates,
	out: Vector3 = new Vector3(),
): Vector3 {
	const { lat, lonEast } = onTheMap(world.body.id, place)
	const phi = degToRad(lat)
	const lambda = degToRad(lonEast)
	return out
		.set(
			Math.cos(phi) * Math.cos(lambda),
			Math.sin(phi),
			-Math.cos(phi) * Math.sin(lambda),
		)
		.applyQuaternion(world.surface)
}

export interface PlaceOnScreen {
	/** px from the top left of the canvas */
	x: number
	y: number
	/** distance from the camera, scene units */
	depth: number
	/**
	 * How squarely the place faces the viewer: the cosine of the angle between
	 * the ground's "up" there and the line to the camera. 1 in the middle of
	 * the disc, 0 exactly on its edge, negative on the far side.
	 */
	facing: number
}

const point = new Vector3()
const toCamera = new Vector3()

/**
 * Where the place in `direction` from the centre of body `index` is on a
 * `width` x `height` canvas; false when it is behind the camera. The camera's
 * matrices must be current (`updateMatrixWorld`).
 */
export function placeOnScreen(
	frame: Pick<SimFrame, "renderPosition" | "renderRadius">,
	index: number,
	direction: Vector3,
	camera: PerspectiveCamera,
	width: number,
	height: number,
	out: PlaceOnScreen,
): boolean {
	frame
		.renderPosition(index, point)
		.addScaledVector(direction, frame.renderRadius(index))
	toCamera.setFromMatrixPosition(camera.matrixWorld).sub(point)
	out.depth = toCamera.length()
	out.facing = out.depth > 0 ? toCamera.dot(direction) / out.depth : 0
	point.applyMatrix4(camera.matrixWorldInverse)
	if (-point.z <= camera.near) return false
	point.applyMatrix4(camera.projectionMatrix)
	out.x = ((point.x + 1) / 2) * width
	out.y = ((1 - point.y) / 2) * height
	return true
}

/**
 * The camera direction that brings a place to the middle of the disc: the
 * azimuth and elevation of a `CameraShot` looking at the world from straight
 * above it.
 */
export const shotOver = (
	direction: Pick<Vector3, "x" | "y" | "z">,
): { azimuthDeg: number; elevationDeg: number } => ({
	azimuthDeg: (Math.atan2(direction.x, direction.z) * 180) / Math.PI,
	elevationDeg:
		(Math.asin(Math.max(-1, Math.min(1, direction.y))) * 180) / Math.PI,
})
