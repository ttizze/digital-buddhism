#!/usr/bin/env bun
/**
 * 公式トップの法輪を、Tipitaka の全文から作る。
 *
 * 先に `bun run convert:romn` で tipitaka-md を作っておく。
 * 本文の区切り・ページのURL・見出しのアンカーは、インポートと記事画面に合わせる。
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import GithubSlugger from "github-slugger";
import { visit } from "unist-util-visit";
import { markdownToMdastWithSegments } from "@/app/[locale]/_domain/markdown-to-mdast-with-segments";
import {
	EDGE_ALPHA,
	EDGE_RADII,
} from "@/app/[locale]/_components/home/canon-wheel/draw-wheel";
import {
	buildWheelLines,
	KNOB,
	RIM,
	SPOKE_COUNT,
	spokeAngle,
	type CanonLengths,
} from "@/app/[locale]/_components/home/canon-wheel/wheel-geometry";
import { removeHeader } from "./tipitaka-import/_content-pages/_pages/domain/remove-header";
import { getContentParts } from "./tipitaka-import/_content-pages/_pages/utils/get-file-path";
import { parseDirSegment } from "./tipitaka-import/domain/parse-dir-segment/parse-dir-segment";
import type { TipitakaFileMeta } from "./tipitaka-import/types";
import { parseBooksJson } from "./tipitaka-import/utils/books";
import { BASE_DIR, BOOKS_JSON_PATH } from "./tipitaka-import/utils/constants";
import { slugify } from "./tipitaka-import/utils/slugify";

type Ring = "spokes" | "commentaries" | "others";
type WheelPart = { ring: Ring; spoke: number };
type Page = { slug: string; title: string; path: string };
type Passage = { text: string; page: number; heading: string; anchor: string };

const OUTPUT_DIR = "src/app/[locale]/_components/home/canon-wheel";
const RING_BY_LEVEL = {
	MULA: "spokes",
	ATTHAKATHA: "commentaries",
	TIKA: "others",
} as const;
const HUB_LINES = 64;
const LINES_PER_PART = { spokes: 92, commentaries: 96, others: 120 };
const FIRST_SERMON = {
	slug: "tipitaka-s0305m-mul11-xml",
	anchor: "1-dhammacakkappavattanasuttaṃ",
};

/** 律・五つのニカーヤ・論に、三蔵の外の『清浄道論』を足して8本にする */
function locateBook({
	dirSegments,
	fileKey,
	textLevel,
}: TipitakaFileMeta): WheelPart {
	if (textLevel === "OTHER") {
		if (fileKey.includes(".mul.")) return { ring: "spokes", spoke: 7 };
		if (fileKey.includes(".att.")) return { ring: "commentaries", spoke: 7 };
		return { ring: "others", spoke: 7 };
	}
	const ring = RING_BY_LEVEL[textLevel];
	const [, pitaka = "", division = ""] = dirSegments;
	switch (parseDirSegment(pitaka).order) {
		case 1:
			return { ring, spoke: parseDirSegment(division).order };
		case 2:
			return { ring, spoke: 0 };
		default:
			return { ring, spoke: 6 };
	}
}

/** 1ページ分の段落。どの見出しの下にあるかも付ける */
async function readPage(
	filePath: string,
	page: number,
): Promise<{ title: string; passages: Passage[] }> {
	const { header, body } = removeHeader(readFileSync(filePath, "utf8"));
	const { mdastJson, segments } = await markdownToMdastWithSegments({
		header,
		markdown: body,
	});
	const textByNumber = new Map(
		segments.map(({ number, text }) => [number, text]),
	);
	const slugger = new GithubSlugger();
	const headings = new Map<number, { heading: string; anchor: string }>();
	visit(mdastJson, "heading", (node) => {
		const number = Number(node.data?.hProperties?.["data-number-id"]);
		const heading = textByNumber.get(number);
		if (heading !== undefined) {
			headings.set(number, { heading, anchor: slugger.slug(heading) });
		}
	});

	let current = { heading: "", anchor: "" };
	const passages = segments.map(({ number, text }) => {
		current = headings.get(number) ?? current;
		return { text, page, ...current };
	});
	return { title: header, passages };
}

async function readCanon(): Promise<{
	pages: Page[];
	rings: Record<Ring, Passage[][]>;
}> {
	const books = parseBooksJson(readFileSync(BOOKS_JSON_PATH, "utf8")).sort(
		(left, right) =>
			left.dirSegments.join("/").localeCompare(right.dirSegments.join("/")),
	);
	const pages: Page[] = [];
	const emptyParts = () =>
		Array.from({ length: SPOKE_COUNT }, (): Passage[] => []);
	const rings = {
		spokes: emptyParts(),
		commentaries: emptyParts(),
		others: emptyParts(),
	};
	for (const book of books) {
		const { ring, spoke } = locateBook(book);
		const path = book.dirSegments
			.slice(-2)
			.map((segment) => parseDirSegment(segment).title)
			.join(" › ");
		const parts = getContentParts(book, BASE_DIR);
		for (const part of parts) {
			const { title, passages } = await readPage(part.filePath, pages.length);
			const fileKey = parts.length === 1 ? book.fileKey : part.fileKey;
			pages.push({ slug: slugify(`tipitaka-${fileKey}`), title, path });
			for (const passage of passages) rings[ring][spoke]?.push(passage);
		}
	}
	return { pages, rings };
}

/** 続きの並びを count 個の束に分ける。どれも一度だけ使う */
function splitIntoRuns<T>(items: readonly T[], count: number): T[][] {
	return Array.from({ length: count }, (_, index) =>
		items.slice(
			Math.floor((items.length * index) / count),
			Math.floor((items.length * (index + 1)) / count),
		),
	);
}

/**
 * 束ごとの平均の文字数を、同じ部品の中での順位（0〜99）にする。
 * 偈の多い経典と散文の経典で、線の太さに差がつきすぎないようにするため。
 */
function rankRuns(runs: readonly string[][]): number[] {
	const averages = runs.map(
		(run) => run.reduce((sum, text) => sum + text.length, 0) / run.length,
	);
	const sorted = averages.toSorted((left, right) => left - right);
	return averages.map((average) =>
		Math.round((99 * sorted.indexOf(average)) / (sorted.length - 1)),
	);
}

/** canvas が動き出すまでの最初の表示。寸法は frameOf が正方形に収める大きさと同じ */
function renderWheelSvg(lengths: CanonLengths): string {
	const scale = (value: number) => Math.round(value * 1000);
	const pathByAlpha = new Map<number, string>();
	const addLine = (
		alpha: number,
		[x1, y1]: [number, number],
		[x2, y2]: [number, number],
	) => {
		const line = `M${x1} ${y1}l${x2 - x1} ${y2 - y1}`;
		pathByAlpha.set(alpha, (pathByAlpha.get(alpha) ?? "") + line);
	};
	for (const { x, y, ux, uy, length, tone } of buildWheelLines(lengths, 1)) {
		addLine(
			tone * 0.9,
			[scale(x), scale(y)],
			[scale(x + ux * length), scale(y + uy * length)],
		);
	}
	const circles = EDGE_RADII.map((radius) => `<circle r="${scale(radius)}"/>`);
	for (let spoke = 0; spoke < SPOKE_COUNT; spoke += 1) {
		const at = (radius: number): [number, number] => [
			scale(Math.cos(spokeAngle(spoke)) * radius),
			scale(Math.sin(spokeAngle(spoke)) * radius),
		];
		const [cx, cy] = at(KNOB.center);
		circles.push(`<circle cx="${cx}" cy="${cy}" r="${scale(KNOB.radius)}"/>`);
		addLine(EDGE_ALPHA, at(RIM.outer), at(KNOB.center - KNOB.radius));
	}
	const paths = [...pathByAlpha].map(
		([alpha, path]) => `<path opacity="${alpha.toFixed(2)}" d="${path}"/>`,
	);
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1250 -1250 2500 2500" fill="none" stroke="#000" stroke-width="3.2">${paths.join("")}<g opacity="${EDGE_ALPHA}" stroke-width="3.7">${circles.join("")}</g></svg>\n`;
}

const { pages, rings } = await readCanon();
const passages = Object.values(rings).flat(2);
const sermon = passages.filter(
	({ page, anchor }) =>
		pages[page]?.slug === FIRST_SERMON.slug && anchor === FIRST_SERMON.anchor,
);
const [sermonHeading] = sermon;
if (!sermonHeading) throw new Error("転法輪経が見つかりません");

const hubRuns = splitIntoRuns(
	sermon.flatMap(({ text }) => text.match(/\p{L}+/gu) ?? []),
	HUB_LINES,
);
const runsByRing = {
	spokes: rings.spokes.map((part) =>
		splitIntoRuns(part, LINES_PER_PART.spokes),
	),
	commentaries: rings.commentaries.map((part) =>
		splitIntoRuns(part, LINES_PER_PART.commentaries),
	),
	others: rings.others.map((part) =>
		splitIntoRuns(part, LINES_PER_PART.others),
	),
};
const rankPart = (runs: Passage[][]) =>
	rankRuns(runs.map((run) => run.map(({ text }) => text)));
const lengths: CanonLengths = {
	hub: rankRuns(hubRuns),
	spokes: runsByRing.spokes.map(rankPart),
	commentaries: runsByRing.commentaries.map(rankPart),
	others: runsByRing.others.map(rankPart),
};
// 線の番号は buildWheelLines と同じく、中心 → スポーク → 注釈書 → 復注書などの順
const places = [
	...hubRuns.map(() => sermonHeading),
	...[runsByRing.spokes, runsByRing.commentaries, runsByRing.others]
		.flat(2)
		.map((run) => run[Math.floor(run.length / 2)] ?? sermonHeading),
];
const linkedPages = [...new Set(places.map(({ page }) => page))];
const characterCount = passages.reduce((sum, { text }) => sum + text.length, 0);

writeFileSync(
	resolve(OUTPUT_DIR, "canon-lengths.gen.json"),
	`${JSON.stringify({ characterCount, ...lengths })}\n`,
);
writeFileSync(
	resolve(OUTPUT_DIR, "canon-places.gen.json"),
	`${JSON.stringify({
		pages: linkedPages.map((page) => pages[page]),
		pageOfLine: places.map(({ page }) => linkedPages.indexOf(page)),
		headings: places.map(({ heading }) => heading),
		anchors: places.map(({ anchor }) => anchor),
	})}\n`,
);
writeFileSync(resolve("public/home/wheel.svg"), renderWheelSvg(lengths));
console.log({
	pages: pages.length,
	passages: passages.length,
	characterCount,
	lines: places.length,
	linkedPages: linkedPages.length,
});
