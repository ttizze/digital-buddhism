import { useRef, useState } from "react";
import { useLocale, useTranslations } from "use-intl";
import { OrganizationJsonLd, WebSiteJsonLd } from "@/components/seo/json-ld";
import { cn } from "@/lib/utils";
import { CanonWheel } from "./canon-wheel/canon-wheel";
import type { WheelFocus } from "./canon-wheel/wheel-motion";
import { characterCount } from "./canon-wheel/canon-lengths.gen.json";
import { HomeContents } from "./home-contents";
import { HomeFooter } from "./home-footer";
import { HomeHeader } from "./home-header";

const RESTING: WheelFocus = { kind: "none" };
/** マウスが一覧・法輪・お経の名前の間を移る間は、選んだものを保つ */
const RELEASE_MILLISECONDS = 500;

const richTags = { wbr: () => <wbr />, br: () => <br /> };

/** 公式トップ。一覧で選んだ作品と、法輪の上で選んだ線は、同時には一つだけ */
export function HomePage() {
	const locale = useLocale();
	const t = useTranslations("Home");
	const [focus, setFocus] = useState<WheelFocus>(RESTING);
	const releaseTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

	const select = (next: WheelFocus) => {
		clearTimeout(releaseTimerRef.current);
		releaseTimerRef.current = undefined;
		setFocus(next);
	};
	const release = () => {
		releaseTimerRef.current ??= setTimeout(
			() => select(RESTING),
			RELEASE_MILLISECONDS,
		);
	};

	return (
		<div className="grid min-h-[calc(100svh-var(--consent-bar-height,0px))] break-keep text-[15px]/[1.9] tracking-[0.04em] lg:grid-cols-[35rem_minmax(0,1fr)] lg:grid-rows-[auto_minmax(0,1fr)_auto] lg:px-10">
			<OrganizationJsonLd />
			<WebSiteJsonLd locale={locale} />
			<HomeHeader locale={locale} />
			<main className="contents lg:*:row-start-2">
				<CanonWheel focus={focus} onFocus={select} onRelease={release} />
				<div className="mx-auto w-full max-w-140 px-5 lg:col-start-1 lg:flex lg:flex-col lg:justify-between lg:px-0 lg:pt-7 lg:pb-9">
					<div>
						<h1 className="text-lg/[1.85] lg:text-xl/[1.85]">
							{t.rich("mission", richTags)}
						</h1>
						<p className="mt-3.5 text-muted-foreground">
							{t.rich("summary", richTags)}
						</p>
					</div>
					<HomeContents focus={focus} onFocus={select} onRelease={release} />
				</div>
				<p
					className={cn(
						"mx-auto w-full max-w-140 px-5 pt-7 text-xs/[1.9] text-neutral-500 lg:z-10 lg:col-start-2 lg:mx-0 lg:max-w-none lg:self-end lg:px-0 lg:text-end dark:text-neutral-400/80",
						// 広い画面では、同じ場所に選んだお経の名前が出る
						focus.kind === "line" && "lg:invisible",
					)}
				>
					{t.rich("legend", { ...richTags, count: characterCount })}
				</p>
			</main>
			<HomeFooter locale={locale} />
		</div>
	);
}
