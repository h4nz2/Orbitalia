import { describe, expect, it } from "vitest"

import {
	PANEL_GAP_PX,
	PANEL_MARGIN_PX,
	PANEL_SIDE_HYSTERESIS_PX,
	awaySide,
	isNear,
	placePanel,
	type PanelRequest,
	type Rect,
} from "./panelPlace"

const VIEWPORT = { width: 1366, height: 768 }
const PANEL = { width: 320, height: 413 }
/** A laptop's interface: the way out and the card, the corner, the time bar, the entry points. */
const INTERFACE: Rect[] = [
	{ x: 12, y: 12, width: 470, height: 46 },
	{ x: 12, y: 70, width: 344, height: 64 },
	{ x: 903, y: 12, width: 451, height: 44 },
	{ x: 428, y: 704, width: 456, height: 52 },
	{ x: 896, y: 720, width: 458, height: 36 },
]
const markerAt = (x: number, y: number): Rect => ({
	x: x - 41,
	y: y - 73,
	width: 82,
	height: 73,
})

const place = (x: number, y: number, more: Partial<PanelRequest> = {}) =>
	placePanel({
		marker: markerAt(x, y),
		discX: 683,
		...PANEL,
		viewport: VIEWPORT,
		keepOut: INTERFACE,
		side: null,
		...more,
	})

const expectClear = (x: number, y: number, keepOut: readonly Rect[]) => {
	const spot = place(x, y, { keepOut })
	const box = { x: spot.x, y: spot.y, ...PANEL }
	expect(spot.clear).toBe(true)
	expect(box.x).toBeGreaterThanOrEqual(PANEL_MARGIN_PX)
	expect(box.y).toBeGreaterThanOrEqual(PANEL_MARGIN_PX)
	expect(box.x + box.width).toBeLessThanOrEqual(VIEWPORT.width)
	expect(box.y + box.height).toBeLessThanOrEqual(VIEWPORT.height)
	expect(isNear(box, markerAt(x, y))).toBe(false)
	for (const rect of keepOut) expect(isNear(box, rect)).toBe(false)
	return spot
}

describe("where the photograph's panel stands", () => {
	it("is right beside its marker, on the side away from the disc's middle", () => {
		const left = place(472, 474)
		expect(left).toMatchObject({ side: "left", clear: true })
		expect(left.x + PANEL.width + PANEL_GAP_PX).toBe(markerAt(472, 474).x)
		const right = place(915, 400)
		expect(right).toMatchObject({ side: "right", clear: true })
		expect(right.x).toBe(915 + 41 + PANEL_GAP_PX)
	})

	it("is on screen and clear of the interface wherever on the disc the marker is", () => {
		for (let x = 420; x <= 950; x += 53)
			for (let y = 160; y <= 640; y += 60) expectClear(x, y, INTERFACE)
	})

	it("steps down from under the card, and keeps clear of a dock panel", () => {
		const { y } = expectClear(472, 231, INTERFACE)
		expect(y).toBeGreaterThanOrEqual(70 + 64)
		const dock = { x: 970, y: 300, width: 384, height: 408 }
		// no room left on the right: over to the other side
		expect(expectClear(915, 477, [...INTERFACE, dock]).side).toBe("left")
	})

	it("keeps its side while the marker is about in the middle", () => {
		expect(awaySide(690, 683, null)).toBe("right")
		expect(awaySide(690, 683, "left")).toBe("left")
		expect(awaySide(676, 683, "right")).toBe("right")
		expect(awaySide(683 + PANEL_SIDE_HYSTERESIS_PX + 1, 683, "left")).toBe(
			"right",
		)
	})

	it("stays on screen where nothing is clear, and says so", () => {
		const everywhere = [{ x: 0, y: 0, ...VIEWPORT }]
		const spot = place(915, 700, { keepOut: everywhere })
		expect(spot.clear).toBe(false)
		expect(spot.x + PANEL.width).toBeLessThanOrEqual(VIEWPORT.width)
		expect(spot.y + PANEL.height).toBeLessThanOrEqual(VIEWPORT.height)
	})
})
