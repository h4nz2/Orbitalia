/**
 * A card's photographs, unfolded (#78): one picture with its title, who took
 * it, where and when, and its sentences; tabs for the groups ("Photographs of
 * Mars", "Seen from Mars", on a spacecraft's card "Taken by Voyager 1";
 * ./groups.ts) and a row of small pictures for the rest of the group. On a phone held upright the picture comes first, so the
 * sheet at half shows it with its title and its line, and arrows on it turn
 * through all the card's photographs; the rest waits below, at full.
 *
 * Which photograph is on show is `@/store/photos`'s to know.
 */
import { useEffect, useLayoutEffect, useMemo, useState } from "react"
import { ActionIcon, SegmentedControl } from "@mantine/core"
import {
	IconArrowsMaximize,
	IconChevronLeft,
	IconChevronRight,
} from "@tabler/icons-react"

import { useUprightPhone } from "@/hooks/useSizeClass"
import { useI18n } from "@/i18n"
import { photoSubjectName, usePhotoText } from "@/i18n/photos"
import { Hint } from "@/primitives/hint"
import { photoToShow, usePhotosStore } from "@/store/photos"
import type { Photo } from "@/data/photos"

import ShowWhere from "../photoSpots/ShowWhere"
import { wayOut } from "../ui/OverviewButton"
import {
	allPhotographs,
	groupOf,
	stepPhotograph,
	type PhotoGroup,
} from "./groups"
import { isShownAlone, namesLicence } from "./licence"
import LicenceLink from "./LicenceLink"
import PhotoFrame from "./PhotoFrame"
import PhotoLightbox from "./PhotoLightbox"
import PhotoOrigin from "./PhotoOrigin"
import PhotoRow from "./PhotoRow"

import classes from "./Photos.module.css"

export interface PhotoSectionProps {
	/** The card's subject, as the catalogue names it. */
	subject: string
	/** At least one group, none of them empty. */
	groups: readonly PhotoGroup[]
}

const PhotoSection = ({ subject, groups }: PhotoSectionProps) => {
	const photographs = useMemo(() => allPhotographs(groups), [groups])
	const ids = useMemo(() => photographs.map(({ id }) => id), [photographs])
	const id = usePhotosStore((state) => photoToShow(subject, ids, state))
	const wanted = usePhotosStore((state) => state.wanted)
	useLayoutEffect(() => {
		if (id !== undefined) usePhotosStore.getState().show(subject, id)
	}, [subject, id, wanted])
	useEffect(() => () => usePhotosStore.getState().hide(subject), [subject])
	const photo = photographs.find((one) => one.id === id)
	return photo === undefined ? null : (
		<Shown
			subject={subject}
			groups={groups}
			photographs={photographs}
			photo={photo}
		/>
	)
}

interface ShownProps extends PhotoSectionProps {
	photographs: readonly Photo[]
	photo: Photo
}

const Shown = ({ subject, groups, photographs, photo }: ShownProps) => {
	const i18n = useI18n()
	const { t } = i18n
	const text = usePhotoText(photo)
	const upright = useUprightPhone()
	const [larger, setLarger] = useState(false)
	// the tab pressed last: a photograph may be in two groups
	const [chosen, setChosen] = useState<string | null>(null)
	const group = groupOf(groups, photo.id, chosen)
	if (group === undefined)
		throw new Error(`photographs: "${photo.id}" is in no group`)
	const name = photoSubjectName(subject, i18n)
	const show = (next: Photo | undefined) => {
		if (next !== undefined) usePhotosStore.getState().show(subject, next.id)
	}
	const alone = isShownAlone(photo)

	const tabs = groups.length > 1 && (
		<SegmentedControl
			className={classes.tabs}
			fullWidth
			size="xs"
			radius="md"
			color="orange"
			aria-label={t("solarSystem.photos.tabs")}
			value={group.id}
			onChange={(value) => {
				setChosen(value)
				show(groups.find(({ id }) => id === value)?.photographs[0])
			}}
			data={groups.map(({ id, label }) => ({ value: id, label }))}
			// a tab is an input, which the way out leaves its keys: Escape leaves the world here too
			onKeyDown={(event) => {
				if (event.key === "Escape") wayOut()
			}}
		/>
	)
	const arrow = (step: 1 | -1) => (
		<ActionIcon
			className={step < 0 ? classes.previous : classes.next}
			variant="transparent"
			color="gray"
			size="lg"
			aria-label={t(
				step < 0 ? "solarSystem.photos.previous" : "solarSystem.photos.next",
			)}
			onClick={() => show(stepPhotograph(photographs, photo.id, step))}
		>
			{step < 0 ? <IconChevronLeft /> : <IconChevronRight />}
		</ActionIcon>
	)

	return (
		<div
			className={classes.section}
			role="group"
			aria-label={t("solarSystem.photos.section", {
				subjectId: subject,
				name,
			})}
			data-card-details
			data-testid="card-photographs"
		>
			{!upright && tabs}
			<PhotoFrame
				photo={photo}
				text={text}
				size="view"
				className={classes.cardFrame}
			>
				{!alone && (
					<span className={classes.short} data-testid="photo-short-credit">
						{photo.short}
					</span>
				)}
				<Hint text={t("solarSystem.photos.hint.larger")}>
					<ActionIcon
						className={classes.larger}
						variant="transparent"
						color="gray"
						size="lg"
						aria-label={t("solarSystem.photos.larger")}
						onClick={() => setLarger(true)}
						data-testid="photo-larger"
					>
						<IconArrowsMaximize size={18} />
					</ActionIcon>
				</Hint>
				{upright && photographs.length > 1 && (
					<>
						{arrow(-1)}
						{arrow(1)}
						<span className={classes.place} data-testid="photo-place">
							{t("solarSystem.photos.place", {
								n: photographs.indexOf(photo) + 1,
								total: photographs.length,
							})}
						</span>
					</>
				)}
			</PhotoFrame>
			{/* nothing over a share-alike picture: its credit stands right under it */}
			{alone && (
				<p className={classes.credits}>
					<span data-testid="photo-short-credit">{photo.short}</span>
					{" · "}
					<LicenceLink photo={photo} />
				</p>
			)}
			<h3 className={classes.title} aria-live="polite">
				{text.title}
			</h3>
			<div className={classes.about}>
				<PhotoOrigin photo={photo} card={subject} />
				<ShowWhere photo={photo} />
			</div>
			<p className={classes.caption} data-testid="photo-caption">
				{text.caption}
			</p>
			{photo.kind === "dot" && (
				<p className={classes.dot} data-testid="photo-dot">
					{t("solarSystem.photos.dot", {
						subjectId: photo.subject,
						name: photoSubjectName(photo.subject, i18n),
					})}
				</p>
			)}
			{!alone && namesLicence(photo) && (
				<p className={classes.credits}>
					{t("solarSystem.photos.licence")} <LicenceLink photo={photo} />
				</p>
			)}
			{upright && tabs}
			{group.photographs.length > 1 && (
				<PhotoRow group={group} current={photo.id} onChoose={show} />
			)}
			<PhotoLightbox
				photo={photo}
				text={text}
				card={subject}
				opened={larger}
				onClose={() => setLarger(false)}
			/>
		</div>
	)
}

export default PhotoSection
