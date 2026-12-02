// Plays one IntroVariant (ui/intro/types.ts) on the real map: a "Enter · best with sound" gate (browsers only
// allow sound after a gesture), the continental-drift prologue (ui/intro/drift.ts), the intro music and its hits,
// then the scenes with one caption each, and a hand-over that ends on one obvious next action (the search box:
// "Find your city"). The visitor's first click, drag, scroll, touch or key hands the map over right where it is;
// Skip / Esc end the intro and return to a clean map. Every async step re-checks a token, so a stopped intro
// never touches the map again.
//
// Timeline: prelude() puts the gate up straight from the loading screen and starts loading + preparing the
// drift film behind it. The tap (go3) unlocks audio and starts the music; the gate stays up (pulsing) until the
// film's first frame is drawn underneath, then crossfades into it — the live app never shows through. The film
// is given FILM_WAIT_MS to arrive; after that (or if it fails) the prologue is skipped. The film clock advances
// by capped steps, so a slow device or a background tab plays slower instead of skipping story, and captions
// are queued so each stays up long enough to read. While the prologue and the film play, the app's controls are
// hidden (body.ix-film) except Skip and the sound button; they fade back in at the hand-over.
//
// Selection: localStorage 'scc.intro.seen.v1' = ids already shown (oldest first). First visit: a random
// intro. Returning visitors get no intro on load (main.ts); the "Today" card (ui/today.ts) offers "Watch a
// film you haven't seen", which plays a random one not seen yet, straight away and without the gate or the
// drift prologue (the click is the gesture sound needs); once all have been seen the list starts over (never
// with the one just shown). An intro counts as seen when its film starts (skipping at the gate burns nothing).
// Intros whose data failed to load (History: eras.json, Monsoon: monsoon.json) are not picked.
// `?intro=<id>` (main.ts) or civ.startOnboarding(id) force one; `?intro=any` forces the gate and an unseen one.
//
// No gate (no sound is possible anyway) in automated browsers unless window.__sccCine is set. Under
// prefers-reduced-motion a calm version runs instead: no gate, no prologue, no camera moves, a few captions.
import type { App } from '../app';
import type { Drift } from './drift';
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

/** the optional data an intro cannot do without */
function needs(v: IntroVariant): { history: boolean; monsoon: boolean } {
  let history = false, monsoon = false;
  for (const s of v.scenes) {
    if (s.kind === 'history' || (s.kind === 'lens' && s.lens === 'history')) history = true;
    if (s.kind === 'monsoon' || (s.kind === 'lens' && s.lens === MONSOON_LENS_KEY)) monsoon = true;
  }
  return { history, monsoon };
}

/** false when a file the intro needs is known to have failed (eras.json / monsoon.json); unknown counts as fine */
export function introPlayable(app: App, v: IntroVariant): boolean {
  const n = needs(v);
  return !(n.history && app.historyAvailable === false) && !(n.monsoon && app.monsoon.available === false);
}

/** choose the intro for this visit (`ok` filters out ones that cannot play). Nothing is remembered here:
 *  markIntroSeen() does that once the film really starts. */
export function pickIntro(force?: string | null, ok: (v: IntroVariant) => boolean = () => true): IntroVariant {
  const all = allIntros();
  const forced = force ? all.find((v) => v.id === force) : undefined;
  if (forced) return forced;
  const playable = all.filter(ok);
  const cands = playable.length ? playable : all;
  const seen = seenIntros();
  let pool = cands.filter((x) => !seen.includes(x.id));
  if (!pool.length) {
    // all seen: start over, but never with the one just shown
    const last = seen[seen.length - 1];
    pool = cands.filter((x) => x.id !== last);
    if (!pool.length) pool = cands;
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

/** how many of the registered films this browser has seen in the current round (for "3 of 11 seen") */
export function introProgress(): { seen: number; total: number } {
  const all = allIntros();
  const seen = new Set(seenIntros().filter((x) => all.some((v) => v.id === x)));
  return { seen: seen.size, total: all.length };
}

/** remember an intro as shown (moves it to the end). Showing one again after every intro has been seen
 *  starts a new round. */
export function markIntroSeen(id: string) {
  const all = allIntros();
  const seen = seenIntros().filter((x) => all.some((v) => v.id === x));
  const fullRound = all.every((v) => seen.includes(v.id));
  saveSeen(fullRound && seen.includes(id) ? [id] : [...seen.filter((x) => x !== id), id]);
}

export interface DirectorHooks {
  /** gold-hex finale at a screen point */
  burst(x: number, y: number): void;
  /** the visitor has seen (finished, skipped or taken over) an intro */
  markSeen(): void;
}

type Phase = 'idle' | 'gate' | 'prologue' | 'film';
const INPUTS = ['pointerdown', 'wheel', 'keydown', 'touchstart'] as const;
/** keys that never count as "the visitor took over": modifiers, Tab (to reach Skip), M (mute), function and media keys */
const PASSIVE_KEY = /^(Tab|Shift|Control|Alt|AltGraph|Meta|OS|Super|Hyper|Fn|FnLock|CapsLock|NumLock|ScrollLock|ContextMenu|Dead|Unidentified|Process|m|M|F\d{1,2}|Audio\w*|Media\w*|Volume\w*)$/;
/** the intro's own controls (and the sound controls): pressing them never hands the map over */
const OWN_UI = '.ix-ctl, .ob-cap-skip, .ix-gate-quiet, .analytics-settings, [data-adv="__sound"], [data-adv="__soundmenu"], .snd-pop';
/** after entering (the tap, or skipping the prologue) input is ignored this long: a held key or a double tap
 *  must not skip everything */
const GRACE_MS = 600;
/** how long the drift film may take to arrive, counted from its first request (at least PROLOGUE_MIN_WAIT_MS
 *  after the tap); later, the prologue is skipped */
const FILM_WAIT_MS = 8000;
const PROLOGUE_MIN_WAIT_MS = 1500;
/** the most film time (s) one frame may advance: 1/12 s keeps the film at full speed down to 12 fps and
 *  makes a long stall cost only a frame's worth of film */
const FILM_STEP = 1 / 12;
const sleepMs = { title: 2200, fact: 2600, beat: 900, city: 4200, lens: 3200, monsoon: 4400, dwell: 420, fly: 1600, cta: 2600 };

const words = (s?: string) => (s ? s.trim().split(/\s+/).filter(Boolean).length : 0);
/** time to read a caption: max(1100, 500 + 320 ms per word) (≈ 3 words/s, the subtitle norm) */
const readMs = (...parts: (string | undefined)[]) => Math.max(1100, 500 + 320 * parts.reduce((n, p) => n + words(p), 0));
/** a fact card: the headline at reading pace, the line under it skimmed (≈ 6 words/s) */
const factMs = (text: string, sub?: string) => Math.max(1100, 500 + 320 * words(text) + 160 * words(sub));
/** a burst keeps its tempo, but each headline stays up long enough to read (≈ 4 words/s; the place under it is a glance) */
const burstMs = (beat: number, text: string) => Math.max(beat, 900, Math.min(2200, 250 + 230 * words(text)));

const finePointer = () => { try { return window.matchMedia('(pointer: fine)').matches; } catch { return true; } };
/** canvas resolution for the drift film (phones: 1.5x is sharp enough and halves its memory) */
const filmDpr = () => {
  let coarse = false;
  try { coarse = window.matchMedia('(pointer: coarse)').matches; } catch { /* old browser */ }
  return Math.min(coarse ? 1.5 : 2, window.devicePixelRatio || 1);
};
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
const whenIdle = (f: () => void) => {
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (ric) ric(f, { timeout: 1200 }); else window.setTimeout(f, 250);
};

interface Cue { at: number; text: string; hit: Hit; kicker: boolean; sting?: boolean }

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
  private prologueP: Promise<void> | null = null;
  /** play the continental-drift prologue before the film (off for an opt-in film from the Today card) */
  private withPrologue = true;
  /** ends the continental-drift prologue at once (skip / hand-over); null when it is not playing */
  private driftEnd: (() => void) | null = null;
  /** the drift film: loading (resolves null when it failed), the loaded film, when it was first asked for */
  private filmP: Promise<Drift | null> | null = null;
  private film: Drift | null = null;
  private filmT0 = 0;
  /** bumped by every use of the film's caches; a pending dispose only runs if nothing used them since */
  private filmGen = 0;
  private filmStarted = false;
  private cap: HTMLElement | null = null;
  private ctl: HTMLElement | null = null;
  private card: HTMLElement | null = null;
  private yearEl: HTMLElement | null = null;
  private done: (() => void) | null = null;
  private doneP: Promise<void> | null = null;
  private listening = false;
  /** input before this time (performance.now) is ignored */
  private graceUntil = 0;
  /** the intro music is playing (stopIntro still due) */
  private music = false;
  private doorEnd: (() => void) | null = null;
  private backTimer = 0;
  private urlHeld = false;
  private onInput = (e: Event) => this.input(e);

  constructor(private app: App, private hooks: DirectorHooks) {}

  /** gate + prologue allowed (not under reduced motion; automated browsers only with window.__sccCine) */
  cinematic(): boolean {
    return !reducedMotion() && (!automatedBrowser() || !!(window as unknown as { __sccCine?: boolean }).__sccCine);
  }

  /** put up the gate straight from the loading screen (and load the drift film behind it). false when there
   *  is no gate (reduced motion, automation): start() then plays without one. */
  prelude(force?: string | null): boolean {
    if (this.active || !this.cinematic()) return false;
    this.withPrologue = true;
    this.begin(force);
    this.showGate();
    return true;
  }

  /** play an intro (continues from prelude()); resolves when it is finished, skipped or handed over.
   *  `prologue: false` goes straight to the film (no drift prologue), e.g. "Watch a film you haven't seen". */
  start(force?: string | null, opts: { prologue?: boolean } = {}): Promise<void> {
    if (this.active && this.filmStarted) return this.doneP || Promise.resolve();
    if (!this.active) this.withPrologue = opts.prologue !== false;
    const a = this.app;
    a.hideWelcome();
    a.facts.hide(false);
    if (a.tour.active) { this.finish(false); return Promise.resolve(); }
    if (!this.active) this.begin(force);
    else if (force && this.variant?.id !== force) this.variant = pickIntro(force);
    // the data an intro needs is known by now (main.ts waits for the dock); never play one whose file failed
    else if (!force && this.variant && !introPlayable(a, this.variant)) this.variant = pickIntro(null, (v) => introPlayable(a, v));
    this.filmStarted = true;
    const tok = this.token;
    this.buildCaption();
    void this.run(tok);
    return this.doneP!;
  }

  private begin(force?: string | null) {
    this.closeDoor();
    this.variant = pickIntro(force, (v) => introPlayable(this.app, v));
    this.active = true;
    this.filmStarted = false;
    this.graceUntil = 0;
    this.token++;
    this.doneP = new Promise<void>((r) => { this.done = r; });
    document.body.classList.add('ob-on');
    this.holdURL(true);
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
    if (this.prologueP) await this.prologueP;
    if (!this.alive(tok)) return;
    this.phase = 'film';
    document.body.classList.add('ix-film');
    this.dropGate(true); // only still up when the prologue was skipped or failed
    this.showCtl();
    markIntroSeen(v.id);
    await this.plain(tok); // a replay starts from the plain map, whatever the visitor had open
    for (let k = 0; k < v.scenes.length; k++) {
      if (!this.alive(tok)) return;
      await this.scene(v.scenes[k], tok, v.scenes[k + 1], v.scenes[k - 1]);
    }
    if (!this.alive(tok)) return;
    // every film ends with the hand-over, even if its author forgot the CTA
    if (v.scenes[v.scenes.length - 1]?.kind !== 'cta') await this.scene({ kind: 'cta', kicker: 'Your turn', text: 'Click anything. Explore.' }, tok, undefined, v.scenes[v.scenes.length - 1]);
  }

  // ------------------------------------------------------------------ gate
  /** the gate. `wait`: a cover only (a replay that is loading the prologue): no buttons but Skip */
  private showGate(wait = false) {
    if (this.gate) return;
    if (!wait) {
      this.phase = 'gate';
      this.entered = new Promise<void>((r) => { this.enter = r; });
    }
    const g = document.createElement('div');
    g.className = `ix-gate${wait ? ' ix-wait' : ''}`;
    g.setAttribute('role', 'dialog');
    g.setAttribute('aria-modal', 'true');
    g.setAttribute('aria-label', 'Subcontinent Civ intro');
    const speaker = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
    g.innerHTML = `<button type="button" class="ix-gate-go" aria-label="Enter with sound (best with sound)">
        <span class="ix-hex" aria-hidden="true"><i></i></span>
        <span class="ix-gate-brand" aria-hidden="true">Subcontinent <b>Civ</b></span>
        <span class="ix-gate-t" aria-hidden="true">Enter</span>
        <span class="ix-gate-s" aria-hidden="true">${speaker}Best with sound</span></button>
      <button type="button" class="ix-gate-quiet">Enter without sound</button>
      <button type="button" class="ix-gate-skip ob-cap-skip" aria-label="Skip intro">Skip ›</button>`;
    document.body.appendChild(g);
    this.gate = g;
    const go = $('.ix-gate-go', g) as HTMLButtonElement;
    go.addEventListener('click', () => this.go3());
    ($('.ix-gate-quiet', g) as HTMLElement).addEventListener('click', (e) => { e.stopPropagation(); this.go3(true); });
    ($('.ix-gate-skip', g) as HTMLElement).addEventListener('click', (e) => {
      e.stopPropagation();
      // skipped at the gate: the visitor never asked for sound, so the map opens muted (🔇 turns it on)
      if (this.phase === 'gate') this.app.sound.setSession(false);
      this.finish(true, true);
    });
    if (wait) { g.setAttribute('aria-busy', 'true'); this.gateRelease = trapFocus(g, $('.ix-gate-skip', g) as HTMLElement); }
    else this.gateRelease = trapFocus(g, go);
    void this.prefetch();
  }

  /** the gate leaves: crossfades away (fade) or goes at once */
  private dropGate(fade: boolean) {
    const g = this.gate;
    if (!g) return;
    this.gate = null;
    this.gateRelease?.();
    this.gateRelease = null;
    if (fade && !reducedMotion()) {
      g.classList.add('out');
      window.setTimeout(() => g.remove(), 900);
    } else g.remove();
  }

  /** entered (inside the gesture: unlock audio now): music + braam, then the prologue. `muted`: "Enter without
   *  sound" (this session only; 🔇 / M turns it back on) */
  private go3(muted = false) {
    if (!this.active || this.prologueP || (this.phase !== 'gate' && this.phase !== 'idle')) return;
    const v = this.variant!;
    const s = this.app.sound;
    if (muted) s.setSession(false);
    s.unlockNow();
    s.playIntro(v.music);
    this.music = true;
    s.hit('braam');
    this.graceUntil = performance.now() + GRACE_MS;
    this.phase = 'prologue';
    document.body.classList.add('ix-film');
    if (!this.withPrologue) this.dropGate(true); // straight into the film: nothing to wait for
    else if (this.gate) {
      // the gate stays up (pulsing) until the film's first frame is under it
      this.gate.classList.add('ix-wait');
      this.gate.setAttribute('aria-busy', 'true');
      this.gateRelease?.();
      this.gateRelease = trapFocus(this.gate, $('.ix-gate-skip', this.gate) as HTMLElement);
    } else this.showGate(true); // a replay: cover the map while the film loads
    this.buildCaption();
    this.showCtl();
    if (!this.entered) this.entered = Promise.resolve();
    this.prologueP = this.withPrologue ? this.playPrologue(this.token) : Promise.resolve();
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
    const kd = e.type === 'keydown' ? (e as KeyboardEvent) : null;
    if (kd && (kd.repeat || kd.ctrlKey || kd.metaKey || kd.altKey)) return; // held keys, browser shortcuts
    const k = kd?.key ?? '';
    if (k === 'Escape') {
      if (this.app.sound.menuOpen) return; // Esc closes the sound menu first (app.key)
      this.finish(true, true);
      return;
    }
    if (k && PASSIVE_KEY.test(k)) return;
    if (performance.now() < this.graceUntil) return;
    if (this.phase === 'gate') {
      // the gate's buttons handle clicks, Enter and Space; any other key enters with sound
      if (k && k !== 'Enter' && k !== ' ') this.go3();
      return;
    }
    // the intro's own buttons (clicks, and Enter / Space on them) are theirs; other keys still count
    const t = e.target as Element | null;
    if (t?.closest?.(OWN_UI) && (!kd || k === 'Enter' || k === ' ')) return;
    if (this.phase === 'prologue') {
      // during the prologue (or while it loads) any key, touch, click or scroll skips to the film
      this.skipPrologue();
      return;
    }
    if (this.phase !== 'film') return;
    // the visitor moved: hand the map over right where it is (that same touch/click must not also open a city)
    if (e.type === 'pointerdown' || e.type === 'touchstart') this.app.map.suppressTaps(600);
    this.finish(true, false);
  }

  private skipPrologue() {
    // the touchstart / click of this same gesture must not also hand the film over
    this.graceUntil = performance.now() + GRACE_MS;
    this.driftEnd?.();
  }

  // ------------------------------------------------------------------ end
  /** end the intro. `clean`: also put the map back to a plain overview (Skip / Esc). `fade`: the caption
   *  fades out (the film ran to its end) */
  finish(remember = true, clean = false, fade = false) {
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
    this.driftEnd?.();
    this.driftEnd = null;
    this.prologueP = null;
    this.entered = null;
    this.enter?.();
    this.enter = null;
    this.dropGate(false);
    this.card?.remove();
    this.card = null;
    this.yearEl?.remove();
    this.yearEl = null;
    document.querySelectorAll('.ix-sting, canvas.ix-drift').forEach((el) => el.remove());
    this.untilt(false);
    const a = this.app;
    this.stopMusic(clean ? 1 : 1.5);
    if (a.eras.active) a.eras.stop();
    if (a.monsoon.active) a.monsoon.stop();
    this.holdURL(false);
    if (clean) {
      if (a.panel) a.closePanels();
      if (state.lens || a.eras.active || a.monsoon.active) void a.setLens(null);
      void a.home(900);
    } else {
      a.map.cancelAnim(); // hand over exactly where the camera is
      a.syncURL();
    }
    this.uiBack();
    document.body.classList.remove('ob-on', 'ix-film', 'ix-title-on', 'ix-cta');
    const cap = this.cap;
    this.cap = null;
    if (cap && fade && !reducedMotion()) { cap.classList.add('out'); window.setTimeout(() => cap.remove(), 360); } else cap?.remove();
    this.ctl?.remove();
    this.ctl = null;
    // Skip / Esc land on the same door as the end of the film (one obvious next action)
    if (remember && clean) this.door(false);
    this.releaseFilm(900);
    const d = this.done;
    this.done = null;
    this.doneP = null;
    d?.();
  }

  /** while an intro plays, the address bar does not follow its camera / lens / city (a reload or a shared link
   *  mid-film would otherwise open the intro's state as a deep link). The app writes the real state when the
   *  intro ends. */
  private holdURL(on: boolean) {
    if (on === this.urlHeld) return;
    this.urlHeld = on;
    const h = history as History & { replaceState: History['replaceState'] };
    try {
      if (on) Object.defineProperty(h, 'replaceState', { configurable: true, writable: true, value: () => { /* intro playing: not recorded */ } });
      else delete (h as unknown as Record<string, unknown>).replaceState; // back to History.prototype.replaceState
    } catch { /* locked-down history object: the URL simply follows the film */ }
  }

  /** the app's controls come back (a short staggered fade) */
  private uiBack() {
    const b = document.body;
    if (!b.classList.contains('ix-film')) return;
    b.classList.remove('ix-film');
    if (reducedMotion()) return;
    b.classList.add('ix-back');
    // after the last caption the top bar and search are already back: only the rest fades in
    b.classList.toggle('ix-back-rest', b.classList.contains('ix-cta'));
    window.clearTimeout(this.backTimer);
    this.backTimer = window.setTimeout(() => b.classList.remove('ix-back', 'ix-back-rest'), 1200);
  }

  // ------------------------------------------------------------------ the door (hand-over)
  /** one obvious next action: the search box lights up with "Find your city" (focused on desktop; on touch
   *  screens it only glows, so no keyboard jumps up). Goes away on the next input or after 9 s. */
  private door(focus: boolean): DOMRect | null {
    this.closeDoor();
    const box = document.getElementById('search');
    const inp = document.getElementById('search-input') as HTMLInputElement | null;
    if (!box || !inp || document.body.classList.contains('ui-hidden') || document.body.classList.contains('tour-on')) return null;
    const r = inp.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    box.classList.add('ix-door');
    const tip = document.createElement('div');
    tip.className = 'ix-door-tip';
    tip.setAttribute('aria-hidden', 'true');
    tip.innerHTML = '<b>Find your city</b><span>type a name, or touch the map</span>';
    tip.style.left = `${Math.round(Math.max(12, r.left))}px`;
    tip.style.top = `${Math.round(r.bottom + 10)}px`;
    document.body.appendChild(tip);
    if (focus) { try { inp.focus({ preventScroll: true }); } catch { /* detached */ } }
    const end = () => {
      if (this.doorEnd !== end) return;
      this.doorEnd = null;
      window.clearTimeout(timer);
      for (const t of ['pointerdown', 'keydown', 'wheel'] as const) window.removeEventListener(t, onAny, true);
      box.classList.remove('ix-door');
      tip.classList.add('out');
      window.setTimeout(() => tip.remove(), 400);
    };
    // input that belongs to the intro itself (its last seconds) does not close the door
    const onAny = (e: Event) => { if (!this.active || !(e.target as Element | null)?.closest?.(OWN_UI)) end(); };
    const timer = window.setTimeout(end, 9000);
    // armed after this event loop turn, so the click / key that ended the intro does not close it at once
    window.setTimeout(() => { if (this.doorEnd === end) for (const t of ['pointerdown', 'keydown', 'wheel'] as const) window.addEventListener(t, onAny, { capture: true, passive: true }); }, 0);
    this.doorEnd = end;
    return r;
  }

  private closeDoor() { this.doorEnd?.(); }

  // ------------------------------------------------------------------ drift prologue
  /** start loading the drift film (once); prepare its pictures while the visitor is still on the gate */
  private prefetch(): Promise<Drift | null> {
    if (this.filmP) return this.filmP;
    this.filmT0 = performance.now();
    const p = import('./drift').then((m) => m.loadDrift()).then((f) => { this.film = f; return f as Drift | null; }, () => null);
    this.filmP = p;
    void p.then((f) => {
      if (!f) { if (this.filmP === p) this.filmP = null; return; } // failed: a later replay asks again
      whenIdle(() => {
        if (!this.active || this.phase !== 'gate') return; // tapped already: the prologue prepares it itself
        this.filmGen++;
        f.prepare(window.innerWidth, window.innerHeight, filmDpr());
      });
    });
    return p;
  }

  /** free the film's pictures (~75–215 MB of canvases) once nothing has used them for `ms` */
  private releaseFilm(ms: number) {
    const f = this.film;
    if (!f) return;
    const gen = ++this.filmGen;
    window.setTimeout(() => { if (gen === this.filmGen) f.dispose(); }, ms);
  }

  /** India breaks from Africa, races north and hits Asia (ui/intro/drift.ts, drawn in the map's own style);
   *  the real map waits underneath at the home view, which is exactly where the film ends */
  private async playPrologue(tok: number): Promise<void> {
    const alive = () => this.alive(tok);
    let skip!: () => void;
    const skipped = new Promise<null>((r) => { skip = () => r(null); });
    let ended = false;
    let closer: (() => void) | null = null;
    const end = () => { ended = true; skip(); closer?.(); };
    this.driftEnd = end;
    try {
      const deadline = Math.max(this.filmT0 + FILM_WAIT_MS, performance.now() + PROLOGUE_MIN_WAIT_MS);
      const late = new Promise<null>((r) => { this.timers.push(window.setTimeout(() => r(null), Math.max(0, deadline - performance.now()))); });
      const film = await Promise.race([this.prefetch(), skipped, late]);
      if (!alive() || ended || !film) return; // no film (yet): the prologue is optional
      await nextFrame(); // let the waiting gate paint before a (possibly long) prepare
      if (!alive() || ended) return;
      let W = window.innerWidth, H = window.innerHeight, dpr = filmDpr();
      this.filmGen++;
      film.prepare(W, H, dpr); // no-op when it was prepared behind the gate
      const c = document.createElement('canvas');
      c.className = 'ix-drift';
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
      c.setAttribute('aria-hidden', 'true');
      const ctx = c.getContext('2d');
      if (!ctx) return;
      film.render(ctx, W, H, dpr, 0); // frame 0 is on the canvas before anyone sees it
      $('#app').appendChild(c); // same stacking context as the caption (z 65), which sits above it
      const a = this.app;
      if (a.panel) a.closePanels();
      if (state.lens) void a.setLens(null);
      void a.home(0);
      this.dropGate(true); // crossfade: the gate fades away over the film's first frame
      const ev = film.events as unknown as Record<string, number>;
      const handoff = ev.handoff ?? film.duration;
      const cues: Cue[] = [
        // hits only on the story's real beats (no scattered ticks or whooshes)
        { at: 0.2, text: 'India sat beside Africa', hit: 'none', kicker: true },
        { at: ev.rift ?? 1.4, text: 'Then it broke away', hit: 'none', kicker: true },
        { at: ev.breakAway ?? 2.6, text: 'and raced north', hit: 'none', kicker: true },
        { at: ev.deccan ?? 4.6, text: 'Volcanoes flooded the Deccan', hit: 'none', kicker: true },
        { at: (ev.impact ?? 7.0) - 1.6, text: '', hit: 'riser', kicker: true }, // sound only: the caption stays
        { at: ev.impact ?? 7.0, text: 'It hit Asia', hit: 'braam', kicker: true },
        { at: (ev.himalayaRise ?? 7.3) + 0.9, text: 'The Himalayas rose', hit: 'boom', kicker: true },
        { at: handoff - 1.7, text: 'You think you know this land?', hit: 'none', kicker: false }, // the last line stands alone
        { at: handoff - 1.3, text: '', hit: 'none', kicker: false, sting: true },
      ];
      const kicker = (t: number) => {
        const ma = Math.max(0, Math.ceil(film.maAt(t) / 10 - 0.05) * 10);
        return ma > 0 ? `About ${ma} million years ago` : 'Today';
      };
      await new Promise<void>((resolve) => {
        let t = 0, last: number | null = null, k = 0, done = false;
        const queue: (Cue & { ms: number })[] = [];
        let cur: (Cue & { ms: number }) | null = null, shownAt = 0;
        let sting: HTMLElement | null = null;
        const close = (fade: boolean) => {
          if (done) return;
          done = true;
          closer = null;
          if (fade && !reducedMotion()) {
            c.classList.add('out');
            sting?.classList.add('out');
            window.setTimeout(() => { c.remove(); sting?.remove(); }, 700);
          } else { c.remove(); sting?.remove(); }
          this.clearCaption();
          resolve();
        };
        closer = () => close(false);
        if (ended) { close(false); return; }
        this.frames((now) => {
          if (done) return false;
          if (!alive()) { close(false); return false; }
          // the film clock advances by capped steps: a long frame (jank, a background tab) costs at most
          // FILM_STEP of film, so nothing is skipped; and a step never crosses two cues, so hits never stack.
          // (Captions are queued below, so a slow device never loses a line either.)
          if (last !== null) {
            let nt = t + Math.min((now - last) / 1000, FILM_STEP);
            if (k + 1 < cues.length && nt >= cues[k + 1].at) nt = Math.max(t, cues[k + 1].at - 1e-3);
            t = nt;
          }
          last = now;
          // rotation / resize: re-size the canvas (never stretch the film)
          const W2 = window.innerWidth, H2 = window.innerHeight, d2 = filmDpr();
          if (W2 !== W || H2 !== H || d2 !== dpr) {
            W = W2; H = H2; dpr = d2;
            c.width = Math.round(W * dpr);
            c.height = Math.round(H * dpr);
            film.prepare(W, H, dpr);
          }
          film.render(ctx, W, H, dpr, Math.min(t, film.duration));
          while (k < cues.length && t >= cues[k].at) {
            const q = cues[k++];
            this.hit(q.hit);
            if (q.text) queue.push({ ...q, ms: readMs(q.text) });
            if (q.sting && !sting) sting = this.sting();
          }
          // captions in order, each up long enough to read (a backlog falls back to 900 ms each)
          const hold = cur ? (queue.length > 1 ? 900 : cur.ms) : 0;
          if (queue.length && (!cur || now - shownAt >= hold)) {
            cur = queue.shift()!;
            shownAt = now;
            this.say(cur.kicker ? kicker(t) : '', cur.text);
          } else if (cur?.kicker && this.cap) {
            const kEl = $('.ob-cap-k', this.cap) as HTMLElement;
            const kt = kicker(t);
            if (kEl.textContent !== kt) kEl.textContent = kt;
          }
          // the film holds its last (home-view) frame until the last line has been read
          if (t >= handoff && k >= cues.length && !queue.length && (!cur || now - shownAt >= cur.ms)) { close(true); return false; }
          return true;
        });
      });
    } finally {
      if (this.driftEnd === end) this.driftEnd = null;
      if (alive()) this.releaseFilm(900); // (a stopped intro: finish() releases it)
    }
  }

  /** the brand sting over the film's last seconds: wordmark, ornament rule, tagline */
  private sting(): HTMLElement {
    const el = document.createElement('div');
    el.className = 'ix-sting';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div class="ix-sting-w">Subcontinent <b>Civ</b></div><div class="ix-sting-r"></div><div class="ix-sting-t">Seven nations · One map</div>';
    $('#app').appendChild(el);
    return el;
  }

  // ------------------------------------------------------------------ helpers
  private wait(ms: number): Promise<void> {
    return new Promise((r) => { this.timers.push(window.setTimeout(r, ms)); });
  }

  /** p, or undefined after `ms` (a hung optional file never stalls the film) */
  private within<T>(p: T | Promise<T>, ms: number): Promise<T | undefined> {
    return Promise.race([Promise.resolve(p), this.wait(ms).then(() => undefined)]);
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

  /** the caption (lower third) and the intro's controls (Skip, sound, analytics opt-in; bottom right) */
  private buildCaption() {
    if (this.cap) return;
    const cap = document.createElement('div');
    cap.className = 'ob-cap';
    cap.setAttribute('role', 'status');
    cap.setAttribute('aria-live', 'polite');
    cap.innerHTML = '<div class="ob-cap-in"><span class="ob-cap-k"></span><span class="ob-cap-n"></span><b class="ob-cap-t"></b><span class="ob-cap-s"></span></div>';
    cap.hidden = true;
    cap.classList.add('ix-blank');
    $('#app').appendChild(cap);
    this.cap = cap;
    const ctl = document.createElement('div');
    ctl.className = 'ix-ctl';
    ctl.hidden = true;
    ctl.innerHTML = `<div class="ix-ctl-row"><button type="button" class="ix-snd" data-adv="__sound" aria-label="Sound (M)">🔊</button>
      <button type="button" class="ob-cap-skip" aria-label="Skip intro">Skip ›</button></div>${analyticsControl()}`;
    document.body.appendChild(ctl);
    this.ctl = ctl;
    ($('.ob-cap-skip', ctl) as HTMLElement).onclick = (e) => { e.stopPropagation(); this.finish(true, true); };
    ($('.ix-snd', ctl) as HTMLElement).onclick = (e) => { e.stopPropagation(); this.app.sound.toggle(); };
    this.app.sound.render(); // the 🔊 / 🔇 state
  }

  /** Skip (and the sound button) stay on screen for the whole prologue and film */
  private showCtl() {
    if (this.cap) this.cap.hidden = false;
    if (this.ctl) this.ctl.hidden = false;
  }

  /** caption for the current scene: the box rises in when it appears, later lines swap only the text */
  private say(kicker: string | undefined, text: string, sub?: string, num?: string) {
    const cap = this.cap;
    if (!cap) return;
    const fresh = cap.hidden || cap.classList.contains('ix-blank');
    cap.hidden = false;
    cap.classList.remove('ix-blank', 'out');
    const set = (sel: string, v?: string) => { const el = $(sel, cap) as HTMLElement; el.textContent = v || ''; el.hidden = !v; };
    set('.ob-cap-k', kicker);
    set('.ob-cap-n', num);
    set('.ob-cap-t', text);
    set('.ob-cap-s', sub);
    const inner = $('.ob-cap-in', cap) as HTMLElement;
    inner.classList.toggle('long', words(text) > 5); // sentences read better in Cormorant than in all-caps Cinzel
    inner.classList.remove('in', 'swap');
    void inner.offsetWidth;
    if (!reducedMotion()) inner.classList.add(fresh ? 'in' : 'swap');
  }

  /** the caption goes blank and forgets its text (nothing stale can come back after a title card) */
  private clearCaption() {
    const cap = this.cap;
    if (!cap) return;
    for (const sel of ['.ob-cap-k', '.ob-cap-n', '.ob-cap-t', '.ob-cap-s']) { const el = $(sel, cap) as HTMLElement; el.textContent = ''; el.hidden = true; }
    $('.ob-cap-in', cap).classList.remove('in', 'swap');
    cap.classList.add('ix-blank');
  }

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

  /** back to the plain political map (no lens, no history, no monsoon, no panel, no Compare / Civilopedia) */
  private async plain(tok: number) {
    const a = this.app;
    if (a.pedia.isOpen) a.pedia.close();
    if (a.compare.isOpen || a.compare.picking) a.compare.close();
    if (a.panel) a.closePanels();
    if (state.lens || a.eras.active || a.monsoon.active) await this.within(a.setLens(null), 2500);
    if (!this.alive(tok)) return;
  }

  /** under a black title card: put the map where the next scene starts (no wrong year / place flashes) */
  private async prime(next: Scene) {
    const a = this.app;
    const at = 'at' in next && next.at ? next.at : next.kind === 'fly' ? next.to : null;
    if (at) { void this.goTo({ ...at, tilt: false } as Target, 0); return; }
    if (next.kind === 'history' && a.historyAvailable) {
      void a.home(0);
      await this.within(a.eras.setYear(next.from), 2500);
      return;
    }
    if (next.kind === 'monsoon' || next.kind === 'cta') void a.home(0);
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
        this.clearCaption();
        document.body.classList.add('ix-title-on');
        const card = document.createElement('div');
        card.className = 'ix-title';
        card.setAttribute('role', 'status');
        card.innerHTML = `${sc.kicker ? `<div class="ix-title-k">${esc(sc.kicker)}</div>` : ''}<div class="ix-title-t">${esc(sc.text)}</div>`;
        document.body.appendChild(card);
        this.card?.remove();
        this.card = card;
        this.hit(sc.hit);
        const ms = Math.max(sc.ms ?? sleepMs.title, readMs(sc.kicker, sc.text));
        const ready = (async () => {
          await this.plain(tok); if (!alive()) return;
          this.untilt();
          if (next) await this.prime(next);
        })();
        await this.wait(ms); if (!alive()) return;
        await this.within(ready, 2500); if (!alive()) return;
        card.classList.add('out');
        document.body.classList.remove('ix-title-on');
        this.timers.push(window.setTimeout(() => { card.remove(); if (this.card === card) this.card = null; }, 450));
        return;
      }
      case 'fact': {
        // facts and bursts keep the map as the previous scene left it (a lens, a year, a month)
        if (a.panel) a.closePanels();
        const ms = Math.max(sc.ms ?? sleepMs.fact, factMs(sc.text, sc.sub) + (sc.count ? 400 : 0));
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
        const beat = sc.beatMs ?? sleepMs.beat;
        for (let k = 0; k < sc.facts.length; k++) {
          const f = sc.facts[k];
          const ms = burstMs(beat, f.text);
          this.say(undefined, f.text, f.sub);
          this.hit(k === 0 ? sc.hit : 'tick');
          if (f.at) void this.goTo(f.at, Math.max(300, Math.min(1200, ms * 0.8)));
          await this.wait(ms); if (!alive()) return;
        }
        this.untilt();
        return;
      }
      case 'city': {
        const c = a.findCity(sc.city);
        if (!c) return;
        await this.plain(tok); if (!alive()) return;
        this.untilt();
        this.say(sc.kicker, sc.text || c.name + (c.epithet ? ` · ${c.epithet}` : ''));
        this.hit(sc.hit);
        void a.spotlightCity(c, 1600);
        await this.wait(500); if (!alive()) return;
        await this.within(a.openCity(c.id), 3000); if (!alive()) return;
        await this.wait(Math.max(800, (sc.ms ?? sleepMs.city) - 500)); if (!alive()) return;
        a.closePanels();
        return;
      }
      case 'lens': {
        if (!this.lensKnown(sc.lens)) return;
        if (a.panel) a.closePanels();
        this.say(sc.kicker, sc.text);
        this.hit(sc.hit);
        const fly = sc.at ? this.goTo(sc.at, 1100) : Promise.resolve();
        await this.within(a.setLens(sc.lens), 3000); if (!alive()) return;
        await this.wait(Math.max(sc.ms ?? sleepMs.lens, readMs(sc.kicker, sc.text))); if (!alive()) return;
        await Promise.race([fly, this.wait(1000)]); if (!alive()) return;
        if (sc.at?.tilt) this.untilt();
        return;
      }
      case 'monsoon': {
        if (!(await this.within(a.monsoon.ensure(), 2500)) || !alive()) return;
        if (a.panel) a.closePanels();
        this.untilt();
        const from = Math.max(1, Math.min(12, Math.round(sc.from ?? 5))), to = Math.max(1, Math.min(12, Math.round(sc.to ?? 9)));
        const months: number[] = [];
        for (let m = from; months.length < 12; m = (m % 12) + 1) { months.push(m); if (m === to) break; }
        this.say(sc.kicker, sc.text);
        this.hit(sc.hit);
        if (!framed) void a.home(1000);
        a.monsoon.setMonth(months[0], 0);
        await this.within(a.setLens(MONSOON_LENS_KEY), 3000); if (!alive()) return;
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
        this.untilt();
        await this.within(a.eras.setYear(sc.from), 4000); if (!alive()) return;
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
        // the big year counter (a slate, top left) rolls between snapshot years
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
        await this.wait(Math.max(900, dwell * 2, readMs(sc.kicker, sc.text) - seq.length * dwell)); if (!alive()) return;
        yel.classList.add('out');
        this.timers.push(window.setTimeout(() => { yel.remove(); if (this.yearEl === yel) this.yearEl = null; }, 500));
        return;
      }
      case 'fly': {
        const ms = sc.ms ?? sleepMs.fly;
        await Promise.race([this.goTo(sc.to, ms), this.wait(ms + 400)]); if (!alive()) return;
        if (sc.to.tilt) { await this.wait(300); if (!alive()) return; this.untilt(); }
        return;
      }
      case 'cta': {
        await this.plain(tok); if (!alive()) return;
        this.untilt();
        // after a title card: let the card go before the last line comes in (no double exposure)
        if (prev?.kind === 'title') { await this.wait(450); if (!alive()) return; }
        void a.home(1100);
        this.say(sc.kicker ?? 'Your turn', sc.text);
        this.stopMusic(2.5);
        // the top bar and the search box come back and the search box lights up: the film ends on a door,
        // not a wall (the rest of the controls follow at the hand-over)
        document.body.classList.add('ix-cta');
        const r = this.door(finePointer());
        if (!reducedMotion()) this.hooks.burst(r ? r.left + r.width / 2 : window.innerWidth / 2, r ? r.top + r.height / 2 : window.innerHeight * 0.5);
        await this.wait(Math.max(sc.ms ?? sleepMs.cta, readMs(sc.kicker, sc.text))); if (!alive()) return;
        this.finish(true, false, true);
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
    markIntroSeen(v.id);
    this.showCtl();
    for (const [k, t, n] of lines) {
      if (!this.alive(tok)) return;
      this.say(k, t, undefined, n);
      await this.wait(Math.max(2400, readMs(k, t)));
    }
    if (!this.alive(tok)) return;
    const cta = v.scenes.find((s): s is Extract<Scene, { kind: 'cta' }> => s.kind === 'cta');
    this.say(cta?.kicker ?? 'Your turn', cta?.text ?? 'Click anything. Explore.');
    this.door(finePointer());
    await this.wait(2200);
    if (!this.alive(tok)) return;
    this.finish(true, false, true);
  }
}
