/**
 * The row of small pictures under the photograph (#78), the one on show ringed.
 * A radio group: one stop for Tab, the arrow keys move along it and choose.
 * Window listeners of the arrows leave such a widget alone (`ARROW_WIDGETS` in
 * ui/keyboard.ts) or never hear of them, so they do not fly to another world.
 * Longer than the card, the row scrolls sideways (on a phone that finger moves
 * the row, not the worlds).
 */
import { useLayoutEffect, useRef, type KeyboardEvent } from "react"
import { UnstyledButton } from "@mantine/core"
import { IconPhotoOff } from "@tabler/icons-react"

import type { Photo } from "@/data/photos"
import { useI18n } from "@/i18n"
import { photoText } from "@/i18n/photos"
import { PhotoImage, photoFit, usePhotoStatus } from "@/primitives/photo"

import { keyTarget, type PhotoGroup } from "./groups"

import classes from "./Photos.module.css"

export interface PhotoRowProps {
	group: PhotoGroup
	/** the photograph on show */
	current: string
	onChoose: (photo: Photo) => void
}

const SmallPicture = ({ photo }: { photo: Photo }) =>
	usePhotoStatus(photo, "thumb") === "failed" ? (
		<IconPhotoOff size={18} aria-hidden />
	) : (
		<PhotoImage
			photo={photo}
			size="thumb"
			alt=""
			className={classes.picture}
			style={photoFit(photo)}
		/>
	)

const PhotoRow = ({ group, current, onChoose }: PhotoRowProps) => {
	const i18n = useI18n()
	const row = useRef<HTMLDivElement>(null)
	const button = (id: string) =>
		row.current?.querySelector<HTMLElement>(`[data-photo-choice="${id}"]`)

	// the one on show in view: the row itself scrolls, never the card or the sheet round it
	useLayoutEffect(() => {
		const element = row.current
		const item = button(current)
		if (element === null || item == null) return
		const left = item.offsetLeft - element.offsetLeft
		const right = left + item.offsetWidth
		if (left < element.scrollLeft) element.scrollLeft = left
		else if (right > element.scrollLeft + element.clientWidth)
			element.scrollLeft = right - element.clientWidth
	}, [current, group])

	const onKeyDown = (event: KeyboardEvent) => {
		if (event.ctrlKey || event.metaKey || event.altKey) return
		const target = keyTarget(event.key, group.photographs, current)
		if (target == null) return
		event.preventDefault()
		event.stopPropagation()
		onChoose(target)
		button(target.id)?.focus({ preventScroll: true })
	}

	return (
		// eslint-disable-next-line jsx-a11y-x/interactive-supports-focus -- a radio group has its focus on the radio that is on, never on the group
		<div
			ref={row}
			className={classes.row}
			role="radiogroup"
			aria-label={group.label}
			onKeyDown={onKeyDown}
			data-testid="photo-row"
		>
			{group.photographs.map((photo) => {
				const on = photo.id === current
				return (
					<UnstyledButton
						key={photo.id}
						className={classes.choice}
						role="radio"
						aria-checked={on}
						aria-label={photoText(photo, i18n).title}
						tabIndex={on ? 0 : -1}
						onClick={() => onChoose(photo)}
						data-photo-choice={photo.id}
					>
						<SmallPicture photo={photo} />
					</UnstyledButton>
				)
			})}
		</div>
	)
}

export default PhotoRow
