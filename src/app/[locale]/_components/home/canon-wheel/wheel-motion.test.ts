import { describe, expect, it } from "vite-plus/test";
import lengths from "./canon-lengths.gen.json";
import { buildWheelSheets, JEWEL, RIM, spokeAngle } from "./wheel-lines";
import {
	advanceMotion,
	INITIAL_MOTION,
	isSettled,
	isSpinningFast,
	type WheelFocus,
	type WheelInput,
	type WheelMotion,
} from "./wheel-motion";
import { projectPoint, type ScreenPoint } from "./wheel-pose";

const FRAME = 1 / 60;
const lines = buildWheelSheets(lengths).flat();
const majjhimaLine =
	lines.find(({ place, spoke }) => place !== null && spoke === 2)?.place ?? -1;
const free = (focus: WheelFocus): WheelInput => ({
	focus,
	pointer: null,
	grip: null,
});
const resting = free({ kind: "none" });
const choosing = free({ kind: "line", line: majjhimaLine });
const showingSource = free({
	kind: "sources",
	sources: [{ line: majjhimaLine }],
});

function play(
	motion: WheelMotion,
	input: WheelInput,
	seconds: number,
): WheelMotion {
	let current = motion;
	for (let time = 0; time < seconds; time += FRAME) {
		current = advanceMotion(current, input, lines, FRAME);
	}
	return current;
}

/** 画面と同じく、動きが落ち着いたところで止める */
function settle(motion: WheelMotion, input: WheelInput): WheelMotion {
	const next = advanceMotion(motion, input, lines, FRAME);
	return isSettled(motion, next) ? next : settle(next, input);
}

/** 手を path の上で1コマずつ動かす */
function drag(
	motion: WheelMotion,
	path: ScreenPoint[],
	seconds: number,
): WheelMotion {
	return path.slice(1).reduce((current, to, step) => {
		const from = path[step] ?? to;
		return advanceMotion(
			current,
			{ ...resting, grip: { from, to } },
			lines,
			seconds,
		);
	}, motion);
}

/** 外枠の上を、中心から見て from から to まで（ラジアン）なぞる */
function alongRim(from: number, to: number): ScreenPoint[] {
	return Array.from({ length: 21 }, (_, step) => {
		const angle = from + ((to - from) * step) / 20;
		return projectPoint({ spin: 0, tilt: INITIAL_MOTION.tilt }, [
			Math.cos(angle) * RIM.groove,
			Math.sin(angle) * RIM.groove,
			0,
		]);
	});
}

describe("法輪の動き", () => {
	it("線を彫り終え、最初の波が外へ抜けてから、時計回りに回り始める", () => {
		const frames = [INITIAL_MOTION];
		for (let time = 0; time < 8; time += FRAME) {
			frames.push(play(frames.at(-1) ?? INITIAL_MOTION, resting, FRAME));
		}

		const waving = frames.find(({ wave }) => wave < RIM.outer);
		const started = frames.find(({ spin }) => spin !== 0);
		expect(waving?.spin).toBe(0);
		expect(started?.spin).toBeGreaterThan(0);
		expect(started?.carved).toBe(frames.at(-1)?.carved);
		expect(started?.wave).toBeGreaterThan(JEWEL.tip);
	});

	it("回り始めた後は、次の波が伝わる間も回り続ける", () => {
		const waving = play(INITIAL_MOTION, resting, 11);
		expect(waving.wave).toBeLessThan(RIM.outer);

		const next = play(waving, resting, FRAME);
		expect(next.spin).toBeGreaterThan(waving.spin);
		expect(isSettled(waving, next)).toBe(false);
	});

	it("線を選ぶと、その場で止まって線が光り、離れると消えてまた回る", () => {
		const turning = play(INITIAL_MOTION, resting, 6);
		expect(turning.spin).toBeGreaterThan(0);

		const chosen = play(turning, choosing, 3);
		expect(chosen.spin).toBe(turning.spin);
		expect(chosen.marks.get(majjhimaLine)).toBe(1);
		expect(chosen.lit[2]).toBeCloseTo(1, 2);

		const released = play(chosen, resting, 2);
		expect(released.marks.size).toBe(0);
		expect(released.lit[2]).toBeCloseTo(0, 2);
		expect(released.spin).toBeGreaterThan(chosen.spin);
	});

	it("止まった後で隣の線へ移っても、前の線の色は残らない", () => {
		const chosen = settle(INITIAL_MOTION, choosing);

		const moved = settle(
			chosen,
			free({ kind: "line", line: majjhimaLine + 1 }),
		);

		expect([...moved.marks]).toEqual([[majjhimaLine + 1, 1]]);
	});

	it("出典を選ぶと、奥へ倒れて、出典のスポークが手前の左を向く", () => {
		const shown = play(INITIAL_MOTION, showingSource, 5);

		const [x, y] = projectPoint(shown, [
			Math.cos(spokeAngle(2)),
			Math.sin(spokeAngle(2)),
			0,
		]);
		expect(shown.tilt[0]).toBeGreaterThan(0.7);
		expect(x).toBeLessThan(0);
		expect(y).toBeGreaterThan(0);
	});

	it("動きを減らす設定では、一度で行き先へ移り、回らない", () => {
		const shown = advanceMotion(INITIAL_MOTION, showingSource, lines, Infinity);
		expect(
			isSettled(shown, advanceMotion(shown, showingSource, lines, Infinity)),
		).toBe(true);

		const rested = advanceMotion(shown, resting, lines, Infinity);
		expect(rested.spin).toBe(shown.spin);
		expect(
			isSettled(rested, advanceMotion(rested, resting, lines, Infinity)),
		).toBe(true);
	});
});

describe("手で回す", () => {
	it.each([
		["時計回り", 0.3, 1.5],
		["反時計回り", 0.3, -0.9],
	])(
		"外枠をつかんで%sに動かすと、つかんだ所が手についてくる",
		(_, from, to) => {
			const turned = drag(INITIAL_MOTION, alongRim(from, to), FRAME);

			expect(turned.spin).toBeCloseTo(to - from, 2);
		},
	);

	it("動かしながら離すと、同じ向きに回り続けて、だんだん弱まる", () => {
		const thrown = drag(INITIAL_MOTION, alongRim(0.3, -1.7), FRAME);
		expect(isSpinningFast(thrown)).toBe(true);

		const soon = play(thrown, resting, 0.5);
		const later = play(soon, resting, 0.5);
		expect(soon.spin).toBeLessThan(thrown.spin);
		expect(soon.spin - later.spin).toBeGreaterThan(0);
		expect(soon.spin - later.spin).toBeLessThan(thrown.spin - soon.spin);
		expect(isSpinningFast(play(later, resting, 8))).toBe(false);
	});

	it("止めてから離すと、勢いは付かない", () => {
		const path = alongRim(0.3, 1.5);
		const held = path.at(-1) ?? [0, 0];

		const stopped = drag(
			INITIAL_MOTION,
			[...path, ...Array.from({ length: 30 }, () => held)],
			FRAME,
		);

		expect(isSpinningFast(stopped)).toBe(false);
	});

	it("中心を通って右へ動かすと、回らずに面が傾き、離すと元の傾きに戻る", () => {
		const pushed = drag(
			INITIAL_MOTION,
			Array.from({ length: 11 }, (_, step) => [-0.1 + step * 0.02, 0]),
			FRAME,
		);
		expect(pushed.spin).toBeCloseTo(0, 1);
		expect(pushed.tilt[1]).toBeLessThan(INITIAL_MOTION.tilt[1] - 0.1);

		const released = play(pushed, resting, 3);
		expect(released.tilt[1]).toBeCloseTo(INITIAL_MOTION.tilt[1], 3);
	});

	it("どれだけ押しても、真横を向くまでは傾かない", () => {
		const pushed = drag(
			INITIAL_MOTION,
			Array.from({ length: 200 }, (_, step) => [step * 0.01, step * 0.01]),
			FRAME,
		);

		const [faceX, faceY] = [
			projectPoint(pushed, [RIM.outer, 0, 0]),
			projectPoint(pushed, [0, RIM.outer, 0]),
		];
		// 面を真横から見ると、面積が0になる
		const area = Math.abs(faceX[0] * faceY[1] - faceX[1] * faceY[0]);
		expect(area).toBeGreaterThan(0.3);
	});

	it("法輪から遠く離れるまで手を動かしても、また元の動きに戻る", () => {
		const far = drag(
			INITIAL_MOTION,
			[
				[0, 0.5],
				[0, -4],
				[0, -40],
				[-30, 20],
				[0, 0],
			],
			FRAME,
		);

		const after = play(far, resting, 12);
		expect(after.tilt[0]).toBeCloseTo(INITIAL_MOTION.tilt[0], 3);
		expect(after.turning).toBeCloseTo(0.07, 3);
		expect(after.momentum).toBe(0);
	});

	it("動きを減らす設定でも手で回せて、離すとすぐ止まる", () => {
		const turned = drag(INITIAL_MOTION, alongRim(0.3, 1.5), Infinity);
		expect(turned.spin).toBeCloseTo(1.2, 2);

		const released = advanceMotion(turned, resting, lines, Infinity);
		expect(released.spin).toBe(turned.spin);
	});
});
