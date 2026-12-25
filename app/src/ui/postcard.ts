// Pictures of the land made off screen, so that nothing of the interface and no other place's name is in them.
// landPicture() paints any part of the map; placePicture() turns it into the card somebody sends of their city.
import type { App } from './app';
import { CORNERS, S } from '../map/geom';
import { outline } from './homecoming';
import type { Opening } from './opening';
import { whereOf, type Spot } from './spot';

export const CARD_W = 1080, CARD_H = 1350;
/** the address printed on the picture and used in links */
export const SITE = 'maps.mmahad.com';

export interface LandPicture {
  w: number; h: number;
  /** the map point (km, y north) that stands at (ax, ay) of the picture */
  x: number; y: number; ax: number; ay: number;
  /** px per km */
  s: number;
  /** squares lit and outlined in gold; the rest of the land steps back */
  lit?: ArrayLike<number>;
  /** 0…1: how far the rest steps back */
  shade?: number;
  /** width of the gold line, when the scale alone would make it too fine or too heavy */
  line?: number;
}

/** the painted land alone, without names, cards, markers or borders */
export function landPicture(app: App, o: LandPicture): HTMLCanvasElement {
  const { w, h, s } = o, m = app.map;
  const T = Math.max(w, h);
  const land = document.createElement('canvas');
  land.width = land.height = T;
  const ox = o.x * s - o.ax, oy = -o.y * s - o.ay;
  // by day, and without borders of any kind: this is a picture of the land, not of whose it is today
  const painter = Object.assign(Object.create(m.painter), { disputes() { /* none */ }, borders() { /* none */ }, sky: null }) as typeof m.painter;
  painter.paint(land.getContext('2d')!, s, ox, oy, T, { ...m.style, lens: null, worldview: 'defacto', grid: false, admin: false, lineLayers: m.style.lineLayers.filter((k) => !/loc|control/i.test(k)) });
  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  const c = out.getContext('2d')!;
  c.fillStyle = '#0a1c29';
  c.fillRect(0, 0, w, h);
  c.drawImage(land, 0, 0);
  land.width = land.height = 0;
  const lit = o.lit ? Array.from(o.lit) : [];
  if (!lit.length) return out;
  const X = (x: number) => x * s - ox, Y = (y: number) => -y * s - oy;
  const R = S * s + 0.6;
  c.beginPath();
  c.rect(0, 0, w, h);
  for (const i of lit) {
    const cx = X(app.d.x[i]), cy = Y(app.d.y[i]);
    CORNERS.forEach((p, k) => { if (k) c.lineTo(cx + p[0] * R, cy + p[1] * R); else c.moveTo(cx + p[0] * R, cy + p[1] * R); });
    c.closePath();
  }
  c.fillStyle = `rgba(4, 13, 21, ${o.shade ?? 0.62})`;
  c.fill('evenodd');
  c.beginPath();
  for (const p of outline(app, lit)) for (let k = 0; k < p.length; k += 2) { const x = X(p[k]), y = Y(p[k + 1]); if (k) c.lineTo(x, y); else c.moveTo(x, y); }
  c.lineJoin = c.lineCap = 'round';
  c.shadowColor = 'rgba(255, 206, 100, 0.95)'; c.shadowBlur = Math.max(10, S * s * 0.32);
  c.strokeStyle = '#ffe08c'; c.lineWidth = o.line ?? Math.max(3, Math.min(9, S * s * 0.085));
  c.stroke();
  c.shadowBlur = 0;
  return out;
}

/** words that fit a width, broken over at most `max` lines */
function wrap(c: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const out: string[] = [''];
  for (const w of text.split(' ')) {
    const t = out[out.length - 1] ? `${out[out.length - 1]} ${w}` : w;
    if (c.measureText(t).width <= width || !out[out.length - 1] || out.length === max) out[out.length - 1] = t; else out.push(w);
  }
  return out;
}

/** the two lines under the name: the ruler line where there is one, else the proud or the warm one */
export function pictureLines(o: Opening): string[] {
  // a realm of its own is said before a height or a year
  const counted = /^At least \d/.test(o.past) || (!!o.past && /above the sea\.$|^Founded in /.test(o.proud ?? ''));
  const all = counted ? [o.past, o.proud, o.warm] : [o.proud, o.past, o.warm];
  return all.filter((x): x is string => !!x).slice(0, 2);
}

export async function placePicture(app: App, sp: Spot, o: Opening): Promise<Blob | null> {
  try { await Promise.all(['700 100px Cinzel', '600 40px "Cormorant Garamond"', '600 26px Inter'].map((f) => document.fonts.load(f))); } catch { /* the fallback faces */ }
  const d = app.d;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const i of sp.hexes.length ? sp.hexes : [sp.hex]) { x0 = Math.min(x0, d.x[i]); x1 = Math.max(x1, d.x[i]); y0 = Math.min(y0, d.y[i]); y1 = Math.max(y1, d.y[i]); }
  const pad = S * 1.3;
  const s = Math.min(7.5, (CARD_W - 150) / (x1 - x0 + pad * 2), 650 / (y1 - y0 + pad * 2));
  const out = landPicture(app, { w: CARD_W, h: CARD_H, x: (x0 + x1) / 2, y: (y0 + y1) / 2, ax: CARD_W / 2, ay: 425, s, lit: sp.hexes });
  const c = out.getContext('2d')!;
  // the words stand on their own dark ground, whatever land is behind
  let g = c.createLinearGradient(0, 660, 0, 960);
  g.addColorStop(0, 'rgba(5, 15, 24, 0)'); g.addColorStop(1, 'rgba(5, 15, 24, 0.96)');
  c.fillStyle = g; c.fillRect(0, 660, CARD_W, CARD_H - 660);
  g = c.createLinearGradient(0, 0, 0, 110);
  g.addColorStop(0, 'rgba(5, 15, 24, 0.6)'); g.addColorStop(1, 'rgba(5, 15, 24, 0)');
  c.fillStyle = g; c.fillRect(0, 0, CARD_W, 110);
  const L = 72, width = CARD_W - L * 2;
  c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  // laid out from the bottom up: address, lines, rule, name, where it is
  c.font = '600 27px Inter, sans-serif'; c.fillStyle = '#e3bd5f';
  let y = CARD_H - 66;
  c.fillText(`Find yours · ${SITE}`, L, y);
  c.font = '500 20px Inter, sans-serif'; c.textAlign = 'right'; c.fillStyle = 'rgba(243, 232, 205, 0.8)';
  c.fillText('© OpenStreetMap contributors', CARD_W - L, y);
  c.textAlign = 'left';
  y -= 74;
  const [first, second] = pictureLines(o);
  if (second) {
    c.font = '500 38px "Cormorant Garamond", Georgia, serif'; c.fillStyle = 'rgba(243, 232, 205, 0.8)';
    const ls = wrap(c, second, width, 2);
    for (const t of ls.reverse()) { c.fillText(t, L, y); y -= 44; }
    y -= 12;
  }
  if (first) {
    c.font = '600 50px "Cormorant Garamond", Georgia, serif'; c.fillStyle = '#f8efda';
    const ls = wrap(c, first, width, 2);
    for (const t of ls.reverse()) { c.fillText(t, L, y); y -= 56; }
  }
  y -= 14;
  c.fillStyle = '#d9b04f'; c.fillRect(L, y, 92, 3);
  y -= 44;
  let px = 112;
  do { c.font = `700 ${px}px Cinzel, Georgia, serif`; px -= 2; } while (c.measureText(sp.name).width > width && px > 44);
  c.fillStyle = '#f3d58a';
  c.fillText(sp.name, L, y);
  y -= px * 0.86 + 20;
  c.font = '600 26px Inter, sans-serif'; c.fillStyle = 'rgba(243, 232, 205, 0.85)';
  c.fillText(whereOf(d, sp), L + 3, y);
  return new Promise((r) => out.toBlob((b) => { out.width = out.height = 0; r(b); }, 'image/jpeg', 0.86));
}
