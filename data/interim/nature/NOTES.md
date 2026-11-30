# Nature domain (pipeline/72_nature) — notes

Built 2026-11-26. Run order: `pipeline/72_nature/run.sh`. All HTTP responses are cached under
`data/interim/nature/cache/`: wphtml = Wikipedia article HTML, wdqs = SPARQL results, gbif_pages and gbif_occ = trimmed GBIF records.
Sources are listed in `pipeline/sources/nature.json`. Column meanings are in `columns.json`.

## Outputs

| file | rows | what |
|---|---|---|
| `points_peaks.parquet` | 137 | 119 summits >= 7,200 m (prominence >= 500 m) from Wikipedia's *List of highest mountains on Earth* inside the grid bbox, plus 18 notable lower summits |
| `rivers.json` | 34 | major rivers, plus edge rivers (Irrawaddy, Salween, Amu Darya, Yarlung Tsangpo) |
| `species.json` | 35 | flagship species: GBIF key, IUCN (Wikidata P141), description, symbol links, GBIF stats |
| `hex_wildlife.parquet` | 4,675 hexes (4,097 in scope) | GBIF occurrence counts per hex for the 35 species: `sp_<key>`, `gbif_occ_total` and `n_species` |
| `points_wildlife.parquet` | 52 | notable wildlife sites with flagship species, area and year established |
| `national_symbols.json` | 48 entities, 241 symbols | 7 countries, 35 Indian states/UTs (incl. Bodoland), 6 Pakistani provinces/territories |
| `gbif_summary.json` | — | per species: records used, hexes, licence mix, basis of record, datasets and years |
| `gbif_country_richness.json` | 7 | distinct bird, mammal and amphibian species recorded per country in GBIF (1990+) |

## Method

**Peaks.** I parsed the Wikipedia list table: rank, name, height, prominence, range, coordinates, parent, first-ascent year and administering countries. I kept rows inside the grid bbox (52–104°E, 7°S–42°N), which covers the Himalaya, Karakoram, Hindu Kush, the Pamir edge (Kongur, Muztagh Ata, Ismoil Somoni) and the Hengduan edge (Gongga Shan).
- QIDs come from WDQS sitelinks. Wikidata adds elevation (`elevation_wd_m`, kept for comparison), range, country and sitelinks.
- First ascensionists come from each article's infobox row "First ascent", cleaned: winter ascents and "N years ago" text are removed.
- When several list rows link to one article, only the highest row uses that infobox. Examples: Dhaulagiri II–VI, Saser Kangri II/III, Annapurna II–IV. The other rows get the year from the list but no climbers.
- Notable lower summits take their elevation from the infobox. I found a Wikidata error: Anamudi P2044 = 2,236 m, but the true height is 2,695 m. Kawagarbo's infobox could not be parsed, so its elevation comes from Wikidata.
- `disputed_note` comes from the grid `dispute_id` of the summit hex. I overrode it by hand for three cases: Saltoro Ridge peaks (Saltoro Kangri, K12, Ghent, Sherpi) are under Indian control since 1984 and claimed by Pakistan; Karakoram crest peaks on the Gilgit-Baltistan / Shaksgam line (K2, Broad Peak, Gasherbrums...) get a boundary note; Gangkhar Puensum lies on the disputed Bhutan–China border.
- `country` is the list's "Country / region administered by" column. It is not a claim statement.

**Rivers.** I curated 34 Wikipedia titles. Infobox values are primary: length, basin size, mean discharge (`Discharge • average`), source, mouth and countries. Wikidata values are the fallback (P2043/P2053/P2225/P885/P403/P17) and are kept beside them (`wikidata_*`); `value_source` says which one was used.
- Exception: the Ganges infobox gives Ganges–Brahmaputra–Meghna system totals (1,999,000 km², 43,704 m³/s). For the Ganges proper I used Wikidata (1,060,000 km², 12,000 m³/s); see `data_note`.
- Discharge measuring points differ between rivers (see `discharge_text`).
- The cultural notes are my own short summaries of each article.

**Species.** 35 flagship species, chosen by hand.
- `gbif_key` is the accepted usage key from `species/match` (strict). Synonyms are resolved, e.g. Panthera uncia → 2435238, Bos gaurus → 4262588, Platanista minor → 6165031.
- IUCN status is Wikidata P141 of the cited taxon, or of the parent species when the subspecies has none (see `iucn_note`). Wikidata can lag the live Red List.
- Descriptions are hand-written from the Wikipedia articles. Population figures: tiger census 2022, about 3,700 in India; Asiatic lion count 2020, 674; Indian rhinoceros, more than 4,000.
- `national_symbol_of` is matched automatically against national_symbols.json, by name or scientific name and with a check on symbol type.

**GBIF occurrences** (`10_gbif_fetch.py`, queried 2026-11-26). I used `api.gbif.org/v1/occurrence/search`, sequentially, 300 rows per page, with a 0.3 s sleep. Filters:
`taxonKey=<accepted key>&decimalLatitude=-7,42&decimalLongitude=52,104&hasCoordinate=true&hasGeospatialIssue=false&occurrenceStatus=PRESENT&year=1990,2026&basisOfRecord=` HUMAN_OBSERVATION, OBSERVATION, MACHINE_OBSERVATION, PRESERVED_SPECIMEN, MATERIAL_SAMPLE, OCCURRENCE, MATERIAL_CITATION. Zoo records (LIVING_SPECIMEN) and fossils are excluded.
- Result sets over 3,000 records are paged by year, because deep offsets on GBIF are very slow (minutes per page).
- Population splits are done client-side by `countryCode`:
  - Sri Lankan elephant = Elephas maximus in LK; Asian elephant = Elephas maximus excluding LK.
  - Sri Lankan and Indian leopard are split the same way (Panthera pardus, LK / not LK).
  - Asiatic lion = Panthera leo in IN.
  - Ganges dolphin = P. gangetica excluding PK; Indus dolphin = its own key.
- **Sampled species.** Indian peafowl (510,382 records in the bbox) and great hornbill (26,819) exceed the 25k cap. I faceted them on `gadmLevel2Gid` and took the first page of each district, with limit = 25,000 × share of records, at least 5 and at most 300. That gave 21,057 and 12,133 records. Their `sp_` columns show where the species is present and roughly where it is common. Do not compare them in absolute terms with other species.
- **Mapping to hexes** (`11_hex_wildlife.py`): `H.lonlat_to_hex`; records off the grid are dropped. I kept records with coordinate uncertainty ≤ 40 km or unknown. The 40 km limit is deliberate: iNaturalist obscures threatened species to a random point in a ~0.2° cell (reported uncertainty ≈ 31 km). With a 25 km cut I lost 97% of Sri Lankan elephant records and 60% of tiger records. Such records can be off by about one hex.
- Totals: 94,048 records used in 4,675 hexes. The highest `n_species` is 12, in Chitwan hexes (-3_49, -3_50); the next is the Anamalai/Valparai hexes (11).
- **Licence mix of the records used:** CC BY 4.0 64,958; CC BY-NC 4.0 24,964; CC0 4,126. Per species it is in `gbif_summary.json`. The CC BY-NC share means non-commercial use only unless those records are filtered out.
- **Citation:** GBIF.org (26 November 2026) GBIF Occurrence Search, https://www.gbif.org (API queries listed above). This is a search-API pull, not a DOI download. For publication, make an equivalent `occurrence/download` request and cite its DOI.

**Sampling-bias caveat (important).** Occurrences reflect where people look and report, not where animals live:
- eBird and iNaturalist hotspots, national parks, cities and tourist circuits dominate. Examples: Tadoba and Bandhavgarh for tigers, Chitwan for rhinos, Valparai for lion-tailed macaques.
- Empty hexes mean "no records", not "absent".
- Pakistan, Bhutan, Myanmar and Afghanistan are under-recorded. Marine species are recorded mostly near dive sites.
- Use `n_species` or `gbif_occ_total` as an "observed biodiversity / wildlife-tourism" lens, never as a range map.

**Wildlife sites.** I curated 52 sites, mainly 33 national parks and 9 tiger reserves.
- Coordinates and area, from the infra domain's `points_protected_areas.parquet`:
  - 21 sites: the WDPA record (Nov 2026) matched by name.
  - 22 sites: the OSM polygon matched by Wikidata QID, with area from Wikidata P2046.
  - 9 sites: Wikidata P625 coordinates only.
- Established year is Wikidata P571/P1619, falling back to WDPA STATUS_YR.
- Known quirks:
  - Areas are protected-area (core) areas. Tiger reserves including buffer zones are larger.
  - Baa Atoll's area (7.3 km²) is its land area.
  - The Hingol WDPA polygon is 1,638 km², while Wikidata gives 6,100 km².
  - Pench, Gahirmatha and Phobjikha have no area.

**National symbols.** Wikidata P2238 ("official symbol") is almost empty for South Asia; only Bangladesh's flower is there. So everything comes from Wikipedia:
- India, Pakistan, Sri Lanka and the Maldives: tables on the "National symbols of …" pages.
- Bangladesh, Nepal and Bhutan: sentences on the same pages, matched with regular expressions and checked by hand.
- Indian states/UTs: *List of Indian state symbols*. Assam, Karnataka, Kerala and Uttarakhand are excerpted there and come from their own "List of … state symbols" pages.
- Pakistan provinces: animal and bird from *List of animals representing first-level administrative country subdivisions*; Sindh's tree and the alternative Sindh bird (black partridge vs Sind sparrow — both kept, with a note) come from the Sindh article.
- Scientific names are validated against Wikidata P225, and `common_name_en` is added. Local-language names (e.g. Karnataka "Aane") are kept in `value`.
- `official: false` marks items the page calls unofficial or "regarded as": Nepal's national fruit and the Maldives' fruit.
- The Pakistani Punjab is named "Punjab (Pakistan)", to avoid confusion with the Indian state.

## Spot checks (real values)
- Peaks:
  - Everest 8,849 m (2020 survey; Wikidata median 8,848), prominence 8,849, first ascent 1953 by Edmund Hillary and Tenzing Norgay, hex 7_53.
  - K2 8,611 m, prominence 4,020, 1954 (Achille Compagnoni & Lino Lacedelli), Karakoram-crest boundary note.
  - Kangchenjunga 8,586 m, 1955 (Joe Brown and George Band).
- Nanda Devi: 7,817 m in the Wikipedia list, 7,816 m in Wikidata. First ascent 1936 by Noel Odell and Bill Tilman.
- Tirich Mir 7,708 m, prominence 3,910, 1950 (A. Næss, P. Kvernberg, H. Berg, T. Streather).
- Saltoro Kangri 7,742 m, 1962 (Y. Takamura, A. Saito, Capt. Bashir), Saltoro Ridge note.
- Gangkhar Puensum 7,570 m, `unclimbed=True`.
- Rivers:
  - Indus 3,180 km, basin 1,120,000 km², 5,533 m³/s.
  - Brahmaputra 2,880 km, 21,319 m³/s.
  - Godavari 1,465 km.
  - Kaveri 800 km, basin 81,155 km².
- GBIF hot spots:
  - Asiatic lion: hex -51_9 (70.84°E, 21.16°N = Gir), 48 records.
  - Indian rhinoceros: -3_49 (Chitwan), 213.
  - Whale shark: 12_-105 (South Ari Atoll), 78.
  - Indus dolphin: -80_53 (Sukkur–Guddu reach), 28.
  - Takin: 22_50 (western Bhutan), 16.
  - Bengal tiger: -4_2 (Tadoba), 622.
- Country richness (GBIF species with records since 1990):
  - India: 1,491 birds, 358 mammals, 347 amphibians.
  - Nepal: 909 birds.
  - Sri Lanka: 511 birds, 99 amphibians.
  - Maldives: 175 birds.

## Gaps and caveats
- en.wikipedia `api.php` and the REST API returned HTTP 429 for long periods (the IP is shared with other agents). Plain `/wiki/<title>` pages worked and are cached, and `00_prefetch_wiki.py` retries patiently. www.wikidata.org `api.php` also returned 429; WDQS SPARQL was used instead.
- Climbers are missing for 37 of the 119 list peaks, for example sub-peaks that share an article, or articles whose infobox gives only a date. The year is still present.
- The Wikipedia list's country column follows the administering country. Shaksgam peaks are listed as China; Aksai Chin has no summit ≥ 7,200 m.
- Rivers: some infoboxes give no discharge (Hooghly, Son, Mahaweli, Kelani) or no basin (Hooghly, Ravi). Lengths follow the article; for example, the Meghna is 130 km in its infobox but 240 km in Wikidata.
- Per-hex biodiversity (distinct species per hex for birds or mammals) was **not** built: it would need tens of thousands of GBIF calls. Only country-level richness is provided.
- The GBIF maps API (tile density) is on a different host and was not used.
- I picked the 35 species by hand. Asian elephant and leopard are split into Indian/mainland and Sri Lankan populations by country, not by taxonomy.
