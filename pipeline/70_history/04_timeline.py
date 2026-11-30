"""Write data/interim/history/timeline.json from timeline_events.py.

Each event's Wikipedia title is resolved (redirects followed) to check it exists and to attach
its URL and Wikidata QID; events whose article cannot be resolved keep the title but no URL.
Events with coordinates also get the hex_id they fall in, and the polity ruling that hex in the
nearest earlier snapshot (handy for linking the timeline to the Eras map).
"""
import json
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent))
import wiki  # noqa: E402
from timeline_events import E  # noqa: E402

OUT = H.INTERIM / "history"


def main():
    titles = [e[7] for e in E]
    wp = wiki.wp_query(titles, extracts=False)
    eras = pd.read_parquet(OUT / "hex_eras.parquet").set_index("hex_id")
    years = sorted(int(c[2:]) for c in eras.columns if c.startswith("y_"))
    out, unresolved = [], []
    for (y, y1, title, text, lon, lat, kind, wt, countries) in sorted(E, key=lambda e: (e[0], e[2])):
        w = wp.get(wt, {})
        ok = not w.get("missing") and not w.get("disambiguation") and w.get("title")
        if not ok:
            unresolved.append(wt)
        ev = {"year": y}
        if y1 is not None:
            ev["end_year"] = y1
        ev.update({"title": title, "text": text, "kind": kind, "countries": countries})
        if lon is not None:
            ev["lon"], ev["lat"] = lon, lat
            h = H.lonlat_to_hex([lon], [lat])[0]
            ev["hex_id"] = h
            prev = [s for s in years if s <= y]
            if h is not None and prev:
                p = eras.at[h, f"y_{prev[-1]}"]
                if isinstance(p, str):
                    ev["polity_id"] = p
                    ev["polity_snapshot"] = prev[-1]
        # unresolved titles (API rate-limited, SPARQL fallback cannot follow redirects) keep a title URL
        ev["wiki"] = "https://en.wikipedia.org/wiki/" + (w["title"] if ok else wt).replace(" ", "_")
        ev["wiki_verified"] = bool(ok)
        ev["wikidata"] = w.get("qid") if ok else None
        ev["sources"] = ["wikipedia"]
        out.append(ev)
    (OUT / "timeline.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
    kinds = pd.Series([e["kind"] for e in out]).value_counts().to_dict()
    print(len(out), "events", kinds)
    print("unresolved wikipedia titles:", unresolved)


if __name__ == "__main__":
    main()
