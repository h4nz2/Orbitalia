# Quiet HUD

The solar system's screen belongs to space. Only what you are looking at, the way out and the time stay on screen;
every other control waits behind an existing entry point.

Explained in `docs/ARCHITECTURE.md`: "HUD layout", "Conventions", "Rendering and runtime contract", "Store".

## Rules

- A new control sits behind an existing entry point: Tours, Layers, Scale, Tools, the time bar's speed button, the
  Present menu or a body's card. No new permanent panel or button over the scene.
- With a planet focused at 1366×768, at least 80 % of the scene stays unobstructed
  (enforced by `e2e/quietHud.spec.ts`).
- Every control is at most two actions away.
- A tool is an entry in `TOOLS` (`src/features/solarSystem/dock/ToolsMenu.tsx`) with its `label` and `description`, and
  what it does is a case in `useRunTool` there, so the menu and the phone's tiles stay the same.
- A tool's panel renders into the dock (`DockPanels` in `dock/Dock.tsx`), not at a place of its own.
- The dock holds one panel at a time. A panel whose open flag lives in its own store adds one `DockEntry` to
  `DOCK_ENTRIES` in `dock/exclusive.ts`; a panel of `useHudStore.panel` is covered by the `hud` entry.
- A new panel uses the `DockPanel` shell (title, close button, focus moved in and given back) unless its content needs
  a shell of its own.
- The body card starts small (name, one sentence, Compare, unfold, close): new facts or actions go into the part that
  unfolds.
- HUD components (`ui/`, `dock/` and the other panels outside the Canvas) subscribe to the stores with selectors. They
  never read the `SimFrame` (`useSimFrame`; enforced by `eslint.config.js`).
- HUD components read the running clock only through `useThrottledSimTime()`, not with a selector on `simTimeJD`
  (enforced by `eslint.config.js`).

## Example

```tsx
// dock/ToolsMenu.tsx, in TOOLS
{
	id: "sky",
	icon: <IconMoonStars size={18} aria-hidden />,
	label: "solarSystem.sky.open",
	description: "solarSystem.sky.openHint",
},

// dock/exclusive.ts, in DOCK_ENTRIES
toolEntry("sky", useSkyTonightStore),
```

## Out of scope

- Where the control lives on a phone, and its size: `frontend/phones-and-touch`
- The hint on the control: `frontend/hints`
- The help entry that says where it lives: `frontend/help-page`
