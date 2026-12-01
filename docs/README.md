# Documentation

## Guides

| Document | What it covers |
|---|---|
| [HOW_IT_WAS_BUILT.md](HOW_IT_WAS_BUILT.md) | The full guide: grid, every data source and licence, every pipeline script, the Civ translation rules, verification, front end, trailer, and deployment. Generated; see below. |
| [../CONTRACT.md](../CONTRACT.md) | Data interfaces between the pipeline domains and the app data the front end reads. |
| [../app/README.md](../app/README.md) | Front end: structure, rendering, data assumptions, the `window.civ` automation API, URL parameters and keyboard shortcuts. |
| [../SUMMARY.md](../SUMMARY.md) | Numbers at a glance (full build and public site) and known limits. |
| [../CONTRIBUTING.md](../CONTRIBUTING.md) | Development workflow, data changes and the public build, pull-request checks. |
| [../CHANGELOG.md](../CHANGELOG.md) | Release notes. |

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

These record how the data and front end were checked and corrected before the v1.0.0 release. Numbers in them
describe the build they reviewed, not the current one.

| Document | What it covers |
|---|---|
| [reviews/qa_report.md](reviews/qa_report.md) | Independent, read-only data QA of the first integrated build (7 critical and 20 important issues). |
| [data_bugfix_log.md](data_bugfix_log.md) | Data and rules bug bash: each bug with evidence, cause, fix and verification. |
| [../app/BUGFIX_LOG.md](../app/BUGFIX_LOG.md) | Front-end bug bash log. |
| [reviews/final_review.md](reviews/final_review.md) | Fresh-eyes review of the near-final build, with prioritised fixes. |
| `review_*.md` | Production-readiness reviews of the release, one per area, when present. |
