// First-screen intro on a first visit ("onboarding"): one of several self-running films (ui/intro/), played by
// the IntroDirector — an "Enter · best with sound" gate, the continental-drift prologue, suspense music and
// hits, then scenes that drive the real map with one caption each, ending on the search box ("Find your
// city"). The visitor's first touch, click, scroll or key hands the map over at once; Esc or "Skip" end it and
// return to a clean map. Which intro: see ui/intro/director.ts.
// Returning visitors (seen-flag set, or a film in the seen list) land straight on the map with the "Today"
// card (ui/today.ts), whose "Watch a film you haven't seen" calls playUnseen().
// Seen-flag (has seen at least one): localStorage 'scc.onboarded.v1' (falls back to sessionStorage, then to
// this page load). "Replay intro": Civilopedia → About, key I, civ.startOnboarding(id?).
import type { App } from './app';
import { storeGet, storeSet } from './prefs';
import { IntroDirector, forgetIntros, introProgress, seenIntros } from './intro/director';
import { allIntros } from './intro/registry';
import './onboarding.css';

const KEY = 'scc.onboarded.v1';
let sessionSeen = false;

export class Onboarding {
  private director: IntroDirector;

  constructor(private app: App) {
    this.director = new IntroDirector(app, {
      burst: (x, y) => this.burst(x, y),
      markSeen: () => this.markSeen(),
    });
  }

  /** an intro is on screen (gate, prologue or film) */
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

  /** this browser has been here before: it saw (or skipped) an intro, or has films in its seen list */
  get returning(): boolean { return this.seen || seenIntros().length > 0; }

  /** films seen in the current round, of all registered films */
  get progress(): { seen: number; total: number } { return introProgress(); }

  /** "Watch a film you haven't seen": an unseen film (a new round once all are seen), no gate and no drift
   *  prologue. Call it from a click or key press, so the music may start. */
  playUnseen(): Promise<void> {
    if (this.app.tour.active || this.director.active) return Promise.resolve();
    return this.director.start(null, { prologue: false });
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

  /** put the gate up straight from the loading screen; start() then continues from it.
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

  /** finale: a ring and a shower of gold hexes bursting out in 3D (from the search box: the next step) */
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
