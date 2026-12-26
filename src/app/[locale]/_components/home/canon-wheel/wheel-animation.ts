import { drawWheel } from "./draw-wheel";
import {
	buildWheelLines,
	type CanonLengths,
	findNearestLine,
	halveLengths,
} from "./wheel-geometry";
import {
	advanceMotion,
	frameOf,
	isSettled,
	RESTING_MOTION,
	type WheelFocus,
} from "./wheel-motion";

export type WheelAnimation = {
	show: (focus: WheelFocus) => void;
	/** 配色が変わったときに描き直す */
	redraw: () => void;
	lineAt: (clientX: number, clientY: number) => number | null;
	stop: () => void;
};

/** これより小さい法輪では、線がつぶれないように2本ずつまとめる */
const HALVED_BELOW = 560;

/** canvas の描画と、動きの状態を受け持つ。見えない間と止まっている間は描かない */
export function startWheelAnimation(
	canvas: HTMLCanvasElement,
	context: CanvasRenderingContext2D,
	lengths: CanonLengths,
): WheelAnimation {
	const lines = buildWheelLines(lengths, 1);
	const halvedLines = buildWheelLines(halveLengths(lengths), 2);
	const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
	let focus: WheelFocus = { kind: "none" };
	let motion = RESTING_MOTION;
	let box = canvas.clientWidth;
	let isVisible = true;
	let request = 0;
	let previousTime = 0;

	const draw = () => {
		const ratio = Math.min(2, devicePixelRatio);
		const pixels = Math.round(box * ratio);
		if (canvas.width !== pixels) {
			canvas.width = pixels;
			canvas.height = pixels;
		}
		context.setTransform(ratio, 0, 0, ratio, 0, 0);
		context.clearRect(0, 0, box, box);
		const style = getComputedStyle(canvas);
		const isHalved = box < HALVED_BELOW;
		drawWheel(
			context,
			isHalved ? halvedLines : lines,
			isHalved ? 2 : 1,
			frameOf(motion, box),
			{
				ink: style.color,
				paper: style.backgroundColor,
				accent: style.getPropertyValue("--wheel-accent"),
			},
		);
	};
	const tick = (time: number) => {
		request = 0;
		const seconds = reducedMotion.matches
			? Number.POSITIVE_INFINITY
			: Math.min(0.05, (time - previousTime) / 1000);
		previousTime = time;
		const next = advanceMotion(motion, focus, lines, seconds);
		const hasSettled = isSettled(motion, next);
		motion = next;
		draw();
		if (!hasSettled) requestTick();
	};
	const requestTick = () => {
		if (request === 0 && isVisible) request = requestAnimationFrame(tick);
	};

	const resizeObserver = new ResizeObserver(() => {
		box = canvas.clientWidth;
		requestTick();
	});
	resizeObserver.observe(canvas);
	const visibilityObserver = new IntersectionObserver((entries) => {
		// まとめて届いたときは、最後の通知が今の状態
		isVisible = entries.at(-1)?.isIntersecting ?? true;
		requestTick();
	});
	visibilityObserver.observe(canvas);
	draw();

	return {
		show: (nextFocus) => {
			focus = nextFocus;
			requestTick();
		},
		redraw: requestTick,
		lineAt: (clientX, clientY) => {
			const { left, top } = canvas.getBoundingClientRect();
			const { pose } = frameOf(motion, box);
			return findNearestLine(lines, pose, clientX - left, clientY - top);
		},
		stop: () => {
			cancelAnimationFrame(request);
			resizeObserver.disconnect();
			visibilityObserver.disconnect();
		},
	};
}
