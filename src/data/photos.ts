/**
 * The photographs (#77, docs/ARCHITECTURE.md, "Photographs"), looked up by world, craft and place.
 *
 * The catalogue, src/data/photos.json (written by `pnpm build:data` from data/photos.json and
 * validated there, so it is cast here), is **not** part of whatever imports this module: it is a
 * chunk of its own, fetched by `loadPhotoCatalogue()` once a world is selected or approached.
 * Until then every lookup finds nothing. A component does not call the loader: it asks
 * `usePhotosReady()` (`@/i18n/photos`), which loads the words too and says when both are there.
 *
 * The picture itself is `@/primitives/photo`. Nothing here requests one.
 *
 * A subject is a world's id, or for one of the ten craft `craftSubject(craftId)`: the asteroid
 * and the spacecraft Juno share an id.
 */
import { craftOfSubject } from "./photoSubjects"
import type {
	NoPhotoReason,
	Photo,
	PhotoPlace,
	PhotosFile,
} from "./photosSchema"

export { craftOfSubject, craftSubject } from "./photoSubjects"
export type {
	NoPhotoReason,
	Photo,
	PhotoDatePrecision,
	PhotoLicence,
	PhotoMark,
	PhotoPlace,
	PhotoSize,
} from "./photosSchema"

/** A place with the photographs of it and from it, in the catalogue's order. */
export interface PlaceWithPhotos extends PhotoPlace {
	photos: readonly Photo[]
}

export interface PhotoLookup {
	/** Every photograph, in the catalogue's order (a subject's in the order they are shown). */
	photos: readonly Photo[]
	photoById: ReadonlyMap<string, Photo>
	/** The pictures of a world or craft; the first is its portrait. */
	photosOf: (subjectId: string) => readonly Photo[]
	/** The pictures taken standing on a world or at it (or by a craft, of no world of the app's). */
	photosFrom: (subjectId: string) => readonly Photo[]
	/** Everything one of the app's ten craft took, of any world: by its id or its subject id. */
	photosTakenBy: (craftId: string) => readonly Photo[]
	/** The picture that stands for a world or craft (the card's thumbnail): the first one of it. */
	portraitOf: (subjectId: string) => Photo | undefined
	/** A world's places, the most worth showing first. */
	placesOf: (bodyId: string) => readonly PlaceWithPhotos[]
	/** Why there is no picture of it; undefined when there is one, or nobody has looked yet. */
	noPhotoReason: (subjectId: string) => NoPhotoReason | undefined
}

const NOTHING: readonly never[] = []

const groupBy = <T>(
	items: readonly T[],
	key: (item: T) => string | undefined,
): ReadonlyMap<string, readonly T[]> => {
	const groups = new Map<string, T[]>()
	for (const item of items) {
		const id = key(item)
		if (id === undefined) continue
		const group = groups.get(id)
		if (group === undefined) groups.set(id, [item])
		else group.push(item)
	}
	return groups
}

/** The lookups over one catalogue. Every list is the same array on every call. */
export const photoLookup = (file: PhotosFile): PhotoLookup => {
	const bySubject = (view: Photo["view"]) =>
		groupBy(
			file.photos.filter((photo) => photo.view === view),
			(photo) => photo.subject,
		)
	const of = bySubject("of")
	const from = bySubject("from")
	const taken = groupBy(file.photos, (photo) => photo.taken.by)
	const atPlace = groupBy(file.photos, (photo) => photo.place)
	const places = groupBy<PlaceWithPhotos>(
		[...file.places]
			.sort((a, b) => a.priority - b.priority)
			.map((place) => ({ ...place, photos: atPlace.get(place.id) ?? NOTHING })),
		(place) => place.subject,
	)
	const none = new Map(file.none.map((entry) => [entry.subject, entry.reason]))
	return {
		photos: file.photos,
		photoById: new Map(file.photos.map((photo) => [photo.id, photo])),
		photosOf: (subjectId) => of.get(subjectId) ?? NOTHING,
		photosFrom: (subjectId) => from.get(subjectId) ?? NOTHING,
		photosTakenBy: (craftId) => taken.get(craftOfSubject(craftId)) ?? NOTHING,
		portraitOf: (subjectId) => of.get(subjectId)?.[0],
		placesOf: (bodyId) => places.get(bodyId) ?? NOTHING,
		noPhotoReason: (subjectId) => none.get(subjectId),
	}
}

const NO_FILE: PhotosFile = { asOf: "", photos: [], places: [], none: [] }

let current = photoLookup(NO_FILE)
let loaded = false
let loading: Promise<void> | null = null

/** Whether the catalogue is here: before, every lookup finds nothing. */
export const photoCatalogueLoaded = (): boolean => loaded

/** Every photograph, in the catalogue's order (empty until it is loaded; read it, do not keep it). */
export let photos: PhotoLookup["photos"] = current.photos
/** The photographs by id (empty until the catalogue is loaded; read it, do not keep it). */
export let photoById: PhotoLookup["photoById"] = current.photoById
/** The day the catalogue was last gone through ("" until it is loaded). */
export let photosAsOf = ""

/** Fetches the catalogue, once. After a failure (the network) the next call tries again. */
// eslint-disable-next-line @typescript-eslint/promise-function-async -- callers share the one promise (photos.test.ts)
export function loadPhotoCatalogue(): Promise<void> {
	loading ??= import("./photos.json").then(
		(module) => {
			const file = module.default as PhotosFile
			current = photoLookup(file)
			photos = current.photos
			photoById = current.photoById
			photosAsOf = file.asOf
			loaded = true
		},
		(error: unknown) => {
			loading = null
			throw error
		},
	)
	return loading
}

/** The pictures of a world or craft; the first is its portrait. */
export const photosOf: PhotoLookup["photosOf"] = (subjectId) =>
	current.photosOf(subjectId)
/** The pictures taken standing on a world or at it. */
export const photosFrom: PhotoLookup["photosFrom"] = (subjectId) =>
	current.photosFrom(subjectId)
/** Everything one of the ten craft took, by its id or its subject id. */
export const photosTakenBy: PhotoLookup["photosTakenBy"] = (craftId) =>
	current.photosTakenBy(craftId)
/** The picture that stands for a world or craft: the card's thumbnail. */
export const portraitOf: PhotoLookup["portraitOf"] = (subjectId) =>
	current.portraitOf(subjectId)
/** A world's places, the most worth showing first, each with its photographs. */
export const placesOf: PhotoLookup["placesOf"] = (bodyId) =>
	current.placesOf(bodyId)
/** Why there is no picture of a world or craft; undefined while the catalogue is not loaded. */
export const noPhotoReason: PhotoLookup["noPhotoReason"] = (subjectId) =>
	current.noPhotoReason(subjectId)
