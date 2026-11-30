#!/usr/bin/env bash
# Nature domain, in order. All HTTP responses are cached under data/interim/nature/cache/.
set -euo pipefail
cd "$(dirname "$0")/../.."
P=pipeline/72_nature
python3 $P/00_prefetch_wiki.py        # slow & patient: en.wikipedia rate-limits the shared IP (HTTP 429)
python3 $P/01_peaks.py                # points_peaks.parquet
python3 $P/02_rivers.py               # rivers.json
python3 $P/04_wildlife_sites.py       # points_wildlife.parquet (needs data/interim/infra/points_protected_areas.parquet)
python3 $P/05_national_symbols.py     # national_symbols.json
python3 $P/10_gbif_fetch.py           # GBIF occurrences -> cache/gbif_occ/ (~1 h, sequential)
python3 $P/11_hex_wildlife.py         # hex_wildlife.parquet + gbif_summary.json
python3 $P/06_species.py              # species.json (needs national_symbols.json + GBIF meta)
python3 $P/12_gbif_richness.py        # gbif_country_richness.json
python3 $P/20_columns.py              # columns.json
