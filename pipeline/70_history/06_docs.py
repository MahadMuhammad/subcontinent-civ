"""Write columns.json, pipeline/sources/history.json and the coverage table in NOTES.md."""
import json
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent))
import hist_config as C  # noqa: E402

OUT = H.INTERIM / "history"
SRC_PATH = H.ROOT / "pipeline" / "sources" / "history.json"

SOURCES = [
    {"id": "cliopatria", "name": "Cliopatria: polities of the world 3400 BCE–2024 CE (Seshat Global History Databank)",
     "publisher": "Seshat Global History Databank (Bennett et al. 2025, Scientific Data, doi:10.1038/s41597-025-04516-9)",
     "url": "https://github.com/Seshat-Global-History-Databank/cliopatria", "license": "CC BY 4.0", "year": 2025,
     "used_for": "Primary source of polity polygons per year: every hex's polity at each Eras snapshot; polity names, "
                 "Cliopatria year ranges, Wikidata ids and Seshat ids.",
     "notes": "cliopatria.geojson.zip downloaded 2026-11-26 from raw.githubusercontent.com (main branch). Rows with "
              "Type=POLITY only; 'RELATION' (alliance/vassalage) rows ignored. Changes made: polity names mapped to "
              "stable ids, some polygons re-labelled (Ceylon, Bangladesh 1972, pre-1768 Nepal) — see NOTES.md."},
    {"id": "historical_basemaps", "name": "historical-basemaps (historical boundaries of world countries and cultural regions)",
     "publisher": "André Ourednik and contributors", "url": "https://github.com/aourednik/historical-basemaps",
     "license": "GPL-3.0", "year": 2025,
     "used_for": "Complement only: fills hexes Cliopatria leaves empty with allow-listed polities missing from Cliopatria "
                 "(Kingdom of Kandy, Rajput states, Hindu Shahis, Gajapatis, Travancore, Sikkim, Zhangzhung, Vedic and "
                 "Gandhara-grave cultural extents, etc.), and the Kandy override in Sri Lanka 1600–1800.",
     "notes": "world_<year>.geojson files fetched from raw.githubusercontent.com (master). The author describes the maps "
              "as work in progress with approximate borders (BORDERPRECISION mostly 1). Ethnolinguistic labels "
              "(e.g. 'Dravidians', 'Austro-Asiatic rice cultures') and generic labels ('Hindu kingdoms', 'Islamic states') "
              "were deliberately not used."},
    {"id": "wikipedia", "name": "English Wikipedia", "publisher": "Wikimedia Foundation / Wikipedia contributors",
     "url": "https://en.wikipedia.org/", "license": "CC BY-SA 4.0", "year": 2026,
     "used_for": "Facts behind curated polity summaries, ruler lists (names, reign dates) and timeline events; lead "
                 "extracts (first 2–3 sentences, lightly trimmed) as summaries of non-curated polities; article titles "
                 "resolved to Wikidata QIDs.",
     "notes": "Queried via the action API (prop=extracts|pageprops) 2026-11-26; responses cached in "
              "data/raw/wikipedia_history/. Extract-based summaries are marked summary_source='wikipedia_extract'."},
    {"id": "wikidata", "name": "Wikidata", "publisher": "Wikimedia Foundation / Wikidata community",
     "url": "https://www.wikidata.org/", "license": "CC0 1.0", "year": 2026,
     "used_for": "Capitals (P36) and their coordinates (P625) for non-curated polities; QIDs of polities, rulers and "
                 "events; Harappan site check (P2596 = Q42534).",
     "notes": "SPARQL via query.wikidata.org; queries and results cached in data/raw/wikidata_history/."},
    {"id": "maddison2001", "name": "The World Economy: A Millennial Perspective (Table B-20, shares of world GDP)",
     "publisher": "Angus Maddison, OECD Development Centre", "url": "https://doi.org/10.1787/9789264189980-en",
     "license": "facts cited", "year": 2001,
     "used_for": "The 'roughly a quarter of world GDP c. 1700' statement in the Mughal Empire impact text (India 24.4% "
                 "in 1700 in Maddison's estimates).",
     "notes": "Maddison's pre-1820 figures are rough conjectural estimates; the Maddison Project Database continues this "
              "work (https://www.rug.nl/ggdc/historicaldevelopment/maddison/)."},
    {"id": "districts_india", "name": "Census of India 2011 district boundaries (project districts domain)",
     "publisher": "Office of the Registrar General & Census Commissioner, India (via data/interim/districts/india)",
     "url": "https://censusindia.gov.in/", "license": "see pipeline/sources/districts_india.json", "year": 2011,
     "used_for": "Building the approximate Ahom kingdom extent from groups of present-day Assam districts.",
     "notes": "Read-only use of hex_district_weights.parquet produced by the districts_india domain."},
    {"id": "naturalearth_admin", "name": "Natural Earth 10m admin-0 (via the project grid 'admin' column)",
     "publisher": "Natural Earth", "url": "https://www.naturalearthdata.com/", "license": "Public domain", "year": 2024,
     "used_for": "Modern-country masks for the Maldives, Sri Lanka (Ceylon re-labelling, Kandy) and Bangladesh 1972 rules.",
     "notes": "Taken from data/interim/grid/grid.parquet (de facto administration)."},
]


def main():
    cov = json.loads((OUT / "eras_coverage.json").read_text())
    pol = pd.read_parquet(OUT / "polities.parquet")
    cols = {}
    he = {"hex_id": {"label": "Hex id", "unit": "", "desc": "Grid hex id (q_r), all 31,443 grid hexes", "sources": []}}
    for y in C.SNAPSHOTS:
        lab = f"{-y} BCE" if y < 0 else f"{y} CE"
        he[f"y_{y}"] = {"label": f"Polity in {lab}", "unit": "polity_id", "year": y,
                        "desc": f"polity_id (see polities.parquet) whose territory contains the hex centre in {lab}; "
                                "null = no polity mapped (stateless/unknown area, sea, or a gap in the sources). "
                                "Pre-modern borders are approximate.",
                        "sources": ["cliopatria", "historical_basemaps", "naturalearth_admin", "districts_india"]}
    cols["hex_eras.parquet"] = he
    hs = {"hex_id": he["hex_id"]}
    for y in C.SNAPSHOTS:
        hs[f"s_{y}"] = {"label": f"Provenance {y}", "unit": "code", "year": y,
                        "desc": "How y_%d was assigned: %s" % (y, "; ".join(f"{k} = {v}" for k, v in cov["source_codes"].items())),
                        "sources": ["cliopatria", "historical_basemaps"]}
    cols["hex_eras_source.parquet"] = hs
    cols["polities.parquet"] = {
        "polity_id": {"label": "Polity id", "unit": "", "desc": "Stable key used in hex_eras y_<year> columns"},
        "name": {"label": "Name", "unit": "", "desc": "English name"},
        "start_year": {"label": "Start", "unit": "year (negative = BCE)", "desc": "Historical start (curated, often approximate) or Cliopatria's first year"},
        "end_year": {"label": "End", "unit": "year (negative = BCE)", "desc": "Historical end; null = still existing"},
        "years_text": {"label": "Years", "unit": "", "desc": "Display string; 'c.' for pre-1500 starts"},
        "type": {"label": "Type", "unit": "", "desc": "empire / kingdom / sultanate / state / colony / company state / confederacy / culture (archaeological or cultural extent, not a state) / various (collective label)"},
        "capital": {"label": "Capital", "unit": "", "desc": "Capital(s), in order of use"},
        "capital_lon": {"label": "Capital longitude", "unit": "deg", "desc": "Main capital (WGS84)"},
        "capital_lat": {"label": "Capital latitude", "unit": "deg", "desc": "Main capital (WGS84)"},
        "wikidata": {"label": "Wikidata", "unit": "QID", "desc": "Cliopatria's Wikidata id, else the QID of the Wikipedia article"},
        "wiki_url": {"label": "Wikipedia", "unit": "url", "desc": "English Wikipedia article"},
        "summary": {"label": "Summary", "unit": "", "desc": "2–4 neutral sentences"},
        "summary_source": {"label": "Summary source", "unit": "", "desc": "curated (written for this project from Wikipedia facts) / wikipedia_extract (lead sentences of the article, CC BY-SA) / none"},
        "rulers_json": {"label": "Notable rulers", "unit": "json", "desc": "List of {name, reign, note, qid, wiki}"},
        "impact": {"label": "World impact", "unit": "", "desc": "Lasting or world-historical impact (curated polities)"},
        "color": {"label": "Map colour", "unit": "hex", "desc": "Curated or auto-assigned so that neighbours differ"},
        "sources": {"label": "Sources", "unit": "json", "desc": "Source ids (pipeline/sources/history.json)"},
        "region": {"label": "Region", "unit": "", "desc": "in_scope if the polity covers any in-scope hex in a snapshot, else neighbour"},
        "max_hexes": {"label": "Max hexes", "unit": "hexes", "desc": "Largest number of grid hexes held in any snapshot"},
        "max_hexes_in_scope": {"label": "Max in-scope hexes", "unit": "hexes", "desc": "Same, counting only in-scope hexes"},
        "snapshot_years": {"label": "Snapshots", "unit": "json", "desc": "Snapshot years in which the polity appears"},
        "cliopatria_names": {"label": "Cliopatria names", "unit": "json", "desc": "Cliopatria Name values mapped to this id"},
        "cliopatria_years": {"label": "Cliopatria years", "unit": "json", "desc": "[first, last] year of those names in Cliopatria"},
        "seshat_id": {"label": "Seshat id", "unit": "", "desc": "Seshat polity id where Cliopatria gives one"},
    }
    for v in cols["polities.parquet"].values():
        v["sources"] = ["cliopatria", "wikipedia", "wikidata"]
    cols["timeline.json"] = {
        "year": {"label": "Year", "unit": "year (negative = BCE)", "desc": "Start year (approximate where text says c.)"},
        "end_year": {"label": "End year", "unit": "year", "desc": "Optional end"},
        "title": {"label": "Title", "unit": "", "desc": ""}, "text": {"label": "Text", "unit": "", "desc": "1–2 sentences"},
        "kind": {"label": "Kind", "unit": "", "desc": "empire | event | culture | science | war | independence"},
        "countries": {"label": "Countries", "unit": "ISO3 list", "desc": "Present-day countries concerned"},
        "lon": {"label": "Longitude", "unit": "deg", "desc": "Site of the event (optional)"},
        "lat": {"label": "Latitude", "unit": "deg", "desc": "Site of the event (optional)"},
        "hex_id": {"label": "Hex", "unit": "", "desc": "Grid hex of lon/lat"},
        "polity_id": {"label": "Polity", "unit": "", "desc": "Polity ruling that hex at the latest snapshot <= year"},
        "polity_snapshot": {"label": "Polity snapshot", "unit": "year", "desc": "Snapshot used for polity_id"},
        "wiki": {"label": "Wikipedia", "unit": "url", "desc": "Article the event is based on"},
        "wiki_verified": {"label": "Wikipedia verified", "unit": "bool", "desc": "True if the article title was resolved via the Wikipedia API or Wikidata sitelinks"},
        "wikidata": {"label": "Wikidata", "unit": "QID", "desc": "QID of that article"},
        "sources": {"label": "Sources", "unit": "", "desc": "Source ids"},
    }
    for v in cols["timeline.json"].values():
        v["sources"] = ["wikipedia"]
    (OUT / "columns.json").write_text(json.dumps(cols, indent=1, ensure_ascii=False))
    SRC_PATH.write_text(json.dumps(SOURCES, indent=1, ensure_ascii=False))

    # coverage table for NOTES.md
    names = dict(zip(pol.polity_id, pol.name))
    lines = ["| year | in-scope hexes assigned | % | polities (in scope) | largest | provenance (in scope) |",
             "|---:|---:|---:|---:|---|---|"]
    for c in cov["coverage"]:
        top = ", ".join(f"{names.get(k, k)} {v}" for k, v in list(c["top"].items())[:3])
        prov = ", ".join(f"{k} {v}" for k, v in c["by_source_in_scope"].items())
        lines.append(f"| {c['year']} | {c['in_scope_assigned']:,} / {c['in_scope_total']:,} | "
                     f"{100 * c['in_scope_assigned'] / c['in_scope_total']:.0f} | {c['n_polities_in_scope']} | {top} | {prov} |")
    spots = json.loads((OUT / "spot_checks.json").read_text())
    sl = ["| place | year | hex | expected | got | ok |", "|---|---:|---|---|---|---|"]
    for s in spots:
        sl.append(f"| {s['place']} | {s['year']} | {s['hex_id']} | {s['expected']} | {s['got']} | {'yes' if s['ok'] else 'NO'} |")
    notes = OUT / "NOTES.md"
    if notes.exists():
        t = notes.read_text()
        for tag, body in [("COVERAGE", "\n".join(lines)), ("SPOTCHECKS", "\n".join(sl))]:
            a, b = f"<!-- {tag} -->", f"<!-- /{tag} -->"
            if a in t and b in t:
                t = t[:t.index(a) + len(a)] + "\n" + body + "\n" + t[t.index(b):]
        notes.write_text(t)
    print("wrote columns.json, sources/history.json; NOTES tables updated")


if __name__ == "__main__":
    main()
