# Subcontinent Civ: summary

* **Live site:** https://maps.mmahad.com (Cloudflare Pages, deployed from `main`)
* **Full guide:** [docs/HOW_IT_WAS_BUILT.md](docs/HOW_IT_WAS_BUILT.md)
* **Trailer:** built locally with `bash trailer/make_trailer.sh` → `trailer/out/subcontinent_civ_trailer.mp4`
  (main cut about 70 s, 1080p30; three more cuts of 67–76 s with `TRAILER_CUT=suspense|challenge|hook`, see
  [trailer/README.md](trailer/README.md); music by Kevin MacLeod, CC BY 4.0). Video files are not committed.

## What it is

A *Civilization VI*-style hex map of Bangladesh, Bhutan, India, the Maldives, Nepal, Pakistan and Sri Lanka, built
from real public data and translated into Civ vocabulary by documented rules.

* **Map:** 13,027 land hexes (20 km, equal-area), 1,003 census districts, 577 cities (Civ districts, epithets,
  workforce, chronicles, Great People), 155 wonders, lenses, point layers, 10 advisors and an Explorer. Beyond the
  seven countries the map is unexplored fog.
* **History (Eras):** 33 snapshots (2200 BCE → 2024), 233 polities with rulers and world impact, 167 timeline
  events.
* **Civilopedia:** 15 topics and 9,734 entries (empires, world impact, cities through time, mountains and rivers,
  wildlife, languages and scripts, architecture, cuisine, arts and festivals, crafts, sports, Great People,
  famous products, wonders).
* **Intro films:** ten short films played on the live map, one per visit, after a "Tap to enter" gate. Each opens
  on a continental-drift prologue drawn in the map's hex style (India leaves Africa and crashes into Asia), with
  intro music and real recorded hits; `?intro=<id>` picks one.
* **Guided features:** a 17-stop guided tour with optional narration, a monsoon animation (monthly rainfall and
  onset), "Did you know?" facts, a sortable list of all cities, a city spotlight, city and district comparison, and
  background music with a mute toggle.
* **Borders:** a worldview switch for disputed borders, neutral (de facto) by default.

## Numbers at a glance

The full build is what `pipeline/90_build_app.py` writes to `app/public/data`. The public site is what
`scripts/pages/build.sh` publishes from it (it omits precise military sites and Protected Planet records).

| | Full build | Public site |
|---|---|---|
| Hexes drawn (land in the 7 countries) | 17,413 (13,027) | same |
| Census districts (columns) | 1,003 (284) | same |
| Cities / wonders / advisors | 577 / 155 / 10 | same |
| Lenses | 42 | 41 |
| Point layers | 21 | 20 |
| "Did you know?" facts | 200 | 199 |
| Data sources (excluding individual cyclone references) | 117 | 115 |
| Tour stops / Eras snapshots / Civilopedia topics | 17 / 33 / 15 | same |
| Intro films | 10 | same |

Code and documentation line counts are generated in [docs/HOW_IT_WAS_BUILT.md](docs/HOW_IT_WAS_BUILT.md).

## Known limits

* Census years differ (India 2011 … Sri Lanka 2024); crops are MapSPAM 2010; livestock GLW4 2015.
* Bhutan districts have population only. City workforce (citizens) comes from India and Bangladesh census
  industry tables; Pakistan cities show employment status only.
* Founding dates: ancient dates are approximate and labelled with a confidence level; legendary dates are excluded
  from rankings.
* OSM/Overture point coverage is India-heavy; GBIF wildlife records reflect observer effort.
* Neighbouring countries are not drawn; China-administered disputed areas carry terrain only.
* Some layers are licensed for non-commercial use only (WorldClim, Meta RWI, Dartmouth Flood Observatory, part of
  GBIF). The site is free and non-commercial.
* The continental-drift prologue simplifies plate motion (rigid blocks; no Greater India or crustal shortening) and
  is illustrative, not a geological reconstruction.
