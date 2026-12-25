# How Subcontinent Civ was built

*A complete technical account: data sources, scripts, rules, agents, verification, and how the site is built
and deployed. The first public release was at `map.mmahad.com`. The current site is at `maps.mmahad.com`.*

{{STATS}}

---

## 1. What it is

Subcontinent Civ is an interactive, *Civilization VI*-style hex map of **Bangladesh, Bhutan, India, the
Maldives, Nepal, Pakistan and Sri Lanka**, plus the surrounding seas; everything beyond the seven countries is
drawn as Civ-style unexplored fog. Every hex, city, district, wonder, great person, era, river, mountain and animal
comes from real public data. The data is
translated into Civ vocabulary by explicit, documented rules:

* **Gold** is GDP. **Food** is the value of crops. **Production** comes from power stations, mines and
  industrial land. **Science** is research output. **Culture** is heritage and artists. **Faith** is
  places of worship and renowned holy sites.
* A city's **districts** are its real specialisations, for example a Campus for 5,000+ scholarly works or
  a Harbor for a World Port Index port.
* A city's **epithet** comes from its census workforce. Bengaluru is "Silicon City", Mumbai
  "Banking City", Firozabad "Glass City" and Agra "Leather City".
* **Wonders** follow published lists such as UNESCO and peaks over 8,000 m. **Great People** are people
  born in each place, from Wikidata.
* **Eras** show which polity ruled every hex through history.

It was inspired by Andrej Karpathy's [USA Civ](https://karpathy.ai/usaciv/).

## 2. How it was built: a lead agent plus a fleet of agents

The project was built with **Claude Code**, by one *lead* agent coordinating parallel sub-agents. The lead defined the interfaces first. These are a fixed hex grid, a shared Python helper
library, and a written data contract (`CONTRACT.md`). Domain agents then worked independently and in
parallel, and the lead integrated and reviewed their work.

| Phase | Agents (in parallel) | What they produced |
|---|---|---|
| 0. Interfaces | lead | network setup, grid (`00_grid.py`), `lib/hexgrid.py`, `CONTRACT.md` |
| 1. Data domains | terrain & climate; population/economy/crops; India census; other-6 census; infrastructure; culture & wonders; cities & hazards | `data/interim/<domain>/` tables, points and lines, with sources and notes |
| 1b. Front end | front end | Vite + TypeScript canvas app with automation API |
| 2. Integration | lead | `rules.py`, `advisors.py`, `90_build_app.py` → `app/public/data/*.json` |
| 3. Polish & QA | front-end polish (after studying karpathy.ai/usaciv); independent data QA; upstream data fixes; culture completion; trailer | fixes to 7 critical and 20 important issues; trailer |
| 4. v2 content | history & empires; city encyclopedia; nature; society & culture; map detail; Civilopedia/Eras UI | eras time-slider, Civilopedia, city chronicles, Karpathy-level map detail |
| 5. Bug bash | front-end bug bash; data & rules bug bash (both hunt **and** fix, with logs) | ~90 bugs fixed (`app/BUGFIX_LOG.md`, `docs/data_bugfix_log.md`) |
| 6. Production | front end, data, security, docs and repository reviewers | guided tour, monsoon, facts, compare, site music and onboarding; the public build in `scripts/pages/`; Cloudflare Pages deployment; security headers, SEO files and icons |
| 7. Intro films | lead + intro, sound and trailer agents | ten intro films with a "Tap to enter" gate, the continental-drift prologue (`pipeline/80_drift/`, `app/src/ui/intro/drift.ts`), intro music and real recorded hits (`trailer/make_intro_audio.py`, `trailer/make_sfx.py`), the cities list and city spotlight, challenge and hook trailer cuts |

Each agent got a precise brief: the goal, inputs, output schema, spot checks to run, and the shared-machine
limits. Each one wrote a `NOTES.md` describing its method, caveats and the real values it checked. The lead
reviewed every hand-back and looked at rendered screenshots after each integration. An independent QA
agent, which only read the outputs and never wrote to them, audited the result against well-known facts.

## 3. Architecture

```mermaid
flowchart LR
  subgraph Sources["Data sources ({{N_SRC}})"]
    C[Censuses] --- G[Gridded & satellite] --- O[OSM / Overture] --- W[Wikidata / Wikipedia / OpenAlex] --- H[USGS / NOAA / DFO]
  end
  Sources --> D[Domain pipelines<br/>pipeline/10..73_*]
  D --> I[data/interim/*<br/>per-hex tables, points, lines]
  I --> R[rules.py + advisors.py<br/>Civ translation]
  R --> A[app/public/data/*.json]
  A --> F[Vite + TS canvas app]
  F --> P[Public build<br/>scripts/pages/build.sh]
  P --> S[Static site: out/pages<br/>Cloudflare Pages]
  F --> T[Trailer: Playwright frame capture + ffmpeg]
  A --> DR[80_drift: drift film data<br/>app/public/intro/drift.json]
  DR --> F
```

```
subcontinent-civ/
├── CONTRACT.md              interfaces every agent followed
├── .github/workflows/       pages.yml: runs the public build on every pull request
├── pipeline/
│   ├── lib/hexgrid.py       the ONLY way data is mapped to hexes (projection, hex math, raster/polygon helpers)
│   ├── 00_grid.py           builds the canonical hex grid
│   ├── 10_terrain/ 20_people/ 30_districts_india/ 31_districts_rest/ 40_infra/
│   ├── 50_culture/ 60_cities_hazards/ 70_history/ 71_cityinfo/ 72_nature/ 73_society/
│   ├── 80_drift/            continental-drift intro data (Natural Earth + NASA Blue Marble + the app's hexes)
│   ├── rules.py advisors.py 90_build_app.py   integration + Civ translation
│   ├── sources/*.json       source registry → the in-app "?" Sources tab
│   ├── about.md             in-app methodology
│   └── run_all.sh           end-to-end rebuild
├── data/raw/                cached downloads (not committed)
├── data/interim/            domain outputs (committed; the reproducible intermediate layer)
├── app/                     front end (Vite + TypeScript, Canvas2D); intro films in app/src/ui/intro/;
│                            app/public holds data, intro/drift.json, music and hits, _headers, SEO files
├── trailer/                 make_trailer.sh, shots, capture, audio mix; recorded-hit library (sfx/) and the
│                            site audio builders (make_sfx.py, make_intro_audio.py)
├── scripts/pages/           the public build used by Cloudflare Pages and CI
├── scripts/                 make_docs.py (this guide), package_site.sh (zip for other hosts)
└── docs/                    this guide and its template, data notes (notes/), review logs (reviews/)
```

## 4. The grid

* **Projection:** Albers equal-area conic, with standard parallels 8°N and 32°N, centred at 80°E/20°N
  (`+proj=aea +lat_1=8 +lat_2=32 +lat_0=20 +lon_0=80`). It is equal-area, so every hex covers the same
  ground (346.4 km²).
* **Hexes:** pointy-top, with centres 20 km apart. Axial coordinates (q, r) give `hex_id = "q_r"`, with
  centre `x = 20000·(q + r/2)`, `y = 20000·√3/2·r`.
* **Land:** land hexes are those with ≥ 20% land, according to Natural Earth 1:10m admin-0 polygons.
  Every small island gets at least one hex, which keeps all Maldives atolls, Lakshadweep and the
  Andaman & Nicobar Islands.
* **Scope:** in-scope hexes are those of the 7 countries plus disputed areas claimed by one of them,
  {{N_HEX_IN}} hexes in all. The app also shows the sea within 6 rings, about {{N_HEX}} hexes in total. The
  grid is computed over a wider window (31,443 hexes, including neighbouring lands), but neighbouring
  countries are deliberately not drawn; the app renders everything beyond the seven countries as
  Civ-style unexplored fog.
* **Admin and disputes:** `admin` is the de facto administering country. `dispute_id` uses Natural Earth's
  disputed-area code. The `pov_*` columns give each country's official worldview.
* **Helpers in `lib/hexgrid.py`:**
  * `lonlat_to_hex`
  * `raster_to_hex`: maps every pixel centre to a hex, with sum, mean, max, std or category fractions;
    works with local files or Cloud-Optimized GeoTIFFs over HTTP, reading overviews when available.
  * `polygons_to_hex_weights`: area overlaps.
  * `allocate_by_weight`: dasymetric allocation.
  * `fetch`: cached downloads.

## 5. Data sources

Every number shown in the app traces to an entry below. The same table is in the in-app "?" → Sources tab.
Licences are as stated by each publisher. The public site omits the WDPA (Protected Planet) and protected-area
entries, because its build leaves out the data that came from them (see section 12).

{{SOURCES_TABLE}}

### Intro film and audio assets

Not data sources of the map itself, so they are credited here, in `DATA_LICENSE.md` and in the app's sound credits
(Sound menu and Civilopedia → About) rather than in the source registry:

| Asset | Source | Licence | Used for |
|---|---|---|---|
| Blue Marble imagery | NASA Earth Observatory (Visible Earth), via the npm package `three-globe@2.31.1` | Public domain | terrain colours of the continental-drift intro (`app/public/intro/drift.json`) and the trailer |
| Land outlines | Natural Earth 1:10m admin-0 | Public domain | the drift intro's world hexes |
| Music | Kevin MacLeod, incompetech.com: "Dhaka", "Jalandhar", "Hidden Wonders", "Our Story Begins", "Vadodora", "Naraina", "Discovery Hit" | CC BY 4.0 | site music, intro excerpts, trailer |
| Recorded hits | Kevin MacLeod: "Ambush", "Naraina", "Western Streets", "Redletter" (site); the trailer library in `trailer/sfx/sfx.json` | CC BY 4.0 | intro films' and trailer accents |

### Network notes (reproducing in a restricted environment)
The build ran in a sandbox whose outbound traffic was limited to an allow-list.
* **Allowed hosts used:** package registries, `raw.githubusercontent.com`, AWS S3 open data (Copernicus
  DEM, ESA WorldCover, Overture Maps, WRI), HDX, Wikidata, Wikipedia, WorldPop, Global Data Lab,
  World Bank, USGS, NOAA (NCEI and NGDC), UCDavis (WorldClim), Harvard Dataverse, DHS, JRC GHSL,
  HydroSHEDS, OpenAlex, the national statistics portals, WDPA's CDN, GBIF and incompetech.
* **Blocked, with workarounds:**
  * `download.geofabrik.de` reset connections, so OpenStreetMap came via **Overture Maps on S3**.
  * `zenodo.org` and `whc.unesco.org` have bot walls, so the Zenodo API and Wikidata were used.
  * `github.com` web/API was blocked, so files came from `raw.githubusercontent.com`.
  * `nsb.gov.bt` was unreachable, so Bhutan figures came via Wikipedia tables citing the census.
  * MapSPAM 2020 sits behind a registration form, so MapSPAM 2010 was used.

## 6. The pipeline, script by script

Run everything with `bash pipeline/run_all.sh` (or name stages: `bash pipeline/run_all.sh cities app`). The
domains are independent after `00_grid.py` and can run in parallel. Downloads are cached in `data/raw/`. The last
stage, `drift`, builds the continental-drift film's data (`app/public/intro/drift.json`) from Natural Earth, the
NASA Blue Marble textures (fetched from the npm package `three-globe@2.31.1` if missing; see
`pipeline/80_drift/NOTES.md`) and the app's own hexes.

The light, snow and night-glow pictures of the map (`app/public/light/`) are baked separately by `pipeline/85_light/`
(not part of `run_all.sh`); see `pipeline/85_light/NOTES.md`.

{{SCRIPTS}}

## 7. From data to Civilization: the rules

All of these live in `pipeline/rules.py` and are also shown in-app.

{{RULES}}

**Districts.** A city may build 1 + ⌊(size−1)/3⌋ districts (the Civ VI rule), strongest first. Each one needs
real evidence:

| District | Requirement |
|---|---|
| Campus | ≥ 5,000 scholarly works (OpenAlex), or IT services ≥ 2× the national share of workers |
| Commercial Hub | banking & finance ≥ 1.6× the national share, or ≥ 5 financial-company headquarters (Wikidata) |
| Industrial Zone | manufacturing ≥ 1.4× national, ≥ 15 km² industrial land (OSM), or ≥ 2 GW of power stations |
| Harbor | World Port Index port of large or medium size, or ≥ 5 Mt of annual cargo |
| Aerodrome | ≥ 1 M passengers a year, or a large airport (OurAirports) |
| Holy Site | a religious site with ≥ 15 Wikipedia language editions |
| Theater Square | World Heritage Site, film industry, ≥ 8 museums, or ≥ 15 notable artists born there |
| Encampment | ≥ 8 km² of military land |
| Entertainment Complex | stadium ≥ 25,000 seats |
| Spaceport | a rocket launch site |

**Epithets.** The epithet is the industry with the highest *share × log₂(location quotient)*, where the share
is at least 2.5% and the quotient at least 2. Census districts are weighted by the share of their population
living inside the city. A holy site with ≥ 40 Wikipedia editions overrides a weak industry signal in cities
of size ≤ 24. National capitals with no strong industry are called "Capital of …".

**Citizens.** These are the workforce of the census districts overlapping the city, population-weighted, by
industry (India Census 2011 B-18 and PCA; Bangladesh 2022 census sectors), shown against the national share.

**Disputed borders.**
* The default view is de facto administration (Natural Earth). Every disputed area is hatched and
  labelled with who administers it and who claims it.
* The Worldview menu redraws the borders as India, Pakistan, China or Nepal officially claims them. Each
  view differs from the de facto view only inside the areas that country claims.
* Statistics come from the administering authority's census. China-administered areas carry terrain only.

## 8. Verification

* **Totals against official figures:**
  * India's district populations sum to exactly 1,210,854,977 (Census 2011).
  * The other six countries match their official census totals.
  * National GDP is rescaled to the World Bank 2025 figures.
* **Spot checks:** each domain's `NOTES.md` lists the real values it checked, for example:
  * Everest's hex at 8,726 m (90 m data smooths the true 8,849 m).
  * Thar rainfall under 250 mm.
  * Malappuram 70% Muslim, Amritsar 69% Sikh.
  * Delhi airport 78.7 M passengers.
  * Vindhyachal 4,760 MW, the largest power station.
  * Mundra, the busiest port at 155 Mt.
* **Independent QA:** a read-only agent audited the integrated data (`docs/reviews/qa_report.md`) and found 7
  critical and 20 important issues. Examples: whole census districts leaking into city statistics,
  satellite urban areas inflating small towns, port capacity reported as traffic, Siachen drawn as sea,
  and cross-border population. All the critical issues were fixed upstream or in the rules.
* **Visual review:** Playwright screenshots of the running app were checked after every integration.

## 9. Front end

* **Stack:** Vite + TypeScript with Canvas2D rendering. There is no runtime CDN; fonts come from bundled
  `@fontsource` packages (Cinzel, Cormorant Garamond, Inter).
* **Tiles:** static layers are cached in a tile pyramid, with per-zoom levels of detail. Icons, banners and
  yields are drawn per frame from sprites, with collision culling.
* **Features:**
  * Lenses (categorical, sequential, log and diverging, with histogram legends) and a quick-lens dock.
  * City View, the advisor council, an Explorer (scatter plot plus table, linked to the map), a Wonders
    panel, the Civilopedia and History mode (an Eras time slider).
  * A guided tour (`tour.json`) with optional narration, a monsoon animation (`monsoon.json`), "Did you know?"
    cards (`facts.json`) and a head-to-head comparison of two cities or districts.
  * A list of all cities over 100,000 people (sortable, filterable; `?panel=cities`) and a city spotlight that
    lights the selected city's territory and dims the rest of the map.
  * Sound (`src/ui/sound.ts`): background music by Kevin MacLeod (CC BY 4.0, `app/public/audio/`) with
    crossfades between intro themes, an exploration playlist, a History theme and a tour theme; four real recorded
    hits for the intro films (cut from his "Ambush", "Naraina", "Western Streets" and "Redletter"); quiet
    synthesized UI effects; and optional tour narration through the Web Speech API (off by default). Nothing plays
    before the first user gesture, the sound button or `M` mutes everything, and preferences persist in
    `localStorage`.
  * **Intro films** (`src/ui/intro/`: the director, the drift film and ten variants), one per visit after a
    "Tap to enter" gate (`src/ui/onboarding.ts` hosts the gate and the replay). Each opens on the
    continental-drift prologue, drawn in the map's own hex style from `app/public/intro/drift.json`, then drives the
    real map through a few captioned scenes. One of four films (by weight) on the first visit, then one not yet seen; `?intro=<id>`
    forces one; the first input hands the map over; a calm version plays under reduced motion.
  * Automated browsers (Playwright) start muted and skip the gate and the first-run cards, so trailer capture is
    unaffected.
  * Privacy: Google Analytics (GA4) loads only after a visitor opts in (first intro card or Civilopedia → About).
  * Worldview switching, search, a minimap, share links and PNG export.
* **Hosting files:** `app/public/_headers` (Content-Security-Policy, HSTS and other security headers, cache
  rules), `robots.txt`, `sitemap.xml`, `site.webmanifest`, icons and the `og.jpg` social preview.
* **Automation API:** `window.civ` (flyTo, flyToCity, setLens, openCity, openAdvisor, openExplorer,
  setEra, openPedia, setUI, setSyncTiles, startOnboarding, driftFrame, …; the full list is in `app/README.md`).
  The trailer uses it, and so can you.

## 10. Trailer

`trailer/make_trailer.sh`:
1. Builds the app and serves it locally.
2. Drives it with Playwright under a fake clock (`page.clock.install()` + `runFor(1000/30)` per frame), so
   every frame is deterministic.
3. Renders the title cards as HTML.
4. Detects musical beats with `librosa` and cuts on them.
5. Mixes the tracks and the recorded one-shots (`trailer/sfx/`) and normalises loudness to −14 LUFS.
6. Encodes H.264 1080p30 with ffmpeg/ffprobe (libx264, `drawtext`).

There are four cuts (main ~70 s, suspense ~67 s, challenge ~73 s, hook ~76 s; `TRAILER_CUT=`; see
`trailer/README.md`). **Music:** "Vadodora", "Dhaka", "Jalandhar" and "Discovery Hit" by Kevin MacLeod
(incompetech.com). **Accents:** real one-shots cut from Kevin MacLeod recordings (`trailer/sfx/sfx.json` lists the
source of each). **Imagery:** the hook cut opens on the app's drift film (NASA Blue Marble terrain colours). All
CC BY 4.0 except the imagery (public domain); the attribution is on the end card and in the file metadata.

**Site audio.** Two scripts in `trailer/` also build the site's audio: `python3 trailer/make_sfx.py` cuts the
one-shot library (`trailer/sfx/`) and the site's hits (`app/public/audio/hits/`), and
`python3 trailer/make_intro_audio.py` writes the looping intro excerpts (`app/public/audio/intro-*.mp3`; it needs
the beat grids in `trailer/build/music.json`, so run the trailer once first). See `trailer/README.md`.

## 11. Reproduce it

Prerequisites: Node 24 and pnpm 11 via corepack (the `packageManager` field in `app/package.json` pins the
version); for the pipeline Python 3.11+ (built with 3.13), `curl` and about 6 GB of disk; for the trailer and the
intro audio ffmpeg/ffprobe (libx264, `drawtext`), librosa (`trailer/requirements.txt`), Playwright Chromium
(`cd app && pnpm exec playwright install chromium`) and about 2 GB of disk.

```bash
git clone https://github.com/MahadMuhammad/subcontinent-civ.git && cd subcontinent-civ
python3 -m pip install -r requirements.txt            # pipeline (pinned)
python3 -m pip install -r trailer/requirements.txt    # trailer and intro audio only (librosa)
bash pipeline/run_all.sh          # ~1–3 h on a laptop, mostly downloads; cached afterwards (last stage: drift)
corepack enable pnpm              # Node 24; pnpm version comes from app/package.json
(cd app && pnpm install --frozen-lockfile && pnpm dev)     # local development at http://localhost:5173
bash scripts/pages/build.sh       # the public build → out/pages (see section 12)
bash trailer/make_trailer.sh      # optional, ~10 min → trailer/out/
python3 trailer/make_sfx.py       # optional: recorded hits (trailer/sfx/, app/public/audio/hits/)
python3 trailer/make_intro_audio.py   # optional: intro music (needs a trailer run first for music.json)
```

## 12. Deploying to `maps.mmahad.com`

### How production deploys work
* **Cloudflare Pages, Git-connected.** The Pages project `subcontinent-civ-git` builds and deploys every push to
  `main`. Its settings are:
  * Root directory: the repository root. Framework preset: **None**.
  * Build command: `bash scripts/pages/build.sh`. Build output directory: `out/pages`.
  * Environment variables: `NODE_VERSION=24`, `PNPM_VERSION=11.25.0` (keep it equal to `packageManager` in
    `app/package.json`), `SKIP_DEPENDENCY_INSTALL=1` so that Pages skips its own install and the build script
    installs the app's dependencies itself, and, for production only, `VITE_GA4_MEASUREMENT_ID` (the public GA4
    measurement ID; without it the analytics opt-in is not shown).
  * Custom domain `maps.mmahad.com`. Pages issues and renews the HTTPS certificate.
* **Pull-request check.** `.github/workflows/pages.yml` runs the same `bash scripts/pages/build.sh` on Node 24
  with pnpm (via corepack) for every pull request to `main`, then runs a Playwright smoke test and the analytics
  opt-in test against the production Content-Security-Policy. It does not deploy.
* **Rollback.** In the Pages dashboard, open **Deployments** and roll back to any earlier production deployment.

### What the public build does
`scripts/pages/build.sh` leaves the committed app and data untouched. It:
1. Copies `app/` (without `node_modules` and `dist`) to a temporary staging directory.
2. Runs `scripts/pages/prepare-coverage.mjs`, which first checks that every file in `app/public/data` matches a
   pinned SHA-256 hash and that no files were added or removed. It then keeps a reviewed selection of
   protected-area and wildlife points mapped by OpenStreetMap contributors, removes the Protected Planet (WDPA)
   coverage column, lens and sources, and replaces the appeal values with ones recomputed from terrain alone.
3. Runs `scripts/pages/prepare-features.mjs`, which removes the military-sites layer and other precise military
   installations (including non-civilian airfields, using the pinned allowlist in `civil-airports.json`), and the
   text, rankings, district badges and epithets that depend on them.
4. Installs dependencies with `pnpm install --frozen-lockfile` and runs the Vite build into `out/pages`.

Because the selections refer to records in one specific data snapshot, any change to `app/public/data` stops the
build with a message naming the changed file. After regenerating data, review the change and update the hashes
and selections in `scripts/pages/` in the same pull request.

### Hosting configuration
* `app/public/_headers` (Cloudflare Pages format) sets a Content-Security-Policy that allows same-origin
  resources plus Cloudflare Web Analytics (`static.cloudflareinsights.com`, `cloudflareinsights.com`) and, for
  visitors who opt in, Google Analytics (`www.googletagmanager.com`, `*.google-analytics.com`); HSTS,
  `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` and
  `Cross-Origin-Opener-Policy`. It caches the fingerprinted `/assets/*` for a year and music for 30 days, and makes
  data files and the HTML always revalidate (`no-cache`, cheap 304s via ETag), so a returning visitor never runs a
  new bundle against the previous release's data.
* `robots.txt`, `sitemap.xml` and `site.webmanifest` are served from the site root; `index.html` carries the
  canonical URL, Open Graph and Twitter tags with absolute `og.jpg` URLs.
* `node app/tests/serve.mjs out/pages` serves a build locally with the same Content-Security-Policy, which is a
  quick way to catch CSP violations before deploying.

### Fallback: manual upload or another host
`bash scripts/package_site.sh <domain>` runs the public build, adds a `CNAME` and `.nojekyll` for GitHub Pages,
makes the social preview URLs absolute for that domain, and writes `out/subcontinent-civ-site.zip`. Upload the
zip's contents to any static host, or deploy `out/pages` to a separate Direct Upload Pages project with
`pnpm dlx wrangler pages deploy out/pages --project-name <project>`.

* **GitHub Pages:** push the contents of `out/pages/` to a `gh-pages` branch (or use an Actions workflow that runs
  the public build and uploads `out/pages`), create a DNS CNAME record `maps` → `<username>.github.io`, enter the
  custom domain under **Settings → Pages**, and enable **Enforce HTTPS** once the certificate is issued. GitHub
  Pages ignores `_headers`, so the security headers must be set elsewhere (for example a Cloudflare proxy).
* **Netlify:** reads the same `_headers` format. Set the build command to `bash scripts/pages/build.sh` and the
  publish directory to `out/pages`.
* **nginx:**
  ```nginx
  server {
    server_name maps.mmahad.com;
    root /var/www/subcontinent-civ;          # contents of out/pages
    gzip on; gzip_types application/json text/css application/javascript text/markdown;
    location /assets/ { add_header Cache-Control "public, max-age=31536000, immutable"; }
    location /data/   { add_header Cache-Control "public, no-cache"; }
    location /audio/  { add_header Cache-Control "public, max-age=2592000"; }
  }
  ```
  Copy the security headers from `app/public/_headers` into `add_header ... always;` lines, then run
  `certbot --nginx -d maps.mmahad.com` for HTTPS.

### Licence and attribution checklist
* **Attribution:** the "?" panel lists every source and licence. Keep it reachable, because several licences
  require attribution:
  * OpenStreetMap (ODbL): "© OpenStreetMap contributors".
  * Wikipedia text: CC BY-SA 4.0.
  * WorldPop, GHSL, ESA WorldCover, MapSPAM and Seshat Cliopatria: CC BY 4.0.
  * Copernicus DEM: "© DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under
    COPERNICUS by the European Union and ESA".
  * Music on the site and in the trailer: Kevin MacLeod (incompetech.com), CC BY 4.0.
  * Sound effects, same licence: the site's intro hits are cut from Kevin MacLeod's "Ambush", "Naraina",
    "Western Streets" and "Redletter"; the trailer's library (`trailer/sfx/sfx.json`) lists every sample's source.
  * Blue Marble imagery: NASA Earth Observatory (public domain), used by the continental-drift intro and the
    trailer; land outlines from Natural Earth (public domain). Provenance in `pipeline/80_drift/NOTES.md`.
  * The full list is in `DATA_LICENSE.md`.
* **Disputed borders:** keep the neutral default and the explanation in "?" → Borders.
* **Privacy:** no tracking by default. GA4 loads only after opt-in (first intro card or Civilopedia → About), and
  only on production builds served from `maps.mmahad.com` with `VITE_GA4_MEASUREMENT_ID` set. Preferences live in
  the browser's `localStorage`.
* **Non-commercial licences:** WorldClim, Meta's Relative Wealth Index (CC BY-NC), the Dartmouth Flood Observatory
  and part of the GBIF occurrence records allow non-commercial use only. (WDPA has the same restriction and is
  excluded from the public build.) Publishing the map as a free, public, non-commercial site is fine; commercial
  use would need those layers replaced.

## 13. Known limitations
{{LIMITS}}
