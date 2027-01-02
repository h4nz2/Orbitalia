# Stores

Shared state lives in zustand stores in `src/store`, one per concern, and the solar system's URL mirrors the part of
it that describes a view. This standard fixes who writes what, and what is remembered where.

Explained in `docs/ARCHITECTURE.md`: "Store", "State, URL and page metadata", "HUD layout", "Back", "Sound",
"Birthday", "Sky tonight", "Scale presets, the experience".

## Rules

- React UI subscribes with a selector (`useSimStore((state) => state.paused)`), never with a bare `useSimStore()`
  (enforced by `eslint.config.js`).
- React UI reads the clock only through `useThrottledSimTime()`, never with a selector on `simTimeJD`
  (enforced by `eslint.config.js`).
- `simTimeJD`, `timeWarp`, `paused` and `clock` change only through the store's actions (`setTimeWarp`, `setPaused`,
  `togglePause`, `setSimTime`, `travelTo`, `setNow`), never through `setState` (enforced by `eslint.config.js`).
  `tick` is called by `SimClock` only.
- A value that changes every frame stays in a ref or the `SimFrame`. When the UI needs one, it is rounded and written
  to a store only when the rounded value changes (as `publishCraftDrawn` in `spacecraft/drawnSize.ts` does).
- A search param of `/solar_system` is declared in `src/store/simSearch.ts`, where an invalid or blank value becomes
  absent (`.optional().catch(undefined)`, numbers through `urlNumber`), never an error or 0.
- `simSearch.ts` imports nothing but zod: it is loaded eagerly with the route tree (enforced by
  `eslint.config.js`).
- The view, the clock, the layers, the scale and the tour reach the URL only through `src/store/urlSync.ts`, which
  leaves out a value equal to its default. Only the hunt writes a param of its own (`hunt`, in `hunt/Hunt.tsx`;
  enforced by `eslint.config.js`).
- A change of view that Back can undo becomes a history entry through `markStep()`; every other URL write replaces the
  entry on screen.
- The scale, the spin mode and "Always lit" are never kept in browser storage: every fresh visit opens with the
  defaults.
- A storage key is an exported constant named `orbitalia.<name>`, and every access is guarded so the app works with
  storage blocked (`readPreference` and `writePreference` in `src/i18n/storage.ts`, or a `try`/`catch`; enforced by
  `eslint.config.js`, which lets only the modules that guard it touch the storage).
- `orbitalia.locale` and `orbitalia.readingLevel` are written only by the language switcher (enforced by
  `eslint.config.js`).
- Sound being on is kept in `sessionStorage` only, never across visits (enforced by `src/store/sound.test.ts`).
- The sky-tonight place stays in memory and is never sent in a request; it never reaches the URL or browser storage
  (enforced by `e2e/skyTonight.spec.ts`).
- A birth date stays in memory too, and no `t` is written to the URL while one is entered (enforced by
  `src/store/urlSync.test.ts`).
- The dock holds one panel at a time (enforced by `src/features/solarSystem/dock/exclusive.test.ts`). A tool that keeps
  its `open` flag in its own store adds one `DockEntry` to `DOCK_ENTRIES` in `dock/exclusive.ts`.

## Example

```ts
export interface LightingState {
	alwaysLit: boolean
	setAlwaysLit: (alwaysLit: boolean) => void
}

export const useLightingStore = create<LightingState>()((set) => ({
	alwaysLit: false,
	setAlwaysLit: (alwaysLit) => set({ alwaysLit }),
}))

// in a component
const alwaysLit = useLightingStore((state) => state.alwaysLit)
```

## Out of scope

- Reading stores inside `useFrame`: `scene/render-loop`
- The navigation slice's view requests: `scene/camera-ownership`
- Search params of the other routes, `lang` and `reading`: `frontend/routing-and-url`
- Where a panel opens from: `frontend/quiet-hud`
