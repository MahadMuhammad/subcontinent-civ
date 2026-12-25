// Monsoon lens: monthly rainfall (monsoon.json, WorldClim 2.1) as an animated lens. Each month is an
// ordinary hex column (monsoon_m1 … monsoon_m12, decoded lazily) painted through the normal lens /
// tile system, so the legend histogram, tooltip and minimap all work. Month changes cross-dissolve
// (MapView.crossfade) while the tiles re-render. "Onset" mode colours each hex by the month the
// monsoon arrives (first month ≥ 100 mm after April); scrubbing/playing it shows the rains sweeping
// across the subcontinent. All timing runs on requestAnimationFrame timestamps (page.clock friendly).
import type { App } from './app';
import type { LensScale } from '../lens';
import { makeLensScale } from '../lens';
import type { Lens } from '../types';
import { parseColor, type RGB } from '../color';
import { esc, fmt } from '../format';
import { clamp } from '../map/geom';
import { $ } from './dom';
import { MONSOON_LENS_KEY } from './keys';
import { loadMonsoon, b64bytes, type MonsoonData } from './v2data';

const FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** dry parchment -> deep monsoon indigo (sequential, colour-blind safe lightness ramp) */
export const RAIN_PALETTE = ['#efe4c4', '#cfe3d6', '#9fd0de', '#5fb0d6', '#2f86c2', '#1f5aa6', '#25358a', '#2b1a63'];
/** onset month colours: early (deep blue-green) -> late (amber / rose) */
const ONSET_COL: Record<number, string> = { 5: '#253494', 6: '#2c7fb8', 7: '#41b6c4', 8: '#a1dab4', 9: '#f6d55c', 10: '#f29e4c', 11: '#e5625c', 12: '#b83b5e' };
const NO_ONSET = '#e8dcbc';

/** the animated monthly lens (lenses.json already has a static 'monsoon' = share of rain in Jun–Sep) */
export { MONSOON_LENS_KEY };

export class Monsoon {
  active = false;
  /** 1..12 */
  month = 7;
  mode: 'rain' | 'onset' = 'rain';
  playing = false;
  data: MonsoonData | null = null;
  available: boolean | null = null;
  private loading: Promise<MonsoonData | null> | null = null;
  private scales = new Map<string, LensScale>();
  private onset: Uint8Array | null = null;
  private bar: HTMLElement | null = null;
  private playToken = 0;
  private thumb = 7;
  private max = 1;
  /** mean rainfall over land per month (bar subtitle + sparkline) */
  private means: number[] = [];

  constructor(private app: App) {}

  /** load + decode monsoon.json (null when the file is missing or malformed) */
  ensure(): Promise<MonsoonData | null> {
    if (!this.loading) this.loading = loadMonsoon().then((m) => {
      this.data = m && this.decode(m) ? m : null;
      this.available = !!this.data;
      return this.data;
    });
    return this.loading;
  }

  private decode(m: MonsoonData): boolean {
    const D = this.app.d;
    const src = m.source ? [m.source] : [];
    let ok = 0;
    const vals: number[] = [];
    for (let k = 1; k <= 12; k++) {
      const b = m.data[String(k)];
      const col = `monsoon_m${k}`;
      const out: (number | null)[] = new Array(D.n).fill(null);
      let sum = 0, cnt = 0;
      if (b) {
        try {
          const u8 = b64bytes(b);
          if (u8.length >> 1 !== D.n) console.warn(`[monsoon] month ${k}: ${u8.length >> 1} values, hexes.json has ${D.n} — ignoring`);
          else {
            const dv = new DataView(u8.buffer);
            for (let i = 0; i < D.n; i++) {
              const v = dv.getUint16(i * 2, true);
              if (v === 65535) continue;
              out[i] = v;
              if (!D.water[i] && D.scope[i]) { sum += v; cnt++; if (k % 2 === 1) vals.push(v); }
            }
            ok++;
          }
        } catch (e) { console.warn('[monsoon] bad month', k, e); }
      }
      D.cols[col] = out;
      this.means[k] = cnt ? sum / cnt : 0;
      D.columns.hex[col] = { label: `Rainfall, ${FULL[k - 1]}`, unit: m.unit || 'mm', format: 'int', group: 'Climate', sources: src, desc: `Mean ${FULL[k - 1]} precipitation (${m.unit || 'mm'})` };
    }
    if (!ok) return false;
    if (m.onset) {
      try {
        const u8 = b64bytes(m.onset);
        if (u8.length === D.n) this.onset = u8;
        else console.warn(`[monsoon] onset has ${u8.length} values, hexes.json has ${D.n} — ignoring`);
      } catch (e) { console.warn('[monsoon] bad onset', e); }
    }
    if (this.onset) {
      const o = this.onset;
      D.cols.monsoon_onset = Array.from(o, (v, i) => (D.water[i] ? null : v >= 1 && v <= 12 ? FULL[v - 1] : 'none'));
      D.columns.hex.monsoon_onset = { label: 'Monsoon arrives', format: 'text', group: 'Climate', sources: src, desc: 'First month after April with at least 100 mm of rain' };
    }
    // a shared ramp for every month (so months compare): the file's max, else the 99.5th percentile
    vals.sort((a, b) => a - b);
    const p995 = vals.length ? vals[Math.floor(vals.length * 0.995)] : 1;
    this.max = Math.max(50, typeof m.max === 'number' && m.max > 0 ? Math.min(m.max, p995 * 1.6) : p995);
    // the lens picker gets a Monsoon entry (group Land)
    if (!D.lenses.some((l) => l.key === MONSOON_LENS_KEY)) {
      // right after the static "Monsoon share" lens, else first in Land
      const st = D.lenses.findIndex((l) => l.key === 'monsoon');
      const at = st >= 0 ? st + 1 : D.lenses.findIndex((l) => l.group === 'Land');
      const L = { ...this.lens(this.month), name: 'Rain, month by month' };
      if (at >= 0) D.lenses.splice(at, 0, L); else D.lenses.push(L);
    }
    return true;
  }

  private lens(m: number): Lens {
    const src = this.data?.source ? [this.data.source] : [];
    return {
      key: MONSOON_LENS_KEY, name: `Monsoon · ${FULL[m - 1]}`, group: 'Land', icon: '🌧️', column: `monsoon_m${m}`, table: 'hex', scale: 'sqrt',
      palette: RAIN_PALETTE as unknown as string, domain: [0, this.max], unit: this.data?.unit || 'mm', format: 'int',
      desc: 'Rainfall in the selected month. Press ▶ to watch a year of rain: the south-west monsoon reaches Kerala in June and sweeps north-west by July.',
      sources: src,
    };
  }

  scaleFor(m: number, mode = this.mode): LensScale {
    const key = `${mode}:${m}`;
    let sc = this.scales.get(key);
    if (sc) return sc;
    if (mode === 'rain') sc = makeLensScale(this.app.d, this.lens(m));
    else sc = this.onsetScale(m);
    this.scales.set(key, sc);
    return sc;
  }

  /** onset mode: hexes the monsoon has reached by month m, coloured by arrival month */
  private onsetScale(m: number): LensScale {
    const D = this.app.d;
    const o = this.onset;
    const cats: Record<string, { label: string; color: string }> = {};
    for (let k = 5; k <= Math.min(12, m); k++) cats[FULL[k - 1]] = { label: FULL[k - 1], color: ONSET_COL[k] };
    if (m < 12) cats.later = { label: 'Not yet arrived', color: '#bdb49c' };
    cats.none = { label: 'Under 100 mm', color: NO_ONSET };
    const rgb: Record<number, RGB> = {};
    for (const [k, c] of Object.entries(ONSET_COL)) rgb[+k] = parseColor(c);
    const dry = parseColor(NO_ONSET), wait = parseColor('#bdb49c');
    const lens: Lens = {
      key: MONSOON_LENS_KEY, name: m >= 12 ? 'When the rains arrive' : `The rains by ${FULL[m - 1]}`, group: 'Land', icon: '🌦️', column: 'monsoon_onset', table: 'hex', scale: 'cat',
      categories: cats, desc: 'The month the monsoon arrives: the first month after April with at least 100 mm of rain. Scrub or play to watch the rains spread.',
      sources: this.data?.source ? [this.data.source] : [],
    };
    const valueOf = (i: number) => { if (!o || D.water[i]) return null; const v = o[i]; return v >= 1 && v <= 12 ? (v <= m ? FULL[v - 1] : 'later') : 'none'; };
    const colorOf = (i: number): RGB | null => {
      if (!o || D.water[i]) return null;
      const v = o[i];
      if (!(v >= 1 && v <= 12)) return dry;
      return v <= m ? rgb[v] || dry : wait;
    };
    const counts = new Map<string, number>();
    if (o) for (let i = 0; i < D.n; i++) { if (D.water[i] || !D.scope[i]) continue; const v = valueOf(i); if (v) counts.set(v, (counts.get(v) || 0) + 1); }
    const categories = Object.entries(cats).map(([k, c]) => ({ key: k, label: c.label, color: c.color, count: counts.get(k) || 0 }));
    return { lens, table: 'hex', kind: 'cat', domain: [], log: false, categories, valueOf, colorOfValue: () => null, colorOf };
  }

  hasOnset() { return !!this.onset; }

  // ------------------------------------------------------------------ mode
  async enter(month?: number | null, mode?: 'rain' | 'onset'): Promise<void> {
    const was = this.active;
    this.active = true;
    document.body.classList.add('monsoon-on');
    this.buildBar();
    const d = await this.ensure();
    if (!this.active) return;
    if (!d) { this.active = false; document.body.classList.remove('monsoon-on'); this.bar?.remove(); this.bar = null; this.app.setLens(null); return; }
    if (mode) this.mode = mode === 'onset' && this.onset ? 'onset' : 'rain';
    if (month != null && Number.isFinite(month)) this.month = clamp(Math.round(month), 1, 12);
    this.apply(was ? 260 : this.app.onboarding?.active || this.app.automated ? 0 : 320);
  }

  exit() {
    if (!this.active) return;
    this.active = false;
    this.stop();
    document.body.classList.remove('monsoon-on', 'monsoon-playing');
    this.bar?.remove(); this.bar = null;
  }

  setMonth(m: number, fade = 260) {
    m = ((Math.round(m) - 1) % 12 + 12) % 12 + 1;
    if (m === this.month && this.active) { this.renderBar(); return; }
    this.month = m;
    if (!this.playing) this.thumb = m;
    if (this.active) this.apply(fade);
  }

  setMode(mode: 'rain' | 'onset') {
    if (mode === 'onset' && !this.onset) return;
    this.mode = mode;
    if (mode === 'onset' && !this.playing && this.month < 12) this.month = 12;
    this.thumb = this.month;
    if (this.active) this.apply(300);
  }

  private apply(fade: number) {
    if (fade > 0) this.app.map.crossfade(fade);
    this.app.setLensScale(MONSOON_LENS_KEY, this.scaleFor(this.month));
    this.renderBar();
  }

  stop() {
    if (!this.playing) return;
    this.playing = false;
    this.playToken++;
    document.body.classList.remove('monsoon-playing');
    this.thumb = this.month;
    this.renderBar();
  }

  /** play months; resolves after `loops` passes (default 1 from the API; the ▶ button loops forever) */
  async play(opts: { msPerMonth?: number; loops?: number; from?: number; mode?: 'rain' | 'onset' } = {}): Promise<void> {
    if (!this.active) await this.app.setLens(MONSOON_LENS_KEY);
    if (!(await this.ensure()) || !this.active) return;
    if (opts.mode) this.setMode(opts.mode);
    const per = opts.msPerMonth ?? 800;
    const loops = opts.loops ?? 1;
    const first = this.mode === 'onset' ? 5 : 1, last = 12;
    const span = last - first + 1;
    const from = opts.from != null ? clamp(Math.round(opts.from), first, last) : first;
    const token = ++this.playToken;
    this.playing = true;
    document.body.classList.add('monsoon-playing');
    this.setMonth(from, 200);
    return new Promise((resolve) => {
      let t0: number | null = null;
      const tick = (ts: number) => {
        if (token !== this.playToken || !this.active) { resolve(); return; }
        if (t0 === null) t0 = ts;
        const f = (ts - t0) / per;
        const step = Math.floor(f);
        if (Number.isFinite(loops) && step >= loops * span - (from - first)) {
          this.playing = false; document.body.classList.remove('monsoon-playing');
          this.thumb = this.month; this.renderBar();
          this.app.map.idle().then(resolve);
          return;
        }
        const m = first + ((from - first + step) % span);
        if (m !== this.month) this.setMonth(m, Math.min(320, per * 0.45));
        // the thumb glides to the next month during the last third of each step
        const frac = f - step;
        const nxt = m === last ? m : m + 1;
        this.thumb = m + (nxt - m) * clamp((frac - 0.66) / 0.34, 0, 1);
        this.moveThumb();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  // ------------------------------------------------------------------ bar
  private buildBar() {
    if (this.bar) return;
    const el = document.createElement('div');
    el.id = 'monsoon-bar';
    el.className = 'era-bar monsoon-bar card';
    el.innerHTML = `<div class="era-head"><button class="era-play" title="Play a year of rain (space)">▶</button>
      <div class="era-year mon-month"><span class="y">…</span></div>
      <div class="era-title"><span class="kicker">Monsoon · monthly rainfall</span><b class="era-realm">Loading the rains…</b></div>
      <div class="mon-mode" role="group" aria-label="Monsoon view"><button data-mode="rain" class="on">Rain</button><button data-mode="onset">Arrival</button></div>
      <button class="era-x" title="Back to the plain map" aria-label="Back to the plain map">✕</button></div>
      <div class="era-track"><div class="mon-spark"></div><div class="era-rail"><div class="era-fill"></div><div class="era-stops"></div><div class="era-thumb"></div></div><div class="era-ticks"></div></div>`;
    $('#lens-area').insertBefore(el, $('#lens-dock'));
    this.bar = el;
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('.era-x')) { this.app.setLens(null); return; }
      if (t.closest('.era-play')) { if (this.playing) this.stop(); else this.play({ loops: Infinity }); return; }
      const md = t.closest('[data-mode]') as HTMLElement | null;
      if (md) { this.stop(); this.setMode(md.dataset.mode as 'rain' | 'onset'); return; }
      const tk = t.closest('[data-m]') as HTMLElement | null;
      if (tk) { this.stop(); this.setMonth(+tk.dataset.m!); }
    });
    const rail = $('.era-rail', el);
    const fromX = (cx: number) => { const r = rail.getBoundingClientRect(); return 1 + clamp((cx - r.left) / r.width, 0, 1) * 11; };
    rail.addEventListener('pointerdown', (e) => {
      this.stop();
      rail.setPointerCapture(e.pointerId);
      this.setMonth(fromX(e.clientX), 180);
      rail.onpointermove = (ev) => this.setMonth(fromX(ev.clientX), 180);
    });
    rail.addEventListener('pointerup', () => { rail.onpointermove = null; });
  }

  private renderBar() {
    const el = this.bar;
    if (!el || !this.data) return;
    const m = this.month;
    const months = this.data.months;
    ($('.mon-month', el) as HTMLElement).innerHTML = `<span class="y">${esc((months[m - 1] || FULL[m - 1]).slice(0, 3).toUpperCase())}</span>`;
    const realm = $('.era-realm', el) as HTMLElement;
    ($('.era-title .kicker', el) as HTMLElement).textContent = this.mode === 'rain' ? 'Monsoon · monthly rainfall' : 'Monsoon · when the rains arrive';
    if (this.mode === 'rain') {
      const mean = this.means[m] || 0;
      realm.textContent = `${FULL[m - 1]} · ${fmt(Math.round(mean), 'int')} ${this.data.unit} on average over land`;
    } else {
      const o = this.onset!;
      let reached = 0, land = 0;
      const D = this.app.d;
      for (let i = 0; i < D.n; i++) { if (D.water[i] || !D.scope[i]) continue; land++; if (o[i] >= 1 && o[i] <= m) reached++; }
      realm.textContent = `By the end of ${FULL[m - 1]}: monsoon over ${land ? Math.round(reached / land * 100) : 0}% of the land`;
    }
    ($('.era-play', el) as HTMLElement).textContent = this.playing ? '❚❚' : '▶';
    ($('.era-play', el) as HTMLElement).classList.toggle('on', this.playing);
    for (const b of el.querySelectorAll<HTMLElement>('[data-mode]')) {
      b.classList.toggle('on', b.dataset.mode === this.mode);
      if (b.dataset.mode === 'onset') b.hidden = !this.onset;
    }
    const tk = $('.era-ticks', el), stops = $('.era-stops', el), sp = $('.mon-spark', el);
    if (!tk.dataset.n) {
      tk.dataset.n = '12';
      tk.innerHTML = months.map((v, j) => `<span data-m="${j + 1}" style="left:${(j / 11) * 100}%">${esc(String(v).slice(0, 3))}</span>`).join('');
      stops.innerHTML = months.map((_, j) => `<i style="left:${(j / 11) * 100}%"></i>`).join('');
      // rainfall sparkline above the rail: mean land rainfall per month
      const mx = Math.max(1, ...this.means.slice(1));
      sp.innerHTML = this.means.slice(1).map((v, j) => `<i data-m="${j + 1}" title="${esc(FULL[j])}: ${fmt(Math.round(v), 'int')} ${esc(this.data!.unit)} on average" style="left:${(j / 11) * 100}%;height:${(8 + 92 * v / mx).toFixed(0)}%"></i>`).join('');
    }
    [...tk.children].forEach((s, j) => s.classList.toggle('on', j + 1 === m));
    [...stops.children].forEach((s, j) => s.classList.toggle('past', j + 1 <= m));
    [...sp.children].forEach((s, j) => s.classList.toggle('on', j + 1 === m));
    this.moveThumb();
  }

  private moveThumb() {
    const el = this.bar;
    if (!el) return;
    const p = ((this.playing ? this.thumb : this.month) - 1) / 11 * 100;
    ($('.era-thumb', el) as HTMLElement).style.left = p + '%';
    ($('.era-fill', el) as HTMLElement).style.width = p + '%';
  }

  /** tooltip line: rainfall sparkline for the hex */
  /** the rain of the month on screen and the month the rains arrive, for one place */
  rainAt(i: number): { month: string; mm: number | null; unit: string; arrives: string | null; knowsArrival: boolean } | null {
    const D = this.app.d;
    if (!D.cols.monsoon_m1 || i < 0 || D.water[i]) return null;
    const v = D.cols[`monsoon_m${this.month}`][i], o = this.onset ? this.onset[i] : -1;
    return { month: FULL[this.month - 1], mm: typeof v === 'number' ? v : null, unit: this.data?.unit || 'mm', arrives: o >= 1 && o <= 12 ? FULL[o - 1] : null, knowsArrival: o === 0 };
  }

  tooltipLine(i: number): string {
    const D = this.app.d;
    if (!D.cols.monsoon_m1 || D.water[i]) return '';
    const v: number[] = [];
    for (let k = 1; k <= 12; k++) { const x = D.cols[`monsoon_m${k}`][i]; v.push(typeof x === 'number' ? x : NaN); }
    if (v.every((x) => !Number.isFinite(x))) return '';
    return rainSparkHTML(v, this.month, this.data?.unit || 'mm', this.onset ? this.onset[i] : 0);
  }
}

/** 12 bars of monthly rainfall (tooltip, hex inspector) */
export function rainSparkHTML(v: number[], cur: number, unit: string, onset = 0): string {
  const mx = Math.max(1, ...v.filter(Number.isFinite));
  const tot = v.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);
  return `<div class="rain-spark" title="Rainfall by month (${esc(unit)})">${v.map((x, k) => `<i class="${k + 1 === cur ? 'on' : ''}${onset === k + 1 ? ' onset' : ''}" style="height:${Number.isFinite(x) ? (6 + 94 * Math.sqrt(x / mx)).toFixed(0) : 0}%"></i>`).join('')}</div>
    <div class="small muted">🌧️ ${fmt(Math.round(tot), 'int')} ${esc(unit)} a year${onset >= 1 && onset <= 12 ? ` · monsoon arrives in ${FULL[onset - 1]}` : ''}</div>`;
}
