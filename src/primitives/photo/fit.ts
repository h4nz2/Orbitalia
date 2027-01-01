/** How a photograph fills a box (#77): kept in one place, because a licence can depend on it. */
import type { CSSProperties } from "react"

import type { Photo } from "@/data/photosSchema"

/**
 * The CSS of a picture in a box of another shape: `crop` fills the box and keeps the focus in
 * view, `whole` shows all of it. Share-alike pictures are always `whole` (the schema sees to it).
 */
export const photoFit = (
	photo: Pick<Photo, "fit" | "focus">,
): Pick<CSSProperties, "objectFit" | "objectPosition"> =>
	photo.fit === "whole"
		? { objectFit: "contain", objectPosition: "50% 50%" }
		: {
				objectFit: "cover",
				objectPosition: `${photo.focus?.x ?? 50}% ${photo.focus?.y ?? 50}%`,
			}
