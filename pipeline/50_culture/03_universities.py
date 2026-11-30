"""Universities & research institutions: OpenAlex institutions (research output) joined with
Wikidata higher-education institutions (founding year P571, students P2196).

Outputs points_universities.parquet. Per-hex science sums are built in 99_hex_and_wonders.py.
"""
from cult import *
from fetch_openalex import fetch_country, CCS

OA_ISO = {"IN": "IND", "PK": "PAK", "BD": "BGD", "NP": "NPL", "LK": "LKA", "BT": "BTN", "MV": "MDV"}
BASES = {"Q38723": "higher_education", "Q31855": "research_institute"}


def openalex():
    rows = []
    for cc in CCS:
        for r in fetch_country(cc):
            g = r.get("geo") or {}
            ids = r.get("ids") or {}
            wd = ids.get("wikidata")
            rows.append({
                "openalex": r["id"].rsplit("/", 1)[1], "oa_name": r["display_name"], "oa_type": r.get("type"),
                "ror": (r.get("ror") or "").replace("https://ror.org/", "") or None,
                "wikidata": (re.search(r"Q\d+", wd).group(0) if wd and re.search(r"Q\d+", wd) else None),
                "works_count": r.get("works_count"), "cited_by_count": r.get("cited_by_count"),
                "h_index": (r.get("summary_stats") or {}).get("h_index"),
                "lon": g.get("longitude"), "lat": g.get("latitude"), "city": g.get("city"),
                "country": OA_ISO[cc], "acronym": ";".join(r.get("display_name_acronyms") or []),
                "lineage": [x.rsplit("/", 1)[1] for x in (r.get("lineage") or [])],
            })
    oa = pd.DataFrame(rows)
    ids = set(oa["openalex"])
    # top-level = no ancestor (other than itself) present in this country set -> use for sums
    oa["has_parent"] = oa.apply(lambda r: any(x != r.openalex and x in ids for x in r.lineage), axis=1)
    oa["lineage"] = oa["lineage"].map(lambda l: ";".join(l))
    return oa


def wikidata():
    clos = subclass_closure("univ_class_closure", BASES)
    clos = clos.drop_duplicates("cls")
    # Wikidata has some bad subclass links (e.g. "Government Girls Primary School" under HEI);
    # drop classes whose label names a school level below higher education.
    cl = labels("univ_class_labels", clos["cls"])
    junk = clos["cls"].map(lambda c: bool(re.search(r"(primary|secondary|elementary|middle|high|girls|boys|nursery|kindergarten|pre-?school|madrasa)", (cl.get(c) or ""), re.I)))
    clos = clos[~junk]
    df = items_by_class("univ_items", clos["cls"].tolist(), extra_select="?inception ?students ?ror ?short",
                        extra_where="""OPTIONAL { ?item wdt:P571 ?inception }
  OPTIONAL { ?item wdt:P2196 ?students }
  OPTIONAL { ?item wdt:P6782 ?ror }
  OPTIONAL { ?item wdt:P1813 ?short FILTER(lang(?short)="en") }""", chunk=3000)
    df["cls_tag"] = df["cls"].map(dict(zip(clos["cls"], clos["tag"])))
    df["students"] = pd.to_numeric(df["students"], errors="coerce")
    df["inception"] = df["inception"].map(year_of)
    df = agg_first(df, list_cols=("cls", "cls_tag"), max_cols=("students",))
    df["inception"] = pd.to_numeric(df["inception"], errors="coerce")
    df = add_lonlat(df)
    df["sl"] = df["sl"].astype(int)
    return df


def main():
    oa = openalex()
    print("OpenAlex:", len(oa), oa.groupby("country").size().to_dict())
    wd = wikidata()
    print("Wikidata HEIs:", len(wd), wd.groupby("country").size().to_dict())
    # join on wikidata QID, then on ROR
    wdk = wd.set_index("item")
    m = oa.merge(wd.rename(columns={"item": "wikidata", "lon": "wd_lon", "lat": "wd_lat", "country": "wd_country"}),
                 on="wikidata", how="left", suffixes=("", "_wd"))
    m = m.drop_duplicates("openalex")
    by_ror = wd.dropna(subset=["ror"]).drop_duplicates("ror").set_index("ror")
    nomatch = m["label"].isna() & m["ror"].isin(by_ror.index)
    for c_src, c_dst in [("item", "wikidata"), ("label", "label"), ("inception", "inception"), ("students", "students"),
                         ("sl", "sl"), ("cls", "cls"), ("lon", "wd_lon"), ("lat", "wd_lat")]:
        m.loc[nomatch, c_dst] = m.loc[nomatch, "ror"].map(by_ror[c_src]) if c_src != "item" else m.loc[nomatch, "ror"].map(by_ror.reset_index().set_index("ror")["item"])
    # prefer Wikidata coordinates (campus) over OpenAlex (city centroid) when present
    m["coord_source"] = np.where(m["wd_lon"].notna(), "wikidata", "openalex")
    m["lon"] = m["wd_lon"].fillna(m["lon"]); m["lat"] = m["wd_lat"].fillna(m["lat"])
    m["source"] = np.where(m["label"].notna(), "openalex+wikidata", "openalex")
    used = set(m["wikidata"].dropna())
    rest = wd[~wd["item"].isin(used)].copy()
    rest = rest.rename(columns={"item": "wikidata"})
    rest["source"] = "wikidata"; rest["coord_source"] = "wikidata"
    allr = pd.concat([m, rest], ignore_index=True)
    allr["name"] = allr["oa_name"].fillna(allr["label"]).fillna(allr["wikidata"])
    allr = to_hex(allr)
    allr["sitelinks"] = pd.to_numeric(allr["sl"], errors="coerce").fillna(0).astype(int)

    def kind(r):
        t = r.oa_type if isinstance(r.oa_type, str) else None
        tags = r.cls_tag if isinstance(r.cls_tag, str) else ""
        n = str(r["name"] or "").lower()
        if t == "education" or "higher_education" in tags:
            return "university" if re.search(r"universit|institute|iit|iisc|iiser|nit |aiims|vidyapeeth|vishwavidyalaya|academy|school of|centre for|center for", n) or "Q3918" in str(r.cls) else "college"
        if t in ("facility", "government", "nonprofit", "archive") or "research_institute" in tags:
            return "research_institute"
        if t == "healthcare":
            return "hospital"
        if t == "company":
            return "company_rd"
        return t or "other"
    allr["kind"] = allr.apply(kind, axis=1)
    allr["id"] = np.where(allr["openalex"].notna(), "oa_" + allr["openalex"].astype(str), "wd_" + allr["wikidata"].astype(str))
    out = allr[["id", "name", "kind", "lon", "lat", "hex_id", "wikidata", "sitelinks", "openalex", "ror", "oa_type",
                "works_count", "cited_by_count", "h_index", "has_parent", "inception", "students", "acronym",
                "city", "country", "source", "coord_source", "in_scope"]].copy()
    out = out.rename(columns={"inception": "founded"})
    out["has_parent"] = out["has_parent"].fillna(False).astype(bool)
    for c in ("works_count", "cited_by_count", "h_index", "founded", "students"):
        out[c] = pd.to_numeric(out[c], errors="coerce")
    out = out.sort_values(["works_count", "sitelinks"], ascending=False)
    out["rank_works"] = out["works_count"].rank(ascending=False, method="min")
    save(out, "points_universities.parquet")
    print(out.groupby(["kind"]).size())
    print(out[["name", "kind", "works_count", "cited_by_count", "founded", "students", "sitelinks", "hex_id"]].head(40).to_string())


if __name__ == "__main__":
    main()
