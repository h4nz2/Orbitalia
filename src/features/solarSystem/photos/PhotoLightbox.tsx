/**
 * One photograph as large as the screen allows (#78): all of it, with its
 * title and sentences, who took it, the agency's full credit, its licence and
 * the way to its own page. A modal: Escape closes it and the focus goes back to
 * the button that opened it.
 */
import { Anchor, Modal } from "@mantine/core"
import { IconExternalLink } from "@tabler/icons-react"

import type { Photo } from "@/data/photos"
import { usePhone } from "@/hooks/useSizeClass"
import { useI18n } from "@/i18n"
import type { PhotoText } from "@/i18n/photos"

import LicenceLink from "./LicenceLink"
import PhotoFrame from "./PhotoFrame"
import PhotoOrigin from "./PhotoOrigin"

import classes from "./Photos.module.css"

export interface PhotoLightboxProps {
	photo: Photo
	text: PhotoText
	/** The subject of the card it is opened from. */
	card: string
	opened: boolean
	onClose: () => void
}

const PhotoLightbox = ({
	photo,
	text,
	card,
	opened,
	onClose,
}: PhotoLightboxProps) => {
	const { t } = useI18n()
	const phone = usePhone()
	return (
		<Modal
			opened={opened}
			onClose={onClose}
			title={text.title}
			size="min(96vw, 110rem)"
			yOffset="2dvh"
			fullScreen={phone}
			closeButtonProps={{ "aria-label": t("solarSystem.photos.closeLarger") }}
			classNames={{
				content: classes.lightbox,
				title: classes.lightboxTitle,
				body: classes.lightboxBody,
			}}
			// the scene's hotkeys (the arrows fly to another world) must not fire under the picture
			onKeyDown={(event) => {
				if (event.key !== "Escape") event.stopPropagation()
			}}
			data-testid="photo-lightbox"
		>
			<PhotoFrame
				photo={photo}
				text={text}
				size="full"
				whole
				className={classes.lightboxFrame}
			/>
			<div className={classes.lightboxText}>
				<p className={classes.caption}>{text.caption}</p>
				<PhotoOrigin photo={photo} card={card} />
				<p className={classes.credits}>
					<span data-testid="photo-credit">
						{t("solarSystem.photos.credit", { credit: photo.credit })}
					</span>
					{" · "}
					<LicenceLink photo={photo} />
					{" · "}
					<Anchor
						inherit
						href={photo.source.page}
						target="_blank"
						rel="noreferrer"
						data-testid="photo-page"
					>
						{t("solarSystem.photos.page", {
							agency: photo.source.library.startsWith("nasa") ? "nasa" : "esa",
						})}{" "}
						<IconExternalLink size={13} aria-hidden />
					</Anchor>
				</p>
			</div>
		</Modal>
	)
}

export default PhotoLightbox
