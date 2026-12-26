import {
	findPointOnFace,
	projectPoint,
	type ScreenPoint,
	type Vector,
	type WheelPose,
} from "./wheel-pose";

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

/** 線の上の1点。面の上の位置と、面の向き、線の濃さ（0〜1） */
type LinePoint = { position: Vector; normal: Vector; weight: number };

/** 法輪の表面に沿う線。どの線も同じ数の点でつなぐ */
export type WheelLine = {
	/** 経典の場所の番号。飾りの線は null */
	place: number | null;
	/** 属するスポーク。中心の線は null */
	spoke: number | null;
	points: LinePoint[];
};

export const POINTS_PER_LINE = 17;
export const SPOKE_COUNT = 8;
export const SPOKE_ANGLE = (Math.PI * 2) / SPOKE_COUNT;
export const HUB_RADIUS = 0.2;
export const RIM = { inner: 0.79, groove: 0.9, outer: 1 };
/** 外枠の外に付く宝珠の、中ほどと先 */
export const JEWEL = { middle: 1.07, tip: 1.144 };

export function spokeAngle(spoke: number): number {
	return spoke * SPOKE_ANGLE - Math.PI / 2;
}

/**
 * 隣り合う線の間が法輪の表面になる、ひと続きの線ごとに分けて返す。
 * 番号は、中心 → スポーク → 注釈書 → 復注書などの順に通しで振る。
 */
export function buildWheelSheets({
	hub,
	spokes,
	commentaries,
	others,
}: CanonLengths): WheelLine[][] {
	let place = -1;
	const nextPlace = () => {
		place += 1;
		return place;
	};
	return [
		buildHubLines(hub, nextPlace),
		...spokes.map((values, spoke) => buildSpokeLines(values, spoke, nextPlace)),
		commentaries.flatMap((values, spoke) =>
			buildRimLines(values, spoke, "inner", nextPlace),
		),
		others.flatMap((values, spoke) =>
			buildRimLines(values, spoke, "outer", nextPlace),
		),
		...Array.from({ length: 4 }, (_, quarter) => buildBossLines(quarter)),
		...Array.from({ length: SPOKE_COUNT }, (_, spoke) =>
			buildJewelLines(spoke),
		),
	];
}

/** 画面の点に一番近い線の、経典の場所。法輪の外なら null */
export function findNearestPlace(
	lines: readonly WheelLine[],
	pose: WheelPose,
	[screenX, screenY]: ScreenPoint,
): number | null {
	const [faceX, faceY] = findPointOnFace(pose, [screenX, screenY]);
	if (Math.hypot(faceX, faceY) > JEWEL.tip) return null;

	let nearest: number | null = null;
	let shortest = Number.POSITIVE_INFINITY;
	for (const { place, points } of lines) {
		const middle = points[(POINTS_PER_LINE - 1) / 2];
		if (place === null || !middle) continue;
		const [x, y] = projectPoint(pose, middle.position);
		const gap = Math.hypot(x - screenX, y - screenY);
		if (gap < shortest) {
			shortest = gap;
			nearest = place;
		}
	}
	return nearest;
}

/** 中心の蓮。1か所を2本の線で表し、花びらの盛り上がりに沿わせる */
function buildHubLines(values: number[], nextPlace: () => number): WheelLine[] {
	return values.flatMap((value, step) => {
		const place = nextPlace();
		return [0, 0.5].map((half) => {
			const angle = ((step + half) / values.length) * Math.PI * 2;
			const edge = hubEdge(angle);
			return drawLine(place, null, (t) =>
				facePoint(
					lotusHeight,
					mix(0.071, edge - 0.001, t),
					angle,
					(0.75 + 0.25 * (value / 99)) * smooth(0, 0.22, t),
				),
			);
		});
	});
}

/** 蓮の真ん中の玉の、4分の1 */
function buildBossLines(quarter: number): WheelLine[] {
	return Array.from({ length: 9 }, (_, ring) =>
		drawLine(null, null, (t) =>
			facePoint(
				lotusHeight,
				0.0065 * (ring + 0.6),
				((quarter + t) * Math.PI) / 2,
				1,
			),
		),
	);
}

/** スポーク。軸を輪切りにする線で、中ほどがふくらみ、本文の長さで太さが変わる */
function buildSpokeLines(
	values: number[],
	spoke: number,
	nextPlace: () => number,
): WheelLine[] {
	const start = hubEdge(spokeAngle(spoke)) - 0.004;
	const end = rimEdge(spokeAngle(spoke)) + 0.004;
	const swell = (t: number) =>
		0.02 + 0.042 * Math.sin(Math.PI * clamp(t)) ** 1.15;
	return values.map((value, step) => {
		const t = (step + 0.5) / values.length;
		const length = 0.6 * (value / 99) + 0.4 * valueAt(values, t);
		const radius = swell(t) * (0.8 + 0.3 * length);
		const slope =
			(swell(t + 0.005) - swell(t - 0.005)) / (0.01 * (end - start));
		return drawLine(nextPlace(), spoke, (turn) =>
			ringPoint(
				spoke,
				[mix(start, end, t), radius],
				[1, slope],
				turn,
				0.86 + 0.14 * (value / 99),
			),
		);
	});
}

/** 外枠。溝の内側が注釈書、外側が復注書など。長い所ほど盛り上がり、濃い部分が伸びる */
function buildRimLines(
	values: number[],
	spoke: number,
	side: "inner" | "outer",
	nextPlace: () => number,
): WheelLine[] {
	const height = (radius: number, angle: number) => {
		const shoulder = clamp(
			Math.min(radius - rimEdge(angle), 1 - radius) / 0.05,
		);
		const groove = Math.exp(-(((radius - RIM.groove) / 0.007) ** 2));
		const base = side === "inner" ? rimEdge(angle) : RIM.outer;
		const length = valueAt(
			values,
			(angle - spokeAngle(spoke)) / SPOKE_ANGLE + 0.5,
		);
		return (
			0.075 * Math.sqrt(1 - (1 - shoulder) ** 2.4) -
			0.03 * groove +
			0.03 * length * smooth(0, 0.03, Math.abs(radius - base))
		);
	};
	return values.map((value, step) => {
		const angle =
			spokeAngle(spoke) + ((step + 0.5) / values.length - 0.5) * SPOKE_ANGLE;
		const [from, to] =
			side === "inner"
				? [rimEdge(angle), RIM.groove - 0.004]
				: [RIM.outer, RIM.groove + 0.004];
		return drawLine(nextPlace(), spoke, (t) =>
			facePoint(
				height,
				mix(from, to, t),
				angle,
				t < 0.24 + 0.68 * (value / 99) ? 1 : 0.5,
			),
		);
	});
}

/** 外枠の外の宝珠。蓮の台の上に、先のとがった玉が載る */
function buildJewelLines(spoke: number): WheelLine[] {
	const rings = 25;
	return Array.from({ length: rings }, (_, ring) => {
		const t = 0.02 + (0.93 * ring) / (rings - 1);
		const [before, after] = [jewelProfile(t - 0.02), jewelProfile(t + 0.02)];
		return drawLine(null, spoke, (turn) =>
			ringPoint(
				spoke,
				jewelProfile(t),
				[after[0] - before[0], after[1] - before[1]],
				turn,
				1,
			),
		);
	});
}

/** 宝珠の断面。中心からの距離と、太さ */
function jewelProfile(t: number): readonly [along: number, radius: number] {
	if (t < 0.22) {
		const u = clamp(t / 0.22);
		return [0.996 + 0.026 * u, 0.0225 + 0.017 * Math.sin(Math.PI * u ** 1.5)];
	}
	const u = clamp((t - 0.22) / 0.78) * 2;
	return u < 1
		? [
				bezier([1.02, 1.02, 1.039, 1.061], u),
				bezier([0.0153, 0.046, 0.0477, 0.046], u),
			]
		: [
				bezier([1.061, 1.093, 1.09, JEWEL.tip], u - 1),
				bezier([0.046, 0.0423, 0.0135, 0], u - 1),
			];
}

/** すき間が花びらの形になるように、スポークのつなぎ目で中心と外枠をふくらませる */
function hubEdge(angle: number): number {
	return HUB_RADIUS + 0.03 * Math.exp(-((offAxis(angle) / 0.17) ** 2));
}
function rimEdge(angle: number): number {
	return RIM.inner - 0.05 * Math.exp(-((offAxis(angle) / 0.08) ** 1.5));
}
/** 一番近いスポークの軸からの開き */
function offAxis(angle: number): number {
	const turn = (angle + Math.PI / 2) / SPOKE_ANGLE;
	return Math.abs(turn - Math.round(turn)) * SPOKE_ANGLE;
}

/** 八葉の蓮の高さ。間からのぞく奥の花びらと、手前の花びら、真ん中の玉 */
function lotusHeight(radius: number, angle: number): number {
	const petal = (
		offset: number,
		tip: number,
		height: number,
		plumpness: number,
	) => {
		const along = (radius - 0.05) / (tip - 0.05);
		if (along <= 0 || along >= 1) return 0;
		const width = plumpness * Math.sin(Math.PI * along ** 0.78) ** 0.58;
		const across = offAxis(angle + offset) / (SPOKE_ANGLE / 2) / width;
		return across >= 1
			? 0
			: height * Math.sqrt(1 - across ** 2.4) * (0.35 + 0.65 * along);
	};
	const edge = clamp((hubEdge(angle) - radius) / 0.03);
	const flower =
		0.03 +
		0.03 * Math.sqrt(1 - (1 - edge) ** 2) +
		Math.max(
			petal(SPOKE_ANGLE / 2, HUB_RADIUS + 0.012, 0.03, 0.9),
			petal(0, HUB_RADIUS - 0.03, 0.055, 0.98),
		);
	return radius < 0.06
		? Math.max(flower, 0.06 + 0.05 * Math.sqrt(1 - (radius / 0.06) ** 2))
		: flower;
}

function drawLine(
	place: number | null,
	spoke: number | null,
	pointAt: (t: number) => LinePoint,
): WheelLine {
	return {
		place,
		spoke,
		points: Array.from({ length: POINTS_PER_LINE }, (_, step) =>
			pointAt(step / (POINTS_PER_LINE - 1)),
		),
	};
}

/** 高さで表した面の上の点。面の向きは、まわりの高さとの差から求める */
function facePoint(
	height: (radius: number, angle: number) => number,
	radius: number,
	angle: number,
	weight: number,
): LinePoint {
	const step = 0.0012;
	const outward =
		(height(radius + step, angle) - height(radius - step, angle)) / (2 * step);
	const around =
		(height(radius, angle + step / radius) -
			height(radius, angle - step / radius)) /
		(2 * step);
	const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
	return {
		position: [cos * radius, sin * radius, height(radius, angle)],
		normal: normalize([
			around * sin - outward * cos,
			-around * cos - outward * sin,
			1,
		]),
		weight,
	};
}

/** スポークの軸のまわりの輪の、手前半分の点。slope は太さの変わり方 */
function ringPoint(
	spoke: number,
	[along, radius]: readonly [number, number],
	[run, rise]: readonly [number, number],
	turn: number,
	weight: number,
): LinePoint {
	const [cos, sin] = [Math.cos(spokeAngle(spoke)), Math.sin(spokeAngle(spoke))];
	const angle = mix(0.02, 0.98, turn) * Math.PI;
	const [across, up] = [Math.cos(angle), Math.sin(angle)];
	return {
		position: [
			cos * along - sin * across * radius,
			sin * along + cos * across * radius,
			up * radius,
		],
		normal: normalize([
			-cos * rise - sin * across * run,
			-sin * rise + cos * across * run,
			up * run,
		]),
		weight,
	};
}

/** 隣の線となめらかにつないだ長さ（0〜1）。t は並びの中の位置 */
function valueAt(values: number[], t: number): number {
	const position = t * values.length - 0.5;
	const before = Math.floor(position);
	const at = (index: number) =>
		(values[Math.min(values.length - 1, Math.max(0, index))] ?? 0) / 99;
	return mix(at(before), at(before + 1), smooth(0, 1, position - before));
}

function mix(from: number, to: number, t: number): number {
	return from + (to - from) * t;
}
function clamp(value: number): number {
	return Math.min(1, Math.max(0, value));
}
function smooth(from: number, to: number, value: number): number {
	const t = clamp((value - from) / (to - from));
	return t * t * (3 - 2 * t);
}
function bezier(
	[p0, p1, p2, p3]: readonly [number, number, number, number],
	t: number,
): number {
	const u = 1 - t;
	return u ** 3 * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t ** 3 * p3;
}
function normalize([x, y, z]: Vector): Vector {
	const length = Math.hypot(x, y, z);
	return [x / length, y / length, z / length];
}
