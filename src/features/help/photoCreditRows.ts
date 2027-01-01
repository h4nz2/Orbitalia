/**
 * The photographs' rows in the help page's credits (#77), straight from their catalogue: one per
 * photograph, with its title in the reader's language, the agency's credit, the licence and links
 * to both. Empty until the photographs are loaded (`usePhotosReady`).
 *
 * Apart from content.ts because the titles need the photographs' words and the worlds' names
 * (a picture of a dot is called after its moon), which the rest of the help page does without:
 * the page loads this on its own, after the rest (PhotoCredits.tsx).
 */
import { photos } from "@/data/photos"
import type { I18n } from "@/i18n"
import { photoText } from "@/i18n/photos"

import { imageLicence, type CreditRow } from "./content"

/** From this many rows on, the list starts folded: a reader of the page is not after all of them. */
export const LONG_CREDIT_LIST = 12

export const photoCreditRows = (
	i18n: Pick<I18n, "chain" | "readingLevel" | "t">,
): CreditRow[] =>
	photos.map((photo) => ({
		id: `photo-${photo.id}`,
		name: photoText(photo, i18n).title,
		url: photo.source.page,
		what: photo.credit,
		licence: imageLicence(photo.licence, i18n),
		licenceUrl: photo.licenceUrl,
	}))
