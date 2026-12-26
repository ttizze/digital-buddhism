import type { ReactNode } from "react";
import { BrandLink } from "@/app/[locale]/_components/brand-link";
import { HeaderScroll } from "./header-scroll";

export function HeaderFrame({
	locale,
	userSlot,
}: {
	locale: string;
	userSlot: ReactNode;
}) {
	return (
		<HeaderScroll>
			<BrandLink locale={locale} titleClassName="hidden sm:inline" />
			{userSlot}
		</HeaderScroll>
	);
}
