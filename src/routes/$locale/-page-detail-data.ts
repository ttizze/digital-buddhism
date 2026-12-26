import { createServerFn } from "@tanstack/react-start";
import { setResponseHeaders } from "@tanstack/react-start/server";
import * as v from "valibot";
import { PUBLIC_PAGE_CACHE_HEADERS } from "@/app/_constants/public-page-cache";
import { mdastToMarkdown } from "@/app/[locale]/_domain/mdast-to-markdown";
import { readPageContentData } from "@/app/[locale]/_infrastructure/tipitaka-read-model/reader.server";
import { extractTocItems } from "@/app/[locale]/(common-layout)/[handle]/[pageSlug]/_domain/extract-toc-items";
import {
	buildPageContentBody,
	buildPageContentView,
} from "@/app/[locale]/(common-layout)/[handle]/[pageSlug]/_domain/page-content-view";
import { supportedLocaleSchema } from "./-supported-locale-schema";

const pageDetailInput = v.object({
	locale: supportedLocaleSchema,
	pageSlug: v.pipe(v.string(), v.minLength(1)),
});

export const getPageDetailData = createServerFn({ method: "GET" })
	.validator(pageDetailInput)
	.handler(async ({ data }) => {
		setPublicPageHeaders();
		const page = await readPageContentData(data.pageSlug, data.locale);
		return page
			? {
					metadata: page.metadata,
					content: page.content.then(buildPageContentView),
				}
			: null;
	});

export const getPageMarkdownData = createServerFn({ method: "GET" })
	.validator(pageDetailInput)
	.handler(async ({ data }) => {
		setPublicPageHeaders();
		const page = await readPageContentData(data.pageSlug, data.locale);
		return page
			? mdastToMarkdown((await page.content).pageDetail.mdastJson)
			: null;
	});

/** 題名と、見出しのアンカーごとの訳だけを返す。公式トップの法輪が使う */
export const getHeadingTranslations = createServerFn({ method: "GET" })
	.validator(pageDetailInput)
	.handler(async ({ data }) => {
		setPublicPageHeaders();
		const page = await readPageContentData(data.pageSlug, data.locale);
		if (!page) return null;
		const { pageDetail } = await page.content;
		const [titleSegment, nodes] = buildPageContentBody(pageDetail);
		const headings = extractTocItems({ nodes, pageId: pageDetail.id });
		return {
			title: titleSegment?.[2] ?? null,
			headings: Object.fromEntries(
				headings.map(({ anchorId, segment }) => [
					anchorId,
					segment.translationText,
				]),
			),
		};
	});

function setPublicPageHeaders(): void {
	setResponseHeaders(new Headers(PUBLIC_PAGE_CACHE_HEADERS));
}
