# Camera ownership

The solar system's camera has one owner, the director in `src/features/solarSystem/camera`. Features ask the store for
a view, so moves can be interrupted, retargeted, linked to and undone.

Explained in `docs/ARCHITECTURE.md`: "Navigation", "Flights", "Re-centring and free movement",
"Anchored reference frame", "Framing what is free", "Back".

## Rules

- Under `src/features/solarSystem`, only `camera/` imports drei's camera controls (enforced by `eslint.config.js`).
- Only `camera/` writes the camera (position, `fov`, view offset), the controls or `SimFrame.originKm`
  (enforced by `eslint.config.js`).
- A feature asks `useSimStore` for a view: `setFocus(id)` (select and focus), `focus(id, request?)`,
  `overview(request?)`, `goTo(view, request?)`, `jumpTo(view, shot?)`, `reset()` (the way out).
- `select(id)` never moves the camera; a feature that wants both calls `setFocus`.
- `settle`, `userInput`, `publishShot`, `settleAt`, `setPanning` and `tickSequence` are the camera rig's callbacks; no
  feature calls them (enforced by `eslint.config.js`).
- A scripted series of views is a sequence of the store (`playSequence`, `goToStep`, `nextStep`, `stopSequence`).
- A shot's `distance` is a multiple of the default framing, never kilometres or scene units. To frame a region, pass
  `fit: { km, around }` in true km.
- A framing distance is computed with the helpers of `camera/framing.ts` (`defaultDistance`, `overviewDistance`,
  `fitDistanceIn`, `bodyFramingRadii`) and, for a planet with its rings, `planetFramingRadii` (`ui/moonSystem.ts`);
  never divide by a hard-coded 6.
- The overview's home shot is `homeShot()` or `defaultShotOf(view)`, which follow the screen's shape; `HOME_SHOT` alone
  is the home of body views.
- A flight is `setFocus`, or a request with `profile: FLIGHT_PROFILE`; `useFlightStore` is written only by the
  director (enforced by `eslint.config.js`).
- A viewer's choice that changes what is in view calls `markStep()` before it changes anything. `setFocus`,
  `anchorFrame` and `releaseFrame` mark themselves (enforced by `src/store/navigation.test.ts`).
- A view change that is no step (arriving on a link) runs inside `withoutSteps` (`src/store/viewHistory.ts`).
- `useFreeAreaStore` is written only by what covers the screen: `dock/FreeArea.tsx` and `sheet/Sheet.tsx`
  (enforced by `eslint.config.js`).
- App code never uses `window.__orbitalia` (enforced by `eslint.config.js`); it is for the console and e2e tests, which
  read the camera through it and never write it.

## Example

```ts
/** The way out, a step of the view history (#46): Back returns to where it was taken. */
export function wayOut(): void {
	const state = useSimStore.getState()
	state.markStep()
	state.reset()
}

// Not: camera.position.set(0, 20000, 20000)
```

## Out of scope

- Frame order and who writes the other `SimFrame` fields: `scene/render-loop`
- How views are written to the URL: `state/stores`
- Where the button that asks for a view lives: `frontend/quiet-hud`
