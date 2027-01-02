/**
 * The `test` every spec uses, instead of Playwright's own (ESLint sees to it): the agencies' image
 * servers are answered with placeholder pictures (./photos.ts, #77) for every page a test opens,
 * those of its own `browser.newContext()` included.
 */
import { test as base } from "@playwright/test"

import { answerPhotoHosts } from "./photos"

export { expect } from "@playwright/test"
export type { Browser, Locator, Page, TestInfo } from "@playwright/test"

export const test = base.extend<object, { answeredPhotoHosts: undefined }>({
	answeredPhotoHosts: [
		async ({ browser }, use) => {
			// the built-in `context` and `page` come from here too
			const newContext = browser.newContext.bind(browser)
			browser.newContext = async (options) => {
				const context = await newContext(options)
				await answerPhotoHosts(context)
				return context
			}
			await use(undefined)
			browser.newContext = newContext
		},
		{ scope: "worker", auto: true },
	],
})
