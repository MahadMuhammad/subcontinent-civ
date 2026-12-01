# Wow-feature data: monsoon, facts, tour (pipeline/extras.py)

Written by `pipeline/90_build_app.py` after all other app files, from the **final in-memory tables**
(hexes, districts, cities, wonders, features, eras, encyclopedia, sources), so every number matches what the app
shows elsewhere. Run `python3 pipeline/90_build_app.py` (about 25–45 s); the extras log lines are
`monsoon: …`, `facts: …`, `tour: … stops` and `review: N issues`.

## monsoon.json
* `data["1".."12"]`: base64 little-endian `Uint16Array`, one value per hex in `hexes.json` order (17,413), mm/month,
  rounded. Source: `data/interim/terrain/hex_terrain.parquet` `precip_01_mm…precip_12_mm` = WorldClim 2.1 monthly
  normals 1970–2000 (`worldclim_2_1`), mean of ~4.6 km pixels per hex.
* `65535` = no data: hexes without a WorldClim pixel (`climate_filled`), i.e. open sea. In-scope **land** hexes that
  were gap-filled from the nearest hex (<300 km; tiny Maldives atolls) keep their filled values. 13,450 hexes have data.
* `max` = 99th percentile of all monthly values with data (581 mm) — use it as the colour-scale top; the absolute
  maximum is 2,454 mm (July, Shimoga/Agumbe hex).
* `onset`: base64 `Uint8Array` per hex = first month from May (5…12) with ≥ 100 mm mean rain, 0 = never / no data.
  **This is a rough proxy**, not the IMD onset date: monthly normals cannot resolve onset days. Counts on land:
  May 2,032 · June 4,154 · July 3,115 · never 2,915.
* Extra keys (`period`, `note`, `onset_note`) carry the caveats; the front end may ignore them.
* Lens key: the front end adds a `monsoon` animation; note that `lenses.json` already has a static lens with key
  `monsoon` ("Monsoon share", column `monsoon`). The tour stop uses `lens: "monsoon"` as agreed.

## facts.json (200 cards)
* Schema `{text, category, ref?, sources}`; categories people/land/economy/history/culture/nature/cities/faith/science
  (23–24 each, history 15). Built by generator blocks in `build_facts()`; each block is wrapped so one failure cannot
  break the build. Sources are filtered to ids in sources.json; a card with no resolvable source is dropped (0 dropped).
  Refs are validated (hex id in hexes.json, city/district index in range); cards with nan/None text are dropped.
  If more than 200 are generated, the largest category loses its last-added cards first.
  The public build (`scripts/pages/`) drops the protected-area card, so the live site shows 199.
* District facts cite the column's sources restricted to that country's census (`CENSUS_SRC`), and always name the
  census year. NFHS facts say "NFHS-5 (2019–21)".
* Deliberately **not** used (data doubts): NFHS child marriage (Chandigarh 64 %, Lakshadweep 81 % are implausible —
  district-domain issue), poorest district by GDP per person (Kummu downscaling artefacts in Himachal, see bugfix log),
  oldest architecture years (Hastsal Minar "17", a Chennai temple "19" — wrong Wikidata dates), city founding dates
  that are not in `encyclopedia.AGE_OK` or come from article free text, multi-faith Ellora/Elephanta ranked under one
  tradition, "London" / "Alps" / "largest delta" comparisons (not in our data).
* Comparisons are worded "in our list / on the map / in our records" where the dataset is a selection (peaks list,
  rivers list, notable-disaster list, airports with passenger counts).

## tour.json (17 stops)
welcome (political) → Himalaya/Everest (elevation, peaks layer) → Indus & Lahore (City View) → Mughal Delhi
(era 1650) → Bengaluru Silicon City (City View, research lens) → Mumbai (gold lens, companies + ports) → monsoon
(`monsoon` lens) → Bengal delta & Sundarbans (forest lens, wildlife layer) → Dhaka (City View) → Kathmandu (City View,
WHS) → Kandy (City View, WHS) → Maldives (elevation) → Kashmir ×3 (worldview `defacto`, then `ind`, then `pak`; neutral
wording; China's and Nepal's views mentioned) → Great People (Civilopedia `great_people`, lens + layer) → end.
x/y are Albers km from cities.json / features.json / hex centroids; zoom 0.3 (whole map) … 3 (city). Unknown lens /
topic / layer / worldview keys are nulled with a console warning; `era` snaps to the nearest snapshot year.

## Integration review (`extras.review`)
After writing, every app JSON is walked: all `sources` lists must be lists of ids in sources.json; every
`ref {type,id}` must resolve; no nulls inside facts/advisors/encyclopedia; every wonder hex exists; every city wonder
has an id. Current result: **0 issues**.

## Final-review corrections
Applied in the integration layer only; see `docs/data_bugfix_log.md` section E and `pipeline/corrections/*.json`.
