# Severity and kind — /review-all

**Severity** — exactly one per finding:

- `critical` — the scene or a page does not load or cannot be used; a primary flow cannot be completed (focusing a world, moving through time, a tour, a shared link that opens another view than the one shared); saved or shared state is lost or corrupted; or an exploitable vulnerability, such as the feedback endpoint or a link or text someone else supplied being rendered unchecked. Blocks the landing.
- `high` — a real defect on a reachable path; a wrong fact, number or unit taught as true, in any locale or reading level; a failure that blocks or misleads the user on a secondary flow, or on a phone or with a finger only; a committed test the branch turns red. Fix before landing.
- `medium` — degraded behaviour, a missing state or feedback, a fact or asset without its source or licence, design debt that will cost the next change, or work per frame that grows with the number of bodies. Fix now or open an issue.
- `low` — polish, naming, dead code, small inconsistencies. Author's discretion.

**Kind** — exactly one per finding, the most specific. When several fit, the first in this table wins. Kind describes the finding, not who found it: a content reviewer who finds a plain logic error reports `bug`.

| Kind | Covers |
|---|---|
| `security` | confidentiality, integrity, access control: the Worker, what a URL or a form can inject, secrets, dependencies |
| `bug` | behaves wrongly, including a wrong number the code computes |
| `content` | what the app states as fact in a text or a data file, its sources, credits and licences, reading-level wording, translations |
| `a11y` | accessibility |
| `ux` | user-facing flow, state, copy, feedback, consistency, the phone arrangement |
| `performance` | cost that grows with the bodies drawn, the frame rate, the download or the texture memory |
| `architecture` | placement, boundaries, coupling, contracts |
| `clean-code` | readability, duplication, naming, dead code, over-engineering |

**Never report** — noise in every lane:

- What ESLint, Prettier or `tsc` flags, or an `eslint-disable` or `@ts-expect-error` comment silences: the standards phase and the pre-commit hook own it. A bug or vulnerability behind one is still a finding.
- What the contract tests fail on: a key missing in a locale, an incomplete plural, a number above 100 in a simple-level text, an incomplete help entry, generated data out of step with its source (`src/i18n/locales.test.ts`, `src/i18n/simpleLevel.test.ts`, `src/i18n/bodies.test.ts`, `src/features/help/help.test.ts`, `pnpm check:data`). They run before a branch lands.
- What `docs/ARCHITECTURE.md` names as known noise or as not an app bug.
- Taste: formatting, ordering, a different but accurate name or wording.
- Missing tests: the tests phase owns test gaps. A test that passes for the wrong reason is still a `bug`.
- Hypotheticals: a problem that needs an input, state or caller nothing produces today.
- Advice without a location and a concrete fix, such as "consider adding logging".
