/**
 * A spacecraft's name as the way to it (#82): chooses it as the spacecraft list
 * does, so its card opens, the layer shows it and Back returns here. For the
 * line under a photograph one of the ten craft took, wherever that line stands.
 */
import { UnstyledButton } from "@mantine/core"

import { useI18n } from "@/i18n"
import { Hint } from "@/primitives/hint"
import { useScaleStore } from "@/store/scale"

import { showCraft } from "../spacecraft/facts"

import classes from "./Photos.module.css"

export interface CraftNameProps {
	craftId: string
	name: string
	/** After the craft was chosen: for a line whose own panel would cover its card (#79). */
	onChosen?: () => void
}

const CraftName = ({ craftId, name, onChosen }: CraftNameProps) => {
	const { t } = useI18n()
	return (
		<Hint text={t("solarSystem.photos.hint.craft")}>
			<UnstyledButton
				className={classes.craft}
				data-photo-craft={craftId}
				onClick={() => {
					showCraft(craftId, useScaleStore.getState().scale)
					onChosen?.()
				}}
			>
				{name}
			</UnstyledButton>
		</Hint>
	)
}

export default CraftName
