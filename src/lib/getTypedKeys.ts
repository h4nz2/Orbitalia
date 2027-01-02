export const getTypedKeys = Object.keys as <T extends object>(
	obj: T,
) => (keyof T)[]
