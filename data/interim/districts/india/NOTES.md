# India districts (Census 2011 vintage) — NOTES

Owner: India-districts census agent. Scripts: `pipeline/30_districts_india/`
(run `01_core.py` → `02_extras.py` → `03_docs.py`; all downloads are cached by the scripts,
no manual steps). Sources: `pipeline/sources/districts_india.json`.

## Outputs (`data/interim/districts/india/`)
| file | content |
|---|---|
| `districts.parquet` | 640 rows × 142 cols, one per Census-2011 district, shared district schema + `x_*`, `emp_*`, `lang_*` |
| `districts.geojson` | EPSG:4326, simplified 0.002° (preserve topology), 5-decimal coords; props `district_id, name, admin1` |
| `hex_district_weights.parquet` | `hex_id, district_id, area_km2, frac_of_hex, frac_of_poly` from `H.polygons_to_hex_weights` (17,108 rows, full-resolution polygons) |
| `columns.json` | label/unit/desc/year/sources + `coverage` for every column |
| `nfhs5_crosswalk.csv` | 707 NFHS-5 districts → 2011 `census_code`, method, n per 2011 district |
| `core.parquet` | intermediate (core columns only, written first by 01_core.py) |
| `raw/` | cached downloads (kept inside this domain folder because this agent may only write here; contract's `data/raw/<source_id>/` would be the usual place) |

`district_id = "IND-2011-<census district code>"` (code 1–640, no zero padding, e.g. Thane = `IND-2011-517`).
`admin1` = State/UT as of 2011 (Telangana districts are under Andhra Pradesh, Leh/Kargil under Jammu & Kashmir).
`census_code` (int) is kept as an extra column.

## What was done
1. **Boundaries** – datameet `Districts/Census_2011/2011_Dist.shp` (641 polygons, `censuscode` 1–640 = Census
   district code, joins 1:1 with every table). The polygon with code 0 ("Data Not Available", J&K: areas under
   Pakistani administration that the census did not enumerate) is dropped. One invalid polygon fixed with
   `make_valid`. `area_km2` from polygons in `H.CRS_PROJ4` (total 3.186 M km²).
2. **PCA** (pigshell scrape of censusindia PCA, Total + Urban rows): population, sex, urban, households, literacy
   (age 7+), workers (main+marginal) and 4 PCA worker categories, SC/ST, child 0–6.
3. **Religion** C-01 (via Kaggle/danofer CSV mirror). `rel_other` = other religions **+ not stated** (so rel_* sum
   to 1); both parts also given separately (`x_rel_other_religions`, `x_rel_not_stated`).
4. **Housing/amenities** HLPCA (HH-14 summary %, Total rows): `hh_electricity` (main lighting source electricity),
   `hh_tap_water` (tap water treated+untreated, any location), `hh_toilet` (latrine within premises) + 26 `x_hh_*`
   (banking, TV, mobile, computer/internet, car, two-wheeler, LPG, firewood, open defecation, housing quality…).
   These are percentages with 0.1 precision, converted to 0–1.
5. **Employment by sector** – Census 2011 **B-18** (NIC-2008 section/division/class, district level, main+marginal
   workers *other than cultivators and agricultural labourers*), 35 state xlsx files from the ORGI NADA catalogue.
   Divisions grouped into 30 `emp_*` count columns (see columns.json for the exact NIC ranges), incl. 13
   manufacturing sub-sectors (food, textiles, leather, wood/paper, chemicals, pharma, rubber/plastics,
   non-metallic minerals, metals, electronics/electrical, machinery, vehicles, other incl. jewellery) and
   IT services (NIC 62–63) separately from media/telecom. `emp_cultivators`, `emp_ag_labourers` come from PCA and
   `emp_agriculture` = cultivators + ag labourers + agri-allied (NIC 01–03). `emp_unclassified` = census division 99,
   which is almost entirely "Blank" / "Incomplete description" (22.9 M nationally, 10.5% of non-farm workers) —
   exclude it from share denominators when computing specialisations. Sum of divisions = B-18 total exactly;
   B-18 total vs PCA (HHI+other workers) differs by ≤3% except Leh (7.7%) – census tabulation differences.
   (Economic Census 2013 / SHRUG was not reachable, see Gaps.)
6. **Language** – Census 2011 **C-16** mother tongue (district totals). `lang_main` = largest *language* group (census
   grouping, so Bhojpuri/Rajasthani etc. count as Hindi); `x_mother_tongue_main` = largest individual mother tongue;
   second language, shares, and count of languages ≥1%.
7. **NFHS-5 (2019-21)** – 24 district factsheet indicators (`x_nfhs_*`, shares 0–1 except sex ratio at birth) from the
   SaiSiddhardhaKalla CSV conversion of the IIPS district factsheets (all 707 districts). **Crosswalk**: districts that
   exist in 2011 are matched by their 2011 name (source tag, plus a few aliases); 68 post-2011 districts are assigned to
   their **principal 2011 parent** (hand list `NFHS_PARENT` in `02_extras.py`, e.g. Palghar→Thane, Telangana's 31 → the
   10 old districts, Gir Somnath→Junagadh, Shahdara→East Delhi). When several NFHS districts map to one 2011 district
   the value is a **simple (unweighted) average** (`x_nfhs_n_districts` gives how many; max 5 for Warangal). Source
   fixes: a block labelled "Sahibganj" but tagged Saraikela-Kharsawan is treated as Saraikela-Kharsawan; Purba
   Barddhaman (mis-tagged) → Barddhaman; single stray rows in Meghalaya ignored (keys need ≥50 indicator rows).
   All 640 districts receive NFHS values. NB: district factsheets do not contain "women who used the internet".

## Validation (real values from the output)
* Total population **1,210,854,977** = Census 2011 India total (exact). Urban 377,106,125 (exact); households 249,501,663.
* Largest district: Thane 11,060,148 (then North 24 Parganas 10,009,781; Bangalore 9,621,551). ✔
* Malappuram Muslim 70.2% ✔; Amritsar Sikh 68.9% ✔; Leh Buddhist 66.4%, Kargil Muslim 76.9%, Tawang Buddhist 69.9%,
  Lahul & Spiti Buddhist 62.0% ✔.
* Christians (pop-weighted state): Nagaland 87.9%, Mizoram 87.2%, Meghalaya 74.6% ✔; Punjab Sikh 57.7% ✔;
  Lakshadweep Muslim 96.6% ✔; J&K Muslim 68.3% ✔; India Hindu 79.8% / Muslim 14.2% ✔.
* Kerala literacy 94.0% ✔; India literacy 73.0% ✔; sex ratio 943 ✔; work participation 39.8% ✔.
* Urban share: Mumbai, Mumbai Suburban, Kolkata, Chennai, Hyderabad 100%; Bangalore (Urban) 90.9% ✔.
* Household-weighted India: electricity 67.4% (official 67.2), tap water 43.7% (43.5), latrine within premises 47.1% (46.9),
  banking 58.8% (58.7) ✔ (small differences from 0.1% rounding of HLPCA percentages).
* Density extremes: Kolkata 49,203/km², Dibang Valley 1.1/km² ✔.
* Employment specialisation sanity (location quotients vs national non-farm mix): Bangalore IT 9.4×; Hyderabad IT 5.4×;
  Surat & Tiruppur textiles 4.8× / 7.7×; Pune & Gurgaon vehicles 4.5× / 8.4×; Dhanbad mining 14×; Jamnagar chemicals
  (refinery) 7.7×; Kanpur Nagar leather 9.2×; Firozabad non-metallic (glass) 20×; Rajkot machinery 12×; Moradabad metals
  4.8×; Murshidabad food/tobacco (bidi) 8× ✔.
* NFHS-5 stunting (simple mean of districts): lowest A&N 23%, Kerala 23%; highest Meghalaya 42%, Bihar 43% ✔.
* Language: Malappuram Malayalam 99%, Darjiling Nepali 46%, Leh Bhotia (mother tongue Bauti), Aizawl Lushai/Mizo 90% ✔.

## Caveats / special cases
* **J&K / Ladakh**: 22 districts as in Census 2011 (Leh + Kargil = today's Ladakh UT). Census 2011 excludes areas under
  Pakistani and Chinese administration (pop = 0 there). The datameet polygons follow India's official claim: the
  **Leh polygon (80,275 km²) includes Aksai Chin** — ~37% of its area lies in grid hexes with `admin=CHN`
  (dispute B07); census-reported area of Leh is 45,110 km². Kupwara/Baramula/Punch polygons extend slightly
  (3–8%) into `admin=PAK` hexes along the LoC. **Integrator: allocate district totals population-weighted (or
  restrict to hexes with `admin=='IND'`), not by raw `frac_of_poly`**, otherwise Leh's people land in Aksai Chin.
  `x_pop_density` / `area_km2` for Leh are therefore polygon-based, not census-based.
* Lakshadweep (`IND-2011-587`): only 41% of its (tiny island) polygon area falls on grid hexes (rest is open-ocean
  hexes not in the grid); sum of `frac_of_poly` < 1 there. All other districts ≥ 98%.
* Districts created after 2011 (e.g. Telangana's 33, Palghar, Gir Somnath, Ladakh UT) are **not** split — the table is
  strictly 2011 vintage. NFHS values for split districts are averages over the children (unweighted).
* `name` is the Census 2011 spelling (e.g. "Bangalore" = Bangalore Urban, "Barddhaman", "Leh (Ladakh)"); the datameet
  spelling is in `x_name_map`.
* HLPCA amenity shares use the HLPCA household universe (normal households); `households` is PCA No_HH.
* emp_* are 2011 census worker counts (place of residence, usual status), not establishment employment.

## Gaps / blocked hosts
* **www.devdatalab.org (SHRUG)** — DNS not resolvable from this session → no SHRUG EC13 or night-lights; Economic Census 2013
  not used (MoSPI hosts not allow-listed). Census B-18 used for sector employment instead.
* `censusindia.gov.in` (no www) is blocked by the proxy; `www.censusindia.gov.in` NADA catalogue + JSON API work.
* Not done: NFHS "women who used internet" (not in district factsheets); B-04/B-06 age breakdowns; night lights.
