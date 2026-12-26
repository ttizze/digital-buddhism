import { createServerLogger } from "@/app/_service/logger.server";
import type { SegmentElement } from "../../types";
import {
	ensurePageLocaleTranslationProof,
	getOrCreateAIUser,
	getTranslatedSegmentIds,
	insertSegmentTranslations,
} from "../_db/mutations.server";
import { buildTranslationData } from "../_domain/build-translation-data";
import { extractTranslations } from "../_domain/extract-translations";
import { getTranslatedText } from "./get-translated-text.server";

const logger = createServerLogger("translate-chunk");

export async function translateChunk(
	aiModel: string,
	segments: SegmentElement[],
	targetLocale: string,
	pageId: number,
	title: string,
	translationContext: string,
) {
	const aiUserId = await getOrCreateAIUser(aiModel);
	const translatedSegmentIds = await getTranslatedSegmentIds(
		segments.map((segment) => segment.id),
		targetLocale,
		aiUserId,
	);
	const pendingSegments = segments.filter(
		(segment) => !translatedSegmentIds.has(segment.id),
	);
	if (pendingSegments.length === 0) return aiUserId;

	const translatedText = await getTranslatedText(
		aiModel,
		pendingSegments,
		targetLocale,
		title,
		translationContext,
	);
	const extracted = extractTranslations(translatedText);
	const translations = buildTranslationData(
		extracted,
		pendingSegments,
		targetLocale,
		aiUserId,
	);

	if (translations.length > 0) {
		await insertSegmentTranslations(translations);
		await ensurePageLocaleTranslationProof(pageId, targetLocale);
	}

	const savedSegmentIds = new Set(
		translations.map((translation) => translation.segmentId),
	);
	const remainingSegments = pendingSegments.filter(
		(segment) => !savedSegmentIds.has(segment.id),
	);
	if (remainingSegments.length > 0) {
		logger.error("一部要素は翻訳できませんでした", {
			pending_count: remainingSegments.length,
			// AIがその番号に返した、原文の書き写しと訳の出だし。返っていなければ無い
			pending_samples: remainingSegments.slice(0, 5).map(({ number }) => {
				const reply = extracted.find((element) => element.number === number);
				return {
					number,
					source: reply?.source,
					text: reply?.text.slice(0, 30),
				};
			}),
		});
		throw new Error(
			"部分的な翻訳のみ完了し、残存要素はQueue再試行の対象です。",
		);
	}

	return aiUserId;
}
