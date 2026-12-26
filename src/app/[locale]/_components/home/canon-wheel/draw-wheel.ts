import { POINTS_PER_LINE, SPOKE_COUNT, type WheelLine } from "./wheel-lines";
import type { WheelMotion } from "./wheel-motion";
import { EYE_DISTANCE, VIEW_RADIUS } from "./wheel-pose";

/** 赤・緑・青（0〜1） */
export type Color = readonly [red: number, green: number, blue: number];
export type WheelColors = { ink: Color; accent: Color };
export type DrawWheel = (motion: WheelMotion, colors: WheelColors) => void;

/** 一度に色を付けられる線の数。マウスの跡が消えるまでの分 */
const MAX_MARKS = 12;
/** 1点につき、位置3・向き3・進む方向3・左右・濃さ・場所・スポーク */
const VALUES_PER_VERTEX = 13;
const ATTRIBUTES = [
	{ name: "aPosition", size: 3 },
	{ name: "aNormal", size: 3 },
	{ name: "aTangent", size: 3 },
	{ name: "aSide", size: 1 },
	{ name: "aWeight", size: 1 },
	{ name: "aPlace", size: 1 },
	{ name: "aSpoke", size: 1 },
];

/** 紙幣の彫刻のように、光の強さを線の太さで表す */
const VERTEX_SHADER = `#version 300 es
precision highp float;
in vec3 aPosition, aNormal, aTangent;
in float aSide, aWeight, aPlace, aSpoke;
uniform vec2 uTilt;
uniform vec3 uLight;
uniform float uSpin, uPixels, uCarved, uWave, uOnPaper, uDimming;
uniform bool uIsSurface;
uniform float uLit[${SPOKE_COUNT}];
uniform vec2 uMarks[${MAX_MARKS}];
out float vAcross, vHalfWidth, vDensity, vMark;

vec3 turn(vec3 p) {
	p.xy = mat2(cos(uSpin), sin(uSpin), -sin(uSpin), cos(uSpin)) * p.xy;
	p.yz = mat2(cos(uTilt.x), sin(uTilt.x), -sin(uTilt.x), cos(uTilt.x)) * p.yz;
	p.xz = mat2(cos(uTilt.y), sin(uTilt.y), -sin(uTilt.y), cos(uTilt.y)) * p.xz;
	return p;
}
const vec3 EYE = vec3(0., 0., ${EYE_DISTANCE.toFixed(4)});
vec2 project(vec3 p) {
	return vec2(p.x, -p.y) * EYE.z / (EYE.z - p.z) / ${VIEW_RADIUS.toFixed(4)};
}

void main() {
	float radius = length(aPosition.xy);
	float wave = exp(-pow((radius - uWave) / .06, 2.));
	float chosen = 0., lifted = 0.;
	for (int i = 0; i < ${MAX_MARKS}; i++) {
		if (aPlace < 0. || uMarks[i].y <= 0.) continue;
		float gap = aPlace - uMarks[i].x;
		chosen = max(chosen, abs(gap) < .5 ? uMarks[i].y : 0.);
		lifted = max(lifted, exp(-pow(gap / 2.2, 2.)) * uMarks[i].y);
	}

	vec3 normal = turn(aNormal);
	vec3 position = turn(aPosition + aNormal * (wave * .012 + lifted * .02));
	vec3 toLight = normalize(uLight - position);
	vec3 toEye = normalize(EYE - position);
	float facing = dot(normal, toEye);
	float shine = max(dot(normal, toLight), 0.);
	float gloss = pow(max(dot(normal, normalize(toLight + toEye)), 0.), 24.);
	// 暗い画面では光の当たる所を、明るい画面では影になる所を太くする
	float onDark = (.06 + pow(shine, 1.25) * .74 + pow(1. - max(facing, 0.), 3.) * .12)
		* aWeight + gloss * .5;
	float onPaper = clamp(
		1.06 - (.12 + pow(shine, .85) * .98) * mix(.7, 1., aWeight) - gloss * .35, .03, 1.);
	float level = mix(onDark, onPaper, uOnPaper) + wave * .3;
	float lit = aSpoke < 0. ? 0. : uLit[int(aSpoke)];
	level *= 1. - .45 * uDimming * (1. - lit);
	// 彫り進む縁は明るい
	float carved = smoothstep(0., 1., (uCarved - radius) * 4.);
	level += (1. - carved) * carved * 3.;
	level = clamp(level, .035, 1.) * smoothstep(-.05, .05, facing);

	float width = uPixels * .0026 * mix(mix(.16, 1., level), 1.7, chosen) * carved;
	vec2 start = project(position);
	vec2 along = project(position + turn(aTangent) * .004) - start;
	vec2 across = normalize(vec2(-along.y, along.x) + vec2(1e-9, 0.));
	vHalfWidth = width / 2.;
	vAcross = aSide * (vHalfWidth + 1.);
	vDensity = max(smoothstep(0., .16, level), chosen);
	vMark = chosen;
	vec2 spread = uIsSurface ? vec2(0.) : across * vAcross * 2. / uPixels;
	gl_Position = vec4(start + spread, -position.z / 2., 1.);
}`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
in float vAcross, vHalfWidth, vDensity, vMark;
uniform vec3 uInk, uAccent;
out vec4 color;

void main() {
	float cover = clamp(vHalfWidth - abs(vAcross) + .5, 0., 1.) * min(1., vHalfWidth * 2.);
	float alpha = cover * mix(.55, 1., vDensity);
	color = vec4(mix(uInk, uAccent, vMark) * alpha, alpha);
}`;

/**
 * 法輪を描く関数を作る。線の形は最初に一度だけ GPU へ送り、あとは姿勢と光だけを渡す。
 * 端末がシェーダーを受け付けないときは null
 */
export function createWheelRenderer(
	gl: WebGL2RenderingContext,
	sheets: readonly WheelLine[][],
): DrawWheel | null {
	const program = linkProgram(gl);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
	const locate = (name: string) => gl.getUniformLocation(program, name);
	const uniforms = {
		spin: locate("uSpin"),
		tilt: locate("uTilt"),
		light: locate("uLight"),
		pixels: locate("uPixels"),
		carved: locate("uCarved"),
		wave: locate("uWave"),
		onPaper: locate("uOnPaper"),
		dimming: locate("uDimming"),
		isSurface: locate("uIsSurface"),
		lit: locate("uLit"),
		marks: locate("uMarks"),
		ink: locate("uInk"),
		accent: locate("uAccent"),
	};
	const surfaces = buildSurfaceIndices(sheets);
	const strips = buildStripIndices(sheets.flat().length);
	gl.useProgram(program);
	gl.bindVertexArray(gl.createVertexArray());
	gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
	gl.bufferData(gl.ARRAY_BUFFER, buildVertices(sheets.flat()), gl.STATIC_DRAW);
	gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
	gl.bufferData(
		gl.ELEMENT_ARRAY_BUFFER,
		Uint32Array.from([...surfaces, ...strips]),
		gl.STATIC_DRAW,
	);
	let offset = 0;
	for (const { name, size } of ATTRIBUTES) {
		const location = gl.getAttribLocation(program, name);
		gl.enableVertexAttribArray(location);
		gl.vertexAttribPointer(
			location,
			size,
			gl.FLOAT,
			false,
			VALUES_PER_VERTEX * Float32Array.BYTES_PER_ELEMENT,
			offset * Float32Array.BYTES_PER_ELEMENT,
		);
		offset += size;
	}
	gl.enable(gl.BLEND);
	gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
	gl.enable(gl.DEPTH_TEST);
	// 面を少し奥へずらして、その上の線が欠けないようにする
	gl.enable(gl.POLYGON_OFFSET_FILL);

	return (motion, { ink, accent }) => {
		const pixels = gl.drawingBufferWidth;
		const marks = [...motion.marks].slice(-MAX_MARKS).flat();
		gl.viewport(0, 0, pixels, gl.drawingBufferHeight);
		gl.depthMask(true);
		gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
		gl.uniform1f(uniforms.spin, motion.spin);
		gl.uniform2fv(uniforms.tilt, motion.tilt);
		gl.uniform3fv(uniforms.light, motion.light);
		gl.uniform1f(uniforms.pixels, pixels);
		gl.uniform1f(uniforms.carved, motion.carved);
		gl.uniform1f(uniforms.wave, motion.wave);
		gl.uniform1f(uniforms.onPaper, ink[0] < 0.5 ? 1 : 0);
		gl.uniform1f(uniforms.dimming, Math.max(...motion.lit));
		gl.uniform1fv(uniforms.lit, motion.lit);
		gl.uniform2fv(
			uniforms.marks,
			Float32Array.from({ length: MAX_MARKS * 2 }, (_, i) => marks[i] ?? 0),
		);
		gl.uniform3fv(uniforms.ink, ink);
		gl.uniform3fv(uniforms.accent, accent);
		// 面は奥行きだけを記録し、向こう側の線を隠す
		gl.uniform1i(uniforms.isSurface, 1);
		gl.colorMask(false, false, false, false);
		gl.polygonOffset(2, 4);
		gl.drawElements(gl.TRIANGLES, surfaces.length, gl.UNSIGNED_INT, 0);
		gl.uniform1i(uniforms.isSurface, 0);
		gl.colorMask(true, true, true, true);
		gl.depthMask(false);
		gl.polygonOffset(0, 0);
		gl.drawElements(
			gl.TRIANGLES,
			strips.length,
			gl.UNSIGNED_INT,
			surfaces.length * Uint32Array.BYTES_PER_ELEMENT,
		);
	};
}

function linkProgram(gl: WebGL2RenderingContext): WebGLProgram {
	const program = gl.createProgram();
	for (const [type, source] of [
		[gl.VERTEX_SHADER, VERTEX_SHADER],
		[gl.FRAGMENT_SHADER, FRAGMENT_SHADER],
	] as const) {
		const shader = gl.createShader(type);
		if (!shader) continue;
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		gl.attachShader(program, shader);
	}
	gl.linkProgram(program);
	return program;
}

/** 線を、左右に並ぶ2点ずつの帯にする。帯の幅はシェーダーが決める */
function buildVertices(lines: readonly WheelLine[]): Float32Array<ArrayBuffer> {
	const vertices = new Float32Array(
		lines.length * POINTS_PER_LINE * 2 * VALUES_PER_VERTEX,
	);
	let cursor = 0;
	for (const { place, spoke, points } of lines) {
		points.forEach(({ position, normal, weight }, step) => {
			const from = points[Math.max(0, step - 1)]?.position ?? position;
			const to = points[step + 1]?.position ?? position;
			const length = Math.hypot(
				to[0] - from[0],
				to[1] - from[1],
				to[2] - from[2],
			);
			const tangent = to.map(
				(value, axis) => (value - (from[axis] ?? 0)) / length,
			);
			for (const side of [-1, 1]) {
				vertices.set(
					[
						...position,
						...normal,
						...tangent,
						side,
						weight,
						place ?? -1,
						spoke ?? -1,
					],
					cursor,
				);
				cursor += VALUES_PER_VERTEX;
			}
		});
	}
	return vertices;
}

/** 線の帯。左右の点を交互につなぐ */
function buildStripIndices(lineCount: number): number[] {
	return Array.from({ length: lineCount }, (_, line) =>
		connect((step, side) => (line * POINTS_PER_LINE + step) * 2 + side),
	).flat();
}

/** 隣り合う線の間の面 */
function buildSurfaceIndices(sheets: readonly WheelLine[][]): number[] {
	let line = -1;
	return sheets.flatMap((sheet) =>
		sheet.flatMap((_, order) => {
			line += 1;
			const before = line - 1;
			return order === 0
				? []
				: connect(
						(step, side) => ((before + side) * POINTS_PER_LINE + step) * 2,
					);
		}),
	);
}

/** 並んで進む2列の点の間を、三角形で埋める */
function connect(indexOf: (step: number, side: 0 | 1) => number): number[] {
	return Array.from({ length: POINTS_PER_LINE - 1 }, (_, step) => [
		indexOf(step, 0),
		indexOf(step, 1),
		indexOf(step + 1, 0),
		indexOf(step + 1, 0),
		indexOf(step, 1),
		indexOf(step + 1, 1),
	]).flat();
}
