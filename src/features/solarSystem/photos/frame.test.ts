/** Where a photograph and its marks lie in their box (#78). */
import { describe, expect, it } from "vitest"

import { MARK_PX, markPlace, pictureRect } from "./frame"

// the card's picture on a laptop
const box = { width: 440, height: 247.5 }

describe("pictureRect", () => {
	it("fills the box with a crop, round the centre", () => {
		const rect = pictureRect(
			{ width: 1000, height: 1000 },
			{ fit: "crop" },
			box,
		)
		expect(rect).toEqual({ left: 0, top: -96.25, width: 440, height: 440 })
	})

	it("keeps the crop's focus in view", () => {
		const crop = (y: number) =>
			pictureRect(
				{ width: 1000, height: 1000 },
				{ fit: "crop", focus: { x: 50, y } },
				box,
			)
		// the top edge, the bottom edge, and the point itself at its own share of the box
		expect(crop(0).top).toBeCloseTo(0)
		expect(crop(100).top).toBeCloseTo(box.height - 440)
		const { top, height } = crop(62)
		expect(top + height * 0.62).toBeCloseTo(box.height * 0.62)
	})

	it("crops the sides of a panorama", () => {
		const rect = pictureRect(
			{ width: 2475, height: 495 },
			{ fit: "crop", focus: { x: 100, y: 50 } },
			box,
		)
		expect(rect.height).toBeCloseTo(box.height)
		expect(rect.left + rect.width).toBeCloseTo(box.width)
	})

	it("shows all of a whole picture, black at its sides", () => {
		const rect = pictureRect(
			{ width: 500, height: 1000 },
			{ fit: "whole" },
			box,
		)
		expect(rect.height).toBeCloseTo(box.height)
		expect(rect.width).toBeCloseTo(box.height / 2)
		expect(rect.left).toBeCloseTo((box.width - box.height / 2) / 2)
		expect(rect.top).toBeCloseTo(0)
	})
})

describe("markPlace", () => {
	const square = { width: 1000, height: 1000 }

	it("follows the picture into its crop", () => {
		const rect = pictureRect(square, { fit: "crop" }, box)
		expect(markPlace({ x: 50, y: 50 }, rect, box)).toEqual({
			left: 220,
			top: 123.75,
			name: "under",
			align: "centre",
		})
	})

	it("is gone with the part the crop cuts away", () => {
		const rect = pictureRect(square, { fit: "crop" }, box)
		expect(markPlace({ x: 50, y: 5 }, rect, box)).toBeNull()
		const whole = pictureRect(square, { fit: "whole" }, box)
		expect(markPlace({ x: 50, y: 5 }, whole, box)).not.toBeNull()
	})

	it("keeps the whole ring in the box, round what it points at (Mab, 10 px under the edge)", () => {
		const rect = { left: 0, top: 0, ...box }
		const room = MARK_PX / 2
		const near = { x: (10 / box.width) * 100, y: (10 / box.height) * 100 }
		expect(markPlace(near, rect, box)).toMatchObject({ left: room, top: room })
		const far = { x: 100 - near.x, y: 100 - near.y }
		expect(markPlace(far, rect, box)).toMatchObject({
			left: box.width - room,
			top: box.height - room,
		})
	})

	it("keeps its name in the box at the foot and at the sides", () => {
		const rect = { left: 0, top: 0, ...box }
		expect(markPlace({ x: 2, y: 50 }, rect, box)?.align).toBe("start")
		expect(markPlace({ x: 98, y: 50 }, rect, box)?.align).toBe("end")
		const low = (box.height - MARK_PX) / box.height
		expect(markPlace({ x: 50, y: low * 100 }, rect, box)?.name).toBe("over")
		// a low picture (a short phone's at half): under the ring where that fits
		const strip = { width: 360, height: 71 }
		const at = (y: number) =>
			markPlace({ x: 50, y }, { left: 0, top: 0, ...strip }, strip)?.name
		expect(at(30)).toBe("under")
		expect(at(70)).toBe("over")
	})
})
