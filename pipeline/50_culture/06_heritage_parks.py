"""Monuments (heritage designations P1435), museums, national parks / tiger reserves / sanctuaries."""
from cult import *

DESIG = {  # P1435 value -> short tag
    "Q17047513": "MNI",                 # Monument of National Importance (ASI, India)
    "Q17047640": "state_protected",     # State Protected Monument (India)
    "Q9259": "WHS", "Q43113623": "WHS_component",
    "Q1459900": "WHS_tentative", "Q38080272": "portuguese_heritage",
}
SKIP_DESIG = {"Q19683138", "Q16024238"}  # Ramsar site, Memory of the World (not monuments)
HERITAGE_CLASSES = {  # extra protected-heritage-like classes for countries without a designation register in WD
    "Q839954": "archaeological_site", "Q1785071": "fort", "Q16560": "palace", "Q381885": "tomb",
    "Q162875": "mausoleum", "Q4989906": "monument", "Q109607": "ruins", "Q1473950": "stepwell",
    "Q15661340": "ancient_city", "Q1081138": "historic_site", "Q5739200": "heritage_structure",
    "Q76505233": "archaeological_site", "Q57821": "fortification", "Q57831": "fortress", "Q744099": "hillfort",
    "Q82117": "city_gate", "Q1640824": "inscription", "Q3042249": "dzong", "Q1052869": "dzong",
}
PARK_DIRECT = {"Q46169": "national_park", "Q5533772": "tiger_reserve", "Q1377575": "wildlife_sanctuary",
               "Q2714144": "bird_sanctuary", "Q158454": "biosphere_reserve", "Q179049": "nature_reserve",
               "Q473972": "protected_area", "Q1071482": "national_park", "Q93872398": "wildlife_sanctuary",
               "Q19311633": "wildlife_sanctuary", "Q2616791": "urban_park"}


def monuments():
    out = []
    for iso, q in COUNTRIES.items():
        df = sparql(f"mon_designated_{iso}", """
SELECT ?item ?label ?mul ?des ?coord ?sl ?cls WHERE {
  ?item wdt:P17 wd:%s ; wdt:P1435 ?des ; wdt:P625 ?coord ; wikibase:sitelinks ?sl .
  OPTIONAL { ?item wdt:P31 ?cls }
  OPTIONAL { ?item rdfs:label ?label FILTER(lang(?label)="en") }
  OPTIONAL { ?item rdfs:label ?mul FILTER(lang(?mul)="mul") }
}""" % q)
        df["country"] = iso
        out.append(df)
    d = pd.concat(out, ignore_index=True)
    d["label"] = d["label"].fillna(d["mul"])
    d = d[~d["des"].isin(SKIP_DESIG)]
    d = agg_first(d.drop(columns=["mul"]), list_cols=("des", "cls"))
    d["designations"] = d["des"].map(lambda s: "; ".join(DESIG.get(x, x) for x in s.split("; ")))
    d["src"] = "designation"
    # class-based heritage for all countries (sitelinks >= 1 to avoid stubs)
    c = items_by_class("mon_class", list(HERITAGE_CLASSES), min_sl=1)
    c = agg_first(c, list_cols=("cls",))
    c = c[~c["item"].isin(d["item"])]
    c["designations"] = ""; c["src"] = "class"
    allr = pd.concat([d, c], ignore_index=True)
    dl = labels("mon_designation_labels", [x for s in allr["des"].dropna() for x in s.split("; ") if x not in DESIG])
    allr["designations"] = allr["designations"].map(lambda s: "; ".join(dl.get(x, x) if x.startswith("Q") else x for x in s.split("; ")) if s else "")
    allr["heritage_type"] = allr["cls"].map(lambda s: next((HERITAGE_CLASSES[x] for x in (s or "").split("; ") if x in HERITAGE_CLASSES), None))
    allr = add_lonlat(allr)
    allr = to_hex(allr)
    allr = allr[allr["in_scope"]]
    allr["sitelinks"] = allr["sl"].astype(int)
    o = pd.DataFrame({
        "id": "mon_" + allr["item"], "name": allr["label"].fillna(allr["item"]), "kind": "monument",
        "lon": allr["lon"], "lat": allr["lat"], "hex_id": allr["hex_id"], "wikidata": allr["item"],
        "sitelinks": allr["sitelinks"], "designations": allr["designations"],
        "is_mni": allr["designations"].str.contains("MNI"), "is_state_protected": allr["designations"].str.contains("state_protected"),
        "heritage_type": allr["heritage_type"], "country": allr["country"], "source": allr["src"],
    }).sort_values("sitelinks", ascending=False)
    save(o, "points_monuments.parquet")
    print(o.groupby(["country", "source"]).size())
    print("MNI:", int(o.is_mni.sum()), "state protected:", int(o.is_state_protected.sum()))


def museums():
    clos = subclass_closure("museum_class_closure", {"Q33506": "museum"}).drop_duplicates("cls")
    d = items_by_class("museum_items", clos["cls"].tolist(), extra_select="?visitors ?inception",
                       extra_where="""OPTIONAL { ?item wdt:P1174 ?visitors }
  OPTIONAL { ?item wdt:P571 ?inception }""", chunk=3000)
    d["inception"] = d["inception"].map(year_of)
    d = agg_first(d, list_cols=("cls",), max_cols=("visitors", "inception"))
    d = add_lonlat(d); d = to_hex(d); d = d[d["in_scope"]]
    cl = labels("museum_class_labels", {x for s in d["cls"] for x in s.split("; ")})
    o = pd.DataFrame({
        "id": "mus_" + d["item"], "name": d["label"].fillna(d["item"]), "kind": "museum",
        "lon": d["lon"], "lat": d["lat"], "hex_id": d["hex_id"], "wikidata": d["item"],
        "sitelinks": d["sl"].astype(int), "museum_type": d["cls"].map(lambda s: "; ".join(cl.get(x, x) or x for x in s.split("; "))),
        "visitors_per_year": pd.to_numeric(d["visitors"], errors="coerce"),
        "founded": pd.to_numeric(d["inception"], errors="coerce"), "country": d["country"],
    }).sort_values("sitelinks", ascending=False)
    save(o, "points_museums.parquet")
    print(o[["name", "sitelinks", "visitors_per_year"]].head(10).to_string())


def parks():
    clos = subclass_closure("park_class_closure", {"Q46169": "national_park", "Q5533772": "tiger_reserve",
                                                   "Q1377575": "wildlife_sanctuary"}).drop_duplicates("cls")
    cls_kind = dict(zip(clos["cls"], clos["tag"]))
    for k, v in PARK_DIRECT.items():
        cls_kind.setdefault(k, v)
    d = items_by_class("park_items_v2", list(cls_kind), extra_select="?area ?areaunit ?inception ?visitors ?wdpa ?iucn",
                       extra_where="""OPTIONAL { ?item p:P2046/psv:P2046 [ wikibase:quantityAmount ?area ; wikibase:quantityUnit ?areaunit ] }
  OPTIONAL { ?item wdt:P571 ?inception }
  OPTIONAL { ?item wdt:P1174 ?visitors }
  OPTIONAL { ?item wdt:P809 ?wdpa }
  OPTIONAL { ?item wdt:P814 ?iucn }""", chunk=3000)
    d["kindtag"] = d["cls"].map(cls_kind)
    # area -> km2 (Wikidata areas come in km2, hectares, m2, acres, square miles)
    UNIT_KM2 = {"Q712226": 1.0, "Q35852": 0.01, "Q25343": 1e-6, "Q81292": 0.00404686, "Q232291": 2.58999, "Q1371371": 1.0}
    d["area"] = pd.to_numeric(d["area"], errors="coerce") * d["areaunit"].map(lambda u: UNIT_KM2.get(u, np.nan) if isinstance(u, str) else np.nan)
    d["inception"] = d["inception"].map(year_of)
    prio = ["tiger_reserve", "national_park", "wildlife_sanctuary", "bird_sanctuary", "biosphere_reserve",
            "nature_reserve", "protected_area", "urban_park"]
    d = agg_first(d, list_cols=("cls", "kindtag", "wdpa", "iucn"), max_cols=("area", "visitors", "inception"))
    d = d.drop(columns=["areaunit"])
    d["park_type"] = d["kindtag"].map(lambda s: next((p for p in prio if p in s.split("; ")), s.split("; ")[0]))
    d["is_tiger_reserve"] = d["kindtag"].str.contains("tiger_reserve") | d["label"].fillna("").str.contains("Tiger Reserve")
    d = d[d["park_type"] != "urban_park"]
    d = add_lonlat(d); d = to_hex(d); d = d[d["in_scope"]]
    il = labels("park_iucn_labels", {x for s in d["iucn"] for x in s.split("; ") if x})
    o = pd.DataFrame({
        "id": "park_" + d["item"], "name": d["label"].fillna(d["item"]), "kind": d["park_type"],
        "lon": d["lon"], "lat": d["lat"], "hex_id": d["hex_id"], "wikidata": d["item"],
        "sitelinks": d["sl"].astype(int), "area_km2": pd.to_numeric(d["area"], errors="coerce"),
        "established": pd.to_numeric(d["inception"], errors="coerce"),
        "visitors_per_year": pd.to_numeric(d["visitors"], errors="coerce"),
        "is_tiger_reserve": d["is_tiger_reserve"], "wdpa_id": d["wdpa"],
        "iucn_category": d["iucn"].map(lambda s: "; ".join(il.get(x, x) for x in s.split("; ") if x)),
        "country": d["country"],
    }).sort_values("sitelinks", ascending=False)
    save(o, "points_parks.parquet")
    print(o.groupby(["country", "kind"]).size())
    print(o[["name", "kind", "sitelinks", "area_km2", "established", "visitors_per_year"]].head(15).to_string())


if __name__ == "__main__":
    import sys as _s
    which = _s.argv[1:] or ["monuments", "museums", "parks"]
    for w in which:
        globals()[w]()
