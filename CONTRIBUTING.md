# Contributing

Bug reports, data corrections and pull requests are welcome. For a data correction, include the place, the value
shown, the value you expect, and a source for it.

## Setup

* Node 24 and pnpm 11 (`corepack enable pnpm`; the exact version is pinned by `packageManager` in
  `app/package.json`; if `pnpm --version` disagrees, a global pnpm is shadowing corepack).
* Only if you change the pipeline: Python 3.11+ (built with 3.13) and `python3 -m pip install -r requirements.txt`.
  Lint Python with `ruff check pipeline scripts trailer` (config in `ruff.toml`).
* Only for the trailer or the intro audio: ffmpeg/ffprobe and `python3 -m pip install -r trailer/requirements.txt`.
* The full list is under "Requirements" in [README.md](README.md#requirements).

```bash
cd app
pnpm install --frozen-lockfile
pnpm dev              # http://localhost:5173 with the committed data
pnpm typecheck        # tsc --noEmit
```

Use pnpm only; do not add a `package-lock.json` or `yarn.lock`. Commit `app/pnpm-lock.yaml` together with any
change to `app/package.json`.

## Where things live

* Front end: `app/src/`. See [app/README.md](app/README.md) for the structure, data assumptions and the
  `window.civ` API.
* Data pipeline: `pipeline/`. Domain scripts write to `data/interim/<domain>/` following
  [CONTRACT.md](CONTRACT.md); `pipeline/90_build_app.py` applies the Civ rules and writes `app/public/data/`.
* Public build: `scripts/pages/`.
* Intro films: `app/src/ui/intro/` (director, drift film, ten variants); the drift data is built by
  `pipeline/80_drift/make_drift_hexes.py` (`bash pipeline/run_all.sh drift`), the intro music and hits by
  `trailer/make_intro_audio.py` and `trailer/make_sfx.py` (see [trailer/README.md](trailer/README.md)).
* Docs: `docs/`. `docs/HOW_IT_WAS_BUILT.md` is generated: edit `docs/how_template.md`, run
  `python3 scripts/make_docs.py`, and check with `python3 scripts/make_docs.py --check`.

## Changing data

1. Fix the cause in the domain script or in `pipeline/corrections/*.json`, never by hand-editing
   `app/public/data/*.json` or `data/interim/`.
2. Rebuild the app data with `python3 pipeline/90_build_app.py` (or the affected domain first).
3. Every new number must cite a source id that exists in `pipeline/sources/*.json`.
4. Run `bash scripts/pages/build.sh`. The public build pins every file in `app/public/data` by SHA-256, so it
   stops and names any file that changed. Review what changed, then update the hashes and record selections in
   `scripts/pages/` in the same pull request.

## Pull requests

* Open pull requests against `main`. GitHub Actions runs `bash scripts/pages/build.sh`, then the Playwright smoke
  test (`pnpm smoke` in `app/`) and the analytics opt-in test (`app/tests/analytics.mjs`) against the production
  Content-Security-Policy; all must pass. Run them locally with
  `bash scripts/pages/build.sh && (cd app && pnpm exec playwright install chromium && pnpm smoke)` and
  `node app/tests/analytics.mjs out/pages` (the analytics test needs a build made with
  `VITE_GA4_MEASUREMENT_ID=G-TESTMAP000`).
* Merging to `main` deploys to production through Cloudflare Pages.
* Keep changes focused, describe how you checked them (for example the cities or hexes you looked at), and add a
  line to [CHANGELOG.md](CHANGELOG.md) under an "Unreleased" heading for anything user-visible.
* Third-party assets must be compatible with a free, non-commercial public site and credited in the app's
  Sources tab or About text, and in [DATA_LICENSE.md](DATA_LICENSE.md). New external hosts also need a
  Content-Security-Policy change in `app/public/_headers` (today it allows same-origin plus the Cloudflare Web
  Analytics and Google Analytics endpoints).

## Licence

No licence has been chosen for the source code yet (see [README.md](README.md#licence)); the data keeps its
sources' licences ([DATA_LICENSE.md](DATA_LICENSE.md)). Security issues: see [SECURITY.md](SECURITY.md).

## Neutrality

Disputed borders are shown as administered de facto by default, with each claimant's view in the Worldview menu.
Changes to border data or wording must keep that neutral default.
