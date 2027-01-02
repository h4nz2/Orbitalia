/**
 * What a card's photographs are made of (#78): groups, each one a tab. A world
 * has the pictures of it and the pictures taken from it, a spacecraft the
 * pictures of it. Another kind of picture is another entry of `photoGroups`,
 * nothing else changes. A group with nothing in it is left out.
 *
 * `subject` is a card's subject as the catalogue names it: a world's id, or
 * `craftSubject(craftId)`.
 */
import { bodyById } from "@/data"
import { photosFrom, photosOf, portraitOf, type Photo } from "@/data/photos"
import type { I18n } from "@/i18n"
import { photoSubjectName } from "@/i18n/photos"

export interface PhotoGroup {
	id: string
	/** the tab: "Photographs of Mars · 3" */
	label: string
	photographs: readonly Photo[]
}

/** The groups of a card, in the order of the tabs; none while the catalogue is not loaded. */
export function photoGroups(
	subject: string,
	i18n: Pick<I18n, "chain" | "t">,
): PhotoGroup[] {
	const name = photoSubjectName(subject, i18n)
	const group = (
		id: string,
		key: "solarSystem.photos.of" | "solarSystem.photos.from",
		photographs: readonly Photo[],
	): PhotoGroup => ({
		id,
		label: i18n.t(key, {
			subjectId: subject,
			name,
			count: photographs.length,
		}),
		photographs,
	})
	return [
		group("of", "solarSystem.photos.of", photosOf(subject)),
		...(bodyById.has(subject)
			? [group("from", "solarSystem.photos.from", photosFrom(subject))]
			: []),
	].filter(({ photographs }) => photographs.length > 0)
}

/** Every photograph of a card once, in the order the phone's arrows turn them. */
export const allPhotographs = (groups: readonly PhotoGroup[]): Photo[] => [
	...new Set(groups.flatMap(({ photographs }) => photographs)),
]

/** The picture of the card's thumbnail: the subject's portrait, else the first there is. */
export const headerPhotograph = (
	subject: string,
	groups: readonly PhotoGroup[],
): Photo | undefined => portraitOf(subject) ?? groups[0]?.photographs[0]

/**
 * The tab a photograph is under: the one the viewer chose (`chosen`) when the
 * photograph is in it, else the first that has it.
 */
export const groupOf = (
	groups: readonly PhotoGroup[],
	photoId: string,
	chosen: string | null,
): PhotoGroup | undefined => {
	const having = groups.filter(({ photographs }) =>
		photographs.some(({ id }) => id === photoId),
	)
	return having.find(({ id }) => id === chosen) ?? having[0]
}

/** The photograph `step` places on from `photoId`, round the ends. */
export function stepPhotograph(
	photographs: readonly Photo[],
	photoId: string,
	step: number,
): Photo | undefined {
	const { length } = photographs
	if (length === 0) return undefined
	const at = photographs.findIndex(({ id }) => id === photoId)
	return photographs[(((at + step) % length) + length) % length]
}

/** Where an arrow key goes in the row of thumbnails; null for any other key. */
export function keyTarget(
	key: string,
	photographs: readonly Photo[],
	photoId: string,
): Photo | null | undefined {
	switch (key) {
		case "ArrowRight":
		case "ArrowDown":
			return stepPhotograph(photographs, photoId, 1)
		case "ArrowLeft":
		case "ArrowUp":
			return stepPhotograph(photographs, photoId, -1)
		case "Home":
			return photographs[0]
		case "End":
			return photographs[photographs.length - 1]
		default:
			return null
	}
}
