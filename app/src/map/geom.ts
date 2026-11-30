// Pointy-top hex geometry. World units = km, y north. Hex centre spacing D = 20 km.
export const SQ3 = Math.sqrt(3);
export const D = 20;
export const S = D / SQ3; // centre -> corner (11.547 km)

// Unit corner offsets in SCREEN space (y down), corner k at angle 60k-30 deg.
// Edge k (between corner k and k+1) faces neighbour direction k:
//  0 E, 1 lower-right, 2 lower-left, 3 W, 4 upper-left, 5 upper-right.
export const CORNERS: [number, number][] = [];
for (let k = 0; k < 6; k++) {
  const a = ((60 * k - 30) * Math.PI) / 180;
  CORNERS.push([Math.cos(a), Math.sin(a)]);
}
// edge k goes from corner k to corner k+1? With angles -30,30,90,...: edge between corner k (60k-30)
// and corner k+1 (60k+30) has its midpoint at angle 60k  => faces direction k.
export function edgeEnds(k: number): [[number, number], [number, number]] {
  return [CORNERS[k], CORNERS[(k + 1) % 6]];
}

export function hexPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, R: number) {
  ctx.moveTo(cx + CORNERS[0][0] * R, cy + CORNERS[0][1] * R);
  for (let k = 1; k < 6; k++) ctx.lineTo(cx + CORNERS[k][0] * R, cy + CORNERS[k][1] * R);
  ctx.closePath();
}

/** deterministic hash -> [0,1) */
export function hash01(a: number, b: number, c = 0): number {
  let h = (a * 374761393 + b * 668265263 + c * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function clamp(v: number, a: number, b: number) {
  return v < a ? a : v > b ? b : v;
}
