/**
 * The photograph's panel beside its marker (#79), as the frame loop sees it:
 * its element and size, and whether this screen has a panel at all. Module
 * state like `scene/highlight.ts`'s rings: the page has exactly one scene.
 */

/**
 * Screens with room for a panel beside a marker: laptops and tablets. Elsewhere
 * (a phone either way up, a small window) the photograph opens in the dock,
 * which on a phone held upright is the sheet.
 */
export const FLOAT_QUERY = "(min-width: 700px) and (min-height: 560px)"

/** Whether an open photograph stands beside its marker right now, not in the dock. */
export const panelFloats = (): boolean =>
	typeof window !== "undefined" &&
	typeof window.matchMedia === "function" &&
	window.matchMedia(FLOAT_QUERY).matches

export interface PhotoPanelElement {
	element: HTMLElement | null
	/** Its size as last laid out, px; 0: not yet. */
	width: number
	height: number
}

export const photoPanel: PhotoPanelElement = {
	element: null,
	width: 0,
	height: 0,
}

/** Registers the panel's element and keeps its size; returns what forgets it again. */
export function attachPanel(element: HTMLElement): () => void {
	const measure = () => {
		photoPanel.width = element.offsetWidth
		photoPanel.height = element.offsetHeight
	}
	photoPanel.element = element
	measure()
	const observer = new ResizeObserver(measure)
	observer.observe(element)
	return () => {
		observer.disconnect()
		if (photoPanel.element !== element) return
		photoPanel.element = null
		photoPanel.width = 0
		photoPanel.height = 0
	}
}
