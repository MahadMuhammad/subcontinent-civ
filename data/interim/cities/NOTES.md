# Cities (Civ cities) — NOTES

Scripts (run in order, all cached / idempotent):
`pipeline/60_cities_hazards/61_cities_fetch.py` (downloads) → `62_cities_build.py` → `63_cities_docs.py`.

## What was built
* `points_cities.parquet` — one row per **Civ city** (a metro = one city). 620 cities.
* `urban_centres.geojson` — GHSL UCDB R2024A urban-centre polygons (2025 epoch) that belong to a Civ city
  (including centres of absorbed satellites), simplified 200 m in Mollweide, EPSG:4326.

## Method
1. **Official lists** (census figures, read from English Wikipedia tables that cite the census because the
   national census portals were unreachable — censusindia.gov.in resets / refuses connections):
   * India: Census 2011 cities ≥100k (339-row Wikipedia table) + million-plus UA table (52 UAs, 2011).
   * Pakistan: Census 2023 cities ≥100k (127 rows). Bangladesh: Census 2022 city corporations (12).
   * Nepal: Census 2021 metropolitan (6) + sub-metropolitan (11) + municipalities ≥100k.
   * Sri Lanka: Census 2012 municipal councils (18-row table; Colombo conurbation figures kept aside).
   * Maldives: Census 2022 island/district rows summed for Malé (Malé + Hulhumalé + Villimalé + harbours =
     212,138), Addu City (25,053), Fuvahmulah (9,177).
   * Bhutan: PHCB 2017 town figures from article infoboxes (Thimphu 114,551; Phuntsholing 27,658; Paro 11,448;
     Gelephu 9,858; Samdrup Jongkhar 9,325).
2. **Wikidata** (SPARQL): QIDs + coordinates; *extra* India cities with a census-2011 population ≥100k typed as
   city/town/municipal corporation that the Wikipedia table lacks (83), and Bangladesh paurashavas ≥100k
   (mixed years 2011–2022; e.g. Sirajganj 450,000 (2020) looks high — treat Bangladesh non-CC figures as rough).
3. **Capitals**: hard-coded list of the 7 national capitals and all state/UT/province/division capitals
   (India 28 states + UTs incl. Jammu & Srinagar, Leh; Pakistan 4 provinces + GB + AJK + ICT; Bangladesh 8
   divisions; Nepal 7 provinces incl. Deukhuri (Lumbini) and Godawari (Sudurpashchim); Sri Lanka 9 provinces).
   Capitals are kept even below 100k (e.g. Kohima, Panaji, Kavaratti, Leh, Gilgit, Muzaffarabad, Deukhuri).
4. **Coordinates**: Wikipedia article primary coordinates (most reliable) > Wikidata P625 > list coords.
   The India list's own coordinates are sometimes badly rounded (Bareilly given as 28.17N 78.38E vs 28.37N 79.43E),
   so they are only a last resort. Cities whose point is not in a GHSL polygon are name-matched to a GHSL centre
   within 60 km (or moved to the GHSL centroid if the name is unique and the coordinate came from a weak source).
5. **Metro dedup** (a metro = one Civ city):
   * forced satellites (FORCE_MERGE in the script): New Delhi, Ghaziabad, Faridabad, Gurugram, Noida, Greater
     Noida, Loni, Bahadurgarh → **Delhi**; Thane, Navi Mumbai, Kalyan-Dombivli, Ulhasnagar, Ambarnath, Badlapur,
     Mira-Bhayandar, Bhiwandi, Vasai-Virar, Panvel → **Mumbai**; Howrah, Bidhannagar, Rajarhat-Gopalpur → **Kolkata**;
     Secunderabad → Hyderabad; Pimpri-Chinchwad → Pune; Dispur → Guwahati; Mohali, Panchkula → Chandigarh;
     Rawalpindi → **Islamabad** (twin cities, named after the capital); Kotri → Hyderabad (PAK);
     Narayanganj, Gazipur (Tongi), Savar, Siddhirganj, Sreepur, Kaliakair, Tarabo → **Dhaka** (Dhaka North + South
     City Corporations are already one row "Dhaka" in the 2022 table); Lalitpur, Bhaktapur, Kirtipur, Madhyapur Thimi,
     Budhanilkantha, Tarakeshwar, Gokarneshwar, Tokha, Chandragiri, Suryabinayak, Kageshwari-Manohara, Nagarjun →
     **Kathmandu**; Dehiwala-Mount Lavinia, Moratuwa, Sri Jayawardenepura Kotte, Kolonnawa → **Colombo**.
   * GHSL rule: other cities inside the same GHSL urban centre are folded into the largest one if within 30 km of it
     **and** smaller than half of it (so twin cities like Bhubaneswar–Cuttack and Gandhinagar–Ahmedabad stay separate;
     Gandhinagar is also protected as a capital). E.g. ~25 Kolkata municipalities (Bally, Barasat, Dum Dum, Panihati…),
     Chennai's Avadi/Tambaram/Ambattur, Kanpur–Unnao, Lahore–Ferozwala.
   * Metro population: India metros with a UA figure use the 2011 **UA** population (constituent towns are already in
     it); absorbed satellites that are *separate* million-plus UAs are added (Delhi = Delhi UA 16.35M + Ghaziabad UA
     2.38M + Faridabad 1.41M = 20.14M; Mumbai = Mumbai UA 18.39M + Vasai-Virar 1.22M). Elsewhere metros sum the member
     municipalities (Tongi and Siddhirganj are not added again — inside Gazipur / Narayanganj CCs).
     `pop_ghsl_2025` is the harmonised alternative.
6. **GHSL-only additions**: GHSL urban centres ≥250k (2025) that contain no listed city are added when the centre's
   name matches a Wikidata city/town/municipality/district seat within 15 km (82 added: e.g. Kottayam, Dimapur, Roorkee,
   Silvassa, Bannu, Haripur, Chandpur, Bhola, Tamluk, Chavakkad). pop_official is NaN for these.
7. Keep rule: pop_official ≥100k, or capital, or Bhutan/Maldives town, or (no official figure and GHSL centre ≥100k).

## QA fixes 2026-11-26 (I14, C5 support)
* **Missing official populations filled** (`city_pops.fill_missing_official`): for every city with NaN pop_official,
  Wikidata P1082 statements (with P585 date / P459 method) and the English Wikipedia infobox (`population_total` +
  `population_as_of`) are read; only figures flagged *census* on Wikidata or dated to a census year of that country
  (IND 2011/2001, PAK 2023/2017, BGD 2022/2011, NPL 2021/2011, LKA 2024/2012, BTN 2017, MDV 2022) are accepted, latest
  wins; estimates ("approx.", "estimated", undated, non-census years such as Gonda 2025 or Timergara 2026) are ignored.
  Filled 64 of 95: e.g. Leh 30,870 (2011), Kohima 115,283 (2011, infobox; Wikidata has an undated 99,039), Kavaratti 11,210
  (2011), Godawari 98,746 (2021), Panaji 40,017, Daman 44,282, Itanagar 59,490 (2011), Muzaffarabad 149,913 (2017).
  GHSL-only towns now show how small the official town is: Chavakkad 33,543 (2001) vs GHSL 2.75 M, Tamluk 65,306 vs 2.45 M,
  Bhangar Raghunathpur 6,037 vs 0.48 M. Source in `pop_official_src`, type "city/town (census, via Wikidata|Wikipedia)".
  Still NaN (31): Gilgit (only a 2010 and a 2020 non-census figure), Kurunegala and Badulla (infobox 2011 = not a census
  year), Deukhuri (a valley, no settlement population), 27 GHSL-only towns. Kept in the city list as before (keep rule is
  evaluated before filling).
* **`pop_official_2025_est`** = pop_official × `pop_official_growth_factor`, the World Bank urban population growth
  (SP.URB.GROW) of the city's country compounded from the census year to 2025. Factors: IND 2011 1.321, BGD 2022 1.087
  (2011 1.348), PAK 2023 1.049 (2017 1.236), NPL 2021 1.018, LKA 2012 1.149, BTN 2017 1.209, MDV 2022 1.046. Examples:
  Delhi 20.14 M -> 26.60 M (GHSL 31.4 M), Mumbai 19.62 -> 25.91 M (GHSL 20.45 M), Karachi 18.87 -> 19.80 M, Dhaka 15.03 ->
  16.34 M, Kohima 115 k -> 152 k, Muzaffarpur 354 k -> 468 k (GHSL 9.76 M). Intended for Civ city size; keep GHSL as
  "urban region".
* **Foreign GHSL matches dropped**: a city's GHSL centre must be in the same country (GHSL `GC_CNT_GAD_2025`); only
  Phuntsholing (BTN) -> Jaigaon (IND) was affected.

## Caveats / gaps
* India total is 407 Civ cities (≈ 470 census places once the ~70 folded satellites are counted) — the Wikipedia
  2011 city table covers 339 of the ~497 census cities ≥1 lakh, Wikidata fills part of the rest. Census 2011 class-I
  towns missing from both (e.g. Hosur, Kumbakonam, Deoria, Hathras) are absent unless a GHSL-only centre picked them up.
* 83 GHSL centres ≥250k remain without a Civ city — mostly "dense rural" conglomerations in Bihar, eastern UP,
  West Bengal and Bangladesh named after villages (Maharajganj 2.8M, Bibhutpur 1.9M, Mehsi 1.5M, Shahajadpur 978k …).
  They were deliberately not turned into cities.
* GHSL centres in Kerala / Bihar / Bangladesh are very large (Kozhikode 7.6M, Kollam 3.5M, Brahmanbaria 1.9M):
  use `pop_official` for "city size" and `pop_ghsl_2025` only as an urban-footprint measure.
* Phuntsholing's GHSL centre was the cross-border Jaigaon (India) centre (104k): since 2026-11-26 such foreign-country
  GHSL matches are dropped (`ghsl_foreign_dropped`; Phuntsholing is the only case) so pop_ghsl_2025 is NaN there.
* Population vintages differ by country (India 2011 vs Pakistan 2023 vs Nepal 2021 …).
* Dropped (no coordinates found): Bholari (PAK), Gujranwala Cantonment (PAK, would fold into Gujranwala),
  Sundar Haraincha (NPL). Removed as list errors (tehsil/block totals listed as cities): Mahasi, Shirur.
* Wikipedia API (shared IP) rate-limits heavily (HTTP 429); downloads retry with back-off and are cached in
  `data/raw/wikipedia_cities/` and `data/raw/wikidata/`.

## Spot checks (manual)
* Delhi metro = 20.1M official (2011 UAs) / 31.4M GHSL 2025; includes New Delhi, Ghaziabad, Faridabad, Gurgaon, Noida.
* Mumbai 19.6M / 20.5M GHSL (Kalyan-Dombivli and Vasai-Virar GHSL centres are part of its footprint).
* Kolkata 14.06M UA / 23.3M GHSL incl. Howrah; Dhaka 15.0M (sum of CCs) / 37.3M GHSL (GHSL Dhaka blob spans
  Gazipur–Narayanganj–Narsingdi).
* Karachi 18.87M (2023), Lahore 13.34M (incl. Ferozwala, Kot Abdul Malik), Islamabad+Rawalpindi 4.47M.
* Kathmandu valley 2.53M (sum of 12 municipalities, 2021) / 3.86M GHSL; Colombo 1.14M (5 municipalities, 2012) /
  4.72M GHSL.

## Auto-generated summary (63_cities_docs.py)

Total Civ cities: **620**  —  IND 407, PAK 123, BGD 44, NPL 28, LKA 10, BTN 5, MDV 3

Cities with official pop >= 100k: 539; capitals: 7 national, 62 admin1.

### Top 15 per country (spot check)

**BGD**

| # | name | pop_official | type | year | GHSL 2025 | includes |
|---|---|---|---|---|---|---|
| 1 | Dhaka | 15031299 | metro (sum of member cities) | 2022 | 37307160 | Gazipur; Narayanganj; Savar; Tongi; Sreepur; Siddhirganj; Kaliakair; Tarabo |
| 2 | Chattogram | 3230507 | city corporation | 2022 | 5175717 |  |
| 3 | Khulna | 719557 | city corporation | 2022 | 1081072 |  |
| 4 | Rangpur | 708570 | city corporation | 2022 | 611287 |  |
| 5 | Mymensingh | 577000 | city corporation | 2022 | 677660 |  |
| 6 | Rajshahi | 553288 | city corporation | 2022 | 805560 |  |
| 7 | Sylhet | 532839 | city corporation | 2022 | 1206965 |  |
| 8 | Bogura | 486016 | city corporation | 2022 | 650822 |  |
| 9 | Sirajganj | 450000 | paurashava/city | 2020 | 504501 |  |
| 10 | Cumilla | 440233 | city corporation | 2022 |  |  |
| 11 | Barishal | 419484 | city corporation | 2022 | 432532 |  |
| 12 | Brahmanbaria | 268279 | paurashava/city | 2015 | 1945179 |  |
| 13 | Faridpur | 237266 | paurashava/city | 2022 | 326743 |  |
| 14 | Feni | 234350 | paurashava/city | 2022 | 396626 |  |
| 15 | Kushtia | 221804 | paurashava/city | 2022 | 407149 |  |

**BTN**

| # | name | pop_official | type | year | GHSL 2025 | includes |
|---|---|---|---|---|---|---|
| 1 | Thimphu | 114551 | town (thromde) | 2017 |  |  |
| 2 | Phuntsholing | 27658 | town (thromde) | 2017 |  |  |
| 3 | Paro | 11448 | town (thromde) | 2017 |  |  |
| 4 | Gelephu | 9858 | town (thromde) | 2017 |  |  |
| 5 | Samdrup Jongkhar | 9325 | town (thromde) | 2017 |  |  |

**IND**

| # | name | pop_official | type | year | GHSL 2025 | includes |
|---|---|---|---|---|---|---|
| 1 | Delhi | 20139701 | metro (sum of UAs) | 2011 | 31422508 | Ghaziabad; Faridabad; Gurgaon; Noida (town); Loni; Kirari Suleman Nagar; New ... |
| 2 | Mumbai | 19617302 | metro (sum of UAs) | 2011 | 20453270 | Thane; Kalyan-Dombivli; Vasai-Virar; Navi Mumbai; Mira-Bhayandar; Bhiwandi; U... |
| 3 | Kolkata | 14057991 | UA | 2011 | 23314585 | Howrah; Bidhannagar; Maheshtala; Rajpur Sonarpur; South Dum Dum; Gopalpur; Pa... |
| 4 | Chennai | 8653521 | UA | 2011 | 11466400 | Ambattur; Avadi; Tiruvottiyur; Pallavaram; Tambaram; Alandur |
| 5 | Bengaluru | 8520435 | UA | 2011 | 15178533 |  |
| 6 | Hyderabad | 7677018 | UA | 2011 | 9455230 | Secunderabad |
| 7 | Ahmedabad | 6357693 | UA | 2011 | 7898650 |  |
| 8 | Pune | 5057709 | UA | 2011 | 6674000 | Pimpri-Chinchwad |
| 9 | Surat | 4591246 | UA | 2011 | 7100723 |  |
| 10 | Jaipur | 3046163 | UA | 2011 | 4229050 |  |
| 11 | Kanpur | 2920496 | UA | 2011 | 4413625 | Unnao |
| 12 | Lucknow | 2902920 | UA | 2011 | 5214964 |  |
| 13 | Nagpur | 2497870 | UA | 2011 | 3399891 |  |
| 14 | Indore | 2170295 | UA | 2011 | 3598874 |  |
| 15 | Coimbatore | 2136916 | UA | 2011 | 2360322 |  |

**LKA**

| # | name | pop_official | type | year | GHSL 2025 | includes |
|---|---|---|---|---|---|---|
| 1 | Colombo | 1142946 | metro (sum of member cities) | 2012 | 4720933 | Dehiwala- Mount Lavinia; Moratuwa; Sri Jayawardenepura Kotte; Katunayake; Kol... |
| 2 | Negombo | 142449 | municipality | 2012 |  |  |
| 3 | Kandy | 98828 | municipality | 2012 | 696126 |  |
| 4 | Galle | 86333 | municipality | 2012 | 554849 |  |
| 5 | Jaffna | 80829 | municipality | 2012 | 199497 |  |
| 6 | Anuradhapura | 50595 | municipality | 2012 | 52547 |  |
| 7 | Trincomalee | 48351 | municipality | 2012 | 82310 |  |
| 8 | Ratnapura | 47105 | municipality | 2012 | 66240 |  |
| 9 | Badulla |  | nan |  | 71625 |  |
| 10 | Kurunegala |  | nan |  | 64123 |  |

**MDV**

| # | name | pop_official | type | year | GHSL 2025 | includes |
|---|---|---|---|---|---|---|
| 1 | Malé | 212138 | city (sum of island/district pops) | 2022 | 229283 |  |
| 2 | Addu City | 25053 | city (sum of island/district pops) | 2022 |  |  |
| 3 | Fuvahmulah | 9177 | city (sum of island/district pops) | 2022 |  |  |

**NPL**

| # | name | pop_official | type | year | GHSL 2025 | includes |
|---|---|---|---|---|---|---|
| 1 | Kathmandu | 2534342 | metro (sum of member cities) | 2021 | 3862697 | Lalitpur; Budhanilkantha; Tarakeshwar; Gokarneshwar; Suryabinayak; Chandragir... |
| 2 | Pokhara | 513504 | metropolitan city | 2021 | 151399 |  |
| 3 | Bharatpur | 369268 | metropolitan city | 2021 | 153049 |  |
| 4 | Birgunj | 272382 | metropolitan city | 2021 | 90237 |  |
| 5 | Biratnagar | 243927 | metropolitan city | 2021 | 987897 |  |
| 6 | Ghorahi | 200530 | sub-metropolitan city | 2021 |  |  |
| 7 | Dhangadhi | 198792 | sub-metropolitan city | 2021 |  |  |
| 8 | Itahari | 197241 | sub-metropolitan city | 2021 |  |  |
| 9 | Janakpur | 194556 | sub-metropolitan city | 2021 |  |  |
| 10 | Butwal | 194335 | sub-metropolitan city | 2021 | 91254 |  |
| 11 | Hetauda | 193576 | sub-metropolitan city | 2021 | 66550 |  |
| 12 | Tulsipur | 179755 | sub-metropolitan city | 2021 | 101378 |  |
| 13 | Dharan | 166531 | sub-metropolitan city | 2021 |  |  |
| 14 | Nepalgunj | 164444 | sub-metropolitan city | 2021 | 87714 |  |
| 15 | Birendranagar | 154886 | municipality | 2021 |  |  |

**PAK**

| # | name | pop_official | type | year | GHSL 2025 | includes |
|---|---|---|---|---|---|---|
| 1 | Karachi | 18868021 | city | 2023 | 21031703 |  |
| 2 | Lahore | 13343403 | metro (sum of member cities) | 2023 | 14305060 | Ferozwala; Kot Abdul Malik |
| 3 | Islamabad | 4466484 | metro (sum of member cities) | 2023 | 4913528 | Rawalpindi |
| 4 | Faisalabad | 3691999 | city | 2023 | 5676793 |  |
| 5 | Gujranwala | 2611449 | metro (sum of member cities) | 2023 | 3108698 | Ludhewala Waraich |
| 6 | Multan | 2215381 | city | 2023 | 2970059 |  |
| 7 | Hyderabad | 2027890 | metro (sum of member cities) | 2023 | 2956488 | Kotri |
| 8 | Peshawar | 1905975 | city | 2023 | 3497359 |  |
| 9 | Quetta | 1565546 | city | 2023 | 969068 |  |
| 10 | Sargodha | 975886 | city | 2023 | 1127651 |  |
| 11 | Sialkot | 911817 | city | 2023 | 1830744 |  |
| 12 | Bahawalpur | 903795 | city | 2023 | 738885 |  |
| 13 | Jhang | 606533 | city | 2023 | 485195 |  |
| 14 | Sheikhupura | 591424 | city | 2023 |  |  |
| 15 | Gujrat | 574240 | city | 2023 | 801914 |  |

