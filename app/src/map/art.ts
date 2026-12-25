// Hand-drawn hex art (Canvas2D paths). Pure drawing helpers; WHAT to draw on a hex is decided from
// data in derive.ts. Positions inside a hex use a deterministic hash for a natural layout only.
import { CORNERS, hash01 } from './geom';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export function hexClip(ctx: Ctx, cx: number, cy: number, R: number) {
  ctx.beginPath();
  ctx.moveTo(cx + CORNERS[0][0] * R, cy + CORNERS[0][1] * R);
  for (let k = 1; k < 6; k++) ctx.lineTo(cx + CORNERS[k][0] * R, cy + CORNERS[k][1] * R);
  ctx.closePath();
  ctx.clip();
}

/** isometric box, base centre (x, y), half-width a, height h */
export function isoBox(ctx: Ctx, x: number, y: number, a: number, h: number, top: string, left: string, right: string, win = 0, roof?: string) {
  const b = a * 0.5;
  ctx.fillStyle = left;
  ctx.beginPath(); ctx.moveTo(x - a, y - b); ctx.lineTo(x, y); ctx.lineTo(x, y - h); ctx.lineTo(x - a, y - b - h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = right;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + a, y - b); ctx.lineTo(x + a, y - b - h); ctx.lineTo(x, y - h); ctx.closePath(); ctx.fill();
  if (roof) {
    // pitched roof
    ctx.fillStyle = roof;
    ctx.beginPath(); ctx.moveTo(x - a, y - b - h); ctx.lineTo(x - a * 0.5, y - b * 1.5 - h - a * 0.55); ctx.lineTo(x + a * 0.5, y - b * 0.5 - h - a * 0.55 - b); ctx.lineTo(x + a, y - b - h); ctx.lineTo(x, y - h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x + a, y - b - h); ctx.lineTo(x + a * 0.5, y - b * 1.5 - h - a * 0.55); ctx.lineTo(x - a * 0.5 + a * 0.0, y - b - h - a * 0.55 + b * 0.5); ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = top;
    ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x - a, y - b - h); ctx.lineTo(x, y - 2 * b - h); ctx.lineTo(x + a, y - b - h); ctx.closePath(); ctx.fill();
  }
  if (win > 0 && h > win * 2.2) {
    ctx.fillStyle = 'rgba(40,50,70,0.35)';
    for (let yy = y - win * 1.2; yy > y - h + win * 0.6; yy -= win * 1.1) {
      ctx.fillRect(x - a * 0.8, yy - b * 0.75, a * 0.6, Math.max(0.6, win * 0.35));
      ctx.fillRect(x + a * 0.2, yy - b * 0.3, a * 0.6, Math.max(0.6, win * 0.35));
    }
  }
}

export function shadowEllipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, a = 0.22) {
  ctx.fillStyle = `rgba(0,0,0,${a})`;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill();
}

/** one flat colour per crop group: tints the ground, so fields seen from far away match the fields close in */
export const CROP_TINT = ['#86b455', '#d4b965', '#b8bd5c', '#b2ab7c', '#5d933f', '#98a058', '#a8a162', '#d8c44c', '#93aa5a', '#8aa65c', '#548c44', '#80a052'];

// ------------------------------------------------------------------ vegetation
export function tree(ctx: Ctx, x: number, y: number, t: number, round: boolean, col: string, hi: string) {
  if (t < 2.4) { // tiny: a single blob
    ctx.fillStyle = col;
    if (round) { ctx.beginPath(); ctx.arc(x, y - t * 0.85, t * 0.7, 0, TAU); ctx.fill(); }
    else { ctx.beginPath(); ctx.moveTo(x - t * 0.6, y - t * 0.3); ctx.lineTo(x, y - t * 1.9); ctx.lineTo(x + t * 0.6, y - t * 0.3); ctx.fill(); }
    return;
  }
  shadowEllipse(ctx, x + t * 0.25, y + t * 0.15, t * 0.8, t * 0.35);
  if (t > 3) { ctx.fillStyle = '#5a3d22'; ctx.fillRect(x - t * 0.08, y - t * 0.5, t * 0.16, t * 0.55); }
  ctx.fillStyle = col;
  ctx.beginPath();
  if (round) ctx.arc(x, y - t * 0.85, t * 0.62, 0, TAU);
  else { ctx.moveTo(x - t * 0.6, y - t * 0.3); ctx.lineTo(x, y - t * 1.9); ctx.lineTo(x + t * 0.6, y - t * 0.3); ctx.closePath(); }
  ctx.fill();
  if (t > 2.5) {
    ctx.fillStyle = hi;
    ctx.beginPath();
    if (round) ctx.arc(x - t * 0.2, y - t * 1.05, t * 0.3, 0, TAU);
    else { ctx.moveTo(x - t * 0.35, y - t * 0.6); ctx.lineTo(x, y - t * 1.75); ctx.lineTo(x, y - t * 0.5); ctx.closePath(); }
    ctx.fill();
  }
}

export function palm(ctx: Ctx, x: number, y: number, t: number, frond = '#2d7a3a', fruit?: string) {
  ctx.strokeStyle = '#6b4a2a';
  ctx.lineWidth = Math.max(1, t * 0.18);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + t * 0.3, y - t, x + t * 0.15, y - t * 1.8); ctx.stroke();
  ctx.strokeStyle = frond;
  ctx.lineWidth = Math.max(1, t * 0.28);
  const tx = x + t * 0.15, ty = y - t * 1.8;
  for (let k = 0; k < 5; k++) {
    const a = -Math.PI / 2 + (k - 2) * 0.75;
    ctx.beginPath(); ctx.moveTo(tx, ty);
    ctx.quadraticCurveTo(tx + Math.cos(a) * t * 0.8, ty + Math.sin(a) * t * 0.8 - t * 0.2, tx + Math.cos(a) * t * 1.1, ty + Math.sin(a) * t * 0.6 + t * 0.35);
    ctx.stroke();
  }
  if (fruit && t > 3) { ctx.fillStyle = fruit; ctx.beginPath(); ctx.arc(tx, ty + t * 0.2, t * 0.18, 0, TAU); ctx.fill(); }
}

/** plantation art by PLANTS index: tea coffee rubber spices coconut bananas dates mangoes */
export function plantation(ctx: Ctx, cx: number, cy: number, R: number, q: number, r: number, kind: number) {
  ctx.save();
  hexClip(ctx, cx, cy, R * 0.95);
  if (kind === 0 || kind === 1 || kind === 3) {
    // tea / coffee / spices: contour rows of bushes
    const rows = R < 16 ? 4 : 6;
    const bush = kind === 0 ? '#2f6e2c' : kind === 1 ? '#3b5e2a' : '#46702c';
    const hi = kind === 0 ? '#4f9a3c' : kind === 1 ? '#5a7e3a' : '#6a9a3c';
    const step = (R * 1.7) / rows, rr = Math.max(0.9, step * 0.32), nb = Math.max(4, Math.min(13, Math.round(R / 5)));
    // all bushes in one go: their shadows, then the bushes, then the light on them
    const low = new Path2D(), body = new Path2D(), top = new Path2D(), berry = new Path2D(), pole = new Path2D();
    for (let k = 0; k < rows; k++) {
      const y0 = cy - R * 0.85 + step * (k + 0.5);
      const bend = (hash01(q, r, k + 501) - 0.5) * R * 0.25 + R * 0.12;
      for (let b = 0; b <= nb; b++) {
        const t = b / nb, x = cx - R + t * 2 * R, y = y0 + Math.sin(t * Math.PI) * bend;
        low.moveTo(x + rr * 1.3, y + rr * 0.35); low.ellipse(x + rr * 0.3, y + rr * 0.35, rr, rr * 0.5, 0, 0, TAU);
        body.moveTo(x + rr, y); body.arc(x, y, rr, 0, TAU);
        if (R >= 18) { top.moveTo(x + rr * 0.15, y - rr * 0.3); top.arc(x - rr * 0.3, y - rr * 0.3, rr * 0.45, 0, TAU); }
        if (kind === 1 && R >= 22 && b % 2) { berry.moveTo(x + rr * 0.62, y); berry.arc(x + rr * 0.4, y, rr * 0.22, 0, TAU); }
        if (kind === 3 && R >= 22 && b % 3 === 0) pole.rect(x - 0.5, y - rr * 2.2, Math.max(1, R * 0.02), rr * 2);
      }
    }
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fill(low);
    ctx.fillStyle = bush; ctx.fill(body);
    if (R >= 18) { ctx.fillStyle = hi; ctx.fill(top); }
    if (kind === 1 && R >= 22) { ctx.fillStyle = '#b8352a'; ctx.fill(berry); }
    if (kind === 3 && R >= 22) { ctx.fillStyle = '#8a6a3a'; ctx.fill(pole); }
    // shade trees (coffee, spices are grown under shade)
    if (kind !== 0 && R >= 14) for (let k = 0; k < 3; k++) tree(ctx, cx + (hash01(q, r, k + 511) - 0.5) * R * 1.1, cy + (hash01(q, r, k + 521) - 0.5) * R * 0.9, R * 0.17, true, '#2e5a24', '#4d8a39');
  } else {
    // tree crops on a grid: rubber, coconut, bananas, dates, mangoes
    const sp = R * (R < 16 ? 0.5 : 0.36);
    const t = R * 0.16;
    const pts: [number, number][] = [];
    for (let y = -R; y <= R; y += sp * 0.8) for (let x = -R; x <= R; x += sp) {
      const xx = x + ((Math.round(y / (sp * 0.8)) & 1) ? sp / 2 : 0);
      if (Math.abs(xx) > R * 0.78 || Math.abs(y) > R * 0.72) continue;
      pts.push([cx + xx, cy + y + t]);
    }
    for (const [x, y] of pts) {
      if (kind === 2) tree(ctx, x, y, t * 0.95, false, '#2f5d2a', '#4b8a3a'); // rubber (tall narrow crowns)
      else if (kind === 4) palm(ctx, x, y, t * 0.9);
      else if (kind === 6) palm(ctx, x, y, t * 0.9, '#5d7a3a', '#c07a2a');
      else if (kind === 5) { // banana: broad leaves
        ctx.strokeStyle = '#5f9a32'; ctx.lineWidth = Math.max(1, t * 0.35);
        for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + k * t * 0.8, y - t * 1.3, x + k * t * 1.1, y - t * 0.6); ctx.stroke(); }
      } else { tree(ctx, x, y, t, true, '#3a6a2a', '#5a8f3c'); if (R >= 18) { ctx.fillStyle = '#e8a23a'; ctx.beginPath(); ctx.arc(x + t * 0.25, y - t * 0.7, t * 0.15, 0, TAU); ctx.fill(); } }
    }
  }
  ctx.restore();
}

export function pasture(ctx: Ctx, cx: number, cy: number, R: number, q: number, r: number, goats: boolean) {
  const Rf = R * 0.62;
  if (R >= 20) { // two sides of a hurdle fence: a closed ring in every hex reads as a stamp
    ctx.strokeStyle = 'rgba(104,78,46,0.62)'; ctx.lineWidth = Math.max(0.7, R * 0.016);
    const a0 = hash01(q, r, 600) * TAU;
    ctx.beginPath(); ctx.ellipse(cx, cy + R * 0.05, Rf, Rf * 0.62, 0, a0, a0 + 2.1); ctx.stroke();
    ctx.fillStyle = 'rgba(104,78,46,0.8)';
    for (let k = 0; k < 7; k++) { const a = a0 + k * 0.35; ctx.fillRect(cx + Math.cos(a) * Rf - 0.6, cy + R * 0.05 + Math.sin(a) * Rf * 0.62 - R * 0.05, Math.max(1, R * 0.018), R * 0.05); }
  }
  const n = R < 14 ? 4 : 7;
  const pts: [number, number][] = [];
  for (let k = 0; k < n; k++) {
    const a = hash01(q, r, k + 601) * TAU, rr = Math.sqrt(hash01(q, r, k + 611)) * Rf * 0.8;
    pts.push([cx + Math.cos(a) * rr, cy + R * 0.05 + Math.sin(a) * rr * 0.6]);
  }
  pts.sort((a, b) => a[1] - b[1]);
  const t = R * (goats ? 0.06 : 0.085);
  for (const [x, y] of pts) {
    shadowEllipse(ctx, x + t * 0.3, y + t * 0.6, t * 1.3, t * 0.4, 0.25);
    const body = goats ? (hash01(x | 0, y | 0) < 0.7 ? '#f2eee2' : '#6b5a48') : hash01(x | 0, y | 0) < 0.5 ? '#efe9dc' : '#8a5a3a';
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.ellipse(x, y, t * 1.25, t * 0.75, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(x + t * 1.25, y - t * 0.45, t * 0.48, 0, TAU); ctx.fill();
    if (R >= 20) { ctx.fillStyle = '#3a2a1a'; ctx.fillRect(x - t * 0.8, y + t * 0.5, t * 0.25, t * 0.6); ctx.fillRect(x + t * 0.6, y + t * 0.5, t * 0.25, t * 0.6); }
  }
}

// ------------------------------------------------------------------ extraction
const ORE = ['#2b2622', '#8a3f2a', '#a0522d', '#7d7d78'];
export function mine(ctx: Ctx, cx: number, cy: number, R: number, flavour: number) {
  const x = cx + R * 0.05, y = cy + R * 0.2;
  // spoil heap
  ctx.fillStyle = ORE[flavour] || ORE[3];
  ctx.beginPath(); ctx.moveTo(x - R * 0.55, y + R * 0.18); ctx.quadraticCurveTo(x - R * 0.3, y - R * 0.3, x - R * 0.05, y + R * 0.18); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.beginPath(); ctx.moveTo(x - R * 0.5, y + R * 0.16); ctx.quadraticCurveTo(x - R * 0.38, y - R * 0.12, x - R * 0.28, y - R * 0.04); ctx.lineTo(x - R * 0.36, y + R * 0.16); ctx.closePath(); ctx.fill();
  // pit
  ctx.fillStyle = 'rgba(60,45,30,0.75)';
  ctx.beginPath(); ctx.ellipse(x + R * 0.25, y + R * 0.12, R * 0.28, R * 0.12, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(25,18,10,0.85)';
  ctx.beginPath(); ctx.ellipse(x + R * 0.25, y + R * 0.14, R * 0.16, R * 0.065, 0, 0, TAU); ctx.fill();
  // winding tower: lattice legs, cross-brace, sheave wheel, engine shed
  const hx = x + R * 0.06, hy = y + R * 0.02, H = R * 0.4;
  isoBox(ctx, hx - R * 0.2, hy + R * 0.04, R * 0.09, R * 0.09, '#c9bba0', '#a8977a', '#86765c', 0, '#6b4a32');
  ctx.strokeStyle = '#3a2c1e'; ctx.lineWidth = Math.max(0.9, R * 0.028); ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hx - R * 0.07, hy); ctx.lineTo(hx - R * 0.03, hy - H);
  ctx.moveTo(hx + R * 0.07, hy); ctx.lineTo(hx + R * 0.03, hy - H);
  ctx.moveTo(hx - R * 0.06, hy - H * 0.3); ctx.lineTo(hx + R * 0.05, hy - H * 0.62);
  ctx.moveTo(hx + R * 0.06, hy - H * 0.3); ctx.lineTo(hx - R * 0.05, hy - H * 0.62);
  ctx.moveTo(hx + R * 0.16, hy); ctx.lineTo(hx + R * 0.03, hy - H * 0.85); // back strut
  ctx.stroke();
  ctx.lineWidth = Math.max(0.8, R * 0.022);
  ctx.beginPath(); ctx.arc(hx, hy - H, R * 0.065, 0, TAU); ctx.stroke();
  ctx.lineCap = 'butt';
}

export function oil(ctx: Ctx, cx: number, cy: number, R: number) {
  // storage tank
  const tx = cx + R * 0.3, ty = cy + R * 0.25;
  ctx.fillStyle = '#d9d6cc'; ctx.fillRect(tx - R * 0.14, ty - R * 0.16, R * 0.28, R * 0.16);
  ctx.beginPath(); ctx.ellipse(tx, ty, R * 0.14, R * 0.05, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#f2efe6'; ctx.beginPath(); ctx.ellipse(tx, ty - R * 0.16, R * 0.14, R * 0.05, 0, 0, TAU); ctx.fill();
  // pumpjack
  const px = cx - R * 0.15, py = cy + R * 0.28;
  ctx.strokeStyle = '#1e1e22'; ctx.lineWidth = Math.max(1, R * 0.04); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(px - R * 0.12, py); ctx.lineTo(px, py - R * 0.3); ctx.lineTo(px + R * 0.12, py); ctx.stroke();
  ctx.lineWidth = Math.max(1.2, R * 0.055);
  ctx.beginPath(); ctx.moveTo(px - R * 0.3, py - R * 0.26); ctx.lineTo(px + R * 0.22, py - R * 0.36); ctx.stroke();
  ctx.fillStyle = '#1e1e22';
  ctx.beginPath(); ctx.moveTo(px - R * 0.3, py - R * 0.34); ctx.quadraticCurveTo(px - R * 0.42, py - R * 0.24, px - R * 0.3, py - R * 0.14); ctx.closePath(); ctx.fill();
  ctx.lineWidth = Math.max(0.8, R * 0.02);
  ctx.beginPath(); ctx.moveTo(px - R * 0.33, py - R * 0.2); ctx.lineTo(px - R * 0.33, py); ctx.stroke();
  ctx.lineCap = 'butt';
}

export function saltPans(ctx: Ctx, cx: number, cy: number, R: number) {
  const w = R * 0.24, h = R * 0.16;
  for (let iy = -1; iy <= 1; iy++) for (let ix = -1; ix <= 1; ix++) {
    const x = cx + ix * w * 1.12 - w / 2 + iy * w * 0.2, y = cy + iy * h * 1.15 - h / 2 + R * 0.08;
    ctx.fillStyle = (ix + iy) & 1 ? 'rgba(250,250,252,0.95)' : 'rgba(205,228,240,0.95)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(120,110,90,0.5)'; ctx.lineWidth = Math.max(0.6, R * 0.012); ctx.strokeRect(x, y, w, h);
  }
  if (R >= 18) { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(cx + R * 0.45, cy + R * 0.3); ctx.lineTo(cx + R * 0.56, cy + R * 0.12); ctx.lineTo(cx + R * 0.67, cy + R * 0.3); ctx.closePath(); ctx.fill(); }
}

export function fishingBoats(ctx: Ctx, cx: number, cy: number, R: number, q: number, r: number) {
  const n = R < 16 ? 1 : 2;
  for (let k = 0; k < n; k++) {
    const x = cx + (k ? R * 0.28 : -R * 0.18) + (hash01(q, r, k + 701) - 0.5) * R * 0.2, y = cy + (k ? -R * 0.18 : R * 0.12);
    const s = R * 0.16;
    // net ring
    if (R >= 16 && k === 0) { ctx.strokeStyle = 'rgba(240,235,210,0.55)'; ctx.lineWidth = Math.max(0.6, R * 0.012); ctx.setLineDash([2, 2]); ctx.beginPath(); ctx.ellipse(x - s * 1.6, y + s * 0.2, s * 0.9, s * 0.4, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.ellipse(x, y + s * 0.3, s * 1.2, s * 0.2, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#6b3f22';
    ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x + s, y); ctx.lineTo(x + s * 0.7, y + s * 0.35); ctx.lineTo(x - s * 0.75, y + s * 0.35); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4ecd6';
    ctx.beginPath(); ctx.moveTo(x, y - s * 1.3); ctx.lineTo(x + s * 0.75, y - s * 0.1); ctx.lineTo(x, y - s * 0.1); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = Math.max(0.6, s * 0.08);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - s * 1.35); ctx.stroke();
  }
}

export function lumber(ctx: Ctx, cx: number, cy: number, R: number) {
  const x = cx + R * 0.32, y = cy + R * 0.42;
  const lr = R * 0.045;
  for (let row = 0; row < 3; row++) for (let k = 0; k < 3 - row; k++) {
    const lx = x + (k - (2 - row) / 2) * lr * 2.1, ly = y - row * lr * 1.8;
    ctx.fillStyle = '#7a5230'; ctx.fillRect(lx - lr * 3, ly - lr, lr * 3, lr * 2);
    ctx.fillStyle = '#d9b382'; ctx.beginPath(); ctx.arc(lx, ly, lr, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 0.6; ctx.stroke();
  }
}

// ------------------------------------------------------------------ infrastructure
export function factory(ctx: Ctx, x: number, y: number, R: number, big: boolean) {
  const a = R * (big ? 0.22 : 0.17);
  isoBox(ctx, x, y, a, a * 0.75, '#b9b2a4', '#9a9080', '#7c7366');
  // sawtooth roof
  ctx.fillStyle = '#6f7880';
  for (let k = 0; k < 3; k++) { const sx = x - a + k * a * 0.66; ctx.beginPath(); ctx.moveTo(sx, y - a * 0.5 - a * 0.75 + k * a * 0.33 * 0.5); ctx.lineTo(sx + a * 0.33, y - a * 0.5 - a * 1.05 + k * a * 0.17); ctx.lineTo(sx + a * 0.66, y - a * 0.5 - a * 0.75 + (k + 1) * a * 0.17); ctx.closePath(); ctx.fill(); }
  // chimney + smoke
  const chx = x + a * 0.55, chy = y - a * 0.6;
  ctx.fillStyle = '#8a4a3a'; ctx.fillRect(chx - a * 0.08, chy - a * 1.1, a * 0.16, a * 1.1);
  smoke(ctx, chx, chy - a * 1.15, a * 0.35);
}

function smoke(ctx: Ctx, x: number, y: number, s: number) {
  ctx.fillStyle = 'rgba(235,235,235,0.55)';
  for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(x + k * s * 0.7, y - k * s * 0.8, s * (0.6 + k * 0.25), 0, TAU); ctx.fill(); }
}

export function powerPlant(ctx: Ctx, cx: number, cy: number, R: number, fuel: string, big: boolean) {
  const f = fuel.toLowerCase();
  if (f === 'solar') {
    ctx.save(); ctx.translate(cx, cy + R * 0.15);
    for (let iy = 0; iy < 3; iy++) for (let ix = 0; ix < 4; ix++) {
      const x = (ix - 1.5) * R * 0.2 + iy * R * 0.06, y = (iy - 1) * R * 0.12;
      ctx.fillStyle = '#2b4a78'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + R * 0.16, y); ctx.lineTo(x + R * 0.13, y + R * 0.07); ctx.lineTo(x - R * 0.03, y + R * 0.07); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(160,200,255,0.5)'; ctx.fillRect(x + R * 0.02, y + R * 0.01, R * 0.06, R * 0.015);
    }
    ctx.restore();
    return;
  }
  if (f === 'wind') {
    for (let k = 0; k < 3; k++) {
      const x = cx + (k - 1) * R * 0.32, y = cy + R * 0.35 - (k % 2) * R * 0.12, h = R * 0.5;
      ctx.strokeStyle = '#f4f4f2'; ctx.lineWidth = Math.max(1, R * 0.025);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
      ctx.lineWidth = Math.max(0.8, R * 0.02);
      for (let b = 0; b < 3; b++) { const a = b * 2.094 + k; ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x + Math.cos(a) * R * 0.18, y - h + Math.sin(a) * R * 0.18); ctx.stroke(); }
    }
    return;
  }
  if (f === 'hydro') { dam(ctx, cx, cy, R); return; }
  if (f === 'nuclear') {
    for (let k = 0; k < 2; k++) coolingTower(ctx, cx - R * 0.2 + k * R * 0.36, cy + R * 0.32 - k * R * 0.06, R * 0.2);
    isoBox(ctx, cx + R * 0.05, cy + R * 0.48, R * 0.12, R * 0.12, '#e6e2d8', '#c6c0b2', '#a69f90');
    ctx.fillStyle = '#e8e4da'; ctx.beginPath(); ctx.arc(cx - R * 0.42, cy + R * 0.38, R * 0.12, Math.PI, 0); ctx.fill();
    return;
  }
  // thermal: coal / gas / oil / biomass
  if (big || f === 'coal') coolingTower(ctx, cx - R * 0.3, cy + R * 0.32, R * 0.2);
  isoBox(ctx, cx + R * 0.05, cy + R * 0.42, R * 0.2, R * 0.2, '#b9b2a4', '#9a9080', '#7c7366');
  const sx = cx + R * 0.32, sy = cy + R * 0.3;
  ctx.fillStyle = f === 'gas' ? '#c9c4b8' : '#7d6a5a';
  ctx.fillRect(sx - R * 0.035, sy - R * 0.55, R * 0.07, R * 0.55);
  ctx.fillStyle = '#b83a2a'; ctx.fillRect(sx - R * 0.035, sy - R * 0.55, R * 0.07, R * 0.06);
  smoke(ctx, sx, sy - R * 0.6, R * 0.08);
}

function coolingTower(ctx: Ctx, x: number, y: number, s: number) {
  const g = ctx.createLinearGradient(x - s, 0, x + s, 0);
  g.addColorStop(0, '#f0ede6'); g.addColorStop(1, '#a9a396');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - s * 0.75, y);
  ctx.quadraticCurveTo(x - s * 0.35, y - s * 0.9, x - s * 0.5, y - s * 1.6);
  ctx.lineTo(x + s * 0.5, y - s * 1.6);
  ctx.quadraticCurveTo(x + s * 0.35, y - s * 0.9, x + s * 0.75, y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#6f6a60'; ctx.beginPath(); ctx.ellipse(x, y - s * 1.6, s * 0.5, s * 0.14, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(245,245,245,0.6)';
  ctx.beginPath(); ctx.arc(x + s * 0.1, y - s * 1.95, s * 0.4, 0, TAU); ctx.arc(x + s * 0.45, y - s * 2.3, s * 0.32, 0, TAU); ctx.fill();
}

export function dam(ctx: Ctx, cx: number, cy: number, R: number) {
  // reservoir lake held by a curved concrete wall; river continues below
  const ly = cy - R * 0.08;
  ctx.fillStyle = 'rgba(62,128,178,0.88)';
  ctx.beginPath();
  ctx.moveTo(cx - R * 0.34, ly + R * 0.12);
  ctx.bezierCurveTo(cx - R * 0.62, ly - R * 0.02, cx - R * 0.42, ly - R * 0.3, cx - R * 0.08, ly - R * 0.26);
  ctx.bezierCurveTo(cx + R * 0.18, ly - R * 0.36, cx + R * 0.58, ly - R * 0.2, cx + R * 0.34, ly + R * 0.12);
  ctx.quadraticCurveTo(cx, ly + R * 0.02, cx - R * 0.34, ly + R * 0.12);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(225,240,250,0.4)'; ctx.lineWidth = Math.max(0.6, R * 0.014);
  ctx.beginPath(); ctx.moveTo(cx - R * 0.25, ly - R * 0.1); ctx.lineTo(cx + R * 0.02, ly - R * 0.12); ctx.moveTo(cx - R * 0.05, ly - R * 0.02); ctx.lineTo(cx + R * 0.2, ly - R * 0.04); ctx.stroke();
  // wall: arc bowing toward the lake
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(60,55,50,0.45)'; ctx.lineWidth = Math.max(2, R * 0.1);
  ctx.beginPath(); ctx.moveTo(cx - R * 0.36, ly + R * 0.15); ctx.quadraticCurveTo(cx, ly + R * 0.03, cx + R * 0.36, ly + R * 0.15); ctx.stroke();
  ctx.strokeStyle = '#ece7da'; ctx.lineWidth = Math.max(1.5, R * 0.065);
  ctx.beginPath(); ctx.moveTo(cx - R * 0.36, ly + R * 0.12); ctx.quadraticCurveTo(cx, ly, cx + R * 0.36, ly + R * 0.12); ctx.stroke();
  ctx.lineCap = 'butt';
  if (R >= 14) {
    ctx.strokeStyle = 'rgba(70,140,190,0.85)'; ctx.lineWidth = Math.max(0.8, R * 0.03);
    ctx.beginPath(); ctx.moveTo(cx, ly + R * 0.1); ctx.quadraticCurveTo(cx + R * 0.06, ly + R * 0.3, cx + R * 0.02, ly + R * 0.5); ctx.stroke();
  }
}

export function airport(ctx: Ctx, cx: number, cy: number, R: number, big: boolean) {
  ctx.save();
  ctx.translate(cx, cy + R * 0.1);
  ctx.rotate(-0.45);
  const L = R * (big ? 1.25 : 0.95), w = R * (big ? 0.13 : 0.1);
  ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(-L / 2 + 1.5, -w / 2 + 1.5, L, w);
  ctx.fillStyle = '#4a4d52'; ctx.fillRect(-L / 2, -w / 2, L, w);
  if (big) { ctx.fillStyle = '#55585e'; ctx.fillRect(-L / 2.4, w * 1.6, L * 0.8, w * 0.8); }
  ctx.strokeStyle = '#f1efe6'; ctx.lineWidth = Math.max(0.6, w * 0.12); ctx.setLineDash([w * 0.6, w * 0.5]);
  ctx.beginPath(); ctx.moveTo(-L / 2 + w, 0); ctx.lineTo(L / 2 - w, 0); ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();
  // terminal
  isoBox(ctx, cx + R * 0.22, cy - R * 0.22, R * 0.16, R * 0.1, '#e9e4d8', '#c9c2b2', '#aaa292');
  ctx.fillStyle = '#7ab0d8'; ctx.fillRect(cx + R * 0.2, cy - R * 0.42, R * 0.04, R * 0.12);
}

export function port(ctx: Ctx, cx: number, cy: number, R: number, big: boolean) {
  // quay + container stacks + crane
  ctx.fillStyle = '#9a9488';
  ctx.beginPath(); ctx.moveTo(cx - R * 0.6, cy + R * 0.35); ctx.lineTo(cx + R * 0.55, cy + R * 0.12); ctx.lineTo(cx + R * 0.6, cy + R * 0.25); ctx.lineTo(cx - R * 0.55, cy + R * 0.48); ctx.closePath(); ctx.fill();
  const cols = ['#c0392b', '#2e6da4', '#d68a1e', '#3f8a4a'];
  for (let k = 0; k < (big ? 5 : 3); k++) {
    const x = cx - R * 0.35 + k * R * 0.15, y = cy + R * 0.3 - k * R * 0.035;
    isoBox(ctx, x, y, R * 0.06, R * 0.07, cols[k % 4], cols[k % 4], 'rgba(0,0,0,0.35)');
  }
  const kx = cx + R * 0.42, ky = cy + R * 0.18;
  ctx.strokeStyle = '#d9a52a'; ctx.lineWidth = Math.max(1, R * 0.03);
  ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(kx, ky - R * 0.45); ctx.lineTo(kx - R * 0.35, ky - R * 0.38); ctx.moveTo(kx, ky - R * 0.45); ctx.lineTo(kx + R * 0.12, ky - R * 0.4); ctx.stroke();
  ctx.lineWidth = Math.max(0.5, R * 0.01);
  ctx.beginPath(); ctx.moveTo(kx - R * 0.3, ky - R * 0.38); ctx.lineTo(kx - R * 0.3, ky - R * 0.2); ctx.stroke();
}

// ------------------------------------------------------------------ district buildings
export function districtArt(ctx: Ctx, type: string, cx: number, cy: number, R: number, color: string) {
  const t = type.toLowerCase();
  const x = cx, y = cy + R * 0.3;
  // footprint tinted with the district colour
  ctx.fillStyle = color + '40';
  ctx.beginPath(); ctx.ellipse(cx, cy + R * 0.22, R * 0.62, R * 0.34, 0, 0, TAU); ctx.fill();
  if (t.includes('campus')) {
    isoBox(ctx, x, y, R * 0.3, R * 0.2, '#ece4d2', '#d2c6aa', '#b0a284', R * 0.05);
    ctx.fillStyle = '#5b86b8'; ctx.beginPath(); ctx.arc(x, y - R * 0.36, R * 0.14, Math.PI, 0); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(x - R * 0.04, y - R * 0.38, R * 0.06, Math.PI, 0); ctx.fill();
    isoBox(ctx, x - R * 0.38, y + R * 0.04, R * 0.12, R * 0.12, '#ece4d2', '#d2c6aa', '#b0a284', 0, '#7a3a2a');
  } else if (t.includes('theat')) {
    // amphitheatre tiers
    for (let k = 0; k < 3; k++) { ctx.fillStyle = k % 2 ? '#d7c6a2' : '#c4b089'; ctx.beginPath(); ctx.ellipse(x, y, R * (0.45 - k * 0.1), R * (0.24 - k * 0.05), 0, Math.PI, TAU); ctx.fill(); }
    ctx.fillStyle = '#8a5aa8'; ctx.fillRect(x - R * 0.12, y - R * 0.04, R * 0.24, R * 0.06);
    isoBox(ctx, x + R * 0.35, y + R * 0.1, R * 0.1, R * 0.18, '#efe6d2', '#d6c8a8', '#b8a684', 0, '#8a5aa8');
  } else if (t.includes('industr')) {
    factory(ctx, x - R * 0.1, y + R * 0.05, R * 1.2, true);
    factory(ctx, x + R * 0.32, y + R * 0.12, R * 0.8, false);
  } else if (t.includes('commerc')) {
    isoBox(ctx, x, y, R * 0.22, R * 0.3, '#f2e6c4', '#d8c08a', '#b89c62', R * 0.05);
    ctx.fillStyle = '#c9a64a'; ctx.beginPath(); ctx.moveTo(x - R * 0.22, y - R * 0.41); ctx.lineTo(x, y - R * 0.56); ctx.lineTo(x + R * 0.22, y - R * 0.41); ctx.closePath(); ctx.fill();
    for (let k = 0; k < 3; k++) { const sx = x - R * 0.45 + k * R * 0.14, sy = y + R * 0.12 + k * R * 0.02; ctx.fillStyle = ['#c0392b', '#e0a020', '#2e8a5a'][k]; ctx.beginPath(); ctx.moveTo(sx - R * 0.07, sy); ctx.lineTo(sx, sy - R * 0.1); ctx.lineTo(sx + R * 0.07, sy); ctx.closePath(); ctx.fill(); }
  } else if (t.includes('holy')) {
    // temple with shikhara spire
    isoBox(ctx, x, y, R * 0.24, R * 0.12, '#f0e2c4', '#dcc39a', '#bfa274');
    ctx.fillStyle = '#e8c06a';
    ctx.beginPath(); ctx.moveTo(x - R * 0.13, y - R * 0.2); ctx.quadraticCurveTo(x - R * 0.12, y - R * 0.5, x, y - R * 0.62); ctx.quadraticCurveTo(x + R * 0.12, y - R * 0.5, x + R * 0.13, y - R * 0.2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(120,70,20,0.35)'; ctx.beginPath(); ctx.moveTo(x, y - R * 0.62); ctx.quadraticCurveTo(x + R * 0.12, y - R * 0.5, x + R * 0.13, y - R * 0.2); ctx.lineTo(x, y - R * 0.2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e07a20'; ctx.beginPath(); ctx.moveTo(x, y - R * 0.62); ctx.lineTo(x + R * 0.1, y - R * 0.66); ctx.lineTo(x, y - R * 0.7); ctx.closePath(); ctx.fill();
  } else if (t.includes('encamp')) {
    ctx.strokeStyle = '#8a7a5a'; ctx.lineWidth = Math.max(1.5, R * 0.06);
    ctx.beginPath(); ctx.ellipse(x, y - R * 0.05, R * 0.42, R * 0.22, 0, 0, TAU); ctx.stroke();
    for (let k = 0; k < 3; k++) { const sx = x - R * 0.18 + k * R * 0.18, sy = y - R * 0.02 + (k % 2) * R * 0.06; ctx.fillStyle = '#c8b98a'; ctx.beginPath(); ctx.moveTo(sx - R * 0.08, sy); ctx.lineTo(sx, sy - R * 0.14); ctx.lineTo(sx + R * 0.08, sy); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = '#b8352a'; ctx.fillRect(x + R * 0.3, y - R * 0.45, R * 0.12, R * 0.07);
    ctx.fillStyle = '#5a4a3a'; ctx.fillRect(x + R * 0.29, y - R * 0.45, Math.max(1, R * 0.02), R * 0.35);
  } else if (t.includes('harbo')) {
    port(ctx, cx, cy, R, true);
  } else if (t.includes('aero')) {
    airport(ctx, cx, cy, R, true);
  } else if (t.includes('entertain')) {
    ctx.fillStyle = '#d8d0c0'; ctx.beginPath(); ctx.ellipse(x, y - R * 0.05, R * 0.42, R * 0.24, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#a9a090'; ctx.fillRect(x - R * 0.42, y - R * 0.05, R * 0.84, R * 0.1);
    ctx.fillStyle = '#4f9a3c'; ctx.beginPath(); ctx.ellipse(x, y - R * 0.07, R * 0.28, R * 0.14, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.ellipse(x, y - R * 0.07, R * 0.12, R * 0.06, 0, 0, TAU); ctx.stroke();
  } else if (t.includes('space')) {
    ctx.fillStyle = '#8a8a8a'; ctx.fillRect(x - R * 0.3, y - R * 0.02, R * 0.6, R * 0.08);
    ctx.fillStyle = '#f2f2f2'; ctx.beginPath(); ctx.moveTo(x - R * 0.06, y); ctx.lineTo(x - R * 0.06, y - R * 0.5); ctx.lineTo(x, y - R * 0.66); ctx.lineTo(x + R * 0.06, y - R * 0.5); ctx.lineTo(x + R * 0.06, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e06a20'; ctx.fillRect(x - R * 0.06, y - R * 0.18, R * 0.12, R * 0.05);
    ctx.strokeStyle = '#c03a2a'; ctx.lineWidth = Math.max(1, R * 0.025); ctx.beginPath(); ctx.moveTo(x + R * 0.16, y); ctx.lineTo(x + R * 0.16, y - R * 0.55); ctx.stroke();
  } else if (t.includes('dam')) {
    dam(ctx, cx, cy, R);
  } else {
    isoBox(ctx, x, y, R * 0.2, R * 0.2, '#ece4d2', '#d2c6aa', '#b0a284');
  }
}
