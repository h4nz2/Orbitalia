import * as React from "react"

import gsap from "gsap"
import { type DefaultMantineColor, useMantineTheme } from "@mantine/core"

interface TransitionContext {
	timeline: gsap.core.Timeline
	setTimeline: React.Dispatch<React.SetStateAction<gsap.core.Timeline>>
	background: DefaultMantineColor
	setBackground: React.Dispatch<React.SetStateAction<DefaultMantineColor>>
}

const transitionContext = React.createContext<TransitionContext | null>(null)

const { Provider } = transitionContext
export interface GSAPTransitionProviderProps {
	children: React.ReactNode
}

const GSAPTransitionProvider: React.FC<GSAPTransitionProviderProps> = ({
	children,
}) => {
	const { primaryColor } = useMantineTheme()

	const [background, setBackground] =
		React.useState<DefaultMantineColor>(primaryColor)

	const [timeline, setTimeline] = React.useState(() =>
		gsap.timeline({ paused: true }),
	)

	const context: TransitionContext = {
		timeline,
		setTimeline,
		background,
		setBackground,
	}

	return <Provider value={context}>{children}</Provider>
}
export const useGSAPTransition = (): TransitionContext => {
	const context = React.useContext(transitionContext)
	if (context === null) {
		throw new Error("useGSAPTransition needs a GSAPTransitionProvider above it")
	}
	return context
}

export default GSAPTransitionProvider
