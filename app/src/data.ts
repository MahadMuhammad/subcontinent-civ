import type {
  Advisor, City, ColumnInfo, Columnar, FeatureLayer, Lens, LineItem, Meta, Scalar, Source, Wonder,
} from './types';
import { SQ3 } from './map/geom';
import { relabel } from './relabel';

export const params = new URLSearchParams(location.search);
export const FIXTURES = params.get('fixtures') === '1';

const FIXTURE_FILES = new Set([
  'cities.json', 'districts.json', 'wonders.json', 'features.json', 'lines.json', 'columns.json',
  'lenses.json', 'advisors.json', 'sources.json', 'about.md',
]);

type Progress = (frac: number, label: string) => void;

/** a required data file could not be loaded or parsed (main.ts shows a retry screen) */
export class DataLoadError extends Error {
  constructor(public files: string[], detail: string) { super(detail); this.name = 'DataLoadError'; }
}

/** a file that sends nothing for this long is given up on (a required one then shows main.ts's retry screen) */
const STALL_MS = 45000;

/** fetch with one retry for network errors and 5xx (not for 404, and not after a stall) */
async function fetchText(url: string, onBytes: (n: number) => void): Promise<string | null> {
  for (let attempt = 0; ; attempt++) {
    const r = await fetchOnce(url, onBytes);
    if (r.ok || !r.retry || attempt >= 1) return r.text;
    await new Promise((res) => setTimeout(res, 600));
  }
}

async function fetchOnce(url: string, onBytes: (n: number) => void): Promise<{ ok: boolean; text: string | null; retry: boolean }> {
  // abort when no response / no bytes arrive for STALL_MS (a slow but moving download is left alone)
  const ac = typeof AbortController === 'function' ? new AbortController() : null;
  let stalled = false, timer = 0;
  const arm = () => { window.clearTimeout(timer); timer = window.setTimeout(() => { stalled = true; ac?.abort(); }, STALL_MS); };
  arm();
  try {
    const res = await fetch(url, ac ? { signal: ac.signal } : undefined);
    if (!res.ok) return { ok: false, text: null, retry: res.status >= 500 };
    return { ok: true, text: await readBody(res, (n) => { arm(); onBytes(n); }), retry: false };
  } catch (e) {
    console.warn(stalled ? `fetch stalled for ${STALL_MS / 1000} s` : 'fetch failed', url, e);
    return { ok: false, text: null, retry: !stalled };
  } finally {
    window.clearTimeout(timer);
  }
}

async function readBody(res: Response, onBytes: (n: number) => void): Promise<string> {
  {
    if (!res.body) return await res.text();
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.length;
      onBytes(value.length);
    }
    const all = new Uint8Array(total);
    let o = 0;
    for (const c of chunks) { all.set(c, o); o += c.length; }
    return new TextDecoder().decode(all);
  }
}

function parseJSON<T>(s: string | null, fallback: T, name: string): T {
  if (s == null) { console.warn(`[data] ${name} missing — using empty default`); return fallback; }
  try {
    const v = JSON.parse(relabel(name, s));
    if (v == null || typeof v !== 'object') { console.warn(`[data] ${name} is not an object/array — using empty default`); return fallback; }
    return v as T;
  } catch (e) { console.warn(`[data] ${name} unparseable`, e); return fallback; }
}

export interface ColumnDict { hex: Record<string, ColumnInfo>; district: Record<string, ColumnInfo>; city: Record<string, ColumnInfo> }

export class Data {
  meta!: Meta;
  n = 0;
  cols: Record<string, Scalar[]> = {};
  ids: string[] = [];
  x!: Float32Array; y!: Float32Array;
  q!: Int32Array; r!: Int32Array;
  water!: Uint8Array; scope!: Uint8Array; relief!: Uint8Array; river!: Uint8Array;
  district!: Int32Array; city!: Int32Array; owner!: Int32Array;
  terrain!: Uint8Array; feature!: Uint8Array; dispute!: Int16Array;
  terrainKeys: string[] = []; featureKeys: string[] = [];
  countryKeys: string[] = [];
  /** per worldview key -> country code index per hex (255 = none) */
  wvCountry: Record<string, Uint8Array> = {};
  neighbors!: Int32Array; // n*6, -1 none
  waterDepth!: Uint8Array;
  shade!: Float32Array; // hillshade multiplier ~0.75..1.2
  elev: Float32Array | null = null;
  qmin = 0; rmin = 0; qspan = 0; rspan = 0;
  dense!: Int32Array;

  districts: Columnar = { n: 0, cols: {} };
  districtHexes: Map<number, number[]> = new Map();
  cities: City[] = [];
  cityById = new Map<number, City>();
  columns: ColumnDict = { hex: {}, district: {}, city: {} };
  lenses: Lens[] = [];
  features: Record<string, FeatureLayer> = {};
  lines: Record<string, LineItem[]> = {};
  wonders: Wonder[] = [];
  advisors: Advisor[] = [];
  sources: Source[] = [];
  sourceById = new Map<string, Source>();
  about = '';
  fixtures = FIXTURES;
  /** optional files that failed to load or parse (the map still works; main.ts tells the user) */
  failed: string[] = [];

  async load(progress: Progress): Promise<void> {
    // rough byte weights so the bar moves sensibly before content-length is known
    const files: [string, number][] = [
      ['meta.json', 0.01], ['hexes.json', 0.55], ['columns.json', 0.01], ['lenses.json', 0.01], ['districts.json', 0.08],
      ['cities.json', 0.08], ['features.json', 0.08], ['lines.json', 0.08], ['wonders.json', 0.01],
      ['advisors.json', 0.02], ['sources.json', 0.01], ['about.md', 0.01],
    ];
    if (FIXTURES) files.push(['hexes_overlay.json', 0.1]);
    let loaded = 0;
    const estTotal = 6e6;
    let doneW = 0;
    const totalW = files.reduce((a, f) => a + f[1], 0);
    const tick = (label: string) => progress(Math.min(0.97, 0.5 * doneW / totalW + 0.5 * Math.min(1, loaded / estTotal)), label);
    const get = async (name: string, w: number) => {
      const url = name === 'hexes_overlay.json' || (FIXTURES && FIXTURE_FILES.has(name)) ? `dev-fixtures/${name}` : `data/${name}`;
      const t = await fetchText(url, (b) => { loaded += b; tick(`Loading ${name}`); });
      doneW += w; tick(`Loaded ${name}`);
      return t;
    };
    const texts = await Promise.all(files.map(([f, w]) => get(f, w)));
    const T: Record<string, string | null> = {};
    files.forEach(([f], i) => (T[f] = texts[i]));
    progress(0.97, 'Reconciling hexes…');
    await new Promise((r) => setTimeout(r, 0));

    // required: the map cannot be drawn without meta.json + hexes.json (main.ts offers a retry);
    // any other file falls back to an empty default and is listed in this.failed
    this.meta = parseJSON<Meta>(T['meta.json'], null as unknown as Meta, 'meta.json');
    const hx = parseJSON<Columnar>(T['hexes.json'], { n: 0, cols: {} }, 'hexes.json');
    const bad = [!this.meta || typeof this.meta !== 'object' || !this.meta.bounds ? 'meta.json' : '', !hx || !hx.cols || !Array.isArray(hx.cols.q) || !hx.cols.q.length ? 'hexes.json' : ''].filter(Boolean);
    if (bad.length) throw new DataLoadError(bad, `Could not load ${bad.join(' and ')}`);
    const failed = this.failed;
    const opt = <X>(name: string, fb: X): X => { const t = T[name]; const v = parseJSON<X>(t, fb, name); if (t == null || v === fb) failed.push(name); return v; };
    if (FIXTURES && T['hexes_overlay.json']) {
      const ov = parseJSON<{ cols: Record<string, Scalar[]> }>(T['hexes_overlay.json'], { cols: {} }, 'overlay');
      for (const [k, v] of Object.entries(ov.cols)) if (v.length === hx.n) hx.cols[k] = v;
    }
    this.initHexes(hx);
    this.districts = opt<Columnar>('districts.json', { n: 0, cols: {} });
    if (!this.districts.n) this.districts.n = (Object.values(this.districts.cols)[0] || []).length;
    const cities = opt<City[]>('cities.json', []);
    this.cities = Array.isArray(cities) ? cities : [];
    for (const c of this.cities) this.cityById.set(c.id, c);
    this.columns = normalizeColumns(opt<Record<string, unknown>>('columns.json', {}), this);
    const lenses = opt<Lens[] | { lenses: Lens[] }>('lenses.json', []);
    this.lenses = Array.isArray(lenses) ? lenses : (lenses.lenses || []);
    const feats = opt<{ layers?: Record<string, FeatureLayer> }>('features.json', { layers: {} });
    this.features = feats.layers || {};
    this.lines = opt<Record<string, LineItem[]>>('lines.json', {}) || {};
    const w = opt<Wonder[] | { wonders: Wonder[] }>('wonders.json', []);
    this.wonders = Array.isArray(w) ? w : (w.wonders || []);
    const adv = opt<{ advisors?: Advisor[] } | Advisor[]>('advisors.json', { advisors: [] });
    this.advisors = Array.isArray(adv) ? adv : (adv.advisors || []);
    const src = opt<Source[] | { sources: Source[] }>('sources.json', []);
    this.sources = Array.isArray(src) ? src : (src.sources || []);
    for (const s of this.sources) this.sourceById.set(s.id, s);
    if (T['about.md'] == null) failed.push('about.md');
    this.about = T['about.md'] || '';
    this.normalize();
    // district -> hexes
    for (let i = 0; i < this.n; i++) {
      const d = this.district[i];
      if (d >= 0) {
        let a = this.districtHexes.get(d);
        if (!a) this.districtHexes.set(d, (a = []));
        a.push(i);
      }
    }
    progress(1, 'Ready');
  }

  private initHexes(hx: Columnar) {
    const C = hx.cols;
    const n = (this.n = hx.n || (C.id || []).length);
    this.cols = C;
    this.ids = (C.id || []) as string[];
    const num = (k: string, def = 0) => (C[k] || []) as (number | null)[];
    const f32 = (k: string) => Float32Array.from(num(k), (v) => (v == null ? NaN : +v));
    const u8 = (k: string, def = 0) => { const a = num(k); const o = new Uint8Array(n); for (let i = 0; i < n; i++) o[i] = a[i] == null ? def : +(a[i] as number); return o; };
    const i32 = (k: string, def = -1) => { const a = num(k); const o = new Int32Array(n); for (let i = 0; i < n; i++) o[i] = a[i] == null || a[i] === undefined ? def : +(a[i] as number); return o; };
    this.x = f32('x'); this.y = f32('y');
    this.q = i32('q', 0); this.r = i32('r', 0);
    this.water = u8('water'); this.scope = u8('scope'); this.relief = u8('relief'); this.river = u8('river');
    this.district = i32('district'); this.city = i32('city'); this.owner = i32('owner');
    // categorical encodings
    this.terrainKeys = Object.keys(this.meta.terrain || {});
    this.featureKeys = Object.keys(this.meta.features || { none: {} });
    if (!this.featureKeys.includes('none')) this.featureKeys.unshift('none');
    const enc = (k: string, keys: string[]) => {
      const a = (C[k] || []) as (string | null)[];
      const m = new Map(keys.map((s, i) => [s, i]));
      const o = new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        const v = a[i];
        let c = v == null ? undefined : m.get(v);
        if (c === undefined && v != null && v !== '') { keys.push(v); c = keys.length - 1; m.set(v, c); }
        o[i] = c ?? (k === 'feature' ? m.get('none') ?? 0 : 0);
      }
      return o;
    };
    this.terrain = enc('terrain', this.terrainKeys);
    this.feature = enc('feature', this.featureKeys);
    this.countryKeys = Object.keys(this.meta.countries || {});
    const cmap = new Map(this.countryKeys.map((s, i) => [s, i]));
    const encC = (col: string) => {
      const a = (C[col] || C.admin || []) as (string | null)[];
      const o = new Uint8Array(n).fill(255);
      for (let i = 0; i < n; i++) {
        const v = a[i];
        if (v) { let c = cmap.get(v); if (c === undefined) { this.countryKeys.push(v); c = this.countryKeys.length - 1; cmap.set(v, c); } o[i] = c; }
      }
      return o;
    };
    for (const wv of this.meta.worldviews || [{ key: 'defacto', name: 'De facto', column: 'admin' }]) this.wvCountry[wv.key] = encC(wv.column);
    if (!this.wvCountry.defacto) this.wvCountry.defacto = encC('admin');
    const dmap = new Map((this.meta.disputes || []).map((d, i) => [d.dispute_id, i]));
    const da = (C.dispute || []) as (string | null)[];
    this.dispute = new Int16Array(n).fill(-1);
    for (let i = 0; i < n; i++) { const v = da[i]; if (v) this.dispute[i] = dmap.get(v) ?? -1; }
    // dense lookup
    let qmin = 1e9, qmax = -1e9, rmin = 1e9, rmax = -1e9;
    for (let i = 0; i < n; i++) { const q = this.q[i], r = this.r[i]; if (q < qmin) qmin = q; if (q > qmax) qmax = q; if (r < rmin) rmin = r; if (r > rmax) rmax = r; }
    this.qmin = qmin; this.rmin = rmin; this.qspan = qmax - qmin + 1; this.rspan = rmax - rmin + 1;
    this.dense = new Int32Array(this.qspan * this.rspan).fill(-1);
    for (let i = 0; i < n; i++) this.dense[(this.q[i] - qmin) * this.rspan + (this.r[i] - rmin)] = i;
    // neighbours (edge k = 0 E,1 lower-right,2 lower-left,3 W,4 upper-left,5 upper-right on screen)
    const DQ = [1, 1, 0, -1, -1, 0], DR = [0, -1, -1, 0, 1, 1];
    this.neighbors = new Int32Array(n * 6);
    for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) this.neighbors[i * 6 + k] = this.index(this.q[i] + DQ[k], this.r[i] + DR[k]);
    // water depth BFS
    this.waterDepth = new Uint8Array(n);
    let frontier: number[] = [];
    for (let i = 0; i < n; i++) if (this.water[i] === 0) frontier.push(i); else this.waterDepth[i] = 255;
    let d = 0;
    while (frontier.length && d < 12) {
      d++;
      const next: number[] = [];
      for (const i of frontier) for (let k = 0; k < 6; k++) {
        const j = this.neighbors[i * 6 + k];
        if (j >= 0 && this.waterDepth[j] === 255) { this.waterDepth[j] = d; next.push(j); }
      }
      frontier = next;
    }
    // elevation + hillshade
    const ek = ['elev_mean_m', 'elev_m', 'elevation_m', 'elev'].find((k) => C[k]);
    if (ek) this.elev = f32(ek);
    const z = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const e = this.elev ? this.elev[i] : NaN;
      z[i] = this.water[i] ? -50 : Number.isFinite(e) ? e : [150, 900, 3500][this.relief[i]] ?? 150;
    }
    this.shade = new Float32Array(n);
    // light from the north-west (screen upper-left): compare with upper-left/upper-right/W neighbours
    for (let i = 0; i < n; i++) {
      if (this.water[i]) { this.shade[i] = 1; continue; }
      const nb = (k: number) => { const j = this.neighbors[i * 6 + k]; return j >= 0 ? z[j] : z[i]; };
      // gradient toward light: (NW side higher -> we're in shadow)
      const dz = (nb(4) + nb(3) * 0.7 + nb(5) * 0.3) / 2 - (nb(1) + nb(0) * 0.7 + nb(2) * 0.3) / 2;
      const s = -dz / 1400;
      this.shade[i] = Math.max(0.72, Math.min(1.22, 1 + Math.tanh(s) * 0.28));
    }
  }

  /** fill in derivable fields so partial pipeline output still renders */
  private normalize() {
    const fromHex = (o: { x?: number; y?: number; hex?: string }) => {
      if ((typeof o.x !== 'number' || typeof o.y !== 'number') && o.hex) {
        const i = this.indexById(o.hex);
        if (i >= 0) { o.x = this.x[i]; o.y = this.y[i]; }
      }
    };
    // neighbouring-country cities are not mapped (only the seven countries are)
    this.cities = this.cities.filter((c) => c && c.name && !c.neighbour);
    this.cities.forEach((c, k) => {
      if (typeof c.id !== 'number') c.id = k;
      // epithet may arrive as {name, why} (older builds) or as a string + epithet_why
      const ep = c.epithet as unknown;
      if (ep && typeof ep === 'object') {
        const o = ep as Record<string, unknown>;
        c.epithet = o.name != null ? String(o.name) : null;
        if (o.why != null && c.epithet_why == null) c.epithet_why = String(o.why);
      } else if (ep != null && typeof ep !== 'string') c.epithet = String(ep);
      if (c.epithet === '') c.epithet = null;
      fromHex(c);
      if (!c.hex && typeof c.x === 'number') { const i = this.pick(c.x, c.y); if (i >= 0) c.hex = this.ids[i]; }
      if (typeof c.size !== 'number' || !Number.isFinite(c.size)) c.size = c.pop ? Math.max(1, Math.round(1 + Math.log2(Math.max(c.pop, 5e4) / 5e4))) : 1;
    });
    this.cities = this.cities.filter((c) => typeof c.x === 'number' && typeof c.y === 'number');
    this.cityById.clear();
    for (const c of this.cities) this.cityById.set(c.id, c);
    for (const L of Object.values(this.features)) {
      if (!L || !Array.isArray(L.items)) { if (L) L.items = []; continue; }
      L.items.forEach(fromHex);
      L.items = L.items.filter((it) => typeof it.x === 'number' && typeof it.y === 'number');
    }
    for (const w of this.wonders) {
      fromHex(w);
      if (typeof w.x !== 'number' && w.city != null) { const c = this.cityById.get(w.city); if (c) { w.x = c.x; w.y = c.y; } }
    }
    for (const [k, v] of Object.entries(this.lines)) if (!Array.isArray(v)) delete this.lines[k];
  }

  /** city referenced by a hex `city`/`owner` value (index into cities.json, or id) */
  cityRef(v: number): City | undefined {
    if (v < 0) return undefined;
    const c = this.cities[v];
    if (c && c.id === v) return c;
    return this.cityById.get(v) ?? c;
  }

  index(q: number, r: number): number {
    const a = q - this.qmin, b = r - this.rmin;
    if (a < 0 || b < 0 || a >= this.qspan || b >= this.rspan) return -1;
    return this.dense[a * this.rspan + b];
  }

  indexById(id: string): number {
    const m = /^(-?\d+)_(-?\d+)$/.exec(id);
    return m ? this.index(+m[1], +m[2]) : -1;
  }

  /** world km -> hex index (or -1) */
  pick(x: number, y: number): number {
    const S = 20 / SQ3;
    const qf = (SQ3 / 3 * x - y / 3) / S, rf = (2 / 3 * y) / S, sf = -qf - rf;
    let q = Math.round(qf), r = Math.round(rf);
    const s = Math.round(sf);
    const dq = Math.abs(q - qf), dr = Math.abs(r - rf), ds = Math.abs(s - sf);
    if (dq > dr && dq > ds) q = -r - s; else if (dr > ds) r = -q - s;
    return this.index(q, r);
  }

  hexValue(col: string, i: number): Scalar {
    const a = this.cols[col];
    return a ? (a[i] ?? null) : null;
  }

  districtValue(col: string, d: number): Scalar {
    const a = this.districts.cols[col];
    return a && d >= 0 ? (a[d] ?? null) : null;
  }

  districtName(d: number): string {
    const n = this.districtValue('name', d);
    return n == null ? `District ${d}` : String(n);
  }

  countryOf(i: number, wv = 'defacto'): string | null {
    const c = (this.wvCountry[wv] || this.wvCountry.defacto)[i];
    return c === 255 ? null : this.countryKeys[c];
  }

  countryName(code: string | null | undefined): string {
    if (!code) return '—';
    return this.meta.countries[code]?.name || code;
  }

  colInfo(col: string, table: 'hex' | 'district' | 'city' = 'hex'): ColumnInfo {
    return this.columns[table][col] || this.columns.hex[col] || this.columns.district[col] || {};
  }
}

function normalizeColumns(raw: Record<string, unknown>, data: Data): ColumnDict {
  const out: ColumnDict = { hex: {}, district: {}, city: {} };
  const isNested = ['hex', 'district', 'districts', 'hexes', 'city', 'cities'].some((k) => {
    const v = raw[k] as Record<string, unknown> | undefined;
    return v && typeof v === 'object' && !('label' in v) && Object.values(v).every((x) => x && typeof x === 'object');
  });
  if (isNested) {
    const m: Record<string, keyof ColumnDict> = { hex: 'hex', hexes: 'hex', district: 'district', districts: 'district', city: 'city', cities: 'city' };
    for (const [k, v] of Object.entries(raw)) {
      const t = m[k];
      if (t) Object.assign(out[t], v as Record<string, ColumnInfo>);
      else if (v && typeof v === 'object') out.hex[k] = v as ColumnInfo;
    }
  } else {
    for (const [k, v] of Object.entries(raw)) {
      const info = v as ColumnInfo;
      const t = info.table === 'district' || info.table === 'districts' ? 'district' : info.table === 'city' ? 'city' : info.table === 'hex' ? 'hex' : null;
      if (t) out[t][k] = info;
      else {
        if (k in data.cols || !(k in data.districts.cols)) out.hex[k] = info;
        if (k in data.districts.cols) out.district[k] = info;
      }
    }
  }
  return out;
}
