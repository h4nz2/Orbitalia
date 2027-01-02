/**
 * The rules of `pnpm check:photos` (#77, docs/ARCHITECTURE.md, "Photographs"): what of an entry of
 * data/photos.json can still be checked at the agency's server, and how an answer is judged.
 * Pure: scripts/check-photos.ts does the asking.
 */
import { PHOTO_SIZES, THUMB_MAX_BYTES } from "../../src/data/photosSchema"
import type { PhotoEntry, PhotoSize } from "../../src/data/photosSchema"

/**
 * How far a file's size may drift from the recorded one, as a share: the agencies pack their
 * files again now and then, which changes nothing a reader sees. More than this is another picture
 * or another rendition and is worth a look. (A thumbnail must stay under its limit whatever it was.)
 */
export const BYTES_TOLERANCE = 0.1

/** What a server answered for an image URL. */
export interface ImageAnswer {
	status: number
	type: string
	/** of the whole file */
	bytes: number
	/** absent when the answer could not be read as an image */
	width?: number
	height?: number
}

type PhotoFile = PhotoEntry["source"]["sizes"][PhotoSize]

/**
 * science.nasa.gov makes a smaller copy on request (`…/file.jpg?w=320`) and may pack it anew
 * each time: its file size says nothing, its pixel size must still be the one asked for.
 */
const madeOnRequest = (url: string): boolean => {
	const { hostname, search } = new URL(url)
	return hostname === "assets.science.nasa.gov" && search !== ""
}

/** What is wrong with one size of a photograph; empty when it is as recorded. */
export const sizeProblems = (
	size: PhotoSize,
	recorded: PhotoFile,
	answer: ImageAnswer,
): string[] => {
	if (answer.status !== 200 && answer.status !== 206)
		return [`${size}: HTTP ${answer.status} (${recorded.url})`]
	if (!answer.type.startsWith("image/"))
		return [`${size}: not an image but ${answer.type || "nothing"}`]
	const problems: string[] = []
	if (answer.width !== recorded.width || answer.height !== recorded.height) {
		problems.push(
			answer.width === undefined || answer.height === undefined
				? `${size}: cannot be read as an image`
				: `${size}: ${answer.width}×${answer.height} px, recorded ${recorded.width}×${recorded.height}`,
		)
	}
	const drift = Math.abs(answer.bytes - recorded.bytes) / recorded.bytes
	if (drift > BYTES_TOLERANCE && !madeOnRequest(recorded.url))
		problems.push(
			`${size}: ${answer.bytes} bytes, recorded ${recorded.bytes} (more than ${BYTES_TOLERANCE * 100} % apart)`,
		)
	if (size === "thumb" && answer.bytes > THUMB_MAX_BYTES)
		problems.push(
			`thumb: ${answer.bytes} bytes, more than the limit of ${THUMB_MAX_BYTES}`,
		)
	return problems
}

const ENTITIES: Readonly<Record<string, string>> = {
	amp: "&",
	lt: "<",
	gt: ">",
	quot: '"',
	apos: "'",
	nbsp: " ",
	copy: "©",
	ndash: "–",
	mdash: "—",
}

/** The text of a page or a caption: no markup, entities read, every run of spaces one space. */
export const plainText = (html: string): string =>
	html
		.replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, " ")
		.replace(/<[^>]*>/g, " ")
		.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (entity, name: string) => {
			if (!name.startsWith("#")) return ENTITIES[name.toLowerCase()] ?? entity
			const code =
				name[1].toLowerCase() === "x"
					? parseInt(name.slice(2), 16)
					: Number(name.slice(1))
			return code <= 0x10ffff ? String.fromCodePoint(code) : entity
		})
		.replace(/\s+/g, " ")
		.trim()

/** Letter for letter but for the kind of space and where a tag used to split the words. */
const comparable = (text: string): string =>
	plainText(text).replace(/ (?=[,.;:)])/g, "")

/** What follows a credit line that has grown: "/Name", "-Caltech", " & Name", " and A. Name". */
const GROWS_AFTER = /^(?:[\p{L}\d]|-[\p{L}\d]|\s*[/&+]|,?\s+and\s+\p{Lu})/u
/** What stands before one that has grown at its start: "Name/", "Name & ". */
const GROWS_BEFORE = /(?:[\p{L}\d-]|[/&+]\s*)$/u

/**
 * Whether the line the licence was read from still stands in the text: word for word, and not as
 * a part of a longer credit ("NASA/SwRI/MSSS" does not stand in "NASA/SwRI/MSSS/A. Person").
 */
export const licenceStands = (licenceLine: string, text: string): boolean => {
	const line = comparable(licenceLine)
	const page = comparable(text)
	for (let at = page.indexOf(line); at >= 0; at = page.indexOf(line, at + 1)) {
		const grown =
			GROWS_BEFORE.test(page.slice(0, at)) ||
			GROWS_AFTER.test(page.slice(at + line.length))
		if (!grown) return true
	}
	return false
}

/** A Creative Commons licence as a caption states it. */
interface StatedLicence {
	/** as written */
	text: string
	/** "BY", "BY-SA", "BY-NC-SA", …, or "0" for CC0 */
	terms: string
	/** "4.0"; absent when the caption does not say */
	version?: string
}

const LONG_TERMS: readonly (readonly [RegExp, string])[] = [
	[/non-?commercial/i, "NC"],
	[/share-?\s?alike/i, "SA"],
	[/no-?\s?deriv\w*/i, "ND"],
]

/** Every Creative Commons licence named in a caption: "CC BY-SA 4.0", in full, or by its link. */
const statedLicences = (raw: string): StatedLicence[] => {
	const text = plainText(raw)
	const short = [
		...text.matchAll(
			/\bCC[- ]?(0|BY(?:[- ](?:SA|NC|ND)\b)*)(?![\p{L}])[- ,]*(?:v(?:ersion)? ?)?(\d\.\d)?/giu,
		),
	].map(([whole, terms, version]) => ({
		text: whole.trim(),
		terms: terms.toUpperCase().replace(/ /g, "-"),
		version,
	}))
	const long = [
		...text.matchAll(
			/\bcreative commons attribution((?:[-\s]+(?:non-?commercial|share-?\s?alike|no-?\s?deriv\w*))*)(?: international)?\s*(\d\.\d)?/gi,
		),
	].map(([whole, extra, version]) => ({
		text: whole.trim(),
		terms: [
			"BY",
			...LONG_TERMS.filter(([word]) => word.test(extra)).map(([, id]) => id),
		].join("-"),
		version,
	}))
	// in the markup, which the text no longer has
	const linked = [
		...raw.matchAll(
			/creativecommons\.org\/(?:licenses\/([a-z-]+)|publicdomain\/(zero))\/(\d\.\d)/gi,
		),
	].map(([whole, terms, zero, version]) => ({
		text: whole,
		terms: zero === undefined ? terms.toUpperCase() : "0",
		version,
	}))
	return [...short, ...long, ...linked]
}

/**
 * A licence NASA's caption states that is not the recorded one: the volunteers who process
 * pictures often write theirs at the caption's very end, where a credit line that still stands
 * says nothing about it. Undefined when there is none. (Not for ESA's and science.nasa.gov's
 * pages: what else stands on a page speaks of other licences.)
 *
 * - Anything with NC or ND, whatever is recorded.
 * - Any other Creative Commons licence than the recorded one, by its terms and, where the caption
 *   gives one, its version.
 * - For a picture recorded as public domain: any of them, "©" and "all rights reserved".
 */
export const contradiction = (
	licence: PhotoEntry["licence"],
	nasaText: string,
): string | undefined => {
	const text = plainText(nasaText)
	const refused =
		/\bBY[- ]?N[CD]\b(?:-\w+)?|\bnon-?commercial\b|\bno ?derivatives?\b/i.exec(
			text,
		)
	if (refused !== null) return refused[0]
	const recorded = /^CC ?(0|BY(?:-SA)?)(?: (\d\.\d))?/.exec(licence)
	const other = statedLicences(nasaText).find(
		(stated) =>
			stated.terms !== recorded?.[1] ||
			(stated.version !== undefined &&
				recorded[2] !== undefined &&
				stated.version !== recorded[2]),
	)
	if (other !== undefined) return other.text
	if (recorded !== null) return undefined
	return /creative commons|©|\ball rights reserved\b/i.exec(text)?.[0]
}

/** Where to read a photograph's credit and licence: NASA's record of it, else its own page. */
export const licenceUrlOf = (
	source: Pick<PhotoEntry["source"], "library" | "id" | "page">,
): string =>
	source.library === "nasa-images"
		? `https://images-api.nasa.gov/search?nasa_id=${encodeURIComponent(source.id)}`
		: source.page

/**
 * The credit fields and the caption of a picture in an answer of NASA's image API; undefined when
 * the picture is not in it (any more).
 */
export const nasaCreditText = (
	answer: unknown,
	nasaId: string,
): string | undefined => {
	const items = (answer as { collection?: { items?: unknown[] } } | null)
		?.collection?.items
	for (const item of items ?? []) {
		const data = (item as { data?: Record<string, unknown>[] }).data?.[0]
		if (data?.nasa_id !== nasaId) continue
		return [
			data.secondary_creator,
			data.photographer,
			// an old picture without a credit line: the centre it belongs to ("JSC") is what there is
			data.center,
			data.description,
			data.description_508,
			data.title,
		]
			.filter((part) => typeof part === "string")
			.join("\n")
	}
	return undefined
}

/** The entries an argument names: a photograph's id, a subject's id or a picture's library id. */
export const selectPhotos = (
	photos: readonly PhotoEntry[],
	names: readonly string[],
): { chosen: readonly PhotoEntry[]; unknown: string[] } => {
	if (names.length === 0) return { chosen: photos, unknown: [] }
	const named = (photo: PhotoEntry, name: string) =>
		photo.id === name || photo.subject === name || photo.source.id === name
	return {
		chosen: photos.filter((photo) => names.some((name) => named(photo, name))),
		unknown: names.filter(
			(name) => !photos.some((photo) => named(photo, name)),
		),
	}
}

/** Every URL of a picture's sizes, once: a small picture uses one file for two of them. */
export const sizeUrls = (photo: PhotoEntry): string[] => [
	...new Set(PHOTO_SIZES.map((size) => photo.source.sizes[size].url)),
]

/** Runs `work` over `items`, at most `limit` at a time; the results keep the items' order. */
export const mapLimited = async <T, R>(
	items: readonly T[],
	limit: number,
	work: (item: T) => Promise<R>,
): Promise<R[]> => {
	const results = new Array<R>(items.length)
	let next = 0
	const lane = async () => {
		while (next < items.length) {
			const i = next++
			results[i] = await work(items[i])
		}
	}
	await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane))
	return results
}
