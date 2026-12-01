// Plays one IntroVariant (ui/intro/types.ts) on the real map: a Nolan-style "Tap to enter" gate (browsers
// only allow sound after a gesture), the intro music and its hits, the optional 3D opener, then the scenes
// with one caption each. The visitor's first click, drag, scroll, touch or key hands the map over right
// where it is; Skip / Esc end the intro and return to a clean map. Every async step re-checks a token, so a
// stopped intro never touches the map again.
//
// Selection: localStorage 'scc.intro.seen.v1' = ids already shown (oldest first). First visit: a random
// intro; later visits: a random one not seen yet; once all have been seen the list starts over (never with
// the one just shown). `?intro=<id>` (main.ts) or civ.startOnboarding(id) force one.
//
// No gate (no sound is possible anyway) in automated browsers unless window.__sccCine is set. Under
// prefers-reduced-motion a calm version runs instead: no gate, no 3D, no camera moves, a few captions.
import type { App } from '../app';
import type { Hit, IntroVariant, Scene, Target } from './types';
import { allIntros } from './registry';
import { analyticsControl } from '../../analytics';
import { esc } from '../../format';
import { $, trapFocus } from '../dom';
import { automatedBrowser, reducedMotion, storeGet, storeSet } from '../prefs';
import { state } from '../../state';
import { MONSOON_LENS_KEY } from '../monsoon';
import { fmtYear, lonLatToXY } from '../v2data';

const SEEN_KEY = 'scc.intro.seen.v1';
let memSeen: string[] | null = null;

function parseIds(s: string | null): string[] | null {
  if (!s) return null;
  try { const v = JSON.parse(s); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : null; } catch { return null; }
}

/** ids already shown, oldest first (localStorage, else sessionStorage, else this page load) */
export function seenIntros(): string[] {
  let s = parseIds(storeGet(SEEN_KEY));
  if (!s) { try { s = parseIds(window.sessionStorage.getItem(SEEN_KEY)); } catch { /* blocked */ } }
  return s || memSeen || [];
}

function saveSeen(ids: string[]) {
  memSeen = ids;
  const v = JSON.stringify(ids);
  if (!storeSet(SEEN_KEY, v)) { try { window.sessionStorage.setItem(SEEN_KEY, v); } catch { /* page-load only */ } }
}

export function forgetIntros() {
  memSeen = null;
  storeSet(SEEN_KEY, null);
  try { window.sessionStorage.removeItem(SEEN_KEY); } catch { /* ignore */ }
}

/** choose the intro for this visit and remember it as shown */
export function pickIntro(force?: string | null): IntroVariant {
  const all = allIntros();
  const seen = seenIntros();
  const forced = force ? all.find((v) => v.id === force) : undefined;
  let v = forced;
  let keep = seen;
  if (!v) {
    const known = seen.filter((id) => all.some((x) => x.id === id));
    let pool = all.filter((x) => !known.includes(x.id));
    if (!pool.length) {
      // all seen: start over, but never with the one just shown
      keep = [];
      const last = seen[seen.length - 1];
      pool = all.filter((x) => x.id !== last);
      if (!pool.length) pool = all;
    }
    v = pool[Math.floor(Math.random() * pool.length)];
  }
  saveSeen([...keep.filter((id) => id !== v!.id), v.id]);
  return v;
}

export interface DirectorHooks {
  /** the shared 3D opener (tiles flip away, title, rolling counters); resolves when it is over */
  opener(): Promise<void>;
  /** end the opener at once (no-op when it is not running) */
  endOpener(): void;
  /** gold-hex finale at a screen point */
  burst(x: number, y: number): void;
  /** the visitor has seen (finished, skipped or taken over) an intro */
  markSeen(): void;
}

type Phase = 'idle' | 'gate' | 'opener' | 'film';
const INPUTS = ['pointerdown', 'wheel', 'keydown', 'touchstart'] as const;
const sleepMs = { title: 2200, fact: 2600, beat: 900, city: 4200, lens: 3200, monsoon: 4400, dwell: 420, fly: 1600, cta: 2600 };

export class IntroDirector {
  active = false;
  /** the intro playing now (or last played) */
  variant: IntroVariant | null = null;
  private phase: Phase = 'idle';
  private token = 0;
  private timers: number[] = [];
  private rafs = new Set<number>();
  private gate: HTMLElement | null = null;
  private gateRelease: (() => void) | null = null;
  private entered: Promise<void> | null = null;
  private enter: (() => void) | null = null;
  private openerP: Promise<void> | null = null;
  /** ends the continental-drift prologue at once (skip / hand-over); null when it is not playing */
  private driftEnd: (() => void) | null = null;
  private filmStarted = false;
  private cap: HTMLElement | null = null;
  private card: HTMLElement | null = null;
  private yearEl: HTMLElement | null = null;
  private done: (() => void) | null = null;
  private doneP: Promise<void> | null = null;
  private listening = false;
  /** the intro music is playing (stopIntro still due) */
  private music = false;
  private onInput = (e: Event) => this.input(e);

  constructor(private app: App, private hooks: DirectorHooks) {}

  /** gate + 3D opener allowed (not under reduced motion; automated browsers only with window.__sccCine) */
  cinematic(): boolean {
    return !reducedMotion() && (!automatedBrowser() || !!(window as unknown as { __sccCine?: boolean }).__sccCine);
  }

  /** put up the "Tap to enter" gate straight from the loading screen. false when there is no gate
   *  (reduced motion, automation): start() then plays without one. */
  prelude(force?: string | null): boolean {
    if (this.active || !this.cinematic()) return false;
    this.begin(force);
    this.showGate();
    return true;
  }

  /** play an intro (continues from prelude()); resolves when it is finished, skipped or handed over */
  start(force?: string | null): Promise<void> {
    if (this.active && this.filmStarted) return this.doneP || Promise.resolve();
    const a = this.app;
    a.hideWelcome();
    a.facts.hide(false);
    if (a.tour.active) { this.finish(false); return Promise.resolve(); }
    if (!this.active) this.begin(force);
    else if (force && this.variant?.id !== force) this.variant = pickIntro(force);
    this.filmStarted = true;
    const tok = this.token;
    this.buildCaption();
    void this.run(tok);
    return this.doneP!;
  }

  private begin(force?: string | null) {
    this.variant = pickIntro(force);
    this.active = true;
    this.filmStarted = false;
    this.token++;
    this.doneP = new Promise<void>((r) => { this.done = r; });
    document.body.classList.add('ob-on');
    this.listen();
  }

  private alive(tok: number) { return this.active && tok === this.token; }

  private async run(tok: number) {
    const v = this.variant!;
    if (reducedMotion()) { await this.calm(tok, v); return; }
    if (this.cinematic() && !this.entered) {
      // a replay started from a click / key (key I, "Replay the intro") can start the sound right away
      const ua = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
      if (ua?.isActive) this.go3(); else this.showGate();
    }
    if (this.entered) await this.entered;
    if (!this.alive(tok)) return;
    if (this.openerP) { this.phase = 'opener'; await this.openerP; }
    if (!this.alive(tok)) return;
    this.phase = 'film';
    document.body.classList.add('ix-film');
    if (this.cap) this.cap.hidden = false; // Skip (and the analytics opt-in) stay on screen for the whole film
    await this.plain(tok); // a replay starts from the plain map, whatever the visitor had open
    for (let k = 0; k < v.scenes.length; k++) {
      if (!this.alive(tok)) return;
      await this.scene(v.scenes[k], tok, v.scenes[k + 1], v.scenes[k - 1]);
    }
    if (!this.alive(tok)) return;
    // every film ends with the hand-over, even if its author forgot the CTA
    if (v.scenes[v.scenes.length - 1]?.kind !== 'cta') await this.scene({ kind: 'cta', kicker: 'Your turn', text: 'Click anything. Explore.' }, tok);
  }

  // ------------------------------------------------------------------ gate
  private showGate() {
    if (this.gate) return;
    this.phase = 'gate';
    this.entered = new Promise<void>((r) => { this.enter = r; });
    const g = document.createElement('div');
    g.className = 'ix-gate';
    g.setAttribute('role', 'dialog');
    g.setAttribute('aria-modal', 'true');
    g.setAttribute('aria-label', 'Intro');
    g.innerHTML = `<button type="button" class="ix-gate-go" aria-label="Tap to enter: play the intro with sound">
        <span class="ix-hex" aria-hidden="true"><i></i></span><span class="ix-gate-t">Tap to enter</span></button>
      <button type="button" class="ix-gate-skip ob-cap-skip" aria-label="Skip intro">Skip ›</button>`;
    document.body.appendChild(g);
    this.gate = g;
    const go = $('.ix-gate-go', g) as HTMLButtonElement;
    go.addEventListener('click', () => this.go3());
    ($('.ix-gate-skip', g) as HTMLElement).addEventListener('click', (e) => { e.stopPropagation(); this.finish(true, true); });
    this.gateRelease = trapFocus(g, go);
  }

  /** the gate was pressed (inside the gesture: unlock audio now), music + braam, then the opener */
  private go3() {
    if (!this.active || this.openerP || (this.phase !== 'gate' && this.phase !== 'idle')) return;
    const v = this.variant!;
    const s = this.app.sound;
    s.unlockNow();
    s.playIntro(v.music);
    this.music = true;
    s.hit('braam');
    if (!this.entered) this.entered = Promise.resolve();
    this.openerP = this.cinematic() ? this.playDrift() : Promise.resolve();
    this.phase = 'opener';
    const g = this.gate;
    this.gate = null;
    this.gateRelease?.();
    this.gateRelease = null;
    if (g) {
      g.classList.add('out');
      window.setTimeout(() => g.remove(), 900);
    }
    this.enter?.();
    this.enter = null;
  }

  // ------------------------------------------------------------------ input
  private listen() {
    if (this.listening) return;
    this.listening = true;
    for (const t of INPUTS) window.addEventListener(t, this.onInput, { capture: true, passive: true });
  }

  private unlisten() {
    if (!this.listening) return;
    this.listening = false;
    for (const t of INPUTS) window.removeEventListener(t, this.onInput, true);
  }

  private input(e: Event) {
    if (!this.active) return;
    const k = e.type === 'keydown' ? (e as KeyboardEvent).key : '';
    if (k === 'Escape') { this.finish(true, true); return; }
    const t = e.target as HTMLElement | null;
    // the Skip buttons and the analytics opt-in belong to the intro itself
    if (t?.closest?.('.ob-cap-skip, .analytics-control')) return;
    if (this.phase === 'gate') {
      // any key enters (the gate button itself handles clicks, Enter and Space)
      if (k && !/^(Tab|Shift|Control|Alt|Meta|CapsLock|m|M| |Enter)$/.test(k)) this.go3();
      return;
    }
    if (this.phase === 'opener' && this.driftEnd) {
      // during the drift prologue any key or touch skips to the film
      if (e.type === 'pointerdown' || e.type === 'touchstart' || (k && !/^(Tab|Shift|Control|Alt|Meta|CapsLock|m|M)$/.test(k))) this.driftEnd();
      return;
    }
    if (this.phase === 'opener') {
      // a key cuts the opener short; clicks are the opener's own (first opens, second ends)
      if (k && !/^(Tab|Shift|Control|Alt|Meta|CapsLock)$/.test(k)) this.hooks.endOpener();
      return;
    }
    if (!this.filmStarted && !this.gate) return; // prelude without a gate cannot happen; be safe
    // the visitor moved: hand the map over right where it is (that same touch/click must not also open a city)
    if (e.type === 'pointerdown' || e.type === 'touchstart') this.app.map.suppressTaps(600);
    this.finish(true, false);
  }

  // ------------------------------------------------------------------ end
  /** end the intro. `clean`: also put the map back to a plain overview (Skip / Esc) */
  finish(remember = true, clean = false) {
    if (!this.active) return;
    this.active = false;
    this.token++;
    this.phase = 'idle';
    this.filmStarted = false;
    if (remember) this.hooks.markSeen();
    this.unlisten();
    this.timers.forEach((t) => window.clearTimeout(t));
    this.timers = [];
    this.rafs.forEach((r) => cancelAnimationFrame(r));
    this.rafs.clear();
    this.hooks.endOpener();
    this.driftEnd?.();
    this.openerP = null;
    this.entered = null;
    this.enter?.();
    this.enter = null;
    this.gateRelease?.();
    this.gateRelease = null;
    this.gate?.remove();
    this.gate = null;
    this.card?.remove();
    this.card = null;
    this.yearEl?.remove();
    this.yearEl = null;
    this.untilt(false);
    const a = this.app;
    this.stopMusic(clean ? 1 : 1.5);
    if (a.eras.active) a.eras.stop();
    if (a.monsoon.active) a.monsoon.stop();
    if (clean) {
      if (a.panel) a.closePanels();
      if (state.lens || a.eras.active || a.monsoon.active) void a.setLens(null);
      void a.home(900);
    } else a.map.cancelAnim(); // hand over exactly where the camera is
    document.body.classList.remove('ob-on', 'ix-film', 'ix-title-on');
    this.cap?.remove();
    this.cap = null;
    const d = this.done;
    this.done = null;
    this.doneP = null;
    d?.();
  }

  // ------------------------------------------------------------------ drift prologue
  /** India breaks from Africa, races north and hits Asia (ui/intro/drift.ts, drawn in the map's own style);
   *  the real map waits underneath at the home view, which is exactly where the film ends */
  private async playDrift(): Promise<void> {
    let film: Awaited<ReturnType<typeof import('./drift').loadDrift>>;
    try {
      const { loadDrift } = await import('./drift');
      film = await loadDrift();
    } catch { return; } // the film is optional: no file, no prologue
    if (!this.active) return;
    const W = window.innerWidth, H = window.innerHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
    film.prepare?.(W, H, dpr);
    const a = this.app;
    if (a.panel) a.closePanels();
    if (state.lens) void a.setLens(null);
    void a.home(0);
    const c = document.createElement('canvas');
    c.className = 'ix-drift';
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
    c.setAttribute('aria-hidden', 'true');
    $('#app').appendChild(c); // same stacking context as the caption (z 65), which sits above it
    const ctx = c.getContext('2d')!;
    this.buildCaption();
    if (this.cap) this.cap.hidden = false;
    const ev = film.events as unknown as Record<string, number>;
    const cues: [number, string, Hit][] = [
      // hits only on the story's real beats (no scattered ticks or whooshes)
      [0.2, 'India sat beside Africa', 'none'],
      [ev.rift ?? 1.4, 'Then it broke away', 'none'],
      [ev.breakAway ?? 2.6, 'and raced north', 'none'],
      [ev.deccan ?? 4.6, 'Volcanoes flooded the Deccan', 'none'],
      [(ev.impact ?? 7.0) - 1.6, '', 'riser'], // sound only: the caption stays
      [ev.impact ?? 7.0, 'It hit Asia', 'braam'],
      [(ev.himalayaRise ?? 7.3) + 0.9, 'The Himalayas rose', 'boom'],
      [(ev.handoff ?? 11) - 1.7, 'You think you know this land?', 'none'],
    ];
    const handoff = ev.handoff ?? film.duration;
    const kicker = (t: number) => {
      const ma = Math.max(0, Math.ceil(film.maAt(t) / 10 - 0.05) * 10);
      return ma > 0 ? `About ${ma} million years ago` : 'Today';
    };
    return new Promise<void>((resolve) => {
      let t0: number | null = null;
      let k = 0;
      let done = false;
      const close = (fade: boolean) => {
        if (done) return;
        done = true;
        this.driftEnd = null;
        if (fade && !reducedMotion()) {
          c.classList.add('out');
          window.setTimeout(() => c.remove(), 700);
        } else c.remove();
        this.hideCaption();
        resolve();
      };
      this.driftEnd = () => close(false);
      this.frames((now) => {
        if (done || !this.active) { close(false); return false; }
        if (t0 === null) t0 = now;
        const t = (now - t0) / 1000;
        film.render(ctx, W, H, dpr, Math.min(t, film.duration));
        while (k < cues.length && t >= cues[k][0]) {
          const [, text, hit] = cues[k++];
          if (text) this.say(k < cues.length ? kicker(t) : '', text); // the last line stands alone
          this.hit(hit);
        }
        const kEl = this.cap ? $('.ob-cap-k', this.cap) as HTMLElement : null;
        if (kEl && k > 0 && k < cues.length) kEl.textContent = kicker(t);
        if (t >= handoff) { close(true); return false; }
        return true;
      });
    });
  }

  // ------------------------------------------------------------------ helpers
  private wait(ms: number): Promise<void> {
    return new Promise((r) => { this.timers.push(window.setTimeout(r, ms)); });
  }

  /** rAF loop until fn returns false (cancelled when the intro ends) */
  private frames(fn: (now: number) => boolean | void) {
    const step = (now: number) => {
      this.rafs.delete(id);
      if (fn(now) === false || !this.active) return;
      id = requestAnimationFrame(step);
      this.rafs.add(id);
    };
    let id = requestAnimationFrame(step);
    this.rafs.add(id);
  }

  private stopMusic(fadeSec: number) {
    if (!this.music) return;
    this.music = false;
    this.app.sound.stopIntro(fadeSec);
  }

  private hit(h?: Hit) { if (h && h !== 'none') this.app.sound.hit(h); }

  private buildCaption() {
    if (this.cap) return;
    const cap = document.createElement('div');
    cap.className = 'ob-cap ui';
    cap.setAttribute('role', 'status');
    cap.setAttribute('aria-live', 'polite');
    cap.innerHTML = `<div class="ob-cap-in"><span class="ob-cap-k"></span><span class="ob-cap-n"></span><b class="ob-cap-t"></b><span class="ob-cap-s"></span></div>
      <div class="ob-cap-side"><button type="button" class="ob-cap-skip" aria-label="Skip intro">Skip ›</button>${analyticsControl()}</div>`;
    cap.hidden = true;
    cap.classList.add('ix-blank');
    $('#app').appendChild(cap);
    this.cap = cap;
    ($('.ob-cap-skip', cap) as HTMLElement).onclick = (e) => { e.stopPropagation(); this.finish(true, true); };
  }

  /** caption for the current scene; flips in in 3D */
  private say(kicker: string | undefined, text: string, sub?: string, num?: string) {
    const cap = this.cap;
    if (!cap) return;
    cap.hidden = false;
    cap.classList.remove('ix-blank');
    const set = (sel: string, v?: string) => { const el = $(sel, cap) as HTMLElement; el.textContent = v || ''; el.hidden = !v; };
    set('.ob-cap-k', kicker);
    set('.ob-cap-n', num);
    set('.ob-cap-t', text);
    set('.ob-cap-s', sub);
    const inner = $('.ob-cap-in', cap) as HTMLElement;
    inner.classList.remove('in');
    void inner.offsetWidth;
    if (!reducedMotion()) inner.classList.add('in');
  }

  private hideCaption() { if (this.cap) $('.ob-cap-in', this.cap).classList.remove('in'); this.cap?.classList.add('ix-blank'); }
  private showCaption() { if (this.cap && $('.ob-cap-t', this.cap).textContent) this.cap.classList.remove('ix-blank'); }

  /** odometer: roll the caption number up to `to` */
  private roll(to: number, prefix: string, suffix: string, ms: number): Promise<void> {
    const el = this.cap ? $('.ob-cap-n', this.cap) as HTMLElement : null;
    const fmt = (n: number) => `${prefix}${Math.round(n).toLocaleString('en-US')}${suffix}`;
    if (!el) return Promise.resolve();
    if (reducedMotion() || ms <= 0) { el.textContent = fmt(to); return Promise.resolve(); }
    el.classList.add('rolling');
    return new Promise((resolve) => {
      let t0: number | null = null;
      this.frames((now) => {
        if (t0 === null) t0 = now;
        const u = Math.min(1, (now - t0) / ms);
        el.textContent = fmt(to * (1 - Math.pow(1 - u, 4)));
        if (u >= 1) { el.classList.remove('rolling'); resolve(); return false; }
        return true;
      });
    });
  }

  /** a short tabletop tilt of the map (CSS 3D on #map) */
  private tilt(on: boolean) {
    const m = document.getElementById('map');
    if (!m) return;
    if (on && !reducedMotion()) { m.classList.add('ix-tilting'); m.classList.add('ix-tilt'); } else m.classList.remove('ix-tilt');
  }

  private untilt(soft = true) {
    const m = document.getElementById('map');
    if (!m) return;
    m.classList.remove('ix-tilt');
    if (!soft) m.classList.remove('ix-tilting');
    else window.setTimeout(() => { if (!m.classList.contains('ix-tilt')) m.classList.remove('ix-tilting'); }, 1500);
  }

  /** fly the camera to a target; the target sits a little above the caption */
  private goTo(t: Target, ms: number): Promise<void> {
    const a = this.app, m = a.map, d = a.d;
    this.tilt(!!t.tilt);
    const lift = (z: number) => (m.H * 0.07) / z;
    if ('home' in t) return a.home(ms);
    if ('city' in t) {
      const c = a.findCity(t.city);
      if (!c) return Promise.resolve();
      const z = t.zoom ?? 2.6;
      return m.flyTo(c.x, c.y - lift(z), z, ms);
    }
    if ('lonlat' in t) {
      const [x, y] = lonLatToXY(d, t.lonlat[0], t.lonlat[1]);
      const z = t.zoom ?? 1.6;
      return m.flyTo(x, y - lift(z), z, ms);
    }
    if ('country' in t) {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let i = 0; i < d.n; i++) if (d.scope[i] && !d.water[i] && d.countryOf(i) === t.country) { x0 = Math.min(x0, d.x[i]); x1 = Math.max(x1, d.x[i]); y0 = Math.min(y0, d.y[i]); y1 = Math.max(y1, d.y[i]); }
      if (!Number.isFinite(x0)) return Promise.resolve();
      const freeH = Math.max(200, m.H - (m.W <= 820 ? 300 : 240));
      const z = Math.max(m.minS, Math.min(4, (m.W * 0.8) / (x1 - x0 + 80), (freeH * 0.85) / (y1 - y0 + 80)));
      return m.flyTo((x0 + x1) / 2, (y0 + y1) / 2 - lift(z), z, ms);
    }
    return Promise.resolve();
  }

  /** back to the plain political map (no lens, no history, no monsoon, no panel) */
  private async plain(tok: number) {
    const a = this.app;
    if (a.panel) a.closePanels();
    if (state.lens || a.eras.active || a.monsoon.active) await a.setLens(null);
    if (!this.alive(tok)) return;
  }

  private lensKnown(key: string) {
    return key === 'history' || key === MONSOON_LENS_KEY || this.app.d.lenses.some((l) => l.key === key);
  }

  // ------------------------------------------------------------------ scenes
  private async scene(sc: Scene, tok: number, next?: Scene, prev?: Scene): Promise<void> {
    const a = this.app;
    // monsoon and history show the whole land, unless the scene before framed a place on purpose
    const framed = prev?.kind === 'fly';
    const alive = () => this.alive(tok);
    switch (sc.kind) {
      case 'title': {
        // cut to black, one huge line; under the black the map gets ready for the next scene
        this.hideCaption();
        document.body.classList.add('ix-title-on');
        const card = document.createElement('div');
        card.className = 'ix-title';
        card.setAttribute('role', 'status');
        card.innerHTML = `${sc.kicker ? `<div class="ix-title-k">${esc(sc.kicker)}</div>` : ''}<div class="ix-title-t">${esc(sc.text)}</div>`;
        document.body.appendChild(card);
        this.card?.remove();
        this.card = card;
        this.hit(sc.hit);
        const ms = sc.ms ?? sleepMs.title;
        await this.plain(tok); if (!alive()) return;
        this.untilt();
        const nt = next && ('at' in next && next.at ? next.at : next.kind === 'fly' ? next.to : null);
        if (nt) void this.goTo({ ...nt, tilt: false } as Target, 0);
        await this.wait(ms); if (!alive()) return;
        card.classList.add('out');
        document.body.classList.remove('ix-title-on');
        this.showCaption();
        this.timers.push(window.setTimeout(() => { card.remove(); if (this.card === card) this.card = null; }, 450));
        return;
      }
      case 'fact': {
        // facts and bursts keep the map as the previous scene left it (a lens, a year, a month)
        if (a.panel) a.closePanels();
        this.showCaption();
        const ms = sc.ms ?? sleepMs.fact;
        const fly = sc.at ? this.goTo(sc.at, Math.max(700, Math.min(1800, ms * 0.55))) : Promise.resolve();
        if (sc.count) {
          const c = sc.count;
          this.say(sc.kicker, sc.text, sc.sub, `${c.prefix || ''}0${c.suffix || ''}`);
          // a riser / whoosh leads into the roll; any other hit lands with the number, on the beat
          const lead = sc.hit === 'riser' || sc.hit === 'whoosh';
          if (lead) this.hit(sc.hit);
          const rollMs = Math.min(1500, ms * 0.5);
          await this.roll(c.to, c.prefix || '', c.suffix || '', rollMs); if (!alive()) return;
          if (!lead) this.hit(sc.hit);
          await this.wait(Math.max(400, ms - rollMs));
        } else {
          this.say(sc.kicker, sc.text, sc.sub);
          this.hit(sc.hit);
          await this.wait(ms);
        }
        if (!alive()) return;
        await Promise.race([fly, this.wait(1200)]);
        if (!alive()) return;
        if (sc.at?.tilt) this.untilt();
        return;
      }
      case 'burst': {
        if (a.panel) a.closePanels();
        this.showCaption();
        const beat = sc.beatMs ?? sleepMs.beat;
        for (let k = 0; k < sc.facts.length; k++) {
          const f = sc.facts[k];
          this.say(`${k + 1} / ${sc.facts.length}`, f.text, f.sub);
          this.hit(k === 0 ? sc.hit : 'tick');
          if (f.at) void this.goTo(f.at, Math.max(300, beat * 0.8));
          await this.wait(beat); if (!alive()) return;
        }
        this.untilt();
        return;
      }
      case 'city': {
        const c = a.findCity(sc.city);
        if (!c) return;
        await this.plain(tok); if (!alive()) return;
        this.showCaption();
        this.untilt();
        this.say(sc.kicker, sc.text || c.name + (c.epithet ? ` · ${c.epithet}` : ''));
        this.hit(sc.hit);
        void a.spotlightCity(c, 1600);
        await this.wait(500); if (!alive()) return;
        await a.openCity(c.id); if (!alive()) return;
        await this.wait(Math.max(800, (sc.ms ?? sleepMs.city) - 500)); if (!alive()) return;
        a.closePanels();
        return;
      }
      case 'lens': {
        if (!this.lensKnown(sc.lens)) return;
        if (a.panel) a.closePanels();
        this.showCaption();
        this.say(sc.kicker, sc.text);
        this.hit(sc.hit);
        const fly = sc.at ? this.goTo(sc.at, 1100) : Promise.resolve();
        await a.setLens(sc.lens); if (!alive()) return;
        await this.wait(sc.ms ?? sleepMs.lens); if (!alive()) return;
        await Promise.race([fly, this.wait(1000)]); if (!alive()) return;
        if (sc.at?.tilt) this.untilt();
        return;
      }
      case 'monsoon': {
        if (!(await a.monsoon.ensure()) || !alive()) return;
        if (a.panel) a.closePanels();
        this.showCaption();
        this.untilt();
        const from = Math.max(1, Math.min(12, Math.round(sc.from ?? 5))), to = Math.max(1, Math.min(12, Math.round(sc.to ?? 9)));
        const months: number[] = [];
        for (let m = from; months.length < 12; m = (m % 12) + 1) { months.push(m); if (m === to) break; }
        this.say(sc.kicker, sc.text);
        this.hit(sc.hit);
        if (!framed) void a.home(1000);
        a.monsoon.setMonth(months[0], 0);
        await a.setLens(MONSOON_LENS_KEY); if (!alive()) return;
        if (!a.monsoon.active) return;
        const per = Math.max(250, (sc.ms ?? sleepMs.monsoon) / months.length);
        for (let k = 0; k < months.length; k++) {
          if (k) a.monsoon.setMonth(months[k], Math.min(320, per * 0.45));
          await this.wait(per); if (!alive()) return;
        }
        return;
      }
      case 'history': {
        if (!a.historyAvailable) return;
        if (a.panel) a.closePanels();
        this.showCaption();
        this.untilt();
        await a.eras.setYear(sc.from); if (!alive()) return;
        const ys = a.eras.years;
        if (!a.eras.active || !ys.length) return;
        const kFrom = a.eras.nearest(sc.from), kTo = a.eras.nearest(sc.to ?? ys[ys.length - 1]);
        const dir = kTo >= kFrom ? 1 : -1;
        const seq: number[] = [];
        for (let k = kFrom; ; k += dir) { seq.push(ys[k]); if (k === kTo) break; }
        this.say(sc.kicker, sc.text);
        this.hit(sc.hit);
        if (!framed) void a.home(900);
        const dwell = Math.max(60, sc.dwell ?? sleepMs.dwell);
        // the big year counter rolls between snapshot years
        const yel = document.createElement('div');
        yel.className = 'ix-year';
        yel.setAttribute('aria-hidden', 'true');
        document.body.appendChild(yel);
        this.yearEl?.remove();
        this.yearEl = yel;
        const show = (y: number) => { yel.textContent = fmtYear(Math.round(y), { era: true }); };
        show(seq[0]);
        // one clock for the map and the counter: snapshots are skipped when the frame rate drops, so the
        // scene keeps its length; the counter rolls to the next year during the last third of each dwell
        await new Promise<void>((resolve) => {
          let t0: number | null = null, shown = 0;
          this.frames((now) => {
            if (t0 === null) t0 = now;
            const f = (now - t0) / dwell;
            const k = Math.min(seq.length - 1, Math.floor(f));
            if (k !== shown) { shown = k; void a.eras.setYear(seq[k]); }
            if (k >= seq.length - 1) { show(seq[k]); resolve(); return false; }
            const u = f - k, e = u < 0.66 ? 0 : (u - 0.66) / 0.34;
            show(seq[k] + (seq[k + 1] - seq[k]) * e * e * (3 - 2 * e));
            return true;
          });
        });
        if (!alive()) return;
        await this.wait(Math.max(900, dwell * 2)); if (!alive()) return;
        yel.classList.add('out');
        this.timers.push(window.setTimeout(() => { yel.remove(); if (this.yearEl === yel) this.yearEl = null; }, 500));
        return;
      }
      case 'fly': {
        this.showCaption();
        const ms = sc.ms ?? sleepMs.fly;
        await Promise.race([this.goTo(sc.to, ms), this.wait(ms + 400)]); if (!alive()) return;
        if (sc.to.tilt) { await this.wait(300); if (!alive()) return; this.untilt(); }
        return;
      }
      case 'cta': {
        await this.plain(tok); if (!alive()) return;
        this.showCaption();
        this.untilt();
        void a.home(1100);
        this.say(sc.kicker ?? 'Your turn', sc.text);
        this.stopMusic(2.5);
        if (!reducedMotion()) this.hooks.burst(window.innerWidth / 2, window.innerHeight * 0.5);
        await this.wait(sc.ms ?? sleepMs.cta); if (!alive()) return;
        this.finish(true);
        return;
      }
    }
  }

  /** prefers-reduced-motion: a few captions over the still map, then the hand-over (~10 s) */
  private async calm(tok: number, v: IntroVariant) {
    const lines: [string | undefined, string, string?][] = [];
    for (const sc of v.scenes) {
      if (lines.length >= 3) break;
      switch (sc.kind) {
        case 'title': lines.push([sc.kicker, sc.text]); break;
        case 'fact': lines.push([sc.kicker, sc.text, sc.count ? `${sc.count.prefix || ''}${sc.count.to.toLocaleString('en-US')}${sc.count.suffix || ''}` : undefined]); break;
        case 'burst': if (sc.facts[0]) lines.push([undefined, sc.facts[0].text]); break;
        case 'city': { const c = this.app.findCity(sc.city); if (c) lines.push([sc.kicker, sc.text || c.name]); break; }
        case 'lens': case 'monsoon': case 'history': lines.push([sc.kicker, sc.text]); break;
        default: break;
      }
    }
    for (const [k, t, n] of lines) {
      if (!this.alive(tok)) return;
      this.say(k, t, undefined, n);
      await this.wait(2400);
    }
    if (!this.alive(tok)) return;
    const cta = v.scenes.find((s): s is Extract<Scene, { kind: 'cta' }> => s.kind === 'cta');
    this.say(cta?.kicker ?? 'Your turn', cta?.text ?? 'Click anything. Explore.');
    await this.wait(2200);
    if (!this.alive(tok)) return;
    this.finish(true);
  }
}
