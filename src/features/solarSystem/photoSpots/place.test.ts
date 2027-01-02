import { describe, expect, it } from "vitest"
import {
	PerspectiveCamera,
	SphereGeometry,
	Vector3,
	type BufferAttribute,
} from "three"

import { bodies, getBody } from "@/data"
import { degToRad } from "@/sim"
import { isoToJD } from "@/sim/spacecraft"

import { createSimFrame, updateSimFrame } from "../scene/simFrame"
import {
	createWorldTurn,
	onTheMap,
	placeDirection,
	placeOnScreen,
	shotOver,
	turnWorld,
	type PlaceCoordinates,
	type PlaceOnScreen,
} from "./place"

const DATES = ["2025-01-01T00:00Z", "2026-10-24T00:00Z", "2031-06-15T17:30Z"]

const OLYMPUS_MONS = { lat: 18.65, lonEast: 226.2 }
const GALE_CRATER = { lat: -4.59, lonEast: 137.44 }
const APOLLO_11 = { lat: 0.67, lonEast: 23.47 }

const frameAt = (iso: string) => {
	const jd = isoToJD(iso)
	const frame = createSimFrame(bodies, jd)
	updateSimFrame(frame, jd)
	return frame
}

/** The sphere BodyMesh draws, fine enough to look a map's spot up in. */
const sphere = new SphereGeometry(1, 360, 180)
const positions = sphere.getAttribute("position") as BufferAttribute
const uvs = sphere.getAttribute("uv") as BufferAttribute

/** Latitude and east longitude (0 to 360) of the map's spot drawn at `local` on the sphere. */
function mapAt(local: Vector3): PlaceCoordinates {
	let best = -Infinity
	let at = { lat: 0, lonEast: 0 }
	for (let i = 0; i < positions.count; i++) {
		const along =
			positions.getX(i) * local.x +
			positions.getY(i) * local.y +
			positions.getZ(i) * local.z
		if (along <= best) continue
		best = along
		// an equirectangular map, north up, longitude 0 in the centre column
		at = {
			lat: uvs.getY(i) * 180 - 90,
			lonEast: (uvs.getX(i) * 360 + 180) % 360,
		}
	}
	return at
}

describe("a place's direction from its world's centre", () => {
	for (const [name, place] of Object.entries({ OLYMPUS_MONS, GALE_CRATER })) {
		it(`is where Mars's map has ${name}, whatever the date`, () => {
			for (const date of DATES) {
				const world = createWorldTurn(frameAt(date), "mars")!
				const local = placeDirection(world, place).applyQuaternion(
					world.surface.clone().invert(),
				)
				const drawn = mapAt(local)
				expect(Math.abs(drawn.lat - place.lat)).toBeLessThan(0.8)
				expect(Math.abs(drawn.lonEast - place.lonEast)).toBeLessThan(0.8)
			}
		})
	}

	it("turns eastwards with Mars: a quarter of a day takes Gale Crater a quarter round", () => {
		const frame = frameAt(DATES[0])
		const world = createWorldTurn(frame, "mars")!
		const pole = placeDirection(world, { lat: 90, lonEast: 0 })
		const before = placeDirection(world, { lat: 0, lonEast: 137.44 })
		frame.spinJD += world.body.rotation.periodHours! / 24 / 4
		turnWorld(world, frame)
		const after = placeDirection(world, { lat: 0, lonEast: 137.44 })
		expect(before.dot(after)).toBeCloseTo(0, 6)
		// right-handed about the north pole
		expect(before.cross(after).dot(pole)).toBeCloseTo(1, 6)
	})

	it("follows the spin as drawn, not the clock", () => {
		const frame = frameAt(DATES[0])
		const world = createWorldTurn(frame, "mars")!
		const before = placeDirection(world, GALE_CRATER)
		frame.jd += 0.3 // the clock runs on, the drawn spin stands still
		turnWorld(world, frame)
		expect(placeDirection(world, GALE_CRATER).distanceTo(before)).toBeLessThan(
			1e-12,
		)
	})

	it("keeps the Apollo 11 site on the side of the Moon that faces Earth", () => {
		for (const date of DATES) {
			const frame = frameAt(date)
			const world = createWorldTurn(frame, "moon")!
			const moon = frame.index.get("moon")! * 3
			const earth = frame.index.get("earth")! * 3
			const p = frame.positionsKm
			const toEarth = new Vector3(
				p[earth] - p[moon],
				p[earth + 1] - p[moon + 1],
				p[earth + 2] - p[moon + 2],
			).normalize()
			const site = placeDirection(world, APOLLO_11)
			const away = Math.acos(site.dot(toEarth)) * (180 / Math.PI)
			// 23.5° from the middle of the near side, give or take the Moon's nodding (6.7°)
			expect(away).toBeGreaterThan(23.4)
			expect(away).toBeLessThan(25.5)
			// and the far side away from it
			const farSide = placeDirection(world, { lat: 0, lonEast: 180 })
			expect(farSide.dot(toEarth)).toBeLessThan(-0.99)
		}
	})

	it("finds Pluto's places on its map, which the app holds by the other pole", () => {
		// Sputnik Planitia, 20° N, 180° E as published: it faces away from Charon
		expect(onTheMap("pluto", { lat: 20, lonEast: 180 })).toEqual({
			lat: -20,
			lonEast: 180,
		})
		expect(onTheMap("pluto", { lat: -5, lonEast: 110 })).toEqual({
			lat: 5,
			lonEast: 250,
		})
		expect(onTheMap("pluto", { lat: 1, lonEast: 0 }).lonEast).toBe(0)
		expect(onTheMap("mars", GALE_CRATER)).toEqual(GALE_CRATER)
		// the pole it turns counterclockwise about, its published north, lies south of the planets' plane
		const world = createWorldTurn(frameAt(DATES[0]), "pluto")!
		expect(placeDirection(world, { lat: 90, lonEast: 0 }).y).toBeLessThan(0)
		expect(getBody("pluto").rotation.periodHours).toBeLessThan(0)
	})

	it("has no turn for an id that is no world", () => {
		expect(createWorldTurn(frameAt(DATES[0]), "nowhere")).toBeNull()
	})
})

describe("a place on screen", () => {
	const WIDTH = 1366
	const HEIGHT = 768
	const frame = frameAt(DATES[1])
	const world = createWorldTurn(frame, "mars")!
	const centre = frame.renderPosition(world.index, new Vector3())
	const radius = frame.renderRadius(world.index)

	/** A camera `radii` from Mars's centre in `direction`, looking at it. */
	const cameraAt = (direction: Vector3, radii = 5) => {
		const camera = new PerspectiveCamera(45, WIDTH / HEIGHT, 1e-5, 1e9)
		camera.position.copy(centre).addScaledVector(direction, radii * radius)
		camera.lookAt(centre)
		camera.updateMatrixWorld()
		return camera
	}
	const project = (place: PlaceCoordinates, camera: PerspectiveCamera) => {
		const out: PlaceOnScreen = { x: 0, y: 0, depth: 0, facing: 0 }
		const ahead = placeOnScreen(
			frame,
			world.index,
			placeDirection(world, place),
			camera,
			WIDTH,
			HEIGHT,
			out,
		)
		return { ...out, ahead }
	}

	it("is in the middle of the disc and faces the viewer from straight above", () => {
		const seen = project(
			OLYMPUS_MONS,
			cameraAt(placeDirection(world, OLYMPUS_MONS)),
		)
		expect(seen.ahead).toBe(true)
		expect(seen.x).toBeCloseTo(WIDTH / 2, 3)
		expect(seen.y).toBeCloseTo(HEIGHT / 2, 3)
		expect(seen.facing).toBeCloseTo(1, 6)
		expect(seen.depth / radius).toBeCloseTo(4, 4)
	})

	it("faces away on the far side, and is square to the edge exactly on the disc's outline", () => {
		const above = placeDirection(world, { lat: 0, lonEast: 0 })
		const camera = cameraAt(above, 5)
		expect(project({ lat: 0, lonEast: 180 }, camera).facing).toBeCloseTo(-1, 6)
		// from 5 radii the outline is where the angle from the middle is acos(1/5)
		const edge = (Math.acos(1 / 5) * 180) / Math.PI
		const seen = project({ lat: 0, lonEast: edge }, camera)
		expect(seen.facing).toBeCloseTo(0, 6)
		// and that is the drawn disc's radius: f r / sqrt(d^2 - r^2)
		const discPx =
			HEIGHT / (2 * Math.tan(degToRad(45) / 2)) / Math.sqrt(5 * 5 - 1)
		expect(Math.hypot(seen.x - WIDTH / 2, seen.y - HEIGHT / 2)).toBeCloseTo(
			discPx,
			2,
		)
	})

	it("is not there behind the camera", () => {
		const above = placeDirection(world, GALE_CRATER)
		const camera = cameraAt(above, 5)
		camera.lookAt(camera.position.clone().add(above))
		camera.updateMatrixWorld()
		expect(project(GALE_CRATER, camera).ahead).toBe(false)
	})

	it("is brought to the middle by the shot over it", () => {
		for (const place of [OLYMPUS_MONS, GALE_CRATER, { lat: 89, lonEast: 10 }]) {
			const direction = placeDirection(world, place)
			const { azimuthDeg, elevationDeg } = shotOver(direction)
			// camera-controls: azimuth from +Z towards +X, elevation above the ecliptic plane
			const azimuth = degToRad(azimuthDeg)
			const elevation = degToRad(elevationDeg)
			const from = new Vector3(
				Math.sin(azimuth) * Math.cos(elevation),
				Math.sin(elevation),
				Math.cos(azimuth) * Math.cos(elevation),
			)
			expect(from.distanceTo(direction)).toBeLessThan(1e-9)
		}
	})
})
