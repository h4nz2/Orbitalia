/**
 * Opens the card on a photograph a link asks for (#78, `?photo=<id>`;
 * `usePhotosStore.wanted`), once the catalogue is here to know it by: the
 * card's photographs unfold on it. A link that names no world goes to the
 * photograph's own, or to its spacecraft. A spacecraft's photograph over another
 * view (the address of a craft chosen beside Jupiter names Jupiter) brings that
 * spacecraft's card back and leaves the camera. An id nobody knows, and a
 * photograph that is not on the card the link names, are dropped. One taken at a
 * place on the world in view turns it there too, unless the link has a view of
 * its own (#79, `turnsToPlace`, `showLinkedPlace`).
 */
import { useEffect, useRef } from "react"
import { useSearch } from "@tanstack/react-router"

import { bodyById } from "@/data"
import { craftOfSubject, photoById } from "@/data/photos"
import { useI18n } from "@/i18n"
import { loadPhotos, usePhotosReady } from "@/i18n/photos"
import { useHudStore } from "@/store/hud"
import { cardSubject, usePhotosStore } from "@/store/photos"
import { useScaleStore } from "@/store/scale"
import { whenSheetRests } from "@/store/sheet"
import { useSimStore } from "@/store/sim"
import { useSpacecraftStore } from "@/store/spacecraft"
import { craftFlownTo } from "@/store/urlSync"
import { withoutSteps } from "@/store/viewHistory"

import { showLinkedPlace } from "../photoSpots/showPlace"
import { showCraft } from "../spacecraft/facts"
import { linkedPhotograph, type LinkedView } from "./linkedPhotograph"

/** Flies to a photograph's world or spacecraft; arriving on a link is no step of the view history (#46). */
const goTo = (subject: string) =>
	withoutSteps(() => {
		if (bodyById.has(subject)) useSimStore.getState().setFocus(subject)
		else showCraft(craftOfSubject(subject), useScaleStore.getState().scale)
	})

const onScreen = (): LinkedView => {
	const sim = useSimStore.getState()
	return {
		card: cardSubject(sim, useSpacecraftStore.getState()),
		overview: sim.view.kind === "overview",
	}
}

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
	// a spacecraft the link flies to is chosen a moment after arriving (CraftLink): wait for its
	// card, or for any other the viewer opens meanwhile
	const flownTo = useSearch({ from: "/solar_system", select: craftFlownTo })
	const waiting = useRef(flownTo !== null)

	useEffect(() => {
		if (wanted === null || ready) return
		// no catalogue (the network): nothing to open, and the address forgets it
		loadPhotos(chain).catch(() => usePhotosStore.getState().want(null))
	}, [wanted, ready, chain])

	useEffect(() => {
		// as it is now: on arrival CraftLink has chosen a craft since this was rendered
		const now = onScreen()
		if (now.card !== null) waiting.current = false
		if (wanted === null || !ready || waiting.current) return
		const { turns } = usePhotosStore.getState()
		const next = linkedPhotograph(photoById.get(wanted), now, i18n)
		if (next !== "open") {
			if (next === "drop") usePhotosStore.getState().want(null)
			else if ("as" in next) usePhotosStore.getState().want(next.as, turns)
			else if ("goTo" in next) goTo(next.goTo)
			else
				withoutSteps(() =>
					useSpacecraftStore.getState().selectCraft(next.choose),
				)
			return
		}
		// a phone's sheet first rests small with the new card, which folds it
		let stop = () => {
			// nothing waits for the sheet before the frame below
		}
		const frame = requestAnimationFrame(() => {
			stop = whenSheetRests(() => {
				useHudStore.getState().setCardSection("photographs")
				showLinkedPlace(wanted, turns)
			})
		})
		return () => {
			cancelAnimationFrame(frame)
			stop()
		}
	}, [wanted, ready, card, overview, i18n])
	return null
}

export default PhotoLink
