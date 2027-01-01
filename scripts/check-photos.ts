/**
 * pnpm check:photos [id or world ...]: asks NASA's and ESA's servers whether every photograph of
 * data/photos.json is still as recorded (#77, docs/ARCHITECTURE.md, "Photographs"):
 *
 * - each size still answers, as an image, with the recorded pixel size and about the recorded file
 *   size (scripts/lib/photoCheck.ts, `BYTES_TOLERANCE`);
 * - the line its licence was read from still stands in NASA's record of it, or on its ESA page,
 *   and NASA's caption states no other licence.
 *
 * Run it by hand now and then, and after adding photographs. It reports every entry, changes
 * nothing and exits 1 when something is off: then look at the picture's page, and correct the
 * entry or take the picture out. It reads the head of each picture, not the whole of it.
 */
import { readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import sharp from "sharp"

import { PHOTO_SIZES, type PhotoEntry } from "../src/data/photosSchema"

import { parsePhotos } from "./lib/photos"
import {
	contradiction,
	licenceStands,
	licenceUrlOf,
	mapLimited,
	nasaCreditText,
	selectPhotos,
	sizeProblems,
	sizeUrls,
	type ImageAnswer,
} from "./lib/photoCheck"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")

/** Names the tool, not its user. */
const USER_AGENT = "photo-check/1.0"
/** Photographs checked at the same time; each asks for one thing at a time. */
const AT_ONCE = 4
const TIMEOUT_MS = 30_000
const TRIES = 3
/** Enough for the size of nearly every picture; the rest is read whole. */
const HEAD_BYTES = 256 * 1024

const out = (line: string): void => {
	process.stdout.write(`${line}\n`)
}

const pause = (ms: number) =>
	new Promise((done) => {
		setTimeout(done, ms)
	})

/** An answer, after another try or two when the server is busy or the line drops. */
const ask = async (
	url: string,
	headers: Record<string, string> = {},
): Promise<{ response: Response; body: Buffer }> => {
	for (let attempt = 1; ; attempt++) {
		try {
			const response = await fetch(url, {
				headers: { "User-Agent": USER_AGENT, ...headers },
				signal: AbortSignal.timeout(TIMEOUT_MS),
			})
			const body = Buffer.from(await response.arrayBuffer())
			const busy = response.status === 429 || response.status >= 500
			if (!busy || attempt === TRIES) return { response, body }
		} catch (error) {
			if (attempt === TRIES) throw error
		}
		await pause(attempt * 2000)
	}
}

const pixelsOf = async (
	body: Buffer,
): Promise<{ width?: number; height?: number }> => {
	try {
		const { width, height } = await sharp(body, {
			failOn: "none",
			limitInputPixels: false,
		}).metadata()
		return { width, height }
	} catch {
		return {}
	}
}

const askImageOnce = async (url: string): Promise<ImageAnswer> => {
	const { response, body } = await ask(url, {
		Range: `bytes=0-${HEAD_BYTES - 1}`,
	})
	const type = response.headers.get("content-type") ?? ""
	const { status } = response
	if (status === 206) {
		// a part: its range names the whole file's size ("bytes 0-262143/3037057"), or hides it ("/*")
		const whole = /\/(\d+)$/.exec(response.headers.get("content-range") ?? "")
		const pixels = await pixelsOf(body)
		if (whole !== null && pixels.width !== undefined)
			return { status, type, bytes: Number(whole[1]), ...pixels }
		const all = (await ask(url)).body
		return { status, type, bytes: all.length, ...(await pixelsOf(all)) }
	}
	return { status, type, bytes: body.length, ...(await pixelsOf(body)) }
}

/** One frame can show several moons, each with an entry of its own: it is asked for once. */
const asked = new Map<string, Promise<ImageAnswer>>()
const askImage = (url: string): Promise<ImageAnswer> => {
	const answer = asked.get(url) ?? askImageOnce(url)
	asked.set(url, answer)
	return answer
}

const message = (error: unknown): string => {
	if (!(error instanceof Error)) return String(error)
	const cause = error.cause instanceof Error ? `: ${error.cause.message}` : ""
	return `${error.message}${cause}`
}

const licenceProblems = async ({
	source,
	licence,
	licenceLine,
}: PhotoEntry): Promise<string[]> => {
	const url = licenceUrlOf(source)
	const { response, body } = await ask(url)
	if (!response.ok) return [`licence: HTTP ${response.status} (${url})`]
	const text =
		source.library === "nasa-images"
			? nasaCreditText(JSON.parse(body.toString("utf8")), source.id)
			: body.toString("utf8")
	if (text === undefined)
		return [`licence: NASA's library has no "${source.id}" any more`]
	const problems = licenceStands(licenceLine, text)
		? []
		: [`licence: "${licenceLine}" no longer stands on ${source.page}`]
	const other =
		source.library === "nasa-images" ? contradiction(licence, text) : undefined
	if (other !== undefined)
		problems.push(
			`licence: recorded ${licence}, but its caption says "${other}"`,
		)
	return problems
}

const checkPhoto = async (photo: PhotoEntry): Promise<string[]> => {
	const problems: string[] = []
	for (const url of sizeUrls(photo)) {
		const sizes = PHOTO_SIZES.filter(
			(size) => photo.source.sizes[size].url === url,
		)
		try {
			const answer = await askImage(url)
			for (const size of sizes)
				problems.push(...sizeProblems(size, photo.source.sizes[size], answer))
		} catch (error) {
			problems.push(`${sizes.join(", ")}: no answer (${message(error)})`)
		}
	}
	try {
		problems.push(...(await licenceProblems(photo)))
	} catch (error) {
		problems.push(`licence: no answer (${message(error)})`)
	}
	return problems
}

const main = async (): Promise<number> => {
	const file = parsePhotos(
		JSON.parse(readFileSync(join(root, "data", "photos.json"), "utf8")),
	)
	const { chosen, unknown } = selectPhotos(file.photos, process.argv.slice(2))
	if (unknown.length > 0) {
		out(`no photograph or world is called: ${unknown.join(", ")}`)
		return 1
	}
	let wrong = 0
	await mapLimited(chosen, AT_ONCE, async (photo) => {
		const problems = await checkPhoto(photo)
		if (problems.length > 0) wrong++
		out(
			`${problems.length === 0 ? "ok  " : "FAIL"} ${photo.id} (${photo.source.id}, ${photo.licence})`,
		)
		for (const problem of problems) out(`       ${problem}`)
	})
	out(
		wrong === 0
			? `${chosen.length} photographs are as recorded`
			: `${wrong} of ${chosen.length} photographs need a look`,
	)
	return wrong === 0 ? 0 : 1
}

process.exitCode = await main()
