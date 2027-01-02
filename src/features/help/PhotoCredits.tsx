/** Every photograph with its credit and licence (#77), folded when there are many. */
import type { I18n } from "@/i18n"
import { usePhotosReady } from "@/i18n/photos"

import CreditList from "./CreditList"
import { LONG_CREDIT_LIST, photoCreditRows } from "./photoCreditRows"

import classes from "./Help.module.css"

function PhotoCredits({ i18n }: { i18n: I18n }) {
	if (!usePhotosReady()) return null
	const credits = photoCreditRows(i18n)
	const list = <CreditList credits={credits} i18n={i18n} />
	if (credits.length < LONG_CREDIT_LIST) return list
	// <details> keeps every row in the page: a browser's own search finds it and opens the list
	return (
		<details className={classes.creditFold}>
			<summary>{i18n.t("help.credits.allPhotos")}</summary>
			{list}
		</details>
	)
}

export default PhotoCredits
