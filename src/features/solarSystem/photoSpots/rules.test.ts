import { beforeAll, describe, expect, it } from "vitest"

import { bodies, getBody } from "@/data"
import { loadPhotoCatalogue, photos, placesOf } from "@/data/photos"
import type { Photo } from "@/data/photos"

import {
	OPEN_SPOT_DISC_SHARE,
	PHOTO_SPOT_SLOTS,
	SPOT_LIMB_FULL,
	SPOT_LIMB_HIDE,
	SPOT_LIMB_LEAST,
	SPOT_MAX_TURN_DEG_PER_S,
	SPOT_MIN_DISC_PX,
	canHaveSpots,
	clockTurnDegPerS,
	isCloseEnough,
	limbOpacity,
	spotMinDiscPx,
	thumbnailOf,
	turnDegPerS,
} from "./rules"

beforeAll(() => loadPhotoCatalogue())

/** A focused world's disc radius (px) at `zoom` times the default framing (6 radii, a 45° lens). */
const discAt = (height: number, zoom: number) =>
	height / (2 * Math.tan(Math.PI / 8)) / Math.sqrt((6 * zoom) ** 2 - 1)

describe("how close is close", () => {
	const SCREENS = [
		[1366, 768],
		[1280, 625],
		[1920, 1080],
		[768, 1024],
		[390, 844],
		[360, 640],
		[844, 390],
	] as const

	it("never shows markers in the framing a world opens with, on any screen", () => {
		for (const [w, h] of SCREENS)
			expect(isCloseEnough(discAt(h, 1), w, h, false), `${w}x${h}`).toBe(false)
	})

	it("shows them after a modest zoom in", () => {
		for (const [w, h] of SCREENS)
			if (h > 480)
				expect(isCloseEnough(discAt(h, 0.75), w, h, false), `${w}x${h}`).toBe(
					true,
				)
		// the smallest screen needs the room of a marker
		expect(spotMinDiscPx(844, 390)).toBe(SPOT_MIN_DISC_PX)
		expect(isCloseEnough(discAt(390, 0.6), 844, 390, false)).toBe(true)
	})

	it("comes at 200 px on a laptop and 190 px on a phone held upright", () => {
		expect(Math.round(spotMinDiscPx(1366, 768))).toBe(200)
		expect(Math.round(spotMinDiscPx(390, 844))).toBe(190)
	})

	it("does not blink at the limit, and keeps an open photograph's markers while a sheet rises", () => {
		const limit = spotMinDiscPx(1366, 768)
		expect(isCloseEnough(limit - 1, 1366, 768, false)).toBe(false)
		expect(isCloseEnough(limit - 1, 1366, 768, true)).toBe(true)
		expect(isCloseEnough(limit * 0.9, 1366, 768, true)).toBe(false)
		expect(isCloseEnough(limit * 0.9, 1366, 768, true, true)).toBe(true)
		expect(
			isCloseEnough(
				limit * (OPEN_SPOT_DISC_SHARE - 0.01),
				1366,
				768,
				true,
				true,
			),
		).toBe(false)
	})
})

describe("the edge of the disc", () => {
	it("fades a marker out as its place nears it, and hides it there", () => {
		expect(limbOpacity(1)).toBe(1)
		expect(limbOpacity(SPOT_LIMB_FULL)).toBe(1)
		expect(limbOpacity(SPOT_LIMB_HIDE)).toBeCloseTo(SPOT_LIMB_LEAST, 9)
		expect(limbOpacity(SPOT_LIMB_HIDE - 1e-6)).toBe(0)
		expect(limbOpacity(-1)).toBe(0)
		const between = limbOpacity((SPOT_LIMB_HIDE + SPOT_LIMB_FULL) / 2)
		expect(between).toBeGreaterThan(SPOT_LIMB_LEAST)
		expect(between).toBeLessThan(1)
	})
})

describe("how fast a world is drawn turning", () => {
	const sample = (deg: number, days: number, ms: number) => ({
		angle: (deg * Math.PI) / 180,
		days,
		ms,
	})

	it("is measured from the drawn angle, over the wrap and in both directions", () => {
		expect(turnDegPerS(sample(10, 0, 0), sample(12, 0, 500), 24)).toBeCloseTo(4)
		expect(
			turnDegPerS(sample(179, 0, 0), sample(-179, 0, 1000), 24),
		).toBeCloseTo(2)
		expect(turnDegPerS(sample(12, 0, 0), sample(10, 0, 1000), 24)).toBeCloseTo(
			2,
		)
		expect(turnDegPerS(sample(10, 0, 0), sample(370, 0, 1000), 24)).toBeCloseTo(
			0,
		)
	})

	it("is not fooled by whole turns between two frames", () => {
		// exactly one turn a frame looks like standing still
		expect(
			turnDegPerS(sample(0, 0, 0), sample(360, 1, 16), 24),
		).toBeGreaterThan(SPOT_MAX_TURN_DEG_PER_S)
	})

	it("is nothing without time passing, or for a world whose turn is not known", () => {
		expect(turnDegPerS(sample(0, 0, 5), sample(90, 1, 5), 24)).toBe(0)
		expect(turnDegPerS(sample(0, 0, 0), sample(0, 9, 16), null)).toBe(0)
	})

	it("can be told from the clock: Mars is slow at a minute a second, fast at an hour a second", () => {
		const mars = getBody("mars").rotation
		expect(clockTurnDegPerS(mars, 1, "realistic")).toBeLessThan(0.01)
		expect(clockTurnDegPerS(mars, 60, "realistic")).toBeLessThan(
			SPOT_MAX_TURN_DEG_PER_S,
		)
		expect(clockTurnDegPerS(mars, 3600, "realistic")).toBeCloseTo(14.6, 1)
		expect(clockTurnDegPerS(mars, -3600, "realistic")).toBeCloseTo(14.6, 1)
		// a spin mode that stops the worlds stops this too, but not a locked moon's turn
		expect(clockTurnDegPerS(mars, 86_400, "stopped")).toBe(
			clockTurnDegPerS(mars, 0, "realistic"),
		)
		expect(
			clockTurnDegPerS(getBody("moon").rotation, 86_400, "stopped"),
		).toBeCloseTo(13.2, 1)
	})
})

describe("which worlds can have markers", () => {
	it("is none without ground, whatever the data says", () => {
		for (const id of ["sun", "jupiter", "saturn", "uranus", "neptune"])
			expect(canHaveSpots(getBody(id)), id).toBe(false)
	})

	it("is the rocky planets, the big moons and the small worlds whose maps are tied down", () => {
		for (const id of [
			"mercury",
			"venus",
			"earth",
			"mars",
			"moon",
			"io",
			"titan",
			"enceladus",
			"miranda",
			"pluto",
			"charon",
			"ceres",
			"vesta",
		])
			expect(canHaveSpots(getBody(id)), id).toBe(true)
	})

	it("is not a world whose longitude 0 the app does not know", () => {
		for (const id of ["eros", "bennu", "67p", "arrokoth", "hyperion", "phoebe"])
			expect(canHaveSpots(getBody(id)), id).toBe(false)
		// nor any other the data has no meridian for
		for (const body of bodies)
			if (body.rotation.periodHours === null)
				expect(canHaveSpots(body), body.id).toBe(false)
	})

	it("is every world with a place in the catalogue but Eros, each place with a slot and a picture for its ring", () => {
		const without: string[] = []
		for (const body of bodies) {
			const places = placesOf(body.id).filter(
				(place) => place.photos.length > 0,
			)
			if (places.length === 0) continue
			if (!canHaveSpots(body)) without.push(body.id)
			expect(places.length, body.id).toBeLessThanOrEqual(PHOTO_SPOT_SLOTS)
			for (const place of places)
				expect(thumbnailOf(place.photos), place.id).toBeDefined()
		}
		expect(without).toEqual(["eros"])
	})
})

describe("the picture in the ring", () => {
	it("is the place's first that may be cropped; a share-alike one never is", () => {
		const [first] = photos
		const shareAlike = { ...first, licence: "CC BY-SA 3.0 IGO" } as Photo
		expect(thumbnailOf([shareAlike, first])).toBe(first)
		expect(thumbnailOf([shareAlike])).toBeUndefined()
	})
})
