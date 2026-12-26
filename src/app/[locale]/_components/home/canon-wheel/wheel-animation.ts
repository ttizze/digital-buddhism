import {
	createWheelRenderer,
	type Color,
	type WheelColors,
} from "./draw-wheel";
import {
	buildWheelSheets,
	type CanonLengths,
	findNearestPlace,
	JEWEL,
	spokeAngle,
} from "./wheel-lines";
import {
	advanceMotion,
	INITIAL_MOTION,
	isSettled,
	isSpinningFast,
	type WheelFocus,
	type WheelMotion,
} from "./wheel-motion";
import { projectPoint, type ScreenPoint } from "./wheel-pose";

export type WheelAnimation = {
	show: (focus: WheelFocus) => void;
	/** 配色が変わったときに描き直す */
	redraw: () => void;
	/** 画面の点にある線の、経典の場所。回している間は選べないので undefined */
	placeAt: (clientX: number, clientY: number) => number | null | undefined;
	stop: () => void;
};

/** これより動いたら、線を選ぶのではなく、回し始めたとみなす */
const TURNING_PIXELS = 5;

/**
 * 法輪の描画と、動きの状態、手で回す操作を受け持つ。
 * 見えない間と止まっている間は描かない。描けない端末では null
 */
export function startWheelAnimation(
	{
		surface,
		canvas,
		names,
	}: {
		/** 手の動きを受ける、法輪全体の要素 */
		surface: HTMLElement;
		canvas: HTMLCanvasElement;
		/** 区分の名前を、スポークの順に子に持つ要素 */
		names: HTMLElement;
	},
	gl: WebGL2RenderingContext,
	lengths: CanonLengths,
): WheelAnimation | null {
	const sheets = buildWheelSheets(lengths);
	const lines = sheets.flat();
	let draw = createWheelRenderer(gl, sheets);
	if (!draw) return null;
	const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
	const listeners = new AbortController();
	let colors: WheelColors | null = null;
	let focus: WheelFocus = { kind: "none" };
	let motion = INITIAL_MOTION;
	let pointer: ScreenPoint | null = null;
	/** 押した所。そこから回したら、線を選ぶ操作とはみなさない */
	let press = { x: 0, y: 0, hasTurned: false };
	/** 押さえている手の今の所と、前に描いたときの所 */
	let hand: { at: ScreenPoint; drawnAt: ScreenPoint } | null = null;
	let isVisible = true;
	let request = 0;
	let previousTime = 0;

	const tick = (time: number) => {
		request = 0;
		const isReduced = reducedMotion.matches;
		const elapsed = Math.min(
			0.05,
			Math.max(0.001, (time - previousTime) / 1000),
		);
		previousTime = time;
		const next = advanceMotion(
			motion,
			{
				focus,
				pointer: isReduced ? null : pointer,
				grip: hand && { from: hand.drawnAt, to: hand.at },
			},
			lines,
			isReduced ? Number.POSITIVE_INFINITY : elapsed,
		);
		if (hand) hand.drawnAt = hand.at;
		const hasSettled = isSettled(motion, next);
		motion = next;
		colors ??= readColors(canvas);
		fitCanvas(canvas);
		draw?.(motion, colors);
		placeNames(names, motion);
		if (!hasSettled) requestTick();
	};
	const requestTick = () => {
		if (request === 0 && isVisible && !gl.isContextLost()) {
			request = requestAnimationFrame(tick);
		}
	};

	const toScreenPoint = (clientX: number, clientY: number): ScreenPoint => {
		const { left, top, width, height } = canvas.getBoundingClientRect();
		return [
			((clientX - left) / width) * 2 - 1,
			((clientY - top) / height) * 2 - 1,
		];
	};
	/** 2本目からの指には反応しない */
	const listen = (
		type:
			| "pointerdown"
			| "pointermove"
			| "pointerup"
			| "pointercancel"
			| "pointerleave",
		listener: (event: PointerEvent) => void,
	) => {
		surface.addEventListener(
			type,
			(event) => {
				if (event.isPrimary) listener(event);
			},
			{ signal: listeners.signal },
		);
	};
	const letGo = (keepsMomentum: boolean) => {
		if (!hand) return;
		hand = null;
		if (!keepsMomentum) motion = { ...motion, momentum: 0 };
		requestTick();
	};
	listen("pointerdown", ({ button, clientX, clientY }) => {
		if (button !== 0) return;
		const at = toScreenPoint(clientX, clientY);
		hand = { at, drawnAt: at };
		// 勢いよく回っている法輪は、押すと止まる。そのときも線は選ばない
		press = { x: clientX, y: clientY, hasTurned: isSpinningFast(motion) };
		requestTick();
	});
	listen("pointermove", ({ clientX, clientY, pointerId, pointerType }) => {
		const at = toScreenPoint(clientX, clientY);
		if (pointerType === "mouse") pointer = at;
		if (hand) {
			hand.at = at;
			const moved = Math.hypot(clientX - press.x, clientY - press.y);
			if (moved > TURNING_PIXELS && !surface.hasPointerCapture(pointerId)) {
				press.hasTurned = true;
				surface.setPointerCapture(pointerId);
			}
		}
		requestTick();
	});
	listen("pointerup", () => letGo(press.hasTurned));
	// ページのスクロールに切り替わったときなど
	listen("pointercancel", () => letGo(false));
	listen("pointerleave", () => {
		pointer = null;
		letGo(press.hasTurned);
		requestTick();
	});
	// 回し終えて手を離したときに、お経を開いてしまわないようにする
	surface.addEventListener(
		"click",
		(event) => {
			if (!press.hasTurned) return;
			event.preventDefault();
			event.stopPropagation();
		},
		{ capture: true, signal: listeners.signal },
	);
	// 端末が描画の資源を取り上げることがある。戻ったら作り直す
	canvas.addEventListener(
		"webglcontextlost",
		(event) => event.preventDefault(),
		{ signal: listeners.signal },
	);
	canvas.addEventListener(
		"webglcontextrestored",
		() => {
			draw = createWheelRenderer(gl, sheets);
			requestTick();
		},
		{ signal: listeners.signal },
	);

	const resizeObserver = new ResizeObserver(requestTick);
	resizeObserver.observe(canvas);
	const visibilityObserver = new IntersectionObserver((entries) => {
		// まとめて届いたときは、最後の通知が今の状態
		isVisible = entries.at(-1)?.isIntersecting ?? true;
		requestTick();
	});
	visibilityObserver.observe(canvas);
	requestTick();

	return {
		show: (nextFocus) => {
			focus = nextFocus;
			requestTick();
		},
		redraw: () => {
			colors = null;
			requestTick();
		},
		placeAt: (clientX, clientY) =>
			hand || isSpinningFast(motion)
				? undefined
				: findNearestPlace(lines, motion, toScreenPoint(clientX, clientY)),
		stop: () => {
			cancelAnimationFrame(request);
			listeners.abort();
			resizeObserver.disconnect();
			visibilityObserver.disconnect();
		},
	};
}

function fitCanvas(canvas: HTMLCanvasElement): void {
	const pixels = Math.round(canvas.clientWidth * Math.min(3, devicePixelRatio));
	if (canvas.width === pixels) return;
	canvas.width = pixels;
	canvas.height = pixels;
}

/** 名前は宝珠の外側に置く。上半分なら上、下半分なら下 */
function placeNames(names: HTMLElement, motion: WheelMotion): void {
	const half = names.clientWidth / 2;
	for (const [spoke, name] of [...names.children].entries()) {
		if (!(name instanceof HTMLElement)) continue;
		const strength = Math.max(motion.names * 0.62, motion.lit[spoke] ?? 0);
		name.style.opacity = strength.toFixed(3);
		if (strength < 0.01) continue;
		const angle = spokeAngle(spoke);
		const [x, y] = projectPoint(motion, [
			Math.cos(angle) * JEWEL.middle,
			Math.sin(angle) * JEWEL.middle,
			0,
		]);
		const [centerX, centerY] = projectPoint(motion, [0, 0, 0]);
		const isAbove = y < centerY - 0.05;
		const isBeside = Math.abs(y - centerY) < 0.25;
		const margin = name.offsetWidth / 2;
		const outward = isBeside ? Math.sign(x - centerX) * margin * 0.6 : 0;
		const left = Math.min(
			half - margin,
			Math.max(margin - half, x * half + outward),
		);
		const top = y * half + (isAbove ? -1 : 1) * (half * 0.05 + 14);
		name.style.translate = `calc(${left.toFixed(1)}px - 50%) calc(${top.toFixed(1)}px - 50%)`;
	}
}

function readColors(canvas: HTMLCanvasElement): WheelColors {
	const style = getComputedStyle(canvas);
	return {
		ink: toColor(style.color),
		accent: toColor(style.getPropertyValue("--wheel-accent")),
	};
}

/** CSS のどんな書き方の色も、赤・緑・青にする */
function toColor(css: string): Color {
	const context = document.createElement("canvas").getContext("2d");
	if (!context) return [0.5, 0.5, 0.5];
	context.fillStyle = css;
	context.fillRect(0, 0, 1, 1);
	const [red = 0, green = 0, blue = 0] = context.getImageData(0, 0, 1, 1).data;
	return [red / 255, green / 255, blue / 255];
}
