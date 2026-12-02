// Shared contract for the first-screen intros ("onboardings"). A first-time visitor gets the gate, the drift
// prologue and one of four opening films, drawn by weight (director.ts FIRST_VISIT). Returning visitors land straight on the map (no gate, no film) with the "Today"
// card (ui/today.ts), whose opt-in "Watch a film you haven't seen" plays one they have not seen yet, without the
// gate or the prologue (the list resets once all have been seen). `?intro=<id>` still forces one on any visit.
// Each intro is a short (~20–35 s) self-running film made of scenes that drive the real map; the visitor's first
// click, drag, scroll or key hands the map over at once.
//
// Files:
//   ui/intro/types.ts      this contract (scene vocabulary, music keys, targets)
//   ui/intro/director.ts   plays an IntroVariant: tap-to-enter gate, music + hits, scenes, captions, hand-over
//   ui/intro/variants*.ts  the intros themselves (data only: arrays of IntroVariant)
//   ui/sound.ts            intro music tracks (INTRO_MUSIC keys below) and synthesised hits (Hit)
//
// Rules for authors: every on-screen fact must be supported by app/public/data (cite the file in a
// comment next to the scene); no technical words (no "hex", "grid", "data", "source", "census", "lens");
// plain, punchy, readable on a phone (title ≤ 6 words, sub ≤ 12 words); balanced across the seven nations.

/** suspense / cinematic intro music (South Asian flavour), registered in ui/sound.ts */
export type IntroMusic = 'intro-dhaka' | 'intro-jalandhar' | 'intro-naraina' | 'intro-vadodara' | 'intro-discovery' | 'intro-wonders' | 'intro-summit' | 'intro-monsoon' | 'intro-coasts' | 'intro-megacities' | 'intro-faiths' | 'intro-rewind' | 'intro-seven';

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
export interface SceneTiming { cue?: number; hush?: boolean }

export type Scene = SceneTiming & (
  /** cut to black, one huge line (Nolan-style title card). `ms` default 2200. Under the black the map resets to
   *  the plain map, unless `keep` (the history year / lens on screen stays, e.g. a reveal straight out of black
   *  onto an empire). `ancient`: the scene after it is deep time (see fact) */
  | { kind: 'title'; text: string; kicker?: string; hit?: Hit; ms?: number; keep?: boolean; ancient?: boolean }
  /** one jaw-dropping fact: card flips in over the map at `at`; `count` rolls a number up (odometer) and
   *  is shown before `text` (e.g. count 37307160 + text "people in one city"); `ms` default 2600.
   *  `ancient`: deep time, so today's city names and populations leave the map while it is up */
  | { kind: 'fact'; text: string; kicker?: string; sub?: string; at?: Target; count?: { to: number; suffix?: string; prefix?: string }; hit?: Hit; ms?: number; ancient?: boolean }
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
   *  straight onto the year it reached (consecutive `black` history scenes share one black) */
  | { kind: 'history'; from: number; to?: number; dwell?: number; kicker: string; text: string; hit?: Hit; black?: boolean }
  /** camera move only (with an optional caption kept from the previous scene) */
  | { kind: 'fly'; to: Target; ms?: number }
  /** the hand-over: last caption ("Your turn"), gold burst, then the map is the visitor's */
  | { kind: 'cta'; text: string; kicker?: string; ms?: number }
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
}
