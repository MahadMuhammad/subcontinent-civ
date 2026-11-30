# 20_people — gridded population, economy & agriculture

Harmonised global / gridded datasets aggregated to the 20 km hex grid, so every country is
measured with the same yardstick (district census tables are handled by the census agents).

## Files
| file | content |
|---|---|
| `hex_people.parquet` | 17,994 rows (all grid hexes that have any value; all 13,137 in-scope hexes present), 146 columns |
| `columns.json` | column dictionary for `hex_people.parquet` and `gdl_regions.parquet` |
| `gdl_regions.parquet` | 202 Global Data Lab regions (national `xxxt` rows + states/provinces/divisions) of the 7 countries + 5 neighbours: SHDI & components, latest year (2022), SHDI 2010 |
| `parts/*.parquet` | per-script outputs (merged by `09_merge.py`) + `*.columns.json` |
| `cache/wp_pixels.parquet` | de-duplicated WorldPop 1 km pixels (lon, lat, pop, iso3, grid row) reused by GDP/RWI |
| `cache/gdp_national_check.csv`, `cache/spot_checks.txt`, `cache/spam2010_recovered_prices_intl_usd_per_t.csv`, `cache/gdl_shdi_long.csv` | checks / intermediates |

Run order (each idempotent, downloads cached in `data/raw/<source>/` via `H.fetch`):
```
python3 pipeline/20_people/01_population.py   # WorldPop + GHSL SMOD/BUILT + GHS-POP E2025 30" (484 MB zip, India re-allocation)  (~2 min)
python3 pipeline/20_people/02_gdp.py          # Kummu GDPpc x WorldPop, rescaled to WB
python3 pipeline/20_people/03_nightlights.py  # VIIRS-like NTL 2024 (streams 12 GB tif out of a 98 MB zip, ~15 min)
python3 pipeline/20_people/04_rwi.py          # Meta RWI
python3 pipeline/20_people/05_crops.py        # MapSPAM 2010 + CROPGRIDS
python3 pipeline/20_people/06_livestock.py    # GLW4
python3 pipeline/20_people/07_gdl.py          # GDL SHDI
python3 pipeline/20_people/09_merge.py        # merge, columns.json, spot checks, PNGs (scratchpad)
```

## Column groups (see columns.json for every column)
* **Population** (WorldPop Global2 R2025A, 2025, 1 km constrained UN-adjusted; India pixel pattern from GHS-POP E2025,
  see below): `pop_2025` (everyone in the hex, any country), `pop_admin_2025` (own-country people only; use for national
  figures), `pop_worldpop_raw_2025` (unmodified WorldPop), `pop_density_km2`, `pop_density_land_km2`,
  `pop_other_country_share` (border hexes: share from a neighbour's raster).
* **Urbanisation** (GHSL SMOD E2025, pop-weighted at WorldPop pixels): `pop_share_urban_centre`, `pop_share_urban_cluster`,
  `pop_share_rural`, `urban_class` (urban_centre / urban_cluster / rural), `urban_pop_2025`, `area_share_urban_centre`,
  `area_share_urban`; GHSL BUILT-S 2025: `built_km2`, `built_share`.
* **GDP** (Gold): `gdp_ppp_2025` (current intl $), `gdp_usd_2025` (nominal current US$), own-country versions
  `gdp_ppp_admin_2025`, `gdp_usd_admin_2025`, `gdp_pc_ppp_admin_2025`, `gdp_pc_ppp_2025`, `gdp_pc_usd_2025`,
  `gdppc_kummu_2024` (raw, 2021 intl $).
* **Night lights**: `ntl_sum`, `ntl_mean` (NPP-VIIRS-like V2, 2024).
* **Wealth**: `rwi_mean` (pop-weighted), `rwi_tile_mean`, `rwi_n_tiles`, `rwi_pop_coverage`.
* **Crops** (Food), MapSPAM 2010: `prod_t_<crop>` for all 42 SPAM crops (wheat, rice, maize, barley, pearl_millet,
  small_millet, sorghum, other_cereals, potato, sweet_potato, yams, cassava, other_roots, beans, chickpea, cowpea, pigeonpea,
  lentil, other_pulses, soybean, groundnut, coconut, oil_palm, sunflower, rapeseed_mustard, sesame, other_oilcrops, sugarcane,
  sugarbeet, cotton, other_fibres_jute, arabica_coffee, robusta_coffee, cocoa, tea, tobacco, banana, plantain, tropical_fruit,
  temperate_fruit, vegetables, rest_of_crops) + groups `prod_t_millet`, `prod_t_coffee`, `prod_t_pulses`, `prod_t_cereals`;
  `harv_area_ha`, `harv_ha_{rice,wheat,cotton,sugarcane,tea}`, `crop_value_usd` (intl $ at 2004–06 prices),
  `crop_value_per_km2`, `dominant_crop`, `dominant_crop_share`, `second_crop`.
* **Luxury / spice crops** (CROPGRIDS ~2020 harvested area, ha): `cg_harv_ha_<crop>` for tea, coffee, jute, jute_like_fibre,
  black_pepper, cardamom_nutmeg, chillies, ginger, spices_other_turmeric, cumin_coriander_anise, cinnamon, clove, areca,
  cashew, rubber, mango, coconut, banana, date_palm, apple, citrus_other, orange, tobacco, sugarcane, cotton, rice, wheat,
  mustard, rapeseed, millet, sorghum, maize, chickpea, lentil, pigeonpea, potato, onion, groundnut, soybean, sesame, vanilla.
* **Livestock** (GLW4 2015, heads): `lv_cattle`, `lv_buffaloes`, `lv_goats`, `lv_sheep`, `lv_chickens`, `lv_ducks`,
  `lv_horses`, `lv_pigs`, `lv_tlu`.
* **Human development** (GDL SHDI 2022): `gdl_code`, `gdl_region`, `gdl_iso3`, `gdl_year`, `gdl_overlap`, `shdi`,
  `health_index`, `edu_index`, `income_index`, `life_exp`, `mean_school_years`, `expected_school_years`, `gnic_pc`
  (2017 PPP $), `shdi_rel_national`.

NaN = unknown; 0 = known zero (GDP is 0 for hexes with 0 people; crop/livestock 0 for in-scope hexes with no value).

## Methods & decisions

### QA fixes 2026-11-26 (I9 cross-border leakage, I10 Mumbai under-count)
* **I9 — own-country population/GDP.** `pop_2025` / `gdp_*_2025` stay "everyone living in the hex" (all country rasters).
  New `pop_admin_2025` / `gdp_ppp_admin_2025` / `gdp_usd_admin_2025` / `gdp_pc_ppp_admin_2025` count only pixels of the
  hex's own `admin` country raster; own-country pixels lying in a hex administered by another country, or in a water hex
  (21.2 M people in 45 k pixels, e.g. 4.9 M Bangladeshis in India-admin border hexes, 4.2 M Indians in coastal water hexes),
  are added to the nearest hex (centre distance) of their own country. Hence **sums of `pop_admin_2025` by admin equal the
  national raster totals exactly** (M): BGD 174.62, BTN 0.794, IND 1,457.44, LKA 23.16, MDV 0.529, NPL 29.63, PAK 253.20
  (by `pop_2025` they were BGD 173.00, **BTN 1.071**, IND 1,453.62, LKA 22.63, MDV 0.477, NPL 30.39, PAK 252.44).
  GDP PPP by admin (bn): BTN 19.61 -> 15.61 (= World Bank), NPL 184.3 -> 182.9, BGD 1,774 -> 1,784 (all = WB totals).
  Bhutan dzongkhags (whole-hex assignment, `pop_2025` -> `pop_admin_2025` vs PHCB 2017): Samtse 166 k -> 63 k (63 k),
  Samdrup Jongkhar 97 k -> 40 k (35 k). Kishanganj 2.78 M -> 2.33 M (1.69 M in 2011).
  The per-pixel reassignment is stored as `grow_admin` in `cache/wp_pixels.parquet` (02_gdp.py reuses it).
* **I10 — India re-allocated with GHS-POP.** Investigation: hex `-34_-6` (Mumbai City, land_frac 0.23) is not a
  land-mask problem — WorldPop simply caps Mumbai pixels at ~15 k/km² (max 15,310 per 30″ pixel) and spreads India's
  total elsewhere. Validated against Census 2011 district shares × the 2025 national total (pixel-exact district
  rasterisation, 640 districts): WorldPop R2025A India ratio median |log| = 0.161 (pop-weighted 0.211), only 64 % of
  districts within ±25 %; extremes Imphal West 0.09, Mumbai 0.23, Chennai 0.25, Mumbai Suburban 0.28, Kolkata 0.33 vs
  New Delhi 4.8, Gautam Buddha Nagar 3.7, Udupi 2.3. GHS-POP E2025 (R2023A, 30″) rescaled to the same national total:
  median |log| 0.055 (pop-weighted 0.075), 93 % within ±25 %. The other six countries' WorldPop rasters match their recent
  censuses (district median ratio 0.97–1.00), so they are unchanged. **Rule: for IND-raster pixels, value = GHS-POP E2025 at
  the pixel centre (nearest cell) × 1.0019, so India's total stays WorldPop's UN-adjusted 1,457.4 M.** GDP, RWI weights,
  urban shares etc. follow automatically (02/04 re-run).
  Spot checks (hex `pop_2025`, before -> after; census 2011 in brackets): Mumbai City `-34_-6` 0.71 M -> **2.90 M** (3.09 M);
  Mumbai Suburban district (whole-hex) 3.93 M -> 13.96 M (9.36 M); Mumbai within 2 rings 10.6 M -> **26.2 M** (MMR ≈ 26 M);
  Kolkata hex 5.81 M -> 10.93 M; Kolkata 2 rings 23.3 -> 26.9 M; Chennai hex 2.12 -> 5.11 M (district 4.65 M);
  Bengaluru hex 2.97 -> 6.30 M; Delhi 2 rings 37.7 -> 33.6 M. Unchanged (not India): Karachi hex 7.79 M, Colombo 1.62 M,
  Malé 0.23 M, Dhaka 5.32 M. Caveat: GHS-POP is built from 2011 census sub-districts + built-up volume, so some dense
  semi-urban Kerala hexes run high (Kozhikode district, whole-hex: 2.18 -> 5.65 M vs 3.09 M in 2011; pixel-exact district
  ratio 1.36).
* **Population / disputed areas.** One WorldPop raster per country (7 scope + CHN AFG MMR IRN TJK for context hexes).
  All rasters share the global 30″ grid, so pixels were keyed globally and de-duplicated (preference: raster of the hex's
  de-facto `admin`, else larger value). **No overlapping pixels exist** — IND covers Indian-administered J&K + Ladakh
  (B05 dispute: 14.30 M people from IND raster), PAK covers AJK (B09: 4.72 M) and Gilgit-Baltistan (B08: 1.13 M);
  Aksai Chin (B07) ≈ 10 k from CHN. Every pixel goes to exactly one hex (pixel centre). A border hex contains *all*
  people inside it whatever the country, so hex sums of `pop_2025` by `admin` differ from national totals (e.g. BTN-admin
  hexes hold 1.07 M vs 0.79 M Bhutanese — Indian border towns); use `pop_admin_2025` for national figures (see QA fixes).
* **GDP.** Pixel GDP = WorldPop 2025 pixel pop × Kummu et al. admin-2 GDP per capita PPP (2024 band, 2021 intl $,
  nearest 5′ cell; 1,309 coastal pixels / 0.5 M people without a cell use the national value). Country totals then
  rescaled to World Bank 2025: PPP current intl $ (`NY.GDP.MKTP.PP.CD`) and nominal US$ (`NY.GDP.MKTP.CD`) → hex sums
  match WB exactly for the 7 countries. Neighbour-context countries only get the national price/growth factor
  (WB PP.CD 2025 / PP.KD 2024). Spatial pattern within countries is that of Kummu's admin-2 GDP pc (India: RBI state GSDP
  1998-2021 downscaled; Pakistan: provincial data (AJK & GB use KP values, hence identical GDPpc 5,536 at Muzaffarabad & Gilgit);
  Sri Lanka: provincial CBSL; BGD/NPL: older subnational data) — within an admin-2 unit GDP per capita is flat.
* **Crop value / dominant crop.** SPAM publishes only all-crop value of production. Per-crop international prices were
  recovered by NNLS of SPAM VP_CROP on the 42 production layers over 66,076 South-Asian pixels (R² = 0.998, fitted/actual
  total = 0.9987); e.g. rice 276, wheat 160, cotton 679, tea 1,084, sugarcane 33, coffee 1,145–1,305 I$/t. Three minor crops
  (sweet potato, yams, cowpea) got price 0 (negligible here). `crop_value_usd` itself is SPAM's own VP_CROP (not the fit).
  SPAM rasters are 5′ (~9 km): aggregated with 4×4 sub-pixel sampling (area-weighted).
* **RWI.** Each WorldPop pixel is matched to its Bing z14 tile; hex RWI = Σpop·rwi/Σpop. **RWI is standardised within each
  country — do not compare levels across borders** (India & Pakistan come from one joint file).
* **GDL.** Region with the largest areal overlap, restricted to the hex's `admin` country (disputed areas follow de-facto
  admin: J&K → "Jammu and Kashmir" (IND), AJK → PAKr107 "AJK", GB → "Gilgit Baltistan", Aksai Chin → Xinjiang/Tibet).
  Fixes: Nepal polygons in GDL "small" shapes are the 5 old development regions while the SHDI tables use the 7 provinces
  under the same codes → replaced by geoBoundaries NPL ADM1. Maldives has no GDL polygons → DHS regions approximated by
  latitude bands (North ≥5.5°N, North-Central 3.6–5.5, South-Central 1.7–3.6, South <1.7; Malé hex = "Male").
  Regions without data use the national row: Sri Lanka (GDL publishes national only), AJK (polygon but no data → PAK
  national), Andaman & Nicobar, Bumthang, BGDr214. 100 border/islet hexes without an own-country polygon get the nearest
  polygon of their admin country (`gdl_overlap` = 0).

## Spot checks (real values)
National population (WorldPop raster sums inside grid vs WB SP.POP.TOTL 2025) and GDP (Kummu raw vs WB):

| ISO3 | WorldPop 2025 (M) | WB 2025 (M) | Kummu raw GDP (bn 2021 intl$) | WB GDP PPP 2024 (bn 2021 intl$) | ratio raw/WB | → hex total PPP 2025 (bn cur. intl$) | → hex total nominal 2025 (bn US$) |
|---|---|---|---|---|---|---|---|
| IND | 1,457.44 | 1,463.87 | 15,710.8 | 13,662.1 | 1.150 | 17,197.4 | 3,956.1 |
| PAK | 253.20 | 255.22 | 1,574.0 | 1,382.5 | 1.139 | 1,677.7 | 407.3 |
| BGD | 174.62 | 175.69 | 1,678.3 | 1,473.0 | 1.139 | 1,783.9 | 456.3 |
| NPL | 29.63 | 29.62 | 166.0 | 149.7 | 1.109 | 182.9 | 45.5 |
| LKA | 23.16 | 21.76 | 365.3 | 302.3 | 1.208 | 371.3 | 108.8 |
| BTN | 0.79 | 0.80 | 11.4 | 12.4 | 0.926 | 15.6 | 3.6 |
| MDV | 0.53 | 0.53 | 14.0 | 12.2 | 1.154 | 15.1 | 7.7 |

Kummu v4 sits ~11–20 % above the current WDI vintage (different PPP vintage + pop 2025 vs 2024) → rescaling is needed and
applied. Sri Lanka: WorldPop (UN WPP-based) is 1.4 M above the 2024 census / WB (21.8 M).

City hexes (the hex containing the city centre; 346 km²):

| city | pop in hex | density /km² | urban_class | GDP pc PPP 2025 | NTL mean | SHDI (region) |
|---|---|---|---|---|---|---|
| Karachi | 7.79 M | 22,486 | urban_centre | 9,574 | 27.1 | 0.518 (Sindh) |
| Delhi | 7.70 M | 22,235 | urban_centre | 23,131 | 44.4 | 0.779 (New Delhi) |
| Kolkata | 5.81 M | 16,778 | urban_centre | 17,615 | 33.0 | 0.674 |
| Dhaka | 5.32 M (neighbour hex 39_26: 5.93 M) | 15,356 | urban_centre | 12,929 | 9.9 | 0.743 |
| Lahore | 4.38 M | 12,646 | urban_centre | 8,676 | 17.5 | 0.550 |
| Bengaluru | 2.97 M | 8,574 | urban_centre | 44,674 | 42.9 | 0.715 |
| Mumbai | 2.69 M (hex half sea; Mumbai spans several hexes) | 7,778 | urban_centre | 34,737 | 29.4 | 0.738 |
| Colombo | 1.62 M | 4,673 | urban_centre | 30,665 | 8.0 | 0.776 (LKA national) |
| Kathmandu | 1.30 M | 3,748 | urban_centre | 8,690 | 4.6 | 0.679 (Bagmati) |
| Srinagar | 0.93 M | 2,681 | urban_centre | 21,627 | 5.5 | 0.763 (J&K) |
| Malé | 0.23 M | 665 (land-only density far higher) | urban_centre | 28,605 | 0.4 | 0.804 |
| Thimphu | 0.13 M | 383 | **rural** (GHSL SMOD itself codes the Thimphu valley 11–12 with a small 21–23 cluster) | 36,250 | 1.4 | 0.877 |

Agriculture (SPAM 2010, Mt; approximate FAOSTAT 2010 national figures in brackets, quoted for orientation — not downloaded): India rice (paddy) 146.1 [143.96], wheat 82.6 [80.8], sugarcane 306.8
[292.3], seed cotton 16.6, tea 0.97 [0.97]; Pakistan wheat 24.1 [23.3], cotton 6.2; Bangladesh rice 49.0 [50.1]; Sri Lanka
tea 0.31 [0.33]. Regions: **Punjab wheat** IND 13.9 + PAK 18.3; Uttar Pradesh wheat 27.6, Haryana 10.5. **Rice** West Bengal
22.3, UP 18.5, IND Punjab 14.7. **Tea** Assam 0.46, West Bengal (Darjeeling/Dooars) 0.28, Tamil Nadu 0.11, Kerala 0.06, Sri
Lanka 0.31. **Sugarcane** UP 116.5, Maharashtra 88.9, Karnataka 27.6. **Cotton** Gujarat 5.8, Maharashtra 4.0, Punjab
(both) 6.0, Sindh 1.6. Jute (SPAM other fibres) West Bengal 1.5; CROPGRIDS jute area BGD 642 kha, IND 612 kha.
Dominant crop (in-scope hexes): rice 3,740, vegetables 1,288, tropical fruit 1,144, wheat 1,015, cotton 1,013, temperate
fruit 665, beans 544, sugarcane 508, chickpea 424 …
Livestock (GLW4 2015, M head, in-scope by admin): IND cattle 190.7, buffalo 110.7, goats 141.3, sheep 69.7; PAK cattle 41.9,
buffalo 35.3, goats 69.1; BGD goats 55.4.
Check PNGs: `/tmp/claude-0/-home-user/7a8f52cb-6f7a-5657-b09c-137e0e990773/scratchpad/people_overview.png`
(log pop, GDP pc, dominant crop), `people_extras.png` (NTL, RWI, SHDI), `people_resources.png` (luxury crops, livestock).

## Caveats / gaps
* **MapSPAM 2020 not used**: SPAM2020 V2r2 (doi:10.7910/DVN/SWPENT) is behind a mandatory Harvard Dataverse guestbook
  (e-mail + institution required per download, guestbook 380 "IFPRI Guestbook 2021"); the pipeline does not submit
  identity forms. Fallback: **SPAM 2010 v2r0** (no guestbook). To upgrade, a human can download
  `spam2020V2r2_global_production.geotiff.zip` / `_harvested_area.geotiff.zip` into `data/raw/mapspam2020/` — note SPAM
  2020 has no value-of-production layer, so prices would be applied from `cache/spam2010_recovered_prices_intl_usd_per_t.csv`.
* CROPGRIDS: India **chillies** area is implausibly small (7.8 kha vs ~0.7 Mha in FAO) — the FAO "chillies & peppers, dry"
  allocation for India is evidently missing; use `cg_harv_ha_chillies` only for NPL/LKA/BTN or ignore it. Mustard for India
  is inside `cg_harv_ha_rapeseed` (FAO convention). Cardamom (`cardamom_nutmeg`) is strongest in Nepal/Sikkim (large
  cardamom) — real.
* SPAM is 2010, GLW4 2015, SHDI 2022, RWI 2021, NTL 2024, pop 2025 — years are in columns.json.
* Kummu GDP pc is constant inside each admin-2 unit; urban/rural income differences within a district come only through
  population, so `gdp_pc_*` is smooth; use `ntl_*`/`rwi_mean` for intra-district texture.
* `ntl_mean` averages all pixels incl. sea in coastal hexes (Malé 0.4); prefer `ntl_sum` for coastal/island hexes.
* GDL: Sri Lanka has only a national row; Maldives regions approximated by latitude.
* Fishing / ocean data skipped (optional).

## Blocked / awkward hosts
* `zenodo.org` web UI is bot-walled, but the **REST API (`zenodo.org/api/records/<id>/files/<f>/content`) works** — used for Kummu.
* `figshare.com` returns an AWS WAF JavaScript challenge (HTTP 202) and `api.figshare.com` is blocked by the proxy, so
  figshare datasets (Chen et al. 1 km GDP, Wang & Sun GDP) cannot be listed/downloaded without known file ids. Not needed.
* `dataverse.harvard.edu`: open files fine; guestbook-protected files (SPAM 2020) refused (see above).
* `globaldatalab.org` bulk downloads need a login (HTTP 403) → per-country HTML tables parsed instead.
