# Culture domain (pipeline/50_culture) — notes

Run order: `01_whs.py 02_religious.py 03_universities.py 04_natural.py 05_great_people.py
06_heritage_parks.py 07_companies.py 08_misc.py 99_hex_and_wonders.py` (all idempotent; SPARQL text in
`queries/`, raw JSON cached in `data/raw/wikidata/culture/<name>.json`, Wikipedia wikitext in
`data/raw/wikipedia_culture/`; delete a cache file to refresh). Shared helpers: `cult.py`
(chunked SPARQL with 429/5xx back-off, sitelink→QID resolution, hex join).
**Cache caveat:** caches are keyed by query *name*, not text — when a query changes, give it a new name (done: `park_items_v2`, `space_class_items_v2`).

## Outputs (counts at 2026-11-26)
| file | rows | notes |
|---|---|---|
| points_whs | 66 | UNESCO WHS (Wikidata P1435=Q9259), incl. 2025 Maratha Military Landscapes, Sarnath (2026). Bhutan has **no** inscribed site (verified; only Tentative List). |
| points_religious_sites | 9,104 | tradition by class/P140/curated |
| points_universities | 11,260 | OpenAlex works/citations |
| points_natural | 25,110 | peaks, lakes, glaciers… |
| points_great_people | 22,284 | birthplaces, ≥5 sitelinks |
| points_monuments | 6,719 | 2,951 ASI Monuments of National Importance (P1435) + class-based heritage items |
| points_museums | 632 | |
| points_parks | 729 | 204 national parks, 10 tiger reserves (WD class rarely used), 151 sanctuaries…; area converted to km² from the Wikidata unit (ha/km²/acre) |
| points_companies | 4,153 | see below |
| points_stadiums | 641 | 203 with capacity (P1083) |
| points_film_industries | 19 | industry placed at its production centre city |
| points_space | 7 | **rocket launch sites only** (kind=launch_site): SDSC-SHAR (+3 pad items, same hex), TERLS Thumba, Sonmiani, Tilla |
| points_space_science | 33 | ISRO/SUPARCO HQs and centres (kind space_agency_hq/space_centre) + observatories, nuclear & national research labs |
| points_engineering | 1,403 | Wikidata dams (969), bridges (409), ≥100 m buildings (25) — heights/lengths in Wikidata are patchy (Tehri/Tarbela have no P2048, some "heights" are elevations: Sri Ramadeva 835 m) so they are **not** used for wonders |
| points_tallest_dams | 12 | English Wikipedia "List of tallest dams" (≥150 m): 6 existing + 6 under construction |
| hex_culture | 13,196 hexes × 71 cols | counts/sums per hex (all in-scope hexes + any out-of-scope hex with data) |
| wonder_candidates | 155 | see below |

## Companies (07_companies.py)
Universe: items with an HQ (P159) located in one of the 7 countries and a business signal; non-business
organisations removed by P31 class labels (universities, agencies, militant groups, NGOs without business class,
sports teams…), dissolved (P576) dropped, names "Ministry…/…Yojana" dropped. HQ choice: in-region, current, statement
coordinate (P159/P625) > HQ city coordinate > company P625 > state/province centroid (`coord_source=hq_admin1`, 388 rows,
coarse). 28 companies without P159 (e.g. **Ncell**) get the HQ city from the English Wikipedia infobox (`hq_source=enwiki_infobox`).
`civ_district` = majority vote of industry labels (P452) through keyword rules (`DISTRICT_RULES`), else description/class
text; 677 remain unclassified. Allowed values: Campus, Commercial Hub, Industrial Zone, Harbor, Aerodrome, Theater
Square, Encampment, Entertainment Complex, Dam. Rail companies map to Harbor (transport/logistics).

## Wonders (99_hex_and_wonders.py → wonder_candidates.parquet)
| category | n | rule |
|---|---|---|
| World Heritage Site | 66 | UNESCO World Heritage List (all sites); rank = year inscribed |
| Holy Site (Hindu/Islamic/Buddhist/Sikh/Jain/Christian) | 6×3 | top 3 per tradition by Wikipedia language editions, excluding items that are WHS |
| Natural Wonder (8,000 m peak) | 13 | all ≥ 8,000 m main summits with a Wikidata country among the 7 (Shishapangma excluded); border summits whose hex is administered by China (Everest, Lhotse) snapped to the adjacent in-scope hex |
| Natural Wonder (landmark) | 10 | top 10 natural features by Wikipedia editions, excluding WHS items/hexes |
| National Park | 5 | top 5 national parks by Wikipedia editions, excluding WHS items/hexes |
| Research Institution | 10 | top 10 by OpenAlex works |
| Research Institution (national leader) | 4 | top institution of PAK, BGD, NPL, LKA by OpenAlex works |
| Stadium | 5 | largest capacity (P1083) |
| Dam | 5 | highest existing dams (Wikipedia list of tallest dams) |
| Power Station | 5 | largest installed capacity (infra/points_power.parquet; WRI GPPD/OSM) |
| Spaceport | 4 | all rocket launch sites (one per hex) |
| Film Industry | 5 | top 5 by Wikipedia editions, at production centre |
| Museum | 5 | top 5 museums by Wikipedia editions (heritage railways & WHS hexes excluded) |
Names follow "World Heritage — Taj Mahal". `description` = Wikidata English description (WHS: UNESCO-derived text,
power stations: generated from capacity/fuel/year).

## Spot checks (values in the outputs)
* WHS: Taj Mahal −33_47 (186 sitelinks), Mohenjo-daro −83_50, Sigiriya 43_−78, Lumbini −9_49; Bhutan 0 WHS.
* Stadiums: Narendra Modi Stadium 132,000 (−48_21), Eden Gardens 68,000 (33_18), Gaddafi Stadium **60,000 per Wikidata**
  (Wikipedia gives ~27,000–34,000 after rebuild — Wikidata value suspicious; left as published).
* Dams: Tehri 260.5 m (−41_68), Bhakra 226 m (−54_74) are wonders #1–2; Tarbela (143 m, below the list's 150 m
  threshold) is not a dam wonder — it is in points_engineering (−80_92) and infra power (3,478 MW, rank 6).
* Space: Satish Dhawan Space Centre, Sriharikota 22_−41 (13.72 N, 80.23 E).
* Companies: Reliance, TCS, HDFC Bank → Mumbai (−34_−5); Infosys, Wipro → Bengaluru (10_−46); Engro, HBL → Karachi
  (−82_35); Grameenphone (Baridhara, 38_27), BRAC, Biman → Dhaka (39_26); Ncell → Kathmandu (0_51, from Wikipedia
  infobox); Dialog, John Keells Holdings → Colombo (42_−85).
* Power wonders: Vindhyachal 4,760 MW, Mundra TPP 4,620, Mundra UMPP 4,000, Yadadri 4,000, Sasan 3,960 MW.

## Gaps / caveats
* Visitor numbers for parks: Wikidata P1174 present only for Jim Corbett (365,000); no citable cross-park source
  found on allow-listed hosts → parks ranked by Wikipedia editions (fame), not visitors.
* Wikidata park areas are sometimes wrong (Valley of Flowers 0.72 km²; true ≈ 87.5 km²).
* Holy-site ranking by sitelinks favours famous towns (Pushkar, Kushinagar, Rajgir) and monuments (Charminar).
* Bridges are not wonders: Wikidata lengths miss Bhupen Hazarika Setu, Atal Setu, Bandra–Worli.
* Wikipedia `w/api.php` and REST endpoints were rate-limited (429) during this run; `index.php?action=raw` worked.
* `points_engineering` tall structures come from a bounding-box query (includes some neighbour-country items; filtered to in-scope hexes).

## Data bug-bash fixes (2026-11-26, data QA agent)
* **Great People birthplaces** (`05_great_people.py`): 2,263 people whose Wikidata birthplace is a country, state,
  province, division or historical region ("India" 433, "Kerala" 143, "Punjab" 136, "Pakistan" 117, "Sri Lanka" 115,
  "Madras Presidency" 21 …) were snapped to that region's centroid/capital hex — e.g. 143 "Kerala" people became Kochi's
  Great People, "Uttar Pradesh" people Lucknow's. They are kept (counted nationally) but get `hex_id = None` and
  `birthplace_vague = True` (`VAGUE_PLACES` + suffix rule in `is_vague_place`).
* **Great People classes**: strong signals anywhere in the description now beat the earliest-keyword rule:
  founder of a religion / Buddhist-Hindu-Jain-Sikh philosopher-monk / theologian → Prophet (The Buddha, Nagarjuna,
  Adi Shankara were "Writer"); prime minister / president of a country / chief minister → Statesman; "doctor" → Scientist
  (Ronald Ross was "Writer"); "philanthropist" no longer makes a Merchant (Nana Patekar); "social worker" → Statesman.
  `CLASS_OVERRIDE` fixes Manmohan Singh (Q41914, description "Indian economist…") → Statesman.
* **Religious-site traditions** (`02_religious.py`): items whose tradition was *inferred* from the country default now
  first use their own name (`NAME_RULES`: Jain/basadi, gurdwara, mosque/masjid/dargah/roza, stupa/vihara/monastery,
  church/basilica, temple/mandir/kovil). Fixed 122 items, e.g. Roza Bal Hindu→Islamic, Comilla/Pabna/Sialkot Jagannath
  temples Islamic→Hindu, 73 Jain temples Hindu→Jain, Buddha Dhatu Jadi Islamic→Buddhist. Sri Lankan devalayas keep the
  Buddhist default.
* **Holy-site Wonders** (`99_hex_and_wonders.py`): components of serial World Heritage Sites (`PART_OF_WHS`:
  Brihadisvara = Great Living Chola Temples, Bom Jesus + Se Cathedral = Churches and Convents of Goa, Pashupatinath /
  Boudhanath = Kathmandu Valley …) are no longer listed again as Holy Sites, and only one per hex and tradition (Akal
  Takht shared Harmandir Sahib's hex). WHS without a Wikidata description get "UNESCO World Heritage Site, inscribed <year>".
* **corrections.json**: Mount Everest 8,850 → 8,848.86 m (2020 survey); Babri Masjid renamed "Babri Masjid (demolished 1992)".
  The app build (`pipeline/rules.py: apply_corrections`) now applies these corrections too (the Gaddafi Stadium fix was
  previously ignored there and Lahore showed 60,000 seats).
