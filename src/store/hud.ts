/**
 * The quiet interface (#42; docs/ARCHITECTURE.md, "HUD layout"): the state of
 * the solar system's HUD itself, not of the scene.
 *
 * - `panel`: the dock's own panels (Layers, Scale, the spacecraft list). The
 *   tools with a store of their own (light, birthday, sky tonight, hunt) keep
 *   their `open` flag there; `features/solarSystem/dock/exclusive.ts` keeps
 *   every docked panel, of either kind, to one at a time.
 * - `cardSection`: the card's one open section, the viewer's choice: its facts,
 *   its photographs (#78), or none (folded: the name and one sentence, how it
 *   starts). The choice holds from world to world while the page is open; a
 *   world without photographs shows its card folded and leaves the choice be.
 * - `cardPhotographs`: the card on screen has photographs to open (the card
 *   says so, `photos/useCardPhotographs.ts`).
 * - `cardExpanded`: a section is open right now. It follows from the two above;
 *   the phone's sheet rises and folds with it.
 * - `cardClosedFor`: the body whose card the viewer closed; the camera stays
 *   put and the card stays away until another body is focused or selected.
 * - `cameraMoving`: the camera is being dragged, zoomed or flown right now;
 *   the secondary controls dim meanwhile (`camera/motion.ts` writes it).
 * - `sceneOn`: the scene has drawn its first frame (the camera rig sets it),
 *   so "at rest" means something (#62's gesture hint waits for it).
 *
 * Nothing here is in the URL: a link names a view, not how the controls sit.
 */
import { create } from "zustand"

/**
 * The dock's own panels; the other tools have their own stores. `tools` is
 * Tools as tiles, on a phone held upright (#62; elsewhere Tools is a menu).
 */
export type HudPanel = "layers" | "scale" | "spacecraft" | "tools"

/** What the card unfolds, one at a time. */
export type CardSection = "facts" | "photographs"

interface CardState {
	cardSection: CardSection | null
	cardPhotographs: boolean
	/** The section open last: what raising the phone's sheet unfolds again. */
	lastSection: CardSection
	cardExpanded: boolean
}

export interface HudState extends CardState {
	panel: HudPanel | null
	cardClosedFor: string | null
	cameraMoving: boolean
	sceneOn: boolean
	setPanel: (panel: HudPanel | null) => void
	/** Opens `panel`, or closes it when it is the one open. */
	togglePanel: (panel: HudPanel) => void
	/** Opens a section of the card in place of the one open, or folds the card (null). */
	setCardSection: (section: CardSection | null) => void
	/** Folds the card, or unfolds it on the section it showed last (the phone's sheet, moved). */
	setCardExpanded: (expanded: boolean) => void
	setCardPhotographs: (has: boolean) => void
	/** The photographs cannot be shown: no longer the choice, nor what raising the sheet unfolds. */
	giveUpPhotographs: () => void
	setCardClosedFor: (id: string | null) => void
	setCameraMoving: (moving: boolean) => void
	setSceneOn: (on: boolean) => void
}

/** The section on show when the choice is `section`; null: the card is folded. */
export const openSection = (
	section: CardSection | null,
	photographs: boolean,
): CardSection | null =>
	section === "photographs" && !photographs ? null : section

const withExpanded = (
	card: Omit<CardState, "cardExpanded">,
): Partial<HudState> => ({
	...card,
	cardExpanded: openSection(card.cardSection, card.cardPhotographs) !== null,
})

export const useHudStore = create<HudState>()((set, get) => ({
	panel: null,
	cardSection: null,
	cardPhotographs: false,
	lastSection: "facts",
	cardExpanded: false,
	cardClosedFor: null,
	cameraMoving: false,
	sceneOn: false,
	setPanel: (panel) => set({ panel }),
	togglePanel: (panel) => set({ panel: get().panel === panel ? null : panel }),
	setCardSection: (cardSection) => {
		const { cardPhotographs, lastSection } = get()
		set(
			withExpanded({
				cardSection,
				cardPhotographs,
				lastSection: cardSection ?? lastSection,
			}),
		)
	},
	setCardExpanded: (expanded) => {
		const { cardPhotographs, lastSection, setCardSection } = get()
		setCardSection(
			expanded ? (openSection(lastSection, cardPhotographs) ?? "facts") : null,
		)
	},
	setCardPhotographs: (cardPhotographs) => {
		const { cardSection, lastSection } = get()
		if (get().cardPhotographs !== cardPhotographs)
			set(withExpanded({ cardSection, cardPhotographs, lastSection }))
	},
	giveUpPhotographs: () => {
		const { cardSection, cardPhotographs } = get()
		set(
			withExpanded({
				cardSection: cardSection === "photographs" ? null : cardSection,
				cardPhotographs,
				lastSection: "facts",
			}),
		)
	},
	setCardClosedFor: (cardClosedFor) => {
		if (get().cardClosedFor !== cardClosedFor) set({ cardClosedFor })
	},
	setCameraMoving: (cameraMoving) => {
		if (get().cameraMoving !== cameraMoving) set({ cameraMoving })
	},
	setSceneOn: (sceneOn) => {
		if (get().sceneOn !== sceneOn) set({ sceneOn })
	},
}))

export default useHudStore
