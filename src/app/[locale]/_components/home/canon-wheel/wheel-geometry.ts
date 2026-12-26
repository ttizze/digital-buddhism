/**
 * 線の長さ（同じ部品の中での順位。0〜99）。中心が転法輪経、スポークが本文、
 * 外枠の内側が注釈書、外側が復注書などで、それぞれ8本のスポークごとに分かれる。
 */
export type CanonLengths = {
	hub: number[];
	spokes: number[][];
	commentaries: number[][];
	others: number[][];
};

/** 法輪の面の上の線。外枠の半径を1とし、角度は時計回りに増える */
export type WheelLine = {
	/** 経典の場所を表す番号。2本分をまとめた線では先頭の番号 */
	index: number;
	/** 属するスポーク。中心の線は null */
	spoke: number | null;
	x: number;
	y: number;
	/** 根元から先端への向き */
	ux: number;
	uy: number;
	length: number;
	/** 伸びきったときの長さ */
	reach: number;
	tone: number;
};

/** 法輪を画面へ置く姿勢。pitch は奥への倒れ、rise は線の起き上がり（0〜1） */
export type WheelPose = {
	cx: number;
	cy: number;
	size: number;
	spin: number;
	pitch: number;
	rise: number;
	distance: number;
};

const FULL_TURN = Math.PI * 2;
export const SPOKE_COUNT = 8;
export const SPOKE_ANGLE = FULL_TURN / SPOKE_COUNT;
export const HUB = { inner: 0.092, outer: 0.184 };
export const RIM = { inner: 0.79, outer: 1 };
export const KNOB = { center: 1.088, radius: 0.05 };
const SPOKE = { start: 0.19, halfWidth: 0.058 };
const RIM_WIDTH = RIM.outer - RIM.inner;
/** 起こした線は、寝かせたときより長く見せる */
const UPRIGHT_STRETCH = 2.3;

export function spokeAngle(spoke: number): number {
	return spoke * SPOKE_ANGLE - Math.PI / 2;
}

/** 隣り合う2本を平均する。小さい画面で線がつぶれないようにするため */
export function halveLengths(lengths: CanonLengths): CanonLengths {
	return {
		hub: halve(lengths.hub),
		spokes: lengths.spokes.map(halve),
		commentaries: lengths.commentaries.map(halve),
		others: lengths.others.map(halve),
	};
}

function halve(values: number[]): number[] {
	return Array.from(
		{ length: values.length / 2 },
		(_, index) => (values[index * 2] + values[index * 2 + 1]) / 2,
	);
}

/**
 * 番号は、中心 → スポーク → 注釈書 → 復注書などの順に通しで振る。
 * placesPerLine は、1本がまとめている場所の数。
 */
export function buildWheelLines(
	{ hub, spokes, commentaries, others }: CanonLengths,
	placesPerLine: number,
): WheelLine[] {
	let index = -placesPerLine;
	const nextIndex = () => {
		index += placesPerLine;
		return index;
	};

	const hubReach = HUB.outer - HUB.inner;
	const hubLines = hub.map((value, step): WheelLine => {
		const angle = (step / hub.length) * FULL_TURN;
		const [ux, uy] = [Math.cos(angle), Math.sin(angle)];
		return {
			index: nextIndex(),
			spoke: null,
			x: ux * HUB.inner,
			y: uy * HUB.inner,
			ux,
			uy,
			length: hubReach * swell(value, 0.35),
			reach: hubReach,
			tone: 1,
		};
	});
	const spokeLines = spokes.flatMap((values, spoke) => {
		const angle = spokeAngle(spoke);
		const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
		return values.flatMap((value, step) => {
			const along = (step + 0.5) / values.length;
			const radius = SPOKE.start + along * (RIM.inner - SPOKE.start);
			const line = {
				index: nextIndex(),
				spoke,
				x: cos * radius,
				y: sin * radius,
				length: SPOKE.halfWidth * swell(value, 0.3),
				reach: SPOKE.halfWidth * 1.3,
				tone: 1,
			};
			// 軸の両側へ同じ長さで伸ばす
			return [
				{ ...line, ux: -sin, uy: cos },
				{ ...line, ux: sin, uy: -cos },
			];
		});
	});
	const rimLines = [
		{
			parts: commentaries,
			radius: RIM.inner,
			outward: 1,
			reach: RIM_WIDTH * 0.6,
			shortest: 0.28,
			tone: 0.95,
		},
		{
			parts: others,
			radius: RIM.outer,
			outward: -1,
			reach: RIM_WIDTH * 0.46,
			shortest: 0.22,
			tone: 0.62,
		},
	].flatMap(({ parts, radius, outward, reach, shortest, tone }) =>
		parts.flatMap((values, spoke) =>
			values.map((value, step): WheelLine => {
				const along = (step + 0.5) / values.length - 0.5;
				const angle = spokeAngle(spoke) + along * SPOKE_ANGLE;
				const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
				return {
					index: nextIndex(),
					spoke,
					x: cos * radius,
					y: sin * radius,
					ux: cos * outward,
					uy: sin * outward,
					length: reach * swell(value, shortest),
					reach,
					tone,
				};
			}),
		),
	);
	return [...hubLines, ...spokeLines, ...rimLines];
}

function swell(value: number, shortest: number): number {
	return shortest + (1 - shortest) * (value / 99) ** 1.25;
}

/** 面の上の点を画面へ写す。height は面から起き上がった高さ */
export function projectPoint(
	pose: WheelPose,
	x: number,
	y: number,
	height: number,
) {
	const [cosSpin, sinSpin] = [Math.cos(pose.spin), Math.sin(pose.spin)];
	const [cosPitch, sinPitch] = [Math.cos(pose.pitch), Math.sin(pose.pitch)];
	const across = x * cosSpin - y * sinSpin;
	const down = x * sinSpin + y * cosSpin;
	const depth = down * sinPitch + height * cosPitch;
	const scale = (pose.size * pose.distance) / (pose.distance - depth);
	return {
		x: pose.cx + across * scale,
		y: pose.cy + (down * cosPitch - height * sinPitch) * scale,
		depth,
	};
}

/** 線の先端。寝ているときは面の上に、起きているときは面から垂直に伸びる */
export function projectTip(pose: WheelPose, line: WheelLine, length: number) {
	const lean = (pose.rise * Math.PI) / 2;
	const flat = length * Math.cos(lean);
	return projectPoint(
		pose,
		line.x + line.ux * flat,
		line.y + line.uy * flat,
		length * Math.sin(lean) * UPRIGHT_STRETCH,
	);
}

/** 画面の点に一番近い線の番号。法輪の外なら null */
export function findNearestLine(
	lines: readonly WheelLine[],
	pose: WheelPose,
	screenX: number,
	screenY: number,
): number | null {
	// projectPoint（height = 0）を逆にたどって、面の上の点に戻す
	const [cosPitch, sinPitch] = [Math.cos(pose.pitch), Math.sin(pose.pitch)];
	const right = (screenX - pose.cx) / pose.size;
	const below = (screenY - pose.cy) / pose.size;
	const down =
		(below * pose.distance) / (cosPitch * pose.distance + below * sinPitch);
	const across = right * (1 - (down * sinPitch) / pose.distance);
	if (Math.hypot(across, down) > KNOB.center) return null;
	const [cosSpin, sinSpin] = [Math.cos(pose.spin), Math.sin(pose.spin)];
	const x = across * cosSpin + down * sinSpin;
	const y = down * cosSpin - across * sinSpin;

	let nearest: number | null = null;
	let shortest = Number.POSITIVE_INFINITY;
	for (const line of lines) {
		const gap = Math.hypot(
			line.x + (line.ux * line.reach) / 2 - x,
			line.y + (line.uy * line.reach) / 2 - y,
		);
		if (gap < shortest) {
			shortest = gap;
			nearest = line.index;
		}
	}
	return nearest;
}
