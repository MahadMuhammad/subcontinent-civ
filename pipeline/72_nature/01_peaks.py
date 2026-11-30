"""Top peaks of the Himalaya-Karakoram-Hindu Kush-Pamir region + notable lower summits.

Primary list: en.wikipedia "List of highest mountains on Earth" (all summits >= 7,200 m with
>= 500 m prominence), filtered to the grid bbox.  Enriched with Wikidata (QID via page title,
P2044 elevation, P2660 prominence, P4552 range, P17 country, sitelinks) and each peak article's
infobox "First ascent" row (date + climbers).  A few notable lower summits (national/state high
points, sacred peaks) are appended with kind='notable_peak'.
Output: data/interim/nature/points_peaks.parquet
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from bs4 import BeautifulSoup

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import H, OUT, sparql, wiki_html, wiki_title_to_qid  # noqa: E402

LIST_TITLE = "List of highest mountains on Earth"
EXTRA = [  # notable lower summits: (wikipedia title, why)
    ("Mount Kailash", "Sacred to Hindus, Buddhists, Jains and Bon; never climbed by choice"),
    ("Ama Dablam", "Iconic Khumbu peak near Everest"),
    ("Machapuchare", "'Fish Tail' peak, sacred to Shiva; officially closed to climbing"),
    ("Trisul", "Garhwal; first 7,000 m peak climbed (1907)"),
    ("Shivling (mountain)", "Sacred peak above the Ganges source at Gaumukh"),
    ("Kedarnath (mountain)", "Above the Kedarnath temple, Garhwal"),
    ("Nun Kun", "Highest massif of the Zanskar range, Ladakh"),
    ("Pidurutalagala", "Highest point of Sri Lanka"),
    ("Adam's Peak", "Sri Pada: sacred footprint shrine of Buddhists, Hindus, Muslims and Christians"),
    ("Anamudi", "Highest point of India south of the Himalaya (Western Ghats)"),
    ("Doddabetta", "Highest point of the Nilgiri Hills"),
    ("Saka Haphong", "Highest point of Bangladesh (survey-measured)"),
    ("Keokradong", "Long cited as Bangladesh's highest peak"),
    ("Guru Shikhar", "Highest point of the Aravalli Range (Mount Abu)"),
    ("Takht-e-Sulaiman", "Highest point of the Sulaiman Mountains, Pakistan"),
    ("Mount Saramati", "Highest point of Nagaland / Naga Hills on the Myanmar border"),
    ("Kawagarbo", "Highest peak of Yunnan (Hengduan Mountains), sacred and unclimbed"),
    ("Hkakabo Razi", "Highest point of Myanmar and Southeast Asia"),
    ("Mount Damavand", "Highest point of Iran (just outside the grid bbox)"),
]
UNCLIMBED_NOTABLE = {"Mount Kailash", "Machapuchare", "Kawagarbo"}
DISPUTE_OVERRIDE = {
    "Gangkhar Puensum": "Lies on the disputed Bhutan-China (Tibet) border; highest unclimbed mountain in the world "
                        "(Bhutan banned climbing above 6,000 m in 1994 and all mountaineering in 2003)",
    "Saltoro Kangri": "On the Saltoro Ridge (Siachen conflict area): under Indian control since 1984, claimed by Pakistan",
    "K12": "On the Saltoro Ridge (Siachen conflict area): under Indian control since 1984, claimed by Pakistan",
    "Ghent Kangri": "On the Saltoro Ridge (Siachen conflict area): under Indian control since 1984, claimed by Pakistan",
    "Sherpi Kangri": "On the Saltoro Ridge (Siachen conflict area): under Indian control since 1984, claimed by Pakistan",
}
KARAKORAM_BORDER = ("On the Gilgit-Baltistan (Pakistani-administered, claimed by India) / Xinjiang (Shaksgam tract: "
                    "Chinese-administered, ceded by Pakistan in 1963, claimed by India) boundary")
ISO = {"Nepal": "NPL", "China": "CHN", "India": "IND", "Pakistan": "PAK", "Bhutan": "BTN", "Afghanistan": "AFG",
       "Tajikistan": "TJK", "Kyrgyzstan": "KGZ", "Myanmar": "MMR", "Sri Lanka": "LKA", "Bangladesh": "BGD",
       "Iran": "IRN", "Kazakhstan": "KAZ"}


def num(s):
    m = re.search(r"([\d,]+)\s*m", s or "")
    return float(m.group(1).replace(",", "")) if m else np.nan


def parse_list():
    html, _ = wiki_html(LIST_TITLE)
    soup = BeautifulSoup(html, "lxml")
    t = max(soup.find_all("table"), key=lambda t: len(t.find_all("tr")))
    rows = []
    for tr in t.find_all("tr")[1:]:
        tds = tr.find_all("td")
        if len(tds) < 9:
            continue
        for sup in tr.find_all("sup"):
            sup.decompose()
        name_cell = tds[1]
        a = name_cell.find("a", href=re.compile(r"^(\./|/wiki/)[^#:]+$"))
        title = re.sub(r"^(\./|/wiki/)", "", a["href"]).replace("_", " ") if a else None
        from urllib.parse import unquote
        title = unquote(title) if title else None
        names = [x.strip() for x in name_cell.get_text("|", strip=True).split("|") if x.strip()]
        if len(names) > 1 and re.fullmatch(r"(?:[IVX]+(?: ?[EWNS])?|Main|East|West|North|South|Central)", names[1]):
            names = [names[0] + " " + names[1]] + names[2:]
        coord_txt = tds[5].get_text(" ", strip=True)
        m = re.search(r"([\d.]+)°N\s+([\d.]+)°E", coord_txt)
        lat, lon = (float(m.group(1)), float(m.group(2))) if m else (np.nan, np.nan)
        ctry_links = [x.get_text(strip=True) for x in tds[8].find_all("a")]
        ctry_txt = tds[8].get_text("|", strip=True)
        ctry = ctry_links or [c.strip() for c in re.split(r"[|,]", ctry_txt) if c.strip()]
        fa = tds[7].get_text(" ", strip=True)
        rows.append(dict(rank=int(re.sub(r"\D", "", tds[0].get_text()) or 0), wiki_title=title, name=names[0],
                         alt_names=names[1:], elevation_m=num(tds[2].get_text(" ")),
                         prominence_m=num(tds[3].get_text(" ")),
                         range=tds[4].get_text(" ", strip=True), lon=lon, lat=lat,
                         parent=tds[6].get_text(" ", strip=True).replace("— N/a", "") or None,
                         first_ascent_list=fa, countries_list=ctry))
    return pd.DataFrame(rows)


def infobox_first_ascent(title):
    import common
    common.TRIES_HTML = int(__import__("os").environ.get("NATURE_HTML_TRIES", "3"))
    try:
        html, _ = wiki_html(title)
    except Exception:  # noqa: BLE001
        return None
    soup = BeautifulSoup(html, "lxml")
    box = soup.find("table", class_=re.compile("infobox"))
    if not box:
        return None
    for tr in box.find_all("tr"):
        th = tr.find("th")
        if th and "first ascent" in th.get_text(" ", strip=True).lower():
            td = tr.find("td")
            if td:
                for sup in td.find_all("sup"):
                    sup.decompose()
                return re.sub(r"\s+", " ", td.get_text(" ", strip=True)).replace(" ,", ",").strip()
    return None


MONTHS = r"(?:January|February|March|April|May|June|July|August|September|October|November|December)"


def clean_fa(t):
    """Tidy an infobox 'First ascent' string (drop 'N years ago (date)', winter ascents, ranks...)."""
    if not t:
        return t
    t = re.sub(r"\d+ years? ago \(\s*[\d-]+\s*\)", "", t)
    t = re.sub(r"\[\s*[a-z]{2,3}\s*\]", "", t)
    t = re.sub(r"Ranked \w+", "", t)
    t = re.split(r"\(?\s*First winter|\(?\s*[Ww]inter ascent|;\s", t)[0]
    return re.sub(r"\s+", " ", t).strip(" ,;(")


def clean_climbers(t):
    if not t:
        return t
    t = clean_fa(t)
    t = re.split(r"\b" + MONTHS + r"\b\s+\d{4}", t)[0]
    t = re.sub(r"^\s*(?:\d{1,2}\s+)?(?:" + MONTHS + r"\s+)?(?:\d{1,2},?\s+)?\d{4}\s*(?:by\s+)?", "", t)
    t = re.sub(r"\s+on the \d{4} .*?expedition", "", t)
    return re.sub(r"\s+", " ", t).strip(" ,;:.") or None


def infobox_numbers(title):
    """(elevation_m, prominence_m) from the article infobox, or (nan, nan)."""
    try:
        html, _ = wiki_html(title)
    except Exception:  # noqa: BLE001
        return np.nan, np.nan
    soup = BeautifulSoup(html, "lxml")
    box = soup.find("table", class_=re.compile("infobox"))
    res = {"elevation": np.nan, "prominence": np.nan}
    if box:
        for sup in box.find_all("sup", class_=re.compile("reference")):
            sup.decompose()
        for tr in box.find_all("tr"):
            th, td = tr.find("th"), tr.find("td")
            if th and td:
                k = th.get_text(" ", strip=True).lower()
                for f in res:
                    if k.startswith(f) and np.isnan(res[f]):
                        res[f] = num(td.get_text(" ", strip=True))
    return res["elevation"], res["prominence"]


def infobox_coords(title):
    """lon/lat + elevation from REST summary/infobox for extra peaks."""
    from common import wiki_summary
    js = wiki_summary(title) or {}
    c = js.get("coordinates") or {}
    return c.get("lon"), c.get("lat"), js.get("title"), js.get("description")


def wikidata_enrich(qids):
    vals = " ".join(f"wd:{q}" for q in qids if q)
    q = f"""SELECT ?m ?elev ?prom ?rangeLabel ?countryLabel ?sl ?fadate ?partLabel ?coord WHERE {{
      VALUES ?m {{ {vals} }}
      ?m wikibase:sitelinks ?sl .
      OPTIONAL {{ ?m wdt:P625 ?coord . }}
      OPTIONAL {{ ?m p:P2044 ?es . ?es psn:P2044/wikibase:quantityAmount ?elev . ?es wikibase:rank ?er . FILTER(?er != wikibase:DeprecatedRank) }}
      OPTIONAL {{ ?m p:P2660 ?ps . ?ps psn:P2660/wikibase:quantityAmount ?prom . }}
      OPTIONAL {{ ?m wdt:P4552 ?range . }}
      OPTIONAL {{ ?m wdt:P17 ?country . }}
      OPTIONAL {{ ?m p:P793 ?ev . ?ev ps:P793 wd:Q1194369 . OPTIONAL {{ ?ev pq:P585 ?fadate }} OPTIONAL {{ ?ev pq:P710 ?part }} }}
      SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }}
    }}"""
    rows = sparql(q)
    out = {}
    for r in rows:
        k = r["m"].rsplit("/", 1)[-1]
        d = out.setdefault(k, dict(elev=set(), prom=set(), range=set(), country=set(), sl=int(r["sl"]),
                                   fadate=set(), part=set(), coord=set()))
        for f in ("elev", "prom"):
            if f in r:
                d[f].add(round(float(r[f]), 2))
        for f, src in (("range", "rangeLabel"), ("country", "countryLabel"), ("fadate", "fadate"), ("part", "partLabel"),
                       ("coord", "coord")):
            if src in r:
                d[f].add(r[src])
    return out


def main():
    df = parse_list()
    minlon, minlat, maxlon, maxlat = H.BBOX
    df = df[df.lon.between(minlon, maxlon) & df.lat.between(minlat, maxlat)].copy()
    df["kind"] = "peak"
    df["note"] = None
    ex = []
    for title, why in EXTRA:
        ex.append(dict(rank=np.nan, wiki_title=title, name=title.split(" (")[0], alt_names=[],
                       lon=np.nan, lat=np.nan, kind="notable_peak", note=why, first_ascent_list=None,
                       countries_list=[]))
    df = pd.concat([df, pd.DataFrame(ex)], ignore_index=True)
    tq = wiki_title_to_qid([t for t in df.wiki_title if t])
    df["wikidata"] = [tq.get(t, (None, None))[1] for t in df.wiki_title]
    wd = wikidata_enrich(df.wikidata.dropna().tolist())
    for i, r in df.iterrows():
        if pd.isna(r.lon) and r.wikidata in wd and wd[r.wikidata].get("coord"):
            lon, lat = re.findall(r"[-\d.]+", sorted(wd[r.wikidata]["coord"])[0])[:2]
            df.at[i, "lon"], df.at[i, "lat"] = float(lon), float(lat)
    print("missing coords:", df[df.lon.isna()].wiki_title.tolist())
    df = df[df.lon.notna()]

    recs = []
    seen_titles = set()
    df = df.sort_values("elevation_m", ascending=False, na_position="last")
    for _, r in df.iterrows():
        w = wd.get(r.wikidata, {})
        e = dict(r)
        e["sitelinks"] = w.get("sl", 0)
        welev = sorted(w.get("elev", []))
        e["elevation_wd_m"] = welev[len(welev) // 2] if welev else np.nan
        e["elevation_source"] = "wikipedia_highest_mountains"
        wprom = sorted(w.get("prom", []))
        if r.kind == "notable_peak":
            ie, ip = infobox_numbers(r.wiki_title)
            if not np.isnan(ie) and not np.isnan(e["elevation_wd_m"]) and abs(ie / e["elevation_wd_m"] - 1) > 0.3:
                ie = np.nan   # implausible parse
            e["elevation_m"], e["elevation_source"] = (ie, "wikipedia_infobox") if not np.isnan(ie) else \
                (e["elevation_wd_m"], "wikidata")
            e["prominence_m"] = ip if not np.isnan(ip) else (max(wprom) if wprom else np.nan)
        if pd.isna(e.get("elevation_m")):
            e["elevation_m"], e["elevation_source"] = e["elevation_wd_m"], "wikidata"
        if pd.isna(e.get("prominence_m")) and wprom:
            e["prominence_m"] = max(wprom)
        if r.kind == "notable_peak" or not e.get("range"):
            e["range"] = "; ".join(sorted(w.get("range", []))) or None
        e["range_wd"] = "; ".join(sorted(w.get("range", []))) or None
        cl = [c for c in r.countries_list if c in ISO] or sorted(w.get("country", []))
        e["countries"] = cl
        e["country"] = ", ".join(cl) if cl else None
        e["country_iso3"] = [ISO.get(c, c) for c in cl]
        # several list rows (e.g. Dhaulagiri II-VI, Saser Kangri II/III) link to one article: only the
        # highest row may use that article's infobox
        own_article = bool(r.wiki_title) and r.wiki_title not in seen_titles
        if r.wiki_title:
            seen_titles.add(r.wiki_title)
        fa_box = infobox_first_ascent(r.wiki_title) if own_article else None
        e["first_ascent"] = fa_box
        yr = None
        fl = str(r.first_ascent_list or "")
        if re.search(r"\b(1[89]\d\d|20\d\d)\b", fl):
            yr = int(re.search(r"\b(1[89]\d\d|20\d\d)\b", fl).group(1))
        elif fa_box and re.search(r"\b(1[89]\d\d|20\d\d)\b", fa_box):
            yr = int(re.search(r"\b(1[89]\d\d|20\d\d)\b", fa_box).group(1))
        elif w.get("fadate") and own_article:
            yr = int(sorted(w["fadate"])[0][:4])
        e["first_ascent_year"] = yr
        fbl = (fa_box or "").lower()
        if r.kind == "peak":
            e["unclimbed"] = bool(yr is None and (fl.strip().lower() in ("none", "unclimbed", "—", "-") or
                                                  "unclimbed" in fl.lower() or fbl.startswith(("unclimbed", "none"))))
        else:
            e["unclimbed"] = True if r.wiki_title in UNCLIMBED_NOTABLE else None
            if (e.get("elevation_m") or 0) < 4000 or r.wiki_title in UNCLIMBED_NOTABLE:
                e["first_ascent_year"] = None   # walk-up hills / pilgrim summits: 'first ascent' not meaningful
                fa_box = e["first_ascent"] = None
        # climbers: text after 'by' in infobox; fallback Wikidata participants
        climbers = None
        if fa_box:
            m = re.search(r"\bby\s+(.+)$", fa_box)
            climbers = m.group(1) if m else None
            m2 = re.match(r"^(.*?[A-Za-z].*?)\s+(?:in|on)\s+(?:\d{1,2} )?(?:[A-Z][a-z]+ )?\d{4}\b", fa_box)
            if climbers is None and m2:
                climbers = m2.group(1)
            if climbers is None and not re.fullmatch(r"[\d\s\w,]*\d{4}\s*", fa_box):
                climbers = re.sub(r"^.*?\b(1[89]\d\d|20\d\d)\b[\s,.;:]*", "", fa_box) or None
        if not climbers and w.get("part") and own_article:
            climbers = ", ".join(sorted(w["part"]))
        climbers = clean_climbers(climbers)
        if climbers and (climbers.lower() in ("unclimbed", "unknown", "none", "nan") or
                         climbers.count("(") != climbers.count(")")):
            climbers = None
        e["first_ascensionists"] = (climbers[:200] if climbers else None)
        e["first_ascent"] = clean_fa(e["first_ascent"])
        recs.append(e)
    out = pd.DataFrame(recs)

    # hex + dispute context
    out["hex_id"] = H.lonlat_to_hex(out.lon.values, out.lat.values)
    g = H.load_grid().set_index("hex_id")
    disputes = {d["dispute_id"]: d for d in json.load(open(H.INTERIM / "grid" / "disputes.json"))}
    out["admin_hex"] = [g.admin.get(h) if h else None for h in out.hex_id]
    out["in_scope_hex"] = [bool(g.in_scope.get(h)) if h else False for h in out.hex_id]
    dn = []
    for h in out.hex_id:
        di = g.dispute_id.get(h) if h else None
        if di and di in disputes:
            d = disputes[di]
            dn.append(f"In {d['name']} ({d['note']})")
        else:
            dn.append(None)
    out["disputed_note"] = dn
    for i, r in out.iterrows():
        if r["name"] in DISPUTE_OVERRIDE:
            out.at[i, "disputed_note"] = DISPUTE_OVERRIDE[r["name"]]
        elif isinstance(r.disputed_note, str) and ("Shaksgam" in r.disputed_note or "Gilgit" in r.disputed_note) and \
                "China" in str(r.country) and "Pakistan" in str(r.country):
            out.at[i, "disputed_note"] = KARAKORAM_BORDER
        elif isinstance(r.disputed_note, str) and "Siachen" in r.disputed_note:
            out.at[i, "disputed_note"] = r.disputed_note + "; under Indian control since 1984"
    out = out[out.hex_id.notna()].copy()
    # K2 / Broad Peak / Gasherbrums sit on the Gilgit-Baltistan / Xinjiang (Shaksgam) line
    out["region_group"] = np.select(
        [out.lon < 72.5, out.range.fillna("").str.contains("Karakoram"),
         out.range.fillna("").str.contains("Hindu Kush|Pamir|Kongur|Muztagh Ata", regex=True)],
        ["Hindu Kush / Pamir", "Karakoram", "Hindu Kush / Pamir"], default="Himalaya")
    out.loc[out.range.fillna("").str.contains("Hindu Kush"), "region_group"] = "Hindu Kush"
    out.loc[out.range.fillna("").str.contains("Pamir|Kongur|Muztagh", regex=True), "region_group"] = "Pamir"
    out.loc[out.range.fillna("").str.contains("Daxue|Hengduan|Minya", regex=True), "region_group"] = "Hengduan"
    out.loc[out.kind == "notable_peak", "region_group"] = "Notable lower summit"
    out = out.sort_values(["kind", "elevation_m"], ascending=[False, False]).reset_index(drop=True)
    out.loc[out["rank"] == 0, "rank"] = np.nan
    print("no QID:", out[out.wikidata.isna()].wiki_title.tolist())
    out["id"] = ["peak_" + (q if isinstance(q, str) else f"x{i}") for i, q in enumerate(out.wikidata)]
    out["sources"] = [["wikipedia_highest_mountains", "wikipedia_peak_articles", "wikidata"] if k == "peak"
                      else ["wikipedia_peak_articles", "wikidata"] for k in out.kind]
    cols = ["id", "name", "kind", "lon", "lat", "hex_id", "rank", "elevation_m", "elevation_source", "elevation_wd_m", "prominence_m",
            "range", "range_wd", "region_group", "parent", "first_ascent_year", "first_ascensionists", "first_ascent",
            "unclimbed", "country", "country_iso3", "admin_hex", "in_scope_hex", "disputed_note", "alt_names", "note",
            "wiki_title", "wikidata", "sitelinks", "sources"]
    out = out[cols]
    for c in ("alt_names", "country_iso3", "sources"):
        out[c] = out[c].apply(lambda v: json.dumps(list(v) if v is not None else [], ensure_ascii=False))
    out["rank"] = out["rank"].astype("Int64")
    out["first_ascent_year"] = out["first_ascent_year"].astype("Int64")
    out.to_parquet(OUT / "points_peaks.parquet", index=False)
    print(len(out), "peaks;", (out.kind == "peak").sum(), "from list")
    print(out[["name", "elevation_m", "prominence_m", "range", "first_ascent_year", "first_ascensionists",
               "country", "disputed_note", "hex_id"]].head(15).to_string())


if __name__ == "__main__":
    main()
