import * as chroma from 'd3-scale-chromatic';
import { interpolateRgbBasis } from 'd3-interpolate';
import { parseColor, type RGB } from './color';
import type { Data } from './data';
import type { Lens, Scalar } from './types';

export interface LensScale {
  lens: Lens;
  table: 'hex' | 'district';
  /** colour for hex i, or null (no data) */
  colorOf(i: number): RGB | null;
  valueOf(i: number): Scalar;
  colorOfValue(v: Scalar): RGB | null;
  kind: 'cat' | 'cont';
  domain: number[];
  interp?: (t: number) => string;
  log: boolean;
  /** square-root ramp (rainfall): t = (√v − √lo) / (√hi − √lo) */
  sqrt?: boolean;
  /** value -> position 0..1 on the colour ramp (continuous lenses) */
  tOf?: (v: number) => number;
  categories?: { key: string; label: string; color: string; count: number }[];
}

/** named ramps that d3-scale-chromatic does not have. 'Terrain' (the Elevation lens) is a hypsometric
 *  tint: lowland greens -> upland tans and browns -> grey rock -> snow, on a square-root scale so the
 *  plains (most hexes lie under 1,000 m) are not all one colour. */
const NAMED_RAMPS: Record<string, { colors: string[]; scale?: 'sqrt' }> = {
  terrain: { colors: ['#4f7f45', '#8fae5a', '#d8cf8a', '#c9a466', '#9c7549', '#7d6656', '#b9aea6', '#f4f2ee'], scale: 'sqrt' },
  hypsometric: { colors: ['#4f7f45', '#8fae5a', '#d8cf8a', '#c9a466', '#9c7549', '#7d6656', '#b9aea6', '#f4f2ee'], scale: 'sqrt' },
};
/** Night lights: the colours of the lamps the map paints for this view, from unlit ground to a white-hot centre */
const LAMPLIGHT = ['#0a1322', '#1c1a22', '#4a2c18', '#a2591c', '#eb9a3a', '#ffd68c', '#fff6df'];
const namedRamp = (name: unknown) => (typeof name === 'string' ? NAMED_RAMPS[name.replace(/^(interpolate|scheme)/, '').toLowerCase()] : undefined);

function findInterp(name: string | undefined, kind: string): (t: number) => string {
  const def = kind === 'div' ? chroma.interpolateRdBu : chroma.interpolateYlGnBu;
  if (!name) return def;
  const own = namedRamp(name);
  if (own) return interpolateRgbBasis(own.colors);
  const n = name.replace(/^interpolate/, '').replace(/^scheme/, '');
  const cands = [n, n[0].toUpperCase() + n.slice(1), n[0].toUpperCase() + n.slice(1).toLowerCase()];
  const lib = chroma as unknown as Record<string, unknown>;
  for (const c of cands) {
    const f = lib['interpolate' + c];
    if (typeof f === 'function') return f as (t: number) => string;
  }
  // case-insensitive search
  const want = ('interpolate' + n).toLowerCase();
  for (const [k, f] of Object.entries(lib)) if (k.toLowerCase() === want && typeof f === 'function') return f as (t: number) => string;
  // a palette name nobody knows would silently paint the lens in the default ramp (the Himalaya came out
  // as deep water once): say so while developing
  if (import.meta.env.DEV) console.warn(`[lens] unknown palette "${name}" — using ${kind === 'div' ? 'RdBu' : 'YlGnBu'}`);
  return def;
}

function quantile(sorted: number[], p: number) {
  if (!sorted.length) return NaN;
  const i = (sorted.length - 1) * p;
  const lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

export function makeLensScale(data: Data, lens: Lens): LensScale {
  const table: 'hex' | 'district' = lens.table === 'district' || lens.table === 'districts'
    ? 'district'
    : !(lens.column in data.cols) && lens.column in data.districts.cols ? 'district' : 'hex';
  const valueOf = table === 'district'
    ? (i: number) => data.districtValue(lens.column, data.district[i])
    : (i: number) => data.hexValue(lens.column, i);
  const isCat = lens.scale === 'cat' || lens.scale === 'categorical';
  if (isCat) {
    const cats = lens.categories || {};
    const map = new Map<string, RGB>();
    for (const [k, v] of Object.entries(cats)) map.set(k, parseColor(v.color));
    // auto categories when not given
    const counts = new Map<string, number>();
    for (let i = 0; i < data.n; i++) {
      if (data.water[i] && table === 'hex' && lens.column !== 'terrain') continue;
      const v = valueOf(i);
      if (v == null || v === '') continue;
      const s = String(v);
      counts.set(s, (counts.get(s) || 0) + 1);
    }
    let auto = 0;
    for (const k of counts.keys()) if (!map.has(k)) map.set(k, parseColor(chroma.schemeTableau10[auto++ % 10]));
    const colorOfValue = (v: Scalar) => (v == null || v === '' ? null : map.get(String(v)) || null);
    const categories = [...map.entries()].map(([k, c]) => ({
      key: k, label: cats[k]?.label || k, color: cats[k]?.color || `rgb(${c.join(',')})`, count: counts.get(k) || 0,
    }));
    return { lens, table, kind: 'cat', domain: [], log: false, valueOf, colorOfValue, colorOf: (i) => colorOfValue(valueOf(i)), categories };
  }
  const log = lens.scale === 'log';
  // a named ramp may bring its own scale (Terrain: square root) unless the lens asks for log
  const sqrt = lens.scale === 'sqrt' || (!log && namedRamp(lens.palette)?.scale === 'sqrt' && lens.scale !== 'div' && lens.scale !== 'diverging');
  const div = lens.scale === 'div' || lens.scale === 'diverging';
  let domain = (lens.domain || []).filter((v) => v != null && Number.isFinite(+v)).map(Number);
  if (domain.length < 2) {
    const vals: number[] = [];
    if (table === 'district') {
      for (const v of data.districts.cols[lens.column] || []) if (typeof v === 'number' && Number.isFinite(v) && (!log || v > 0)) vals.push(v);
    } else {
      const a = data.cols[lens.column] || [];
      for (let i = 0; i < a.length; i++) { const v = a[i]; if (typeof v === 'number' && Number.isFinite(v) && (!log || v > 0)) vals.push(v); }
    }
    vals.sort((a, b) => a - b);
    const lo = quantile(vals, 0.02), hi = quantile(vals, 0.98);
    domain = div ? [lo, quantile(vals, 0.5), hi] : [lo, hi];
    if (!Number.isFinite(lo)) domain = div ? [0, 0.5, 1] : [0, 1];
  }
  let interp: (t: number) => string;
  if (lens.key === 'lights') interp = interpolateRgbBasis(LAMPLIGHT);
  else if (Array.isArray(lens.palette as unknown)) interp = interpolateRgbBasis(lens.palette as unknown as string[]);
  else interp = findInterp(lens.palette, div ? 'div' : 'seq');
  const tf = (v: number) => (log ? Math.log10(Math.max(v, 1e-9)) : sqrt ? Math.sqrt(Math.max(v, 0)) : v);
  const d0 = tf(domain[0]), d1 = tf(domain[domain.length - 1]);
  const dm = div && domain.length >= 3 ? tf(domain[1]) : (d0 + d1) / 2;
  // pre-sample interpolator into a LUT for speed
  const LUT: RGB[] = [];
  for (let k = 0; k <= 255; k++) LUT.push(parseColor(toHex(interp(k / 255))));
  const tOf = (v: number) => {
    const x = tf(v);
    let t: number;
    if (div) t = x < dm ? 0.5 * (x - d0) / (dm - d0 || 1) : 0.5 + 0.5 * (x - dm) / (d1 - dm || 1);
    else t = (x - d0) / (d1 - d0 || 1);
    return t < 0 ? 0 : t > 1 ? 1 : t;
  };
  const colorOfValue = (v: Scalar) => {
    if (v == null || v === '' || typeof v !== 'number' || !Number.isFinite(v)) return null;
    if (log && v <= 0) return LUT[0];
    return LUT[Math.round(tOf(v) * 255)];
  };
  return { lens, table, kind: 'cont', domain, interp, log, sqrt, tOf, valueOf, colorOfValue, colorOf: (i) => colorOfValue(valueOf(i)) };
}

function toHex(c: string): string {
  if (c[0] === '#') return c;
  const m = /rgb\((\d+),\s*(\d+),\s*(\d+)/.exec(c);
  if (!m) return '#888888';
  return '#' + [m[1], m[2], m[3]].map((x) => (+x).toString(16).padStart(2, '0')).join('');
}
