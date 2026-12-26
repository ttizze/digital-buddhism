import { describe, expect, it } from "vite-plus/test";
import { buildTranslationData } from "./build-translation-data";

type Reply = [number: number, source: string, text: string];

/** 原文と、AIの返答（番号・書き写した原文・訳）から、保存する訳を番号ごとに返す */
function getSavedTexts(sources: Record<number, string>, replies: Reply[]) {
	const segments = Object.entries(sources).map(([number, text]) => ({
		id: Number(number) + 1000,
		number: Number(number),
		text,
	}));
	const rows = buildTranslationData(
		replies.map(([number, source, text]) => ({ number, source, text })),
		segments,
		"ja",
		"ai",
	);
	return Object.fromEntries(
		rows.map(({ segmentId, text }) => [segmentId - 1000, text]),
	);
}

const verse = {
	103: "Puttadārā  disā pacchā, mittāmaccā ca uttarā.",
	104: "‘‘Dāsakammakarā  heṭṭhā, uddhaṃ samaṇabrāhmaṇā;",
	105: "Etā disā namasseyya, alamatto kule gihī.",
	106: "‘‘Paṇḍito sīlasampanno, saṇho ca paṭibhānavā;",
	107: "Nivātavutti atthaddho, tādiso labhate yasaṃ.",
};

describe("buildTranslationData", () => {
	it("書き写しが原文と一致する訳を、その段落の訳として返す", () => {
		const result = buildTranslationData(
			[
				{ number: 0, source: "8. Siṅgālasuttaṃ", text: "シンガーラ経" },
				{ number: 1, source: "242. Evaṃ me sutaṃ", text: "私は聞いた" },
			],
			[
				{ id: 100, number: 0, text: "8. Siṅgālasuttaṃ" },
				{ id: 200, number: 1, text: "242. Evaṃ me sutaṃ" },
			],
			"ja",
			"ai",
		);

		expect(result).toEqual([
			{ locale: "ja", text: "シンガーラ経", userId: "ai", segmentId: 100 },
			{ locale: "ja", text: "私は聞いた", userId: "ai", segmentId: 200 },
		]);
	});

	it("2行を1つにまとめて続きの番号がずれたとき、まとめた訳もずれた訳も返さない", () => {
		const result = getSavedTexts(verse, [
			[103, "Puttadārā disā pacchā, mittāmaccā ca uttarā.", "妻子は西方"],
			[104, "‘‘Dāsakammakarā heṭṭhā, uddhaṃ", "奴僕は下方、方角を拝め"],
			[105, "‘‘Paṇḍito sīlasampanno, saṇho ca", "賢明で戒を具え"],
			[106, "Nivātavutti atthaddho, tādiso", "その者は名声を得る"],
			[107, "（繰り返し）", "（繰り返し）"],
		]);

		expect(result).toEqual({ 103: "妻子は西方" });
	});

	it.each<[string, Reply[]]>([
		["返らなかった", []],
		["空欄だった", [[105, "Etā disā namasseyya, alamatto", ""]]],
		["番号だけだった", [[105, "Etā disā namasseyya, alamatto", "319."]]],
	])("訳が%s段落があるとき、その直前のほかは返す", (_, untranslated) => {
		const result = getSavedTexts(verse, [
			[103, "Puttadārā disā pacchā, mittāmaccā ca uttarā.", "妻子は西方"],
			[104, "‘‘Dāsakammakarā heṭṭhā, uddhaṃ", "奴僕は下方、方角を拝め"],
			...untranslated,
			[106, "‘‘Paṇḍito sīlasampanno, saṇho ca", "賢明で戒を具え"],
			[107, "Nivātavutti atthaddho, tādiso", "その者は名声を得る"],
		]);

		expect(result).toEqual({
			103: "妻子は西方",
			106: "賢明で戒を具え",
			107: "その者は名声を得る",
		});
	});

	it("出だしが同じ段落の続きでずれたとき、続きの訳をどれも返さない", () => {
		const opening =
			"‘‘Ṭhānaṃ kho panetaṃ, cunda, vijjati yaṃ idhekacco bhikkhu";

		const result = getSavedTexts(
			{
				213: "81. Evaṃ  me sutaṃ – ekaṃ samayaṃ bhagavā",
				214: "82. ‘‘Yā imā, cunda, anekavihitā diṭṭhiyo loke",
				215: `${opening} paṭhamaṃ jhānaṃ`,
				216: `${opening} dutiyaṃ jhānaṃ`,
				217: `${opening} tatiyaṃ jhānaṃ`,
				218: "83. ‘‘Idha kho pana vo, cunda, sallekho karaṇīyo.",
				219: "‘‘‘Pare thīnamiddhapariyuṭṭhitā bhavissanti",
			},
			[
				[213, "81. Evaṃ me sutaṃ – ekaṃ samayaṃ", "私は聞いた"],
				[214, "82. ‘‘Yā imā, cunda, anekavihitā", "見解。第一禅"],
				[215, opening, "第二禅"],
				[216, opening, "第三禅"],
				[217, "83. ‘‘Idha kho pana vo, cunda", "削減"],
				[219, "‘‘‘Pare thīnamiddhapariyuṭṭhitā", "惛沈"],
			],
		);

		expect(result).toEqual({ 213: "私は聞いた", 219: "惛沈" });
	});

	it("記号・空白・発音記号・段落番号の写し方が違っても、同じ原文と認める", () => {
		const result = getSavedTexts(
			{
				2: "275. Evaṃ  me sutaṃ – ekaṃ samayaṃ bhagavā",
				3: "‘‘‘Jinaṃ vandatha gotamaṃ, jinaṃ vandāma gotamaṃ;",
			},
			[
				[2, "Evaṁ me sutaṁ - ekaṁ samayaṁ", "私は聞いた"],
				[3, "Jinam vandatha gotamam", "勝者を拝せよ"],
			],
		);

		expect(result).toEqual({ 2: "私は聞いた", 3: "勝者を拝せよ" });
	});

	it("番号だけの段落は、番号で確かめる", () => {
		const result = getSavedTexts({ 10: "12.", 11: "13.", 12: "14." }, [
			[10, "12.", "12."],
			[11, "13.", "13."],
			[12, "15.", "15."],
		]);

		expect(result).toEqual({ 10: "12." });
	});

	it("書き写しが短すぎて原文を確かめられない訳は返さない", () => {
		const sources = { 104: verse[104] };

		expect(getSavedTexts(sources, [[104, "", "空の書き写し"]])).toEqual({});
		expect(getSavedTexts(sources, [[104, "‘‘Dāsa", "短い"]])).toEqual({});
	});
});
