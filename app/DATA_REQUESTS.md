# Data requests from the front end (for the lead / 90_build_app.py)

Found while polishing the app on real data (2026-11-26). The front end already tolerates all of these;
fixing them makes the map richer or more honest.

1. **Citizens missing outside India/Bangladesh** — `citizens` is empty for all 123 Pakistani, 28 Nepali,
   10 Sri Lankan, 5 Bhutanese and 3 Maldivian cities (and 9 Indian ones). City View then shows "no data".
   Even a coarse breakdown (agriculture / industry / services from LFS or census at province level,
   flagged as such) would help; or `emp_*` shares from the district table.
2. **Lens `sources` that are not in sources.json**: `worldpop, kummu_gdp, mapspam, overture, copernicus_dem,
   esa_worldcover, worldclim, wdpa, worldbank_wdi` — the legend falls back to the raw id ("Source: kummu_gdp").
   Lenses with no `sources` at all: `y_*`, `appeal, language, religion, literacy, women_lit_gap, sex_ratio,
   urban, lights, electricity, hazard, quakes, cyclones`.
3. **Column labels**: several derived district/hex columns have auto labels ("Gdp pc", "Gdp", "Density",
   "Crop value pc"); please give them proper `label`, `unit` and `format` (`usd` for $ values, `share` for 0–1)
   in columns.json — the Explorer axes and table headers use them.
4. **Cities with `pop` 0/null**: Kohima, Godawari, Leh, Kavaratti, Deukhuri (banner shows no population).
5. **Capital epithets**: for national capitals `epithet = "Capital of X"` and `epithet_why = "National capital"`
   duplicates the ★ badge. A specialisation epithet (with the capital fact left to the badge) would be more fun.
6. **`facts`** are `{label, value}` with pre-formatted strings — fine (rendered as an "At a glance" table);
   adding `sources: [id]` per fact would let them carry citations.
7. **Wonders** — `wonders.json` is empty; the Wonders panel, map medallions and the top-bar button are ready
   for `{id,name,category,icon,x,y,country,rule,metric,desc,city,sources}`.
8. **Optional `hazards[].level`** is currently "33/100" text; a numeric `value` + `level` word (low/medium/high)
   would colour the pills.

## Map-detail requests (map agent, 2026-11-26, extended grid)

The map now draws improvements, buildings, admin borders and labels from these inputs (see
`src/map/derive.ts` for the exact rule per glyph). Everything below is optional; the front end has fallbacks.

1. **hexes.json size is fine — no split needed.** 31,443 hexes = 9.3 MB raw, **1.18 MB gzipped**; parse + derive
   takes well under a second. If it grows past ~12 MB, the cheapest win is rounding `gdp_admin`/`gdp`/`crop_value`
   to 3 significant figures (they are the three heaviest numeric columns).
2. **Neighbour names in `meta.countries`**: KGZ, UZB, OMN, THA, ARE, TKM, KAZ are in hex `admin` but not in
   `meta.countries` (the map falls back to built-in English names). Please add `{name, color:"#8A8F98"}` for them.
3. **Neighbour cities** (`cities.json`, `neighbour: true`): handled. They get a muted slate banner (name + population,
   no size badge/yields), are hidden below zoom 0.45 unless national capital, never get districts, and clicking opens a
   small panel (country, admin1, `pop`/`pop_year`/`pop_source`, `summary`, `wikidata`). Please include `pop`, `capital`
   and `x`/`y` or `hex` (the hex may be a context hex).
4. **Capped feature layers**: `mines` (2,500), `power` (900), `dams` (800), `military`/`protected`/`worship` (900)
   look truncated at round numbers. The map now draws a glyph on every hex with a mine/quarry/salt pan/oil-gas item,
   a power plant ≥ 100 MW (by fuel: coal/gas/oil chimneys, nuclear cooling towers, hydro/dam, solar panels, wind
   turbines), a large/medium airport, a port or a dam — so truncation leaves visible gaps (e.g. eastern India mines).
   If size allows, ship all mines/quarries/salt pans and all power plants ≥ 100 MW, or sort by importance before capping.
5. **Optional `meta.labels`**: `[{name, kind: "sea"|"ocean"|"gulf"|"range"|"desert"|"plateau"|"region", x, y, rank: 1|2|3}]`
   (x/y in km, same projection). If present it replaces the built-in list in `src/map/labels.ts` (Arabian Sea, Bay of
   Bengal, Laccadive/Andaman Seas, gulfs, Tibetan Plateau, Hindu Kush, Taklamakan, Gangetic/Indus plains, Sundarbans…).
   Ranges/deserts/plateaus/valleys from `features.natural` are labelled too (by sitelinks).
6. **Optional admin1 for context hexes**: a hex column `admin1_ctx` (province name, e.g. "Badakhshan", "Tibet",
   "Xinjiang", "Sagaing") for scope=0 hexes would let the map draw province borders/labels in neighbours as well.
7. **River names**: river labels come from `lines.json` `rivers[].name` + `props.order`; unnamed segments are skipped.
   Segments of the same river as one long polyline (or a `props.main: true` flag on the main stem) would give
   steadier label placement.

## From data bug-bash (2026-11-26)

Data-side changes the front end may want to use, and front-end issues noticed while checking the data:

1. **BCE birth years**: `cities[].great_people[].born` is numeric and negative for BCE (The Buddha −500, Chanakya −374).
   `ui/panels.ts` prints `b. -500`; please format negatives as "c. 500 BCE" (same helper as eras `fmtRange`).
2. **Empty fields are now omitted, not null**: city keys such as `epithet`, `capital`, `citizens`, `companies`,
   `great_people`, `pop_official*`, `includes`; great-person `desc`/`born`; company `sector`; feature props; Civilopedia
   item `text`/`sub`/`ref` and section `body`; polity `capital`/`end`/`rulers`/`impact`/`x`/`y` (no `end` = still exists).
3. **`cities[].pop_estimate: true`** marks the ~30 towns without a census figure of their own; their `pop` is the GHSL
   urban centre or the WorldPop population of their hex (see `pop_source`). Suggest showing "≈" / "(estimate)" next to it.
4. **Citizens in Pakistan** are employment-status groups (Farmers & farm helpers / Self-employed non-farm / Employees /
   Employers, PBS 2023 table 14), not industries; Sri Lanka, Nepal, Bhutan and Maldives cities have no `citizens` key.
5. **`hazards[]`** now carries `value` ("44/100") and `level` (`low` | `medium` | `high`) for the pill colour.
6. **Wonders** now carry `country`, `sources` and (when inside a city's territory) `city`.
7. **Feature layers** now carry `desc` and `sources`; mines/dams/military/power items always have a readable `name`
   (generic names like "Coal mine", "Dam", "Military area" where the source has none).
8. **eras.json polities** have `on_map` (false for neighbouring states that never hold an in-scope hex, e.g. Qin, Tang);
   the realm list / Civilopedia could skip those.
9. **Merged cities**: cities sharing a 20-km hex are merged (`includes` lists the merged towns, e.g. Puducherry includes
   Ozhukarai, Bhatpara includes Naihati, Hugli-Chuchura, Chandannagar, Halisahar). Search should index `includes`.
10. **District `admin1`** now uses current state names (Telangana, Ladakh, Delhi, Dadra and Nagar Haveli and Daman and Diu);
    the census-vintage name is in the new column `admin1_census`.

## Bug-bash requests (front-end bug bash, 2026-11-27)

1. **about.md** still says neighbouring lands "appear as fogged 'beyond the frontier' hexes for context" — they are no longer mapped; please reword (the region beyond the grid is unexplored fog).
2. **Wonders outside the grid**: "Eight-thousander — Mount Everest" and "— Lhotse" sit on the Nepal–China border just outside the mapped hexes (their medallions hang over the fog). Please snap their x/y/hex to the nearest Nepal hex.
3. **Peaks topic** in encyclopedia.json lists peaks entirely outside the 7 countries (Kongur Tagh, Muztagh Ata, Gongga Shan, Namcha Barwa, Shishapangma, Kula Kangri…) — drop them or mark them as outside the map.
4. **Wonder names carry the category as a prefix** ("World Heritage — Taj Mahal") while `category` repeats it; consider a separate `title`/`kind` so labels can show just the name.
5. **cityinfo founding text** is often mined noise: e.g. Fuvahmulah "first dated reference 1950 — … Mis…" (76 years old), Kashipur "3176 BC … deity …", truncated `founded_text` with "…". A confidence filter (only `documented founding` / `archaeological`) would avoid wrong ages; Gilgit's `founded_text` is cut mid-word.
6. **Topic groups**: encyclopedia topics use both "The People" and "People" as `group` → two nav groups.
7. **District columns with auto labels** (Explorer, district panel): many `share_*` (Share mfg food, Share it services…) and `x_*` columns have no `label`/`format`; `x_disputed` has unit "bool" with format float1.
8. **Capital epithets** still "Capital of X" + "National capital" (duplicate of the ★ badge), e.g. Thimphu.
9. Hex `density` below 1/km² is formatted as "0 per km²" by its `float1`-less format — give it `float1` (or 2 significant digits) in columns.json.
