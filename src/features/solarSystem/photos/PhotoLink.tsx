/**
 * Opens the card on a photograph a link asks for (#78, `?photo=<id>`;
 * `usePhotosStore.wanted`), once the catalogue is here to know it by: the
 * card's photographs unfold on it. A link that names no world goes to the
 * photograph's own, or to its spacecraft. A spacecraft's photograph over another
 * view (the address of a craft chosen beside Jupiter names Jupiter) brings that
 * spacecraft's card back and leaves the camera. An id nobody knows, and a
 * photograph that is not on the card the link names, are dropped.
 */
import { useEffect, useRef } from "react"
import { useSearch } from "@tanstack/react-router"

import { bodyById } from "@/data"
import { craftOfSubject, craftSubject, photoById } from "@/data/photos"
import { spacecraftById } from "@/data/spacecraft"
import { useI18n } from "@/i18n"
import { loadPhotos, usePhotosReady } from "@/i18n/photos"
import { useHudStore } from "@/store/hud"
import { cardSubject, usePhotosStore } from "@/store/photos"
import { useScaleStore } from "@/store/scale"
import { whenSheetRests } from "@/store/sheet"
import { useSimStore } from "@/store/sim"
import { useSpacecraftStore } from "@/store/spacecraft"
import { withoutSteps } from "@/store/viewHistory"

import { showCraft } from "../spacecraft/facts"
import { linkedPhotograph } from "./linkedPhotograph"

/** Flies to a photograph's world or spacecraft; arriving on a link is no step of the view history (#46). */
const goTo = (subject: string) =>
	withoutSteps(() => {
		if (bodyById.has(subject)) useSimStore.getState().setFocus(subject)
		else showCraft(craftOfSubject(subject), useScaleStore.getState().scale)
	})

const PhotoLink = () => {
	const i18n = useI18n()
	const { chain } = i18n
	const wanted = usePhotosStore((state) => state.wanted)
	const ready = usePhotosReady(false)
	const craftId = useSpacecraftStore((state) => state.selectedCraftId)
	const card = useSimStore((state) =>
		cardSubject(state, { selectedCraftId: craftId }),
	)
	const overview = useSimStore(({ view }) => view.kind === "overview")
	// the spacecraft the link names is chosen a moment after arriving (CraftLink): wait for its card
	const named = useSearch({
		from: "/solar_system",
		select: ({ craft }) =>
			craft !== undefined && spacecraftById.has(craft)
				? craftSubject(craft)
				: null,
	})
	const awaited = useRef(named)

	useEffect(() => {
		if (wanted === null || ready) return
		// no catalogue (the network): nothing to open, and the address forgets it
		loadPhotos(chain).catch(() => usePhotosStore.getState().want(null))
	}, [wanted, ready, chain])

	useEffect(() => {
		if (awaited.current === card) awaited.current = null
		if (wanted === null || !ready || awaited.current !== null) return
		const next = linkedPhotograph(
			photoById.get(wanted),
			{ card, overview },
			i18n,
		)
		if (next === "drop") usePhotosStore.getState().want(null)
		else if (next !== "open") {
			if ("goTo" in next) goTo(next.goTo)
			else
				withoutSteps(() =>
					useSpacecraftStore.getState().selectCraft(next.choose),
				)
		} else {
			// a phone's sheet first rests small with the new card, which folds it
			let stop = () => {}
			const frame = requestAnimationFrame(() => {
				stop = whenSheetRests(() =>
					useHudStore.getState().setCardSection("photographs"),
				)
			})
			return () => {
				cancelAnimationFrame(frame)
				stop()
			}
		}
	}, [wanted, ready, card, overview, i18n])
	return null
}

export default PhotoLink
