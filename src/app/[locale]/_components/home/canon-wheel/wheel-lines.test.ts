import { describe, expect, it } from "vite-plus/test";
import lengths from "./canon-lengths.gen.json";
import places from "./canon-places.gen.json";
import { buildWheelSheets, findNearestPlace } from "./wheel-lines";
import { findPointOnFace, projectPoint, type WheelPose } from "./wheel-pose";

const lines = buildWheelSheets(lengths).flat();
const poses: [string, WheelPose][] = [
	["正面を向いているとき", { spin: 0.7, tilt: [0, 0] }],
	["斜めを向いているとき", { spin: 0.7, tilt: [0.15, -0.13] }],
	["奥へ倒れているとき", { spin: 0.7, tilt: [0.8, 0] }],
];

describe("法輪の線", () => {
	it("どの線にも、経典の場所がひとつずつある", () => {
		const drawn = new Set(lines.flatMap(({ place }) => place ?? []));

		expect([...drawn].toSorted((a, b) => a - b)).toEqual(
			places.pageOfLine.map((_, place) => place),
		);
	});

	it.each(poses)("%s、画面からはみ出さない", (_, pose) => {
		const outside = lines
			.flatMap(({ points }) => points)
			.map(({ position }) => projectPoint(pose, position))
			.filter(([x, y]) => Math.max(Math.abs(x), Math.abs(y)) > 1);

		expect(outside).toEqual([]);
	});
});

describe("画面の点から経典の場所を選ぶ", () => {
	it.each(poses)("%s、線の真ん中を指すとその場所になる", (_, pose) => {
		const missed = lines.filter(({ place, points }) => {
			const middle = points[(points.length - 1) / 2];
			if (place === null || !middle) return false;
			const nearest = findNearestPlace(
				lines,
				pose,
				projectPoint(pose, middle.position),
			);
			return nearest !== place;
		});

		expect(missed).toEqual([]);
	});

	it.each(poses)("%s、法輪の外を指すと何も選ばない", (_, pose) => {
		const outside = [0, 1, 2, 3, 4, 5].map((angle) =>
			projectPoint(pose, [Math.cos(angle) * 1.2, Math.sin(angle) * 1.2, 0]),
		);

		expect(
			outside.map((point) => findNearestPlace(lines, pose, point)),
		).toEqual(outside.map(() => null));
	});
});

describe("画面の点を法輪の面に戻す", () => {
	it.each(poses)("%s、写した点が元の場所に戻る", (_, { tilt }) => {
		const pose = { spin: 0, tilt };

		const [x, y] = findPointOnFace(pose, projectPoint(pose, [0.6, -0.4, 0]));

		expect(x).toBeCloseTo(0.6, 6);
		expect(y).toBeCloseTo(-0.4, 6);
	});
});
