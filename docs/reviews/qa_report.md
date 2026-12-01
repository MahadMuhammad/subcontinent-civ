# Subcontinent Civ: data QA report

> **Historical record (fixed).** Independent data QA of the 2026-11-26 build. The critical issues (C1–C7) and most
> important ones were fixed and re-verified in [`../data_bugfix_log.md`](../data_bugfix_log.md). Numbers below
> describe that build, not the current one.

* **Reviewed build:** `app/public/data/*.json` written 2026-11-26 18:15:22. An earlier 18:01 build was also inspected, and the issues below were re-checked against 18:15.
* **Reviewer:** independent data QA (read-only; the pipeline was not run).
* **Method:** pandas inspection of every app JSON file, cross-checked against `data/interim/*`, `pipeline/rules.py`, `pipeline/advisors.py` and the domain NOTES. Reproduction snippets are inline.
* **Severity:**
  * **Critical:** users will see something false or politically non-neutral.
  * **Important:** misleading, inconsistent or broken in visible places.
  * **Minor:** polish.

---

## CRITICAL

### C1. City citizens, epithets and LQ-based districts sum whole census districts without weighting
* **What:** In `city_details` the location quotients use `np.nansum(D[k2].values[ks_d])`, `citizens_for` uses `np.nansum(D[c].values[ks])`, and `dsum` uses `dw[k]/max(dw[k],1)`, which is always 1. Every census district that touches a city's territory therefore adds its entire workforce, however small the overlap.
* **Evidence:**
  * Chennai's territory touches Vellore at 2.1% population weight. Vellore is the Ambur/Vaniyambadi tannery belt. The result is the epithet **"Leather City: 2.0% of non-farm workers, 4.7×"**. Recomputed for Chennai + Kancheepuram + Thiruvallur only, leather is 0.49% (1.15×), while vehicles are 3.8× and IT 6.1×.
  * Madurai's territory touches Virudhunagar (Sivakasi fireworks, chemicals LQ 36×) at 5.3% weight. The result is **Madurai "Chemical City: 7.1%, 11.8×"**. The same mechanism gives Ujjain and Gaya "Chemical City".
  * The Citizens panel shows Chennai with **25.1% "Farm labourers"** and 10.3% farmers, Kolkata with 25.8% farm labourers, and Delhi with 16.6% farmers. These are the rural workforces of whole neighbouring districts.
* **Fix:** Weight each district's counts by `pop_in_territory / district_pop` before summing (`dw[k] / D.pop_2025[k]`), in the LQ, `citizens_for` and `dsum`. Better still, use the urban-only B-18/PCA rows for India.

### C2. 23 census districts own zero hexes, including Kolkata, Hyderabad, all central Delhi districts, three Karachi districts and Malé
* **What:** `hex_district_assignment` gives each hex to the single district with the largest overlap. Small, dense districts never win a hex.
* **Evidence:** The zero-hex districts are Kolkata (4.50 M people), Hyderabad (3.94 M), Karachi Central (3.82 M), Karachi West, Karachi South, Delhi's South, West, North East, East, North, Central and New Delhi, Chandigarh, Sheohar, Imphal West, Bhaktapur, Malé (the Maldives capital), Daman, Diu, Dadra & Nagar Haveli, Karaikal, Yanam and Mahe.
* **Consequences:**
  * These districts are invisible in every district lens and cannot be clicked.
  * `pop_2025`, `gdp`, `gdp_pc` and `n_hex` are NaN for them.
  * The city "census_districts" for Kolkata are Haora, South 24 Parganas, North 24 Parganas and Hugli. The Kolkata district is missing, which feeds C1. Kolkata's "Steel City" epithet comes from Haora and Hugli.
  * about.md says "Census districts are allocated to hexes by area overlap", so these districts silently disappear.
* **Fix:**
  * Guarantee each district at least one hex: give it its maximum-`frac_of_hex` hex, preferring hexes whose current winner has more than one hex.
  * For city statistics, use the `hex_district_weights` fractions instead of the single winner.

### C3. Siachen Glacier is drawn as sea, and its two in-scope hexes are labelled China
* **Evidence:**
  * Hexes `-63_99`, `-62_99`, `-64_100` and `-63_100` have `water=1`, `terrain="coast"`, `scope=0` and `admin=""`, at mean elevations of 5,270 to 5,570 m. In `grid.parquet` they are `is_water=True` with `land_frac` between 0.007 and 0.17.
  * The two hexes tagged `dispute=B45` (Siachen), `-62_100` and `-61_100`, have **`admin="CHN"`**.
  * `meta.disputes` says Siachen is "Claimed by Pakistan and India", and about.md says "Siachen: claimed by both".
* **Cause:** `pipeline/00_grid.py` derives land from admin-0 polygons. Natural Earth leaves Siachen unassigned, so it becomes water, and the remaining slivers get the nearest admin, which is China.
* **Fix:** Derive land from the NE land or coastline layer, not admin-0. For hexes inside B45, set `admin` to an explicit disputed marker (for example `"DSP"`, or empty with in_scope=1). Do not let them fall back to CHN. Then rebuild hex_terrain for these hexes (they should be snow/glacier).

### C4. China-administered Aksai Chin and Shaksgam carry Indian and Pakistani census districts in the de facto view
* **Evidence:**
  * 111 of the 117 in-scope CHN hexes have a district: **Leh (Ladakh) in 96 hexes**, Shigar/Ghanche/Hunza (PAK) in 10, and Dibang Valley, Tawang, Kurung Kumey and Pithoragarh in 5.
  * In the default worldview, the literacy, religion and sex-ratio lenses paint Aksai Chin as part of Leh district (India's claim). Clicking a hex there opens "Leh (Ladakh), Jammu & Kashmir".
  * This contradicts about.md: "China-administered areas carry terrain data only", and the "takes no side" statement.
* **Cause:** `hex_district_assignment` sorts by `same` country but still falls back to any overlapping district. The datameet 2011 Leh polygon includes Aksai Chin.
* **Fix:** Assign a district only when `district.country == hex.admin`. Alternatively, show it only under the matching worldview.

### C5. GHSL "urban centres" inflate dense-rural towns into megacities
* **Evidence:**
  * Muzaffarpur has `pop=9,755,303` and **size 27**, making it **the 9th-largest city, ahead of Hyderabad**. Its official population is 354,462. It gets zero districts and no epithet.
  * Other examples, as GHSL figure (official): Kozhikode 7.61 M (2.03 M), Kollam 3.46 M (1.11 M), Chavakkad 2.75 M (no official figure), Tamluk 2.45 M, Brahmanbaria 1.95 M (268 k), Kishoreganj 1.51 M (104 k), Mardan 1.29 M (368 k), Kandy 696 k (99 k).
  * 40 cities have a GHSL/official ratio above 3.
  * Phuntsholing (Bhutan) gets the GHSL centre of Jaigaon, India (104 k against an official 27,658).
  * The Diplomatic Advisor's "Largest cities" and the city size, territory radius and district quota all use these numbers.
  * `data/interim/cities/NOTES.md` explicitly says: *"use `pop_official` for city size and `pop_ghsl_2025` only as an urban-footprint measure."* `rules.build_cities` does the opposite.
* **Fix:** In `build_cities`, use the official figure (projected to 2025 if wanted) for `pop` and `size`, and keep GHSL as `pop_urban_region`. At minimum, fall back to official when GHSL/official > 2.5. Drop GHSL matches that are in another country, such as Phuntsholing.

### C6. Port "cargo" figures are capacities, so the busiest-port claim is false
* **Evidence:**
  * `infra/points_ports.parquet` has Paradip `cargo_mt=289.75` (FY2022-23), Kandla 269.1, Chennai 136.0 and Mundra 136.0.
  * Actual FY2022-23 traffic was about 135 Mt for Paradip, about 137 Mt for Deendayal/Kandla and about 49 Mt for Chennai. The values match port **capacity** (MTPA) columns of the Wikipedia list.
  * The Trade Advisor says "Biggest port by cargo: Paradip (290 Mt)". The "Busiest seaports (Mt cargo)" ranking and the Harbor reasons ("Kandla: 269 Mt cargo") repeat the error.
  * Mundra, India's busiest port (about 155 Mt in FY23), is listed with 136.
* **Fix (infra domain):** Re-scrape the traffic column, not capacity. Label the period. Re-check Calcutta (51 Mt) against the Kolkata Dock System plus Haldia.

### C7. Wonders are empty and Spaceports can never be built, while the text claims both
* **Evidence:**
  * `wonders.json` is `[]` because `culture/wonder_candidates.parquet` does not exist. Yet the Cultural Advisor says "66 UNESCO World Heritage Sites… **each one is a Wonder on this map**", and about.md describes Wonders.
  * The Holy Wonder +2 Faith is never applied.
  * `rules.py:513` reads `culture/points_space.parquet`, but the culture domain wrote `points_space_science.parquet`. No Spaceport is ever awarded (Sriharikota, Thumba).
* **Caution:** `points_space_science` also contains observatories (Jantar Mantar), nuclear test sites (Pokhran, Chagai) and nuclear plants. Simply renaming the path would hand Jaipur and Delhi a "Spaceport".
* **Fix:**
  * Make the build fail, or at least warn, when wonders are empty.
  * Read `points_space_science` filtered to `kind == "launch_site"`.
  * Until wonders exist, change the advisor sentence.

---

## IMPORTANT

### I1. Bangladesh sector columns are shares stored in count columns, producing shares up to 13.5
* **What:** In `districts/rest`, `emp_agriculture/industry/services` have unit "share of employed 0-1" (BGD only). In `districts/india`, the same `emp_agriculture` column holds **persons**.
* **Consequences:**
  * `build_districts` computes `share_industry` with a maximum of **7.01** and `share_services` with a maximum of **13.49** (formatted as %).
  * The BGD city Citizens are unweighted averages of district shares.
  * columns.json labels `emp_agriculture` as persons (India first wins in `dom.setdefault`) but `emp_industry` as share.
* **Fix:** Rename the BGD columns to `x_share_agriculture/...`, or convert them to counts with `workers_total`. Never mix units in one column.

### I2. columns.json loses hex metadata and has wrong formats
* **What:** In `build_coldict`, the district loop `out[c].update(...)` overwrites the HEX_COLS labels for columns present in both tables.
* **Wrong entries:**
  * `gdp`: label "Gdp", unit "".
  * `elev`: "Elev", float1.
  * `hazard`: "Hazard".
  * `density`: "Density", unit "".
  * `crop_value`: format **float1**, should be usd.
  * `shdi`: float1, which shows 0.7 instead of 0.674.
* **Other formats:**
  * `rel_year` has format **share**, so 2011 renders as "201100%".
  * `x_disputed` (bool) is float1.
* **Attribution:** `pop_total` says "Total population, Census 2011 PCA" with India-only sources, even though it holds Pakistan 2023, Bangladesh 2022, Nepal 2021, Sri Lanka 2024, Bhutan 2017 and Maldives 2022 figures. The same applies to literacy and religion (first file wins).
* **Fix:** Merge HEX_COLS last for hex columns. Union `sources` across domains. Use `years_by_country` for the description. Force `rel_year` to "year".

### I3. Many source citations are broken or missing
* **Broken ids:** 9 lens source ids are not in sources.json: `esa_worldcover`, `worldclim`, `copernicus_dem`, `mapspam`, `overture`, `worldpop`, `kummu_gdp`, `worldbank_wdi`, `wdpa`. The registry has `esa_worldcover_2021`, `worldclim_2_1`, `copernicus_dem_glo90`, `mapspam2010`, `overture_2026_11`, `worldpop_r2025a`, `kummu_gdppc_v4`, `wb_wdi` and `wdpa_2026_11`.
* **Missing sources:**
  * 18 of 37 lenses have `sources: []`: all yields, religion, literacy, sex ratio, urban, electricity, lights, hazard, quakes, cyclones and language.
  * 90 of 306 columns have none.
  * No feature layer has a `sources` field.
* **Why it matters:** CONTRACT says "Every number shown in the app must trace to an id", and about.md claims "Every number traces to a source".
* **Fix:** Fix the ids in `build_lenses`. Add sources to HEX_COLS and the feature `defs`. Add a build assertion that every cited id exists.

### I4. Resource thresholds make several resources impossible and misplace others
* **Never assigned:**
  * **Spices:** per-hex maximum is 2,173 ha of pepper against a 4,000 ha threshold. Kerala and Sri Lanka have no spices.
  * **Dates:** PAK maximum is 152 ha against 800.
  * **Mangoes:** maximum is 2,132 ha against 4,000.
* **Pakistan has zero Wheat hexes** despite 24.1 Mt in the data. The per-hex maximum is 127,756 t against a 120,000 t threshold, and Cattle outscores it. Ludhiana, the Indian Punjab wheat bowl, gets no resource. Wheat appears on only 44 hexes, all in Indian Punjab and Haryana.
* **Bangladesh:** "Sheep" on 104 hexes, which are actually goats (`lv_goats` up to 498 k per hex). **Jute appears on only 4 BGD hexes**, although BGD has 642 k ha of jute, the most in the world.
* **Sugar:** only 5 hexes.
* **Also:** The resources lens cites missing ids (I3).
* **Fix:** Set thresholds per resource as a regional percentile (for example the top 3% of hexes by that crop's share of hex value). Rename "Sheep" to "Goats & sheep". Rebalance the priority bonus so luxuries win over generic livestock.

### I5. The epithet rule favours niche industries over a city's identity
* **What:** The highest LQ wins with only a 2% share, and an LQ epithet always beats a famous Holy Site.
* **Examples:**
  * Amritsar is "Government Town" (Harmandir Sahib, 87 editions).
  * Madurai and Ujjain are "Chemical City", and Gaya is "Chemical City" (Bodh Gaya).
  * Puri is "Tourist Town", Varanasi "Textile City", Haridwar "Electronics City" and Ajmer "Kiln Town".
  * Kolkata is "Steel City" (see C1/C2).
* **Distribution:** 47 Mining Towns and 41 Kiln Towns.
* **Also:** about.md cites "Glass & Ceramics City (Firozabad)", but the epithet is now "Glass City".
* **Fix:**
  * Rank by `share × log(LQ)` with a share of at least 5%.
  * Let a Holy Site above 40 editions or a WHS override an LQ below 3.
  * Apply after C1.

### I6. The Industry Advisor headlines obscure towns
* **What:** `advisors.py:175` filters on `"employ" in epithet_why`. The new epithet text ("Basic metals: 6.3% of non-farm workers…") no longer contains "employ".
* **Evidence:** The headline cities are now Kolhapur, Sangli-Miraj & Kupwad and Vapi ("Merchant City"), and Tirupati, instead of Kolkata, Mumbai, Bengaluru and Chennai.
* **Fix:** Filter on epithet type, or on "non-farm workers".

### I7. Faith rewards OpenStreetMap mapping density, not holiness
* **Evidence:**
  * The top Faith hex is Karachi with **10**, from 1,784 OSM worship POIs and a top site of only 17 editions.
  * Harmandir Sahib (Amritsar) scores **5**, Varanasi 6, Bodh Gaya 6, Lumbini 5, Tirupati 4 and Haridwar 2.
  * The Holy Wonder +2 is never applied (C7).
* **Fix:** Add `round(log2(sitelinks/10))` for the top site, or cap the worship term at about 4, and restore the wonders.

### I8. Worldview problems: Kalapani is missing and unrelated border hexes flip
* **Kalapani:** The only B88 hex (`-29_67`) is `admin=CHN` and `pov_npl=CHN`. Nepal's worldview therefore shows **no** Kalapani, Lipulekh or Limpiyadhura claim, although about.md lists it. `meta.disputes` names it "Near Om Parvat" (60 km²), not Kalapani.
* **Other flips:** In every worldview about 21 unrelated hexes change owner because `admin` and the NE POV layers are generalised differently: PAK→AFG 3, BGD→IND 5, IND→BGD 4, IND→NPL 5, IND→MMR 1, BTN→CHN 1, NPL→CHN 1. For example, `-96_78` (Pakistan) becomes Afghanistan under India's view.
* **Fix:**
  * Build `pov_*` as "admin, overridden only inside dispute polygons claimed by that POV".
  * Give the Kalapani dispute the NE name "Kalapani" and force at least one hex to IND/NPL.

### I9. Cross-border population is counted to the wrong country (Bhutan +30%)
* **Evidence:**
  * Bhutan is shown with **1.03 M people**, against roughly 0.78 M in 2025 (PHCB 2017: 727 k).
  * Samtse has `pop_2025` 166 k against a census 63 k, Chhukha 157 k against 69 k, and Samdrup Jongkhar 91 k against 35 k. These are Indian Duars/Assam pixels in border hexes.
  * Bhutan GDP comes to $18.6 B PPP (roughly $11 to 13 B is expected).
  * The same leakage affects Nepal's Terai border hexes. Araria and Kishanganj also look inflated (Kishanganj 3.11 M against 1.69 M in 2011).
* **Fix (people domain):** `hex_people` sums "any country raster". Instead, split each hex's population by pixel country and attribute only the admin country's share; `pop_other_country_share` already exists for this.

### I10. Mumbai is badly under-populated in the hex data
* **Evidence:**
  * Mumbai territory has `pop_territory` 12.7 M against GHSL 20.45 M and MMR about 26 M.
  * The Mumbai City district hex (`-34_-6`) has 0.71 M against a census 3.09 M (2011). Mumbai Suburban comes to 3.9 M against 9.36 M.
  * As a result Mumbai's GDP is $344 B, ranking **5th behind Hyderabad ($492 B)** in "Largest city economies". Delhi is $1,008 B because its 29-hex territory holds 42.9 M people.
* **Fix:** Check the WorldPop coastal and land-mask handling, or use GHSL-POP for coastal metro hexes. Consider capping the territory radius by the GHSL footprint so city GDP compares urban areas.

### I11. "Poorest districts" are actually Himalayan GDP-downscaling artefacts
* **Evidence:** The Economic Advisor's poorest districts are **Chamba ($1,830)** and **Kullu ($2,358)** in Himachal Pradesh. Their SHDI is 0.759, above the region's median, and HP per-capita income is above the Indian average. Bihar districts (Araria $3,563, SHDI 0.614) look richer.
* **Cause:** The Kummu GDP grid in the mountains, combined with whole-hex district assignment.
* **Fix:** Rank on district-level official or Kummu admin-2 GDP per capita, or drop districts with fewer than 3 hexes or a pop ratio outside 0.7 to 1.5.

### I12. The atolls are grassland with no food
* **Evidence:**
  * All 86 Maldives hexes and all 11 Lakshadweep hexes are `terrain=grassland`, `feature=none` and **food 0**.
  * Maldives totals food 0 and gold 7. The Maldives appears as about 30,000 km² of farmland, and fisheries are ignored.
* **Fix:** For `forced_island` hexes with land_frac below about 0.1, set terrain to coast, feature reef where `has_reef` is true, and food 1 to 2. Alternatively, treat them as coast tiles with a city.

### I13. The 2004 tsunami death toll is far too low
* **Evidence:** `disasters_notable.json` gives "2004 Indian Ocean earthquake and tsunami: 9,831 deaths at run-up locations". The regional toll was about 52,000 (Sri Lanka about 35,000, India about 16,000 including the Andamans, Maldives about 100). It would rank about 8th but is missing from "Deadliest disasters since 1900".
* **Fix (hazards domain):** Use the NCEI event-level deaths, or the Wikipedia country totals.

### I14. Five capitals have population 0 and the text shows "nan"
* **Zero population:** Leh, Kohima, Kavaratti, Godawari and Deukhuri have `pop=0`, size 1 and `pop_source="Census (nan)"`. Kohima's 2011 population was about 99 k, Leh about 31 k and Kavaratti 11 k.
* **"nan" in text:** Karachi's Harbor reason and epithet_why read "Karachi — 65 Mt cargo **(nan)**".
* **Fix:**
  * Fill official populations in the cities domain.
  * In `rules.py`, omit the period when `cargo_period` is NaN.
  * Format `pop_source` as "no population data".

### I15. Coverage holes outside India
* **No citizens:** All Pakistan (123), Nepal (28), Sri Lanka (10), Bhutan (5) and Maldives (3) cities have empty `citizens`. Pakistan and Sri Lanka have `workers_total`, and Pakistan has `w_cultivators`.
* **Bhutan districts:** only population. Literacy, sex ratio and religion are NaN, so every People lens is blank there.
* **Language lens:** `lang_main` is blank for Pakistan (the 2023 census has mother tongue), Bangladesh, Sri Lanka and Maldives. Only the top 20 languages get colours, so Khasi, Garo, Bodo, Gondi, Bhojpuri, Kinnauri and other districts appear uncoloured.
* **Fix:** Use a generic Agriculture / Non-agriculture citizens view from `w_cultivators` and `workers_total`. Add all language categories (with an "other" colour). Note the Bhutan gap in the lens description.

### I16. Puducherry, Daman and 15 other cities are hidden by a neighbour in the same hex
* **Puducherry:** The GHSL primary match went to Ozhukarai (1.06 M), a suburb. The UT capital Puducherry shows the census 244 k and shares hex `25_-52`, where Ozhukarai holds the `city` slot.
* **Daman:** The UT capital is hidden behind Vapi in `-38_3`.
* **Overall:** 17 cities share a hex with a bigger city.
* **Fix:** Prefer capitals when assigning the `city` slot and the GHSL primary.

### I17. Some city centres sit in another country or at sea
* **Wrong country:** Balurghat and Bangaon (India) have centre hexes administered by Bangladesh. Nepalgunj (Nepal) has a centre hex administered by India. Each city force-owns that foreign hex (`owner[i]` is set unconditionally): 8 hexes owned outside the city's own country.
* **At sea:** Kollam, Visakhapatnam, Mangalore, Udupi and Valsad have their centre on a water hex.
* **Fix:** Snap each city to the nearest land hex of its own country.

### I18. North Sentinel Island is ranked as a "military area"
* **Evidence:** The Military Advisor's "Largest mapped military areas" ranks **North Sentinel Social Isolate (307.6 km², OSM `military_danger_area`)** second. It is a protected tribal reserve.
* **Fix:** Exclude `danger_area`.

### I19. Advisor wording and classification errors
* "5,681 **Films**, 4,726 **Statesmans**": wrong plurals.
* **The Buddha** is classed as "Writer", "b. -500" (should be Prophet, c. 5th century BCE). Nagarjuna is also "Writer". **Manmohan Singh** (Prime Minister) is classed as "Scientist".
* "Most productive farm hexes" rows are named "tropical_fruit hex" and "banana hex": raw keys with no place name.
* Power stations appear in raw GPPD capitals ("VINDH_CHAL STPS"). The "440 GW… Solar 33 GW" figures come from GPPD 2021, while India alone had over 100 GW of solar in 2025. Label the vintage.
* Srinagar's Holy Site lists **Roza Bal as "Hindu"**; it is a Muslim shrine. The Babri Masjid is listed as a renowned site with no "(demolished 1992)" note.
* Disaster insights repeat the year and death count ("1970 — 1970 Bhola cyclone: 300,000 deaths. … 300,000 deaths …") and expose internal IDs ("IBTrACS storm 1970312N12086").

### I20. The hazard score saturates at 100
* **Evidence:** 145 land hexes score exactly 100, and 7 districts tie at 100 in "Most disaster-exposed districts" (Ramechhap, Galle, Matara, Batticaloa, Hambantota, Kanniyakumari…).
* **Fix:** Use a percentile scale without clipping, or show the components.

---

## MINOR

* **M1. Inconsistent admin1 names:**
  * Cities use "K.P." (Bannu, Haripur, Shergarh, Timergara), "Delhi" and "Sudurpashchim". Districts use "Khyber Pakhtunkhwa", "NCT of Delhi" and "Sudur Paschim".
  * Inaruwa has admin1 "Bhojpur"; it is in Sunsari, Koshi.
  * India districts use 2011 states (Hyderabad: Andhra Pradesh; Leh: Jammu & Kashmir) while cities use current ones (Telangana, Ladakh). Add an `admin1_current` column.
* **M2. Sri Lanka's capital:** `COUNTRIES.LKA.capital` is Sri Jayawardenepura Kotte, but Colombo carries `capital="national"`, with Kotte folded into its `includes`. Mention Kotte in the epithet.
* **M3. Peaks:** The Everest summit hex (`7_53`) is CHN and out of scope; Nepal's highest hex is 8,240 m. The K2 hex is CHN (Shaksgam). Natural Wonders need a "border summit" rule so Nepal gets Everest.
* **M4. Feature layers:**
  * Mines: 1,460 of 2,500 unnamed, 1,432 without commodity, mixed case ("coal"/"Iron"/"iron_ore"), 74 duplicate "Plant at Dhaka"-style entries, and an arbitrary cap with no sort.
  * Non-Latin names: 59 in protected areas (e.g. "صحرائے چولستان پناہ گاہ"), 53 in military, 7 in power.
  * 77 duplicate tsunami entries.
* **M5. Licensing:** WorldClim, HydroSHEDS, WDPA, Meta RWI (CC BY-NC) and DFO are non-commercial only. about.md should state that the app is non-commercial.
* **M6. Maldives sex ratio:** Kaafu is 236 F per 1000 M and Vaavu 420 (resort and migrant workers). Add a lens note; the Sex ratio lens is saturated for the Maldives.
* **M7. Ranking rows:** Rows read "1970 1970 Bhola cyclone". The Disputed-areas ranking has no refs, and its table is "hex".
* **M8. Cities:**
  * Rawalpindi is not a city (it is folded into Islamabad); search should index `includes`.
  * Pokhara's GHSL figure (151 k) is far below the official 513 k, so official should be used when GHSL is smaller.
  * Kotte, Howrah, Noida and Gurugram exist only inside `includes`.
* **M9. about.md promises features that are missing:** Wonders, Spaceport, Kalapani hatching and Siachen (C3, C7, I8).
* **M10. Mixed vintages:** Dhaka airport passengers are from 2018 and Colombo port cargo from 2019, against India FY2025-26. Show years in the ranking rows. `meta.features.none.name` is the string "None".
* **M11. Religion intro:** "home to a third of the world's Muslims": 560 M out of about 2.0 B is about 28%, so say "over a quarter".
* **M12. Literacy rankings mix definitions:** Sri Lanka 2024 is age 10+ ("literate in at least one language", all at 98 to 99%), India 2011 is 7+. Show year and definition in the rows, or rank within country.
* **M13. Contract gaps:** `data/interim/culture/` has no NOTES.md or columns.json, and `data/interim/hazards/` has no NOTES.md, both required by CONTRACT.

---

## Spot checks that PASSED (sample of 45)

**Cities and capitals**
* Kolkata UA 2011: 14,057,991 ✓
* Chennai UA: 8,653,521 ✓
* Bengaluru UA: 8,520,435 ✓
* Hyderabad UA: 7,677,018 ✓
* Karachi 2023: 18,868,021 ✓
* Thimphu thromde: 114,551 ✓
* Malé 2022: 211,908 ✓
* GHSL ordering Dhaka > Delhi > Kolkata > Karachi > Mumbai is consistent with the 2025 UN degree-of-urbanisation ranking ✓
* All 7 national capitals flagged correctly ✓
* All Pakistani and Bangladeshi provincial and divisional capitals ✓
* Lumbini (Deukhuri) and Sudurpashchim (Godawari) capitals ✓

**District census values**
* Kolkata: Hindu 76.5%, Muslim 20.6%, literacy 86.3, sex ratio 908 ✓
* Mumbai City: Muslim 25.1% ✓
* Serchhip literacy 97.9 ✓
* Alirajpur literacy 36.1 (lowest in India) ✓
* Mahe sex ratio 1184 ✓
* Daman sex ratio 534 ✓
* Jhajjar sex ratio 862 ✓
* Tawang sex ratio 714 ✓
* Kargil: Muslim 76.9%, Buddhist 14.3% ✓
* Leh: Buddhist 66.4% ✓
* Malappuram: Muslim 70.2% ✓
* Tarn Taran: Sikh 93.3% ✓
* Tharparkar: Hindu 45.6% ✓
* Rangamati: Buddhist 57.3% ✓
* Kathmandu: Buddhist 16.3% ✓
* Jaffna: Hindu 82% ✓
* Lahore 2023: 13,004,135 ✓
* Dhaka 2022: 14,734,701 ✓
* Nepal national religion validation in NOTES ✓
* District counts: 640/156/64/77/25/20/21 ✓

**Terrain**
* Thar (Jaisalmer) desert, 186 mm ✓
* Rann of Kutch desert + marsh ✓
* Sundarbans (India and Bangladesh) mangrove ✓
* Agumbe jungle, 6,076 mm ✓
* Leh, Kargil, Dras and Spiti tundra/mountains ✓
* Kanchenjunga snow/glacier at 8,543 m ✓
* Cherrapunji/Mawsynram are the wettest hexes (7,283 mm) ✓
* Hottest hex 46 °C at Jacobabad/Sibi ✓

**Resources**
* Assam tea (76 Tea hexes) ✓
* Munnar, Nuwara Eliya and Hatton tea ✓
* Jharia, Talcher and Neyveli coal ✓
* Bailadila iron ✓
* Coorg coffee region (81 Karnataka Coffee hexes) ✓
* Gujarat salt ✓
* Gujarat/Punjab cotton ✓

**Infrastructure and people**
* Largest power plants Vindhyachal 4,760 MW and Mundra 4,620 MW ✓
* Busiest airport DEL 78.7 M ✓
* Bhola 1970 tops the deadliest disasters in the 18:15 build ✓
* Great People birthplaces: Gandhi in Porbandar, Tagore in Kolkata, Jinnah in Karachi, Guru Nanak in Nankana Sahib, Akbar in Umarkot ✓

**Disputes**
* Disputed-area worldviews for J&K (306 hexes), GB+AJK (227), Aksai Chin+Shaksgam (109), Arunachal (203) and Junagadh (33) flip correctly ✓
