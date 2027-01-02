# Help page

The help page lists every user-facing feature with what it is, why it is worth using, how to use it and a "try it"
link. It stays true only if the change that touches a feature also touches its entry.

Explained in `docs/ARCHITECTURE.md`: "Help page", "HUD layout", "Size classes, finger sizes and screen edges".

## Rules

- A change that adds, changes or removes a user-facing feature updates its help entry in the same change, in every
  locale and reading level.
- A new entry is an object in `entries` of `src/data/help.json` with `id`, `group` and `try`, placed in page order
  within its group.
- Every entry has `title`, `what`, `why` and `how` in `src/locales/<locale>/help.json` of every locale, with the same
  keys and reading levels as English (enforced by `src/features/help/help.test.ts`).
- `what`, `why` and `how` have a `simple` and a `standard` value; only the `teachers` group may stay standard only
  (enforced by `src/features/help/help.test.ts`).
- `try` is an app path whose params are valid and name real things, without `lang` or `reading`
  (enforced by `src/features/help/help.test.ts`).
- `try` opens its page without a console or page error (enforced by `e2e/help.spec.ts`).
- `try` opens the app with the feature ready. A feature without URL state gets a param that opens it
  (`?birthday=true`, `?light=flash`), not a link that needs more clicks.
- `how` quotes the on-screen labels of its locale, at the simple level the simple labels.
- `how` says where the control lives by naming it or its entry point ("Press Layers", "under Tools"), never a screen
  corner (enforced by `src/i18n/screenCorners.test.ts`).
- A control that sits elsewhere on a phone has that in the same text ("on a phone, under More").
- A new mouse, touch or keyboard control has its row in `controls` of `src/data/help.json` and its words in every
  locale's `controls`.
- A new source is credited with its licence in `credits` of `src/data/help.json`. Surface maps and 3D models are
  credited from their files in `data/`, through the generated `src/data/credits.json`.

## Example

```jsonc
// src/data/help.json
{ "id": "hunt", "group": "games", "try": "/solar_system?hunt=true" }

// src/locales/en/help.json, entries.hunt.how
{
	"standard": ["Open Tools and choose “Scavenger hunt”.", "…"],
	"simple": ["Press Tools, then “Scavenger hunt”.", "…"]
}
// Not: "Click the map button at the bottom right."
```

## Out of scope

- What a simple text may say: `frontend/reading-levels`
- The schema of a new search param: `frontend/routing-and-url`
- The one-sentence hint on the control itself: `frontend/hints`
