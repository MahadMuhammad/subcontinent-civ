// The picture behind "Download image": what is on screen, with a name, the address of the site and the credit of the
// map on it, in the same hand as the picture of a city (postcard.ts).
import type { App } from './app';
import { state } from '../state';
import { SITE } from './postcard';
import { fmtYear } from './v2data';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** what the picture shows: a place, and the year, the month or the colours that are on */
export function viewTitle(app: App): { title: string; line: string } {
  const place = (app.panel === 'city' || app.panel === 'town') && app.spot ? app.spot.name : state.country ? app.d.countryName(state.country) : 'The subcontinent';
  if (app.eras.active && app.eras.year != null) return { title: `${place} in ${fmtYear(app.eras.year)}`, line: 'Who ruled where. Borders are approximate.' };
  if (app.monsoon.active) return { title: place, line: app.monsoon.mode === 'onset' ? 'When the rains arrive' : `The rain of ${MONTHS[app.monsoon.month - 1]}` };
  if (app.been.on) return { title: 'Places I’ve been', line: '' };
  const v = app.view();
  return { title: place, line: v ? v.lens.name : '' };
}

export async function viewPicture(app: App): Promise<HTMLCanvasElement> {
  try { await Promise.all(['700 40px Cinzel', '600 24px "Cormorant Garamond"', '600 14px Inter'].map((f) => document.fonts.load(f))); } catch { /* the fallback faces */ }
  const m = app.map, src = m.canvas, out = document.createElement('canvas');
  const W = out.width = src.width, H = out.height = src.height;
  const c = out.getContext('2d')!;
  c.drawImage(src, 0, 0);
  const k = m.dpr * Math.max(0.72, Math.min(1.5, Math.min(m.W, m.H) / 820)), pad = 34 * k;
  const { title, line } = viewTitle(app);
  // the words stand on their own dark ground, whatever land is behind
  const top = H - (line ? 236 : 200) * k, g = c.createLinearGradient(0, top, 0, H);
  g.addColorStop(0, 'rgba(5, 15, 24, 0)'); g.addColorStop(0.5, 'rgba(5, 15, 24, 0.78)'); g.addColorStop(1, 'rgba(5, 15, 24, 0.95)');
  c.fillStyle = g; c.fillRect(0, top, W, H - top);
  c.textBaseline = 'alphabetic';
  const site = `Find yours · ${SITE}`, credit = '© OpenStreetMap contributors';
  const small = `500 ${12 * k}px Inter, sans-serif`, bold = `600 ${15 * k}px Inter, sans-serif`;
  let y = H - 28 * k;
  c.font = small;
  const cw = c.measureText(credit).width;
  c.font = bold;
  const tight = c.measureText(site).width + cw + 24 * k > W - pad * 2;
  c.font = small; c.fillStyle = 'rgba(243, 232, 205, 0.85)';
  c.textAlign = tight ? 'left' : 'right';
  c.fillText(credit, tight ? pad : W - pad, y);
  if (tight) y -= 21 * k;
  c.textAlign = 'left';
  c.font = bold; c.fillStyle = '#e3bd5f';
  c.fillText(site, pad, y);
  y -= 36 * k;
  if (line) { c.font = `600 ${22 * k}px "Cormorant Garamond", Georgia, serif`; c.fillStyle = '#f8efda'; c.fillText(line, pad, y); y -= 34 * k; }
  let px = 38 * k;
  do { c.font = `700 ${px}px Cinzel, Georgia, serif`; px -= k; } while (c.measureText(title).width > W - pad * 2 && px > 14 * k);
  c.fillStyle = '#f3d58a';
  c.fillText(title, pad, y);
  return out;
}
