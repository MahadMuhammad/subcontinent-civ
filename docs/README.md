# Documentation

## Guides

| Document | What it covers |
|---|---|
| [HOW_IT_WAS_BUILT.md](HOW_IT_WAS_BUILT.md) | The full guide: grid, every data source and licence, every pipeline script (including the drift-film builder), the Civ translation rules, verification, front end and intro films, trailer and site audio, and deployment. Generated; see below. |
| [../CONTRACT.md](../CONTRACT.md) | Data interfaces between the pipeline domains and the app data the front end reads. |
| [../app/README.md](../app/README.md) | Front end: structure, rendering, data assumptions, intro films, sound, the `window.civ` automation API, URL parameters and keyboard shortcuts. |
| [../trailer/README.md](../trailer/README.md) | The four trailer cuts, the recorded-hit library (`trailer/sfx/`) and how the site's intro music and hits are built. |
| [../pipeline/80_drift/NOTES.md](../pipeline/80_drift/NOTES.md) | The continental-drift film's data: inputs (Natural Earth, NASA Blue Marble), how to fetch them, method and credits. |
| [../SUMMARY.md](../SUMMARY.md) | Numbers at a glance (full build and public site) and known limits. |
| [../CONTRIBUTING.md](../CONTRIBUTING.md) | Development workflow, data changes and the public build, pull-request checks. |
| [../CHANGELOG.md](../CHANGELOG.md) | Release notes. |
| [../DATA_LICENSE.md](../DATA_LICENSE.md) | Licences and credits for the data, imagery, music and sound effects. |
| [../SECURITY.md](../SECURITY.md) | How to report a security issue. |

`HOW_IT_WAS_BUILT.md` is generated from [how_template.md](how_template.md). Edit the template, then run
`python3 scripts/make_docs.py`, which fills in the statistics, the source tables and the script list from
`app/public/data` and the pipeline.

## Data notes

| Document | What it covers |
|---|---|
| [notes/extras_notes.md](notes/extras_notes.md) | How `monsoon.json`, `facts.json` and `tour.json` are generated, their schemas and caveats. |
| [notes/karpathy_reference.md](notes/karpathy_reference.md) | Design notes from studying karpathy.ai/usaciv, the project that inspired this one. |
| `data/interim/<domain>/NOTES.md` | Per-domain method, coverage gaps, caveats and spot checks with real values. |

## Bug-fix and review logs (historical)

These record how the data and front end were checked and corrected around the v1.0.0 release. The issues in them
have been fixed. Numbers and line references describe the build they reviewed, not the current one.

| Document | What it covers |
|---|---|
| [reviews/qa_report.md](reviews/qa_report.md) | Independent, read-only data QA of the first integrated build (7 critical and 20 important issues). |
| [data_bugfix_log.md](data_bugfix_log.md) | Data and rules bug bash: each bug with evidence, cause, fix and verification. |
| [../app/BUGFIX_LOG.md](../app/BUGFIX_LOG.md) | Front-end bug bash log. |
| [reviews/final_review.md](reviews/final_review.md) | Fresh-eyes review of the near-final build, with prioritised fixes. |
| [reviews/review_pipeline.md](reviews/review_pipeline.md) | Production review of the pipeline, helper scripts and trailer tooling. |
| [reviews/review_frontend.md](reviews/review_frontend.md) | Front-end code review of the production branch. |
| [../app/DATA_REQUESTS.md](../app/DATA_REQUESTS.md) | Data requests from the front end to the integration step during development. |
