# Pipeline and tooling review

> **Historical record (fixed).** Production review of the pipeline and tooling before the v1.0.0 release
> (2026-12-01). Its fixes are in the repository; the "Guide" item under "Remaining" was fixed afterwards. The
> current setup requirements are in the [README](../../README.md#requirements); numbers and line references below
> describe the build that was reviewed.

Production review of the Python data pipeline (`pipeline/`), the helper scripts (`scripts/`, except
`scripts/pages/`) and the trailer tooling (`trailer/`). The published data snapshot (`app/public/data/`,
`data/interim/`) was not modified. Every check that runs pipeline code ran in a throwaway copy of the repository.

## What was checked

- **Reproducibility.** Every import in `pipeline/`, `scripts/` and `trailer/`, the installed versions, every script
  in each domain folder against `pipeline/run_all.sh`, the run orders in each domain's `NOTES.md`, and the
  dependencies between domains.
- **Portability.** Absolute paths, temp folders, sandbox-specific CA bundles, secrets and tokens (none found),
  and user-agent strings.
- **Code quality.** `ruff` with pyflakes and bugbear rules over all Python files. The 284 star-import warnings in
  `50_culture` were checked by resolving every name against `cult.py`, and no name is undefined. Every closure
  that captures a loop variable (B023) was read: each one is called within the same iteration, so none is a bug.
- **Robustness.** Download helpers (retries, caching, atomic writes), exit codes, and broad `except` blocks in
  critical paths.
- **Determinism.** `pipeline/90_build_app.py` was run in a copy of the repository with different `PYTHONHASHSEED`
  values, and the outputs were compared byte for byte with each other and with the committed data.
- **End-to-end run.** `bash pipeline/run_all.sh districts app` ran in a copy of the repository from the local caches
  and exited 0. Every district table, `columns.json` and `pipeline/sources` file came out byte-identical to the
  committed snapshot, with one exception. `hex_district_weights.parquet` gained a few sliver rows: 17,117 instead of
  17,108 for India, and one more for the rest. The original code produces the same extra rows on this machine, so
  they come from the environment (GEOS/GDAL versions), not from this review. The only effect on the app data is
  last-digit float noise in three `advisors.json` rankings.
- **Trailer.** `node --check` on every `.cjs` and `.js` file. Both shot lists load. `analyze_music.py` and
  `mix_audio.py` were rerun in a copy for both cuts: `music.json`, `music_mix.wav` and
  `music_mix_suspense.wav` came out byte-identical to the existing build.

## Fixed

### Reproducibility
- Added `requirements.txt`, pinned to the versions the published data was built with on Python 3.13 (GDAL 3.12
  wheels). Added `trailer/requirements.txt` (librosa) and `ruff.toml`. Removed `duckdb`, `overturemaps` and
  `pdfplumber` from the documented install line because no code imports them. Added `xlrd`, `pypdf`,
  `mwparserfromhell`, `beautifulsoup4`, `lxml` and `pyogrio`, which the code needs but the old line omitted.
- Rewrote `pipeline/run_all.sh`:
  - It now covers every domain. `70_history`, `71_cityinfo`, `72_nature`, `73_society` and
    `60_cities_hazards/66_pop_fill.py` were missing, so `90_build_app` would have run on stale or missing
    inputs.
  - It runs `31_districts_rest/30_extras_dhs.py` and `31_extras_lka_report.py` **before** `20_assemble.py`. The
    assembler merges their `_work/extras_*.parquet`, so on a fresh run the old order silently dropped the DHS and
    Sri Lanka report columns.
  - It runs in dependency order and accepts stage arguments (`bash pipeline/run_all.sh culture cities`).
  - A preflight checks `curl` and the Python packages. Each step is timed, and a failure stops the run and names
    the script.
  - It no longer runs the front-end build or the one-off artifact-page script. It ends after `90_build_app.py`
    and warns that this rewrites the hash-pinned `app/public/data`.
- `31_districts_rest/05_download_wikipedia.py` now also fetches the 77 Nepal district articles that
  `15_nepal.py` reads. Before, they were a manual step, so a run from an empty cache failed.
- `60_cities_hazards/66_pop_fill.py` sent an uncached, unretried Wikidata query on every run, so reruns changed
  the data. It now caches the response (`data/raw/wikidata/cities_pop_fill_<hash>.json`) and retries with
  back-off.
- **Non-deterministic output.** `rules.city_details` iterated a Python `set` of hex ids. The order of each city's
  `wonders` list, and the three wonders named in one "Did you know?" fact, depended on `PYTHONHASHSEED`. The
  committed `cities.json` could not be reproduced by any rerun. It now iterates in territory order, and the outputs
  are identical across seeds. **Effect when `90_build_app.py` is next run:** the wonder order changes for 8 cities
  (the sets are unchanged), and one fact in `facts.json` names three different Delhi wonders. No other file
  changes. The published files were left as they are, so updating them is a separate decision that also needs the
  hash pins in `scripts/pages/` updated.

### Portability and secrets
- **Sandbox CA bundle.** Six modules hard-coded `/root/.ccr/ca-bundle.crt`. In `72_nature/common.py` and
  `71_cityinfo/net.py`, requests would raise an error on any other machine. A new helper, `lib/hexgrid.ca_bundle()`
  and `requests_verify()`, honours `SCC_CA_BUNDLE`, `REQUESTS_CA_BUNDLE`, `SSL_CERT_FILE` or `CURL_CA_BUNDLE` and
  otherwise uses the system default. It is used for requests, GDAL `/vsicurl/` and Arrow S3 (Overture).
- No other absolute paths or tokens. `20_people` scratch PNGs go to `$SCC_SCRATCH` (default `<tmp>/subcontinent-civ`).
- Reworded the comments that described the build process instead of the code.

### Code quality (ruff: `ruff check pipeline scripts trailer` passes)
- Removed 41 unused imports and about 20 dead variables or dead branches, such as an `if False` road-name
  aggregation, unused point-layer loads in `rules.py`, and leftover `joined` and `buf` in `74_build.py`. Also
  removed a duplicate set entry and a no-op `if … pass` in `mix_audio.py`.
- Moved the module docstrings of `50_culture/02_religious.py` and `99_hex_and_wonders.py` above their imports.
  The generated guide listed them as "(helper)".
- `extras.py` pointed to the old path of `docs/notes/extras_notes.md`.

### Robustness
- `H.fetch` cleans up partial downloads, and its error now reports the curl exit code and the size received.
- The download scripts `31_districts_rest/01`–`04` and `05_download_wikipedia.py` printed `FAIL` and still exited 0.
  They now finish the batch and then exit non-zero, listing the failed files.
- `64_hazards.py` turned a failed flood archive into silent NaN flood scores. It now raises, unless
  `SCC_ALLOW_PARTIAL=1` is set.
- Every download helper already retries with back-off and caches. The four curl/requests helper families were
  left as they are and not merged.

### Trailer
- `make_trailer.sh`:
  - New settings: `TRAILER_PORT`, `TRAILER_OUT` and `TRAILER_MUSIC_DIR`. `TRAILER_CUT` is validated.
  - A preflight checks the tools, librosa and the app's `node_modules`.
  - It downloads missing music from incompetech.com with retries, and fails clearly if the local server does not
    start.
  - A failure in beat analysis no longer gets past `| grep … || true`.
- `capture.cjs` (and `scripts/shot_lead.cjs`) resolve Playwright from a global install or from the copy in
  `app/node_modules`. Before, they worked only on a machine with a global Playwright. The capture URL follows
  `TRAILER_PORT`.
- `mix_audio.py` and `analyze_music.py` give clear errors when a music file or timeline is missing.
- New `trailer/README.md`: both cuts, requirements, commands, options, and the CC BY 4.0 credit for Kevin
  MacLeod's music.

### scripts/
- `make_docs.py` (this review regenerated `docs/HOW_IT_WAS_BUILT.md` with it; only the stats, two source links and
  two script descriptions changed):
  - New `--out` and `--check` options. It fails on unfilled `{{…}}` placeholders.
  - It counts documentation lines under `docs/**`.
  - Repo-relative source URLs get a `../` prefix, so their links work from `docs/`.
  - It catches narrower exceptions, and the dead `summary()` is removed.
- `package_site.sh` validates the domain and checks for `zip`. It now rewrites the absolute `https://map.mmahad.com/`
  URLs in `index.html`, `robots.txt` and `sitemap.xml` for other domains. Before, its `og.jpg` substitution
  matched nothing, so other domains kept map.mmahad.com URLs.
- `shot_lead.cjs` validates its arguments, closes the browser on errors and exits non-zero on page errors.
- **Removed** `scripts/make_artifact_page.py` and `scripts/artifact_files.py`. They were one-off helpers that
  republished the map as a hosted HTML artifact from an untracked `deploy/` folder. Nothing in the repository
  produced or used their output.

## System requirements

| Tool | Needed for |
|---|---|
| Python 3.11+ (tested on 3.13) and `requirements.txt` | pipeline, `scripts/make_docs.py` |
| `curl` | all pipeline downloads, trailer music, trailer server health check |
| `git` | `make_docs.py` (commit count) |
| Node 22+ (24 in CI) and pnpm 11 | front end, `scripts/pages/build.sh`, trailer capture |
| Playwright Chromium (`cd app && pnpm exec playwright install chromium`) | trailer, `shot_lead.cjs` |
| `ffmpeg` and `ffprobe` with libx264 and drawtext | trailer |
| `zip` | `package_site.sh` |

GDAL, PROJ and GEOS ship inside the rasterio, pyogrio, pyproj and shapely wheels. No system GDAL, `osmium` or
`pdftotext` is needed.

## Remaining (not fixed)

- **Live sources.** Wikidata, Wikipedia, OpenAlex, GBIF and HDX return current data. An exact rebuild needs the
  local caches (`data/raw/`, about 6 GB, and `data/interim/**/raw|cache`), which are not in git. Old Overture
  releases (pinned to `2026-11-18.0`) are removed from S3 after a few months.
- **Guide.** `docs/how_template.md` section 11 still shows the old `pip install` line, which lists unused packages
  and misses some needed ones. It should say `python3 -m pip install -r requirements.txt` (the docs owner's file).
  After that, regenerate with `python3 scripts/make_docs.py` and check with `--check`.
- **Published `cities.json` and `facts.json`** still carry the old set order. The next `90_build_app.py` run changes
  them as described above.
- **In-app text.** `pipeline/about.md` is published in the app, so it was left unchanged.
- **Unused heuristic.** `50_culture/05_great_people.py` defines `mil_navy`, a navy-branch heuristic that its
  comment says is documented, but the code never uses it. It was left in place because using it would change the
  Great People classes.
- **Broad `except Exception` in `extras.py`.** One broken "Did you know?" generator only logs a warning. This is
  by design and reported in the build log.
- **Duplicated helpers.** The HTTP helpers are still duplicated per domain (`wd.py`, `wdq.py`, `wiki.py` ×2, `net.py`,
  `cult.py`, `soc.py`, `common.py`). They behave correctly, but merging them would make the pipeline easier to
  maintain.
