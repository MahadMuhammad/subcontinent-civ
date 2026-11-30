"""World Heritage Sites in the 7 countries (Wikidata P1435=Q9259, P757 WHS id)."""
from cult import *

# All World Heritage Site items worldwide (~2k rows; small), filtered locally by
# country (P17) or by main coordinate falling in an in-scope hex.
Q = """
SELECT ?item ?itemLabel ?mulLabel ?country ?whs ?coord ?sl ?start ?crit ?desc WHERE {
  ?item p:P1435 ?st . ?st ps:P1435 wd:Q9259 .
  OPTIONAL { ?st pq:P580 ?start }
  OPTIONAL { ?item wdt:P17 ?country }
  OPTIONAL { ?item wdt:P625 ?coord }
  OPTIONAL { ?item wdt:P757 ?whs }
  OPTIONAL { ?item wdt:P2614 ?crit }
  ?item wikibase:sitelinks ?sl .
  OPTIONAL { ?item schema:description ?desc FILTER(lang(?desc)="en") }
  OPTIONAL { ?item rdfs:label ?itemLabel FILTER(lang(?itemLabel)="en") }
  OPTIONAL { ?item rdfs:label ?mulLabel FILTER(lang(?mulLabel)="mul") }
}
"""


def main():
    df = sparql("whs_items", Q)
    df["country"] = df["country"].map(lambda q: QID2ISO.get(q, "other") if isinstance(q, str) else None)
    df = agg_first(df, list_cols=("country", "crit", "whs"), max_cols=("sl",))
    # keep the main inscribed property: WHS id without a component suffix
    df["whs_id"] = df["whs"].map(lambda s: next((x for x in s.split("; ") if re.fullmatch(r"\d+(bis|ter|quater|rev)?", x)), None) if s else None)
    comp = df[df["whs_id"].isna()].copy()
    df = df[df["whs_id"].notna()].copy()
    df["itemLabel"] = df["itemLabel"].fillna(df["mulLabel"])
    # main item without coordinates (e.g. Mountain Railways of India): use first component's
    comp = add_lonlat(comp)
    comp["base"] = comp["whs"].str.extract(r"^(\d+)")[0]
    comp = comp[comp.lon.notna()].sort_values("whs")
    first_comp = comp.drop_duplicates("base").set_index("base")
    base = df["whs_id"].str.extract(r"^(\d+)")[0]
    miss = df["coord"].isna() & base.isin(first_comp.index)
    df.loc[miss, "coord"] = base[miss].map(first_comp["coord"])
    # still missing: take a component linked by P361 (part of) / P527 (has part)
    pc = sparql("whs_component_coords", """
SELECT ?item ?part ?pcoord ?pwhs WHERE {
  ?item wdt:P1435 wd:Q9259 . FILTER NOT EXISTS { ?item wdt:P625 [] }
  { ?part wdt:P361 ?item } UNION { ?item wdt:P527 ?part }
  ?part wdt:P625 ?pcoord . OPTIONAL { ?part wdt:P757 ?pwhs }
}""")
    if len(pc):
        pc = pc.sort_values(["item", "pwhs"]).drop_duplicates("item").set_index("item")
        m2 = df["coord"].isna() & df["item"].isin(pc.index)
        df.loc[m2, "coord"] = df.loc[m2, "item"].map(pc["pcoord"])
    # criteria -> category
    crit_lab = sparql("whs_criteria_labels", """SELECT ?item ?l WHERE { ?x wdt:P1435 wd:Q9259 ; wdt:P2614 ?item . ?item rdfs:label ?l FILTER(lang(?l)="en") }""")
    cl = dict(zip(crit_lab["item"], crit_lab["l"]))
    def cat(s):
        labs = [cl.get(x, "") for x in (s or "").split("; ") if x]
        roman = [re.search(r"\(([ivx]+)\)", l) for l in labs]
        roman = [m.group(1) for m in roman if m]
        nat = {"vii", "viii", "ix", "x"}
        has_n = any(r in nat for r in roman); has_c = any(r not in nat for r in roman)
        return "mixed" if has_n and has_c else "natural" if has_n else "cultural" if has_c else None
    df["category"] = df["crit"].map(cat)
    df["criteria"] = df["crit"].map(lambda s: ",".join(sorted(re.search(r"\(([ivx]+)\)", cl.get(x, "")).group(1) for x in (s or "").split("; ") if re.search(r"\(([ivx]+)\)", cl.get(x, "")))) if s else None)
    df["year_inscribed"] = df["start"].map(year_of)
    df = add_lonlat(df)
    # duplicates: same WHS id on several items (rare) -> keep most sitelinks
    df["sitelinks"] = df["sl"].astype(int)
    # documented overrides: transnational site whose Wikidata coordinate is outside the region
    # -> its Indian component (Capitol Complex, Chandigarh); missing inscription-year qualifiers
    m = df["whs_id"] == "1321rev"
    df.loc[m, ["lon", "lat"]] = [76.8053, 30.7590]
    for wid, yr in {"252": 1983, "1513": 2016}.items():
        df.loc[(df["whs_id"] == wid) & df["year_inscribed"].isna(), "year_inscribed"] = yr
    df = df.sort_values("sitelinks", ascending=False).drop_duplicates("whs_id")
    df = to_hex(df, keep_outside=True)
    # keep sites in the 7 countries (by P17) or whose main coordinate falls in an in-scope hex
    df = df[df["country"].fillna("").str.contains("|".join(COUNTRIES), regex=True) | df["in_scope"]]
    df["country"] = df["country"].fillna("").str.replace("other", "").str.strip("; ")
    df["country"] = df["country"].where(df["country"] != "", df["admin"])
    out = pd.DataFrame({
        "id": "whs_" + df["whs_id"], "name": df["itemLabel"], "kind": "world_heritage_site",
        "lon": df["lon"], "lat": df["lat"], "hex_id": df["hex_id"], "wikidata": df["item"],
        "sitelinks": df["sitelinks"], "whs_id": df["whs_id"], "category": df["category"],
        "criteria": df["criteria"], "year_inscribed": df["year_inscribed"],
        "countries": df["country"], "description": df["desc"], "in_scope": df["in_scope"],
    }).sort_values("sitelinks", ascending=False)
    save(out, "points_whs.parquet")
    print(out.groupby("countries").size())
    print(out[["name", "category", "year_inscribed", "sitelinks", "hex_id"]].head(60).to_string())
    print("items without main WHS id (components):", len(comp))
    print(out[out.category.isna() | out.hex_id.isna()][["name", "whs_id", "lon", "lat"]])


if __name__ == "__main__":
    main()
