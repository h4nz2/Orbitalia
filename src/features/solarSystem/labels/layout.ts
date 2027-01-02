/**
 * Label placement in screen space (docs/ARCHITECTURE.md, "Labels"; #20). Pure,
 * no three.js or DOM: scene/../labels/Labels.tsx projects the bodies into a
 * `LabelLayout` every frame, this module decides which names are shown and
 * where, and labels/LabelLayer.tsx writes the result into the DOM.
 *
 * The rules, in the order they apply:
 *
 * 1. Who may have a label at all (`isLabelCandidate`): the Sun and the planets
 *    always; a moon only within the focus family (the same rule as its marker
 *    dot), or while it is hovered or selected. From afar the moons of a planet
 *    sit within a few pixels of it and would only bury its name.
 * 2. Who is actually visible (./project.ts): a body in front of the camera,
 *    not hidden behind a nearer disc (`isOccluded`) or a HUD panel
 *    (`isKeptOut`), and for a moon of a planet that is still a dot, clear of
 *    that dot by `MOON_MIN_SEPARATION_PX` (`isClearOfParent`).
 *    Approaching a planet pulls its moons apart on screen and their names fade
 *    in one by one.
 * 3. Priority (`labelRank`): hovered, selected, focused, then the Sun, the
 *    planets, the featured moons (#17), the other moons; within a tier the
 *    larger body first.
 * 4. Placement (`placeLabels`): greedy in priority order. A label sits beside
 *    its body's disc (right, left, below, above, then the diagonals; the side
 *    it had last frame first, so labels do not hop), never on it, fully
 *    inside the viewport, never over another label and, if at all possible,
 *    never over another body's dot, never under a HUD panel (but for the
 *    marker of the open photograph, `pinned`). A label with no
 *    free side is hidden, never squeezed in. A name centred on a line (an
 *    orbit's, a belt's) has spots instead of sides, tried the same way. At
 *    most `MOON_LABEL_BUDGET` moon
 *    names show at once, the featured moons first, then the largest; fewer
 *    on a smaller screen (`labelDensity`, #74).
 *
 * Every text drawn in the scene takes part (#74): beside the bodies' and
 * orbits' names, the spacecraft's, the belts', the light flash's and the
 * photographs' markers (#79) come in through a `LabelExtension` (./project.ts).
 *
 * Labels keep their on-screen size whatever the zoom (CSS, relative to the
 * viewport), so they are readable when a planet is one pixel and small beside
 * a planet that fills the screen.
 */
import type { Body, BodyKind } from "@/data"

/**
 * Where a label sits relative to its body's disc, in the order they are tried:
 * beside it (the way maps name cities), under and over it, then the diagonals.
 */
export const SIDE = {
	right: 0,
	left: 1,
	below: 2,
	above: 3,
	aboveRight: 4,
	belowRight: 5,
	aboveLeft: 6,
	belowLeft: 7,
	/** Centred on the anchor: orbit names, written across their line. */
	centre: 8,
} as const
export type Side = (typeof SIDE)[keyof typeof SIDE]
const SIDES: readonly Side[] = [0, 1, 2, 3, 4, 5, 6, 7]
const DIAGONAL = Math.SQRT1_2

/** Gap between a body's disc (or dot) and its label, px. */
export const LABEL_GAP_PX = 5
/** Labels keep this far from the viewport's edges, px. */
export const LABEL_EDGE_MARGIN_PX = 4
/** A moon's name shows only once the moon is this far outside its planet's disc, px. */
export const MOON_MIN_SEPARATION_PX = 10
/**
 * Hysteresis, px: a label that is showing survives overlaps this small where
 * it is, one that is hidden or moves to another side needs this much clear
 * space more, so a label on the edge of a collision does not flicker while the
 * camera moves.
 */
export const LABEL_HYSTERESIS_PX = 2
/**
 * Discs up to this radius (px) are dots other labels keep clear of; a bigger
 * disc is a surface, and moon names may lie across a planet's face.
 */
export const OBSTACLE_MAX_RADIUS_PX = 24
/**
 * At most this many moon names at once (the hovered, selected or focused moon
 * and moons whose disc is at least `MOON_DISC_NAMED_PX` wide are extra). Giant
 * planets have dozens of moons, most of them a few kilometres of rock; the
 * featured few (#17: up to 9 around Saturn) are the ones a lesson is about,
 * and more names are only noise.
 */
export const MOON_LABEL_BUDGET = 10
/**
 * A screen this big (px², about a laptop's browser window: 1280 x 625) or
 * bigger shows every name the rules allow (#74); a smaller one fewer, in
 * proportion to its area (`labelDensity`).
 */
export const FULL_DENSITY_AREA_PX = 800_000
/**
 * A screen smaller than this (px²) is small: every phone, upright or
 * sideways, the largest (430 x 932) included, and no tablet. It names the
 * orbits of the focus's family only and at most `SMALL_SCREEN_CRAFT_NAMES`
 * spacecraft besides the one the user is looking at.
 */
export const SMALL_SCREEN_AREA_PX = 500_000
/** Fewest moon names a screen gets, however small. */
export const MIN_MOON_LABEL_BUDGET = 2
/** Spacecraft names on a small screen besides the selected, hovered or followed craft. */
export const SMALL_SCREEN_CRAFT_NAMES = 2
/** Most photographs' markers at once on a world (#79), and on a small screen. */
export const PHOTO_SPOT_BUDGET = 5
export const SMALL_SCREEN_PHOTO_SPOTS = 3

/** How many names a screen of this size shows (#74; docs/ARCHITECTURE.md, "Labels"). */
export interface LabelDensity {
	/** Moon (and asteroid) names at once: `MOON_LABEL_BUDGET` scaled by the screen's area. */
	moonBudget: number
	/** Orbit names only for the focus's family (`isOrbitFamily`). */
	familyOrbitsOnly: boolean
	/** Spacecraft names besides the selected, hovered or followed craft (Infinity: every one). */
	craftNames: number
	/** Photographs' markers at once (#79); the one whose photograph is open is the first of them. */
	photoSpots: number
}

/** What a label counts against (`LabelLayout.budgeted`): nothing, the moons' budget or the photographs'. */
export const BUDGET = { none: 0, moons: 1, photoSpots: 2 } as const

/** Every name the rules allow: a laptop's density, and a new layout's. */
const fullDensity = (): LabelDensity => ({
	moonBudget: MOON_LABEL_BUDGET,
	familyOrbitsOnly: false,
	craftNames: Infinity,
	photoSpots: PHOTO_SPOT_BUDGET,
})

/**
 * The density of names for a screen `width` x `height` px, written into `out`
 * (the layout's, once per frame: no allocation). It goes by the area, not the
 * size class: a phone sideways has as little room for names as upright, and
 * the largest phone a little more than the smallest. A laptop keeps every
 * name it showed before #74.
 */
export function labelDensity(
	width: number,
	height: number,
	out: LabelDensity = fullDensity(),
): LabelDensity {
	const area = Math.max(0, width) * Math.max(0, height)
	const small = area < SMALL_SCREEN_AREA_PX
	out.moonBudget = Math.max(
		MIN_MOON_LABEL_BUDGET,
		Math.min(
			MOON_LABEL_BUDGET,
			Math.round((MOON_LABEL_BUDGET * area) / FULL_DENSITY_AREA_PX),
		),
	)
	out.familyOrbitsOnly = small
	out.craftNames = small ? SMALL_SCREEN_CRAFT_NAMES : Infinity
	out.photoSpots = small ? SMALL_SCREEN_PHOTO_SPOTS : PHOTO_SPOT_BUDGET
	return out
}
/** Spots a centred label may have (`LabelLayout.centred`): a belt's eight on its circle. */
export const MAX_LABEL_SPOTS = 8
/** A moon drawn at least this radius (px) is a world on screen and always may be named. */
export const MOON_DISC_NAMED_PX = 8
/** Screen rectangles labels keep out of (HUD panels), at most. */
export const MAX_KEEP_OUT = 16
/** Extra room around a label that still counts as a hit on it, px. */
export const LABEL_PICK_PAD_PX = 3

/** Every value the layout needs, per body index; reused every frame. */
export interface LabelLayout {
	readonly count: number
	/** Body centre on screen, px from the top-left of the canvas. */
	readonly cx: Float64Array
	readonly cy: Float64Array
	/** Drawn disc radius on screen (at least the marker dot's), px. */
	readonly radius: Float64Array
	/**
	 * 0: beside its disc. n >= 1: centred (`SIDE.centre`) on one of n spots,
	 * tried in order: (cx, cy), then `spotX/Y` (a belt's name, #74). A spot
	 * at NaN is not there this frame (behind the camera, under a panel).
	 */
	readonly centred: Uint8Array
	/**
	 * 1: a HUD panel does not keep it away, the edge of one may lie over it. The
	 * marker of the open photograph (#79), which has to show its point.
	 */
	readonly pinned: Uint8Array
	/** A centred label's spots after (cx, cy): `MAX_LABEL_SPOTS - 1` per label, px. */
	readonly spotX: Float64Array
	readonly spotY: Float64Array
	/** The spot a centred label was placed on last (0 = cx, cy). */
	readonly spot: Uint8Array
	/** Distance from the camera, for occlusion (any unit, larger = farther). */
	readonly depth: Float64Array
	/** The label box as the DOM measured it, px; 0 = not measured, never shown. */
	readonly width: Float32Array
	readonly height: Float32Array
	/** Candidate this frame and on screen, not occluded, clear of its parent. */
	readonly eligible: Uint8Array
	/** Placed this frame. */
	readonly visible: Uint8Array
	/** The side it was placed on, or -1 when never placed. */
	readonly side: Int8Array
	/** Top-left of the label box, px (for a hidden label: where it last was, for fading out). */
	readonly x: Float64Array
	readonly y: Float64Array
	/** Sort key, lower first (`labelRank`). */
	readonly rank: Float64Array
	/** Candidates this frame, highest priority first; `orderLength` of them. */
	readonly order: Int32Array
	orderLength: number
	/** Placed labels in placement order; `placedLength` of them. */
	readonly placed: Int32Array
	placedLength: number
	/** How much of each label shows, 0..1 (faded by `fadeLabels`). */
	readonly opacity: Float32Array
	/** Which budget it counts against (`BUDGET`; set per frame by the projection). */
	readonly budgeted: Uint8Array
	/**
	 * How many names this screen shows (`labelDensity`, set once per frame by
	 * the projection); `moonBudget` and `photoSpots` labels of those budgets
	 * may be placed per frame.
	 */
	readonly density: LabelDensity
	/** Rectangles no label may overlap (HUD panels): x, y, width, height px. */
	readonly keepOut: Float64Array
	keepOutLength: number
	/**
	 * One more such rectangle, of a panel that moves with the scene (the
	 * photograph beside its place, #79): written every frame rather than
	 * measured now and then. No width: there is none.
	 */
	readonly movingKeepOut: Float64Array
	/** Viewport size of the last layout, px. */
	viewportWidth: number
	viewportHeight: number
}

export const createLabelLayout = (count: number): LabelLayout => ({
	count,
	cx: new Float64Array(count),
	cy: new Float64Array(count),
	radius: new Float64Array(count),
	centred: new Uint8Array(count),
	pinned: new Uint8Array(count),
	spotX: new Float64Array(count * (MAX_LABEL_SPOTS - 1)),
	spotY: new Float64Array(count * (MAX_LABEL_SPOTS - 1)),
	spot: new Uint8Array(count),
	depth: new Float64Array(count),
	width: new Float32Array(count),
	height: new Float32Array(count),
	eligible: new Uint8Array(count),
	visible: new Uint8Array(count),
	side: new Int8Array(count).fill(-1),
	x: new Float64Array(count),
	y: new Float64Array(count),
	rank: new Float64Array(count),
	order: new Int32Array(count),
	orderLength: 0,
	placed: new Int32Array(count),
	placedLength: 0,
	opacity: new Float32Array(count),
	budgeted: new Uint8Array(count),
	density: fullDensity(),
	keepOut: new Float64Array(MAX_KEEP_OUT * 4),
	keepOutLength: 0,
	movingKeepOut: new Float64Array(4),
	viewportWidth: 0,
	viewportHeight: 0,
})

/** Sets the rectangles labels keep out of (x, y, width, height, px); extras beyond `MAX_KEEP_OUT` are dropped. */
export function setKeepOut(
	layout: LabelLayout,
	rects: readonly { x: number; y: number; width: number; height: number }[],
): void {
	let n = 0
	for (const rect of rects) {
		if (n >= MAX_KEEP_OUT) break
		if (rect.width <= 0 || rect.height <= 0) continue
		layout.keepOut[n * 4] = rect.x
		layout.keepOut[n * 4 + 1] = rect.y
		layout.keepOut[n * 4 + 2] = rect.width
		layout.keepOut[n * 4 + 3] = rect.height
		n++
	}
	layout.keepOutLength = n
}

/** Sets the rectangle of the panel that moves with the scene (px), or takes it away (null). */
export function setMovingKeepOut(
	layout: LabelLayout,
	rect: { x: number; y: number; width: number; height: number } | null,
): void {
	const { movingKeepOut } = layout
	if (rect === null) {
		movingKeepOut.fill(0)
		return
	}
	movingKeepOut[0] = rect.x
	movingKeepOut[1] = rect.y
	movingKeepOut[2] = rect.width
	movingKeepOut[3] = rect.height
}

export interface LabelState {
	focusId: string
	selectedId: string | null
	hoverId: string | null
	showMoons: boolean
	showAllMoons: boolean
}

/**
 * Whether a body may be labelled at all this frame (rule 1). `focusParentId`
 * is the focus's parent (null for the Sun). Moons follow their marker dots:
 * only the focus family, only while moons are shown (the focus always is).
 */
export const isLabelCandidate = (
	body: Pick<Body, "id" | "kind" | "parentId">,
	state: LabelState,
	focusParentId: string | null,
): boolean => {
	if (body.kind !== "moon") return true
	if (body.id === state.focusId) return true
	if (!state.showMoons) return false
	return (
		body.id === state.selectedId ||
		body.id === state.hoverId ||
		body.parentId === state.focusId ||
		(focusParentId !== null && body.parentId === focusParentId)
	)
}

/**
 * Whether a body's orbit is in the focus's family, the orbits a small screen
 * names (#74): the focus's own, its moons', and for a moon its planet's and
 * its sister moons'. In the overview (the Sun in focus) that is every orbit
 * round the Sun; beside a planet, the other planets' orbits are not.
 */
export const isOrbitFamily = (
	body: Pick<Body, "id" | "parentId">,
	focus: Pick<Body, "id" | "kind" | "parentId">,
): boolean =>
	body.id === focus.id ||
	body.parentId === focus.id ||
	(focus.kind === "moon" &&
		focus.parentId !== null &&
		(body.id === focus.parentId || body.parentId === focus.parentId))

const KIND_TIER: Record<BodyKind, number> = {
	star: 0,
	planet: 1,
	// #23: the small bodies rank below the planets; asteroids share the moons' tier
	dwarfPlanet: 2,
	comet: 3,
	moon: 4,
	asteroid: 4,
}

/** Sun 0, planets 1, featured moons 2, the long tail of moons 3 (#17). */
const labelTier = (body: Pick<Body, "kind" | "featured">): number =>
	KIND_TIER[body.kind] + (body.kind === "moon" && !body.featured ? 1 : 0)

/**
 * The static order of `bodies` for labelling: the Sun, the planets, the
 * featured moons, the other moons, the larger first within each; returned as
 * a rank per body index.
 */
export function staticLabelRanks(
	bodies: readonly Pick<Body, "kind" | "radiusKm" | "featured">[],
): Float64Array {
	const indices = bodies.map((_, i) => i)
	indices.sort(
		(a, b) =>
			labelTier(bodies[a]) - labelTier(bodies[b]) ||
			bodies[b].radiusKm - bodies[a].radiusKm ||
			a - b,
	)
	const ranks = new Float64Array(bodies.length)
	indices.forEach((body, rank) => (ranks[body] = rank))
	return ranks
}

/**
 * Priority of body `i` this frame (rule 3), lower first: whatever the user
 * points at wins, then the selection, then the focus, then the static order.
 */
export const labelRank = (
	id: string,
	staticRank: number,
	count: number,
	state: Pick<LabelState, "focusId" | "selectedId" | "hoverId">,
): number => {
	if (id === state.hoverId) return staticRank - 3 * count
	if (id === state.selectedId) return staticRank - 2 * count
	if (id === state.focusId) return staticRank - count
	return staticRank
}

/** Sorts `layout.order[0, orderLength)` by rank (insertion sort: short, allocation-free, stable). */
export function sortByRank(layout: LabelLayout): void {
	const { order, rank } = layout
	for (let k = 1; k < layout.orderLength; k++) {
		const body = order[k]
		const key = rank[body]
		let j = k - 1
		while (j >= 0 && rank[order[j]] > key) {
			order[j + 1] = order[j]
			j--
		}
		order[j + 1] = body
	}
}

/** Whether the screen point (`x`, `y`) lies under a keep-out rectangle (a HUD panel). */
export function isKeptOut(layout: LabelLayout, x: number, y: number): boolean {
	const { keepOut } = layout
	for (let k = 0; k < layout.keepOutLength * 4; k += 4) {
		if (
			x >= keepOut[k] &&
			x <= keepOut[k] + keepOut[k + 2] &&
			y >= keepOut[k + 1] &&
			y <= keepOut[k + 1] + keepOut[k + 3]
		) {
			return true
		}
	}
	const moving = layout.movingKeepOut
	return (
		moving[2] > 0 &&
		x >= moving[0] &&
		x <= moving[0] + moving[2] &&
		y >= moving[1] &&
		y <= moving[1] + moving[3]
	)
}

/** Whether body `i` sits behind a nearer, larger disc among the candidates (rule 2). */
export function isOccluded(layout: LabelLayout, i: number): boolean {
	const { order, cx, cy, radius, depth } = layout
	for (let k = 0; k < layout.orderLength; k++) {
		const j = order[k]
		if (j === i || radius[j] <= radius[i] || depth[j] >= depth[i]) continue
		const dx = cx[i] - cx[j]
		const dy = cy[i] - cy[j]
		if (dx * dx + dy * dy < radius[j] * radius[j]) return true
	}
	return false
}

/**
 * Whether a moon at (`cx`, `cy`) is clear enough of its parent's disc for its
 * name to show (rule 2); `wasVisible` applies the hysteresis.
 */
export const isClearOfParent = (
	dx: number,
	dy: number,
	parentRadius: number,
	wasVisible: boolean,
): boolean =>
	Math.hypot(dx, dy) - parentRadius >=
	MOON_MIN_SEPARATION_PX +
		(wasVisible ? -LABEL_HYSTERESIS_PX : LABEL_HYSTERESIS_PX)

/**
 * Top-left of body `i`'s label on `side` (centred: on `spot`, by default the
 * one it was placed on last), written into `layout.x/y[i]`. A spot that is
 * not there leaves the label where it was and returns false.
 */
export function putOnSide(
	layout: LabelLayout,
	i: number,
	side: Side,
	spot: number = layout.spot[i],
): boolean {
	const reach = layout.radius[i] + LABEL_GAP_PX
	const w = layout.width[i]
	const h = layout.height[i]
	let cx = layout.cx[i]
	let cy = layout.cy[i]
	if (side === SIDE.centre && spot > 0) {
		const k = i * (MAX_LABEL_SPOTS - 1) + spot - 1
		cx = layout.spotX[k]
		cy = layout.spotY[k]
	}
	if (Number.isNaN(cx) || Number.isNaN(cy)) return false
	switch (side) {
		case SIDE.right:
			layout.x[i] = cx + reach
			layout.y[i] = cy - h / 2
			break
		case SIDE.left:
			layout.x[i] = cx - reach - w
			layout.y[i] = cy - h / 2
			break
		case SIDE.below:
			layout.x[i] = cx - w / 2
			layout.y[i] = cy + reach
			break
		case SIDE.above:
			layout.x[i] = cx - w / 2
			layout.y[i] = cy - reach - h
			break
		// the box's nearest corner on the disc's 45° line
		case SIDE.aboveRight:
			layout.x[i] = cx + reach * DIAGONAL
			layout.y[i] = cy - reach * DIAGONAL - h
			break
		case SIDE.belowRight:
			layout.x[i] = cx + reach * DIAGONAL
			layout.y[i] = cy + reach * DIAGONAL
			break
		case SIDE.aboveLeft:
			layout.x[i] = cx - reach * DIAGONAL - w
			layout.y[i] = cy - reach * DIAGONAL - h
			break
		case SIDE.belowLeft:
			layout.x[i] = cx - reach * DIAGONAL - w
			layout.y[i] = cy + reach * DIAGONAL
			break
		case SIDE.centre:
			layout.x[i] = cx - w / 2
			layout.y[i] = cy - h / 2
			break
	}
	return true
}

const insideViewport = (layout: LabelLayout, i: number): boolean =>
	layout.x[i] >= LABEL_EDGE_MARGIN_PX &&
	layout.y[i] >= LABEL_EDGE_MARGIN_PX &&
	layout.x[i] + layout.width[i] <=
		layout.viewportWidth - LABEL_EDGE_MARGIN_PX &&
	layout.y[i] + layout.height[i] <= layout.viewportHeight - LABEL_EDGE_MARGIN_PX

/** Whether a circle overlaps a rectangle grown by `pad` on every side. */
const discHitsRect = (
	cx: number,
	cy: number,
	r: number,
	x: number,
	y: number,
	w: number,
	h: number,
	pad: number,
): boolean => {
	const nx = Math.max(x - pad, Math.min(cx, x + w + pad))
	const ny = Math.max(y - pad, Math.min(cy, y + h + pad))
	const dx = cx - nx
	const dy = cy - ny
	return dx * dx + dy * dy < r * r
}

/** Whether body `i`'s label box touches a HUD panel. */
function hitsPanel(layout: LabelLayout, i: number, pad: number): boolean {
	const { x, y, width, height, keepOut } = layout
	const x0 = x[i] - pad
	const y0 = y[i] - pad
	const x1 = x[i] + width[i] + pad
	const y1 = y[i] + height[i] + pad
	for (let k = 0; k < layout.keepOutLength * 4; k += 4) {
		if (
			x0 < keepOut[k] + keepOut[k + 2] &&
			x1 > keepOut[k] &&
			y0 < keepOut[k + 1] + keepOut[k + 3] &&
			y1 > keepOut[k + 1]
		) {
			return true
		}
	}
	const moving = layout.movingKeepOut
	return (
		moving[2] > 0 &&
		x0 < moving[0] + moving[2] &&
		x1 > moving[0] &&
		y0 < moving[1] + moving[3] &&
		y1 > moving[1]
	)
}

/**
 * Whether body `i`'s label box collides with a panel (unless it is pinned),
 * with a placed label, or with a dot: every eligible body's with `allDots`,
 * else only the placed labels' bodies.
 */
function collides(
	layout: LabelLayout,
	i: number,
	pad: number,
	allDots: boolean,
): boolean {
	if (!layout.pinned[i] && hitsPanel(layout, i, pad)) return true
	const { x, y, width, height, cx, cy, radius } = layout
	const x0 = x[i] - pad
	const y0 = y[i] - pad
	const x1 = x[i] + width[i] + pad
	const y1 = y[i] + height[i] + pad
	for (let k = 0; k < layout.placedLength; k++) {
		const j = layout.placed[k]
		if (
			x0 < x[j] + width[j] &&
			x1 > x[j] &&
			y0 < y[j] + height[j] &&
			y1 > y[j]
		) {
			return true
		}
	}
	const dots = allDots ? layout.order : layout.placed
	const dotCount = allDots ? layout.orderLength : layout.placedLength
	for (let k = 0; k < dotCount; k++) {
		const j = dots[k]
		if (j === i || !layout.eligible[j]) continue
		if (radius[j] > OBSTACLE_MAX_RADIUS_PX) continue
		if (
			discHitsRect(
				cx[j],
				cy[j],
				radius[j],
				x[i],
				y[i],
				width[i],
				height[i],
				pad,
			)
		) {
			return true
		}
	}
	return false
}

/** Tries `side` (centred: `spot`) for body `i`; places it and returns true when it fits. */
function tryPlace(
	layout: LabelLayout,
	i: number,
	side: Side,
	pad: number,
	allDots: boolean,
	spot = 0,
): boolean {
	if (
		!putOnSide(layout, i, side, spot) ||
		!insideViewport(layout, i) ||
		collides(layout, i, pad, allDots)
	) {
		return false
	}
	layout.side[i] = side
	layout.spot[i] = spot
	layout.visible[i] = 1
	layout.placed[layout.placedLength++] = i
	return true
}

/**
 * Places the labels of `layout.order` (rule 4). Reads `eligible`, `visible`
 * (last frame's, for the hysteresis), `side` (last frame's, tried first), the
 * geometry and the viewport; writes `visible`, `side`, `x`, `y` and `placed`.
 * A label that finds no place keeps the position of its last side, so it can
 * fade out where it was.
 */
export function placeLabels(layout: LabelLayout): void {
	layout.placedLength = 0
	let moonsLeft = layout.density.moonBudget
	let photoSpotsLeft = layout.density.photoSpots
	for (let k = 0; k < layout.orderLength; k++) {
		const i = layout.order[k]
		const wasVisible = layout.visible[i] === 1
		layout.visible[i] = 0
		if (!layout.eligible[i] || layout.width[i] <= 0 || layout.height[i] <= 0) {
			continue
		}
		const budget = layout.budgeted[i]
		if (
			(budget === BUDGET.moons && moonsLeft <= 0) ||
			(budget === BUDGET.photoSpots && photoSpotsLeft <= 0)
		) {
			putOnSide(layout, i, layout.side[i] >= 0 ? (layout.side[i] as Side) : 0)
			continue
		}
		// a shown label survives a small overlap where it is; moving to another
		// side is appearing there, which needs the clear space more
		const stay = wasVisible ? -LABEL_HYSTERESIS_PX : LABEL_HYSTERESIS_PX
		const spots = Math.min(layout.centred[i], MAX_LABEL_SPOTS)
		const previous = spots > 0 ? SIDE.centre : layout.side[i]
		const lastSpot = layout.spot[i] < spots ? layout.spot[i] : 0
		let placed = false
		// first clear of every dot, then (crowded) clear of the placed labels' dots only
		for (let pass = 0; pass < 2 && !placed; pass++) {
			const allDots = pass === 0
			if (spots > 0) {
				// a centred name: its spot of last frame first, then the others in order
				placed = tryPlace(layout, i, SIDE.centre, stay, allDots, lastSpot)
				for (let s = 0; s < spots && !placed; s++) {
					if (s === lastSpot) continue
					placed = tryPlace(
						layout,
						i,
						SIDE.centre,
						LABEL_HYSTERESIS_PX,
						allDots,
						s,
					)
				}
				continue
			}
			if (previous >= 0) {
				placed = tryPlace(layout, i, previous as Side, stay, allDots)
			}
			for (let s = 0; s < SIDES.length && !placed; s++) {
				if (SIDES[s] === previous) continue
				placed = tryPlace(layout, i, SIDES[s], LABEL_HYSTERESIS_PX, allDots)
			}
		}
		if (!placed) putOnSide(layout, i, previous >= 0 ? (previous as Side) : 0)
		else if (budget === BUDGET.moons) moonsLeft--
		else if (budget === BUDGET.photoSpots) photoSpotsLeft--
	}
}

/** Seconds a label takes to fade fully in or out. */
export const LABEL_FADE_S = 0.2

/**
 * Moves every label's opacity toward shown (placed this frame) or hidden, by
 * `dtS` seconds of fading. A label appears and disappears softly, which also
 * hides the rare frame a collision flips.
 */
export function fadeLabels(layout: LabelLayout, dtS: number): void {
	const step = Math.max(0, dtS) / LABEL_FADE_S
	const { opacity, visible } = layout
	for (let i = 0; i < layout.count; i++) {
		opacity[i] = visible[i]
			? Math.min(1, opacity[i] + step)
			: Math.max(0, opacity[i] - step)
	}
}

/**
 * The body whose shown label is under the screen point (`px`, `py`), or -1.
 * Only placed labels at least `minOpacity` visible count.
 */
export function pickLabel(
	layout: LabelLayout,
	px: number,
	py: number,
	minOpacity = 0.5,
): number {
	for (let k = 0; k < layout.placedLength; k++) {
		const i = layout.placed[k]
		if (layout.opacity[i] < minOpacity) continue
		if (
			px >= layout.x[i] - LABEL_PICK_PAD_PX &&
			px <= layout.x[i] + layout.width[i] + LABEL_PICK_PAD_PX &&
			py >= layout.y[i] - LABEL_PICK_PAD_PX &&
			py <= layout.y[i] + layout.height[i] + LABEL_PICK_PAD_PX
		) {
			return i
		}
	}
	return -1
}
