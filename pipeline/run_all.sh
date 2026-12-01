#!/usr/bin/env bash
# Rebuild Subcontinent Civ end-to-end from empty data/raw (downloads are cached).
# Domains are independent after 00_grid and can run in parallel; 90_build_app integrates.
set -euo pipefail
cd "$(dirname "$0")/.."
py() { echo "== $1"; python3 "pipeline/$1"; }

py 00_grid.py

# Terrain & climate (Copernicus DEM, ESA WorldCover, WorldClim, HydroRIVERS)
bash pipeline/10_terrain/run_all.sh

# Population, GDP, night lights, wealth, crops, livestock, HDI
for s in 01_population 02_gdp 03_nightlights 04_rwi 05_crops 06_livestock 07_gdl 09_merge; do py 20_people/$s.py; done

# Census districts
for s in 01_core 02_extras 03_docs; do py 30_districts_india/$s.py; done
for s in 01_download_hdx 02_download_pak 03_download_lka 04_download_mdv 05_download_wikipedia \
         10_pakistan 11_bangladesh 12_srilanka 13_maldives 14_bhutan 15_nepal 20_assemble \
         30_extras_dhs 31_extras_lka_report 40_metadata; do py 31_districts_rest/$s.py; done

# Infrastructure (Overture/OSM, OurAirports, WPI, WRI GPPD, USGS, WDPA)
for s in 01_overture_places 02_overture_segments 03_overture_base 10_airports 11_ports 12_power 13_mines \
         14_lines 15_landuse 16_places 17_protected 30_hex 31_columns; do py 40_infra/$s.py; done

# Culture, wonders, great people, companies (Wikidata, OpenAlex, Wikipedia)
for s in 01_whs 02_religious 03_universities 04_natural 05_great_people 06_heritage_parks 07_companies 08_misc 99_hex_and_wonders; do
  (cd pipeline/50_culture && echo "== 50_culture/$s" && python3 $s.py)
done

# Cities & hazards (GHSL UCDB, censuses, Wikidata; USGS, NOAA NCEI, IBTrACS, DFO)
for s in 61_cities_fetch 62_cities_build 63_cities_docs 64_hazards 65_notable; do
  [ -f pipeline/60_cities_hazards/$s.py ] && py 60_cities_hazards/$s.py
done

# Integration: Civ translation rules -> app/public/data
py 90_build_app.py

# Front end
(cd app && pnpm install --frozen-lockfile && pnpm build)
python3 scripts/make_artifact_page.py app/dist
