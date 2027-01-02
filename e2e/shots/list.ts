/**
 * What `pnpm shots` is asked for: the list of shots and the folder for their
 * pictures, both from the environment. A broken list ends the run before it
 * starts; a shot that asks for something impossible fails alone.
 */
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import type { Page } from "@playwright/test"
import { z } from "zod"

import { expandCard, openPanel, openTool } from "../support/hud"
import { DEVICES } from "../support/screens"

export const SHOT_DEVICES = {
	laptop: DEVICES["1366x768"],
	phone: DEVICES["360x640"],
}

/**
 * The one thing a shot may do once its page has settled. The tools that leave
 * the page (compare, walk, dictionary) are pictured by their own address.
 */
export const ACTIONS = {
	"openPanel layers": (page: Page) => openPanel(page, "layers"),
	"openPanel scale": (page: Page) => openPanel(page, "scale"),
	"openTool light": (page: Page) => openTool(page, "light"),
	"openTool sky": (page: Page) => openTool(page, "sky"),
	"openTool birthday": (page: Page) => openTool(page, "birthday"),
	"openTool hunt": (page: Page) => openTool(page, "hunt"),
	"openTool spacecraft": (page: Page) => openTool(page, "spacecraft"),
	"openTool postcard": (page: Page) => openTool(page, "postcard"),
	expandCard,
}

const namesOf = <T extends object>(table: T) =>
	Object.keys(table) as (keyof T & string)[]

const LOCALES = readdirSync(path.join("src", "locales"), {
	withFileTypes: true,
})
	.filter((entry) => entry.isDirectory())
	.map((entry) => entry.name)

const shotSchema = z.object({
	/** With the device, the picture's file name: `<id>.<device>.png`. */
	id: z.string().regex(/^[\w-]+$/),
	url: z.string().startsWith("/"),
	device: z.enum(namesOf(SHOT_DEVICES)),
	lang: z.enum(LOCALES),
	reading: z.enum(["simple", "standard", "advanced"]).optional(),
	/** `openTool sky`, or as a call: `openTool("sky")`. */
	then: z
		.string()
		.transform((action) => (action.match(/\w+/g) ?? []).join(" "))
		.pipe(z.enum(namesOf(ACTIONS)))
		.optional(),
})

const setting = (name: "SHOTS_LIST" | "SHOTS_OUT"): string => {
	const value = process.env[name]
	if (value === undefined || value === "")
		throw new Error(
			`${name} is not set: SHOTS_LIST=<shots.json> SHOTS_OUT=<folder> pnpm shots (docs/ARCHITECTURE.md, "Stack")`,
		)
	return path.resolve(value)
}

/** The folder the pictures and the manifest are written to. */
export const OUT = setting("SHOTS_OUT")

/** The shots as the list has them: whatever else one says (its `why`) goes on into the manifest. */
const entries = z
	.array(z.record(z.string(), z.unknown()))
	.min(1)
	.parse(JSON.parse(readFileSync(setting("SHOTS_LIST"), "utf8")))

const fileOf = (entry: Record<string, unknown>) =>
	`${String(entry.id)}.${String(entry.device)}.png`

export const SHOTS = entries.map((entry, index) => {
	const file = fileOf(entry)
	const parsed = shotSchema.safeParse(entry)
	const twice = entries.slice(0, index).some((other) => fileOf(other) === file)
	return {
		entry,
		/** Its test's name, each only once. */
		title: `${index + 1}. ${file}`,
		file,
		/** What to take, or why it cannot be taken. */
		shot: parsed.data,
		wrong: twice
			? `an earlier shot is ${file} already`
			: parsed.error && z.prettifyError(parsed.error),
	}
})
