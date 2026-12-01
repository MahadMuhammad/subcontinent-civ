import type { ColumnInfo, Scalar } from './types';

export const NODATA = '—';

export function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

/** An http(s) URL, normalised, or '' for anything else (javascript:, data:, relative paths, junk). */
export function safeUrl(u: unknown): string {
  try {
    const x = new URL(String(u ?? ''));
    return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : '';
  } catch {
    return '';
  }
}

/** A Wikidata item link, or '' if the id is not a Q-number. */
export function wikidataUrl(q: unknown): string {
  return /^Q\d+$/.test(String(q ?? '')) ? `https://www.wikidata.org/wiki/${q}` : '';
}

const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 });

export function compact(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e12) return (v / 1e12).toFixed(a >= 1e13 ? 0 : 1) + 'T';
  if (a >= 1e9) return (v / 1e9).toFixed(a >= 1e10 ? 0 : 1) + 'B';
  if (a >= 1e6) return (v / 1e6).toFixed(a >= 1e7 ? 0 : 1) + 'M';
  if (a >= 1e4) return (v / 1e3).toFixed(0) + 'k';
  if (a >= 1e3) return (v / 1e3).toFixed(1) + 'k';
  if (a >= 100 || Number.isInteger(v)) return nf0.format(v);
  if (a >= 1) return v.toFixed(1);
  return v.toPrecision(2);
}

/** Format a value using a column's `format` (int, float, float1, float2, pct, share, usd, compact, year, text, enum). */
export function fmt(v: Scalar | undefined, info?: ColumnInfo | string | null, opts: { unit?: boolean; short?: boolean } = {}): string {
  if (v == null || v === '' || (typeof v === 'number' && !Number.isFinite(v))) return NODATA;
  const ci: ColumnInfo = typeof info === 'string' ? { format: info } : info || {};
  let f = (ci.format || '').toLowerCase();
  const u = String(ci.unit || '');
  if (!f && u) f = u === 'share' || u === 'frac' ? 'share' : u === '%' ? 'pct' : /\$|usd/i.test(u) ? 'usd' : '';
  if (typeof v !== 'number') {
    if (f === 'enum' && ci.enum && /^\d+$/.test(String(v))) return ci.enum[+v] ?? String(v);
    return String(v);
  }
  let s: string;
  let unitDone = false;
  switch (f) {
    case 'enum': return ci.enum?.[v] ?? String(v);
    case 'year': { const y = Math.round(v); return y < 0 ? `${-y} BCE` : String(y); }
    case 'int': s = opts.short ? compact(v) : nf0.format(v); break;
    case 'float': case 'float1': s = nf1.format(v); break;
    case 'float2': s = nf2.format(v); break;
    case 'float3': s = v.toFixed(3); break;
    case 'pct': s = (Math.abs(v) < 10 ? nf1.format(v) : nf0.format(v)) + '%'; unitDone = true; break;
    case 'share': case 'frac': { const p = v * 100; s = (Math.abs(p) < 10 ? nf1.format(p) : nf0.format(p)) + '%'; unitDone = true; break; }
    case 'usd': s = '$' + (Math.abs(v) >= 1e5 || opts.short ? compact(v) : nf0.format(v)) + (!opts.short && /ppp/i.test(u) ? ' PPP' : ''); unitDone = true; break;
    case 'usd_bn': s = '$' + nf1.format(v) + ' bn'; unitDone = true; break;
    case 'compact': s = compact(v); break;
    case 'km': s = nf0.format(v) + ' km'; unitDone = true; break;
    default:
      s = Number.isInteger(v) ? (opts.short ? compact(v) : nf0.format(v)) : Math.abs(v) >= 100 ? nf0.format(v) : Math.abs(v) >= 1 ? nf1.format(v) : v.toPrecision(2);
  }
  if (opts.unit !== false && ci.unit && !unitDone && !['%', 'share'].includes(ci.unit)) {
    s += ci.unit === '%' ? '%' : ' ' + ci.unit;
  } else if (opts.unit !== false && ci.unit === '%' && !unitDone) s += '%';
  return s;
}

export function fmtPop(v: number | null | undefined): string {
  if (v == null) return NODATA;
  return compact(v);
}

/** true when v carries information: not null/undefined/NaN/''/'—'/empty list or object */
export function hasValue(v: unknown): boolean {
  if (v == null) return false;
  if (typeof v === 'number') return Number.isFinite(v);
  if (typeof v === 'string') { const t = v.trim(); return t !== '' && t !== NODATA && !/^(n\/?a|null|undefined|nan|none|unknown|no data)$/i.test(t); }
  if (Array.isArray(v)) return v.some(hasValue);
  if (typeof v === 'object') return Object.values(v as object).some(hasValue);
  return true;
}

export function noData(): string {
  return `<span class="nodata" title="no data">— <small>no data</small></span>`;
}

export function valOrNoData(v: Scalar | undefined, info?: ColumnInfo | string | null): string {
  const s = fmt(v, info);
  return s === NODATA ? noData() : esc(s);
}
