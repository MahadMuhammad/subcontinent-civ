# Data licences

The data files in this repository (`app/public/data/`, `app/public/intro/`, `data/`) are built from third-party sources. Each source
keeps its own licence. The complete list, with the licence, publisher, year and link for every source, is in
`app/public/data/sources.json`. The map shows it under **Civilopedia → Sources**, and
[`docs/HOW_IT_WAS_BUILT.md`](docs/HOW_IT_WAS_BUILT.md) lists it in tables.

This notice covers the data, imagery, music and sound effects only. The source code is under the MIT License
([LICENSE](LICENSE)), which does not extend to anything listed here.

## Share-alike and attribution terms that apply to the published data

| Sources | Licence | What it means for reuse |
|---|---|---|
| OpenStreetMap, Overture Maps (base and transportation themes), HOT exports: rail, roads, power, ports, places of worship, universities, stadiums | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) | © OpenStreetMap contributors. The layers derived from OpenStreetMap in `features.json` and `hexes.json` are made available under the ODbL. Credit "© OpenStreetMap contributors" and link to <https://www.openstreetmap.org/copyright>. |
| Wikipedia (city chronicles, curated city facts, lists) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Attribute "Wikipedia contributors" and keep the share-alike licence on derived text (`cityinfo.json`). |
| Wikidata, OpenAlex, ROR, VIIRS-like night lights | CC0 1.0 | No conditions. |
| Wikidata: names of the mapped cities and of published birthplaces in the region's scripts, with old and common spellings, used only by the search box (`app/src/search/names.json`, built by `pipeline/85_search/build_names.py`) | CC0 1.0 | No conditions. |
| GHSL, World Bank, WRI power plants, Cliopatria, GBIF richness and others | CC BY 4.0 | Attribution, as listed in `sources.json`. |
| HDX common operational datasets | CC BY-IGO | Attribution. |
| Natural Earth, USGS, NOAA, NGA, OurAirports | Public domain | No conditions. Natural Earth also supplies the land outlines of the continental-drift intro (`app/public/intro/drift.json`). |
| NASA Blue Marble (NASA Earth Observatory / Visible Earth) | Public domain | No conditions; NASA asks for credit: "Blue Marble imagery: NASA Earth Observatory". Used for the terrain colours of the continental-drift intro (`app/public/intro/drift.json`, built by `pipeline/80_drift/make_drift_hexes.py`) and the trailer. |
| National censuses (India, Pakistan, Bangladesh, Nepal, Sri Lanka, Bhutan, Maldives) | Government open data and public statistics | Cite the statistics office. |
| Historical basemaps (pre-modern borders) | GPL-3.0 | Derived boundary data carries GPL-3.0. |
| Dartmouth Flood Observatory, Meta Relative Wealth Index, WorldClim, GDL | Non-commercial with attribution | **Not for commercial reuse.** |
| Copernicus DEM GLO-90 | Copernicus DEM licence | "© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved". Also the terrain of the light and snow pictures (`app/public/light/`). |

## Not published on the site

**WDPA protected areas** are used only to compute values that are not shown on the site. The public build
(`scripts/pages/`) removes WDPA-derived rows and values before deployment. The WDPA terms do not allow
redistribution, so do not republish the `protected` layer from this repository.

## Music

The site's music is by Kevin MacLeod ([incompetech.com](https://incompetech.com/)), licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): "Dhaka", "Hidden Wonders", "Jalandhar", "Our Story Begins",
"Vadodora", "Naraina" and "Discovery Hit". The intro films use excerpts of "Dhaka", "Hidden Wonders", "Jalandhar", "Naraina" and
"Vadodora", and "Discovery Hit" followed by "Vadodora" (`app/public/audio/intro-*.mp3`); the excerpts are cut and
level-matched, not otherwise changed.

The intro films' sound effects (`app/public/audio/hits/`: `braam-5`, `boom-4`, `riser-3`, `whoosh-1`) are short
one-shots cut from Kevin MacLeod recordings, under the same licence: "Ambush", "Naraina", "Western Streets" and
"Redletter". The map's own three drum strokes (`open-1`, `arrive-1`, `place-1` in the same folder) are cut from
"Western Streets".

The trailer's sample library (`trailer/sfx/`, listed with the source and timestamp of every sample in
`trailer/sfx/sfx.json`) is cut from Kevin MacLeod recordings under the same licence. The trailer cuts use samples from
"Ambush", "Naraina", "Western Streets" and "Sneak 'n Get Caught" (hook cut); "Ambush", "Mountain Emperor" (its
opening taiko stroke only), "Naraina" and "Sneak 'n Get Caught" (rewind cut, whose score is "Jalandhar", "Dhaka" and
"Naraina"); "Mountain Emperor", "Western Streets",
"Sneak 'n Get Caught" and "Dhaka" (suspense cut); and "Mountain Emperor", "Naraina", "Gustav Sting", "Western
Streets", "Redletter", "Sneak 'n Get Caught", "Discovery Hit" and "Dhaka" (challenge cut). The main cut uses none.
The library also holds six samples no current cut uses (`braam-1` to `braam-3`, `shimmer-1` to `shimmer-3`), from
"Danse Macabre - Big Hit 1", "Danse Macabre - Big Hit 2", "Discovery Hit", "Western Streets", "Hidden Wonders" and
"Mountain Emperor". All samples are trimmed, faded, filtered (high- or
low-pass), some reversed, and level-matched; `trailer/make_sfx.py` builds them.

## Imagery

The continental-drift intro and the trailer use NASA Blue Marble imagery (public domain). Credit: "Blue Marble
imagery: NASA Earth Observatory". Land outlines come from Natural Earth (public domain). Provenance is recorded in
[`pipeline/80_drift/NOTES.md`](pipeline/80_drift/NOTES.md).

The light pictures in `app/public/light/` (`day.webp`, `snow.webp`, `night.webp`) are computed by `pipeline/85_light/`
from Copernicus DEM GLO-90 (heights), ESA WorldCover 2021 (share of lasting snow, CC BY 4.0), NASA Blue Marble (ground
colour, public domain) and NPP-VIIRS-like night lights 2024 (CC0). Provenance and method are in
[`pipeline/85_light/NOTES.md`](pipeline/85_light/NOTES.md).
