/**
 * The line under a photograph: "Curiosity rover · Gale Crater · 15 April 2015"
 * (#78). One of the app's own spacecraft is a link to it (#82), except on its
 * own card, where the line names the world instead: "Voyager 1 · Earth · 14
 * February 1990".
 */
import { Fragment, type ReactNode } from "react"

import { craftSubject, type Photo } from "@/data/photos"
import { useI18n } from "@/i18n"
import { photoSubjectName, usePhotoOrigin } from "@/i18n/photos"

import CraftName from "./CraftName"
import { worldToName } from "./groups"

import classes from "./Photos.module.css"

export interface PhotoOriginProps {
	photo: Photo
	/** The subject of the card it is on, as the catalogue names it; the photograph's own by default. */
	card?: string
}

const PhotoOrigin = ({ photo, card = photo.subject }: PhotoOriginProps) => {
	const i18n = useI18n()
	const { who, where, when } = usePhotoOrigin(photo)
	const world = worldToName(photo, card)
	const parts: [string, ReactNode][] = []
	const taker =
		who.craftId === undefined || craftSubject(who.craftId) === card ? (
			who.name
		) : (
			<CraftName craftId={who.craftId} name={who.name} />
		)
	parts.push(["who", taker])
	if (world !== undefined) parts.push(["world", photoSubjectName(world, i18n)])
	if (where !== undefined) parts.push(["where", where.name])
	if (when !== undefined) {
		const day = <time dateTime={when.dateTime}>{when.text}</time>
		parts.push(["when", day])
	}
	return (
		<p className={classes.origin} data-testid="photo-origin">
			{parts.map(([key, part], i) => (
				<Fragment key={key}>
					{i > 0 && " · "}
					<span data-origin={key}>{part}</span>
				</Fragment>
			))}
		</p>
	)
}

export default PhotoOrigin
