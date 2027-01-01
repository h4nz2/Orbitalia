/**
 * Zod schema of data/photos.json (#77, docs/ARCHITECTURE.md, "Photographs"): every real
 * photograph the app shows, with its credit and licence, and of which world or spacecraft there
 * is none and why. The pictures themselves are loaded from NASA's and ESA's servers at runtime
 * and never stored in the repository; the record holds their addresses and pixel sizes.
 *
 * The words (title, caption, alt text, the names of places and makers) are in
 * `src/locales/<locale>/photos.json` (`@/i18n/photos`). `pnpm build:data` checks the record
 * (scripts/lib/photos.ts) and writes src/data/photos.json, what the app reads (`@/data/photos`).
 */
import { z } from "zod"

/**
 * The licences a photograph may have, spelled exactly so. Anything with NC or ND is refused, and
 * so is ESA's "standard licence" (non-commercial use only).
 */
export const PHOTO_LICENCES = [
	"Public domain",
	"CC0",
	"CC BY 3.0",
	"CC BY 4.0",
	"CC BY-SA 3.0 IGO",
	"CC BY-SA 4.0",
] as const
export type PhotoLicence = (typeof PHOTO_LICENCES)[number]

/** The licences that ask for changed copies to be shared alike: such a picture is shown whole. */
export const SHARE_ALIKE_LICENCES: readonly PhotoLicence[] = [
	"CC BY-SA 3.0 IGO",
	"CC BY-SA 4.0",
]

/**
 * Where a photograph may come from: each library's image servers and the host of its pages.
 * `nasa-science` is for a captioned picture on science.nasa.gov that NASA's Image and Video
 * Library lacks. ESA's pages are on www.esa.int, but the pictures they name there redirect to
 * media.esa.int, so that is the address to record.
 */
export const PHOTO_LIBRARIES = {
	"nasa-images": {
		images: ["images-assets.nasa.gov"],
		pages: "images.nasa.gov",
	},
	"nasa-science": {
		images: ["assets.science.nasa.gov", "science.nasa.gov"],
		pages: "science.nasa.gov",
	},
	"esa-hubble": { images: ["cdn.esahubble.org"], pages: "esahubble.org" },
	"esa-webb": { images: ["cdn.esawebb.org"], pages: "esawebb.org" },
	esa: { images: ["media.esa.int"], pages: "www.esa.int" },
} as const satisfies Record<
	string,
	{ images: readonly string[]; pages: string }
>
export type PhotoLibrary = keyof typeof PHOTO_LIBRARIES

/** Every server a photograph may be requested from: nothing else is ever asked. */
export const PHOTO_HOSTS: readonly string[] = Object.values(
	PHOTO_LIBRARIES,
).flatMap((library): readonly string[] => library.images)

/**
 * A thumbnail is at most 100 kB: a card shows one without being asked. Not less, because the
 * smallest rendition in NASA's library is 640 px wide: of the 724 pictures looked up for the
 * catalogue, 32 % have none of at most 50 kB, and only 4 % none of at most 100 kB.
 */
export const THUMB_MAX_BYTES = 100_000
/** The largest size is at most 8 MB: more keeps a school's line busy for a picture on a screen. */
export const FULL_MAX_BYTES = 8_000_000

const text = z.string().trim().min(1)
/** Ids in kebab-case: "mars-blue-sunset", "gale-crater", "viking1-orbiter". */
const kebab = z
	.string()
	.regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "expected an id in kebab-case")
/** A body id of src/data/bodies.json, or a craft's subject id (./photoSubjects.ts, `craftSubject`). */
const subjectId = text
const percent = z.number().min(0).max(100)
const https = z.url({ protocol: /^https$/ })

const urlOf = (url: string): URL | null => {
	try {
		return new URL(url)
	} catch {
		return null
	}
}
const hostOf = (url: string): string => urlOf(url)?.hostname ?? ""

/** One rendition at the agency's server, as measured (never guessed). */
const PhotoFile = z
	.object({
		// the path names the file; science.nasa.gov's addresses go on with "?w=1024"
		url: https.refine(
			(url) => /\.(jpe?g|png|webp|gif)$/i.test(urlOf(url)?.pathname ?? ""),
			{ message: "a browser must be able to show it (JPEG, PNG, WebP or GIF)" },
		),
		width: z.number().int().positive(),
		height: z.number().int().positive(),
		bytes: z.number().int().positive(),
	})
	.strict()

/**
 * The sizes in use: `thumb` for a card (`THUMB_MAX_BYTES`), `view` about 1,000 px wide (else the
 * largest there is), `full` the largest a browser shows.
 */
const PhotoSizes = z
	.object({ thumb: PhotoFile, view: PhotoFile, full: PhotoFile })
	.strict()
	.refine((sizes) => sizes.thumb.bytes <= THUMB_MAX_BYTES, {
		message: `a thumbnail is at most ${THUMB_MAX_BYTES} bytes`,
		path: ["thumb", "bytes"],
	})
	.refine((sizes) => sizes.full.bytes <= FULL_MAX_BYTES, {
		message: `the largest size is at most ${FULL_MAX_BYTES} bytes`,
		path: ["full", "bytes"],
	})
export const PHOTO_SIZES = ["thumb", "view", "full"] as const
export type PhotoSize = (typeof PHOTO_SIZES)[number]

const PhotoSource = z
	.object({
		library: z.enum(
			Object.keys(PHOTO_LIBRARIES) as [PhotoLibrary, ...PhotoLibrary[]],
		),
		/** the library's own id for the picture: "PIA19400", "heic1609a" */
		id: text,
		/** the picture's own page, where its credit and licence are read */
		page: https,
		sizes: PhotoSizes,
	})
	.strict()
	.superRefine((source, ctx) => {
		const hosts = PHOTO_LIBRARIES[source.library]
		if (
			hostOf(source.page).replace(/^www\./, "") !==
			hosts.pages.replace(/^www\./, "")
		) {
			ctx.addIssue({
				code: "custom",
				path: ["page"],
				message: `a picture of "${source.library}" has its page on ${hosts.pages}`,
			})
		}
		const servers: readonly string[] = hosts.images
		for (const size of PHOTO_SIZES) {
			if (!servers.includes(hostOf(source.sizes[size].url))) {
				ctx.addIssue({
					code: "custom",
					path: ["sizes", size, "url"],
					message: `a picture of "${source.library}" is loaded from ${servers.join(" or ")} only`,
				})
			}
		}
	})

const DATE_PATTERNS = {
	day: /^\d{4}-\d{2}-\d{2}$/,
	month: /^\d{4}-\d{2}$/,
	year: /^\d{4}$/,
} as const
export type PhotoDatePrecision = keyof typeof DATE_PATTERNS

/**
 * By what it was taken, and when, as precisely as the agency says. An agency that gives no date
 * the picture was taken leaves both out: the day it was published never stands in for it.
 */
const PhotoTaken = z
	.object({
		/** one of the app's ten craft by its id, else a maker's id (`makers` in the locales) */
		by: text,
		/** "2015-04-15", "2015-04" or "2015" */
		date: text.optional(),
		precision: z.enum(["day", "month", "year"]).optional(),
	})
	.strict()
	.refine(
		({ date, precision }) => {
			if (date === undefined || precision === undefined)
				return date === precision
			if (!DATE_PATTERNS[precision].test(date)) return false
			const time = Date.parse(date)
			// 30 February parses to a day in March: the day it parses to must print as written
			return (
				Number.isFinite(time) && new Date(time).toISOString().startsWith(date)
			)
		},
		{
			message:
				"expected a real date as precise as it says (YYYY-MM-DD, YYYY-MM or YYYY), or neither date nor precision",
			path: ["date"],
		},
	)

/** A named ring on the picture: "Earth" around a dot in the Martian evening sky. */
const PhotoMark = z
	.object({
		/** names the ring in the locales' `marks`, unless `body` does */
		key: kebab,
		/** the world or craft it points at, which names it */
		body: subjectId.optional(),
		x: percent,
		y: percent,
	})
	.strict()

/** One photograph. */
export const PhotoEntry = z
	.object({
		id: kebab,
		subject: subjectId,
		/**
		 * `of`: a picture of the subject, from anywhere. `from`: the camera stood on it or was at
		 * it, and looks at its ground, its sky or away at other worlds. The first `of` of a subject
		 * is its portrait, the card's thumbnail.
		 */
		view: z.enum(["of", "from"]),
		/** `mosaic`: stitched from several frames. `dot`: the subject is a point of light. */
		kind: z.enum(["photo", "mosaic", "dot"]),
		source: PhotoSource,
		/** exactly as the agency writes it */
		credit: text,
		/** for the picture's corner */
		short: text.max(40),
		licence: z.enum(PHOTO_LICENCES),
		licenceUrl: https,
		/** the exact line on the picture's page the licence was read from (`pnpm check:photos`) */
		licenceLine: text,
		taken: PhotoTaken,
		/** the spot on solid ground it shows or was taken from: an id of `places` */
		place: kebab.optional(),
		/** `crop`: may fill a box, around `focus`. `whole`: all of it, always. */
		fit: z.enum(["crop", "whole"]),
		/** the point a crop keeps in view, in % of the picture (the centre when absent) */
		focus: z.object({ x: percent, y: percent }).strict().optional(),
		/** in % of the picture */
		marks: z.array(PhotoMark).min(1).optional(),
		/** for the maintainers: where the date, the instrument and the subject come from */
		note: text.optional(),
	})
	.strict()
	.superRefine((photo, ctx) => {
		const issue = (path: string, message: string) =>
			ctx.addIssue({ code: "custom", path: [path], message })
		if (SHARE_ALIKE_LICENCES.includes(photo.licence)) {
			if (photo.fit !== "whole")
				issue("fit", `a ${photo.licence} picture is shown whole`)
			if (photo.marks !== undefined)
				issue("marks", `nothing is drawn into a ${photo.licence} picture`)
		}
		if (photo.fit === "whole" && photo.focus !== undefined)
			issue("focus", "a picture shown whole has no focus")
		const keys = photo.marks?.map((mark) => mark.key) ?? []
		if (new Set(keys).size !== keys.length)
			issue("marks", "two marks share a key")
	})

/** A spot on solid ground that photographs show or were taken from (#79). */
export const PhotoPlaceEntry = z
	.object({
		id: kebab,
		subject: subjectId,
		/** planetocentric */
		lat: z.number().min(-90).max(90),
		/** 0 to 360, east positive */
		lonEast: z.number().min(0).lt(360),
		/** 1 is shown first */
		priority: z.number().int().positive(),
		/** where the coordinates are published */
		source: https,
	})
	.strict()

/**
 * Why a world or craft has no photograph of it. `never-photographed`: no camera ever resolved
 * it, and no free frame of NASA's or ESA's shows it even as a dot. `no-free-image`: a picture
 * exists, but none from NASA or ESA under an allowed licence.
 */
export const NO_PHOTO_REASONS = ["never-photographed", "no-free-image"] as const
export type NoPhotoReason = (typeof NO_PHOTO_REASONS)[number]

export const NoPhotoEntry = z
	.object({
		subject: subjectId,
		reason: z.enum(NO_PHOTO_REASONS),
		/** for the maintainers: what exists and whose it is */
		note: text,
	})
	.strict()

/** data/photos.json, the curated record. */
export const PhotosSourceFile = z
	.object({
		$comment: z.string().optional(),
		/** the day the record was last gone through: "2027-01-01" */
		asOf: z.iso.date(),
		photos: z.array(PhotoEntry),
		places: z.array(PhotoPlaceEntry),
		none: z.array(NoPhotoEntry),
		/**
		 * The bodies and craft nobody has looked for a photograph of yet. It only shrinks: an id
		 * that is covered must leave it (scripts/lib/photos.ts, `photoProblems`).
		 */
		pending: z.array(subjectId),
	})
	.strict()
export type PhotosSourceFile = z.infer<typeof PhotosSourceFile>
export type PhotoEntry = z.infer<typeof PhotoEntry>

/**
 * src/data/photos.json, what the app reads: the record without what only its maintainers need
 * (`licenceLine`, the notes, the places' sources, the pending list).
 */
export const PhotosFile = z
	.object({
		asOf: z.iso.date(),
		photos: z.array(
			z
				.object({ ...PhotoEntry.shape })
				.omit({ licenceLine: true, note: true })
				.strict(),
		),
		places: z.array(PhotoPlaceEntry.omit({ source: true })),
		none: z.array(NoPhotoEntry.omit({ note: true })),
	})
	.strict()
export type PhotosFile = z.infer<typeof PhotosFile>
export type Photo = PhotosFile["photos"][number]
export type PhotoPlace = PhotosFile["places"][number]
export type PhotoMark = z.infer<typeof PhotoMark>
