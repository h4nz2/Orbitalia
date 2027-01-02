/**
 * Where a photograph lies in its box, and where its marks go (#78): the
 * arithmetic of `photoFit`'s CSS (`object-fit`, `object-position`), for what is
 * drawn over the picture. Pure; all lengths in px of the box.
 */
import type { Photo } from "@/data/photosSchema"

export interface Size {
	width: number
	height: number
}

export interface Rect extends Size {
	left: number
	top: number
}

/**
 * The whole picture as it lies in the box: inside it with black beside it when
 * it is shown `whole`, reaching past the box when it is cropped to fill it. A
 * crop keeps the focus in view: the picture's point at `focus` % lies at
 * `focus` % of the box.
 */
export function pictureRect(
	picture: Size,
	{ fit, focus }: Pick<Photo, "fit" | "focus">,
	box: Size,
): Rect {
	const across = box.width / picture.width
	const down = box.height / picture.height
	const scale =
		fit === "whole" ? Math.min(across, down) : Math.max(across, down)
	const width = picture.width * scale
	const height = picture.height * scale
	const { x, y } = (fit === "whole" ? undefined : focus) ?? { x: 50, y: 50 }
	return {
		left: ((box.width - width) * x) / 100,
		top: ((box.height - height) * y) / 100,
		width,
		height,
	}
}

/** The ring of a mark, px across. */
export const MARK_PX = 28

/** What its name takes under or over it, px: a line of `xs` and its gap. */
const NAME_PX = 24

export interface MarkPlace {
	/** the ring's centre, moved in where the ring would run out of the box */
	left: number
	top: number
	/** the name's side: under the ring where there is room, else the side that has more */
	name: "under" | "over"
	/** where the name starts from the ring, so it stays in the box at its sides */
	align: "start" | "centre" | "end"
}

/** The share of the box at each side where a centred name could run out of it. */
const SIDE_SHARE = 0.2

/** A ring's centre `at` along a side `length` long, moved in until the whole ring is inside. */
const inside = (at: number, length: number): number =>
	Math.max(MARK_PX / 2, Math.min(length - MARK_PX / 2, at))

/**
 * Where a mark goes, `x` and `y` in % of the picture; null when the crop cuts
 * away what it points at. Near the box's edge the ring stays whole: it moves in
 * by its radius at most, so what it points at is still in it.
 */
export function markPlace(
	{ x, y }: { x: number; y: number },
	picture: Rect,
	box: Size,
): MarkPlace | null {
	const across = picture.left + (picture.width * x) / 100
	const down = picture.top + (picture.height * y) / 100
	if (across < 0 || down < 0 || across > box.width || down > box.height)
		return null
	const left = inside(across, box.width)
	const top = inside(down, box.height)
	const under = box.height - top - MARK_PX / 2
	const over = top - MARK_PX / 2
	return {
		left,
		top,
		name: under >= NAME_PX || under >= over ? "under" : "over",
		align:
			left < box.width * SIDE_SHARE
				? "start"
				: left > box.width * (1 - SIDE_SHARE)
					? "end"
					: "centre",
	}
}
