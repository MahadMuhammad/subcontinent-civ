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

## Cloudflare Pages deployment

GitHub Actions builds the public map on pull requests to `main` and uploads it on pushes to `main`.
You can retry a deployment from **Actions → Cloudflare Pages → Run workflow** on `main`.

1. In the Cloudflare account for `mmahad.com`, create or select the Pages Direct Upload project
   `subcontinent-civ` with production branch `main`. Add `map.mmahad.com` under **Custom domains**.
2. In GitHub, open **Settings → Secrets and variables → Actions**. Add `CLOUDFLARE_ACCOUNT_ID` and
   `CLOUDFLARE_API_TOKEN` as repository secrets. Give the token **Account → Cloudflare Pages → Edit**
   for the account that owns the project. [Cloudflare’s CI setup guide](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/)

To reproduce the deployed files locally, run `npm ci --prefix app` and then `bash scripts/pages/build.sh`.
The script stages a copy of the app, applies the public release’s data selections, and builds `out/pages/`.
This release omits precise military sites and Protected Planet records. The coverage selections use row
indexes from a specific data snapshot. If the input data changes, the build identifies the changed file
so the selections can be updated before upload.

## Credits & licences
- **Data:** © OpenStreetMap contributors (ODbL), Wikipedia (CC BY-SA 4.0), Wikidata (CC0), and the publishers
  listed in the app's Sources tab. Some layers are licensed for non-commercial use only (WorldClim, WDPA,
  Meta RWI, DFO).
- **Music in the trailer:** Kevin MacLeod (incompetech.com), CC BY 4.0.
- **Borders:** shown as administered de facto; disputed areas are hatched, with each country's claims available
  in the Worldview menu. The project takes no side.
