/** 法輪の上の位置。中心が原点、外枠の半径が1で、x は右、y は下、z は手前 */
export type Vector = readonly [x: number, y: number, z: number];

/** 画面の上の位置。法輪を描く正方形の中心が原点で、端が ±1 */
export type ScreenPoint = readonly [x: number, y: number];

/** 法輪の姿勢。軸まわりの回転と、面の傾き（横の軸まわり・縦の軸まわり） */
export type WheelPose = {
	spin: number;
	tilt: readonly [number, number];
};

/** 目までの距離。近いほど遠近が強くなる */
export const EYE_DISTANCE = 3.4;
/** 画面の端に当たる半径。傾けても宝珠の先まで収まるように、外枠より広くとる */
export const VIEW_RADIUS = 1.25;

/** 法輪の上の点を画面へ写す。draw-wheel のシェーダーと同じ式 */
export function projectPoint(
	{ spin, tilt: [tiltX, tiltY] }: WheelPose,
	[x, y, z]: Vector,
): ScreenPoint {
	const turnedX = x * Math.cos(spin) - y * Math.sin(spin);
	const turnedY = x * Math.sin(spin) + y * Math.cos(spin);
	const down = turnedY * Math.cos(tiltX) - z * Math.sin(tiltX);
	const raised = turnedY * Math.sin(tiltX) + z * Math.cos(tiltX);
	const across = turnedX * Math.cos(tiltY) - raised * Math.sin(tiltY);
	const depth = turnedX * Math.sin(tiltY) + raised * Math.cos(tiltY);
	const scale = EYE_DISTANCE / (EYE_DISTANCE - depth) / VIEW_RADIUS;
	return [across * scale, down * scale];
}

/** 画面の点の奥にある、法輪の面の上の位置。軸まわりに回す前の向きで表す */
export function findPointOnFace(
	{ tilt: [tiltX, tiltY] }: WheelPose,
	[screenX, screenY]: ScreenPoint,
): readonly [x: number, y: number] {
	const [sinX, cosX] = [Math.sin(tiltX), Math.cos(tiltX)];
	const [sinY, cosY] = [Math.sin(tiltY), Math.cos(tiltY)];
	const [x, y] = [screenX * VIEW_RADIUS, screenY * VIEW_RADIUS];
	// 目から画面の点へ引いた線が、傾いた面に当たるまでの割合。
	// 当たらないほど離れた所は、面の遠くの端とみなす
	const facing = cosX * cosY * EYE_DISTANCE;
	const reach = facing / Math.max(0.3, facing + cosX * sinY * x + sinX * y);
	const [across, down] = [x * reach, y * reach];
	const depth = EYE_DISTANCE * (1 - reach);
	return [
		across * cosY + depth * sinY,
		down * cosX + (depth * cosY - across * sinY) * sinX,
	];
}
