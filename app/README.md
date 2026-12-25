# Subcontinent Civ — front end

A Civilization VI–style hex map of Bangladesh, Bhutan, India, Maldives, Nepal, Pakistan and
Sri Lanka. Vite + TypeScript, rendered on Canvas2D, with no runtime CDN. Fonts (Cinzel, Cormorant
Garamond, Inter) come from `@fontsource` packages and are bundled into the build.

```bash
cd app
pnpm install --frozen-lockfile
pnpm dev                 # http://127.0.0.1:5173/            (real data in public/data)
                            # http://127.0.0.1:5173/?fixtures=1 (dev fixtures, see below)
pnpm build               # tsc --noEmit && vite build  ->  dist/  (base './')
pnpm preview            # or serve dist/ from any static server / sub-path
```

`dist/` is a static multi-file site. All data is fetched with relative URLs (`data/*.json`), so the
site works from any sub-path. `dist/data/` is a copy of `public/data/` taken at build time.

## Structure

```
index.html            shell (top bar, search, side panel, bottom-left controls, loading screen)
src/main.ts           boot: fonts, data load with progress, URL params, window.civ
src/data.ts           loader + derived indexes (typed arrays, neighbours, water depth, hillshade,
                      worldview country codes, district->hexes), fixture overlay merge
src/lens.ts           lens -> colour scale (cat / seq / log / div, d3-scale-chromatic palettes)
src/format.ts         value formatting driven by columns.json `format`/`unit`; null -> "—"
src/map/geom.ts       pointy-top hex geometry (corner/edge order shared by painter + data)
src/map/painter.ts    static layer painter: terrain/lens fill, texture, relief glyphs (hills,
                      mountains), features (forest, jungle, marsh, mangrove, floodplains, oasis,
                      reef, glacier), rivers & other lines, disputed hatch, city & country borders
src/map/map.ts        MapView: camera, tile pyramid cache, fog background, per-frame overlays
                      (city banners, district medallions, yield pips, wonders, feature icons,
                      highlights), input (drag/inertia/wheel/pinch/dblclick), van Wijk flyTo
src/ui/app.ts         App orchestration: panels, lens/layer menus, legend, top bar totals,
                      search, tooltip, minimap, scale bar, keyboard, URL sync
src/ui/panels.ts      HTML for City View, Hex inspector, District, Advisor, Wonders, Help
src/ui/explorer.ts    Explorer (scatter + table, brushing, country filter, linked map lens)
src/api.ts            window.civ automation API
src/ui/tour.ts        guided tour (tour.json): flights, caption card, state save/restore
src/ui/monsoon.ts     monthly rainfall lens + onset mode + month bar (monsoon.json)
src/ui/facts.ts       "Did you know?" card (facts.json)
src/ui/compare.ts     head-to-head comparison of two cities / districts
src/map/fame.ts       wonder fame (sitelinks) for ordering wonders on the map and in the panel
src/ui/sound.ts       music (exploration / History / tour / intro, crossfades), recorded intro hits and drum strokes, narration
src/ui/onboarding.ts  the first visit's film: what the rest of the app calls (the films are in src/ui/intro/)
src/ui/early.ts       runs the gate and the prologue before the app and its data are here
src/ui/intro/         intro films: gate.ts + gate.css (the opening picture and its buttons), director.ts (selection,
                      music and hits, hand-over), drift.ts (the continental-drift prologue), registry.ts, types.ts
                      (scene vocabulary), variants-a.ts and variants-b.ts (the eleven films)
src/ui/civilopedia.ts Civilopedia (topics, entries, Sources, About with credits and the analytics choice)
src/ui/eras.ts        History mode (eras time slider, polity cards, timeline)
src/ui/v2data.ts      lazy loaders for the v2 data (eras, encyclopedia, city info)
src/state.ts          shared UI state (selected city, spotlight, lens, …)
src/analytics.ts      opt-in Google Analytics (GA4), see "Analytics" below
src/ui/prefs.ts       guarded localStorage, prefers-reduced-motion, automation detection
src/ui/md.ts          markdown via a lazily loaded `marked` chunk (Civilopedia only)
src/ui/prod.css       focus rings, touch targets, reduced motion, load errors, sound menu, onboarding
tests/serve.mjs       static server for out/pages with the production CSP (+ gzip)
tests/smoke.mjs       Playwright smoke test (CI: .github/workflows/pages.yml)
tests/analytics.mjs   analytics opt-in test against the production CSP (CI)
public/intro/drift.json  continental-drift film data (pipeline/80_drift/make_drift_hexes.py)
public/audio/         music, intro excerpts (intro-*.mp3) and the four intro hits (hits/)
dev-fixtures/         synthetic data in the real schema (only loaded with ?fixtures=1)
```

### Rendering

Static content is painted into 512 px tiles at power-of-two zoom levels (`BASE = 1/16` device
px per km × 2^L) and cached in an LRU of about 110 canvases. Tiles are drawn scaled between levels.
Missing tiles fall back to the same tile from an older style, then to coarser ancestors, then to
finer children, so the map never flashes. At most 6 tiles are rendered per frame, within a 14 ms
budget. Small hexes (R < 12 device px) are filled per pixel through `ImageData`, with colours cached
per style, so there are no seams. Larger hexes are vector paths. Detail turns on as you zoom in:
glyphs from about 3 to 5 px, texture and bevels from 7 to 10 px, the hex grid from 9 px, city
territory borders from 10 px, district medallions from 20 px (css), and yield pips from 44 px (css).
City banners, wonder icons, feature icons, yields and highlights are drawn per frame in screen space,
from cached sprites, with collision culling (big cities first).

All animation is driven by `requestAnimationFrame` timestamps (flyTo, panel fade, loading fade).
This means Playwright's `page.clock.install()` + `runFor(33.3)` drives it frame by frame. Under a
fake clock, call `civ.setSyncTiles(true)` (or use `?sync=1`) so that every visible tile is rendered
in the frame it is needed. That makes captured frames deterministic.

### UI (v2, after studying karpathy.ai/usaciv — see ../docs/notes/karpathy_reference.md)

- City banners: country-coloured size badge + name plate; population appears from zoom ~0.6, a yields row
  and the epithet ribbon from ~2.2. Labels are culled strictly by size (national capitals always win);
  at national zoom only size ≥ 15.
- Bottom dock: quick lenses (Map, Political, Population, Religion, Literacy, Wealth), "All lenses" grid
  picker (grouped, ramp swatch per lens), Layers, Yields. Legend card shows a histogram of hex values on the
  colour ramp, ≤/≥ end ticks, unit, hex counts and sources. Top-bar yield chips toggle their lens.
- Advisors: "Advisors" opens the council overview; each advisor page has a strip to switch advisors.
- City View: size hex, epithet pill + `epithet_why`, rank medallions (population, GDP, GDP/person, science),
  "At a glance" facts table. Hovering a banner shows epithet + reason + yields.
- Share button: copy link (URL keeps view, lens, worldview, open city/advisor) or download PNG.
- Rail and highways are on by default (motorways from R≈7 px, all roads from R≈13), clipped to the hex grid;
  farmland patchwork (MapSPAM crop value) and houses (built-up share) are drawn on hexes from R≈7 px.
- Non-default worldviews tint every hex that government's map assigns differently from de facto control.
- Build step escapes literal U+FFFD characters in bundled JS (vite.config.ts).

### Map detail (v3, extended grid)

- `src/map/derive.ts` computes, once, what each hex shows — every glyph is tied to data (see the rule table in
  `src/map/legend.ts`, shown as "What the hex art shows" in the Layers menu, and the hex tooltip line):
  fields (MapSPAM crop value + dominant crop), plantations (tea/coffee/rubber/spices/coconut/banana/dates/mango
  resources), pastures (cattle/goat resources, GLW4 livestock), mines/quarries/salt pans/oil (features.mines +
  resources), fishing boats (Fish), log piles (worked woods), factories (OSM industrial land, plants), power plants
  by fuel / ports / airports / dams (features), houses and urban blocks (built-up share × density), city centres
  (height by size) and district buildings (cities.json districts).
- `src/map/art.ts` draws them (tile-cached). Flat art (fields) is painted under every upright glyph.
- State/province borders (admin1 of each hex's census district) dashed from R≈2 px; district borders dotted from R≈13.
- `src/map/labels.ts`: country, state, sea/gulf, range/desert/plateau (features.natural + built-in list,
  replaceable by `meta.labels`) and river labels (lines.json names, set along the course), collision-culled
  against banners. Hidden in History (Eras) mode.
- Only the seven countries are mapped. Everything beyond the hex grid is dark Civ-style "unexplored" fog (a
  world-anchored cloud texture, `map.ts drawFog`); the sea exists only where water hexes exist and its outer rings fade
  out by alpha into the fog (`Painter.alphaOf`). Land borders where the grid ends are drawn as a frontier edge (country
  band + dark rim with a soft shadow on the fog), so they never read as coastlines. Labels, wonders and river names are
  only placed over mapped hexes.
- Empty values are never shown: rows/sections without data are omitted (`hasValue` in `format.ts`).
- Layer toggles: `civ.setLayer('improvements' | 'admin' | 'labels', on)`.

## Data contract assumptions (app/public/data)

Everything is optional-tolerant. Missing or invalid files fall back to empty defaults and log a
`console.warn`. A missing file still produces a browser 404 log, so **ship every file, even empty**
(including `about.md`).

| file | what the app reads |
|---|---|
| `meta.json` | `bounds`, `countries{code:{name,color}}`, `scope[]`, `disputes[{dispute_id,name,administered_by,claimed_by[],note,area_km2,n_hexes}]`, `terrain{key:{name,color}}` (incl. coast/ocean/lake), `features{key:{name}}`, `yields[{key,name,color,icon}]`, `worldviews[{key,name,column}]`, optional `totals{ISO3|"ALL":{pop,gdp_usd,food,…}}` (top bar; otherwise summed from hexes/districts), optional `hex.area_km2` |
| `hexes.json` | columnar. Required: `id q r x y water scope admin terrain feature relief`. Used: `river dispute district city owner food prod gold sci cul faith appeal pov_*` and every other numeric column (hex inspector + lenses). Elevation for hillshade and snow caps: first of `elev_mean_m`, `elev_m`, `elevation_m`, `elev`. Population in the tooltip: first of `pop_2020`, `pop`, `population`. Optional `lon`, `lat`. `city` = index of the city whose centre is in this hex; `owner` = city working this hex (city `id`s). |
| `columns.json` | Either flat `{col:{label,unit,format,desc,year,sources,group,table}}` or nested `{hex:{…},district:{…},city:{…}}`. `format` ∈ `int float1 float2 pct (value already %) share (0–1 → %) usd usd_bn compact year text enum` (+`enum:[…]`). `group` drives grouping in the inspector and the Explorer dropdown. |
| `lenses.json` | `[{key,name,group,icon,column,table:"hex"|"district",scale:"cat"|"seq"|"log"|"div",palette (d3 name e.g. "YlOrRd", "Viridis", "RdBu", or an array of colours),domain ([min,max] or [min,mid,max]; auto 2–98% quantile if missing),categories{value:{label,color}},desc,rule,sources[],unit?,format?}]`. A lens with `column:"admin"` follows the selected worldview. |
| `districts.json` | columnar, the shared district schema (`district_id name admin1 country pop_total …`). Hex `district` indexes rows. Every numeric column appears in the Explorer. |
| `cities.json` | contract fields plus optional `pop_source`, `pop_sources[]`, `gdp_usd_bn`, `hazards[{type,level,desc,value}]`. `districts[{type,name,reason}]`, `citizens[{label,share,nat_share,workers?}]` (shares 0–1), `wonders[{id,name,category}]`, `great_people` (list of `{name,category,born,died,desc}` or `{category:[…]}`), `companies[{name,sector,revenue_usd_bn|market_cap_usd_bn|employees}]`, `facts[]` (strings or objects). Other scalar fields appear under "Records" (labels from `columns.city`). |
| `features.json` | `{layers:{key:{name,icon,group,color?,default?,sources?,items:[{name,x,y,hex,props}]}}}`. `default:true` turns a layer on at start. |
| `lines.json` | `{key:[{name,props,coords:[[x,y],…]}]}`. Styles are picked by key: `rivers`/`canal` (width from `props.order`/`strahler`/`ORD_STRA`, 1–8), `rail`, `road`/`highway`, `cyclone`/`track`, `loc`/`border` (default on), `pipe`. `rivers` is on by default. Without it, hex `river` flags are joined. |
| `wonders.json` | list (or `{wonders:[…]}`) of `{id,name,category,icon,x,y,hex,country,rule,metric,desc,city?,sources[]}` |
| `advisors.json` | `{advisors:[{key,name,title,icon,intro,insights:[{text,ref:{type:'city'|'district'|'hex',id}}],rankings:[{title,table,column,format,unit?,rows:[{name,value,ref}]}]}]}`. City ref id = city `id`; district ref id = row index; hex ref id = `"q_r"`. |
| `sources.json` | `[{id,name,publisher,url,license,year,used_for,notes,domain}]`. `[id]` citations anywhere link to the Sources tab. |
| `about.md` | Markdown rendered in the "?" (Civilopedia) About tab |

## Automation API (`window.civ`)

All methods return promises that resolve when the triggered animation finishes. `zoom` is in CSS
px per km: about 0.27 shows the whole subcontinent on a 1440×900 screen, 1 a region, 3 a city with
its hexes, and 8 or more shows yield pips.

```js
await civ.ready;                               // data loaded, first frame drawn, loader faded out
civ.flyTo(xKm, yKm, zoom, ms)                  // van Wijk zoom-pan; ms omitted = auto, 0 = jump
civ.flyToCity('Kolkata' | id, zoom = 3, ms)
civ.flyToDistrict('IND-2011-572' | rowIndex | name, ms)
civ.home(ms)
civ.setLens('pop' | null)                      // keys from lenses.json
civ.setWorldview('defacto'|'ind'|'pak'|'chn'|'npl')
civ.openCity(id | name)                        // panel only (pair with flyToCity)
civ.openHex('q_r')
civ.openAdvisor('economic')                    // keys from advisors.json
civ.openExplorer('literacy_rate', 'x_gdp_pc_usd')
civ.openWonders(); civ.openCouncil(); civ.openHelp('about'|'sources'|'rules'|'borders'|'keys'); civ.closePanels()
civ.setUI(false)                               // hide all chrome (map only)
civ.setLayer('airports', true)                 // features.json / lines.json keys, or 'yields' | 'wonders' | 'grid'
civ.setYields(on); civ.selectCountry('NPL' | null)
civ.highlightDistrict(id | index | null)
civ.getView()  -> {x, y, zoom};  civ.idle()   // resolves when all visible tiles are rendered
civ.setSyncTiles(true)                         // deterministic frame capture
civ.info()  -> {lenses, advisors, layers, lines, worldviews, cities, districts}
// Civilopedia and History
civ.openPedia(topic?, item?); civ.closePedia()
civ.setEra(year | null)                        // History at the snapshot nearest year (negative = BCE); null leaves it
civ.playEras({from, to, dwell: 1600})          // animate through the snapshots; resolves at the end
civ.openPolity(id | key | name)                // polity card, jump to its largest extent
civ.eraYears() -> number[]
// wow features (tour.json, monsoon.json, facts.json — each optional)
civ.startTour(from = 0)                        // resolves when that stop has landed
civ.tourStep(i); civ.stopTour()                // stopTour restores the user's view
civ.tourState() -> {active, index, n, paused}
civ.setMonsoonMonth(1..12, 'rain' | 'onset')   // enters the monthly lens (key 'monsoon_months')
civ.playMonsoon({msPerMonth: 800, loops: 1, from, mode})   // resolves at the end
civ.showFact(i?); civ.hideFact()
civ.compare('Kolkata', 'Mumbai' | 'd:IND-2011-572'); civ.closeCompare()
// sound and intro films
civ.setSound(on)                               // this session only (not saved)
civ.soundState() -> {enabled, unlocked, mode, intro, music, effects, narration, volume, playing, track, speaking}
civ.intros() -> string[]                       // ids of every intro film
civ.startOnboarding(id?)                       // play an intro film (id forces one); resolves when finished, skipped or handed over
civ.resetOnboarding()                          // forget which intros were seen
civ.onboardingState() -> {active, seen, intro}
civ.driftFrame(t | null)                       // draw frame t (s) of the drift film on a full-screen canvas; null removes it
```

Any other `civ.*` call (the trailer) retires the first-visit cards (onboarding, welcome card, "Did you
know?") and turns sound off for the session, so captured frames stay clean and silent. Sound is also off
by default whenever `navigator.webdriver` is true (Playwright), until `civ.setSound(true)` or a click on 🔊.

## Sound

- **Music** (`public/audio/`, Kevin MacLeod, incompetech.com, CC BY 4.0; 96 kbps MP3): an exploration
  playlist (“Dhaka”, “Hidden Wonders”, “Jalandhar”; shuffled, 1.5 s crossfade between tracks), “Our Story
  Begins” while History mode is open and “Vadodora” (published title; the site's labels spell it “Vadodara”)
  during the guided tour. Context changes crossfade in
  ~1.5 s. Each file loads only when first needed (`preload="none"`); a file that fails to load is skipped.
- **Intro music** (the first-screen films; the `IntroMusic` keys in `src/ui/intro/types.ts`): `intro-dhaka`,
  `intro-jalandhar`, `intro-naraina`, `intro-vadodara` and `intro-discovery` (“Discovery Hit” into “Vadodora”), plus
  the per-film cuts `intro-wonders` (“Hidden Wonders”), `intro-summit`, `intro-monsoon`, `intro-megacities`,
  `intro-rewind-2` and `intro-seven` (“Jalandhar”), `intro-coasts` (“Dhaka”) and `intro-faiths` (“Vadodora”):
  40–59 s excerpts (suspense or a breakdown that a film's black cards sit in, then the groove) cut on bar lines so
  they loop seamlessly, levelled to −20 LUFS like the other tracks. A film locks to its track's clock: each scene
  starts at its planned track time (`cue`, `musicStart`), and `hush` ducks the music under a black card. `sound.playIntro(key)`
  crossfades to one (0.8 s) and holds it over the mode's music until `sound.stopIntro(sec)` crossfades back;
  `sound.unlockNow()` unlocks audio inside the intro's tap. `sound.hit(kind)` adds a cinematic accent on the
  effects bus, under the music (braam, boom, riser, whoosh; `tick` and `shimmer` play nothing; off with Effects).
  Built by `trailer/make_intro_audio.py` (see trailer/README.md).
- **Intro hits** (`public/audio/hits/`, four files, ~100 KB): real recorded one-shots cut from Kevin MacLeod
  recordings (CC BY 4.0, credited with the music) by `trailer/make_sfx.py`, which records each sample's source and
  timestamp in `trailer/sfx/sfx.json`. One file per kind (`HIT_FILES` in `src/ui/sound.ts`): `braam-5` (the hit
  from “Ambush”), `boom-4` (the final drum hit of “Naraina”, without its cymbal), `riser-3` (an unpitched snare and timpani
  roll from “Western Streets”) and `whoosh-1` (a cymbal swell from “Redletter”). The rule: only low, percussive hits
  that sit in key with the intro music, and only on the drift film's story beats; no chimes, gamelan, bells, gongs,
  cymbal crashes, orchestral hits with metallic partials or tick trains. They are fetched and decoded once, after
  the audio is unlocked; a hit whose file is still loading plays if it is ready within 0.35 s.
- **Autoplay rules**: nothing plays before the first click / key / tap. First-time visitors have sound on:
  the music then fades in over ~2 s at volume 0.35. Music pauses while the tab is hidden and resumes after.
- **The map's own sounds**: `sound.play('open' | 'arrive' | 'place')`, one soft recorded drum stroke each, cut from
  “Western Streets” (`open-1`, `arrive-1`, `place-1` in `public/audio/hits/`, 25 KB in all). `open`: a card or panel
  opens; `arrive`: the map lands on a place; `place`: a choice is set down. Nothing is synthesized. Silent when muted,
  before the first tap and during an intro film; buttons, menus and hovers make no sound.
- **Narration** (off by default; sound menu or 🗣 on the tour card): reads each tour stop with the Web
  Speech API (prefers an en-IN, then en-GB voice), ducks the music to 40 %, cancels on step change / exit,
  and holds the stop's auto-advance until it has been read. Hidden where speech synthesis is unsupported.
- **Controls**: 🔊/🔇 in the top bar (key `M`) mutes everything; ▾ opens the sound menu (Sound, Music,
  Effects, Narration, Volume, music credits). On phones the menu is under ☰. Preferences are stored in
  `localStorage['scc.sound.v1']` (wrapped in try/catch; without storage they last for the page load).
- Credits also appear in Civilopedia → About ("Music & intro", rendered from code; `about.md` is unchanged).

## Intro films

A first visit without a deep link (`view`, `city`, `advisor`, `explorer`, `panel`, `pedia`, `era`, `compare`, `tour`,
`lens`) and without `?ui=0` opens with an intro film (`src/ui/intro/`, played by `IntroDirector`). Returning
visitors land straight on the map (see "Returning visitors" below):

- **Gate.** The loading screen is the gate: one picture (`public/intro/dawn.webp`, built by `pipeline/86_dawn.py`;
  laid out in `gate.css` with the map's own opening framing, `App.homeView`), one line, and "Watch with sound",
  "Watch silently" and "Skip, find my city". Browsers allow sound only after a gesture, so the tap starts the music.
  On a first visit the buttons answer before the map is ready (`early.ts`): the prologue's file is fetched first, the
  app and its data load behind it, heavy steps wait while the prologue moves (`Data.pause`), and if the map is still
  not ready the prologue holds its last frame, the music held. Skip before then returns to the picture until the map
  opens. `public/ahead.js` asks early for the two big data files on every other kind of visit.
- **Drift prologue.** Every film opens on the continental-drift film (`src/ui/intro/drift.ts`, data
  `public/intro/drift.json`): India breaks from Africa, races north, hits Asia and the Himalaya rise, with a falling
  "million years ago" caption. The music hushes just before the collision and the one big hit lands on it. It ends
  exactly on the map's home view, so the real map takes over without a jump.
- **Films.** Eleven variants (`variants-a.ts`, `variants-b.ts`): `seven-nations`, `roof-of-the-world`, `rewind`,
  `monsoon`, `ancient-cities`, `firsts-and-wonders`, `megacities`, `gifts-to-the-world`, `faiths-and-festivals`, `wild`,
  `islands-and-coasts`. Each drives the real map through a few scenes (cities, lenses, the monsoon, history) with one
  caption each. `registry.ts` falls back to a `classic` demo only if no variant is registered.
- **Selection.** The first visit gets one of four films, drawn by weight (`FIRST_VISIT` in `director.ts`: `rewind`
  30, `wild` 25, `gifts-to-the-world` 25, `megacities` 20; `faiths-and-festivals` and `ancient-cities` never open a
  first visit). Films seen are kept in
  `localStorage['scc.intro.seen.v1']` (oldest first; falls back to sessionStorage, then the page load); a film
  counts as seen when it starts, so skipping at the gate uses none up. `?intro=<id>` or `civ.startOnboarding(id)`
  forces one on any visit; `?intro=any` forces the gate and a film not seen yet.
- **Returning visitors.** A browser that has seen (or skipped) an intro before (`scc.onboarded.v1`, or a non-empty
  seen list) gets no gate and no film: the title reveal, then the map with the **Today** card (`src/ui/today.ts`,
  in the `#welcome` slot). It shows one fact of the day from `facts.json` (the same for everyone on a local date,
  no repeats until the deck is used up), a "N years ago this year" timeline event from `eras.json` when one falls
  on a round anniversary (years only, so it never claims a date), and **Watch a film you haven't seen** (N of 11
  seen), which plays a random unseen film straight away, without the gate or the drift prologue (the click is the
  gesture sound needs; the sound setting applies). Once all have been seen the list starts over, never with the
  one just shown. The card is a labelled region first in the tab order, never takes focus, and goes away on the
  first touch, click, scroll or key on the map, when anything opens, on ✕ / Esc, or after 20 s on screen (paused
  while hovered, focused or touched). "Did you know?" waits until it has gone.
- **Hand-over.** Only Skip or Esc ends a film; a stray click, key, drag or scroll just brings Skip forward. Every
  ending returns to the whole land with the search box asking "Where are you from?", and nothing else comes up by
  itself until the visitor has opened a place. The window event `film:ended` carries `{ id, how: 'finished' | 'left' }`
  (`id` is empty when the visitor left before a film began).
- **Reduced motion.** Under `prefers-reduced-motion` a calm version runs: no gate, no 3D, no camera moves, a few
  captions.
- **Automation.** No gate in automated browsers (Playwright) unless `window.__sccCine` is set; any other `civ.*`
  call retires the intro.
- **Replay.** Key `I`, Civilopedia → About → "Replay the intro", or `civ.startOnboarding()`. The "seen at least
  one" flag is `localStorage['scc.onboarded.v1']`.

The films carry no analytics question. It is asked once, after the visitor has opened a place (`src/ui/ask.ts`), and the choice stays in Civilopedia → About (see below).

## Cities list and city spotlight

- The city counter in the top bar (🏙️) opens a list of all cities over 100,000 people (`openCities` in
  `src/ui/app.ts`): sort by size, age or name, filter by word prefix, follows the country selector; each row flies to
  its city. Deep link: `?panel=cities`.
- Selecting a city (a banner, search, the list, an advisor link) puts it in a spotlight: its territory is lit with a
  gold border, the rest of the map and the other banners dim over half a second (`state.spotlight`, drawn by
  `MapView.drawSpotlight`), and the camera fits the territory beside the panel (`App.spotlightCity`).

## Analytics

Set `VITE_GA4_MEASUREMENT_ID` to the public `G-…` measurement ID in the Cloudflare Pages production
build environment. The integration runs only on production builds served from `maps.mmahad.com`.
Disable Enhanced Measurement and Google Signals for the GA4 stream so the map controls its interaction reporting.

Visitors opt in with a yes to one question (`src/ui/ask.ts`: asked once, never before they have opened a place, never over a
film), or in **Civilopedia → About**, where they also change their choice. The tag
loads only with consent. The map sends a single `page_view` per opted-in page load with the canonical
map URL and, if available, the referring site's origin. Opting out stops future GA4 events.

`lens_change` records a visitor's selection of a different lens with its `lens_key`. Selecting History
also records `history_open`. `tour_start` records a visitor starting the guided tour, and `tour_complete`
records finishing it after visiting every stop in order. Check event counts in Realtime or Engagement →
Events. Register `lens_key` as an event-scoped custom dimension to report on individual lenses.
[GA4 Events report](https://support.google.com/analytics/answer/12926615) · [GA4 custom dimensions](https://support.google.com/analytics/answer/14240153)

## Production notes

- The production CSP permits same-origin resources plus the Cloudflare Web Analytics and Google Analytics
  endpoints (the Google tag loads only after opt-in). Data files are served `no-cache` (revalidated on every load).
  `marked` is a lazily imported same-origin chunk.
- Failure handling: `meta.json` / `hexes.json` missing or unparseable → the loader turns into a message
  with "Try again"; any other data file → the map loads and a dismissible notice names the files. Network
  errors and 5xx are retried once. A browser without canvas gets an explanation; with JavaScript off a
  `<noscript>` banner; if the module script never starts (very old browser), the loader shows a hint after 10 s.
- `prefers-reduced-motion`: no title reveal, flights jump, tweens and CSS animations are instant, the
  "Did you know?" card does not auto-cycle.
- Performance marks: `civ:data` (data parsed), `civ:first-frame` (all visible tiles drawn), `civ:ready`.
- Smoke test: `bash scripts/pages/build.sh && node app/tests/smoke.mjs` (or `pnpm smoke` in `app/`).

### URL parameters and keyboard

URL parameters: `?view=x,y,zoom` (kept in sync while panning), `lens=`, `worldview=`, `city=`,
`advisor=`, `explorer=xCol,yCol`, `panel=cities|wonders|help`, `era=<year>` (History at that snapshot; negative =
BCE), `pedia=<topic>` (open the Civilopedia), `ui=0`, `sync=1`, `fixtures=1`, `lens=monsoon_months&month=7[&onset=1]`,
`compare=a,b`, `tour=N` (start the tour at stop N), `intro=<id>` (play that intro film; ids under "Intro films").
Any of `view city advisor explorer panel pedia era compare tour lens` makes the visit a deep link, which skips the
intro film.

Keyboard: drag / wheel / pinch, `+ −`, arrows, `0` home, `L` lenses, `Y` yields, `/` search,
`E` Explorer, `W` Wonders, `1–9` advisors, `?` help, `U` hide UI, `T` tour (then ← → space Esc), `[ ]` / space
in History and Monsoon, `M` sound on / off, `I` replay the intro, `Esc` close.

## Dev fixtures

`python3 dev-fixtures/make_fixtures.py` regenerates synthetic data from the real `public/data`
grid. It produces terrain, relief and features over the real hexes, 970 Voronoi "districts", enriched
cities, wonders, 8 feature layers, rivers, rail, cyclone tracks, 20 lenses, 9 advisors and sources.
It loads only with `?fixtures=1`, shows a red **DEV FIXTURES** ribbon, and is never part of `dist/`.
Every fixture name or value is marked `(fx)` / "fixture".
