import { describe, expect, it } from "vite-plus/test";
import lengths from "./canon-lengths.gen.json";
import places from "./canon-places.gen.json";
import {
	buildWheelLines,
	findNearestLine,
	halveLengths,
	projectPoint,
	type WheelPose,
} from "./wheel-geometry";

const lines = buildWheelLines(lengths, 1);
const front: WheelPose = {
	cx: 374,
	cy: 374,
	size: 299,
	spin: 0.7,
	pitch: 0,
	rise: 0,
	distance: 3.4,
};
const tipped: WheelPose = { ...front, pitch: 0.88, rise: 1, distance: 2.9 };

describe("法輪の線", () => {
	it("どの線にも、経典の場所が一つずつある", () => {
		const indexes = new Set(lines.map(({ index }) => index));

		expect([...indexes]).toEqual(places.pageOfLine.map((_, index) => index));
	});

	it("2本ずつまとめても、すべての場所を順に受け持つ", () => {
		const indexes = new Set(
			buildWheelLines(halveLengths(lengths), 2).map(({ index }) => index),
		);

		expect([...indexes]).toEqual(
			places.pageOfLine.flatMap((_, index) => (index % 2 === 0 ? index : [])),
		);
	});
});

describe("画面の点から線を選ぶ", () => {
	it.each([
		["正面を向いているとき", front],
		["奥へ倒れているとき", tipped],
	])("%s、線の上を指すとその線になる", (_, pose) => {
		const missed = lines.filter((line) => {
			const point = projectPoint(
				pose,
				line.x + (line.ux * line.reach) / 2,
				line.y + (line.uy * line.reach) / 2,
				0,
			);
			return findNearestLine(lines, pose, point.x, point.y) !== line.index;
		});

		expect(missed).toEqual([]);
	});

	it("法輪の外を指すと、何も選ばない", () => {
		expect(findNearestLine(lines, front, 5, 5)).toBeNull();
	});
});
