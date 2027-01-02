# Render loop

How anything that changes every frame is computed and drawn under the solar system's Canvas. Everything there shares
one mutable `SimFrame` (`src/features/solarSystem/scene/simFrame.ts`), so each field has one writer and a fixed order.

Explained in `docs/ARCHITECTURE.md`: "Rendering and runtime contract", "Floating origin", "Scale", "Lighting",
"Rotation", "Moons", "Conventions".

## Rules

- A value that changes every frame is written in `useFrame` to a ref or a three.js object, never with `setState`.
- Inside `useFrame`, stores are read with `useXStore.getState()`, not with the hook's selector
  (enforced by `eslint.config.js`).
- The writes live in an exported plain function that takes the objects it mutates (`updateSimFrame`,
  `updateOrbitBuffers`, `fillMarkers`), not inline in the component and never behind an `eslint-disable` for
  `react-hooks/immutability` (enforced by `eslint.config.js`).
- The frame loop allocates nothing: no `new`, array or object literal, or closure per frame. Use module-level scratch
  objects, buffers made once in `useMemo`, and `out` arguments.
- Frame order by `useFrame` priority: `ScaleTransition` (-2), `ReferenceFrameSync` (-1.5), `SimClock` (-1), `SpinClock`
  and the spacecraft's frame (-0.9), the camera director (-0.5). Everything else uses the default priority
  (enforced by `eslint.config.js`) and only reads the `SimFrame`.
- `SimFrame` fields have one writer each: positions and `jd` `SimClock` (through `updateSimFrame`), `spinJD`
  `SpinClock`, `originKm` the camera director, `frameBlend` `ReferenceFrameSync`.
- `frame.scale` is never assigned: it changes through `setSimFrameScale`, called by `scene/ScaleSync.tsx` only
  (enforced by `eslint.config.js`).
- Geometry derived from the scale is cached on `frame.scaleVersion` and rebuilt when it moves on.
- Bodies, orbit lines, markers and lengths attached to a body are drawn from `displayKm`, `displayRadiiKm` and
  `displayOffset`, with no scale factor of their own. `positionsKm` holds the true positions and is never drawn;
  lighting is computed from it.
- A scene position comes from `frame.renderPosition(i, out)`, or subtracts `originKm` in doubles before `toUnits`; an
  absolute position is never handed to the GPU.
- Whether a body is shown at all (mesh, orbit line, marker, label, picking, shadow) is decided by `isBodyShown`
  (`src/store/sim.ts`), never by a second check of `showMoons`, `featured` or `kind`.
- Orbit lines and trails are a raw `<threeLine>` with `LineBasicMaterial`, in a file that calls
  `extend({ ThreeLine: Line })`; never drei's `<Line>` (enforced by `eslint.config.js`).
- No three.js lights. A lit body uses the sunlit material (`lighting/SunlitMaterial.tsx`) and its body's shared
  uniforms, mounted as a `<primitive>`. The one exception is the spacecraft models' light in
  `spacecraft/CraftModels.tsx` (enforced by `eslint.config.js`).
- A body's orientation comes from `bodies/orientation.ts`; nothing else builds a body's pole frame or spin angle.

## Example

```tsx
export function updateSpinTime(
	frame: SimFrame,
	clock: SpinClockState,
	realMs: number,
	mode: SpinMode,
): void {
	frame.spinJD = advanceSpinClock(clock, frame.jd, realMs, mode)
}

// in the component; Not: const [spinJD, setSpinJD] = useState(...)
useFrame(() => {
	updateSpinTime(frame, clock, performance.now(), useSpinStore.getState().mode)
}, -0.9)
```

## Out of scope

- Who moves the camera: `scene/camera-ownership`
- The formulas behind positions, scale and spin: `sim/pure-simulation`; the clock in React UI: `state/stores`
