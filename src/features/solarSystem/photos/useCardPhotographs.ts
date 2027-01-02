/**
 * A card's photographs (#78), for the world's card and the spacecraft's: what
 * there is to open, and whether it is open. Calling it loads the catalogue
 * (`usePhotosReady`), so a card calls it and nothing in the overview does.
 *
 * Until the catalogue is here, when the subject has no photograph, and when the
 * header's picture cannot be loaded (a school's filter), there is nothing to
 * open and the card is as it would be without this feature.
 */
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useSyncExternalStore,
} from "react"

import type { Photo } from "@/data/photos"
import { useI18n } from "@/i18n"
import { usePhotosReady } from "@/i18n/photos"
import { photoStatus } from "@/primitives/photo"
import { openSection, useHudStore, type CardSection } from "@/store/hud"
import { usePhotosStore } from "@/store/photos"

import {
	allPhotographs,
	headerPhotograph,
	photoGroups,
	type PhotoGroup,
} from "./groups"

export interface CardPhotographs {
	/** The header's picture; undefined when there is nothing to open. */
	portrait: Photo | undefined
	groups: readonly PhotoGroup[]
	/** How many photographs there are, of every group. */
	count: number
	/** The card's open section, its photographs only when there are some. */
	section: CardSection | null
	/** Opens the photographs in place of the facts, or folds them. */
	toggle: () => void
}

const NONE: readonly PhotoGroup[] = []

/**
 * `instead`: what pressing the small picture again leaves open: nothing, the
 * card folds (the default), or the facts, for a card with no other way to them
 * (a spacecraft's in a phone's sheet, which would come up on the photographs).
 */
export function useCardPhotographs(
	subject: string,
	instead: "facts" | null = null,
): CardPhotographs {
	const i18n = useI18n()
	const ready = usePhotosReady()
	const groups = useMemo(
		() => (ready ? photoGroups(subject, i18n) : NONE),
		[ready, subject, i18n],
	)
	const header = headerPhotograph(subject, groups)
	const url = header?.source.sizes.thumb.url
	const failed = useSyncExternalStore(
		photoStatus.subscribe,
		() => url !== undefined && photoStatus.get(url) === "failed",
	)
	// the card opened again: a picture lost to one bad moment of the network gets another try
	useEffect(() => {
		if (url !== undefined) photoStatus.retry([url])
	}, [url])
	// blocked (a school's filter): the next worlds start folded, and the address asks for none
	useEffect(() => {
		// not what it was before the try above
		if (url === undefined || photoStatus.get(url) !== "failed") return
		useHudStore.getState().giveUpPhotographs()
		usePhotosStore.getState().want(null)
	}, [url, failed])

	const portrait = failed ? undefined : header
	const some = portrait !== undefined
	// before the phone's sheet looks at the new card: it rests as the card is, folded or open
	useLayoutEffect(() => useHudStore.getState().setCardPhotographs(some), [some])
	const chosen = useHudStore((state) => state.cardSection)
	const toggle = useCallback(() => {
		const { cardSection, setCardSection } = useHudStore.getState()
		setCardSection(cardSection === "photographs" ? instead : "photographs")
	}, [instead])
	return {
		portrait,
		groups,
		count: useMemo(() => allPhotographs(groups).length, [groups]),
		section: openSection(chosen, some),
		toggle,
	}
}
