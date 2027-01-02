/** What a picture's box and its status do (#77); the picture itself needs a browser (e2e). */
import { describe, expect, it, vi } from "vitest"

import { photoFit } from "./fit"
import { createPhotoStatusStore } from "./status"

const A = "https://images-assets.nasa.gov/a.jpg"
const B = "https://images-assets.nasa.gov/b.jpg"

describe("the status of a picture", () => {
	it("is loading until something is known, then loaded or failed, per URL", () => {
		const store = createPhotoStatusStore()
		expect(store.get(A)).toBe("loading")
		store.set(A, "loaded")
		store.set(B, "failed")
		expect(store.get(A)).toBe("loaded")
		expect(store.get(B)).toBe("failed")
	})

	it("tells its listeners about changes only, until they stop listening", () => {
		const store = createPhotoStatusStore()
		const listener = vi.fn()
		const stop = store.subscribe(listener)
		store.set(A, "loading")
		expect(listener).toHaveBeenCalledTimes(0)
		store.set(A, "loaded")
		store.set(A, "loaded")
		expect(listener).toHaveBeenCalledTimes(1)
		stop()
		store.set(A, "failed")
		expect(listener).toHaveBeenCalledTimes(1)
	})

	it("lets failed pictures load again, and only those", () => {
		const store = createPhotoStatusStore()
		store.set(A, "failed")
		store.set(B, "loaded")
		const listener = vi.fn()
		store.subscribe(listener)
		store.retry([B])
		expect(listener).not.toHaveBeenCalled()
		store.retry()
		expect(store.get(A)).toBe("loading")
		expect(store.get(B)).toBe("loaded")
		expect(listener).toHaveBeenCalledTimes(1)
	})
})

describe("photoFit", () => {
	it("keeps the focus of a cropped picture in view", () => {
		expect(photoFit({ fit: "crop", focus: { x: 34.6, y: 59 } })).toEqual({
			objectFit: "cover",
			objectPosition: "34.6% 59%",
		})
		expect(photoFit({ fit: "crop" }).objectPosition).toBe("50% 50%")
	})

	it("never crops a whole picture", () => {
		expect(photoFit({ fit: "whole" }).objectFit).toBe("contain")
	})
})
