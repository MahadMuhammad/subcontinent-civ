// Towns without a page of their own: published birthplaces that are not among the mapped cities, and a place
// whose name we do not have but whose spot the visitor showed us on the map.
import type { App } from './app';
import { esc } from '../format';
import type { City } from '../types';
import type { Ground } from './ground';
import { openingHTML, openingOf } from './opening';
import { townSpot, type Spot, type Town } from './spot';

const km = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

function nearest(app: App, t: Town): { c: City; km: number } | null {
  let best: City | null = null, at = Infinity;
  for (const c of app.d.cities) { const k = km(c, t); if (k < at) { at = k; best = c; } }
  return best ? { c: best, km: at } : null;
}

export function townView(app: App, s: Spot, g: Ground | null, ready: boolean): string {
  const near = nearest(app, s.town!);
  const k = near ? Math.round(near.km / 5) * 5 : 0;
  return `${openingHTML(app, s, openingOf(app, s, g), ready)}
    <div class="sec town-more">${near ? `<p>${k < 8 ? 'Right beside' : `About ${k} km from`} <span class="link" data-go="city:${near.c.id}">${esc(near.c.name)}</span>.</p>` : ''}
    <p><span class="link" data-go="hex:${esc(app.d.ids[s.hex])}">See everything about this ground</span></p></div>`;
}

// ------------------------------------------------------------------ links
const NAME = /^[\p{L}\p{M}][\p{L}\p{M} .'’()\-]{1,33}$/u;
export const goodName = (n: string) => NAME.test(n.trim());

/** ?place=Phagwara@-402,1268 */
export const townKey = (t: Town) => `${t.name}@${Math.round(t.x)},${Math.round(t.y)}`;

export function parseTown(app: App, q: string | null): Spot | null {
  const m = /^(.+)@(-?\d{1,5}),(-?\d{1,5})$/.exec(String(q ?? '').trim());
  return m && goodName(m[1]) ? spotAt(app, m[1].trim(), +m[2], +m[3]) : null;
}

/** a named place at a point of the map; null off the land of the seven countries */
export function spotAt(app: App, name: string, x: number, y: number): Spot | null {
  const d = app.d, i = d.pick(x, y);
  if (i < 0 || d.water[i]) return null;
  const cc = String(d.cols.admin?.[i] ?? '');
  if (!d.meta.countries[cc] || !['IND', 'PAK', 'BGD', 'NPL', 'BTN', 'LKA', 'MDV'].includes(cc)) return null;
  return townSpot(d, { name, x, y, country: cc, admin1: d.district[i] >= 0 ? String(d.districtValue('admin1', d.district[i]) ?? '') : '' });
}
