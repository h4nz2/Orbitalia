/** The rows of one group of the help page's credits: name, source, licence. */
import { IconExternalLink } from "@tabler/icons-react"

import type { I18n } from "@/i18n"

import type { CreditRow } from "./content"

import classes from "./Help.module.css"

export interface CreditListProps {
	credits: readonly CreditRow[]
	i18n: I18n
}

function CreditList({ credits, i18n: { t } }: CreditListProps) {
	return (
		<ul className={classes.creditList}>
			{credits.map((credit) => {
				const licence = t("help.credits.licence", { licence: credit.licence })
				return (
					<li key={credit.id} data-credit={credit.id}>
						{credit.url === undefined ? (
							<span className={classes.creditName}>{credit.name}</span>
						) : (
							<a
								className={classes.creditName}
								href={credit.url}
								target="_blank"
								rel="noreferrer"
							>
								{credit.name}
								<IconExternalLink size={13} aria-hidden />
							</a>
						)}
						<span className={classes.creditWhat}>{credit.what}</span>
						{credit.licenceUrl === undefined ? (
							<span className={classes.licence}>{licence}</span>
						) : (
							<a
								className={classes.licence}
								href={credit.licenceUrl}
								target="_blank"
								rel="noreferrer"
							>
								{licence}
							</a>
						)}
					</li>
				)
			})}
		</ul>
	)
}

export default CreditList
