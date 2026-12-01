// First-run intro: no tasks, no buttons to press. A cinematic opener (3D title, rolling counters, hex
// tiles flipping away as the tilted map swoops flat), then the map shows itself off on its own: it
// spotlights a city, repaints the land, lets the monsoon sweep in and runs four centuries of history,
// with one short caption per scene. The visitor's first touch, click, scroll or key hands the map over
// at once (the demo just stops where it is). Esc or "Skip" end it and return to a clean map.
// Seen-flag: localStorage 'scc.onboarded.v1' (falls back to sessionStorage, then to this page load).
// "Replay intro": Civilopedia → About, key I, civ.startOnboarding().
import type { App } from './app';
import { analyticsControl } from '../analytics';
import type { City } from '../types';
import { esc } from '../format';
import { $ } from './dom';
import { automatedBrowser, reducedMotion, storeGet, storeSet } from './prefs';
import { state } from '../state';
import { MONSOON_LENS_KEY } from './monsoon';
import './onboarding.css';

const KEY = 'scc.onboarded.v1';
let sessionSeen = false;

export class Onboarding {
  active = false;
  private done: (() => void) | null = null;
  private cine: HTMLElement | null = null;
  private cineEnd: (() => void) | null = null;
  private openerP: Promise<void> | null = null;
  private cap: HTMLElement | null = null;
  private token = 0;
  private timers: number[] = [];
  private onInput = (e: Event) => this.interrupt(e);

  constructor(private app: App) {}

  /** this browser has finished (or skipped) the intro */
  get seen(): boolean {
    if (sessionSeen || storeGet(KEY) === '1') return true;
    try { return window.sessionStorage.getItem(KEY) === '1'; } catch { return false; }
  }

  private markSeen() {
    sessionSeen = true;
    if (!storeSet(KEY, '1')) { try { window.sessionStorage.setItem(KEY, '1'); } catch { /* page-load only */ } }
  }

  reset() {
    sessionSeen = false;
    storeSet(KEY, null);
    try { window.sessionStorage.removeItem(KEY); } catch { /* ignore */ }
  }

  /** start the cinematic opener early (from the loading screen); start() then continues from it.
   *  Returns false when there is no opener (reduced motion, automation). */
  prelude(): boolean {
    if (!this.cinematic()) return false;
    this.openerP = this.opener();
    return true;
  }

  private cinematic(): boolean {
    return !reducedMotion() && (!automatedBrowser() || !!(window as unknown as { __sccCine?: boolean }).__sccCine);
  }

  /** run the intro; resolves when it is finished or handed over */
  start(): Promise<void> {
    if (this.active) return Promise.resolve();
    this.app.hideWelcome();
    this.app.facts.hide(false);
    if (this.app.tour.active) return Promise.resolve();
    this.active = true;
    const tok = ++this.token;
    document.body.classList.add('ob-on');
    const cap = document.createElement('div');
    cap.className = 'ob-cap ui';
    cap.setAttribute('role', 'status');
    cap.innerHTML = `<div class="ob-cap-in"><span class="ob-cap-k"></span><b class="ob-cap-t"></b></div>
      <div class="ob-cap-side"><button type="button" class="ob-cap-skip" aria-label="Skip intro">Skip ›</button>${analyticsControl()}</div>`;
    cap.hidden = true;
    $('#app').appendChild(cap);
    this.cap = cap;
    ($('.ob-cap-skip', cap) as HTMLElement).onclick = (e) => { e.stopPropagation(); this.finish(true, true); };
    const p = new Promise<void>((r) => { this.done = r; });
    const op = this.openerP || this.opener();
    this.openerP = null;
    void op.then(() => {
      if (!this.active || tok !== this.token) return;
      // from here on, the visitor's first move takes over
      for (const t of ['pointerdown', 'wheel', 'keydown', 'touchstart']) window.addEventListener(t, this.onInput, { capture: true, passive: true });
      void this.demo(tok);
    });
    return p;
  }

  /** end the intro. `clean`: also put the map back to a plain overview (Skip / Esc / the demo's own end) */
  finish(remember = true, clean = false) {
    if (!this.active) return;
    this.active = false;
    this.token++;
    if (remember) this.markSeen();
    for (const t of ['pointerdown', 'wheel', 'keydown', 'touchstart']) window.removeEventListener(t, this.onInput, true);
    this.timers.forEach((t) => window.clearTimeout(t));
    this.timers = [];
    this.cineEnd?.();
    const a = this.app;
    if (a.eras.active) a.eras.stop();
    if (a.monsoon.active) a.monsoon.stop();
    if (!clean) a.map.cancelAnim(); // hand over exactly where the camera is
    if (clean) {
      if (a.panel) a.closePanels();
      if (state.lens) void a.setLens(null);
      void a.home(900);
    }
    document.body.classList.remove('ob-on');
    this.cap?.remove();
    this.cap = null;
    const d = this.done;
    this.done = null;
    d?.();
  }

  /** the visitor moved: hand the map over right where it is (Esc = skip and tidy up) */
  private interrupt(e: Event) {
    if (!this.active) return;
    // the Skip button and the analytics opt-in belong to the intro itself
    if ((e.target as HTMLElement | null)?.closest?.('.ob-cap-skip, .analytics-control')) return;
    const esc = e.type === 'keydown' && (e as KeyboardEvent).key === 'Escape';
    this.finish(true, esc);
  }

  private wait(ms: number): Promise<void> {
    return new Promise((r) => { this.timers.push(window.setTimeout(r, ms)); });
  }

  /** caption for the current scene; flips in in 3D */
  private say(kicker: string, title: string) {
    const cap = this.cap;
    if (!cap) return;
    cap.hidden = false;
    ($('.ob-cap-k', cap) as HTMLElement).textContent = kicker;
    ($('.ob-cap-t', cap) as HTMLElement).textContent = title;
    const inner = $('.ob-cap-in', cap) as HTMLElement;
    inner.classList.remove('in');
    void inner.offsetWidth;
    if (!reducedMotion()) inner.classList.add('in');
    this.app.sound.fx('whoosh');
  }

  /** the self-running demo: ~20 s, every step checks it is still wanted */
  private async demo(tok: number) {
    const a = this.app;
    const alive = () => this.active && tok === this.token;
    const pick = (): City | undefined => a.findCity('Lahore') || [...a.d.cities].sort((p, q) => (q.size || 0) - (p.size || 0))[0];
    // 1. a city steps into the spotlight
    const c = pick();
    if (c) {
      this.say('Every city has a story', c.name + (c.epithet ? ` · ${c.epithet}` : ''));
      void a.spotlightCity(c, 1600);
      await this.wait(500); if (!alive()) return;
      await a.openCity(c.id);
      await this.wait(4200); if (!alive()) return;
      a.closePanels();
    }
    // 2. the land repainted
    if (a.d.lenses.some((l) => l.key === 'religion')) {
      void a.home(1100);
      await this.wait(500); if (!alive()) return;
      this.say('Repaint the whole land', 'Who prays where');
      await a.setLens('religion');
      await this.wait(3000); if (!alive()) return;
    }
    // 3. the monsoon sweeps in
    if (a.d.lenses.some((l) => l.key === MONSOON_LENS_KEY) || document.querySelector(`[data-lens="${MONSOON_LENS_KEY}"]`)) {
      this.say('Watch a year of rain', 'The monsoon sweeps in');
      await a.setLens(MONSOON_LENS_KEY);
      if (!alive()) return;
      if (a.monsoon.active) void a.monsoon.play({ msPerMonth: 420, loops: 1, from: 4 });
      await this.wait(4400); if (!alive()) return;
      if (a.monsoon.active) a.monsoon.stop();
    }
    // 4. centuries of history in seconds
    if (a.historyAvailable) {
      this.say(`${this.yearsText()} of empires`, 'Watch them rise and fall');
      const run = a.eras.play({ from: 1500, dwell: 420 });
      await Promise.race([run, this.wait(8000)]);
      if (!alive()) return;
      await this.wait(900); if (!alive()) return;
    }
    // 5. over to the visitor
    if (state.lens) await a.setLens(null);
    if (!alive()) return;
    void a.home(1100);
    this.say('Your turn', 'Click anything. Explore.');
    if (!reducedMotion()) this.burst(window.innerWidth / 2, window.innerHeight * 0.5);
    await this.wait(2600); if (!alive()) return;
    this.finish(true);
  }

  private yearsText(): string {
    const from = this.app.historyFrom;
    if (from == null) return '4,000 years';
    const n = Math.floor((new Date().getFullYear() - from) / 1000) * 1000; // "4,000 years", as on the opener's counter
    return `${n.toLocaleString('en-US')} years`;
  }

  /** cinematic opener (~3.8 s, click or any key skips): the map lies tilted under a mosaic of dark hex tiles,
   *  the title drops in letter by letter in 3D, three counters roll up, then the tiles flip away from the
   *  centre while the map swoops flat. Skipped under reduced motion and in automated browsers. */
  private opener(): Promise<void> {
    if (!this.cinematic()) return Promise.resolve();
    const a = this.app;
    const W = window.innerWidth, H = window.innerHeight;
    const tw = W <= 600 ? 58 : 86, th = tw * 1.1547;
    const cols = Math.ceil(W / tw) + 2, rows = Math.ceil(H / (th * 0.75)) + 2;
    const cx = W / 2, cy = H * 0.48, maxD = Math.hypot(W, H) / 2;
    const tiles: string[] = [];
    for (let r = -1; r < rows; r++) {
      for (let c = -1; c < cols; c++) {
        const x = c * tw + (r & 1 ? tw / 2 : 0), y = r * th * 0.75;
        const d = Math.hypot(x - cx, y - cy) / maxD;
        tiles.push(`<i style="left:${x.toFixed(0)}px;top:${y.toFixed(0)}px;--d:${(d * 0.75 + Math.random() * 0.12).toFixed(3)}s"></i>`);
      }
    }
    const pop = a.d.meta.totals?.ALL?.pop || 0;
    const years = this.yearsText().replace(/\D/g, '');
    const letters = (t: string, i0: number) => [...t].map((ch, k) => `<span style="--i:${i0 + k}">${ch === ' ' ? '&nbsp;' : esc(ch)}</span>`).join('');
    const stats: [string, number, string][] = [
      ['people', Math.round(pop), ''], ['cities', a.d.cities.length, ''], ['years of history', +years || 4000, '+'],
    ];
    const el = document.createElement('div');
    el.className = 'ob-cine';
    el.setAttribute('role', 'presentation');
    el.style.setProperty('--tw', `${tw}px`);
    el.style.setProperty('--th', `${th.toFixed(1)}px`);
    el.innerHTML = `<div class="ob-tiles">${tiles.join('')}</div>
      <div class="ob-hero"><div class="ob-kick">Seven nations · one map</div>
        <div class="ob-title ob-shine">${letters('Subcontinent ', 0)}<b>${letters('Civ', 13)}</b></div>
        <div class="ob-stats">${stats.map(([l, , suf], k) => `<div class="ob-stat" style="--at:${(1.0 + k * 0.32).toFixed(2)}s"><span class="v" data-k="${k}">0${suf}</span><span class="l">${esc(l)}</span></div>`).join('')}</div></div>
      <div class="ob-hint">Click to skip</div>`;
    document.body.appendChild(el);
    this.cine = el;
    const map = document.getElementById('map');
    map?.classList.add('ob-tilt');
    const sound = a.sound;
    sound.fx('whoosh');
    const timers: number[] = [];
    const at = (ms: number, f: () => void) => { timers.push(window.setTimeout(f, ms)); };
    // counters roll up (ease-out), each landing with a chime
    let raf = 0;
    const t0 = performance.now();
    const vals = [...el.querySelectorAll<HTMLElement>('.ob-stat .v')];
    const roll = (now: number) => {
      stats.forEach(([, to, suf], k) => {
        const start = 1000 + k * 320, dur = 1100;
        const u = Math.max(0, Math.min(1, (now - t0 - start) / dur));
        const e = 1 - Math.pow(1 - u, 4);
        vals[k].textContent = Math.round(to * e).toLocaleString('en-US') + (u >= 1 ? suf : '');
      });
      if (now - t0 < 3000) raf = requestAnimationFrame(roll);
    };
    raf = requestAnimationFrame(roll);
    stats.forEach((_, k) => at(1000 + k * 320 + 1100, () => sound.fx('chime')));
    at(400, () => sound.fx('bell'));
    return new Promise<void>((resolve) => {
      let ended = false;
      const open = () => {
        if (el.classList.contains('open')) return;
        el.classList.add('open');
        sound.fx('whoosh');
        if (map) { map.classList.add('ob-untilt'); map.classList.remove('ob-tilt'); }
        at(1750, end);
      };
      const end = () => {
        if (ended) return;
        ended = true;
        timers.forEach((t) => window.clearTimeout(t));
        cancelAnimationFrame(raf);
        el.remove();
        map?.classList.remove('ob-tilt', 'ob-untilt');
        if (this.cine === el) { this.cine = null; this.cineEnd = null; }
        resolve();
      };
      this.cineEnd = end;
      // a click opens straight away (and a second click ends the swoop)
      el.addEventListener('click', () => { if (el.classList.contains('open')) end(); else open(); });
      at(3500, open);
    });
  }

  /** finale: a ring and a shower of gold hexes bursting out in 3D from the last button */
  private burst(x: number, y: number) {
    const b = document.createElement('div');
    b.className = 'ob-burst';
    b.style.left = `${x}px`;
    b.style.top = `${y}px`;
    const n = window.innerWidth <= 600 ? 28 : 44;
    const parts = ['<b></b>'];
    for (let k = 0; k < n; k++) {
      const ang = (k / n) * Math.PI * 2 + Math.random() * 0.4, dist = 120 + Math.random() * 260;
      parts.push(`<i style="--x:${(Math.cos(ang) * dist).toFixed(0)}px;--y:${(Math.sin(ang) * dist - 60).toFixed(0)}px;--z:${(Math.random() * 360 - 60).toFixed(0)}px;--rx:${(Math.random() * 720 - 360).toFixed(0)}deg;--ry:${(Math.random() * 720 - 360).toFixed(0)}deg;--s:${(0.6 + Math.random() * 0.9).toFixed(2)};--dl:${(Math.random() * 0.08).toFixed(2)}s"></i>`);
    }
    b.innerHTML = parts.join('');
    document.body.appendChild(b);
    this.app.sound.fx('chime');
    window.setTimeout(() => b.remove(), 1600);
  }

}
