# Components

How a React component file is written, styled and given its assets, so every feature reads alike and the app can be
served from a sub path.

Explained in `docs/ARCHITECTURE.md`: "Conventions", "Stack".

## Rules

- A component is a function, never a class (enforced by `eslint.config.js`).
- A file built around one component ends with `export default <Component>`. A file that exports several components uses
  named exports (`dock/Dock.tsx`, `present/PresentMenu.tsx`).
- The named props type of an exported component is exported too, next to it, as `<Component>Props`.
- Styles are a CSS module (`import classes from "./X.module.css"`) or Mantine style props. No emotion, no
  `createStyles`, no `sx` (enforced by `eslint.config.js`).
- The app is dark only (`src/providers/Styles.tsx` forces it): no light-scheme variant and no scheme switch
  (enforced by `eslint.config.js`).
- The accent colour is the theme's primary: `orange`, shade 7.
- Icons come from `@tabler/icons-react`; scripted animation uses `gsap`; shared state uses `zustand`
  (enforced by `eslint.config.js`).
- No server-rendering leftovers: no `next/*` import, no `ssr: false`, no gate that renders nothing until the component
  has mounted.
- An import from another top-level folder of `src/` uses the alias (`@/store/sim`), not a climbing relative path.
- A file in `public/` is never imported. Its path is a string that goes through `assetUrl()` (`@/utils/assetUrl`)
  where it becomes a URL, so a `VITE_BASE` sub path works; no raw `/assets/…` in `src`, `href` or `url()` (enforced by
  `eslint.config.js`, which does not read CSS).

## Example

```tsx
import { assetUrl } from "@/utils/assetUrl"

import classes from "./BodyPicture.module.css"

export interface BodyPictureProps {
	texture: string
}

const BodyPicture = ({ texture }: BodyPictureProps) => (
	<span
		className={classes.picture}
		// Not: url("/assets/textures/mars/mars.jpg")
		style={{ backgroundImage: `url("${assetUrl(texture)}")` }}
		aria-hidden
	/>
)

export default BodyPicture
```

## Out of scope

- The words a component shows: `frontend/i18n`
- Where a control may live on the solar system's screen: `frontend/quiet-hud`
- Finger sizes and the phone arrangement: `frontend/phones-and-touch`
