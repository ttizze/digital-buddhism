import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	type MockInstance,
	vi,
} from "vite-plus/test";
import { extractTranslations } from "./extract-translations";

describe("extractTranslations", () => {
	let warnSpy: MockInstance<typeof console.warn>;

	beforeEach(() => {
		warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
	});

	afterEach(() => {
		warnSpy.mockRestore();
	});

	it("parses a valid JSON array of translations", () => {
		const translations = [
			{ number: 1, source: "Evaṃ me", text: "Hello" },
			{ number: 2, source: "sutaṃ", text: "World" },
		];
		const result = extractTranslations(JSON.stringify(translations));
		expect(result).toEqual(translations);
	});

	it("falls back to regex when input is not valid JSON", () => {
		const input = `Noise before and after
{"number": 10, "source": "a", "text": "A"}
some junk {"x": 1}
{"number": 11, "source": "b", "text": "B"} trailing`;
		const result = extractTranslations(input);
		expect(result).toEqual([
			{ number: 10, source: "a", text: "A" },
			{ number: 11, source: "b", text: "B" },
		]);
	});

	it("falls back when JSON is an object (not array)", () => {
		const translation = { number: 7, source: "ekaṃ", text: "Single" };
		const result = extractTranslations(JSON.stringify(translation));
		expect(result).toEqual([translation]);
	});

	it("decodes escape sequences (\\n, escaped quotes, \\uXXXX)", () => {
		const input = `
{"number": 1, "source": "eka\\ndve", "text": "line1\\nline2"}
{"number": 2, "source": "\\"dve\\"", "text": "He said: \\"Hi\\""}
{"number": 3, "source": "\\u1e6di", "text": "\\u3053\\u3093\\u306b\\u3061\\u306f"}
`;
		const result = extractTranslations(input);
		expect(result).toEqual([
			{ number: 1, source: "eka\ndve", text: "line1\nline2" },
			{ number: 2, source: '"dve"', text: 'He said: "Hi"' },
			{ number: 3, source: "ṭi", text: "こんにちは" },
		]);
	});

	it("returns empty array when no matches are found", () => {
		const input = "no translation objects here";
		const result = extractTranslations(input);
		expect(result).toEqual([]);
	});

	it("falls back to regex when JSON array has invalid types", () => {
		// numberが文字列の場合、その要素はスキップされる
		const input = JSON.stringify([
			{ number: "1", source: "eka", text: "Hello" },
			{ number: 2, source: "dve", text: "World" },
		]);
		const result = extractTranslations(input);
		expect(result).toEqual([{ number: 2, source: "dve", text: "World" }]);
	});

	it("returns raw string when escape sequence is invalid", () => {
		const input =
			'{"number": 1, "source": "eka", "text": "invalid\\xsequence"}';
		const result = extractTranslations(input);
		expect(result).toEqual([
			{ number: 1, source: "eka", text: "invalid\\xsequence" },
		]);
	});
});
