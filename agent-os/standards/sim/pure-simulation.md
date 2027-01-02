# Pure simulation

`src/sim` holds the physics and the scale engine as pure functions, so they can be unit-tested against a reference
ephemeris and give the same result at any frame rate.

Explained in `docs/ARCHITECTURE.md`: "Simulation", "Scale", "Scale presets, the experience", "Rotation",
"Directory layout", "Stack".

## Rules

- A module in `src/sim` imports no React, three.js, store or feature code. From `@/data` it imports types only
  (`import type`); bodies arrive as arguments (enforced by `eslint.config.js`).
- Nothing in `src/sim` reads a clock: the caller passes in `performance.now()`, `Date.now()` or a date
  (enforced by `eslint.config.js`).
- Anything positioned in time is a function of a Julian Date, never of a frame count or an accumulated delta.
- Every module in `src/sim` has a unit test beside it (`<module>.test.ts`).
- `src/sim/testing/` is imported by test files only (enforced by `eslint.config.js`).
- Import from `@/sim` what `src/sim/index.ts` exports; a module it does not export is imported as `@/sim/<module>`.
- Lengths are true kilometres and time is a Julian Date (`J2000_JD` = 2451545.0). Stored angles are degrees (`...Deg`)
  and are converted with `degToRad`; anomalies and rotation angles are radians.
- 1 scene unit is 1000 km, and only `units.ts` knows it: convert with `toUnits` and `toKm`, never with a literal 1000.
- Ecliptic (xe, ye, ze) maps to scene (xe, ze, -ye) through `eclipticToScene` (enforced by `src/sim/kepler.test.ts`).
- A function called every frame takes a reusable `out` argument, and its caller builds the index once with
  `buildIndex`.
- A position in orbit comes from `propagate` or `computePositions`; code that needs the ellipse itself takes it from
  `orbitAt(orbit, jd)`, which includes precession.
- Facts shown as text, and anything measured between bodies that are not parent and child, use true positions and
  radii, never display ones.
- A new scale preset is an entry in `SCALE_PRESETS` listed in `SCALE_PRESET_IDS`, never a code path (enforced by
  `eslint.config.js`). A test that must hold in every preset iterates `SCALE_PRESET_IDS`.
- The scale engine picks a curve by depth in the hierarchy (`childDistanceCurve`), never by a body's `kind`
  (enforced by `eslint.config.js`).
- Planet and moon positions are tested against `astronomy-engine`, the tests' reference ephemeris (enforced by
  `src/sim/positions.test.ts`). At runtime only Sky tonight (`features/solarSystem/skyTonight`) imports it.
- `sunVisibleFraction` and the shader's `sunVisibility()` (`lighting/sunlightShader.ts`) are ports of each other: a
  change to one changes the other.

## Example

```ts
/** Pass `out` to avoid allocating in per-frame code. */
export function propagate(
	orbit: OrbitElements,
	jd: number,
	out: Vec3 = { x: 0, y: 0, z: 0 },
): Vec3 {
	propagateEcliptic(orbit, jd, out)
	return eclipticToScene(out, out)
}
```

## Out of scope

- Calling these functions in the frame loop: `scene/render-loop`
- The bodies' data and its schema: `data/static-data`
- How unit tests are written: `testing/unit-tests`
