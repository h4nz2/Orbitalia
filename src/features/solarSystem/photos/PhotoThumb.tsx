/**
 * The small picture on a card (#78): a photograph of the real thing beside its
 * name, with a camera and how many there are. It opens the card's photographs
 * and folds them again.
 */
import { UnstyledButton } from "@mantine/core"
import { IconCamera } from "@tabler/icons-react"

import { useI18n } from "@/i18n"
import { photoSubjectName } from "@/i18n/photos"
import { Hint } from "@/primitives/hint"
import { PhotoImage, photoFit } from "@/primitives/photo"

import { isShownAlone } from "./licence"
import type { CardPhotographs } from "./useCardPhotographs"

import classes from "./Photos.module.css"

export interface PhotoThumbProps extends Pick<
	CardPhotographs,
	"portrait" | "count" | "section" | "toggle"
> {
	/** The card's subject, as the catalogue names it. */
	subject: string
}

const PhotoThumb = ({
	subject,
	portrait,
	count,
	section,
	toggle,
}: PhotoThumbProps) => {
	const i18n = useI18n()
	const { t } = i18n
	if (portrait === undefined) return null
	return (
		// a box of its own: the card's header measures and places its children
		<div className={classes.opener} data-card-photos>
			<Hint text={t("solarSystem.photos.hint.open")}>
				<UnstyledButton
					className={classes.open}
					aria-label={t("solarSystem.photos.open", {
						subjectId: subject,
						name: photoSubjectName(subject, i18n),
						count,
					})}
					aria-expanded={section === "photographs"}
					data-testid="card-photos"
					data-alone={isShownAlone(portrait) || undefined}
					onClick={toggle}
				>
					<PhotoImage
						photo={portrait}
						size="thumb"
						alt=""
						className={classes.openPicture}
						style={photoFit(portrait)}
					/>
					<span className={classes.badge} aria-hidden>
						<IconCamera size={11} />
						{i18n.number(count)}
					</span>
				</UnstyledButton>
			</Hint>
		</div>
	)
}

export default PhotoThumb
