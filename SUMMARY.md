# Subcontinent Civ — summary

**Live app:** https://claude.ai/artifact/U3S4bCvimvZSSE4xpqbZfn (private artifact; share from its Share menu)
**Your site:** `bash scripts/package_site.sh map.mmahad.com` → `out/subcontinent-civ-site.zip` (see docs/HOW_IT_WAS_BUILT.md §12)
**Trailer:** trailer/out/subcontinent_civ_trailer.mp4 (89 s, 1080p30; music Kevin MacLeod, CC BY 4.0)
**Full guide:** docs/HOW_IT_WAS_BUILT.md

## What it is
A Civilization VI–style hex map of Bangladesh, Bhutan, India, the Maldives, Nepal, Pakistan and Sri Lanka built from 113 real public data sources:
* 13,027 land hexes (20 km, equal-area), 1,003 census districts, 577 cities (Civ districts, epithets, workforce, chronicles, great people), 155 wonders, 42 lenses, 21 point layers, 10 advisors, an Explorer.
* History mode: 33 era snapshots (2200 BCE → 2024), 233 polities with rulers and world impact, 167 timeline events.
* Civilopedia: 15 topics, 9,734 entries (empires, world impact, cities through time, mountains & rivers, wildlife, languages & scripts, architecture, cuisine, arts & festivals, crafts, Geographical Indications, Great People, wonders).
* Guided tour (17 stops), monsoon animation (monthly rainfall + onset), 200 "Did you know?" facts, city/district comparison, worldview switch for disputed borders (neutral by default), search including colonial names.

## How it was built
Claude Code: one lead agent plus fleets of parallel Opus agents for data domains (terrain, population/economy, two census agents, infrastructure, culture, cities & hazards, history, city chronicles, nature, society), front end (build, polish, map detail, Civilopedia/Eras, wow features), QA (independent data QA, fresh-eyes review, two bug-bash agents) and the trailer. See docs/HOW_IT_WAS_BUILT.md for every source, script and rule.

| | |
|---|---|
| **Lines of code** | 35,741 (Python pipeline 24,787 + 189 SPARQL queries; TypeScript/CSS front end 9,941; trailer 950; shell 63) |
| **Documentation & notes** | 4,278 lines |
| **Data sources** | 135 registry entries (117 excluding individual cyclone references) |
| **Hexes** | 17,413 total (13,027 in the 7 countries) |
| **Census districts** | 1,003 with 284 columns |
| **Cities / wonders / lenses** | 577 / 155 / 42 |
| **Git commits** | 9 |

## Known limits
* Census years differ (India 2011 … Sri Lanka 2024); crops are MapSPAM 2010; livestock 2015.
* Bhutan districts have population only; city workforce data for India and Bangladesh only.
* Founding dates: ancient dates are approximate and labelled; legendary dates are excluded from rankings.
* OSM/Overture point coverage is India-heavy; GBIF wildlife records reflect observer effort.
* Neighbouring countries are not drawn; China-administered disputed areas carry terrain only.
* Non-commercial licences (WorldClim, WDPA, Meta RWI, DFO) — fine for a free public site.
