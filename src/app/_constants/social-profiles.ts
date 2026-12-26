export const socialProfiles = {
	en: {
		Instagram: "https://www.instagram.com/digitalbuddhism/",
		X: "https://x.com/digitalbuddhism",
		YouTube: "https://www.youtube.com/@digitalbuddhism",
	},
	ja: {
		Instagram: "https://www.instagram.com/digitalbuddhismjp/",
		X: "https://x.com/digibuddhismjp",
		YouTube: "https://www.youtube.com/@digitalbuddhismjp",
	},
};

/** 日本語の読者には日本語の、それ以外の読者には英語の公式アカウントを案内する */
export function getSocialProfiles(locale: string) {
	return locale === "ja" ? socialProfiles.ja : socialProfiles.en;
}

export const communityLinks = {
	GitHub: "https://github.com/ttizze/digital-buddhism",
	Discord: "https://discord.gg/2JfhZdu9zW",
};
