const MAX_CHUNK_SIZE = 10000;

// モデルごとの最大チャンクサイズ（文字数）
// 詩ばかりのページでは、原文の書き写しも含めた出力が20,000文字で約36,000トークンになる
const MODEL_MAX_CHUNK_SIZES = new Map([
	// OpenAI GPT-5 models
	["gpt-5-nano-2025-08-07", 30000],
	// DeepSeek models
	["deepseek-reasoner", 20000],
	["deepseek-chat", 20000],
	// Current Gemini models（出力65,536トークン上限）
	["gemini-3.7-flash", 20000],
	["gemini-3.1-pro-preview", 20000],
	["gemini-3.1-flash-lite", 20000],
]);

export function getMaxChunkSizeForModel(model: string): number {
	return MODEL_MAX_CHUNK_SIZES.get(model) ?? MAX_CHUNK_SIZE;
}
