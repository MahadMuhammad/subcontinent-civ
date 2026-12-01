# Infrastructure domain (40_infra) — notes

Owner: infrastructure data agent. Build date 2026-11-26. All outputs in `data/interim/infra/`.

## Run order (all idempotent, cached downloads in `data/raw/`)
```
cd pipeline/40_infra
python3 01_overture_places.py      # Overture places in bbox -> data/raw/overture/places_sa.parquet (~2 min, 290 MB)
python3 02_overture_segments.py    # transportation segments: rail + motorway/trunk/primary + all-road cell sums (~15 min)
python3 03_overture_base.py        # base infrastructure + land_use subsets (~3 min)
python3 10_airports.py  11_ports.py  12_power.py  13_mines.py
python3 14_lines.py                # lines_*.geojson + parts/hex_lines.parquet (~5 min, ~2.5 GB peak)
python3 15_landuse.py              # military/industrial/quarry areas, points_military, points_dams
python3 16_places.py               # POI counts, universities/stadiums/museums/worship/rail stations points
python3 17_protected.py            # WDPA + OSM protected areas (India WDPA gdb read peaks ~3.3 GB)
python3 30_hex.py && python3 31_columns.py
python3 90_check_map.py <png>      # quick-look map
```
Helpers: `ovt.py` (Overture S3 row-group pruning by the `bbox` struct statistics, anonymous S3, bbox 60,-1,98,37.5),
`common.py` (hex attach/snap, nearest join, 500 m hex rasteriser), `religion.py` (worship classifier), `wd.py` (Wikidata SPARQL cache).
Overture is streamed row group by row group (only row groups whose bbox stats intersect the region; 4 threads), never whole themes.

## Outputs
| file | rows | notes |
|---|---|---|
| hex_infra.parquet | 13,137 (in-scope hexes) | ~105 columns, see columns.json; 0 = none found, NaN only for `port_harbor_size_max`/`mine_commodity_main` |
| points_airports | 561 | OurAirports large 66 / medium 146 / small 322 / seaplane 27; pax for 102 airports; 114 military |
| points_ports | 70 | 54 WPI + 16 OSM port areas (Hambantota, Payra, Krishnapatnam, Gangavaram, Dhamra, Vizhinjam…) ; cargo traffic for 18 |
| points_power | 2,122 | 1,771 GPPD + 351 OSM plants (>=5 MW tagged, >5 km from a same-fuel GPPD plant) |
| points_mines | 3,414 | 280 USGS minfac, 435 MRDS producers/plants, 2,699 OSM quarries/mines/salt pans |
| points_military | 2,932 | OSM military land use (named or >=0.1 km²), OSM military aerodromes, Overture places `military_site` |
| points_protected_areas | 1,618 | WDPA (non-India), India Ramsar/WHS/MAB from WDPA, OSM named PAs >=1 km² |
| points_universities / stadiums / museums | 4,053 / 3,346 / 2,003 | OSM + Overture, de-duplicated by name within 1–2 km |
| points_worship | 9,276 | Wikidata notable places of worship with `religion` and `sitelinks` (fame proxy) |
| points_rail_stations | 11,125 | OSM railway=station/halt |
| points_dams | 2,356 | OSM dams (named or >=1 km long) |
| lines_rail.geojson | 24,897 features, 6.3 MB | active + under-construction mainline (metro/tram excluded), merged by name, simplified 250 m |
| lines_roads.geojson | 25,686 features, 7.4 MB | motorway/trunk/primary, links removed, merged by class+ref, simplified 400 m |
| lines_powerlines.geojson | 6,633 features, 2.7 MB | OSM power lines >=220 kV |

`parts/` holds intermediate per-hex tables and `country_counts.csv` (per-country POI totals).

## Method details / caveats
* **Lengths per hex**: lines are segmentised to <=1 km pieces in Albers; each piece's length goes to the hex of its midpoint.
  `road_km_all` uses every Overture road segment aggregated to 0.01° cells by segment-bbox centre (segments are short, <1 km typically).
* **rail_km is track-km, not route-km**: double/quadruple tracks and yards mapped as separate OSM ways each count.
  Totals in scope: 152,965 km active (India 137,953), vs. official route-km ~68,600 (India) — expect ~2x. Use for relative density.
  Overture puts Indian broad gauge in class `standard_gauge` (= OSM railway=rail).
* **Airports**: pax = India FY2025-26 (AAI via Wikipedia "List of the busiest airports in India", top 50), Pakistan FY2024/25
  (Wikipedia), others latest annual Wikidata P3872 (Dhaka 2018, Kathmandu 2019, Colombo 2025…). Paro, Malé have no pax.
  Military flag: name pattern (Air Force Station, PAF Base, INS, Army…) or within 3 km of an OSM military aerodrome; large
  scheduled civil hubs next to an air base (Delhi IGI/Palam AFS, Colombo/Katunayake) are `military=False, military_nearby=True`.
* **Ports**: msi.nga.mil (WPI) returned HTTP 503 (maintenance page) — used the 2017 WPI shapefile mirrored on HDX.
  **Cargo = annual TRAFFIC handled (QA C6 fix, 2026-11-26).** The earlier figures came from the "Cargo handled in MTPA
  (FY2022-23)" column of Wikipedia's *List of ports in India*, which actually holds port CAPACITY (Paradip 289.75, Kandla 269.1,
  Mundra 136). Now `cargo_mt` is the "Annual cargo tonnage" from each port's own Wikipedia article (figures cite port-authority
  traffic reports), with the fiscal year in `cargo_period` (always set when `cargo_mt` is set) and the raw infobox text in
  `cargo_note`. Figures for periods ending before 2019 are dropped (New Mangalore 2014-15, Mormugao 2011-12, Kakinada 2016-17
  -> NaN). Documented fixes (`CARGO_FIX` in 11_ports.py): Deendayal's tonnage sits under the wrong infobox label; JNPA = bulk
  7.07 + container 78.05; Calcutta = Kolkata Port (SMP) total 70.87 minus Haldia 51.86 (both FY2025-26) = Kolkata Dock System
  19.02; VOC Tuticorin infobox year is garbled "(2024–23)", labelled "c. FY2022-23"; Karachi 65.25 has no year -> "year not
  stated"; Mumbai "552 TEU" and Krishnapatnam "8.5 M TEU" dropped as implausible.
  Before -> after (Mt): Paradip 289.75 -> 150.41 (FY2024-25); Kandla 269.1 -> 132.3 (FY2023-24); Mundra 136 -> **155.0**
  (FY2022-23, busiest); JNPT 141.37 -> 85.12 (FY2023-24); Vizag 143.68 -> 81.09; Chennai 136 -> 51.6 (FY2023-24); Mumbai 84 -> 68.63
  (FY2024-25); Kamarajar 91 -> 45.28; Kochi 79.9 -> 37.75; Haldia 92.77 -> 51.86 (FY2025-26); Calcutta 50.7 -> 19.02;
  Tuticorin 111.46 -> 34.12; New Mangalore 114.96 -> NaN; Mormugao 63.4 -> NaN; new: Gangavaram 64 (FY2021-22), Krishnapatnam 64
  (FY2020-21). Unchanged: Chittagong 100 (FY2019-20), Colombo 72.9 (2019, uncited on Wikipedia), Karachi 65.25 (year not
  stated), Port Qasim 58 (FY2020-21). Years differ between ports, so rankings are approximate (e.g. Mundra handled ~200 Mt in
  FY2024-25 but its article still shows FY2022-23). Official sites (ipa.nic.in, shipmin.gov.in, pib.gov.in, kpt.gov.pk, slpa.lk,
  cpa.gov.bd) are not reachable from this machine.
  Coastal points are snapped to the nearest in-scope hex within 25 km.
* **Power**: GPPD v1.3 is ~2019-2021. It was augmented with OSM `power=plant` features with `plant:output:electricity` >=5 MW
  that are >5 km from a GPPD plant of the same fuel (adds e.g. Yadadri 4,000 MW (2025), Godda 1,600, Rampal 1,320, Payra 1,244,
  Khurja, Ghatampur, Thar Block-I). Known GPPD fix: duplicate Kudankulam row with a wrong inland longitude removed. OSM "nuclear"
  plants (Khushab fuel-cycle sites) excluded. Wind is under-counted (wind farms in OSM are mostly turbine points, not plants).
  In-scope capacity 441 GW (coal 244, hydro 80, gas 49, solar 33, oil 19, nuclear 8.2, wind 4.3).
  No newer open plant-level dataset reachable (Global Energy Monitor trackers not on allow-list).
* **Mines**: USGS minfac (2007-10, Asia-Pacific) and MRDS (legacy, 2011) are old and point-precision varies; OSM quarries add
  current open-cast footprints (Gevra/Kusmunda/Neyveli/Thar/Jharia areas). `mine_area_km2` = union of OSM landuse=quarry;
  3,879 OSM quarries are brick-clay pits (`clay_brick`). No oil/gas field polygons (only USGS oil/gas facilities, 57 points).
* **Military**: public OSM land use only (military_area_km2 in scope 3,885 km²; cantonments in OSM are patchy).
* **Industrial**: OSM landuse=industrial + man_made=works (7,039 km² in scope); OSM completeness varies by state.
* **Protected areas**: WDPA/WD-OECM Nov 2026 per-country downloads (File GDB; the PAK shapefile DBF is malformed, gdb used).
  **India's national PA network is not in the public WDPA** (India's record holds 181k Reserve/Protected Forest compartments,
  7.6k small "Protected" parcels, WB forest-compartment "National Park" fragments, Ramsar/WHS/MAB). Hence for India,
  protected areas = OSM (national parks, sanctuaries, tiger reserves; ESZ/corridors/proposed/biosphere excluded) ∪ WDPA
  Ramsar/WHS/NP/WS polygons. Reserve/Protected Forests are a separate column (`reserve_forest_km2`, 520k km² in India).
  protected_km2 in scope: IND 198,804; PAK 102,294; NPL 32,741 (≈23 %); BTN 19,731 (≈51 %); LKA 11,412; BGD 7,761; MDV 264.
  Areas are rasterised at 500 m (union, so overlaps are not double counted). MAB biosphere reserves are points only.
* **Places (Overture places theme, Meta/Microsoft/Foursquare-derived)**: counts use confidence >= 0.5, not permanently closed,
  de-duplicated on (hex, category, normalised name). `n_univ` = college_university places whose name matches
  university/IIT/IIM/NIT/AIIMS/IISER…; `n_college` = the rest (includes coaching institutes). Second-source OSM counts
  (`n_worship_osm*`, `n_univ_osm`, `n_college_osm`) come from HOT OSM exports.
* **Religion of worship places**: Overture's category (hindu/muslim/christian/sikh/buddhist/jewish_place_of_worship) else name
  keywords (mandir/temple/kovil → Hindu, masjid/mosque/dargah → Muslim, church/cathedral → Christian, gurudwara → Sikh,
  vihara/gompa/stupa/lhakhang → Buddhist, jain/derasar/basadi → Jain, synagogue, agiary, Baháʼí). "Temple" without a category in
  Sri Lanka/Bhutan → Buddhist. Jain has no Overture category (name-only, 2,055 found). OSM HOT exports have no religion
  tag, so `n_worship_osm_<religion>` is name-based (37,681 unnamed/unclassified → `unknown`).
  Notable worship points: Wikidata items (P31 ⊂ Q1370598) per country with P140 religion / type / name rule; overpass-api.de was
  unreachable (connection reset) so OSM religion tags could not be queried.

### Coverage is very uneven (per-country totals, Overture conf>=0.5 vs OSM)
| | BGD | BTN | IND | LKA | MDV | NPL | PAK |
|---|---|---|---|---|---|---|---|
| worship (Overture) | 3,600 | 133 | 137,931 | 3,503 | 49 | 1,832 | 2,820 |
| worship (OSM) | 13,979 | 752 | 64,529 | 8,993 | 244 | 9,424 | 9,590 |
| hospitals (Overture) | 4,440 | 26 | 72,741 | 957 | 95 | 1,473 | 4,943 |
| universities (Overture name-matched) | 900 | 4 | 5,776 | 229 | 3 | 104 | 897 |
| schools (Overture) | 13,066 | 218 | 154,805 | 3,662 | 104 | 5,072 | 11,987 |
| banks (Overture) | 1,911 | 14 | 80,279 | 632 | 23 | 371 | 1,177 |
| hotels (Overture) | 3,555 | 437 | 152,156 | 10,687 | 751 | 6,423 | 5,243 |

Overture places are ~85 % India; Pakistan/Bangladesh are 5–10x under-represented per capita relative to India
(e.g. Pakistan has >200k mosques; Overture finds 1,926, OSM 4,231 named). For faith yields outside India prefer
`n_worship_osm*` or census religion shares; for cross-country comparisons normalise within country.

## Spot checks (real values from the outputs)
* Airports: Delhi IGI (DEL) large, 78.70 M pax FY2025-26; Mumbai CSMIA (BOM) large, 55.29 M; then BLR 44.5 M, HYD 30.5 M,
  MAA 23.0 M, CCU 21.1 M; Colombo CMB 10.1 M (2025); Dhaka DAC 8.9 M (2018); Kathmandu KTM 7.3 M (2019); Karachi KHI 6.7 M (FY24/25). ✔
* Ports present: Mundra (136 Mt), JNPT (141 Mt), Karachi (65 Mt), Port Qasim, Chittagong (100 Mt), Colombo (72.9 Mt), Gwadar, Hambantota/Payra (OSM). ✔
* Largest plants: Vindhyachal 4,760 MW, Mundra TPP 4,620 + Mundra UMPP 4,000, Yadadri 4,000 (OSM), Sasan 3,960, Tarbela 3,478 (hydro). ✔
  Hydro: Tarbela 3,478, Bhakra 1,379, Tehri 1,000 MW. Nuclear: Kudankulam 2,000, Tarapur 1,400, Chashma (Chasnupp) 1,330 MW. ✔
* Coal: Korba hex 6_15 → main commodity coal, 15.7 km² open-cast (Gevra/Kusmunda); Jharia hex 19_25 → coal, 22.8 km² quarry area. ✔
  Bailadila iron ore (USGS minfac + MRDS No. 5/11-C/14 mines) hex 11_-9 → iron. ✔ Also Khetri copper, Zawar & Rampura-Agucha zinc-lead, Hutti & Kolar gold, Panchpatmali bauxite, Khewra salt, Saindak copper, Barapukuria coal.
* Railways: Howrah–Delhi, Mumbai–Delhi, Konkan, Dedicated Freight Corridors and Pakistan's Karachi–Peshawar mainline visible in lines_rail (see check PNG). ✔
* Worship: Harmandir Sahib (Golden Temple, sikh, 87 sitelinks, hex -62_76 — that hex has 86 Sikh places of worship in Overture)
  and Badshahi Mosque (muslim, 68 sitelinks, hex -65_76) present. ✔
* Protected: Kanha hex protected_frac 0.65; Mumbai hex 0.23 (Sanjay Gandhi NP); Corbett, Manas Tiger Reserves (OSM), Chitwan, Khunjerab, Yala, Royal Manas, Sundarbans (WDPA) present. ✔
* Check map: `infra_check.png`, written locally and not committed (rails, roads, airports by pax, ports by cargo, power by fuel/MW).

## Blocked / unavailable
* download.geofabrik.de — not used (known reset); OSM accessed via Overture + HOT HDX exports instead.
* msi.nga.mil — HTTP 503 apology page (WPI); HDX mirror (2017 edition) used.
* overpass-api.de — connection reset by proxy; no OSM religion tags / targeted queries.
* query.wikidata.org — intermittent 429/504; queries are per-country and cached (`data/raw/wikidata/infra/`).
* Global Energy Monitor (coal/gas/solar trackers) — not on allow-list; GPPD+OSM used.

## Skipped / gaps
* Reservoir polygons (Overture base/water) not extracted (29 GB theme); dams are counted from OSM infrastructure.
* Freight volumes, railway traffic, road traffic: no open source found.
* Oil/gas fields, pipelines as lines (OSM pipelines exist in base extract but not exported).
* Airport cargo tonnage; port data for Maldives/Bangladesh minor ports.
