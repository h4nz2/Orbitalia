/**
 * One photograph in a box of any shape (#78): cropped around its focus or whole
 * on black, with its marks (the ring around Earth in Mars's evening sky) where
 * they lie in the picture as it is shown. A picture that cannot be loaded says
 * so, and can be asked for again. What lies over it (credit, buttons) are the
 * children.
 */
import type { ReactNode } from "react"
import { Button } from "@mantine/core"
import { useElementSize } from "@mantine/hooks"

import type { Photo, PhotoSize } from "@/data/photos"
import { useI18n } from "@/i18n"
import type { PhotoText } from "@/i18n/photos"
import {
	PhotoImage,
	photoFit,
	photoStatus,
	usePhotoStatus,
} from "@/primitives/photo"

import { MARK_PX, markPlace, pictureRect } from "./frame"
import { isShownAlone } from "./licence"

import classes from "./Photos.module.css"

export interface PhotoFrameProps {
	photo: Photo
	text: PhotoText
	/** `full` shows the `view` picture until the large one is here, and instead of it if it fails. */
	size: Exclude<PhotoSize, "thumb">
	/** Show all of it, also of a picture that may be cropped. */
	whole?: boolean
	className?: string
	children?: ReactNode
}

const PhotoFrame = ({
	photo,
	text,
	size,
	whole = false,
	className,
	children,
}: PhotoFrameProps) => {
	const { t } = useI18n()
	const { ref, width, height } = useElementSize()
	const view = usePhotoStatus(photo, "view")
	const full = usePhotoStatus(photo, "full")
	const { url, ...pixels } = photo.source.sizes.view
	// the largest one there is may be the same file
	const large = size === "full" && photo.source.sizes.full.url !== url
	const failed = view === "failed" && (!large || full === "failed")
	const shown: Pick<Photo, "fit" | "focus"> = whole ? { fit: "whole" } : photo
	const style = photoFit(shown)
	const box = { width, height }
	const rect = pictureRect(pixels, shown, box)
	return (
		<div
			ref={ref}
			className={[classes.frame, className].filter(Boolean).join(" ")}
			data-photo={photo.id}
			data-fit={shown.fit}
			data-alone={isShownAlone(photo) || undefined}
		>
			{failed ? (
				<div className={classes.failed} role="status">
					{t("solarSystem.photos.failed")}
					<Button
						size="compact-sm"
						variant="light"
						color="orange"
						onClick={() =>
							photoStatus.retry([url, photo.source.sizes.full.url])
						}
					>
						{t("solarSystem.photos.retry")}
					</Button>
				</div>
			) : (
				<>
					<PhotoImage
						photo={photo}
						size="view"
						// one picture, one description: the large one's once it is here
						alt={large && full === "loaded" ? "" : text.alt}
						className={classes.picture}
						style={style}
					/>
					{large && (
						<PhotoImage
							photo={photo}
							size="full"
							alt={full === "loaded" ? text.alt : ""}
							className={classes.picture}
							style={style}
						/>
					)}
					{width > 0 &&
						text.marks.map((mark) => {
							const place = markPlace(mark, rect, box)
							return (
								place !== null && (
									<span
										key={mark.key}
										className={classes.mark}
										style={{
											left: place.left,
											top: place.top,
											width: MARK_PX,
											height: MARK_PX,
										}}
										data-mark={mark.key}
										data-name={place.name}
										data-align={place.align}
									>
										<span className={classes.markName}>{mark.name}</span>
									</span>
								)
							)
						})}
				</>
			)}
			{children}
		</div>
	)
}

export default PhotoFrame
