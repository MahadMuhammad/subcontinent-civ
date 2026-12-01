// Sound: background music (exploration playlist ↔ History track ↔ tour track, ~1.5 s crossfades), quiet
// synthesized UI effects (Web Audio, no files) and optional tour narration (Web Speech API).
//
// Browser rules: nothing plays before the first user gesture; the AudioContext is created inside that
// gesture. Files load lazily (preload="none") from audio/, same origin (CSP media-src 'self'); a file that
// fails to load is skipped silently. Music pauses while the tab is hidden. Preferences persist in
// localStorage (scc.sound.v1, guarded). Automation (navigator.webdriver, or any window.civ call) turns
// sound off for the session so the trailer capture under Playwright's fake clock is never affected.
import { esc } from '../format';
import { $ } from './dom';
import { automatedBrowser, storeJSON, storeSet } from './prefs';
import './credits.css';

export type SoundMode = 'explore' | 'history' | 'tour';
export type Effect = 'click' | 'chime' | 'whoosh' | 'bell';

export const MUSIC = {
  explore: [
    { file: 'ambient-dhaka.mp3', title: 'Dhaka' },
    { file: 'ambient-hidden-wonders.mp3', title: 'Hidden Wonders' },
    { file: 'ambient-jalandhar.mp3', title: 'Jalandhar' },
  ],
  history: [{ file: 'history-our-story-begins.mp3', title: 'Our Story Begins' }],
  tour: [{ file: 'tour-vadodora.mp3', title: 'Vadodara' }],
};
const ALL_TRACKS = [...MUSIC.explore, ...MUSIC.history, ...MUSIC.tour];

/** HTML credit line (sound menu + Civilopedia "About") */
export function musicCreditsHTML(): string {
  return `Music: Kevin MacLeod (<a href="https://incompetech.com/" target="_blank" rel="noopener noreferrer">incompetech.com</a>), licensed under
    <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a> —
    ${ALL_TRACKS.map((t) => `“${esc(t.title)}”`).join(', ')}.`;
}

interface Prefs { on: boolean; music: boolean; effects: boolean; narration: boolean; volume: number }
const KEY = 'scc.sound.v1';
const DEFAULTS: Prefs = { on: true, music: true, effects: true, narration: false, volume: 0.35 };
const FADE = 1.5;
const DUCK = 0.4;

interface Track { file: string; el: HTMLAudioElement; gain: GainNode | null; level: number; failed: boolean; timer: number }

type AC = typeof AudioContext;

export class Sound {
  prefs: Prefs;
  /** session-only off switch (automation) — never persisted */
  private suppressed = automatedBrowser();
  private unlocked = false;
  private ctx: AudioContext | null = null;
  private musicBus: GainNode | null = null;
  private fxBus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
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
  /** UI listeners (tour card narration button) */
  onChange: (() => void)[] = [];

  constructor() {
    this.prefs = storeJSON<Prefs>(KEY, DEFAULTS);
    this.prefs.volume = Math.min(1, Math.max(0, +this.prefs.volume || DEFAULTS.volume));
    this.order = shuffle(MUSIC.explore.map((t) => t.file));
    this.speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
    this.armGesture();
    document.addEventListener('visibilitychange', () => this.onVisibility());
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
    return { enabled: this.enabled, unlocked: this.unlocked, mode: this.mode, music: this.prefs.music, effects: this.prefs.effects, narration: this.prefs.narration, volume: this.prefs.volume, playing: !!this.cur && !this.cur.el.paused, track: this.cur?.file ?? null, speaking: this.speaking };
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
      this.unlock(!own);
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
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume().catch(() => {}); return; }
    const C = (window.AudioContext || (window as unknown as { webkitAudioContext?: AC }).webkitAudioContext) as AC | undefined;
    if (!C) return;
    try {
      const ctx = new C();
      this.musicBus = ctx.createGain();
      this.fxBus = ctx.createGain();
      this.musicBus.connect(ctx.destination);
      this.fxBus.connect(ctx.destination);
      this.ctx = ctx;
      this.levels();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch { this.ctx = null; }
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

  /** bring playback in line with prefs / mode / visibility */
  private apply(fadeIn = FADE) {
    if (!this.wantMusic) {
      if (this.cur) this.fadeOut(this.cur, document.hidden ? 0 : 0.6);
      return;
    }
    this.ensureCtx();
    const want = this.trackFor(this.mode);
    if (this.cur && this.cur.file === want && !this.cur.failed) {
      if (this.cur.el.paused || this.cur.level < 1) this.fadeIn(this.cur, fadeIn);
      return;
    }
    this.switchTo(want, fadeIn);
  }

  setMode(m: SoundMode) {
    if (m === this.mode) return;
    this.mode = m;
    if (this.wantMusic) this.switchTo(this.trackFor(m), FADE);
  }

  private trackFor(m: SoundMode): string {
    if (m === 'explore') return this.order[this.oi % this.order.length];
    return MUSIC[m][0].file;
  }

  private switchTo(file: string, fade: number) {
    const old = this.cur;
    const t = this.track(file);
    if (old && old !== t) this.fadeOut(old, FADE);
    this.cur = t;
    if (t.failed) { if (this.mode === 'explore') this.next(); return; }
    t.el.loop = this.mode !== 'explore';
    if (this.mode === 'explore' && t.el.currentTime > 0 && t.el.ended) t.el.currentTime = 0;
    this.fadeIn(t, fade);
  }

  /** exploration playlist: next track with a crossfade */
  private next() {
    if (this.mode !== 'explore' || this.advancing) return;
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
      tr.failed = true;
      if (this.cur === tr && this.mode === 'explore') { this.advancing = false; this.next(); }
    });
    el.addEventListener('timeupdate', () => {
      if (this.cur !== tr || this.mode !== 'explore' || el.loop) return;
      const d = el.duration;
      if (Number.isFinite(d) && d > 0 && d - el.currentTime < FADE + 0.15) this.next();
    });
    el.addEventListener('ended', () => { if (this.cur === tr && this.mode === 'explore') this.next(); });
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
    this.ramp(t, 1, sec);
  }

  /** brief CC BY credit when a new track starts (attribution next to the music, as the licence asks) */
  private nowPlaying(file: string) {
    if (file === this.announced || this.cur?.file !== file) return;
    this.announced = file;
    const tr = ALL_TRACKS.find((x) => x.file === file);
    if (!tr) return;
    if (!this.npEl) {
      this.npEl = document.createElement('div');
      this.npEl.className = 'now-playing';
      this.npEl.setAttribute('role', 'status');
      document.body.appendChild(this.npEl);
    }
    const el = this.npEl;
    el.innerHTML = `♪ “${esc(tr.title)}” — Kevin MacLeod (<a href="https://incompetech.com/" target="_blank" rel="noopener noreferrer">incompetech.com</a>) · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>`;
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
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      this.apply(1);
    }
  }

  // ------------------------------------------------------------------ effects (synthesized, very quiet)
  fx(kind: Effect) {
    if (!this.enabled || !this.prefs.effects || !this.unlocked || document.hidden) return;
    this.ensureCtx();
    const ctx = this.ctx, bus = this.fxBus;
    if (!ctx || !bus || ctx.state !== 'running') return;
    try {
      const now = ctx.currentTime + 0.005;
      const env = (peak: number, attack: number, decay: number) => {
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(peak, now + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, now + attack + decay);
        g.connect(bus);
        return g;
      };
      const tone = (type: OscillatorType, f0: number, f1: number, dest: AudioNode, at: number, dur: number) => {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.setValueAtTime(f0, now + at);
        if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, now + at + dur);
        o.connect(dest);
        o.start(now + at); o.stop(now + at + dur + 0.05);
      };
      if (kind === 'click') {
        tone('triangle', 1500, 900, env(0.05, 0.004, 0.07), 0, 0.08);
      } else if (kind === 'chime') {
        tone('sine', 1046.5, 1046.5, env(0.04, 0.01, 1.1), 0, 1.15);
        const g2 = ctx.createGain(); g2.gain.setValueAtTime(0.0001, now); g2.gain.exponentialRampToValueAtTime(0.035, now + 0.09); g2.gain.exponentialRampToValueAtTime(0.0001, now + 1.3); g2.connect(bus);
        tone('sine', 1568, 1568, g2, 0.08, 1.25);
      } else if (kind === 'bell') {
        const g = env(0.045, 0.006, 1.6);
        tone('sine', 784, 784, g, 0, 1.65);
        tone('sine', 1976, 1976, env(0.012, 0.004, 0.7), 0, 0.75);
      } else {
        // whoosh: band-passed noise sweeping up and back down
        if (!this.noise) {
          const n = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
          const a = n.getChannelData(0);
          for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
          this.noise = n;
        }
        const s = ctx.createBufferSource(); s.buffer = this.noise;
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9;
        f.frequency.setValueAtTime(260, now); f.frequency.exponentialRampToValueAtTime(1100, now + 0.32); f.frequency.exponentialRampToValueAtTime(220, now + 0.75);
        s.connect(f); f.connect(env(0.06, 0.25, 0.5));
        s.start(now); s.stop(now + 0.8);
      }
    } catch { /* never let an effect break the UI */ }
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
      b.textContent = on ? '🔊' : '🔇';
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
        else if (k === 'music' || k === 'effects' || k === 'narration') { this.set(k, t.checked); if (t.checked && k === 'effects') this.fx('click'); }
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
      ${sw('music', 'Music', p.music, 'Exploration, History and tour themes', !on)}
      ${sw('effects', 'Effects', p.effects, 'Quiet clicks and chimes', !on)}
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
