import type {
	SegmentElement,
	SegmentTranslationData,
	TranslatedElement,
} from "../../types";

/** となり合う段落を見分けるために比べる、出だしの文字数 */
const OPENING_LENGTH = 20;
/** 書き写しとして認める最短の文字数（原文がこれより短ければ全文） */
const MIN_COPY_LENGTH = 8;

/** 記号・空白・発音記号の違いを除いた出だし。文字の無い段落は数字で比べる */
function getOpening(text: string) {
	const plain = text.normalize("NFKD").toLowerCase();
	const letters = plain.replace(/\P{L}/gu, "");
	return (letters || plain.replace(/\P{N}/gu, "")).slice(0, OPENING_LENGTH);
}

function isCopyOf(copy: string, opening: string) {
	const copied = getOpening(copy);
	return (
		opening.startsWith(copied) &&
		copied.length >= Math.min(opening.length, MIN_COPY_LENGTH)
	);
}

/** 原文に文字があるのに、訳が空欄か番号だけになっているか */
function isBlank(translation: string, source: string) {
	return /\p{L}/u.test(source) && !/\p{L}/u.test(translation);
}

/**
 * AIの返答のうち、書き写された原文がその番号の段落と一致する訳だけを、
 * DB保存用データにする。
 *
 * AIは2行を1つの訳にまとめると、続きの番号をずらすか、余った行を空欄や番号で埋める。
 * まとめた訳は訳の無い段落の直前に付いているので、直前の訳も受け取らない。
 * 出だしが同じ段落が続く間は、書き写しではずれに気づけないので、さらにさかのぼる。
 */
export function buildTranslationData(
	extracted: readonly TranslatedElement[],
	segments: readonly SegmentElement[],
	locale: string,
	userId: string,
) {
	const translations = new Map(
		extracted.map((element) => [element.number, element]),
	);
	const rows: SegmentTranslationData[] = [];
	let nextOpening = "";
	let isNextTrusted = true;

	for (const segment of segments.toReversed()) {
		const opening = getOpening(segment.text);
		const translation = translations.get(segment.number);
		const isTranslated =
			translation !== undefined &&
			isCopyOf(translation.source, opening) &&
			!isBlank(translation.text, segment.text);
		if (isTranslated && isNextTrusted) {
			rows.push({
				locale,
				text: translation.text,
				userId,
				segmentId: segment.id,
			});
		}
		isNextTrusted = isTranslated && (isNextTrusted || opening !== nextOpening);
		nextOpening = opening;
	}

	return rows.toReversed();
}
