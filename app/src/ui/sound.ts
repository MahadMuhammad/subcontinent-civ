// Sound: background music (exploration playlist ↔ History track ↔ tour track, ~1.5 s crossfades), the
// first-screen intro films' music (an 'intro' override over the mode playlist) and their cinematic hits (real
// recorded one-shots, audio/hits/), the map's own three soft drum strokes (play()) and optional tour narration (Web Speech
// API). Nothing is synthesized: every sound is cut from a real recording (trailer/make_sfx.py).
//
// Browser rules: nothing plays before the first user gesture; the AudioContext is created inside that
// gesture. Files load lazily (preload="none") from audio/, same origin (CSP media-src 'self'); a file that
// fails to load is skipped silently. Music pauses while the tab is hidden. Preferences persist in
// localStorage (scc.sound.v1, guarded). Automation (navigator.webdriver, or any window.civ call) turns
// sound off for the session so the trailer capture under Playwright's fake clock is never affected
// (window.__sccCine, set by a test, keeps it on so the intro films can be checked with sound).
import { ICON_MUTE, ICON_SOUND } from './intro/icons';
import { esc } from '../format';
import { $ } from './dom';
import { icon } from './icons';
import { automatedBrowser, storeJSON, storeSet } from './prefs';
import './credits.css';

export type SoundMode = 'explore' | 'history' | 'tour';
/** the map's own sounds, for sound.play(): one soft recorded drum stroke each, well under the music.
 *  `open`: a card or panel opens (0.4 s, light); `arrive`: the map lands on a place (1 s, low, ringing out);
 *  `place`: a choice is set down (0.4 s, light and higher). Buttons, menus and hovers stay silent. */
export type UISound = 'open' | 'arrive' | 'place';

/** a music file and the piece(s) in it (all by Kevin MacLeod, CC BY 4.0); `with`: a second piece in the same file */
export interface MusicTrack { file: string; title: string; with?: string }

export const MUSIC: Record<SoundMode | 'intro', MusicTrack[]> = {
  explore: [
    { file: 'ambient-dhaka.mp3', title: 'Dhaka' },
    { file: 'ambient-hidden-wonders.mp3', title: 'Hidden Wonders' },
    { file: 'ambient-jalandhar.mp3', title: 'Jalandhar' },
  ],
  history: [{ file: 'history-our-story-begins.mp3', title: 'Our Story Begins' }],
  tour: [{ file: 'tour-vadodora.mp3', title: 'Vadodora' }],
  // first-screen intro films: ~40–47 s excerpts (suspense, then the groove), cut on bar lines so they loop
  intro: [
    { file: 'intro-dhaka.mp3', title: 'Dhaka' },
    { file: 'intro-jalandhar.mp3', title: 'Jalandhar' },
    { file: 'intro-naraina.mp3', title: 'Naraina' },
    { file: 'intro-vadodara.mp3', title: 'Vadodora' },
    { file: 'intro-discovery.mp3', title: 'Discovery Hit', with: 'Vadodora' },
    // Hidden Wonders bars 16-144: groove, four bars of santur and strings alone, groove (trailer/make_intro_audio_wonders.py)
    { file: 'intro-wonders.mp3', title: 'Hidden Wonders' },
    // Jalandhar beats 68–148: groove, soft section, near-silent breakdown, drop (the roof-of-the-world film)
    { file: 'intro-summit.mp3', title: 'Jalandhar' },
    // breakdown-then-drop excerpts: the track's quiet passage carries a film's held silence, the band's return its reveal
    { file: 'intro-monsoon.mp3', title: 'Jalandhar' },
    { file: 'intro-coasts.mp3', title: 'Dhaka' },
    // ~59 s cues that hold their breath for two bars where a film cuts to black (trailer/make_intro_cues_b.py)
    { file: 'intro-megacities.mp3', title: 'Jalandhar' },
    { file: 'intro-faiths.mp3', title: 'Vadodora' },
    // the flagship films: Jalandhar re-cut so its breakdown sits under their black cards (trailer/make_intro_recuts.py)
    { file: 'intro-rewind-2.mp3', title: 'Jalandhar' },
    { file: 'intro-seven.mp3', title: 'Jalandhar' },
  ],
};
const ALL_TRACKS = [...MUSIC.explore, ...MUSIC.history, ...MUSIC.tour, ...MUSIC.intro];

/** IntroMusic key (ui/intro/types.ts) → file */
const introFile = (key: string): string | null => MUSIC.intro.find((t) => t.file === `${key}.mp3`)?.file ?? null;

/** every piece the site can play, once each */
const PIECES = [...new Set(ALL_TRACKS.flatMap((t) => (t.with ? [t.title, t.with] : [t.title])))];

/** Cinematic hits (the intro films' accents): real one-shots cut from Kevin MacLeod recordings (CC BY 4.0) by
 *  trailer/make_sfx.py, which lists each sample's source and timestamp. audio/hits/<name>.mp3 (the files listed in HIT_FILES);
 *  about 100 KB in all, fetched and decoded only after the audio is unlocked. */
// Only low, percussive hits that sit in key with the intro music: no chimes, gamelan, bells, gongs, crashes or
// orchestral hits with metallic partials (they read as "coins"), and no tick trains. braam = the Ambush hit,
// boom = Naraina's final drum hit (without its cymbal); 'tick' and 'shimmer' play nothing.
const HIT_FILES: Record<string, string[]> = {
  braam: ['braam-5'], boom: ['boom-4'], tick: [], riser: ['riser-3'], whoosh: ['whoosh-1'], shimmer: [],
};
/** the map's own sounds (play()): single drum strokes between rests, all from “Western Streets” */
const UI_FILES: Record<UISound, string> = { open: 'open-1', arrive: 'arrive-1', place: 'place-1' };
/** their levels on the effects bus. The files are matched at (momentary max) open and place −22, arrive −20 LUFS;
 *  at the default volume that is about −38, −39 and −34 LUFS, under the music's −29 */
const UI_LEVEL: Record<UISound, number> = { open: 0.18, arrive: 0.22, place: 0.16 };
/** the same stroke again within this time (ms), or a light one on top of an arrival, is dropped */
const UI_GAP = 140;
/** the pieces the site's hits are cut from (credited with the music) — braam: “Ambush”; boom: “Naraina”;
 *  riser: “Western Streets” (an unpitched drum roll); whoosh: “Redletter”; the map's open / arrive / place strokes:
 *  “Western Streets” */
export const HIT_SOURCES = ['Ambush', 'Naraina', 'Western Streets', 'Redletter'];

/** HTML credit line (sound menu + Civilopedia "About") */
export function musicCreditsHTML(): string {
  const fx = HIT_SOURCES.filter((t) => !PIECES.includes(t));
  return `Music: Kevin MacLeod (<a href="https://incompetech.com/" target="_blank" rel="noopener noreferrer">incompetech.com</a>), licensed under
    <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a> —
    ${PIECES.map((t) => `“${esc(t)}”`).join(', ')}. The drums and other sound effects are cut from these and from his
    ${fx.map((t) => `“${esc(t)}”`).join(', ').replace(/, ([^,]*)$/, ' and $1')}.`;
}

interface Prefs { on: boolean; music: boolean; effects: boolean; narration: boolean; volume: number }
const KEY = 'scc.sound.v1';
const DEFAULTS: Prefs = { on: true, music: true, effects: true, narration: false, volume: 0.35 };
const FADE = 1.5;
const DUCK = 0.4;
/** crossfade into an intro track */
const INTRO_XFADE = 0.8;
/** cinematic hits: the level of each. Set by what a phone speaker can play (above 300 Hz; 100 ms maximum, through the
 *  limiter, at the default volume): braam −26.5 dBFS and boom −31, with the film music at −27.5 to −36.5 there. The cuts
 *  before these (braam-4, boom-2) sat at −43 and −49, so on a phone they were not there at all. */
const HIT_LEVEL: Record<string, number> = { braam: 0.68, boom: 0.5, tick: 0.15, riser: 0.27, whoosh: 0.27, shimmer: 0.15 };
/** a hit whose file is still loading plays when it is ready if it is at most this late (s), else it is skipped */
const HIT_LATE = 0.35;
/** an intro film's hush (a black card in a quiet passage): the music drops ~13 dB under a gentle low-pass, going
 *  down over HUSH_IN s and coming back over HUSH_OUT s */
const HUSH_GAIN = 0.224;
const HUSH_LP = 1100;
const HUSH_IN = 0.15;
const HUSH_OUT = 0.25;
/** an intro film's music plays this much above the map's (≈ +5 dB): it is the foreground there. It falls back with the
 *  fade that ends the film. Capped at high volumes, so music plus a hit stays clear of clipping. */
const INTRO_LEVEL = 1.78;
/** a file that failed to load is asked for again after this long (ms), when the connection returns, or when the visitor
 *  turns sound on */
const RETRY_MS = 30000;

interface Track { file: string; el: HTMLAudioElement; gain: GainNode | null; level: number; failed: boolean; timer: number }

type AC = typeof AudioContext;

export class Sound {
  prefs: Prefs;
  /** session-only off switch (automation) — never persisted */
  private suppressed = automatedBrowser() && !(window as unknown as { __sccCine?: boolean }).__sccCine;
  private unlocked = false;
  private ctx: AudioContext | null = null;
  private musicBus: GainNode | null = null;
  /** musicBus → hushLP → hushGain → speakers (an intro film's hush; transparent otherwise) */
  private hushLP: BiquadFilterNode | null = null;
  private hushGain: GainNode | null = null;
  private hushed = false;
  private held = false;
  private retryTimer = 0;
  private fxBus: GainNode | null = null;
  /** cinematic hits → a fast limiter → fxBus (keeps a hit plus the music clear of clipping at any volume) */
  private hitBus: AudioNode | null = null;
  /** decoded hit samples by file name (null: failed to load), the pending loads and the round-robin per kind */
  private hitBufs = new Map<string, AudioBuffer | null>();
  private hitLoads = new Map<string, Promise<AudioBuffer | null>>();
  private hitNext: Record<string, number> = {};
  private hitsQueued = false;
  private uiAt = 0;
  private mode: SoundMode = 'explore';
  private cur: Track | null = null;
  private tracks = new Map<string, Track>();
  private order: string[] = [];
  private oi = 0;
  private advancing = false;
  private menu: HTMLElement | null = null;
  readonly speechSupported: boolean;
  speaking = false;
  private utt: SpeechSynthesisUtterance | null = null;
  private voice: SpeechSynthesisVoice | null = null;
  private speakTimer = 0;
  private gestureArmed = false;
  private announced = '';
  private npEl: HTMLElement | null = null;
  private npTimer = 0;
  /** file of the intro track while an intro film plays (overrides the mode's music), else null */
  private intro: string | null = null;
  /** performance.now() of the last AudioContext resume() request (a hit may be scheduled while it is pending) */
  private resumeAt = 0;
  /** the intro track's position across loops: completed loops (s) and the last position read */
  private introLoops = 0;
  private introLast = -1;
  /** "now playing" credits wait until this time (performance.now): an intro film's last caption is up */
  private creditAt = 0;
  private creditTimer = 0;
  private creditFile: string | null = null;
  /** UI listeners (tour card narration button) */
  onChange: (() => void)[] = [];

  constructor() {
    this.prefs = storeJSON<Prefs>(KEY, DEFAULTS);
    const vol = typeof this.prefs.volume === 'number' ? this.prefs.volume : NaN; // (0 is a choice, not a missing value)
    this.prefs.volume = Number.isFinite(vol) ? Math.min(1, Math.max(0, vol)) : DEFAULTS.volume;
    this.order = shuffle(MUSIC.explore.map((t) => t.file));
    this.speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
    this.armGesture();
    document.addEventListener('visibilitychange', () => this.onVisibility());
    window.addEventListener('online', () => this.retry());
    if (this.speechSupported) {
      try { speechSynthesis.addEventListener?.('voiceschanged', () => { this.voice = null; }); } catch { /* old API */ }
    }
  }

  get enabled() { return this.prefs.on && !this.suppressed; }
  get narrationOn() { return this.speechSupported && this.enabled && this.prefs.narration; }

  // ------------------------------------------------------------------ controls
  /** top-bar 🔊 / 🔇 (and key M) */
  toggle(on = !this.enabled) {
    this.suppressed = false;
    this.prefs.on = on;
    this.save();
    if (on && !this.unlocked) this.unlock(false);
    if (on) this.forgive(); // files that failed earlier get another chance
    this.apply();
    if (!on) this.cancelSpeech();
    this.render();
  }

  /** automation: civ.setSound(on) — session only */
  setSession(on: boolean) {
    this.suppressed = !on;
    if (on) this.prefs.on = true;
    this.apply();
    if (!on) this.cancelSpeech();
    this.render();
  }

  /** window.civ was used (trailer capture): silence for the rest of the session */
  suppress() { if (!this.suppressed) this.setSession(false); }

  set(k: 'music' | 'effects' | 'narration', v: boolean) {
    this.prefs[k] = v;
    if (v && !this.prefs.on) this.prefs.on = true;
    this.suppressed = false;
    this.save();
    if (k === 'narration' && !v) this.cancelSpeech();
    this.apply();
    this.render();
  }

  setVolume(v: number) {
    this.prefs.volume = Math.min(1, Math.max(0, v));
    this.save();
    this.levels();
  }

  state() {
    return { enabled: this.enabled, unlocked: this.unlocked, mode: this.mode, intro: this.intro, music: this.prefs.music, effects: this.prefs.effects, narration: this.prefs.narration, volume: this.prefs.volume, playing: !!this.cur && !this.cur.el.paused, track: this.cur?.file ?? null, speaking: this.speaking };
  }

  private save() { storeSet(KEY, JSON.stringify(this.prefs)); }

  // ------------------------------------------------------------------ engine
  /** Wait for a user activation. Only pointerup / touchend / click / keydown count as activation on touch
   *  devices (a touch pointerdown does not), so playback started from them is allowed. Re-armed whenever the
   *  browser still refuses play(). */
  private armGesture() {
    if (this.gestureArmed) return;
    this.gestureArmed = true;
    const events = ['pointerup', 'touchend', 'click', 'keydown'];
    const gesture = (e: Event) => {
      for (const t of events) window.removeEventListener(t, gesture, true);
      this.gestureArmed = false;
      // a click on the sound button itself decides (it may be a "mute" click)
      const own = (e.target as HTMLElement | null)?.closest?.('[data-adv="__sound"], .snd-pop');
      // the AudioContext is created now, inside the gesture; the music starts once this event has been handled,
      // so an intro's tap handler (which runs after this capture listener) can pick its own track first
      // (play() a moment later is still covered by the gesture's activation)
      this.unlock(false);
      if (!own) window.setTimeout(() => this.apply(2), 0);
    };
    for (const t of events) window.addEventListener(t, gesture, { capture: true, passive: true });
  }

  private unlock(start: boolean) {
    if (this.unlocked) return;
    this.unlocked = true;
    if (!this.enabled) return;
    this.ensureCtx();
    if (start) this.apply(2);
  }

  private ensureCtx() {
    if (this.ctx) { if (this.asleep(this.ctx) && !document.hidden) this.resume(this.ctx); return; }
    const C = (window.AudioContext || (window as unknown as { webkitAudioContext?: AC }).webkitAudioContext) as AC | undefined;
    if (!C) return;
    try {
      const ctx = new C();
      this.musicBus = ctx.createGain();
      this.fxBus = ctx.createGain();
      let out: AudioNode = ctx.destination;
      try {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 20000; lp.Q.value = 0.5;
        const g = ctx.createGain();
        lp.connect(g); g.connect(ctx.destination);
        this.hushLP = lp; this.hushGain = g;
        out = lp;
      } catch { this.hushLP = null; this.hushGain = null; }
      this.musicBus.connect(out);
      this.fxBus.connect(ctx.destination);
      this.ctx = ctx;
      this.levels();
      if (ctx.state === 'suspended') this.resume(ctx);
    } catch { this.ctx = null; }
  }

  /** not running, but it can be woken: 'suspended', or (iPhone, after a call) 'interrupted' */
  private asleep(ctx: AudioContext): boolean { return ctx.state !== 'running' && ctx.state !== 'closed'; }

  private resume(ctx: AudioContext) {
    this.resumeAt = performance.now();
    try { ctx.resume().catch(() => {}); } catch { /* old API */ }
  }

  /** bus levels from volume + ducking (music) */
  private levels() {
    const v = this.prefs.volume;
    const duck = this.speaking ? DUCK : 1;
    if (this.ctx && this.musicBus && this.fxBus) {
      const now = this.ctx.currentTime;
      for (const [g, val] of [[this.musicBus, v * duck], [this.fxBus, Math.min(1, v / 0.35) * 0.9]] as const) {
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(g.gain.value, now);
        g.gain.linearRampToValueAtTime(val, now + 0.25);
      }
    } else for (const t of this.tracks.values()) this.elVolume(t);
  }

  private elVolume(t: Track) {
    if (t.gain) return;
    try { t.el.volume = Math.min(1, Math.max(0, t.level * this.prefs.volume * (this.speaking ? DUCK : 1))); } catch { /* iOS: read-only */ }
  }

  private get wantMusic() { return this.enabled && this.prefs.music && this.unlocked && !document.hidden; }

  /** a track's playing level: an intro film's music is the foreground, the map's sits under everything */
  private full(t: Track): number {
    return t.file === this.intro ? Math.max(1, Math.min(INTRO_LEVEL, 1.1 / Math.max(0.1, this.prefs.volume))) : 1;
  }

  /** every file that failed may be asked for again */
  private forgive() {
    window.clearTimeout(this.retryTimer);
    this.retryTimer = 0;
    for (const t of this.tracks.values()) if (t.failed) { t.failed = false; try { t.el.load(); } catch { /* play() asks again */ } }
    for (const [k, b] of this.hitBufs) if (b === null) { this.hitBufs.delete(k); this.hitLoads.delete(k); }
  }

  /** ask again for what failed (the connection is back, or a while has passed) */
  private retry() {
    if (![...this.tracks.values()].some((t) => t.failed)) return;
    this.forgive();
    if (!this.cur || this.cur.el.paused) this.apply();
  }

  private fail(t: Track) {
    t.failed = true;
    window.clearTimeout(this.retryTimer);
    this.retryTimer = window.setTimeout(() => this.retry(), RETRY_MS);
  }

  /** bring playback in line with prefs / mode / visibility */
  private apply(fadeIn = FADE) {
    if (!this.wantMusic) {
      if (this.cur) this.fadeOut(this.cur, document.hidden ? 0 : 0.6);
      return;
    }
    this.ensureCtx();
    const want = this.intro ?? this.trackFor(this.mode);
    if (this.cur && this.cur.file === want && !this.cur.failed) {
      if (this.cur.el.paused || this.cur.level < this.full(this.cur)) this.fadeIn(this.cur, fadeIn);
      return;
    }
    this.switchTo(want, fadeIn);
  }

  setMode(m: SoundMode) {
    if (m === this.mode) return;
    this.mode = m;
    // during an intro film the intro track stays on; stopIntro() returns to this mode's music
    if (this.wantMusic && !this.intro) this.switchTo(this.trackFor(m), FADE);
  }

  private trackFor(m: SoundMode): string {
    if (m === 'explore') return this.order[this.oi % this.order.length];
    return MUSIC[m][0].file;
  }

  private switchTo(file: string, fade: number, fadeOld = FADE) {
    const old = this.cur;
    const t = this.track(file);
    if (old && old !== t) this.fadeOut(old, fadeOld);
    this.cur = t;
    const isIntro = file === this.intro;
    if (t.failed) {
      // a missing intro file: carry on with the mode's music; a missing playlist track: the next one
      if (isIntro) { this.intro = null; this.apply(fade); } else if (this.mode === 'explore') this.next();
      return;
    }
    t.el.loop = isIntro || this.mode !== 'explore';
    if (!isIntro && this.mode === 'explore' && t.el.currentTime > 0 && t.el.ended) t.el.currentTime = 0;
    this.fadeIn(t, fade);
  }

  /** exploration playlist: next track with a crossfade */
  private next() {
    if (this.mode !== 'explore' || this.intro || this.advancing) return;
    const live = this.order.filter((f) => !this.tracks.get(f)?.failed);
    if (!live.length) { this.cur = null; return; }
    this.advancing = true;
    this.oi = (this.oi + 1) % this.order.length;
    if (this.tracks.get(this.order[this.oi])?.failed) { this.advancing = false; this.next(); return; }
    const t = this.track(this.order[this.oi]);
    try { t.el.currentTime = 0; } catch { /* not loaded */ }
    if (this.wantMusic) this.switchTo(t.file, FADE);
    window.setTimeout(() => { this.advancing = false; }, FADE * 1000 + 200);
  }

  private track(file: string): Track {
    let t = this.tracks.get(file);
    if (t) return t;
    const el = new Audio();
    el.preload = 'none';
    el.src = `audio/${file}`;
    t = { file, el, gain: null, level: 0, failed: false, timer: 0 };
    const tr = t;
    if (this.ctx && this.musicBus) {
      try {
        const src = this.ctx.createMediaElementSource(el);
        const g = this.ctx.createGain();
        g.gain.value = 0;
        src.connect(g); g.connect(this.musicBus);
        t.gain = g;
      } catch { t.gain = null; }
    }
    if (!t.gain) this.elVolume(t);
    el.addEventListener('error', () => {
      this.fail(tr);
      if (tr.file === this.intro) { this.intro = null; if (this.cur === tr) this.apply(1); return; }
      if (this.cur === tr && this.mode === 'explore') { this.advancing = false; this.next(); }
    });
    el.addEventListener('timeupdate', () => {
      if (this.cur !== tr || this.mode !== 'explore' || el.loop) return;
      const d = el.duration;
      if (Number.isFinite(d) && d > 0 && d - el.currentTime < FADE + 0.15) this.next();
    });
    el.addEventListener('ended', () => { if (this.cur === tr && this.mode === 'explore' && !this.intro) this.next(); });
    this.tracks.set(file, t);
    return t;
  }

  private ramp(t: Track, to: number, sec: number, then?: () => void) {
    window.clearInterval(t.timer);
    t.timer = 0;
    const from = t.level;
    t.level = to;
    if (t.gain && this.ctx) {
      const g = t.gain.gain, now = this.ctx.currentTime;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      if (sec > 0) g.linearRampToValueAtTime(to, now + sec); else g.setValueAtTime(to, now);
      if (then) t.timer = window.setTimeout(then, sec * 1000 + 80);
      return;
    }
    // fallback without Web Audio: step the element volume (ignored on iOS, which then simply plays)
    if (sec <= 0) { this.elVolume(t); then?.(); return; }
    const t0 = performance.now();
    t.timer = window.setInterval(() => {
      const u = Math.min(1, (performance.now() - t0) / (sec * 1000));
      const lvl = from + (to - from) * u;
      try { t.el.volume = Math.min(1, Math.max(0, lvl * this.prefs.volume * (this.speaking ? DUCK : 1))); } catch { /* read-only */ }
      if (u >= 1) { window.clearInterval(t.timer); t.timer = 0; then?.(); }
    }, 50);
  }

  private fadeIn(t: Track, sec: number) {
    const p = t.el.play();
    if (p && typeof p.then === 'function') {
      p.then(() => this.nowPlaying(t.file), (e: unknown) => {
        // autoplay refused (no activation yet): wait for the next real gesture and try again; a missing file stays silent
        if ((e as { name?: string } | null)?.name === 'NotAllowedError') { this.unlocked = false; this.armGesture(); }
      });
    } else this.nowPlaying(t.file);
    this.ramp(t, this.full(t), sec);
  }

  /** brief CC BY credit when a new track starts (attribution next to the music, as the licence asks) */
  private nowPlaying(file: string) {
    if (file === this.announced || this.cur?.file !== file) return;
    const wait = this.creditAt - performance.now();
    window.clearTimeout(this.creditTimer);
    this.creditFile = null;
    if (wait > 0) {
      this.creditFile = file;
      if (Number.isFinite(wait)) this.creditTimer = window.setTimeout(() => this.nowPlaying(file), wait + 20);
      return;
    }
    this.announced = file;
    const tr = ALL_TRACKS.find((x) => x.file === file);
    if (!tr) return;
    const titles = `“${esc(tr.title)}”${tr.with ? ` and “${esc(tr.with)}”` : ''}`;
    if (!this.npEl) {
      this.npEl = document.createElement('div');
      this.npEl.className = 'now-playing';
      this.npEl.setAttribute('role', 'status');
      document.body.appendChild(this.npEl);
    }
    const el = this.npEl;
    el.innerHTML = `♪ ${titles} — Kevin MacLeod (<a href="https://incompetech.com/" target="_blank" rel="noopener noreferrer">incompetech.com</a>) · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>`;
    el.classList.add('on');
    window.clearTimeout(this.npTimer);
    this.npTimer = window.setTimeout(() => el.classList.remove('on'), 6000);
  }

  private fadeOut(t: Track, sec: number) {
    this.ramp(t, 0, sec, () => { if (t.level === 0) t.el.pause(); });
    if (sec <= 0) t.el.pause();
  }

  private onVisibility() {
    if (document.hidden) {
      for (const t of this.tracks.values()) { window.clearInterval(t.timer); t.el.pause(); t.level = 0; if (t.gain && this.ctx) t.gain.gain.setValueAtTime(0, this.ctx.currentTime); }
      if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
      if (this.speaking) this.cancelSpeech();
    } else {
      if (this.ctx && this.asleep(this.ctx)) this.resume(this.ctx);
      this.apply(1);
    }
  }

  // ------------------------------------------------------------------ intro (first-screen films)
  // Contract used by ui/intro/director.ts (see ui/intro/types.ts). While an intro track is on it overrides the
  // mode's music (apply() and setMode() keep it); stopIntro() hands back to the mode's music. Everything
  // follows the user's choices: sound off / music off / automation → silent, effects off → no hits.

  /** call synchronously inside a user-gesture handler (the intro's "Tap to enter"): creates / resumes the
   *  AudioContext now so playIntro() and hit() right after it are allowed */
  unlockNow(): void {
    this.unlock(false);
    if (this.enabled && !document.hidden) this.ensureCtx();
  }

  /** crossfade (~0.8 s) from whatever is playing to an intro track (IntroMusic key), looped, with its credit.
   *  Called before the audio is unlocked, it waits: the track starts on the first gesture. `startAt`: the track
   *  time (s) to start from (a film without the prologue starts where its first scene sits in the music). */
  playIntro(key: string, startAt = 0): void {
    const file = introFile(key);
    if (!file) return;
    const t = this.tracks.get(file);
    if (this.intro === file && this.cur === t && t && !t.el.paused && t.level > 0) return;   // already on
    this.intro = file;
    if (!this.wantMusic) return;
    this.ensureCtx();
    const tr = this.track(file);
    if (this.cur !== tr) { try { tr.el.currentTime = startAt; } catch { /* not loaded yet */ } this.introLoops = 0; this.introLast = -1; }
    // from silence the excerpt's first downbeat comes in at once; over other music, a crossfade
    const audible = !!this.cur && this.cur !== tr && !this.cur.el.paused && this.cur.level > 0;
    this.switchTo(file, audible ? INTRO_XFADE : startAt > 0 ? 0.3 : 0.05, INTRO_XFADE);
  }

  /** the intro track's playback position (s, counting on across loops) while it is really playing, so an intro
   *  film can follow the music's own clock; null when it is not (sound or music off, still loading, buffering,
   *  paused, failed, hidden tab): the film then runs on its timers */
  introTime(): number | null {
    const f = this.intro;
    const t = this.cur;
    if (!f || !t || t.file !== f || t.failed || !this.wantMusic || t.level <= 0) return null;
    const el = t.el;
    if (el.paused || el.seeking || el.readyState < 3) return null;
    const ct = el.currentTime, d = el.duration;
    if (!Number.isFinite(ct)) return null;
    // looped back to the start (the intro tracks loop): count on
    if (this.introLast >= 0 && ct < this.introLast - 1 && Number.isFinite(d) && d > 0) this.introLoops += d;
    this.introLast = ct;
    return this.introLoops + ct;
  }

  /** the intro track is still moving to where seekIntro() sent it, or filling up after it (its clock reads null
   *  meanwhile) */
  introSeeking(): boolean {
    const t = this.cur;
    return !!this.intro && !!t && t.file === this.intro && !t.failed && !t.el.paused && (t.el.seeking || t.el.readyState < 3);
  }

  /** move the intro track to `sec` (as counted by introTime()); false when it is not playing */
  seekIntro(sec: number): boolean {
    const t = this.cur;
    if (!this.intro || !t || t.file !== this.intro || t.failed || t.el.paused) return false;
    const d = t.el.duration;
    if (!Number.isFinite(d) || d <= 0 || !Number.isFinite(sec) || sec < 0) return false;
    const loops = Math.floor(sec / d), to = sec - loops * d;
    // only where the track can go (a server without range requests leaves most of it unseekable)
    const r = t.el.seekable;
    let ok = false;
    for (let i = 0; i < r.length; i++) if (to >= r.start(i) && to <= r.end(i)) ok = true;
    if (!ok) return false;
    try { t.el.currentTime = to; } catch { return false; }
    this.introLoops = loops * d;
    this.introLast = sec - loops * d;
    return true;
  }

  /** an intro film's hush: the music ducks ~13 dB under a gentle low-pass (over 150 ms), and comes back (over
   *  250 ms) on hush(false). Hits are not affected. Without Web Audio it does nothing. */
  hush(on: boolean): void {
    if (on === this.hushed) return;
    this.hushed = on;
    this.duckTo(on ? HUSH_IN : HUSH_OUT);
  }

  /** the intro's music waits, silent, while the film has to (the map is still on its way) and comes back with it:
   *  the track may be moved meanwhile without anybody hearing a jump */
  hold(on: boolean, sec = on ? 0.9 : 0.35): void {
    if (on === this.held) return;
    this.held = on;
    this.duckTo(sec);
  }

  private duckTo(sec: number) {
    const ctx = this.ctx, g = this.hushGain, lp = this.hushLP;
    if (!ctx || !g || !lp) return;
    try {
      const now = ctx.currentTime;
      for (const p of [g.gain, lp.frequency]) { p.cancelScheduledValues(now); p.setValueAtTime(p.value, now); }
      g.gain.linearRampToValueAtTime(this.held ? 0 : this.hushed ? HUSH_GAIN : 1, now + sec);
      lp.frequency.exponentialRampToValueAtTime(this.hushed ? HUSH_LP : 20000, now + sec);
    } catch { /* never let a hush break the intro */ }
  }

  /** the visitor chose "Watch with sound": on an iPhone the page may then play through the ring / silent switch, as a
   *  video would (Safari 16.4+; elsewhere it does nothing) */
  foreground(on: boolean): void {
    try {
      const a = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (a) a.type = on ? 'playback' : 'auto';
    } catch { /* read-only or unknown type */ }
  }

  /** "now playing" credits wait `ms` (e.g. while an intro film's last caption is up; Infinity: until this is called
   *  again); 0 lets a waiting one show */
  holdCredit(ms: number): void {
    this.creditAt = performance.now() + Math.max(0, ms);
    const f = this.creditFile;
    if (!f) return;
    window.clearTimeout(this.creditTimer);
    if (Number.isFinite(ms)) this.creditTimer = window.setTimeout(() => this.nowPlaying(f), Math.max(0, ms) + 20);
  }

  /** fade the intro track out (fadeSec) and crossfade back to the normal music for the current mode */
  stopIntro(fadeSec = 1.5): void {
    const file = this.intro;
    if (!file) return;
    this.intro = null;
    this.hush(false);
    this.hold(false);
    const sec = Math.max(0, +fadeSec || 0);
    const t = this.tracks.get(file);
    if (!this.wantMusic) { if (t && t.level > 0) this.fadeOut(t, document.hidden ? 0 : sec); return; }
    this.ensureCtx();
    const want = this.trackFor(this.mode);
    if (this.cur && this.cur.file === file) this.switchTo(want, Math.max(sec, 0.3), sec);
    else this.apply(Math.max(sec, 0.3));
  }

  /** a cinematic accent (Hit key): a real recorded one-shot on the effects bus, under the music. Variants of a
   *  kind take turns. The files load once, after the audio is unlocked (the first hit asks for its own file first);
   *  a hit whose file is not ready yet plays as soon as it is, unless that is more than HIT_LATE late. */
  hit(kind: string): void {
    if (kind === 'none' || !(kind in HIT_LEVEL)) return;
    if (!this.hitAllowed()) return;
    const name = this.pickHit(kind);
    if (!name) return;
    this.emit(name, HIT_LEVEL[kind]);
    this.loadHits();
  }

  /** play a recorded one-shot at `level` now, or as soon as its file is in (at most HIT_LATE late) */
  private emit(name: string, level: number) {
    try {
      this.ensureCtx();
      const ctx = this.ctx;
      if (!ctx || !this.hitIn()) return;
      // a resume() requested by this gesture may still be pending: schedule anyway (it plays on resume), but
      // never queue hits up in a context that stays suspended
      if (ctx.state !== 'running' && !(ctx.state === 'suspended' && performance.now() - this.resumeAt < 1000)) return;
      const buf = this.hitBufs.get(name);
      if (buf) { this.playHit(level, buf); return; }
      const asked = performance.now();
      void this.loadHit(name)?.then((b) => {
        if (b && performance.now() - asked <= HIT_LATE * 1000 && this.hitAllowed()) this.playHit(level, b);
      });
    } catch { /* never let an accent break the page */ }
  }

  private hitAllowed(): boolean {
    return this.enabled && this.prefs.effects && this.unlocked && !document.hidden;
  }

  /** the next variant of `kind`, round-robin; a decoded one is preferred over one still loading, failed ones skipped */
  private pickHit(kind: string): string | null {
    const names = (HIT_FILES[kind] ?? []).filter((f) => this.hitBufs.get(f) !== null);
    if (!names.length) return null;
    const i = this.hitNext[kind] ?? 0;
    this.hitNext[kind] = i + 1;
    const want = names[i % names.length];
    if (this.hitBufs.get(want)) return want;
    return names.find((f) => this.hitBufs.get(f)) ?? want;
  }

  /** load and decode one file (once; kept). Null without an AudioContext. */
  private loadHit(name: string): Promise<AudioBuffer | null> | null {
    const ctx = this.ctx;
    if (!ctx) return null;
    let p = this.hitLoads.get(name);
    if (p) return p;
    p = fetch(`audio/hits/${name}.mp3`)
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })
      .then((ab) => new Promise<AudioBuffer>((res, rej) => {
        // the callback form for older Safari; the promise form elsewhere (whichever settles first wins)
        const q = ctx.decodeAudioData(ab, res, rej) as Promise<AudioBuffer> | undefined;
        if (q && typeof q.then === 'function') q.then(res, rej);
      }))
      .then((b) => { this.hitBufs.set(name, b); return b; }, () => { this.hitBufs.set(name, null); return null; });
    this.hitLoads.set(name, p);
    return p;
  }

  /** the rest of the film's hits, one after another, once the first has been asked for */
  private loadHits() {
    if (this.hitsQueued || !this.ctx) return;
    this.hitsQueued = true;
    void Object.values(HIT_FILES).flat().reduce<Promise<unknown>>((prev, name) => prev.then(() => this.loadHit(name)), Promise.resolve());
  }

  private playHit(level: number, buf: AudioBuffer) {
    const ctx = this.ctx, bus = this.hitIn();
    if (!ctx || !bus) return;
    try {
      // the effects bus stops growing above the default volume while the music keeps growing: keep hits in
      // the same proportion to the music at every volume
      this.renderHit(ctx, bus, level, buf, ctx.currentTime + 0.01, Math.max(1, this.prefs.volume / DEFAULTS.volume));
    } catch { /* ignore */ }
  }

  /** one hit at its level into `dest` (any BaseAudioContext: tests can render it offline); returns its end time */
  private renderHit(ctx: BaseAudioContext, dest: AudioNode, level: number, buf: AudioBuffer, t0: number, scale = 1): number {
    const g = ctx.createGain();
    g.gain.value = level * scale;
    g.connect(dest);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(g);
    src.onended = () => { try { src.disconnect(); g.disconnect(); } catch { /* already */ } };
    src.start(t0);
    return t0 + buf.duration;
  }

  private hitIn(): AudioNode | null {
    if (this.hitBus) return this.hitBus;
    if (!this.ctx || !this.fxBus) return null;
    try {
      const c = this.ctx.createDynamicsCompressor();
      c.threshold.value = -9; c.knee.value = 3; c.ratio.value = 20; c.attack.value = 0.002; c.release.value = 0.2;
      c.connect(this.fxBus);
      this.hitBus = c;
    } catch { this.hitBus = this.fxBus; }
    return this.hitBus;
  }

  // ------------------------------------------------------------------ the map's own sounds
  /** one soft recorded drum stroke: `open`, `arrive` or `place` (see UISound). Safe to call from anywhere: silent when
   *  sound or effects are off, before the first gesture, in a hidden tab, under automation and during an intro film. */
  play(kind: UISound): void {
    const name = UI_FILES[kind];
    if (!name || this.intro || !this.hitAllowed()) return;
    const at = performance.now();
    if (at - this.uiAt < UI_GAP) return;
    this.uiAt = at;
    this.emit(name, UI_LEVEL[kind]);
  }

  // ------------------------------------------------------------------ narration (Web Speech API)
  private pickVoice(): SpeechSynthesisVoice | null {
    if (this.voice) return this.voice;
    let vs: SpeechSynthesisVoice[] = [];
    try { vs = speechSynthesis.getVoices(); } catch { return null; }
    const by = (re: RegExp) => vs.find((v) => re.test(v.lang));
    this.voice = by(/^en[-_]IN/i) || by(/^en[-_]GB/i) || by(/^en/i) || null;
    return this.voice;
  }

  speak(text: string) {
    if (!this.narrationOn || !text.trim() || document.hidden) return;
    this.cancelSpeech();
    try {
      const u = new SpeechSynthesisUtterance(text);
      const v = this.pickVoice();
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-GB';
      u.rate = 1; u.pitch = 1;
      const done = () => { if (this.utt !== u) return; this.utt = null; this.speaking = false; window.clearTimeout(this.speakTimer); this.levels(); };
      u.onstart = () => { if (this.utt !== u) return; this.speaking = true; this.levels(); };
      u.onend = done; u.onerror = done;
      this.utt = u;
      // engines sometimes never fire onend: give up after a generous estimate
      this.speakTimer = window.setTimeout(done, 8000 + text.length * 90);
      speechSynthesis.speak(u);
    } catch { this.utt = null; this.speaking = false; }
  }

  cancelSpeech() {
    window.clearTimeout(this.speakTimer);
    const was = this.speaking || !!this.utt;
    this.utt = null;
    this.speaking = false;
    if (this.speechSupported) { try { speechSynthesis.cancel(); } catch { /* ignore */ } }
    if (was) this.levels();
  }

  // ------------------------------------------------------------------ UI
  /** sync the top-bar buttons, the sound menu and listeners */
  render() {
    const on = this.enabled;
    for (const b of document.querySelectorAll<HTMLElement>('[data-adv="__sound"]')) {
      b.innerHTML = b.classList.contains('ix-snd') ? (on ? ICON_SOUND : ICON_MUTE) : icon(on ? 'sound' : 'mute'); // (over a film: a thin line)
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', on ? 'Sound on — mute (M)' : 'Sound off — turn on (M)');
      b.title = on ? 'Sound on — click to mute (M)' : 'Sound off — click to turn on (M)';
      b.classList.toggle('off', !on);
    }
    if (this.menu && !this.menu.hidden) this.fillMenu();
    for (const f of this.onChange) { try { f(); } catch { /* ignore */ } }
  }

  toggleMenu(anchor: HTMLElement) {
    if (this.menu && !this.menu.hidden) { this.closeMenu(); return; }
    if (!this.menu) {
      const m = document.createElement('div');
      m.className = 'snd-pop card ui';
      m.id = 'snd-pop';
      m.setAttribute('role', 'dialog');
      m.setAttribute('aria-label', 'Sound settings');
      $('#app').appendChild(m);
      m.addEventListener('change', (e) => {
        const t = e.target as HTMLInputElement;
        const k = t.dataset.k;
        if (k === 'on') this.toggle(t.checked);
        else if (k === 'music' || k === 'effects' || k === 'narration') { this.set(k, t.checked); if (t.checked && k === 'effects') this.play('arrive'); }
      });
      m.addEventListener('input', (e) => { const t = e.target as HTMLInputElement; if (t.dataset.k === 'volume') this.setVolume(+t.value / 100); });
      m.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); this.closeMenu(true); } });
      window.addEventListener('pointerdown', (e) => {
        if (this.menu && !this.menu.hidden && !(e.target as HTMLElement).closest('.snd-pop, [data-adv="__soundmenu"], [data-adv="__sound"], [data-m="sound"]')) this.closeMenu();
      }, true);
      this.menu = m;
    }
    this.fillMenu();
    const m = this.menu;
    m.hidden = false;
    const r = anchor.getBoundingClientRect();
    m.style.top = `${Math.round(r.bottom + 8)}px`;
    m.style.right = `${Math.max(8, Math.round(window.innerWidth - r.right))}px`;
    this.menuAnchor = anchor;
    for (const b of document.querySelectorAll('[data-adv="__soundmenu"]')) b.setAttribute('aria-expanded', 'true');
    ($('input', m) as HTMLElement | null)?.focus({ preventScroll: true });
  }

  private menuAnchor: HTMLElement | null = null;

  get menuOpen() { return !!this.menu && !this.menu.hidden; }

  closeMenu(refocus = false) {
    if (!this.menu || this.menu.hidden) return;
    this.menu.hidden = true;
    for (const b of document.querySelectorAll('[data-adv="__soundmenu"]')) b.setAttribute('aria-expanded', 'false');
    if (refocus && this.menuAnchor?.isConnected) this.menuAnchor.focus();
  }

  private fillMenu() {
    const m = this.menu!;
    const p = this.prefs, on = this.enabled;
    const sw = (k: string, label: string, v: boolean, hint = '', dis = false) =>
      `<label class="snd-row${dis ? ' dis' : ''}"><input type="checkbox" role="switch" data-k="${k}"${v ? ' checked' : ''}${dis ? ' disabled' : ''} /><span>${label}${hint ? `<small>${hint}</small>` : ''}</span></label>`;
    m.innerHTML = `<h4>Sound</h4>
      ${sw('on', 'Sound', on, 'Key <kbd>M</kbd> mutes everything')}
      ${sw('music', 'Music', p.music, 'Intro, exploration, History and tour themes', !on)}
      ${sw('effects', 'Effects', p.effects, 'A soft drum when you reach a place', !on)}
      ${this.speechSupported ? sw('narration', 'Narration', p.narration, 'Reads tour stops aloud', !on) : ''}
      <label class="snd-vol"><span>Volume</span><input type="range" min="0" max="100" step="1" value="${Math.round(p.volume * 100)}" data-k="volume" aria-label="Volume"${on ? '' : ' disabled'} /></label>
      <div class="snd-credit">${musicCreditsHTML()}</div>`;
  }
}

function shuffle<T>(a: T[]): T[] {
  const r = a.slice();
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}
