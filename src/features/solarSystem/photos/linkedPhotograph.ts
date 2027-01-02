/** What a link's photograph asks for, with the card on screen as it is (#78; pure, for PhotoLink.tsx). */
import { bodyById } from "@/data"
import { craftOfSubject, type Photo } from "@/data/photos"
import type { I18n } from "@/i18n"

import { photoGroups, shownAs } from "./groups"

/** What is on screen: the card's subject (null without a card), and whether the whole system is. */
export interface LinkedView {
	card: string | null
	overview: boolean
}

/**
 * `open`: the card on screen has it. `{ as }`: it has the same picture as another
 * entry, by this id (#82, a spacecraft's card shows each picture once). `{ goTo }`: there is no card yet, fly to
 * its world or spacecraft first. `{ choose }`: it is a spacecraft's, and the
 * link's own view is of something else (a craft chosen over Jupiter): that
 * spacecraft's card, the camera staying. `drop`: nobody knows it, or it is not
 * on the card the link names.
 */
export function linkedPhotograph(
	photo: Photo | undefined,
	{ card, overview }: LinkedView,
	i18n: Pick<I18n, "chain" | "t">,
): "open" | "drop" | { as: string } | { goTo: string } | { choose: string } {
	if (photo === undefined) return "drop"
	if (card !== null) {
		const shown = shownAs(photoGroups(card, i18n), photo)
		if (shown !== undefined)
			return shown.id === photo.id ? "open" : { as: shown.id }
	}
	const { subject } = photo
	const overAnother = card === null ? !overview : bodyById.has(card)
	if (!bodyById.has(subject) && overAnother)
		return { choose: craftOfSubject(subject) }
	return card === null ? { goTo: subject } : "drop"
}
