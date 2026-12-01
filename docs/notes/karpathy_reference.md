# Reference: karpathy.ai/usaciv (studied 2026-11-26)

> Design notes taken while studying the project that inspired this one. Kept as background for the front end's
> look and feel; none of its code, assets or text is reused.

Studied by fetching its HTML/CSS/JS/data (no build step: ~70 plain ES modules, ~560 KB JS, 12 JSON files ≈ 3.5 MB)
and driving it in Playwright at 1440×900. Inspiration only — none of its code, assets or text is reused.

## Features
- **Map**: 117×90 pointy hexes (50 km) over the lower 48, Albers equal-area. Each hex: elevation, water, relief,
  land-cover percentages, owner state/county. Hex art is *drawn* (Canvas2D sprites, LOD by zoom): stippled terrain
  colours at national zoom; at regional zoom every hex carries a little illustration — farmland patchwork,
  deciduous/conifer trees, mountains, desert scrub, isometric city blocks whose height grows with population;
  roads and railways drawn as smooth curves joining hex centres; ports/lighthouses/forts/wonders as small 3-D icons.
- **Cities**: 524 metro/micro areas. Banner = coloured pill (state-colour) with population (`20M`, growth chevron)
  + city name in small-caps serif + a round speciality icon. Zooming in adds a yields row under the banner
  (food · production · GDP · science · culture with icons) and a growth % and a tiny ribbon above
  ("FINANCE CAPITAL", "STEEL TOWN"). City territory shown with coloured hex borders.
- **Top bar**: brand + nation-wide yields (each clickable → "National report": big number, definition, industry bars,
  state/metro leaderboards with toggles), search (`/`), advisors, Share, ?, Almanac.
- **Lenses**: bottom-right dock with quick buttons (Terrain, Population, Income, Degrees) + "Lenses ▾" picker:
  a grid grouped by theme (People, Prosperity, Knowledge, Daily life, Faith, Hazards, Land), each button with an
  icon and a colour-ramp underline. Legend card: icon + title, 2-line description, **histogram of hex values coloured
  by the ramp**, tick labels with ≤/≥ at the ends, "▲ Higher is better", unit · source · vintage, "hover or drag the
  scale to show only that range" (band filter). Lenses are hex-level (county values spread over hexes).
- **Resources**: ~620 sites (power plants, mines, oil & gas) with thresholds per type; R toggles; layer toggles panel
  (roads, railroads, ports & airports, military, wonders, trade routes).
- **City panel** (right dock): CITY kicker, big serif name, full metro name, state chips, population + growth,
  gold "OPEN CITY VIEW" CTA, yields tiles, "Amenities & housing" rows each with ▲▼ vs US value, "Districts · where
  people work" bars with location-quotient badges (×1.3).
- **City View** (full mode): map zooms to the metro's hexes, other cities dim; district plaques placed on hexes with
  labels ("Primary metals ×3.9"); right dock with hex-badge population, epithet pill, rank medallions (#28 population,
  #30 GDP …), tabs Citizens / Districts / Economy / Workforce. Citizens use **pictogram rows** (each figure ≈ N people,
  coloured by occupation / age / commute / education / origin) with a US comparison bar beneath; population sparkline;
  metric bars with a US tick mark. Footnotes give table ids and rounding method.
- **Advisors**: left dock "Your council" — portrait medallions with role kicker ("TREASURER", "KEEPER OF THE CENSUS"),
  name, one-line remit; each opens a dashboard that is linked to the map (hover an industry → map lights the states).
- **Almanac** (modal): About, Yields, States, Terrain, Lenses, Resources, Sources. Every definition names the table
  (ACS B19013, BEA CAGDP2 …); Resources table lists type / what counts / threshold / site count / source.
- **Help** (modal): three columns Move / Explore / Panels with key-caps.
- **Share**: copy link (URL hash holds lens, city, state, camera) or download a 1600×900 PNG. Minimap bottom-left.
- **Tooltip**: tiny — "Cropland · 447 m / McPherson County, Kansas / Click to open Kansas".
- **Mobile**: compact top bar (search + 2 stats), lens dock as icon row at the bottom, minimap hidden behind a button.

## Visual style
- Palette: navy panels `rgba(16,25,35,.98)`, ink `#efe4c6`, dim ink `#b9ab88`, gold `#c9a45c` / bright `#ecd08e`,
  thin gold hairlines `rgba(201,164,92,.55)`. Ocean: layered blues with hex-shaped shelf, darker deep water, soft
  vignette. Fog/off-map: desaturated dark slate hexes.
- Type: Palatino-style serif for headings (letter-spaced small caps), system sans for numbers/body. Numbers bold.
- Yield colours: food green, production orange, gold yellow, science blue, culture purple; custom monochrome SVG icons.
- Panels: square-ish corners (4–6 px), 1 px gold border, section kickers in spaced caps with a rule line.
- Everything has a number *and* the comparison (▲ US 4.9%).

## How it phrases Civ translations
Plain declaratives tying each game term to one measurable table: "Gold is GDP: output per year, counted where the work
is done"; "Food = workers in agriculture … counted where they live (ACS C24030)"; Wellbeing "standing in for the
strategy-game Amenities". Caveats are first-class ("A declaration is an administrative act … not a measure of damage";
"'Largest' can mean a plurality of a small share"). Curated items are labelled as such ("Hand-picked by this
project, not ranked by any data").

## Sources panel
Each source: title, publisher, homepage, license, description, *used for* list, vintage, files. Lens/legend lines
end with "unit · publisher · vintage"; the Almanac's lens and resource tables repeat the source per row.

## Gap list — what they have / do better that we lack (prioritised)
1. **First impression**: map framed under the top bar, few strong labels at national zoom (only big metros), rich drawn
   hex art at regional zoom (farmland, city blocks, roads/rail on by default). Ours: map clipped under the bar, small
   towns win label space, top bar overflows, empty-looking mid zoom.
2. **City banners with numbers**: population on the banner, yields row + epithet ribbon at closer zoom.
3. **Lens UX**: quick-lens dock + grouped picker with ramp swatches; legend with histogram, ≤/≥ ticks, "higher is
   better", source line, range filter. Ours: list menu, plain ramp, raw tick formatting.
4. **Comparisons everywhere**: every city metric vs national (▲▼), rank medallions (#3 of 620).
5. **Advisor council** entry point with role names and one-liners instead of 10 unlabeled emoji buttons.
6. **National report** from top-bar yields (definition + leaderboards).
7. **Almanac/Help as modals** with clear nav; keyboard help in columns.
8. **Share**: copy link / download PNG; URL state for lens/city.
9. **Minimap** in terrain colours; drawn roads/rail; clipping of lines to the map.
10. **Mobile** layout with bottom dock.
