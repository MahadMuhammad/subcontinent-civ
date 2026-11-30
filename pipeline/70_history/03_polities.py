"""Build data/interim/history/polities.parquet (one row per polity_id used in hex_eras).

Curated entries (polities_curated.py) supply name/years/type/capital/summary/impact/rulers.
Other polities (mostly neighbour-context states) get: Cliopatria name and year range, the first
sentences of the English Wikipedia lead (CC BY-SA 4.0, attributed), and capital + coordinates
from Wikidata (P36/P625).  QIDs: Cliopatria's Wikidata id for Cliopatria polities, else the QID of
the curated Wikipedia article.  Ruler QIDs are resolved from their Wikipedia titles.
Colours: curated where given, otherwise chosen greedily so that polities sharing a border in any
snapshot get clearly different colours (CIE Lab distance).
"""
import json
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent))
import hist_config as C  # noqa: E402
import wiki  # noqa: E402
from polities_curated import P as CUR  # noqa: E402

OUT = H.INTERIM / "history"

QID_OVERRIDE = {  # where the curated Wikipedia title is not an article about the polity itself
    "kashmir_kingdom": None, "rajput_states": None, "harsha": None, "nepal_principalities": None,
    "vedic_culture": "Q213953", "mahameghavahana": "Q6733051",
}
# Wikipedia title fallbacks for automatic polities whose Cliopatria phrase is not a good title
AUTO_WIKI = {"tibet_fragmented": "Era of Fragmentation", "british_burma": "British rule in Burma",
             "habbari": "Habbari dynasty", "kushano_sasanian": "Kushano-Sasanian Kingdom",
             "eastern_chalukya": "Eastern Chalukyas", "kalachuri_tripuri": "Kalachuris of Tripuri",
             "somavamshi": "Somavamshi dynasty", "kalhora": "Kalhora dynasty", "cochin": "Kingdom of Cochin",
             "multan_emirate": "Emirate of Multan", "tibet": "Tibet (1912–1951)", "kalabhra": "Kalabhra dynasty",
             "thanjavur_maratha": "Thanjavur Maratha kingdom", "thanjavur_nayaks": "Thanjavur Nayak kingdom",
             "gampola": "Kingdom of Gampola", "dutch_india": "Dutch India", "danish_india": "Danish India",
             "emirate_afghanistan": "Emirate of Afghanistan", "kingdom_afghanistan": "Kingdom of Afghanistan"}
NAME_OVERRIDE = {"afghanistan": "Afghanistan", "myanmar": "Myanmar (Burma)", "prc": "People's Republic of China",
                 "iran": "Iran (Islamic Republic)", "pahlavi_iran": "Iran (Pahlavi dynasty)", "qajar": "Iran (Qajar dynasty)",
                 "safavid": "Safavid Iran", "kushano_sasanian": "Kushano-Sasanian Kingdom", "habbari": "Habbari Emirate of Sindh",
                 "ussr": "Soviet Union", "qing": "Qing Empire", "roc": "Republic of China"}
TYPE_RULES = [(r"Caliphate|Empire|Khaganate", "empire"), (r"Sultanate", "sultanate"), (r"Khanate|Horde", "khanate"),
              (r"Emirate", "emirate"), (r"Republic|Union of|Afghanistan$|Myanmar|Iran$|Burma", "state"),
              (r"Colon|India$|Ceylon|Indochina|Portug|Dutch|Danish|French|British", "colony"),
              (r"Dynasty|Kingdom|Kingdoms|Shahis|Satraps|Kushans|Khanids", "kingdom")]


def fmt_year(y):
    if y is None or (isinstance(y, float) and np.isnan(y)):
        return "present"
    y = int(y)
    return f"{-y} BCE" if y < 0 else f"{y} CE" if y < 1000 else str(y)


def trim_extract(t, max_chars=520):
    t = re.sub(r"\s+", " ", (t or "")).strip()
    t = re.sub(r"\s*\([^()]*\)", "", t)  # drop parentheticals (pronunciations, alt names)
    t = re.sub(r"\s+,", ",", t)
    sents = re.split(r"(?<=[.!?])\s+(?=[A-Z])", t)
    out = ""
    for s in sents:
        if len(out) + len(s) > max_chars and out:
            break
        out = (out + " " + s).strip()
        if out.count(". ") >= 2:
            break
    return out


# ------------------------------------------------------------------ colours
def hex_to_lab(h):
    h = h.lstrip("#")
    rgb = np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255.0
    rgb = np.where(rgb > 0.04045, ((rgb + 0.055) / 1.055) ** 2.4, rgb / 12.92)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = M @ rgb / np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.array([116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])])


def palette():
    import colorsys
    cols = []
    for light, sat in [(0.50, 0.62), (0.38, 0.55), (0.64, 0.55), (0.30, 0.45), (0.72, 0.45)]:
        for k in range(18):
            r, g, b = colorsys.hls_to_rgb((k * 0.618034) % 1.0, light, sat)
            cols.append("#%02x%02x%02x" % (int(r * 255), int(g * 255), int(b * 255)))
    return cols


def adjacency(eras):
    grid = H.load_grid()
    pos = {(q, r): i for i, (q, r) in enumerate(zip(grid.q.values, grid.r.values))}
    pairs = []
    for i, (q, r) in enumerate(zip(grid.q.values, grid.r.values)):
        for dq, dr in [(1, 0), (0, 1), (-1, 1)]:
            j = pos.get((q + dq, r + dr))
            if j is not None:
                pairs.append((i, j))
    pairs = np.array(pairs)
    edges = {}
    for c in eras.columns:
        if not c.startswith("y_"):
            continue
        v = eras[c].values
        a, b = v[pairs[:, 0]], v[pairs[:, 1]]
        m = np.array([isinstance(x, str) and isinstance(y, str) and x != y for x, y in zip(a, b)], dtype=bool)
        for x, y in zip(a[m], b[m]):
            k = tuple(sorted((x, y)))
            edges[k] = edges.get(k, 0) + 1
    return edges


def assign_colors(ids, fixed, size, edges):
    nb = {i: {} for i in ids}
    for (a, b), w in edges.items():
        if a in nb and b in nb:
            nb[a][b] = nb[a].get(b, 0) + w
            nb[b][a] = nb[b].get(a, 0) + w
    col = dict(fixed)
    pal = palette()
    labs = {c: hex_to_lab(c) for c in pal}
    used = {}
    for pid in sorted(ids, key=lambda p: -size.get(p, 0)):
        if pid in col:
            continue
        best, bscore = None, -1
        for c in pal:
            dmin = min([np.linalg.norm(labs[c] - hex_to_lab(col[o])) for o in nb[pid] if o in col] or [100])
            score = dmin - 3 * used.get(c, 0)
            if score > bscore:
                best, bscore = c, score
        col[pid] = best
        used[best] = used.get(best, 0) + 1
    clashes = []
    for (a, b), w in edges.items():
        if a in col and b in col:
            d = float(np.linalg.norm(hex_to_lab(col[a]) - hex_to_lab(col[b])))
            if d < 12 and w >= 3:
                clashes.append((a, b, round(d, 1), w))
    return col, clashes


def main():
    eras = pd.read_parquet(OUT / "hex_eras.parquet")
    grid = H.load_grid()
    sc = grid.in_scope.values
    ycols = [c for c in eras.columns if c.startswith("y_")]
    ids = sorted({x for x in pd.unique(eras[ycols].values.ravel()) if isinstance(x, str)})
    size, size_scope, snaps = {}, {}, {}
    for c in ycols:
        vc = eras[c].value_counts()
        vs = eras[c][sc].value_counts()
        for k, v in vc.items():
            size[k] = max(size.get(k, 0), int(v))
            snaps.setdefault(k, []).append(int(c[2:]))
        for k, v in vs.items():
            size_scope[k] = max(size_scope.get(k, 0), int(v))

    nm = pd.read_parquet(OUT / "_polity_names.parquet")
    nm["is_parent"] = nm.Name.str.startswith("(")
    clio = {}
    for pid, g in nm.groupby("polity_id"):
        g = g.sort_values(["is_parent", "clio_from_all"])
        clio[pid] = {"names": list(g.Name), "from": int(g.clio_from_all.min()), "to": int(g.clio_to_all.max()),
                     "qid": next((q for q in g.wikidata if isinstance(q, str) and q.startswith("Q")), None),
                     "wiki": next((w for w in g.wikipedia if isinstance(w, str) and w), None),
                     "seshat": next((s for s in g.seshat if isinstance(s, str) and s), None)}

    # ---------------- Wikipedia lookups
    wtitle = {}
    for pid in ids:
        if pid in CUR:
            wtitle[pid] = CUR[pid]["wiki"]
        else:
            wtitle[pid] = AUTO_WIKI.get(pid) or (clio.get(pid, {}).get("wiki")) or pid.replace("_", " ").title()
    wp = wiki.wp_query(list(wtitle.values()), extracts=True)
    ruler_titles = [r["wiki"] or r["name"] for p in CUR.values() for r in p["rulers"]]
    wr = wiki.wp_query(ruler_titles, extracts=False)

    # ---------------- QIDs + capitals for automatic entries (Wikidata)
    qid = {}
    for pid in ids:
        w = wp.get(wtitle[pid], {})
        wq = None if (w.get("disambiguation") or w.get("missing")) else w.get("qid")
        if pid in QID_OVERRIDE:
            qid[pid] = QID_OVERRIDE[pid]
        elif pid in clio and clio[pid]["qid"]:
            qid[pid] = clio[pid]["qid"]
        else:
            qid[pid] = wq
    need = sorted({q for p, q in qid.items() if q and p not in CUR})
    caps = {}
    for i in range(0, len(need), 80):
        vals = " ".join(f"wd:{q}" for q in need[i:i + 80])
        rows = wiki.sparql(f"""SELECT ?item ?cap ?capLabel ?coord WHERE {{ VALUES ?item {{ {vals} }}
            ?item wdt:P36 ?cap . OPTIONAL {{ ?cap wdt:P625 ?coord }}
            SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }} }}""", f"capitals_{i}")
        for r in rows:
            q = r["item"]["value"].rsplit("/", 1)[1]
            lab = r.get("capLabel", {}).get("value")
            co = r.get("coord", {}).get("value")
            caps.setdefault(q, [])
            if lab and lab not in [c[0] for c in caps[q]]:
                ll = None
                if co:
                    m = re.match(r"Point\(([-\d.eE]+) ([-\d.eE]+)\)", co)
                    if m:
                        ll = (float(m.group(1)), float(m.group(2)))
                caps[q].append((lab, ll))

    # ---------------- colours
    edges = adjacency(eras)
    fixed = {p: CUR[p]["color"] for p in ids if p in CUR and CUR[p].get("color")}
    colors, clashes = assign_colors(ids, fixed, size, edges)
    if clashes:
        print("colour clashes (adjacent, deltaE<12):", clashes)

    rows = []
    for pid in ids:
        w = wp.get(wtitle[pid], {})
        cl = clio.get(pid, {})
        if pid in CUR:
            c = CUR[pid]
            rulers = []
            for r in c["rulers"]:
                rr = wr.get(r["wiki"] or r["name"], {})
                rq = None if (rr.get("disambiguation") or rr.get("missing")) else rr.get("qid")
                rulers.append({"name": r["name"], "reign": r["reign"], "note": r["note"], "qid": rq,
                               "wiki": rr.get("title") if rq else None})
            src = list(c["sources"])
            row = dict(name=c["name"], start_year=c["start_year"], end_year=c["end_year"], type=c["type"],
                       capital=c["capital"], capital_lon=c["capital_lon"], capital_lat=c["capital_lat"],
                       summary=c["summary"], impact=c["impact"], rulers=rulers, summary_source="curated")
        else:
            if cl:
                name = NAME_OVERRIDE.get(pid) or cl["names"][0].strip("()")
            else:  # polity from historical-basemaps only: Wikipedia title + historical window
                name = NAME_OVERRIDE.get(pid) or w.get("title") or pid.replace("_", " ").title()
                cl = {}
            win = C.POLITY_WINDOWS.get(pid, (None, None))
            typ = "kingdom"
            for pat, t in TYPE_RULES:
                if re.search(pat, name):
                    typ = t
                    break
            cap = caps.get(qid[pid] or "", [])
            capll = next((ll for _, ll in cap if ll), None)
            summ = trim_extract(w.get("extract", ""))
            desc = w.get("description", "")
            if not summ and desc:
                summ = f"{name}: {desc[0].upper() + desc[1:]}."
            src = ["cliopatria"] if cl else []
            if summ:
                src.append("wikipedia" if w.get("extract") else "wikidata")
            if cap:
                src.append("wikidata")
            row = dict(name=name, start_year=cl.get("from", win[0]), end_year=cl.get("to", win[1]), type=typ,
                       capital="; ".join(c0 for c0, _ in cap[:3]) or None,
                       capital_lon=capll[0] if capll else None, capital_lat=capll[1] if capll else None,
                       summary=summ or None, impact="", rulers=[],
                       summary_source=("wikipedia_extract" if w.get("extract") else
                                       "wikidata_description" if summ else "none"))
        if cl and "cliopatria" not in src:
            src.insert(0, "cliopatria")
        row.update(polity_id=pid, wikidata=qid[pid],
                   wiki_url=("https://en.wikipedia.org/wiki/" + w["title"].replace(" ", "_"))
                   if w.get("title") and not w.get("missing") else None,
                   color=colors[pid], sources=sorted(set(src)),
                   cliopatria_names=cl.get("names", []), cliopatria_years=[cl.get("from"), cl.get("to")] if cl else [],
                   seshat_id=cl.get("seshat"), snapshot_years=sorted(snaps.get(pid, [])),
                   max_hexes=size.get(pid, 0), max_hexes_in_scope=size_scope.get(pid, 0),
                   region="in_scope" if size_scope.get(pid, 0) > 0 else "neighbour",
                   years_text=f"{'c. ' if row['start_year'] is not None and row['start_year'] < 1500 else ''}"
                              f"{fmt_year(row['start_year'])} – {fmt_year(row['end_year'])}")
        rows.append(row)

    df = pd.DataFrame(rows)
    df["rulers_json"] = df.rulers.map(lambda r: json.dumps(r, ensure_ascii=False))
    for c in ["sources", "cliopatria_names", "cliopatria_years", "snapshot_years"]:
        df[c] = df[c].map(lambda v: json.dumps(v, ensure_ascii=False))
    df["start_year"] = df.start_year.astype("Int64")
    df["end_year"] = df.end_year.astype("Int64")
    cols = ["polity_id", "name", "start_year", "end_year", "years_text", "type", "capital", "capital_lon",
            "capital_lat", "wikidata", "wiki_url", "summary", "summary_source", "rulers_json", "impact", "color",
            "sources", "region", "max_hexes", "max_hexes_in_scope", "snapshot_years", "cliopatria_names",
            "cliopatria_years", "seshat_id"]
    df = df[cols].sort_values(["region", "start_year"], ascending=[False, True])
    df.to_parquet(OUT / "polities.parquet", index=False)
    print(len(df), "polities;", (df.region == "in_scope").sum(), "in scope;",
          (df.summary_source == "curated").sum(), "curated;", df.summary.isna().sum(), "without summary")
    print("rulers:", sum(len(json.loads(r)) for r in df.rulers_json), "with qid:",
          sum(1 for r in df.rulers_json for x in json.loads(r) if x["qid"]))
    miss = [(r["name"]) for p in CUR.values() for r in p["rulers"]
            if not wr.get(r["wiki"] or r["name"], {}).get("qid") or wr.get(r["wiki"] or r["name"], {}).get("disambiguation")]
    print("rulers without qid:", miss)


if __name__ == "__main__":
    main()
