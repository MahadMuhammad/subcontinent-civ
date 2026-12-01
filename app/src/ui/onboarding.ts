// First-screen intro on every visit ("onboarding"): one of several self-running films (ui/intro/), played by
// the IntroDirector — a "Tap to enter" gate, suspense music and hits, the shared cinematic 3D opener (below:
// 3D title, rolling counters, hex tiles flipping away as the tilted map swoops flat), then scenes that drive
// the real map with one caption each. The visitor's first touch, click, scroll or key hands the map over at
// once; Esc or "Skip" end it and return to a clean map. Which intro: see ui/intro/director.ts.
// Seen-flag (has seen at least one): localStorage 'scc.onboarded.v1' (falls back to sessionStorage, then to
// this page load). "Replay intro": Civilopedia → About, key I, civ.startOnboarding(id?).
import type { App } from './app';
import { esc } from '../format';
import { storeGet, storeSet } from './prefs';
import { IntroDirector, forgetIntros } from './intro/director';
import { allIntros } from './intro/registry';
import './onboarding.css';

const KEY = 'scc.onboarded.v1';
let sessionSeen = false;

export class Onboarding {
  private director: IntroDirector;
  private cine: HTMLElement | null = null;
  private cineEnd: (() => void) | null = null;

  constructor(private app: App) {
    this.director = new IntroDirector(app, {
      opener: () => this.opener(),
      endOpener: () => this.cineEnd?.(),
      burst: (x, y) => this.burst(x, y),
      markSeen: () => this.markSeen(),
    });
  }

  /** an intro is on screen (gate, opener or film) */
  get active(): boolean { return this.director.active; }

  /** id of the intro playing now, else the one played last in this page (null: none yet) */
  get intro(): string | null { return this.director.variant?.id ?? null; }

  /** every intro id that can play */
  get intros(): string[] { return allIntros().map((v) => v.id); }

  /** this browser has finished (or skipped) at least one intro */
  get seen(): boolean {
    if (sessionSeen || storeGet(KEY) === '1') return true;
    try { return window.sessionStorage.getItem(KEY) === '1'; } catch { return false; }
  }

  private markSeen() {
    sessionSeen = true;
    if (!storeSet(KEY, '1')) { try { window.sessionStorage.setItem(KEY, '1'); } catch { /* page-load only */ } }
  }

  /** forget that any intro was seen (and which ones) */
  reset() {
    sessionSeen = false;
    storeSet(KEY, null);
    try { window.sessionStorage.removeItem(KEY); } catch { /* ignore */ }
    forgetIntros();
  }

  /** put the "Tap to enter" gate up straight from the loading screen; start() then continues from it.
   *  Returns false when there is no gate (reduced motion, automation). `id` forces an intro. */
  prelude(id?: string | null): boolean {
    return this.director.prelude(id);
  }

  /** run an intro (`id` forces one); resolves when it is finished, skipped or handed over */
  start(id?: string | null): Promise<void> {
    if (this.app.tour.active) return Promise.resolve();
    return this.director.start(id);
  }

  /** end the intro. `clean`: also put the map back to a plain overview (Skip / Esc) */
  finish(remember = true, clean = false) {
    this.director.finish(remember, clean);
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
    if (!this.director.cinematic()) return Promise.resolve();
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
      ['people', Math.round(pop), ''], ['cities over 100,000 people', a.d.cities.length, ''], ['years of history', +years || 4000, '+'],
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
