#!/usr/bin/env bash
# Terrain & climate domain: full rebuild (≈5 min, network: AWS S3 COGs, geodata.ucdavis.edu, data.hydrosheds.org)
set -euo pipefail
cd "$(dirname "$0")/../.."
for s in 02_dem 03_landcover 04_climate 05_geo 06_rivers 09_classify 10_metadata 99_spotcheck; do
  echo "== $s"; python3 pipeline/10_terrain/$s.py
done
