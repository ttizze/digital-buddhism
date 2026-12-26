import { describe, expect, it } from "vite-plus/test";
import lengths from "./canon-lengths.gen.json";
import { buildWheelLines, projectPoint, spokeAngle } from "./wheel-geometry";
import {
	advanceMotion,
	frameOf,
	isSettled,
	RESTING_MOTION,
	type WheelFocus,
	type WheelMotion,
} from "./wheel-motion";

const lines = buildWheelLines(lengths, 1);
const majjhimaLine = lines.find(({ spoke }) => spoke === 2)?.index ?? -1;

function play(
	motion: WheelMotion,
	focus: WheelFocus,
	seconds: number,
): WheelMotion {
	let current = motion;
	for (let time = 0; time < seconds; time += 1 / 60) {
		current = advanceMotion(current, focus, lines, 1 / 60);
	}
	return current;
}

/** 画面と同じく、動きが落ち着いたところで止める */
function settle(motion: WheelMotion, focus: WheelFocus): WheelMotion {
	const next = advanceMotion(motion, focus, lines, 1 / 60);
	return isSettled(motion, next) ? next : settle(next, focus);
}

describe("法輪の動き", () => {
	it("何も選んでいない間は、正面を向いて回り続ける", () => {
		const after = play(RESTING_MOTION, { kind: "none" }, 10);

		expect(after.spin).toBeGreaterThan(0.3);
		expect(after.pitch).toBe(0);
		expect(isSettled(after, play(after, { kind: "none" }, 1 / 60))).toBe(false);
	});

	it("線を選ぶと、その場で止まって線が光り、離れると消える", () => {
		const turning = play(RESTING_MOTION, { kind: "none" }, 3);
		const focus = { kind: "line", line: majjhimaLine } as const;

		const chosen = play(turning, focus, 3);
		expect(chosen.spin).toBe(turning.spin);
		expect(chosen.marks.get(majjhimaLine)).toBe(1);
		expect(chosen.lit[2]).toBeCloseTo(1, 2);

		const released = play(chosen, { kind: "none" }, 2);
		expect(released.marks.size).toBe(0);
		expect(released.lit[2]).toBeCloseTo(0, 2);
	});

	it("止まった後で隣の線へ移っても、前の線の色は残らない", () => {
		const chosen = settle(RESTING_MOTION, { kind: "line", line: majjhimaLine });

		const moved = settle(chosen, { kind: "line", line: majjhimaLine + 1 });

		expect([...moved.marks]).toEqual([[majjhimaLine + 1, 1]]);
	});

	it("出典を選ぶと、奥へ倒れて、出典のスポークが手前の左を向く", () => {
		const focus: WheelFocus = {
			kind: "sources",
			sources: [{ line: majjhimaLine }],
		};

		const { pose } = frameOf(play(RESTING_MOTION, focus, 5), 750);
		const knob = projectPoint(
			pose,
			Math.cos(spokeAngle(2)),
			Math.sin(spokeAngle(2)),
			0,
		);

		expect(pose.rise).toBeCloseTo(1, 3);
		expect(knob.x).toBeLessThan(pose.cx);
		expect(knob.y).toBeGreaterThan(pose.cy);
	});

	it("動きを減らす設定では、一度で行き先へ移り、回らない", () => {
		const focus: WheelFocus = {
			kind: "sources",
			sources: [{ line: majjhimaLine }],
		};

		const moved = advanceMotion(RESTING_MOTION, focus, lines, Infinity);
		expect(moved.rise).toBe(1);
		expect(isSettled(moved, advanceMotion(moved, focus, lines, Infinity))).toBe(
			true,
		);

		const rested = advanceMotion(moved, { kind: "none" }, lines, Infinity);
		expect(rested).toMatchObject({ rise: 0, pitch: 0, spin: moved.spin });
		expect(
			isSettled(
				rested,
				advanceMotion(rested, { kind: "none" }, lines, Infinity),
			),
		).toBe(true);
	});
});
