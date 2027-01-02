# Reading levels

Every text and number has to work at `simple` (ages 6 to 11), `standard` (12 to 15, the default) and `advanced` (16 and
up). A child cannot picture "149.6 million km", so the simple level compares instead of counting.

Explained in `docs/ARCHITECTURE.md`: "Quantities at each reading level", "Resources", "How to".

## Rules

- In `ui.json` a level's own text is a sibling key with a suffix: `"key"` (the default level), `"key@simple"`,
  `"key@advanced"`. There is no `@standard` (enforced by `src/i18n/locales.test.ts`).
- In the other resources a text is one value for all levels or `{ "simple": …, "standard": …, "advanced": … }`, where
  `standard` is required.
- A simple text has no number above 100 (years included), no word for thousand, million or billion, no AU, kelvin, °C,
  m/s² or scientific notation (enforced by `src/i18n/simpleLevel.test.ts`).
- A simple text gives no big distance in km: it uses a word ("hotter than an oven") or a shared yardstick (Earth, an
  80-year human life, "if Earth were an orange").
- A plain text that breaks these rules gets a `simple` variant in every locale (enforced by
  `src/i18n/simpleLevel.test.ts`).
- A size, distance, duration, temperature, weight or count shown to the reader goes through a helper of
  `src/i18n/quantities.ts` (`formatCount`, `formatTemperature`, `formatSize`, `sizeVsEarth`, `formatDistance`,
  `durationInWords`, `formatWeight`, `formatSpeed`, …), not through `number` or `quantity` alone.
- Code with an exact format of its own branches with `isSimple(i18n)` and calls the helper at `simple`.
- A message whose number can pass 100 gets `countArgs(value, i18n)`, and its `@simple` variant shows `{n}` and keeps
  `{count}` for the plural.
- Temperatures are in °C at `standard`; kelvin appears only at `advanced`.
- `PENDING` in `src/i18n/simpleLevel.test.ts` only shrinks and never lists `ui`: a text that fails is rewritten, not
  listed.
- A `ui.json` key goes into `NEVER_AT_SIMPLE` (same file) only if the code never shows it at the simple level.

## Example

```ts
/** "8.3 minutes", "4.2 hours": how long light takes for `km`. */
const lightTime = (km: number, i18n: I18n): string => {
	if (isSimple(i18n)) return durationInWords(km / SPEED_OF_LIGHT_KM_S, i18n)
	const minutes = km / SPEED_OF_LIGHT_KM_S / 60
	return minutes < 90
		? i18n.quantity(roughly(minutes), "minute", "long")
		: i18n.quantity(roughly(minutes / 60), "hour", "long")
}
// "pitch@simple": "{count, plural, one {{n} football pitch} other {{n} football pitches}}"
```

## Out of scope

- Keys, plurals, arguments and formatters at every level: `frontend/i18n`
- Which help fields need a simple version: `frontend/help-page`
