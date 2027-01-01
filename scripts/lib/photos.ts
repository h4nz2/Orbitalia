/**
 * The photographs (#77, docs/ARCHITECTURE.md, "Photographs"): checks data/photos.json and turns
 * it into what the app reads (src/data/photos.json, credit and licence included: the help page
 * lists the photographs from there, not from src/data/credits.json, which the scene loads). Pure:
 * the caller does the I/O, nothing here asks the network (`pnpm check:photos` does,
 * scripts/check-photos.ts).
 */
import { craftSubject } from "../../src/data/photoSubjects"
import {
	PHOTO_SIZES,
	PhotosSourceFile,
	type PhotosFile,
} from "../../src/data/photosSchema"

/** The ids a photograph may be of: src/data/bodies.json and data/spacecraft.json, in their order. */
export interface PhotoSubjects {
	bodyIds: readonly string[]
	craftIds: readonly string[]
}

/** Worlds without solid ground: a marker would have nothing to stand on. */
const NO_GROUND: readonly string[] = [
	"sun",
	"jupiter",
	"saturn",
	"uranus",
	"neptune",
]

/** data/photos.json, validated field by field; stops with every problem listed. */
export const parsePhotos = (raw: unknown): PhotosSourceFile => {
	const parsed = PhotosSourceFile.safeParse(raw)
	if (!parsed.success) {
		const named = (path: readonly PropertyKey[]): string => {
			const [list, index] = path
			const entry = (raw as Record<string, unknown[]> | null)?.[String(list)]
			const item = entry?.[Number(index)] as
				{ id?: string; subject?: string } | undefined
			const name = item?.id ?? item?.subject
			return name === undefined
				? path.map(String).join(".")
				: `${String(list)} "${name}" ${path.slice(2).map(String).join(".")}`
		}
		throw new Error(
			`invalid data/photos.json:\n${parsed.error.issues
				.map((issue) => `  ${named(issue.path)}: ${issue.message}`)
				.join("\n")}`,
		)
	}
	return parsed.data
}

const repeated = (ids: readonly string[]): string[] => [
	...new Set(ids.filter((id, i) => ids.indexOf(id) !== i)),
]

/**
 * What a single field cannot show: unknown or repeated ids, places nobody uses, and the guard of
 * the catalogue: every body and every craft has a photograph of it, or a `none` with the reason,
 * or is still `pending`, and only one of the three.
 */
export const photoProblems = (
	file: PhotosSourceFile,
	{ bodyIds, craftIds }: PhotoSubjects,
): string[] => {
	const problems: string[] = []
	const bodies = new Set(bodyIds)
	const subjects = new Set([...bodyIds, ...craftIds.map(craftSubject)])
	const places = new Map(file.places.map((place) => [place.id, place]))

	for (const id of repeated(file.photos.map((photo) => photo.id)))
		problems.push(`photo "${id}": the id is used twice`)
	for (const id of repeated(file.places.map((place) => place.id)))
		problems.push(`place "${id}": the id is used twice`)

	for (const photo of file.photos) {
		const where = `photo "${photo.id}"`
		if (!subjects.has(photo.subject))
			problems.push(`${where}: unknown subject "${photo.subject}"`)
		if (photo.place !== undefined) {
			const place = places.get(photo.place)
			if (place === undefined)
				problems.push(`${where}: unknown place "${photo.place}"`)
			else if (place.subject !== photo.subject)
				problems.push(
					`${where}: its place "${place.id}" is on ${place.subject}`,
				)
		}
		for (const mark of photo.marks ?? []) {
			if (mark.body !== undefined && !subjects.has(mark.body))
				problems.push(`${where}: a mark points at unknown "${mark.body}"`)
		}
		// "larger" must never show a smaller picture
		for (const [i, size] of PHOTO_SIZES.slice(1).entries()) {
			const before = PHOTO_SIZES[i]
			const { sizes } = photo.source
			if (sizes[size].width < sizes[before].width)
				problems.push(
					`${where}: ${size} (${sizes[size].width} px) is narrower than ${before} (${sizes[before].width} px)`,
				)
		}
	}

	const used = new Set(file.photos.map((photo) => photo.place))
	for (const place of file.places) {
		const where = `place "${place.id}"`
		if (!bodies.has(place.subject))
			problems.push(`${where}: unknown world "${place.subject}"`)
		if (NO_GROUND.includes(place.subject))
			problems.push(`${where}: ${place.subject} has no solid ground`)
		if (!used.has(place.id)) problems.push(`${where}: no photograph uses it`)
	}

	const pictured = new Set(
		file.photos
			.filter((photo) => photo.view === "of")
			.map((photo) => photo.subject),
	)
	const none = file.none.map((entry) => entry.subject)
	const pending = new Set(file.pending)
	for (const id of repeated(none))
		problems.push(`none "${id}": the subject is listed twice`)
	for (const id of repeated(file.pending))
		problems.push(`pending "${id}": listed twice`)
	for (const id of none) {
		if (!subjects.has(id)) problems.push(`none "${id}": unknown subject`)
		if (pictured.has(id))
			problems.push(`none "${id}": there is a photograph of it`)
	}
	for (const id of pending) {
		if (!subjects.has(id)) problems.push(`pending "${id}": unknown subject`)
		else if (pictured.has(id) || none.includes(id))
			problems.push(`pending "${id}": it is covered, remove it from pending`)
	}
	for (const id of subjects) {
		if (!pictured.has(id) && !none.includes(id) && !pending.has(id))
			problems.push(
				`"${id}" has no photograph of it and no reason why (add one to photos or none)`,
			)
	}
	return problems
}

/** What the app reads: the record without its maintainers' fields and the pending list. */
export const appPhotos = (file: PhotosSourceFile): PhotosFile => ({
	asOf: file.asOf,
	photos: file.photos.map((photo) => {
		const shown = { ...photo } as Partial<typeof photo>
		delete shown.licenceLine
		delete shown.note
		return shown as PhotosFile["photos"][number]
	}),
	places: file.places.map(({ id, subject, lat, lonEast, priority }) => ({
		id,
		subject,
		lat,
		lonEast,
		priority,
	})),
	none: file.none.map(({ subject, reason }) => ({ subject, reason })),
})

/** data/photos.json checked in full, as the app's file; throws on any problem. */
export const buildPhotos = (
	raw: unknown,
	subjects: PhotoSubjects,
): PhotosFile => {
	const file = parsePhotos(raw)
	const problems = photoProblems(file, subjects)
	if (problems.length > 0) {
		throw new Error(
			`data/photos.json:\n${problems.map((problem) => `  ${problem}`).join("\n")}`,
		)
	}
	return appPhotos(file)
}
