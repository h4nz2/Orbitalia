/**
 * The photograph of an open marker (#79): on a laptop or a tablet a panel
 * beside its place (`PhotoFloat`, moved every frame by ./photoSpots.ts),
 * elsewhere a panel of the dock (`PhotoDockSlot`), which on a phone held
 * upright is the sheet. Both are the same `DockPanel` with the same content;
 * neither is there unless a marker is open.
 */
import { useLayoutEffect, useRef } from "react"
import { ActionIcon, Anchor, Button } from "@mantine/core"
import { useMediaQuery } from "@mantine/hooks"
import {
	IconCamera,
	IconChevronLeft,
	IconChevronRight,
} from "@tabler/icons-react"

import { placesOf, type Photo, type PlaceWithPhotos } from "@/data/photos"
import { useI18n } from "@/i18n"
import {
	photoPlaceName,
	usePhotoOrigin,
	usePhotosReady,
	usePhotoText,
} from "@/i18n/photos"
import {
	PhotoImage,
	photoFit,
	photoStatus,
	usePhotoStatus,
} from "@/primitives/photo"
import { usePhotoSpotsStore } from "@/store/photoSpots"

import DockPanel from "../dock/DockPanel"
import CraftName from "../photos/CraftName"
import { readCoordinates } from "./coordinates"
import { FLOAT_QUERY, attachPanel, panelFloats } from "./panel"

import dockClasses from "../dock/Dock.module.css"
import classes from "./PhotoSpots.module.css"

/** The open place and the photograph of it on show, once the catalogue is here. */
function useOpenSpot(): { place: PlaceWithPhotos; photo: Photo } | null {
	const open = usePhotoSpotsStore((state) => state.open)
	const ready = usePhotosReady(open !== null)
	if (open === null || !ready) return null
	const place = placesOf(open.bodyId).find((entry) => entry.id === open.placeId)
	const photo = place?.photos[open.index]
	return place === undefined || photo === undefined ? null : { place, photo }
}

const useFloats = (): boolean =>
	useMediaQuery(FLOAT_QUERY, false, { getInitialValueInEffect: false })

/** The picture, whole or cropped as its entry allows; where it cannot be loaded, words and another try. */
function Picture({ photo, alt }: { photo: Photo; alt: string }) {
	const { t } = useI18n()
	const status = usePhotoStatus(photo, "view")
	return (
		<div className={classes.frame} data-photo-frame={status}>
			{status === "failed" ? (
				<div className={classes.failed}>
					<span>{t("solarSystem.photoSpots.failed")}</span>
					<Button
						size="compact-sm"
						variant="light"
						color="orange"
						onClick={() => photoStatus.retry([photo.source.sizes.view.url])}
					>
						{t("solarSystem.photoSpots.retry")}
					</Button>
				</div>
			) : (
				<PhotoImage
					photo={photo}
					size="view"
					alt={alt}
					className={classes.photo}
					style={photoFit(photo)}
				/>
			)}
		</div>
	)
}

function PhotoContent({
	place,
	photo,
}: {
	place: PlaceWithPhotos
	photo: Photo
}) {
	const { t, number, readingLevel } = useI18n()
	const text = usePhotoText(photo)
	const origin = usePhotoOrigin(photo)
	const step = usePhotoSpotsStore((state) => state.step)
	const close = usePhotoSpotsStore((state) => state.close)
	const { who } = origin
	const count = place.photos.length
	const index = place.photos.indexOf(photo)
	return (
		<div
			className={classes.content}
			data-photo={photo.id}
			data-several={count > 1 || undefined}
		>
			{/* figures past 100 say nothing to a young child (docs: writing at the simple level) */}
			{readingLevel !== "simple" && (
				<p className={classes.coordinates} data-photo-coordinates>
					{t("solarSystem.photoSpots.coordinates", readCoordinates(place))}
				</p>
			)}
			<Picture photo={photo} alt={text.alt} />
			<div className={classes.under}>
				<span className={classes.credit} data-photo-credit>
					{photo.short}
					{photo.licence !== "Public domain" && (
						<>
							{" · "}
							<Anchor
								href={photo.licenceUrl}
								target="_blank"
								rel="noreferrer"
								inherit
								underline="always"
							>
								{photo.licence}
							</Anchor>
						</>
					)}
				</span>
				{count > 1 && (
					<div className={classes.steps}>
						<ActionIcon
							variant="subtle"
							color="gray"
							className={classes.step}
							aria-label={t("solarSystem.photoSpots.previous")}
							onClick={() => step(-1, count)}
						>
							<IconChevronLeft size={18} aria-hidden />
						</ActionIcon>
						<span
							className={classes.position}
							aria-live="polite"
							data-photo-position
						>
							{t("solarSystem.photoSpots.position", {
								index: number(index + 1),
								count: number(count),
							})}
						</span>
						<ActionIcon
							variant="subtle"
							color="gray"
							className={classes.step}
							aria-label={t("solarSystem.photoSpots.next")}
							onClick={() => step(1, count)}
						>
							<IconChevronRight size={18} aria-hidden />
						</ActionIcon>
					</div>
				)}
			</div>
			<h3 className={classes.title}>{text.title}</h3>
			<p className={classes.caption}>{text.caption}</p>
			<p className={classes.origin}>
				{who.craftId === undefined ? (
					who.name
				) : (
					<CraftName
						craftId={who.craftId}
						name={who.name}
						onChosen={() => {
							// in the dock it has the card's place, and a craft whose
							// mission is over flies nowhere that would close it
							if (!panelFloats()) close()
						}}
					/>
				)}
				{origin.when !== undefined && (
					<>
						{" · "}
						<time dateTime={origin.when.dateTime}>{origin.when.text}</time>
					</>
				)}
			</p>
		</div>
	)
}

function PhotoDockPanel({
	place,
	photo,
}: {
	place: PlaceWithPhotos
	photo: Photo
}) {
	const i18n = useI18n()
	const close = usePhotoSpotsStore((state) => state.close)
	return (
		<DockPanel
			// another marker's photograph is another panel: the focus moves to it
			key={place.id}
			id="photo"
			title={photoPlaceName(place.id, i18n)}
			icon={<IconCamera size={16} aria-hidden className={dockClasses.icon} />}
			onClose={close}
		>
			<PhotoContent place={place} photo={photo} />
		</DockPanel>
	)
}

/** In the dock: a phone's, which held upright is the sheet, or a small window's. */
export function PhotoDockSlot() {
	const spot = useOpenSpot()
	const floats = useFloats()
	return spot === null || floats ? null : <PhotoDockPanel {...spot} />
}

/** Beside the marker, where the screen has room for it. */
export function PhotoFloat() {
	const spot = useOpenSpot()
	const floats = useFloats()
	return spot === null || !floats ? null : <Float {...spot} />
}

function Float(spot: { place: PlaceWithPhotos; photo: Photo }) {
	const ref = useRef<HTMLDivElement>(null)
	useLayoutEffect(
		() => (ref.current === null ? undefined : attachPanel(ref.current)),
		[],
	)
	return (
		<div ref={ref} className={classes.float} data-photo-panel>
			<PhotoDockPanel {...spot} />
		</div>
	)
}
