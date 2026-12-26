import { describe, expect, it } from "vite-plus/test";
import places from "./canon-wheel/canon-places.gen.json";
import { getWorks } from "./works";

/** 1本の線は続きの数ページにまたがるので、書物までを比べる */
const bookOf = (pageSlug: string | undefined) =>
	pageSlug?.replace(/\d+-xml$/, "");

describe("作品の出典", () => {
	it.each(["ja", "en"])(
		"%s の作品は、出典と同じ書物の線を法輪で示す",
		(locale) => {
			const sources = getWorks(locale).flatMap((work) => work.sources);

			expect(
				sources.map(({ line }) =>
					bookOf(places.pages[places.pageOfLine[line]]?.slug),
				),
			).toEqual(sources.map(({ pageSlug }) => bookOf(pageSlug)));
		},
	);

	it("日本語以外の読者には、英語の動画を案内する", () => {
		expect(getWorks("ko")).toBe(getWorks("en"));
		expect(getWorks("ja")).not.toBe(getWorks("en"));
	});
});
