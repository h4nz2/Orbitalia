/**
 * A place's coordinates as people write them (#79): one decimal, north or
 * south, and east or west up to 180°, as on a map of Earth. The catalogue
 * counts longitude east all the way round (0 to 360).
 */
import type { PlaceCoordinates } from "./place"

const tenths = (degrees: number): number => Math.round(degrees * 10) / 10

/** The arguments of the message `solarSystem.photoSpots.coordinates`. */
export function readCoordinates({ lat, lonEast }: PlaceCoordinates): {
	lat: number
	ns: "north" | "south"
	lon: number
	ew: "east" | "west"
} {
	const west = lonEast > 180
	return {
		lat: tenths(Math.abs(lat)),
		ns: lat < 0 ? "south" : "north",
		lon: tenths(west ? 360 - lonEast : lonEast),
		ew: west ? "west" : "east",
	}
}
