# Subcontinent Civ: data contract

A Civilization-style hex map of Bangladesh, Bhutan, India, Maldives, Nepal, Pakistan and
Sri Lanka built from real public data. The pipeline is split into independent domains that can be built in
parallel; this file is the interface that makes their outputs fit together and defines the app data the front
end reads.

## Layout
```
pipeline/lib/hexgrid.py      shared grid + helpers (ONLY way to map data to hexes)
pipeline/00_grid.py          builds data/interim/grid/grid.parquet (done)
pipeline/<NN>_<domain>/      each domain's scripts, numbered run order, idempotent
pipeline/sources/<domain>.json   source registry for the in-app "?" panel
data/raw/<source_id>/        cached downloads (never edit by hand)
data/interim/<domain>/       domain outputs (the interface below)
pipeline/90_build_app.py     integration: Civ translation rules -> app/public/data
app/                         Vite + TypeScript front end
scripts/pages/               public build: hash-checks app/public/data, prepares the published copy, builds out/pages
```
Run scripts from the repository root: `python3 pipeline/<NN>_<domain>/<script>.py`.
Import helpers with:
```python
import sys; from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))   # -> pipeline/
from lib import hexgrid as H
```

## The grid (fixed — do not change)
* Albers equal-area (`H.CRS_PROJ4`), pointy-top hexes, 20 km centre-to-centre, 346.4 km² each.
* `hex_id = f"{q}_{r}"` axial coords; centre `x = 20000*(q + r/2)`, `y = 20000*sqrt(3)/2*r` metres (y = north).
* `data/interim/grid/grid.parquet` columns:
  `hex_id q r x y lon lat land_frac is_land is_water is_lake in_scope admin dispute_id ring forced_island pov_ind pov_pak pov_chn pov_npl pov_bgd`
  - `in_scope`: land hex of the 7 countries, or a disputed area claimed by one of them (13,137 hexes).
  - `admin`: ISO3 of the de facto administering country (NE 10m default view). Neighbour context hexes (AFG/IRN/CHN/MMR/TJK, up to 7 rings out) have `in_scope=False`. They are not published: the app shows only in-scope hexes and water hexes within 6 rings, and draws everything else as fog.
  - Water hexes (`is_water`) are kept 3 rings out from land; `is_lake` marks large lakes.
  - `dispute_id`: Natural Earth BRK_A3 code of the disputed area (see `data/interim/grid/disputes.json`).
  - `pov_xxx`: country owning the hex under that country's official worldview (NE POV layers).
* Helpers: `H.lonlat_to_hex(lon, lat)`, `H.points_to_hex_df(df)`, `H.raster_to_hex(path, how=...)`
  (sum/mean/max/min/std/count/cat; works on local files and `/vsicurl/` COGs, use
  `overview_level=` for fine rasters), `H.polygons_to_hex_weights(gdf, id_col)`,
  `H.allocate_by_weight(...)` (dasymetric allocation), `H.fetch(url, dest)` (cached curl download).

## Output conventions (every domain)
1. **Per-hex table**: `data/interim/<domain>/hex_<domain>.parquet` — one row per `hex_id`
   (only grid hexes; may omit hexes with no data), snake_case columns with units in the
   name where useful (`elev_mean_m`, `pop_2020`, `n_airports`). NaN = unknown, 0 = known zero.
2. **Points**: `data/interim/<domain>/points_<layer>.parquet` with at least
   `id, name, kind, lon, lat, hex_id` (+ any attributes; keep `wikidata` QIDs if known).
3. **Lines**: `data/interim/<domain>/lines_<layer>.geojson` (EPSG:4326), properties incl. `name`.
4. **Column dictionary**: `data/interim/<domain>/columns.json` —
   `{ "<file>": { "<column>": {"label": "...", "unit": "...", "desc": "...", "year": 2020, "sources": ["<source_id>"]}}}`
5. **Sources**: `pipeline/sources/<domain>.json` — list of
   `{"id","name","publisher","url","license","year","used_for","notes"}`. Cite the real
   originator (e.g. "Census of India 2011, Office of the Registrar General") AND the
   mirror you actually downloaded from if different. Every number shown in the app must
   trace to an id here.
6. **Notes**: `data/interim/<domain>/NOTES.md` — what you did, coverage gaps, caveats,
   spot checks you ran (with real values), and what you skipped.
7. Scripts must be reproducible end-to-end from an empty `data/raw` (downloads via `H.fetch`
   or documented commands). No manual steps unless documented in NOTES.md.

## District table (shared schema for the two census pipelines)
District = second-level admin unit ("county" equivalent): India districts, Pakistan
districts, Bangladesh zilas, Nepal districts, Sri Lanka districts, Bhutan dzongkhags,
Maldives atolls (+ Malé city).  Output per country group:
`data/interim/districts/<group>/districts.parquet` and `districts.geojson` (EPSG:4326
polygons, simplified to ~200 m tolerance, property `district_id`).
Required columns (NaN when not available — never invent):

| column | meaning |
|---|---|
| district_id | `<ISO3>-<stable code>` e.g. `IND-2011-572`, `PAK-PK201` |
| name, admin1, country (ISO3) | names in English |
| census_year | year of the population figures |
| pop_total, pop_male, pop_female, pop_urban | persons |
| area_km2 | from polygon (Albers) |
| households | count |
| literacy_rate, literacy_male, literacy_female | % (state definition, e.g. age 7+) |
| sex_ratio | females per 1000 males |
| rel_hindu, rel_muslim, rel_christian, rel_sikh, rel_buddhist, rel_jain, rel_other | share of population 0–1 (`rel_year` gives year) |
| workers_total, work_participation | workers and % of population |
| w_cultivators, w_ag_labourers, w_household_industry, w_other | shares of workers 0–1 (India census categories; map others' LFS/census as best possible and document) |
| hh_electricity, hh_tap_water, hh_toilet | share of households 0–1 |

Extra indicators are welcome as `x_<name>` columns (health: stunting, institutional births,
etc.; economy: establishments, employment by sector `emp_<sector>`; languages `lang_main`)
— document each in columns.json.  Keep district boundaries matched to the census vintage.

## App data (produced by 90_build_app.py; the front end reads these) — app/public/data/
All geometry is pre-projected to Albers **kilometres** (x east, y north). Front end only
applies a linear transform (flip y).
* `meta.json` — grid params, bounds, countries (name, colour), disputes, terrain/feature
  types (name, colour), yield types, worldviews.
* `hexes.json` — columnar `{ "n": N, "cols": { "<col>": [ ... ] } }` for every hex:
  `id q r x y admin scope water(0 land/1 coast/2 ocean/3 lake) terrain feature relief(0 flat/1 hills/2 mountain)
   river dispute district city owner food prod gold sci cul faith appeal pov_ind pov_pak pov_chn pov_npl`
  + numeric lens columns.  `district` and `city` are integer indexes into districts/cities (-1 none).
* `columns.json` — dictionary for every hex/district column (label, unit, format, desc, sources).
* `lenses.json` — `[{key,name,group,icon,column,scale:"seq"|"div"|"cat"|"log",palette,domain,categories,legend,desc,rule,sources}]`.
* `districts.json` — columnar table (same column names as the district schema + derived).
* `cities.json` — list: `{id,name,country,admin1,x,y,hex,pop,pop_year,size,capital,districts:[{type,name,reason}],citizens:[{label,share,nat_share}],yields,wonders,great_people,companies,epithet,facts}`.
* `features.json` — `{layers: {<key>: {name, icon, items:[{name,x,y,hex,props}]}}}`.
* `lines.json` — `{<key>: [{name, props, coords:[[x,y],...]}]}` (rivers, rail, roads, cyclone tracks, borders, LoC).
* `wonders.json`, `advisors.json`, `sources.json`, `about.md`.
* `monsoon.json`, `facts.json`, `tour.json` (written by `pipeline/extras.py`; schemas in `docs/notes/extras_notes.md`).
* `app/README.md` documents exactly which fields the front end reads from each file.

**Publishing.** `scripts/pages/build.sh` pins every file in `app/public/data` by SHA-256 and refuses to build if a
file changed, was added or was removed. A data change therefore needs a matching update to `scripts/pages/` (hashes
and record selections) in the same pull request; see `docs/HOW_IT_WAS_BUILT.md` section 12.

## Civ vocabulary (for orientation; rules are implemented in pipeline/rules.py)
Terrain: grassland, plains, desert, tundra, snow; relief: flat/hills/mountains; features:
forest, jungle, marsh, mangrove, floodplains, oasis, reef, glacier. Yields: Food (agriculture),
Production (industry, energy, mining), Gold (GDP), Science (universities/research), Culture
(heritage, arts), Faith (religious sites). Districts: Campus, Industrial Zone, Commercial Hub,
Harbor, Holy Site, Theater Square, Encampment, Aerodrome, Entertainment Complex, Dam, Spaceport.
Wonders, Great People, Religions, Disasters.

## Build environment notes
Keep each process under about 3 GB RAM, stream big files, and read COG overviews instead of full-resolution tiles
where a 20 km hex doesn't need 10 m pixels. Each domain writes only to its own folders.
The original build ran with a network allow-list; only these hosts were reachable (package registries, raw.githubusercontent.com, AWS S3
open data incl. Overture Maps `s3://overturemaps-us-west-2/release/2026-11-18.0/`, Copernicus
DEM, ESA WorldCover, WRI, plus: data.humdata.org, query.wikidata.org, www.wikidata.org,
en.wikipedia.org, data.worldpop.org, globaldatalab.org, api.worldbank.org, earthquake.usgs.gov,
www.ncei.noaa.gov, geodata.ucdavis.edu, dataverse.harvard.edu, api.dhsprogram.com, msi.nga.mil,
floodobservatory.colorado.edu, mrdata.usgs.gov, overpass-api.de, www.pbs.gov.pk,
www.censusindia.gov.in, bbs.gov.bd, censusnepal.cbs.gov.np, www.nsb.gov.bt, www.statistics.gov.lk,
statisticsmaldives.gov.mv, jeodpp.jrc.ec.europa.eu, ghsl.jrc.ec.europa.eu, data.hydrosheds.org,
devdatalab.org, figshare.com, ndownloader.figshare.com, media.githubusercontent.com,
objects.githubusercontent.com, www.ngdc.noaa.gov, api.openalex.org, d1gam3xoknrgr2.cloudfront.net,
rchiips.org).  Known blocked: download.geofabrik.de (resets), zenodo.org & whc.unesco.org
(bot walls), github.com web/API (use raw.githubusercontent.com).  If a key source is
blocked, use a fallback and list the blocked host in NOTES.md.

---------------------------------------------------------------------------------------------------
## v2 additions (encyclopedia, history, nature, society)

**Grid v2**: `grid.parquet` now has 31,443 hexes (bbox 52–104°E, −7–42°N): all land within 28 rings of the
7 countries (Afghanistan, Tibet/Xinjiang, Myanmar, eastern Iran, Central Asia, Oman tip) as `in_scope=False`
context hexes, and ocean 10 rings out. Old hex ids are unchanged. Context hexes get terrain only; stats stay limited to in-scope hexes. The app no longer
publishes context hexes or neighbour cities (see the grid section above).

New interim domains (each with columns.json/NOTES.md/sources json as before):
* `data/interim/history/` (pipeline/70_history, sources history.json)
  - `polities.parquet`: polity_id, name, start_year, end_year (negative = BCE), type (empire/kingdom/sultanate/colony/state),
    capital, capital_lon, capital_lat, wikidata, summary (2–4 neutral sentences), rulers_json (list of {name, reign, note, qid}),
    impact (1–3 sentences on lasting/world impact), color (hex), sources.
  - `hex_eras.parquet`: hex_id + one column per snapshot year `y_<year>` (e.g. y_-500, y_250, y_1700; negative = BCE) holding polity_id or null.
  - `timeline.json`: [{year, end_year?, title, text, lon?, lat?, kind (empire|event|culture|science|war|independence), sources}]
* `data/interim/cityinfo/` (pipeline/71_cityinfo, sources cityinfo.json)
  - `city_info.parquet`: key (= points_cities.id), summary, wiki_url, founded_year (int, BCE negative), founded_text,
    founded_source, nicknames (json list), known_for (json list of short strings), landmarks (json list of {name, qid, sitelinks}),
    history (short paragraph), languages (json list), famous_food (json list), notable_people_extra (json list) …
  - `neighbour_cities.parquet`: name, country, lon, lat, hex_id, pop, pop_year, capital ('national'/'admin1'/None), wikidata. Kept in the interim layer; not published since neighbours became fog.
* `data/interim/nature/` (pipeline/72_nature, sources nature.json)
  - `points_peaks.parquet` (top ~100 peaks: name, elevation_m, prominence_m, range, first_ascent_year, country, wikidata, sitelinks)
  - `species.json` (flagship species: key, name, scientific, iucn, description, gbif_key, national_symbol_of)
  - `hex_wildlife.parquet` (hex_id, gbif_occ_total, n_species, sp_<key> occurrence counts)
  - `points_wildlife.parquet` (notable wildlife sites/sanctuaries with flagship species)
  - `national_symbols.json` (country/state → animal, bird, flower, tree, fruit… with sources)
  - `rivers.json` (major rivers: name, length_km, source, mouth, countries, basin_area, notes)
* `data/interim/society/` (pipeline/73_society, sources society.json)
  - `district_language.parquet` (district_id, lang_main, lang_family, script, share)
  - `points_architecture.parquet` (building, style, year, lon, lat, hex_id, wikidata, sitelinks)
  - `points_gi.parquet` (Geographical Indication / famous product: name, category, state/district, lon, lat, hex_id, year_registered, source)
  - `culture.json`: {cuisine:[…], dance:[…], music:[…], festivals:[…], crafts:[…], ich:[UNESCO intangible heritage], languages:[…], scripts:[…], world_impact:[inventions/ideas/discoveries with origin, period, evidence, source], nobel:[…], sports:[…]} — every item {name, region/country, lon?, lat?, period?, text, sources}

App data v2 (lead's 90_build_app writes):
* `eras.json`: {years:[…], polities:[{id,name,start,end,type,color,capital,x,y,summary,rulers:[…],impact,wikidata,sources}], grid:{"<year>": "<base64 Int16Array aligned to hexes order, -1 = none>"}}
* `encyclopedia.json`: {topics:[{key,title,icon,group,intro,sections:[{title,body(markdown),items:[{name,sub,text,ref:{type,id}?,url?}],sources:[ids]}]}]}
* `cityinfo.json`: {<city id>: {summary,wiki_url,founded_year,founded_text,age,nicknames,known_for,landmarks,history,languages,famous_food,…}}
* cities.json `great_people` may include `pinned:true` entries (e.g. the site's creator) — show them first.
