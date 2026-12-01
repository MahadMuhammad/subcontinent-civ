# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## 1.0.0 - 2026-12-01

First public release at https://map.mmahad.com.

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
