# How Subcontinent Civ was built

*A complete technical account: data sources, scripts, rules, agents, verification, and how the site is built
and deployed. The first public release was at `map.mmahad.com`. The current site is at `maps.mmahad.com`.*

| | |
|---|---|
| **Lines of code** | 45,718 (Python pipeline 25,796 + 189 SPARQL queries; TypeScript/CSS front end 15,302; trailer 4,473; shell 147) |
| **Documentation & notes** | 5,217 lines |
| **Data sources** | 135 registry entries (117 excluding individual cyclone references) |
| **Hexes** | 17,413 total (13,027 in the 7 countries) |
| **Census districts** | 1,003 with 284 columns |
| **Cities / wonders / lenses** | 577 / 155 / 42 |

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
  subgraph Sources["Data sources (117)"]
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
  13,027 hexes in all. The app also shows the sea within 6 rings, about 17,413 hexes in total. The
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


### Base map

| Source | Publisher | Year | Licence | Used for |
|---|---|---|---|---|
| [Natural Earth 1:10m Cultural & Physical Vectors v5.1 (incl. disputed areas and country point-of-view layers)](https://www.naturalearthdata.com/) | Natural Earth | 2023 | Public domain | Coastlines, de facto borders, disputed areas, worldviews, lakes |

### Trailer

| Source | Publisher | Year | Licence | Used for |
|---|---|---|---|---|
| [Music for the trailer: 'Dhaka', 'Vadodora' and 'Discovery Hit' by Kevin MacLeod](https://incompetech.com/) | incompetech.com | 2014 | CC BY 4.0 | Trailer soundtrack |

### Cities

| Source | Publisher | Year | Licence | Used for |
|---|---|---|---|---|
| [GHS Urban Centre Database R2024A (GHS-UCDB 2025), V1.2 — Central & Southern Asia regional file](https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/GHS_UCDB_GLOBE_R2024A/GHS_UCDB_REGION_R2024A/GHS_UCDB_REGION_CENTRAL_AND_SOUTHERN_ASIA_R2024A/V1-2/) | European Commission, Joint Research Centre (JRC) | 2025 | CC BY 4.0 (EC reuse notice) | urban-centre polygons (metro footprints), harmonised 2025 urban-centre population, metro dedup |
| [Census of India 2011 — cities and urban agglomerations (Class I, million-plus UAs)](https://censusindia.gov.in) | Office of the Registrar General & Census Commissioner, India | 2011 | Government of India open data | India city / UA populations |
| [7th Population and Housing Census 2023 — city populations](https://www.pbs.gov.pk) | Pakistan Bureau of Statistics | 2023 | Government of Pakistan | Pakistan city populations |
| [Population and Housing Census 2022](https://bbs.gov.bd) | Bangladesh Bureau of Statistics | 2022 | Government of Bangladesh | Bangladesh city-corporation populations |
| [National Population and Housing Census 2021](https://censusnepal.cbs.gov.np) | National Statistics Office (CBS), Nepal | 2021 | Government of Nepal | Nepal municipality populations |
| [Census of Population and Housing 2012](https://www.statistics.gov.lk) | Department of Census and Statistics, Sri Lanka | 2012 | Government of Sri Lanka | Sri Lanka municipal populations |
| [Population and Housing Census of Bhutan 2017](https://www.nsb.gov.bt) | National Statistics Bureau of Bhutan | 2017 | Government of Bhutan | Bhutan town populations |
| [Census 2022](https://statisticsmaldives.gov.mv) | Maldives Bureau of Statistics | 2022 | Government of Maldives | Malé / Addu City / Fuvahmulah populations |
| [English Wikipedia list pages and article coordinates](https://en.wikipedia.org/w/api.php) | Wikimedia Foundation / Wikipedia contributors | 2026 | CC BY-SA 4.0 | census tables (mirror of the official figures above), article primary coordinates, Wikidata QIDs |
| [Wikidata — settlements with population, towns, capitals (SPARQL)](https://query.wikidata.org/) | Wikimedia Foundation / Wikidata contributors | 2026 | CC0 | QIDs, coordinates, extra India (2011 census pop >=100k) and Bangladesh (paurashava) cities, names of GHSL-only centres |
| [World Development Indicators: Urban population growth (annual %), SP.URB.GROW](https://api.worldbank.org/v2/country/IND;PAK;BGD;NPL;BTN;LKA;MDV/indicator/SP.URB.GROW) | World Bank (from UN World Urbanization Prospects) | 2025 | CC BY 4.0 | pop_official_2025_est (projection of census city populations to 2025) |
| [Natural Earth 10m admin-1 states/provinces](https://www.naturalearthdata.com) | Natural Earth | 2023 | Public domain | admin1 fill where the list gives none |

### City encyclopedia

| Source | Publisher | Year | Licence | Used for |
|---|---|---|---|---|
| [English Wikipedia — city articles (lead, infobox, History/Culture/Cuisine/Tourism sections)](https://en.wikipedia.org/w/api.php) | Wikimedia Foundation / Wikipedia contributors | 2026 | CC BY-SA 4.0 (text); attribute 'Wikipedia contributors' and link wiki_url | summaries, founding dates/text, history, known_for, nicknames, languages, dishes, elevation/area/demonym (infobox) |
| [Wikidata (entities via wbgetentities; WDQS SPARQL)](https://www.wikidata.org/) | Wikimedia Foundation / Wikidata contributors | 2026 | CC0 1.0 | P571 inception, P1249 earliest record, P1449 nickname, P190 sister cities, P2044 elevation, P2046 area, P1549 demonym, P19 people born in the city, nearby items (landmarks/institutions, wikibase:around), sitelink counts |
| [Hand-checked overrides (pipeline/71_cityinfo/make_curated.py)](../pipeline/71_cityinfo/make_curated.py) | Subcontinent Civ pipeline | 2026 | CC BY-SA 4.0 (restates Wikipedia content) | founding dates of ~30 ancient/flagship cities (hedged text, each citing the Wikipedia article section it restates), famous food of ~60 major cities (common culinary associations), a few nicknames, and the extended Lahore entry (history_long, culture_text, known_for, institutions, people, fun facts) |

### Culture, wonders, great people

| Source | Publisher | Year | Licence | Used for |
|---|---|---|---|---|
| [English Wikipedia (article titles, infobox headquarters, lists)](https://en.wikipedia.org/) | Wikimedia Foundation | 2026 | CC BY-SA 4.0 | Titles of curated canonical sites (holy sites, natural features, film industries and their production centres, space and science sites) resolved to Wikidata; headquarters city from the article infobox for companies with no Wikidata P159; 'List of tallest dams' for dam heights. |
| [UNESCO World Heritage List](https://whc.unesco.org/en/list/) | UNESCO World Heritage Centre | 2026 | UNESCO terms (facts) | Originator of World Heritage inscriptions (site ids, criteria, inscription year). |
| [Monuments of National Importance (Archaeological Survey of India)](https://asi.nic.in/) | Archaeological Survey of India, Ministry of Culture, Govt. of India | 2026 | Government of India (facts) | Originator of the MNI designation (Wikidata P1435=Q17047513) and State Protected Monuments (Q17047640, state archaeology departments). |
| [OpenAlex institutions](https://api.openalex.org/institutions) | OurResearch | 2026 | CC0 1.0 | Research institutions in IN, PK, BD, NP, LK, BT, MV: works_count, cited_by_count, h-index, type, ROR, geo (city-level lat/lon) -> Science yield (sci_works, sci_citations) and university wonders. |
| [Research Organization Registry (ROR)](https://ror.org/) | ROR | 2026 | CC0 1.0 | Institution identifiers carried through OpenAlex; used to join OpenAlex and Wikidata. |
| [List of tallest dams (English Wikipedia)](https://en.wikipedia.org/wiki/List_of_tallest_dams) | Wikipedia contributors | 2026 | CC BY-SA 4.0 | Heights of dams >= 150 m in the region (existing and under construction) -> points_tallest_dams and the 'Highest dams' wonders |
| [Global Power Plant Database v1.3 (via the infra layer)](https://datasets.wri.org/dataset/globalpowerplantdatabase) | World Resources Institute | 2021 | CC BY 4.0 | 'Largest power stations' wonders (capacity_mw from data/interim/infra/points_power.parquet) |
| [OpenStreetMap via Overture Maps (via the infra layer)](https://overturemaps.org/) | OpenStreetMap contributors / Overture Maps Foundation | 2026 | ODbL 1.0 | Power stations not in WRI GPPD (e.g. Yadadri) in the power-station wonder ranking |

### India census

| Source | Publisher | Year | Licence | Used for |
|---|---|---|---|---|
| [Census of India 2011 - Primary Census Abstract (district level)](https://censusindia.gov.in/census.website/data/census-tables) | Office of the Registrar General & Census Commissioner, India (ORGI) | 2011 | Government of India open data (NDSAP) | pop_total/male/female/urban, households, literacy, sex ratio, workers by category, SC/ST, child 0-6 |
| [pigshell/india-census-2011 (scrape of PCA and Houselisting PCA)](https://raw.githubusercontent.com/pigshell/india-census-2011/master/pca-full.csv) | pigshell (GitHub) | 2011 | Census data (public); scrape provided as-is | PCA (pca-full.csv: Total/Rural/Urban rows per district) and HLPCA (hlpca-full.csv) |
| [Census of India 2011 - Houselisting & Housing Census, Primary Census Abstract on Houses, Household Amenities and Assets (HH-14 summary)](https://censusindia.gov.in/census.website/data/census-tables) | ORGI | 2011 | Government of India open data (NDSAP) | hh_electricity, hh_tap_water, hh_toilet, x_hh_* (banking, TV, phone, computer, vehicles, cooking fuel, housing) |
| [Census of India 2011 - C-01 Population by religious community](https://censusindia.gov.in/census.website/data/census-tables) | ORGI | 2011 | Government of India open data (NDSAP) | rel_* shares |
| [India Census 2011 district dataset (Kaggle 'danofer/india-census', GitHub copy)](https://raw.githubusercontent.com/nishusharma1608/India-Census-2011-Analysis/master/india-districts-census-2011.csv) | D. Ofer (Kaggle) / nishusharma1608 (GitHub) | 2011 | CC0 (Kaggle) / census public data | religion counts by district |
| [Census of India 2011 - B-18: Industrial classification of main and marginal workers other than cultivators and agricultural labourers by sex and by section, division and class (total)](https://www.censusindia.gov.in/nada/index.php/catalog/43255) | ORGI | 2011 | Government of India open data (NDSAP) | emp_* employment by NIC-2008 division groups |
| [Census of India 2011 - C-16: Population by mother tongue](https://www.censusindia.gov.in/nada/index.php/catalog/10191) | ORGI | 2011 | Government of India open data (NDSAP) | lang_main, x_lang_second, x_mother_tongue_main |
| [National Family Health Survey (NFHS-5) 2019-21, District Fact Sheets](http://rchiips.org/nfhs/districtfactsheet_NFHS-5.shtml) | International Institute for Population Sciences (IIPS) & Ministry of Health and Family Welfare | 2020 | Government of India publication (free use with attribution) | x_nfhs_* health/nutrition indicators |
| [SaiSiddhardhaKalla/NFHS - NFHS-5 district fact sheets converted to CSV (India.csv)](https://raw.githubusercontent.com/SaiSiddhardhaKalla/NFHS/main/India.csv) | Sai Siddhardha Kalla (GitHub), partly from pratapvardhan/NFHS-5 | 2020 | Data from IIPS fact sheets; repo provided as-is | NFHS-5 district values |
| [Census 2011 district boundaries (2011_Dist.shp)](https://raw.githubusercontent.com/datameet/maps/master/Districts/Census_2011/2011_Dist.shp) | DataMeet community (datameet/maps), digitised from Census 2011 administrative atlas | 2011 | CC BY 2.5 IN (DataMeet maps) | district polygons, area_km2, hex weights |

### Pakistan, Bangladesh, Nepal, Sri Lanka, Bhutan, Maldives censuses

| Source | Publisher | Year | Licence | Used for |
|---|---|---|---|---|
| [7th Population and Housing Census 2023 - detailed district tables (Tables 1, 9, 12, 14, 21-24)](https://www.pbs.gov.pk/result-excel/) | Pakistan Bureau of Statistics (PBS) | 2023 | Public government statistics | Pakistan (4 provinces + ICT): population, sex, urban, households, religion, literacy (10+), employment, lighting, drinking water, toilets |
| [Azad Jammu & Kashmir at a Glance 2025 (district population, 2023 census preliminary)](https://en.wikipedia.org/wiki/Azad_Kashmir) | AJ&K Bureau of Statistics, Planning & Development Department (mirror: English Wikipedia 'Azad Kashmir') | 2023 | Originator: public government statistics; mirror text CC BY-SA 4.0 | AJK district population and official area |
| [Gilgit-Baltistan at a Glance 2024 (district population 2023)](https://en.wikipedia.org/wiki/Gilgit-Baltistan) | Planning & Development Department, Statistical & Research Cell, Government of Gilgit-Baltistan (mirror: English Wikipedia 'Gilgit-Baltistan') | 2023 | Originator: public government statistics; mirror text CC BY-SA 4.0 | GB district population (10 districts) and official area |
| [Bangladesh Population and Housing Census 2022 - district (zila) dataset](https://data.humdata.org/dataset/populationa-and-housing-census-dataset) | Bangladesh Bureau of Statistics (BBS); published on HDX by UN Resident Coordinator's Office Bangladesh | 2022 | HDX dataset (BBS public statistics) | Bangladesh: population, sex, urban, households, religion, literacy (7+), employment by sector, electricity, drinking water, toilets, housing, ICT use |
| [Census of Population and Housing 2024 - basic population and housing tables by district (A1-A8 pop, A1-A16 housing, GN-level population by sector)](https://www.statistics.gov.lk/Population/StaticalInformation/CPH2024) | Department of Census and Statistics (DCS), Sri Lanka | 2024 | Public government statistics | Sri Lanka: population, sex, urban, households, religion, ethnicity, lighting, drinking water, toilets, cooking fuel |
| [Census of Population and Housing 2024 - Final Report (English)](https://www.statistics.gov.lk//Resource/en/Population/CPH_2024/CPH2024_Final_Eng.pdf) | Department of Census and Statistics (DCS), Sri Lanka | 2024 | Public government statistics | Sri Lanka: literacy in at least one language (10+, Table 7.10), computer/digital literacy (Table 7.13), employed persons & unemployment (Table 8.10) |
| [Population and Housing Census 2022 - atoll-level indicator sheets and tables ED2, H7](https://statisticsmaldives.gov.mv/census-2022/) | Maldives Bureau of Statistics (MBS) | 2022 | Public government statistics | Maldives: population by sex & nationality, literacy (10+, mother tongue), households & drinking water (inhabited islands), labour force indicators |
| [Constitution of the Republic of Maldives (2008), Article 9(d)](https://en.wikipedia.org/wiki/Constitution_of_the_Maldives) | Government of Maldives | 2008 | Public law | Maldives rel_muslim = 1.0 (citizens must be Muslim; census does not tabulate religion) |
| [National Population and Housing Census 2021 (district results)](https://en.wikipedia.org/wiki/List_of_districts_of_Nepal) | National Statistics Office (formerly CBS), Nepal; mirror: English Wikipedia ('List of districts of Nepal' and the 77 district articles) | 2021 | Originator: public government statistics; mirror text CC BY-SA 4.0 | Nepal: population, literacy (5+), sex ratio, municipal (urban) population, religion shares, main mother tongue |
| [Population and Housing Census of Bhutan 2017 (dzongkhag population)](https://en.wikipedia.org/wiki/Districts_of_Bhutan) | National Statistics Bureau (NSB), Bhutan; mirror: English Wikipedia 'Districts of Bhutan' | 2017 | Originator: public government statistics; mirror text CC BY-SA 4.0 | Bhutan dzongkhag population and official area |
| [Pakistan - Subnational Administrative Boundaries (COD-AB) adm2/adm3](https://data.humdata.org/dataset/cod-ab-pak) | World Food Programme SDI; OCHA FIS / HDX | 2022 | CC BY-IGO | Pakistan district polygons (tehsils dissolved into 2023 census districts) |
| [Bangladesh - Subnational Administrative Boundaries (COD-AB) adm2](https://data.humdata.org/dataset/cod-ab-bgd) | Bangladesh Bureau of Statistics; OCHA FIS / HDX | 2023 | CC BY-IGO | Bangladesh zila polygons |
| [Nepal - Subnational Administrative Boundaries (COD-AB) adm2](https://data.humdata.org/dataset/cod-ab-npl) | Survey Department of Nepal, UN RCO Nepal; OCHA FIS / HDX | 2024 | CC BY-IGO | Nepal district polygons |
| [Sri Lanka - Subnational Administrative Boundaries (COD-AB) adm2](https://data.humdata.org/dataset/cod-ab-lka) | Survey Department of Sri Lanka; OCHA FIS / HDX | 2022 | CC BY-IGO | Sri Lanka district polygons |
| [Bhutan - Subnational Administrative Boundaries (COD-AB) adm1](https://data.humdata.org/dataset/cod-ab-btn) | OCHA ROAP; OCHA FIS / HDX | 2020 | CC BY-IGO | Bhutan dzongkhag polygons |
| [Maldives - Subnational Administrative Boundaries (COD-AB) adm1/adm2](https://data.humdata.org/dataset/cod-ab-mdv) | Government of the Republic of Maldives; OCHA FIS / HDX | 2024 | CC BY-IGO | Maldives atoll & Malé polygons (island polygons dissolved per atoll) |
| [DHS Program API (STATcompiler) - subnational indicators](https://api.dhsprogram.com/rest/dhs/data) | The DHS Program (ICF/USAID); surveys by NIPORT Bangladesh, MoHP Nepal, NIPS Pakistan | 2022 | DHS Program terms of use (aggregate indicators public) | Region-level stunting, institutional births, under-5 mortality (BD 2022 DHS, NP 2022 DHS, PK 2017-18 DHS) |

### Hazards

| Source | Publisher | Year | Licence | Used for |
|---|---|---|---|---|
| [USGS ANSS Comprehensive Earthquake Catalog (ComCat), M≥5.0 1900–2026](https://earthquake.usgs.gov/fdsnws/event/1/) | U.S. Geological Survey | 2026 | Public domain | Earthquake points, quake counts per hex |
| [NCEI/WDS Global Significant Earthquake Database & Tsunami Runup Database](https://www.ngdc.noaa.gov/hazel/) | NOAA National Centers for Environmental Information | 2026 | Public domain | Earthquake deaths, tsunami run-ups (2004 Indian Ocean tsunami) |
| [International Best Track Archive for Climate Stewardship (IBTrACS) v04r01, North Indian basin](https://www.ncei.noaa.gov/products/international-best-track-archive) | NOAA NCEI | 2026 | Public domain | Cyclone tracks since 1970, cyclone exposure per hex |
| [Global Active Archive of Large Flood Events 1985–2019 (via HDX)](https://data.humdata.org/dataset/global-active-archive-of-large-flood-events-dfo) | Dartmouth Flood Observatory, University of Colorado | 2019 | Free for non-commercial use with attribution | Flood events, deaths and displacement |
| [2004 Indian Ocean earthquake and tsunami — casualties table (English Wikipedia)](https://en.wikipedia.org/wiki/2004_Indian_Ocean_earthquake_and_tsunami) | Wikipedia contributors (citing national governments, e.g. India NDM, Sri Lanka) | 2026 | CC BY-SA 4.0 | Per-country death tolls of the 2004 tsunami (Sri Lanka, India incl. Andaman & Nicobar, Maldives) |
| [List of deadliest tropical cyclones (English Wikipedia)](https://en.wikipedia.org/wiki/List_of_deadliest_tropical_cyclones) | Wikipedia contributors | 2026 | CC BY-SA 4.0 | Names, dates and death tolls of North Indian Ocean cyclones since 1900 (notable disasters list) |

### History & empires

| Source | Publisher | Year | Licence | Used for |
|---|---|---|---|---|
| [Cliopatria: polities of the world 3400 BCE–2024 CE (Seshat Global History Databank)](https://github.com/Seshat-Global-History-Databank/cliopatria) | Seshat Global History Databank (Bennett et al. 2025, Scientific Data, doi:10.1038/s41597-025-04516-9) | 2025 | CC BY 4.0 | Primary source of polity polygons per year: every hex's polity at each Eras snapshot; polity names, Cliopatria year ranges, Wikidata ids and Seshat ids. |
| [historical-basemaps (historical boundaries of world countries and cultural regions)](https://github.com/aourednik/historical-basemaps) | André Ourednik and contributors | 2025 | GPL-3.0 | Complement only: fills hexes Cliopatria leaves empty with allow-listed polities missing from Cliopatria (Kingdom of Kandy, Rajput states, Hindu Shahis, Gajapatis, Travancore, Sikkim, Zhangzhung, Vedic and Gandhara-grave cultural extents, etc.), and the Kandy override in Sri Lanka 1600–1800. |
| [The World Economy: A Millennial Perspective (Table B-20, shares of world GDP)](https://doi.org/10.1787/9789264189980-en) | Angus Maddison, OECD Development Centre | 2001 | facts cited | The 'roughly a quarter of world GDP c. 1700' statement in the Mughal Empire impact text (India 24.4% in 1700 in Maddison's estimates). |
| [Census of India 2011 district boundaries (project districts domain)](https://censusindia.gov.in/) | Office of the Registrar General & Census Commissioner, India (via data/interim/districts/india) | 2011 | see pipeline/sources/districts_india.json | Building the approximate Ahom kingdom extent from groups of present-day Assam districts. |
| [Natural Earth 10m admin-0 (via the project grid 'admin' column)](https://www.naturalearthdata.com/) | Natural Earth | 2024 | Public domain | Modern-country masks for the Maldives, Sri Lanka (Ceylon re-labelling, Kandy) and Bangladesh 1972 rules. |

### Infrastructure

| Source | Publisher | Year | Licence | Used for |
|---|---|---|---|---|
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | OpenStreetMap contributors | 2026 | ODbL 1.0 | Railways, major roads, power lines, power plants (supplement), rail stations, dams, piers, military/industrial/quarry/protected land use, universities, stadiums, museums, places of worship (counts), sea ports (supplement) |
| [Overture Maps Foundation open map data, release 2026-11-18.0](https://docs.overturemaps.org/) | Overture Maps Foundation | 2026 | ODbL 1.0 (base, transportation: OSM-derived); CDLA-Permissive-2.0 (places) | transportation/segment (rail, roads), base/infrastructure, base/land_use, places/place (POI counts: hospitals, schools, universities/colleges, banks, ATMs, cinemas, hotels, stadiums, museums, places of worship by religion, IT companies) |
| [HOT OpenStreetMap country exports (HDX)](https://data.humdata.org/organization/hot) | Humanitarian OpenStreetMap Team / HDX | 2026 | ODbL 1.0 | OSM places of worship, universities/colleges, museums, sea-port areas per country |
| [OurAirports open data (airports.csv)](https://ourairports.com/data/) | OurAirports / David Megginson | 2026 | Public Domain | Airports (large/medium/small, seaplane bases), IATA/ICAO codes, scheduled service |
| [Wikipedia: List of the busiest airports in India / Pakistan](https://en.wikipedia.org/wiki/List_of_the_busiest_airports_in_India) | Wikipedia (data from Airports Authority of India; Pakistan Airports Authority) | 2026 | CC BY-SA 4.0 | Annual passenger numbers (India FY2025-26 AAI traffic; Pakistan FY2024/25) |
| [World Port Index (Pub. 150)](https://msi.nga.mil/Publications/WPI) | US National Geospatial-Intelligence Agency (NGA), Maritime Safety Office | 2017 | Public domain (US Government) | Seaports with harbour size/type, channel depth, max vessel size |
| [Wikipedia port articles (infobox 'Annual cargo tonnage'): Mundra Port, Deendayal Port, Paradip Port, Jawaharlal Nehru Port, Visakhapatnam Port, Mumbai Port, Chennai Port, Kamarajar Port, Cochin Port, Haldia Dock Complex, Kolkata Port (Syama Prasad Mookerjee Port), V. O. Chidambaranar Port, Gangavaram Port, Krishnapatnam Port, Port of Karachi, Port Qasim, Port of Chittagong, Port of Colombo](https://en.wikipedia.org/wiki/Paradip_Port) | Wikipedia (figures cite port-authority traffic reports: Paradip Port Authority, JNPA Traffic Dept. FY2023-24 report, VOC Port Authority Administration Report 2022-23, Mumbai Port Authority administration report 2024-25, APSEZ operational update, Chittagong Port Authority, Port Qasim Authority; Indian major-port totals are compiled by the Indian Ports Association / Ministry of Ports, Shipping and Waterways) | 2026 | CC BY-SA 4.0 | Annual cargo TRAFFIC handled (million tonnes, with fiscal year in cargo_period) and container volume (million TEU) |
| [Mineral facilities of Asia and the Pacific (minfac)](https://mrdata.usgs.gov/minfac/) | U.S. Geological Survey | 2010 | Public domain (US Government) | Mines, mineral processing plants and oil/gas facilities by commodity |
| [Mineral Resources Data System (MRDS)](https://mrdata.usgs.gov/mrds/) | U.S. Geological Survey | 2011 | Public domain (US Government) | Producer / past-producer mineral deposits and plants by commodity |
| [World Database on Protected Areas & OECMs (WDPA/WD-OECM), November 2026](https://www.protectedplanet.net/) | UNEP-WCMC and IUCN (Protected Planet) | 2026 | WDPA terms of use (non-commercial; attribution required) | Protected areas (Pakistan, Bangladesh, Nepal, Bhutan, Sri Lanka, Maldives), India Ramsar/WHS sites, India Reserve/Protected Forests |

### Nature & wildlife

| Source | Publisher | Year | Licence | Used for |
|---|---|---|---|---|
| [GBIF occurrence search API (flagship species, bbox 52-104E / 7S-42N, 1990-2026)](https://api.gbif.org/v1/occurrence/search) | GBIF Secretariat, Copenhagen (data from ~hundreds of publishing institutions incl. eBird/Cornell Lab, iNaturalist, national museums and surveys) | 2026 | Per-record: CC0 1.0, CC BY 4.0 or CC BY-NC 4.0 (mix recorded in data/interim/nature/gbif_summary.json); cite as GBIF.org (2026) GBIF Occurrence Search, accessed 2026-11-26 | hex_wildlife.parquet: per-hex occurrence counts of 35 flagship species; species.json GBIF totals |
| [GBIF Backbone Taxonomy (species/match API)](https://api.gbif.org/v1/species/match) | GBIF Secretariat | 2026 | CC BY 4.0 | species.json gbif_key (accepted taxonKey for each flagship species) |
| [GBIF occurrence facets: distinct bird/mammal/amphibian species per country](https://api.gbif.org/v1/occurrence/search) | GBIF Secretariat | 2026 | CC BY 4.0 (aggregate counts of CC0/CC BY/CC BY-NC records) | gbif_country_richness.json |
| [List of highest mountains on Earth](https://en.wikipedia.org/wiki/List_of_highest_mountains_on_Earth) | Wikipedia contributors (en.wikipedia.org) | 2026 | CC BY-SA 4.0 | points_peaks.parquet: rank, name, elevation, prominence, range, coordinates, parent, first ascent year, countries of all >=7,200 m summits in the grid bbox |
| [Individual peak articles (infobox 'First ascent', elevation, prominence)](https://en.wikipedia.org/wiki/K2) | Wikipedia contributors (en.wikipedia.org) | 2026 | CC BY-SA 4.0 | points_peaks.parquet first_ascent / first_ascensionists; elevation of notable lower summits |
| [River articles (infobox length, basin size, mean discharge, source, mouth, countries)](https://en.wikipedia.org/wiki/Indus_River) | Wikipedia contributors (en.wikipedia.org) | 2026 | CC BY-SA 4.0 | rivers.json numbers and short notes |
| [Species articles (descriptions)](https://en.wikipedia.org/wiki/Bengal_tiger) | Wikipedia contributors (en.wikipedia.org) | 2026 | CC BY-SA 4.0 | species.json description (hand-written 1-2 sentence summaries) |
| [Protected-area articles (national parks, tiger reserves, sanctuaries, marine areas)](https://en.wikipedia.org/wiki/Kaziranga_National_Park) | Wikipedia contributors (en.wikipedia.org) | 2026 | CC BY-SA 4.0 | points_wildlife.parquet site list, flagship species and one-line highlights |
| [National symbols pages and List of Indian state symbols](https://en.wikipedia.org/wiki/List_of_Indian_state_symbols) | Wikipedia contributors (en.wikipedia.org) | 2026 | CC BY-SA 4.0 | national_symbols.json |
| [Protected areas layer of the infra domain (WDPA Nov 2026 + OSM/Overture)](https://www.protectedplanet.net/) | UNEP-WCMC & IUCN (WDPA); OpenStreetMap contributors via Overture Maps | 2026 | WDPA terms of use (non-commercial, attribution); OSM ODbL | points_wildlife.parquet coordinates and areas (matched by WDPA name or Wikidata QID) |

### Population, economy, agriculture

| Source | Publisher | Year | Licence | Used for |
|---|---|---|---|---|
| [WorldPop Global2 population counts R2025A, 2025, 1 km, constrained, UN-adjusted](https://data.worldpop.org/GIS/Population/Global_2015_2030/R2025A/2025/) | WorldPop, University of Southampton | 2025 | CC BY 4.0 | pop_2025, density; weights for GDP, RWI, urbanisation shares |
| [GHS-SMOD R2023A degree of urbanisation, epoch 2025, 1 km (Mollweide) V2.0](https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/GHS_SMOD_GLOBE_R2023A/GHS_SMOD_E2025_GLOBE_R2023A_54009_1000/V2-0/) | European Commission, Joint Research Centre (GHSL) | 2025 | CC BY 4.0 | urban_class, pop_share_urban_centre / urban_cluster / rural, area shares |
| [GHS-BUILT-S R2023A built-up surface, epoch 2025, 1 km (Mollweide)](https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/GHS_BUILT_S_GLOBE_R2023A/GHS_BUILT_S_E2025_GLOBE_R2023A_54009_1000/V1-0/) | European Commission, Joint Research Centre (GHSL) | 2025 | CC BY 4.0 | built_km2, built_share |
| [Downscaled gridded global dataset for GDP per capita PPP 1990-2024 (v4, admin-2, 5 arc-min)](https://doi.org/10.5281/zenodo.10976733) | Kummu, Kosonen & Masoumzadeh Sayyar (Aalto University); Scientific Data 12:178 (2025) | 2024 | CC BY 4.0 | spatial pattern of gdp_ppp_2025 / gdp_usd_2025 (rast_adm2_gdp_perCapita_1990_2024.tif band 2024, 2021 intl $) |
| [World Development Indicators: NY.GDP.MKTP.PP.CD, NY.GDP.MKTP.CD, NY.GDP.MKTP.PP.KD, SP.POP.TOTL](https://api.worldbank.org/v2/country/IND;PAK;BGD;NPL;BTN;LKA;MDV/indicator/NY.GDP.MKTP.PP.CD) | World Bank | 2025 | CC BY 4.0 | national GDP totals that the hex GDP is rescaled to; population cross-check |
| [Global NPP-VIIRS-like nighttime light data, Version 2 (1992-2025), annual 2024](https://doi.org/10.7910/DVN/YGIVCD) | Chen Zuoqi, Yu Bailang et al. (Fuzhou Univ. / East China Normal Univ.); Harvard Dataverse doi:10.7910/DVN/YGIVCD | 2024 | CC0 1.0 | ntl_sum, ntl_mean |
| [Relative Wealth Index (93 LMICs, April 2021)](https://data.humdata.org/dataset/relative-wealth-index) | Meta Data for Good; Chi, Fang, Chatterjee & Blumenstock (PNAS 2022); via HDX | 2021 | CC BY-NC 4.0 | rwi_mean (population-weighted), rwi_tile_mean |
| [Global Spatially-Disaggregated Crop Production Statistics Data for 2010 Version 2.0 (SPAM 2010 v2r0)](https://doi.org/10.7910/DVN/PRFF8V) | IFPRI / International Food Policy Research Institute; Harvard Dataverse doi:10.7910/DVN/PRFF8V | 2010 | CC BY 4.0 | prod_t_<crop>, harv_area_ha, harv_ha_<crop>, crop_value_usd, dominant_crop |
| [CROPGRIDS v1.07: global geo-referenced dataset of 173 crops (~2020, 0.05°)](https://geodata.ucdavis.edu/geodata/crops/cropgrids/) | Tang, Nguyen, Conchedda, Casse, Tubiello & Maggi (Scientific Data 2024); mirror geodata.ucdavis.edu | 2020 | CC BY 4.0 | cg_harv_ha_<crop> (spices, plantation and luxury crops) |
| [Gridded Livestock of the World v4 (GLW4), 2015, 5 arc-min dasymetric layers](https://dataverse.harvard.edu/dataverse/glw) | FAO; Gilbert et al. (Scientific Data 2018); Harvard Dataverse | 2015 | CC0 1.0 | lv_cattle, lv_buffaloes, lv_goats, lv_sheep, lv_chickens, lv_ducks, lv_horses, lv_pigs, lv_tlu |
| [Subnational Human Development Database (SHDI v8.x) - per-country tables](https://globaldatalab.org/shdi/) | Global Data Lab, Radboud University (Smits & Permanyer 2019) | 2022 | free with attribution (GDL terms) | shdi, health/edu/income index, life_exp, mean/expected schooling, gnic_pc, gdl_regions.parquet |
| [GDL Shapefiles V6.7 (small, web-map version)](https://globaldatalab.org/asset/677/GDL%20Shapefiles%20V6.7%20small.json) | Global Data Lab, Radboud University | 2026 | free with attribution (GDL terms) | hex -> GDL region allocation |
| [geoBoundaries Nepal ADM1 (7 provinces), simplified](https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/main/releaseData/gbOpen/NPL/ADM1/geoBoundaries-NPL-ADM1_simplified.geojson) | William & Mary geoLab (Runfola et al. 2020) | 2020 | CC BY 4.0 / ODbL (per source) | Nepal province polygons matched to GDL province codes NPLr101-107 |
| [GHS-POP R2023A population grid, epoch 2025, 30 arcsec (EPSG:4326) V1.0](https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/GHS_POP_GLOBE_R2023A/GHS_POP_E2025_GLOBE_R2023A_4326_30ss/V1-0/) | European Commission, Joint Research Centre (GHSL); Schiavina M., Freire S., Carioli A., MacManus K. (2023) | 2025 | CC BY 4.0 | Within-India allocation of population (pixel values for India, rescaled to WorldPop's India total) -> pop_2025, pop_admin_2025 and everything weighted by population (GDP, RWI) in India |

### Languages, culture, world impact

| Source | Publisher | Year | Licence | Used for |
|---|---|---|---|---|
| [Pakistan Census 2023, Table 11: Population by mother tongue, sex and rural/urban (district-wise)](https://www.pbs.gov.pk/wp-content/uploads/2020/07/table_11_punjab_districts.xlsx) | Pakistan Bureau of Statistics | 2023 | Government of Pakistan (public statistics) | Main and second mother tongue + shares for 136 Pakistani districts (4 provinces + ICT); national speaker totals |
| [Population and Housing Census 2022 (Bangladesh), district reports](http://nsds.bbs.gov.bd/) | Bangladesh Bureau of Statistics | 2022 | Government of Bangladesh (public statistics) | Bengali as main language; ethnic composition of Rangamati, Khagrachhari and Bandarban (via Wikipedia district articles) |
| [English Wikipedia district articles ('Languages'/'Demographics' sections)](https://en.wikipedia.org/) | Wikimedia Foundation | 2026 | CC BY-SA 4.0 | Main language of AJK and Gilgit-Baltistan districts, Chitral (Khowar), Bhutan dzongkhags, Bangladesh hill districts, regional varieties (Sylheti, Chittagonian) |
| [Glottolog 5 (CLDF export: languages.csv, values.csv classification)](https://raw.githubusercontent.com/glottolog/glottolog-cldf/master/cldf/languages.csv) | Hammarström, Forkel, Haspelmath & Bank, Max Planck Institute for Evolutionary Anthropology | 2025 | CC BY 4.0 | Language family / subgroup / glottocode for every language label (via ISO 639-3) |
| [Wikipedia: List of geographical indications in India](https://en.wikipedia.org/wiki/List_of_geographical_indications_in_India) | Wikimedia Foundation | 2026 | CC BY-SA 4.0 | Name, type, state, registration year and application number of ~610 Indian GIs |
| [Geographical Indications Registry, Chennai (Office of the CGPDTM)](https://ipindia.gov.in/) | Government of India, Ministry of Commerce & Industry | 2026 | Government of India (facts) | Originator of Indian GI registrations |
| [Wikipedia: List of geographical indications in Bangladesh](https://en.wikipedia.org/wiki/List_of_geographical_indications_in_Bangladesh) | Wikimedia Foundation | 2026 | CC BY-SA 4.0 | 20 Bangladeshi GIs with type, registration date and district |
| [Department of Patents, Designs and Trademarks (Bangladesh) - registered GI goods](http://dpdt.gov.bd/) | Government of Bangladesh, Ministry of Industries | 2026 | Government of Bangladesh (facts) | Originator of Bangladeshi GI registrations |
| [Intellectual Property Organization of Pakistan - Geographical Indications (GI Act 2020)](https://ipo.gov.pk/) | Government of Pakistan | 2026 | Government of Pakistan (facts) | Status of Pakistani GIs (Basmati, Sindhri mango) |
| [Sri Lanka Tea Board (Lion Logo) and EU register of PGIs (Ceylon Cinnamon)](https://en.wikipedia.org/wiki/Ceylon_tea) | Sri Lanka Tea Board; European Commission eAmbrosia | 2022 | facts | Status of Ceylon tea and Ceylon cinnamon |
| [Nepal collective trademarks (Chyangra Pashmina, Nepal Tea Quality)](https://en.wikipedia.org/wiki/Nepali_tea) | Nepal Pashmina Industries Association; National Tea and Coffee Development Board | 2026 | facts | Status of Nepali famous products (Nepal has no GI registration law in force) |
| [English Wikipedia product articles (Himalayan salt, Sindhri mango, Lokta paper, Maldive fish, Bhutanese red rice, ...)](https://en.wikipedia.org/) | Wikimedia Foundation | 2026 | CC BY-SA 4.0 | Curated famous products of Pakistan, Sri Lanka, Nepal, Bhutan, Maldives in points_gi.parquet (approximate town/region coordinates) |
| [Wikipedia: List of Intangible Cultural Heritage elements in India / Bangladesh / Pakistan](https://en.wikipedia.org/wiki/List_of_Intangible_Cultural_Heritage_elements_in_India) | Wikimedia Foundation | 2026 | CC BY-SA 4.0 | UNESCO ICH elements, year inscribed, list, UNESCO element URL |
| [UNESCO Lists of Intangible Cultural Heritage](https://ich.unesco.org/en/lists) | UNESCO | 2026 | UNESCO terms (facts) | Originator of ICH inscriptions (element URLs kept in ich_url) |
| [Subcontinent Civ district tables (districts_india, districts_rest domains)](../data/interim/districts/) | this project | 2026 | derived | District ids, names, India/Nepal lang_main, Sri Lanka ethnicity shares, district polygons for GI geolocation |

### Terrain & climate

| Source | Publisher | Year | Licence | Used for |
|---|---|---|---|---|
| [Copernicus DEM GLO-90 (Digital Surface Model, 3 arc-second)](https://copernicus-dem-90m.s3.amazonaws.com/) | European Space Agency / Copernicus Programme (DLR & Airbus TanDEM-X derived); mirrored as COGs on AWS Open Data | 2021 | Copernicus DEM licence (free, attribution: '© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved') | elev_mean_m, elev_min_m, elev_max_m, elev_std_m, slope_mean_deg, civ_relief, floodplains |
| [ESA WorldCover 10 m 2021 v200](https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/) | European Space Agency (WorldCover consortium: VITO, Brockmann, CS, GAMMA, IIASA, Wageningen Univ.); COGs on AWS Open Data | 2021 | CC BY 4.0 | lc_* land-cover shares, civ_terrain, civ_feature (forest/jungle/marsh/mangrove/glacier/oasis) |
| [WorldClim 2.1 historical climate (1970-2000), 2.5 arc-minute bioclimatic variables and monthly precipitation](https://geodata.ucdavis.edu/climate/worldclim/2_1/base/wc2.1_2.5m_bio.zip) | Fick, S.E. & Hijmans, R.J. (2017) Int. J. Climatology 37:4302-4315; hosted by UC Davis (geodata.ucdavis.edu) | 2017 | Free for research/non-commercial use with citation (WorldClim terms) | temp_mean_c, temp_max_warm_c, temp_min_cold_c, precip_mm, precip_seasonality, precip_MM_mm, monsoon_share, aridity_dm, civ_terrain, jungle |
| [HydroRIVERS v1.0 (Asia)](https://data.hydrosheds.org/file/HydroRIVERS/HydroRIVERS_v10_as_shp.zip) | Lehner, B. & Grill, G. (2013) Hydrological Processes 27(15); WWF / McGill University HydroSHEDS | 2019 | HydroSHEDS licence (free for non-commercial and commercial use with attribution) | river_dis_max_cms, river_ord_max, river_ord_clas_min, has_major_river, river_name, floodplains, lines_rivers.geojson |
| [Natural Earth 1:10m physical vectors (land, minor islands, reefs, geography regions, marine polys, rivers & lake centerlines)](https://www.naturalearthdata.com/downloads/10m-physical-vectors/) | Natural Earth (naturalearthdata.com), public domain | 2023 | Public domain | dist_coast_km, has_reef, region_name, region_broad, marine_name, river-name cross-check |

*Plus 18 individual references for cyclone death tolls (listed in the app).*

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


**`pipeline/10_terrain/`**

* `02_dem.py` — Elevation statistics per hex from Copernicus DEM GLO-90 (COGs on AWS open data).
* `03_landcover.py` — Land-cover class fractions per hex from ESA WorldCover 2021 v200 (10 m, COGs on AWS).
* `04_climate.py` — Climate normals per hex from WorldClim 2.1 (1970-2000), 2.5 arc-minute (~4.6 km).
* `05_geo.py` — Coast distance, reefs, natural-region and marine names per hex (Natural Earth 10m).
* `06_rivers.py` — Rivers per hex + major-river polylines from HydroRIVERS v1.0 (Asia), named by seeds.
* `09_classify.py` — Merge terrain parts and derive the proposed Civ classification.
* `10_metadata.py` — Write data/interim/terrain/columns.json (column dictionary for the terrain outputs).
* `99_spotcheck.py` — Print terrain values for well-known places (used for NOTES.md spot checks).
* `_common.py` — Shared helpers for the terrain domain (pipeline/10_terrain).
* `run_all.sh` — run script

**`pipeline/20_people/`**

* `01_population.py` — Population per hex from WorldPop Global2 R2025A (2025, 1 km, constrained, UN-adjusted)
* `02_gdp.py` — Gridded GDP per hex.
* `03_nightlights.py` — Night-time lights per hex: global NPP-VIIRS-like NTL Version 2 (Chen, Yu et al.; Harvard
* `04_rwi.py` — Meta (Data for Good) Relative Wealth Index per hex, population-weighted.
* `05_crops.py` — Agriculture per hex.
* `06_livestock.py` — Livestock heads per hex: Gridded Livestock of the World v4 (GLW4, FAO; Gilbert et al. 2018,
* `07_gdl.py` — Global Data Lab Subnational Human Development Database (SHDI v8.x) -> regions + hexes.
* `09_merge.py` — Merge parts -> data/interim/people/hex_people.parquet + columns.json; print spot checks
* `_common.py` — Shared helpers for the 20_people domain (population, economy, agriculture).

**`pipeline/30_districts_india/`**

* `01_core.py` — India districts (Census 2011 vintage) — core table: boundaries + PCA + religion + housing.
* `02_extras.py` — India districts — extras: employment by NIC division (Census B-18), NFHS-5 (2019-21)
* `03_docs.py` — Write columns.json for the India district outputs (run after 02_extras.py).
* `b18_parse.py` — Parse Census 2011 B-18 (NIC-2008 division level, main+marginal non-agricultural workers).
* `nada.py` — Helpers to locate & download Census of India 2011 tables from the ORGI NADA catalogue

**`pipeline/31_districts_rest/`**

* `01_download_hdx.py` — Download HDX COD-AB boundaries and COD-PS population tables for PAK/BGD/NPL/LKA/BTN/MDV.
* `02_download_pak.py` — Download Pakistan Census 2023 district-wise Excel tables from PBS (www.pbs.gov.pk/result-excel/).
* `03_download_lka.py` — Download Sri Lanka Census of Population and Housing 2024 district tables (DCS, www.statistics.gov.lk).
* `04_download_mdv.py` — Download Maldives Census 2022 tables (Maldives Bureau of Statistics, statisticsmaldives.gov.mv).
* `05_download_wikipedia.py` — Cache Wikipedia wikitext (action=raw) for pages whose census tables we use as mirrors.
* `10_pakistan.py` — Pakistan districts: Census 2023 (PBS) for the 4 provinces + ICT, AJK & GB from their own
* `11_bangladesh.py` — Bangladesh zilas: Population & Housing Census 2022 (BBS) district dataset published on HDX by
* `12_srilanka.py` — Sri Lanka districts: Census of Population and Housing 2024 (DCS) district tables; geometry HDX COD-AB adm2.
* `13_maldives.py` — Maldives: 20 administrative atolls + Malé city (Census 2022, Maldives Bureau of Statistics).
* `14_bhutan.py` — Bhutan: 20 dzongkhags, Population & Housing Census of Bhutan 2017 (NSB) population via the
* `15_nepal.py` — Nepal: 77 districts, National Population and Housing Census 2021 (NSO/CBS Nepal).
* `20_assemble.py` — Assemble the 6 country tables (_work/<ISO3>.gpkg) into the shared district schema.
* `30_extras_dhs.py` — DHS Program STATcompiler API: region-level (admin-1) health indicators attached to every
* `31_extras_lka_report.py` — Sri Lanka CPH 2024 Final Report (DCS, CPH2024_Final_Eng.pdf): district tables parsed from text.
* `40_metadata.py` — Write pipeline/sources/districts_rest.json and data/interim/districts/rest/columns.json.
* `npl_names.py` — HDX COD-AB Nepal adm2 name -> English Wikipedia article title (mirror of Census 2021 district text).
* `npl_wiki_parse.py` — Parse the standardised 'Demographics' section (Census 2021 figures, NSO Nepal) of English
* `pak_parse.py` — Parsers for PBS Census-2023 district-wise Excel tables (www.pbs.gov.pk/result-excel/).
* `wikitable.py` — Minimal MediaWiki table parser (for Wikipedia mirrors of census tables).

**`pipeline/40_infra/`**

* `01_overture_places.py` — Stream Overture places within the South Asia bbox -> data/raw/overture/places_sa.parquet (slim).
* `02_overture_segments.py` — Stream Overture transportation segments in the South Asia bbox.
* `03_overture_base.py` — Stream selected Overture base-theme features (OSM-derived) in the South Asia bbox.
* `10_airports.py` — Airports: OurAirports + passenger numbers (Wikipedia lists / Wikidata) + military flag.
* `11_ports.py` — Seaports: NGA World Port Index (Pub 150, 2017 shapefile via HDX mirror; msi.nga.mil returned 503)
* `12_power.py` — Power plants: WRI Global Power Plant Database v1.3 (capacity ~2019-2021) augmented with
* `13_mines.py` — Mines & minerals: USGS Mineral Facilities of Asia & Pacific (minfac, ~2007-2010) + USGS MRDS
* `14_lines.py` — Rail, major roads and HV power lines from Overture (OSM-derived) -> simplified GeoJSON lines and
* `15_landuse.py` — OSM land use (via Overture base) -> per-hex areas (military, industrial, mines/quarries, salt pans,
* `16_places.py` — Social infrastructure from Overture places (Meta/Microsoft/Foursquare-derived POIs) + OSM (HOT exports,
* `17_protected.py` — Protected areas: WDPA/WD-OECM (UNEP-WCMC & IUCN, Nov 2026 public release, per-country downloads)
* `30_hex.py` — Assemble data/interim/infra/hex_infra.parquet (one row per in-scope hex) from parts/ and points_*.
* `31_columns.py` — Write data/interim/infra/columns.json (column dictionary for hex_infra and points/lines files).
* `90_check_map.py` — Quick-look PNG: rails + major roads + airports + power plants (+ ports).
* `common.py` — Shared helpers for the infra domain.
* `ovt.py` — Overture Maps streaming helpers (bbox row-group pruning over anonymous S3).
* `religion.py` — Name/category based religion classifier for places of worship.
* `wd.py` — Minimal Wikidata SPARQL helper (cached CSV, curl so the proxy/CA are honoured).

**`pipeline/50_culture/`**

* `01_whs.py` — World Heritage Sites in the 7 countries (Wikidata P1435=Q9259, P757 WHS id).
* `02_religious.py` — Religious sites by tradition, with fame = Wikidata sitelinks.
* `03_universities.py` — Universities & research institutions: OpenAlex institutions (research output) joined with
* `04_natural.py` — Natural wonders: 7000 m+ peaks (global elevation query, clipped to the grid), other mountains,
* `05_great_people.py` — Great People: notable humans (Q5) born (P19) in a place located in one of the 7 countries.
* `06_heritage_parks.py` — Monuments (heritage designations P1435), museums, national parks / tiger reserves / sanctuaries.
* `07_companies.py` — Companies headquartered (P159) in the 7 countries -> points_companies.parquet.
* `08_misc.py` — Stadiums, film industries, space & science sites, engineering works (dams, bridges, tall structures).
* `99_hex_and_wonders.py` — Per-hex culture/faith/science/great-people aggregates + wonder candidates + columns.json.
* `cult.py` — Shared helpers for the 50_culture domain (Wikidata SPARQL, Wikipedia, OpenAlex).
* `fetch_openalex.py` — Download OpenAlex institutions for IN, PK, BD, NP, LK, BT, MV (cursor paging) -> data/raw/openalex/.

**`pipeline/60_cities_hazards/`**

* `61_cities_fetch.py` — Step 1 (cities): download raw inputs (cached) — GHSL UCDB R2024A (Central & Southern Asia),
* `62_cities_build.py` — Step 2 (cities): harmonise official census city lists + Wikidata + GHSL UCDB into Civ cities.
* `63_cities_docs.py` — Step 3 (cities): columns.json, sources registry and the auto-generated spot-check part of NOTES.md.
* `64_hazards.py` — Hazards: USGS earthquakes, NCEI significant earthquakes & tsunami run-ups, IBTrACS North Indian
* `65_notable.py` — Post-process data/interim/hazards/disasters_notable.json (run AFTER 64_hazards.py).
* `66_pop_fill.py` — Fill missing official city populations from Wikidata (P1082 with point in time), only for items that are
* `city_pops.py` — Cities: fill missing official (census) populations and project official figures to 2025.
* `wdq.py` — Cached Wikidata SPARQL -> DataFrame (CSV), with retries / backoff (shared IP is rate-limited).
* `wiki.py` — Small cached helpers for Wikipedia (parse API) and Wikidata (SPARQL).

**`pipeline/70_history/`**

* `01_fetch.py` — Download raw inputs for the history domain (cached, idempotent).
* `02_eras.py` — Assign every grid hex the polity ruling it at each snapshot year.
* `03_polities.py` — Build data/interim/history/polities.parquet (one row per polity_id used in hex_eras).
* `04_timeline.py` — Write data/interim/history/timeline.json from timeline_events.py.
* `05_checks.py` — Spot checks of hex_eras.parquet (written to data/interim/history/spot_checks.json).
* `06_docs.py` — Write columns.json, pipeline/sources/history.json and the coverage table in NOTES.md.
* `hist_config.py` — Configuration for the history (Eras) domain.
* `polities_curated.py` — Hand-curated metadata for the major polities of the Eras lens.
* `timeline_events.py` — Curated key events for timeline.json (prehistory to 2024) across the seven countries.
* `wiki.py` — Small cached clients for the English Wikipedia action API and Wikidata SPARQL.

**`pipeline/71_cityinfo/`**

* `71_fetch.py` — Step 1: download (and cache) Wikidata entities + Wikipedia summary/extract/wikitext for every city.
* `71b_secondary.py` — Step 1b: for cities whose own article gives no founding/first-mention date, fetch the article of the
* `72_landmarks.py` — Step 2: Wikidata items located around each city (landmarks + institutions candidates).
* `72b_people.py` — Step 2b: notable people born in each city (Wikidata P19 place of birth = city item), ranked by sitelinks.
* `74_build.py` — Step 4: build data/interim/cityinfo/city_info.parquet from the cached raw responses.
* `75_docs.py` — Step 5: columns.json, pipeline/sources/cityinfo.json and the coverage part of NOTES.md.
* `lexicon.py` — Lexicons used to recognise dishes and languages in Wikipedia article text.
* `make_curated.py` — Writes curated.json: hand-checked overrides for founding dates of ancient / famous cities, culinary
* `net.py` — Polite cached HTTP helpers for the cityinfo domain (Wikipedia + Wikidata).
* `textutil.py` — Wikitext -> plain text, infobox parsing and sentence helpers (cityinfo domain).

**`pipeline/72_nature/`**

* `00_prefetch_wiki.py` — Patiently pre-fetch (cache) the en.wikipedia pages this domain parses.
* `01_peaks.py` — Top peaks of the Himalaya-Karakoram-Hindu Kush-Pamir region + notable lower summits.
* `02_rivers.py` — Major rivers of South Asia (+ edge rivers) -> data/interim/nature/rivers.json
* `04_wildlife_sites.py` — Notable wildlife sites (tiger reserves, rhino/lion/snow-leopard strongholds, marine sites).
* `05_national_symbols.py` — national_symbols.json — natural national / state / provincial symbols (animal, bird, flower,
* `06_species.py` — species.json — flagship species with GBIF keys, IUCN status (Wikidata P141), descriptions,
* `10_gbif_fetch.py` — Fetch GBIF occurrences for the flagship species (bbox 52-104E, -7-42N, 1990+).
* `11_hex_wildlife.py` — hex_wildlife.parquet — GBIF occurrence counts of flagship species per hex.
* `12_gbif_richness.py` — Country-level biodiversity snapshot from GBIF facets (cheap: 3 classes x 7 countries).
* `20_columns.py` — Write data/interim/nature/columns.json (column dictionary for every nature output).
* `common.py` — Shared helpers for the nature domain (cached HTTP, Wikidata, Wikipedia, GBIF).
* `species_list.py` — Curated flagship species of South Asia (+ query spec for GBIF occurrences).
* `run.sh` — run script

**`pipeline/73_society/`**

* `01_district_language.py` — district_language.parquet: main language + family + script for every district of
* `02_architecture.py` — points_architecture.parquet: notable buildings with an architectural style.
* `03_gi.py` — points_gi.parquet: Geographical Indications ("famous things").
* `04_culture.py` — culture.json: cuisine, dance, music, festivals, crafts, ich, languages, scripts, sports,
* `culture_data.py` — Curated culture.json content (neutral 1-2 sentence summaries of the cited Wikipedia articles).
* `langmeta.py` — Language metadata: census/label -> ISO 639-3 (for Glottolog family) and script in the
* `soc.py` — Shared helpers for the 73_society domain (Wikidata SPARQL, Wikipedia wikitext, hexes).

**`pipeline/80_drift/`**

* `make_drift_hexes.py` — Build app/public/intro/drift.json: the data for the continental-drift intro film (app/src/ui/intro/drift.ts).
* `pipeline/00_grid.py` — Build the canonical hex grid (data/interim/grid/grid.parquet) + disputes table.
* `pipeline/rules.py` — Civ translation rules: real data -> Civilization vocabulary.
* `pipeline/advisors.py` — Nine advisors: data-driven insights + rankings computed from the integrated tables.
* `pipeline/90_build_app.py` — Integration: domain outputs -> Civ translation -> app/public/data/*.json

Each domain folder in `data/interim/` has a `NOTES.md` (method, spot checks, caveats) and a `columns.json` (every column's label, unit, year and sources).

## 7. From data to Civilization: the rules

All of these live in `pipeline/rules.py` and are also shown in-app.

* **Hazard** — Disaster risk = 100 × (1 − Π(1 − 0.85·cᵢ)) over four components that rise smoothly from 0 to 1: earthquakes (M5+ count within 50 km and the largest magnitude within 100 km), cyclones (tracks within 100 km since 1970 × peak wind), floods (large flood events 1985–2019) and tsunamis (highest run-up within 40 km). Only places exposed to several hazards approach 100.
* **Gold** — Gold = round(log₂(hex GDP-PPP ÷ $250 M)), min 0. +1 Gold per doubling of GDP. GDP: Kummu et al. downscaled GDP per capita × WorldPop 2025, rescaled to World Bank 2025 national GDP-PPP.
* **Food** — Food = round(log₂(crop value ÷ $2.5 M)) (MapSPAM 2010 value of production, international $ 2004-06), +1 for large herds (≥ 50,000 tropical livestock units, GLW4). Water: Coast 1, Ocean 1, Reef +1, Lake 2 (fisheries).
* **Prod** — Production = terrain (Hills +1, Woods/Rainforest +1) + round(log₂(1 + power capacity MW ÷ 150)) + mining (+1 any mine or quarry, +1 if ≥ 2 km² mined land) + round(log₂(1 + industrial land km² ÷ 2)).
* **Sci** — Science = round(log₂(1 + scholarly works ÷ 500)) summed over research institutions in the hex (OpenAlex works_count, all years).
* **Cul** — Culture = 3 per UNESCO World Heritage Site + round(log₂(1 + museums)) + round(log₂(1 + notable artists, writers, musicians & film people born here)) (Wikidata).
* **Faith** — Faith = min(4, round(log₂(1 + places of worship ÷ 8))) (OpenStreetMap) + fame of the hex's most renowned religious site: 1 + round(log₂(Wikipedia language editions ÷ 10)), from 15 editions up (max 4) + 2 if it is a Holy Wonder.
* **Appeal** — Appeal = natural appeal from terrain (forest, coast, mountains, lakes, reefs) + 2×protected-area share − 1 if ≥ 5 km² of mines or industry.
* **Terrain** — Terrain from ESA WorldCover land-cover shares, WorldClim climate and Copernicus elevation: desert where bare/sparse land dominates under low rainfall, tundra/snow in cold high mountains, grassland in humid cropland and grass, plains where drier. Relief from elevation range and ruggedness.
* **City Size** — Civ city size n from population p using Civilization VI's own population curve p ≈ 1000·n^2.8, i.e. n = (p/1000)^(1/2.8). p = GHSL 2025 urban-centre population (harmonized across countries) or the official census figure when no urban centre was matched.
* **Territory** — A city owns the hexes of its GHSL urban centre plus a ring radius of 1 (size < 12), 2 (size 12–24) or 3 (size ≥ 25) hexes, within its own country; contested hexes go to the city with the smaller distance ÷ radius.
* **Districts** — Civ districts are awarded when a city's real data clears a threshold (see each district's reason). A city may build 1 + ⌊(size − 1)/3⌋ districts (Civ VI rule), strongest first.
* **Citizens** — Citizens = the workforce of the census districts overlapping the city's territory (population-weighted), by industry (India: Census 2011 B-18 and PCA; elsewhere census/LFS sector shares), compared with the national share.
* **Great People** — Great People = notable people (Wikidata humans with ≥ 5 Wikipedia language editions) by birthplace, classed by occupation.
* **Wonders** — Wonders follow published lists or ranks: every UNESCO World Heritage Site; peaks ≥ 8,000 m; top research institutions by OpenAlex output; holy sites by fame (Wikipedia editions) per tradition; largest stadiums, dams and power stations by capacity; space launch sites.
* **Resource** — One resource per hex. Strategic resources (coal, iron, bauxite, oil & gas) need a mapped mine, limestone/marble and salt a quarry or salt pan; luxury (tea, coffee, spices, cotton, sugar, jute, dates, rubber, coconut) and bonus resources (rice, wheat, cattle, goats & sheep, bananas, mangoes) need production, harvested area or herd size in the region's top 12% of hexes for that crop (MapSPAM, CROPGRIDS, GLW4). Mines win first; otherwise the crop for which the hex ranks highest in the region wins (small bonus for luxuries, small malus for livestock).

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
    hits for the intro films (cut from his "Ambush", "Naraina", "Western Streets" and "Redletter"); three
    soft recorded drum strokes for the map itself ("Western Streets"); and optional tour narration through the Web Speech API (off by default). Nothing plays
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
* Census years differ: India's latest census is 2011 (its 2021 census was postponed), Pakistan 2023, Bangladesh 2022, Nepal 2021, Sri Lanka 2024, Bhutan 2017, Maldives 2022.
* Crops come from MapSPAM 2010 (the 2020 release requires registration), livestock from GLW4 (2015), population and GDP for 2025.
* Bhutan districts have population only. City workforce ("citizens") is available for India and Bangladesh only.
* OpenStreetMap/Overture point coverage is India-heavy, so counts of museums and colleges are less comparable across borders.
* GBIF wildlife occurrences reflect where people record sightings, not true ranges.
* Pre-modern borders in the Eras view are approximate (Seshat Cliopatria); boundaries of pre-modern states were often fluid.
* Floods cover 1985–2019 (Dartmouth Flood Observatory). There is no landslide or heatwave layer.
* China-administered disputed areas carry terrain only. Neighbouring countries are not drawn (unexplored fog).
* The continental-drift intro simplifies plate motion: Africa and Eurasia are fixed, India, Antarctica and Australia move as rigid blocks, and India docks into its present outline (no Greater India, no crustal shortening). It is an illustration, not a reconstruction.
* City founding dates: 507 of the 577 cities on the map have one in the city encyclopedia; ancient dates are approximate and carry a confidence label (archaeological, first mention, documented founding, municipal status, estimated).
