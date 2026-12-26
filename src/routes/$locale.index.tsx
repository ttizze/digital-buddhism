import { createFileRoute } from "@tanstack/react-router";
import { BASE_URL } from "@/app/_constants/base-url";
import { PUBLIC_PAGE_CACHE_HEADERS } from "@/app/_constants/public-page-cache";
import { buildAlternates } from "@/app/_lib/seo-helpers";
import { HomePage } from "@/app/[locale]/_components/home/home-page";

export const Route = createFileRoute("/$locale/")({
	loader: async ({ parentMatchPromise }) => {
		const { loaderData } = await parentMatchPromise;
		return loaderData?.localeMessages.Home.description;
	},
	head: ({ params, loaderData: description }) => {
		const title = "Digital Buddhism";
		const image = `${BASE_URL}/home/share.png`;
		const { canonical, languages } = buildAlternates(params.locale, "/");
		return {
			meta: [
				{ title },
				{ name: "description", content: description },
				{ property: "og:type", content: "website" },
				{ property: "og:url", content: canonical },
				{ property: "og:title", content: title },
				{ property: "og:description", content: description },
				{ property: "og:image", content: image },
				{ name: "twitter:card", content: "summary_large_image" },
				{ name: "twitter:title", content: title },
				{ name: "twitter:description", content: description },
				{ name: "twitter:image", content: image },
			],
			links: [
				{ rel: "canonical", href: canonical },
				...Object.entries(languages).map(([hrefLang, href]) => ({
					rel: "alternate",
					hrefLang,
					href,
				})),
			],
		};
	},
	headers: () => PUBLIC_PAGE_CACHE_HEADERS,
	component: HomePage,
});
