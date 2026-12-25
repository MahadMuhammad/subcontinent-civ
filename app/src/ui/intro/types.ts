// Shared contract for the first-screen intros ("onboardings"). A first-time visitor gets the gate, the drift
// prologue and one of four opening films, drawn by weight (director.ts FIRST_VISIT). Returning visitors land straight on the map (no gate, no film) with the "Today"
// card (ui/today.ts), whose opt-in "Watch a film you haven't seen" plays one they have not seen yet, without the
// gate or the prologue (the list resets once all have been seen). `?intro=<id>` still forces one on any visit.
// Each intro is a short (~30 s) self-running film made of scenes that drive the real map. A stray touch, scroll or key
// never ends it: it brings the way out forward ("Skip, find my city"). Every ending returns to the whole land with the
// search box asking "Where are you from?".
//
// Files:
//   ui/intro/types.ts      this contract (scene vocabulary, music keys, targets)
//   ui/intro/director.ts   plays an IntroVariant: tap-to-enter gate, music + hits, scenes, captions, hand-over
//   ui/intro/variants*.ts  the intros themselves (data only: arrays of IntroVariant)
//   ui/sound.ts            intro music tracks (IntroMusic keys below) and recorded hits (Hit)
//
// Rules for authors: every on-screen fact must be supported by app/public/data (cite the file in a
// comment next to the scene); no technical words (no "hex", "grid", "data", "source", "census", "lens");
// plain, punchy, readable on a phone (title ≤ 6 words, sub ≤ 12 words); balanced across the seven nations.

/** suspense / cinematic intro music (South Asian flavour), registered in ui/sound.ts */
export type IntroMusic = 'intro-dhaka' | 'intro-jalandhar' | 'intro-naraina' | 'intro-vadodara' | 'intro-discovery' | 'intro-wonders' | 'intro-summit' | 'intro-monsoon' | 'intro-coasts' | 'intro-megacities' | 'intro-faiths' | 'intro-rewind-2' | 'intro-seven';

/** cinematic accents: real recorded one-shots cut from Kevin MacLeod tracks (app/public/audio/hits, built by trailer/make_sfx.py) */
export type Hit = 'braam' | 'boom' | 'tick' | 'riser' | 'whoosh' | 'shimmer' | 'none';

/** where the camera goes. `city`: a city name or id as in cities.json; `lonlat`: a point; `country`: ISO3
 *  (IND PAK BGD NPL BTN LKA MDV) framed whole; `home`: the whole map. `zoom` overrides the scale (0.2 whole
 *  map … 5 street level); `tilt`: briefly show the map as a tilted 3D tabletop during this scene. */
export type Target =
  | { city: string | number; zoom?: number; tilt?: boolean }
  | { lonlat: [number, number]; zoom?: number; tilt?: boolean }
  | { country: string; tilt?: boolean }
  | { home: true; tilt?: boolean };

/** music timing every scene may carry (only used while the intro music is audibly playing):
 *  `cue`: the track time (s) this scene starts at, e.g. a reveal on the music's re-entry; later scenes follow on
 *  from it. Without one, a scene starts where the previous one's planned length ends (IntroVariant.musicStart for
 *  the first). A scene never gets less than its reading time, whatever the plan.
 *  `hush`: the music ducks (~13 dB, a gentle low-pass) while this scene is up and comes back on the next one:
 *  for black cards that sit in a quiet passage of the track. */
export interface SceneTiming {
  cue?: number; hush?: boolean;
  /** the film's one big hit: the picture brightens for a moment with it, sound or not. At most one scene per film */
  glow?: boolean;
}

export type Scene = SceneTiming & (
  /** cut to black, one huge line (Nolan-style title card). `ms` default 2200. Under the black the map resets to
   *  the plain map, unless `keep` (the history year / lens on screen stays, e.g. a reveal straight out of black
   *  onto an empire). `ancient`: the scene after it is deep time (see fact). `eyes`: half a second of nothing, then two
   *  amber glints open in the dark, the hit with them, and the line after that; they blink once, and stay a moment
   *  over the next scene */
  | { kind: 'title'; text: string; kicker?: string; hit?: Hit; ms?: number; keep?: boolean; ancient?: boolean; eyes?: boolean }
  /** one jaw-dropping fact: card flips in over the map at `at`; `count` rolls a number up (odometer) and
   *  is shown before `text` (e.g. count 37307160 + text "people in one city"); `ms` default 2600.
   *  `ancient`: deep time, so today's city names and populations leave the map while it is up.
   *  A count rolls up from 0, unless `roll: false`: it is already there (a number told before, or an age).
   *  `cut`: the black before it goes in one frame, no fade (a reveal on the music's return).
   *  `dark`, a picture of its own, the land unseen or nearly so:
   *    'ember'  black, one small fire in the middle; alone for `alone` ms, then the words, complete, as it flares
   *    'open'   black, a hole of light at the middle of the picture that grows exactly as the count rolls
   *    'zero'   black, a huge 0 with the hit; it opens and the land is inside it; then the words
   *  `lens`: the map shows this lens under it (painted ahead, under the black) */
  | { kind: 'fact'; text: string; kicker?: string; sub?: string; at?: Target; count?: { to: number; suffix?: string; prefix?: string; roll?: false };
      hit?: Hit; ms?: number; ancient?: boolean; cut?: boolean; dark?: 'ember' | 'open' | 'zero'; alone?: number; lens?: string }
  /** rapid-fire facts on a tempo (one per `beatMs`, default 900), camera jumping to each `at` */
  | { kind: 'burst'; facts: { text: string; sub?: string; at?: Target }[]; beatMs?: number; hit?: Hit }
  /** a city steps into the spotlight (territory lit, rest dimmed) and its City View opens */
  | { kind: 'city'; city: string | number; kicker: string; text?: string; ms?: number; hit?: Hit }
  /** repaint the map with a lens key from lenses.json (e.g. 'religion', 'language', 'lights', 'elevation') */
  | { kind: 'lens'; lens: string; kicker: string; text: string; at?: Target; ms?: number; hit?: Hit }
  /** the monsoon sweeps in (months `from`..`to`, 1–12; defaults 5..9; `from > to` runs the months backwards).
   *  Consecutive monsoon scenes with the same `text` read as one caption (their `kicker` ticks like a counter) */
  | { kind: 'monsoon'; kicker: string; text: string; from?: number; to?: number; ms?: number; hit?: Hit }
  /** history time-lapse between snapshot years (years from eras.json; `to` default = today). The year
   *  counter shows big. `dwell` ms per snapshot (default 420); `from > to` plays it backwards (rewind).
   *  Before ~1950, today's city names and populations leave the map. `black`: time runs back on full black, a
   *  huge year counter in the middle and the land stepping back unseen underneath; the next scene lifts the black
   *  straight onto the year it reached (consecutive `black` history scenes share one black). `hold`: how long (ms) the
   *  last year stays up at least (default 900), its caption gone with `clear` */
  | { kind: 'history'; from: number; to?: number; dwell?: number; kicker: string; text: string; hit?: Hit; black?: boolean; hold?: number; clear?: boolean }
  /** camera move only (with an optional caption kept from the previous scene) */
  | { kind: 'fly'; to: Target; ms?: number }
  /** the hand-over: last caption ("Your turn"), gold burst, then the map is the visitor's. `night`: out of the dark
   *  scene before it the light opens over the whole land at night, holds, and day returns with the controls; `from`:
   *  the place on the map the light starts at (an ember slides there first) */
  | { kind: 'cta'; text: string; kicker?: string; ms?: number; night?: { from?: [number, number] } }
);

export interface IntroVariant {
  /** stable id, kebab-case, unique across all variants (stored in the visitor's seen-list) */
  id: string;
  /** short internal name */
  name: string;
  music: IntroMusic;
  /** track time (s) at which the first scene starts when the music plays: the drift prologue is timed to end
   *  there (default 12.6). Each film's music is cut so its phrases fall on the scenes from this point on. */
  musicStart?: number;
  scenes: Scene[];
  /** the film under prefers-reduced-motion: a few still pictures, faded in one after another, then the hand-over */
  stills?: Still[];
}

/** a still picture: its words, on full black or over the whole land (`year`: as it was then) */
export interface Still { text: string; kicker?: string; num?: string; sub?: string; black?: boolean; year?: number }
