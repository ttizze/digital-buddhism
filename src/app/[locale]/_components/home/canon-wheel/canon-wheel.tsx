import { Link, linkOptions } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useTheme } from "next-themes";
import { type MouseEvent, useEffect, useRef, useState } from "react";
import { useLocale } from "use-intl";
import { cn } from "@/lib/utils";
import lengths from "./canon-lengths.gen.json";
import { type CanonPlace, useCanonPlace } from "./use-canon-place";
import { startWheelAnimation, type WheelAnimation } from "./wheel-animation";
import { HUB_RADIUS, RIM, SPOKE_COUNT, spokeAngle } from "./wheel-lines";
import type { WheelFocus } from "./wheel-motion";
import { VIEW_RADIUS } from "./wheel-pose";

const DIVISION_NAMES = [
	"Vinaya",
	"Dīgha",
	"Majjhima",
	"Saṃyutta",
	"Aṅguttara",
	"Khuddaka",
	"Abhidhamma",
	"Visuddhimagga",
];

/**
 * 経典の全文でできた法輪。どの線も経典の中の場所を指し、そこへのリンクになる。
 * マウスは線に乗せて選び、線か名前を押して開く。指では押して選び、下に出る名前から開く。
 * つかんで動かすと回る。キーボードと読み上げには、同じ内容の経典一覧へのリンクがある。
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
	const surfaceRef = useRef<HTMLAnchorElement>(null);
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const namesRef = useRef<HTMLDivElement>(null);
	const animationRef = useRef<WheelAnimation>(null);
	const isTouchRef = useRef(false);
	const [isDrawn, setIsDrawn] = useState(false);
	const line = focus.kind === "line" ? focus.line : null;
	const place = useCanonPlace(line, locale);

	useEffect(() => {
		const [surface, canvas, names] = [
			surfaceRef.current,
			canvasRef.current,
			namesRef.current,
		];
		const gl = canvas?.getContext("webgl2", { antialias: false });
		if (!surface || !canvas || !names || !gl) return;
		const animation = startWheelAnimation(
			{ surface, canvas, names },
			gl,
			lengths,
		);
		if (!animation) return;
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
		const next = animationRef.current?.placeAt(clientX, clientY);
		if (next === undefined) return;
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
				className="relative mx-auto block aspect-square w-full max-w-120 touch-pan-y touch-pinch-zoom select-none [-webkit-touch-callout:none] active:cursor-grabbing lg:col-start-2 lg:-mt-8 lg:max-w-[calc(100svh-9.5rem-var(--consent-bar-height,0px))]"
				draggable={false}
				onClick={(event) => {
					if (!isTouchRef.current || !animationRef.current) return;
					event.preventDefault();
					pointTo(event);
				}}
				onContextMenu={(event) => {
					// 指で押さえたまま回すときに、リンクのメニューを出さない
					if (isTouchRef.current) event.preventDefault();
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
				ref={surfaceRef}
				tabIndex={-1}
			>
				<Sketch isHidden={isDrawn} />
				<canvas
					className="absolute inset-0 size-full text-foreground [--wheel-accent:var(--color-amber-600)] dark:[--wheel-accent:var(--color-amber-500)]"
					ref={canvasRef}
				/>
				<div
					className="absolute inset-0 text-[11.5px]/none text-shadow-[0_0_4px_var(--background)]"
					ref={namesRef}
				>
					{DIVISION_NAMES.map((name) => (
						<span className="absolute top-1/2 left-1/2 opacity-0" key={name}>
							{name}
						</span>
					))}
				</div>
				{/* 外枠の左右は、縦に動かしても回せる。ほかの所の縦の動きはスクロールになる */}
				<span className="absolute inset-y-[27%] left-0 w-[19%] touch-none" />
				<span className="absolute inset-y-[27%] right-0 w-[19%] touch-none" />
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

/** 線を彫る前の下書き。canvas で描けない環境では、これが法輪になる */
function Sketch({ isHidden }: { isHidden: boolean }) {
	return (
		<svg
			className={cn(
				"absolute inset-0 size-full text-foreground/40 transition-opacity duration-1000 motion-reduce:transition-none",
				isHidden && "opacity-0",
			)}
			fill="none"
			stroke="currentColor"
			strokeWidth="0.004"
			viewBox={`${-VIEW_RADIUS} ${-VIEW_RADIUS} ${VIEW_RADIUS * 2} ${VIEW_RADIUS * 2}`}
		>
			{[HUB_RADIUS, RIM.inner, RIM.groove, RIM.outer].map((radius) => (
				<circle key={radius} r={radius} />
			))}
			{Array.from({ length: SPOKE_COUNT }, (_, spoke) => {
				const [cos, sin] = [
					Math.cos(spokeAngle(spoke)),
					Math.sin(spokeAngle(spoke)),
				];
				return (
					<line
						key={DIVISION_NAMES[spoke]}
						x1={(cos * HUB_RADIUS).toFixed(3)}
						x2={(cos * RIM.inner).toFixed(3)}
						y1={(sin * HUB_RADIUS).toFixed(3)}
						y2={(sin * RIM.inner).toFixed(3)}
					/>
				);
			})}
		</svg>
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
				// 長い訳が法輪を覆わないように、2行までにする
				<span className="line-clamp-2" key={source}>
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
