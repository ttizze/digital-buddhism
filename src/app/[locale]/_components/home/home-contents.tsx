import { Link } from "@tanstack/react-router";
import { type ReactNode, useRef } from "react";
import { useLocale, useTranslations } from "use-intl";
import { cn } from "@/lib/utils";
import type { WheelFocus } from "./canon-wheel/wheel-motion";
import { getWorks, type Work } from "./works";

/** 活動の一覧。作品を選ぶと、出典の一節が開き、法輪がその場所を示す */
export function HomeContents({
	focus,
	onFocus,
	onRelease,
}: {
	focus: WheelFocus;
	onFocus: (focus: WheelFocus) => void;
	onRelease: () => void;
}) {
	const locale = useLocale();
	const t = useTranslations("Home");
	return (
		<dl
			className="mt-6 lg:mt-10 lg:grid lg:grid-cols-[4rem_1fr] lg:*:[dd]:col-start-2"
			onBlur={onRelease}
			onPointerLeave={(event) => {
				if (event.pointerType === "mouse") onRelease();
			}}
		>
			<Label>{t("videos")}</Label>
			{getWorks(locale).map((work) => (
				<WorkItem
					isOpen={focus.kind === "sources" && focus.sources === work.sources}
					key={work.youtubeId}
					locale={locale}
					onOpen={() => onFocus({ kind: "sources", sources: work.sources })}
					work={work}
				/>
			))}
			<Label>{t("manga")}</Label>
			<dd className="py-1.5 text-neutral-500 lg:mt-2.5 dark:text-neutral-400/80">
				{t("inProduction")}
			</dd>
			<Label>{t("canon")}</Label>
			<dd className="text-muted-foreground transition-colors duration-300 hover:text-foreground lg:mt-2.5">
				<Link
					className="block py-1.5"
					onFocus={() => onFocus({ kind: "divisions" })}
					onPointerEnter={(event) => {
						if (event.pointerType === "mouse") onFocus({ kind: "divisions" });
					}}
					params={{ locale }}
					to="/$locale/tipitaka"
				>
					Tipiṭaka
				</Link>
			</dd>
		</dl>
	);
}

function Label({ children }: { children: ReactNode }) {
	return (
		<dt className="mt-4 text-[13px] text-neutral-500 lg:mt-0 lg:py-1.5 lg:text-[15px] lg:not-first:mt-2.5 dark:text-neutral-400/80">
			{children}
		</dt>
	);
}

/**
 * マウスは乗せると出典が開き、押すと動画へ進む。
 * 指では一度目で出典を開き、動画へは開いた中のリンクか、もう一度押して進む。
 */
function WorkItem({
	isOpen,
	locale,
	onOpen,
	work,
}: {
	isOpen: boolean;
	locale: string;
	onOpen: () => void;
	work: Work;
}) {
	const t = useTranslations("Home");
	const isTouchRef = useRef(false);
	const videoUrl = `https://www.youtube.com/shorts/${work.youtubeId}`;
	return (
		<dd
			className={cn(
				"transition-colors duration-300",
				!isOpen && "text-muted-foreground",
			)}
			onFocus={(event) => {
				if (event.target.matches(":focus-visible")) onOpen();
			}}
			onPointerEnter={(event) => {
				if (event.pointerType === "mouse") onOpen();
			}}
		>
			<a
				className="block py-1.5"
				href={videoUrl}
				onClick={(event) => {
					if (!isTouchRef.current || isOpen) return;
					event.preventDefault();
					onOpen();
				}}
				onPointerDown={(event) => {
					isTouchRef.current = event.pointerType !== "mouse";
				}}
				rel="noopener noreferrer"
				target="_blank"
			>
				{work.title}
			</a>
			<div
				className={cn(
					"grid transition-[grid-template-rows,visibility] duration-400 ease-out motion-reduce:transition-none",
					isOpen ? "grid-rows-[1fr]" : "invisible grid-rows-[0fr]",
				)}
			>
				<div className="ms-[3px] overflow-hidden border-s border-dashed border-foreground/25 ps-4.5 text-sm/[1.85]">
					<p className="pt-1 text-gray-500 dark:text-gray-400/80" lang="pi">
						{work.pali}
					</p>
					<p>{work.translation}</p>
					<p className="flex flex-wrap gap-x-4 pb-1.5 text-xs/6">
						{work.sources.map((source) => (
							<Link
								className="text-amber-700 underline-offset-4 hover:underline dark:text-amber-500"
								hash={source.anchor}
								key={source.line}
								params={{ locale, pageSlug: source.pageSlug }}
								to="/$locale/tipitaka/$pageSlug"
							>
								{source.name}
							</Link>
						))}
						<a
							className="hidden underline-offset-4 hover:underline [@media(hover:none)]:inline"
							href={videoUrl}
							rel="noopener noreferrer"
							target="_blank"
						>
							{t("watchVideo")}
						</a>
					</p>
				</div>
			</div>
		</dd>
	);
}
