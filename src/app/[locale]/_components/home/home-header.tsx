import { ClientOnly, Link } from "@tanstack/react-router";
import { ChevronDown, Search } from "lucide-react";
import { lazy, Suspense } from "react";
import { useTranslations } from "use-intl";
import { supportedLocaleOptions } from "@/app/_constants/locale";
import { BrandLink } from "../brand-link";

const LocaleSelector = lazy(() =>
	import("@/app/[locale]/(common-layout)/_components/header/locale-selector/client").then(
		(module) => ({ default: module.LocaleSelector }),
	),
);

export function HomeHeader({ locale }: { locale: string }) {
	const t = useTranslations("Search");
	const loading = <LocaleSelectorLoading locale={locale} />;
	return (
		<header className="flex h-17 items-center justify-between px-5 tracking-normal lg:z-10 lg:col-span-2 lg:h-19 lg:px-0">
			<BrandLink
				locale={locale}
				titleClassName="whitespace-nowrap text-base min-[390px]:text-[17px] lg:text-xl"
			/>
			<div className="flex items-center gap-3 lg:gap-4">
				<Link
					aria-label={t("linkLabel")}
					params={{ locale }}
					preload={false}
					to="/$locale/search"
				>
					<Search aria-hidden="true" className="size-6" />
				</Link>
				<ClientOnly fallback={loading}>
					<Suspense fallback={loading}>
						<LocaleSelector
							localeSelectorClassName="w-auto max-w-[110px] rounded-full border sm:w-[150px] sm:max-w-none"
							userPlan="free"
						/>
					</Suspense>
				</ClientOnly>
			</div>
		</header>
	);
}

function LocaleSelectorLoading({ locale }: { locale: string }) {
	return (
		<span className="flex max-w-[110px] items-center justify-between gap-2 rounded-full border px-4 py-2 sm:w-[150px] sm:max-w-none">
			<span className="truncate">
				{supportedLocaleOptions.find(({ code }) => code === locale)?.name}
			</span>
			<ChevronDown aria-hidden="true" className="size-4 shrink-0 opacity-50" />
		</span>
	);
}
