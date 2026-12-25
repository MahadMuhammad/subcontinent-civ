// v2 data (CONTRACT.md "v2 additions"): eras.json, encyclopedia.json, cityinfo.json.
// Lazy-loaded on first use so first paint is unchanged; every loader tolerates a missing or
// malformed file and resolves to an empty structure.
import type { Data } from '../data';
import { relabel } from '../relabel';
import { founding } from './lines';
import { FIXTURES, params } from '../data';
import type { City, Ref } from '../types';

/** load v2 files from dev-fixtures/ with ?fixtures=1 (all fixtures) or ?fx2=1 (v2 fixtures over real base data) */
export const V2_FIXTURES = FIXTURES || params.get('fx2') === '1';

export interface Ruler { name: string; reign?: string | null; note?: string | null; qid?: string | null }
export interface Polity {
  id: number | string; key?: string; name: string; start?: number | null; end?: number | null; type?: string | null; color?: string | null;
  capital?: string | null; x?: number | null; y?: number | null; summary?: string | null; rulers?: Ruler[] | string | null; impact?: string | null;
  wikidata?: string | null; sources?: string[] | null; [k: string]: unknown;
}
export interface TimelineEvent {
  year: number; end_year?: number | null; title: string; text?: string | null; lon?: number | null; lat?: number | null; x?: number | null; y?: number | null;
  kind?: string | null; sources?: string[] | null; ref?: Ref | null; url?: string | null;
}
export interface ErasData {
  years: number[]; polities: Polity[]; grid: Record<string, string>;
  labels?: Record<string, { id: number; x: number; y: number; n: number }[]>; timeline?: TimelineEvent[];
}
export interface PediaItem { name: string; sub?: string | null; text?: string | null; ref?: Ref | null; url?: string | null; year?: number | null; [k: string]: unknown }
export interface PediaSection { title?: string; body?: string | null; items?: PediaItem[]; sources?: string[] | null; html?: string }
export interface PediaTopic { key: string; title: string; icon?: string; group?: string; intro?: string | null; sections: PediaSection[] }
export interface CityInfo {
  name?: string; summary?: string | null; wiki_url?: string | null; founded_year?: number | null; founded_text?: string | null; founded_source?: string | null; age?: number | null;
  nicknames?: string[] | null; known_for?: string[] | null; landmarks?: ({ name: string; qid?: string | null; sitelinks?: number | null } | string)[] | null;
  history?: string | null; history_long?: string | null; culture_text?: string | null; languages?: string[] | null; famous_food?: (string | { name: string })[] | null;
  notable_people_extra?: unknown[] | null; [k: string]: unknown;
}

const url = (name: string) => (V2_FIXTURES ? `dev-fixtures/${name}` : `data/${name}`);

/** optional files whose last load failed for a transient reason (offline, network error, 5xx, timeout): their
 * loaders are not memoized, so the next use fetches again (a 404 or unparseable file is a permanent miss and is cached) */
const failedAt = new Map<string, number>();
const transient = (status: number) => status >= 500 || status === 408 || status === 429;

/** which of these optional files failed transiently on their last load */
export function v2Failed(...names: string[]): string[] {
  return names.filter((n) => failedAt.has(n));
}

async function fetchOptional<T>(name: string, quiet: boolean): Promise<T | null> {
  failedAt.delete(name);
  try {
    const r = await fetch(url(name));
    if (!r.ok) {
      if (transient(r.status)) failedAt.set(name, Date.now());
      if (!quiet || transient(r.status)) console.warn(`[v2] ${name} missing (${r.status})`);
      return null;
    }
    return JSON.parse(relabel(name, await r.text())) as T;
  } catch (e) {
    if (!(e instanceof SyntaxError)) failedAt.set(name, Date.now());
    console.warn(`[v2] ${name} failed`, e);
    return null;
  }
}

async function getJSON<T>(name: string, fallback: T): Promise<T> {
  return (await fetchOptional<T>(name, false)) ?? fallback;
}

/** memoize a loader by file name; a transient failure is dropped from the memo so the next call retries */
const memo = new Map<string, Promise<unknown>>();
function once<T>(name: string, f: () => Promise<T>): Promise<T> {
  let p = memo.get(name) as Promise<T> | undefined;
  if (!p) {
    const q = (p = f());
    memo.set(name, q);
    const drop = () => { if (memo.get(name) === q) memo.delete(name); };
    q.then(() => { if (failedAt.has(name)) drop(); }, drop);
  }
  return p;
}

export let erasCache: ErasData | null = null;
export let pediaCache: PediaTopic[] | null = null;
export let cityInfoCache: Record<string, CityInfo> | null = null;

export function loadEras(): Promise<ErasData> {
  return once('eras.json', async () => {
    const e = await getJSON<Partial<ErasData>>('eras.json', {});
    const out: ErasData = {
      years: Array.isArray(e.years) ? e.years.filter((y) => typeof y === 'number').sort((a, b) => a - b) : [],
      polities: Array.isArray(e.polities) ? e.polities : [],
      grid: e.grid && typeof e.grid === 'object' ? e.grid : {},
      labels: e.labels || {},
      timeline: Array.isArray(e.timeline) ? e.timeline.filter((t) => t && typeof t.year === 'number') : [],
    };
    for (const p of out.polities) {
      if (typeof p.rulers === 'string') { try { p.rulers = JSON.parse(p.rulers); } catch { p.rulers = []; } }
      if (!Array.isArray(p.rulers)) p.rulers = [];
    }
    erasCache = out;
    return out;
  });
}

export function loadPedia(): Promise<PediaTopic[]> {
  return once('encyclopedia.json', async () => {
    const e = await getJSON<{ topics?: PediaTopic[] } | PediaTopic[]>('encyclopedia.json', { topics: [] });
    const t = (Array.isArray(e) ? e : e.topics || []).filter((x) => x && x.key);
    for (const x of t) { x.title = x.title || x.key; x.sections = Array.isArray(x.sections) ? x.sections : []; }
    pediaCache = t;
    return t;
  });
}

export function loadCityInfo(): Promise<Record<string, CityInfo>> {
  return once('cityinfo.json', async () => {
    const e = await getJSON<Record<string, CityInfo>>('cityinfo.json', {});
    const out = e && typeof e === 'object' && !Array.isArray(e) ? e : {};
    // after a transient failure leave the cache empty, so cityInfoFor() reports "not loaded" and the next City View retries
    if (!failedAt.has('cityinfo.json')) { cityInfoCache = out; byName = null; }
    return out;
  });
}

/** cityinfo entry for a city: undefined = not loaded yet, null = none */
let byName: Map<string, CityInfo> | null = null;
export function cityInfoFor(c: City): CityInfo | null | undefined {
  if (!cityInfoCache) {
    // just failed (offline): "none" for now, so a waiting City View shows no chronicle instead of a shimmer forever;
    // after a few seconds "not loaded" again, so the next City View retries
    const t = failedAt.get('cityinfo.json');
    return t != null && Date.now() - t < 3000 ? null : undefined;
  }
  const ci = cityInfoCache[String(c.id)] || (c.key != null ? cityInfoCache[String(c.key)] : undefined);
  if (ci && (!ci.name || ci.name === c.name)) return ci;
  if (!V2_FIXTURES) return null;
  // entry keyed against another city list (e.g. dev fixtures): fall back to an exact name match
  if (!byName) { byName = new Map(); for (const v of Object.values(cityInfoCache)) if (v && v.name) byName.set(v.name, v); }
  return byName.get(c.name) ?? null;
}

// ------------------------------------------------------------------ years
export function fmtYear(y: number | null | undefined, opts: { era?: boolean } = {}): string {
  if (y == null || !Number.isFinite(y)) return '';
  if (y < 0) return `${Math.abs(y).toLocaleString('en-US').replace(',', '')} BCE`;
  if (y === 0) return '1 CE';
  return y < 1000 || opts.era ? `${y} CE` : String(y);
}

export function fmtRange(a: number | null | undefined, b: number | null | undefined): string {
  if (a == null && b == null) return '';
  if (b == null) return `${fmtYear(a)} – present`;
  if (a == null) return `– ${fmtYear(b)}`;
  if (a < 0 && b < 0) return `${-a}–${-b} BCE`;
  if (a < 0) return `${-a} BCE – ${b} CE`;
  if (a < 1000 && b < 1000) return `${a}–${b} CE`;
  return `${a}–${b}`;
}

export const REF_YEAR = 2025;
/** "≈ 980 years old", only where the date is a founding or the oldest remains (founding() in lines.ts) */
export function ageText(info: CityInfo): string {
  if (!founding(info)?.aged) return '';
  let age = typeof info.age === 'number' ? info.age : typeof info.founded_year === 'number' ? REF_YEAR - info.founded_year : null;
  if (age == null || !Number.isFinite(age) || age <= 0) return '';
  const r = age < 200 ? Math.round(age) : age < 1000 ? Math.round(age / 10) * 10 : Math.round(age / 100) * 100;
  return `${age < 200 ? '' : '≈ '}${r.toLocaleString('en-US')} years old`;
}

/** first year mentioned in a string ("c. 322 BCE", "1526", "7000–2500 BCE", "5th c.", "3rd century BCE") */
const ERA = String.raw`(BCE|BC|B\.C\.|CE|AD|A\.D\.)(?![a-z])`;
const NUM = String.raw`(\d{1,5})(?!\d|st|nd|rd|th)`;
const YEAR_RE = new RegExp(String.raw`(?:^|\D)${NUM}\s*(?:${ERA})?(?:\s*(?:–|—|-|\bto\b)\s*${NUM}\s*(?:${ERA})?)?`, 'i');
const CENT_RE = new RegExp(String.raw`(\d{1,2})(?:st|nd|rd|th)(?:\s*(?:–|—|-)\s*\d{1,2}(?:st|nd|rd|th))?\s*(?:centur(?:y|ies)|c\.|c\b)\s*(?:${ERA})?`, 'i');
export function parseYear(s: string | null | undefined): number | null {
  if (!s) return null;
  const bce = (e: string | undefined) => !!e && /^B/i.test(e);
  const y = YEAR_RE.exec(s), c = CENT_RE.exec(s);
  // a range takes its era from either end: "7000–2500 BCE" is 7000 BCE
  if (y && (!c || y.index < c.index)) { const v = +y[1]; return bce(y[2] || y[4]) ? -v : v; }
  if (c) { const v = (+c[1] - 1) * 100 + 50; return bce(c[2]) ? -v : v; }
  return null;
}

// ------------------------------------------------------------------ projection (meta.hex.proj, Albers equal-area)
let projFn: ((lon: number, lat: number) => [number, number]) | null = null;
export function lonLatToXY(d: Data, lon: number, lat: number): [number, number] {
  if (!projFn) {
    const p = String(d.meta.hex?.proj || '');
    const g = (k: string, def: number) => { const m = new RegExp(`\\+${k}=(-?[\\d.]+)`).exec(p); return m ? +m[1] : def; };
    const R = Math.PI / 180;
    const a = 6378137, f = 1 / 298.257223563, e2 = 2 * f - f * f, e = Math.sqrt(e2);
    const q = (ph: number) => { const s = Math.sin(ph); return (1 - e2) * (s / (1 - e2 * s * s) - (1 / (2 * e)) * Math.log((1 - e * s) / (1 + e * s))); };
    const m = (ph: number) => Math.cos(ph) / Math.sqrt(1 - e2 * Math.sin(ph) ** 2);
    const p1 = g('lat_1', 8) * R, p2 = g('lat_2', 32) * R, p0 = g('lat_0', 20) * R, l0 = g('lon_0', 80) * R;
    const m1 = m(p1), m2 = m(p2), q1 = q(p1), q2 = q(p2), q0 = q(p0);
    const n = (m1 * m1 - m2 * m2) / (q2 - q1);
    const C = m1 * m1 + n * q1;
    const rho0 = (a * Math.sqrt(C - n * q0)) / n;
    projFn = (lo, la) => {
      const rho = (a * Math.sqrt(C - n * q(la * R))) / n;
      const th = n * (lo * R - l0);
      return [(rho * Math.sin(th)) / 1000, (rho0 - rho * Math.cos(th)) / 1000];
    };
  }
  return projFn(lon, lat);
}

export function slug(s: string): string {
  return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
}

export function normName(s: string): string {
  return String(s || '').replace(/^.*?—\s*/, '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

// ------------------------------------------------------------------ wow features: monsoon.json, facts.json, tour.json
export interface MonsoonData { months: string[]; unit: string; source?: string; max: number; data: Record<string, string>; onset?: string }
export interface Fact { text: string; category?: string | null; ref?: Ref | null; sources?: string[] | null }
export interface TourStop {
  id?: string; title: string; text?: string | null; x?: number | null; y?: number | null; zoom?: number | null; lens?: string | null; era?: number | null;
  city?: string | number | null; pedia?: string | null; layers?: string[] | Record<string, boolean> | null; worldview?: string | null; dwell?: number | null;
}
export interface TourData { title?: string; stops: TourStop[] }

/** the file exists and parses (quiet: no warning for a missing optional file) */
function getOptional<T>(name: string): Promise<T | null> {
  return fetchOptional<T>(name, true);
}

export function loadMonsoon(): Promise<MonsoonData | null> {
  return once('monsoon.json', async () => {
    const m = await getOptional<MonsoonData>('monsoon.json');
    if (!m || !m.data || typeof m.data !== 'object' || !Object.keys(m.data).length) return null;
    m.months = Array.isArray(m.months) && m.months.length === 12 ? m.months : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    m.unit = m.unit || 'mm';
    return m;
  });
}

export function loadFacts(): Promise<Fact[]> {
  return once('facts.json', async () => {
    const f = await getOptional<Fact[] | { facts: Fact[] }>('facts.json');
    const a = Array.isArray(f) ? f : f && Array.isArray(f.facts) ? f.facts : [];
    return a.filter((x) => x && typeof x.text === 'string' && x.text.trim());
  });
}

export function loadTour(): Promise<TourData | null> {
  return once('tour.json', async () => {
    const t = await getOptional<TourData | TourStop[]>('tour.json');
    const stops = (Array.isArray(t) ? t : t?.stops || []).filter((s) => s && s.title);
    if (!stops.length) return null;
    return { title: (!Array.isArray(t) && t?.title) || 'A tour of the subcontinent', stops };
  });
}

/** base64 -> bytes */
export function b64bytes(s: string): Uint8Array {
  const bin = atob(s);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
}
