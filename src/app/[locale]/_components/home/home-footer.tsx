import { Link } from "@tanstack/react-router";
import { useTranslations } from "use-intl";
import {
	communityLinks,
	getSocialProfiles,
} from "@/app/_constants/social-profiles";

export function HomeFooter({ locale }: { locale: string }) {
	const t = useTranslations("Footer");
	return (
		<footer className="mx-auto flex w-full max-w-140 flex-wrap gap-x-5.5 gap-y-1 px-5 pt-6 pb-7 text-[13px] text-neutral-500 *:hover:text-foreground lg:col-span-2 lg:max-w-none lg:px-0 lg:pt-3 dark:text-neutral-400/80">
			{Object.entries({
				...getSocialProfiles(locale),
				...communityLinks,
			}).map(([name, href]) => (
				<a href={href} key={name} rel="me noopener noreferrer" target="_blank">
					{name}
				</a>
			))}
			<Link className="lg:ms-auto" params={{ locale }} to="/$locale/privacy">
				{t("privacyPolicy")}
			</Link>
			<Link params={{ locale }} to="/$locale/terms">
				{t("termsOfService")}
			</Link>
		</footer>
	);
}
