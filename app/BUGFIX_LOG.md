# Front-end bug bash — log

Each entry: **bug** · cause · fix · verified by (Playwright screenshot in the bug-bash scratch folder, 1440×900 unless noted).

## 1. Neighbouring countries removed ("they don't look good")

| # | Bug | Cause | Fix | Verified |
|---|-----|-------|-----|----------|
| 1 | Land beyond the 7 countries rendered as a sea-blue background, so the Afghanistan/Iran/Tibet/Myanmar frontiers looked like coastlines | `drawFog` painted `OCEAN_BG` + swell texture; `derive.outside` + `fogRGB` faded "terra incognita" cells into sea colour | Background is now dark Civ-style unexplored fog (`FOG_BG`, two-scale world-anchored cloud texture + vignette, `map.ts fogTexture()`); `outside`/`fogRGB`/fog cells removed | b00_home, b01_afg, b04_kashmir |
| 2 | Sea did not end where the water hexes end | water colour faded toward `OCEAN_BG` (same as background) | outer 4 sea rings fade by **alpha** (`Painter.alphaOf`, edge distance from `derive.edgeDist`) into the fog, also in the per-pixel fill and minimap | b02_balochistan_z25, b06_maldives |
| 3 | Land borders with unmapped neighbours had no edge (looked like a coast glow) | country-border bands treated a missing neighbour like a coast (0.6 width) | edge type 2 "frontier": full-width country band + dark rim with a soft shadow falling onto the fog | b01_afg, b03_ne, v_history |
| 4 | Neighbour code paths: muted terrain (`frontier()`), `ctxDist`, `scope=0` alpha in features/relief, neighbour lens fill, neighbour city sprite/panel (`src/ui/neighbour.ts`), "beyond the frontier" tooltip/inspector text, neighbour country labels + `NEIGHBOUR_NAMES` | — | all removed; `neighbour:true` cities are filtered at load; Layers "map key" text updated | grep clean, b00_home |
| 5 | Labels for places outside the map (Hindu Kush, Taklamakan, Tibetan Plateau, Gulf of Oman, Andaman/Martaban…) floated over the fog; "Yarlung Tsangpo" river labels over Tibet | built-in GEO list and river labels were not tied to the grid | land/region labels need an in-scope land hex; gulfs snap onto their water; seas are dropped when far from mapped water (Arabian Sea / Bay of Bengal anchors moved next to the mapped coast); river labels only where the river crosses a mapped hex | b00_home, u_wonder_click |
| 6 | Tile seams (vertical lines) in the translucent sea once the fog was dark | tiles were drawn 0.5 px oversized → translucent pixels blended twice at tile edges; fallback tiles were drawn and then overdrawn by fresh tiles in the same frame | tiles are blitted snapped to whole device pixels; missing tiles are rendered *before* the frame is composited so each tile is drawn once | b02_balochistan_z25 |
| 7 | Minimap background was ocean blue | hard-coded `#0d2a40` | fog colour + water alpha | b00_home (minimap) |

## 2. "When there's no data, do not mention it" (lead request)

Applied everywhere: rows/sections with null / NaN / '' / '—' / empty lists are omitted; no "— no data", "n/a", "population n/a", empty bars or blank cards.

| # | Bug | Cause | Fix | Verified |
|---|-----|-------|-----|----------|
| 8 | City View showed "No specialist districts — — no data", "Citizens — no data", "Population 0 … no population data", zero yield chips, "Hexes worked —" | builders always emitted every section | sections omitted when empty; population block only with pop > 0 (source "no population data" hidden); yields only non-zero; rank medals only when the ranked value exists (> 0) and ranked out of the cities that have it | s_cities sweep (Gilgit, Leh, Kavaratti, Thimphu, Malé, Jaffna, Deukhuri, Godawari, Kohima, Muzaffarabad, Birgunj, Turbat, Addu… all "clean"), c_Gilgit |
| 9 | Hex inspector / district panel: dozens of "— no data" rows (Hunza had ~150) | `valOrNoData` for every column | `rowFor` returns '' for missing values; empty groups and empty district tables disappear; duplicate labels (two "Official area" columns) collapse | d_hunza, s_text2 |
| 10 | Advisor ranking rows with null values, wonder country "—", disputes "claimed by —", sources table "—" | as above | omitted | u_council, u_wonders |
| 11 | Tooltips: "population n/a", lens line "Literacy: —" on unmeasured hexes, zero yields in banner rows ("0 0 0 0 0 2 1 4") | — | omitted; banner yields row skips zeros | c_Gilgit |
| 12 | Legend always showed a "no data" key and "· N without data" | — | the hatch key ("not measured") only appears when the lens really leaves hexes hatched | l_* sweep |
| 13 | History mode with empty `eras.json` showed "eras.json is empty or missing" | developer text in the empty state | the History dock button only appears once eras.json is known to hold snapshots; entering history with no data quietly returns to the map | v_history |
| 14 | Civilopedia listed empty chapters with a "soon" badge and "This chapter is still being written" | — | empty chapters are not listed; deep links to them open the first chapter with content | v_pedia |
| 15 | Explorer stats "N without data or filtered", "Pearson r: —" | — | shows only the country-filter count; r only when defined | u_explorer |

## 3. Bugs found in the sweep

| # | Bug | Cause | Fix | Verified |
|---|-----|-------|-----|----------|
| 16 | Zoom buttons (+ − ⌂) floated mid-screen (x≈390) and the ⌂ hid behind the lens dock | `.mini-wrap` stretched to the width of the scale-bar row, and the buttons hang off its right edge | `.mini-wrap { align-self: flex-start }` | b00_home |
| 17 | Country names half-hidden under banners ("A ADESH", "PAKISTAN" under a wonder icon) | country labels were allowed to sit under banners; wonders were placed after labels, so labels could not avoid them | placement order banners → wonders → labels; country names try vertical offsets, sideways slides (must stay over their own land) and a smaller size, else are left out until you zoom in | b00_home |
| 18 | 155 wonder medallions piled on top of each other and on banners at national zoom | no decluttering | wonders shown from zoom 0.4; overlapping medallions culled, and below zoom 1.5 none under a city banner | b00_home, b04_kashmir |
| 19 | Chronicle showed "[object Object],[object Object]…" (Lahore) | `history_long` is a list of `{era, text}` chapters | rendered as chapter headings + paragraphs; `fun_facts` shown as "Did you know?"; founding source shown as "Wikipedia (infobox)" instead of `wikipedia_infobox:Established` | s_text (Lahore) |
| 20 | City "Records" showed raw keys ("pop urban region", "founded year 601") | unknown scalar fields listed verbatim | founded_year/summary etc. treated as known; `pop_urban_region` labelled | c_Gilgit |
| 21 | "Also from here" repeated the Great People list | no de-duplication | names already in Great People are skipped | c_Gilgit |
| 22 | Citations: up to 14 source tags per row, including other countries' censuses on a Pakistani district | all column sources printed | country-specific sources (census / statistics offices / boundary files) are filtered to the row's country; at most 3 shown + "+n" with the rest in the tooltip | d_hunza |
| 23 | District panel showed "Country PAK", "Disputed territory 1.0 bool" | raw codes / bool unit | country names; bool → Yes/No | d_hunza |
| 24 | Legend ticks: "-1500 / -640" years, "5.0 / 40.0 / 2,500.0 per km²", food "1.8 / 3.5 / 5.3", sex ratio "1,000 / 1,100 / ≥ 1,100", "0%" categories | ticks rounded to 2 significant digits with the column's float format | year format writes BCE; ticks rounded to a step that fits the range (2 sig. digits on log ramps), whole numbers without decimals, integer columns stay whole; tiny category shares "<1%" | l_* sweep |
| 25 | Explorer: after "swap" or changing an axis the country filter toggled twice (no-op), table header clicks sorted twice; old listeners stayed on the shared panel body after leaving | `mount()` re-added listeners to `#panel-body` each time | each mount builds a fresh `.ex-root` wrapper that owns its listeners; combo popup's document listener removed on pick / Esc | u_explorer (filter off counts 1 → 2) |
| 26 | Explorer scatter clipped on phones / narrow panels | fixed 680 px SVG | viewBox + responsive width; pointer coordinates scaled | m05_explorer (390×844) |
| 27 | Advisor strip wrapped its last button onto a second row | 11 × 34 px > panel width | 28 px buttons, 3 px gap | u_adv_click |
| 28 | Search "male" ranked Malegaon above Malé | no exact-match tier | exact (accent-insensitive) matches rank first | v_search_male |
| 29 | Civilopedia kept an old search term in the box after a deep link / `civ.openPedia(topic)` | input not cleared | cleared when a topic is opened | v_pedia_cities |
| 30 | Phone dock overflowed (Layers / Yields off-screen) | label + padding widths | icon-only "more" button and tighter padding at ≤ 820 px | m00_home |
| 31 | City / hex / district / wonder targets landed under the side panel | flyTo centred on the full screen | UI navigation centres targets in the area the panel leaves visible (API calls keep exact centring) | u_wonder_click |
| 32 | Hover tooltip (and hover hex outline) stayed on screen, describing a hex far away, after the camera moved by flyTo / keys / search | tooltip only updated on pointer moves | tooltip + hover cleared on camera change unless the pointer just moved | lay_all_on_z15 (before), s_ui3 |
| 33 | Wonder / feature / timeline popups stayed fixed on screen while the map flew or was panned away | popups were placed once in screen space | popups are anchored to their map point (`popupAt`), follow the camera, close when the point leaves the screen, and close on map clicks | zooms montage (before), u_wonder_click |
| 34 | Tooltips near the right edge overflowed the window | measured while positioned at the old left (absolute box shrink-to-fit) | measure at the origin, clamp to the viewport | s_hit (tooltip boxes inside 1440 px) |
| 35 | Hover-highlighted district stayed lit after the mouse left the panel straight onto the map; a district you navigated to lost its highlight on the next hover | highlight only reset by hovering another panel element | panel mouseleave restores the "pinned" (navigated) district | manual |
| 36 | URL kept `explorer=`, `panel=wonders`, `ui=0` after closing those (shared links reopened them); `?city=` without `view` opened the panel but left the camera at home | syncURL ignored those params; boot did not fly | params synced with panel state; city deep links fly to the city | s_url |
| 37 | `civ.openExplorer('literacy_rate','x_gdp_pc_usd')` (README/trailer) silently showed another column | column renamed to `gdp_pc` in districts.json | Explorer resolves old pipeline names (x_…, …_usd) and defaults to gdp_pc | s_url |
| 38 | Explorer hover label clipped at the top of the plot; axis read "(share of households 0-1)" under % ticks; 13-line source list in the legend | — | label box flips below near the top; share axes say "(%)"; legend sources capped at 3 (+n, full list in tooltip) | n_explorer |
| 39 | Dock buttons (Layers, Yields) unreachable with the wide Explorer panel or a panel open below 1100 px | quick-lens buttons overflowed | quick lenses hide in those layouts (Map, All lenses, Layers, Yields stay) | n_explorer, r_900 |
| 40 | Political legend did not explain the grey hexes (Aksai Chin; China's worldview claims) | legend limited to the 7 countries | also lists countries the active worldview assigns hexes to | w_chn_political |
| 41 | Share card and Lens/Layers menus stayed open when clicking elsewhere | no outside-click handling | close on any press outside them | sc_MDV (before) |
| 42 | History mode: today's city banners buried the realm names at national zoom; current-year tick label overlapped its neighbours ("19 1975 24"); first/last tick cut off; realms "1%" when < 0.5% | — | banners from zoom 0.9 in history mode; colliding tick labels step aside; end labels aligned inside; "<1%" | hi_y-320, hi_polity |
| 43 | Civilopedia "Empires & rulers": a 233-pill table of contents filled the first screen | TOC for any chapter with > 3 sections | chapters with > 24 sections fold their contents into a "Contents · n sections" disclosure | hi_pedia_empires |
| 44 | Data tables listed zero counts ("0 scholarly works", "0 World Heritage Sites" on an ocean hex) | — | zero hidden unless it is a real reading (temperature, elevation, share, index, rainfall…) | h_deep |

Build: `npm run build` passes (tsc --noEmit + vite); `dist/` served under `/some/sub/path/` (Playwright route) loads with **no console errors or failed requests** (dist_thimphu, dist_era). All sweeps (40+ lenses, 30+ City Views across the 7 countries, every advisor, Explorer brush/filter/sort/swap, Wonders, History play/step/cards, every Civilopedia chapter + search + deep links, all layers, worldviews, URL params, keyboard, resize, 390×844 mobile) run without console errors.

## 4. Wow features (front end)

New, all lazy-loaded and optional (no file → no button, no error): `monsoon.json`, `facts.json`, `tour.json` (from `data/`, or `dev-fixtures/` with `?fixtures=1` / `?fx2=1`; fixtures from `dev-fixtures/make_wow_fixtures.py`, never shipped). All animation runs on `requestAnimationFrame` timestamps (Playwright `page.clock` drives it).

| Feature | What | Where | Verified (scratch `shots/`) |
|---|---|---|---|
| Loading → title reveal | the cover opens as a widening circle while the camera descends onto the home view and the gold-swept title lifts away (~1.9 s, click skips; plain fade for deep links / `ui=0`; finishes before `civ.ready`) | `main.ts reveal()`, `wow.css` | rv_250/700/1200 |
| Welcome card | "Seven nations · one Civ map" + tips + **▶ Take the tour** / "Explore on my own"; first visit without deep link only; closes on any map press | `index.html #welcome`, `App.showWelcome` | w_home, r_m (390×844) |
| Guided tour | top-bar **▶ Tour** (+ `T`), van Wijk flights between stops, applies lens / era / worldview / layers / City View / Civilopedia; caption card (title, text, n/N, progress, ‹ Back ❚❚ Next ›, dots); ← → space Esc; auto-advance after `dwell`; a monsoon stop plays the months; user's camera, lens, era, worldview, layers and panel restored on exit; `?tour=N` deep link | `ui/tour.ts` | rt_t00…t16 + rt_tend (all 17 real stops, no console errors), t_* (fixtures), m_tour |
| Monsoon lens | key **`monsoon_months`** ("Monsoon (monthly)", group Land, next to the static `monsoon` share lens; dock button 🌧️). Month columns `monsoon_m1…12` decoded into the hex table, painted through the normal lens/tile system with a √ scale and a fixed rain ramp (legend histogram in mm); month bar with ▶ (loops Jan→Dec at 0.8 s/month), scrubbing rail, rainfall sparkline, `[ ]` / space; **Onset** mode colours hexes by arrival month and, played, shows the rains spreading ("By the end of July: monsoon over 73% of the land"). Month changes cross-dissolve (`MapView.crossfade`) so tile re-render never flickers; frame time median 16.7 ms / p95 33 ms during play (headless). Tooltip + hex inspector show a 12-bar rainfall chart. Tour stops with `lens:"monsoon"` play the monthly animation. URL `lens=monsoon_months&month=7[&onset=1]` | `ui/monsoon.ts`, `lens.ts` (`scale:"sqrt"`) | w_mon7, w_onset, r2_mon/onset/play/hex, perf |
| Did you know? | card bottom-right (phones: above the dock, after the welcome card), random fact from a shuffled deck, cycles every 12 s (holds on hover, during the tour, under panels / Civilopedia, hidden tab), click → flies to its city / district / hex, 🎲 in the card and top bar; "Did you know?" chapter in the Civilopedia (by category, with Visit / Show-on-map buttons) | `ui/facts.ts`, `civilopedia.ts` | w_home, r2_fact, r2_pedia, kb.cjs (cycle / hover hold) |
| Compare | **⚖ Compare** in City View and district panel → pick by search or by clicking the map → head-to-head card (population, size, GDP, GDP/person, literacy, six yields, wonders, great people, founded/age, religion; districts: census columns) with tug-of-war bars, gold leader marks, "categories led" tally, swap, change, fly-to; Esc / ✕ / backdrop closes; URL `?compare=a,b` (city id/name, `d:<district_id>`) | `ui/compare.ts` | w_cmp, r3_cmpd, r3_pickdone, m_cmp |

## 5. Fresh-eyes review fixes (docs/final_review.md [FE])

| # | Finding | Fix | Verified |
|---|---|---|---|
| P0-3 | A wonder in a city's centre hex hid the city banner (no Amritsar); Taj Mahal label never showed (Agra Fort won) | banners always win: wonders never sit under a banner, and step to a free neighbouring position (Civ wonders take their own tile) from zoom 1; wonders are placed most-famous first (`map/fame.ts`: `w.sitelinks`, else WHS sitelinks table from `points_whs.parquet`, else "Wikipedia language editions: N"); a city banner blocked above tries below / sideways before giving up | r_amritsar (Amritsar banner next to Lahore), r_agra (Taj Mahal labelled) |
| P0-5 | Search missed Chittagong, Calcutta, Bombay, Madras, Mysuru, Kashmir, Tagore, biryani… | index: colonial/old-name alias table (Bombay, Calcutta, Madras, Bangalore, Mysore↔Mysuru, Chittagong, Dacca, Benares, Allahabad, Gurgaon, Trivandrum, Cochin, Poona, Baroda, Simla, Calicut…), `includes` towns of metros ("Gurgaon — part of Delhi"), states/provinces (fly + outline), disputed areas, and every Civilopedia item (great people, dishes, festivals, empires…, loaded on first focus); whole-word matches rank above prefixes | search.cjs: all queries hit (Port Blair is not in the data) |
| P1-6 | No first-run guidance; brand hidden < 1560 px; yield chips unlabelled | welcome card + tour; brand text shown ≥ 1200 px (hex badge at every width); yields as a compact 3×2 ledger with name tooltips; Explorer/Wonders/Advisors labels collapse to icons first | r_top (1700/1440/1280/1100/900) |
| P1-7 | "$21T" without PPP | chip reads "$21T PPP" | r_top |
| P1-8 | 390 px top bar overflow | ≤ 600 px: Tour, Advisors, Civilopedia + ☰ menu (Explorer, Wonders, Did you know?, Share, About); select reads "All 7"; Literacy quick lens moves to "All lenses" so the dock fits | m_menu, r_m |
| P1-9 | Wonders panel repeated the rule on every card; Taj Mahal buried | rule (and shared sources) once per category header, count in header, World Heritage first, each category sorted by fame, inscription year as a chip, generic "UNESCO World Heritage Site." descriptions dropped | r_wonders |
| P1-11 | Categorical legend % read as share of people | legend says "% = share of mapped land (hexes), not of people" | — |

Not changed (data side / P2): Colombo "★ National capital" (cities.json `capital`), epithets, country labels for BGD/BTN/LKA at national zoom. Data request: add `sitelinks` to wonders.json so `map/fame.ts`'s fallback table can go.

Build: `npm run build` passes; `dist/` served under `/some/sub/path/` (Playwright route) loads, plays the tour's monsoon stop, no console errors (dist_home, dist_tour_monsoon).
