// Plays one IntroVariant (ui/intro/types.ts) on the real map: a gate (browsers only allow sound after a gesture), the
// continental-drift prologue (ui/intro/drift.ts), the intro music and its hits, then the scenes with one caption each,
// and a hand-over that ends on one obvious next action (the search box: "Where are you from?"). A stray touch, scroll or
// key never ends a film: it brings the way out forward ("Skip, find my city"). That button and Esc end it, and every
// ending, skipped or not, returns to the whole land with the search box asking. `film:ended` (window CustomEvent, detail
// { id, how: 'finished' | 'left' }) says so to the rest of the app; id is '' when no film had started. Every async step
// re-checks a token, so a stopped intro never touches the map again.
//
// One light in the dark: while a film plays the map carries one subject at a time (MapView.film), and a close shot has a
// soft hole of light around it. In a burst the light is a shutter: it closes just before the beat, the camera cuts in
// the dark, and it opens on the beat.
//
// Timeline: prelude() puts the gate up straight from the loading screen and starts loading + preparing the
// drift film behind it. The tap (go3) unlocks audio and starts the music; the gate stays up (pulsing) until the
// film's first frame is drawn underneath, then crossfades into it — the live app never shows through. The film
// is given FILM_WAIT_MS to arrive; after that (or if it fails) the prologue is skipped. The film clock advances
// by capped steps, so a slow device or a background tab plays slower instead of skipping story, and captions
// are queued so each stays up long enough to read. While the prologue and the film play, the app's controls are
// hidden (body.ix-film) except Skip and the sound button; they fade back in at the hand-over.
//
// Music lock: while the intro track audibly plays, the film runs on the track's own clock (Sound.introTime). The
// prologue follows it (a little faster or slower, or the track is moved when far apart) and ends where the film's
// first scene sits in the music (IntroVariant.musicStart, default 12.6 s); every scene then starts at its planned
// track time (the previous scene's planned length, or its own `cue`), whatever the device's load: a late scene is
// caught up by the ones after it, never by cutting one below its reading time. On a slow device the map pauses
// for a frame around each cut, so the cut is not held up behind a frame. Without the music (muted, "Enter without
// sound", blocked or failed audio) the film runs on its timers as before. `hush` ducks the music under a black
// card; `black` history runs time backwards on full black; deep time takes today's cities off the map.
//
// Selection: localStorage 'scc.intro.seen.v1' = ids already shown (oldest first). First visit: a weighted draw
// from FIRST_VISIT (rewind 30, wild 25, gifts-to-the-world 25, megacities 20; never faiths-and-festivals or
// ancient-cities; see firstVisitPick). Returning visitors get no intro on load (main.ts); the "Today" card (ui/today.ts) offers "Watch a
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
import type { Hit, IntroVariant, Scene, Still, Target } from './types';
import { allIntros } from './registry';
import { esc } from '../../format';
import { $ } from '../dom';
import { closeDoors, flight, gateLeaves, gateTapped, openGate, type Gate } from './gate';
import { automatedBrowser, reducedMotion, storeGet, storeSet } from '../prefs';
import { closeFilm, openFilm } from '../back';
import { state } from '../../state';
import { MONSOON_LENS_KEY } from '../keys';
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
export function needs(v: IntroVariant): { history: boolean; monsoon: boolean } {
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

/** the films a first visit may open with, and their weights: each has a hook inside 3 s and a peak that needs no
 *  context. Faith (the most sensitive first impression) and ancient-cities are never a first film. */
export const FIRST_VISIT: readonly (readonly [id: string, weight: number])[] = [
  ['rewind', 30], ['wild', 25], ['gifts-to-the-world', 25], ['megacities', 20],
];
/** never the film of a first visit, even when none of FIRST_VISIT can play */
const NEVER_FIRST = ['faiths-and-festivals', 'ancient-cities'];

/** a first visit's film: a weighted draw over the FIRST_VISIT films found in `cands` (those that cannot play are left
 *  out and the rest keep their weights), `r` a random number in [0, 1). Pure. Without any of them: an even draw over
 *  `cands` without the NEVER_FIRST films (undefined when nothing is left). */
export function firstVisitPick<T extends { id: string }>(cands: readonly T[], r: number, weights = FIRST_VISIT): T | undefined {
  const w: [T, number][] = [];
  for (const [id, n] of weights) { const v = cands.find((c) => c.id === id); if (v && n > 0) w.push([v, n]); }
  const u = Math.min(Math.max(Number.isFinite(r) ? r : 0, 0), 1 - 1e-9);
  if (!w.length) { const rest = cands.filter((c) => !NEVER_FIRST.includes(c.id)); return rest[Math.floor(u * rest.length)]; }
  let x = u * w.reduce((a, [, n]) => a + n, 0);
  for (const [v, n] of w) { if (x < n) return v; x -= n; }
  return w[w.length - 1][0];
}

/** choose the intro for this visit (`ok` filters out ones that cannot play). `first`: the gate's film (a first visit,
 *  or ?intro=any): with nothing seen yet it is drawn by firstVisitPick. Nothing is remembered here: markIntroSeen()
 *  does that once the film really starts. */
export function pickIntro(force?: string | null, ok: (v: IntroVariant) => boolean = () => true, first = false, rand: () => number = Math.random): IntroVariant {
  const all = allIntros();
  const forced = force ? all.find((v) => v.id === force) : undefined;
  if (forced) return forced;
  const playable = all.filter(ok);
  const cands = playable.length ? playable : all;
  const seen = seenIntros().filter((x) => all.some((v) => v.id === x));
  if (first && !seen.length) { const v = firstVisitPick(cands, rand()); if (v) return v; }
  let pool = cands.filter((x) => !seen.includes(x.id));
  if (!pool.length) {
    // all seen: start over, but never with the one just shown
    const last = seen[seen.length - 1];
    pool = cands.filter((x) => x.id !== last);
    if (!pool.length) pool = cands;
  }
  return pool[Math.floor(rand() * pool.length)];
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
/** the way out, as read aloud: the words on the button, then what it does */
const SKIP = 'Skip, find my city (skip intro)';
/** a stray touch brings the way out forward for this long (ms) */
const ASK_MS = 2500;
/** the prologue's one big hit sounds this long (s) after the picture's contact. The site has it exactly on contact; a
 *  film mixer might try 0.08 to 0.12, so the eye is first */
const STRIKE_DELAY = 0;
/** the breath before it (s): the picture darkens, the caption and the music go */
const BREATH = 0.45;
/** how long the prologue's last line stands after the film's last frame (s). It also keeps the contact at 7.0 s of the
 *  music: the prologue is timed backwards from its end */
const LAST_LINE = 1.34;
/** the burst's shutter (ms): closing, and the longest it stays shut for a view that is still being painted (it opens in
 *  220 ms: onboarding.css .ix-shutter) */
const SHUT = 90, SHUT_MAX = 450;
/** a black card without music keeps no beat: its reading time plus this (ms) */
const CARD_AIR = 600;
/** how long the drift film may take to arrive, counted from its first request (at least PROLOGUE_MIN_WAIT_MS
 *  after the tap); later, the prologue is skipped */
const FILM_WAIT_MS = 8000;
const PROLOGUE_MIN_WAIT_MS = 1500;
/** the most film time (s) one frame may advance: 1/12 s keeps the film at full speed down to 12 fps and
 *  makes a long stall cost only a frame's worth of film */
const FILM_STEP = 1 / 12;
/** the track time (s) at which a film's first scene starts while its music plays (IntroVariant.musicStart):
 *  the drift prologue is timed to end there */
const MUSIC_START = 12.6;
/** a wait on the music clock never lasts more than its wall-clock length plus this (ms): a stalled track never
 *  stalls the film */
const HOLD_SLACK = 1500;
/** the music came back out of step with the film by more than this (ms; unmuted, after buffering): the music is
 *  moved to the film, not the film to the music */
const RESYNC_MS = 400;
/** history before this year is deep time: today's cities leave the map */
const DEEP_YEAR = 1950;
/** a City View closes this long (ms) before its scene ends, so its clean-up is not on the next beat */
const CLOSE_EARLY = 450;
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
/** after the next paint: the frame callback runs before the browser paints, so resolving inside it would let the work that
 *  follows hold that paint up */
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => { window.setTimeout(r, 0); }));
const whenIdle = (f: () => void) => {
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (ric) ric(f, { timeout: 1200 }); else window.setTimeout(f, 250);
};

/** the hole of light that grows with a count: its radius (px) at 0 and at the number (a phone's 390 px width) */
const HOLE = [20, 260] as const;
/** the huge 0: alone, then opening (ms) */
const ZERO_ALONE = 350, ZERO_OPEN = 900, ZERO_MS = ZERO_ALONE + ZERO_OPEN;

interface Cue { at: number; text: string; hit: Hit; kicker: boolean; sting?: boolean; hush?: boolean }

/** the months a monsoon scene steps through (`from > to`: backwards) */
function monsoonMonths(sc: Extract<Scene, { kind: 'monsoon' }>): number[] {
  const from = Math.max(1, Math.min(12, Math.round(sc.from ?? 5))), to = Math.max(1, Math.min(12, Math.round(sc.to ?? 9)));
  const out: number[] = [];
  const dir = from > to ? -1 : 1;
  for (let m = from; ; m += dir) { out.push(m); if (m === to) break; }
  return out;
}

/** the scene now playing: its planned start and end on the film clock, whether the music leads, and the next
 *  scene's music cue */
interface Now { t0: number; end: number; sync: boolean; nextCue: number | null }

/** gate + prologue allowed (not under reduced motion; automated browsers only with window.__sccCine) */
export const cinematic = (): boolean => !reducedMotion() && (!automatedBrowser() || !!(window as unknown as { __sccCine?: boolean }).__sccCine);

/** a scene may ask for the land itself ('land'), which is the map without any view on it */
const view = (key: string) => key === 'land' ? null : key;

export class IntroDirector {
  active = false;
  /** the intro playing now (or last played) */
  variant: IntroVariant | null = null;
  private phase: Phase = 'idle';
  private token = 0;
  private timers: number[] = [];
  private rafs = new Set<number>();
  private gate: Gate | null = null;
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
  /** the film clock = performance.now() + clkOff (ms); while the music plays it is the track's own position */
  private clkOff = 0;
  private clkInit = false;
  private clkMusic = false;
  private sc: Now = { t0: 0, end: NaN, sync: false, nextCue: null };
  /** the caption's text, when (film clock) it first appeared and the kicker it came with (monsoon runs) */
  private capText = '';
  private capSince = 0;
  private capKick: string | undefined = undefined;
  /** full black over the map while time runs back (history `black`) */
  private black: HTMLElement | null = null;
  /** a country's land extent (x0, x1, y0, y1), computed once */
  private boxes = new Map<string, [number, number, number, number]>();
  /** a lens is being painted in one go (the map must not pause for a cut meanwhile) */
  private painting = false;
  /** the film's light: a dark cover with a soft hole around the subject, the burst's shutter, the dark scenes' own
   *  black (ember, hole of light), made when first needed */
  private shade: HTMLElement | null = null;
  private shutter: HTMLElement | null = null;
  private night: HTMLElement | null = null;
  private glowed = false;
  private askTimer = 0;
  /** time spent in the background (ms), and since when (performance.now) if it is there now: a hidden film stands still */
  private away = 0;
  private hiddenAt: number | null = null;
  private onHide = () => {
    if (document.hidden) this.hiddenAt ??= performance.now();
    else if (this.hiddenAt !== null) { this.away += performance.now() - this.hiddenAt; this.hiddenAt = null; }
  };

  /** false while the opening runs ahead of the map (ui/early.ts): `app` is then a stand-in, or has nothing drawn yet */
  private mapUp: boolean;
  /** the visitor asked for the map before it was there: it opens as soon as it is */
  private leaving = false;
  private lineFree!: () => void;
  /** the prologue's file has come (or cannot, or is not wanted any more): the map's own files may use the line */
  readonly line = new Promise<void>((r) => { this.lineFree = r; });
  /** the prologue's picture stands still (its last frame): heavy work may run now */
  private still = false;
  /** the prologue is over and waits for the map on its last frame, the music held */
  private holding = false;
  private holdEl: HTMLElement | null = null;

  constructor(private app: App, private hooks: DirectorHooks, early = false) { this.mapUp = !early; }

  adopt(app: App) { this.app = app; }

  mapReady() {
    if (this.mapUp) return;
    this.mapUp = true;
    document.querySelector('#loading.gone')?.remove();
    if (this.leaving) { this.leaving = false; this.finish(); }
  }

  /** a film is on its way (nobody has asked for the map instead) */
  get wanted(): boolean { return this.active && !this.leaving; }

  stageFree(): Promise<void> {
    return new Promise((res) => {
      const look = () => { if (!this.active || this.leaving || this.phase !== 'prologue' || this.still || document.hidden) res(); else window.setTimeout(look, 60); };
      look();
    });
  }

  /** the way out, before the map is there: everything of the film goes, and the opening picture comes back with its
   *  line of light filling, until mapReady() */
  leave() {
    if (this.mapUp || this.leaving || !this.active) return;
    this.leaving = true;
    closeFilm();
    if (!this.film) void import('./drift').then((m) => m.dropDrift()).catch(() => { /* never came */ });
    this.lineFree();
    this.token++;
    this.phase = 'idle';
    this.timers.forEach((t) => window.clearTimeout(t));
    this.timers = [];
    this.rafs.forEach((n) => cancelAnimationFrame(n));
    this.rafs.clear();
    this.driftEnd?.();
    this.driftEnd = null;
    this.prologueP = null;
    this.waiting(false);
    this.cap?.remove(); this.cap = null;
    this.ctl?.remove(); this.ctl = null;
    document.querySelectorAll('.ix-sting, canvas.ix-drift').forEach((el) => el.remove());
    this.app.sound.hush(false);
    this.stopMusic(0.8);
    document.body.classList.remove('ix-film');
    this.gate?.release();
    this.gate = closeDoors();
    this.releaseFilm(900);
  }

  /** the prologue has ended and the map is not there yet: after a moment, a word from the story and the line of light */
  private waiting(on: boolean) {
    this.holding = on;
    if (!on) { this.holdEl?.remove(); this.holdEl = null; return; }
    this.timers.push(window.setTimeout(() => {
      if (!this.holding || this.holdEl) return;
      const el = this.holdEl = this.layer('ix-hold', '<p></p><i><b></b></i>');
      const [p, b] = [$('p', el), $('b', el)] as HTMLElement[];
      const look = () => {
        if (this.holdEl !== el) return;
        const w = document.getElementById('load-label')?.textContent ?? '';
        if (p.textContent !== w) p.textContent = w;
        b.style.width = document.getElementById('load-bar')?.style.width || '100%';
        window.setTimeout(look, 200);
      };
      look();
    }, 1500));
  }

  /** put up the gate straight from the loading screen (and load the drift film behind it). false when there
   *  is no gate (reduced motion, automation): start() then plays without one. */
  prelude(force?: string | null): boolean {
    if (this.active || !cinematic()) return false;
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
    else if (!force && this.variant && !introPlayable(a, this.variant)) this.variant = pickIntro(null, (v) => introPlayable(a, v), this.withPrologue);
    this.filmStarted = true;
    const tok = this.token;
    this.buildCaption();
    void this.run(tok);
    return this.doneP!;
  }

  private begin(force?: string | null) {
    this.closeDoor();
    this.variant = pickIntro(force, (v) => introPlayable(this.app, v), this.withPrologue);
    this.active = true;
    this.filmStarted = false;
    this.graceUntil = 0;
    this.token++;
    this.clkInit = false;
    this.clkMusic = false;
    this.glowed = false;
    this.away = 0;
    this.hiddenAt = document.hidden ? performance.now() : null;
    this.doneP = new Promise<void>((r) => { this.done = r; });
    document.body.classList.add('ob-on');
    this.holdURL(true);
    this.listen();
  }

  private alive(tok: number) { return this.active && tok === this.token; }

  private async run(tok: number) {
    const v = this.variant!;
    if (reducedMotion()) { await this.calm(tok, v); return; }
    if (cinematic() && !this.entered) {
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
    // a replay starts from the plain map, whatever the visitor had open (a first lens painted under the
    // prologue's last frame stays)
    this.app.map.film = { city: null, names: false };
    this.app.map.invalidate();
    const s0 = v.scenes[0];
    await this.plain(tok, s0?.kind === 'lens' ? s0.lens : undefined);
    if (!this.alive(tok)) return;
    const scenes: Scene[] = v.scenes[v.scenes.length - 1]?.kind === 'cta' ? v.scenes
      // every film ends with the hand-over, even if its author forgot the CTA
      : [...v.scenes, { kind: 'cta', kicker: 'Your turn', text: 'Find your city.' }];
    // the film locks to its music: scene 0 starts at musicStart on the track, each later one where the previous
    // one's planned length (or its own cue) puts it. A prologue that was skipped or did not play leaves the
    // music early: it is moved to where the film starts. Without the music the film runs on its timers.
    let plan = (v.musicStart ?? MUSIC_START) * 1000;
    // (a track that cannot be moved: the whole plan moves to the music instead, still locked to it)
    let shift = 0;
    const held = this.holding;
    this.waiting(false);
    if (this.synced()) {
      const c = this.clock();
      if ((held || c < plan - 1500 || c > plan + 3000) && !this.setClock(plan, true)) shift = c - plan;
    } else this.setClock(plan);
    this.app.sound.hold(false, 0.5);
    plan += shift;
    // a track just moved is "seeking" for a moment (no music clock): the first scene waits for it (a few frames at
    // most), so it starts on the music rather than on the timers
    for (let i = 0; i < 30 && this.music && this.app.sound.introSeeking(); i++) { await nextFrame(); if (!this.alive(tok)) return; }
    const cueOf = (x?: Scene) => (x?.cue != null && Number.isFinite(x.cue) ? x.cue * 1000 + shift : null);
    for (let k = 0; k < scenes.length; k++) {
      if (!this.alive(tok)) return;
      const sc = scenes[k], nx = scenes[k + 1];
      const sync = this.synced();
      const cue = cueOf(sc);
      if (sync && cue != null) plan = cue;
      if (sync && this.clock() < plan - 2) { await this.holdTo(plan); if (!this.alive(tok)) return; }
      const t0 = sync ? plan : this.clock();
      // a lens scene that nothing painted ahead (no black card before it) is painted just before its beat, so its
      // hit comes with its colours
      const lead = sync && nx?.kind === 'lens' && sc.kind !== 'title' && this.lensKnown(nx.lens) ? Math.min(1500, Math.max(400, 8 * this.app.map.frameGap)) : 0;
      this.sc = { t0, end: NaN, sync, nextCue: cueOf(nx) };
      this.endAt(this.nominal(sc, k, scenes));
      // a hush (black cards in a quiet passage) comes and goes with its scene; the black of a time-run lifts
      // onto the next scene
      this.app.sound.hush(!!sc.hush);
      if (!(sc.kind === 'history' && sc.black)) this.liftBlack(!(sc.kind === 'fact' && sc.cut));
      if (!(sc.kind === 'fact' && sc.dark) && !(sc.kind === 'cta' && sc.night)) this.dropNight();
      this.light(sc);
      this.trace(k, sc, t0, sync);
      // (the next scene's lens is painted `lead` before its beat, under this scene's caption)
      const pre = lead && nx?.kind === 'lens' ? this.holdTo(this.sc.end - lead).then(() => (this.alive(tok) ? this.paintLens(nx.lens) : undefined)) : null;
      const place = nx?.kind === 'burst' ? nx.facts[0]?.at : nx?.kind === 'fact' ? nx.at : undefined;
      if (sc.kind !== 'burst') this.ready(place);
      await this.scene(sc, tok, nx, scenes[k - 1], k, scenes);
      plan = Number.isFinite(this.sc.end) ? this.sc.end : this.clock();
      if (pre) await pre;
    }
  }

  /** synced with the music right now */
  private synced(): boolean { this.clock(); return this.clkMusic; }

  /** test hook (window.__sccCine only): every scene's planned and actual start on the film clock */
  private trace(k: number, sc: Scene, plan: number, sync: boolean) {
    const w = window as unknown as { __sccCine?: boolean; __sccIntroLog?: unknown[] };
    if (!w.__sccCine) return;
    (w.__sccIntroLog ||= []).push({ k, kind: sc.kind, plan: Math.round(plan), at: Math.round(this.clock()), sync, w: Math.round(performance.now()) });
  }

  // ------------------------------------------------------------------ gate
  /** the gate (gate.ts: the opening picture, with the ways in). `wait`: a cover only (a replay that is loading the
   *  prologue): no buttons but Skip */
  private showGate(wait = false) {
    if (this.gate) return;
    if (!wait) {
      this.phase = 'gate';
      this.entered = new Promise<void>((r) => { this.enter = r; });
    }
    this.gate = openGate({
      go: (muted) => this.go3(!muted),
      skip: () => {
        // skipped at the gate: the visitor never asked for sound, so the map opens muted (the sound button turns it on)
        if (this.phase === 'gate') this.app.sound.setSession(false);
        this.finish();
      },
    }, wait, SKIP);
    void this.prefetch();
  }

  /** the gate leaves: crossfades away (fade) or goes at once */
  private dropGate(fade: boolean) {
    const g = this.gate;
    if (!g) return;
    this.gate = null;
    g.release();
    const el = g.el;
    // (the page's own opening screen stays, unseen, until the map is up: leave() may need it again)
    const gone = () => { if (this.mapUp) el.remove(); else if (this.gate?.el !== el) { el.classList.remove('out', 'ix-gate'); el.classList.add('gone'); } };
    if (fade && !reducedMotion()) {
      el.classList.remove('ix-gate');
      el.classList.add('out');
      window.setTimeout(gone, 900);
    } else gone();
  }

  /** entered (inside the gesture: unlock audio now): the music and one breath of wind, then the prologue. `sound`:
   *  what the gate's button said, kept for the next visit too ("Watch silently" until the visitor turns sound on again).
   *  Without a button (a replay, a key at the gate) the visitor's own setting stands */
  private go3(sound?: boolean) {
    if (!this.active || this.prologueP || (this.phase !== 'gate' && this.phase !== 'idle')) return;
    const v = this.variant!;
    const s = this.app.sound;
    if (sound === false) s.toggle(false);
    else if (sound && !s.enabled) s.toggle(true);
    if (sound !== false) s.foreground(true); // (a phone's ringer switch must not silence what was asked for)
    s.unlockNow();
    // without the prologue the music starts where the film's first scene sits in it
    s.playIntro(v.music, this.withPrologue ? 0 : (v.musicStart ?? MUSIC_START));
    this.music = true;
    s.hit('whoosh'); // (the one drum of the prologue is the collision)
    this.graceUntil = performance.now() + GRACE_MS;
    openFilm(() => this.finish());
    this.phase = 'prologue';
    this.still = false;
    document.body.classList.add('ix-film');
    if (!this.withPrologue) this.dropGate(true); // straight into the film: nothing to wait for
    else if (this.gate) {
      // the picture stays until the film's first frame is under it
      gateTapped(this.gate);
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
    document.addEventListener('visibilitychange', this.onHide);
  }

  private unlisten() {
    if (!this.listening) return;
    this.listening = false;
    for (const t of INPUTS) window.removeEventListener(t, this.onInput, true);
    document.removeEventListener('visibilitychange', this.onHide);
  }

  private input(e: Event) {
    if (!this.active || this.leaving) return;
    const kd = e.type === 'keydown' ? (e as KeyboardEvent) : null;
    if (kd && (kd.repeat || kd.ctrlKey || kd.metaKey || kd.altKey)) return; // held keys, browser shortcuts
    const k = kd?.key ?? '';
    if (k === 'Escape') {
      if (this.app.sound.menuOpen) return; // Esc closes the sound menu first (app.key)
      this.finish();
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
    // a stray touch, scroll or key: the film plays on, and the way out comes forward. (Keys stay here: the map's shortcuts
    // are not for a film)
    if (kd) e.stopImmediatePropagation();
    else this.app.map.suppressTaps(600);
    this.ask();
  }

  /** the way out grows and glows for a moment */
  private ask() {
    const c = this.ctl;
    if (!c) return;
    c.classList.remove('ask');
    void c.offsetWidth;
    c.classList.add('ask');
    window.clearTimeout(this.askTimer);
    this.askTimer = window.setTimeout(() => c.classList.remove('ask'), ASK_MS);
  }

  // ------------------------------------------------------------------ end
  /** end the intro. `clean`: put the map back to the plain whole land and light the search box (every ending but one
   *  that hands over to the tour or to automation). `fade`: the film ran to its end, its last caption fades out */
  finish(remember = true, clean = true, fade = false) {
    if (!this.active) return;
    if (!this.mapUp) { this.leave(); return; }
    const id = this.filmStarted && this.phase === 'film' ? this.variant?.id ?? '' : '';
    this.active = false;
    closeFilm();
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
    this.dropGate(true);
    this.card?.remove();
    this.card = null;
    this.yearEl?.remove();
    this.yearEl = null;
    this.liftBlack(false);
    this.setAncient(false);
    this.app.map.film = null;
    this.app.map.invalidate();
    this.app.map.holdUntil = 0;
    this.app.sound.hush(false);
    // nothing speaks over the question: the next track's credit waits for the visitor's first touch (door())
    this.app.sound.holdCredit(remember && clean ? Infinity : 0);
    this.waiting(false);
    this.dropNight(fade);
    for (const el of [this.shade, this.shutter]) el?.remove();
    this.shade = this.shutter = null;
    window.clearTimeout(this.askTimer);
    document.querySelectorAll('.ix-sting, .ix-eyes, .ix-zero, .ix-glow, canvas.ix-drift').forEach((el) => el.remove());
    this.untilt(false);
    const a = this.app;
    this.stopMusic(clean ? 1 : 1.5);
    if (a.eras.active) a.eras.stop();
    if (a.monsoon.active) a.monsoon.stop();
    this.holdURL(false);
    if (clean) {
      if (a.panel) a.closePanels();
      if (state.lens || a.eras.active || a.monsoon.active) void a.setLens(null);
      if (!fade || !a.atHome()) void a.home(fade ? 600 : 900);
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
    // every ending has the same door (at the end of a film it is open already)
    if (remember && clean && !this.doorEnd) this.door(finePointer());
    this.releaseFilm(900);
    const d = this.done;
    this.done = null;
    this.doneP = null;
    if (remember) {
      try { window.dispatchEvent(new CustomEvent('film:ended', { detail: { id, how: fade ? 'finished' : 'left' } })); } catch { /* old browser */ }
    }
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
  /** one obvious next action: the search box lights up and asks "Where are you from?" (focused on desktop; on touch
   *  screens it only glows, so no keyboard jumps up). It stays until the visitor uses the map or the box. */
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
    tip.innerHTML = `<b>Where are you from?</b><span>type a name, or ${finePointer() ? 'click' : 'touch'} the map</span>`;
    tip.style.left = `${Math.round(Math.max(12, r.left))}px`;
    tip.style.top = `${Math.round(r.bottom + 10)}px`;
    document.body.appendChild(tip);
    const asked = inp.placeholder;
    inp.placeholder = 'Type your city…';
    if (focus) { try { inp.focus({ preventScroll: true }); } catch { /* detached */ } }
    const end = () => {
      if (this.doorEnd !== end) return;
      this.doorEnd = null;
      if (inp.placeholder === 'Type your city…') inp.placeholder = asked;
      this.app.sound.holdCredit(400); // the music's credit, held back until now
      for (const t of ['pointerdown', 'keydown', 'wheel'] as const) window.removeEventListener(t, onAny, true);
      box.classList.remove('ix-door');
      tip.classList.add('out');
      window.setTimeout(() => tip.remove(), 400);
    };
    // input that belongs to the intro itself (its last seconds) does not close the door
    const onAny = (e: Event) => {
      // while the question stands, a letter is the beginning of an answer, never a shortcut
      if (e.type === 'keydown' && e.target !== inp && !this.active) {
        const k = e as KeyboardEvent;
        if (/^[\p{L}\p{N}?]$/u.test(k.key) && !k.ctrlKey && !k.metaKey && !k.altKey && !(e.target as Element | null)?.closest?.('input, textarea, select')) {
          e.stopPropagation();
          try { inp.focus({ preventScroll: true }); } catch { /* detached */ }
        }
      }
      if (!this.active || !(e.target as Element | null)?.closest?.(OWN_UI)) end();
    };
    // armed after this event loop turn, so the click / key that ended the intro does not close it at once
    window.setTimeout(() => { if (this.doorEnd === end) for (const t of ['pointerdown', 'keydown', 'wheel'] as const) window.addEventListener(t, onAny, { capture: true, passive: true }); }, 0);
    this.doorEnd = end;
    return r;
  }

  private closeDoor() { this.doorEnd?.(); }

  // ------------------------------------------------------------------ drift prologue
  /** start loading the drift film (once); prepare its pictures while the visitor is still on the gate */
  prefetch(): Promise<Drift | null> {
    if (this.filmP) return this.filmP;
    this.filmT0 = performance.now();
    const p = import('./drift').then((m) => { if (this.leaving) throw new Error('not wanted any more'); return m.loadDrift(undefined, this.lineFree); }).then((f) => { this.film = f; return f as Drift | null; }, () => null);
    void p.then(this.lineFree);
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
      const here = !!this.film;
      // (the pictures are still on their way: the music waits for them, so that the two start together)
      if (!here) this.app.sound.hold(true, 0.05);
      const film = await Promise.race([this.prefetch(), skipped, late]);
      if (!alive() || ended || !film) return; // no film (yet): the prologue is optional
      if (this.gate) gateLeaves(this.gate);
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
      a.map.film = { city: null, names: false }; // (bare land under the film's last frame)
      a.map.invalidate();
      // the match cut: the picture's land travels to its place in the film's first frame, and becomes it (gate.ts)
      const fly = this.gate ? flight(this.gate, film) : null;
      let flying = !!fly;
      if (!flying) this.dropGate(false);
      if (!here) { this.setClock(0, true); this.app.sound.hold(false, 0.3); }
      const ev = film.events as unknown as Record<string, number>;
      const handoff = ev.handoff ?? film.duration, impact = ev.impact ?? 7.0;
      const cues: Cue[] = [
        // one hit, on the contact; the picture alone for nearly a second; then the words
        { at: 0.2, text: 'It lay beside Africa', hit: 'none', kicker: true },
        { at: ev.rift ?? 1.4, text: 'Then it broke free', hit: 'none', kicker: true },
        { at: ev.breakAway ?? 2.6, text: 'and raced north', hit: 'none', kicker: true },
        { at: ev.deccan ?? 4.6, text: 'Volcanoes flooded the Deccan', hit: 'none', kicker: true },
        { at: impact - BREATH - 1.6, text: '', hit: 'riser', kicker: true }, // sound only: the caption stays
        { at: impact - BREATH, text: '', hit: 'none', kicker: true, hush: true }, // one breath: no words, no music
        { at: impact + STRIKE_DELAY, text: '', hit: 'braam', kicker: true, hush: false },
        { at: impact + 0.9, text: 'It hit Asia', hit: 'none', kicker: true },
        { at: handoff - 1.7, text: 'You think you know this land?', hit: 'none', kicker: false }, // the last line stands alone
        { at: handoff - 1.3, text: '', hit: 'none', kicker: false, sting: true },
      ];
      const kicker = (t: number) => {
        const ma = Math.max(0, Math.ceil(film.maAt(Math.min(t, impact)) / 10 - 0.05) * 10); // the contact keeps its own date while its words stand
        return ma > 0 ? `About ${ma} million years ago` : 'Today';
      };
      // On the music, the film follows the track: it ends (its last line read) exactly at the film's musicStart,
      // so the first scene lands on its phrase whatever the device's load. closeT: when, in film time, the last
      // line has been read (the captions queue one after another at reading pace)
      let closeT = handoff + LAST_LINE, capEnd = 0;
      for (const q of cues) if (q.text) { capEnd = Math.max(q.at, capEnd) + readMs(q.text) / 1000; }
      closeT = Math.max(closeT, capEnd);
      const mStart = (this.variant?.musicStart ?? MUSIC_START) * 1000;
      // film time t plays at track time t + off(): 0.3 s of slack for captions that queue a frame or two late, more
      // on a slow device (each caption waits for a frame to change), so the last line is read by mStart
      let gap = 16;
      let adj = 0; // (a track that cannot be moved: the film's mapping moves to it)
      const off = () => mStart / 1000 - closeT - 0.3 - Math.min(1.5, (3 * gap) / 1000) + adj;
      const first = this.variant?.scenes[0];
      let wasSync = false, rolled = false, waitFrom = 0;
      await new Promise<void>((resolve) => {
        let t = 0, last: number | null = null, k = 0, done = false, drawn = 0;
        const queue: (Cue & { ms: number })[] = [];
        let cur: (Cue & { ms: number }) | null = null, shownAt = 0;
        let sting: HTMLElement | null = null;
        const close = (fade: boolean, keepCaption = false) => {
          if (done) return;
          done = true;
          closer = null;
          if (fade && !reducedMotion()) {
            c.classList.add('out');
            sting?.classList.add('out');
            window.setTimeout(() => { c.remove(); sting?.remove(); }, 700);
          } else { c.remove(); sting?.remove(); }
          if (!keepCaption) this.clearCaption();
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
          const clk = this.clock(), sync = this.clkMusic;
          if (last !== null) {
            const dt = (now - last) / 1000;
            gap += (Math.min(1000, now - last) - gap) * 0.3;
            let nt = t + Math.min(dt, FILM_STEP);
            if (sync) {
              // follow the music: small gaps are closed by playing a little faster or slower, a large one (the
              // track started late, a long stall) by moving the music to the film
              const err = clk / 1000 - off() - t;
              if (Math.abs(err) > (wasSync ? 1.5 : 0.6)) {
                if (!this.setClock(Math.max(0, t + off()) * 1000, true)) adj += err;
                nt = t + Math.min(dt, FILM_STEP);
              }
              else if (Math.abs(err) < 0.04) nt = Math.max(t, clk / 1000 - off());
              else nt = t + Math.min(dt, 0.25) * Math.max(0.4, Math.min(2.5, 1 + err / 0.8));
            }
            if (k + 1 < cues.length && nt >= cues[k + 1].at) nt = Math.max(t, cues[k + 1].at - 1e-3);
            t = nt;
          }
          wasSync = sync;
          last = now;
          // the first scene's lens is painted under the film's last (home-view) frame
          if (!rolled && t >= handoff) { rolled = true; this.preRoll(first); }
          // rotation / resize: re-size the canvas (never stretch the film)
          const W2 = window.innerWidth, H2 = window.innerHeight, d2 = filmDpr();
          if (W2 !== W || H2 !== H || d2 !== dpr) {
            W = W2; H = H2; dpr = d2;
            c.width = Math.round(W * dpr);
            c.height = Math.round(H * dpr);
            film.prepare(W, H, dpr);
            drawn = 0;
          }
          if (t < film.duration || flying || drawn < film.duration) film.render(ctx, W, H, dpr, Math.min(t, film.duration));
          drawn = t;
          this.still = t >= handoff;
          if (!this.mapUp && !this.still) this.app.map.holdUntil = performance.now() + 250; // (the map waits its turn)
          if (flying && !fly!(t, W, H)) { flying = false; this.dropGate(false); }
          while (k < cues.length && t >= cues[k].at) {
            const q = cues[k++];
            this.hit(q.hit);
            if (q.hush !== undefined) {
              this.app.sound.hush(q.hush);
              // (a slow device may still have a line to read: it stays)
              if (q.hush && !queue.length) { this.clearCaption(); cur = null; }
            }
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
            if (kEl.textContent !== kt) { kEl.setAttribute('aria-hidden', 'true'); kEl.textContent = kt; } // (read out once, not at every step)
          }
          // the film holds its last (home-view) frame until the last line has been read (and, on the music, until
          // the track reaches the film's first scene; never more than a few seconds)
          if (t >= handoff && k >= cues.length && !queue.length && (!cur || now - shownAt >= cur.ms - (sync ? 250 : 0))) {
            if (!waitFrom) waitFrom = now;
            // (closing a little early leaves the film's setup time: the first scene then waits for its beat, the last
            // line staying up until it comes)
            if (!sync || clk >= mStart - 250 - 2 * gap || now - waitFrom > 3000) {
              if (this.filmStarted) { close(true, sync && !this.holding); return false; }
              // the map is not there yet: the last frame stays, the last line on it, the music held
              if (!this.holding) { this.waiting(true); this.app.sound.hold(true); }
            }
          }
          return true;
        });
      });
    } finally {
      if (this.driftEnd === end) this.driftEnd = null;
      this.cap?.querySelector('.ob-cap-k')?.removeAttribute('aria-hidden');
      this.still = true;
      if (alive() && !this.filmStarted && !this.holding) this.waiting(true); // (no prologue, and no map yet)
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
  /** wall time (ms) without the time the page spent in the background */
  private live(): number { return (this.hiddenAt ?? performance.now()) - this.away; }

  private wait(ms: number): Promise<void> {
    const until = this.live() + ms;
    return new Promise((r) => {
      const tick = () => { const rem = until - this.live(); if (rem <= 1) r(); else this.timers.push(window.setTimeout(tick, this.hiddenAt === null ? rem : 250)); };
      this.timers.push(window.setTimeout(tick, ms));
    });
  }

  /** the film clock (ms). While the intro music audibly plays it is the track's position (Sound.introTime), so
   *  scenes land on the music whatever the device's load; otherwise wall time, carrying on from it. When the
   *  music comes back out of step (unmuted mid-film, after buffering) it is moved to the film. */
  private clock(): number {
    const w = this.live();
    const m = this.music && this.hiddenAt === null ? this.app.sound.introTime() : null;
    if (m == null) { this.clkMusic = false; return w + this.clkOff; }
    const mt = m * 1000;
    if (this.clkInit && !this.clkMusic && Math.abs(mt - (w + this.clkOff)) > RESYNC_MS) {
      // (until the track can be moved, e.g. before its length is known, the film stays on its own clock)
      this.app.sound.seekIntro(Math.max(0, w + this.clkOff) / 1000);
      return w + this.clkOff;
    }
    this.clkOff = mt - w;
    this.clkInit = true;
    this.clkMusic = true;
    return mt;
  }

  /** set the film clock to `ms` now; with `music`, move the music there too (false: the music could not be
   *  moved, the clock stays on it) */
  private setClock(ms: number, music = false): boolean {
    if (music && !this.app.sound.seekIntro(ms / 1000)) return false;
    this.clkOff = ms - this.live();
    this.clkInit = true;
    if (music) this.clkMusic = false;
    return true;
  }

  /** wait until the film clock reaches `until` (ms). On the music it is re-checked as it nears; it never waits
   *  more than its wall-clock length + HOLD_SLACK */
  private holdTo(until: number): Promise<void> {
    return new Promise((resolve) => {
      const w0 = this.live();
      const budget = Math.max(0, until - this.clock()) + HOLD_SLACK;
      const m = this.app.map;
      let done = false;
      const check = (frame: boolean): number => {
        if (done) return -1;
        const rem = until - this.clock();
        // (a busy main thread starves timers but still draws frames: a frame may end the wait a moment early,
        // rather than leave it to a timer that fires frames late)
        if (rem <= 2 || (frame && rem <= Math.min(40, m.frameGap / 2)) || this.live() - w0 >= budget) { done = true; resolve(); return -1; }
        // a slow device (frames of tens of ms or more): the map pauses just before the cut and for its first
        // frame, so the cut is not held up behind a frame and shows at once
        const slow = m.frameGap > 40, lead = slow ? Math.min(900, 2 * m.frameGap + 60) : 0;
        if (this.clkMusic && slow && rem < lead && !this.painting) m.holdUntil = Math.max(m.holdUntil, performance.now() + rem + Math.min(150, m.frameGap / 2));
        return rem > lead && lead ? rem - lead : Math.min(rem - 1, 200);
      };
      const tick = () => { const ms = check(false); if (ms >= 0) this.timers.push(window.setTimeout(tick, Math.max(1, ms))); };
      tick();
      if (!done) this.frames(() => check(true) >= 0);
    });
  }

  /** the full black of a history `black` scene (made once, kept until the next scene lifts it) */
  private blackout(): HTMLElement {
    if (this.black) return this.black;
    const el = document.createElement('div');
    el.className = 'ix-black';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div class="ix-black-y"></div>';
    $('#app').appendChild(el);
    this.black = el;
    return el;
  }

  /** the black lifts (fades) onto the map underneath */
  private liftBlack(fade = true) {
    const el = this.black;
    if (!el) return;
    this.black = null;
    if (fade && !reducedMotion()) { el.classList.add('out'); window.setTimeout(() => el.remove(), 700); } else el.remove();
  }

  // ------------------------------------------------------------------ light
  /** how the scene is lit: a place seen close has a soft hole of light around it and stands alone on the map; wide shots
   *  are open; only a shot of one country carries its name (over the whole land the names of the smaller nations do not
   *  fit, so none is shown). (Never over the rain, history or the night lights: they are pictures already) */
  private light(sc: Scene) {
    const a = this.app;
    const at = 'at' in sc ? sc.at : undefined;
    const place = !!at && ('city' in at || 'lonlat' in at);
    const own = sc.kind === 'burst' || (sc.kind === 'cta' && !!sc.night) || (sc.kind === 'fact' && !!sc.dark);
    if (sc.kind === 'title') return; // under the black: prime() sets the next scene's
    this.subject(own ? undefined : at, !own && !!at && 'country' in at);
    this.dim(place && !own && !a.monsoon.active && !a.eras.active && state.lens !== 'lights');
  }

  /** the one city or wonder that keeps its plate */
  private subject(at: Target | undefined, names: boolean) {
    const m = this.app.map;
    const c = at && 'city' in at ? this.app.findCity(at.city) : undefined;
    const f = this.focusOf(at);
    m.film = { city: c?.id ?? null, names };
    m.ancientFocus = f;
    m.invalidate();
  }

  /** the map gets the place it will cut to ready while this picture stands (nothing to do if it is a whole-land view) */
  private ready(at: Target | undefined) {
    const v = at && !('home' in at) && !this.app.monsoon.active ? this.view(at) : null;
    if (v) this.app.map.warm(v[0], v[1], v[2]);
  }

  private layer(cls: string, html = ''): HTMLElement {
    const el = document.createElement('div');
    el.className = cls;
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = html;
    $('#app').appendChild(el);
    return el;
  }

  private dim(on: boolean) {
    if (!on && !this.shade) return;
    this.shade ??= this.layer('ix-shade');
    void this.shade.offsetWidth;
    this.shade.classList.toggle('on', on);
  }

  private shut(on: boolean) {
    this.shutter ??= this.layer('ix-shutter');
    void this.shutter.offsetWidth;
    this.shutter.classList.toggle('on', on);
  }

  /** cut to a place behind the closed shutter; it opens once the view is painted */
  private async cutTo(at: Target, tok: number) {
    this.shut(true);
    await this.wait(SHUT); if (!this.alive(tok)) return;
    void this.goTo(at, 0);
    await Promise.race([nextFrame().then(() => this.app.map.painted()), this.wait(SHUT_MAX)]); if (!this.alive(tok)) return;
    this.shut(false);
  }

  /** the film's one big hit: the picture brightens and settles */
  private glow(sc: Scene) {
    if (!sc.glow || this.glowed || reducedMotion()) return;
    this.glowed = true;
    const el = this.layer('ix-glow');
    this.timers.push(window.setTimeout(() => el.remove(), 700));
  }

  /** the dark scenes' black: a hole of light of radius `r` px at (x, y) of the screen, with the ember in it or not */
  private darkness(r: number, x = 0.5, y = 0.43): HTMLElement {
    this.night ??= this.layer('ix-night', '<i class="ix-ember"></i>');
    this.hole(r, x * window.innerWidth, y * window.innerHeight);
    return this.night;
  }

  private hole(r: number, x: number, y: number) {
    const st = this.night?.style;
    if (!st) return;
    st.setProperty('--r', `${r.toFixed(1)}px`);
    st.setProperty('--x', `${x.toFixed(1)}px`);
    st.setProperty('--y', `${y.toFixed(1)}px`);
  }

  private dropNight(fade = true) {
    const el = this.night;
    if (!el) return;
    this.night = null;
    if (fade && !reducedMotion()) { el.classList.add('out'); window.setTimeout(() => el.remove(), 700); } else el.remove();
  }

  /** u from 0 to 1 over `ms`, once per frame, eased in and out */
  private ease(ms: number, fn: (u: number) => void): Promise<void> {
    return new Promise((resolve) => {
      let t0: number | null = null;
      this.frames((now) => {
        t0 ??= now;
        const u = Math.min(1, (now - t0) / ms);
        fn(u * u * (3 - 2 * u));
        if (u >= 1) { resolve(); return false; }
        return true;
      });
    });
  }

  /** p, or undefined after `ms` (a hung optional file never stalls the film) */
  private within<T>(p: T | Promise<T>, ms: number): Promise<T | undefined> {
    return Promise.race([Promise.resolve(p), this.wait(ms).then(() => undefined)]);
  }

  /** rAF loop until fn returns false (cancelled when the intro ends) */
  private frames(fn: (now: number) => boolean | void) {
    const step = (now: number) => {
      this.rafs.delete(id);
      if (fn(now - this.away) === false || !this.active) return;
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

  /** the caption (lower third) and the intro's controls (Skip, sound; bottom right) */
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
    ctl.innerHTML = `<div class="ix-ctl-row"><button type="button" class="ix-snd" data-adv="__sound" aria-label="Sound (M)"></button>
      <button type="button" class="ob-cap-skip" aria-label="${SKIP}">Skip, find my city</button></div>`;
    document.body.appendChild(ctl);
    this.ctl = ctl;
    ($('.ob-cap-skip', ctl) as HTMLElement).onclick = (e) => { e.stopPropagation(); this.finish(); };
    ($('.ix-snd', ctl) as HTMLElement).onclick = (e) => { e.stopPropagation(); this.app.sound.toggle(); };
    this.app.sound.render(); // (its icon)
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
    if (fresh || text !== this.capText) { this.capText = text; this.capSince = this.clock(); this.capKick = kicker; }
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
    this.capText = '';
  }

  /** odometer: roll the caption number up to `to` */
  private roll(to: number, prefix: string, suffix: string, ms: number, from: number | null = null): Promise<void> {
    const el = this.cap ? $('.ob-cap-n', this.cap) as HTMLElement : null;
    const fmt = (n: number) => `${prefix}${Math.round(n).toLocaleString('en-US')}${suffix}`;
    if (!el) return Promise.resolve();
    if (reducedMotion() || ms <= 0) { el.textContent = fmt(to); return Promise.resolve(); }
    el.classList.add('rolling');
    return new Promise((resolve) => {
      // on the music the roll runs on its clock (from the scene's planned start), so the number lands on the beat
      let t0: number | null = from;
      this.frames((now) => {
        const c = from === null ? now : this.clock();
        if (t0 === null) t0 = c;
        const u = Math.min(1, Math.max(0, (c - t0) / ms));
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

  /** where a target puts the camera: world x, y and zoom (null: the home view, or unknown) */
  /** the map point (km) of a city or lon/lat target, else null */
  private focusOf(t?: Target): [number, number] | null {
    if (!t) return null;
    if ('lonlat' in t) { const [x, y] = lonLatToXY(this.app.d, t.lonlat[0], t.lonlat[1]); return [x, y]; }
    if ('city' in t) { const c = this.app.findCity(t.city); return c ? [c.x, c.y] : null; }
    return null;
  }

  private view(t: Target): [number, number, number] | null {
    const a = this.app, m = a.map, d = a.d;
    const lift = (z: number) => (m.H * 0.07) / z;
    if ('city' in t) {
      const c = a.findCity(t.city);
      if (!c) return null;
      const z = t.zoom ?? 2.6;
      return [c.x, c.y - lift(z), z];
    }
    if ('lonlat' in t) {
      const [x, y] = lonLatToXY(d, t.lonlat[0], t.lonlat[1]);
      const z = t.zoom ?? 1.6;
      return [x, y - lift(z), z];
    }
    if ('country' in t) {
      let b = this.boxes.get(t.country);
      if (!b) {
        b = [Infinity, -Infinity, Infinity, -Infinity];
        for (let i = 0; i < d.n; i++) if (d.scope[i] && !d.water[i] && d.countryOf(i) === t.country) { b[0] = Math.min(b[0], d.x[i]); b[1] = Math.max(b[1], d.x[i]); b[2] = Math.min(b[2], d.y[i]); b[3] = Math.max(b[3], d.y[i]); }
        this.boxes.set(t.country, b);
      }
      const [x0, x1, y0, y1] = b;
      if (!Number.isFinite(x0)) return null;
      const freeH = Math.max(200, m.H - (m.W <= 820 ? 300 : 240));
      const z = Math.max(m.minS, Math.min(4, (m.W * 0.8) / (x1 - x0 + 80), (freeH * 0.85) / (y1 - y0 + 80)));
      return [(x0 + x1) / 2, (y0 + y1) / 2 - lift(z), z];
    }
    return null;
  }

  /** fly the camera to a target; the target sits a little above the caption */
  private goTo(t: Target, ms: number): Promise<void> {
    this.tilt(!!t.tilt);
    if ('home' in t) return this.app.home(ms);
    const v = this.view(t);
    return v ? this.app.map.flyTo(v[0], v[1], v[2], ms) : Promise.resolve();
  }

  /** back to the plain political map (no lens, no history, no monsoon, no panel, no Compare / Civilopedia) */
  private async plain(tok: number, keepLens?: string) {
    const a = this.app;
    if (a.pedia.isOpen) a.pedia.close();
    if (a.compare.isOpen || a.compare.picking) a.compare.close();
    if (a.panel) a.closePanels();
    if ((state.lens && state.lens !== keepLens) || a.eras.active || a.monsoon.active) await this.within(a.setLens(null), 2500);
    if (!this.alive(tok)) return;
  }

  /** under a black title card: put the map where the next scene starts (no wrong year / place flashes), with
   *  its lens or monsoon month already painted */
  private async prime(next: Scene, card?: Extract<Scene, { kind: 'title' }>) {
    const a = this.app;
    this.setAncient(!!card?.ancient || ('ancient' in next && !!next.ancient) || (next.kind === 'history' && next.from < DEEP_YEAR) || (!!card?.keep && this.erasDeep()));
    // from a black card to the year counter: its black is up before the card goes, and the map never shows between them
    if (next.kind === 'history' && next.black && card) this.blackout().classList.add('under');
    if (next.kind === 'fact' && next.dark) this.darkness(next.dark === 'open' ? HOLE[0] : 0).classList.toggle('ember', next.dark === 'ember');
    if (next.kind === 'fact' && next.dark === 'ember') {
      // the land at night waits under the black for the hand-over
      void a.home(0);
      await this.within(a.setLens('lights'), 2500);
      return;
    }
    this.light(next);
    const at = 'at' in next && next.at ? next.at : next.kind === 'fly' ? next.to : null;
    if (at) void this.goTo({ ...at, tilt: false } as Target, 0);
    if (next.kind === 'fact' && next.lens && this.lensKnown(next.lens)) { await this.within(a.setLens(next.lens), 2500); return; }
    if (next.kind === 'lens' && this.lensKnown(next.lens)) { await this.within(a.setLens(view(next.lens)), 2500); return; }
    if (at) return;
    if (next.kind === 'history' && a.historyAvailable && !card?.keep) {
      void a.home(0);
      await this.within(a.eras.setYear(next.from), 2500);
      return;
    }
    if (next.kind === 'monsoon' && (await this.within(a.monsoon.ensure(), 2500))) {
      void a.home(0);
      a.monsoon.setMonth(monsoonMonths(next)[0], 0);
      await this.within(a.setLens(MONSOON_LENS_KEY), 2500);
      return;
    }
    if (next.kind === 'monsoon' || next.kind === 'cta') void a.home(0);
  }

  /** repaint the map with a lens now, the whole view in one frame (a short freeze beats a hit over the old colours) */
  private async paintLens(key: string) {
    const a = this.app, m = a.map;
    if (a.panel) a.closePanels();
    await this.within(a.setLens(view(key)), 3000);
    const was = m.syncTiles;
    m.syncTiles = true;
    m.holdUntil = 0;
    this.painting = true;
    await Promise.race([m.painted(), new Promise<void>((r) => window.setTimeout(r, 1500))]);
    this.painting = false;
    m.syncTiles = was;
  }

  /** the first scene's lens, painted under the prologue's last (opaque) frame, so it is on screen with its hit */
  private preRoll(sc: Scene | undefined) {
    if (!sc || sc.kind !== 'lens' || !this.lensKnown(sc.lens) || state.lens === view(sc.lens)) return;
    if (sc.at && !('home' in sc.at)) return; // the camera move belongs to the scene
    void this.app.setLens(view(sc.lens));
  }

  private lensKnown(key: string) {
    return key === 'land' || key === 'history' || key === MONSOON_LENS_KEY || this.app.d.lenses.some((l) => l.key === key);
  }

  // ------------------------------------------------------------------ scenes
  /** a scene's planned length (ms) at its reading-time floor (history: once its years are known) */
  private nominal(sc: Scene, k: number, scenes: Scene[]): number {
    switch (sc.kind) {
      case 'title': {
        const read = readMs(sc.kicker, sc.text), ms = Math.max(sc.ms ?? sleepMs.title, read);
        // without music there is no phrase to wait for
        return this.sc.sync || sc.eyes ? ms : Math.min(ms, read + CARD_AIR);
      }
      case 'fact': return Math.max(sc.ms ?? sleepMs.fact, this.factFloor(sc));
      case 'burst': { const beat = sc.beatMs ?? sleepMs.beat; return sc.facts.reduce((n, f) => n + burstMs(beat, f.text), 0); }
      case 'city': return Math.max(sc.ms ?? sleepMs.city, 1300);
      case 'lens': return Math.max(sc.ms ?? sleepMs.lens, readMs(sc.kicker, sc.text));
      case 'monsoon': {
        const n = monsoonMonths(sc).length;
        let ms = Math.max(sc.ms ?? sleepMs.monsoon, 250 * n);
        // a run of monsoon scenes with one caption is read once: its last scene makes up the reading time
        const nx = scenes[k + 1];
        if (nx?.kind === 'monsoon' && nx.text === sc.text) return ms;
        let j = k, before = 0;
        while (j > 0) { const pv = scenes[j - 1]; if (pv.kind !== 'monsoon' || pv.text !== sc.text) break; j--; before += this.nominal(pv, j, scenes); }
        const first = scenes[j] as Extract<Scene, { kind: 'monsoon' }>;
        ms = Math.max(ms, readMs(first.kicker, sc.text) - before);
        return ms;
      }
      case 'history': {
        const dwell = Math.max(60, sc.dwell ?? sleepMs.dwell);
        const n = this.historySeq(sc)?.length ?? 6;
        return (n - 1) * dwell + Math.max(sc.hold ?? 900, dwell * 2, readMs(sc.kicker, sc.text) - n * dwell);
      }
      case 'fly': return (sc.ms ?? sleepMs.fly) + (sc.to.tilt ? 300 : 0);
      case 'cta': return Math.max(sc.ms ?? sleepMs.cta, readMs(sc.kicker ?? 'Your turn', sc.text));
    }
  }

  /** the least a fact stays up: its words read, after what comes before them (a roll, a fire alone, a zero opening) */
  private factFloor(sc: Extract<Scene, { kind: 'fact' }>): number {
    return factMs(sc.text, sc.sub) + (sc.count ? 400 : 0) + (sc.dark === 'ember' ? sc.alone ?? 1200 : sc.dark === 'zero' ? ZERO_MS : 0);
  }

  /** the snapshot years a history scene steps through (null until eras.json is in) */
  private historySeq(sc: Extract<Scene, { kind: 'history' }>): number[] | null {
    const e = this.app.eras, ys = e.years;
    if (!ys.length) return null;
    const kFrom = e.nearest(sc.from), kTo = e.nearest(sc.to ?? ys[ys.length - 1]);
    const dir = kTo >= kFrom ? 1 : -1;
    const seq: number[] = [];
    for (let k = kFrom; ; k += dir) { seq.push(ys[k]); if (k === kTo) break; }
    return seq;
  }

  /** where the scene now playing ends on the film clock, given its length: the next scene's music cue when the
   *  music leads, else start + length */
  private endAt(ms: number): number {
    const c = this.sc;
    c.end = c.sync && c.nextCue != null ? c.nextCue : c.t0 + ms;
    return c.end;
  }

  /** deep time: today's cities and country names leave the map */
  private setAncient(on: boolean) {
    const m = this.app.map;
    if (m.ancient === on) return;
    m.ancient = on;
    m.invalidate();
  }

  /** the history map shows a year before today's cities (≈ 1950) */
  private erasDeep(): boolean {
    const e = this.app.eras;
    return e.active && (e.year ?? Infinity) < DEEP_YEAR;
  }

  /** a burst's camera: a quick move (it lands well inside the beat), or a cut for a hop across the map */
  private burstMove(at: Target, ms: number) {
    const m = this.app.map, v = this.view(at);
    const dur = ms < 1500 ? 450 : Math.min(900, Math.max(450, ms * 0.3));
    if (v) {
      const px = Math.hypot(v[0] - m.cam.x, v[1] - m.cam.y) * Math.min(m.cam.s, v[2]);
      if (px > 2 * Math.hypot(m.W, m.H)) { void this.goTo(at, 0); return; }
    }
    void this.goTo(at, dur);
  }

  private async scene(sc: Scene, tok: number, next?: Scene, prev?: Scene, k = 0, scenes: Scene[] = []): Promise<void> {
    const a = this.app;
    // monsoon and history show the whole land, unless the scene before framed a place on purpose
    const framed = prev?.kind === 'fly';
    const alive = () => this.alive(tok);
    const sync = this.sc.sync;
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
        const eyes = !!sc.eyes && !reducedMotion();
        if (eyes) { card.classList.add('eyes'); this.eyes(sc.hit); } else this.hit(sc.hit);
        this.glow(sc);
        const shown = this.clock() + (eyes ? 1000 : 0);
        const end = this.endAt(this.nominal(sc, k, scenes));
        const ready = (async () => {
          await nextFrame(); // the black is on screen first; the map's heavy changes happen under it
          if (!alive()) return;
          // `keep`: the history year (or lens) on screen stays under the black, for a reveal straight onto it
          if (!sc.keep) { await this.plain(tok); if (!alive()) return; }
          this.untilt();
          if (next) await this.prime(next, sc);
        })();
        await this.holdTo(Math.max(end, shown + readMs(sc.kicker, sc.text))); if (!alive()) return;
        await this.within(ready, 2500); if (!alive()) return;
        card.classList.add('out');
        if (next?.kind === 'history' && next.black) card.classList.add('quick');
        document.body.classList.remove('ix-title-on');
        this.timers.push(window.setTimeout(() => { card.remove(); if (this.card === card) this.card = null; }, 450));
        return;
      }
      case 'fact': {
        // facts and bursts keep the map as the previous scene left it (a lens, a year, a month)
        if (a.panel) a.closePanels();
        this.setAncient(!!sc.ancient || (prev?.kind === 'title' && !!prev.ancient) || this.erasDeep());
        const ms = this.nominal(sc, k, scenes);
        const end = this.endAt(ms);
        const floor = this.factFloor(sc);
        const c0 = sc.count;
        const num = c0 && c0.roll === false ? `${c0.prefix || ''}${c0.to.toLocaleString('en-US')}${c0.suffix || ''}` : undefined;
        if (sc.dark === 'ember') {
          // one small fire, alone; then the words, already complete, and it flares
          this.clearCaption();
          this.darkness(0).classList.add('ember');
          await this.holdTo((sync ? this.sc.t0 : this.clock()) + (sc.alone ?? 1200)); if (!alive()) return;
          this.night?.classList.add('flare');
          this.say(sc.kicker, sc.text, sc.sub, num);
          this.hit(sc.hit);
          this.glow(sc);
          await this.holdTo(Math.max(end, this.clock() + factMs(sc.text, sc.sub))); if (!alive()) return;
          return;
        }
        if (sc.dark === 'zero') { await this.zero(sc); if (!alive()) return; }
        // the camera flies in from the whole land; from one place seen close to the next it cuts, in the dark of the shutter,
        // while the words are already up
        const near = !!sc.at && !sc.dark && !a.monsoon.active && !a.eras.active && prev?.kind !== 'title' && a.map.cam.s > 2.2 * a.homeView().s;
        const fly = !sc.at ? Promise.resolve() : near ? this.cutTo(sc.at, tok) : this.goTo(sc.at, sc.dark ? 0 : Math.max(700, Math.min(1800, ms * 0.55)));
        const shown = this.clock();
        if (sc.count && num === undefined) {
          const c = sc.count;
          this.say(sc.kicker, sc.text, sc.sub, `${c.prefix || ''}0${c.suffix || ''}`);
          // a riser / whoosh leads into the roll; any other hit lands with the number, on the beat
          const lead = sc.hit === 'riser' || sc.hit === 'whoosh';
          if (lead) this.hit(sc.hit);
          const rollMs = Math.min(1500, ms * 0.5);
          if (sc.dark === 'open') {
            // the light grows exactly as the number does
            this.darkness(HOLE[0]);
            const k = Math.max(1, Math.min(1.6, window.innerWidth / 390)), t1 = sync ? Math.max(this.sc.t0, shown) : shown;
            this.frames(() => {
              if (!alive() || !this.night) return false;
              const u = Math.min(1, Math.max(0, (this.clock() - t1) / rollMs));
              this.hole(HOLE[0] + (HOLE[1] * k - HOLE[0]) * (1 - Math.pow(1 - u, 4)), window.innerWidth * 0.5, window.innerHeight * 0.43);
              return u < 1;
            });
          }
          await this.roll(c.to, c.prefix || '', c.suffix || '', rollMs, sync ? Math.max(this.sc.t0, shown) : null); if (!alive()) return;
          if (!lead) this.hit(sc.hit);
          this.glow(sc);
          await this.holdTo(Math.max(end, shown + floor, this.clock() + 400));
        } else {
          this.say(sc.kicker, sc.text, sc.sub, num);
          if (sc.dark !== 'zero') { this.hit(sc.hit); this.glow(sc); } // (the zero came in with them)
          await this.holdTo(Math.max(end, shown + (sc.dark === 'zero' ? factMs(sc.text, sc.sub) : floor)));
        }
        if (!alive()) return;
        // on timers the camera gets a moment to land; on the music the next scene keeps the beat
        if (!sync) { await Promise.race([fly, this.wait(1200)]); if (!alive()) return; }
        if (sc.at?.tilt) this.untilt();
        return;
      }
      case 'burst': {
        if (a.panel) a.closePanels();
        this.setAncient(false);
        const beat = sc.beatMs ?? sleepMs.beat;
        const end = this.endAt(this.nominal(sc, k, scenes));
        // each fact on its own beat of the plan (a long one never pushes the rest late). The light is a shutter: it closes
        // just before the beat, the camera cuts in the dark, and it opens on the beat with the words (a view still being
        // painted holds it shut a moment longer)
        let at = sync ? this.sc.t0 : this.clock();
        const wet = a.monsoon.active; // never over the rain
        let paint = 110, slip = 0; // (slip: how late the last picture opened: a slow device closes that much earlier)
        for (let j = 0; j < sc.facts.length; j++) {
          const f = sc.facts[j];
          const ms = burstMs(beat, f.text);
          // (closed early enough for the last view's painting time, so it opens on the beat)
          const lead = j ? Math.min(SHUT_MAX + Math.min(slip, 150), SHUT + paint * 1.15 + slip) : 0;
          if (j) await this.holdTo(at - lead);
          if (!alive()) return;
          const place = !!f.at && ('city' in f.at || 'lonlat' in f.at);
          let shown = 0;
          const speak = () => { shown = this.clock(); this.say(undefined, f.text, f.sub); this.hit(j === 0 ? sc.hit : 'tick'); };
          // (the first line and its hit are on the beat, over the dark: there was no time to make its picture ready)
          if (!j) speak();
          if (f.at && !wet) {
            this.shut(true);
            await this.wait(SHUT); if (!alive()) return;
            this.subject(f.at, 'country' in f.at);
            this.dim(place && !a.eras.active && state.lens !== 'lights');
            void this.goTo(f.at, 0);
            const cut = this.live();
            await Promise.race([nextFrame().then(() => a.map.painted()), this.wait(SHUT_MAX - SHUT)]); if (!alive()) return;
            paint = Math.max(60, this.live() - cut);
            if (j) { await this.holdTo(at); if (!alive()) return; }
            this.shut(false);
            const after = sc.facts[j + 1] ?? (next?.kind === 'fact' ? next : undefined);
            this.ready(after?.at);
          } else if (j) { await this.holdTo(at); if (!alive()) return; }
          if (j) speak();
          if (f.at && wet) this.burstMove(f.at, ms);
          slip = Math.min(500, Math.max(0, shown - at + slip * 0.5));
          // the beats hold: a picture that opened late gives its time back (its line stays up while the next one is made
          // ready), but none goes before its line can be read at a glance
          at = Math.max(j === sc.facts.length - 1 ? end : at + ms, shown + Math.min(ms, 600));
        }
        await this.holdTo(at); if (!alive()) return;
        this.untilt();
        return;
      }
      case 'city': {
        const c = a.findCity(sc.city);
        if (!c) return;
        this.setAncient(false);
        const end = this.endAt(this.nominal(sc, k, scenes));
        const shown = this.clock();
        const text = sc.text || c.name + (c.epithet ? ` · ${c.epithet}` : '');
        // the caption on the beat; the map goes back to plain (heavy on a slow device) a frame later
        this.say(sc.kicker, text);
        this.hit(sc.hit);
        await nextFrame(); if (!alive()) return;
        await this.plain(tok); if (!alive()) return;
        this.untilt();
        void a.spotlightCity(c, 1600);
        await this.wait(500); if (!alive()) return;
        await this.within(a.openCity(c.id), 3000); if (!alive()) return;
        // the City View closes a little before the next scene: its clean-up (banners redrawn, the spotlight off)
        // is done before the next beat, not on it
        const floor = shown + readMs(sc.kicker, text);
        await this.holdTo(Math.max(end - CLOSE_EARLY, floor, this.clock() + 800)); if (!alive()) return;
        a.closePanels();
        await this.holdTo(Math.max(end, floor)); if (!alive()) return;
        return;
      }
      case 'lens': {
        if (!this.lensKnown(sc.lens)) return;
        if (a.panel) a.closePanels();
        this.setAncient(false);
        const end = this.endAt(this.nominal(sc, k, scenes));
        const ready = state.lens === view(sc.lens); // painted ahead (under a black card or the prologue's last frame)
        // the caption and the hit come with the new colours, not before them: not painted ahead, the whole view
        // is painted in one frame (a short freeze on the beat beats a hit over the old colours), then the camera moves
        if (!ready) { await this.paintLens(sc.lens); if (!alive()) return; }
        const fly = sc.at ? this.goTo(sc.at, 1100) : Promise.resolve();
        const shown = this.clock();
        this.say(sc.kicker, sc.text);
        this.hit(sc.hit);
        this.glow(sc);
        await this.holdTo(Math.max(end, shown + readMs(sc.kicker, sc.text))); if (!alive()) return;
        if (!sync) { await Promise.race([fly, this.wait(1000)]); if (!alive()) return; }
        if (sc.at?.tilt) this.untilt();
        return;
      }
      case 'monsoon': {
        if (!(await this.within(a.monsoon.ensure(), 2500)) || !alive()) return;
        if (a.panel) a.closePanels();
        this.setAncient(false);
        this.untilt();
        const months = monsoonMonths(sc);
        const ms = this.nominal(sc, k, scenes);
        const end = this.endAt(ms);
        this.say(sc.kicker, sc.text);
        this.hit(sc.hit);
        this.glow(sc);
        if (!framed) void a.home(1000);
        if (a.monsoon.month !== months[0] || !a.monsoon.active) {
          // the caption is drawn first: the new month's colours (heavy on a slow device) follow a frame later
          await nextFrame(); if (!alive()) return;
          a.monsoon.setMonth(months[0], 0);
        }
        await this.within(a.setLens(MONSOON_LENS_KEY), 3000); if (!alive()) return;
        if (!a.monsoon.active) return;
        const per = ms / months.length;
        const t0 = sync ? this.sc.t0 : this.clock();
        for (let j = 1; j < months.length; j++) {
          await this.holdTo(t0 + per * j); if (!alive()) return;
          a.monsoon.setMonth(months[j], Math.min(320, per * 0.45));
        }
        // the caption is read once over a run of monsoon scenes: the run's last scene holds it long enough
        const nx = next?.kind === 'monsoon' && next.text === sc.text;
        await this.holdTo(Math.max(end, nx ? 0 : this.capSince + readMs(this.capKick, sc.text))); if (!alive()) return;
        return;
      }
      case 'history': {
        if (!a.historyAvailable) return;
        if (a.panel) a.closePanels();
        this.untilt();
        // on full black (or carrying on from the year on screen) the caption is on the beat and the map catches
        // up unseen; otherwise the map shows the first year before the caption names it
        const early = !!sc.black || (a.eras.active && a.eras.year === a.eras.years[a.eras.nearest(sc.from)]);
        if (sc.black) { const y = $('.ix-black-y', this.blackout()) as HTMLElement; if (!y.textContent) y.textContent = fmtYear(sc.from, { era: true }); y.classList.add('on'); }
        if (early) { this.say(sc.kicker, sc.text); this.hit(sc.hit); }
        await this.within(a.eras.setYear(sc.from), 4000); if (!alive()) return;
        const seq = this.historySeq(sc);
        if (!a.eras.active || !seq) return;
        const end = this.endAt(this.nominal(sc, k, scenes));
        const shown = early ? Math.min(this.clock(), this.capSince) : this.clock();
        this.setAncient(seq[0] < DEEP_YEAR);
        if (!early) { this.say(sc.kicker, sc.text); this.hit(sc.hit); }
        if (!framed) void a.home(sc.black ? 0 : 900);
        const dwell = Math.max(60, sc.dwell ?? sleepMs.dwell);
        // the year counter: a slate at the top left over the map, or (`black`) huge and centred on full black, the
        // land stepping back unseen underneath (it fades back in with the next scene)
        let yel: HTMLElement;
        if (sc.black) {
          const bl = this.blackout();
          yel = $('.ix-black-y', bl) as HTMLElement;
          this.yearEl?.remove();
          this.yearEl = null;
        } else {
          yel = document.createElement('div');
          yel.className = 'ix-year';
          yel.setAttribute('aria-hidden', 'true');
          document.body.appendChild(yel);
          this.yearEl?.remove();
          this.yearEl = yel;
        }
        const show = (y: number) => {
          const t = fmtYear(Math.round(y), { era: true });
          if (!sc.black) { yel.textContent = t; return; }
          const m = /^(.*?)\s*(BCE|CE)$/.exec(t);
          yel.innerHTML = m ? `${esc(m[1])}<small>${m[2]}</small>` : esc(t);
        };
        show(seq[0]);
        // one clock for the map and the counter (the music's, when it plays): snapshots are skipped when the frame
        // rate drops, so the scene keeps its length; the counter rolls to the next year during the last third of
        // each dwell
        await new Promise<void>((resolve) => {
          // on the music the counter runs from the scene's beat (a slow first year is caught up, not added on)
          const t0 = sync ? (sc.black ? this.sc.t0 : Math.max(this.sc.t0, this.clock() - 400)) : this.clock();
          let shownK = 0;
          this.frames(() => {
            const f = (this.clock() - t0) / dwell;
            const j = Math.min(seq.length - 1, Math.max(0, Math.floor(f)));
            if (j !== shownK) { shownK = j; void a.eras.setYear(seq[j]); this.setAncient(seq[j] < DEEP_YEAR); }
            if (j >= seq.length - 1) { show(seq[j]); resolve(); return false; }
            const u = f - j, e = u < 0.66 ? 0 : (u - 0.66) / 0.34;
            show(seq[j] + (seq[j + 1] - seq[j]) * e * e * (3 - 2 * e));
            return true;
          });
        });
        if (!alive()) return;
        if (sc.clear) this.clearCaption(); // the last year stands alone
        await this.holdTo(Math.max(end, shown + readMs(sc.kicker, sc.text), this.clock() + (sc.black ? 150 : 400))); if (!alive()) return;
        if (sc.black) return; // the black stays until the next scene lifts it
        yel.classList.add('out');
        this.timers.push(window.setTimeout(() => { yel.remove(); if (this.yearEl === yel) this.yearEl = null; }, 500));
        return;
      }
      case 'fly': {
        const ms = sc.ms ?? sleepMs.fly;
        const end = this.endAt(this.nominal(sc, k, scenes));
        void this.goTo(sc.to, ms);
        await this.holdTo(end); if (!alive()) return;
        if (sc.to.tilt) this.untilt();
        return;
      }
      case 'cta': {
        if (sc.night && this.night && this.lensKnown('lights') && !reducedMotion()) { await this.nightfall(sc, tok); return; }
        this.dropNight();
        this.setAncient(false);
        await this.plain(tok); if (!alive()) return;
        this.untilt();
        // after a title card: let the card go before the last line comes in (no double exposure)
        if (prev?.kind === 'title') { await this.wait(450); if (!alive()) return; }
        if (a.atHome() || prev?.kind === 'title') void a.home(1100);
        else {
          // from a place seen close: the light goes out, and comes back on over the whole land
          this.shut(true);
          this.clearCaption();
          await this.wait(SHUT + 40); if (!alive()) return;
          void a.home(0);
          await Promise.race([nextFrame().then(() => a.map.painted()), this.wait(900)]); if (!alive()) return;
          this.shutter?.classList.add('slow');
          this.shut(false);
        }
        const kicker = sc.kicker ?? 'Your turn';
        const ms = Math.max(sc.ms ?? sleepMs.cta, readMs(kicker, sc.text));
        this.say(kicker, sc.text);
        this.stopMusic(2.5);
        this.openDoor();
        await this.wait(ms); if (!alive()) return;
        this.finish(true, true, true);
        return;
      }
    }
  }

  /** the film ends on a door, not a wall: the top bar and the search box come back, and the box lights up and asks (the
   *  rest of the controls follow at the hand-over). The next track's credit waits for the visitor's first touch */
  private openDoor() {
    this.app.map.film = null;
    this.app.map.invalidate();
    this.app.sound.holdCredit(Infinity);
    document.body.classList.add('ix-cta');
    const r = this.door(finePointer());
    if (!reducedMotion()) this.hooks.burst(r ? r.left + r.width / 2 : window.innerWidth / 2, r ? r.top + r.height / 2 : window.innerHeight * 0.5);
  }

  /** the hand-over out of a dark scene: the light opens over the whole land at night, holds, and day returns with the
   *  controls. From an ember, it first goes to its own place on the land */
  private async nightfall(sc: Extract<Scene, { kind: 'cta' }>, tok: number) {
    const a = this.app, m = a.map;
    const alive = () => this.alive(tok);
    const W = window.innerWidth, H = window.innerHeight;
    const kicker = sc.kicker ?? 'Your turn';
    this.setAncient(false);
    this.untilt();
    this.subject(undefined, false);
    this.stopMusic(2.5);
    this.app.sound.holdCredit(Infinity);
    if (state.lens !== 'lights') { await this.within(a.setLens('lights'), 1500); if (!alive()) return; }
    let x = W / 2, y = H * 0.43, r0 = HOLE[1] * Math.max(1, Math.min(1.6, W / 390));
    if (sc.night?.from) {
      this.clearCaption();
      // (a hole of light closes on its place first, and the camera steps back in the dark)
      if (!this.night?.classList.contains('ember')) { await this.ease(480, (u) => this.hole(r0 * (1 - u), x, y)); if (!alive()) return; }
      await this.within(a.home(0), 500); if (!alive()) return;
      const [wx, wy] = lonLatToXY(a.d, sc.night.from[0], sc.night.from[1]);
      const [tx, ty] = m.toScreen(wx, wy);
      const x0 = x, y0 = y;
      this.night?.classList.remove('flare');
      this.night?.classList.add('slide');
      if (this.night?.classList.contains('ember')) await this.ease(500, (u) => { x = x0 + (tx - x0) * u; y = y0 + (ty - y0) * u; this.hole(0, x, y); });
      else { x = tx; y = ty; this.hole(0, x, y); }
      if (!alive()) return;
      r0 = 0;
      await this.within(m.painted(), 600); if (!alive()) return;
    } else void a.home(1600);
    const R = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)) * 1.7;
    this.night?.classList.add('open');
    this.say(kicker, sc.text);
    const shown = this.live();
    await this.ease(1600, (u) => this.hole(r0 + (R - r0) * u * u * u, x, y)); if (!alive()) return;
    this.dropNight(false);
    await this.wait(Math.max(2400, readMs(kicker, sc.text) - (this.live() - shown))); if (!alive()) return;
    // day
    m.crossfade(900);
    void a.setLens(null);
    this.openDoor();
    await this.wait(900); if (!alive()) return;
    this.finish(true, true, true);
  }

  /** two amber glints in the dark: half a second of nothing, then they open (the hit with them), blink once, and stay a
   *  moment over the next scene before they go out */
  private eyes(hit?: Hit) {
    const el = document.createElement('div');
    el.className = 'ix-eyes';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<i></i><i></i>';
    document.body.appendChild(el);
    void this.wait(500).then(() => { if (el.isConnected) { el.classList.add('on'); this.hit(hit); } });
    void this.wait(1700).then(() => el.classList.add('blink'));
    void this.wait(3500).then(() => { el.classList.add('out'); window.setTimeout(() => el.remove(), 500); });
  }

  /** a huge 0 alone on black, on the beat; then it opens and the land is inside it */
  private async zero(sc: Extract<Scene, { kind: 'fact' }>) {
    const tok = this.token;
    this.clearCaption();
    const el = this.layer('ix-zero', `<svg viewBox="-100 -100 200 200"><defs><linearGradient id="ix-z" x1="0.2" y1="0" x2="0.75" y2="1"><stop offset="0" stop-color="#fff6d0"/><stop offset="0.42" stop-color="#f2d488"/><stop offset="0.78" stop-color="#c9964a"/><stop offset="1" stop-color="#8f6226"/></linearGradient></defs>
      <path d="M-4000-4000H4000V4000H-4000Z M0-94C40-94 66-56 66 0S40 94 0 94S-66 56-66 0S-40-94 0-94Z" fill="#000" fill-rule="evenodd"/><path class="z-in" d="M0-86C28-86 46-52 46 0S28 86 0 86S-46 52-46 0S-28-86 0-86Z" fill="#000"/>
      <path d="M0-94C40-94 66-56 66 0S40 94 0 94S-66 56-66 0S-40-94 0-94Z M0-85C-27-85-45-51-45 0S-27 85 0 85S45 51 45 0S27-85 0-85Z" fill="url(#ix-z)" fill-rule="evenodd"/></svg>`);
    this.dropNight(false);
    if (this.card) { this.card.remove(); this.card = null; } // (a cut from the card's black to the zero's)
    this.hit(sc.hit);
    this.glow(sc);
    if (sc.at) void this.goTo(sc.at, 0);
    const t0 = this.sc.sync ? this.sc.t0 : this.clock();
    await this.holdTo(t0 + ZERO_ALONE); if (!this.alive(tok)) return;
    el.classList.add('open');
    await this.holdTo(t0 + ZERO_MS);
    this.timers.push(window.setTimeout(() => el.remove(), 60));
  }

  /** prefers-reduced-motion: a few still pictures with simple fades, then the hand-over (~10 s) */
  private async calm(tok: number, v: IntroVariant) {
    const a = this.app;
    const cta = v.scenes.find((s): s is Extract<Scene, { kind: 'cta' }> => s.kind === 'cta');
    this.phase = 'film';
    openFilm(() => this.finish());
    markIntroSeen(v.id);
    document.body.classList.add('ix-film');
    this.showCtl();
    const cover = this.layer('ix-still on');
    for (const st of v.stills ?? stillsOf(v)) {
      // out, the picture changes unseen, in
      this.clearCaption();
      cover.classList.add('on');
      await this.wait(420); if (!this.alive(tok)) return;
      const y = st.year;
      if (y != null && a.historyAvailable) await this.within(a.eras.setYear(y), 2500);
      else if (a.eras.active) await this.within(a.setLens(null), 2500);
      if (!this.alive(tok)) return;
      this.setAncient(y != null && y < DEEP_YEAR);
      if (!st.black) {
        await this.within(a.map.painted(), 1500); if (!this.alive(tok)) return;
        cover.classList.remove('on');
      }
      this.say(st.kicker, st.text, st.sub, st.num);
      await this.wait(Math.max(2400, readMs(st.kicker, st.text, st.num, st.sub))); if (!this.alive(tok)) return;
    }
    this.clearCaption();
    cover.classList.add('on');
    await this.wait(420); if (!this.alive(tok)) return;
    await this.plain(tok); if (!this.alive(tok)) return;
    this.setAncient(false);
    void a.home(0);
    cover.classList.remove('on');
    this.say(cta?.kicker ?? 'Your turn', cta?.text ?? 'Find your city.');
    this.openDoor();
    await this.wait(2600);
    cover.remove();
    if (!this.alive(tok)) return;
    this.finish(true, true, true);
  }
}

/** a film's still pictures when it names none: its first three lines */
function stillsOf(v: IntroVariant): Still[] {
  const out: Still[] = [];
  for (const sc of v.scenes) {
    if (out.length >= 3) break;
    if (sc.kind === 'title') out.push({ kicker: sc.kicker, text: sc.text, black: true });
    else if (sc.kind === 'fact') out.push({ kicker: sc.kicker, text: sc.text, sub: sc.sub, num: sc.count ? `${sc.count.prefix || ''}${sc.count.to.toLocaleString('en-US')}${sc.count.suffix || ''}` : undefined });
    else if (sc.kind === 'burst' && sc.facts[0]) out.push({ text: sc.facts[0].text, sub: sc.facts[0].sub });
  }
  return out;
}
