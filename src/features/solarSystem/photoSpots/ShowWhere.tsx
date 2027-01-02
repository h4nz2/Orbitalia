/**
 * "Show where" (#79), at the end of a card photograph's line: turns the world
 * to the photograph's place and opens its marker there. Nothing for a
 * photograph of no particular place, or on a world that has no markers. On a
 * phone held upright only at the sheet's full height (the styles): at half
 * the row has no room for a finger's button.
 */
import { Button } from "@mantine/core"
import { IconMapPin } from "@tabler/icons-react"

import type { Photo } from "@/data/photos"
import { useI18n } from "@/i18n"
import { Hint } from "@/primitives/hint"

import { showPhotoPlace, spotOfPhoto } from "./showPlace"

import classes from "./PhotoSpots.module.css"

const ShowWhere = ({ photo }: { photo: Photo }) => {
	const { t } = useI18n()
	if (spotOfPhoto(photo.id) === null) return null
	return (
		<span className={classes.where}>
			<Hint text={t("solarSystem.photoSpots.showWhereHint")}>
				<Button
					className={classes.whereButton}
					size="compact-xs"
					variant="light"
					color="orange"
					leftSection={<IconMapPin size={14} aria-hidden />}
					onClick={() => showPhotoPlace(photo.id)}
				>
					{t("solarSystem.photoSpots.showWhere")}
				</Button>
			</Hint>
		</span>
	)
}

export default ShowWhere
