# Subcontinent Civ

**Seven nations. Two billion people. One map.**

Subcontinent Civ is a *Civilization VI*-style hex map of **Bangladesh, Bhutan, India, the Maldives, Nepal,
Pakistan and Sri Lanka**, built entirely from real public data. Censuses, satellite rasters, OpenStreetMap,
Wikidata and more than a hundred other sources are translated into Civ vocabulary by explicit, documented rules:
Gold is GDP, Food is crop value, Science is research output, and every city's districts and epithet come from
its real economy. Every number in the app is cited in its "?" panel.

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
- **History (Eras).** Who ruled every hex across 33 snapshots from 2200 BCE to 2024, with 233 polities and their
  rulers (Seshat Cliopatria and Wikidata), plus a timeline of 167 events.
- **Civilopedia.** 15 topics and about 9,700 entries: empires and rulers, world impact, cities through time,
  mountains and rivers, wildlife, languages and scripts, architecture, cuisine, festivals, crafts and famous
  products.
- **Guided tour** (17 stops), **monsoon animation** (monthly rainfall and onset), **"Did you know?"** cards and
  head-to-head **comparison** of two cities or districts.
- **Sound and onboarding.** Background music (an exploration playlist, a History theme and a tour theme) that
  starts on the first interaction and mutes with one click or the `M` key; optional narration of tour stops using
  the browser's speech synthesis (off by default); and a short introduction on the first visit.
- **Disputed borders, shown neutrally.** The default view is de facto administration with disputed areas hatched.
  The Worldview menu redraws the map as India, Pakistan, China or Nepal officially claims it.
- **Shareable.** Links keep the view, lens, worldview and open panel; the map exports to PNG.
- **Automation API.** `window.civ` drives the map from scripts; the trailer is recorded with it.

## Quick start

Requirements: Node 24 and pnpm 11 (`corepack enable pnpm`). The pipeline needs Python 3 with the geospatial
stack listed in the [guide](docs/HOW_IT_WAS_BUILT.md#11-reproduce-it).

```bash
# Front end only: the app data in app/public/data is committed
cd app
pnpm install --frozen-lockfile
pnpm dev                          # http://localhost:5173
cd ..

# The public build, exactly as Cloudflare Pages runs it -> out/pages/
bash scripts/pages/build.sh

# Rebuild all data from public sources (hours, mostly downloads; cached in data/raw/)
bash pipeline/run_all.sh

# Trailer (Playwright frame capture + ffmpeg) -> trailer/out/
bash trailer/make_trailer.sh
```

## Project structure

```
subcontinent-civ/
├── app/                    Vite + TypeScript front end (Canvas2D), see app/README.md
│   ├── src/                map renderer, UI panels, window.civ API
│   └── public/             app data (data/*.json), music, icons, _headers, robots.txt, sitemap.xml, manifest
├── pipeline/               Python data pipeline: grid, domain folders 10_terrain … 73_society,
│                           rules.py (Civ translation), 90_build_app.py (writes app/public/data)
├── data/interim/           domain outputs with NOTES.md and columns.json (data/raw/ is a local download cache)
├── scripts/pages/          the public build used by Cloudflare Pages and CI
├── scripts/                docs generator, packaging for other hosts
├── trailer/                trailer capture, beat detection and audio mix
├── docs/                   the full guide, data notes and review logs (see docs/README.md)
├── CONTRACT.md             data interfaces between pipeline domains and the front end
└── .github/workflows/      pull-request build check
```

## Deployment

The site is a static build served by **Cloudflare Pages** at `maps.mmahad.com`.

- **Production.** The Git-connected Pages project builds and deploys every push to `main`.
  Settings: repository root, build command `bash scripts/pages/build.sh`, output directory `out/pages`,
  environment `NODE_VERSION=24`, `PNPM_VERSION=11.25.0` and `SKIP_DEPENDENCY_INSTALL=1` (the build script runs
  the install itself). Pages manages the HTTPS certificate for the custom domain.
- **Pull requests.** [`.github/workflows/pages.yml`](.github/workflows/pages.yml) runs the same build script on
  every pull request to `main`, so a change that breaks the public build fails before merge.
- **Public build.** `scripts/pages/build.sh` copies the app to a staging directory, prepares the published data,
  and builds with Vite. The committed data stays complete for local development. The public release omits precise
  military sites and Protected Planet (WDPA) records, and recomputes the dependent appeal values without them.
  The published data files are pinned by SHA-256 hash, so if anything in `app/public/data` changes, the build stops
  and names the changed file until the selections in `scripts/pages/` are reviewed and updated.
- **Headers.** `app/public/_headers` sets the Content-Security-Policy, HSTS and other security headers, and the
  cache rules (immutable hashed assets, short-lived data, revalidated HTML).
- **Fallback.** `bash scripts/package_site.sh maps.mmahad.com` runs the public build and writes
  `out/subcontinent-civ-site.zip` for manual upload to any static host. Rollbacks are one click in the Pages
  dashboard under Deployments.

Details, including GitHub Pages and nginx alternatives, are in
[the guide, section 12](docs/HOW_IT_WAS_BUILT.md#12-deploying-to-mapsmmahadcom).

## Data and licences

- **Sources.** 115 on the public site (117 in the full build), plus individual references for cyclone death
  tolls: seven national censuses, WorldPop, World Bank, ESA WorldCover, Copernicus DEM, OpenStreetMap via Overture
  Maps, Wikidata, Wikipedia, OpenAlex, USGS, NOAA, GBIF, Seshat and more. Each is listed with its licence in the app ("?" → Sources) and in
  [the guide](docs/HOW_IT_WAS_BUILT.md#5-data-sources).
- **Attribution.** © OpenStreetMap contributors (ODbL); Wikipedia text CC BY-SA 4.0; Wikidata CC0; WorldPop,
  GHSL, ESA WorldCover, MapSPAM and Seshat Cliopatria CC BY 4.0; Copernicus DEM © DLR e.V. and © Airbus Defence
  and Space GmbH, provided under COPERNICUS by the European Union and ESA.
- **Non-commercial layers.** WorldClim (climate and monsoon), Meta's Relative Wealth Index (CC BY-NC 4.0), the
  Dartmouth Flood Observatory, and some GBIF occurrence records (CC BY-NC) allow non-commercial use only. The
  site is free and non-commercial; commercial use would require replacing those layers.
- **Borders.** Shown as administered de facto; disputed areas are hatched and every claimant's view is available
  in the Worldview menu. The project takes no side.
- **Data licence notice.** [`DATA_LICENSE.md`](DATA_LICENSE.md) lists the share-alike, attribution and non-commercial
  terms that apply to the published data files.
- **Music.** "Dhaka", "Jalandhar", "Hidden Wonders", "Our Story Begins", "Vadodara", "Naraina" and "Discovery Hit"
  by Kevin MacLeod ([incompetech.com](https://incompetech.com)), licensed under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The intro films and the trailer use excerpts. Their
  sound effects are one-shots cut from his recordings (the pieces above and "Danse Macabre - Big Hit 1" and "2",
  "Mountain Emperor", "Gustav Sting", "Western Streets", "Redletter", "Sneak 'n Get Caught", "Ambush"), same licence.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for the development workflow, how
data changes flow through the public build, and the checks a pull request must pass. Release notes are in
[CHANGELOG.md](CHANGELOG.md).

## Documentation

- [`docs/HOW_IT_WAS_BUILT.md`](docs/HOW_IT_WAS_BUILT.md): the full guide. Every source and licence, every
  script, the Civ translation rules, verification, and deployment.
- [`SUMMARY.md`](SUMMARY.md): the numbers at a glance and known limits.
- [`CONTRACT.md`](CONTRACT.md): data interfaces between pipeline domains and the app.
- [`app/README.md`](app/README.md): the front end, its data assumptions and the `window.civ` API.
- [`docs/README.md`](docs/README.md): index of data notes and historical review logs.

Inspired by Andrej Karpathy's [USA Civ](https://karpathy.ai/usaciv/).
