# Society & culture domain (pipeline/73_society)

Run order (idempotent, caches in `data/interim/society/raw/`):
```
python3 pipeline/73_society/01_district_language.py   # district_language.parquet
python3 pipeline/73_society/02_architecture.py        # points_architecture.parquet
python3 pipeline/73_society/03_gi.py                  # points_gi.parquet
python3 pipeline/73_society/04_culture.py             # culture.json (needs 01's outputs/raw tables)
```
Helpers: `soc.py` (SPARQL with 429 back-off, Wikipedia `action=raw` cache, hex mapping), `langmeta.py`
(language label -> ISO 639-3 + script), `culture_data.py` (curated items). SPARQL in `pipeline/73_society/queries/`.
Raw: `raw/pbs2023/` (PBS Table 11), `raw/glottolog/` (CLDF), `raw/wikidata/`, `raw/wikipedia/`.
The Pakistan parser of the districts_rest domain (`pipeline/31_districts_rest/pak_parse.py`) is imported read-only.

## 1. district_language.parquet — 1,003 rows (every district of both district tables)
| country | rows | method |
|---|---|---|
| IND | 640 | Census 2011 C-16 (lang_main/share/second from districts/india) |
| NPL | 77 | Census 2021 (districts/rest); Jajarkot missing there -> Nepali 98.35% from Wikipedia |
| PAK | 156 | PBS Census-2023 Table 11 for 136 districts (4 provinces + ICT); Upper/Lower Chitral 'Others' = Khowar; 10 AJK + 10 GB districts from Wikipedia district articles (not in PBS tables) |
| BGD | 64 | Bengali (no district language table); Rangamati/Khagrachhari/Bandarban from BBS 2022 *ethnicity* (Rangamati: Chakma 42.63% vs Bengali 42.42% -> Chakma); `lang_variety` Sylheti (Sylhet, Moulvibazar, Sunamganj, Habiganj) and Chittagonian (Chattogram, Cox's Bazar) |
| LKA | 25 | DCS Census 2024 ethnicity as proxy: Sinhalese vs (SL Tamil + Indian Tamil + Moor) -> 16 Sinhala, 9 Tamil |
| BTN | 20 | No census mother-tongue table; Wikipedia dzongkhag 'Languages' sections (Dzongkha 7, Nepali 4, Tshangla 4, Bumthangkha 2, Kurtöp, Khengkha, Dzala) |
| MDV | 21 | Dhivehi |

Family from Glottolog classification paths (ISO 639-3 lookup; macrolanguage fallback for Gondi): Indo-Aryan 718,
Dravidian 121, Tibeto-Burman 77, Iranian 56, Dardic (Indo-Aryan) 22, Austroasiatic 5 (Khasi, Nicobarese),
Munda 2 (Mundari, Ho), Burushaski isolate 2 (Hunza, Nagar). "Dardic" is a conventional geographic label for
Kashmiri/Shina/Khowar/Kalasha/Kohistani inside Indo-Aryan, not a Glottolog clade. Scripts are per country
(Punjabi = Gurmukhi in India, Shahmukhi in Pakistan; Kargil = Perso-Arabic/Tibetan; Rangamati Chakma/Bengali).
`lang_confidence`: census 853, census-ethnicity-proxy 28, documented 116, low 6 (Ghizer, Neelum, Chhukha, Dagana,
Trashiyangtse, Trongsa — mixed-language districts).

Spot checks: Lahore Punjabi 0.736 (2nd Urdu); Karachi Central Urdu 0.802; Quetta Pashto 0.600 (2nd Brahui);
Peshawar Pashto 0.931; Kolkata Bengali 0.615; Chennai Tamil 0.783; Kathmandu Nepali 0.611; Jaffna Tamil 0.994;
Dakshina Kannada Tulu 0.486 (Kannada script); Pashchimi Singhbhum Ho 0.544 (Munda); Leh 'Bhotia' 0.681 (variety
Ladakhi); Hunza Burushaski (isolate).
Caveats: India's census "language" groups mother tongues (Hindi includes Bhojpuri, Rajasthani...), so Hindi
dominates 271 districts; Pakistan's "Others" (Khowar, Pahari, Gujari, Wakhi...) is only resolved for Chitral.
AJK shares are Wikipedia estimates, not census.

## 2. points_architecture.parquet — 1,394 buildings
Wikidata items in the 7 countries with P149 style (1,223), type-implied style (P31 dzong/stupa/gurdwara/
stepwell/chhatri/haveli/Nepal pagoda, >=3 sitelinks: 105), works of regional modernist architects (P84: Le
Corbusier, Kahn, Bawa, Correa, Doshi, Rewal...: 18) and 48 curated canonical examples whose style is stated in
their Wikipedia article (Punakha Dzong, Pashupatinath, Kandariya Mahadeva, Hoysaleswara, Amber Fort, Gol Gumbaz,
Sixty Dome Mosque, Bom Jesus, Galle Fort, Malé Friday Mosque...). Styles normalised to 27 classes (`style`),
raw labels kept. Largest: Bengal temple (chala/ratna) 415 (Wikidata coverage of West Bengal terracotta temples is
very dense — a coverage artefact), Indo-Islamic 137, Dravidian 121, Kalinga 117, Art Deco 86 (Mumbai), Mughal 67,
Modernist 56. By country IND 1218, PAK 73, BGD 42, LKA 32, NPL 14, BTN 13, MDV 2.
Spot checks: Taj Mahal Mughal 1631 (186 sitelinks); Chandigarh Modernist 1953; Jatiya Sangsad Bhaban Modernist
1982 (Louis Kahn); Konark Kalinga 1201; Punakha Dzong 1638.
Gap: P149 is sparse outside India; Nepal/Bhutan/Maldives depend on type/curated rows.

## 3. points_gi.parquet — 644 rows
* India 609 registered GIs (Wikipedia list, 613 rows minus 4 foreign GIs registered in India; the article says 822
  registered as of 2026 — newest registrations are missing). Geolocation: district named in GI name 324,
  district named in the GI's article lead 104, Wikidata coords 9, city 4, state representative point 169,
  multi-state 17 (first state). Categories: Handicraft 343, Agricultural 201, Foodstuff 42, Manufactured 18,
  Natural goods 3, Textiles 2.
* Bangladesh 20 GIs (Wikipedia mirror of DPDT; Ilish and Kalijira rice are national -> no point/hex).
* Curated famous products with explicit `gi_status` (PAK 8, NPL 3, LKA 2, BTN 1, MDV 1): only Basmati (Pakistan)
  and Sindhri mango are marked registered GI in Pakistan, Ceylon cinnamon as EU PGI (2022); others are
  trademarks or "famous product" — not claimed as GIs.
Spot checks: Darjeeling Tea 2004 -> Darjiling district; Mysore silk -> Mysore; Kancheepuram Silk ->
Kancheepuram; Kutch Ajrakh 2023 -> Kachchh; Jamdani (BGD 2015) -> Dhaka.

## 4. culture.json
Sections (items): cuisine 42, dance 23, music 16, festivals 31, crafts 28, ich 30, languages 34, scripts 21,
sports 16, world_impact 41, nobel 13, nobel_associated 2.
* Curated items: short neutral summaries of the linked English Wikipedia article (every url verified to exist
  when building; items whose article could not be found were dropped). lon/lat = representative city.
* world_impact: each item has `evidence`, `status` and `contested` (true for 10: Bakhshali/zero dates, Lothal
  dock, Kerala-series transmission, J. C. Bose radio priority, microcredit impact, Kapany 'father of fibre
  optics', Vaisheshika atomism (philosophical), Sulba priority, Arthashastra dating, dish origins...).
* ich: UNESCO elements from Wikipedia lists for India (16), Bangladesh (6), Pakistan (4, incl. shared Nowruz
  and falconry, 2 urgent-safeguarding) + Wikidata P3259 for Sri Lanka (3) and Bhutan (Drametse Ngacham).
  Excluded: Wikidata 'Diwali' tagged LKA/NPL (duplicate of India's 2025 Deepavali) and 'Peacock dance'
  (Sri Lanka 2006, not verifiable). Nepal and the Maldives have no element in the sources used.
* languages: speakers = mother-tongue counts from Census of India 2011 C-16 (raw tables of districts_india;
  e.g. Hindi 528,347,193, Bengali 97,237,669) and PBS Census 2023 Table 11 (excl. AJK/GB; e.g. Punjabi
  88,915,544, Urdu 22,249,307); family from Glottolog; `n_districts_main` from district_language.
* nobel: Wikidata, laureates whose place of birth lies in today's 7 countries (13: Ross, Kipling, Tagore,
  Raman, Khorana, Salam, Chandrasekhar, Sen, Yunus, Ramakrishnan, Yousafzai, Satyarthi, Banerjee).
  Mother Teresa and the 14th Dalai Lama are in `nobel_associated` (not born in the region). Kipling's English
  label was missing in the WDQS response and is fixed by QID.

## Blocked / skipped
* en.wikipedia.org `api.php` returned 429 (shared rate limit) — only `index.php?action=raw` is used.
* ipindia.gov.in, ich.unesco.org, dpdt.gov.bd not downloaded (not allow-listed / bot walls); Wikipedia mirrors used.
* Bhutan has no published mother-tongue tabulation; Bangladesh publishes ethnicity, not language, by district.
* `unesco_memory_of_world` section not built (optional).
