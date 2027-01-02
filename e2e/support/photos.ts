/**
 * The agencies' image servers, answered from here (#77, docs/ARCHITECTURE.md, "Photographs"), so
 * that no test depends on NASA or ESA being up, and none asks them for anything. The pictures are
 * placeholders made on the spot, never an agency's: one plain colour each, in the shape the
 * catalogue records. An address the catalogue does not have gets a 404, as it would in the world.
 *
 * Every test gets this through `./test`, whatever page or browser context it opens.
 */
import { readFileSync } from "node:fs"
import path from "node:path"

import type { BrowserContext, Page, Route } from "@playwright/test"
import sharp from "sharp"

import {
	PHOTO_HOSTS,
	PHOTO_SIZES,
	type PhotosFile,
} from "../../src/data/photosSchema"

/** The app's catalogue, for the specs to pick their pictures from. */
export const photoCatalogue = JSON.parse(
	readFileSync(path.join("src", "data", "photos.json"), "utf8"),
) as PhotosFile

/** Long enough to look at, small enough to make hundreds of in no time. */
const LONGEST_SIDE_PX = 480

const pixelsByUrl = new Map(
	photoCatalogue.photos.flatMap((photo) =>
		PHOTO_SIZES.map((size) => {
			const { url, width, height } = photo.source.sizes[size]
			return [new URL(url).href, { width, height }] as const
		}),
	),
)

/** One colour per address, so that two pictures are never mistaken for one. */
const colourOf = (url: string) => {
	let hash = 7
	for (const char of url) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
	return {
		r: 80 + (hash % 120),
		g: 80 + ((hash >>> 8) % 120),
		b: 80 + ((hash >>> 16) % 120),
	}
}

const made = new Map<string, Promise<Buffer>>()

const placeholder = (
	url: string,
	{ width, height }: { width: number; height: number },
): Promise<Buffer> => {
	const known = made.get(url)
	if (known !== undefined) return known
	const scale = Math.min(1, LONGEST_SIDE_PX / Math.max(width, height))
	const picture = sharp({
		create: {
			width: Math.max(1, Math.round(width * scale)),
			height: Math.max(1, Math.round(height * scale)),
			channels: 3,
			background: colourOf(url),
		},
	})
		.jpeg()
		.toBuffer()
	made.set(url, picture)
	return picture
}

const onImageHost = (url: URL): boolean => PHOTO_HOSTS.includes(url.hostname)

/** Answers the image servers for every page of `context`. */
export const answerPhotoHosts = (context: BrowserContext): Promise<unknown> =>
	context.route(onImageHost, async (route: Route) => {
		const url = route.request().url()
		const pixels = pixelsByUrl.get(url)
		if (pixels === undefined) {
			await route.fulfill({ status: 404, body: "not in the catalogue" })
			return
		}
		await route.fulfill({
			contentType: "image/jpeg",
			body: await placeholder(url, pixels),
		})
	})

/**
 * From now on the image servers cannot be reached, as behind a school's filter. Call it before
 * the page asks for a picture.
 */
export const blockPhotoHosts = (on: Page | BrowserContext): Promise<unknown> =>
	on.route(onImageHost, (route: Route) => route.abort("blockedbyclient"))

/** The addresses the page asks the image servers for, in order, from now on (a live list). */
export const watchPhotoRequests = (page: Page): string[] => {
	const asked: string[] = []
	page.on("request", (request) => {
		const url = new URL(request.url())
		if (onImageHost(url)) asked.push(url.href)
	})
	return asked
}

/** The addresses the page asks of any server but the app's own, from now on (a live list). */
export const watchForeignRequests = (page: Page, baseURL: string): string[] => {
	const own = new URL(baseURL).origin
	const asked: string[] = []
	page.on("request", (request) => {
		const url = new URL(request.url())
		if (/^https?:$/.test(url.protocol) && url.origin !== own)
			asked.push(url.href)
	})
	return asked
}
