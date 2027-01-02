import { useEffect, useLayoutEffect, useState } from "react"
import { useSearch } from "@tanstack/react-router"

import { useScaleStore } from "@/store/scale"
import { useSpacecraftStore } from "@/store/spacecraft"
import { craftFlownTo, craftOverView } from "@/store/urlSync"
import { withoutSteps } from "@/store/viewHistory"

import { showCraft } from "./facts"
import { loadTrajectories } from "./trajectories"

/**
 * `?craft=voyager1` (the help page's "try it" link, #43): selects that
 * spacecraft (#35) on arrival and flies to it once its trajectory has loaded.
 * Like `?light=`, only an instruction: the URL mirror drops it, so a reload
 * or a shared view does not fly anywhere by itself. With `follow=true` (#57)
 * it is the view itself, which the URL sync opens (src/store/urlSync.ts).
 *
 * Beside `photo`, in a link that says where the camera is, it is the card the
 * photograph is on (#82): the craft is only chosen and nothing flies. Render
 * this after TourSync: opening on a stop selects the stop's own world.
 */
const CraftLink = () => {
	const flownTo = useSearch({ from: "/solar_system", select: craftFlownTo })
	const over = useSearch({ from: "/solar_system", select: craftOverView })
	// read once, on arrival: the URL mirror drops `craft` at once, long before
	// the trajectories have loaded
	const [requested] = useState(flownTo)
	const [chosen] = useState(over)
	useLayoutEffect(() => {
		if (chosen !== null) useSpacecraftStore.getState().selectCraft(chosen)
	}, [chosen])
	useEffect(() => {
		if (requested === null) return
		let live = true
		void loadTrajectories().then(() => {
			// arriving on a link is not a step of the view history (#46)
			if (live) {
				withoutSteps(() => showCraft(requested, useScaleStore.getState().scale))
			}
		})
		return () => {
			live = false
		}
	}, [requested])
	return null
}

export default CraftLink
