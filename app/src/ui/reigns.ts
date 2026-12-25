// How the past of a piece of ground is read from eras.json, counted and put into words. No imports besides
// types: scripts/pages/city-pages.mjs writes the same lines into the /c/<name> pages. The file draws approximate
// borders for a few dozen years, so the wording is always "at least".
import type { ErasData, Polity } from './v2data';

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

const THE = /(Empire|Sultanate|[Kk]ingdoms?|[Dd]ynasty|Caliphate|Khanate|Raj|Confederacy|Civilisation|Company|Satraps|Shahis|Huns|Scythians|Kara-Khanids|Kara-Khitans)$|^(Kingdom|Sultanate|Emirate|Habbari|Nawabs|Nayaks|Chalukyas|Chahamanas|Kalachuris|Kidarites|Hill principalities|Yuezhi|Sinhalese)/;
/** a realm's name inside a sentence: "the Mughal Empire", but "Kamarupa" and "Alexander’s empire" */
export const theRealm = (name: string) => (THE.test(name) ? `the ${name}` : name);

export const LAST = 1900;
/** two archaeological cultures that name pottery and graves rather than a realm */
export const NOT_SHOWN = /^(Vedic culture|Gandhara grave)/;
export const FOREIGN_RULE = new Set(['colony', 'company state']);

export function realmName(p: Polity): string {
  const n = String(p.name || '');
  if (/^Macedonian Empire/.test(n)) return 'Alexander’s empire';
  if (/^Rajput states/.test(n)) return 'Rajput kingdoms';
  if (/^Kashmir \(/.test(n)) return 'Kingdoms of Kashmir';
  if (/^Indus Valley/.test(n)) return 'Indus Valley Civilisation';
  return n.replace(/\s*\([^)]*\)/g, '').replace(/^Janapada of /, 'Ancient ').replace("'", '’');
}

const grids = new Map<number, Int16Array>();
export function gridOf(e: ErasData, year: number): Int16Array | null {
  let g = grids.get(year);
  if (!g) {
    const s = e.grid[String(year)];
    if (!s) return null;
    try { g = new Int16Array(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer); } catch { return null; }
    grids.set(year, g);
  }
  return g;
}

const cache = new Map<string, Ground>();

/** what is read of the map: positions of the squares, in km */
export interface Squares { n: number; x: ArrayLike<number>; y: ArrayLike<number> }

/** the history of one square. `country`: today's country there; when eras.json ends in another one (a border
 *  square), the nearest square within 45 km that agrees is read instead. */
export function readGround(d: Squares, e: ErasData, hex: number, country: string | null): Ground | null {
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
