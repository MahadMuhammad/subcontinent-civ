# cityinfo — city encyclopedia (pipeline/71_cityinfo)

Per-city encyclopedia entries for the ~620 cities of `data/interim/cities/points_cities.parquet`
(key = `id`). Output: `city_info.parquet` (one row per city, list fields as JSON strings),
`columns.json`, `coverage_stats.json`, `coverage_table.md` (same table as below).
Sources: `pipeline/sources/cityinfo.json` (Wikipedia CC BY-SA 4.0 — attribute and link `wiki_url`;
Wikidata CC0; curated overrides).

**Scope change:** the lead asked to drop the neighbouring-countries map, so `neighbour_cities.parquet`
was **not** produced (script removed); all effort went to the 620 in-scope cities.

## Run order
```
python3 pipeline/71_cityinfo/71_fetch.py        # Wikidata entities, Wikipedia wikitext + intro extracts (batched), title search for cities w/o sitelink
python3 pipeline/71_cityinfo/72_landmarks.py    # WDQS wikibase:around items per city (landmark/institution candidates)
python3 pipeline/71_cityinfo/72b_people.py      # WDQS people born in each city (P19)
python3 pipeline/71_cityinfo/make_curated.py    # writes curated.json (hand-checked overrides, Lahore extended entry)
python3 pipeline/71_cityinfo/74_build.py        # -> city_info.parquet  (run once, then:)
python3 pipeline/71_cityinfo/71b_secondary.py   # admin-unit articles for cities still lacking a date
python3 pipeline/71_cityinfo/74_build.py        # rebuild using the secondary articles
python3 pipeline/71_cityinfo/75_docs.py         # columns.json, sources json, NOTES.md coverage
```
All raw responses are cached in `data/raw/cityinfo/` (wd_entities, wp_wikitext_b, wp_intro_b, sparql,
wp_pageprops, wp_search). Requests: ≤ 4/s, custom User-Agent, exponential back-off on 429/5xx (the shared IP
was throttled most of the time by both Wikipedia and Wikidata, so everything that could be batched was batched:
wikitext 20 titles/request, intros 20/request, entities 50/request, SPARQL 6–40 cities/query).
The Wikipedia REST `/page/summary` endpoint returned 429 continuously, so the lead comes from TextExtracts
(`prop=extracts&exintro`) instead — same text.

## Method
* **Article**: `points_cities.article`, else the item's enwiki sitelink, else a Wikipedia search for
  "<name> <admin1>" accepted only if the hit's coordinates are within 15 km (search resolved a handful).
* **summary**: first 2–4 sentences (≤ 650 chars) of the plain-text lead, with pronunciation / native-script
  parentheticals removed. Wikidata description fallback when no article.
* **founded_year / founded_text / confidence** — priority:
  1. `curated.json` (≈30 ancient or flagship cities; each restates the Wikipedia article section named in
     `founded_source`, with hedged wording, e.g. Varanasi "c. 800 BCE (artefacts from excavations in the city);
     nearby Aktha and Ramnagar sites go back to c. 1800 BCE").
  2. Earliest of: infobox `established_*`/`founded` fields whose title is a founding (Founded/Settled/Established,
     not Municipal/Corporation/District…), Wikidata P571 inception, and article sentences where the *city* is the
     subject of founded/established/built/settled (strict regex: "<city|the city|the town> … was founded", "founded the
     city of <city>", "foundation of <city>"). A text date > 1500 years older than an infobox/WD date needs an explicit
     found/establish verb.
  3. If that date is ≥ 1800 and the article's history mentions the city ≥ 150 years earlier, the infobox date is
     treated as municipal and the earliest mention is used instead (`first mention`).
  4. Wikidata P1249 (earliest written record) → earliest dated sentence in lead/etymology/history that mentions the
     city (≤ 1950) → infobox municipal date → municipal/administrative sentence → earliest dated reference anywhere
     in the article ("existed by …") → same rules on the surrounding upazila/tehsil/district article.
  Centuries map to their first year (11th century = 1001, 6th century BCE = −600; "late"/"mid" shift +75/+50).
  `age_years = 2026 − founded_year` (BCE counts one less: no year 0). `founding_candidates` keeps the audit trail.
* **nicknames**: Wikidata P1449 (en) + infobox nickname(s) + "(also/popularly) known as the …" phrases in lead /
  etymology / culture (must contain City/Capital/Gateway/…; former names excluded) + curated.
* **known_for**: sentences with known/famous/renowned for, home to, UNESCO/World Heritage, major hub/centre,
  shortened to the "Known for …"/"Home to …" clause where possible; lead and economy/culture/tourism sections first.
* **history**: first sentence of the History section + one dated sentence per sub-section, ≤ 5 sentences / 950 chars;
  sentences beginning with dangling pronouns ("The latter", "He", …) are skipped as openers.
* **languages**: census pie chart in the article (label/value pairs, mostly Census of India 2011 mother tongue),
  infobox official/spoken languages, else language names in Languages/Demographics sentences.
* **famous_food**: curated list for ~60 major cities (well-known culinary associations), then a ~250-dish lexicon
  (`lexicon.py`) matched in Cuisine/Food/Culture/Economy/lead sections; generic dishes (biryani, samosa, lassi…) only
  count inside Cuisine/Food sections or "famous/known/popular" sentences.
* **landmarks**: Wikidata items with coordinates within 4/6/10/15 km (by population) of the city's Wikidata point,
  without a population (P1082) statement, classified by instance-of label (fort, mosque, temple, museum, garden,
  stadium, ghat, gate, tomb…; settlements/admin/transport/companies/events excluded), each item assigned to the
  nearest city, ranked by sitelinks, top 8. Note: this is a radius search, not the P131 chain — P131 in South Asia
  usually points at districts, so the chain missed most monuments. Fallback for cities with < 3: wikilinks in the
  article's Tourism/Landmarks/Places-of-interest sections (QIDs via pageprops).
* **institutions**: same radius items whose type is university/college/institute/school/hospital/library.
* **notable_people_extra**: Wikidata P19 = city item, ≥ 8 sitelinks, top 12 by sitelinks.
* **sister cities** P190; **elevation** infobox `elevation_m` else P2044; **area** infobox `area_total_km2` else
  P2046 (unit-converted); **demonym** infobox else P1549.

## Lahore (PAK-002) — extended entry
`history_long` (8 eras: origins & Lava legend / Hudud al-'Alam 982; Ghaznavids & Data Ganj Bakhsh; Delhi Sultanate
& Aibak; Mughal capital — Akbar, Jahangir, Shah Jahan, Aurangzeb, UNESCO 1981; Ranjit Singh's Sikh Empire;
British Punjab & institutions, Kipling, Purna Swaraj 1929, Bhagat Singh; Lahore Resolution 23 March 1940 &
Minar-e-Pakistan; Partition 1947 to the 2020 Orange Line), `culture_text` (Sufi shrines, Mela Chiraghan, Basant,
UNESCO City of Literature 2019, Iqbal/Faiz/Manto, Lahore Literary Festival, Lollywood, food streets, cricket),
`known_for`, 20 pinned landmarks with QIDs, 10 institutions (Punjab University, GCU, LUMS, KEMU, NCA, UET, FCC,
Kinnaird, Aitchison, LSE), 18 famous people (born in or closely tied to Lahore, each with a note), `fun_facts`,
famous food (nihari, halwa puri, siri paye, chargha, Lahori fish, kulfi falooda, lassi, haleem, seekh kebab).
Founded: "between the 1st and 7th centuries CE (Wikipedia estimate); first named in the Hudud al-'Alam (982 CE)"
→ `founded_year = 1`, confidence `estimated`, `first_mention_year` = 982.

## Caveats
* Small towns (mostly Pakistani Punjab tehsil towns, Indian district towns, Nepali municipalities) have stub
  articles with no history at all; for them the date is often only a municipal/administrative date or the
  earliest dated reference ("existed by 1901 — school founded"), flagged by `confidence`. Treat
  `municipal status` and "existed by" dates as lower bounds, not founding dates.
* "first mention" dates can refer to the city as part of a wider region (e.g. "In 684 BC Arrah was part of the
  region ruled by the Haryanka dynasty") — the evidence sentence is kept in `founded_evidence`.
* Automatically extracted `known_for` items are article sentences (CC BY-SA), not rewritten; a few are generic.
* Wikidata "around" landmarks can include items in a neighbouring city's outskirts when two cities are < 2 radii
  apart (each item is assigned to the nearest city only).
* `famous_food` for cities without a curated list relies on the article mentioning dishes — 2/3 of towns have none.
* Not done: per-city festivals list, climate; P131-chain landmarks (radius search used instead, see above).

## Coverage (620 cities)

| field | cities | share |
|---|---|---|
| summary | 619 | 99.8% |
| founded_year | 544 | 87.7% |
| history | 464 | 74.8% |
| nicknames | 234 | 37.7% |
| known_for | 482 | 77.7% |
| landmarks | 403 | 65.0% |
| languages | 544 | 87.7% |
| famous_food | 127 | 20.5% |
| institutions | 339 | 54.7% |
| notable_people_extra | 426 | 68.7% |
| sister_cities | 52 | 8.4% |
| elevation_m | 546 | 88.1% |
| area_km2 | 500 | 80.6% |
| demonym | 208 | 33.5% |
| summary+founded | 543 | 87.6% |

Date confidence: documented founding 243, first mention 230, none 76, municipal status 41, archaeological 22, modern planned city 6, estimated 2

Founded by country: {"BGD": "43/44", "BTN": "4/5", "IND": "367/407", "LKA": "10/10", "MDV": "3/3", "NPL": "20/28", "PAK": "97/123"}

## Spot checks
* Lahore (PAK-002): founded 1 (estimated) — between the 1st and 7th centuries CE (Wikipedia estimate); first named in the Hudud al-'Alam (982 CE); legend credits Lava (Loh), son of Rama; age 2025
* Varanasi (IND-031): founded -800 (archaeological) — c. 800 BCE (artefacts from excavations in the city); nearby Aktha and Ramnagar sites go back to c. 1800 BCE; capital of the Kashi kingdom by the 6th century BCE; age 2825
* Dhaka (BGD-001): founded 1610 (documented founding) — 1610 (as Jahangirnagar); age 416
* Kathmandu (NPL-001): founded 185 (archaeological) — 2nd century CE (oldest dated find, a statue of 185 CE; Licchavi era from c. 400 CE); one of the oldest continuously inhabited places in the world; age 1841
* Colombo (LKA-001): founded 1301 (first mention) — 14th century (Ibn Battuta's 'Kalanpu'); Portuguese fort begun 1517, later Dutch and British colonial capital; age 725
* Thimphu (BTN-001): founded 1955 (documented founding) — 1955 (replaced Punakha as seat of government; officially capital in 1961); age 71
* Malé (MDV-001): founded 401 (documented founding) — 5th century; age 1625
* Karachi (PAK-001): founded 1729 (documented founding) — 1729 (fortified village of Kolachi-jo-Goth); the region has been inhabited for millennia; age 297
* Anuradhapura (LKA-006): founded -437 (documented founding) — 437 BCE (traditional founding as capital per the Mahavamsa); excavations show Iron Age settlement from c. 900 BCE; age 2462
* Patna (IND-017): founded -490 (documented founding) — 490 BCE (Pataliputra, founded by the Magadha king Ajatashatru's line per Buddhist tradition); age 2515

## Per-city coverage table

(nick/known_for/landmarks/langs/food/instit/people = number of items)

| key | name | summary | founded | confidence | history | nick | known_for | landmarks | langs | food | instit | people |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| BGD-001 | Dhaka | Y | 1610 | documented founding | Y | 4 | 8 | 8 | 3 | 10 | 8 | 8 |
| BGD-002 | Chattogram | Y | -400 | documented founding | Y | 5 | 8 | 8 | 3 | 3 | 8 | 8 |
| BGD-003 | Khulna | Y | 1842 | documented founding | Y | 0 | 4 | 8 | 2 | 2 | 8 | 8 |
| BGD-004 | Rangpur | Y | 1575 | documented founding | Y | 1 | 2 | 6 | 1 | 0 | 8 | 7 |
| BGD-005 | Mymensingh | Y | 1787 | documented founding | Y | 3 | 3 | 8 | 1 | 2 | 8 | 8 |
| BGD-006 | Rajshahi | Y | 1634 | documented founding | Y | 3 | 6 | 8 | 2 | 2 | 8 | 8 |
| BGD-007 | Sylhet | Y | 1301 | first mention | Y | 0 | 5 | 8 | 2 | 3 | 8 | 8 |
| BGD-008 | Bogura | Y | -300 | archaeological | Y | 0 | 6 | 3 | 0 | 1 | 8 | 8 |
| BGD-009 | Sirajganj | Y | 1800 | documented founding | Y | 0 | 1 | 3 | 0 | 0 | 2 | 1 |
| BGD-010 | Cumilla | Y | 1890 | documented founding | Y | 0 | 1 | 6 | 1 | 1 | 8 | 8 |
| BGD-011 | Barishal | Y | -300 | archaeological | Y | 1 | 3 | 5 | 1 | 0 | 8 | 8 |
| BGD-012 | Brahmanbaria | Y | 1700 | documented founding | Y | 1 | 0 | 4 | 0 | 0 | 4 | 5 |
| BGD-013 | Faridpur | Y | 1869 | municipal status | Y | 0 | 1 | 7 | 0 | 0 | 8 | 4 |
| BGD-014 | Feni | Y | 1958 | municipal status | - | 0 | 1 | 3 | 0 | 0 | 6 | 0 |
| BGD-015 | Kushtia | Y | 1869 | documented founding | - | 1 | 4 | 8 | 0 | 3 | 8 | 3 |
| BGD-016 | Tangail | Y | 1887 | documented founding | Y | 0 | 0 | 2 | 0 | 2 | 0 | 2 |
| BGD-017 | Dinajpur | Y | 1869 | first mention | Y | 0 | 3 | 3 | 0 | 1 | 7 | 2 |
| BGD-018 | Jashore | Y | 1450 | documented founding | Y | 0 | 1 | 4 | 0 | 0 | 8 | 3 |
| BGD-019 | Chandpur | Y | 1896 | documented founding | - | 1 | 0 | 2 | 0 | 0 | 3 | 0 |
| BGD-020 | Cox's Bazar | Y | 801 | first mention | Y | 2 | 2 | 8 | 1 | 0 | 0 | 2 |
| BGD-021 | Narsingdi | Y | 1901 | first mention | Y | 0 | 2 | 2 | 0 | 0 | 3 | 0 |
| BGD-022 | Naogaon | Y | 1963 | municipal status | Y | 0 | 1 | 0 | 0 | 0 | 1 | 0 |
| BGD-023 | Pabna | Y | 1835 | municipal status | - | 0 | 1 | 0 | 0 | 0 | 2 | 5 |
| BGD-024 | Jamalpur | Y | 1869 | documented founding | - | 0 | 1 | 2 | 0 | 0 | 4 | 0 |
| BGD-025 | Jhenaidah | Y | 1701 | first mention | Y | 0 | 1 | 0 | 0 | 0 | 0 | 0 |
| BGD-026 | Satkhira | Y | 1852 | first mention | Y | 0 | 1 | 1 | 0 | 0 | 2 | 3 |
| BGD-027 | Maijdee | Y | 1953 | municipal status | - | 0 | 1 | 0 | 0 | 0 | 2 | 0 |
| BGD-028 | Sherpur | Y | 1962 | municipal status | - | 0 | 1 | 1 | 0 | 0 | 1 | 0 |
| BGD-029 | Kishoreganj | Y | 1921 | municipal status | - | 0 | 1 | 4 | 0 | 0 | 4 | 2 |
| BGD-030 | Chowmuhani | Y | 1943 | first mention | - | 0 | 0 | 0 | 0 | 0 | 6 | 0 |
| BGD-031 | Shariatpur | Y | 1990 | municipal status | - | 0 | 1 | 1 | 0 | 0 | 2 | 0 |
| BGD-032 | Bhola | Y | 1876 | first mention | - | 0 | 1 | 3 | 0 | 0 | 1 | 0 |
| BGD-033 | Chandanaish | Y | 1983 | municipal status | - | 0 | 0 | 0 | 0 | 0 | 1 | 0 |
| BGD-034 | Belkuchi | Y | 1921 | municipal status | - | 0 | 0 | 2 | 0 | 0 | 3 | 0 |
| BGD-035 | Chakaria | - | 1793 | municipal status | - | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| BGD-036 | Dohar | Y |  | nan | Y | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| BGD-037 | Satkania | Y | 2003 | documented founding | - | 0 | 0 | 0 | 0 | 0 | 3 | 0 |
| BGD-038 | Bajitpur | Y | 1835 | municipal status | Y | 0 | 0 | 0 | 0 | 0 | 1 | 0 |
| BGD-039 | Lalpur | Y | 1869 | documented founding | Y | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| BGD-040 | Golapganj | Y | 2001 | documented founding | - | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| BGD-041 | Kalihati | Y | 1998 | municipal status | - | 0 | 0 | 1 | 0 | 0 | 1 | 0 |
| BGD-042 | Fatikchhari | Y | 1918 | documented founding | Y | 0 | 2 | 0 | 0 | 0 | 2 | 0 |
| BGD-043 | Sandwip | Y | 1999 | municipal status | Y | 0 | 0 | 0 | 0 | 0 | 1 | 0 |
| BGD-044 | Kazipur | Y | 1920 | municipal status | - | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| BTN-001 | Thimphu | Y | 1955 | documented founding | Y | 0 | 6 | 8 | 3 | 4 | 6 | 8 |
| BTN-002 | Phuntsholing | Y | 1958 | first mention | Y | 0 | 1 | 3 | 0 | 0 | 0 | 0 |
| BTN-003 | Paro | Y | 1649 | first mention | - | 0 | 4 | 4 | 0 | 0 | 1 | 0 |
| BTN-004 | Gelephu | Y | 2010 | modern planned city | Y | 1 | 1 | 1 | 0 | 0 | 0 | 2 |
| BTN-005 | Samdrup Jongkhar | Y |  | nan | - | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| IND-001 | Delhi | Y | 1052 | documented founding | Y | 2 | 4 | 8 | 10 | 10 | 8 | 8 |
| IND-002 | Mumbai | Y | 1276 | documented founding | Y | 4 | 8 | 8 | 5 | 6 | 8 | 5 |
| IND-003 | Kolkata | Y | 1690 | documented founding | Y | 4 | 8 | 8 | 8 | 9 | 8 | 8 |
| IND-004 | Chennai | Y | 1639 | documented founding | Y | 4 | 8 | 8 | 6 | 7 | 8 | 8 |
| IND-005 | Bengaluru | Y | 1537 | documented founding | Y | 4 | 8 | 8 | 10 | 7 | 8 | 8 |
| IND-006 | Hyderabad | Y | 1591 | documented founding | Y | 1 | 8 | 8 | 5 | 10 | 8 | 8 |
| IND-007 | Ahmedabad | Y | 1001 | documented founding | Y | 1 | 8 | 8 | 7 | 7 | 8 | 8 |
| IND-008 | Pune | Y | 758 | documented founding | Y | 4 | 8 | 8 | 7 | 10 | 8 | 8 |
| IND-009 | Surat | Y | 1500 | documented founding | Y | 1 | 8 | 7 | 7 | 8 | 3 | 8 |
| IND-010 | Jaipur | Y | 1727 | documented founding | Y | 2 | 6 | 8 | 7 | 7 | 8 | 8 |
| IND-011 | Kanpur | Y | 1750 | documented founding | Y | 3 | 3 | 8 | 4 | 0 | 4 | 8 |
| IND-012 | Lucknow | Y | -600 | first mention | Y | 4 | 8 | 8 | 3 | 10 | 8 | 8 |
| IND-013 | Nagpur | Y | 1701 | documented founding | Y | 4 | 8 | 8 | 7 | 6 | 7 | 8 |
| IND-014 | Indore | Y | 464 | first mention | Y | 2 | 8 | 8 | 8 | 10 | 4 | 8 |
| IND-015 | Coimbatore | Y | 101 | first mention | Y | 2 | 8 | 8 | 6 | 3 | 8 | 8 |
| IND-016 | Kochi | Y | 1401 | first mention | Y | 1 | 8 | 8 | 4 | 4 | 8 | 8 |
| IND-017 | Patna | Y | -490 | documented founding | Y | 0 | 5 | 8 | 5 | 10 | 8 | 8 |
| IND-018 | Kozhikode | Y | 1 | first mention | Y | 2 | 6 | 8 | 3 | 3 | 6 | 8 |
| IND-019 | Bhopal | Y | 1001 | documented founding | Y | 1 | 6 | 8 | 4 | 1 | 8 | 8 |
| IND-020 | Thrissur | Y | -1000 | archaeological | Y | 2 | 8 | 8 | 3 | 2 | 8 | 0 |
| IND-021 | Vadodara | Y | 501 | first mention | Y | 3 | 4 | 8 | 4 | 0 | 3 | 8 |
| IND-022 | Agra | Y | 1489 | first mention | Y | 2 | 7 | 8 | 3 | 10 | 2 | 8 |
| IND-023 | Visakhapatnam | Y | 1001 | archaeological | Y | 2 | 8 | 8 | 4 | 0 | 8 | 8 |
| IND-024 | Malappuram | Y | 1000 | first mention | Y | 2 | 3 | 4 | 0 | 0 | 1 | 8 |
| IND-025 | Thiruvananthapuram | Y | 1101 | first mention | Y | 2 | 8 | 8 | 9 | 10 | 8 | 8 |
| IND-026 | Kannur | Y | 1505 | documented founding | Y | 0 | 0 | 8 | 0 | 0 | 1 | 0 |
| IND-027 | Ludhiana | Y | 1480 | documented founding | Y | 2 | 8 | 8 | 3 | 0 | 3 | 8 |
| IND-028 | Nashik | Y | -200 | archaeological | Y | 1 | 2 | 5 | 5 | 0 | 2 | 7 |
| IND-029 | Vijayawada | Y | 626 | first mention | Y | 1 | 6 | 8 | 2 | 1 | 6 | 8 |
| IND-030 | Madurai | Y | -300 | first mention | Y | 6 | 7 | 8 | 3 | 3 | 5 | 8 |
| IND-031 | Varanasi | Y | -800 | archaeological | Y | 2 | 8 | 8 | 5 | 6 | 8 | 8 |
| IND-032 | Meerut | Y | -273 | archaeological | Y | 0 | 6 | 8 | 2 | 2 | 2 | 8 |
| IND-033 | Rajkot | Y | 1612 | documented founding | Y | 0 | 5 | 6 | 2 | 0 | 1 | 8 |
| IND-034 | Jamshedpur | Y | 1919 | documented founding | Y | 1 | 4 | 4 | 10 | 1 | 6 | 8 |
| IND-035 | Chandigarh | Y | 1952 | modern planned city | Y | 1 | 2 | 8 | 10 | 0 | 8 | 7 |
| IND-036 | Jabalpur | Y | -300 | first mention | Y | 1 | 8 | 4 | 5 | 4 | 5 | 8 |
| IND-037 | Srinagar | Y | 501 | first mention | Y | 0 | 7 | 8 | 5 | 5 | 8 | 8 |
| IND-038 | Asansol | Y | 1885 | documented founding | Y | 2 | 1 | 2 | 6 | 0 | 6 | 3 |
| IND-039 | Prayagraj | Y | -1200 | documented founding | Y | 3 | 4 | 8 | 3 | 0 | 8 | 8 |
| IND-040 | Dhanbad | Y | 1956 | documented founding | Y | 2 | 3 | 1 | 9 | 0 | 4 | 5 |
| IND-041 | Chhatrapati Sambhajinagar | Y | 1592 | documented founding | Y | 1 | 5 | 8 | 4 | 2 | 3 | 7 |
| IND-042 | Amritsar | Y | 1574 | documented founding | Y | 5 | 5 | 8 | 2 | 5 | 5 | 8 |
| IND-043 | Jodhpur | Y | 1459 | documented founding | Y | 2 | 7 | 8 | 6 | 7 | 5 | 8 |
| IND-044 | Ranchi | Y | 301 | first mention | Y | 1 | 1 | 8 | 10 | 0 | 8 | 7 |
| IND-045 | Raipur | Y | 501 | first mention | Y | 0 | 1 | 4 | 0 | 0 | 5 | 6 |
| IND-046 | Kollam | Y | 825 | documented founding | Y | 4 | 6 | 8 | 2 | 1 | 5 | 0 |
| IND-047 | Gwalior | Y | 600 | documented founding | - | 3 | 8 | 8 | 4 | 8 | 5 | 7 |
| IND-048 | Bhilai | Y | 1998 | municipal status | Y | 1 | 3 | 4 | 0 | 0 | 4 | 4 |
| IND-049 | Tiruchirappalli | Y | -300 | first mention | Y | 1 | 5 | 8 | 6 | 1 | 6 | 8 |
| IND-050 | Kota | Y | 1301 | documented founding | Y | 1 | 4 | 6 | 7 | 0 | 1 | 4 |
| IND-051 | Guwahati | Y | -200 | archaeological | Y | 3 | 4 | 8 | 7 | 3 | 8 | 8 |
| IND-052 | Solapur | Y | 1871 | first mention | Y | 1 | 4 | 3 | 5 | 0 | 2 | 7 |
| IND-053 | Hubli–Dharwad | Y | 1962 | documented founding | - | 0 | 0 | 4 | 0 | 1 | 8 | 1 |
| IND-054 | Bareilly | Y | 1537 | documented founding | Y | 1 | 3 | 5 | 2 | 1 | 7 | 8 |
| IND-055 | Mysore | Y | 1501 | first mention | Y | 5 | 8 | 8 | 1 | 2 | 8 | 8 |
| IND-056 | Moradabad | Y | 1625 | documented founding | Y | 1 | 5 | 0 | 2 | 8 | 0 | 7 |
| IND-057 | Aligarh | Y | 1753 | documented founding | Y | 0 | 4 | 3 | 2 | 0 | 4 | 8 |
| IND-058 | Jalandhar | Y | 100 | documented founding | Y | 0 | 0 | 5 | 2 | 0 | 5 | 7 |
| IND-059 | Bhubaneswar | Y | -100 | documented founding | Y | 3 | 2 | 8 | 7 | 6 | 8 | 8 |
| IND-060 | Salem | Y | 1 | first mention | Y | 1 | 4 | 6 | 2 | 2 | 2 | 3 |
| IND-061 | Saharanpur | Y | 1399 | first mention | Y | 1 | 3 | 8 | 3 | 1 | 1 | 8 |
| IND-062 | Gorakhpur | Y | 901 | first mention | Y | 0 | 2 | 3 | 3 | 0 | 3 | 8 |
| IND-063 | Guntur | Y | 1788 | first mention | Y | 1 | 5 | 1 | 5 | 0 | 6 | 8 |
| IND-064 | Amravati | Y | 1097 | documented founding | Y | 1 | 1 | 0 | 5 | 0 | 3 | 8 |
| IND-065 | Bikaner | Y | 1488 | documented founding | Y | 1 | 4 | 4 | 6 | 7 | 5 | 8 |
| IND-066 | Siliguri | Y | 1816 | first mention | Y | 3 | 5 | 8 | 7 | 0 | 6 | 6 |
| IND-067 | Warangal | Y | 1163 | documented founding | Y | 1 | 4 | 8 | 1 | 2 | 4 | 2 |
| IND-068 | Cuttack | Y | 989 | documented founding | Y | 2 | 8 | 7 | 5 | 7 | 8 | 8 |
| IND-069 | Firozabad | Y | 1737 | first mention | Y | 0 | 2 | 2 | 2 | 0 | 0 | 1 |
| IND-070 | Bhavnagar | Y | 1723 | documented founding | Y | 2 | 2 | 5 | 1 | 1 | 1 | 6 |
| IND-071 | Dehradun | Y | 1601 | documented founding | Y | 1 | 7 | 4 | 6 | 0 | 8 | 8 |
| IND-072 | Durgapur | Y | 1765 | first mention | Y | 1 | 3 | 5 | 5 | 0 | 3 | 3 |
| IND-073 | Nanded Waghala | Y | 1610 | documented founding | Y | 4 | 2 | 6 | 5 | 0 | 1 | 2 |
| IND-074 | Kolhapur | Y | 904 | documented founding | Y | 2 | 2 | 8 | 5 | 4 | 2 | 8 |
| IND-075 | Ajmer | Y | 1001 | documented founding | Y | 1 | 5 | 8 | 4 | 0 | 4 | 8 |
| IND-076 | Kalaburagi | Y | 1308 | first mention | Y | 0 | 4 | 6 | 6 | 0 | 4 | 2 |
| IND-077 | Ujjain | Y | -700 | archaeological | Y | 0 | 3 | 6 | 6 | 0 | 2 | 8 |
| IND-078 | Jhansi | Y | 1613 | documented founding | Y | 2 | 3 | 4 | 2 | 1 | 2 | 8 |
| IND-079 | Sangli-Miraj & Kupwad | Y | 1998 | municipal status | - | 0 | 3 | 1 | 4 | 0 | 2 | 0 |
| IND-080 | Jammu | Y | 801 | first mention | Y | 1 | 3 | 8 | 6 | 3 | 7 | 8 |
| IND-081 | Nellore | Y | -300 | first mention | Y | 1 | 4 | 0 | 1 | 2 | 2 | 8 |
| IND-082 | Mangalore | Y | 715 | first mention | Y | 0 | 7 | 8 | 10 | 5 | 8 | 8 |
| IND-083 | Belgaum | Y | 1176 | documented founding | Y | 0 | 5 | 3 | 6 | 3 | 3 | 8 |
| IND-084 | Jamnagar | Y | 1540 | documented founding | Y | 0 | 7 | 4 | 2 | 1 | 1 | 5 |
| IND-085 | Tirunelveli | Y | -300 | first mention | Y | 2 | 5 | 4 | 2 | 1 | 6 | 4 |
| IND-086 | Malegaon | Y | 1740 | first mention | Y | 1 | 1 | 1 | 0 | 0 | 0 | 0 |
| IND-087 | Gaya | Y | -600 | first mention | Y | 0 | 3 | 4 | 6 | 1 | 3 | 1 |
| IND-088 | Jalgaon | Y | 1960 | documented founding | - | 1 | 2 | 8 | 3 | 0 | 1 | 1 |
| IND-089 | Udaipur | Y | 1559 | documented founding | Y | 2 | 8 | 8 | 6 | 0 | 8 | 8 |
| IND-090 | Tiruppur | Y | 1901 | first mention | Y | 3 | 1 | 8 | 2 | 0 | 0 | 1 |
| IND-091 | Davanagere | Y | 1911 | first mention | - | 2 | 2 | 2 | 6 | 0 | 1 | 4 |
| IND-092 | Kurnool | Y | 1501 | documented founding | Y | 1 | 2 | 1 | 3 | 0 | 4 | 2 |
| IND-093 | Akola | Y | 1803 | first mention | Y | 1 | 1 | 2 | 6 | 0 | 2 | 0 |
| IND-094 | Bokaro | Y | 1964 | modern planned city | - | 0 | 2 | 3 | 8 | 0 | 4 | 1 |
| IND-095 | Bellary | Y | 2004 | municipal status | Y | 0 | 2 | 2 | 8 | 0 | 0 | 3 |
| IND-096 | Patiala | Y | 1754 | documented founding | Y | 1 | 5 | 8 | 1 | 0 | 0 | 8 |
| IND-097 | Agartala | Y | 1830 | documented founding | Y | 1 | 2 | 6 | 4 | 0 | 8 | 3 |
| IND-098 | Bhagalpur | Y | 1577 | first mention | - | 1 | 8 | 4 | 3 | 1 | 5 | 8 |
| IND-099 | Muzaffarnagar | Y | 1399 | documented founding | Y | 1 | 1 | 1 | 2 | 0 | 0 | 8 |
| IND-100 | Bhatpara | Y | 1873 | first mention | - | 0 | 5 | 1 | 6 | 0 | 2 | 0 |
| IND-101 | Latur | Y | 601 | documented founding | Y | 1 | 1 | 2 | 4 | 0 | 0 | 1 |
| IND-102 | Dhule | Y | 1801 | first mention | Y | 0 | 2 | 0 | 8 | 0 | 2 | 2 |
| IND-103 | Rohtak | Y | 301 | first mention | Y | 0 | 1 | 0 | 4 | 0 | 4 | 8 |
| IND-104 | Korba | Y |  | nan | - | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| IND-105 | Bhilwara | Y | 1001 | first mention | Y | 2 | 6 | 1 | 6 | 0 | 0 | 1 |
| IND-106 | Berhampur | Y | 1672 | documented founding | Y | 1 | 3 | 8 | 4 | 0 | 3 | 8 |
| IND-107 | Muzaffarpur | Y | 1701 | documented founding | Y | 1 | 2 | 1 | 3 | 1 | 3 | 8 |
| IND-108 | Ahilyanagar | Y | 1490 | documented founding | Y | 0 | 6 | 5 | 7 | 0 | 0 | 8 |
| IND-109 | Mathura | Y | -1100 | archaeological | Y | 2 | 2 | 8 | 2 | 6 | 1 | 6 |
| IND-110 | Kadapa | Y | 915 | first mention | Y | 0 | 5 | 2 | 2 | 3 | 1 | 5 |
| IND-111 | Rajamahendravaram | Y | 1001 | first mention | Y | 1 | 3 | 5 | 2 | 0 | 3 | 8 |
| IND-112 | Bilaspur | Y | 1101 | first mention | Y | 2 | 8 | 8 | 2 | 1 | 3 | 4 |
| IND-113 | Shahjahanpur | Y | 1647 | documented founding | Y | 0 | 1 | 2 | 2 | 0 | 1 | 8 |
| IND-114 | Bijapur | Y | 1001 | documented founding | Y | 1 | 5 | 8 | 6 | 0 | 0 | 8 |
| IND-115 | Rampur | Y | 1774 | documented founding | Y | 0 | 7 | 8 | 3 | 6 | 1 | 8 |
| IND-116 | Shivamogga | Y | 301 | first mention | Y | 0 | 3 | 1 | 8 | 0 | 2 | 4 |
| IND-117 | Chandrapur | Y | 1201 | documented founding | Y | 1 | 2 | 0 | 4 | 0 | 3 | 1 |
| IND-118 | Junagadh | Y | -319 | documented founding | Y | 0 | 5 | 8 | 1 | 0 | 1 | 8 |
| IND-119 | Munger | Y | 301 | documented founding | Y | 1 | 5 | 3 | 5 | 0 | 1 | 3 |
| IND-120 | Alwar | Y | 1106 | documented founding | Y | 1 | 1 | 5 | 3 | 0 | 1 | 4 |
| IND-121 | Bardhaman | Y | 1657 | first mention | Y | 1 | 3 | 3 | 6 | 0 | 8 | 7 |
| IND-122 | Kakinada | Y | 1851 | first mention | Y | 3 | 8 | 5 | 1 | 1 | 3 | 5 |
| IND-123 | Nizamabad | Y | 401 | documented founding | Y | 2 | 4 | 3 | 4 | 5 | 2 | 1 |
| IND-124 | Parbhani | Y | 1610 | documented founding | - | 1 | 6 | 0 | 4 | 0 | 1 | 0 |
| IND-125 | Tumkur | Y |  | nan | - | 2 | 2 | 0 | 5 | 0 | 1 | 4 |
| IND-126 | Hisar | Y | 1354 | documented founding | Y | 2 | 4 | 5 | 3 | 1 | 5 | 8 |
| IND-127 | Ozhukarai | Y |  | nan | - | 0 | 0 | 4 | 3 | 0 | 2 | 0 |
| IND-128 | Bihar Sharif | Y | 401 | first mention | Y | 0 | 2 | 8 | 3 | 0 | 2 | 0 |
| IND-129 | Darbhanga | Y | 1501 | first mention | Y | 2 | 2 | 7 | 4 | 0 | 6 | 8 |
| IND-130 | Panipat | Y | 1526 | first mention | Y | 0 | 3 | 3 | 2 | 0 | 1 | 8 |
| IND-131 | Aizawl | Y | 1810 | documented founding | Y | 6 | 1 | 5 | 2 | 0 | 8 | 2 |
| IND-132 | Dewas | Y | 1701 | documented founding | Y | 0 | 0 | 0 | 4 | 0 | 0 | 2 |
| IND-133 | Tirupati | Y | 1001 | documented founding | Y | 3 | 4 | 8 | 4 | 1 | 7 | 3 |
| IND-134 | Ichalkaranji | Y | 1901 | first mention | Y | 2 | 2 | 1 | 6 | 0 | 0 | 1 |
| IND-135 | Karnal | Y | 1739 | first mention | Y | 0 | 2 | 1 | 2 | 0 | 4 | 7 |
| IND-136 | Bathinda | Y | 201 | first mention | Y | 1 | 3 | 2 | 1 | 0 | 1 | 3 |
| IND-137 | Jalna | Y | 1557 | first mention | Y | 2 | 0 | 1 | 0 | 0 | 0 | 1 |
| IND-138 | Purnia | Y | 1770 | documented founding | Y | 2 | 3 | 8 | 8 | 0 | 1 | 2 |
| IND-139 | Satna | Y |  | nan | Y | 0 | 3 | 0 | 4 | 0 | 0 | 2 |
| IND-140 | Maunath Bhanjan | Y | 1989 | documented founding | Y | 0 | 2 | 0 | 3 | 0 | 1 | 2 |
| IND-141 | Sonipat | Y | 1193 | first mention | Y | 0 | 0 | 4 | 3 | 0 | 0 | 8 |
| IND-142 | Farrukhabad | Y | 1714 | documented founding | Y | 0 | 1 | 0 | 2 | 0 | 0 | 3 |
| IND-143 | Sagar | Y | 1022 | first mention | Y | 1 | 4 | 8 | 4 | 1 | 3 | 5 |
| IND-144 | Rourkela | Y | 1954 | modern planned city | Y | 4 | 2 | 3 | 10 | 0 | 8 | 4 |
| IND-145 | Imphal | Y | 33 | first mention | Y | 0 | 2 | 8 | 6 | 0 | 7 | 8 |
| IND-146 | Ratlam | Y | 1652 | documented founding | Y | 0 | 1 | 0 | 1 | 0 | 0 | 1 |
| IND-147 | Hapur | Y | 1857 | first mention | Y | 0 | 2 | 0 | 2 | 0 | 0 | 1 |
| IND-148 | Arrah | Y | -684 | first mention | Y | 0 | 3 | 6 | 3 | 3 | 2 | 1 |
| IND-149 | Karimnagar | Y | 1724 | first mention | Y | 1 | 3 | 4 | 2 | 1 | 0 | 4 |
| IND-150 | Anantapur | Y | 1869 | municipal status | - | 0 | 2 | 3 | 5 | 0 | 2 | 3 |
| IND-151 | Sivakasi | Y | 1401 | documented founding | Y | 2 | 2 | 4 | 1 | 0 | 0 | 1 |
| IND-152 | Etawah | Y | 606 | first mention | Y | 1 | 1 | 7 | 2 | 0 | 2 | 7 |
| IND-153 | Tuni | Y | 1 | first mention | Y | 1 | 2 | 0 | 1 | 0 | 1 | 0 |
| IND-154 | Bharatpur | Y | 1733 | documented founding | Y | 0 | 1 | 3 | 5 | 0 | 1 | 4 |
| IND-155 | Begusarai | Y | 1972 | documented founding | - | 1 | 4 | 2 | 3 | 0 | 0 | 1 |
| IND-156 | Gandhidham | Y | 1947 | first mention | Y | 1 | 0 | 0 | 5 | 0 | 0 | 1 |
| IND-157 | Puducherry | Y | 1954 | documented founding | Y | 0 | 0 | 8 | 3 | 0 | 4 | 0 |
| IND-158 | Thoothukudi | Y | 1501 | first mention | Y | 2 | 4 | 2 | 2 | 0 | 4 | 2 |
| IND-159 | Sikar | Y | 1687 | documented founding | Y | 0 | 6 | 0 | 4 | 0 | 0 | 4 |
| IND-160 | Rewa | Y | 1869 | first mention | - | 0 | 0 | 0 | 4 | 0 | 1 | 3 |
| IND-161 | Mirzapur | Y | 1735 | documented founding | Y | 0 | 2 | 1 | 2 | 0 | 0 | 2 |
| IND-162 | Raichur | Y | -300 | documented founding | Y | 1 | 1 | 2 | 5 | 0 | 3 | 0 |
| IND-163 | Pali | Y | 1001 | first mention | Y | 0 | 2 | 0 | 4 | 0 | 0 | 0 |
| IND-164 | Ramagundam | Y |  | nan | - | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| IND-165 | Haridwar | Y | -322 | first mention | Y | 0 | 3 | 8 | 0 | 1 | 0 | 2 |
| IND-166 | Vizianagaram | Y | -900 | archaeological | Y | 1 | 1 | 2 | 1 | 0 | 3 | 8 |
| IND-167 | Katihar | Y |  | nan | - | 1 | 1 | 0 | 8 | 0 | 0 | 0 |
| IND-168 | Nagercoil | Y | 3 | first mention | Y | 4 | 4 | 8 | 4 | 0 | 5 | 8 |
| IND-169 | Sri Ganganagar | Y | 1927 | documented founding | Y | 1 | 1 | 6 | 7 | 0 | 0 | 2 |
| IND-170 | Thanjavur | Y | 1532 | documented founding | Y | 0 | 6 | 8 | 2 | 0 | 2 | 8 |
| IND-171 | Bulandshahr | Y | -1200 | first mention | Y | 0 | 1 | 7 | 2 | 0 | 0 | 8 |
| IND-172 | Murwara | Y | 1880 | documented founding | Y | 0 | 5 | 0 | 1 | 0 | 0 | 0 |
| IND-173 | Sambhal | Y | 1101 | documented founding | Y | 0 | 1 | 1 | 2 | 0 | 1 | 1 |
| IND-174 | Singrauli | Y | 601 | first mention | Y | 1 | 1 | 0 | 2 | 0 | 0 | 1 |
| IND-175 | Rampur Mathura | Y |  | nan | - | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| IND-176 | Nadiad | Y |  | nan | - | 1 | 2 | 3 | 3 | 0 | 0 | 5 |
| IND-177 | Naihati | Y | 1869 | first mention | - | 0 | 1 | 2 | 6 | 0 | 1 | 6 |
| IND-178 | Yamunanagar | Y |  | nan | Y | 0 | 2 | 5 | 4 | 0 | 0 | 1 |
| IND-179 | Bidar | Y | 1347 | first mention | Y | 2 | 3 | 5 | 5 | 0 | 0 | 4 |
| IND-180 | Burhanpur | Y | 1380 | documented founding | Y | 0 | 4 | 3 | 6 | 0 | 0 | 8 |
| IND-181 | Kharagpur | Y | 832 | first mention | Y | 0 | 3 | 1 | 6 | 0 | 6 | 2 |
| IND-182 | Dindigul | Y | -300 | documented founding | Y | 4 | 7 | 4 | 2 | 1 | 1 | 1 |
| IND-183 | Hospet | Y | 1520 | documented founding | Y | 3 | 2 | 1 | 6 | 0 | 0 | 0 |
| IND-184 | Gandhinagar | Y | 1960 | documented founding | Y | 0 | 0 | 5 | 0 | 0 | 6 | 3 |
| IND-185 | Malda | Y | 1925 | first mention | - | 1 | 1 | 1 | 2 | 0 | 7 | 2 |
| IND-186 | Ongole | Y | -230 | first mention | Y | 0 | 4 | 2 | 1 | 0 | 1 | 1 |
| IND-187 | Eluru | Y | 101 | documented founding | Y | 1 | 7 | 2 | 1 | 0 | 0 | 3 |
| IND-188 | Deoghar | Y |  | nan | - | 1 | 4 | 3 | 2 | 0 | 1 | 0 |
| IND-189 | Chapra | Y | -2500 | archaeological | - | 0 | 2 | 0 | 3 | 0 | 0 | 1 |
| IND-190 | Haldia | Y | 1870 | first mention | Y | 1 | 0 | 1 | 5 | 0 | 3 | 2 |
| IND-191 | Khandwa | Y |  | nan | Y | 0 | 1 | 1 | 6 | 0 | 1 | 3 |
| IND-192 | Puri | Y | 701 | documented founding | Y | 3 | 3 | 8 | 5 | 2 | 2 | 8 |
| IND-193 | Nandyal | Y | 901 | first mention | Y | 0 | 4 | 4 | 1 | 0 | 0 | 0 |
| IND-194 | Morena | Y |  | nan | - | 1 | 4 | 2 | 3 | 1 | 0 | 0 |
| IND-195 | Amroha | Y | 1201 | first mention | - | 0 | 3 | 0 | 2 | 1 | 0 | 7 |
| IND-196 | Anand | Y |  | nan | - | 2 | 5 | 0 | 3 | 0 | 3 | 1 |
| IND-197 | Chakradharpur | Y | 1890 | documented founding | - | 1 | 1 | 0 | 7 | 0 | 0 | 1 |
| IND-198 | Bhind | Y | 1175 | first mention | - | 0 | 1 | 2 | 2 | 0 | 0 | 1 |
| IND-199 | Bhiwani | Y | 1776 | first mention | Y | 1 | 1 | 0 | 2 | 0 | 1 | 3 |
| IND-200 | Berhampore | Y | 600 | first mention | Y | 0 | 8 | 4 | 2 | 2 | 5 | 7 |
| IND-201 | Ambala | Y | 1301 | documented founding | Y | 0 | 1 | 0 | 3 | 0 | 0 | 8 |
| IND-202 | Morvi | Y | 1698 | first mention | - | 1 | 1 | 3 | 2 | 0 | 0 | 0 |
| IND-203 | Fatehpur | Y | -800 | archaeological | Y | 0 | 0 | 0 | 3 | 0 | 0 | 0 |
| IND-204 | Raebareli | Y | 820 | first mention | Y | 0 | 3 | 2 | 4 | 0 | 4 | 4 |
| IND-205 | Chhindwara | Y | 1818 | documented founding | Y | 0 | 4 | 6 | 3 | 0 | 1 | 3 |
| IND-206 | Chittoor | Y | 1801 | first mention | Y | 0 | 3 | 2 | 4 | 0 | 0 | 2 |
| IND-207 | Bhuj | Y | 1549 | documented founding | Y | 0 | 2 | 8 | 4 | 0 | 0 | 4 |
| IND-208 | Bhusawal | Y | 1882 | documented founding | Y | 0 | 3 | 0 | 1 | 0 | 0 | 0 |
| IND-209 | Orai | Y |  | nan | - | 0 | 1 | 0 | 2 | 0 | 1 | 1 |
| IND-210 | Bahraich | Y |  | nan | - | 0 | 0 | 0 | 2 | 0 | 0 | 0 |
| IND-211 | Vellore | Y | 1566 | documented founding | Y | 0 | 8 | 3 | 2 | 1 | 5 | 5 |
| IND-212 | Veraval | Y | 1701 | first mention | Y | 0 | 5 | 2 | 1 | 0 | 1 | 0 |
| IND-213 | Mehsana | Y | 1319 | documented founding | Y | 0 | 3 | 6 | 2 | 0 | 0 | 2 |
| IND-214 | Khammam | Y | 1795 | first mention | Y | 0 | 2 | 6 | 2 | 5 | 2 | 0 |
| IND-215 | Sambalpur | Y | 1211 | first mention | Y | 1 | 5 | 5 | 9 | 0 | 5 | 1 |
| IND-216 | Raiganj | Y |  | nan | - | 0 | 2 | 3 | 2 | 0 | 3 | 0 |
| IND-217 | Sirsa | Y | 601 | first mention | Y | 0 | 0 | 0 | 1 | 0 | 1 | 4 |
| IND-218 | Guna | Y | 1897 | first mention | - | 0 | 1 | 1 | 2 | 0 | 0 | 3 |
| IND-219 | Jaunpur | Y | 1359 | documented founding | Y | 0 | 0 | 6 | 4 | 0 | 0 | 6 |
| IND-220 | Shivpuri | Y | 1501 | first mention | Y | 1 | 2 | 0 | 2 | 0 | 1 | 1 |
| IND-221 | Surendranagar Dudhrej | Y |  | nan | - | 0 | 0 | 0 | 2 | 0 | 0 | 1 |
| IND-222 | Hugli-Chuchura | Y | 1537 | documented founding | Y | 2 | 3 | 5 | 5 | 0 | 4 | 2 |
| IND-223 | Sitapur | Y | -100 | documented founding | - | 0 | 0 | 0 | 2 | 0 | 0 | 2 |
| IND-224 | Alappuzha | Y | 1 | first mention | Y | 1 | 3 | 8 | 2 | 0 | 1 | 0 |
| IND-225 | Cuddalore | Y | 1601 | first mention | Y | 1 | 4 | 3 | 2 | 0 | 2 | 3 |
| IND-226 | Silchar | Y | 1832 | documented founding | Y | 1 | 2 | 2 | 4 | 0 | 3 | 2 |
| IND-227 | Chirala | Y | 1940 | first mention | - | 3 | 1 | 0 | 1 | 0 | 0 | 1 |
| IND-228 | Gadag-Betageri | Y | 1050 | first mention | - | 0 | 2 | 7 | 6 | 0 | 0 | 1 |
| IND-229 | Valsad | Y |  | nan | - | 0 | 2 | 1 | 4 | 0 | 0 | 4 |
| IND-230 | Machilipatnam | Y | 1301 | documented founding | Y | 0 | 8 | 2 | 1 | 2 | 0 | 5 |
| IND-231 | Shimla | Y | 1701 | first mention | Y | 2 | 5 | 8 | 6 | 0 | 7 | 8 |
| IND-232 | Medinipur | Y | 1200 | first mention | Y | 0 | 7 | 8 | 2 | 1 | 8 | 5 |
| IND-233 | Bharuch | Y | 1547 | first mention | Y | 3 | 8 | 7 | 0 | 0 | 0 | 3 |
| IND-234 | Hoshiarpur | Y | 1325 | documented founding | Y | 1 | 0 | 0 | 3 | 0 | 0 | 8 |
| IND-235 | Jind | Y | 1776 | documented founding | Y | 1 | 0 | 1 | 3 | 0 | 0 | 2 |
| IND-236 | Chandannagar | Y | 1696 | documented founding | Y | 1 | 1 | 8 | 6 | 3 | 3 | 4 |
| IND-237 | Adoni | Y | 1401 | first mention | Y | 0 | 1 | 4 | 6 | 0 | 0 | 2 |
| IND-238 | Udupi | Y | 1995 | municipal status | Y | 0 | 4 | 1 | 7 | 3 | 1 | 7 |
| IND-239 | Tonk | Y | 1818 | documented founding | - | 1 | 2 | 0 | 4 | 0 | 1 | 3 |
| IND-240 | Faizabad | Y | 1743 | first mention | Y | 0 | 1 | 8 | 3 | 0 | 1 | 8 |
| IND-241 | Tenali | Y | -225 | archaeological | Y | 1 | 3 | 0 | 5 | 1 | 0 | 3 |
| IND-242 | Kanchipuram | Y | -300 | first mention | Y | 5 | 8 | 8 | 6 | 0 | 0 | 8 |
| IND-243 | Madhubani | Y |  | nan | Y | 1 | 0 | 1 | 2 | 0 | 0 | 0 |
| IND-244 | Vapi | Y |  | nan | - | 0 | 0 | 1 | 3 | 0 | 0 | 0 |
| IND-245 | Moga | Y | 1 | documented founding | Y | 0 | 1 | 0 | 1 | 0 | 0 | 4 |
| IND-246 | Rajnandgaon | Y | 201 | first mention | Y | 1 | 0 | 2 | 2 | 0 | 0 | 2 |
| IND-247 | Proddatur | Y | 1915 | municipal status | - | 0 | 3 | 1 | 1 | 0 | 0 | 1 |
| IND-248 | Navsari | Y | 738 | first mention | Y | 0 | 1 | 6 | 3 | 0 | 0 | 6 |
| IND-249 | Budaun | Y | -220 | documented founding | Y | 0 | 2 | 1 | 3 | 0 | 0 | 8 |
| IND-250 | Medininagar | Y | 1880 | documented founding | Y | 0 | 2 | 7 | 2 | 0 | 2 | 0 |
| IND-251 | Mahbubnagar | Y | -600 | first mention | Y | 0 | 2 | 0 | 2 | 0 | 1 | 3 |
| IND-252 | Erode | Y | 301 | first mention | Y | 2 | 1 | 7 | 2 | 0 | 0 | 8 |
| IND-253 | Batala | Y | 1465 | documented founding | Y | 0 | 5 | 3 | 1 | 0 | 0 | 3 |
| IND-254 | Saharsa | Y | 1954 | documented founding | Y | 0 | 2 | 1 | 3 | 0 | 0 | 1 |
| IND-255 | Haldwani-Kathgodam | Y | 1834 | documented founding | Y | 1 | 3 | 1 | 7 | 0 | 3 | 1 |
| IND-256 | Vidisha | Y | -600 | first mention | Y | 0 | 1 | 3 | 2 | 0 | 1 | 1 |
| IND-257 | Pathankot | Y | 1501 | documented founding | Y | 1 | 1 | 4 | 3 | 1 | 0 | 3 |
| IND-258 | Thanesar | Y | 1011 | first mention | Y | 0 | 1 | 8 | 2 | 0 | 5 | 1 |
| IND-259 | Kishangarh | Y | 1611 | documented founding | Y | 1 | 0 | 0 | 4 | 0 | 0 | 0 |
| IND-260 | Rudrapur | Y | 1501 | documented founding | Y | 0 | 2 | 8 | 5 | 0 | 1 | 1 |
| IND-261 | Banda | Y | 1746 | first mention | Y | 0 | 6 | 6 | 3 | 0 | 0 | 1 |
| IND-262 | Nalgonda | Y | 501 | first mention | Y | 0 | 1 | 3 | 2 | 0 | 2 | 2 |
| IND-263 | Hazaribagh | Y | 1790 | documented founding | Y | 0 | 1 | 1 | 2 | 0 | 0 | 4 |
| IND-264 | Balurghat | Y | 1947 | first mention | Y | 0 | 1 | 1 | 4 | 0 | 3 | 2 |
| IND-265 | Jorhat | Y | 1909 | documented founding | Y | 0 | 4 | 3 | 6 | 0 | 8 | 8 |
| IND-266 | Krishnanagar | Y | 1864 | first mention | Y | 0 | 3 | 8 | 6 | 0 | 6 | 8 |
| IND-267 | Hindupur | Y | 1920 | municipal status | - | 0 | 2 | 0 | 5 | 0 | 0 | 0 |
| IND-268 | Santipur | Y | 1501 | first mention | - | 0 | 3 | 0 | 2 | 0 | 0 | 0 |
| IND-269 | Beawar | Y | 1836 | documented founding | Y | 0 | 2 | 0 | 2 | 0 | 0 | 1 |
| IND-270 | Sasaram | Y | 601 | first mention | Y | 0 | 3 | 3 | 3 | 0 | 0 | 3 |
| IND-271 | Habra | Y |  | nan | - | 0 | 0 | 0 | 2 | 0 | 1 | 0 |
| IND-272 | Nagaon | Y | 1832 | documented founding | Y | 0 | 4 | 1 | 3 | 0 | 4 | 8 |
| IND-273 | Hajipur | Y | 1350 | documented founding | Y | 1 | 2 | 4 | 3 | 0 | 0 | 4 |
| IND-274 | Beed | Y | 1210 | documented founding | Y | 0 | 2 | 1 | 4 | 0 | 0 | 3 |
| IND-275 | Tiruvannamalai | Y | 1328 | first mention | Y | 0 | 4 | 4 | 1 | 0 | 1 | 2 |
| IND-276 | Kaithal | Y | 1201 | first mention | Y | 0 | 3 | 8 | 2 | 0 | 0 | 1 |
| IND-277 | Godhra | Y | 1415 | first mention | Y | 1 | 0 | 0 | 2 | 0 | 1 | 1 |
| IND-278 | Giridih | Y | 1776 | first mention | Y | 1 | 3 | 7 | 2 | 0 | 1 | 3 |
| IND-279 | Shillong | Y | 1864 | first mention | Y | 1 | 2 | 6 | 9 | 2 | 6 | 8 |
| IND-280 | Bhimavaram | Y | 890 | first mention | Y | 2 | 6 | 1 | 1 | 0 | 1 | 5 |
| IND-281 | Mandsaur | Y | 1101 | first mention | Y | 1 | 2 | 2 | 1 | 0 | 0 | 1 |
| IND-282 | Bankura | Y |  | nan | - | 0 | 3 | 0 | 2 | 0 | 6 | 4 |
| IND-283 | Dehri | Y |  | nan | - | 0 | 1 | 0 | 2 | 0 | 0 | 1 |
| IND-284 | Mainpuri | Y | 1363 | first mention | Y | 0 | 4 | 5 | 1 | 0 | 0 | 3 |
| IND-285 | Madanapalle | Y | 1618 | documented founding | Y | 2 | 3 | 0 | 3 | 0 | 1 | 2 |
| IND-286 | Siwan | Y | 1924 | documented founding | Y | 0 | 1 | 0 | 3 | 0 | 1 | 1 |
| IND-287 | Hassan | Y | 1001 | first mention | Y | 0 | 2 | 8 | 7 | 0 | 2 | 8 |
| IND-288 | Bettiah | Y | 1244 | documented founding | Y | 0 | 1 | 3 | 3 | 0 | 1 | 1 |
| IND-289 | Gondia | Y | 1887 | first mention | Y | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| IND-290 | Palwal | Y | 1919 | first mention | Y | 0 | 1 | 0 | 2 | 0 | 0 | 1 |
| IND-291 | Etah | Y |  | nan | - | 0 | 1 | 0 | 1 | 0 | 0 | 1 |
| IND-292 | Palakkad | Y | 1701 | first mention | Y | 1 | 3 | 7 | 1 | 0 | 3 | 8 |
| IND-293 | Modinagar | Y | 1933 | documented founding | - | 0 | 2 | 0 | 4 | 0 | 0 | 0 |
| IND-294 | Kanchrapara | Y |  | nan | Y | 0 | 1 | 1 | 6 | 1 | 0 | 2 |
| IND-295 | Hardoi | Y | 1000 | first mention | Y | 0 | 1 | 2 | 2 | 0 | 0 | 1 |
| IND-296 | Guntakal | Y |  | nan | - | 0 | 3 | 0 | 3 | 0 | 0 | 1 |
| IND-297 | Srikakulam | Y | 1856 | municipal status | Y | 2 | 1 | 3 | 1 | 0 | 2 | 5 |
| IND-298 | Nabadwip | Y | 1063 | first mention | Y | 2 | 2 | 8 | 2 | 0 | 3 | 3 |
| IND-299 | Patan | Y | 746 | first mention | Y | 1 | 5 | 3 | 3 | 0 | 1 | 1 |
| IND-300 | Jagdalpur | Y |  | nan | - | 5 | 1 | 8 | 3 | 0 | 0 | 1 |
| IND-301 | Basirhat | Y | 1840 | documented founding | Y | 1 | 6 | 0 | 2 | 1 | 1 | 1 |
| IND-302 | Motihari | Y | 1866 | documented founding | - | 1 | 1 | 0 | 3 | 0 | 1 | 5 |
| IND-303 | Halisahar | Y | 1501 | first mention | Y | 0 | 0 | 0 | 6 | 0 | 0 | 1 |
| IND-304 | Dharmavaram | Y | 1964 | municipal status | - | 1 | 4 | 0 | 1 | 0 | 0 | 0 |
| IND-305 | Kashipur | Y | -3176 | documented founding | Y | 0 | 2 | 0 | 1 | 0 | 1 | 1 |
| IND-306 | Ashokenagar Kalyangarh | Y | 1968 | municipal status | Y | 0 | 0 | 0 | 2 | 0 | 1 | 0 |
| IND-307 | Purulia | Y | 1838 | documented founding | - | 0 | 1 | 0 | 6 | 0 | 4 | 2 |
| IND-308 | Ghazipur | Y | -350 | documented founding | Y | 1 | 2 | 6 | 3 | 0 | 0 | 5 |
| IND-309 | Satara | Y | 1193 | documented founding | Y | 0 | 4 | 8 | 2 | 0 | 0 | 8 |
| IND-310 | Darjeeling | Y | 1801 | first mention | Y | 1 | 2 | 8 | 2 | 5 | 6 | 8 |
| IND-311 | Barshi | Y | 1865 | municipal status | - | 1 | 1 | 0 | 0 | 0 | 0 | 1 |
| IND-312 | Gudivada | Y | -300 | first mention | Y | 0 | 1 | 0 | 1 | 0 | 0 | 1 |
| IND-313 | Balasore | Y | -2000 | archaeological | Y | 0 | 4 | 7 | 5 | 0 | 0 | 5 |
| IND-314 | Narmadapuram | Y | 1947 | first mention | Y | 0 | 1 | 1 | 1 | 0 | 0 | 2 |
| IND-315 | Adilabad | Y | 901 | first mention | Y | 1 | 3 | 5 | 4 | 0 | 0 | 0 |
| IND-316 | Yavatmal | Y | 1347 | first mention | Y | 0 | 2 | 3 | 5 | 0 | 1 | 1 |
| IND-317 | Chittorgarh | Y | 728 | first mention | Y | 0 | 4 | 6 | 4 | 0 | 0 | 3 |
| IND-318 | Narasaraopet | Y | 1915 | municipal status | - | 0 | 4 | 2 | 1 | 0 | 0 | 2 |
| IND-319 | Bijnor | Y | 1774 | first mention | Y | 0 | 0 | 0 | 2 | 0 | 0 | 7 |
| IND-320 | Kohima | Y | 1879 | documented founding | Y | 0 | 4 | 7 | 4 | 0 | 3 | 3 |
| IND-321 | Basti | Y | 1501 | first mention | Y | 0 | 1 | 0 | 4 | 0 | 0 | 1 |
| IND-322 | Ambikapur | Y | 1936 | municipal status | - | 0 | 3 | 0 | 2 | 0 | 1 | 0 |
| IND-323 | Chandausi | Y | 1755 | documented founding | Y | 1 | 1 | 0 | 1 | 0 | 0 | 0 |
| IND-324 | Siddipet | Y | 1952 | municipal status | - | 0 | 1 | 0 | 2 | 0 | 1 | 2 |
| IND-325 | Bagaha | Y |  | nan | Y | 0 | 1 | 2 | 3 | 0 | 0 | 0 |
| IND-326 | Achalpur | Y | 701 | first mention | Y | 1 | 0 | 0 | 1 | 0 | 0 | 1 |
| IND-327 | Osmanabad | Y | 1948 | first mention | - | 0 | 0 | 6 | 1 | 0 | 0 | 0 |
| IND-328 | Nandurbar | Y | 1998 | documented founding | Y | 0 | 0 | 2 | 4 | 0 | 0 | 1 |
| IND-329 | Azamgarh | Y | 1665 | first mention | Y | 0 | 1 | 0 | 3 | 0 | 1 | 8 |
| IND-330 | Miryalaguda | Y | 1001 | first mention | Y | 1 | 1 | 0 | 1 | 0 | 0 | 0 |
| IND-331 | Bangaon | Y | 1883 | first mention | - | 0 | 1 | 0 | 2 | 0 | 2 | 0 |
| IND-332 | Anantnag | Y | 1400 | first mention | - | 0 | 2 | 0 | 5 | 0 | 2 | 1 |
| IND-333 | Tadipatri | Y | 1920 | municipal status | - | 1 | 1 | 2 | 1 | 0 | 0 | 0 |
| IND-334 | Sultanpur | Y | 1200 | first mention | Y | 0 | 1 | 0 | 3 | 0 | 0 | 3 |
| IND-335 | Bhadrak | Y | 1901 | first mention | Y | 0 | 2 | 4 | 1 | 0 | 0 | 2 |
| IND-336 | Jalpaiguri | Y | 1869 | documented founding | - | 0 | 2 | 2 | 4 | 0 | 2 | 7 |
| IND-337 | Kishanganj | Y | 1201 | first mention | Y | 0 | 1 | 0 | 6 | 0 | 0 | 0 |
| IND-338 | Karaikudi | Y | 1801 | documented founding | Y | 0 | 2 | 0 | 2 | 1 | 4 | 3 |
| IND-339 | Wardha | Y | 1866 | documented founding | Y | 0 | 0 | 0 | 6 | 0 | 1 | 0 |
| IND-340 | Sitamarhi | Y | 1972 | documented founding | - | 0 | 1 | 0 | 4 | 0 | 0 | 1 |
| IND-341 | Neyveli | Y | 1956 | documented founding | Y | 1 | 0 | 0 | 1 | 0 | 0 | 0 |
| IND-342 | Suryapet | Y | 1952 | municipal status | Y | 2 | 1 | 0 | 2 | 0 | 0 | 0 |
| IND-343 | Ballia | Y | 1922 | first mention | - | 0 | 1 | 0 | 3 | 0 | 0 | 3 |
| IND-344 | Kavali | Y |  | nan | - | 0 | 0 | 0 | 1 | 0 | 0 | 0 |
| IND-345 | Jagtial | Y |  | nan | - | 0 | 1 | 1 | 2 | 0 | 0 | 0 |
| IND-346 | Bansberia | Y | 1869 | documented founding | Y | 2 | 2 | 6 | 6 | 0 | 2 | 1 |
| IND-347 | Tadepalligudem | Y | 1958 | municipal status | - | 0 | 1 | 0 | 1 | 0 | 1 | 1 |
| IND-348 | Udgir | Y | 1938 | first mention | Y | 0 | 2 | 6 | 3 | 0 | 0 | 0 |
| IND-349 | Bundi | Y | 1201 | first mention | Y | 0 | 3 | 8 | 1 | 0 | 0 | 0 |
| IND-350 | Amaravati | Y | 2014 | documented founding | Y | 0 | 0 | 6 | 2 | 0 | 1 | 0 |
| IND-351 | Nagapattinam | Y | 1660 | documented founding | Y | 1 | 4 | 8 | 1 | 0 | 1 | 1 |
| IND-352 | Buxar | Y | 1480 | documented founding | - | 0 | 1 | 1 | 2 | 0 | 0 | 0 |
| IND-353 | Jehanabad | Y | 1872 | municipal status | - | 1 | 1 | 0 | 2 | 0 | 1 | 0 |
| IND-354 | Rishikesh | Y |  | nan | Y | 1 | 4 | 4 | 8 | 2 | 1 | 3 |
| IND-355 | Kapurthala | Y | 1743 | documented founding | Y | 2 | 4 | 5 | 1 | 0 | 1 | 5 |
| IND-356 | Hinganghat | Y | 5 | first mention | Y | 0 | 2 | 0 | 1 | 0 | 0 | 2 |
| IND-357 | Aurangabad | Y | -1200 | first mention | Y | 0 | 0 | 5 | 0 | 0 | 1 | 0 |
| IND-358 | Chilakaluripet | Y | 1964 | municipal status | - | 0 | 1 | 0 | 1 | 0 | 0 | 0 |
| IND-359 | Srivijayapuram | Y | 1858 | documented founding | Y | 0 | 3 | 8 | 7 | 0 | 1 | 1 |
| IND-360 | Kalyani | Y | 1951 | documented founding | Y | 0 | 1 | 2 | 6 | 0 | 5 | 1 |
| IND-361 | Tezpur | Y | 1501 | first mention | Y | 0 | 0 | 8 | 3 | 0 | 1 | 3 |
| IND-362 | Gangtok | Y | 1716 | first mention | Y | 0 | 2 | 8 | 10 | 3 | 4 | 7 |
| IND-363 | Barmer | Y | 1552 | documented founding | - | 0 | 3 | 1 | 2 | 0 | 0 | 0 |
| IND-364 | Thalassery | Y | 1885 | first mention | - | 0 | 3 | 8 | 2 | 2 | 4 | 0 |
| IND-365 | Silvassa | Y | 1885 | documented founding | Y | 0 | 3 | 0 | 2 | 0 | 1 | 0 |
| IND-366 | Dhulian | Y | 1909 | documented founding | Y | 1 | 0 | 0 | 2 | 0 | 0 | 0 |
| IND-367 | Najibabad | Y |  | nan | Y | 1 | 1 | 4 | 2 | 0 | 0 | 2 |
| IND-368 | Nawada | Y | 1857 | first mention | - | 0 | 1 | 0 | 4 | 0 | 0 | 0 |
| IND-369 | Araria | Y | 1990 | documented founding | Y | 0 | 1 | 0 | 3 | 0 | 0 | 1 |
| IND-370 | Cooch Behar | Y | 1693 | first mention | Y | 0 | 2 | 4 | 4 | 0 | 8 | 2 |
| IND-371 | Vadakara | Y |  | nan | - | 0 | 0 | 3 | 0 | 0 | 1 | 0 |
| IND-372 | Tamluk | Y | 1401 | first mention | Y | 0 | 1 | 8 | 2 | 0 | 1 | 2 |
| IND-373 | Kottayam | Y | 801 | first mention | Y | 0 | 5 | 8 | 2 | 0 | 1 | 0 |
| IND-374 | Itanagar | Y | 1970 | documented founding | Y | 1 | 2 | 3 | 9 | 0 | 2 | 1 |
| IND-375 | Arcot | Y | 1959 | municipal status | - | 0 | 0 | 1 | 1 | 0 | 0 | 1 |
| IND-376 | Baduria | Y |  | nan | - | 0 | 0 | 0 | 2 | 0 | 0 | 0 |
| IND-377 | Tundla | Y | 1800 | first mention | Y | 0 | 0 | 0 | 1 | 0 | 0 | 1 |
| IND-378 | Padrauna | Y |  | nan | - | 0 | 1 | 6 | 0 | 0 | 0 | 0 |
| IND-379 | Khagaria | Y | 1981 | documented founding | - | 0 | 2 | 0 | 3 | 3 | 0 | 2 |
| IND-380 | Gyanpur | Y |  | nan | - | 1 | 0 | 0 | 3 | 0 | 0 | 0 |
| IND-381 | Daman | Y | -200 | first mention | Y | 0 | 0 | 4 | 2 | 0 | 0 | 3 |
| IND-382 | Panaji | Y | 1601 | documented founding | Y | 0 | 4 | 8 | 0 | 5 | 8 | 3 |
| IND-383 | Attingal | Y | 1721 | first mention | Y | 0 | 1 | 6 | 1 | 0 | 0 | 2 |
| IND-384 | Chavakkad | Y | 1918 | first mention | - | 0 | 5 | 8 | 2 | 0 | 1 | 0 |
| IND-385 | Leh | Y | 701 | documented founding | Y | 0 | 1 | 5 | 1 | 0 | 0 | 0 |
| IND-386 | Beldanga | Y | 601 | first mention | - | 1 | 0 | 0 | 2 | 0 | 0 | 0 |
| IND-387 | Jaynagar Majilpur | Y | 1878 | first mention | Y | 0 | 1 | 0 | 4 | 0 | 0 | 3 |
| IND-388 | Kodarma | Y |  | nan | - | 0 | 0 | 0 | 2 | 0 | 0 | 0 |
| IND-389 | Colachel | Y | 1729 | first mention | Y | 0 | 0 | 7 | 2 | 0 | 0 | 0 |
| IND-390 | Rajmahal | Y | 1595 | first mention | Y | 0 | 0 | 8 | 5 | 0 | 0 | 0 |
| IND-391 | Kavaratti | Y |  | nan | - | 0 | 0 | 1 | 2 | 0 | 0 | 0 |
| IND-392 | Bhangar Raghunathpur | Y |  | nan | - | 0 | 0 | 0 | 2 | 0 | 0 | 0 |
| IND-393 | Minakhan | Y |  | nan | - | 0 | 0 | 0 | 2 | 0 | 0 | 0 |
| IND-394 | Vaishali | Y | -600 | first mention | Y | 0 | 3 | 4 | 0 | 0 | 0 | 2 |
| IND-395 | Roorkee | Y | 1842 | documented founding | Y | 0 | 2 | 0 | 4 | 0 | 3 | 4 |
| IND-396 | Dimapur | Y | 1330 | documented founding | Y | 0 | 1 | 3 | 10 | 0 | 0 | 0 |
| IND-397 | Canning | Y | 1867 | documented founding | Y | 0 | 1 | 1 | 2 | 0 | 0 | 0 |
| IND-398 | Gonda | Y | 1001 | first mention | - | 0 | 1 | 0 | 3 | 0 | 0 | 0 |
| IND-399 | Viluppuram | Y | 1919 | documented founding | Y | 0 | 1 | 1 | 1 | 0 | 0 | 2 |
| IND-400 | Pilibhit | Y | 1476 | documented founding | Y | 0 | 1 | 1 | 3 | 0 | 0 | 0 |
| IND-401 | Dhubri | Y | 1883 | documented founding | Y | 1 | 0 | 8 | 5 | 0 | 2 | 1 |
| IND-402 | Damoh | Y | 1896 | first mention | Y | 0 | 2 | 0 | 2 | 0 | 0 | 0 |
| IND-403 | Madhepura | Y | 1845 | first mention | Y | 1 | 1 | 0 | 3 | 0 | 1 | 0 |
| IND-404 | Ankleshwar | Y | 1951 | municipal status | Y | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| IND-405 | Karur | Y | -400 | archaeological | Y | 0 | 3 | 2 | 2 | 0 | 1 | 2 |
| IND-406 | Chhatarpur | Y | 1785 | documented founding | Y | 0 | 1 | 8 | 1 | 0 | 0 | 2 |
| IND-407 | Tanur | Y | 1 | first mention | Y | 0 | 0 | 0 | 2 | 0 | 1 | 0 |
| LKA-001 | Colombo | Y | 1301 | first mention | Y | 0 | 5 | 8 | 3 | 5 | 8 | 8 |
| LKA-002 | Negombo | Y | 1646 | first mention | Y | 2 | 2 | 5 | 0 | 0 | 5 | 4 |
| LKA-003 | Kandy | Y | 1301 | documented founding | Y | 2 | 7 | 8 | 0 | 2 | 8 | 8 |
| LKA-004 | Galle | Y | -1400 | first mention | Y | 0 | 3 | 8 | 0 | 0 | 8 | 8 |
| LKA-005 | Jaffna | Y | 1621 | documented founding | Y | 0 | 3 | 8 | 0 | 2 | 8 | 6 |
| LKA-006 | Anuradhapura | Y | -437 | documented founding | Y | 0 | 5 | 8 | 0 | 1 | 1 | 3 |
| LKA-007 | Trincomalee | Y | -400 | first mention | Y | 0 | 3 | 7 | 0 | 0 | 6 | 2 |
| LKA-008 | Ratnapura | Y | 1601 | first mention | - | 0 | 2 | 4 | 0 | 0 | 1 | 1 |
| LKA-009 | Badulla | Y | 1851 | first mention | Y | 0 | 0 | 7 | 0 | 0 | 1 | 1 |
| LKA-010 | Kurunegala | Y | 1201 | first mention | Y | 2 | 1 | 5 | 2 | 0 | 3 | 4 |
| MDV-001 | Malé | Y | 401 | documented founding | Y | 0 | 4 | 8 | 2 | 4 | 8 | 8 |
| MDV-002 | Addu City | Y | 1957 | first mention | Y | 0 | 2 | 1 | 1 | 0 | 0 | 0 |
| MDV-003 | Fuvahmulah | Y | 1950 | first mention | Y | 0 | 2 | 3 | 0 | 0 | 0 | 2 |
| NPL-001 | Kathmandu | Y | 185 | archaeological | Y | 0 | 8 | 8 | 6 | 6 | 8 | 8 |
| NPL-002 | Pokhara | Y | 1750 | documented founding | Y | 2 | 2 | 8 | 4 | 2 | 2 | 2 |
| NPL-003 | Bharatpur | Y |  | nan | - | 1 | 4 | 4 | 6 | 0 | 2 | 0 |
| NPL-004 | Birgunj | Y | 1897 | documented founding | Y | 2 | 2 | 8 | 2 | 3 | 0 | 3 |
| NPL-005 | Biratnagar | Y | 1919 | first mention | Y | 2 | 6 | 8 | 4 | 0 | 2 | 5 |
| NPL-006 | Ghorahi | Y | 1977 | documented founding | Y | 1 | 7 | 5 | 3 | 4 | 0 | 0 |
| NPL-007 | Dhangadhi | Y | 1976 | municipal status | Y | 0 | 2 | 4 | 6 | 0 | 1 | 0 |
| NPL-008 | Itahari | Y | 1997 | municipal status | - | 0 | 0 | 0 | 6 | 0 | 0 | 1 |
| NPL-009 | Janakpur | Y | 1701 | documented founding | Y | 1 | 0 | 6 | 2 | 0 | 2 | 3 |
| NPL-010 | Butwal | Y | 1601 | first mention | Y | 0 | 2 | 8 | 4 | 0 | 1 | 0 |
| NPL-011 | Hetauda | Y |  | nan | Y | 1 | 1 | 7 | 4 | 0 | 0 | 3 |
| NPL-012 | Tulsipur | Y | 1992 | documented founding | Y | 0 | 2 | 0 | 2 | 0 | 1 | 0 |
| NPL-013 | Dharan | Y | 1902 | documented founding | Y | 3 | 0 | 6 | 8 | 0 | 3 | 2 |
| NPL-014 | Nepalgunj | Y | 1950 | first mention | - | 0 | 0 | 8 | 9 | 0 | 2 | 1 |
| NPL-015 | Birendranagar | Y | 1976 | documented founding | - | 0 | 1 | 6 | 10 | 0 | 1 | 0 |
| NPL-016 | Tilottama | Y | 2014 | documented founding | - | 0 | 2 | 0 | 0 | 0 | 0 | 0 |
| NPL-017 | Kalaiya | Y |  | nan | Y | 0 | 2 | 0 | 0 | 0 | 0 | 1 |
| NPL-018 | Mechinagar | Y | 2017 | first mention | Y | 0 | 0 | 0 | 10 | 0 | 0 | 0 |
| NPL-019 | Jitpursimara | Y | 2017 | documented founding | - | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| NPL-020 | Bhimdatta | Y | 1926 | first mention | - | 0 | 0 | 3 | 10 | 0 | 0 | 0 |
| NPL-021 | Birtamod | Y |  | nan | Y | 0 | 0 | 0 | 4 | 0 | 0 | 0 |
| NPL-022 | Damak | Y |  | nan | - | 0 | 0 | 0 | 10 | 0 | 0 | 0 |
| NPL-023 | Triyuga | Y | 1997 | documented founding | - | 0 | 0 | 0 | 6 | 0 | 0 | 0 |
| NPL-024 | Lahan | Y |  | nan | - | 0 | 1 | 1 | 0 | 0 | 0 | 0 |
| NPL-025 | Kohalpur | Y | 1452 | first mention | - | 0 | 0 | 0 | 9 | 0 | 0 | 0 |
| NPL-026 | Godawari | Y | 2014 | documented founding | Y | 0 | 0 | 1 | 10 | 0 | 0 | 0 |
| NPL-027 | Inaruwa | Y |  | nan | Y | 0 | 0 | 0 | 8 | 0 | 0 | 0 |
| NPL-028 | Deukhuri | Y |  | nan | - | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| PAK-001 | Karachi | Y | 1729 | documented founding | Y | 4 | 8 | 8 | 15 | 6 | 8 | 8 |
| PAK-002 | Lahore | Y | 1 | estimated | Y | 4 | 8 | 20 | 3 | 9 | 10 | 18 |
| PAK-003 | Islamabad | Y | 1960 | modern planned city | Y | 2 | 7 | 8 | 10 | 0 | 8 | 8 |
| PAK-004 | Faisalabad | Y | 1880 | documented founding | Y | 1 | 3 | 6 | 2 | 8 | 7 | 8 |
| PAK-005 | Gujranwala | Y | 1701 | first mention | Y | 2 | 4 | 1 | 3 | 0 | 1 | 8 |
| PAK-006 | Multan | Y | -3000 | archaeological | Y | 1 | 2 | 8 | 4 | 2 | 7 | 8 |
| PAK-007 | Hyderabad | Y | 1768 | documented founding | Y | 5 | 3 | 8 | 5 | 0 | 2 | 8 |
| PAK-008 | Peshawar | Y | -500 | estimated | Y | 1 | 1 | 8 | 4 | 5 | 7 | 8 |
| PAK-009 | Quetta | Y | 1876 | documented founding | Y | 1 | 1 | 1 | 8 | 3 | 3 | 8 |
| PAK-010 | Sargodha | Y | 1903 | documented founding | Y | 2 | 7 | 1 | 4 | 1 | 2 | 8 |
| PAK-011 | Sialkot | Y | -326 | first mention | Y | 1 | 5 | 8 | 5 | 0 | 1 | 8 |
| PAK-012 | Bahawalpur | Y | 1748 | documented founding | Y | 1 | 3 | 8 | 4 | 0 | 8 | 8 |
| PAK-013 | Jhang | Y | 1288 | documented founding | Y | 0 | 1 | 2 | 2 | 0 | 1 | 7 |
| PAK-014 | Sheikhupura | Y | 1607 | documented founding | Y | 0 | 1 | 3 | 3 | 0 | 0 | 8 |
| PAK-015 | Gujrat | Y | 801 | documented founding | Y | 0 | 2 | 3 | 5 | 0 | 1 | 8 |
| PAK-016 | Sukkur | Y | -2600 | archaeological | Y | 0 | 1 | 5 | 6 | 0 | 3 | 2 |
| PAK-017 | Larkana | Y | 1901 | documented founding | - | 0 | 3 | 0 | 1 | 0 | 3 | 5 |
| PAK-018 | Sahiwal | Y | 1865 | documented founding | Y | 0 | 0 | 2 | 4 | 0 | 0 | 4 |
| PAK-019 | Wah Cantonment | Y | 1949 | documented founding | Y | 0 | 1 | 4 | 8 | 0 | 1 | 1 |
| PAK-020 | Okara | Y | 1892 | first mention | Y | 0 | 2 | 2 | 3 | 0 | 1 | 4 |
| PAK-021 | Rahim Yar Khan | Y | 1751 | documented founding | Y | 0 | 2 | 0 | 4 | 1 | 0 | 3 |
| PAK-022 | Kasur | Y | 1525 | documented founding | Y | 0 | 2 | 1 | 3 | 0 | 0 | 4 |
| PAK-023 | Dera Ghazi Khan | Y | 1474 | documented founding | Y | 0 | 0 | 0 | 4 | 1 | 0 | 3 |
| PAK-024 | Mingora | Y | 301 | first mention | Y | 0 | 0 | 4 | 0 | 0 | 2 | 2 |
| PAK-025 | Mardan | Y | -1800 | first mention | Y | 0 | 2 | 2 | 2 | 0 | 4 | 3 |
| PAK-026 | Nawabshah | Y | 1903 | municipal status | Y | 0 | 0 | 0 | 6 | 0 | 3 | 0 |
| PAK-027 | Burewala | Y |  | nan | Y | 0 | 1 | 0 | 2 | 0 | 0 | 0 |
| PAK-028 | Hafizabad | Y | -327 | first mention | Y | 0 | 0 | 0 | 2 | 0 | 0 | 2 |
| PAK-029 | Chiniot | Y | 1748 | first mention | Y | 0 | 5 | 2 | 3 | 0 | 0 | 1 |
| PAK-030 | Jhelum | Y | 1808 | first mention | Y | 2 | 2 | 3 | 3 | 0 | 1 | 8 |
| PAK-031 | Kāmoke | Y | 1600 | documented founding | - | 1 | 1 | 0 | 2 | 0 | 0 | 0 |
| PAK-032 | Khanewal | Y | 1050 | first mention | Y | 0 | 0 | 0 | 3 | 0 | 0 | 1 |
| PAK-033 | Sadiqabad | Y |  | nan | Y | 0 | 0 | 0 | 6 | 0 | 0 | 0 |
| PAK-034 | Turbat | Y | 1101 | first mention | Y | 0 | 1 | 0 | 3 | 0 | 0 | 0 |
| PAK-035 | Mirpur Khas | Y | 1806 | documented founding | Y | 0 | 3 | 0 | 6 | 1 | 0 | 0 |
| PAK-036 | Muridke | Y |  | nan | - | 0 | 2 | 8 | 2 | 0 | 0 | 1 |
| PAK-037 | Khanpur | Y |  | nan | - | 0 | 0 | 0 | 3 | 0 | 0 | 0 |
| PAK-038 | Bahawalnagar | Y | 1904 | first mention | Y | 0 | 0 | 0 | 2 | 0 | 0 | 0 |
| PAK-039 | Kohat | Y | 401 | first mention | Y | 0 | 2 | 3 | 4 | 0 | 0 | 1 |
| PAK-040 | Muzaffargarh | Y | 1794 | documented founding | Y | 0 | 0 | 4 | 3 | 0 | 0 | 0 |
| PAK-041 | Abbottabad | Y | 1853 | documented founding | Y | 0 | 2 | 3 | 5 | 0 | 1 | 8 |
| PAK-042 | Mandi Bahauddin | Y | 1506 | documented founding | Y | 0 | 0 | 1 | 5 | 0 | 0 | 1 |
| PAK-043 | Daska | Y | 1701 | first mention | Y | 0 | 1 | 0 | 3 | 0 | 0 | 0 |
| PAK-044 | Pakpattan | Y | 776 | first mention | Y | 0 | 3 | 1 | 2 | 0 | 0 | 1 |
| PAK-045 | Dera Ismail Khan | Y | -3300 | archaeological | Y | 0 | 1 | 0 | 4 | 0 | 2 | 1 |
| PAK-046 | Jacobabad | Y | 1847 | documented founding | Y | 0 | 0 | 0 | 4 | 0 | 0 | 0 |
| PAK-047 | Chakwal | Y |  | nan | - | 0 | 2 | 0 | 3 | 0 | 1 | 3 |
| PAK-048 | Khuzdar | Y | 1903 | first mention | Y | 0 | 1 | 0 | 5 | 0 | 1 | 1 |
| PAK-049 | Gojra | Y | 1896 | documented founding | Y | 0 | 2 | 0 | 2 | 0 | 0 | 3 |
| PAK-050 | Vehari | Y | 1925 | first mention | Y | 0 | 1 | 1 | 2 | 0 | 0 | 3 |
| PAK-051 | Shikarpur | Y | 1677 | documented founding | Y | 1 | 0 | 0 | 4 | 0 | 0 | 5 |
| PAK-052 | Ahmedpur East | Y | 1748 | documented founding | - | 0 | 1 | 0 | 3 | 0 | 0 | 0 |
| PAK-053 | Hub | Y | 1301 | first mention | Y | 0 | 0 | 0 | 7 | 0 | 0 | 0 |
| PAK-054 | Chishtian | Y |  | nan | - | 0 | 0 | 0 | 2 | 0 | 0 | 0 |
| PAK-055 | Khairpur | Y | 1955 | documented founding | Y | 0 | 0 | 1 | 5 | 0 | 1 | 1 |
| PAK-056 | Dadu | Y | 1701 | documented founding | Y | 0 | 0 | 0 | 2 | 0 | 0 | 0 |
| PAK-057 | Samundri | Y | 1887 | documented founding | Y | 0 | 3 | 0 | 2 | 0 | 0 | 0 |
| PAK-058 | Attock | Y | 1501 | documented founding | Y | 0 | 1 | 0 | 6 | 0 | 0 | 0 |
| PAK-059 | Tando Adam | Y | 1955 | documented founding | - | 0 | 3 | 0 | 5 | 3 | 0 | 0 |
| PAK-060 | Tando Allahyar | Y | 1709 | documented founding | Y | 0 | 2 | 4 | 3 | 0 | 0 | 0 |
| PAK-061 | Jaranwala | Y | 1908 | documented founding | Y | 0 | 0 | 0 | 3 | 0 | 1 | 0 |
| PAK-062 | Hasilpur | Y | 1752 | documented founding | - | 0 | 0 | 0 | 3 | 0 | 0 | 1 |
| PAK-063 | Kamalia | Y | 1301 | documented founding | Y | 0 | 0 | 1 | 2 | 0 | 1 | 1 |
| PAK-064 | Panjgur | Y | 985 | first mention | Y | 0 | 0 | 0 | 2 | 0 | 0 | 0 |
| PAK-065 | Arif Wala | Y |  | nan | - | 0 | 1 | 0 | 2 | 0 | 0 | 0 |
| PAK-066 | Swabi | Y |  | nan | - | 0 | 0 | 0 | 1 | 0 | 0 | 4 |
| PAK-067 | Jampur | Y | 1857 | first mention | - | 0 | 0 | 0 | 4 | 0 | 0 | 0 |
| PAK-068 | Jatoi | Y |  | nan | - | 0 | 1 | 0 | 3 | 0 | 0 | 0 |
| PAK-069 | Wazirabad | Y | 1601 | documented founding | Y | 0 | 1 | 0 | 3 | 0 | 0 | 3 |
| PAK-070 | Layyah | Y | 1550 | documented founding | Y | 0 | 0 | 0 | 3 | 0 | 0 | 0 |
| PAK-071 | Shujabad | Y | 1750 | documented founding | Y | 0 | 0 | 0 | 4 | 0 | 0 | 0 |
| PAK-072 | Muzaffarabad | Y | 1646 | documented founding | Y | 0 | 0 | 2 | 4 | 0 | 0 | 1 |
| PAK-073 | Haroonabad | Y | 1901 | first mention | Y | 0 | 1 | 0 | 3 | 0 | 0 | 0 |
| PAK-074 | Jalalpur Jattan | Y | -300 | first mention | Y | 0 | 1 | 0 | 3 | 0 | 3 | 0 |
| PAK-075 | Umerkot | Y | 1843 | first mention | Y | 0 | 0 | 3 | 2 | 0 | 0 | 0 |
| PAK-076 | Lodhran | Y |  | nan | - | 0 | 1 | 0 | 3 | 1 | 0 | 0 |
| PAK-077 | Moro | Y |  | nan | - | 0 | 0 | 0 | 3 | 0 | 0 | 0 |
| PAK-078 | Kot Addu | Y | 1401 | documented founding | - | 0 | 0 | 0 | 3 | 0 | 0 | 1 |
| PAK-079 | Mian Channu | Y | 701 | first mention | Y | 0 | 1 | 0 | 3 | 0 | 0 | 2 |
| PAK-080 | Khushab | Y | 1501 | first mention | - | 0 | 1 | 0 | 3 | 0 | 0 | 0 |
| PAK-081 | Rajanpur | Y | 1732 | documented founding | Y | 0 | 1 | 0 | 4 | 0 | 0 | 0 |
| PAK-082 | Mansehra | Y | -3000 | documented founding | Y | 0 | 1 | 1 | 3 | 0 | 1 | 0 |
| PAK-083 | Bhakkar | Y | 1476 | documented founding | Y | 0 | 2 | 3 | 4 | 0 | 0 | 0 |
| PAK-084 | Narowal | Y | 1501 | first mention | Y | 0 | 4 | 0 | 2 | 0 | 1 | 0 |
| PAK-085 | Chaman | Y |  | nan | Y | 0 | 0 | 0 | 3 | 0 | 0 | 2 |
| PAK-086 | Mianwali | Y | 1501 | documented founding | Y | 0 | 0 | 0 | 4 | 0 | 0 | 5 |
| PAK-087 | Shakargarh | Y | 1912 | documented founding | - | 0 | 0 | 0 | 2 | 0 | 0 | 0 |
| PAK-088 | Mailsi | Y | 1058 | first mention | - | 0 | 4 | 1 | 3 | 0 | 0 | 0 |
| PAK-089 | Nowshera | Y | 1823 | first mention | Y | 0 | 0 | 0 | 3 | 0 | 1 | 2 |
| PAK-090 | Dipalpur | Y | 1285 | first mention | Y | 0 | 1 | 0 | 2 | 0 | 0 | 1 |
| PAK-091 | Haveli Lakha | Y |  | nan | - | 0 | 0 | 0 | 2 | 0 | 0 | 1 |
| PAK-092 | Lala Musa | Y |  | nan | Y | 0 | 0 | 0 | 3 | 0 | 0 | 1 |
| PAK-093 | Shahdadkot | Y |  | nan | - | 0 | 0 | 0 | 3 | 0 | 0 | 0 |
| PAK-094 | Charsadda | Y | -1400 | archaeological | Y | 0 | 2 | 2 | 2 | 0 | 0 | 2 |
| PAK-095 | Ghotki | Y | 1447 | documented founding | - | 0 | 1 | 0 | 3 | 0 | 0 | 1 |
| PAK-096 | Sambrial | Y |  | nan | - | 0 | 0 | 0 | 4 | 0 | 1 | 0 |
| PAK-097 | Bhalwal | Y |  | nan | - | 0 | 1 | 0 | 3 | 1 | 0 | 0 |
| PAK-098 | Badin | Y | 1500 | first mention | Y | 0 | 0 | 1 | 4 | 0 | 0 | 0 |
| PAK-099 | Taunsa | Y | 1801 | first mention | Y | 0 | 1 | 0 | 5 | 0 | 0 | 0 |
| PAK-100 | Barikot | Y | -1700 | archaeological | - | 0 | 0 | 2 | 1 | 0 | 0 | 0 |
| PAK-101 | Phool Nagar | Y |  | nan | - | 0 | 0 | 0 | 3 | 0 | 0 | 1 |
| PAK-102 | Tando Muhammad Khan | Y | 1813 | documented founding | Y | 0 | 1 | 0 | 5 | 0 | 0 | 0 |
| PAK-103 | Pattoki | Y |  | nan | Y | 1 | 1 | 0 | 3 | 0 | 0 | 0 |
| PAK-104 | Shahdadpur | Y |  | nan | - | 0 | 0 | 0 | 5 | 0 | 0 | 0 |
| PAK-105 | Jauharabad | Y | 1951 | modern planned city | Y | 0 | 1 | 0 | 3 | 0 | 0 | 0 |
| PAK-106 | Kamber Ali Khan | Y |  | nan | - | 0 | 0 | 0 | 3 | 0 | 0 | 0 |
| PAK-107 | Chichawatni | Y | 1857 | first mention | Y | 0 | 3 | 0 | 2 | 0 | 0 | 0 |
| PAK-108 | Farooqabad | Y | 1924 | first mention | Y | 0 | 0 | 0 | 2 | 0 | 0 | 0 |
| PAK-109 | Pishin | Y | 1883 | documented founding | Y | 0 | 1 | 0 | 3 | 0 | 0 | 1 |
| PAK-110 | Dera Murad Jamali | Y | 1954 | municipal status | Y | 0 | 1 | 0 | 4 | 0 | 0 | 1 |
| PAK-111 | Sangla Hill | Y |  | nan | - | 0 | 0 | 0 | 2 | 0 | 1 | 0 |
| PAK-112 | Gujar Khan | Y | 1848 | documented founding | Y | 0 | 2 | 0 | 2 | 0 | 0 | 1 |
| PAK-113 | Kharian | Y |  | nan | - | 1 | 4 | 0 | 3 | 0 | 0 | 0 |
| PAK-114 | Pasrur | Y | 1867 | municipal status | - | 0 | 1 | 0 | 2 | 0 | 0 | 0 |
| PAK-115 | Shabqadar | Y | 1916 | first mention | - | 0 | 0 | 0 | 2 | 0 | 0 | 0 |
| PAK-116 | Kot Radha Kishan | Y |  | nan | - | 0 | 0 | 1 | 3 | 0 | 0 | 0 |
| PAK-117 | Renala Khurd | Y | 1914 | documented founding | - | 0 | 3 | 0 | 2 | 0 | 1 | 0 |
| PAK-118 | Haripur | Y | 1822 | documented founding | Y | 0 | 0 | 1 | 4 | 0 | 1 | 0 |
| PAK-119 | Timergara | Y |  | nan | - | 0 | 1 | 0 | 0 | 2 | 0 | 0 |
| PAK-120 | Bannu | Y | -600 | first mention | Y | 1 | 2 | 1 | 4 | 0 | 1 | 6 |
| PAK-121 | Khurrianwala | Y |  | nan | - | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| PAK-122 | Shergarh | Y | 1201 | first mention | - | 0 | 0 | 0 | 1 | 0 | 0 | 0 |
| PAK-123 | Gilgit | Y | 601 | first mention | Y | 0 | 1 | 0 | 2 | 0 | 0 | 4 |
