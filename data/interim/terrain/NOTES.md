# Terrain & climate domain — NOTES

Owner: terrain agent. Scripts: `pipeline/10_terrain/` (run `pipeline/10_terrain/run_all.sh`, ~5 min,
peak RAM ~0.6 GB). Everything is rebuilt from an empty `data/raw`: the scripts download what they need
with `H.fetch`, or stream it from COGs. Natural Earth files come from `data/raw/naturalearth/`, which the grid step fills.

## Outputs
| file | content |
|---|---|
| `hex_terrain.parquet` | 17,994 rows (every grid hex, land and water), 57 columns. Dictionary in `columns.json` |
| `lines_rivers.geojson` | 101 dissolved river features (EPSG:4326), 45 named. Includes every reach with mean discharge ≥150 m³/s plus all named main stems. Simplified to ~0.008° (~0.9 km) |
| `columns.json` | column dictionary for both files |
| `civ_thresholds.json` | the classification thresholds (`THRESH` in `09_classify.py`) |
| `parts/*.parquet` | intermediate per-source tables (dem, landcover, climate, geo, rivers) and logs |

Script order: `02_dem` → `03_landcover` → `04_climate` → `05_geo` → `06_rivers` → `09_classify` → `10_metadata` → `99_spotcheck`.

## Method
* **Elevation**: Copernicus DEM GLO-90. I read 619 1°×1° COG tiles at full 90 m through `/vsicurl/` (4 threads, about 2 min). Slope is computed at 90 m. Pixels are grouped into 4×4 blocks (~360 m) and each block centre is mapped to its hex.
  * `elev_max_m` and `elev_min_m` are true 90 m pixel extremes.
  * `elev_std_m` is the standard deviation of the block means (ruggedness).
  * Open-sea hexes have no tiles, so their elevation is NaN. Coastal water hexes read 0 m (the DEM has no bathymetry).
  * This is a DSM: it measures the top of canopy and buildings.
* **Land cover**: ESA WorldCover 2021 v200, internal overview level 4 (1/32, ~320 m pixels; about 4,000 samples per hex).
  * Shares count all valid pixels. Ocean is class 80, so `lc_water` includes sea in coastal hexes.
  * The classifier works on land-only shares (`lc_x / (1 − lc_water)`).
  * The overview is a sampled decimation, so classes rarer than ~1% (wetland) are noisy.
* **Climate**: WorldClim 2.1 normals for 1970–2000 at 2.5′ (~4.6 km).
  * Each pixel is sampled at 2×2 points and the values are averaged per hex.
  * `monsoon_share` = Jun–Sep rain ÷ annual rain, from the monthly precipitation normals.
  * 1,879 hexes have no pixel (open sea and tiny atolls). They take the nearest hex's values and are flagged `climate_filled=True`.
* **Rivers**: HydroRIVERS v1.0 Asia, keeping reaches with mean discharge ≥1 m³/s (200k reaches), sampled every ~1 km.
  * Per hex: max discharge, max Strahler order, min `ORD_CLAS`.
  * `has_major_river` means discharge ≥150 m³/s (2,341 hexes).
  * **Names**: HydroRIVERS has none, so I attach them by seed tracing (`SPECS` in `06_rivers.py`, 35 rivers). Each seed point snaps to the highest-discharge reach within 12 km. From the first seed the trace walks upstream to the source, always taking the branch with the largest upstream area. It then walks downstream until it reaches a reach owned by a larger, earlier river.
  * Country-specific names use the grid `admin`: Ganges→**Padma** in BGD, Brahmaputra→**Yarlung Tsangpo** in CHN and **Jamuna** in BGD, Ghaghara→**Karnali** in NPL/CHN, Gandaki→**Gandak** in IND, Kosi→**Arun** in CHN, Barak→**Surma** in BGD, Puna Tsang Chhu→**Sankosh** in IND.
  * The **Meghna** owns the estuary below its confluence with the Padma.
  * Cross-check against Natural Earth's named centerlines (share of each NE line within ~5 km of the reaches I gave the same name):
    * ≥0.9: Indus, Chenab, Jhelum, Ravi, Sutlej, Beas, Yamuna, Chambal, Ghaghara, Narmada, Tapi, Godavari, Krishna, Bhima, Tungabhadra, Mahanadi, Son, Wainganga, Teesta, Mahaweli.
    * 0.5–0.8: Brahmaputra, Yarlung, Ganges (NE follows the Hooghly), Cauvery, Gandak, Mahi, Manas.
    * 0.47: Sapt Kosi. At the headwater forks the trace picks the largest-area branch, which is not always the one NE names.
  * All the required names are present: Indus, Ganga/Ganges, Brahmaputra/Jamuna, Padma, Meghna, Yamuna, Godavari, Krishna, Narmada, Tapti, Mahanadi, Kaveri, Jhelum, Chenab, Ravi, Sutlej, Beas, Ghaghara/Karnali, Gandaki, Kosi, Teesta, Mahaweli. Also named: Kabul, Chambal, Son, Gomti, Damodar, Tungabhadra, Bhima, Wainganga, Penner, Sabarmati, Mahi, Barak/Surma, Manas, Puna Tsang Chhu/Sankosh.
* **Coast, reefs and regions** (Natural Earth 10m):
  * `dist_coast_km`: distance from the hex centre to the land plus minor-islands outlines, densified to 500 m.
  * `has_reef`: the hex intersects an NE reef line. That gives 140 hexes, all in the Maldives and Lakshadweep atolls; NE maps no reefs in the Gulf of Mannar, the Andamans or Kutch.
  * `region_name`: the most specific NE geography-region polygon (highest scalerank, then smallest area) that covers the centre or ≥25% of the hex.
  * `region_broad`: the least specific such polygon.
  * `marine_name`: the most specific marine polygon containing the centre.
  * Continent and peninsula polygons (Asia, India, …) are excluded. So is NE's "Vale of Kashmir", which is misplaced over Zanskar and Kishtwar.

## Civ classification (proposal; thresholds in `civ_thresholds.json`)
Definitions used below:
* DM = De Martonne aridity index = P/(T+10).
* f_x = land-only share of WorldCover class x.
* crop_nb = cropland share of non-built, non-water land.

**civ_terrain**, first match wins:
1. **snow**: T_mean ≤ −6 °C, or f_snow ≥ 0.30.
2. **tundra**: T_mean < 3 °C. Covers high alpine meadows and the cold deserts of Ladakh and Tibet.
3. **desert**:
   * P < 300 mm and crop_nb < 0.6 and f_tree < 0.25, or
   * f_bare ≥ 0.6 and P < 500 mm.
   * Irrigated arid cropland (Sindh, south Punjab) is therefore **plains**.
4. **grassland**:
   * DM ≥ 30 (humid), or
   * flat irrigated alluvium: DM ≥ 14, crop_nb ≥ 0.6, elev_std < 10 m and elev < 350 m. This rule makes the Punjab, Haryana and western UP doabs green.
5. **plains**: everything else (semi-arid Deccan, Kathiawar, east Rajasthan, south Punjab).

Afterwards, hexes with ≥30% built-up land take the majority terrain of their non-urban land neighbours. Without this, Delhi, Karachi and other city hexes would lose their cropland signal.

Water hexes: **lake** where the grid has `is_lake`; **coast** where the hex touches a land hex; otherwise **ocean**. The grid only keeps 3 rings of water.

**civ_relief**:
* **mountains**: elev_std ≥ 300 m, or elev_std ≥ 200 m with elev_max ≥ 3000 m.
* **hills**: elev_std ≥ 55 m, or max − min ≥ 500 m.
* **flat**: everything else.

**civ_feature**, land only, first match wins:
1. **glacier**: f_snow ≥ 0.40.
2. **mangrove**: lc_mangrove ≥ 0.12.
3. **marsh**: lc_wetland ≥ 0.08.
4. **floodplains**: max discharge ≥ 1000 m³/s, elev_std < 15 m and elev_mean < 300 m.
5. **jungle**: f_tree ≥ 0.4, T ≥ 18 °C, P ≥ 1800 mm and coldest-month minimum ≥ 5 °C.
6. **forest**: f_tree ≥ 0.4.
7. **oasis**: a desert hex that meets all of these:
   * crop + tree + water + wetland ≥ 0.2,
   * not a floodplain,
   * discharge < 150 m³/s,
   * in an isolated cluster of at most 3 such hexes.

Water hexes get **reef** where `has_reef`.

**appeal_natural** (land only), clipped to −2..+4:
* +1 for a mountain in or next to the hex
* +1 for coastal land (or water >15%)
* +1 for forest, jungle, mangrove or glacier
* +1 for a lake or reef next to the hex
* −1 for marsh or floodplains
* −1 for built-up >25%

### Class counts (all 17,994 grid hexes)
| | count |
|---|---|
| **Terrain, land** | grassland 6,764 · plains 4,509 · desert 2,479 · tundra 1,472 · snow 596 · lake 2 |
| **Terrain, water** | ocean 1,420 · coast 752 |
| **Relief, land** | flat 8,471 · hills 4,016 · mountains 3,335 |
| **Feature** | none 13,140 · forest 2,608 · jungle 1,369 · floodplains 432 · glacier 215 · oasis 66 · reef 64 · mangrove 56 · marsh 44 |

In-scope land (13,137 hexes):
* Terrain: grassland 6,230, plains 4,416, desert 1,720, tundra 429, snow 341, lake 1.
* Relief: hills 3,185, mountains 1,798; the rest is flat.

Visual check (`terrain_check*.png`, written locally and not committed):
* Green: the Indo-Gangetic plain from Punjab to Bengal, Bangladesh, the Konkan, Kerala and the wet zone of Sri Lanka.
* Plains: the Deccan, Kathiawar, east Rajasthan and Pakistani Punjab.
* Desert: the Thar, Cholistan, Balochistan, Makran, Sindh outside the Indus strip, plus Iran and Afghanistan.
* Snow and glaciers: the Karakoram and the Himalayan crest. Tundra covers Ladakh and Tibet.
* Jungle: the Western Ghats, NE India, the Chittagong Hill Tracts, the Andamans and the Sri Lanka wet zone. Forest covers Central India, the Eastern Ghats and the Himalayan mid-hills.
* Floodplains follow the Indus (with Sindh as desert floodplains), the Ganges, Ghaghara, Gandak, Kosi and Brahmaputra.
* Other features: mangrove in the Sundarbans (plus Mumbai creek and the Indus delta), marsh in the Rann of Kutch and the Sylhet haors.

## Spot checks (real values from `99_spotcheck.py`)
| place | hex | values |
|---|---|---|
| Mt Everest | 7_53 | elev_max 8,726 m (90 m DSM; true 8,849), T_mean −8.8 °C → snow / mountains / glacier |
| K2 | −68_103 | elev_max 8,565 m (true 8,611), T_mean −12.1 °C → snow / mountains / glacier |
| Kangchenjunga | 14_51 | elev_max 8,543 m |
| Nanga Parbat | −74_99 | elev_max 8,061 m (true 8,126), elev_std 1,061 m |
| Jaisalmer (Thar) | −68_47 | P 186 mm, Tmax_warm 42.4 °C → desert. Thar Desert region: median P 214 mm, 75% of hexes < 294 mm, max 451; 429 desert / 367 plains (the wetter east) |
| Jacobabad | −84_56 | Tmax_warm 45.0 °C. The grid maximum is 46.0 °C, in Sindh/Balochistan |
| Mawsynram / Cherrapunji | 39_37 | P 6,770 mm. The grid maximum, 7,283 mm, is also in the Khasi Hills. WorldClim smooths the gauge's ~11,800 mm |
| Delhi | −41_56 | Tmax_warm 40.2 °C, P 752 mm, monsoon share 0.85 → grassland (from its neighbours), river Yamuna |
| Ludhiana / Lahore | | P 701 / 515 mm → grassland (alluvial rule) |
| Patna | 7_37 | Ganges, discharge 10,040 m³/s → grassland + floodplains |
| Hyderabad (Sindh) | −76_37 | P 162 mm, Indus 5,394 m³/s → desert + floodplains |
| Leh | −57_92 | elev_mean 4,466 m (hex average), P 111 mm, T −1.4 °C → tundra / mountains |
| Colombo | 42_−85 | P 2,729 mm, T 27.5 °C, monsoon share 0.29 (two-monsoon climate) → grassland + jungle |
| Malé | 14_−101 | elev_mean 0.07 m, P 1,941 mm, T 28.8 °C → grassland (forced-island hex). Its neighbouring water hexes are reef |
| Sundarbans | 39_14 | lc_mangrove high → mangrove |
| Agumbe (Western Ghats) | −5_−42 | P 6,076 mm → hills + jungle |
| Bengaluru / Hyderabad (India) / Pune | | P 812 / 754 / 732 mm → plains (Deccan) |

## Caveats, gaps and notes for the integrator
* **Maldives and Lakshadweep land hexes** are "forced islands": they are more than 95% sea.
  * Their `lc_*` shares are dominated by water, so I set their terrain from climate (grassland) and gave them no feature.
  * Reefs sit in the surrounding water hexes (`civ_feature='reef'`).
  * `has_reef` is also True on 76 of these land hexes, if the integrator wants reef-adjacent bonuses.
* **Lakes**: the grid flags only 2 lake hexes (`is_lake`): Hirakud reservoir and Manasarovar. In `grid.parquet` both have `is_land=True` and `is_water=False`. `09_classify.py` sets their `civ_terrain` to **lake** and their feature to none. Other lakes and reservoirs show up only in `lc_water`.
* **Coast vs ocean** is based on hex adjacency, not bathymetry; no GEBCO was used. Maldives water hexes count as coast or ocean by adjacency only.
* `river_name` is set on 1,844 hexes. Unnamed major reaches, including Myanmar and Tibet context rivers, appear in the lines with `name=null`.
  * Named HydroRIVERS lengths are plausible (Yamuna 1,534 km, Godavari 1,515 km, Indus 3,121 + 209 km Tibetan headwater).
  * HydroRIVERS is a tree, so distributaries (Hooghly, Gorai) are missing.
  * The Ganges–Padma–Meghna routing follows HydroSHEDS.
* NE region polygons are coarse. "Plateau of Tibet" reaches into Kashmir (Srinagar gets it), and "Hindu Kush" covers Nanga Parbat. Use `region_name` as flavour text only.
* WorldClim's spatial support (~4.6 km, averaged per hex) underestimates point extremes.
* No hosts were blocked. Every source came from allow-listed hosts: AWS S3, geodata.ucdavis.edu and data.hydrosheds.org.
* Skipped: bathymetry, soil, and reefs outside the NE coverage (Gulf of Mannar, Andaman). Natural wonders are left to the lead or another agent.
