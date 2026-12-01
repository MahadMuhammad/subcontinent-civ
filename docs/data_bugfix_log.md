# Data & rules bug-bash log (2026-11-26)

Scope: `app/public/data/*.json` as produced by `pipeline/90_build_app.py` (rules in `pipeline/rules.py`,
`advisors.py`, `encyclopedia.py`), plus root-cause fixes in the culture domain (`pipeline/50_culture`).
Method: pandas over every app JSON and the interim inputs (`L.py`/`scan.py` style loaders), a recursive
text-leak scanner (nan/None/undefined/empty strings/nulls/mojibake), lens/column/source cross-checks, and
spot checks against published figures. The earlier QA round ([`reviews/qa_report.md`](reviews/qa_report.md)) was re-verified: C1–C7 and most
Important items were already fixed; what was still open is listed below.

Every row: **bug** — evidence → cause → fix → verification.

## A. Facts

| # | Bug | Evidence | Cause | Fix | Verified |
|---|-----|----------|-------|-----|----------|
| A1 | ~2,000 Great People piled onto wrong cities | 433 people born in "India" on one hex (6_18), 143 "Kerala" people counted as Kochi's, "Uttar Pradesh" → Lucknow, "Punjab", "Pakistan", "Sri Lanka", "Madras Presidency"… | Wikidata birthplace = country/state/region; its centroid or capital coordinate was snapped to a hex | `05_great_people.py`: `is_vague_place` (country/state/division/historical-region list + suffix rule) → `hex_id=None`, `birthplace_vague=True`; re-ran 05 and 99 | 2,263 people un-placed; Kochi's top list now real Kochi births; advisors' "most famous" ranking skips un-placed people |
| A2 | Great People shown for cities 40–75 km away | Guru Nanak (Nankana Sahib) a Great Person of Lahore; Sheikh Mujib (Tungipara) of Khulna | city list used the whole territory (radius up to 3 hexes) | `city_details`: born in the centre hex or its ring, the GHSL footprint, or a birthplace named after the city/merged town | Guru Nanak/Mujib no longer misattributed; Tagore→Kolkata, Jinnah→Karachi, Iqbal→Sialkot, Bhutto→Larkana, Malala→Mingora, Tendulkar→Mumbai, Lata Mangeshkar→Indore, Nusrat→Faisalabad unchanged |
| A3 | Great People misclassified | The Buddha, Nagarjuna, Adi Shankara = "Writer"; Ronald Ross "Writer"; Manmohan Singh "Scientist"; Nana Patekar "Merchant" | earliest keyword in description wins ("philosopher" before "founder of Buddhism") | `05_great_people.py`: strong Prophet/Statesman signals anywhere in the description, `doctor`→Scientist, drop `philanthropist`, add `social worker`, `CLASS_OVERRIDE` for Manmohan Singh (Q41914) | 92 → Prophet, 238 → Statesman via strong rule; spot-checked top 25 of each |
| A4 | Religious sites with the wrong tradition | Roza Bal "Hindu"; Comilla, Pabna, Sialkot Jagannath temples "Islamic"; 73 Jain temples "Hindu"; Buddha Dhatu Jadi "Islamic" | tradition inferred from the country when Wikidata class was generic | `02_religious.py`: `NAME_RULES` (item name) before the country default | 122 items corrected; diff reviewed |
| A5 | Holy-site Wonders duplicated World Heritage Sites | Brihadisvara (= Great Living Chola Temples), Bom Jesus + Se Cathedral (= Churches & Convents of Goa) listed twice; Akal Takht on Harmandir Sahib's hex | only the WHS item itself was excluded, not its components | `99_hex_and_wonders.py`: `PART_OF_WHS` list, one per hex & tradition | Holy Wonders now Pushkar, Meenakshi, Ram Mandir; Badshahi, Jama Masjid, Faisal; Kushinagar, Rajgir, Adam's Peak; Harmandir Sahib, Bangla Sahib, Hazur Sahib; Girnar, Dilwara, Gommateshwara; San Thome, St Francis Church, Velankanni |
| A6 | Everest 8,850 m | wonders + peaks | Wikidata still has the 1999 figure | `50_culture/corrections.json` 8,848.86 m | wonder metric "8,849" |
| A7 | Babri Masjid listed as a living mosque | "Most renowned Islamic sites" | Wikidata class | corrections.json rename "Babri Masjid (demolished 1992)" | advisors/features show the note |
| A8 | Gaddafi Stadium 60,000 seats in Lahore's Entertainment Complex | culture's corrections.json said 34,000 | rules.py read the parquet without the corrections | `rules.apply_corrections` applied on every culture/ read | Lahore shows 34,000 |
| A9 | 31 cities with population 0 ("no population data") | Gilgit (GB capital), Badulla, Kurunegala, Deukhuri, Dimapur, Roorkee, 11 Bangladesh upazila towns | no census figure ⇒ 0 | `build_cities`: GHSL urban centre (own primary centre) else WorldPop population of the city hex, labelled in `pop_source`, `pop_estimate: true`; estimates kept out of the "Largest cities" ranking | 0 cities with pop 0; Gilgit 78 k (GHSL), Deukhuri 48 k (hex) |
| A10 | 17 cities hidden under another city in the same hex, 9 with zero territory | Puducherry under Ozhukarai; Daman under Vapi; Bhatpara, Naihati, Hugli-Chuchura, Chandannagar all on 32_20 | one GHSL-less point per census town | `one_city_per_hex`: same state ⇒ merge into the capital/largest (`includes`, census pops summed unless both in the same GHSL centre); other state ⇒ move to the nearest free own-country hex | 604 cities, max 1 per hex, 0 without territory; Puducherry 719 k incl. Ozhukarai (UA 2011 ≈ 657 k → 2025) |
| A11 | City centres in another country or at sea (QA I17) | 8 hexes owned across a border (Balurghat, Bangaon, Nepalgunj); Kollam/Visakhapatnam centre on water | point snapped to nearest hex regardless of admin | centre moved to nearest own-country land hex | owner-foreign 0, centre-on-water 0 |
| A12 | Epithets misleading | Kolkata "Steel/Textile City", Bhopal "Holy City" (Sanchi is 46 km away), Islamabad "Holy City", Moradabad (brass) "Steel City", capitals all "Capital of X" | LQ on hinterland industries; holy sites anywhere in a 60-km territory | holy sites only in centre ring; megacity manufacturing epithets need ≥2.5×; cultural capitals (WHS or ≥300 artists) keep "City of Culture" unless LQ ≥4; basic metals = "Metal City", "Steel City" only ≥5×; capitals get a specialisation, else "Capital of X"; weak Theater Squares (only a few artists) no longer name a city | Kolkata/Delhi City of Culture, Mumbai Banking, Bengaluru/Chennai/Hyderabad Silicon, Jamshedpur/Bhilai Steel, Firozabad Glass, Amritsar/Madurai/Varanasi Holy, Bhopal Government Town, Islamabad Capital of Pakistan |
| A13 | Harbor/epithet text "World Port Index harbor size nan", "(year not stated)" | Krishnapatnam, Karachi | NaN formatted | omitted when missing | scanner clean |
| A14 | Campus reason "led by Saveetha University" | Chennai | largest works_count | "most cited" institution (OpenAlex cited_by_count) | Chennai → IIT Madras-level institutions |
| A15 | Pakistan/Nepal/… cities had empty citizens | all 123 PAK | only India/BGD industry tables | Pakistan: employment status from PBS 2023 table 14 (Farmers & farm helpers / Self-employed / Employees / Employers); others: key omitted | 119 PAK cities with citizens, shares sum to 1 |
| A16 | Bangladesh `share_industry` up to 7.0, `share_services` 13.5 (QA I1) | districts.json | denominator ignored BGD's agriculture+industry+services | per-row denominator | max share ≤ 1 |
| A17 | Bhutan 1.1 M people / district pops inflated by Indian pixels (QA I9) | advisors, district `pop_2025` | sums used the all-country raster | advisors, district aggregates, city territory and Gold use `pop_admin`/`gdp_admin` | Bhutan 0.79 M; Samtse/Chhukha within 1.1–1.3× census |
| A18 | Small dense districts under-counted | Hyderabad 1.6 M vs 3.9 M census, Kathmandu 1.2 M vs 2.0 M, Mumbai City 0.7 M | hex split by overlap area only | dasymetric split ∝ area × √(census density) (exponent chosen by minimising |log(2025/census)| over 1,003 districts: 0.125 → 0.101) | Kathmandu 2.28 M, Mumbai City 3.0 M |
| A19 | Resources implausible | 867 "Spices" hexes (cumin/turmeric fields), none in Kerala; Munnar/Darjeeling "Spices"; BGD 51 "Goats", Pakistan wheat 27 hexes | value/threshold ratio favours widespread crops | spices = pepper, cardamom, clove, cinnamon (+¼ turmeric/cumin/ginger); quantile-rank scoring within the region; livestock −0.25 | Spices 179 (Kerala, Karnataka, Sri Lanka 61); Jorhat Tea, Faridpur/Mymensingh Jute (BGD 292), Ludhiana/Karnal Wheat (PAK 75), Jharia Coal, Bailadila Iron, Digboi Oil, Nuwara Eliya Tea, Kutch Salt |
| A20 | Disaster score saturated (QA I20) | 326 hexes = 100; Karaikal/Puducherry/Galle tied at 100 | any component reaching 1 (e.g. tsunami ≥10 m) forced 100 | `rules.hazard_score`: smooth components, each ≤85 % | max 92, 0 hexes ≥99.5; top districts South Andaman 86, Puducherry 80, Torghar 79 |
| A21 | Maldives capital tile was farmland with food 0 | Malé hex grassland | atoll rule used land_frac < 0.1, Malé is 0.101 | Maldives atolls < 0.25 | all 86 MDV hexes coast/reef |
| A22 | Advisor text errors | "Films", "Statesmans"; "The Buddha — Writer, b. -500"; "a third of the world's Muslims"; "tropical_fruit hex"; raw "VINDH_CHAL STPS"; "1970 — 1970 Bhola cyclone … IBTrACS storm 1970312N12086"; North Sentinel as a military area; power without vintage | — | plurals, "c. 500 BCE", "over a quarter", farm hexes named by district + crop, `pretty_power`, disaster names without repeated year/ids/death toll, danger areas excluded, "plants up to 2021" | advisors.json reviewed |
| A23 | District admin1 = 2011 states | "Hyderabad, Andhra Pradesh", "Leh (Ladakh), Jammu & Kashmir"; cities "K.P.", "Azad Kashmir", Inaruwa "Bhojpur" | census vintage / list spelling | current names (Telangana, Ladakh, Delhi, DNH&DD, Khyber Pakhtunkhwa, Azad Jammu and Kashmir, Sudurpashchim); original kept in `admin1_census` | rankings read "Hyderabad, Telangana" |
| A24 | Port name typos | "Muhamamad Bin Qasim", "Vishakhapatnam" | World Port Index spelling | `NAME_FIX` on load | — |

## B. Integrity

| # | Bug | Fix |
|---|-----|-----|
| B1 | `nan` text: 689 encyclopedia peak items "First ascent 1953. nan"; wonder descriptions "nan" (Makli, Galle) | peak note only if a string; WHS fallback description |
| B2 | Empty/null rows (lead request): 3,358 empty great-person `desc`, 79 null `born`, 71 null company sectors, empty city epithets/capitals/citizens, null feature props (534 architecture years), 312 empty Civilopedia texts, polity `impact: ""`/`rulers: []`, cityinfo nulls | `prune`/`deep_prune`/`clean_pedia`: keys omitted when missing; great people now carry the Wikidata description (life span stripped) |
| B3 | 2,191 unnamed mines, 1,201 dams, 381 military areas, 27 power plants; 59 non-Latin protected-area names | readable fallback names ("Coal mine", "Limestone quarry", "Dam", "Military base", "Solar power station", designation) |
| B4 | Feature layers without `desc`/`sources`; peaks layer dropped Everest/Lhotse (China-side hex) | descriptions + source ids per layer; border summits snapped to the adjacent in-scope hex |
| B5 | Source ids not in sources.json: lens/topic placeholders `society`, `gbif`, `cityinfo`, `nature`, `history`, plus `districts_india`, `cliopatria`… | `resolve_source_ids` maps placeholders/domain names to real ids and warns on unknown ones; Civilopedia sections get specific ids (`unesco_ich`, `wikipedia_rivers`, GI registries…) | 0 unknown ids |
| B6 | Language lens: 148 districts uncoloured (only 20 of 84 languages had colours); script lens 47 | `cat_colors` gives every category a colour |
| B7 | columns.json auto labels ("Gdp pc", "Share it services", "N hex", "Religion major"…), `literacy_gap` as %, sex ratio float | explicit label/unit/format/desc/sources for all derived columns |
| B8 | `meta.features.none.name` = "None" | "No feature" |
| B9 | Polity / timeline subtitles "7000 BCE" for a 7000–2500 BCE event, "1947 CE"; empty polity fields; neighbour polities (Qin, Tang) in the Civilopedia | `_span`, pruned polities, `on_map` flag and filter |
| B10 | Language items' `sub` printed as "['IND']" | country lists joined as names |

Checked and fine: ids equal list index (cities, wonders, districts); every city/feature/wonder/timeline/advisor ref points
to an existing hex/city/district; no duplicate cities/districts/source ids; worldviews flip only inside dispute
polygons (0 stray flips); Siachen `DSP` and claimed by both; China-administered hexes carry no census district;
eras grids are aligned to the 17,413 filtered hexes (all 33 snapshots).

## C. Spot checks (≥ 60, all 7 countries) — passed unless noted
* Districts (35): Leh 133 k Buddhist 66 %; Srinagar 1.24 M Muslim 95 %; Ludhiana Sikh 53 %; Amritsar Sikh 69 %; Jaipur 6.63 M;
  Lucknow 4.59 M; Varanasi 3.68 M; Patna 5.84 M; Aizawl Christian 95 %; Kolkata 4.50 M; Mumbai 3.09 M (sex ratio 832);
  Hyderabad 3.94 M Muslim 43 %; Bangalore 9.62 M; Thiruvananthapuram sex ratio 1,087; Chennai 4.65 M; Quetta 2.60 M;
  Peshawar 4.76 M; Lahore 13.0 M Christian 4.6 %; Tharparkar Hindu 46 %; Hyderabad (Sindh) 2.43 M; Dhaka 14.7 M;
  Chattogram 9.17 M; Sylhet 3.86 M; Kathmandu 2.04 M Buddhist 16 %; Kaski 600 k; Morang 1.15 M; Colombo 2.37 M (2024);
  Jaffna Hindu 82 %; Kandy Buddhist 73 %; Thimphu 138.7 k; Paro 46 k; Bumthang 17.8 k; Malé 212 k; Kaafu sex ratio 236.
* Capitals (all 7 national + all state/province/division capitals incl. Gilgit, Muzaffarabad, Deukhuri, Godawari).
* Terrain (19): Jaisalmer desert 186 mm; Sundarbans IND/BGD mangrove; Rann of Kutch desert + marsh; Cherrapunji 6,770 mm;
  Leh tundra 4,466 m; Siachen snow/glacier (DSP); Agumbe jungle 6,076 mm; Jacobabad 45 °C; Cholistan desert; Kavaratti
  and Malé coast; Nuwara Eliya hills + tea.
* Wonders: 66 WHS = India 44 + Pakistan 6 + Bangladesh 3 + Nepal 4 + Sri Lanka 8 (+ Sarnath 2026 per Wikidata, see below);
  13 eight-thousanders (K2 8,611, Kangchenjunga 8,586, Lhotse 8,516, Makalu 8,485 …); dams Tehri 260, Bhakra 226, Idukki 168,
  Koldam 167, Sardar Sarovar 163; power Vindhyachal 4,760, Mundra 4,620, Sasan 3,960; Narendra Modi Stadium 132,000.
* Airports/ports: DEL 78.7 M, BOM 55.3 M, BLR 44.5 M (FY2025-26), CMB 10.1 M (2025), DAC 8.9 M (2018); Mundra 155 Mt,
  Paradip 150 Mt, Kandla 132 Mt (traffic, not capacity — QA C6 fixed upstream).
* Disasters: Bhola 1970 300 k, 1991 cyclone 138 k, Kashmir 2005 76 k, Quetta 1935 60 k, 2004 tsunami 51.7 k (QA I13 fixed upstream).
* Great People: see A2.

## D. Left open / for other owners
* **Cities domain**: ~25 real towns (Dimapur, Roorkee, Gonda, Damoh, Pilibhit…) and 11 Bangladesh upazila towns have no
  census figure; their GHSL urban centres (often 3–5× the town) are shown as labelled estimates (`pop_estimate`).
* **Cityinfo domain** (still running): some founding dates are legends or regional prehistory (Kashipur "3176 BC",
  Dera Ismail Khan 3300 BCE); the Civilopedia now shows the `confidence` label next to the year.
* **Sarnath** is listed as WHS "inscribed 2026" (Wikidata); not verifiable offline.
* Four tiny urban districts (Delhi North/New Delhi/Central, Karachi South) still own no hex (Delhi's 9 districts share ~4 hexes).
* GB/AJK and Bhutan districts have only population (no literacy/religion in the source tables) — the app now hides empty rows.
* Lucknow-type citizens include the rural parts of the surrounding districts (B-18 has no urban-only split).
* Front-end items in `app/DATA_REQUESTS.md` ("From data bug-bash").

## E. Final-review fixes (2026-11-27, integration layer; [`reviews/final_review.md`](reviews/final_review.md) [DATA] items)

All applied at integration (`pipeline/rules.py`, `encyclopedia.py`, `advisors.py`, `extras.py`); `data/interim` is
untouched. Explicit, cited corrections live in `pipeline/corrections/{great_people,cities,eras}.json` (each entry has
`why` + `source`).

| # | Review item | Fix | Verified |
|---|---|---|---|
| E1 | P0-1 vandalised Great People descriptions | `rules.sanitize_great_people()` runs whenever `culture/points_great_people.parquet` is read (map layer, city cards, Civilopedia, advisors): explicit replacements (Khali, Kamal Haasan, Zia-ul-Haq, Murmu "since 2022", Shelley Malil, Nasir Javed "a fool", Akbar "greatest", Dipendra, Seeman "World Best liar"); generic screens: insult regex → neutral "<Class> · b. <year> · <birthplace>", any year > 2026 → neutral, crime labels for people listed as Film/Athlete/Writer/Artist/Musician/Scientist/Engineer → neutral (kept for Statesman/General/Other where it is what they are notable for), "of Saudi/Arab/Iraqi… origin" suffix stripped; "(YYYY–YYYY)" that disagrees with P569 by > 1 yr → parenthetical removed, or entry dropped if the birthplace is only a country (wrong-person join). Daniel Jarque dropped. | build log: 95 descriptions corrected, 1 dropped; grep of cities/encyclopedia/features for "big chin", "joker", "Saudi origin", "Mass Murderer", "World Best liar", "Daniel Jarque" = none; Milkha Singh / Uday Kiran / Rajiv Gandhi parentheticals gone |
| E2 | P0-2 spurious founding dates | `encyclopedia.fix_city_record()`: legendary text (deity/epic/legend/tradition…) in free-text or pre-500 BCE dates → `tradition (legendary)`; < 500 BCE needs `archaeological`; free-text "archaeological" before 1 CE → `archaeological (site nearby)`; other free-text dates before 1 CE → `earliest reference (unverified)`; free-text snippets cut to the date phrase (Gilgit "7th centu…" fixed). Explicit: Kashipur & Moga → tradition; D.I. Khan 1469; Chattogram → tradition; Jaffna 1215 (Jaffna Kingdom); Thimphu 1216 (dzong; seat of govt 1955); Dhaka 1454 (Binat Bibi Mosque); Vizianagaram 1712. Only `AGE_OK = {archaeological, documented founding, first mention, modern planned city}` feeds `city_founded` (City-age lens), the Oldest-cities list and facts. | Oldest cities now: Multan 3000 BCE, Mathura, Thrissur, Varanasi 800 BCE, Ujjain, Patna 490 BCE, Anuradhapura 437 BCE, Ghazipur, Junagadh… (Kashipur, D.I. Khan 3300 BCE, Sukkur, Chapra, Prayagraj 1200 BCE, Vizianagaram 900 BCE no longer listed) |
| E3 | P0-4 epithets | `city_details`: a World Heritage Site in the city centre hex or ring outranks an industry share for non-mega, non-capital cities → "Heritage City" (Agra: Taj Mahal, Agra Fort; also Jaipur, Kandy…); holy site in the centre hex of the city's dominant tradition first, override threshold 35 editions (Varanasi → Kashi Vishwanath, not Sarnath); "Air Hub" only with a real passenger count ≥ 0.5 M (Jaffna no longer "0.0 M"); state/province capitals are not "Government Town" (Srinagar → University Town). Post-pass: city with most financial HQs and finance LQ ≥ 1.6 → **"Financial Capital"** (Mumbai: 149 HQs, 3.6 % of non-farm workers, 2.2×); only the strongest IT city keeps "Silicon City" (Bengaluru), Chennai/Hyderabad/Pune fall back to their next specialisation or "City of Culture". | cities.json spot check: Agra Heritage City, Mumbai Financial Capital, Varanasi Holy City (Kashi Vishwanath Temple), Jaffna Garrison Town, Leh Air Hub (1.1 M) |
| E4 | P1-13 history snapshots | `encyclopedia.correct_eras()` + `corrections/eras.json`: Sikkim (admin1) → Kingdom of Sikkim in 1950/1965/1972 (19 hexes); Mughal 1800 outside Delhi → none (1,044); Ilkhanate 1300 in Pakistan → none (1,258); Safavid 1600/1700 in Pakistan → none (593); Talpur 1850 outside Khairpur district → East India Company (145); Bhutan overlap on Indian hexes 1946 → British Raj, 1950 → India (87); 1972/1975/2024 Bangladesh-administered hexes → Bangladesh. | build log lines "eras correction …" |
| E5 | P1-14 Kullu among poorest districts | `advisors.gdp_reliable()`: districts whose gridded GDP per person is < 0.4× their state's population-weighted mean (Kinnaur 0.14×, Lahul & Spiti, Kullu, Chamba ~0.2×, Shimla 0.38×, Kupwara 0.39×) are not ranked as poorest; facts.json no longer has a "poorest" card. | Poorest list now 10 Khyber Pakhtunkhwa districts (Kolai Palas Kohistan …), consistent with their SHDI 0.52 |
| E6 | P1-15 nicknames | `corrections/cities.json`: Kolkata "City of Joy / City of Palaces / Cultural Capital of India" (no "City of Castles"), Chennai deduped, Delhi "Dilli / City of Djinns"; generic case/preposition-insensitive dedupe; stray quotes stripped from known_for (Leh). | cityinfo.json |
| E7 | facts/tour avoid flagged items | facts use only AGE_OK founding dates, no poorest-GDP card, no Ellora/Elephanta under a single tradition, Bhola cyclone "in East Pakistan (now Bangladesh)"; tour uses Mumbai finance, Kandy/Kathmandu WHS years and polity dates from our data. | `extras.review`: 0 issues |

Left open: "since 2026" descriptions for Balendra Shah (PM of Nepal) and Mirza Fakhrul Islam Alamgir (President of
Bangladesh) are within the Wikidata query year and could not be verified offline; Sarnath "inscribed 2026" (Wikidata)
likewise. NFHS child-marriage values for Chandigarh (64 %) and Lakshadweep (81 %) look wrong in the district domain.
