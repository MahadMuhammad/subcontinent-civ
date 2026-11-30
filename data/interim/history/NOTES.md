# History domain (Eras lens) — NOTES

Scripts: `pipeline/70_history/` (run in order `01_fetch.py`, `02_eras.py`, `03_polities.py`,
`04_timeline.py`, `05_checks.py`, `06_docs.py`; config in `hist_config.py`, curated content in
`polities_curated.py` and `timeline_events.py`, API helpers in `wiki.py`). Sources:
`pipeline/sources/history.json`.

## Outputs
| file | what |
|---|---|
| `hex_eras.parquet` | `hex_id` + one column `y_<year>` per snapshot (negative = BCE) holding a `polity_id` or null, for all 31,443 grid hexes |
| `hex_eras_source.parquet` | `hex_id` + `s_<year>`: provenance code of each assignment (Cliopatria, coastal snap, rule, override, manual, historical-basemaps fill) |
| `polities.parquet` | one row per polity_id appearing in any snapshot: years, type, capital (+coords), Wikidata QID, summary, rulers_json, impact, colour, sources, extent stats |
| `timeline.json` | key events prehistory–2024 with kind, countries, lon/lat, hex_id, polity at that time, Wikipedia URL/QID |
| `eras_coverage.json` | per-snapshot coverage stats and provenance counts |
| `spot_checks.json` | the spot checks listed below |
| `columns.json` | column dictionary |
| `_polity_names.parquet` | (internal) Cliopatria names/QIDs/years per polity_id |

## Snapshot years (33)
−2200, −1000, −500, −320, −250, −100, 150, 400, 500, 640, 800, 900, 1000, 1100, 1200, 1300, 1400, 1500,
1550, 1600, 1650, 1700, 1760, 1800, 1830, 1850, 1900, 1946, 1950, 1965, 1972, 1975, 2024.

Deviations from the suggested list, and why:
* **−2200 instead of −2500**: Cliopatria (following Seshat) only gives the Indus civilisation its full urban
  extent (~755,000 km²) from 2300 BCE; at 2500 BCE its polygon is a 40,000 km² "pre-urban" core. −2200 lies
  inside the conventional Mature Harappan phase (c. 2600–1900 BCE) under every chronology.
* **−1500 dropped**: no polity polygons exist anywhere in the region between 1700 and 600 BCE in Cliopatria;
  historical-basemaps' −1500 and −1000 layers are identical ethnolinguistic blobs. Only **−1000** is kept, showing
  the "Vedic culture" and "Gandhara grave culture" areas as *cultural* extents (type `culture`).
* Added 500 (Huna/Hephthalite invasions), 900, 1100, 1550 (Sur Empire), 1650 / 1830 / 1965 / 1975 (to match the
  requested spot checks) and 1972 (Bangladesh).

## Method
1. **Cliopatria** (Seshat, CC BY 4.0; `cliopatria.geojson`, 13,246 rows, 3,803 inside the grid bbox) is the
   primary source. For each snapshot year, rows with `Type == POLITY` and `FromYear <= year <= ToYear` are used;
   `RELATION` rows (alliances/vassalage overlays) are ignored. Aggregate rows whose name is in parentheses, e.g.
   "(Delhi Sultanate)" or "(British Empire)", are only used where none of their component rows covers a hex (in
   practice they never had to be). A hex gets the polity whose polygon contains the hex **centre** (polygons
   reprojected to the grid's Albers CRS).
   *Overlaps*: where polygons of different polities overlap (only 1–13 hexes per snapshot: e.g. the Company's
   Calcutta or Danish Serampore inside Nawabi Bengal in 1760), the **smallest** polygon wins, i.e. the more specific
   enclave, rather than the largest — otherwise enclaves vanish.
2. **Coastal snap**: land hexes (land_frac > 0) whose centre lies offshore take the nearest polygon within 12 km.
3. **Polity ids**: Cliopatria names are mapped to stable `polity_id`s in `hist_config.CLIO_MAP`. Several names can
   share one id where historians treat them as one state: the Mamluk, Khalji, Tughlaq, Sayyid and Lodi dynasties
   → `delhi_sultanate`; Kushan / Western / Eastern Kushans → `kushan`; Haryanka/Shaishunaga Magadha → `magadha`;
   Portuguese Empire/Colonies/Estado Novo/"Spanish Empire" (1580–1640 Iberian Union) in India → `portuguese_india`;
   Burma/Union of Myanmar → `myanmar`, etc. Names not listed (neighbour polities only) get a slug of their name.
4. **Re-labelling rules** (documented corrections of Cliopatria lumping):
   * Sri Lanka: Cliopatria shows the whole island as Portuguese (1550–1658), Dutch (1659–1795) and then as part of the
     "British East India Company"/"British Raj" polygons (1815–1947). Ceylon was a separate Crown colony from 1802, so
     those hexes become `british_ceylon`; VOC hexes in Sri Lanka become `dutch_ceylon`; Portuguese/Spanish hexes
     `portuguese_ceylon`. The **Kingdom of Kandy** (independent 1469–1815) is overlaid inside Sri Lanka for 1600–1800
     from historical-basemaps' "Kandy" polygons (1650/1700/1783/1800 layers).
   * Nepal before unification: Cliopatria labels most of present-day Nepal "Gorkha Kingdom" from 1588. Before 1768
     only hexes within 35 km of Gorkha town keep `gorkha`; the rest become `nepal_principalities` (Baise/Chaubisi
     hill states). The Kathmandu Valley stays `nepal_malla` (Cliopatria "Kathmandu").
   * **Bangladesh 1972**: Cliopatria starts Bangladesh in 1973; in the 1972 snapshot hexes in present-day Bangladesh
     labelled Pakistan become `bangladesh` (independence 16 Dec 1971).
5. **Manual layers** for polities missing from both datasets:
   * **Ahom kingdom** (1228–1826): built from 2011 Assam districts (dominant district per hex, from the districts
     domain): 1300–1400 Sivasagar, Dibrugarh, Jorhat (Charaideo region); 1500 + Golaghat; 1550–1650 + Tinsukia,
     Lakhimpur, Dhemaji, Sonitpur, Nagaon, Morigaon, Darrang, Udalguri (after the 1523 annexation of the Chutia
     kingdom); 1700–1800 + Kamrup, Kamrup Metropolitan, Nalbari, Baksa (to the Manas river after 1682). Only fills hexes
     Cliopatria leaves empty. A rough approximation (no hill tracts, no Barak valley).
   * **Maldives**: neither source covers the atolls. All MDV hexes are `maldives_sultanate` from 1153 (traditional
     date of conversion to Islam; British protected state 1887–1965) and `maldives` (republic) from 1968. Earlier
     snapshots are left empty (the Buddhist-era kingdom is poorly documented).
6. **historical-basemaps fill** (aourednik, GPL-3; precision flagged by the author as approximate): only for hexes
   still empty, only for allow-listed names that denote a real polity missing from that Cliopatria snapshot, and only
   inside the polity's historical date window (`hist_config.BASEMAP_FILL`, `POLITY_WINDOWS`). This adds e.g. Rajput
   states (800–1800), Hindu Shahis (900), Eastern Gangas (900–1000), Kalachuris of Tripuri, Somavamshis, Gajapatis
   (1500), Vijayanagara's Aravidu phase (1600), Travancore/Cochin/Kalhora Sindh (1760), Sikkim (1830), Zhangzhung
   (−320 to −100) and the −1000 cultural areas. Generic or ethnolinguistic labels ("Hindu kingdoms", "Islamic states",
   "Dravidians", "Iron Age megalith cultures", "Austro-Asiatic rice cultures"…) were **not** used: those hexes stay
   empty rather than carry a misleading label.
7. **Polities** (`03_polities.py`): 103 major polities have curated entries (`polities_curated.py`): neutral 2–4
   sentence summary, 3–10 notable rulers with reign and a one-line note (QIDs resolved from their Wikipedia titles),
   world impact, capital and coordinates, colour. Others (mostly neighbour states) get the first sentences of their
   Wikipedia lead (marked `summary_source = wikipedia_extract`) and Wikidata capital (P36/P625). Colours: curated for
   major polities (e.g. Mughal green, British pinks, India saffron); others assigned greedily so that polities that
   border each other in any snapshot differ by CIE-Lab ΔE ≥ ~12 where possible.
8. **Timeline** (`timeline_events.py` → `timeline.json`): 167 events from Mehrgarh to 2024 across all seven
   countries, each tied to a Wikipedia article (URL + QID resolved), with coordinates where meaningful and the polity
   ruling that hex at the time.

## Coverage per snapshot (in-scope hexes = land/disputed hexes of the 7 countries)
<!-- COVERAGE -->
| year | in-scope hexes assigned | % | polities (in scope) | largest | provenance (in scope) |
|---:|---:|---:|---:|---|---|
| -2200 | 2,330 / 13,142 | 18 | 1 | Indus Valley (Harappan) Civilisation 2330 | clio 2168, clio_snap 162 |
| -1000 | 3,183 / 13,142 | 24 | 2 | Vedic culture (approximate cultural extent) 2878, Gandhara grave culture (archaeological) 305 | hbm 3183 |
| -500 | 1,990 / 13,142 | 15 | 14 | Achaemenid Empire 1557, Magadha (Haryanka and Shaishunaga dynasties) 126, Janapada of Pañcāla 29 | clio 1769, clio_snap 221 |
| -320 | 7,718 / 13,142 | 59 | 4 | Nanda Empire 4225, Macedonian Empire (Alexander) 2470, Zhangzhung 852 | clio 6498, hbm 1023, clio_snap 197 |
| -250 | 12,175 / 13,142 | 93 | 7 | Maurya Empire 11238, Zhangzhung 461, Anuradhapura Kingdom 213 | clio 11553, hbm 461, clio_snap 161 |
| -100 | 8,293 / 13,142 | 63 | 10 | Shunga Empire 3236, Satavahana Empire 1967, Indo-Greek Kingdoms 1787 | clio 7477, hbm 523, clio_snap 293 |
| 150 | 8,685 / 13,142 | 66 | 9 | Kushan Empire 3914, Satavahana Empire 1804, Western Satraps (Western Kshatrapas) 1787 | clio 8474, clio_snap 211 |
| 400 | 11,210 / 13,142 | 85 | 10 | Gupta Empire 5864, Western Satraps (Western Kshatrapas) 1469, Vakataka dynasty 1109 | clio 10882, clio_snap 328 |
| 500 | 10,946 / 13,142 | 83 | 10 | Hephthalites and Alchon Huns 3639, Gupta Empire 2991, Vakataka dynasty 1980 | clio 10606, clio_snap 340 |
| 640 | 8,943 / 13,142 | 68 | 13 | Harsha's empire (Pushyabhuti dynasty) 2922, Chalukyas of Badami 2713, Sasanian Empire 645 | clio 8506, clio_snap 437 |
| 800 | 9,467 / 13,142 | 72 | 13 | Rashtrakuta dynasty 2676, Gurjara-Pratihara dynasty 1872, Pala Empire 1493 | clio 8907, clio_snap 457, hbm 103 |
| 900 | 10,225 / 13,142 | 78 | 17 | Rashtrakuta dynasty 2330, Gurjara-Pratihara dynasty 1914, Samanid Empire 1374 | clio 8725, hbm 1075, clio_snap 425 |
| 1000 | 11,861 / 13,142 | 90 | 18 | Western Chalukya Empire (Chalukyas of Kalyani) 2224, Rajput states (various) 1739, Ghaznavid Empire 1176 | clio 9349, hbm 2093, clio_snap 419 |
| 1100 | 11,757 / 13,142 | 89 | 20 | Ghaznavid Empire 2076, Western Chalukya Empire (Chalukyas of Kalyani) 1775, Chola Empire 1265 | clio 11131, clio_snap 419, hbm 207 |
| 1200 | 11,517 / 13,142 | 88 | 21 | Ghurid dynasty 2101, Seuna (Yadava) dynasty 1325, Sena dynasty 785 | clio 10172, hbm 769, clio_snap 490, maldives 86 |
| 1300 | 9,399 / 13,142 | 72 | 17 | Delhi Sultanate 2565, Seuna (Yadava) dynasty 1456, Ilkhanate 1258 | clio 8859, clio_snap 429, maldives 86, ahom 25 |
| 1400 | 8,477 / 13,142 | 65 | 17 | Timurid Empire 1392, Bahmani Sultanate 1340, Delhi Sultanate 1297 | clio 7877, clio_snap 489, maldives 86, ahom 25 |
| 1500 | 8,802 / 13,142 | 67 | 22 | Vijayanagara Empire 1536, Delhi Sultanate 1381, Rajput states (various) 1184 | clio 6798, hbm 1394, clio_snap 490, maldives 86, ahom 34 |
| 1550 | 8,312 / 13,142 | 63 | 23 | Sur Empire 3833, Vijayanagara Empire 976, Rajput states (various) 563 | clio 7020, hbm 563, clio_snap 510, ahom 103, maldives 86, rule 30 |
| 1600 | 11,204 / 13,142 | 85 | 24 | Mughal Empire 7439, Bijapur Sultanate (Adil Shahi) 752, Safavid Iran 593 | clio 9653, hbm 499, rule 453, clio_snap 343, ahom 103, maldives 86, kandy 67 |
| 1650 | 11,258 / 13,142 | 86 | 24 | Mughal Empire 7478, Bijapur Sultanate (Adil Shahi) 978, Golconda Sultanate (Qutb Shahi) 595 | clio 10134, rule 512, clio_snap 360, ahom 99, maldives 86, kandy 67 |
| 1700 | 12,463 / 13,142 | 95 | 21 | Mughal Empire 10160, Safavid Iran 593, Hill principalities of Nepal (Baise and Chaubisi rajyas) 414 | clio 11454, rule 497, clio_snap 240, ahom 119, maldives 86, kandy 67 |
| 1760 | 11,029 / 13,142 | 84 | 30 | Maratha Empire (Maratha Confederacy) 3044, Durrani Empire 1667, Mughal Empire 1638 | clio 9241, clio_snap 607, rule 510, hbm 399, ahom 119, maldives 86, kandy 67 |
| 1800 | 12,415 / 13,142 | 94 | 20 | Maratha Empire (Maratha Confederacy) 3408, East India Company (English/British) 2823, Durrani Empire 2759 | clio 11542, clio_snap 351, hbm 253, ahom 116, maldives 86, kandy 67 |
| 1830 | 12,814 / 13,142 | 98 | 16 | East India Company (English/British) 8766, Talpur dynasty (Sindh) 1549, Sikh Empire 727 | clio 12279, clio_snap 221, rule 213, maldives 86, hbm 15 |
| 1850 | 12,971 / 13,142 | 99 | 14 | East India Company (English/British) 11205, Jammu and Kashmir (princely state) 511, Kingdom of Nepal 423 | clio 12514, rule 213, clio_snap 158, maldives 86 |
| 1900 | 13,005 / 13,142 | 99 | 10 | British Raj 11967, Kingdom of Nepal 419, British Ceylon 213 | clio 12547, rule 213, clio_snap 159, maldives 86 |
| 1946 | 13,050 / 13,142 | 99 | 11 | British Raj 12034, Kingdom of Nepal 419, British Ceylon 213 | clio 12630, rule 213, clio_snap 121, maldives 86 |
| 1950 | 13,051 / 13,142 | 99 | 13 | Republic of India 9065, Pakistan 2965, Kingdom of Nepal 419 | clio 12834, clio_snap 131, maldives 86 |
| 1965 | 13,119 / 13,142 | 100 | 10 | Republic of India 9184, Pakistan 2956, Kingdom of Nepal 419 | clio 12953, maldives 86, clio_snap 80 |
| 1972 | 13,119 / 13,142 | 100 | 11 | Republic of India 9184, Pakistan 2551, Kingdom of Nepal 419 | clio 12561, bgd1972 405, maldives 86, clio_snap 67 |
| 1975 | 13,119 / 13,142 | 100 | 11 | Republic of India 9184, Pakistan 2537, Bangladesh 419 | clio 12952, maldives 86, clio_snap 81 |
| 2024 | 13,119 / 13,142 | 100 | 11 | Republic of India 9190, Pakistan 2535, Bangladesh 419 | clio 12957, maldives 86, clio_snap 76 |
<!-- /COVERAGE -->
Empty in-scope hexes are mostly genuine gaps in the sources: stateless or poorly documented areas (forest and hill
tracts of central and north-east India, the Himalaya, the Thar), not "terra nullius". Before c. 1600 large parts of
the Deccan plateau, Odisha, the north-east and the hills are empty in Cliopatria, and the app should show them as
"no data / many small polities" rather than as empty land.

## Spot checks (`05_checks.py`)
<!-- SPOTCHECKS -->
| place | year | hex | expected | got | ok |
|---|---:|---|---|---|---|
| Pataliputra (Patna) | -250 | 7_37 | maurya | maurya | yes |
| Delhi | 1650 | -41_56 | mughal | mughal | yes |
| Lahore | 1830 | -65_76 | sikh_empire | sikh_empire | yes |
| Kandy | 1700 | 45_-82 | kandy | kandy | yes |
| Kathmandu | 1800 | 0_51 | nepal_kingdom | nepal_kingdom | yes |
| Dhaka | 1965 | 38_27 | pakistan | pakistan | yes |
| Dhaka | 1972 | 38_27 | bangladesh | bangladesh | yes |
| Dhaka | 1975 | 38_27 | bangladesh | bangladesh | yes |
| Thanjavur | 1000 | 25_-60 | chola | chola | yes |
| Mohenjo-daro | -2200 | -83_50 | indus_valley | indus_valley | yes |
| Harappa | -2200 | -69_70 | indus_valley | indus_valley | yes |
| Ujjain (Avanti) | -500 | -32_21 | avanti | avanti | yes |
| Taxila | -320 | -78_90 | macedonian | macedonian | yes |
| Mathura | 150 | -36_49 | kushan | kushan | yes |
| Pataliputra (Patna) | 400 | 7_37 | gupta | gupta | yes |
| Kannauj | 640 | -23_46 | harsha | harsha | yes |
| Badami | 640 | -10_-26 | chalukya_badami | chalukya_badami | yes |
| Manyakheta | 900 | -6_-18 | rashtrakuta | rashtrakuta | yes |
| Hampi (Vijayanagara) | 1500 | -4_-30 | vijayanagara | vijayanagara | yes |
| Gaur (Bengal) | 1500 | 24_33 | bengal_sultanate | bengal_sultanate | yes |
| Gulbarga | 1400 | -8_-17 | bahmani | bahmani | yes |
| Agra | 1600 | -33_47 | mughal | mughal | yes |
| Pune | 1760 | -27_-9 | maratha | maratha | yes |
| Sivasagar (Ahom) | 1700 | 47_49 | ahom | ahom | yes |
| Malé | 1700 | 14_-101 | maldives_sultanate | maldives_sultanate | yes |
| Malé | 2024 | 14_-101 | maldives | maldives | yes |
| Punakha | 1900 | 22_51 | bhutan | bhutan | yes |
| Colombo | 1900 | 42_-85 | british_ceylon | british_ceylon | yes |
| Goa (Panaji) | 1950 | -18_-29 | portuguese_india | portuguese_india | yes |
| Kolkata | 1900 | 33_18 | british_raj | british_raj | yes |
| Kathmandu | 2024 | 0_51 | nepal | nepal | yes |
| Karachi | 2024 | -82_35 | pakistan | pakistan | yes |
<!-- /SPOTCHECKS -->
The Harappan sites in Wikidata tagged with culture = Indus Valley Civilisation (only 6 items with coordinates, so not
used to build a hull) all fall inside or next to Cliopatria's −2200 extent (Harappa, Mohenjo-daro checked above).

## Caveats
* **Pre-modern boundaries are approximate.** Cliopatria polygons are scholarly reconstructions from historical
  atlases; pre-1500 borders in particular are schematic, and frontier zones, tributary relations and overlapping
  claims are reduced to one owner per hex. Hexes show who controlled the hex centre, not cultural or religious
  identity.
* Cliopatria samples each polity at varying time steps, so a snapshot shows the polygon valid for that year, which
  may represent a span of decades.
* Some Cliopatria choices are visible: e.g. "Kashmir" 626–1343 as one polity (here *Kashmir (Hindu and Buddhist
  kingdoms)*); Hephthalites shown for the Alchon Huns; Mughal Empire still present in 1830/1850 as the tiny Delhi
  enclave; "Kingdom of Nepal" until 2013 (Nepal became a republic in 2008; the 2024 snapshot uses `nepal`).
* **Modern borders** in 1950–2024 follow Cliopatria's polygons, not the project's worldview layers: Kashmir is split
  along the de facto lines, Aksai Chin is Chinese, Sikkim is shown inside India already before its 1975 merger
  (it was an Indian protectorate 1950–75), Goa is Portuguese in 1950 and Indian from 1965. The app's `pov_*` columns
  are the place to show official claims.
* The Ahom and Maldives extents are hand-built approximations; Kandy's comes from historical-basemaps (low border
  precision).
* Dates: approximate dates use "c."; traditional dates (e.g. Buddhist chronicles, early Sri Lankan kings, the
  Buddha) are flagged as such in the texts. Contested topics (Vedic origins, temple destruction under the Sultanate,
  1971 death toll, Partition death toll, Kashmir accession) are described with ranges and attributions rather than
  single figures.
* Mughal "~24% of world GDP c. 1700" is Angus Maddison's (2001) conjectural estimate, cited as such.
* Wikipedia rate-limited this shared machine heavily ("You are making too many requests"); `wiki.py` retries a few
  times, caches every successful reply in `data/raw/wikipedia_history/`, and otherwise falls back to Wikidata SPARQL
  (exact enwiki title -> QID + description; no redirect resolution). 23 of 411 curated rulers have no QID because
  their title could not be resolved that way; timeline events keep a title-based URL with `wiki_verified=false` when
  unresolved. Rerunning when the API is free fills these in.
* Non-curated polities (mostly neighbours such as the Tang, Samanids, Safavids) use Cliopatria's year range, which
  is the span Cliopatria maps, not necessarily the dynasty's full dates.

## Not done / gaps
* No polygons for many small or tribal polities (e.g. Manipur, Tripura, Koch, Chutia, Kachari kingdoms, Garhwal and
  Kumaon, the Sena kings of eastern Nepal, Ladakh's Namgyal kingdom, Kalat, Amber/Jaipur and other Rajput states
  individually, the 560 princely states of 1900/1946 other than Hyderabad and Jammu & Kashmir, which are inside
  Cliopatria's "British Raj").
* No sub-national Mughal subahs or Maratha chiefdoms.
* Blocked hosts: none needed beyond github raw (github.com web/API not used).
