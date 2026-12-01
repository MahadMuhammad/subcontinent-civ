# Trailer tooling

Four cuts of the Subcontinent Civ trailer are rendered from the real app. Playwright drives the app frame by frame
under a fake clock, so every render is deterministic. The soundtrack is edited on the music's beats.

| Cut | Command | Shot list | Length | Music | Output (`trailer/out/`) |
|---|---|---|---|---|---|
| **Main** (default) | `bash trailer/make_trailer.sh` | `shots.cjs` | ~70 s | Vadodara, Discovery Hit | `subcontinent_civ_trailer.mp4`, `_web.mp4`, `subcontinent_civ_poster.png`, `contact_sheet.png` |
| **Suspense** | `TRAILER_CUT=suspense bash trailer/make_trailer.sh` | `shots_suspense.cjs` | ~67 s | Dhaka, Vadodara, Discovery Hit (+ synthesised riser, thumps, boom) | the same names with a `_suspense` suffix |
| **Challenge** | `TRAILER_CUT=challenge bash trailer/make_trailer.sh` | `shots_challenge.cjs` | ~73 s | Jalandhar, Discovery Hit (+ synthesised ticks, whooshes, risers, booms) | the same names with a `_challenge` suffix |
| **Hook** | `TRAILER_CUT=hook bash trailer/make_trailer.sh` | `shots_hook.cjs` | ~76 s | Jalandhar (from its first note, all the way through), Discovery Hit; real hits on the story beats | the same names with a `_hook` suffix |

The main cut is a fast montage: hook, title, set pieces, a quiet stretch, then the drop. The suspense cut opens in
near darkness on Dhaka, ticks history backwards, and then reveals the whole map on Vadodara's drop. The challenge
cut is a quiz the viewer plays along with: a dare, four questions (each a question card, a 3-2-1 countdown over
candidate places, then the answer revealed on the map), a rewind through 4,000 years of rulers for the last one,
a rapid-fire montage of surprising facts, "How many did you get?" and "What will you find?". It has no technical
words on screen. It adds 3D motion on the beat: cards flip and slam in, answers land with a burst of gold hex shards, numbers
roll up on 3D odometer drums, hex tiles of the last frame flip away between sections, and the map tilts into a
tabletop (the monsoon, the rewind, the people count) and slams flat on the hit. Like the rest of the overlay, all
of this is driven by the overlay's own clock (no CSS animations), so every frame is deterministic. Its answers are read from the app data and checked when the shot list loads, so the capture
stops if the data no longer supports one. The hook cut opens on a continental-drift sequence drawn by the app itself, in the map's own style (`civ.driftFrame`,
`app/src/ui/intro/drift.ts`, played in 8 s): India was joined to Africa about 140 million years ago, broke away and raced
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

All cuts end on the Discovery Hit end card with the call to action and the music credits.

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

`shots_challenge.cjs` and `shots_hook.cjs` check each of these against the data when they load and stop with an error if one no
longer holds.

## Requirements

- **Node** 22 or later and **pnpm** (`corepack enable pnpm`). App dependencies: `cd app && pnpm install --frozen-lockfile`.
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
   set `REANALYSE=1` to run it again. The challenge and hook cuts also download Jalandhar and adds its beat grid to `music.json`
   (`analyze_music.py --extra`) the first time it runs.
3. **Serve.** Serves `build/app` on `127.0.0.1:$TRAILER_PORT`, or reuses a server already running there.
4. **Capture.** `capture.cjs` loads the app in headless Chromium at 1920×1080 with a fake clock. For every frame at
   30 fps it sets the camera (`civ.flyTo`), the lens and layers, and the overlay, advances the clock by 1/30 s and
   takes a JPEG screenshot. The shot list (`shots.cjs`, `shots_suspense.cjs` or `shots_challenge.cjs`) also writes the edit plan to
   `build/timeline*.json`.
5. **Audio.** `mix_audio.py` cuts and crossfades the tracks on bar lines, following the timeline's `audio` plan. It
   then normalises the mix to −14 LUFS integrated with a −1.5 dBTP ceiling (`build/music_mix*.wav`).
6. **Encode.** Encodes H.264 High at 1080p30: a master at CRF 18 and a web copy at CRF 25, both with AAC audio and
   `+faststart`. The music credit is written into the file metadata.
7. **Poster and contact sheet.** Exports the end card as a PNG and a contact sheet with one frame per second.

## Options (environment variables)

| Variable | Default | Effect |
|---|---|---|
| `TRAILER_CUT` | `main` | `suspense` renders the suspense cut, `challenge` the quiz cut, `hook` the hook cut |
| `TRAILER_PORT` | `5180` | port of the local static server |
| `TRAILER_OUT` | `out` | output folder for the mp4 files, poster and contact sheet (relative to `trailer/`, or absolute) |
| `TRAILER_MUSIC_DIR` | `data/raw/incompetech` | folder with `Vadodora.mp3`, `Discovery Hit.mp3`, `Dhaka.mp3` (and `Jalandhar.mp3` for the challenge and hook cuts) |
| `PREVIEW=N` | – | captures every Nth frame only and writes contact sheets to `build/preview*/` for a quick review (no encode) |
| `SKIP_BUILD=1` | – | reuses the existing `build/app` |
| `SKIP_CAPTURE=1` | – | reuses the existing frames (for example, to re-mix the audio only) |
| `REANALYSE=1` | – | runs the beat detection again |

Shot options used only by the challenge and hook cuts: `tilt` / `tiltZ` (keyframes in degrees for the map's 3D tilt) and
`xfadeMode: 'hex'` (with `xfade`: a hex-tile flip over the previous shot's last captured frame; it falls back to
the normal cross-dissolve when that frame is missing, for example in a `PREVIEW` or `--shots` capture).

You can also call `capture.cjs` directly: `node trailer/capture.cjs --out DIR [--from SEC] [--to SEC] [--stride N]
[--shots name1,name2] [--url URL]`. `contact_sheet.sh DIR [EVERY] [COLS] [ROWS]` tiles a folder of frames.

A full render of one cut takes about 10 minutes on a laptop, and the frame capture takes 5 to 7 minutes of that.

## Music credits

- "Vadodara", "Dhaka", "Jalandhar" and "Discovery Hit" by **Kevin MacLeod** ([incompetech.com](https://incompetech.com)).
  The main cut uses Vadodara and Discovery Hit, the suspense cut Dhaka, Vadodara and Discovery Hit, and the
  challenge and hook cuts Jalandhar and Discovery Hit. In the hook cut the music flows through every cut (one track
  from its first note, a one-beat equal-power crossfade into its own breakdown on a bar line, Discovery Hit layered on
  top at the end, where Jalandhar hands over to it). Hits only on story beats (the impact, "What if…", "Time to go back",
  the Mauryas, the final hit), from exact real one-shots in `trailer/sfx/` (built by `make_sfx.py`): "braam-4" from
  Kevin MacLeod's "Ambush", a low-passed "boom-2" from "Naraina", swells "riser-2" from "Sneak 'n Get Caught" and
  "riser-3" from "Western Streets"; no ticks, whooshes, shimmers, chimes or gongs (a spectral audit found metallic
  ringing in the others), and no other section of Jalandhar layered over the playing music. The rewind's year changes get stabs of a real hit from Jalandhar.
  The end card and the metadata credit these source tracks.
- Licensed under **Creative Commons: By Attribution 4.0**: <https://creativecommons.org/licenses/by/4.0/>.

The credit appears on the end card of every cut and in the metadata of every encoded file. If you publish a
trailer, put the same credit in the video description.

## Imagery credits

- Continental-drift opener (`overlay/drift.js`): **Blue Marble imagery: NASA Earth Observatory** (NASA Visible Earth,
  public domain; see `data/raw/bluemarble/NOTES.md`). Outlines from Natural Earth (public domain).
