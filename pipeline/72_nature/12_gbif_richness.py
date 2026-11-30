"""Country-level biodiversity snapshot from GBIF facets (cheap: 3 classes x 7 countries).

Distinct species with at least one PRESENT, georeferenced occurrence (1990+) per country for birds
(class Aves, taxonKey 212), mammals (class Mammalia, 359) and amphibians (class Amphibia, 131),
plus the total occurrence count.  Output: data/interim/nature/gbif_country_richness.json.
Per-hex richness was NOT computed (would need tens of thousands of API calls).
"""
from __future__ import annotations

import datetime as dt
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import OUT, get_json, write_json  # noqa: E402

COUNTRIES = {"IN": "India", "PK": "Pakistan", "BD": "Bangladesh", "NP": "Nepal", "BT": "Bhutan", "LK": "Sri Lanka",
             "MV": "Maldives"}
GROUPS = {"birds": 212, "mammals": 359, "amphibians": 131}


def main():
    out = {"query_date": dt.date.today().isoformat(),
           "query": "api.gbif.org/v1/occurrence/search?country=<ISO2>&taxonKey=<class>&hasCoordinate=true&"
                    "hasGeospatialIssue=false&occurrenceStatus=PRESENT&year=1990,2026&limit=0&facet=speciesKey&facetLimit=20000",
           "countries": {}}
    for iso2, name in COUNTRIES.items():
        rec = {}
        for g, key in GROUPS.items():
            js = get_json("https://api.gbif.org/v1/occurrence/search",
                          {"country": iso2, "taxonKey": key, "hasCoordinate": "true", "hasGeospatialIssue": "false",
                           "occurrenceStatus": "PRESENT", "year": "1990,2026", "limit": 0, "facet": "speciesKey",
                           "facetLimit": 20000}, sub="gbif_rich", sleep=1.0, timeout=300)
            fc = js.get("facets") or [{"counts": []}]
            rec[f"{g}_species"] = len(fc[0]["counts"])
            rec[f"{g}_occurrences"] = js.get("count")
        out["countries"][name] = rec
        print(name, rec, flush=True)
    write_json(OUT / "gbif_country_richness.json", out)


if __name__ == "__main__":
    main()
