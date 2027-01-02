/**
 * A drag, a pinch or the wheel that starts on a marker moves the camera like
 * one that starts beside it (#79): the press and the wheel are handed on to the
 * canvas, whose camera controls follow the rest of the gesture on the document.
 * The click that ends a press stays the marker's own; whether it was a tap is
 * `scene/tap.ts`'s rule, as everywhere.
 */
export function passToScene(
	layer: HTMLElement,
	canvas: () => HTMLElement | null,
): () => void {
	const onPointerDown = (event: PointerEvent) => {
		canvas()?.dispatchEvent(new PointerEvent(event.type, event))
	}
	const onWheel = (event: WheelEvent) => {
		event.preventDefault()
		canvas()?.dispatchEvent(new WheelEvent(event.type, event))
	}
	// a right-button drag pans, and no menu comes up where it ends; and the
	// browser does not pick up the thumbnail (drag and drop), which would end the gesture
	const prevent = (event: Event) => event.preventDefault()
	layer.addEventListener("pointerdown", onPointerDown)
	layer.addEventListener("wheel", onWheel, { passive: false })
	layer.addEventListener("contextmenu", prevent)
	layer.addEventListener("dragstart", prevent)
	return () => {
		layer.removeEventListener("pointerdown", onPointerDown)
		layer.removeEventListener("wheel", onWheel)
		layer.removeEventListener("contextmenu", prevent)
		layer.removeEventListener("dragstart", prevent)
	}
}
