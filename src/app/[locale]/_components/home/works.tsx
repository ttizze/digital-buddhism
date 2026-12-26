import type { ReactNode } from "react";

type Source = {
	pageSlug: string;
	/** ページの中の見出し */
	anchor: string;
	/** 法輪のどの線か。番号は canon-wheel/canon-places.gen.json と同じ */
	line: number;
	name: string;
};

export type Work = {
	youtubeId: string;
	title: ReactNode;
	/** 出典の一節 */
	pali: string;
	translation: ReactNode;
	sources: readonly Source[];
};

const PALI = {
	mallika: "Natthi kho me, mahārāja, kocañño attanā piyataro",
	angulimala: "Ṭhito ahaṃ, aṅgulimāla, tvañca tiṭṭhā",
	sona: "yadā te vīṇāya tantiyo accāyatā honti, api nu te vīṇā tasmiṃ samaye saravatī vā hoti kammaññā vā",
};

const PLACES = {
	mallika: {
		pageSlug: "tipitaka-s0301m-mul2-xml",
		anchor: "8-mallikāsuttaṃ",
		line: 351,
	},
	piyatara: {
		pageSlug: "tipitaka-s0503m-mul4-xml",
		anchor: "1-piyatarasuttaṃ",
		line: 526,
	},
	angulimala: {
		pageSlug: "tipitaka-s0202m-mul3-xml",
		anchor: "6-aṅgulimālasuttaṃ",
		line: 300,
	},
	sona: {
		pageSlug: "tipitaka-s0403m2-mul5-xml",
		anchor: "1-soṇasuttaṃ",
		line: 484,
	},
	sonaPabbajja: {
		pageSlug: "tipitaka-vin02m2-mul4-xml",
		anchor: "soṇassa-pabbajjā",
		line: 109,
	},
};

const japaneseWorks: readonly Work[] = [
	{
		youtubeId: "7CFa5qPciAU",
		title: (
			<>
				自分が
				<wbr />
				一番大切って、
				<wbr />
				ダメですか？
			</>
		),
		pali: PALI.mallika,
		translation: (
			<>
				大王よ、
				<wbr />
				私にとって、
				<wbr />
				自己よりも
				<wbr />
				さらに愛しい
				<wbr />
				他の誰かもいません
			</>
		),
		sources: [
			{ ...PLACES.mallika, name: "相応部3.8 マッリカー経" },
			{ ...PLACES.piyatara, name: "自説経5.1" },
		],
	},
	{
		youtubeId: "Nc42qv4WXdU",
		title: (
			<>
				殺人鬼が
				<wbr />
				全力疾走しても、
				<wbr />
				歩くブッダに
				<wbr />
				追いつけない
			</>
		),
		pali: PALI.angulimala,
		translation: (
			<>
				アングリマーラよ、
				<wbr />
				私は止まっている。
				<wbr />
				そなたこそ
				<wbr />
				止まるがよい
			</>
		),
		sources: [{ ...PLACES.angulimala, name: "中部86 アングリマーラ経" }],
	},
	{
		youtubeId: "sVwM4bL6JXo",
		title: (
			<>
				瞑想を
				<wbr />
				頑張りすぎて
				<wbr />
				足が裂けた弟子に、
				<wbr />
				ブッダが
				<wbr />
				教えたこと
			</>
		),
		pali: PALI.sona,
		translation: (
			<>
				あなたの
				<wbr />
				ヴィーナーの弦が
				<wbr />
				張りすぎているとき、
				<wbr />
				その時あなたの
				<wbr />
				ヴィーナーは
				<wbr />
				よい音色を
				<wbr />
				発するか、
				<wbr />
				あるいは
				<wbr />
				演奏に
				<wbr />
				適しているか
			</>
		),
		sources: [
			{ ...PLACES.sona, name: "増支部6.55" },
			{ ...PLACES.sonaPabbajja, name: "律蔵大品5.1" },
		],
	},
];

const englishWorks: readonly Work[] = [
	{
		youtubeId: "VR2uu6_K-2o",
		title: "Is It Wrong to Love Yourself Most?",
		pali: PALI.mallika,
		translation: "Great king, there is no one dearer to me than myself.",
		sources: [
			{ ...PLACES.mallika, name: "SN 3.8 Mallikā Sutta" },
			{ ...PLACES.piyatara, name: "Ud 5.1" },
		],
	},
	{
		youtubeId: "ia6HmWG_Uv4",
		title: "The Killer Who Could Not Catch the Buddha",
		pali: PALI.angulimala,
		translation: "I have stopped, Aṅgulimāla. You stop too.",
		sources: [{ ...PLACES.angulimala, name: "MN 86 Aṅgulimāla Sutta" }],
	},
	{
		youtubeId: "Kh2y7raxbiM",
		title: "He Meditated Until His Feet Bled",
		pali: PALI.sona,
		translation:
			"When the strings of your vīṇā were too tight, was it tuneful and fit to play?",
		sources: [
			{ ...PLACES.sona, name: "AN 6.55" },
			{ ...PLACES.sonaPabbajja, name: "Mahāvagga 5.1" },
		],
	},
];

/** 日本語以外の読者には、公式SNSと同じく英語の動画を案内する */
export function getWorks(locale: string): readonly Work[] {
	return locale === "ja" ? japaneseWorks : englishWorks;
}
