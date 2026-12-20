/** Read a required element. Fail at the source of a malformed scene. */
export function elementAt<T>(sequence: ReadonlyArray<T>, index: number): T {
	const value = sequence.at(index);
	if (value === undefined) {
		throw new RangeError("Missing sequence element at index " + index);
	}
	return value;
}
