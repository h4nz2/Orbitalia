# Hints

A hint says in one sentence what a control does and why you would want it, where the control is. One shared mechanism,
`<Hint>`, serves mouse, keyboard, touch and screen readers.

Explained in `docs/ARCHITECTURE.md`: "Hints", "Conventions".

## Rules

- Every toggle, and every choice that changes the scene and does not explain itself, is wrapped in
  `<Hint text={t(…)}>` from `@/primitives/hint`.
- No `title=` attribute on an element and no Mantine `Tooltip` to explain a control (enforced by `eslint.config.js`).
  A component's own `title` prop, such as `DockPanel`'s, is not the attribute.
- The one use left for a `Tooltip` is a share button's "Link copied" confirmation (`tours/TourCard.tsx`,
  `events/EventCard.tsx`; enforced by `eslint.config.js`).
- A control that can be disabled passes a `reason` while it is, saying what to turn on first (enforced by
  `eslint.config.js` for a control in a `<Hint>`).
- A choice with a sentence per option uses `options`, keyed by the radio value; the parts of a button group are marked
  with `hintKey(…)`.
- `<Hint>` wraps a `Popover` or `Menu` from the outside, not its target inside (enforced by `eslint.config.js`).
- A hint needs nothing on the control: no id, no `aria-describedby` and no extra prop (`hintKey` aside).
- The text is under the feature's namespace (`….hint.<control>` or `….<control>Hint`) in every locale: the plain key
  for the standard level, plus `@simple`, and `@advanced` where an older reader gains something.
- A switch that shows a Mantine `description` is explained in place: it gets a `<Hint>` only for something the
  description does not say, or for a disabled `reason`.
- Plain tabs (the light panel's, the birthday panel's) have no hint.

## Example

```tsx
<Hint
	text={t("solarSystem.layers.hint.allMoons")}
	reason={showMoons ? undefined : t("solarSystem.layers.reason.allMoons")}
>
	<Switch
		label={t("solarSystem.layers.allMoons")}
		checked={showAllMoons}
		disabled={!showMoons}
		onChange={(event) => setShowAllMoons(event.currentTarget.checked)}
	/>
</Hint>
// Not: <Switch title={t("solarSystem.layers.hint.allMoons")} … />
```

## Out of scope

- Keys in every locale, messages and plurals: `frontend/i18n`
- What the simple variant may say: `frontend/reading-levels`
- The phone's one-time gesture hint: `frontend/phones-and-touch`
