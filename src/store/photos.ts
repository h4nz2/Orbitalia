/**
 * Which photograph the card shows (#78; docs/ARCHITECTURE.md, "Photographs"):
 * the one place that knows, for the card's section, the address (`photo=<id>`)
 * and whoever wants to point at it.
 *
 * - `shown`: the photograph on show in the card's open section, and the card it
 *   is on; null while no photographs are open. The section keeps it.
 * - `last`: the photograph each card showed last, so a card unfolded again
 *   opens where the viewer left it.
 * - `wanted`: a photograph the card is asked to open on, from a link; taken up
 *   once the catalogue is here (`photos/PhotoLink.tsx`) and then null again.
 *
 * A card is named by its subject's id in the catalogue: a world's id, or
 * `craftSubject(craftId)` (the asteroid and the spacecraft Juno share an id).
 * Whether the photographs are open at all is the card's section (`./hud.ts`).
 */
import { create } from "zustand"

import { craftSubject } from "@/data/photoSubjects"

import type { SimState } from "./sim"
import type { SpacecraftState } from "./spacecraft"

export interface ShownPhoto {
	/** The card's subject, as the catalogue names it. */
	card: string
	/** The photograph's id. */
	photo: string
}

export interface PhotosState {
	shown: ShownPhoto | null
	last: Readonly<Record<string, string>>
	wanted: string | null
	/** The wanted photograph's world may turn to its place (#79): a link without a view of its own. */
	turns: boolean
	/** `card` shows `photo` (which settles what was wanted of it). */
	show: (card: string, photo: string) => void
	/** `card` shows no photograph any more. */
	hide: (card: string) => void
	/** Asks for a photograph, or takes that back (null); the camera stays unless it `turns`. */
	want: (photo: string | null, turns?: boolean) => void
}

export const usePhotosStore = create<PhotosState>()((set, get) => ({
	shown: null,
	last: {},
	wanted: null,
	turns: false,
	show: (card, photo) => {
		const { shown, last, wanted } = get()
		if (shown?.card === card && shown.photo === photo && wanted !== photo)
			return
		set({
			shown: { card, photo },
			last: { ...last, [card]: photo },
			wanted: wanted === photo ? null : wanted,
		})
	},
	hide: (card) => {
		if (get().shown?.card === card) set({ shown: null })
	},
	want: (wanted, turns = false) => {
		const now = get()
		if (now.wanted !== wanted || now.turns !== turns) set({ wanted, turns })
	},
}))

/** The photograph of `ids` a card shows: the one asked for, else its last one, else the first. */
export const photoToShow = (
	card: string,
	ids: readonly string[],
	{ last, wanted }: Pick<PhotosState, "last" | "wanted">,
): string | undefined => {
	if (wanted !== null && ids.includes(wanted)) return wanted
	const before = last[card]
	return before !== undefined && ids.includes(before) ? before : ids[0]
}

/** The subject of the card on screen: the chosen spacecraft, else the world; null without a card. */
export const cardSubject = (
	{ selectedId, view }: Pick<SimState, "selectedId" | "view">,
	{ selectedCraftId }: Pick<SpacecraftState, "selectedCraftId">,
): string | null =>
	selectedCraftId !== null
		? craftSubject(selectedCraftId)
		: (selectedId ?? (view.kind === "body" ? view.id : null))

/**
 * `photo` in the address: the photograph on show on the card on screen (`card`),
 * or the one a link asked for until that is settled.
 */
export const photoSearch = (
	{ shown, wanted }: Pick<PhotosState, "shown" | "wanted">,
	card: string | null,
): string | undefined =>
	wanted ?? (shown !== null && shown.card === card ? shown.photo : undefined)

/**
 * `craft` beside `photo` in the address (#82): the spacecraft whose card shows
 * the photograph, which may be a world's too (`selectedCraftId`), or the one a
 * link named (`named`) until its card is there.
 */
export const photoCraftSearch = (
	{ wanted }: Pick<PhotosState, "wanted">,
	photo: string | undefined,
	selectedCraftId: string | null,
	named: string | undefined,
): string | undefined => {
	if (photo === undefined) return undefined
	return selectedCraftId ?? (wanted === null ? undefined : named)
}

export default usePhotosStore
