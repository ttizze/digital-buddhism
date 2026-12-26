import { useEffect, useState } from "react";
import useSWR from "swr";
import { getHeadingTranslations } from "@/routes/$locale/-page-detail-data";

export type CanonPlace = {
	pageSlug: string;
	/** ページの中の見出し。見出しのないページでは空 */
	anchor: string;
	/** ページが入っている書物 */
	path: string;
	/** ページの題名、続けて見出し。訳は後から届く */
	names: { source: string; translation: string | null }[];
};

/** 線の上を素早く動く間は訳を取りに行かず、止まったページの分だけ読む */
const SETTLE_MILLISECONDS = 180;

/** 法輪の線が指す、経典の中の場所 */
export function useCanonPlace(
	line: number | null,
	locale: string,
): CanonPlace | null {
	const { data: places } = useSWR(
		line === null ? null : "canon-places",
		() => import("./canon-places.gen.json"),
	);
	const page =
		line === null ? undefined : places?.pages[places.pageOfLine[line] ?? -1];
	const pageSlug = page?.slug ?? null;

	const [settledSlug, setSettledSlug] = useState<string | null>(null);
	useEffect(() => {
		const timer = setTimeout(
			() => setSettledSlug(pageSlug),
			SETTLE_MILLISECONDS,
		);
		return () => clearTimeout(timer);
	}, [pageSlug]);
	const { data } = useSWR(
		settledSlug === null ? null : ["canon-headings", settledSlug, locale],
		([, slug]) => getHeadingTranslations({ data: { locale, pageSlug: slug } }),
		{ revalidateOnFocus: false },
	);

	if (line === null || !places || !page) return null;
	const translations = settledSlug === pageSlug ? data : undefined;
	const anchor = places.anchors[line] ?? "";
	const names = [
		{ source: page.title, translation: translations?.title ?? null },
	];
	if (anchor) {
		names.push({
			source: places.headings[line] ?? "",
			translation: translations?.headings[anchor] ?? null,
		});
	}
	return { pageSlug: page.slug, anchor, path: page.path, names };
}
