import { describe, expect, it } from "vitest"

import { address } from "./screens"

describe("address", () => {
	it("pins the date of a solar system link that brings none", () => {
		expect(address("/solar_system", { lang: "en" })).toBe(
			"/solar_system?t=2461337.5&lang=en",
		)
		expect(address("/solar_system?t=2446500", { lang: "en" })).toBe(
			"/solar_system?t=2446500&lang=en",
		)
		expect(address("/compare", { lang: "en" })).toBe("/compare?lang=en")
	})

	it("sets the language and the reading level over the link's own", () => {
		expect(
			address("/help?lang=en&topic=scale#top", {
				lang: "de",
				reading: "simple",
			}),
		).toBe("/help?lang=de&topic=scale&reading=simple#top")
	})
})
