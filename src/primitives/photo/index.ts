/**
 * Real photographs from NASA's and ESA's servers (#77, docs/ARCHITECTURE.md "Photographs"):
 * `<PhotoImage photo={photo} size="thumb" alt={photoText(photo, i18n).alt} />`.
 */
export {
	default as PhotoImage,
	usePhotoStatus,
	type PhotoImageProps,
} from "./PhotoImage"
export { photoFit } from "./fit"
export { photoStatus, type PhotoStatus } from "./status"
