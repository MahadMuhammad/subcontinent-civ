// window.civ — automation API (used by the trailer capture). All methods return promises
// that resolve when the triggered animation has finished.
import type { App } from './ui/app';
import { state } from './state';

export interface CivAPI {
  /** the map is up and every data file is in place (including those applied after first paint) */
  ready: Promise<void>;
  flyTo(x: number, y: number, zoom?: number, ms?: number): Promise<void>;
  flyToCity(nameOrId: string | number, zoom?: number, ms?: number): Promise<void>;
  flyToDistrict(idOrIndex: string | number, ms?: number): Promise<void>;
  home(ms?: number): Promise<void>;
  setLens(key: string | null): Promise<void>;
  setWorldview(key: string): Promise<void>;
  openCity(id: string | number): Promise<void>;
  openHex(hexId: string): Promise<void>;
  openAdvisor(key: string): Promise<void>;
  openExplorer(xCol?: string, yCol?: string): Promise<void>;
  openWonders(): Promise<void>;
  /** the council of advisors overview */
  openCouncil(): Promise<void>;
  openHelp(tab?: string): Promise<void>;
  closePanels(): Promise<void>;
  setUI(visible: boolean): Promise<void>;
  setLayer(key: string, on: boolean): Promise<void>;
  setYields(on: boolean): Promise<void>;
  selectCountry(code: string | null): Promise<void>;
  highlightDistrict(idOrIndex: string | number | null): Promise<void>;
  getView(): { x: number; y: number; zoom: number };
  /** resolves once every visible map tile is rendered for the current state */
  idle(): Promise<void>;
  /** render all missing tiles synchronously each frame (deterministic frame capture) */
  setSyncTiles(on: boolean): void;
  /** open the Civilopedia at a topic key (and optional item name/anchor) */
  openPedia(topic?: string, item?: string): Promise<void>;
  closePedia(): Promise<void>;
  /** history mode at the snapshot nearest `year` (negative = BCE); null leaves history mode */
  setEra(year: number | null): Promise<void>;
  /** animate through the eras; resolves at the end. dwell = ms per snapshot (default 1600) */
  playEras(opts?: { from?: number; to?: number; dwell?: number }): Promise<void>;
  /** open the polity card (id, key or name) and jump to its largest extent */
  openPolity(id: string | number): Promise<void>;
  /** years in eras.json (loads it) */
  eraYears(): Promise<number[]>;
  // ---- wow features (all timing on rAF, page.clock friendly)
  /** start the guided tour (tour.json) at stop `from`; resolves when that stop has landed */
  startTour(from?: number): Promise<void>;
  /** jump to tour stop i (starts the tour if needed); resolves when it has landed */
  tourStep(i: number): Promise<void>;
  /** end the tour and restore the user's view; resolves when the camera is back */
  stopTour(): Promise<void>;
  tourState(): { active: boolean; index: number; n: number; paused: boolean };
  /** monsoon lens at month 1–12 (enters the lens); mode 'rain' (default) or 'onset' */
  setMonsoonMonth(month: number, mode?: 'rain' | 'onset'): Promise<void>;
  /** play the months (default one Jan→Dec pass at 800 ms/month); resolves at the end */
  playMonsoon(opts?: { msPerMonth?: number; loops?: number; from?: number; mode?: 'rain' | 'onset' }): Promise<void>;
  /** show the "Did you know?" card (fact index, else random) / hide it */
  showFact(i?: number): Promise<void>;
  hideFact(): Promise<void>;
  /** side-by-side comparison: city ids / names, or "d:<district_id>" for districts */
  compare(a: string | number, b: string | number): Promise<void>;
  closeCompare(): Promise<void>;
  /** sound on/off for this session (not saved). Automation starts with sound off. */
  setSound(on: boolean): Promise<void>;
  soundState(): ReturnType<App['sound']['state']>;
  /** first-screen intro: forget that any was seen / run one now (`id` forces it; resolves when it is
   *  finished, skipped or handed over) */
  resetOnboarding(): Promise<void>;
  startOnboarding(id?: string): Promise<void>;
  /** seen: at least one intro was seen; intro: the one playing now, else the last one played (this page) */
  onboardingState(): { active: boolean; seen: boolean; intro: string | null };
  /** ids of every intro that can play */
  intros(): string[];
  /** draw frame `t` (seconds) of the continental-drift film (ui/intro/drift.ts) on a full-screen canvas over
   *  the page; `null` removes the canvas. Resolves once the frame is drawn (no timers: works under a fake clock).
   *  `view` reframes the film camera (zoom about the centre, then a shift in CSS px), e.g. to crop or push in. */
  driftFrame(t: number | null, view?: { zoom?: number; dx?: number; dy?: number }): Promise<void>;
  info(): { lenses: string[]; advisors: string[]; layers: string[]; lines: string[]; worldviews: string[]; cities: number; districts: number };
}

export function installAPI(getApp: () => App | null, ready: Promise<void>): CivAPI {
  const app = () => { const a = getApp(); if (!a) throw new Error('civ not ready'); return a; };
  const districtIndex = (id: string | number) => {
    const a = app();
    if (typeof id === 'number') return id;
    if (/^\d+$/.test(id)) return +id;
    const ids = (a.d.districts.cols.district_id || []) as string[];
    let k = ids.indexOf(id);
    if (k < 0) { const names = (a.d.districts.cols.name || []) as string[]; k = names.findIndex((n) => n && n.toLowerCase() === id.toLowerCase()); }
    return k;
  };
  const api: CivAPI = {
    ready,
    flyTo: (x, y, zoom, ms) => app().map.flyTo(x, y, zoom, ms),
    flyToCity: (q, zoom, ms) => { const c = app().findCity(q); return c ? app().focusCity(c, zoom ?? 3, ms) : Promise.resolve(); },
    flyToDistrict: (id, ms) => { const k = districtIndex(id); return k >= 0 ? app().flyToDistrict(k, ms) : Promise.resolve(); },
    home: (ms) => app().home(ms),
    setLens: (key) => { app().setLens(key); return Promise.resolve(); },
    setWorldview: (key) => { app().setWorldview(key); return Promise.resolve(); },
    openCity: (id) => app().openCity(id),
    openHex: (h) => { const i = app().d.indexById(h); return i >= 0 ? app().openHex(i) : Promise.resolve(); },
    openAdvisor: (key) => app().openAdvisor(key),
    openExplorer: (x, y) => app().openExplorer(x, y),
    openWonders: () => app().openWonders(),
    openCouncil: () => app().openCouncil(),
    openHelp: (tab) => app().openHelp(tab),
    closePanels: () => app().closeAll(),
    openPedia: (topic, item) => app().pedia.open(topic ?? null, item ?? null),
    closePedia: () => { app().pedia.close(); return Promise.resolve(); },
    setEra: (year) => app().eras.setYear(year),
    playEras: (opts) => app().eras.play(opts || {}),
    openPolity: async (id) => { await app().eras.openPolityByRef(id); await app().map.idle(); },
    eraYears: async () => { const { loadEras } = await import('./ui/v2data'); return (await loadEras()).years; },
    setUI: (v) => { app().setUI(v); return Promise.resolve(); },
    setLayer: (k, on) => { app().setLayer(k, on); return Promise.resolve(); },
    setYields: (on) => { app().setYields(on); return Promise.resolve(); },
    selectCountry: (c) => app().selectCountry(c) as Promise<void>,
    highlightDistrict: (id) => {
      const k = id == null ? -1 : districtIndex(id);
      state.highlightDistrict = k;
      app().map.invalidate();
      return Promise.resolve();
    },
    getView: () => { const c = app().map.cam; return { x: c.x, y: c.y, zoom: c.s }; },
    // automation sees the whole map: wait for the data that arrives after first paint, then for its tiles
    idle: () => { const a = app(); return a.d.complete ? a.map.idle() : a.d.whenComplete.then(() => a.map.idle()); },
    setSyncTiles: (on) => { app().map.syncTiles = on; },
    startTour: (from) => app().tour.start(from ?? 0),
    tourStep: (i) => app().tour.go(i),
    stopTour: () => app().tour.stop(),
    tourState: () => { const t = app().tour; return { active: t.active, index: t.idx, n: t.n, paused: t.paused }; },
    setMonsoonMonth: async (m, mode) => {
      const mo = app().monsoon;
      if (!mo.active) await mo.enter(m, mode);
      else { mo.stop(); if (mode && mode !== mo.mode) mo.setMode(mode); mo.setMonth(m); }
      await app().map.idle();
    },
    playMonsoon: (opts) => app().monsoon.play(opts || {}),
    showFact: (i) => app().facts.show(i),
    hideFact: () => { app().facts.hide(); return Promise.resolve(); },
    compare: (a, b) => { const c = app().compare; const A = c.parse(a), B = c.parse(b); return A && B ? c.open(A, B) : Promise.resolve(); },
    closeCompare: () => { app().compare.close(); return Promise.resolve(); },
    setSound: (on) => { app().sound.setSession(!!on); return Promise.resolve(); },
    soundState: () => app().sound.state(),
    resetOnboarding: () => { app().onboarding.reset(); return Promise.resolve(); },
    startOnboarding: (id) => { const a = app(); a.closeAll(); return a.onboarding.start(id); },
    onboardingState: () => { const o = app().onboarding; return { active: o.active, seen: o.seen, intro: o.intro }; },
    intros: () => app().onboarding.intros,
    driftFrame: async (t, view) => {
      const old = document.getElementById('drift-frame') as HTMLCanvasElement | null;
      if (t === null) { old?.remove(); return; }
      const { loadDrift } = await import('./ui/intro/drift');
      const film = await loadDrift();
      const W = window.innerWidth, H = window.innerHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
      let c = old;
      if (!c) {
        c = document.createElement('canvas');
        c.id = 'drift-frame';
        c.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483000;pointer-events:none';
        document.body.appendChild(c);
      }
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
      film.render(c.getContext('2d')!, W, H, dpr, t, view ? { view } : undefined);
    },
    info: () => {
      const d = app().d;
      return {
        lenses: d.lenses.map((l) => l.key), advisors: d.advisors.map((a) => a.key), layers: Object.keys(d.features), lines: Object.keys(d.lines),
        worldviews: d.meta.worldviews.map((w) => w.key), cities: d.cities.length, districts: d.districts.n,
      };
    },
  };
  // any automation call (trailer capture) retires the first-visit cards (welcome / Did you know?)
  const passive = new Set(['ready', 'info', 'getView', 'idle', 'eraYears', 'tourState', 'showFact', 'setSound', 'soundState', 'resetOnboarding', 'startOnboarding', 'onboardingState', 'intros', 'driftFrame']);
  for (const [k, f] of Object.entries(api)) {
    if (typeof f !== 'function' || passive.has(k)) continue;
    (api as unknown as Record<string, unknown>)[k] = (...a: unknown[]) => { getApp()?.markAutomated(); return (f as (...x: unknown[]) => unknown)(...a); };
  }
  (window as unknown as { civ: CivAPI }).civ = api;
  return api;
}
