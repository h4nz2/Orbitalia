/**
 * The photographs' markers as DOM over the Canvas (#79): for each place of the
 * world in focus a round thumbnail with a white ring, its name and how many
 * photographs there are, and a stem down to the exact point. One real button
 * each (a name, a hint, the keyboard), attached to a slot of the label board;
 * ./photoSpots.ts decides which show and where, every frame.
 *
 * The catalogue loads once a world that can have markers is in focus, and a
 * thumbnail is asked for only once its marker has been on screen.
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from "react"
import { IconCamera } from "@tabler/icons-react"

import { bodyById } from "@/data"
import { placesOf, type PlaceWithPhotos } from "@/data/photos"
import { useI18n } from "@/i18n"
import { useBodyName } from "@/i18n/bodies"
import { photoPlaceName, usePhotosReady } from "@/i18n/photos"
import { Hint } from "@/primitives/hint"
import { PhotoImage, usePhotoStatus } from "@/primitives/photo"
import { usePhotoSpotsStore } from "@/store/photoSpots"
import { usePresentationStore } from "@/store/presentation"
import { useSimStore } from "@/store/sim"

import { attachLabel, measureLabel, type LabelBoard } from "../labels/board"
import { setChromeHidden } from "../present/commands"
import { isTapClick } from "../scene/tap"
import { panelFloats } from "./panel"
import { passToScene } from "./passToScene"
import type { PhotoSpots } from "./photoSpots"
import { PHOTO_SPOT_SLOTS, canHaveSpots, thumbnailOf } from "./rules"

import labelClasses from "../labels/Labels.module.css"
import classes from "./PhotoSpots.module.css"

export interface PhotoSpotLayerProps {
	board: LabelBoard
	spots: PhotoSpots
	firstSlot: number
}

const NO_PLACES: readonly PlaceWithPhotos[] = []

/** The thumbnail in the ring; a camera where there is no picture to show in it. */
function Thumbnail({ place }: { place: PlaceWithPhotos }) {
	const photo = thumbnailOf(place.photos)
	const wanted = usePhotoSpotsStore((state) => state.seen.has(place.id))
	return photo === undefined ? (
		<Camera />
	) : wanted ? (
		<Picture photo={photo} />
	) : null
}

const Camera = () => (
	<IconCamera size={22} aria-hidden className={classes.camera} />
)

function Picture({ photo }: { photo: PlaceWithPhotos["photos"][number] }) {
	const status = usePhotoStatus(photo, "thumb")
	if (status === "failed") return <Camera />
	return (
		<PhotoImage
			photo={photo}
			size="thumb"
			alt=""
			className={classes.picture}
			style={{
				objectPosition: `${photo.focus?.x ?? 50}% ${photo.focus?.y ?? 50}%`,
			}}
		/>
	)
}

/** A tap on a marker: its photograph, and no other marker's. */
function openSpot(bodyId: string, placeId: string): void {
	const { open, show, close } = usePhotoSpotsStore.getState()
	if (open?.placeId === placeId) {
		close()
		return
	}
	// a photograph in the dock or the sheet is among the controls: it cannot open while they are hidden
	if (!panelFloats() && usePresentationStore.getState().chromeHidden)
		setChromeHidden(false)
	show(bodyId, placeId)
}

function PhotoSpotLayer({ board, spots, firstSlot }: PhotoSpotLayerProps) {
	const i18n = useI18n()
	const { t, readingLevel } = i18n
	const bodyName = useBodyName()
	const layerRef = useRef<HTMLDivElement>(null)
	const bodyId = useSimStore((state) => {
		if (!state.showPhotoSpots || state.view.kind !== "body") return null
		const body = bodyById.get(state.view.id)
		return body !== undefined && canHaveSpots(body) ? body.id : null
	})
	const ready = usePhotosReady(bodyId !== null)
	const openId = usePhotoSpotsStore((state) => state.open?.placeId ?? null)
	const places = useMemo(
		() =>
			ready && bodyId !== null
				? placesOf(bodyId)
						.filter((place) => place.photos.length > 0)
						.slice(0, PHOTO_SPOT_SLOTS)
				: NO_PLACES,
		[ready, bodyId],
	)

	useLayoutEffect(() => {
		spots.hold(places.length > 0 ? bodyId : null, places)
		return () => spots.hold(null, NO_PLACES)
	}, [spots, bodyId, places])

	// sizes change with the language, the web font, the viewport and projector mode (a resize event)
	useLayoutEffect(() => {
		const measure = () => {
			for (let k = 0; k < places.length; k++) measureLabel(board, firstSlot + k)
		}
		measure()
		let live = true
		void document.fonts?.ready.then(() => {
			if (live) measure()
		})
		window.addEventListener("resize", measure)
		return () => {
			live = false
			window.removeEventListener("resize", measure)
		}
	}, [board, firstSlot, places, i18n, readingLevel])

	useEffect(() => {
		const layer = layerRef.current
		if (layer === null) return
		return passToScene(
			layer,
			() => layer.parentElement?.querySelector("canvas") ?? null,
		)
	}, [])

	// another world, or the switch: also with the names off, when no frame looks after the markers
	useEffect(() => {
		const { open, close } = usePhotoSpotsStore.getState()
		if (open !== null && open.bodyId !== bodyId) close()
	}, [bodyId])

	// leaving the page: nothing stays open for the next visit
	useEffect(
		() => () => {
			usePhotoSpotsStore.getState().close()
			usePhotoSpotsStore.getState().setWish(null)
		},
		[],
	)

	return (
		<div
			ref={layerRef}
			className={`${labelClasses.layer} ${classes.layer}`}
			role="group"
			aria-label={
				bodyId === null
					? undefined
					: t("solarSystem.photoSpots.group", { body: bodyName(bodyId) })
			}
			hidden={places.length === 0}
			data-photo-spots={bodyId ?? undefined}
		>
			{places.map((place, k) => {
				const name = photoPlaceName(place.id, i18n)
				const count = place.photos.length
				return (
					<div
						key={place.id}
						ref={(element) => {
							attachLabel(board, firstSlot + k, element)
						}}
						className={classes.spot}
						data-photo-spot={place.id}
						data-open={place.id === openId || undefined}
					>
						<div className={classes.fade}>
							<Hint text={t("solarSystem.photoSpots.hint")}>
								<button
									type="button"
									className={classes.marker}
									aria-label={t("solarSystem.photoSpots.marker", {
										place: name,
										count,
									})}
									aria-expanded={place.id === openId}
									onClick={(event) => {
										// the end of a drag that began here is no tap; Enter and Space have no press
										if (event.detail > 0 && !isTapClick(event.nativeEvent))
											return
										if (bodyId !== null) openSpot(bodyId, place.id)
									}}
								>
									<span className={classes.name}>
										{count > 1 ? `${name} · ${i18n.number(count)}` : name}
									</span>
									<span className={classes.ring}>
										<Thumbnail place={place} />
									</span>
								</button>
							</Hint>
							<span className={classes.stem} />
						</div>
					</div>
				)
			})}
		</div>
	)
}

export default PhotoSpotLayer
