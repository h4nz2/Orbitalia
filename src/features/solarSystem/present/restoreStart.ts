/**
 * "Back to the start" (#29, R / Home): the view the page was opened with, the
 * prepared lesson link, restored as a whole: body or spacecraft followed
 * (#57), point of view (#31),
 * camera, selection, date, speed, pause, layers (the spacecraft's too, #70)
 * and scale. A teacher who has
 * wandered off mid-lesson is one key away from the known state the lesson
 * began in. Without a link that is the app's own opening state: the overview,
 * now, at 1x.
 *
 * Everything goes through the store actions: the camera through the
 * navigation model, time through the clock actions (#9), the scale through
 * its animated switch. With `instant` (reduced motion) nothing animates.
 * The presentation settings are left alone: they belong to the room, not to
 * the lesson.
 *
 * A guided tour (#28) opened since is part of the wandering off and ends,
 * the card with it. A lesson link that itself opened on a tour stop
 * (`?tour=<id>&stop=<n>`) opens on that stop again, as a fresh tour.
 */
import { tourById } from "@/data/tours"
import { isFrameAnchored } from "@/store/navigation"
import { usePhotosStore } from "@/store/photos"
import { useScaleStore } from "@/store/scale"
import { useSimStore } from "@/store/sim"
import type { SimSearch } from "@/store/simSearch"
import { useSpacecraftStore } from "@/store/spacecraft"
import {
	DEFAULT_TIME_WARP,
	craftFlownTo,
	craftOverView,
	frameFromSearch,
	layersFromSearch,
	scaleFromSearch,
	spacecraftFromSearch,
	turnsToPlace,
	viewFromSearch,
} from "@/store/urlSync"

import { showCraft } from "../spacecraft/facts"
import { exitTour, startTour } from "../tours/player"
import { switchScale } from "../ui/ScalePanel"

export function restoreStart(search: SimSearch, instant: boolean): void {
	const store = useSimStore.getState()
	// a step of the view history (#46): Back returns to where the teacher wandered off to
	store.markStep()
	const durationMs = instant ? 0 : undefined
	exitTour()
	store.stopSequence()

	// time: speed and pause first, so a glide lands in the link's state
	store.setTimeWarp(search.warp ?? DEFAULT_TIME_WARP)
	store.setPaused(search.paused === true)
	if (search.t !== undefined && Number.isFinite(search.t)) {
		if (instant) store.setSimTime(search.t)
		else store.travelTo(search.t)
	} else {
		store.setNow()
	}

	// the view: a link without a camera gets the default framing
	const { view, shot, selectedId } = viewFromSearch(search)
	const frameId = frameFromSearch(search)
	const request = { shot: shot ?? { distance: 1 }, durationMs }
	if (frameId !== null) {
		store.anchorFrame(frameId, request)
	} else if (view.kind === "overview") {
		store.overview({ shot: shot ?? undefined, durationMs })
	} else {
		// leave a held body first, or the frame would follow the new focus
		if (isFrameAnchored(store)) store.releaseFrame({ durationMs })
		useSimStore.getState().goTo(view, request)
	}
	useSimStore.getState().select(selectedId)
	// a craft chosen since is part of the wandering off: its card goes, even
	// when the link shows the layer (#70); a followed craft is chosen again below
	useSpacecraftStore.getState().selectCraft(null)
	// the spacecraft layer as the link had it (#70), before a followed craft shows it again
	useSpacecraftStore.getState().setShowSpacecraft(spacecraftFromSearch(search))
	// a lesson that rides along with a spacecraft (#57) shows its card again
	if (view.kind === "craft") useSpacecraftStore.getState().selectCraft(view.id)

	useSimStore.setState(layersFromSearch(search))
	const scale = scaleFromSearch(search)
	if (useScaleStore.getState().targetId !== scale) {
		if (instant) useScaleStore.getState().setPreset(scale)
		else switchScale(scale)
	}

	// the link's own tour, begun again on its stop (after the scene above, which becomes its baseline)
	if (search.tour !== undefined && tourById.has(search.tour)) {
		startTour(search.tour, {
			startAt: (search.stop ?? 1) - 1,
			auto: search.autoplay === true,
			jump: instant,
		})
	}

	// the photograph the lesson opened on (#78), on its spacecraft's card (#82):
	// chosen over the link's view or its tour's stop, or flown to, as the link did
	const over = craftOverView(search)
	if (over !== null) useSpacecraftStore.getState().selectCraft(over)
	const flownTo = search.photo === undefined ? null : craftFlownTo(search)
	if (flownTo !== null)
		showCraft(flownTo, useScaleStore.getState().scale, instant)
	if (search.photo !== undefined)
		usePhotosStore.getState().want(search.photo, turnsToPlace(search))
}
