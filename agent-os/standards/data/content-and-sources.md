# Content and sources

Teachers show this app to a class, so every fact, picture, sound and model says where it comes from, and whatever is
drawn untrue on purpose says so.

Explained in `docs/ARCHITECTURE.md`: "Moon surfaces", "Planet textures", "Spacecraft", "Sound", "Sky events",
"The dictionary", "Guided tours", "Scale presets, the experience".

## Rules

- Every image under `public/assets/textures/` is a moon surface, a ring strip of `data/rings/`, or an entry of
  `data/planet-textures.json` (enforced by `scripts/lib/planetTextures.test.ts`).
- An image source records `title`, `credit`, `short`, `url`, `licence` and `licenceUrl`, and a real map also its
  download `file`. Licences are public domain or MIT; for moons also "No known restrictions" (enforced by
  `scripts/lib/surfaces.test.ts` and `scripts/lib/planetTextures.test.ts`).
- A painted surface has a `basis` that says what it rests on (enforced by `scripts/lib/surfaces.test.ts` and
  `scripts/lib/planetTextures.test.ts`).
- Every spacecraft model is in `data/spacecraft-models.json` with a public-domain source pinned by its SHA-256, and a
  `url` for its size and spin (enforced by `src/data/spacecraftModels.test.ts`).
- Every recording has a `sourceUrl`, a CC BY licence and a row in `public/assets/sounds/CREDITS.md` (enforced by
  `src/features/solarSystem/sound/recordings.test.ts`).
- A recording's standard text starts by saying that it is not sound ("Not sound: radio waves ...").
- Every licence in `src/data/credits.json` has a name on the help page in every locale (enforced by
  `src/features/help/help.test.ts`).
- Every fact in `src/data/worlds.json` lists the https pages that state it in its `sources` (enforced by
  `src/features/solarDictionary/stories.test.ts`).
- No dictionary text (`src/locales/<locale>/worlds.json`) states a fact its sources do not.
- A comet's `tail` values each have an entry in `tail.sources` (enforced by `scripts/lib/build.smallBodies.test.ts`).
- A sky event's `utc` is the real instant, and its `check` agrees with astronomy-engine and happens in the app's
  simulation. An event the simulation cannot reproduce is not listed (enforced by `src/data/skyEvents.test.ts`).
- A tour is data only: `src/data/tours/<id>.json` plus words in every locale's `tours.json`, and its speeds, scales
  and moves are names, never numbers (enforced by `src/data/tours.test.ts`).
- A feature that draws something bigger, closer, slower or at another moment than it is says so on screen, as the scale
  panel's statement (`ui/scaleStatement.ts`), the craft card's `DrawnStatement` and the event card's "shown 1.5 hours
  early" do.
- A surface that is painted, filled in or haze is named as such on the body's card (`ui/SurfaceNote.tsx`,
  `ui/WorldSurfaceNote.tsx`).
- Model estimates and predictions are worded as such: a layer boundary that is an estimate, a spacecraft event marked
  "planned", a position marked "predicted".

## Example

```json
"svs-moon": {
	"title": "CGI Moon Kit, LRO colour map",
	"credit": "NASA's Scientific Visualization Studio (LRO / LROC)",
	"short": "LRO · NASA",
	"url": "https://svs.gsfc.nasa.gov/4720",
	"file": "https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/lroc_color_poles_1k.jpg",
	"licence": "Public domain",
	"licenceUrl": "https://svs.gsfc.nasa.gov/help/#usage"
}
```

## Out of scope

- How the catalogues become `src/data/*.json`: `data/static-data`
- Wording per language and reading level: `frontend/i18n` and `frontend/reading-levels`
- The help entry of a feature: `frontend/help-page`
