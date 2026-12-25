import type {
  Advisor, City, ColumnInfo, Columnar, FeatureLayer, Lens, LineItem, Meta, Scalar, Source, Wonder,
} from './types';
import { SQ3 } from './map/geom';
import { openedAddress } from './ui/link';
import { relabel } from './relabel';
import { plainLabel } from './ui/names';
import type { LateReply, LateRequest } from './data-worker';

export const params = openedAddress();
// dev builds only: a shared ?fixtures=1 link must not load the (absent) synthetic files in production
export const FIXTURES = import.meta.env.DEV && params.get('fixtures') === '1';

const FIXTURE_FILES = new Set([
  'cities.json', 'districts.json', 'wonders.json', 'features.json', 'lines.json', 'columns.json',
  'lenses.json', 'advisors.json', 'sources.json', 'about.md',
]);

/** boot progress: `frac` 0..1 follows the bytes received; `label` is plain words for the loading screen */
type Progress = (frac: number, label: string) => void;

/** a required data file could not be loaded or parsed (main.ts shows a retry screen) */
export class DataLoadError extends Error {
  constructor(public files: string[], detail: string) { super(detail); this.name = 'DataLoadError'; }
}

/** a file that sends nothing for this long is given up on (a required one then shows main.ts's retry screen) */
const STALL_MS = 45000;

/** fetch with one retry for network errors and 5xx (not for 404, and not after a stall).
 *  `onSize` learns the exact body size when the server sends it uncompressed with a content-length. */
async function fetchText(url: string, onBytes: (n: number) => void, onSize?: (n: number) => void): Promise<string | null> {
  for (let attempt = 0; ; attempt++) {
    const r = await fetchOnce(url, onBytes, onSize);
    if (r.ok || !r.retry || attempt >= 1) return r.text;
    await new Promise((res) => setTimeout(res, 600));
  }
}

async function fetchOnce(url: string, onBytes: (n: number) => void, onSize?: (n: number) => void): Promise<{ ok: boolean; text: string | null; retry: boolean }> {
  // abort when no response / no bytes arrive for STALL_MS (a slow but moving download is left alone)
  const ac = typeof AbortController === 'function' ? new AbortController() : null;
  let stalled = false, timer = 0;
  const arm = () => { window.clearTimeout(timer); timer = window.setTimeout(() => { stalled = true; ac?.abort(); }, STALL_MS); };
  arm();
  try {
    const res = await fetch(url, ac ? { signal: ac.signal } : undefined);
    if (!res.ok) return { ok: false, text: null, retry: res.status >= 500 };
    const len = Number(res.headers.get('content-length'));
    if (onSize && len > 0 && !res.headers.get('content-encoding')) onSize(len);
    return { ok: true, text: await readBody(res, (n) => { arm(); onBytes(n); }), retry: false };
  } catch (e) {
    console.warn(stalled ? `fetch stalled for ${STALL_MS / 1000} s` : 'fetch failed', url, e);
    return { ok: false, text: null, retry: !stalled };
  } finally {
    window.clearTimeout(timer);
  }
}

async function readBody(res: Response, onBytes: (n: number) => void): Promise<string> {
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

function parseJSON<T>(s: string | null, fallback: T, name: string): T {
  if (s == null) { console.warn(`[data] ${name} missing — using empty default`); return fallback; }
  try {
    const v = JSON.parse(relabel(name, s));
    if (v == null || typeof v !== 'object') { console.warn(`[data] ${name} is not an object/array — using empty default`); return fallback; }
    return v as T;
  } catch (e) { console.warn(`[data] ${name} unparseable`, e); return fallback; }
}

/** give the browser a turn (paint the loading screen, handle input) between heavy boot steps.
 *  rAF lets the progress bar paint; the timeout keeps a background tab (no rAF) moving. */
function breathe(): Promise<void> {
  return new Promise((res) => {
    let done = false;
    const go = () => { if (!done) { done = true; setTimeout(res, 0); } };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go);
    setTimeout(go, 50);
  });
}

/** run when the main thread is idle (falls back to a short timeout) */
function whenIdle(timeout: number): Promise<void> {
  return new Promise((res) => {
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (typeof ric === 'function') ric(() => res(), { timeout }); else setTimeout(res, 30);
  });
}

/** Files the first map is drawn from, with their rough decoded size (bytes) so the bar can follow the
 *  download before a content-length is known. Everything else (`LATE_PARTS`) arrives after first paint. */
const CORE_FILES: [string, number][] = [
  ['meta.json', 12e3], ['hexes.json', 5.4e6], ['columns.json', 85e3], ['lenses.json', 27e3], ['cities.json', 2.03e6],
  ['wonders.json', 78e3], ['advisors.json', 47e3], ['sources.json', 69e3], ['about.md', 10e3],
];

/** data the first map frame does not need: fetched right after the core files, in this order (unless a
 *  feature asks for one first via ensure()), and applied once the map is on screen.
 *  districts: district table (names, district lenses, search, Explorer, Compare) · lines: rivers, roads,
 *  rail, cyclone tracks · features: point layers, improvements, Great People, mountain-range labels */
export const LATE_PARTS = ['districts', 'lines', 'features'] as const;
export type LatePart = typeof LATE_PARTS[number];

/** a deferred file as it arrives: its text, or (features.json from the worker) one JSON string per layer */
interface Raw { text: string | null; layers?: [string, string][] }

interface Late {
  part: LatePart;
  raw?: Promise<Raw>;
  /** applying waits for this: main.ts opens the gate after the first frame, ensure() opens it at once */
  go: Promise<void>;
  release: () => void;
  urgent: boolean;
  done?: Promise<void>;
  loaded: boolean;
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

  /** district table — empty until the `districts` part has loaded (see ensureDistricts) */
  districts: Columnar = { n: 0, cols: {} };
  districtHexes: Map<number, number[]> = new Map();
  cities: City[] = [];
  cityById = new Map<number, City>();
  columns: ColumnDict = { hex: {}, district: {}, city: {} };
  lenses: Lens[] = [];
  /** point layers — empty until the `features` part has loaded (see ensureFeatures) */
  features: Record<string, FeatureLayer> = {};
  /** rivers, roads, rail… — empty until the `lines` part has loaded (see ensureLines) */
  lines: Record<string, LineItem[]> = {};
  wonders: Wonder[] = [];
  advisors: Advisor[] = [];
  sources: Source[] = [];
  sourceById = new Map<string, Source>();
  about = '';
  fixtures = FIXTURES;
  /** optional files that failed to load or parse (the map still works; main.ts tells the user) */
  failed: string[] = [];

  /** asked for before the deferred parts (what a first visit's film needs) */
  first: (() => Promise<unknown>) | null = null;
  /** heavy steps of load() wait for this (the opening film is moving) */
  pause: (() => Promise<void>) | null = null;

  /** resolves once every deferred part has been applied (or has failed); does not hurry them */
  readonly whenComplete: Promise<void>;
  private rawColumns: Record<string, unknown> = {};
  private late = new Map<LatePart, Late>();
  private listeners = new Set<(part: LatePart, ok: boolean) => void>();
  private lateGo = false;

  constructor() {
    for (const part of LATE_PARTS) {
      let release!: () => void;
      const go = new Promise<void>((r) => { release = r; });
      this.late.set(part, { part, go, release, urgent: false, loaded: false });
    }
    this.whenComplete = new Promise((res) => {
      const off = this.onLoad(() => { if (this.complete) { off(); res(); } });
    });
  }

  private static url(name: string) {
    return name === 'hexes_overlay.json' || (FIXTURES && FIXTURE_FILES.has(name)) ? `dev-fixtures/${name}` : `data/${name}`;
  }

  /** Load what the first map needs (meta, hexes, columns, lenses, cities, wonders, advisors, sources, about).
   *  The rest (LATE_PARTS) starts downloading as soon as these have arrived and is applied after
   *  allowLate() (main.ts: once the map is on screen) or as soon as something calls ensure*() for it. */
  async load(progress: Progress): Promise<void> {
    const files = CORE_FILES.map(([f, w]) => [f, w] as [string, number]);
    if (FIXTURES) files.push(['hexes_overlay.json', 1e6]);
    const est = new Map(files), got = new Map<string, number>(), done = new Set<string>();
    const totalEst = () => { let s = 0; for (const v of est.values()) s += v; return s; };
    const label = () => (!done.has('hexes.json') ? 'Raising the Himalaya…' : !done.has('cities.json') ? 'Filling the rivers…' : 'Lighting the lamps…');
    let lastTick = 0;
    const tick = (force = false) => {
      const now = performance.now();
      if (!force && now - lastTick < 100) return;
      lastTick = now;
      let s = 0;
      for (const [f, e] of est) s += done.has(f) ? e : Math.min(e * 0.98, got.get(f) || 0);
      // download = the first 88% of the bar; parsing and drawing take the rest
      progress(0.88 * s / totalEst(), label());
    };
    const get = async (name: string) => {
      const t = await fetchText(Data.url(name), (b) => { got.set(name, (got.get(name) || 0) + b); tick(); }, (n) => est.set(name, n));
      done.add(name);
      tick(true);
      return t;
    };
    progress(0, label());
    document.documentElement.dataset.asked = '1'; // (public/ahead.js then keeps still)
    const texts = await Promise.all(files.map(([f]) => get(f)));
    const T: Record<string, string | null> = {};
    files.forEach(([f], i) => (T[f] = texts[i]));
    texts.length = 0; // each raw text is dropped as soon as it is parsed (T[name] = null)
    // the first map can be drawn: fetch the rest now, while it is being prepared
    if (T['meta.json'] != null && T['hexes.json'] != null) {
      const ahead = this.first ? Promise.race([this.first().catch(() => {}), new Promise((r) => setTimeout(r, 6000))]) : Promise.resolve();
      void ahead.then(() => this.pump());
    }
    progress(0.9, 'Waiting for the rains…');
    await breathe();
    await this.pause?.();

    // required: the map cannot be drawn without meta.json + hexes.json (main.ts offers a retry);
    // any other file falls back to an empty default and is listed in this.failed
    this.meta = parseJSON<Meta>(T['meta.json'], null as unknown as Meta, 'meta.json');
    let hx: Columnar | null = parseJSON<Columnar>(T['hexes.json'], { n: 0, cols: {} }, 'hexes.json');
    T['hexes.json'] = null;
    const bad = [!this.meta || typeof this.meta !== 'object' || !this.meta.bounds ? 'meta.json' : '', !hx || !hx.cols || !Array.isArray(hx.cols.q) || !hx.cols.q.length ? 'hexes.json' : ''].filter(Boolean);
    if (bad.length) throw new DataLoadError(bad, `Could not load ${bad.join(' and ')}`);
    const failed = this.failed;
    const opt = <X>(name: string, fb: X): X => { const t = T[name]; T[name] = null; const v = parseJSON<X>(t, fb, name); if (t == null || v === fb) failed.push(name); return v; };
    if (FIXTURES && T['hexes_overlay.json']) {
      const ov = parseJSON<{ cols: Record<string, Scalar[]> }>(T['hexes_overlay.json'], { cols: {} }, 'overlay');
      for (const [k, v] of Object.entries(ov.cols)) if (v.length === hx.n) hx.cols[k] = v;
    }
    this.initHexes(hx);
    hx = null;
    progress(0.94, 'Lighting the lamps…');
    await breathe();
    await this.pause?.();
    const cities = opt<City[]>('cities.json', []);
    this.cities = Array.isArray(cities) ? cities : [];
    for (const c of this.cities) this.cityById.set(c.id, c);
    this.rawColumns = opt<Record<string, unknown>>('columns.json', {});
    this.columns = normalizeColumns(this.rawColumns, this);
    const lenses = opt<Lens[] | { lenses: Lens[] }>('lenses.json', []);
    this.lenses = Array.isArray(lenses) ? lenses : (lenses.lenses || []);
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
    // district -> hexes (from the hex table: no need to wait for districts.json)
    for (let i = 0; i < this.n; i++) {
      const d = this.district[i];
      if (d >= 0) {
        let a = this.districtHexes.get(d);
        if (!a) this.districtHexes.set(d, (a = []));
        a.push(i);
      }
    }
    progress(0.97, 'Lighting the lamps…');
    await breathe();
  }

  // ------------------------------------------------------------------ data that arrives after first paint

  /** true once every LATE_PARTS file has been applied (or failed) */
  get complete(): boolean { for (const L of this.late.values()) if (!L.loaded) return false; return true; }

  /** has this deferred part been applied (successfully or with an empty fallback)? */
  has(part: LatePart): boolean { return !!this.late.get(part)?.loaded; }

  /** called for each deferred part once it is applied (ok = false: it failed and an empty default is in
   *  place). Returns an unsubscribe function. Parts already applied are not replayed. */
  onLoad(cb: (part: LatePart, ok: boolean) => void): () => void {
    this.listeners.add(cb);
    return () => { this.listeners.delete(cb); };
  }

  /** load and apply these deferred parts now (all of them when none are named); resolves once they are in
   *  place. Never rejects: a failed file leaves an empty default and is listed in `failed`. */
  ensure(...parts: LatePart[]): Promise<void> {
    const list = parts.length ? parts : [...LATE_PARTS];
    return Promise.all(list.map((p) => { const L = this.late.get(p)!; L.urgent = true; L.release(); return this.apply(L); })).then(() => {});
  }
  ensureDistricts() { return this.ensure('districts'); }
  ensureFeatures() { return this.ensure('features'); }
  ensureLines() { return this.ensure('lines'); }
  ensureAll() { return this.ensure(); }

  /** the first map is on screen: apply deferred parts as they arrive (each in an idle moment) */
  allowLate() {
    if (this.lateGo) return;
    this.lateGo = true;
    for (const L of this.late.values()) { L.release(); void this.apply(L); }
  }

  private fetchLate(L: Late): Promise<Raw> {
    if (!L.raw) {
      const url = Data.url(`${L.part}.json`);
      L.raw = this.viaWorker(url, `${L.part}.json`, L.part === 'features')
        .catch(() => fetchText(url, () => {}).then((text) => ({ text })));
    }
    return L.raw;
  }

  // the download worker (data-worker.ts): created on first use, closed once every deferred part is in
  private worker: Worker | null = null;
  private workerJobs = new Map<number, (r: LateReply) => void>();
  private workerSeq = 0;
  private viaWorker(url: string, name: string, split: boolean): Promise<Raw> {
    return new Promise<Raw>((resolve, reject) => {
      if (typeof Worker !== 'function') { reject(new Error('no Worker')); return; }
      if (!this.worker) {
        try {
          this.worker = new Worker(new URL('./data-worker.ts', import.meta.url), { type: 'module' });
        } catch (e) { reject(e); return; }
        this.worker.onmessage = (e: MessageEvent<LateReply>) => { const f = this.workerJobs.get(e.data.id); this.workerJobs.delete(e.data.id); f?.(e.data); };
        // a worker that cannot start (old browser, blocked script): every job falls back to the main thread
        this.worker.onerror = (e) => {
          e.preventDefault?.();
          const jobs = [...this.workerJobs.values()];
          this.workerJobs.clear();
          this.worker?.terminate(); this.worker = null; this.noWorker = true;
          for (const f of jobs) f({ id: -1, text: null, failed: true } as LateReply & { failed: boolean });
        };
      }
      if (this.noWorker) { reject(new Error('worker failed')); return; }
      const id = ++this.workerSeq;
      this.workerJobs.set(id, (r) => ((r as { failed?: boolean }).failed ? reject(new Error('worker failed')) : resolve({ text: r.text, layers: r.layers })));
      const msg: LateRequest = { id, url: new URL(url, location.href).href, name, split };
      this.worker.postMessage(msg);
    });
  }
  private noWorker = false;

  /** download the deferred parts one after another (in LATE_PARTS order), so each arrives as early as it can */
  private async pump() {
    for (const part of LATE_PARTS) await this.fetchLate(this.late.get(part)!);
  }

  private apply(L: Late): Promise<void> {
    return (L.done ??= (async () => {
      const raw = await this.fetchLate(L);
      await L.go;
      if (!L.urgent) await whenIdle(1500);
      let ok = true;
      try { ok = raw.layers ? await this.applyLayers(raw.layers, L) : this.applyPart(L.part, raw.text); } catch (e) { ok = false; console.warn(`[data] ${L.part}.json could not be applied`, e); }
      L.raw = Promise.resolve({ text: null }); // drop the raw text
      if (this.complete || [...this.late.values()].every((x) => x.loaded || x === L)) { this.worker?.terminate(); this.worker = null; }
      if (!ok) this.failed.push(`${L.part}.json`);
      // what listeners rebuild (map, search…) runs in a task of its own, not on top of the parse
      if (!L.urgent) await new Promise((r) => setTimeout(r, 0));
      L.loaded = true;
      for (const cb of [...this.listeners]) { try { cb(L.part, ok); } catch (e) { console.error(e); } }
    })());
  }

  /** features.json from the worker: parse and place layer by layer, giving the browser a turn whenever a
   *  slice has taken ~40 ms (the biggest layer, Great People, is one slice), so no task is long */
  private async applyLayers(parts: [string, string][], L: Late): Promise<boolean> {
    const layers: Record<string, FeatureLayer> = {};
    let t0 = performance.now();
    for (const [k, s] of parts) {
      if (!L.urgent && performance.now() - t0 > 40) { await new Promise((r) => setTimeout(r, 0)); t0 = performance.now(); }
      try { layers[k] = JSON.parse(s) as FeatureLayer; } catch (e) { console.warn(`[data] features.json layer ${k} unparseable`, e); }
      this.normalizeFeatures(layers, k);
    }
    this.features = layers;
    return Object.keys(layers).length > 0;
  }

  private applyPart(part: LatePart, t: string | null): boolean {
    const name = `${part}.json`;
    if (part === 'lines') {
      const v = parseJSON<Record<string, LineItem[]>>(t, {}, name) || {};
      for (const [k, a] of Object.entries(v)) if (!Array.isArray(a)) delete v[k];
      this.lines = v;
      return t != null && Object.keys(v).length > 0;
    }
    if (part === 'districts') {
      const fb: Columnar = { n: 0, cols: {} };
      const v = parseJSON<Columnar>(t, fb, name);
      if (!v.cols || typeof v.cols !== 'object') v.cols = {};
      if (!v.n) v.n = (Object.values(v.cols)[0] || []).length;
      this.districts = v;
      // columns marked table "both" are routed by where they exist
      this.columns = normalizeColumns(this.rawColumns, this);
      return t != null && v !== fb;
    }
    const fb = { layers: {} };
    const feats = parseJSON<{ layers?: Record<string, FeatureLayer> }>(t, fb, name);
    const layers = feats.layers || {};
    this.normalizeFeatures(layers);
    this.features = layers;
    return t != null && feats !== fb;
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

  /** fill in derivable fields so partial pipeline output still renders (cities, wonders; features: normalizeFeatures) */
  private normalize() {
    const fromHex = (o: { x?: number; y?: number; hex?: string }) => this.fromHex(o);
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
    for (const w of this.wonders) {
      fromHex(w);
      if (typeof w.x !== 'number' && w.city != null) { const c = this.cityById.get(w.city); if (c) { w.x = c.x; w.y = c.y; } }
    }
  }

  private fromHex(o: { x?: number; y?: number; hex?: string }) {
    if ((typeof o.x !== 'number' || typeof o.y !== 'number') && o.hex) {
      const i = this.indexById(o.hex);
      if (i >= 0) { o.x = this.x[i]; o.y = this.y[i]; }
    }
  }

  /** feature items placed by hex id only get coordinates; items that cannot be placed are dropped */
  private normalizeFeatures(layers: Record<string, FeatureLayer>, only?: string) {
    for (const [k, L] of Object.entries(layers)) {
      if (only != null && k !== only) continue;
      if (!L || typeof L !== 'object') { delete layers[k]; continue; }
      if (!Array.isArray(L.items)) { L.items = []; continue; }
      L.items.forEach((it) => this.fromHex(it));
      L.items = L.items.filter((it) => typeof it.x === 'number' && typeof it.y === 'number');
    }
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
    // until districts.json has arrived (a second or two after first paint) there is no name to show
    return n == null ? (this.has('districts') ? `District ${d}` : 'District') : String(n);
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
  // the short names people read: a row's, its group's and its unit's
  for (const t of [out.hex, out.district, out.city]) for (const [k, i] of Object.entries(t)) if (i) t[k] = { ...i, ...(i.label ? { label: plainLabel(i.label) } : {}), ...(i.group ? { group: plainLabel(i.group) } : {}), ...(i.unit ? { unit: plainLabel(i.unit) } : {}) };
  return out;
}
