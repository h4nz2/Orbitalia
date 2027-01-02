/**
 * Why a world's card has no photographs (#78), one quiet line at the foot of its
 * facts beside where its surface comes from: nobody has photographed it up
 * close, or no picture of it is free to show. Nothing while nobody has looked
 * for one yet.
 */
import type { Body } from "@/data"
import { noPhotoReason } from "@/data/photos"
import { useI18n } from "@/i18n"
import { useBodyName } from "@/i18n/bodies"
import { usePhotosReady } from "@/i18n/photos"

import classes from "../ui/MoonSystem.module.css"

const NoPhotographNote = ({ body }: { body: Body }) => {
	const { t } = useI18n()
	const name = useBodyName()
	const reason = usePhotosReady() ? noPhotoReason(body.id) : undefined
	if (reason === undefined) return null
	return (
		<p
			className={classes.surface}
			data-testid="no-photograph-note"
			data-reason={reason}
		>
			{t(
				reason === "never-photographed"
					? "solarSystem.photos.none.never"
					: "solarSystem.photos.none.notFree",
				{ subjectId: body.id, name: name(body.id) },
			)}
		</p>
	)
}

export default NoPhotographNote
