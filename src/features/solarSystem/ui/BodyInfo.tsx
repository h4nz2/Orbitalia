/**
 * The focused view's card (#16): the selected body (else the body the view is
 * on), its name and tagline, an authored comparison (with the way to the
 * walk on the school field where the walk has the body, #48), the headline facts
 * (comparative first: "11 Earths wide", with the exact number beside it), a
 * link into its dictionary entry, and a close button that leaves the camera
 * where it is (the way back to the overview is the home button). With
 * nothing to show (the overview, a free view) it tells a first-time visitor
 * that the planets can be clicked. The card starts small, name and one
 * sentence (#42), and its facts unfold on demand, so it never buries the scene.
 * A world that has been photographed shows it beside its name (#78): the small
 * picture unfolds its photographs in place of the facts.
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from "react"
import { ActionIcon, Anchor, Button, CloseButton } from "@mantine/core"
import {
	IconChevronDown,
	IconChevronUp,
	IconHandClick,
	IconScale,
	IconWalk,
} from "@tabler/icons-react"
import { Link, useNavigate } from "@tanstack/react-router"

import { compareSearchFor } from "@/features/compare/links"
import { isWalkFocusId } from "@/features/solarWalk/search"

import { bodyById } from "@/data"
import { useUprightPhone } from "@/hooks/useSizeClass"
import { useI18n } from "@/i18n"
import { useBodyText } from "@/i18n/bodies"
import { useHudStore } from "@/store/hud"
import { useSimStore } from "@/store/sim"

import NoPhotographNote from "../photos/NoPhotographNote"
import PhotoSection from "../photos/PhotoSection"
import PhotoThumb from "../photos/PhotoThumb"
import { useCardPhotographs } from "../photos/useCardPhotographs"
import BodyRecording from "../sound/BodyRecording"
import {
	SmallBodiesLegend,
	SmallBodyNotes,
} from "../smallBodies/SmallBodyNotes"

import { headlineFacts } from "./bodyFacts"
import { cardBodyId } from "./cardBody"
import { dictionaryEntry } from "./dictionaryEntry"
import MoonSystem from "./MoonSystem"
import WorldSurfaceNote from "./WorldSurfaceNote"

import classes from "./BodyInfo.module.css"

// the body the card is about (pure, for the swipe's sake too, #62)
export { cardBodyId }

/**
 * "Compare with…" (#24): the body beside its first partner at true relative
 * size, measured at the moment on screen. In the card's header, so it is one
 * click away however long the facts are and while a phone folds them away.
 */
const CompareButton = ({ bodyId }: { bodyId: string }) => {
	const { t } = useI18n()
	const navigate = useNavigate()
	// a phone held upright (#62): the short word, so the world's name keeps its room
	const upright = useUprightPhone()
	const label = t(
		upright ? "solarSystem.card.compareShort" : "solarSystem.card.compare",
	)
	return (
		<Button
			className={classes.compare}
			variant="light"
			color="orange"
			size="compact-sm"
			leftSection={<IconScale size={16} />}
			// beside a long name on a narrow phone only the scales are left of it
			aria-label={label}
			// the quick look (#44) points at it
			data-spot="compare"
			onClick={() =>
				void navigate({
					to: "/compare",
					search: compareSearchFor(bodyId, useSimStore.getState()),
				})
			}
		>
			{label}
		</Button>
	)
}

/**
 * Under the comparison (#48): the same idea taken outside, the walk opened on
 * this body's line (`/solar_walk?focus=<id>`); only for the bodies the walk
 * has (the Sun, the planets, their big moons).
 */
const WalkLink = ({ bodyId }: { bodyId: string }) => {
	const { t } = useI18n()
	if (!isWalkFocusId(bodyId)) return null
	return (
		<Anchor
			className={classes.walk}
			size="sm"
			data-testid="card-walk"
			renderRoot={(props) => (
				<Link {...props} to="/solar_walk" search={{ focus: bodyId }} />
			)}
		>
			<IconWalk size={16} aria-hidden className={classes.walkIcon} />
			<span>{t("solarSystem.card.walk", { bodyId })}</span>
		</Anchor>
	)
}

/**
 * A phone held upright (#62): the tagline sits under the name beside the
 * card's buttons when both fit there on one line each; else it takes a line
 * of its own across the card, under the name and the buttons
 * (`data-tagline="under"`), so it never wraps word by word beside Compare
 * (German at the simple level). A name too wide for its room beside the small
 * picture (#78) takes the word of Compare too, which keeps its scales
 * (`data-compare="icon"`). Measured, not guessed: it follows the words, the
 * language and the screen.
 */
function useTaglinePlace(
	upright: boolean,
	words: string,
): React.RefObject<HTMLElement | null> {
	const header = useRef<HTMLElement>(null)
	useLayoutEffect(() => {
		const element = header.current
		if (element === null) return
		if (!upright) {
			element.removeAttribute("data-tagline")
			element.removeAttribute("data-compare")
			return
		}
		/** One line's width of `text`, as laid out now. */
		const natural = (text: HTMLElement): number => {
			const { whiteSpace, width } = text.style
			text.style.whiteSpace = "nowrap"
			text.style.width = "max-content"
			const px = text.getBoundingClientRect().width
			text.style.whiteSpace = whiteSpace
			text.style.width = width
			return px
		}
		const place = () => {
			const title = element.querySelector<HTMLElement>("[data-card-title]")
			const name = element.querySelector<HTMLElement>("h2")
			const tagline = element.querySelector<HTMLElement>("p")
			if (title === null || name === null || tagline === null) return
			const gap = parseFloat(getComputedStyle(element).columnGap) || 0
			const room = (): number => {
				let buttons = 0
				for (const child of element.children)
					if (child !== title)
						buttons += child.getBoundingClientRect().width + gap
				return element.getBoundingClientRect().width - buttons
			}
			element.removeAttribute("data-compare")
			if (natural(name) > room()) element.dataset.compare = "icon"
			const under = Math.max(natural(name), natural(tagline)) > room()
			if ((element.dataset.tagline === "under") !== under)
				element.dataset.tagline = under ? "under" : "beside"
		}
		place()
		// the width only: the header's own height follows from the choice
		let width = element.clientWidth
		const observer = new ResizeObserver(() => {
			if (element.clientWidth === width) return
			width = element.clientWidth
			place()
		})
		observer.observe(element)
		return () => observer.disconnect()
	}, [upright, words])
	return header
}

const ClickHint = () => {
	const { t } = useI18n()
	return (
		<p className={classes.hint} data-testid="click-hint">
			<IconHandClick size={18} aria-hidden="true" />
			{t("solarSystem.pick.hint")}
		</p>
	)
}

const BodyCard = ({ bodyId }: { bodyId: string }) => {
	const i18n = useI18n()
	const { t } = i18n
	const text = useBodyText(bodyId)
	const body = bodyById.get(bodyId)
	const facts = useMemo(
		() => (body === undefined ? [] : headlineFacts(body, i18n)),
		[body, i18n],
	)
	// starts small (#42): name and one sentence; the viewer's choice holds from body to body
	const photographs = useCardPhotographs(bodyId)
	const { section } = photographs
	const open = section !== null
	const setSection = useHudStore((state) => state.setCardSection)
	const upright = useUprightPhone()
	// measured again when the words change, and when the small picture comes or goes
	const headerRef = useTaglinePlace(
		upright,
		`${text.name}|${text.tagline}|${photographs.portrait?.id ?? ""}|${String(section === "photographs")}`,
	)
	if (body === undefined) return null
	const entry = dictionaryEntry(body.id)
	const story = text.comparisons[0]
	const close = t("solarSystem.card.close")
	// the camera stays: the selection goes and the focused body's card stays closed
	const onClose = () => {
		const sim = useSimStore.getState()
		sim.select(null)
		const { view } = useSimStore.getState()
		useHudStore
			.getState()
			.setCardClosedFor(view.kind === "body" ? view.id : null)
	}
	const toggle = t(
		section === "photographs"
			? "solarSystem.photos.fold"
			: open
				? "solarSystem.card.hideFacts"
				: "solarSystem.card.showFacts",
	)

	return (
		<section
			className={classes.root}
			aria-label={t("solarSystem.info.label")}
			data-testid="body-card"
			data-card-body={body.id}
			data-card-section={section ?? undefined}
			data-sheet-folds
		>
			<header className={classes.header} ref={headerRef}>
				<PhotoThumb subject={body.id} {...photographs} />
				<div className={classes.title} data-card-title>
					<h2 className={classes.name}>{text.name}</h2>
					<p className={classes.tagline}>{text.tagline}</p>
				</div>
				<CompareButton bodyId={body.id} />
				<ActionIcon
					className={classes.toggle}
					variant="subtle"
					color="gray"
					size="lg"
					aria-label={toggle}
					aria-expanded={open}
					title={toggle}
					data-testid="card-toggle"
					onClick={() => setSection(open ? null : "facts")}
				>
					{open ? <IconChevronUp size={18} /> : <IconChevronDown size={18} />}
				</ActionIcon>
				<CloseButton
					size="lg"
					aria-label={close}
					title={close}
					data-testid="card-close"
					data-sheet-close
					onClick={onClose}
				/>
			</header>
			{section === "photographs" && (
				<PhotoSection subject={body.id} groups={photographs.groups} />
			)}
			{section === "facts" && (
				<div className={classes.details} data-card-details>
					{story !== undefined && (
						<>
							<p className={classes.story}>{story}</p>
							<WalkLink bodyId={body.id} />
						</>
					)}
					<BodyRecording bodyId={body.id} />
					<MoonSystem body={body} />
					<dl className={classes.facts}>
						{facts.map((fact) => (
							<div key={fact.key} className={classes.fact} data-fact={fact.key}>
								<dt className={classes.label}>{fact.label}</dt>
								<dd className={classes.comparison}>
									{fact.comparison}
									{fact.value !== null && (
										<span className={classes.value}>{fact.value}</span>
									)}
								</dd>
							</div>
						))}
					</dl>
					<SmallBodyNotes body={body} />
					{entry !== null && (
						<Anchor
							className={classes.more}
							size="sm"
							renderRoot={(props) => (
								<Link
									{...props}
									to="/solar_dictionary"
									search={{ entity: entry === 0 ? undefined : entry }}
								/>
							)}
						>
							{t("solarSystem.card.dictionary")} →
						</Anchor>
					)}
					<WorldSurfaceNote body={body} />
					<NoPhotographNote body={body} />
				</div>
			)}
		</section>
	)
}

/**
 * The card of the selected or focused body, else the click hint; nothing while
 * the viewer has closed the focused body's card and selected nothing since.
 */
const BodyInfo = () => {
	const bodyId = useSimStore(cardBodyId)
	const selectedId = useSimStore((state) => state.selectedId)
	const closedFor = useHudStore((state) => state.cardClosedFor)
	const closed =
		closedFor !== null && closedFor === bodyId && selectedId === null
	// another body, or this one clicked again, brings the card back
	useEffect(() => {
		if (closedFor !== null && !closed)
			useHudStore.getState().setCardClosedFor(null)
	}, [closedFor, closed])
	if (closed) return null
	return bodyId === null ? (
		<>
			<ClickHint />
			<SmallBodiesLegend />
		</>
	) : (
		<BodyCard key={bodyId} bodyId={bodyId} />
	)
}

export default BodyInfo
