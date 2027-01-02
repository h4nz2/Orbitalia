# Routing and URL

A teacher shares what is on screen by sharing the address, so the URL reproduces the view, and an old or mistyped link
opens something sensible instead of an error.

Explained in `docs/ARCHITECTURE.md`: "Stack", "Store", "Back", "Navigation", "State, URL and page metadata",
"The way in and the way back", "Help page", "Birthday", "Sky tonight".

## Rules

- A page is a file route in `src/routes`. `src/routeTree.gen.ts` is generated: it is committed with the route, never
  edited by hand.
- A route with search params has a zod schema as `validateSearch`, and every field ends in
  `.optional().catch(undefined)` or an equivalent, so an invalid value falls back to the default instead of throwing.
- A route's schema module (`search.ts`, `src/store/simSearch.ts`) imports only zod, types and other schema modules, no
  store and no data: the route module is loaded eagerly (enforced by `eslint.config.js`).
- A numeric param of `simSearchSchema` goes through `urlNumber`: a blank or non-numeric value is absent, never 0
  (enforced by `eslint.config.js`).
- State that is part of the view is in the URL both ways: a field in `simSearchSchema`, written by `searchFromState`,
  compared in `sameSearch` and read on arrival (`src/store/urlSync.ts`).
- A layer switch that is on by default is listed in `LAYER_PARAMS` and written only as `false`
  (enforced by `src/store/urlSync.test.ts`).
- Any other default is left out of the URL too: a switch that is off by default is written only as `true`.
- A param that only triggers something on arrival (`light`, `birthday`, `sky`, `intro`, `look`) is never written back.
- A birth date and the viewer's place never enter the URL.
- A change of what is in view that Back should undo calls `markStep()` before it changes anything (`setFocus`,
  `anchorFrame` and `releaseFrame` do it themselves). Dragging, zooming, panning, time, layers and scale are no steps.
- A param the sync does not write but navigation must keep is listed in the route's `retainSearchParams`, as `hunt` is.
- A page other than the solar system has a "Back" button using `useBackToSolarSystem(fallback)` and renders
  `<CornerBar />`.

## Example

```ts
export const simSearchSchema = z.object({
	// simulation time as a Julian Date
	t: z.preprocess(urlNumber, z.coerce.number().optional()).catch(undefined),
	// the small bodies are off by default, so only `true` is ever written
	smallBodies: z.boolean().optional().catch(undefined),
})
// searchFromState: search.smallBodies = state.showSmallBodies ? true : undefined
```

## Out of scope

- `lang` and `reading` in feature code: `frontend/i18n`
- The "try it" links that use these params: `frontend/help-page`
