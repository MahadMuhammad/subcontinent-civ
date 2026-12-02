# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## Unreleased

### Added
- **Eleven intro films** played on the live map (`app/src/ui/intro/`): seven nations, the roof of the
  world, rewind to Bhimbetka, the monsoon, the oldest living cities, firsts and wonders, megacities, gifts to the
  world, faiths and festivals, the wild, islands and coasts. A first visit gets a "Tap to enter" gate (it unlocks
  sound) and a random film; `?intro=<id>` forces one (`?intro=any`: an unseen one); the first click, drag, scroll,
  touch or key hands the map over; Skip or Esc ends it; a calm version plays under reduced motion; `I` replays.
- **Returning visitors skip the intro**: no gate and no film, straight to the map with a small, dismissible
  **Today** card (`app/src/ui/today.ts`): a fact of the day from `facts.json`, a round-number anniversary from the
  `eras.json` timeline when there is one this year, and an opt-in "Watch a film you haven't seen" that plays an
  unseen film without the gate or the prologue, cycling through all eleven. It never takes focus, is first in the
  tab order, and goes away on the first touch of the map, on ✕ / Esc or after 20 s.
- **Draggable bottom sheet on phones**: a grip drags the panel between peek, half and full height or down to close
  (a tap toggles); a pull-down at the top of the content does the same, every other touch scrolls the content.
- **Continental-drift prologue** before the first film, drawn in the map's own hex style: India leaves Africa, races
  north, hits Asia and the Himalaya rise, then the film resolves into the real map. Data in
  `app/public/intro/drift.json`, built by `pipeline/80_drift/make_drift_hexes.py` (Natural Earth outlines, NASA Blue
  Marble terrain colours); new `drift` stage in `pipeline/run_all.sh`.
- **Intro music and real recorded hits**: looping excerpts of Kevin MacLeod tracks (`trailer/make_intro_audio.py`)
  and four one-shots cut from his recordings ("Ambush", "Naraina", "Western Streets", "Redletter";
  `trailer/make_sfx.py`) on the drift's story beats. They replace the synthesised accents.
- **Cities list**: the city counter opens a sortable, filterable directory of all 577 cities over 100,000 people
  (`?panel=cities`).
- **City spotlight**: selecting a city lights its territory with a gold border, dims the rest of the map and fits
  the camera to the territory beside the panel.
- History labels the present-day snapshot "Today".
- Opt-in Google Analytics (GA4), off by default, with the choice on the first intro card and in Civilopedia → About;
  CI tests the opt-in against the production Content-Security-Policy (`app/tests/analytics.mjs`).
- `window.civ`: `startOnboarding(id?)`, `intros()`, `driftFrame(t)`.
- Trailer: challenge (quiz) and hook cuts (`TRAILER_CUT=challenge|hook`); the hook cut opens on the app's
  continental-drift film and credits the NASA imagery.
- `SECURITY.md`; `pipeline/80_drift/NOTES.md`.

### Changed
- The site moved from map.mmahad.com to **maps.mmahad.com**.
- Great People exclude people described by crimes, violence or accusations, victims, living minors and vandalised
  Wikidata items (19,945 people, was 20,022).
- Trailer accents are real one-shots from `trailer/sfx/` instead of synthesis (`TRAILER_SYNTH_FX=1` restores the
  synthesised fallback).
- Data files are revalidated on every load (`Cache-Control: no-cache`), so a new bundle never runs against the
  previous release's JSON.

### Fixed
- Music starts on the first tap on phones; touch taps on Android open the right city, and the touch that hands an
  intro over no longer also opens a city.
- The Civilopedia markdown renderer is locked down (raw HTML shown as text, http(s) links only, no images).
- Race conditions in History, the tour and Compare; on-demand data is retried after transient failures; stalled
  loads time out into the retry screen.
- The map tile cache holds every visible tile on large HiDPI screens.
- With the History or Monsoon bar open, the home view (`0`, ⌂) frames the map above the bar instead of behind it;
  opening or closing a bar at the home view re-frames it.
- History timeline markers are readable and tappable: 24 px markers with a mouse, 44 px targets on touch screens
  (now also on portrait phones); events too close together share one marker with a count that opens a list.

### Documentation
- Credits match what ships (site and trailer sound effects, NASA Blue Marble, Natural Earth); corrected CSP, cache
  and privacy statements; setup prerequisites; how to rebuild the drift data and the intro audio.

## 1.0.0 - 2026-12-01

First public release (then at map.mmahad.com; the site is now at https://maps.mmahad.com).

### Map and data
- Civilization VI-style hex map of Bangladesh, Bhutan, India, the Maldives, Nepal, Pakistan and Sri Lanka on a
  20 km Albers equal-area grid: 13,027 land hexes, 1,003 census districts, 577 cities, 155 wonders, 10 advisors.
- Civ translation rules (`pipeline/rules.py`): yields from GDP, crop value, industry, research output, heritage
  and places of worship; city districts and epithets from real specialisations and census workforce; Great People
  from Wikidata birthplaces.
- History mode: 33 era snapshots from 2200 BCE to 2024, 233 polities with rulers, 167 timeline events.
- Civilopedia: 15 topics and 9,734 entries.
- Disputed borders shown as administered de facto, hatched, with India, Pakistan, China and Nepal worldviews.
- Neighbouring countries are no longer drawn; everything beyond the seven countries is unexplored fog.

### Front end
- Lenses with histogram legends, Explorer, City View, advisor council, Wonders panel, search, minimap, share
  links and PNG export.
- Guided tour (17 stops) with optional Web Speech narration, monsoon animation (monthly rainfall and onset),
  "Did you know?" cards, and comparison of two cities or districts.
- Background music by Kevin MacLeod (CC BY 4.0) with a mute toggle (`M`), quiet UI sound effects, and a
  first-visit introduction.
- `window.civ` automation API, used for deterministic trailer capture.

### Release and hosting
- Public build `scripts/pages/build.sh`: hash-pinned app data; omits precise military sites and Protected Planet
  (WDPA) records and recomputes the dependent appeal values; the committed data is left unchanged.
- Cloudflare Pages deployment from `main`; GitHub Actions runs the public build on every pull request.
- Security headers and cache rules in `app/public/_headers`; `robots.txt`, `sitemap.xml`, web app manifest,
  icons, canonical URL and social preview metadata.
- pnpm (version pinned in `app/package.json`) with a frozen lockfile.

### Documentation
- README rewritten as a project front page; SUMMARY with full-build and public-site figures; full guide
  regenerated from `docs/how_template.md`.
- Historical review logs moved to `docs/reviews/`, data notes to `docs/notes/`, with an index in `docs/README.md`.
- Added `CONTRIBUTING.md`, `CHANGELOG.md` and `.editorconfig`; extended `.gitignore`.
