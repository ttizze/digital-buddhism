import { Link, linkOptions } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useTheme } from "next-themes";
import { type MouseEvent, useEffect, useRef, useState } from "react";
import { useLocale } from "use-intl";
import { cn } from "@/lib/utils";
import { type CanonPlace, useCanonPlace } from "./use-canon-place";
import { startWheelAnimation, type WheelAnimation } from "./wheel-animation";
import type { WheelFocus } from "./wheel-motion";
import lengths from "./canon-lengths.gen.json";

/**
 * 経典の全文でできた法輪。どの線も経典の中の場所を指し、そこへのリンクになる。
 * マウスは線に乗せて選び、線か名前を押して開く。指では押して選び、下に出る名前から開く。
 * キーボードと読み上げには、同じ内容の経典一覧へのリンクがある。
 */
export function CanonWheel({
	focus,
	onFocus,
	onRelease,
}: {
	focus: WheelFocus;
	onFocus: (focus: WheelFocus) => void;
	onRelease: () => void;
}) {
	const locale = useLocale();
	const { resolvedTheme } = useTheme();
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const animationRef = useRef<WheelAnimation>(null);
	const isTouchRef = useRef(false);
	const [isDrawn, setIsDrawn] = useState(false);
	const line = focus.kind === "line" ? focus.line : null;
	const place = useCanonPlace(line, locale);

	useEffect(() => {
		const canvas = canvasRef.current;
		const context = canvas?.getContext("2d");
		if (!canvas || !context) return;
		const animation = startWheelAnimation(canvas, context, lengths);
		animationRef.current = animation;
		setIsDrawn(true);
		return () => {
			animation.stop();
			animationRef.current = null;
		};
	}, []);
	useEffect(() => {
		animationRef.current?.show(focus);
	}, [focus]);
	useEffect(() => {
		animationRef.current?.redraw();
	}, [resolvedTheme]);

	const pointTo = ({ clientX, clientY }: MouseEvent) => {
		const next = animationRef.current?.lineAt(clientX, clientY) ?? null;
		if (next !== null) {
			// 同じ線でも伝えて、離れたときの解除を取り消す
			onFocus(next === line ? focus : { kind: "line", line: next });
		} else if (line !== null) {
			onRelease();
		}
	};

	return (
		<>
			<Link
				{...(place
					? articleLink(place, locale)
					: linkOptions({ to: "/$locale/tipitaka", params: { locale } }))}
				aria-hidden="true"
				className="relative mx-auto block aspect-square w-full max-w-120 select-none lg:col-start-2 lg:-mt-8 lg:max-w-[calc(100svh-9.5rem)]"
				onClick={(event) => {
					if (!isTouchRef.current) return;
					event.preventDefault();
					pointTo(event);
				}}
				onPointerDown={(event) => {
					isTouchRef.current = event.pointerType !== "mouse";
				}}
				onPointerLeave={(event) => {
					if (event.pointerType === "mouse" && line !== null) onRelease();
				}}
				onPointerMove={(event) => {
					if (event.pointerType === "mouse") pointTo(event);
				}}
				tabIndex={-1}
			>
				{/* canvas が動き出すまでの最初の表示 */}
				<img
					alt=""
					className={cn(
						"absolute inset-0 size-full dark:invert",
						isDrawn && "invisible",
					)}
					fetchPriority="high"
					src="/home/wheel.svg"
				/>
				<canvas
					className={cn(
						"absolute inset-0 size-full bg-background text-foreground [--wheel-accent:var(--color-amber-600)] dark:[--wheel-accent:var(--color-amber-500)]",
						!isDrawn && "invisible",
					)}
					ref={canvasRef}
				/>
			</Link>
			<div
				className={cn(
					"grid transition-[grid-template-rows] duration-300 motion-reduce:transition-none lg:z-10 lg:col-start-2 lg:self-end lg:text-end lg:transition-none",
					place ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
				)}
				onPointerEnter={(event) => {
					if (event.pointerType === "mouse") onFocus(focus);
				}}
				onPointerLeave={(event) => {
					if (event.pointerType === "mouse") onRelease();
				}}
			>
				<div className="overflow-hidden">
					{place && <PlaceName locale={locale} place={place} />}
				</div>
			</div>
		</>
	);
}

/** 線が指す場所の名前。一番細かい名前を目立たせる */
function PlaceName({ locale, place }: { locale: string; place: CanonPlace }) {
	return (
		<Link
			{...articleLink(place, locale)}
			className="mx-auto block max-w-140 px-5 pt-2 pb-4 text-sm/6 text-muted-foreground *:last:text-foreground lg:max-w-none lg:p-0"
		>
			<span className="block text-xs/6">{place.path}</span>
			{place.names.map(({ source, translation }, index) => (
				<span className="block" key={source}>
					<span lang="pi">{source}</span>
					{translation && <span className="ms-3">{translation}</span>}
					{index === place.names.length - 1 && (
						<ArrowRight
							aria-hidden="true"
							className="ms-2 inline size-3.5 align-[-0.125em] rtl:rotate-180"
						/>
					)}
				</span>
			))}
		</Link>
	);
}

function articleLink({ anchor, pageSlug }: CanonPlace, locale: string) {
	return linkOptions({
		to: "/$locale/tipitaka/$pageSlug",
		params: { locale, pageSlug },
		hash: anchor,
	});
}
