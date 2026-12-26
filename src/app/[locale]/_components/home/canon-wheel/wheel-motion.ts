import type { WheelFrame } from "./draw-wheel";
import {
	SPOKE_ANGLE,
	SPOKE_COUNT,
	spokeAngle,
	type WheelLine,
} from "./wheel-geometry";

/** 法輪に何を見せるか */
export type WheelFocus =
	/** 正面を向いて、ゆっくり回る */
	| { kind: "none" }
	/** 正面で止まり、区分の名前を出す */
	| { kind: "divisions" }
	/** 正面で止まり、法輪の上で選んだ線を示す */
	| { kind: "line"; line: number }
	/** 奥へ倒れて、作品の出典の線を示す */
	| { kind: "sources"; sources: readonly { line: number }[] };

export type WheelMotion = {
	spin: number;
	/** 回る速さ（ラジアン/秒） */
	speed: number;
	pitch: number;
	rise: number;
	distance: number;
	names: number;
	/** 各スポークの明るさの上乗せ */
	lit: readonly number[];
	/** 色を付ける線の番号と、その濃さ */
	marks: ReadonlyMap<number, number>;
};

const TURNING_SPEED = 0.05;
/** 出典のスポークを、倒れたときに手前の左へ向ける角度 */
const SOURCE_ANGLE = Math.PI * 0.62;
const FRONT = { pitch: 0, rise: 0, distance: 3.4 };
const TIPPED = { pitch: 0.88, rise: 1, distance: 2.9 };

export const RESTING_MOTION: WheelMotion = {
	...FRONT,
	spin: 0,
	speed: 0,
	names: 0,
	lit: Array.from({ length: SPOKE_COUNT }, () => 0),
	marks: new Map(),
};

/**
 * seconds だけ進めた姿。lines には、まとめていない線を渡す。
 * 動きを減らす設定では seconds に Infinity を渡し、行き先へ一度で移す。
 */
export function advanceMotion(
	motion: WheelMotion,
	focus: WheelFocus,
	lines: readonly WheelLine[],
	seconds: number,
): WheelMotion {
	const ease = 1 - Math.exp(-seconds * 3);
	const approach = (from: number, to: number) => from + (to - from) * ease;
	const pose = focus.kind === "sources" ? TIPPED : FRONT;
	const focusedLines = findFocusedLines(focus, lines);
	const litSpokes = new Set(focusedLines.map(({ spoke }) => spoke));
	const isTurning = focus.kind === "none" && Number.isFinite(seconds);
	const speed = isTurning ? approach(motion.speed, TURNING_SPEED) : 0;
	const spin = isTurning
		? motion.spin + speed * seconds
		: approach(motion.spin, findRestingSpin(motion.spin, focus, focusedLines));

	return {
		spin,
		speed,
		pitch: approach(motion.pitch, pose.pitch),
		rise: approach(motion.rise, pose.rise),
		distance: approach(motion.distance, pose.distance),
		names: approach(motion.names, focus.kind === "divisions" ? 1 : 0),
		lit: motion.lit.map((value, spoke) =>
			approach(value, litSpokes.has(spoke) ? 1 : 0),
		),
		marks: advanceMarks(motion.marks, focusedLines, seconds),
	};
}

export function isSettled(before: WheelMotion, after: WheelMotion): boolean {
	const isStill = (from: number, to: number) => Math.abs(from - to) < 0.0002;
	return (
		after.speed === 0 &&
		isStill(before.spin, after.spin) &&
		isStill(before.pitch, after.pitch) &&
		isStill(before.rise, after.rise) &&
		isStill(before.names, after.names) &&
		after.lit.every((value, spoke) => isStill(value, before.lit[spoke] ?? 0)) &&
		// 消えかけの線が残っている間は止めない
		[...after.marks.values()].every((strength) => strength === 1)
	);
}

/** 一辺 box の正方形に、玉と区分の名前まで収める */
export function frameOf(motion: WheelMotion, box: number): WheelFrame {
	const { spin, pitch, rise, distance, lit, marks, names } = motion;
	const center = box / 2;
	const size = box / 2.5;
	return {
		pose: { cx: center, cy: center, size, spin, pitch, rise, distance },
		lit,
		marks,
		names,
	};
}

function findFocusedLines(
	focus: WheelFocus,
	lines: readonly WheelLine[],
): WheelLine[] {
	if (focus.kind === "none" || focus.kind === "divisions") return [];
	const places = focus.kind === "line" ? [focus] : focus.sources;
	return places.flatMap(
		({ line }) => lines.find(({ index }) => index === line) ?? [],
	);
}

function findRestingSpin(
	spin: number,
	focus: WheelFocus,
	[firstLine]: readonly WheelLine[],
): number {
	if (focus.kind === "divisions") {
		return Math.round(spin / SPOKE_ANGLE) * SPOKE_ANGLE;
	}
	if (focus.kind !== "sources" || !firstLine || firstLine.spoke === null) {
		return spin;
	}
	// 近い方へ回す
	const turn = SOURCE_ANGLE - spokeAngle(firstLine.spoke) - spin;
	return spin + Math.atan2(Math.sin(turn), Math.cos(turn));
}

/** 選んだ線はすぐ光り、離れた線は尾を引いて消える */
function advanceMarks(
	marks: ReadonlyMap<number, number>,
	focusedLines: readonly WheelLine[],
	seconds: number,
): ReadonlyMap<number, number> {
	const fade = Math.exp(-seconds * 6);
	const next = new Map<number, number>();
	for (const [line, strength] of marks) {
		if (strength * fade > 0.02) next.set(line, strength * fade);
	}
	for (const { index } of focusedLines) next.set(index, 1);
	return next;
}
