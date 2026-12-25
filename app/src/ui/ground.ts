// Who has held a piece of ground: the one place where realms are counted and named for a city, a town or any
// spot on the map. Everything comes from eras.json, which draws approximate borders for a few dozen years, so
// the wording is always "at least".
import type { Data } from '../data';
import type { City } from '../types';
import { b64bytes, erasCache, loadEras, type ErasData, type Polity } from './v2data';

export interface Reign {
  /** the first drawn year this realm holds the ground in this run */
  year: number;
  /** drawn years in this run */
  drawn: number;
  polity: Polity;
  /** name for the screen: no scholarly brackets */
  name: string;
  color: string;
  /** counted in `held` (a loose group of states or an archaeological culture is shown, not counted) */
  counted: boolean;
}

export interface Ground {
  /** the square the answer was read from */
  hex: number;
  /** in order, up to 1900; the same realm twice in a row is one reign */
  reigns: Reign[];
  /** different realms up to 1900 */
  held: number;
  /** the present country's first drawn year here, when it has held the ground without a break since */
  sameSince: number | null;
}

/** eras.json names of today's countries */
const NOW: Record<string, string> = {
  'Republic of India': 'IND', Pakistan: 'PAK', Bangladesh: 'BGD', 'Kingdom of Nepal': 'NPL', 'Nepal (Federal Democratic Republic)': 'NPL',
  Bhutan: 'BTN', 'Sri Lanka (Ceylon)': 'LKA', 'Republic of Maldives': 'MDV',
};

const LAST = 1900;
/** two archaeological cultures that name pottery and graves rather than a realm */
const NOT_SHOWN = /^(Vedic culture|Gandhara grave)/;
const FOREIGN_RULE = new Set(['colony', 'company state']);

export function realmName(p: Polity): string {
  const n = String(p.name || '');
  if (/^Macedonian Empire/.test(n)) return 'Alexander’s empire';
  if (/^Rajput states/.test(n)) return 'Rajput kingdoms';
  if (/^Kashmir \(/.test(n)) return 'Kingdoms of Kashmir';
  if (/^Indus Valley/.test(n)) return 'Indus Valley Civilisation';
  return n.replace(/\s*\([^)]*\)/g, '').replace(/^Janapada of /, 'Ancient ').replace("'", '’');
}

const grids = new Map<number, Int16Array>();
function gridOf(e: ErasData, year: number): Int16Array | null {
  let g = grids.get(year);
  if (!g) {
    const s = e.grid[String(year)];
    if (!s) return null;
    try { const b = b64bytes(s); g = new Int16Array(b.buffer, b.byteOffset, b.byteLength >> 1); } catch { return null; }
    grids.set(year, g);
  }
  return g;
}

const cache = new Map<string, Ground>();

/** the history of one square. `country`: today's country there; when eras.json ends in another one (a border
 *  square), the nearest square within 45 km that agrees is read instead. */
function read(d: Data, e: ErasData, hex: number, country: string | null): Ground | null {
  const key = `${hex}|${country}`;
  const had = cache.get(key);
  if (had) return had;
  const last = gridOf(e, e.years[e.years.length - 1]);
  if (!last || hex < 0) return null;
  const agrees = (i: number) => { const p = e.polities[last[i]]; return !!p && NOW[String(p.name)] === country; };
  let at = hex;
  if (country && !agrees(hex)) {
    let best = 45 * 45;
    at = -1;
    for (let i = 0; i < d.n; i++) {
      const dd = (d.x[i] - d.x[hex]) ** 2 + (d.y[i] - d.y[hex]) ** 2;
      if (dd < best && agrees(i)) { best = dd; at = i; }
    }
  }
  const out: Ground = { hex: at < 0 ? hex : at, reigns: [], held: 0, sameSince: null };
  if (at >= 0) {
    const seen = new Set<number>();
    let prev = -1;
    for (const y of e.years) {
      const v = gridOf(e, y)?.[at] ?? -1;
      const p = v >= 0 ? e.polities[v] : null;
      if (p && country && NOW[String(p.name)] === country) out.sameSince ??= y; else out.sameSince = null;
      if (y > LAST) continue;
      if (p && v === prev) { const r = out.reigns[out.reigns.length - 1]; if (r?.polity === p) r.drawn++; }
      if (p && v !== prev && !NOT_SHOWN.test(p.name)) {
        const loose = p.type === 'various' || p.type === 'culture';
        // the loose Rajput area is drawn far too wide in the east
        if (!(loose && /^Rajput/.test(p.name) && d.x[at] > 300)) {
          out.reigns.push({ year: y, drawn: 1, polity: p, name: realmName(p), color: p.color || '#c9a64a', counted: !loose });
          if (!loose) seen.add(v);
        }
      }
      prev = v;
    }
    out.held = seen.size;
  }
  cache.set(key, out);
  return out;
}

const hexOf = (d: Data, c: City) => { const i = d.indexById(c.hex || ''); return i >= 0 ? i : d.pick(c.x, c.y); };

export async function cityGround(d: Data, c: City): Promise<Ground | null> {
  const e = await loadEras();
  return e.years.length ? read(d, e, hexOf(d, c), c.country) : null;
}

/** the same answer at once when eras.json is already here (null: not loaded, or nothing known) */
export function cityGroundNow(d: Data, c: City): Ground | null {
  return erasCache?.years.length ? read(d, erasCache, hexOf(d, c), c.country) : null;
}

/** any square; `country` is today's country there */
export async function hexGround(d: Data, hex: number, country: string | null): Promise<Ground | null> {
  const e = await loadEras();
  return e.years.length ? read(d, e, hex, country) : null;
}

/** the realm to name when only one can be: the longest here (years between the drawn maps it is on), never
 *  foreign rule */
export function longestReign(g: Ground): Reign | null {
  const span = new Map<Polity, { r: Reign; n: number }>();
  g.reigns.forEach((r, k) => {
    if (!r.counted || FOREIGN_RULE.has(String(r.polity.type))) return;
    const until = Math.min(g.reigns[k + 1]?.year ?? LAST, Number(r.polity.end ?? LAST));
    const s = span.get(r.polity) || { r, n: 0 };
    s.n += Math.max(0, until - Math.max(r.year, Number(r.polity.start ?? r.year)));
    span.set(r.polity, s);
  });
  return [...span.values()].sort((a, b) => b.n - a.n)[0]?.r ?? null;
}

/** the one wording for a count of realms */
export const heldLine = (n: number) => `At least ${n} realms have held this ground.`;

const ISLANDS = /^(Lakshadweep|Andaman)/;

/** the closing line about a place's past. Places with few recorded realms get a line of their own that is as
 *  true and as proud; it never apologises for a small number. */
export function pastLine(g: Ground | null, at: { country: string | null; admin1?: string | null }): string {
  if (!g) return '';
  if (g.held >= 5) return heldLine(g.held);
  if (at.country === 'MDV') return 'A sultanate of its own for more than 800 years.';
  if (g.sameSince != null && g.sameSince <= 1800) return `Part of the same country for more than ${Math.floor((2024 - g.sameSince) / 10) * 10} years.`;
  const ahom = g.reigns.find((r) => r.name === 'Ahom Kingdom');
  if (ahom) return 'Once part of the Ahom Kingdom, which lasted almost 600 years.';
  if (ISLANDS.test(at.admin1 || '')) return 'Few empires ever reached these islands.';
  return g.held <= 3 ? 'Few empires ever reached this ground.' : heldLine(g.held);
}

/** a realm that held both places in the same drawn year: the longest-shared one, never foreign rule */
export function sharedRealm(d: Data, a: City, b: City): string | null {
  const e = erasCache;
  const A = cityGroundNow(d, a), B = cityGroundNow(d, b);
  if (!e || !A || !B) return null;
  const n = new Map<number, number>();
  for (const y of e.years) {
    if (y > LAST) break;
    const g = gridOf(e, y), v = g ? g[A.hex] : -1;
    const p = v >= 0 ? e.polities[v] : null;
    if (!p || v !== g![B.hex] || FOREIGN_RULE.has(String(p.type)) || p.type === 'various' || NOT_SHOWN.test(p.name)) continue;
    n.set(v, (n.get(v) || 0) + 1);
  }
  const best = [...n].sort((x, y) => y[1] - x[1])[0];
  return best ? realmName(e.polities[best[0]]) : null;
}
