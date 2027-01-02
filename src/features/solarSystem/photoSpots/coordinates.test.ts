import { describe, expect, it } from "vitest"

import { createI18n } from "@/i18n"

import { readCoordinates } from "./coordinates"

const { t } = createI18n({ locale: "en", readingLevel: "standard" })
const written = (lat: number, lonEast: number) =>
	t("solarSystem.photoSpots.coordinates", readCoordinates({ lat, lonEast }))

describe("a place's coordinates in words", () => {
	it("are north or south, east or west, to a tenth of a degree", () => {
		expect(written(-4.59, 137.44)).toBe("4.6° S, 137.4° E")
		expect(written(0.67, 23.47)).toBe("0.7° N, 23.5° E")
	})

	it("go west past the far side, as on a map of Earth", () => {
		expect(written(18.65, 226.2)).toBe("18.7° N, 133.8° W")
		expect(written(0, 180)).toBe("0° N, 180° E")
	})
})
