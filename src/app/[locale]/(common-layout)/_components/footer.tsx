import { Link } from "@tanstack/react-router";
import {
	FaDiscord,
	FaGithub,
	FaInstagram,
	FaXTwitter,
	FaYoutube,
} from "react-icons/fa6";
import { useLocale, useTranslations } from "use-intl";
import { socialProfiles } from "@/app/_constants/social-profiles";

const networks = [
	{ name: "Instagram", Icon: FaInstagram },
	{ name: "X", Icon: FaXTwitter },
	{ name: "YouTube", Icon: FaYoutube },
] as const;

export function Footer() {
	const locale = useLocale();
	const profiles = locale === "ja" ? socialProfiles.ja : socialProfiles.en;
	const t = useTranslations("Footer");
	return (
		<footer className="mt-auto grid min-h-60 place-items-center px-4 py-8 text-sm text-gray-600 dark:text-gray-300">
			<div className="grid gap-3">
				<div className="flex flex-wrap items-center justify-center gap-x-4">
					{networks.map(({ name, Icon }) => (
						<a
							className="inline-flex min-h-11 items-center gap-2 rounded-sm px-1 font-medium transition-colors hover:text-gray-900 dark:hover:text-white"
							href={profiles[name]}
							key={name}
							rel="me noopener noreferrer"
							target="_blank"
						>
							<Icon aria-hidden="true" size={20} />
							{name}
						</a>
					))}
				</div>
				<div className="flex flex-wrap items-center justify-center gap-4">
					<Link
						className="hover:text-gray-900 dark:hover:text-white"
						params={{ locale }}
						to="/$locale/privacy"
					>
						{t("privacyPolicy")}
					</Link>
					<Link
						className="hover:text-gray-900 dark:hover:text-white"
						params={{ locale }}
						to="/$locale/terms"
					>
						{t("termsOfService")}
					</Link>
					<a
						aria-label="GitHub"
						className="transition-colors hover:text-gray-900 dark:hover:text-white"
						href="https://github.com/ttizze/digital-buddhism"
						rel="noopener noreferrer"
						target="_blank"
					>
						<FaGithub size={24} />
					</a>
					<a
						aria-label="Discord"
						className="transition-colors hover:text-gray-900 dark:hover:text-white"
						href="https://discord.gg/2JfhZdu9zW"
						rel="noopener noreferrer"
						target="_blank"
					>
						<FaDiscord size={24} />
					</a>
				</div>
			</div>
		</footer>
	);
}
