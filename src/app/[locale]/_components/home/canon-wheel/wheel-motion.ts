import {
	SPOKE_ANGLE,
	SPOKE_COUNT,
	spokeAngle,
	type WheelLine,
} from "./wheel-lines";
import {
	findPointOnFace,
	type ScreenPoint,
	type Vector,
	type WheelPose,
} from "./wheel-pose";

/** 法輪に何を見せるか */
export type WheelFocus =
	/** 少し斜めを向いて、ゆっくり回る */
	| { kind: "none" }
	/** 正面で止まり、区分の名前を出す */
	| { kind: "divisions" }
	/** その場で止まり、選んだ線を示す */
	| { kind: "line"; line: number }
	/** 奥へ倒れて、作品の出典の線を示す */
	| { kind: "sources"; sources: readonly { line: number }[] };

export type WheelInput = {
	focus: WheelFocus;
	/** マウスのある所。光と傾きがついていく */
	pointer: ScreenPoint | null;
	/** 指やマウスでつかんでいる間の、前の所と今の所 */
	grip: { from: ScreenPoint; to: ScreenPoint } | null;
};

export type WheelMotion = WheelPose & {
	/** ひとりでに回る速さと、手で回された勢い（ラジアン/秒） */
	turning: number;
	momentum: number;
	/** 光の来る所 */
	light: Vector;
	/** 区分の名前の濃さ */
	names: number;
	/** 各スポークを目立たせる強さ */
	lit: readonly number[];
	/** 色を付ける線の番号と、その濃さ */
	marks: ReadonlyMap<number, number>;
	/** 線を彫り終えた半径 */
	carved: number;
	/** 中心から外へ伝わる波の半径。外枠を越えると見えない */
	wave: number;
	/** 最初の波が外へ抜けたか。抜けるまでは、ひとりでに回らない */
	hasFirstWavePassed: boolean;
};

const TURNING_SPEED = 0.07;
/** 手で回された勢いが弱まる速さ */
const FRICTION = 0.8;
/** これより速く回る間は、線を選べない */
const FAST = 0.3;
const RESTING_TILT = [0.15, -0.13] as const;
const TIPPED_TILT = [0.8, 0] as const;
const RESTING_LIGHT: Vector = [-1.5, -1.9, 2.1];
/** 手で傾けられる限り。これより寝かせると、線の凹凸ばかりが見えてしまう */
const MAX_TILT = 0.9;
/** 出典のスポークを、倒れたときに手前の左へ向ける角度 */
const SOURCE_ANGLE = Math.PI * 0.62;
const CARVED = { speed: 0.85, end: 1.4 };
const WAVE = { speed: 0.5, outside: 1.4, end: 4 };

export const INITIAL_MOTION: WheelMotion = {
	spin: 0,
	tilt: RESTING_TILT,
	turning: 0,
	momentum: 0,
	light: RESTING_LIGHT,
	names: 0,
	lit: Array.from({ length: SPOKE_COUNT }, () => 0),
	marks: new Map(),
	carved: 0,
	// 彫り終えたころに、最初の波が中心から出る
	wave: WAVE.end - WAVE.speed * (CARVED.end / CARVED.speed),
	hasFirstWavePassed: false,
};

/**
 * seconds だけ進めた姿。
 * 動きを減らす設定では seconds に Infinity を渡し、行き先へ一度で移す。
 */
export function advanceMotion(
	motion: WheelMotion,
	{ focus, pointer, grip }: WheelInput,
	lines: readonly WheelLine[],
	seconds: number,
): WheelMotion {
	const ease = 1 - Math.exp(-seconds * 4);
	const approach = (from: number, to: number) => from + (to - from) * ease;
	const isInstant = !Number.isFinite(seconds);
	const isResting = focus.kind === "none";
	const focusedLines = findFocusedLines(focus, lines);
	const litSpokes = new Set(focusedLines.map(({ spoke }) => spoke));
	const [lightX, lightY, lightZ] = findLight(grip?.to ?? pointer);
	const wave = isInstant
		? WAVE.outside
		: advanceWave(motion.wave, isResting, seconds);

	return {
		...(grip
			? turnByHand(motion, grip, seconds)
			: turnFreely(motion, focus, pointer, focusedLines, seconds, approach)),
		light: [
			approach(motion.light[0], lightX),
			approach(motion.light[1], lightY),
			approach(motion.light[2], lightZ),
		],
		names: approach(motion.names, focus.kind === "divisions" ? 1 : 0),
		lit: motion.lit.map((value, spoke) =>
			approach(value, litSpokes.has(spoke) ? 1 : 0),
		),
		marks: advanceMarks(motion.marks, focusedLines, seconds),
		carved: Math.min(CARVED.end, motion.carved + CARVED.speed * seconds),
		wave,
		hasFirstWavePassed:
			motion.hasFirstWavePassed ||
			(motion.wave < WAVE.outside && wave >= WAVE.outside),
	};
}

/** 手で回された勢いが残っていて、まだ線を選べない */
export function isSpinningFast({ momentum }: WheelMotion): boolean {
	return Math.abs(momentum) > FAST;
}

export function isSettled(before: WheelMotion, after: WheelMotion): boolean {
	const isStill = (from: number, to: number) => Math.abs(from - to) < 0.0002;
	return (
		after.turning === 0 &&
		after.momentum === 0 &&
		before.carved === after.carved &&
		before.wave === after.wave &&
		isStill(before.spin, after.spin) &&
		isStill(before.names, after.names) &&
		after.tilt.every((value, axis) => isStill(value, before.tilt[axis] ?? 0)) &&
		after.light.every((value, axis) =>
			isStill(value, before.light[axis] ?? 0),
		) &&
		after.lit.every((value, spoke) => isStill(value, before.lit[spoke] ?? 0)) &&
		// 消えかけの線が残っている間は止めない
		[...after.marks.values()].every((strength) => strength === 1)
	);
}

type Turn = Pick<WheelMotion, "spin" | "tilt" | "turning" | "momentum">;

/**
 * つかんだ所が手についてくるように回す。縁に沿って動かせば軸のまわりに回り、
 * 中心を通って動かせば面が傾く。
 */
function turnByHand(
	{ spin, tilt, momentum }: WheelMotion,
	{ from, to }: NonNullable<WheelInput["grip"]>,
	seconds: number,
): Turn {
	const [fromX, fromY] = findPointOnFace({ spin, tilt }, from);
	const [toX, toY] = findPointOnFace({ spin, tilt }, to);
	// 中心の近くは少し動いただけで大きく回ってしまうので、傾きに使う
	const hold = Math.min(1, Math.max(0, Math.hypot(fromX, fromY) - 0.12) / 0.3);
	const angle =
		Math.atan2(fromX * toY - fromY * toX, fromX * toX + fromY * toY) * hold;
	const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
	const pushedX = toX - (fromX * cos - fromY * sin);
	const pushedY = toY - (fromX * sin + fromY * cos);
	return {
		spin: spin + angle,
		tilt: limitTilt(tilt[0] - pushedY, tilt[1] - pushedX),
		turning: 0,
		momentum:
			momentum + (angle / seconds - momentum) * Math.min(1, seconds * 18),
	};
}

function limitTilt(tiltX: number, tiltY: number): readonly [number, number] {
	const excess = Math.max(1, Math.hypot(tiltX, tiltY) / MAX_TILT);
	return [tiltX / excess, tiltY / excess];
}

function turnFreely(
	motion: WheelMotion,
	focus: WheelFocus,
	pointer: ScreenPoint | null,
	focusedLines: readonly WheelLine[],
	seconds: number,
	approach: (from: number, to: number) => number,
): Turn {
	const isTurning =
		motion.hasFirstWavePassed &&
		focus.kind === "none" &&
		Number.isFinite(seconds);
	const turning = isTurning ? approach(motion.turning, TURNING_SPEED) : 0;
	const slowed = motion.momentum * Math.exp(-seconds * FRICTION);
	const momentum = Math.abs(slowed) < 0.01 ? 0 : slowed;
	const travel = turning + momentum;
	const spin = motion.spin + (travel === 0 ? 0 : travel * seconds);
	const [tiltX, tiltY] = findTilt(focus, pointer);
	return {
		spin: approach(spin, findRestingSpin(spin, focus, focusedLines)),
		tilt: [approach(motion.tilt[0], tiltX), approach(motion.tilt[1], tiltY)],
		turning,
		momentum,
	};
}

/** マウスがあるときは、正面を向きながら、そちら側を手前に傾ける */
function findTilt(
	focus: WheelFocus,
	pointer: ScreenPoint | null,
): readonly [number, number] {
	if (focus.kind === "sources") return TIPPED_TILT;
	if (focus.kind === "divisions") return [0, 0];
	if (!pointer) return RESTING_TILT;
	const [x, y] = pointer;
	return [RESTING_TILT[0] * 0.45 - y * 0.2, RESTING_TILT[1] * 0.45 + x * 0.2];
}

/** 光は手元を追うが、線の凹凸が見えるように、斜めからの向きを残す */
function findLight(near: ScreenPoint | null): Vector {
	if (!near) return RESTING_LIGHT;
	return [
		RESTING_LIGHT[0] * 0.62 + near[0] * 1.9,
		RESTING_LIGHT[1] * 0.62 + near[1] * 1.9,
		1.55,
	];
}

function findFocusedLines(
	focus: WheelFocus,
	lines: readonly WheelLine[],
): WheelLine[] {
	if (focus.kind === "none" || focus.kind === "divisions") return [];
	const places = focus.kind === "line" ? [focus] : focus.sources;
	return places.flatMap(
		({ line }) => lines.find(({ place }) => place === line) ?? [],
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

/** 何も選んでいない間だけ、間をおいて次の波を出す。出た波は外まで伝える */
function advanceWave(
	wave: number,
	isResting: boolean,
	seconds: number,
): number {
	if (wave >= WAVE.outside && !isResting) return wave;
	return (wave + WAVE.speed * seconds) % WAVE.end;
}

/** 選んだ線はすぐ光り、離れた線は尾を引いて消える */
function advanceMarks(
	marks: ReadonlyMap<number, number>,
	focusedLines: readonly WheelLine[],
	seconds: number,
): ReadonlyMap<number, number> {
	const fade = Math.exp(-seconds * 6);
	const next = new Map<number, number>();
	for (const [place, strength] of marks) {
		if (strength * fade > 0.02) next.set(place, strength * fade);
	}
	for (const { place } of focusedLines) {
		if (place !== null) next.set(place, 1);
	}
	return next;
}
