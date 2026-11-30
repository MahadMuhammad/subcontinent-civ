"""Natural wonders: 7000 m+ peaks (global elevation query, clipped to the grid), other mountains,
glaciers, lakes, waterfalls, deserts, beaches, caves, plus curated canonical natural features."""
from cult import *

Q_PEAKS = """
SELECT ?item ?label ?coord ?elev ?sl ?country ?prom ?pcls WHERE {
  SERVICE wikibase:box { ?item wdt:P625 ?coord .
    bd:serviceParam wikibase:cornerSouthWest "Point(66 26)"^^<http://www.opengis.net/ont/geosparql#wktLiteral> .
    bd:serviceParam wikibase:cornerNorthEast "Point(98 38)"^^<http://www.opengis.net/ont/geosparql#wktLiteral> . }
  ?item p:P2044 ?es . ?es psv:P2044 ?ev . ?ev wikibase:quantityAmount ?elev ; wikibase:quantityUnit wd:Q11573 .
  FILTER(?elev >= 7000 && ?elev < 9000)
  ?item wikibase:sitelinks ?sl .
  OPTIONAL { ?item wdt:P17 ?country }
  OPTIONAL { ?item wdt:P2660 ?prom }
  OPTIONAL { ?item wdt:P31 ?pcls }
  OPTIONAL { ?item rdfs:label ?label FILTER(lang(?label)="en") }
}"""

BASES = {  # base class -> kind (subclass closure)
    "Q35666": "glacier", "Q23397": "lake", "Q34038": "waterfall", "Q8514": "desert",
    "Q40080": "beach", "Q35509": "cave",
}
DIRECT = {"Q8502": "mountain", "Q207326": "mountain", "Q54050": "mountain", "Q8072": "volcano",
          "Q1061151": "mountain", "Q133056": "mountain_pass", "Q39816": "valley", "Q75520": "plateau",
          "Q170321": "wetland", "Q187223": "lake", "Q150784": "canyon", "Q190429": "canyon",
          "Q23442": "island", "Q42523": "atoll", "Q46831": "mountain_range"}

CURATED = [  # (enwiki title, kind)
    ("Sundarbans", "mangrove_forest"), ("Thar Desert", "desert"), ("Cholistan Desert", "desert"),
    ("Rann of Kutch", "salt_marsh"), ("Thal Desert", "desert"), ("Kharan Desert", "desert"),
    ("Dal Lake", "lake"), ("Pangong Tso", "lake"), ("Chilika Lake", "lake"), ("Loktak Lake", "lake"),
    ("Wular Lake", "lake"), ("Phewa Lake", "lake"), ("Rara Lake", "lake"), ("Tilicho Lake", "lake"),
    ("Lake Saiful Muluk", "lake"), ("Attabad Lake", "lake"), ("Manchar Lake", "lake"), ("Gosaikunda", "lake"),
    ("Gurudongmar Lake", "lake"), ("Tso Moriri", "lake"), ("Lonar Lake", "lake"), ("Vembanad", "lake"),
    ("Kaptai Lake", "lake"), ("Hamun-i-Mashkel", "lake"), ("Sambhar Salt Lake", "lake"),
    ("Jog Falls", "waterfall"), ("Dudhsagar Falls", "waterfall"), ("Athirappilly Falls", "waterfall"),
    ("Nohkalikai Falls", "waterfall"), ("Hogenakkal Falls", "waterfall"), ("Chitrakote Falls", "waterfall"),
    ("Kunchikal Falls", "waterfall"), ("Bambarakanda Falls", "waterfall"), ("Dunhinda Falls", "waterfall"),
    ("Siachen Glacier", "glacier"), ("Baltoro Glacier", "glacier"), ("Gangotri Glacier", "glacier"),
    ("Biafo Glacier", "glacier"), ("Batura Glacier", "glacier"), ("Khumbu Glacier", "glacier"),
    ("Zemu Glacier", "glacier"), ("Hispar Glacier", "glacier"), ("Pindari Glacier", "glacier"),
    ("Valley of Flowers National Park", "valley"), ("Deosai National Park", "plateau"), ("Fairy Meadows", "meadow"),
    ("Khewra Salt Mine", "mine"), ("Belum Caves", "cave"), ("Borra Caves", "cave"), ("Mawsmai Cave", "cave"),
    ("Krem Liat Prah", "cave"), ("Siju Cave", "cave"),
    ("Cox's Bazar Beach", "beach"), ("Radhanagar Beach", "beach"), ("Marina Beach", "beach"),
    ("Varkala Beach", "beach"), ("Unawatuna", "beach"), ("Kuakata", "beach"), ("Juhu Beach", "beach"),
    ("Adam's Bridge", "shoal"), ("Living root bridge", "living_bridge"), ("Marble Rocks", "gorge"),
    ("Gandikota", "gorge"), ("Kali Gandaki Gorge", "gorge"), ("Hunza Valley", "valley"), ("Kashmir Valley", "valley"),
    ("Spiti Valley", "valley"), ("Kaas Plateau", "plateau"), ("Barren Island", "volcano"),
    ("Horton Plains National Park", "plateau"), ("Saint Martin's Island", "island"), ("Baa Atoll", "atoll"),
    ("Majuli", "river_island"), ("Western Ghats", "mountain_range"), ("Nilgiri Mountains", "mountain_range"),
    ("Karakoram", "mountain_range"), ("Hindu Kush", "mountain_range"), ("Anamudi", "mountain"),
    ("Pidurutalagala", "mountain"), ("Adam's Peak", "mountain"), ("Tirich Mir", "mountain"),
    ("Mount Everest", "mountain"), ("K2", "mountain"), ("Kangchenjunga", "mountain"), ("Nanga Parbat", "mountain"),
    ("Nanda Devi", "mountain"), ("Rakaposhi", "mountain"), ("Gangkhar Puensum", "mountain"),
    ("Machapuchare", "mountain"), ("Ama Dablam", "mountain"), ("Khyber Pass", "mountain_pass"),
    ("Khardung La", "mountain_pass"), ("Rohtang Pass", "mountain_pass"), ("Khunjerab Pass", "mountain_pass"),
    ("Nathu La", "mountain_pass"), ("Bolan Pass", "mountain_pass"), ("Zoji La", "mountain_pass"),
    ("Cherrapunji", "rainiest_place"), ("Mawsynram", "rainiest_place"), ("Great Rann of Kutch", "salt_marsh"),
    ("Hingol National Park", "park"), ("Princess of Hope", "rock_formation"), ("Sigiriya", "rock_formation"),
    ("Mount Abu", "mountain"), ("Doddabetta", "mountain"), ("Saramati", "mountain"), ("Keokradong", "mountain"),
]


def main():
    peaks = sparql("nat_peaks_7000m", Q_PEAKS)
    peaks["elev"] = peaks["elev"].astype(float)
    peaks["country"] = peaks["country"].map(lambda q: QID2ISO.get(q, "other") if q else None)
    peaks = agg_first(peaks, list_cols=("country", "pcls"), max_cols=("elev", "prom", "sl"))
    # keep only summits (drop ranges, massifs, events, glaciers that carry an elevation)
    pl = labels("nat_peak_class_labels", {x for s in peaks["pcls"] for x in s.split("; ") if x})
    peaks["pcls_lab"] = peaks["pcls"].map(lambda s: "; ".join(pl.get(x, x) for x in s.split("; ") if x))
    ok = peaks["pcls_lab"].str.contains(r"mountain|summit|peak|volcano|hill", case=False) & \
        ~peaks["pcls_lab"].str.contains(r"range|massif|event|disaster|landing|expedition|glacier|mountain system|region", case=False)
    print("dropped non-summit 7000m items:", peaks.loc[~ok, "label"].tolist()[:30])
    peaks = peaks[ok].drop(columns=["pcls"])
    peaks["kind"] = "peak_7000m"; peaks["cls"] = ""
    print("7000m+ peaks worldwide:", len(peaks))

    clos = subclass_closure("nat_class_closure", BASES).drop_duplicates("cls")
    cls_kind = dict(zip(clos["cls"], clos["tag"])); cls_kind.update(DIRECT)
    feats = items_by_class("nat_items", list(cls_kind), extra_select="?elev ?area ?height",
                           extra_where="""OPTIONAL { ?item wdt:P2044 ?elev }
  OPTIONAL { ?item wdt:P2046 ?area }
  OPTIONAL { ?item wdt:P2048 ?height }""", chunk=3000)
    feats["kind"] = feats["cls"].map(cls_kind)
    feats = agg_first(feats, list_cols=("cls", "kind", "country"), max_cols=("elev", "area", "height", "sl"))
    feats["kind"] = feats["kind"].map(lambda s: s.split("; ")[0])

    t2q = enwiki_titles_to_qids([c[0] for c in CURATED], "nat_curated_titles")
    print("curated unresolved:", [t for t, q in t2q.items() if not q])
    cur = pd.DataFrame([(t2q[t], k) for t, k in CURATED if t2q.get(t)], columns=["item", "ckind"]).drop_duplicates("item")
    det = sparql_values("nat_curated_details", """
SELECT ?item ?label ?coord ?sl ?country ?elev ?area ?height WHERE { {VALUES}
  ?item wikibase:sitelinks ?sl .
  OPTIONAL { ?item wdt:P625 ?coord } OPTIONAL { ?item wdt:P17 ?country }
  OPTIONAL { ?item wdt:P2044 ?elev } OPTIONAL { ?item wdt:P2046 ?area } OPTIONAL { ?item wdt:P2048 ?height }
  OPTIONAL { ?item rdfs:label ?label FILTER(lang(?label)="en") } }""", cur["item"])
    det["country"] = det["country"].map(lambda q: QID2ISO.get(q, "other") if q else None)
    det = agg_first(det, list_cols=("country",), max_cols=("elev", "area", "height", "sl"))
    cur = cur.merge(det, on="item", how="left")
    cur["kind"] = cur["ckind"]; cur["cls"] = ""

    allr = pd.concat([peaks.assign(src="wikidata_elev"), feats.assign(src="wikidata_class"), cur.assign(src="curated")],
                     ignore_index=True)
    for c in ("elev", "area", "height", "sl", "prom"):
        allr[c] = pd.to_numeric(allr[c], errors="coerce")
    # priority: peak_7000m > curated > class
    allr["prio"] = allr["src"].map({"wikidata_elev": 0, "curated": 1, "wikidata_class": 2})
    allr.loc[(allr["src"] == "curated") & (allr["elev"] >= 7000) & (allr["kind"] == "mountain"), "kind"] = "peak_7000m"
    allr = allr.sort_values("prio")
    allr["curated"] = allr["item"].isin(cur["item"])
    allr = allr.drop_duplicates("item")
    allr = add_lonlat(allr)
    allr = to_hex(allr)
    # peaks: keep only those whose hex is in the grid (incl. neighbour context rings = border peaks);
    # other features: in-scope hexes or curated
    keep = (allr["kind"] == "peak_7000m") | allr["in_scope"] | allr["curated"]
    allr = allr[keep]
    # drop non-curated, non-peak features with zero fame and no measurements to keep the layer useful
    allr = allr[(allr["sl"] >= 1) | allr["curated"] | (allr["kind"] == "peak_7000m")]
    allr["elev"] = allr["elev"].where(allr["elev"] < 9000)  # guard against bad units
    out = pd.DataFrame({
        "id": "nat_" + allr["item"], "name": allr["label"].fillna(allr["item"]), "kind": allr["kind"],
        "lon": allr["lon"], "lat": allr["lat"], "hex_id": allr["hex_id"], "wikidata": allr["item"],
        "sitelinks": allr["sl"].fillna(0).astype(int), "elevation_m": allr["elev"],
        "prominence_m": allr["prom"], "area_km2": allr["area"], "height_m": allr["height"],
        "country": allr["country"].fillna(allr["admin"]), "admin_hex": allr["admin"],
        "in_scope": allr["in_scope"], "curated": allr["curated"], "source": allr["src"],
    })
    # a "main" peak: prominence >= 500 m, or (prominence unknown and >= 20 sitelinks)
    out["is_main_peak"] = (out["kind"] == "peak_7000m") & ((out["prominence_m"] >= 500) | (out["prominence_m"].isna() & (out["sitelinks"] >= 20)))
    out["is_8000er"] = (out["elevation_m"] >= 8000) & out["is_main_peak"]
    # border peaks: hex outside scope but touching an in-scope hex (Everest, K2, Lhotse ... sit on the border)
    g = H.load_grid().set_index("hex_id")
    insc = set(g.index[g["in_scope"]])
    def touches(h):
        q, r = H.id_to_qr(h)
        return any(f"{a}_{b}" in insc for a, b in H.neighbors(q, r))
    out["border_or_in_scope"] = out["in_scope"] | out["hex_id"].map(touches)
    out = out.sort_values(["sitelinks"], ascending=False)
    save(out, "points_natural.parquet")
    print(out.groupby("kind").size().sort_values(ascending=False).head(25))
    pk = out[out.kind == "peak_7000m"].sort_values("elevation_m", ascending=False)
    print("7000m+ peaks in grid:", len(pk), "8000ers:", int(pk.is_8000er.sum()))
    print(pk[pk.is_main_peak][["name", "elevation_m", "prominence_m", "sitelinks", "admin_hex", "in_scope", "border_or_in_scope"]].head(30).to_string())


if __name__ == "__main__":
    main()
