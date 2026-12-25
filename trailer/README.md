# Trailer tooling

## The two films

| Film | Command | Shot list | Size | Length | Music |
|---|---|---|---|---|---|
| **Feed** (X) | `./make_films.sh feed` | `shots_feed.cjs` | 1080x1350 | 30 s | Naraina |
| **Full** | `./make_films.sh full` | `shots_full.cjs` | 1920x1080 | 98 s | Jalandhar, Dhaka, Naraina |

Each command builds the site, records every frame, edits the music, encodes and writes a poster and a contact sheet with
times to `out/`. A stopped run goes on where it was; `FRESH=1` starts over, `JOBS=2` records with two browsers side by side. `ROUGH=1` halves the pixels,
`SITE=DIR` records a site that is already built, `TRAILER_MUSIC_DIR` points to the folder with `Naraina.mp3` and `Dhaka.mp3`.

- **Beat.** Naraina keeps 81 beats a minute exactly; `films.cjs` holds its grid (`nar(n)`) and every cut is written as
  "strike + i beats". `mix_films.py` joins pieces of the recording 12 ms before a beat, holds -14 LUFS with the encoded
  peak under -1 dB, and stops if a silence is not silent.
- **Facts.** `films.cjs` looks up the seven countries, the borders shown, the places and the date of the strike in the
  published files before a frame is drawn. Cards that are too short to read are listed when a shot list loads.
- **Shot fields** (with `films: true`): `view` `{ w, h, dpr }` is the page's own size and pixel density; `daylight` is
  `'day'`, an hour of Indian time or `[[t, hour], ...]` (the line of dusk moves over the land); `drift`
  `[[t, film second, slope?], ...]` plays the drifting land at any pace; `driftView` reframes it; `setup.era` and `eras` set the
  borders; `setup.hide` is a pattern of map names to leave out; `setup.plain` shows the land by itself (no
  borders, squares, roads, towns or numbers); `setup.range` shows the painted mountains alone, with a soft far edge; `home` lets the site bring a visitor to a city by itself.
- **Words**: with `gold: true` the big gold titles of `overlay/overlay.js` (`fact`, `line`, `quiz`, `rewind`, `ans`, `roll`, `pins`,
  `end`, `burst`) stand over the picture of `overlay/films.js` (`lamp`, `points`). Sizes are px of the finished frame; `dx`, `dy`
  move an item, `noBd` takes the shade behind its words away.
- **Pictures**: `setup.board` is the land with fields, woods and squares but no lines, plates or numbers; `towns` adds the towns;
  `range` the painted mountains alone; `plain` the bare land; `lamps: false` a night without the lights of the towns; `hide` a
  pattern of names left out. `tilt`, `tiltZ`, `dim`, `flash`, `bars` and `black` are keyframes `[t, value]`.
- **Lights**: `rings` `{ at, keys: [[t, km], ...] }` lights the towns as far as a circle has come; the item `ring` draws its front.
  `setup.still` plays the drift without the strike's own dark and flash (for running backwards).
- **Score.** `score.cjs` holds the full film's music: the same edit, bar for bar, as the REWIND / PLAY cut (`mix_audio.py` mixes it; it
  needs `build/music.json`). `mix_films.py` mixes the feed film.
- **File.** H.264 High 4.2, yuv420p, 30 fps, a key frame every 2 s, BT.709 (converted and tagged), AAC 48 kHz, faststart.

## The earlier cuts

Five cuts of the Subcontinent Civ trailer are rendered from the real app. Playwright drives the app frame by frame
under a fake clock, so every render is deterministic. The soundtrack is edited on the music's beats.

| Cut | Command | Shot list | Length | Music | Output (`trailer/out/`) |
|---|---|---|---|---|---|
| **Main** (default) | `bash trailer/make_trailer.sh` | `shots.cjs` | ~70 s | Vadodora, Discovery Hit | `subcontinent_civ_trailer.mp4`, `_web.mp4`, `subcontinent_civ_poster.png`, `contact_sheet.png` |
| **Suspense** | `TRAILER_CUT=suspense bash trailer/make_trailer.sh` | `shots_suspense.cjs` | ~67 s | Dhaka, Vadodora, Discovery Hit (+ recorded one-shots from `trailer/sfx/`: a swell, thumps, a boom, the Dhaka drone) | the same names with a `_suspense` suffix |
| **Challenge** | `TRAILER_CUT=challenge bash trailer/make_trailer.sh` | `shots_challenge.cjs` | ~73 s | Jalandhar, Discovery Hit (+ recorded one-shots from `trailer/sfx/`: ticks, whooshes, risers, booms, thumps, the Dhaka drone) | the same names with a `_challenge` suffix |
| **Hook** | `TRAILER_CUT=hook bash trailer/make_trailer.sh` | `shots_hook.cjs` | ~76 s | Jalandhar (from its first note, all the way through), Discovery Hit; recorded hits from `trailer/sfx/` on the story beats only | the same names with a `_hook` suffix |
| **Rewind / Play** | `TRAILER_CUT=rewind bash trailer/make_trailer.sh` | `shots_rewind.cjs` | 98 s | Jalandhar → its own last chord → Dhaka (drone, sarod) → Naraina to its natural final hit; recorded hits on the story beats only | the same names with a `_rewind` suffix, plus `subcontinent_civ_trailer_rewind_vertical.mp4` (9:16) |

The main cut is a fast montage: hook, title, set pieces, a quiet stretch, then the drop. The suspense cut opens in
near darkness on Dhaka, ticks history backwards, and then reveals the whole map on Vadodora's drop. The challenge
cut is a quiz the viewer plays along with: a dare, four questions (each a question card, a 3-2-1 countdown over
candidate places, then the answer revealed on the map), a rewind through 4,000 years of rulers for the last one,
a rapid-fire montage of surprising facts, "How many did you get?" and "What will you find?". It has no technical
words on screen. It adds 3D motion on the beat: cards flip and slam in, answers land with a burst of gold hex shards, numbers
roll up on 3D odometer drums, hex tiles of the last frame flip away between sections, and the map tilts into a
tabletop (the monsoon, the rewind, the people count) and slams flat on the hit. Like the rest of the overlay, all
of this is driven by the overlay's own clock (no CSS animations), so every frame is deterministic. Its answers are read from the app data and checked when the shot list loads, so the capture
stops if the data no longer supports one. The hook cut opens on a continental-drift sequence drawn by the app itself, in the map's own style (`civ.driftFrame`,
`app/src/ui/intro/drift.ts`, played in 8 s): India lay beside Africa about 140 million years ago, broke away and raced
north, volcanoes erupted as the dinosaurs died, it hit Asia about 50 million years ago, the Himalayas rose; a falling
"million years ago" counter runs above it. Then "You think… you know… this land?" one line per beat over Jalandhar's
own pre-drop bar, a 0.5 s breath on black, and the premise lands on the groove's first downbeat ("What if the
subcontinent were a game of Civilization?") with a bar of what the game is (cities, empires, monsoon, wonders). Then
"Time to go back · Before the British, one empire ruled 86% of this land.", the rewind through 28 history snapshots
landing on the Mauryas, a deeper coda (2600 BCE Mohenjo-daro & Harappa, 7000 BCE Mehrgarh, 30,000+ years Bhimbetka),
three firsts (chess, zero, Damascus blades), one card per country with the country's name on it, 1.94 billion people,
"Your city is on this map" (Lahore, Dhaka, Kathmandu, Colombo), "What will you discover?", the map lighting up, and the
end card ("Explore it · maps.mmahad.com"). On the end card Discovery Hit is edited on its own beat grid: its first hit lands
the card, a beat-to-beat splice jumps to the breath before its big closing hit (which swells a soft glow on the map and
a second sheen across the title), and that chord rings out and decays to silence while the picture fades to black with it
over the last 2.5 s, under a slow push-in.

The rewind cut has one time axis as its spine. It opens on 1.94 billion people (the card is already landing in frame 0),
the seven countries building up into "One map.", the game board, and "You think… you know… this land?". The premise and
the rewind to the Mauryas are kept from the hook cut (with no second line under the Mauryas). Then Jalandhar stops dead
on its own final chord, the picture goes letterboxed and keeps going back in three stops, each held in black: a big
counter runs time backwards in near silence ("Older" · 250 BCE → 2600 BCE), then the land fades up on the stop and goes
back to black before the next roll: 2600 BCE Mohenjo-daro & Harappa (a script no one can read), 7000 BCE Mehrgarh (they
drilled teeth), 100,000+ years ago at Bhimbetka (people sheltered here). "Older still." on black: the app's own
continental drift fades up playing **backwards** (`civ.driftFrame` with a negative rate) under a rising "million years
ago" counter until "This land was joined to Africa." (the film held at 140 million years, reframed with
`civ.driftFrame(t, view)` so Africa, Madagascar and India fill the frame). "Now play it forward.": India races north on
the last two bars of Naraina's break, and its crash into Asia lands on Naraina's drop; the Himalayas rise and the drift
hands over to the game board. One card per bar: Everest (its top was once seabed), Bhutan's never-climbed Gangkhar
Puensum, the Maldives (the lowest country on Earth), the "boson" (Bose, Dhaka, 1924). Back to today: 1.94 billion,
Naraina's own drop-out for "Your city is on this map.", a city of every country pinned on the drum fills ("Lahore,
Delhi, Kathmandu, Thimphu, Dhaka, Colombo, Malé"), "And the one you've heard the most about." over a strobe of the
map's views, and on Naraina's own final hit: "Your turn. Share what surprised you. Subcontinent Civ · maps.mmahad.com",
fading to black with the hit's natural decay. Every text card is on screen for at least max(1.1 s, 0.5 s + 0.32 s per
word); `shots_rewind.cjs` exports that table as `reading`. Shot options only this cut uses: `bars` (letterbox, 0–1
keyframes), `driftView` (`[t, zoom, dx, dy]` keyframes that reframe the drift film), and the overlay items `roll` (words
that build up and stay) and `pins` (gold markers with names at map coordinates, projected with the frame's camera).

All other cuts end on the Discovery Hit end card with the call to action and the music credits.

### What the challenge and hook cuts claim, and where each claim comes from

| On screen | App data (`app/public/data`) |
|---|---|
| Biggest city: **Dhaka**, 37.3 M people, bigger than Delhi (31.4 M) and Mumbai (25.9 M) | `cities.json` `pop` (urban area, 2025); `facts.json` "The largest urban area is Dhaka …" |
| *Challenge cut only:* oldest city: **Multan**, settled c. 3000 BCE, 5,000 years old, older than Varanasi (800 BCE) | `cities.json` `founded_year`; `cityinfo.json` `founded_text`; `facts.json` "Multan reaches back furthest …" |
| *Challenge cut only:* most rain: **Meghalaya**, 7,283 mm a year, near Cherrapunji and Mawsynram | `facts.json` "The wettest hex on the map averages 7,283 mm …"; the monsoon onset months from `monsoon.json` |
| Biggest empire before the British: **the Mauryas**, 86 % of the land in 250 BCE; the Mughals peaked at 77 % | `facts.json` (history extents); the rewind's years and rulers from `eras.json` |
| 1.94 billion people, nearly 1 in 4 people on Earth | `meta.json` `totals.ALL.pop` against a world population of about 8.2 billion |
| Zero as a number began here · Damascus blades were forged from steel made here · bosons are named after a scientist in Dhaka, 1924 | `facts.json` (inventions and discoveries) |
| −32 °C to 46 °C: Ladakh winters, Balochistan summers | `facts.json` (coldest month in Leh, hottest month in Kachhi) |
| Never climbed: Bhutan's 7,570 m Gangkhar Puensum | `facts.json` ("highest peak … with no recorded ascent"); position from `wonders.json` |
| *Hook cut only:* about 140 million years ago India was joined to Africa, broke away and raced north; volcanoes erupted as the dinosaurs died; it hit Asia about 50 million years ago; the Himalayas rose | general geology knowledge (not app data), kept round and hedged; the counter follows `app/src/ui/intro/drift.ts` |
| *Hook cut only:* 2600 BCE, Mohenjo-daro & Harappa (Pakistan): a script no one can read | `eras.json` timeline ("its script remains undeciphered") |
| *Hook cut only:* 7000 BCE, Mehrgarh (Pakistan): among South Asia's first farmers | `eras.json` timeline |
| *Hook cut only:* 30,000+ years: Bhimbetka rock shelters, Madhya Pradesh | `wonders.json` |
| *Hook cut only:* chess began in India as chaturanga · zero as a number began in India · Damascus blades were forged from steel made in India and Sri Lanka | `facts.json` |
| *Hook cut only:* Nepal: the Buddha was born at Lumbini · Everest, 8,849 m ("the top of the world" is general knowledge) | `encyclopedia.json`, `facts.json`, `wonders.json` |
| *Hook cut only:* Bhutan: never climbed, Gangkhar Puensum, 7,570 m | `facts.json` (no recorded ascent) |
| *Hook cut only:* Bangladesh: 37.3 million in one city, Dhaka, bigger than Delhi · the "boson" in Higgs boson is named after Bose, at Dhaka in 1924 | `cities.json`, `facts.json` ("Higgs boson" is general knowledge) |
| *Hook cut only:* Pakistan: 58,675 people per km² in Karachi Central, twice as crowded as Manhattan | `facts.json` (Manhattan ≈ 28,000 per km² is general knowledge) |
| *Hook cut only:* Sri Lanka: 98.9 % can read in Gampaha, the most literate on the map · Maldives: 82.3 years, the longest lives on the map | `facts.json` |
| *Rewind cut:* 1.94 billion, nearly 1 in 4 on Earth · the seven countries | `meta.json` (`totals.ALL.pop`, `countries`; world population ~8.2 billion is general knowledge) |
| *Rewind cut:* 2600 BCE Mohenjo-daro & Harappa, a script no one can read · 7000 BCE Mehrgarh, they drilled teeth | `eras.json` timeline ("its script remains undeciphered"; "evidence of drilled teeth (early dentistry)") |
| *Rewind cut:* Bhimbetka, 100,000+ years ago people sheltered here | the verified rewind intro film (`app/src/ui/intro/variants-a.ts`, citing Wikipedia: "inhabited more than 100,000 years ago"); position from `wonders.json` |
| *Rewind cut:* about 140 million years ago this land was joined to Africa; it raced north; volcanoes erupted as the dinosaurs died; it hit Asia; the Himalayas rose | general geology knowledge, as in the hook cut; the counter follows `drift.ts` (`MA_KEYS`) |
| *Rewind cut:* Everest, its top was once seabed · the Maldives, the lowest country on Earth | the verified intro films (`variants-a.ts`: Wikipedia Mount Everest#Geology; `cityinfo.json` Malé 2.4 m and Wikipedia Maldives) |
| *Rewind cut:* Bhutan's Gangkhar Puensum, 7,570 m, never climbed · the "boson", named after Bose, Dhaka 1924 | `facts.json` |
| *Rewind cut:* Lahore, Delhi, Kathmandu, Thimphu, Dhaka, Colombo, Malé (one city per country) | `cities.json` |

`shots_challenge.cjs`, `shots_hook.cjs` and `shots_rewind.cjs` check each of these against the data when they load and stop with an error if one no
longer holds.

## Requirements

- **Node** 24 (22 or later works) and **pnpm** (`corepack enable pnpm`). App dependencies: `cd app && pnpm install --frozen-lockfile`.
- **Playwright Chromium.** `capture.cjs` uses a global `playwright` install if there is one, and otherwise the
  version pinned in `app/package.json`. Install the browser once with `cd app && pnpm exec playwright install chromium`.
- **ffmpeg / ffprobe** with libx264 and the `drawtext` filter (libfreetype). Most distribution builds have both.
- **Python 3.11+** with `librosa` for beat detection: `python3 -m pip install -r trailer/requirements.txt`.
- **curl**, used for the health check of the local server and to download the music.
- About 2 GB of free disk for the JPEG frames (`trailer/frames*/`, git-ignored).

## How it works

`make_trailer.sh` runs these steps:

1. **Build.** Builds a private copy of the app into `trailer/build/app/` with Vite, using the data in
   `app/public/data`. It then copies the title-card overlay (`overlay/overlay.js`, `overlay/overlay.css`) and the
   Cinzel and Cormorant fonts into it.
2. **Music.** Downloads any missing tracks from incompetech.com into `data/raw/incompetech/`. `analyze_music.py`
   then finds the beat grid and the hits with librosa and writes them to `build/music.json`. This step runs once;
   set `REANALYSE=1` to run it again. The challenge, hook and rewind cuts also download Jalandhar and add its beat grid to
   `music.json` (`analyze_music.py --extra`) the first time they run; the rewind cut adds Naraina's the same way.
3. **Serve.** Serves `build/app` on `127.0.0.1:$TRAILER_PORT`, or reuses a server already running there.
4. **Capture.** `capture.cjs` loads the app in headless Chromium at 1920×1080 with a fake clock. For every frame at
   30 fps it sets the camera (`civ.flyTo`), the lens and layers, and the overlay, advances the clock by 1/30 s and
   takes a JPEG screenshot. The shot list (`shots.cjs`, `shots_suspense.cjs`, `shots_challenge.cjs` or `shots_hook.cjs`) also writes the edit plan to
   `build/timeline*.json`.
5. **Audio.** `mix_audio.py` cuts and crossfades the tracks on bar lines, following the timeline's `audio` plan. It
   then normalises the mix to −14 LUFS integrated with a −1.5 dBTP ceiling (`build/music_mix*.wav`). The shot
   lists' accents (`{synth: kind, …}` clips) are played from the recorded one-shots in `trailer/sfx/`, matched to
   the loudness the old synthesised versions had; the hook cut places named samples directly. Only with
   `TRAILER_SYNTH_FX=1`, or when the library is missing, does it fall back to synthesis.
6. **Encode.** Encodes H.264 High at 1080p30: a master at CRF 18 and a web copy at CRF 25, both with AAC audio and
   `+faststart`. The music credit is written into the file metadata. The rewind cut also gets a 9:16 vertical copy
   (1080×1920: the middle 1600 px of the frame over a blurred, darkened fill).
7. **Poster and contact sheet.** Exports the end card as a PNG and a contact sheet with one frame per second.

## Options (environment variables)

| Variable | Default | Effect |
|---|---|---|
| `TRAILER_CUT` | `main` | `suspense` renders the suspense cut, `challenge` the quiz cut, `hook` the hook cut, `rewind` the rewind / play cut |
| `TRAILER_PORT` | `5180` | port of the local static server |
| `TRAILER_OUT` | `out` | output folder for the mp4 files, poster and contact sheet (relative to `trailer/`, or absolute) |
| `TRAILER_MUSIC_DIR` | `data/raw/incompetech` | folder with `Vadodora.mp3`, `Discovery Hit.mp3`, `Dhaka.mp3` (and `Jalandhar.mp3` for the challenge and hook cuts) |
| `PREVIEW=N` | – | captures every Nth frame only and writes contact sheets to `build/preview*/` for a quick review (no encode) |
| `SKIP_BUILD=1` | – | reuses the existing `build/app` |
| `SKIP_CAPTURE=1` | – | reuses the existing frames (for example, to re-mix the audio only) |
| `REANALYSE=1` | – | runs the beat detection again |
| `TRAILER_SFX_DIR` | `trailer/sfx` | folder of the recorded one-shots and `sfx.json` |
| `TRAILER_SYNTH_FX=1` | – | uses the synthesised accents instead of the recorded one-shots (fallback only) |

Shot options used only by the challenge and hook cuts: `tilt` / `tiltZ` (keyframes in degrees for the map's 3D tilt) and
`xfadeMode: 'hex'` (with `xfade`: a hex-tile flip over the previous shot's last captured frame; it falls back to
the normal cross-dissolve when that frame is missing, for example in a `PREVIEW` or `--shots` capture).

You can also call `capture.cjs` directly: `node trailer/capture.cjs --out DIR [--from SEC] [--to SEC] [--stride N]
[--shots name1,name2] [--url URL]`. `contact_sheet.sh DIR [EVERY] [COLS] [ROWS]` tiles a folder of frames.

A full render of one cut takes about 10 minutes on a laptop, and the frame capture takes 5 to 7 minutes of that.

## Site audio and the sample library

Two scripts here also build the site's audio. Their outputs are committed; rerun them only when you change them.

- **`python3 trailer/make_sfx.py`** cuts the recorded one-shots from Kevin MacLeod tracks (it downloads any missing
  source track into `TRAILER_MUSIC_DIR`) and writes the trailer's library `trailer/sfx/<kind>-<n>.wav`, its
  manifest `trailer/sfx/sfx.json` (source, timestamps, length, loudness, peak of every sample) and the site's hits
  `app/public/audio/hits/<kind>-<n>.mp3`. `--audit DIR` also writes spectrograms and an audition file per kind.
  The site ships exactly the samples marked `site`: the films' four hits, set in `HIT_FILES` in `app/src/ui/sound.ts`
  (`braam-5` from "Ambush", `boom-4` from "Naraina", `riser-3` from "Western Streets", an unpitched drum roll, and
  `whoosh-1` from "Redletter"), and the map's own three drum strokes from "Western Streets" (`open-1`, `arrive-1`,
  `place-1`; `UI_FILES`). `--only a-1,b-2` rebuilds just those and keeps the other entries of the manifest.
- **`python3 trailer/make_intro_audio.py`** writes the intro films' music, `app/public/audio/intro-*.mp3`: beat-aligned,
  loudness-matched, seamlessly looping excerpts of "Dhaka", "Jalandhar", "Naraina", "Vadodora" and "Discovery Hit"
  into "Vadodora". It needs those five tracks in `data/raw/incompetech/` and the beat grids in
  `trailer/build/music.json`, including Jalandhar's. Run `python3 trailer/make_sfx.py` once (it downloads "Naraina"
  and "Dhaka") and `TRAILER_CUT=hook PREVIEW=30 bash trailer/make_trailer.sh` once (it downloads the other tracks
  and writes `music.json` with Jalandhar's beats; the `PREVIEW` run is the quickest way).

## Music credits

- "Vadodora", "Dhaka", "Jalandhar" and "Discovery Hit" by **Kevin MacLeod** ([incompetech.com](https://incompetech.com)).
  The main cut uses Vadodora and Discovery Hit, the suspense cut Dhaka, Vadodora and Discovery Hit, and the
  challenge and hook cuts Jalandhar and Discovery Hit. In the hook cut the music flows through every cut (one track
  from its first note, a one-beat equal-power crossfade into its own breakdown on a bar line, Discovery Hit layered on
  top at the end, where Jalandhar hands over to it). Hits only on story beats (the impact, "What if…", "Time to go back",
  the Mauryas, the final hit), from exact real one-shots in `trailer/sfx/` (built by `make_sfx.py`): "braam-4" from
  Kevin MacLeod's "Ambush", a low-passed "boom-2" from "Naraina", swells "riser-2" from "Sneak 'n Get Caught" and
  "riser-3" from "Western Streets"; no ticks, whooshes, shimmers, chimes or gongs (a spectral audit found metallic
  ringing in the others), and no other section of Jalandhar layered over the playing music. The rewind's year changes get stabs of a real hit from Jalandhar.
  The end card and the metadata credit these source tracks.
- The other cuts' accents come from the same library (`trailer/sfx/`, cut by `make_sfx.py` from Kevin MacLeod
  recordings): the suspense cut uses samples from "Mountain Emperor", "Western Streets", "Sneak 'n Get Caught" and
  "Dhaka"; the challenge cut from "Mountain Emperor", "Naraina", "Gustav Sting", "Western Streets", "Redletter",
  "Sneak 'n Get Caught", "Discovery Hit" and "Dhaka". The main cut uses none. `trailer/sfx/sfx.json` lists every
  sample's source and timestamp.
- The rewind cut's score is "Jalandhar", "Dhaka" and "Naraina" (Kevin MacLeod), edited on bar lines only: Jalandhar from its
  first note to the Mauryas, cut on a downbeat to its own last chord (the track's ending, high-cut, ringing out), Dhaka's
  drone and sarod under the deep past (its D is the dominant of Naraina's G), then Naraina (the same tempo as Jalandhar, a
  whole tone up) from the last two bars of its break, through its drop (the impact), a one-bar splice holding its own
  drop-out, and its drum fills to its natural final hit and decay. Its hits: "braam-4" ("Ambush") into "Time to go back",
  on the Mauryas and on the impact; a low-passed "boom-2" ("Naraina") under the title and the Mauryas; "riser-2" ("Sneak 'n
  Get Caught") into the Mauryas; and "thump-1", the opening taiko stroke of "Mountain Emperor", on the stop, the oldest
  places and as India docks against Africa. Nothing is layered on the final hit.
- Licensed under **Creative Commons: By Attribution 4.0**: <https://creativecommons.org/licenses/by/4.0/>.

The credit appears on the end card of every cut and in the metadata of every encoded file. If you publish a
trailer, put the same credit in the video description.

## Imagery credits

- Continental-drift opener of the hook cut: the app's own drift film (`app/src/ui/intro/drift.ts`, drawn frame by
  frame through `civ.driftFrame`), with data from `pipeline/80_drift/make_drift_hexes.py`. Terrain colours from
  **NASA Blue Marble** (public domain; credit "Blue Marble imagery: NASA Earth Observatory"), land outlines from
  **Natural Earth** (public domain). Provenance: [`pipeline/80_drift/NOTES.md`](../pipeline/80_drift/NOTES.md).
- The older photoreal globe opener (`overlay/drift.js`, `drift/make_drift.py`) is kept for reference; no current cut
  uses it.
