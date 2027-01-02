/**
 * Where the photograph's panel stands on a laptop (#79): beside its marker, on
 * the side away from the middle of the world's disc, on screen and clear of
 * every panel of the interface. Pure; ./photoSpots.ts asks every frame and
 * moves the panel.
 */

export interface Rect {
	readonly x: number
	readonly y: number
	readonly width: number
	readonly height: number
}

export type PanelSide = "left" | "right"

export interface PanelSpot {
	x: number
	y: number
	side: PanelSide
	/** Clear of every rectangle it was given; false: the best there is on screen. */
	clear: boolean
}

export interface PanelRequest {
	/** The marker, its name and stem included, px. */
	readonly marker: Rect
	/** The disc's centre on screen, px from the left. */
	readonly discX: number
	readonly width: number
	readonly height: number
	readonly viewport: { readonly width: number; readonly height: number }
	/** What it keeps clear of: the card, the dock, the time bar. */
	readonly keepOut: readonly Rect[]
	/** The side it stood on last, kept while the marker is near the middle. */
	readonly side: PanelSide | null
}

/** Gap between the marker and the panel, and between the panel and whatever it keeps clear of, px. */
export const PANEL_GAP_PX = 12
/** The panel keeps this far from the screen's edges, px. */
export const PANEL_MARGIN_PX = 12
/** How far past the disc's middle the marker goes before the panel changes sides, px. */
export const PANEL_SIDE_HYSTERESIS_PX = 40

/** The side away from the middle of the disc. */
export function awaySide(
	markerX: number,
	discX: number,
	last: PanelSide | null,
): PanelSide {
	const off = markerX - discX
	if (last !== null && Math.abs(off) < PANEL_SIDE_HYSTERESIS_PX) return last
	return off < 0 ? "left" : "right"
}

const clamp = (value: number, min: number, max: number): number =>
	Math.max(min, Math.min(max, value))

/** Whether two rectangles come closer than `gap` to each other. */
export const isNear = (a: Rect, b: Rect, gap = 0): boolean =>
	a.x < b.x + b.width + gap &&
	a.x + a.width > b.x - gap &&
	a.y < b.y + b.height + gap &&
	a.y + a.height > b.y - gap

/** The clear place nearest to right beside the marker on `side`, or null when there is none. */
function clearSpot(
	side: PanelSide,
	{ marker, width, height, viewport, keepOut }: PanelRequest,
): PanelSpot | null {
	const right = side === "right"
	const beside = right
		? marker.x + marker.width + PANEL_GAP_PX
		: marker.x - PANEL_GAP_PX - width
	const level = marker.y + marker.height / 2 - height / 2
	const minX = PANEL_MARGIN_PX
	const maxX = viewport.width - PANEL_MARGIN_PX - width
	const minY = PANEL_MARGIN_PX
	const maxY = viewport.height - PANEL_MARGIN_PX - height
	// farther out than beside the marker is fine, over it is not
	const xs = [right ? Math.max(beside, minX) : Math.min(beside, maxX)]
	const ys = [clamp(level, minY, Math.max(minY, maxY))]
	for (const rect of keepOut) {
		xs.push(
			right
				? rect.x + rect.width + PANEL_GAP_PX
				: rect.x - PANEL_GAP_PX - width,
		)
		ys.push(rect.y - PANEL_GAP_PX - height, rect.y + rect.height + PANEL_GAP_PX)
	}
	let best: PanelSpot | null = null
	let bestAway = Infinity
	for (const x of xs) {
		if (x < minX || x > maxX || (right ? x < beside : x > beside)) continue
		for (const y of ys) {
			if (y < minY || y > maxY) continue
			const away = Math.hypot(x - beside, y - level)
			if (away >= bestAway) continue
			const spot = { x, y, width, height }
			if (keepOut.some((rect) => isNear(spot, rect))) continue
			best = { x, y, side, clear: true }
			bestAway = away
		}
	}
	return best
}

/**
 * The panel's place: right beside the marker on the side away from the disc's
 * middle; where the interface is in the way, as near to that as is clear; if
 * that side has no room, the other one. Where neither has any (a small window),
 * on screen beside the marker, over whatever is there (`clear` is false).
 */
export function placePanel(request: PanelRequest): PanelSpot {
	const { marker, discX, width, height, viewport } = request
	const side = awaySide(marker.x + marker.width / 2, discX, request.side)
	const other: PanelSide = side === "right" ? "left" : "right"
	const clear = clearSpot(side, request) ?? clearSpot(other, request)
	if (clear !== null) return clear
	return {
		x: clamp(
			side === "right"
				? marker.x + marker.width + PANEL_GAP_PX
				: marker.x - PANEL_GAP_PX - width,
			PANEL_MARGIN_PX,
			Math.max(PANEL_MARGIN_PX, viewport.width - PANEL_MARGIN_PX - width),
		),
		y: clamp(
			marker.y + marker.height / 2 - height / 2,
			PANEL_MARGIN_PX,
			Math.max(PANEL_MARGIN_PX, viewport.height - PANEL_MARGIN_PX - height),
		),
		side,
		clear: false,
	}
}
