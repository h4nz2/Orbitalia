import { defineConfig, devices } from "@playwright/test"

import { takeRunLock } from "./e2e/support/runLock"

// before the web server starts: a run waits here while another holds the machine
const locked = await takeRunLock()

const port = Number(process.env.E2E_PORT) || 4173
const baseURL = `http://localhost:${port}`

export default defineConfig({
	testDir: "e2e",
	// the helpers' own *.test.ts run in Vitest (pnpm test)
	testMatch: "**/*.spec.ts",
	fullyParallel: true,
	// Every test drives a software-WebGL scene (swiftshader), which is CPU-hungry:
	// more browsers than this at once only slow each other down past their timeouts,
	// and agents and developers often share the machine. `--workers` overrides it.
	workers: process.env.CI ? undefined : 4,
	// Every test first loads a software-rendered scene, which alone can take 20-30 s
	// on a busy machine (measured with the suite pinned to 3 cores); test.slow()
	// triples this for the inherently heavy ones (pixel counts, long waits).
	timeout: 60_000,
	// software rendering on a busy machine can hold a frame for a second or more
	expect: { timeout: 10_000 },
	forbidOnly: Boolean(process.env.CI),
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? "github" : "list",
	use: {
		baseURL,
		// every test is a returning visitor: the opening (#30) plays only on a first
		// visit, so it never runs over another test's scene; e2e/intro.spec.ts
		// clears this to be a first-time visitor. Likewise the walk's one-time tip
		// on the first switch to True scale (#48; e2e/walkFindable.spec.ts clears it)
		// and the phone's one-time gesture hint (#62; e2e/studentsFirst.spec.ts clears it).
		storageState: {
			cookies: [],
			origins: [
				{
					origin: baseURL,
					localStorage: [
						{ name: "orbitalia.introSeen", value: "1" },
						{ name: "orbitalia.walkNudgeShown", value: "1" },
						{ name: "orbitalia.gestureHintShown", value: "1" },
					],
				},
			],
		},
		screenshot: "only-on-failure",
		trace: "retain-on-failure",
	},
	projects: [
		{
			name: "chromium",
			use: {
				...devices["Desktop Chrome"],
				launchOptions: {
					// software WebGL so the three.js canvases render on headless CI machines
					args: [
						"--use-gl=angle",
						"--use-angle=swiftshader",
						"--enable-unsafe-swiftshader",
					],
				},
			},
		},
	],
	webServer: {
		// Serves dist/: run `pnpm build` first. Vite is started directly, not through
		// `pnpm preview`: pnpm runs scripts in their own process group, so Playwright's
		// process-group kill misses the server and the run hangs forever at teardown.
		command: `node node_modules/vite/bin/vite.js preview --port ${port} --strictPort`,
		// With the lock a run always starts its own server, and --strictPort ends it
		// when something answers on the port already: that may be another checkout's
		// build. `url` would have Playwright ask the port first, which takes two
		// minutes where a closed port does not refuse (WSL's mirrored network).
		...(locked
			? { reuseExistingServer: false, wait: { stdout: /Local:/ } }
			: { reuseExistingServer: !process.env.CI, url: baseURL }),
		gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
	},
})
