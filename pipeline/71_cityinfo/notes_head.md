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
