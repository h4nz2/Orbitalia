import { createFileRoute, redirect } from "@tanstack/react-router"

// The solar system is the app (#45): the bare address opens it. Old links to
// `/` keep their search, so `/?lang=de&reading=simple` lands in German, simple.
export const Route = createFileRoute("/")({
	beforeLoad: () => {
		// eslint-disable-next-line @typescript-eslint/only-throw-error -- TanStack Router's way to redirect: it catches what redirect() makes
		throw redirect({ to: "/solar_system", search: true, replace: true })
	},
})
