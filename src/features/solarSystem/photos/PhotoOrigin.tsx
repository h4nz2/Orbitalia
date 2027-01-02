/** The line under a photograph: "Curiosity rover · Gale Crater · 15 April 2015" (#78). */
import { Fragment, type ReactNode } from "react"

import type { Photo } from "@/data/photos"
import { usePhotoOrigin } from "@/i18n/photos"

import classes from "./Photos.module.css"

const PhotoOrigin = ({ photo }: { photo: Photo }) => {
	const { who, where, when } = usePhotoOrigin(photo)
	const parts: [string, ReactNode][] = [
		["who", who.name],
		...(where === undefined
			? []
			: [["where", where.name] satisfies [string, ReactNode]]),
		...(when === undefined
			? []
			: [
					[
						"when",
						<time key="when" dateTime={when.dateTime}>
							{when.text}
						</time>,
					] satisfies [string, ReactNode],
				]),
	]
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
