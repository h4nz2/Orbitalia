/**
 * The solar system Canvas (docs/ARCHITECTURE.md, "Rendering"). Creates the
 * SimFrame once and shares it below; SimClock is the only writer, everything
 * else reads it in its own useFrame. Effects (Bloom) arrive in Phase 6.
 * No three.js lights: the Sun lights every body through the sunlight model
 * (../lighting, docs/ARCHITECTURE.md, "Lighting"). The body labels are DOM
 * beside the Canvas (labels/LabelLayer.tsx), laid out by labels/Labels.tsx
 * inside it; both share one label board, and so does every other text in the
 * scene (#74): the spacecraft's, the belts' and the light flash's names, and
 * the photographs' markers on the world in focus (#79).
 */
import { Suspense, useMemo } from "react"
import { Canvas } from "@react-three/fiber"

import { belts, bodies } from "@/data"
import { useScaleStore } from "@/store/scale"
import { useSimStore } from "@/store/sim"

import Bodies from "../bodies/Bodies"
import OrbitLines from "../bodies/OrbitLines"
import CameraRig from "../camera/CameraRig"
import { CAMERA_FAR, CAMERA_FOV_DEG, CAMERA_NEAR } from "../camera/framing"
import Corona from "../events/Corona"
import ReferenceFrameSync from "../frame/ReferenceFrameSync"
import Trails from "../frame/Trails"
import HuntSpotTracker from "../hunt/HuntSpotTracker"
import IntroPulseTracker from "../intro/IntroPulseTracker"
import { createLabelBoard, keepOutSelector } from "../labels/board"
import LabelLayer from "../labels/LabelLayer"
import Labels from "../labels/Labels"
import { createFrontLabel, createFrontLabelAnchor } from "../light/frontLabel"
import LightFront, { FrontLabelLayer } from "../light/LightFront"
import { createPhotoSpots } from "../photoSpots/photoSpots"
import PhotoSpotLayer from "../photoSpots/PhotoSpotLayer"
import { PHOTO_SPOT_SLOTS } from "../photoSpots/rules"
import SceneCapture from "../postcard/SceneCapture"
import DprSync from "../present/DprSync"
import SoundProbe from "../sound/SoundProbe"
import { labelSlotCount } from "../labels/project"
import { createBeltLabels } from "../smallBodies/beltLabels"
import Belts from "../smallBodies/Belts"
import CometTails from "../smallBodies/CometTails"
import { createCraftFrame } from "../spacecraft/craftFrame"
import { createCraftLabels } from "../spacecraft/craftLabels"
import SpacecraftLabelLayer from "../spacecraft/SpacecraftLabelLayer"
import SpacecraftScene from "../spacecraft/SpacecraftScene"
import BodyPicking, { activateBody } from "./BodyPicking"
import HighlightTracker from "./HighlightTracker"
import HoverCursor from "./HoverCursor"
import Markers from "./Markers"
import ScaleSync from "./ScaleSync"
import ScaleTransition from "./ScaleTransition"
import SimClock from "./SimClock"
import SpinClock from "./SpinClock"
import { SimFrameContext, createSimFrame } from "./simFrame"

import hudClasses from "../SolarSystem.module.css"

export const SCENE_BACKGROUND = "#0b0d12"

function Scene() {
	const frame = useMemo(
		() =>
			createSimFrame(
				bodies,
				useSimStore.getState().simTimeJD,
				useScaleStore.getState().scale,
			),
		[],
	)
	// spacecraft (#35): their own frame, and their names after the bodies' label slots;
	// then the belts' names and the light flash's (#74), and the photographs' markers (#79)
	const craftFrame = useMemo(() => createCraftFrame(frame), [frame])
	const craftSlot = labelSlotCount(bodies.length)
	const beltSlot = craftSlot + craftFrame.craft.length
	const frontSlot = beltSlot + belts.length
	const photoSlot = frontSlot + 1
	const labels = useMemo(
		() => createLabelBoard(photoSlot + PHOTO_SPOT_SLOTS),
		[photoSlot],
	)
	const photoSpots = useMemo(
		() =>
			createPhotoSpots(
				frame,
				labels.elements,
				photoSlot,
				keepOutSelector(hudClasses.panel),
			),
		[frame, labels, photoSlot],
	)
	const frontLabel = useMemo(() => createFrontLabelAnchor(), [])
	const labelExtensions = useMemo(
		() => [
			createCraftLabels(frame, craftFrame, craftSlot),
			createBeltLabels(frame, belts, beltSlot),
			createFrontLabel(frontLabel, bodies.length, frontSlot),
			photoSpots,
		],
		[frame, craftFrame, craftSlot, beltSlot, frontLabel, frontSlot, photoSpots],
	)
	const beltLabels = useMemo(
		() => ({ board: labels, firstSlot: beltSlot }),
		[labels, beltSlot],
	)

	return (
		<>
			<Canvas
				dpr={[1, 2]}
				gl={{ logarithmicDepthBuffer: true, antialias: true }}
				camera={{
					near: CAMERA_NEAR,
					far: CAMERA_FAR,
					fov: CAMERA_FOV_DEG,
					position: [0, 20000, 20000],
				}}
				style={{ position: "absolute", inset: 0 }}
			>
				<color attach="background" args={[SCENE_BACKGROUND]} />
				<DprSync />
				<SimFrameContext.Provider value={frame}>
					<ScaleSync />
					<ScaleTransition />
					<ReferenceFrameSync />
					<SimClock />
					<SpinClock />
					<HoverCursor />
					<Suspense fallback={null}>
						<Bodies />
					</Suspense>
					<Corona />
					<OrbitLines />
					<Trails />
					<Markers />
					<Belts labels={beltLabels} />
					<CometTails />
					<LightFront label={frontLabel} />
					<SpacecraftScene
						frame={frame}
						craftFrame={craftFrame}
						labels={{ layout: labels.layout, firstSlot: craftSlot }}
					/>
					<Labels
						board={labels}
						onActivate={activateBody}
						extensions={labelExtensions}
					/>
					<BodyPicking />
					<CameraRig craftFrame={craftFrame} />
					<HighlightTracker />
					<IntroPulseTracker />
					<HuntSpotTracker />
					<SceneCapture />
					<SoundProbe />
				</SimFrameContext.Provider>
			</Canvas>
			<LabelLayer board={labels} />
			<SpacecraftLabelLayer board={labels} firstSlot={craftSlot} />
			<FrontLabelLayer
				board={labels}
				slot={frontSlot}
				anchor={frontLabel}
				frame={frame}
			/>
			<PhotoSpotLayer board={labels} spots={photoSpots} firstSlot={photoSlot} />
		</>
	)
}

export default Scene
