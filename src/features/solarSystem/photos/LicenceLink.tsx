/** A photograph's licence, as a link to its text (#78). */
import { Anchor } from "@mantine/core"

import type { Photo } from "@/data/photos"
import { useI18n } from "@/i18n"

const LicenceLink = ({ photo }: { photo: Photo }) => {
	const { t } = useI18n()
	return (
		<Anchor
			inherit
			href={photo.licenceUrl}
			target="_blank"
			rel="noreferrer"
			data-testid="photo-licence"
		>
			{photo.licence === "Public domain"
				? t("solarSystem.photos.publicDomain")
				: photo.licence}
		</Anchor>
	)
}

export default LicenceLink
