// The picture behind "Send my map": the whole land in the dark, the visited places alight, and one line.
import type { App } from './app';
import { light } from './been';
import { CARD_H, CARD_W, landPicture, SITE } from './postcard';
import type { Spot } from './spot';

export interface MapWords { big: string; small: string; line: string }

const LAND_H = 985; // the land stands above the words

export async function mapPicture(app: App, all: Spot[], w: MapWords): Promise<Blob | null> {
  try { await Promise.all(['700 100px Cinzel', '600 40px "Cormorant Garamond"', '600 26px Inter'].map((f) => document.fonts.load(f))); } catch { /* the fallback faces */ }
  const [x0, x1, y0, y1] = app.scopeBox();
  const s = Math.min((CARD_W - 70) / (x1 - x0), (LAND_H - 60) / (y1 - y0));
  const lit = new Set<number>();
  for (const p of all) for (const i of p.hexes) lit.add(i);
  const x = (x0 + x1) / 2, y = (y0 + y1) / 2, ax = CARD_W / 2, ay = 40 + (LAND_H - 60) / 2;
  const out = landPicture(app, { w: CARD_W, h: CARD_H, x, y, ax, ay, s, lit: [...lit], shade: 0.66, line: 2 });
  const c = out.getContext('2d')!;
  const X = (p: Spot) => ax + (p.x - x) * s, Y = (p: Spot) => ay - (p.y - y) * s;
  c.globalCompositeOperation = 'lighter';
  const R = all.length > 120 ? 15 : all.length > 30 ? 26 : 34;
  for (const p of all) c.drawImage(light(), X(p) - R, Y(p) - R, R * 2, R * 2);
  c.globalCompositeOperation = 'source-over';
  // a handful of places are named; more than that speak as lights
  if (all.length > 1 && all.length <= 12) {
    c.font = '700 25px Cinzel, Georgia, serif'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    const boxes: number[][] = all.map((p) => [X(p) - 12, Y(p) - 12, X(p) + 12, Y(p) + 12]);
    for (const p of all) {
      const tw = c.measureText(p.name).width, px = X(p), py = Y(p);
      const at = [[px + 20, py], [px - 20 - tw, py], [px - tw / 2, py - 30], [px - tw / 2, py + 30]]
        .find(([a, b]) => a > 14 && a + tw < CARD_W - 14 && b > 20 && !boxes.some((q) => a - 6 < q[2] && a + tw + 6 > q[0] && b - 17 < q[3] && b + 17 > q[1]));
      if (!at) continue;
      boxes.push([at[0], at[1] - 15, at[0] + tw, at[1] + 15]);
      c.strokeStyle = 'rgba(4, 13, 21, 0.9)'; c.lineWidth = 7; c.strokeText(p.name, at[0], at[1]);
      c.fillStyle = '#f8e3ab'; c.fillText(p.name, at[0], at[1]);
    }
  }
  const L = 72, width = CARD_W - L * 2;
  c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  let b = CARD_H - 62;
  c.font = '600 27px Inter, sans-serif'; c.fillStyle = '#e3bd5f';
  c.fillText(`Light up yours · ${SITE}`, L, b);
  c.font = '500 20px Inter, sans-serif'; c.textAlign = 'right'; c.fillStyle = 'rgba(243, 232, 205, 0.8)';
  c.fillText('© OpenStreetMap contributors', CARD_W - L, b);
  c.textAlign = 'left';
  b -= 70;
  let px = 50;
  do { c.font = `600 ${px}px "Cormorant Garamond", Georgia, serif`; px -= 2; } while (c.measureText(w.line).width > width && px > 28);
  c.fillStyle = '#f8efda'; c.fillText(w.line, L, b);
  b -= 74;
  c.fillStyle = '#d9b04f'; c.fillRect(L, b + 18, 92, 3);
  b -= 18;
  px = 92;
  const small = w.small ? ` ${w.small}` : '';
  do { c.font = `700 ${px}px Cinzel, Georgia, serif`; px -= 2; } while (c.measureText(w.big + small).width > width && px > 40);
  c.fillStyle = '#f3d58a'; c.fillText(w.big + small, L, b);
  return new Promise((r) => out.toBlob((v) => { out.width = out.height = 0; r(v); }, 'image/jpeg', 0.88));
}
