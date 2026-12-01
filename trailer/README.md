# Trailer tooling

Two cuts of the Subcontinent Civ trailer are rendered from the real app. Playwright drives the app frame by frame
under a fake clock, so every render is deterministic. The soundtrack is edited on the music's beats.

| Cut | Command | Shot list | Length | Music | Output (`trailer/out/`) |
|---|---|---|---|---|---|
| **Main** (default) | `bash trailer/make_trailer.sh` | `shots.cjs` | ~70 s | Vadodara, Discovery Hit | `subcontinent_civ_trailer.mp4`, `_web.mp4`, `subcontinent_civ_poster.png`, `contact_sheet.png` |
| **Suspense** | `TRAILER_CUT=suspense bash trailer/make_trailer.sh` | `shots_suspense.cjs` | ~67 s | Dhaka, Vadodara, Discovery Hit (+ synthesised riser, thumps, boom) | the same names with a `_suspense` suffix |

The main cut is a fast montage: hook, title, set pieces, a quiet stretch, then the drop. The suspense cut opens in
near darkness on Dhaka, ticks history backwards, and then reveals the whole map on Vadodara's drop. Both cuts end
on the Discovery Hit end card with the call to action and the music credits.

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
   set `REANALYSE=1` to run it again.
3. **Serve.** Serves `build/app` on `127.0.0.1:$TRAILER_PORT`, or reuses a server already running there.
4. **Capture.** `capture.cjs` loads the app in headless Chromium at 1920×1080 with a fake clock. For every frame at
   30 fps it sets the camera (`civ.flyTo`), the lens and layers, and the overlay, advances the clock by 1/30 s and
   takes a JPEG screenshot. The shot list (`shots.cjs` or `shots_suspense.cjs`) also writes the edit plan to
   `build/timeline*.json`.
5. **Audio.** `mix_audio.py` cuts and crossfades the tracks on bar lines, following the timeline's `audio` plan. It
   then normalises the mix to −14 LUFS integrated with a −1.5 dBTP ceiling (`build/music_mix*.wav`).
6. **Encode.** Encodes H.264 High at 1080p30: a master at CRF 18 and a web copy at CRF 25, both with AAC audio and
   `+faststart`. The music credit is written into the file metadata.
7. **Poster and contact sheet.** Exports the end card as a PNG and a contact sheet with one frame per second.

## Options (environment variables)

| Variable | Default | Effect |
|---|---|---|
| `TRAILER_CUT` | `main` | `suspense` renders the suspense cut |
| `TRAILER_PORT` | `5180` | port of the local static server |
| `TRAILER_OUT` | `out` | output folder for the mp4 files, poster and contact sheet (relative to `trailer/`, or absolute) |
| `TRAILER_MUSIC_DIR` | `data/raw/incompetech` | folder with `Vadodora.mp3`, `Discovery Hit.mp3` and `Dhaka.mp3` |
| `PREVIEW=N` | – | captures every Nth frame only and writes contact sheets to `build/preview*/` for a quick review (no encode) |
| `SKIP_BUILD=1` | – | reuses the existing `build/app` |
| `SKIP_CAPTURE=1` | – | reuses the existing frames (for example, to re-mix the audio only) |
| `REANALYSE=1` | – | runs the beat detection again |

You can also call `capture.cjs` directly: `node trailer/capture.cjs --out DIR [--from SEC] [--to SEC] [--stride N]
[--shots name1,name2] [--url URL]`. `contact_sheet.sh DIR [EVERY] [COLS] [ROWS]` tiles a folder of frames.

A full render of one cut takes about 10 minutes on a laptop, and the frame capture takes 5 to 7 minutes of that.

## Music credits

- "Vadodara", "Dhaka" and "Discovery Hit" by **Kevin MacLeod** ([incompetech.com](https://incompetech.com)).
- Licensed under **Creative Commons: By Attribution 4.0**: <https://creativecommons.org/licenses/by/4.0/>.

The credit appears on the end card of both cuts and in the metadata of every encoded file. If you publish a
trailer, put the same credit in the video description.
