import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PUBLIC_PAGE_CACHE_HEADERS } from "@/app/_constants/public-page-cache";

const { readPageContentDataMock, setResponseHeadersMock } = vi.hoisted(() => ({
	readPageContentDataMock: vi.fn(),
	setResponseHeadersMock: vi.fn<(headers: Headers) => void>(),
}));

vi.mock("@tanstack/react-start", () => ({
	createServerFn: () => {
		const builder = {
			validator: () => builder,
			handler: <T>(handler: T) => handler,
		};
		return builder;
	},
}));
vi.mock("@tanstack/react-start/server", () => ({
	setResponseHeaders: setResponseHeadersMock,
}));
vi.mock(
	"@/app/[locale]/_infrastructure/tipitaka-read-model/reader.server",
	() => ({ readPageContentData: readPageContentDataMock }),
);

const { getHeadingTranslations, getPageDetailData, getPageMarkdownData } =
	await import("./-page-detail-data");

const input = { locale: "ja", pageSlug: "vinaya-pitaka" };
const pageData = {
	pageDetail: {
		id: 1,
		slug: "vinaya-pitaka",
		title: "Vinayapiṭaka",
		textLevel: "MULA",
		parentId: null,
		position: 0,
		mdastJson: {
			type: "root",
			children: [
				{
					type: "paragraph",
					data: { hProperties: { "data-number-id": "1" } },
					children: [{ type: "text", value: "Body" }],
				},
			],
		},
		segments: [
			{
				id: 1,
				pageId: 1,
				number: 1,
				text: "Body",
				translationText: null,
				textLevel: "MULA",
				annotations: [],
			},
		],
		createdAt: new Date(0),
		updatedAt: new Date(0),
	},
	navigationData: null,
	childPages: [],
	completedTranslationLocales: [],
	description: "Body",
	annotationTypes: [],
} as const;

describe("getPageDetailData", () => {
	beforeEach(() => {
		readPageContentDataMock.mockReset().mockResolvedValue({
			metadata: {
				pageDetail: pageData.pageDetail,
				description: pageData.description,
				completedTranslationLocales: [],
			},
			content: Promise.resolve(pageData),
		});
		setResponseHeadersMock.mockReset();
	});

	it("変換済みの描画データだけを返す", async () => {
		const result = await (await getPageDetailData({ data: input }))?.content;

		expect(result?.pageDetail).not.toHaveProperty("mdastJson");
		expect(result?.pageDetail).not.toHaveProperty("segments");
		expect(result?.body).toContain("Body");
		expect(readPageContentDataMock).toHaveBeenCalledWith("vinaya-pitaka", "ja");
		const headers = setResponseHeadersMock.mock.calls[0]?.[0];
		if (!headers) throw new Error("response headers were not set");
		expect(headers.get("Cache-Control")).toBe(
			PUBLIC_PAGE_CACHE_HEADERS["Cache-Control"],
		);
		expect(headers.get("CDN-Cache-Control")).toBe(
			PUBLIC_PAGE_CACHE_HEADERS["CDN-Cache-Control"],
		);
	});

	it("Markdownはエクスポート時に生成する", async () => {
		await expect(getPageMarkdownData({ data: input })).resolves.toContain(
			"Body",
		);
		expect(readPageContentDataMock).toHaveBeenCalledWith("vinaya-pitaka", "ja");
	});
});

describe("getHeadingTranslations", () => {
	const segment = {
		pageId: 1,
		textLevel: "MULA",
		annotations: [],
	} as const;
	const heading = (number: number, value: string) => ({
		type: "heading",
		depth: 4,
		data: { hProperties: { "data-number-id": String(number) } },
		children: [{ type: "text", value }],
	});

	it("題名と、記事画面と同じアンカーごとの見出しの訳を返す", async () => {
		readPageContentDataMock.mockReset().mockResolvedValue({
			content: Promise.resolve({
				...pageData,
				pageDetail: {
					...pageData.pageDetail,
					mdastJson: {
						type: "root",
						children: [
							heading(1, "6. Aṅgulimālasuttaṃ"),
							heading(2, "7. Piyajātikasuttaṃ"),
						],
					},
					segments: [
						{
							...segment,
							id: 10,
							number: 0,
							text: "4. Rājavaggo",
							translationText: "4. 王品",
						},
						{
							...segment,
							id: 11,
							number: 1,
							text: "6. Aṅgulimālasuttaṃ",
							translationText: "6. アングリマーラ経",
						},
						{
							...segment,
							id: 12,
							number: 2,
							text: "7. Piyajātikasuttaṃ",
							translationText: null,
						},
					],
				},
			}),
		});

		await expect(getHeadingTranslations({ data: input })).resolves.toEqual({
			title: "4. 王品",
			headings: {
				"6-aṅgulimālasuttaṃ": "6. アングリマーラ経",
				"7-piyajātikasuttaṃ": null,
			},
		});
	});

	it("存在しないページでは null を返す", async () => {
		readPageContentDataMock.mockReset().mockResolvedValue(null);

		await expect(getHeadingTranslations({ data: input })).resolves.toBeNull();
	});
});
