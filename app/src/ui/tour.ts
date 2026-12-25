// Guided tour (tour.json): smooth van Wijk flights between stops, each stop applying a lens / era /
// worldview / layers and optionally opening a City View or the Civilopedia, with a caption card
// (title, text, n/N, prev / next / pause / exit, keyboard ← → space Esc). Stops auto-advance after
// `dwell` seconds. The user's own view (camera, lens, era, worldview, layers, open panel) is saved
// when the tour starts and restored when it ends. All timing runs on requestAnimationFrame
// timestamps so Playwright's page.clock can drive it frame by frame.
import type { App } from './app';
import { trackEvent } from '../analytics';
import { state } from '../state';
import { esc } from '../format';
import { clamp } from '../map/geom';
import { $, tween } from './dom';
import { loadTour, type TourData, type TourStop } from './v2data';
import { MONSOON_LENS_KEY } from './monsoon';
import { tourDoorHTML } from './door';

interface Saved {
  x: number; y: number; s: number; lens: string | null; era: number | null; month: number; monsoonMode: 'rain' | 'onset';
  worldview: string; features: string[]; lines: string[]; panel: string | null; panelKey: string | number | null; pedia: boolean;
}

export class Tour {
  active = false;
  idx = -1;
  paused = false;
  data: TourData | null = null;
  available: boolean | null = null;
  private saved: Saved | null = null;
  private el: HTMLElement | null = null;
  private token = 0;
  private trackCompletion = false;
  /** Last stop reached in order, starting at the first stop. */
  private visitedThrough = -1;
  /** dwell clock: ms of dwell elapsed on the current stop (advanced per rAF frame while not paused) */
  private elapsed = 0;
  private dwellMs = 7000;
  private arrived = false;
  private lastTs: number | null = null;
  private loop = false;
  /** a stop() still fading the card / restoring the user's view */
  private stopping: Promise<void> | null = null;

  private unsub: (() => void) | null = null;

  constructor(private app: App) {}

  /** read the current stop aloud (when narration is on) */
  private narrate() {
    const s = this.data?.stops[this.idx];
    if (s && this.app.sound.narrationOn) this.app.sound.speak(`${s.title}. ${s.text || ''}`);
  }

  /** narration toggle on the caption card (hidden without speech synthesis) */
  private renderNarr() {
    const b = this.el ? $('.tc-narr', this.el) as HTMLButtonElement | null : null;
    if (!b) return;
    const snd = this.app.sound;
    b.hidden = !snd.speechSupported;
    const on = snd.narrationOn;
    b.textContent = '🗣';
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', on ? 'Narration on — turn off' : 'Read the tour aloud');
    b.title = on ? 'Narration on — click to stop reading aloud' : 'Read each stop aloud (narration)';
  }

  ensure(): Promise<TourData | null> {
    return loadTour().then((t) => { this.data = t; this.available = !!t; return t; });
  }

  get n() { return this.data?.stops.length || 0; }

  // ------------------------------------------------------------------ control
  /** start (or restart) the tour; resolves once the first stop has arrived */
  async start(from = 0, fromUser = false): Promise<void> {
    const t = await this.ensure();
    if (!t) { this.app.toast('The tour is not available yet'); return; }
    // the tour replaces the first-run intro (it would otherwise sit on top of the tour card), and a
    // Compare card or pick (?compare=…&tour=2) must not stay stacked over the tour
    this.app.onboarding?.finish(true);
    this.app.compare?.close();
    // a tour that is still restoring the user's view (Esc then T): let it land before snapshotting,
    // or the tour's own camera and lens would be saved as the user's view
    while (!this.active && this.stopping) await this.stopping.catch(() => {});
    if (!this.active) {
      this.trackCompletion = fromUser;
      this.visitedThrough = -1;
      this.saved = this.snapshot();
      this.active = true;
      document.body.classList.add('tour-on');
      this.app.facts?.pause(true);
      this.app.hideWelcome();
      this.build();
      this.startLoop();
      this.app.syncSoundMode();
      if (fromUser) trackEvent('tour_start');
    }
    if (!fromUser) this.trackCompletion = false;
    await this.moveTo(from);
  }

  /** go to stop i (starts the tour if needed); resolves when the flight has landed and tiles are drawn */
  async go(i: number): Promise<void> {
    if (!this.active) return this.start(i);
    this.trackCompletion = false;
    await this.moveTo(i);
  }

  private async moveTo(i: number): Promise<void> {
    if (!this.data) return;
    i = clamp(Math.round(i), 0, this.n - 1);
    const token = ++this.token;
    this.idx = i;
    this.arrived = false;
    this.elapsed = 0;
    const s = this.data.stops[i];
    this.dwellMs = Math.max(2000, (typeof s.dwell === 'number' && s.dwell > 0 ? s.dwell : 7) * 1000);
    this.renderCard(true);
    this.narrate();
    await this.applyStop(s, token);
    if (token !== this.token || !this.active) return;
    await this.app.map.idle();
    if (token !== this.token || !this.active) return;
    this.arrived = true;
    if (i === this.visitedThrough + 1) this.visitedThrough = i;
    // a monsoon stop plays a year of rain while it dwells
    if (this.app.monsoon.active && !this.app.monsoon.playing) this.app.monsoon.play({ loops: Infinity, msPerMonth: clamp(this.dwellMs / 12, 500, 900) });
  }

  private complete() {
    if (!this.trackCompletion || !this.arrived || this.visitedThrough !== this.n - 1) return;
    this.trackCompletion = false;
    trackEvent('tour_complete');
  }

  private next() {
    if (!this.active) return;
    if (this.idx < this.n - 1) this.moveTo(this.idx + 1);
    else { this.complete(); this.stop(); }
  }

  private prev() { if (this.active && this.idx > 0) this.moveTo(this.idx - 1); }
  togglePause(p = !this.paused) { this.paused = p; this.renderCard(false); }

  /** end the tour and restore the user's view; resolves when the camera is back */
  stop(): Promise<void> {
    if (!this.active) return this.stopping || Promise.resolve();
    const p = this.doStop();
    this.stopping = p;
    const clear = () => { if (this.stopping === p) this.stopping = null; };
    p.then(clear, clear);
    return p;
  }

  private async doStop(): Promise<void> {
    this.active = false;
    this.trackCompletion = false;
    this.token++;
    this.loop = false;
    document.body.classList.remove('tour-on');
    this.app.sound.cancelSpeech();
    this.app.syncSoundMode();
    const el = this.el;
    this.el = null;
    this.unsub?.(); this.unsub = null;
    if (el) { await tween(220, (t) => { el.style.opacity = String(1 - t); el.style.transform = `translateY(${-10 * t}px)`; }); el.remove(); }
    const sv = this.saved;
    this.saved = null;
    this.idx = -1;
    this.paused = false;
    this.app.facts?.pause(false);
    if (sv) await this.restore(sv);
  }

  // ------------------------------------------------------------------ state
  private snapshot(): Saved {
    const a = this.app, c = a.map.cam;
    return {
      x: c.x, y: c.y, s: c.s, lens: state.lens, era: a.eras.active ? a.eras.year : null, month: a.monsoon.month, monsoonMode: a.monsoon.mode,
      worldview: state.worldview, features: [...state.featureLayers], lines: [...state.lineLayers],
      panel: a.panel, panelKey: a.panelKey, pedia: a.pedia.isOpen,
    };
  }

  private setLayers(features: string[], lines: string[]) {
    const a = this.app;
    for (const k of Object.keys(a.d.features)) { const on = features.includes(k); if (on !== state.featureLayers.has(k)) a.setLayer(k, on); }
    const lk = new Set([...Object.keys(a.d.lines), 'rivers', ...state.lineLayers]);
    for (const k of lk) { const on = lines.includes(k); if (on !== state.lineLayers.has(k)) a.setLayer(k, on); }
  }

  private async restore(sv: Saved) {
    const a = this.app;
    if (a.pedia.isOpen && !sv.pedia) a.pedia.close();
    a.closeCompare();
    if (a.monsoon.playing) a.monsoon.stop();
    if (sv.worldview !== state.worldview) a.setWorldview(sv.worldview);
    this.setLayers(sv.features, sv.lines);
    if (sv.lens === 'history' && sv.era != null) await a.eras.setYear(sv.era);
    else if (sv.lens === MONSOON_LENS_KEY) { a.monsoon.mode = sv.monsoonMode; await a.monsoon.enter(sv.month); }
    else if (state.lens !== sv.lens || a.eras.active || a.monsoon.active) a.setLens(sv.lens);
    if (sv.panel === 'city' && sv.panelKey != null) a.openCity(sv.panelKey);
    else if (sv.panel === 'advisor' && sv.panelKey != null) a.openAdvisor(String(sv.panelKey));
    else if (sv.panel === 'wonders') a.openWonders();
    else if (sv.panel === 'council') a.openCouncil();
    else if (a.panel) a.closePanels();
    await a.map.flyTo(sv.x, sv.y, sv.s);
  }

  private async applyStop(s: TourStop, token: number) {
    const a = this.app;
    const base = this.saved;
    // worldview / layers: as the stop says, otherwise the user's own
    a.setWorldview(s.worldview && a.d.wvCountry[s.worldview] ? s.worldview : 'defacto');
    if (s.layers && base) {
      const f = new Set(base.features), l = new Set(base.lines);
      const want = Array.isArray(s.layers) ? Object.fromEntries(s.layers.map((k) => [k, true])) : s.layers;
      for (const [k, on] of Object.entries(want)) {
        if (k in a.d.features) { if (on) f.add(k); else f.delete(k); }
        else if (k in a.d.lines || k === 'rivers') { if (on) l.add(k); else l.delete(k); }
        else a.setLayer(k, !!on);
      }
      this.setLayers([...f], [...l]);
    } else if (base) this.setLayers(base.features, base.lines);
    // panels: a City View or the Civilopedia, else none
    if (!s.pedia && a.pedia.isOpen) a.pedia.close();
    if (a.monsoon.playing) a.monsoon.stop();
    // lens / era
    if (typeof s.era === 'number' && Number.isFinite(s.era)) await a.eras.setYear(s.era);
    else if (s.lens === MONSOON_LENS_KEY || s.lens === 'monsoon') { if (!a.monsoon.active) await a.monsoon.enter(6, 'rain'); }
    else if ((s.lens || null) !== state.lens || a.eras.active || a.monsoon.active) await a.setLens(s.lens || null);
    if (token !== this.token) return;
    const hasXY = typeof s.x === 'number' && typeof s.y === 'number' && Number.isFinite(s.x) && Number.isFinite(s.y);
    const city = s.city != null && s.city !== '' ? a.findCity(s.city) : undefined;
    if (city) a.openCity(city.id); else if (a.panel) a.closePanels();
    const fly = hasXY ? a.map.flyTo(s.x!, s.y!, typeof s.zoom === 'number' && s.zoom > 0 ? s.zoom : a.map.cam.s)
      : city ? a.focusCity(city, typeof s.zoom === 'number' && s.zoom > 0 ? s.zoom : 3) : Promise.resolve();
    await fly;
    if (token !== this.token) return;
    if (s.pedia) await a.pedia.open(s.pedia);
  }

  // ------------------------------------------------------------------ dwell clock
  private startLoop() {
    if (this.loop) return;
    this.loop = true;
    this.lastTs = null;
    const tick = (ts: number) => {
      if (!this.loop || !this.active) { this.loop = false; return; }
      const dt = this.lastTs == null ? 0 : Math.min(100, ts - this.lastTs);
      this.lastTs = ts;
      // narration holds the stop until it has been read out
      if (this.arrived && !this.paused && !this.app.sound.speaking) {
        this.elapsed += dt;
        if (this.elapsed >= this.dwellMs) {
          if (this.idx === this.n - 1) this.complete();
          this.arrived = false;
          if (this.idx < this.n - 1) this.moveTo(this.idx + 1);
          else this.renderCard(false, true);
        }
      }
      this.renderProgress();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // ------------------------------------------------------------------ card
  private build() {
    if (this.el) return;
    const el = document.createElement('div');
    el.id = 'tour-card';
    el.className = 'tour-card card ui';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Guided tour');
    el.innerHTML = `<div class="tc-top"><span class="tc-kicker"></span><span class="tc-n"></span><button class="tc-x" title="End the tour (Esc)" aria-label="End the tour">✕</button></div>
      <h3 class="tc-title"></h3><div class="tc-text"></div>
      <div class="tc-prog"><i></i></div>
      <div class="tc-ctl"><button data-t="prev" title="Previous stop (←)">‹ Back</button><button data-t="pause" title="Pause / resume (space)">❚❚</button><button data-t="next" class="pri" title="Next stop (→)">Next ›</button><button data-t="narr" class="tc-narr" hidden></button></div>
      <div class="tc-door" hidden></div><div class="tc-dots"></div>`;
    $('#app').appendChild(el);
    this.el = el;
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('.tc-x')) { this.stop(); return; }
      if (t.closest('[data-door]')) { this.complete(); void this.stop().then(() => this.app.today.open()); return; }
      const b = t.closest('[data-t]') as HTMLElement | null;
      if (b) {
        const k = b.dataset.t;
        if (k === 'prev') this.prev(); else if (k === 'next') this.next();
        else if (k === 'narr') { const snd = this.app.sound; snd.set('narration', !snd.narrationOn); if (snd.narrationOn) this.narrate(); else snd.cancelSpeech(); }
        else this.togglePause();
        return;
      }
      const dot = t.closest('[data-i]') as HTMLElement | null;
      if (dot) this.moveTo(+dot.dataset.i!);
    });
    const sync = () => this.renderNarr();
    this.app.sound.onChange.push(sync);
    this.unsub = () => { const a = this.app.sound.onChange; const k = a.indexOf(sync); if (k >= 0) a.splice(k, 1); };
    this.renderNarr();
    el.style.opacity = '0';
    tween(320, (t) => { el.style.opacity = String(t); el.style.transform = `translateY(${(1 - t) * 14}px)`; }).then(() => { el.style.transform = ''; });
  }

  private renderCard(changed: boolean, ended = false) {
    const el = this.el;
    if (!el || !this.data) return;
    const s = this.data.stops[this.idx];
    if (!s) return;
    ($('.tc-kicker', el) as HTMLElement).textContent = this.data.title || 'Tour';
    ($('.tc-n', el) as HTMLElement).textContent = `${this.idx + 1} / ${this.n}`;
    if (changed) {
      const title = $('.tc-title', el) as HTMLElement, text = $('.tc-text', el) as HTMLElement;
      title.textContent = s.title;
      text.innerHTML = s.text ? esc(s.text).replace(/\n\n+/g, '</p><p>').replace(/^/, '<p>').replace(/$/, '</p>') : '';
      text.scrollTop = 0;
      for (const x of [title, text]) { x.style.opacity = '0'; }
      tween(380, (t) => { title.style.opacity = String(t); title.style.transform = `translateX(${(1 - t) * 10}px)`; text.style.opacity = String(clamp(t * 1.3 - 0.3, 0, 1)); });
      ($('.tc-dots', el) as HTMLElement).innerHTML = this.data.stops.map((x, j) => `<i data-i="${j}" class="${j === this.idx ? 'on' : j < this.idx ? 'past' : ''}" title="${esc(x.title)}"></i>`).join('');
    }
    const last = this.idx >= this.n - 1;
    ($('[data-t="prev"]', el) as HTMLButtonElement).disabled = this.idx <= 0;
    const nx = $('[data-t="next"]', el) as HTMLElement;
    nx.textContent = last ? 'Finish ✓' : 'Next ›';
    nx.classList.toggle('glow', ended);
    // the last stop leaves one question open (ui/door.ts), when today's has not been answered yet
    const door = $('.tc-door', el) as HTMLElement;
    const ask = last ? tourDoorHTML(this.app) : '';
    door.hidden = !ask;
    if (door.innerHTML !== ask) door.innerHTML = ask;
    const pb = $('[data-t="pause"]', el) as HTMLElement;
    pb.textContent = this.paused ? '▶' : '❚❚';
    pb.title = this.paused ? 'Resume (space)' : 'Pause (space)';
    el.classList.toggle('paused', this.paused);
  }

  private renderProgress() {
    const el = this.el;
    if (!el) return;
    const p = this.arrived || this.elapsed > 0 ? clamp(this.elapsed / this.dwellMs, 0, 1) : 0;
    ($('.tc-prog i', el) as HTMLElement).style.width = (p * 100).toFixed(1) + '%';
  }

  /** keyboard while the tour is on: true when handled */
  key(e: KeyboardEvent): boolean {
    if (!this.active) return false;
    switch (e.key) {
      case 'ArrowRight': this.next(); break;
      case 'ArrowLeft': this.prev(); break;
      case ' ': case 'Spacebar': this.togglePause(); break;
      case 'Escape': this.stop(); break;
      default: return false;
    }
    e.preventDefault();
    return true;
  }
}
