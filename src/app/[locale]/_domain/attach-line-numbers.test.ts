import { describe, expect, it } from "vite-plus/test";
import { attachLineNumbers } from "./attach-line-numbers";

type NumberedLine = [lineNumber: string | null, line: string];

describe("attachLineNumbers", () => {
	it.each<[string, string[], NumberedLine[]]>([
		[
			"番号だけの行は、次の行に番号を添えて取り除く",
			["1.", "Manopubbaṅgamā", "Manasā ce", "2.", "Manopubbaṅgamā"],
			[
				["1.", "Manopubbaṅgamā"],
				[null, "Manasā ce"],
				["2.", "Manopubbaṅgamā"],
			],
		],
		[
			"番号だけの行が続くとき、直前の番号だけを添える",
			["[1]", "67.", "Nagare"],
			[
				[null, "[1]"],
				["67.", "Nagare"],
			],
		],
		[
			"次の行が無い番号は、行のまま残す",
			["Nagare", "2."],
			[
				[null, "Nagare"],
				[null, "2."],
			],
		],
		[
			"次に文字のある行が無い番号は、行のまま残す",
			["3.", "", "Nagare"],
			[
				[null, "3."],
				[null, ""],
				[null, "Nagare"],
			],
		],
		[
			"番号で始まっていても、文字のある行はそのままにする",
			["273. Idamavoca", "Mātāpitā"],
			[
				[null, "273. Idamavoca"],
				[null, "Mātāpitā"],
			],
		],
	])("%s", (_, lines, expected) => {
		const result = attachLineNumbers(lines, (line) => line);

		expect(result.map(({ line, lineNumber }) => [lineNumber, line])).toEqual(
			expected,
		);
	});
});
