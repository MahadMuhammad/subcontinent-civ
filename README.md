# Subcontinent Civ

**Seven nations. Two billion people. One map.**

A *Civilization VI*-style hex map of **Bangladesh, Bhutan, India, the Maldives, Nepal, Pakistan and Sri Lanka**,
built entirely from real public data. **Live: [map.mmahad.com](https://map.mmahad.com)**

- **The map:** 13,000+ equal-area hexes (20 km), 1,003 census districts, 577 cities, 155 wonders, 42 lenses, an
  Explorer, ten advisors, and a worldview switch that shows disputed borders neutrally.
- **Civ language from real data:**
  - **Yields:** Gold is GDP, Food is crop value, Science is research output.
  - **Cities:** Civ districts come from each city's real specialisations, and epithets come from its census
    workforce. For example, Bengaluru is "Silicon City", and Firozabad is "Glass City" with 20× the national
    share of glassworkers.
  - **Great People:** notable people from Wikidata, placed by birthplace.
- **History mode:** who ruled every hex across 4,000 years (Seshat Cliopatria).
- **Civilopedia:** empires and rulers, world impact, city chronicles, mountains, wildlife, languages, architecture,
  cuisine, festivals and famous products.
- **Monsoon animation, guided tour, "Did you know?" cards and city comparisons.**
- **110+ data sources:** seven national censuses, WorldPop, World Bank, ESA, Copernicus, OpenStreetMap/Overture,
  Wikidata, OpenAlex, USGS, NOAA, GBIF and more. Every number is cited in the in-app "?" panel.

Inspired by Andrej Karpathy's [USA Civ](https://karpathy.ai/usaciv/). Built with Claude Code: a lead agent plus
fleets of parallel agents for data, front end, QA and the trailer.

## Docs
- [`docs/HOW_IT_WAS_BUILT.md`](docs/HOW_IT_WAS_BUILT.md): the full story. Every source and licence, every script,
  the Civ translation rules, verification, and how to deploy.
- [`SUMMARY.md`](SUMMARY.md): numbers at a glance.
- [`CONTRACT.md`](CONTRACT.md): the data interfaces between pipeline domains.
- [`app/README.md`](app/README.md): the front end and its `window.civ` automation API.

## Quick start
```bash
# front end only (app/public/data is committed)
cd app && npm install && npm run dev          # http://localhost:5173

# rebuild everything from public data (hours, mostly downloads)
bash pipeline/run_all.sh

# package the static site for your domain
bash scripts/package_site.sh map.mmahad.com   # -> out/subcontinent-civ-site.zip

# trailer (Playwright frame capture + ffmpeg)
bash trailer/make_trailer.sh
```

**Deploy:** Cloudflare Pages with build command `cd app && npm ci && npm run build` and output directory
`app/dist`, or upload the zip. See section 12 of the guide.

## Credits & licences
- **Data:** © OpenStreetMap contributors (ODbL), Wikipedia (CC BY-SA 4.0), Wikidata (CC0), and the publishers
  listed in the app's Sources tab. Some layers are licensed for non-commercial use only (WorldClim, WDPA,
  Meta RWI, DFO).
- **Music in the trailer:** Kevin MacLeod (incompetech.com), CC BY 4.0.
- **Borders:** shown as administered de facto; disputed areas are hatched, with each country's claims available
  in the Worldview menu. The project takes no side.
