const LETTER = /\p{L}/u;
const DIGIT = /\p{N}/u;

/** 「12.」のような番号だけの行を取り除き、次の行にその番号を添える */
export function attachLineNumbers<Line>(
	lines: readonly Line[],
	getText: (line: Line) => string,
) {
	const texts = lines.map(getText);
	/** その行が受け取る、直前の行の番号。無ければ null */
	const getLineNumber = (index: number) => {
		const previous = texts[index - 1] ?? "";
		const isNumberOnly = DIGIT.test(previous) && !LETTER.test(previous);
		return isNumberOnly && LETTER.test(texts[index] ?? "") ? previous : null;
	};

	return lines.flatMap((line, index) =>
		getLineNumber(index + 1) === null
			? [{ line, lineNumber: getLineNumber(index) }]
			: [],
	);
}
