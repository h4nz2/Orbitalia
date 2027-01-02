/**
 * One real photograph, loaded from NASA's or ESA's server (#77, docs/ARCHITECTURE.md,
 * "Photographs"): the only place in the app that asks for one.
 *
 * Mounting it is what requests the picture, so mount it only once a world is selected or
 * approached. The browser still waits until it is near the screen (`loading="lazy"`) and tells the
 * agency nothing about the page it is on (`referrerPolicy`). Width and height come from the data, so
 * nothing jumps when it arrives. A picture that fails renders nothing at all; `usePhotoStatus` tells
 * the caller, who hides the frame or says that the picture could not be loaded.
 *
 * The caller also shows the credit, and for a licence other than the public domain a link to it.
 */
import { useSyncExternalStore, type CSSProperties } from "react"

import type { Photo, PhotoSize } from "@/data/photosSchema"

import { photoStatus, type PhotoStatus } from "./status"

/** How far one size of a photograph has come; `loading` while nobody has asked for it either. */
export const usePhotoStatus = (
	photo: Pick<Photo, "source">,
	size: PhotoSize,
): PhotoStatus => {
	const { url } = photo.source.sizes[size]
	return useSyncExternalStore(photoStatus.subscribe, () => photoStatus.get(url))
}

export interface PhotoImageProps {
	photo: Pick<Photo, "source">
	/** `thumb` for a card, `view` to look at, `full` for the largest there is. */
	size: PhotoSize
	/** From `photoText`; "" when the picture only repeats what stands beside it. */
	alt: string
	className?: string
	style?: CSSProperties
}

function PhotoImage({ photo, size, alt, className, style }: PhotoImageProps) {
	const { url, width, height } = photo.source.sizes[size]
	const status = usePhotoStatus(photo, size)
	if (status === "failed") return null
	return (
		<img
			// a new picture is a new element: the last one never stands in for it while it loads
			key={url}
			// before `src`, which starts the request
			referrerPolicy="no-referrer"
			loading="lazy"
			decoding="async"
			src={url}
			width={width}
			height={height}
			alt={alt}
			className={className}
			style={style}
			data-photo-status={status}
			onLoad={() => photoStatus.set(url, "loaded")}
			onError={() => photoStatus.set(url, "failed")}
		/>
	)
}

export default PhotoImage
