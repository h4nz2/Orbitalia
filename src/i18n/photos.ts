/**
 * The words of the photographs (#77, docs/ARCHITECTURE.md, "Photographs"), per locale and reading
 * level: `src/locales/<locale>/photos.json`, keyed by the ids of src/data/photos.json.
 *
 * ```
 * photos.<photoId>  { title, caption, alt, marks?: { <markKey>: name } }
 * places.<placeId>  the place's name: "Gale Crater"
 * makers.<makerId>  who took it, when it is not one of the app's ten craft: "Curiosity rover"
 * ```
 *
 * A photograph's texts are one value for all reading levels or one per level, as in body content
 * (./bodies.ts), plain text, not ICU. Lookup walks the locale chain; within a locale the reading
 * level wins. A `dot` (the world is a point of light) may have no words of its own: the shared
 * messages `photos.dot.*` of ui.json make them from its name, the instrument and the year.
 * `photos.test.ts` is the contract.
 *
 * The words are **not** part of whatever imports this module: each locale's file is a chunk of its
 * own, fetched with the catalogue when `usePhotosReady()` (or `loadPhotos`) first asks, and only
 * for the reader's language and English, the fallback.
 *
 * Kept out of the `@/i18n` barrel, like the body texts it reads names from.
 */
import { useEffect, useSyncExternalStore } from "react"
import { z } from "zod"

import { bodyById } from "@/data"
import {
	craftOfSubject,
	loadPhotoCatalogue,
	photoCatalogueLoaded,
} from "@/data/photos"
import type { Photo, PhotoDatePrecision } from "@/data/photosSchema"
import { spacecraftById } from "@/data/spacecraft"

import { bodyName, leveled, pickLevel } from "./bodies"
import type { Locale } from "./catalog"
import { useI18n } from "./context"
import type { I18n } from "./core"
import { spacecraftName } from "./spacecraft"

const text = z.string().trim().min(1)

/** One photograph's entry in a locale's photos.json. */
export const PhotoContent = z
	.object({
		/** A few words, no full stop. */
		title: leveled(text),
		/** One or two sentences: what is seen and why it is worth a look. */
		caption: leveled(text),
		/** What the picture shows, for someone who cannot see it. */
		alt: leveled(text),
		/** The names of the marks that do not point at a world or craft. */
		marks: z.record(z.string(), leveled(text)).optional(),
	})
	.strict()

export const PhotoContentFile = z
	.object({
		photos: z.record(z.string(), PhotoContent),
		places: z.record(z.string(), text),
		makers: z.record(z.string(), text),
	})
	.strict()

export type PhotoContent = z.infer<typeof PhotoContent>
export type PhotoContentFile = z.infer<typeof PhotoContentFile>

/** One chunk per locale, fetched when a reader of that language first needs it. */
const loaders = import.meta.glob<PhotoContentFile>("../locales/*/photos.json", {
	import: "default",
})
const loaderOf = (locale: Locale) =>
	loaders[`../locales/${locale}/photos.json`] as
		(() => Promise<PhotoContentFile>) | undefined

const words = new Map<Locale, PhotoContentFile>()
/** The photographs' words of the locales loaded so far (cast; the resource tests validate them). */
export const photoContent: ReadonlyMap<Locale, PhotoContentFile> = words

const fetching = new Map<Locale, Promise<void>>()
const fetchWords = (locale: Locale): Promise<void> => {
	const load = loaderOf(locale)
	if (load === undefined) return Promise.resolve()
	let fetched = fetching.get(locale)
	if (fetched === undefined) {
		fetched = load().then(
			(file) => {
				words.set(locale, file)
			},
			(error: unknown) => {
				// the network: the next call tries again
				fetching.delete(locale)
				throw error
			},
		)
		fetching.set(locale, fetched)
	}
	return fetched
}

const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
	listeners.add(listener)
	return () => {
		listeners.delete(listener)
	}
}

type Chain = readonly Locale[]

/** Whether the catalogue and the words of every locale in `chain` are here. */
export const photosReady = (chain: Chain): boolean =>
	photoCatalogueLoaded() &&
	chain.every((locale) => loaderOf(locale) === undefined || words.has(locale))

/**
 * Fetches the catalogue and the words of `chain` (`i18n.chain`: the reader's locale and English),
 * each once. Components use `usePhotosReady`; this is for code outside React, and the tests.
 */
export async function loadPhotos(chain: Chain): Promise<void> {
	await Promise.all([loadPhotoCatalogue(), ...chain.map(fetchWords)])
	for (const listener of [...listeners]) listener()
}

/**
 * The one way a component gets the photographs: starts loading the catalogue and the words of the
 * reader's language, and says when both are here, so that the lookups of `@/data/photos` and the
 * texts of this module have something to say. While it is false, show nothing of them.
 *
 * Mount the component that calls it, or pass `wanted`, once a world is selected or approached:
 * the overview loads none of it. A switch of the language makes it false until the new words are
 * here. When the network fails it stays false, and the next component that asks tries again.
 */
export function usePhotosReady(wanted = true): boolean {
	const { chain } = useI18n()
	const ready = useSyncExternalStore(subscribe, () => photosReady(chain))
	useEffect(() => {
		if (wanted && !ready) {
			loadPhotos(chain).catch(() => {
				// the network: the next component that asks tries again
			})
		}
	}, [wanted, ready, chain])
	return ready
}

function lookup<T>(
	{ chain }: Pick<I18n, "chain">,
	read: (file: PhotoContentFile) => T | undefined,
): T | undefined {
	for (const locale of chain) {
		const file = photoContent.get(locale)
		const value = file === undefined ? undefined : read(file)
		if (value !== undefined) return value
	}
	return undefined
}

/** The name of a photograph's subject or of what a mark points at: a world, or one of the craft. */
export const photoSubjectName = (
	subjectId: string,
	{ chain }: Pick<I18n, "chain">,
): string =>
	bodyById.has(subjectId)
		? bodyName(subjectId, chain)
		: spacecraftName(craftOfSubject(subjectId), chain)

/** A place's name ("Gale Crater"). */
export const photoPlaceName = (
	placeId: string,
	i18n: Pick<I18n, "chain">,
): string => lookup(i18n, (file) => file.places[placeId]) ?? placeId

/** Who or what took a picture (`taken.by`). */
export interface PhotoMaker {
	name: string
	/** its id when it is one of the app's ten craft, so a view can link to it */
	craftId?: string
}

export const photoMaker = (
	by: string,
	i18n: Pick<I18n, "chain">,
): PhotoMaker =>
	spacecraftById.has(by)
		? { name: spacecraftName(by, i18n.chain), craftId: by }
		: { name: lookup(i18n, (file) => file.makers[by]) ?? by }

/** A ring on the picture with its name; `x` and `y` in % of the picture. */
export interface NamedMark {
	key: string
	name: string
	x: number
	y: number
}

export interface PhotoText {
	title: string
	caption: string
	alt: string
	marks: readonly NamedMark[]
}

/** The year for the dots' messages: as text, or the formatter would write "2,003"; "none" without a date. */
const yearOf = (photo: Photo): string => photo.taken.date?.slice(0, 4) ?? "none"

/** Everything written about a photograph, in the active language and reading level. */
export function photoText(
	photo: Photo,
	i18n: Pick<I18n, "chain" | "readingLevel" | "t">,
): PhotoText {
	const field = (key: "title" | "caption" | "alt"): string => {
		const written = lookup(i18n, (file) =>
			pickLevel<string>(file.photos[photo.id]?.[key], i18n.readingLevel),
		)
		if (written !== undefined) return written
		if (photo.kind !== "dot") return key === "title" ? photo.id : ""
		return i18n.t(`photos.dot.${key}`, {
			name: photoSubjectName(photo.subject, i18n),
			instrument: photoMaker(photo.taken.by, i18n).name,
			year: yearOf(photo),
		})
	}
	const markName = (key: string, body: string | undefined): string =>
		lookup(i18n, (file) =>
			pickLevel<string>(file.photos[photo.id]?.marks?.[key], i18n.readingLevel),
		) ?? (body === undefined ? key : photoSubjectName(body, i18n))
	return {
		title: field("title"),
		caption: field("caption"),
		alt: field("alt"),
		marks: (photo.marks ?? []).map(({ key, body, x, y }) => ({
			key,
			name: markName(key, body),
			x,
			y,
		})),
	}
}

/** The line under a picture, "who · where · when", as parts: a view joins and links them. */
export interface PhotoOrigin {
	who: PhotoMaker
	/** absent for a picture of no particular place */
	where?: { placeId: string; name: string }
	/**
	 * absent when the agency gives no date; `dateTime` is for `<time dateTime>`: "2015-04-15",
	 * "2015-04" or "2015"
	 */
	when?: { text: string; dateTime: string; precision: PhotoDatePrecision }
}

/**
 * Who took a photograph, where and when. The date is written as precisely as the agency gives it,
 * and stays at the simple level too: it is a date, not a quantity (#51).
 */
export const photoOrigin = (
	photo: Photo,
	i18n: Pick<I18n, "chain" | "dateUTC">,
): PhotoOrigin => {
	const { by, date, precision } = photo.taken
	return {
		who: photoMaker(by, i18n),
		...(photo.place === undefined
			? {}
			: {
					where: {
						placeId: photo.place,
						name: photoPlaceName(photo.place, i18n),
					},
				}),
		...(date === undefined || precision === undefined
			? {}
			: {
					when: {
						text: i18n.dateUTC(new Date(date), precision),
						dateTime: date,
						precision,
					},
				}),
	}
}

/** `photoText` for the active language and reading level (asks for the words itself). */
export function usePhotoText(photo: Photo): PhotoText {
	const i18n = useI18n()
	usePhotosReady()
	return photoText(photo, i18n)
}

/** `photoOrigin` for the active language (asks for the words itself). */
export function usePhotoOrigin(photo: Photo): PhotoOrigin {
	const i18n = useI18n()
	usePhotosReady()
	return photoOrigin(photo, i18n)
}
