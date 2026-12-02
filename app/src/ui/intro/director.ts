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
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
const whenIdle = (f: () => void) => {
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (ric) ric(f, { timeout: 1200 }); else window.setTimeout(f, 250);
};

interface Cue { at: number; text: string; hit: Hit; kicker: boolean; sting?: boolean }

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
    // a replay starts from the plain map, whatever the visitor had open (a first lens painted under the
    // prologue's last frame stays)
    const s0 = v.scenes[0];
    await this.plain(tok, s0?.kind === 'lens' ? s0.lens : undefined);
    if (!this.alive(tok)) return;
    const scenes: Scene[] = v.scenes[v.scenes.length - 1]?.kind === 'cta' ? v.scenes
      // every film ends with the hand-over, even if its author forgot the CTA
      : [...v.scenes, { kind: 'cta', kicker: 'Your turn', text: 'Click anything. Explore.' }];
    // the film locks to its music: scene 0 starts at musicStart on the track, each later one where the previous
    // one's planned length (or its own cue) puts it. A prologue that was skipped or did not play leaves the
    // music early: it is moved to where the film starts. Without the music the film runs on its timers.
    let plan = (v.musicStart ?? MUSIC_START) * 1000;
    // (a track that cannot be moved: the whole plan moves to the music instead, still locked to it)
    let shift = 0;
    if (this.synced()) {
      const c = this.clock();
      if ((c < plan - 1500 || c > plan + 3000) && !this.setClock(plan, true)) shift = c - plan;
    } else this.setClock(plan);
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
      if (!(sc.kind === 'history' && sc.black)) this.liftBlack();
      this.trace(k, sc, t0, sync);
      // (the next scene's lens is painted `lead` before its beat, under this scene's caption)
      const pre = lead && nx?.kind === 'lens' ? this.holdTo(this.sc.end - lead).then(() => (this.alive(tok) ? this.paintLens(nx.lens) : undefined)) : null;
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
    // without the prologue the music starts where the film's first scene sits in it
    s.playIntro(v.music, this.withPrologue ? 0 : (v.musicStart ?? MUSIC_START));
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
    this.liftBlack(fade && !clean);
    this.setAncient(false);
    this.app.map.holdUntil = 0;
    this.app.sound.hush(false);
    // a music credit held back for the last caption may show once the caption has gone
    this.app.sound.holdCredit(fade ? 500 : 0);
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
      // On the music, the film follows the track: it ends (its last line read) exactly at the film's musicStart,
      // so the first scene lands on its phrase whatever the device's load. closeT: when, in film time, the last
      // line has been read (the captions queue one after another at reading pace)
      let closeT = handoff, capEnd = 0;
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
        let t = 0, last: number | null = null, k = 0, done = false;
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
          // the film holds its last (home-view) frame until the last line has been read (and, on the music, until
          // the track reaches the film's first scene; never more than a few seconds)
          if (t >= handoff && k >= cues.length && !queue.length && (!cur || now - shownAt >= cur.ms - (sync ? 250 : 0))) {
            if (!waitFrom) waitFrom = now;
            // (closing a little early leaves the film's setup time: the first scene then waits for its beat, the last
            // line staying up until it comes)
            if (!sync || clk >= mStart - 250 - 2 * gap || now - waitFrom > 3000) { close(true, sync); return false; }
          }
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

  /** the film clock (ms). While the intro music audibly plays it is the track's position (Sound.introTime), so
   *  scenes land on the music whatever the device's load; otherwise wall time, carrying on from it. When the
   *  music comes back out of step (unmuted mid-film, after buffering) it is moved to the film. */
  private clock(): number {
    const w = performance.now();
    const m = this.music ? this.app.sound.introTime() : null;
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
    this.clkOff = ms - performance.now();
    this.clkInit = true;
    if (music) this.clkMusic = false;
    return true;
  }

  /** wait until the film clock reaches `until` (ms). On the music it is re-checked as it nears; it never waits
   *  more than its wall-clock length + HOLD_SLACK */
  private holdTo(until: number): Promise<void> {
    return new Promise((resolve) => {
      const w0 = performance.now();
      const budget = Math.max(0, until - this.clock()) + HOLD_SLACK;
      const m = this.app.map;
      let done = false;
      const check = (frame: boolean): number => {
        if (done) return -1;
        const rem = until - this.clock();
        // (a busy main thread starves timers but still draws frames: a frame may end the wait a moment early,
        // rather than leave it to a timer that fires frames late)
        if (rem <= 2 || (frame && rem <= Math.min(40, m.frameGap / 2)) || performance.now() - w0 >= budget) { done = true; resolve(); return -1; }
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
    const at = 'at' in next && next.at ? next.at : next.kind === 'fly' ? next.to : null;
    if (at) void this.goTo({ ...at, tilt: false } as Target, 0);
    if (next.kind === 'lens' && this.lensKnown(next.lens)) { await this.within(a.setLens(next.lens), 2500); return; }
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
    await this.within(a.setLens(key), 3000);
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
    if (!sc || sc.kind !== 'lens' || !this.lensKnown(sc.lens) || state.lens === sc.lens) return;
    if (sc.at && !('home' in sc.at)) return; // the camera move belongs to the scene
    void this.app.setLens(sc.lens);
  }

  private lensKnown(key: string) {
    return key === 'history' || key === MONSOON_LENS_KEY || this.app.d.lenses.some((l) => l.key === key);
  }

  // ------------------------------------------------------------------ scenes
  /** a scene's planned length (ms) at its reading-time floor (history: once its years are known) */
  private nominal(sc: Scene, k: number, scenes: Scene[]): number {
    switch (sc.kind) {
      case 'title': return Math.max(sc.ms ?? sleepMs.title, readMs(sc.kicker, sc.text));
      case 'fact': return Math.max(sc.ms ?? sleepMs.fact, factMs(sc.text, sc.sub) + (sc.count ? 400 : 0));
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
        return (n - 1) * dwell + Math.max(900, dwell * 2, readMs(sc.kicker, sc.text) - n * dwell);
      }
      case 'fly': return (sc.ms ?? sleepMs.fly) + (sc.to.tilt ? 300 : 0);
      case 'cta': return Math.max(sc.ms ?? sleepMs.cta, readMs(sc.kicker ?? 'Your turn', sc.text));
    }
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
    if (!on) m.ancientFocus = null;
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
        this.hit(sc.hit);
        const shown = this.clock();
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
        document.body.classList.remove('ix-title-on');
        this.timers.push(window.setTimeout(() => { card.remove(); if (this.card === card) this.card = null; }, 450));
        return;
      }
      case 'fact': {
        // facts and bursts keep the map as the previous scene left it (a lens, a year, a month)
        if (a.panel) a.closePanels();
        // (in deep time only the wonder at the scene's own place keeps its medallion)
        const focus = this.focusOf(sc.at);
        if (String(focus) !== String(a.map.ancientFocus)) { a.map.ancientFocus = focus; a.map.invalidate(); }
        this.setAncient(!!sc.ancient || (prev?.kind === 'title' && !!prev.ancient) || this.erasDeep());
        const ms = this.nominal(sc, k, scenes);
        const end = this.endAt(ms);
        const floor = factMs(sc.text, sc.sub) + (sc.count ? 400 : 0);
        const fly = sc.at ? this.goTo(sc.at, Math.max(700, Math.min(1800, ms * 0.55))) : Promise.resolve();
        const shown = this.clock();
        if (sc.count) {
          const c = sc.count;
          this.say(sc.kicker, sc.text, sc.sub, `${c.prefix || ''}0${c.suffix || ''}`);
          // a riser / whoosh leads into the roll; any other hit lands with the number, on the beat
          const lead = sc.hit === 'riser' || sc.hit === 'whoosh';
          if (lead) this.hit(sc.hit);
          const rollMs = Math.min(1500, ms * 0.5);
          await this.roll(c.to, c.prefix || '', c.suffix || '', rollMs, sync ? Math.max(this.sc.t0, shown) : null); if (!alive()) return;
          if (!lead) this.hit(sc.hit);
          await this.holdTo(Math.max(end, shown + floor, this.clock() + 400));
        } else {
          this.say(sc.kicker, sc.text, sc.sub);
          this.hit(sc.hit);
          await this.holdTo(Math.max(end, shown + floor));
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
        // each fact on its own beat of the plan (a long one never pushes the rest late)
        let at = sync ? this.sc.t0 : this.clock();
        for (let j = 0; j < sc.facts.length; j++) {
          const f = sc.facts[j];
          const ms = burstMs(beat, f.text);
          if (j) await this.holdTo(at);
          if (!alive()) return;
          const shown = this.clock();
          this.say(undefined, f.text, f.sub);
          this.hit(j === 0 ? sc.hit : 'tick');
          if (f.at) this.burstMove(f.at, ms);
          at += ms;
          // the floor: long enough to read the headline (the place under it is a glance)
          const floor = Math.min(ms, Math.max(800, 250 + 230 * words(f.text)));
          if (j === sc.facts.length - 1) at = end;
          at = Math.max(at, shown + floor);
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
        const ready = state.lens === sc.lens; // painted ahead (under a black card or the prologue's last frame)
        // the caption and the hit come with the new colours, not before them: not painted ahead, the whole view
        // is painted in one frame (a short freeze on the beat beats a hit over the old colours), then the camera moves
        if (!ready) { await this.paintLens(sc.lens); if (!alive()) return; }
        const fly = sc.at ? this.goTo(sc.at, 1100) : Promise.resolve();
        const shown = this.clock();
        this.say(sc.kicker, sc.text);
        this.hit(sc.hit);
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
        if (sc.black) { const y = $('.ix-black-y', this.blackout()) as HTMLElement; if (!y.textContent) y.textContent = fmtYear(sc.from, { era: true }); }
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
          const t0 = sync ? Math.max(this.sc.t0, this.clock() - 400) : this.clock();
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
        await this.holdTo(Math.max(end, shown + readMs(sc.kicker, sc.text), this.clock() + 400)); if (!alive()) return;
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
        this.setAncient(false);
        await this.plain(tok); if (!alive()) return;
        this.untilt();
        // after a title card: let the card go before the last line comes in (no double exposure)
        if (prev?.kind === 'title') { await this.wait(450); if (!alive()) return; }
        void a.home(1100);
        const kicker = sc.kicker ?? 'Your turn';
        const ms = Math.max(sc.ms ?? sleepMs.cta, readMs(kicker, sc.text));
        this.say(kicker, sc.text);
        // the next track's "now playing" credit waits until this last line has gone (it would cover it on phones)
        this.app.sound.holdCredit(ms + 900);
        this.stopMusic(2.5);
        // the top bar and the search box come back and the search box lights up: the film ends on a door,
        // not a wall (the rest of the controls follow at the hand-over)
        document.body.classList.add('ix-cta');
        const r = this.door(finePointer());
        if (!reducedMotion()) this.hooks.burst(r ? r.left + r.width / 2 : window.innerWidth / 2, r ? r.top + r.height / 2 : window.innerHeight * 0.5);
        await this.wait(ms); if (!alive()) return;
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
