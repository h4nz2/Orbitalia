/**
 * How the photographs (#77) name what they are of: a world by its id of src/data/bodies.json, one
 * of the ten craft by its id of data/spacecraft.json, except where a world has that id too.
 * Apart from the schema, so the scene can use it without loading zod schemas it never needs.
 */

/** The ids a world and a craft share: the asteroid Juno and the spacecraft Juno. */
export const SHARED_SUBJECT_IDS: readonly string[] = ["juno"]

/**
 * How a photograph, a `none`, a mark or the pending list names a craft: `juno` is the asteroid,
 * the spacecraft is `craft:juno`, every other craft is its plain id. (`taken.by` needs no such
 * care: asteroids take no pictures, so `juno` there is the craft.)
 */
export const craftSubject = (craftId: string): string =>
	SHARED_SUBJECT_IDS.includes(craftId) ? `craft:${craftId}` : craftId

/** The craft id behind a craft's subject: "craft:juno" -> "juno" (`craftSubject`'s way back). */
export const craftOfSubject = (subjectId: string): string =>
	subjectId.replace(/^craft:/, "")
