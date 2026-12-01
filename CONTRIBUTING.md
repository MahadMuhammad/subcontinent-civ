# Contributing

Bug reports, data corrections and pull requests are welcome. For a data correction, include the place, the value
shown, the value you expect, and a source for it.

## Setup

* Node 24 and pnpm (`corepack enable pnpm`; the version is pinned by `packageManager` in `app/package.json`).
* Python 3 with the packages listed in [docs/HOW_IT_WAS_BUILT.md](docs/HOW_IT_WAS_BUILT.md#11-reproduce-it), only
  if you change the pipeline.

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
* Docs: `docs/`. `docs/HOW_IT_WAS_BUILT.md` is generated: edit `docs/how_template.md` and run
  `python3 scripts/make_docs.py`.

## Changing data

1. Fix the cause in the domain script or in `pipeline/corrections/*.json`, never by hand-editing
   `app/public/data/*.json` or `data/interim/`.
2. Rebuild the app data with `python3 pipeline/90_build_app.py` (or the affected domain first).
3. Every new number must cite a source id that exists in `pipeline/sources/*.json`.
4. Run `bash scripts/pages/build.sh`. The public build pins every file in `app/public/data` by SHA-256, so it
   stops and names any file that changed. Review what changed, then update the hashes and record selections in
   `scripts/pages/` in the same pull request.

## Pull requests

* Open pull requests against `main`. GitHub Actions runs `bash scripts/pages/build.sh`, which must pass.
* Merging to `main` deploys to production through Cloudflare Pages.
* Keep changes focused, describe how you checked them (for example the cities or hexes you looked at), and add a
  line to [CHANGELOG.md](CHANGELOG.md) under an "Unreleased" heading for anything user-visible.
* Third-party assets must be compatible with a free, non-commercial public site and credited in the app's
  Sources tab or About text. New external hosts also need a Content-Security-Policy change in
  `app/public/_headers`, which currently allows same-origin requests only.

## Neutrality

Disputed borders are shown as administered de facto by default, with each claimant's view in the Worldview menu.
Changes to border data or wording must keep that neutral default.
