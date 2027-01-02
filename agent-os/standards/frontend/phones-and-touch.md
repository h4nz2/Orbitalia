# Phones and touch

The arrangement follows the screen's size and the control sizes follow the pointer, never the kind of device. Students
open their teacher's links on phones, so a new control works there from the start.

Explained in `docs/ARCHITECTURE.md`: "Size classes, finger sizes and screen edges",
"The phone's top row, More and a tap on the sky", "The phone's sheet", "Students first", "Framing what is free".

## Rules

- CSS modules use `@media $phone`, `$touch` and `$uprightPhone`; code uses `usePhone`, `useTouch`, `useUprightPhone`
  (`@/hooks/useSizeClass`) or `isPhone`, `isTouch`, `isUprightPhone` (`@/utils/sizeClasses`). Their queries
  (`max-width: 599px`, `pointer: coarse`, …) stand only in `src/utils/sizeClasses.json`, and no code reads the user
  agent for layout.
- Under `$touch` every control is at least 44×44 px; links inside running text and the scene's labels and markers are
  exempt (enforced by `e2e/devices.spec.ts`).
- Mantine controls get that size from `src/providers/touch.css`; a control a module styles itself adds its own
  `@media $touch` rule with `var(--touch-target)`.
- On a phone a new control sits behind the same entry points, and what the laptop's top-right corner holds goes into
  More (`present/MoreMenu.tsx`), as an item with words.
- A new tool has its place in `PHONE_ORDER` (`dock/ToolsMenu.tsx`).
- On an upright phone a panel opens in the sheet. A `DockPanel` needs nothing more; other content marks its root
  `data-sheet-kind`, its one-line part `data-sheet-summary` (or a `<header>`) and its × `data-sheet-close`.
- A panel's main action carries `data-sheet-main`, so the sheet brings it into view.
- A panel's own scroller takes `overflow-y: var(--panel-body-overflow, auto)`: in the sheet only the sheet scrolls.
- A feature that gives a tap on the empty sky a job does that job instead of hiding the controls, and says so in
  `present/skyTap.ts` (`SkyTapContext`, `skyTapHides`).
- A move with no button of its own is shown in the gesture hint (`sheet/GestureHint.tsx`) and named in its help entry.
- Only the sheet (upright) and `dock/FreeArea.tsx` (on its side) write `useFreeAreaStore`
  (enforced by `eslint.config.js`).
- Padding at a screen edge is `max(<padding>, env(safe-area-inset-*))`.
- A new overlap is fixed, not added to `e2e/overlap.allow.ts`; a fixed one leaves that list in the same change
  (enforced by `e2e/overlap.spec.ts`).

## Example

```css
@media $touch {
	.dot {
		position: relative;
		width: var(--touch-target);
		height: var(--touch-target);
		background: none;
	}
}
/* Not: @media (pointer: coarse) { .dot { width: 32px; } } */
```

## Out of scope

- Which entry points exist, and the dock: `frontend/quiet-hud`
- Naming controls rather than screen corners in texts: `frontend/help-page`
