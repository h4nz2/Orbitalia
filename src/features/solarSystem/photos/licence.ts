/** What a photograph's licence asks of the card (#78; docs/ARCHITECTURE.md, "Photographs"). */
import type { Photo, PhotoLicence } from "@/data/photosSchema"

/**
 * A share-alike picture is shown whole and alone: no credit, no mark and no
 * button over it; the credit and the licence stand under it. By name, not the
 * schema's list: the schema brings zod, which the scene does without.
 */
export const isShownAlone = ({ licence }: Pick<Photo, "licence">): boolean =>
	licence.startsWith("CC BY-SA")

/** Licences that ask for no link: nobody's picture any more. */
const FREE: readonly PhotoLicence[] = ["Public domain", "CC0"]

/** Whether the licence is named, with a link to its text, right beside the picture. */
export const namesLicence = ({ licence }: Pick<Photo, "licence">): boolean =>
	!FREE.includes(licence)
