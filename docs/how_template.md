# How Subcontinent Civ was built

*A complete technical account: data sources, scripts, rules, agents, verification, and how to deploy it
to your own domain (for example `map.mmahad.com`).*

{{STATS}}

---

## 1. What it is

Subcontinent Civ is an interactive, *Civilization VI*-style hex map of **Bangladesh, Bhutan, India, the
Maldives, Nepal, Pakistan and Sri Lanka**, plus the surrounding lands and seas for context. Every hex, city,
district, wonder, great person, era, river, mountain and animal comes from real public data. The data is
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

The project was built with **Claude Code** in a cloud session, by one *lead* agent coordinating parallel
sub-agents. The lead defined the interfaces first. These are a fixed hex grid, a shared Python helper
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

Each agent got a precise brief: the goal, inputs, output schema, spot checks to run, and the shared-machine
limits. Each one wrote a `NOTES.md` describing its method, caveats and the real values it checked. The lead
reviewed every hand-back and looked at rendered screenshots after each integration. An independent QA
agent, which only read the outputs and never wrote to them, audited the result against well-known facts.

## 3. Architecture

```mermaid
flowchart LR
  subgraph Sources["Public data sources ({{N_SRC}})"]
    C[Censuses] --- G[Gridded & satellite] --- O[OSM / Overture] --- W[Wikidata / Wikipedia / OpenAlex] --- H[USGS / NOAA / DFO]
  end
  Sources --> D[Domain pipelines<br/>pipeline/10..73_*]
  D --> I[data/interim/*<br/>per-hex tables, points, lines]
  I --> R[rules.py + advisors.py<br/>Civ translation]
  R --> A[app/public/data/*.json]
  A --> F[Vite + TS canvas app]
  F --> S[Static site: dist/]
  F --> T[Trailer: Playwright frame capture + ffmpeg]
```

```
subcontinent-civ/
├── CONTRACT.md              interfaces every agent followed
├── pipeline/
│   ├── lib/hexgrid.py       the ONLY way data is mapped to hexes (projection, hex math, raster/polygon helpers)
│   ├── 00_grid.py           builds the canonical hex grid
│   ├── 10_terrain/ 20_people/ 30_districts_india/ 31_districts_rest/ 40_infra/
│   ├── 50_culture/ 60_cities_hazards/ 70_history/ 71_cityinfo/ 72_nature/ 73_society/
│   ├── rules.py advisors.py 90_build_app.py   integration + Civ translation
│   ├── sources/*.json       source registry → the in-app "?" Sources tab
│   ├── about.md             in-app methodology
│   └── run_all.sh           end-to-end rebuild
├── data/raw/                cached downloads (not committed)
├── data/interim/            domain outputs (committed; the reproducible intermediate layer)
├── app/                     front end (Vite + TypeScript, Canvas2D)
├── trailer/                 make_trailer.sh, shots, capture, audio mix
├── scripts/                 deploy helpers
└── docs/                    this guide, QA report, Karpathy reference notes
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
Licences are as stated by each publisher.

{{SOURCES_TABLE}}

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

Run everything with `bash pipeline/run_all.sh`. The domains are independent after `00_grid.py` and can run
in parallel. Downloads are cached in `data/raw/`.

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
* **Independent QA:** a read-only agent audited the integrated data (`docs/qa_report.md`) and found 7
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
    panel, the Civilopedia and an Eras time slider.
  * Worldview switching, search, a minimap, share links and PNG export.
* **Automation API:** `window.civ` (flyTo, flyToCity, setLens, openCity, openAdvisor, openExplorer,
  setEra, openPedia, setUI, setSyncTiles, …). The trailer uses it, and so can you.

## 10. Trailer

`trailer/make_trailer.sh`:
1. Builds the app and serves it locally.
2. Drives it with Playwright under a fake clock (`page.clock.install()` + `runFor(1000/30)` per frame), so
   every frame is deterministic.
3. Renders the title cards as HTML.
4. Detects musical beats with `librosa` and cuts on them.
5. Mixes the tracks and normalises loudness to −14 LUFS.
6. Encodes H.264 1080p30.

**Music:** "Dhaka", "Vadodora" and "Discovery Hit" by Kevin MacLeod (incompetech.com), licensed
CC BY 4.0. The attribution is in the credits.

## 11. Reproduce it

```bash
git clone <your repo> subcontinent-civ && cd subcontinent-civ
python3 -m pip install geopandas rasterio pyproj shapely pyarrow duckdb overturemaps scipy librosa requests openpyxl pdfplumber
bash pipeline/run_all.sh          # ~1–3 h on a laptop, mostly downloads; cached afterwards
cd app && npm install && npm run build   # → app/dist (static site)
bash trailer/make_trailer.sh      # optional, ~10 min
```

## 12. Deploying to `map.mmahad.com`

The build output (`app/dist/`) is a **static site**: an `index.html`, an `assets/` folder (JS, CSS, fonts)
and a `data/` folder (JSON, about 15–25 MB in all). It needs no server code, so any static host works.
All paths are relative, so it also works from a sub-path.

### One command
```bash
bash scripts/package_site.sh map.mmahad.com
```
This builds `app/dist/` and writes `CNAME` (your domain), `.nojekyll` and the social-preview image `og.jpg`. It also rewrites
`og:image`/`og:url` to absolute `https://map.mmahad.com/…` URLs, because Facebook, LinkedIn and X don't resolve relative
preview URLs reliably. It zips everything into `out/subcontinent-civ-site.zip`, ready to upload to any static host.

### Recommended: Cloudflare Pages (mmahad.com's DNS is already on Cloudflare)
`www.mmahad.com` resolves to Cloudflare, so the domain's DNS lives in your Cloudflare account. Cloudflare Pages
can then add `map.mmahad.com` with one click.
1. Run `bash scripts/package_site.sh map.mmahad.com`, or unzip `out/subcontinent-civ-site.zip` into a folder.
2. In the Cloudflare dashboard, go to **Workers & Pages → Create → Pages → Upload assets**. Name the project
   `subcontinent-civ` and drag in the *contents* of the site folder (`index.html`, `assets/`, `data/`, `og.jpg` …).
   Then press **Deploy**. You get a URL such as `subcontinent-civ.pages.dev`; open it to check.
3. In the project, open **Custom domains → Set up a custom domain**, enter `map.mmahad.com` and confirm.
   Cloudflare creates the `CNAME map → subcontinent-civ.pages.dev` record and the HTTPS certificate itself, usually
   within a few minutes.
4. Updates: upload a new version (**Create deployment**) or use the CLI:
   ```bash
   npx wrangler login
   npx wrangler pages deploy app/dist --project-name subcontinent-civ
   ```
   Limits: each file must be under 25 MiB (the largest, `hexes.json`, is under 10 MB) and a deployment can have
   up to 20,000 files (the site has about 60). JSON is served compressed automatically.
5. Optional: connect a GitHub repository instead of uploading by hand. Use build command
   `cd app && npm ci && npm run build` and output directory `app/dist`, and every push redeploys.

### Option A: GitHub Pages (free; fits if mmahad.com is already on GitHub Pages)
1. Create a repository, for example `subcontinent-civ`, and push the project. You can also push only the
   contents of `app/dist/` to a `gh-pages` branch.
2. In the repository, open **Settings → Pages**. Set the source to the `gh-pages` branch (root), or to a
   GitHub Actions workflow that runs `npm ci && npm run build` in `app/` and uploads `app/dist`.
3. Make sure the published root has a file named `CNAME` containing `map.mmahad.com`.
   `scripts/package_site.sh` writes it into `app/dist/` and the zip for you.
4. At your DNS provider, create a **CNAME record**: host `map` → `<your-github-username>.github.io`. In Cloudflare, set it to **DNS only** (grey cloud) until GitHub has issued the certificate. Afterwards you can turn the proxy on with SSL mode **Full**.
5. Back in **Settings → Pages**, enter the custom domain and tick **Enforce HTTPS** once the certificate
   is issued (minutes to an hour).

### Option B: Cloudflare Pages or Netlify (free, with automatic builds and compression)
1. Connect the repository. Set the build command to `cd app && npm ci && npm run build` and the output
   directory to `app/dist`.
2. Add the custom domain `map.mmahad.com`. The dashboard tells you which CNAME to create.
3. Both serve the JSON with gzip or brotli automatically. `hexes.json` compresses about 8×.

### Option C: your own server (nginx)
```nginx
server {
  server_name map.mmahad.com;
  root /var/www/subcontinent-civ;          # contents of app/dist
  gzip on; gzip_types application/json text/css application/javascript text/markdown;
  location /assets/ { add_header Cache-Control "public, max-age=31536000, immutable"; }
  location /data/   { add_header Cache-Control "public, max-age=3600"; }
}
```
Then run `certbot --nginx -d map.mmahad.com` for HTTPS.

### Checklist before going public
* **Attribution:** the "?" panel already lists every source and licence. Keep it reachable, because several
  licences require attribution:
  * OpenStreetMap (ODbL): "© OpenStreetMap contributors".
  * Wikipedia text: CC BY-SA 4.0.
  * WorldPop, GHSL, ESA WorldCover, MapSPAM and Seshat Cliopatria: CC BY 4.0.
  * Copernicus DEM: "© DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under
    COPERNICUS by the European Union and ESA".
  * The music: CC BY 4.0, Kevin MacLeod.
* **Disputed borders:** keep the neutral default and the explanation in "?" → Borders.
* **Social preview:** `app/index.html` already has og/twitter tags and `app/public/og.jpg` (1200×630).
  `package_site.sh` makes the URLs absolute for your domain.
* **Non-commercial licences:** WorldClim, WDPA, Meta's Relative Wealth Index (CC BY-NC) and the Dartmouth
  Flood Observatory allow non-commercial use only. Publishing the map as a free, public, non-commercial
  site is fine. Commercial use would need those layers replaced.

## 13. Suggested post

> I asked Claude to build a Civilization-style map of the Indian subcontinent from real public data:
> Bangladesh, Bhutan, India, the Maldives, Nepal, Pakistan and Sri Lanka, plus the neighbouring lands.
>
> - {{N_SRC}} real data sources: 7 national censuses, WorldPop, World Bank, ESA, Copernicus, OpenStreetMap,
>   Wikidata, OpenAlex, USGS, NOAA, GBIF, Seshat…
> - {{N_HEX_IN}} hexes of 20 km each, {{N_DIST}} census districts, {{N_CITIES}} cities, {{N_WONDERS}} wonders, {{N_LENSES}} lenses, an Eras slider showing
>   who ruled every hex through history, and a Civilopedia of empires, rulers, languages, wildlife, food
>   and famous things.
> - Data becomes Civ language: Gold is GDP; Bengaluru is "Silicon City" and Firozabad "Glass City"
>   (20× the national share of glassworkers).
> - Disputed borders are shown neutrally, with a worldview switch.
> - Built with Claude Code: a lead agent and a fleet of parallel Opus agents for data, front end, QA and
>   the trailer.
>
> Live: https://map.mmahad.com

## 14. Known limitations
{{LIMITS}}
