# Districts — Pakistan, Bangladesh, Nepal, Sri Lanka, Bhutan, Maldives (`districts/rest`)

Same schema as `districts/india` (CONTRACT.md "District table"). 363 rows.

| country | unit | rows | census year | pop_total sum | official total | diff |
|---|---|---|---|---|---|---|
| PAK | districts (135 census-2023 + ICT counted in the 136) + 10 AJK + 10 GB | 156 | 2023 | 247,541,947 (241,499,431 excl. AJK/GB) | 241,499,431 (PBS 2023, **excludes AJK & GB**) | 0.000 % |
| BGD | zilas | 64 | 2022 | 165,158,616 | 165,158,616 enumerated (169,828,911 PEC-adjusted, not available by zila) | 0.000 % |
| NPL | districts | 77 | 2021 | 29,164,578 | 29,164,578 | 0.000 % |
| LKA | districts | 25 | **2024** | 21,781,800 | 21,781,800 (CPH 2024) | 0.000 % |
| BTN | dzongkhags | 20 | 2017 | 727,145 | 727,145 | 0.000 % |
| MDV | 20 atolls + Malé | 21 | 2022 | 515,132 | 515,132 (incl. 132,493 foreigners) | 0.000 % |

Sri Lanka uses the **2024 census** (final results are out, district tables on statistics.gov.lk) rather than 2012.
AJK (4,333,467) and GB (1,709,049) are 2023 figures from the territories' own statistical yearbooks.

## Run order (all idempotent; raw caches in `data/interim/districts/rest/raw/`)
```
01_download_hdx.py      COD-AB (6 countries) + COD-PS + BBS 2022 census district dataset (HDX)
02_download_pak.py      PBS Census-2023 district Excel tables 1,9,12,14,21,22,23,24
03_download_lka.py      DCS CPH-2024 district tables + final report PDF
04_download_mdv.py      MBS Census-2022 atoll tables
05_download_wikipedia.py [titles]   wikitext mirrors (default: Bhutan, Nepal list, AJK, GB);
                        Nepal district articles: python3 05_download_wikipedia.py $(titles from npl_names.title())
10_pakistan.py 11_bangladesh.py 12_srilanka.py 13_maldives.py 14_bhutan.py 15_nepal.py  -> _work/<ISO3>.gpkg
30_extras_dhs.py        DHS region indicators -> _work/extras_dhs.parquet
31_extras_lka_report.py LKA final-report literacy/employment -> _work/extras_lka.parquet
20_assemble.py          districts.parquet, districts.geojson (0.002° simplify), hex_district_weights.parquet, validation.json
40_metadata.py          columns.json, pipeline/sources/districts_rest.json
```
Helpers: `pak_parse.py` (PBS Excel), `wikitable.py` (MediaWiki tables), `npl_wiki_parse.py`, `npl_names.py`.
Wikipedia fetches are rate-limited (HTTP 429 / "too many requests"); the fetcher retries with back-off and follows redirects.

## Country details and caveats
### Pakistan
* Census 2023 has 136 districts (Punjab 36, Sindh 30 incl. Keamari, KP 35, Balochistan 34, ICT 1). COD-AB (valid 2022-09) has 160 adm2 incl. AJK/GB.
  Geometry = COD-AB **adm3 tehsils dissolved** into census districts with this crosswalk:
  * COD-AB adm2 "Lehri" is split: tehsil Lehri → **Sibi**, tehsil Bhag → **Kachhi** (census-2023 sub-divisions).
  * **Keamari** (district since 2020; not in COD-AB) = COD-AB Karachi towns Kemari (from South) + Baldia + SITE (from West). Census Keamari = Baldia, Keamari, Mauripur, SITE sub-divisions. Approximate: COD-AB Karachi uses 2001-era town boundaries, so the 7 Karachi polygons only roughly match 2023 districts (e.g. Karachi West polygon 195 km² vs census 370 km²). district_id `PAK-PK7KEA` is a project code.
  * Surab = COD-AB "Shaheed Sikandarabad"; other renames in `CENSUS_TO_HDX` (Layyah=Leiah, Torghar=Tor Ghar, …).
  * GB: COD-AB has 14 districts; the 2023 figures exist for the 10 older districts, so Diamer = Diamir+Darel+Tangir, Ghizer = Ghizer+Gupis-Yasin, Skardu = Skardu+Rondu.
  * District pcode = COD-AB pcode of the main contributing adm2.
* AJK/GB rows: `x_disputed=True`, `x_note`, population only (+ DHS region values). Wikipedia's AJK table header says "2017 Census" but the values sum to the 4,333,467 that the article and the cited *AJK at a Glance 2025* give as the 2023 census result (2017 total was 4,045,366) → labelled 2023. COD-AB polygon areas differ from official areas (AJK ~15 % smaller; Skardu 4,001 vs 10,168 km², Shigar 8,513 vs 4,173 km² — the COD-AB Skardu/Shigar line differs from GB's).
* Religion: rel_hindu = Hindu (jati) + Scheduled Castes; rel_other = Ahmadi + Parsi + others; Buddhist/Jain not census categories → NaN.
* Literacy is age 10+. sex_ratio from male/female counts (transgender excluded).
* Workers (Table 14, age 10+): workers_total = employed; w_cultivators = (own-account agriculture + unpaid family helpers in agriculture)/employed. Paid agricultural labourers are inside "paid employees", so w_ag_labourers and w_other are NaN; raw status counts in `x_emp_*`.
* Amenities (Tables 22–24): electricity = main lighting source; tap = "tap water" drinking source; toilet = flush + non-flush. Orakzai's "no toilet" cell is blank while flush+non-flush = all households → treated as 0.

### Bangladesh
* BBS PHC 2022 district dataset (445 columns) on HDX; enumerated counts (sum 165,158,616). Codes BD<div><zila> match COD-AB exactly.
* Literacy 7+. Religion: Muslim/Hindu/Christian/Buddhist/Others (Sikh, Jain inside Others → NaN).
* Workers: employed 5+ by sector. w_cultivators = **agriculture sector share** (includes agricultural labourers, fishing, livestock), w_other = industry + services; `emp_agriculture/industry/services` also given as **counts of employed
  persons** (QA I15, 2026-11-26: these columns held shares 0-1 before; now persons, summing exactly to `workers_total`,
  50.0 M nationally).
* **Sector counts for the other countries (QA I15 check, 2026-11-26):** none available at district level. PBS Census 2023
  district tables (Tables 1, 9, 12, 14, 21-24 downloaded) give employment *status* (Table 14) but no industry; LKA CPH 2024
  Final Report tables by "sector" mean urban/rural/estate (no industry by district); Nepal census 2021 site
  (censusnepal.cbs.gov.np) resets TLS. So `emp_*` stay NaN outside Bangladesh; for Pakistan the agriculture/non-agriculture
  split is only available as `w_cultivators` (self-employed + unpaid helpers in agriculture, a lower bound) with raw counts in
  `x_emp_*`.
* hh_electricity = 1 − "no electricity connection"; hh_toilet = 1 − "open defecation / no latrine".

### Nepal
* censusnepal.cbs.gov.np resets TLS from this network → figures from Wikipedia mirrors citing the Census 2021 tables:
  population from "List of districts of Nepal"; literacy (5+), sex ratio, municipal population, religion (bar/pie charts or text), main mother tongue from each district article's standardised Demographics paragraph.
* Corrections/guards: Rolpa list value 224,506 is a typo — the article's 234,793 makes the 77-district total equal the official 29,164,578 exactly (also differs: Morang list 1,148,156 vs article 1,147,186, Okhaldhunga 139,552 vs 140,914; list values kept since the total then matches exactly). Urban counts are discarded where count and % disagree (Baglung, Dhankuta, Gulmi: copy errors on Wikipedia) and where >pop. Religion shares re-normalised to sum 1.
* Validation vs official national 2021 results (pop-weighted from districts): Hindu 80.7 % (official 81.19), Buddhist 8.5 (8.21), Muslim 5.2 (5.09), Kirat 3.2 (3.17), Christian 1.75 (1.76); literacy 76.1 (76.2); municipal share 66.4 % (66.2).
* Missing: households (11 districts only), workers, amenities; literacy for Taplejung & Darchula; pop_male/female (only Darchula).

### Sri Lanka
* CPH 2024 district tables: population/sex (A1), ethnicity (A2), religion (A3), water (A5), cooking (A6), lighting (A7), toilets (A8); urban = GN-level Urban (incl. Estate Urban) aggregated (sums match A1 exactly).
* Final report: literacy = literate in at least one language, 10+ (Table 7.10; sex split not published by district); employed persons and unemployment rate (Table 8.10, 15+); computer/digital literacy.
* hh_tap_water = all pipe-borne schemes (NWSDB, local authority, community, private). hh_electricity = grid + solar.

### Bhutan
* nsb.gov.bt unreachable (www.nsb.gov.bt 301 → nsb.gov.bt, not allow-listed) → only PHCB 2017 population (Wikipedia "Districts of Bhutan", sums to 727,145). Religion left NaN (no dzongkhag source; national ~75 % Buddhist / ~23 % Hindu not distributed).

### Maldives
* 20 administrative atolls + Malé (incl. Villimalé, Hulhumalé). Atoll populations include resort and industrial islands (sum 515,132).
* Geometry: COD-AB adm1 polygons are atoll outlines incl. lagoon/ocean (22,704 km²), so each atoll = union of its COD-AB island polygons (248.5 km² total land).
* Literacy (mother tongue, 10+), households and drinking water are for **inhabited (administrative) islands** of each atoll; Malé row is complete. rel_muslim = 1.0 by constitutional definition (Art. 9(d)); not a census count.
* hh_tap_water/electricity left NaN (no atoll tables; `x_hh_safe_drinking_water`, `x_hh_desalinated_water` instead). No urban split published by atoll → pop_urban NaN.

### DHS extras (x_dhs_*)
Region-level values (BD 2022 DHS divisions, NP 2022 DHS provinces, PK 2017-18 DHS provinces/AJK/GB/ex-FATA) repeated for each district; `x_dhs_region` names the region. Not district estimates. Maldives 2016-17 DHS skipped (atoll→region membership not available via API); no DHS in LKA/BTN.

## Spot checks (values in districts.parquet)
* Lahore 13,004,135 (100 % urban, literacy 79.6 %, sex ratio 889); Karachi Central 3,822,325, Karachi East 3,921,742, Keamari 2,068,451 (all 100 % urban); Islamabad 2,363,863; Peshawar 4,758,762; Quetta 2,595,492.
* Dhaka zila 14,734,701 (urban 11,237,217; literacy 84.9 %; electricity 99.9 %); Chattogram 9,169,465.
* Kathmandu 2,041,587 (literacy 89.2 %, Hindu 78.5 %, Buddhist 16.3 %).
* Colombo 2,375,415 (2024; urban 1,777,096; literacy 98.6 %; Buddhist 70.8 %); Jaffna 594,751 (Hindu 82.3 %).
* Thimphu 138,736 (2017). Malé 211,908 (sex ratio 697 F/1000 M — migrant-worker effect; 24 % foreigners).
* National re-aggregations: PAK Muslim 96.36 %, Hindu+SC 2.17 %, households 38.34 m; BGD Muslim 91.04 %, Hindu 7.96 %; LKA literacy 97.4 %, urban 17.5 %.

## Hex weights
`hex_district_weights.parquet` from `H.polygons_to_hex_weights` (7,303 rows, 363 districts, 4,306 hexes). 100 % of in-scope PAK/BGD/NPL/LKA hexes covered; BTN 99.2 %, MDV 97.7 % (hexes with no island). Five small districts own no hex by majority (Karachi Central/South/West, Bhaktapur, Malé) — use frac_of_hex/area weights.

## Blocked / unreachable hosts (fallbacks used)
* censusnepal.cbs.gov.np, cbs.gov.np, nsonepal.gov.np — TLS connection reset → Wikipedia mirrors.
* nsb.gov.bt (www redirects there) — 403 from proxy → Wikipedia.
* objectstorage.ap-dcc-gazipur-1.oraclecloud15.com (BBS file store) — 403 → HDX BBS dataset. (bbs.gov.bd itself also serves an incomplete TLS chain.)
* census23.pbos.gov.pk, pndajk.gov.pk, portal.pnd.gog.pk, web.archive.org — blocked.
* data.opennepal.net (Nepal 2011 district poverty) — not attempted beyond HDX metadata; no district poverty rates included.
* statistics.gov.lk CPH2011 (2012 census) pages return 404 → 2024 census used instead.

## Skipped / gaps
District poverty rates (none reachable for any of the six), PSLM/MICS district indicators for Pakistan, Nepal amenities & workers, Bhutan everything except population, AJK/GB socio-economic indicators.
