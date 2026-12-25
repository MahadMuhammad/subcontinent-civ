// The natural and built glyphs of the land: ranges, hills, woods, dunes, fields, quarries, towns and cities.
// One light for all of them, low in the north-west (upper left): faces turned that way are warm and bright,
// the others cool, and every shadow falls to the lower right. Each function draws around (0, 0) at hex radius R;
// `v` only picks one of a few layouts. What stands where is decided from data in derive.ts and painter.ts.
import { hash01, clamp } from './geom';

type Ctx = CanvasRenderingContext2D;
type Pt = [number, number];
const TAU = Math.PI * 2;

const poly = (g: Ctx, pts: Pt[], fill: string | CanvasGradient) => {
  g.fillStyle = fill;
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let k = 1; k < pts.length; k++) g.lineTo(pts[k][0], pts[k][1]);
  g.closePath(); g.fill();
};
const shade = (g: Ctx, x: number, y: number, rx: number, ry: number, a: number) => {
  g.fillStyle = `rgba(18,22,38,${a})`;
  g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill();
};
/** inside a pointy-top hex of radius r? */
const inHex = (x: number, y: number, r: number) => Math.abs(x) <= r * 0.866 && Math.abs(x) * 0.577 + Math.abs(y) <= r;

// ------------------------------------------------------------------ ranges
/** [lit, shaded, lit at the foot, shaded at the foot] : bare rock, wooded slopes, dry rock */
const ROCKS: [string, string, string, string][] = [
  ['196,182,164', '92,84,88', '166,152,128', '96,88,82'],
  ['164,168,122', '66,78,62', '132,150,88', '70,88,56'],
  ['224,192,146', '136,98,74', '214,182,132', '150,114,82'],
];

function peak(g: Ctx, x: number, by: number, w: number, h: number, seed: number, cover: number, snow: number) {
  const rnd = (k: number) => hash01(seed, k, 911);
  const tx = x + (rnd(1) - 0.5) * w * 0.3, ty = by - h;
  const N = 5;
  // a side of the mountain as a broken line from the tip to the foot
  const side = (fx: number, amp: number, s: number): Pt[] => {
    const o: Pt[] = [[tx, ty]];
    for (let k = 1; k <= N; k++) { const t = k / N, e = Math.pow(t, 0.86); o.push([tx + (fx - tx) * e + (k < N ? (rnd(s + k) - 0.5) * w * amp : 0), ty + h * t]); }
    return o;
  };
  const L = side(x - w, 0.14, 10), M = side(x + w * 0.16, 0.34, 20), Rr = side(x + w, 0.14, 30);
  const [a, b, a2, b2] = ROCKS[cover];
  const grad = (top: string, foot: string) => { const q = g.createLinearGradient(0, ty, 0, by); q.addColorStop(0, `rgb(${top})`); q.addColorStop(0.62, `rgb(${foot})`); q.addColorStop(1, `rgba(${foot},0)`); return q; };
  poly(g, [...L, ...M.slice().reverse()], grad(a, a2));
  poly(g, [...M, ...Rr.slice().reverse()], grad(b, b2));
  // spurs: ribs that catch the light on the dark side and gullies on the bright one
  const rib = (p: Pt[], k: number, dx: number, len: number, fill: string) => poly(g, [p[k], [p[k][0] + dx, p[k][1] + len], [p[k][0] + dx * 0.25, p[k][1] + len * 0.92]], fill);
  if (h > 9) {
    rib(M, 1, -w * 0.3, h * 0.42, `rgba(${b},0.42)`); rib(M, 2, -w * 0.34, h * 0.36, `rgba(${b},0.34)`); rib(L, 2, w * 0.16, h * 0.34, `rgba(${b},0.26)`);
    rib(M, 1, w * 0.26, h * 0.46, `rgba(${a},0.30)`); rib(M, 3, w * 0.22, h * 0.3, `rgba(${a},0.22)`);
  }
  if (snow > 0) {
    const f = snow; // share of the height under snow
    const at = (p: Pt[], t: number): Pt => { const u = clamp(t, 0, 1) * N, k = Math.min(N - 1, Math.floor(u)), v = u - k; return [p[k][0] + (p[k + 1][0] - p[k][0]) * v, p[k][1] + (p[k + 1][1] - p[k][1]) * v]; };
    const edge = (p: Pt[], q: Pt[], s: number): Pt[] => { // ragged lower edge from side p to side q
      const o: Pt[] = [], A = at(p, f * (0.9 + 0.2 * rnd(s))), B = at(q, f * (0.9 + 0.2 * rnd(s + 1))), n = h > 14 ? 5 : 3;
      for (let k = 0; k <= n; k++) { const t = k / n, d = (k & 1 ? 0.2 : -0.12) * f * h * (0.6 + 0.8 * rnd(s + 3 + k)); o.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t + (k && k < n ? d : 0)]); }
      return o;
    };
    const top = (p: Pt[]) => p.filter((_, k) => k / N < f * 0.9);
    poly(g, [...top(L), ...edge(L, M, 40), ...top(M).reverse()], '#fbfcff');
    poly(g, [...top(M), ...edge(M, Rr, 50), ...top(Rr).reverse()], '#a9bbd6');
  }
}

/** a real summit (higher than all the land around it): one tall peak with its shoulders. tall 0..4 by height */
export function mountain(g: Ctx, R: number, v: number, tall: number, cover: number, snow: number) {
  const H = R * (0.92 + tall * 0.24), W = R * (0.62 + tall * 0.07);
  const j = (k: number) => (hash01(v, k, 77 + tall) - 0.5) * R * 0.18;
  g.save();
  g.translate(R * 0.42, R * 0.4); g.scale(1, 0.34);
  const s = g.createRadialGradient(0, 0, R * 0.1, 0, 0, R * 0.9);
  s.addColorStop(0, 'rgba(18,20,38,0.42)'); s.addColorStop(1, 'rgba(18,20,38,0)');
  g.fillStyle = s; g.fillRect(-R, -R, R * 2, R * 2);
  g.restore();
  const sn = [0, 0.26, 0.44, 0.62][snow], side = v & 1 ? -1 : 1;
  if (R > 8) {
    peak(g, -side * R * 0.42 + j(1), R * 0.26, W * 0.66, H * 0.56, v * 7 + 1, cover, sn * 0.7);
    peak(g, side * R * 0.46 + j(2), R * 0.36, W * 0.56, H * 0.42, v * 7 + 2, cover, sn * 0.5);
  }
  peak(g, j(3) * 0.8, R * 0.5, W, H, v * 7 + 3, cover, sn);
  if (R > 20) peak(g, side * R * 0.44, R * 0.62, W * 0.42, H * 0.24, v * 7 + 4, cover, 0);
}

/** the rest of a range: a low broken crest from edge to edge, so that it runs on into the next hex and the summits
 *  have something to rise from */
export function ridge(g: Ctx, R: number, v: number, cover: number, snow: number) {
  const sn = [0, 0.24, 0.5, 0.7][snow], far = R < 14, n = far ? 2 : 4, lean = (hash01(v, 1, 90) - 0.5) * 1.3;
  const second = !far && hash01(v, 2, 90) < 0.6 ? 2 : 0;
  for (let k = 0; k < n + second; k++) {
    const row = k >= n, u = row ? (k - n - 0.2) * 0.42 : (k + 0.5) / n - 0.5;
    const x = u * R * 1.75 + (hash01(v, k, 91) - 0.5) * R * 0.24, y = (row ? 0.56 : 0.1) * R + u * R * (row ? 0 : lean) + (hash01(v, k, 92) - 0.5) * R * 0.2;
    const h = R * (0.28 + 0.36 * hash01(v, k, 93)) * (row ? 0.7 : 1) * (far ? 1.15 : 1), w = R * (far ? 0.62 : 0.4 + 0.2 * hash01(v, k, 94));
    peak(g, x, y, w, h, v * 23 + k + 60, cover, sn * (row ? 0.6 : 1) * (0.7 + 0.4 * hash01(v, k, 95)));
  }
}

/** rolling ground: rounded rises, tinted by whatever they stand on */
export function hills(g: Ctx, R: number, v: number) {
  const n = R < 8 ? 2 : 4;
  for (let k = 0; k < n; k++) {
    const x = ((k % 2) - 0.5) * R * 0.78 + (hash01(v, k, 21) - 0.5) * R * 0.34, y = -R * 0.12 + (k >> 1) * R * 0.46 + (hash01(v, k, 22) - 0.5) * R * 0.2;
    const w = R * (0.42 + 0.16 * hash01(v, k, 23)), h = w * (0.62 + 0.2 * hash01(v, k, 24));
    const q = g.createLinearGradient(x - w, y - h * 0.6, x + w, y + h * 0.2);
    q.addColorStop(0, 'rgba(255,246,206,0.40)'); q.addColorStop(0.42, 'rgba(255,246,206,0.10)'); q.addColorStop(0.58, 'rgba(34,30,30,0.12)'); q.addColorStop(1, 'rgba(30,28,40,0.40)');
    g.fillStyle = q;
    g.beginPath(); g.moveTo(x - w, y); g.bezierCurveTo(x - w * 0.5, y - h * 1.05, x + w * 0.35, y - h * 1.15, x + w, y); g.quadraticCurveTo(x + w * 0.1, y + h * 0.22, x - w, y); g.fill();
  }
}

/** crescent dunes */
export function dunes(g: Ctx, R: number, v: number) {
  const n = R < 14 ? 3 : 5;
  for (let k = 0; k < n; k++) {
    const x = (hash01(v, k, 31) - 0.5) * R * 0.95, y = (((k + 0.5) / n) - 0.5) * R * 1.45 + (hash01(v, k, 32) - 0.5) * R * 0.1, w = R * (0.34 + 0.26 * hash01(v, k, 33)), h = w * 0.34;
    const q = g.createLinearGradient(0, y - h * 0.6, 0, y + h * 0.9);
    q.addColorStop(0, 'rgba(120,78,38,0.34)'); q.addColorStop(1, 'rgba(120,78,38,0)');
    g.fillStyle = q;
    g.beginPath(); g.moveTo(x - w, y + h * 0.3); g.bezierCurveTo(x - w * 0.4, y - h, x + w * 0.4, y - h * 0.8, x + w, y + h * 0.5); g.bezierCurveTo(x + w * 0.4, y + h * 0.3, x - w * 0.1, y + h * 1.2, x - w, y + h * 0.3); g.fill();
    g.strokeStyle = 'rgba(255,240,200,0.62)'; g.lineWidth = Math.max(0.7, R * 0.028); g.lineCap = 'round';
    g.beginPath(); g.moveTo(x - w, y + h * 0.3); g.bezierCurveTo(x - w * 0.4, y - h, x + w * 0.4, y - h * 0.8, x + w, y + h * 0.5); g.stroke();
  }
}

// ------------------------------------------------------------------ woods
/** crown colours [shadow side, body, sunlit] */
const LEAF: [string, string, string][] = [
  ['#294c26', '#41702f', '#7da24a'], // broadleaf
  ['#173f28', '#265f34', '#5b9448'], // rainforest
  ['#23404a', '#2f6157', '#6d9c78'], // mangrove
  ['#22423a', '#345c48', '#74946a'], // mountain conifers
];
/** the part of a glyph that lies on the tile, in glyph px: close in a hex is larger than what a tile shows of it, and
 *  what falls outside is not drawn. Whole again for pictures that are kept (sprites.ts) */
const seen = { x0: -1e9, y0: -1e9, x1: 1e9, y1: 1e9 };
export function onTile(x: number, y: number, T: number) { seen.x0 = -x; seen.y0 = -y; seen.x1 = T - x; seen.y1 = T - y; }
export function whole() { seen.x0 = seen.y0 = -1e9; seen.x1 = seen.y1 = 1e9; }
const off = (x: number, y: number, r: number) => x + r < seen.x0 || x - r > seen.x1 || y + r < seen.y0 || y - r > seen.y1;

export type WoodKind = 0 | 1 | 2 | 3;

function crown(g: Ctx, x: number, y: number, t: number, p: [string, string, string]) {
  g.fillStyle = p[0]; g.beginPath(); g.arc(x, y - t * 0.6, t * 0.66, 0, TAU); g.fill();
  g.fillStyle = p[1]; g.beginPath(); g.arc(x - t * 0.1, y - t * 0.7, t * 0.52, 0, TAU); g.fill();
  if (t > 2) { g.fillStyle = p[2]; g.beginPath(); g.arc(x - t * 0.24, y - t * 0.88, t * 0.24, 0, TAU); g.fill(); }
  if (t > 26) { g.beginPath(); g.arc(x + t * 0.1, y - t * 0.98, t * 0.13, 0, TAU); g.arc(x - t * 0.36, y - t * 0.55, t * 0.12, 0, TAU); g.fill(); }
}
function conifer(g: Ctx, x: number, y: number, t: number, p: [string, string, string]) {
  poly(g, [[x - t * 0.46, y], [x, y - t * 1.75], [x + t * 0.46, y]], p[0]);
  poly(g, [[x - t * 0.46, y], [x, y - t * 1.75], [x - t * 0.02, y]], p[1]);
  if (t > 4) poly(g, [[x - t * 0.36, y - t * 0.3], [x, y - t * 1.7], [x - t * 0.16, y - t * 0.3]], p[2]);
}
function frond(g: Ctx, x: number, y: number, t: number) {
  g.lineCap = 'round';
  g.strokeStyle = '#6e5334'; g.lineWidth = Math.max(0.8, t * 0.13);
  g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + t * 0.22, y - t * 0.9, x + t * 0.1, y - t * 1.6); g.stroke();
  const tx = x + t * 0.1, ty = y - t * 1.6;
  for (let k = 0; k < 6; k++) {
    const a = -Math.PI / 2 + (k - 2.5) * 0.66;
    g.strokeStyle = k < 3 ? '#6b9c48' : '#28603a'; g.lineWidth = Math.max(0.8, t * 0.17);
    g.beginPath(); g.moveTo(tx, ty); g.quadraticCurveTo(tx + Math.cos(a) * t * 0.6, ty + Math.sin(a) * t * 0.6 - t * 0.1, tx + Math.cos(a) * t * 0.95, ty + Math.sin(a) * t * 0.5 + t * 0.3); g.stroke();
  }
}

/** a wood that runs over the hex edge into the next one. dens 0 open, 1 half, 2 closed canopy; gap = leave the
 *  middle clear (a river runs through) */
export function wood(g: Ctx, R: number, v: number, kind: WoodKind, dens: number, gap: boolean) {
  // close in: fewer trees, each a little larger, standing clear of one another
  const near = R > 60, t = R * (kind === 3 ? 0.17 : kind === 1 ? 0.23 : 0.205) * (near ? 1.12 : 1), sp = R * [0.5, 0.37, 0.285][dens] * (R < 14 ? 1.25 : near ? 1.36 : 1);
  const pts: Pt[] = [];
  let row = 0;
  for (let y = -R * 0.86; y <= R * 0.92; y += sp * 0.72, row++) for (let x = -R; x <= R; x += sp) {
    const a = hash01(v * 31 + row, Math.round(x / sp), 41), b = hash01(v * 31 + row, Math.round(x / sp), 42);
    const px = x + (row & 1 ? sp / 2 : 0) + (a - 0.5) * sp * 0.8, py = y + (b - 0.5) * sp * 0.6;
    if (!inHex(px, py, R * 1.0) || (dens < 2 && hash01(v, row * 40 + Math.round(x / sp), 43) < (dens ? 0.2 : 0.42))) continue;
    if ((gap && Math.abs(px) < R * 0.34) || off(px, py, t * 2.4)) continue;
    pts.push([px, py]);
  }
  pts.sort((p, q) => p[1] - q[1]);
  if (kind === 2) for (const [x, y] of pts) { g.fillStyle = 'rgba(66,132,140,0.42)'; g.beginPath(); g.ellipse(x + t * 0.3, y + t * 0.3, t * 0.95, t * 0.4, 0, 0, TAU); g.fill(); }
  g.fillStyle = kind === 2 ? 'rgba(10,36,44,0.30)' : 'rgba(18,30,24,0.30)';
  g.beginPath();
  for (const [x, y] of pts) { g.moveTo(x + t * 1.1, y + t * 0.08); g.ellipse(x + t * 0.38, y + t * 0.08, t * 0.72, t * 0.34, 0, 0, TAU); }
  g.fill();
  for (const [x, y] of pts) {
    const h = hash01(Math.round(x * 9), Math.round(y * 9), 5), tt = t * (0.82 + 0.4 * h);
    if (kind === 3) conifer(g, x, y, tt, LEAF[3]);
    else if (kind === 1 && h < 0.16 && R > 8) frond(g, x, y, tt * 0.95);
    else {
      if (kind === 2 && t > 4) { g.strokeStyle = '#5a4a38'; g.lineWidth = Math.max(0.8, t * 0.08); g.beginPath(); for (const k of [-0.32, 0, 0.32]) { g.moveTo(x + k * tt * 0.5, y - tt * 0.3); g.lineTo(x + k * tt * 1.3, y + tt * 0.24); } g.stroke(); }
      crown(g, x, y, tt, LEAF[kind]);
    }
  }
}

/** a few trees at the foot of a mountain, drawn around that foot */
export function copse(g: Ctx, R: number, v: number, kind: WoodKind) {
  const pts: Pt[] = [];
  for (let k = 0; k < 7; k++) pts.push([(hash01(v, k, 45) - 0.5) * R * 1.7, (hash01(v, k, 46) - 0.3) * R * 0.4]);
  pts.sort((p, q) => p[1] - q[1]);
  for (const [x, y] of pts) {
    const t = R * (0.13 + 0.05 * hash01(v, Math.round(x), 47));
    if (off(x, y, t * 2)) continue;
    shade(g, x + t * 0.38, y + t * 0.08, t * 0.72, t * 0.3, 0.3);
    if (kind === 3) conifer(g, x, y, t, LEAF[3]); else crown(g, x, y, t, LEAF[kind]);
  }
}

/** reeds and standing water */
export function marsh(g: Ctx, R: number, v: number) {
  for (let k = 0; k < (R < 14 ? 4 : 8); k++) {
    const a = hash01(v, k, 51) * TAU, rr = Math.sqrt(hash01(v, k, 52)) * R * 0.72, x = Math.cos(a) * rr, y = Math.sin(a) * rr * 0.9, w = R * (0.14 + 0.14 * hash01(v, k, 53));
    g.fillStyle = 'rgba(92,150,160,0.62)'; g.beginPath(); g.ellipse(x, y, w, w * 0.42, 0, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(206,232,230,0.5)'; g.lineWidth = Math.max(0.6, R * 0.014); g.beginPath(); g.ellipse(x, y, w * 0.8, w * 0.3, 0, 3.4, 5.2); g.stroke();
    g.strokeStyle = '#51713a'; g.lineWidth = Math.max(0.7, R * 0.018);
    g.beginPath(); for (let q = -2; q <= 2; q++) { g.moveTo(x + w * 0.7 + q * R * 0.02, y + R * 0.03); g.lineTo(x + w * 0.7 + q * R * 0.04, y - R * (0.13 - 0.015 * q * q)); } g.stroke();
  }
}

/** coral heads around a shallow */
export function reef(g: Ctx, R: number, v: number) {
  const n = R < 14 ? 6 : 16;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + hash01(v, k, 61), rr = R * (0.34 + 0.4 * hash01(v, k, 62)), x = Math.cos(a) * rr, y = Math.sin(a) * rr * 0.86, w = R * (0.03 + 0.055 * hash01(v, k, 63));
    g.fillStyle = 'rgba(10,84,108,0.28)'; g.beginPath(); g.ellipse(x + w * 0.5, y + w * 0.5, w * 1.5, w, 0, 0, TAU); g.fill();
    g.fillStyle = ['rgba(236,152,134,0.78)', 'rgba(248,214,170,0.80)', 'rgba(182,236,214,0.85)'][(hash01(v, k, 64) * 3) | 0]; g.beginPath(); g.ellipse(x, y, w * 1.25, w * 0.8, a, 0, TAU); g.fill();
  }
}

/** an atoll: palm islets strung along the rim of a pale lagoon; `one` = a single island, built over */
export function atoll(g: Ctx, R: number, v: number, one: boolean) {
  const isle = (x: number, y: number, w: number, h: number, a: number, green: boolean) => {
    const e = (dx: number, dy: number, f: number, fill: string) => { g.fillStyle = fill; g.beginPath(); g.ellipse(x + dx, y + dy, w * f, h * f, a, 0, TAU); g.fill(); };
    e(0, 0, 1.55, 'rgba(196,244,226,0.40)');
    e(R * 0.015, R * 0.03, 1.12, 'rgba(18,92,112,0.34)');
    e(0, 0, 1, '#f1e2b8');
    if (green) e(-w * 0.04, -h * 0.1, 0.68, '#6f9d50');
  };
  if (one) { isle(0, R * 0.08, R * 0.82, R * 0.66, 0, false); return; }
  // a long, tilted, broken rim: no two gaps alike
  const rx = R * (0.32 + 0.2 * hash01(v, 1, 66)), ry = R * (0.5 + 0.16 * hash01(v, 2, 66)), tilt = (hash01(v, 3, 66) - 0.5) * 1.3, ct = Math.cos(tilt), sn = Math.sin(tilt);
  const palms: [number, number, number][] = [];
  let a = hash01(v, 4, 66) * TAU;
  const end = a + TAU * 0.94;
  for (let k = 0; a < end; k++) {
    const u = Math.cos(a) * rx, w0 = Math.sin(a) * ry, x = u * ct - w0 * sn, y = u * sn + w0 * ct, s = hash01(v, k, 67), w = R * (0.045 + 0.11 * s * s);
    isle(x, y, w, w * 0.52, Math.atan2(Math.cos(a) * ry, -Math.sin(a) * rx) + tilt, s > 0.4);
    if (s > 0.5) palms.push([x, y, s]);
    a += 0.34 + 1.1 * hash01(v, k, 68) ** 2;
  }
  if (R < 16) return;
  palms.sort((p, q) => p[1] - q[1]);
  for (const [x, y, s] of palms) { frond(g, x - R * 0.015, y, R * 0.075); if (s > 0.8) frond(g, x + R * 0.045, y + R * 0.01, R * 0.06); }
}

export function glacier(g: Ctx, R: number, v: number) {
  g.lineCap = 'round';
  for (let k = 0; k < 6; k++) {
    const x = (hash01(v, k, 71) - 0.5) * R * 1.1, y = (hash01(v, k, 72) - 0.5) * R * 1.1, w = R * (0.18 + 0.2 * hash01(v, k, 73));
    g.strokeStyle = 'rgba(104,146,190,0.42)'; g.lineWidth = Math.max(0.8, R * 0.03);
    g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x, y + w * 0.5, x + w, y - w * 0.1); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = Math.max(0.6, R * 0.018);
    g.beginPath(); g.moveTo(x - w, y - R * 0.03); g.quadraticCurveTo(x, y + w * 0.5 - R * 0.03, x + w, y - w * 0.1 - R * 0.03); g.stroke();
  }
}

// ------------------------------------------------------------------ fields
const CROPS: string[][] = [
  ['#7fae4c', '#93bd58', '#6b9d46', '#a5c768'], // rice
  ['#d8bb66', '#e3cb82', '#c6a452', '#cfb05c'], // wheat
  ['#b4bb58', '#c8c468', '#9fa84c', '#bbb557'], // maize / millet
  ['#c2b98a', '#cfc69c', '#b5ad7e', '#c6bd90'], // cotton
  ['#5b913f', '#6ba04a', '#4d8238', '#78aa53'], // sugarcane
  ['#7fa050', '#a68c5e', '#8fb060', '#bb9f6c'], // vegetables
  ['#bdb06a', '#cabd7c', '#aea862', '#c3b572'], // pulses
  ['#dcc545', '#e6d25c', '#c4b355', '#d2bb48'], // mustard
  ['#8ba356', '#9dae62', '#7e974e', '#a5b36a'], // oilseeds
  ['#86a25a', '#92ad64', '#7a9652', '#9bb46c'], // orchard
  ['#4d8640', '#5b9449', '#437938', '#679c4e'], // jute
  ['#7c9e4e', '#88aa56', '#709246', '#92b25e'], // tobacco
];

/** a patchwork of holdings with ragged edges: `amt` is the share under crops */
export function fields(g: Ctx, R: number, v: number, group: number, amt: number) {
  const pal = CROPS[group] || CROPS[5], paddy = group === 0, detail = R >= 18, big = R >= 80;
  g.save();
  const ang = (hash01(v, group, 401) - 0.5) * 1.1, ca = Math.cos(ang), sa = Math.sin(ang);
  g.rotate(ang);
  const min = R * (paddy ? 0.25 : 0.33), gap = Math.max(0.7, R * 0.026);
  const furrow = new Path2D(), sheen = new Path2D(), dot = new Path2D(), lit = new Path2D(), dark = new Path2D();
  const fa = hash01(v, 7, 405) * TAU, fx = Math.cos(fa) * R * 0.5, fy = Math.sin(fa) * R * 0.45;
  let id = 0;
  const split = (x: number, y: number, w: number, h: number, dep: number) => {
    const k = ++id, r = hash01(v, k, 402 + group);
    if ((w > min * 1.9 || h > min * 1.5) && dep < 8) {
      const f = 0.36 + 0.28 * r;
      if (w > h * 1.15) { split(x, y, w * f, h, dep + 1); split(x + w * f, y, w * (1 - f), h, dep + 1); } else { split(x, y, w, h * f, dep + 1); split(x, y + h * f, w, h * (1 - f), dep + 1); }
      return;
    }
    const mx = x + w / 2, my = y + h / 2, wx = mx * ca - my * sa, wy = mx * sa + my * ca;
    if (!inHex(wx, wy, R * 0.98) || hash01(v, k, 403) * 0.45 + Math.hypot(wx - fx, wy - fy) / R * 0.42 > amt * 1.12 || off(wx, wy, Math.hypot(w, h) / 2)) return; // holdings gather round one spot
    const x0 = x + gap / 2, y0 = y + gap / 2, W = w - gap, H = h - gap, c = hash01(v, k, 404);
    const wet = paddy && c > 0.86;
    g.fillStyle = wet ? '#9dbfae' : pal[(c * 4.65) & 3];
    g.fillRect(x0, y0, W, H);
    if (!detail) return;
    lit.rect(x0, y0, W, Math.max(0.6, R * 0.012)); dark.rect(x0, y0 + H, W + gap * 0.5, gap * 0.7);
    if (wet || paddy) { for (let q = 1; q <= 2; q++) { const yy = y0 + H * q / 3; sheen.moveTo(x0 + W * (0.12 + 0.2 * c), yy); sheen.lineTo(x0 + W * (0.55 + 0.3 * c), yy); } if (!wet && big) for (let q = 1; q < 5; q++) { furrow.moveTo(x0 + W * q / 5, y0 + 2); furrow.lineTo(x0 + W * q / 5, y0 + H - 2); } }
    else if (group === 3) for (let q = 0; q < (big ? 9 : 7); q++) { const px = x0 + W * (0.1 + 0.8 * hash01(k, q, 5)), py = y0 + H * (0.15 + 0.7 * hash01(k, q, 6)), rr = R * (big ? 0.014 : 0.017); dot.moveTo(px + rr, py); dot.arc(px, py, rr, 0, TAU); }
    else if (group === 9) { const sp = R * 0.12; for (let py = y0 + sp / 2; py < y0 + H; py += sp) for (let px = x0 + sp / 2; px < x0 + W; px += sp) { dot.moveTo(px + R * 0.042, py); dot.arc(px, py, R * 0.042, 0, TAU); } }
    else { const sp = R * (big ? 0.1 : 0.062), across = c < 0.4; if (across) for (let px = x0 + sp; px < x0 + W - 1; px += sp) { furrow.moveTo(px, y0 + 1); furrow.lineTo(px, y0 + H - 1); } else for (let py = y0 + sp; py < y0 + H - 1; py += sp) { furrow.moveTo(x0 + 1, py); furrow.lineTo(x0 + W - 1, py); } }
  };
  split(-R * 1.35, -R * 1.35, R * 2.7, R * 2.7, 0);
  if (detail) {
    g.fillStyle = 'rgba(255,250,214,0.28)'; g.fill(lit);
    g.fillStyle = 'rgba(44,48,18,0.26)'; g.fill(dark);
    g.lineWidth = Math.max(0.6, R * 0.012); g.strokeStyle = 'rgba(66,58,18,0.20)'; g.stroke(furrow);
    g.lineWidth = Math.max(0.7, R * 0.015); g.strokeStyle = 'rgba(226,244,240,0.50)'; g.stroke(sheen);
    g.fillStyle = group === 9 ? '#4d7a36' : 'rgba(252,250,240,0.88)'; g.fill(dot);
  }
  g.restore();
}

// ------------------------------------------------------------------ quarry
/** a stepped cut in the ground: the near-side wall is lit, the wall under the light is in shadow */
export function quarry(g: Ctx, R: number, v: number) {
  const size = R * (R < 14 ? 0.7 : 1) * (0.34 + 0.17 * hash01(v, 1, 81)), ox = (hash01(v, 2, 81) - 0.5) * R * 0.44, oy = (hash01(v, 3, 81) - 0.5) * R * 0.4 + R * 0.08;
  const ring = (f: number, dx: number, dy: number): Pt[] => { const o: Pt[] = [], n = 11; for (let k = 0; k < n; k++) { const a = (k / n) * TAU, r = size * f * (0.8 + 0.4 * hash01(v, k, 82)); o.push([ox + dx + Math.cos(a) * r, oy + dy + Math.sin(a) * r * 0.62]); } return o; };
  g.globalAlpha = R < 14 ? 0.5 : 0.78;
  poly(g, ring(1.08, 0, 0), 'rgba(196,178,146,0.55)');
  const st = R < 14 ? 2 : 4;
  for (let k = 0; k < st; k++) {
    const f = 1 - k * (0.72 / st), d = k * size * 0.07;
    poly(g, ring(f, d * 0.4, d), ['#8f7d68', '#b8a587'][k & 1]);
    poly(g, ring(f * 0.93, d * 0.4 + size * 0.04, d + size * 0.05), k & 1 ? '#a08d72' : '#cbb996');
  }
  g.globalAlpha = 1;
  if (R >= 20) { const px = ox + size * 0.75, py = oy + size * 0.55; shade(g, px + R * 0.04, py + R * 0.02, R * 0.13, R * 0.05, 0.25); poly(g, [[px - R * 0.11, py], [px - R * 0.02, py - R * 0.1], [px + R * 0.01, py + R * 0.02]], '#d8c8a6'); poly(g, [[px - R * 0.02, py - R * 0.1], [px + R * 0.1, py], [px + R * 0.01, py + R * 0.02]], '#94826a'); }
}

// ------------------------------------------------------------------ towns
/** building styles by region: [walls lit, walls shaded, flat roof][] and pitched-roof colours [lit, shaded] */
interface Style { walls: [string, string, string][]; roofs: [string, string][]; pitched: number; ground: string }
export const STYLES: Style[] = [
  { walls: [['#dfc9a2', '#92795a', '#ecdab6'], ['#e6d9bd', '#9c8b70', '#f1e8d2'], ['#d0a07a', '#865a42', '#dfbb96'], ['#d3cbb8', '#8a8474', '#e2dccb']], roofs: [['#c4694a', '#8a4230'], ['#b98a5e', '#7d5a3c']], pitched: 0.28, ground: '176,158,126' }, // plains: brick and plaster, flat roofs
  { walls: [['#ecd2a0', '#ad8a5c', '#f7e4bd'], ['#e2bd86', '#a27a4c', '#f0d5a6'], ['#f0dcb6', '#b59a72', '#faeccd']], roofs: [['#d2a066', '#96683c']], pitched: 0.04, ground: '208,180,130' }, // dry country: sandstone
  { walls: [['#efe6d2', '#a59b84', '#f7f1e2'], ['#e6d3b2', '#a08a66', '#f1e4c9'], ['#dbe3d6', '#8f9a8c', '#ecf1e8']], roofs: [['#cb6042', '#8b3a2a'], ['#b7503a', '#7c3226'], ['#a9785a', '#6f4a38']], pitched: 0.72, ground: '150,146,104' }, // wet country: tiled roofs
  { walls: [['#f1ece2', '#a7a298', '#f8f5ee'], ['#dfcfb8', '#998770', '#ece0cd']], roofs: [['#7f93a4', '#4d5d6c'], ['#a4624c', '#6c3d30'], ['#8c8078', '#574e4a']], pitched: 0.8, ground: '150,146,120' }, // hills: slate and stone
  { walls: [['#fbf8f0', '#b4b6b2', '#ffffff'], ['#cfe6e6', '#88a4a8', '#e2f2f2'], ['#f6dccb', '#b0948a', '#fcebe0']], roofs: [['#5fa8b4', '#3c7480'], ['#d3795a', '#94503c']], pitched: 0.3, ground: '226,212,176' }, // atolls: white and pastel
];
const GLASS: [string, string, string][] = [['#c9dce6', '#6a879c', '#e4eef2'], ['#b6ccd8', '#587690', '#d5e4ea'], ['#d8d6cc', '#86888a', '#ecebe4']];

/** a building on the diamond x ± a: its shadow, the lit left wall, the shaded right wall, the roof */
function block(g: Ctx, x: number, y: number, a: number, h: number, w: [string, string, string], roof: [string, string] | null, win: number) {
  const b = a * 0.5, s = Math.min(h * 0.55, a * 2.2);
  poly(g, [[x, y], [x + a, y - b], [x + a + s, y - b + s * 0.3], [x + s, y + s * 0.3]], 'rgba(20,22,36,0.24)');
  poly(g, [[x - a, y - b], [x, y], [x, y - h], [x - a, y - b - h]], w[0]);
  poly(g, [[x, y], [x + a, y - b], [x + a, y - b - h], [x, y - h]], w[1]);
  if (roof) {
    const rh = a * 0.62, p1: Pt = [x - a / 2, y - b / 2 - h - rh], p2: Pt = [x + a / 2, y - b * 1.5 - h - rh];
    poly(g, [[x - a, y - b - h], p1, p2, [x, y - 2 * b - h]], roof[0]);
    poly(g, [[x - a, y - b - h], [x, y - h], p1], w[0]);
    poly(g, [[x, y - h], [x + a, y - b - h], p2, p1], roof[1]);
    poly(g, [p1, p2, [p2[0], p2[1] + rh * 0.16], [p1[0], p1[1] + rh * 0.16]], roof[0]);
  } else {
    poly(g, [[x, y - h], [x - a, y - b - h], [x, y - 2 * b - h], [x + a, y - b - h]], w[2]);
    if (a > 7) { poly(g, [[x + a * 0.1, y - h - b * 0.75], [x + a * 0.36, y - h - b * 0.88], [x + a * 0.36, y - h - b * 1.3], [x + a * 0.1, y - h - b * 1.16]], w[1]); poly(g, [[x - a * 0.16, y - h - b * 0.88], [x + a * 0.1, y - h - b * 0.75], [x + a * 0.1, y - h - b * 1.16], [x - a * 0.16, y - h - b * 1.3]], w[0]); }
  }
  if (win > 0 && h > win * 1.6) {
    g.fillStyle = 'rgba(44,56,78,0.40)'; g.beginPath();
    const f = Math.max(1, Math.round((a * 0.86) / (win * 0.9)));
    for (let yy = win * 0.55; yy < h - win * 0.45; yy += win) for (let k = 0; k < f; k++) {
      const t0 = 0.1 + (0.86 * k) / f, t1 = t0 + 0.5 / f, hh = win * 0.42;
      for (const sgn of [-1, 1]) { const xa = x + sgn * a * t0, xb = x + sgn * a * t1, ya = y - b * t0 - yy, yb = y - b * t1 - yy; g.moveTo(xa, ya); g.lineTo(xb, yb); g.lineTo(xb, yb - hh); g.lineTo(xa, ya - hh); g.closePath(); }
    }
    g.fill();
  }
}

/** trodden earth under a settlement, fading into the land */
function apron(g: Ctx, R: number, r: number, rgb: string, a: number) {
  g.save(); g.scale(1, 0.8);
  const q = g.createRadialGradient(0, R * 0.06, R * r * 0.3, 0, R * 0.06, R * r);
  q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(0.7, `rgba(${rgb},${a * 0.8})`); q.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = q; g.beginPath(); g.arc(0, R * 0.06, R * r, 0, TAU); g.fill();
  g.restore();
}

/** a village or a built-up quarter: n houses, `rise` 0 cottages .. 1 blocks of flats */
export function houses(g: Ctx, R: number, v: number, n: number, rise: number, style: number) {
  const S = STYLES[style] || STYLES[0];
  if (n > 5) apron(g, R, 0.98, S.ground, 0.62);
  const pts: [number, number, number][] = [];
  if (n > 7) {
    // quarters line up along streets
    const a = R * 0.17;
    for (let u = -5; u <= 5; u++) for (let w = -5; w <= 5; w++) { const x = (u - w) * a * 0.98 + (hash01(u, w, v) - 0.5) * a * 0.3, y = (u + w) * a * 0.52 + R * 0.05; if (inHex(x, y * 1.12, R * 0.86) && hash01(u + 9, w, v + 3) < n / 24 + 0.12) pts.push([x, y, (u + 5) * 11 + w + 5]); }
  } else for (let k = 0; k < n; k++) { const an = hash01(v, k, 301) * TAU, rr = Math.sqrt(hash01(v, k, 331)) * R * 0.55; pts.push([Math.cos(an) * rr, Math.sin(an) * rr * 0.7 + R * 0.08, k]); }
  pts.sort((p, q) => p[1] - q[1]);
  for (const [x, y, k] of pts) {
    if (off(x, y, R * 0.36)) continue;
    const a = R * (0.066 + 0.03 * hash01(v, k, 361)), pitched = hash01(v, k, 362) < S.pitched, h = a * (0.75 + rise * 2.4 * hash01(k, v, 371));
    if (R > 20 && hash01(v, k, 363) < 0.13) { crown(g, x + a * 0.4, y, R * 0.1, LEAF[style === 2 ? 1 : 0]); continue; }
    block(g, x, y, a, h, S.walls[(hash01(v, k, 351) * S.walls.length) | 0], pitched && h < a * 1.7 ? S.roofs[(hash01(v, k, 352) * S.roofs.length) | 0] : null, R >= 40 && h > a * 1.1 ? a * 0.55 : 0);
  }
}

/** a city: packed quarters round a taller centre. size is the city's 1..43 */
export function city(g: Ctx, R: number, v: number, size: number, style: number, accent: string) {
  const S = STYLES[style] || STYLES[0], big = clamp((size - 4) / 36, 0, 1);
  const far = R < 16, main = (hash01(v, 3, 810) * S.walls.length) | 0; // most of a city is built of one stuff
  g.save(); g.translate(R * 0.14, R * 0.2); g.scale(1, 0.62);
  const sh = g.createRadialGradient(0, 0, R * 0.4, 0, 0, R * 1.02);
  sh.addColorStop(0, 'rgba(34,30,46,0.42)'); sh.addColorStop(1, 'rgba(34,30,46,0)');
  g.fillStyle = sh; g.fillRect(-R * 1.1, -R * 1.1, R * 2.2, R * 2.2); g.restore();
  apron(g, R, far ? 0.9 : 1.04 + big * 0.1, S.ground, far ? 0.5 : 0.8);
  const a = R * (far ? 0.235 - big * 0.03 : 0.142 - big * 0.026), N = Math.ceil(R / a), reach = R * ((far ? 0.62 : 0.7) + big * 0.22);
  const b: [number, number, number, number, number][] = [];
  for (let u = -N; u <= N; u++) for (let w = -N; w <= N; w++) {
    // every third street is wide
    const X = u + Math.floor(u / 3) * 0.34, Y = w + Math.floor(w / 3) * 0.34;
    const x = (X - Y) * a * 1.02, y = (X + Y) * a * 0.51 + R * 0.12;
    if (!inHex(x, (y - R * 0.1) * 1.18, reach)) continue;
    const dist = Math.hypot(x / R, ((y - R * 0.1) / R) * 1.5), r = hash01(v * 13 + u, w, 811);
    if (r < 0.08 + dist * 0.16) { if (R > 20 && r < 0.07) b.push([x, y, 0, r, -1]); continue; }
    const mid = Math.max(0, 1 - dist * (2.1 - big * 0.75));
    b.push([x, y, R * (0.06 + r * 0.07 + Math.pow(mid, 0.9) * 0.13 + big * 0.05 + Math.pow(mid, 1.5) * big * (0.4 + r * 0.8)), r, mid]);
  }
  b.sort((p, q) => p[1] - q[1]);
  let top: Pt = [0, 0];
  for (const [x, y, h, r, mid] of b) {
    if (off(x, y - h / 2, h / 2 + a * 1.4)) { if (y - h < top[1]) top = [x, y - h]; continue; }
    if (mid < 0) { crown(g, x, y, R * 0.12, LEAF[style === 2 ? 1 : 0]); continue; }
    const tower = h > R * 0.34, w = tower ? GLASS[(r * 97) % 3 | 0] : S.walls[(r * 53) % 1 < 0.62 ? main : (r * 89) % S.walls.length | 0];
    block(g, x, y, a * (tower ? 0.74 : 0.86), h, w, !tower && h < R * 0.15 && (r * 53) % 1 < S.pitched ? S.roofs[(r * 71) % S.roofs.length | 0] : null, R >= 22 && h > a ? Math.max(R * (R > 60 ? 0.044 : 0.034), 2.2) : 0);
    if (y - h < top[1]) top = [x, y - h];
  }
  if (R >= 14) { // a pennant in the country's colour on the tallest roof
    const [x, y0] = top, y = y0 - a * 0.5;
    g.strokeStyle = '#3a2a18'; g.lineWidth = Math.max(0.8, R * 0.014);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - R * 0.17); g.stroke();
    poly(g, [[x, y - R * 0.17], [x + R * 0.13, y - R * 0.135], [x, y - R * 0.1]], accent);
  }
}
