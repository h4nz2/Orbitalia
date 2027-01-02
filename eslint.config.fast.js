import { defineConfig } from "eslint/config"
import tseslint from "typescript-eslint"

import full from "./eslint.config.js"

// The fast tier (`pnpm lint:fast`, the pre-commit hook): eslint.config.js without the
// rules that need type information. Add a rule there, never here. It runs with a cache
// kept per file, so only rules that look at one file at a time may be in it.
export default defineConfig(full, tseslint.configs.disableTypeChecked, {
	// here a disable comment for a typed rule looks unused
	linterOptions: { reportUnusedDisableDirectives: "off" },
})
