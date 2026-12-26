import {
	HUB,
	KNOB,
	projectPoint,
	projectTip,
	RIM,
	SPOKE_COUNT,
	spokeAngle,
	type WheelLine,
	type WheelPose,
} from "./wheel-geometry";

export type WheelFrame = {
	pose: WheelPose;
	/** 各スポークの明るさの上乗せ（0〜1） */
	lit: readonly number[];
	/** 色を付ける線の番号と、その濃さ（0〜1） */
	marks: ReadonlyMap<number, number>;
	/** 区分の名前の濃さ（0〜1） */
	names: number;
};

type WheelColors = { ink: string; accent: string; paper: string };

const DIVISION_NAMES = [
	"Vinaya",
	"Dīgha",
	"Majjhima",
	"Saṃyutta",
	"Aṅguttara",
	"Khuddaka",
	"Abhidhamma",
	"Visuddhimagga",
];
const LIGHT_LEVELS = 18;
/** 線は根元側を薄く描いて、先端を際立たせる */
const FOOT_RATIO = 0.55;
const FOOT_ALPHA = 0.78;
export const EDGE_ALPHA = 0.8;
export const EDGE_RADII = [HUB.inner, HUB.outer, RIM.inner, RIM.outer];

export function drawWheel(
	context: CanvasRenderingContext2D,
	lines: readonly WheelLine[],
	placesPerLine: number,
	frame: WheelFrame,
	colors: WheelColors,
): void {
	context.strokeStyle = colors.ink;
	drawEdges(context, frame);
	drawLines(context, lines, frame);
	drawMarks(context, lines, placesPerLine, frame, colors.accent);
	drawNames(context, frame, colors);
	context.globalAlpha = 1;
}

/** 輪郭。細い線だけでも法輪の形が崩れないようにする */
function drawEdges(
	context: CanvasRenderingContext2D,
	{ pose, lit }: WheelFrame,
): void {
	context.lineWidth = 1.1;
	context.globalAlpha = EDGE_ALPHA - 0.35 * pose.rise;
	for (const radius of EDGE_RADII) strokeCircle(context, pose, 0, 0, radius);
	for (let spoke = 0; spoke < SPOKE_COUNT; spoke += 1) {
		const [cos, sin] = [
			Math.cos(spokeAngle(spoke)),
			Math.sin(spokeAngle(spoke)),
		];
		context.globalAlpha = Math.min(
			1,
			EDGE_ALPHA - 0.42 * pose.rise + 0.5 * (lit[spoke] ?? 0),
		);
		strokeCircle(
			context,
			pose,
			cos * KNOB.center,
			sin * KNOB.center,
			KNOB.radius,
		);
		const neck = projectPoint(pose, cos * RIM.outer, sin * RIM.outer, 0);
		const knobEdge = KNOB.center - KNOB.radius;
		const end = projectPoint(pose, cos * knobEdge, sin * knobEdge, 0);
		context.beginPath();
		context.moveTo(neck.x, neck.y);
		context.lineTo(end.x, end.y);
		context.stroke();
	}
}

function strokeCircle(
	context: CanvasRenderingContext2D,
	pose: WheelPose,
	centerX: number,
	centerY: number,
	radius: number,
): void {
	const steps = Math.max(32, Math.round(radius * 240));
	context.beginPath();
	for (let step = 0; step < steps; step += 1) {
		const angle = (step / steps) * Math.PI * 2;
		const point = projectPoint(
			pose,
			centerX + Math.cos(angle) * radius,
			centerY + Math.sin(angle) * radius,
			0,
		);
		context.lineTo(point.x, point.y);
	}
	context.closePath();
	context.stroke();
}

function drawLines(
	context: CanvasRenderingContext2D,
	lines: readonly WheelLine[],
	{ pose, lit }: WheelFrame,
): void {
	// 数千本を1本ずつ描くと重いので、明るさの段階ごとにまとめて描く
	const feet = Array.from({ length: LIGHT_LEVELS }, () => new Path2D());
	const heads = Array.from({ length: LIGHT_LEVELS }, () => new Path2D());
	const tilt = Math.sin(pose.pitch);
	const dimming = 1 - 0.4 * Math.max(...lit);
	for (const line of lines) {
		const foot = projectPoint(pose, line.x, line.y, 0);
		const tip = projectTip(pose, line, line.length);
		// 倒れるほど、奥を暗くする
		const distance = tilt > 0 ? 0.5 - foot.depth / (2 * tilt) : 0;
		const shade = 1 - tilt * Math.min(1, Math.max(0, distance)) * 0.85;
		const glow = line.spoke === null ? 0 : (lit[line.spoke] ?? 0) * 0.55;
		const light = line.tone * shade * dimming + glow;
		const level = Math.min(LIGHT_LEVELS - 1, Math.floor(light * LIGHT_LEVELS));
		const middleX = foot.x + (tip.x - foot.x) * FOOT_RATIO;
		const middleY = foot.y + (tip.y - foot.y) * FOOT_RATIO;
		feet[level]?.moveTo(foot.x, foot.y);
		feet[level]?.lineTo(middleX, middleY);
		heads[level]?.moveTo(middleX, middleY);
		heads[level]?.lineTo(tip.x, tip.y);
	}
	context.lineWidth = 0.95;
	for (let level = 0; level < LIGHT_LEVELS; level += 1) {
		const light = (level + 1) / LIGHT_LEVELS;
		const [foot, head] = [feet[level], heads[level]];
		if (!foot || !head) continue;
		context.globalAlpha = light * (FOOT_ALPHA - 0.34 * pose.rise);
		context.stroke(foot);
		context.globalAlpha = light;
		context.stroke(head);
	}
}

function drawMarks(
	context: CanvasRenderingContext2D,
	lines: readonly WheelLine[],
	placesPerLine: number,
	{ pose, marks }: WheelFrame,
	accent: string,
): void {
	context.strokeStyle = accent;
	context.lineWidth = 2;
	for (const [mark, strength] of marks) {
		context.globalAlpha = strength;
		for (const line of lines) {
			if (mark < line.index || mark >= line.index + placesPerLine) continue;
			const foot = projectPoint(pose, line.x, line.y, 0);
			const tip = projectTip(pose, line, line.reach);
			context.beginPath();
			context.moveTo(foot.x, foot.y);
			context.lineTo(tip.x, tip.y);
			context.stroke();
		}
	}
}

/** 名前は玉の外側に置く。上半分なら上、下半分なら下 */
function drawNames(
	context: CanvasRenderingContext2D,
	{ pose, lit, names }: WheelFrame,
	{ ink, paper }: WheelColors,
): void {
	context.font = "11.5px ui-sans-serif, system-ui, sans-serif";
	context.textAlign = "center";
	context.textBaseline = "middle";
	context.lineJoin = "round";
	context.lineWidth = 5;
	context.strokeStyle = paper;
	context.fillStyle = ink;
	for (const [spoke, name] of DIVISION_NAMES.entries()) {
		const alpha = Math.max(names * 0.62, (lit[spoke] ?? 0) * 0.95);
		if (alpha < 0.02) continue;
		const angle = spokeAngle(spoke);
		const knob = projectPoint(
			pose,
			Math.cos(angle) * KNOB.center,
			Math.sin(angle) * KNOB.center,
			0,
		);
		const halfWidth = context.measureText(name).width / 2;
		const knobRadius = KNOB.radius * pose.size;
		const isBeside = Math.abs(knob.y - pose.cy) < pose.size * 0.2;
		const outward = isBeside
			? Math.sign(knob.x - pose.cx) * (halfWidth - knobRadius)
			: 0;
		const x = Math.min(
			pose.cx * 2 - halfWidth,
			Math.max(halfWidth, knob.x + outward),
		);
		const isAbove = knob.y < pose.cy - pose.size * 0.05;
		const y = knob.y + (isAbove ? -1 : 1) * (knobRadius + 13);
		context.globalAlpha = alpha;
		context.strokeText(name, x, y);
		context.fillText(name, x, y);
	}
}
