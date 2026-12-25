# Subcontinent Civ

**Seven nations. Two billion people. One map.**

[![Pages build check](https://github.com/MahadMuhammad/subcontinent-civ/actions/workflows/pages.yml/badge.svg)](https://github.com/MahadMuhammad/subcontinent-civ/actions/workflows/pages.yml)
[![Live site](https://img.shields.io/badge/live-maps.mmahad.com-c9a227)](https://maps.mmahad.com)

Subcontinent Civ is a *Civilization VI*-style hex map of **Bangladesh, Bhutan, India, the Maldives, Nepal,
Pakistan and Sri Lanka**, built entirely from real public data. Censuses, satellite rasters, OpenStreetMap,
Wikidata and more than a hundred other sources are translated into Civ vocabulary by explicit, documented rules:
Gold is GDP, Food is crop value, Science is research output, and every city's districts and epithet come from
its real economy. Every number in the app is cited in its "?" panel.

The full story is in [the guide](docs/HOW_IT_WAS_BUILT.md#2-how-it-was-built).

**Live: [maps.mmahad.com](https://maps.mmahad.com)**

[![Subcontinent Civ: the seven countries as a Civ-style hex map](app/public/og.jpg)](https://maps.mmahad.com)

## Features

- **The map.** 13,027 equal-area land hexes (20 km), 1,003 census districts, 577 cities, 155 wonders, 41 data
  lenses, 20 point layers, 10 advisors and an Explorer (scatter plot plus table, linked to the map). Everything
  beyond the seven countries is Civ-style unexplored fog.
- **Civ language from real data.**
  - Yields: Gold is GDP, Food is crop value, Production is industry and energy, Science is research output,
    Culture is heritage and artists, Faith is places of worship.
  - Cities: districts come from each city's real specialisations, and epithets from its census workforce.
    Bengaluru is "Silicon City"; Firozabad is "Glass City", with 20× the national share of glassworkers.
  - Great People: notable people from Wikidata, placed by birthplace.
- **Intro films.** A first visit without a deep link opens on the land just before sunrise and offers one of eleven
  short films played on the live map: seven nations, the roof of the world, rewind to Bhimbetka, the monsoon, the
  oldest living cities, firsts and wonders, megacities, gifts to the world, faiths and festivals, the wild, and
  islands and coasts. It begins with a **continental-drift prologue** painted like the map itself: India breaks
  away from Africa, races north and crashes into Asia, and the Himalaya rise. Only Skip or `Esc` ends a film; every
  ending returns to the whole land and asks "Where are you from?". Returning visitors go straight to the map with a
  small **Today** card (a fact of the day and, when the year is a round anniversary of a timeline event, that event)
  and an opt-in "Watch a film you haven't seen"; `?intro=<id>` picks a film; `I` replays. A calm version plays under
  reduced motion.
- **Cities and City View.** The city counter opens a sortable, filterable list of all 577 cities (over 100,000
  people). Selecting a city puts it in a spotlight: its territory is lit with a gold border, the rest of the map
  dims, and City View shows its districts, epithet, workforce, chronicle and Great People.
- **History (Eras).** Who ruled every hex across 33 snapshots from 2200 BCE to 2024, with 233 polities and their
  rulers (Seshat Cliopatria and Wikidata), plus a timeline of 167 events.
- **Civilopedia.** 15 topics and about 9,700 entries: empires and rulers, world impact, cities through time,
  mountains and rivers, wildlife, languages and scripts, architecture, cuisine, festivals, crafts and famous
  products.
- **Guided tour** (17 stops), **monsoon animation** (monthly rainfall and onset), **"Did you know?"** cards and
  head-to-head **comparison** of two cities or districts.
- **Sound.** Music by Kevin MacLeod: intro themes, an exploration playlist, a History theme and a tour theme. The
  intro films' accents are real recorded hits (orchestral, drum and cymbal one-shots cut from his recordings) on
  the films' story beats, and the map itself has three soft recorded drum strokes; nothing is synthesized. Nothing plays before the first tap; mute with one click or `M`. Optional
  narration of tour stops uses the browser's speech synthesis (off by default).
- **Disputed borders, shown neutrally.** The default view is de facto administration with disputed areas hatched.
  The Worldview menu redraws the map as India, Pakistan, China or Nepal officially claims it.
- **Shareable.** Links keep the view, lens, worldview and open panel; the map exports to PNG. See
  [URL parameters](#url-parameters).
- **Automation API.** `window.civ` drives the map from scripts; the trailer is recorded with it.

## Requirements

- **Front end:** Node 24 and pnpm 11.25.0. Run `corepack enable pnpm` once; the `packageManager` field in
  `app/package.json` pins the version, and corepack uses it. If `pnpm --version` prints something else, a globally
  installed pnpm is shadowing corepack: uninstall it or run `corepack use pnpm@11.25.0`. Another major version will
  refuse or rewrite the lockfile.
- **Data pipeline (optional):** Python 3.11+ (built with 3.13) and `python3 -m pip install -r requirements.txt`
  (GDAL, PROJ and GEOS come inside the wheels), `curl`, and about 6 GB of disk for the download cache `data/raw/`.
- **Trailer and intro audio (optional):** ffmpeg and ffprobe with libx264 and the `drawtext` filter,
  `python3 -m pip install -r trailer/requirements.txt` (librosa, soundfile), Playwright Chromium
  (`cd app && pnpm exec playwright install chromium`, also needed for the smoke test), and about 2 GB of disk for
  frames.

## Quick start

```bash
# Front end only: the app data in app/public/data and app/public/intro is committed
cd app
pnpm install --frozen-lockfile
pnpm dev                          # http://localhost:5173
cd ..

# The public build, exactly as Cloudflare Pages runs it -> out/pages/
bash scripts/pages/build.sh

# Rebuild all data from public sources (hours, mostly downloads; cached in data/raw/)
bash pipeline/run_all.sh          # or only some stages: bash pipeline/run_all.sh cities app

# Trailer (Playwright frame capture + ffmpeg) -> trailer/out/
bash trailer/make_trailer.sh
```

After a data rebuild, `scripts/pages/build.sh` stops on its SHA-256 pins and names every changed file until you
review the change and update `scripts/pages/` (see [CONTRIBUTING.md](CONTRIBUTING.md#changing-data)).

### Rebuilding the intro assets

The intro films' data and audio are committed; rebuild them only when you change their inputs.

| Asset | Command | Notes |
|---|---|---|
| `app/public/intro/drift.json` (continental-drift film) | `bash pipeline/run_all.sh drift` | Needs the `grid` and `app` stages' outputs. Fetches the NASA Blue Marble textures if they are missing; see [`pipeline/80_drift/NOTES.md`](pipeline/80_drift/NOTES.md). |
| `app/public/intro/dawn.webp` (the opening picture) | `python3 pipeline/86_dawn.py [height.npy]` | Needs the elevation grid written by the light stage (`pipeline/85_light`). |
| `app/src/search/names.json` (names that search understands) | `python3 pipeline/85_search/build_names.py` | About three minutes; needs network access to Wikidata (CC0). |
| `app/public/og-city.jpg` (link preview of the `/c/<city>` pages) | `node scripts/pages/og-city.mjs` | Run after `scripts/pages/build.sh`; draws the built map. The pages themselves are made by `scripts/pages/city-pages.mjs` during the build. |
| `app/public/audio/intro-*.mp3` (intro music) | `python3 trailer/make_intro_audio.py` | Needs the source tracks in `data/raw/incompetech/` and the beat grid in `trailer/build/music.json`: run `bash trailer/make_trailer.sh` once first. |
| `trailer/sfx/*.wav`, `trailer/sfx/sfx.json`, `app/public/audio/hits/*.mp3` (recorded hits) | `python3 trailer/make_sfx.py` | Downloads missing source tracks. See [trailer/README.md](trailer/README.md#site-audio-and-the-sample-library) for which hits the site ships. |

## URL parameters

`?view=x,y,zoom`, `lens=<key>`, `worldview=defacto|ind|pak|chn|npl`, `city=<name or id>`, `advisor=<key>`,
`explorer=xCol,yCol`, `panel=cities|wonders|help`, `era=<year>` (negative for BCE), `pedia=<topic>`,
`compare=a,b`, `lens=monsoon_months&month=7[&onset=1]`, `tour=N`, `intro=<id>` (one of `seven-nations`,
`roof-of-the-world`, `rewind`, `monsoon`, `ancient-cities`, `megacities`, `gifts-to-the-world`,
`faiths-and-festivals`, `wild`, `islands-and-coasts`) and `ui=0` (map only). A deep link skips the intro film. The
full list, with the developer-only ones, is in [app/README.md](app/README.md#url-parameters-and-keyboard).

## Project structure

```
subcontinent-civ/
├── app/                    Vite + TypeScript front end (Canvas2D), see app/README.md
│   ├── src/                map renderer, UI panels, intro films (src/ui/intro/), window.civ API
│   └── public/             app data (data/*.json), drift film data (intro/drift.json), music and hits (audio/),
│                           icons, _headers, robots.txt, sitemap.xml, manifest
├── pipeline/               Python data pipeline: grid, domain folders 10_terrain … 73_society, 80_drift (intro),
│                           rules.py (Civ translation), 90_build_app.py (writes app/public/data)
├── data/interim/           domain outputs with NOTES.md and columns.json (data/raw/ is a local download cache)
├── scripts/pages/          the public build used by Cloudflare Pages and CI
├── scripts/                docs generator, packaging for other hosts
├── trailer/                trailer capture, beat detection, audio mix, the recorded-hit library, intro audio
├── docs/                   the full guide, data notes and review logs (see docs/README.md)
├── CONTRACT.md             data interfaces between pipeline domains and the front end
└── .github/workflows/      pull-request build, smoke and analytics checks
```

## Deployment

The site is a static build served by **Cloudflare Pages** at `maps.mmahad.com`. (The first release was served at
`map.mmahad.com`.)

- **Production.** The Git-connected Pages project builds and deploys every push to `main`.
  Settings: repository root, build command `bash scripts/pages/build.sh`, output directory `out/pages`,
  environment `NODE_VERSION=24`, `PNPM_VERSION=11.25.0` (keep it equal to `packageManager` in `app/package.json`),
  `SKIP_DEPENDENCY_INSTALL=1` (the build script runs the install itself), and, for production only,
  `VITE_GA4_MEASUREMENT_ID` (the public `G-…` ID for the opt-in analytics). Pages manages the HTTPS certificate for
  the custom domain.
- **Pull requests.** [`.github/workflows/pages.yml`](.github/workflows/pages.yml) runs the same build script on
  every pull request to `main`, then a Playwright smoke test and the analytics opt-in test against the production
  Content-Security-Policy, so a change that breaks the public build fails before merge.
- **Public build.** `scripts/pages/build.sh` copies the app to a staging directory, prepares the published data,
  and builds with Vite. The committed data stays complete for local development. The public release omits precise
  military sites and Protected Planet (WDPA) records, and recomputes the dependent appeal values without them.
  The published data files are pinned by SHA-256 hash, so if anything in `app/public/data` changes, the build stops
  and names the changed file until the selections in `scripts/pages/` are reviewed and updated.
- **Headers.** `app/public/_headers` sets the Content-Security-Policy (same-origin, plus the Cloudflare Web
  Analytics and Google Analytics endpoints), HSTS and other security headers. Cache rules: fingerprinted
  `/assets/*` immutable for a year, music 30 days, and data files and the HTML revalidated on every load
  (`no-cache`, cheap 304s).
- **Fallback.** `bash scripts/package_site.sh maps.mmahad.com` runs the public build and writes
  `out/subcontinent-civ-site.zip` for manual upload to any static host. Rollbacks are one click in the Pages
  dashboard under Deployments.

Details, including GitHub Pages and nginx alternatives, are in
[the guide, section 12](docs/HOW_IT_WAS_BUILT.md#12-deploying-to-mapsmmahadcom).

## Privacy

No ads, no accounts, and no tracking by default. Google Analytics (GA4) loads only if a visitor says yes, to one
question asked once after they have opened a place or in Civilopedia → About; it is off until then, and opting out stops further events. Preferences
(sound, intros already seen, day or night map, the analytics choice) are kept in the browser's localStorage. The
Content-Security-Policy also allows Cloudflare Web Analytics, which counts page views without cookies when it is
enabled for the site. Details: [app/README.md](app/README.md#analytics).

## Data and licences

- **Sources.** 115 on the public site (117 in the full build), plus individual references for cyclone death
  tolls: seven national censuses, WorldPop, World Bank, ESA WorldCover, Copernicus DEM, OpenStreetMap via Overture
  Maps, Wikidata, Wikipedia, OpenAlex, USGS, NOAA, GBIF, Seshat and more. Each is listed with its licence in the
  app ("?" → Sources) and in [the guide](docs/HOW_IT_WAS_BUILT.md#5-data-sources).
- **Attribution.** © OpenStreetMap contributors (ODbL); Wikipedia text CC BY-SA 4.0; Wikidata CC0; WorldPop,
  GHSL, ESA WorldCover, MapSPAM and Seshat Cliopatria CC BY 4.0; Copernicus DEM © DLR e.V. and © Airbus Defence
  and Space GmbH, provided under COPERNICUS by the European Union and ESA; Natural Earth (public domain).
- **Imagery.** Blue Marble imagery: NASA Earth Observatory (public domain), used for the terrain colours of the
  continental-drift intro and in the trailer; land outlines from Natural Earth (public domain).
- **Non-commercial layers.** WorldClim (climate and monsoon), Meta's Relative Wealth Index (CC BY-NC 4.0), the
  Dartmouth Flood Observatory, and some GBIF occurrence records (CC BY-NC) allow non-commercial use only. The
  site is free and non-commercial; commercial use would require replacing those layers.
- **Borders.** Shown as administered de facto; disputed areas are hatched and every claimant's view is available
  in the Worldview menu. The project takes no side.
- **Data licence notice.** [`DATA_LICENSE.md`](DATA_LICENSE.md) lists the share-alike, attribution and
  non-commercial terms that apply to the published data files, imagery, music and sound effects.

## Credits

- **Music** by Kevin MacLeod ([incompetech.com](https://incompetech.com)), licensed under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): "Dhaka", "Jalandhar", "Hidden Wonders", "Our Story
  Begins", "Vadodora", "Naraina" and "Discovery Hit". The intro films use looping excerpts.
- **Sound effects** (same licence): the site's intro hits are one-shots cut from Kevin MacLeod's "Ambush",
  "Naraina", "Western Streets" and "Redletter", and the map's three drum strokes from "Western Streets". The trailer's accents come from a larger library cut from his
  recordings; [`DATA_LICENSE.md`](DATA_LICENSE.md#music) lists which pieces each cut uses, and
  `trailer/sfx/sfx.json` gives every sample's source and timestamp.
- **Imagery:** NASA Earth Observatory (Blue Marble, public domain). **Outlines:** Natural Earth (public domain).
- **Data:** OpenStreetMap contributors, Wikipedia and Wikidata contributors, Seshat Cliopatria, and every source in
  the in-app Sources tab.
- **Inspiration:** Andrej Karpathy's [USA Civ](https://karpathy.ai/usaciv/).

## Licence

The data, imagery, music and sound effects keep their own licences, listed in [`DATA_LICENSE.md`](DATA_LICENSE.md).
The source code is released under the [MIT License](LICENSE). That covers the code only: the data, imagery, music
and sound effects are not MIT-licensed, and some of the data is share-alike or non-commercial.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for the development workflow, how
data changes flow through the public build, and the checks a pull request must pass. Release notes are in
[CHANGELOG.md](CHANGELOG.md). To report a security issue, see [SECURITY.md](SECURITY.md).

## Documentation

- [`docs/HOW_IT_WAS_BUILT.md`](docs/HOW_IT_WAS_BUILT.md): the full guide. Every source and licence, the pipeline
  scripts, the Civ translation rules, verification, the intro films and trailer, and deployment.
- [`SUMMARY.md`](SUMMARY.md): the numbers at a glance and known limits.
- [`CONTRACT.md`](CONTRACT.md): data interfaces between pipeline domains and the app.
- [`app/README.md`](app/README.md): the front end, its data assumptions, the intro films, sound and the
  `window.civ` API.
- [`trailer/README.md`](trailer/README.md): the four trailer cuts, the recorded-hit library and the intro audio.
- [`docs/README.md`](docs/README.md): index of data notes and historical review logs.
