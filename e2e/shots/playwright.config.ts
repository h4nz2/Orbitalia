/**
 * `pnpm shots`: pictures of screens, to be looked at by a person or a
 * reviewing agent. Not a test suite: nothing is asserted, and `pnpm test:e2e`
 * does not collect it. See docs/ARCHITECTURE.md, "Stack".
 */
import path from "node:path"

import { defineConfig } from "@playwright/test"

// first: a broken list ends the run before it waits for the lock
import "./list"

import main from "../../playwright.config"
import { takeRunLock } from "../support/runLock"

// the same run's lock as the main config's, which took it as it loaded
const locked = await takeRunLock()

const port = Number(process.env.E2E_PORT) || 4173
const dist = path.resolve(process.env.SHOTS_DIST ?? "dist")

export default defineConfig({
	testDir: ".",
	testMatch: "capture.ts",
	// every run empties its own: not the folder the suite's failures are in
	outputDir: "../../test-results/shots",
	fullyParallel: true,
	// every picture is drawn by software WebGL: more browsers only slow each other down
	workers: 2,
	timeout: 90_000,
	reporter: [["list"], ["./manifest.ts"]],
	use: { ...main.use, screenshot: "off", trace: "off" },
	projects: main.projects,
	webServer: {
		command: `node node_modules/vite/bin/vite.js preview --port ${port} --strictPort --outDir "${dist}"`,
		cwd: "../..",
		// never a server that runs already: it may serve another build
		reuseExistingServer: false,
		...(locked ? { wait: { stdout: /Local:/ } } : { url: main.use?.baseURL }),
		gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
	},
})
