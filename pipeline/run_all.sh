#!/usr/bin/env bash
# Rebuild Subcontinent Civ's data end-to-end. Downloads are cached (data/raw/, data/interim/**/raw|cache/), so a
# rerun only recomputes. First run from an empty cache: hours (mostly downloads; Wikidata/Wikipedia rate limits).
#
#   bash pipeline/run_all.sh                  # every stage, in dependency order
#   bash pipeline/run_all.sh culture cities   # only these stages (see STAGES below)
#
# Stages and their inputs (all need `grid` first):
#   grid       pipeline/00_grid.py                       -> data/interim/grid
#   terrain    10_terrain (Copernicus DEM, WorldCover, WorldClim, HydroRIVERS)
#   people     20_people  (WorldPop, GDP, night lights, RWI, crops, livestock, GDL)
#   districts  30_districts_india + 31_districts_rest (censuses, HDX, DHS)
#   infra      40_infra   (Overture/OSM, OurAirports, WPI, WRI GPPD, USGS, WDPA)
#   culture    50_culture (Wikidata, OpenAlex, Wikipedia)              needs infra
#   cities     60_cities_hazards (GHSL UCDB, censuses, Wikidata; USGS, NCEI, IBTrACS, DFO)
#   history    70_history (Seshat Cliopatria, historical-basemaps)   needs culture, districts
#   cityinfo   71_cityinfo (Wikipedia/Wikidata city encyclopedia)    needs cities, history
#   nature     72_nature  (peaks, rivers, wildlife, GBIF)            needs infra
#   society    73_society (languages, architecture, GI, culture)     needs cities, districts
#   app        pipeline/90_build_app.py -> app/public/data           needs everything above
#   drift      80_drift (Natural Earth, NASA Blue Marble) -> app/public/intro/drift.json   needs grid, app
#              (the Blue Marble textures are fetched from the npm package three-globe@2.31.1 if missing; see
#              pipeline/80_drift/NOTES.md)
#
# NOTE: the `app` stage rewrites app/public/data/*.json. Those files are SHA-256 pinned by the public build
# (scripts/pages/prepare-coverage.mjs), which then stops and names every changed file until the selections in
# scripts/pages/ are reviewed. Requirements: see requirements.txt (Python) and README.md
# (Requirements).
set -euo pipefail
cd "$(dirname "$0")/.."
PY=${PYTHON:-python3}

STAGES=(grid terrain people districts infra culture cities history cityinfo nature society app drift)
if (($#)); then
  for s in "$@"; do [[ " ${STAGES[*]} " == *" $s "* ]] || { echo "unknown stage '$s' (one of: ${STAGES[*]})" >&2; exit 2; }; done
  SEL=" $* "
else
  SEL=" ${STAGES[*]} "
fi
want() { [[ "$SEL" == *" $1 "* ]]; }

# preflight: tools and Python packages (fail fast with a clear message instead of an ImportError hours in)
command -v curl >/dev/null || { echo "curl is required (all downloads go through it)" >&2; exit 1; }
"$PY" - <<'EOF' || { echo "missing Python packages: pip install -r requirements.txt" >&2; exit 1; }
import importlib.util, sys
mods = ["numpy", "pandas", "pyarrow", "geopandas", "shapely", "pyproj", "pyogrio", "rasterio", "scipy", "requests",
        "matplotlib", "bs4", "lxml", "mwparserfromhell", "openpyxl", "xlrd", "pypdf"]
missing = [m for m in mods if importlib.util.find_spec(m) is None]
if missing:
    print("missing:", " ".join(missing), file=sys.stderr)
    sys.exit(1)
EOF

T0=$SECONDS
run() {  # run pipeline/<script> [args...]; any failure stops the whole run (set -e) with the script named
  local t=$SECONDS
  echo "== $1"
  "$PY" "pipeline/$1" "${@:2}" || { echo "!! FAILED: pipeline/$1 (exit $?)" >&2; exit 1; }
  echo "   ($((SECONDS - t)) s)"
}

if want grid; then run 00_grid.py; fi

if want terrain; then
  for s in 02_dem 03_landcover 04_climate 05_geo 06_rivers 09_classify 10_metadata 99_spotcheck; do run 10_terrain/$s.py; done
fi

if want people; then
  for s in 01_population 02_gdp 03_nightlights 04_rwi 05_crops 06_livestock 07_gdl 09_merge; do run 20_people/$s.py; done
fi

if want districts; then
  for s in 01_core 02_extras 03_docs; do run 30_districts_india/$s.py; done
  # downloads, per-country tables, extras (DHS, LKA report) BEFORE 20_assemble (it merges _work/extras_*.parquet)
  for s in 01_download_hdx 02_download_pak 03_download_lka 04_download_mdv 05_download_wikipedia \
           10_pakistan 11_bangladesh 12_srilanka 13_maldives 14_bhutan 15_nepal \
           30_extras_dhs 31_extras_lka_report 20_assemble 40_metadata; do run 31_districts_rest/$s.py; done
fi

if want infra; then
  for s in 01_overture_places 02_overture_segments 03_overture_base 10_airports 11_ports 12_power 13_mines \
           14_lines 15_landuse 16_places 17_protected 30_hex 31_columns; do run 40_infra/$s.py; done
fi

if want culture; then   # 03_universities fetches OpenAlex through fetch_openalex.py
  for s in 01_whs 02_religious 03_universities 04_natural 05_great_people 06_heritage_parks 07_companies 08_misc \
           99_hex_and_wonders; do run 50_culture/$s.py; done
fi

if want cities; then
  for s in 61_cities_fetch 62_cities_build 63_cities_docs 64_hazards 65_notable 66_pop_fill; do run 60_cities_hazards/$s.py; done
fi

if want history; then
  for s in 01_fetch 02_eras 03_polities 04_timeline 05_checks 06_docs; do run 70_history/$s.py; done
fi

if want cityinfo; then  # 74_build runs twice: 71b_secondary needs its first output (cities still lacking a date)
  for s in 71_fetch 72_landmarks 72b_people make_curated 74_build 71b_secondary 74_build 75_docs; do run 71_cityinfo/$s.py; done
fi

if want nature; then    # 10_gbif_fetch is slow (~1 h sequential, cached); 06_species needs 05 + GBIF metadata
  for s in 00_prefetch_wiki 01_peaks 02_rivers 04_wildlife_sites 05_national_symbols 10_gbif_fetch 11_hex_wildlife \
           06_species 12_gbif_richness 20_columns; do run 72_nature/$s.py; done
fi

if want society; then
  for s in 01_district_language 02_architecture 03_gi 04_culture; do run 73_society/$s.py; done
fi

if want app; then run 90_build_app.py; fi

if want drift; then     # the continental-drift intro film's data (app/src/ui/intro/drift.ts)
  BM=data/raw/bluemarble
  if [[ ! -f $BM/earth-blue-marble.jpg || ! -f $BM/earth-topology.png ]]; then
    echo "== fetching NASA Blue Marble textures (public domain) from the npm package three-globe@2.31.1"
    mkdir -p "$BM"
    curl -fsSL https://registry.npmjs.org/three-globe/-/three-globe-2.31.1.tgz | tar xz -C "$BM" --strip-components=3 \
      package/example/img/earth-blue-marble.jpg package/example/img/earth-topology.png package/example/img/earth-water.png
  fi
  run 80_drift/make_drift_hexes.py
fi

echo "== done in $((SECONDS - T0)) s"
echo "Next: bash scripts/pages/build.sh (public build -> out/pages/) or: cd app && pnpm install --frozen-lockfile && pnpm build"
