/**
 * How far each photograph has come, by URL (#77): `loading` until the browser has it, then
 * `loaded`, or `failed` when the agency's server did not answer or something on the way (a
 * school's filter) blocked it. `PhotoImage` reports here and shows nothing for a failed picture;
 * whoever placed it reads the status (`usePhotoStatus`) to hide its frame or to say so.
 *
 * Kept outside React because one picture is shown in several places (a thumbnail on the card and
 * in a strip): what failed in one need not be tried again by the next. `retry` forgets failures,
 * for a view that is opened again or offers to try again.
 */
export type PhotoStatus = "loading" | "loaded" | "failed"

export interface PhotoStatusStore {
	get: (url: string) => PhotoStatus
	set: (url: string, status: PhotoStatus) => void
	/** Failed pictures may load again: the given ones, or all of them. */
	retry: (urls?: readonly string[]) => void
	/** Calls back on every change; returns the way to stop. */
	subscribe: (listener: () => void) => () => void
}

export const createPhotoStatusStore = (): PhotoStatusStore => {
	const known = new Map<string, PhotoStatus>()
	const listeners = new Set<() => void>()
	const tell = () => {
		for (const listener of [...listeners]) listener()
	}
	return {
		get: (url) => known.get(url) ?? "loading",
		set: (url, status) => {
			if ((known.get(url) ?? "loading") === status) return
			known.set(url, status)
			tell()
		},
		retry: (urls = [...known.keys()]) => {
			const failed = urls.filter((url) => known.get(url) === "failed")
			for (const url of failed) known.delete(url)
			if (failed.length > 0) tell()
		},
		subscribe: (listener) => {
			listeners.add(listener)
			return () => {
				listeners.delete(listener)
			}
		},
	}
}

/** The app's one store. */
export const photoStatus = createPhotoStatusStore()
