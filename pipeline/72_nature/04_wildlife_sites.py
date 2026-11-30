"""Notable wildlife sites (tiger reserves, rhino/lion/snow-leopard strongholds, marine sites).

Curated list of sites (by en.wikipedia title) with their flagship species (keys of species.json).
Wikidata (via WDQS): QID, coordinates (P625), area (P2046), inception (P571), sitelinks, IUCN
protected-area category (P814), heritage designation (P1435).  Coordinates fall back / are
cross-checked against data/interim/infra/points_protected_areas.parquet (WDPA + OSM) when the
QID matches.  Output: data/interim/nature/points_wildlife.parquet
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import H, OUT, sparql, wiki_title_to_qid  # noqa: E402

SITES = [
    # wikipedia title, kind, flagship species keys, one-line highlight
    ("Jim Corbett National Park", "tiger_reserve", ["bengal_tiger", "asian_elephant", "gharial"], "India's first national park (1936, as Hailey NP) and launch site of Project Tiger (1973)."),
    ("Kanha Tiger Reserve", "tiger_reserve", ["bengal_tiger", "gaur", "dhole"], "Sal and meadow landscape that saved the hard-ground barasingha; inspiration for The Jungle Book setting."),
    ("Bandhavgarh National Park", "tiger_reserve", ["bengal_tiger", "sloth_bear"], "One of the highest tiger densities in India, around a hilltop fort."),
    ("Ranthambore National Park", "tiger_reserve", ["bengal_tiger", "mugger_crocodile", "sloth_bear"], "Dry-forest tigers famous for daytime sightings among fort ruins."),
    ("Tadoba Andhari Tiger Reserve", "tiger_reserve", ["bengal_tiger", "sloth_bear", "gaur"], "Maharashtra's oldest national park and a major central-Indian tiger source."),
    ("Pench Tiger Reserve", "tiger_reserve", ["bengal_tiger", "dhole", "gaur"], "Teak forests on the Madhya Pradesh-Maharashtra border."),
    ("Nagarhole National Park", "tiger_reserve", ["bengal_tiger", "asian_elephant", "gaur", "dhole"], "Part of the Nilgiri Biosphere Reserve, among the densest tiger and elephant populations."),
    ("Bandipur National Park", "tiger_reserve", ["bengal_tiger", "asian_elephant", "gaur"], "Nilgiri Biosphere Reserve core with one of Asia's largest elephant populations."),
    ("Periyar National Park", "tiger_reserve", ["asian_elephant", "bengal_tiger", "lion_tailed_macaque"], "Elephants around the Periyar lake in the Western Ghats of Kerala."),
    ("Kaziranga National Park", "national_park", ["indian_rhinoceros", "bengal_tiger", "asian_elephant"], "UNESCO site holding about two-thirds of the world's greater one-horned rhinos."),
    ("Manas National Park", "national_park", ["bengal_tiger", "indian_rhinoceros", "asian_elephant", "bengal_florican"], "UNESCO site on the Bhutan border; rhinos reintroduced after the 1990s conflict."),
    ("Gir National Park", "national_park", ["asiatic_lion", "indian_leopard", "mugger_crocodile"], "The last wild home of the Asiatic lion."),
    ("Kuno National Park", "national_park", ["indian_leopard"], "Site of the 2022 reintroduction of cheetahs to India."),
    ("Sundarbans National Park", "national_park", ["bengal_tiger", "ganges_river_dolphin", "king_cobra"], "Indian part of the world's largest mangrove forest; swimming, mangrove tigers (UNESCO)."),
    ("Hemis National Park", "national_park", ["snow_leopard", "himalayan_ibex"], "Ladakh's 'snow leopard capital of the world'."),
    ("Great Himalayan National Park", "national_park", ["himalayan_monal", "snow_leopard"], "UNESCO site in Himachal Pradesh known for western tragopan and Himalayan monal."),
    ("Namdapha National Park", "national_park", ["clouded_leopard", "snow_leopard", "red_panda", "great_hornbill"], "Only park in the world with four big cats (tiger, leopard, clouded and snow leopard)."),
    ("Singalila National Park", "national_park", ["red_panda"], "Red panda habitat on the Nepal border with views of Everest and Kangchenjunga."),
    ("Eravikulam National Park", "national_park", ["nilgiri_tahr"], "Largest population of the endangered Nilgiri tahr; Neelakurinji blooms every 12 years."),
    ("Silent Valley National Park", "national_park", ["lion_tailed_macaque"], "Undisturbed Western Ghats rainforest saved by a 1970s campaign against a dam."),
    ("Keoladeo National Park", "national_park", ["indian_peafowl"], "UNESCO bird sanctuary of Bharatpur, formerly the wintering site of the Siberian crane."),
    ("National Chambal Sanctuary", "river_sanctuary", ["gharial", "ganges_river_dolphin", "mugger_crocodile"], "Tri-state river sanctuary holding most of the world's wild gharials."),
    ("Vikramshila Gangetic Dolphin Sanctuary", "river_sanctuary", ["ganges_river_dolphin"], "India's only sanctuary dedicated to the Ganges river dolphin, on the Ganges in Bihar."),
    ("Bhitarkanika National Park", "national_park", ["king_cobra", "olive_ridley"], "Mangrove delta with India's largest saltwater crocodile population."),
    ("Gahirmatha Marine Wildlife Sanctuary", "marine_sanctuary", ["olive_ridley"], "One of the world's largest olive ridley mass-nesting (arribada) beaches."),
    ("Velavadar Blackbuck National Park", "national_park", ["blackbuck", "nilgai"], "Grassland park in Gujarat created for the blackbuck."),
    ("Desert National Park", "national_park", ["blackbuck", "chukar"], "Thar desert stronghold of the great Indian bustard."),
    ("Sundarbans", "mangrove", ["bengal_tiger", "ganges_river_dolphin", "olive_ridley"], "Bangladesh-India mangrove delta of the Ganges, Brahmaputra and Meghna (UNESCO)."),
    ("Lawachara National Park", "national_park", ["king_cobra"], "Bangladesh rainforest fragment known for western hoolock gibbons."),
    ("Chitwan National Park", "national_park", ["indian_rhinoceros", "bengal_tiger", "gharial", "asian_elephant"], "Nepal's first national park (1973), UNESCO site and rhino-recovery success story."),
    ("Bardiya National Park", "national_park", ["bengal_tiger", "indian_rhinoceros", "ganges_river_dolphin"], "Largest national park of Nepal's Terai, on the Karnali river."),
    ("Shuklaphanta National Park", "national_park", ["bengal_tiger", "bengal_florican"], "Far-west Nepal grasslands with the largest swamp-deer herds."),
    ("Sagarmatha National Park", "national_park", ["snow_leopard", "himalayan_monal", "red_panda"], "Everest's national park (UNESCO), home of the Sherpa people."),
    ("Royal Manas National Park", "national_park", ["bengal_tiger", "asian_elephant", "clouded_leopard", "great_hornbill"], "Bhutan's oldest national park, contiguous with India's Manas."),
    ("Jigme Dorji National Park", "national_park", ["takin", "snow_leopard", "red_panda"], "Bhutan park where tiger and snow leopard ranges meet; takin habitat."),
    ("Phobjikha Valley", "valley", ["himalayan_monal"], "Glacial valley in Bhutan, wintering ground of the black-necked crane."),
    ("Yala National Park", "national_park", ["sri_lankan_leopard", "sri_lankan_elephant", "mugger_crocodile"], "One of the world's highest leopard densities."),
    ("Wilpattu National Park", "national_park", ["sri_lankan_leopard", "sloth_bear"], "Sri Lanka's largest park, known for its 'villus' (natural lakes)."),
    ("Minneriya National Park", "national_park", ["sri_lankan_elephant"], "Site of 'The Gathering', the largest congregation of Asian elephants."),
    ("Udawalawe National Park", "national_park", ["sri_lankan_elephant"], "Reservoir park with year-round elephant herds and an elephant transit home."),
    ("Sinharaja Forest Reserve", "forest_reserve", ["purple_faced_langur", "sri_lanka_junglefowl"], "UNESCO rainforest with very high endemism of birds and trees."),
    ("Horton Plains National Park", "national_park", ["purple_faced_langur"], "Highland cloud forest and grassland ending at the World's End escarpment."),
    ("Khunjerab National Park", "national_park", ["snow_leopard", "himalayan_ibex"], "High-altitude park on the China border created for the Marco Polo sheep."),
    ("Deosai National Park", "national_park", ["snow_leopard"], "Alpine plateau of Gilgit-Baltistan protecting the Himalayan brown bear."),
    ("Chitral Gol National Park", "national_park", ["markhor", "snow_leopard"], "Stronghold of the Kashmir markhor, Pakistan's national animal."),
    ("Lal Suhanra National Park", "national_park", ["blackbuck", "nilgai"], "Desert, wetland and forest park near Bahawalpur where blackbuck were reintroduced."),
    ("Indus River Dolphin Reserve", "river_sanctuary", ["indus_river_dolphin"], "Sukkur-Guddu reach of the Indus protecting most remaining Indus river dolphins."),
    ("Hingol National Park", "national_park", ["mugger_crocodile", "himalayan_ibex", "olive_ridley"], "Pakistan's largest national park on the Makran coast; Hinglaj Mata shrine."),
    ("Kirthar National Park", "national_park", ["himalayan_ibex"], "Sindh's mountain park, home of the Sindh ibex and urial."),
    ("Hanifaru Bay", "marine_area", ["whale_shark"], "Baa Atoll bay famous for feeding aggregations of manta rays and whale sharks."),
    ("South Ari Marine Protected Area", "marine_area", ["whale_shark"], "Maldives' largest MPA with year-round resident whale sharks."),
    ("Baa Atoll", "marine_area", ["whale_shark", "olive_ridley"], "UNESCO Biosphere Reserve (2011) of the Maldives."),
]


WDPA_NAME = {'Yala National Park': 'Yala NP',
    'Wilpattu National Park': 'Wilpattu',
    'Minneriya National Park': 'Minneriya',
    'Sinharaja Forest Reserve': 'Sinharaja Forest Reserve',
    'Horton Plains National Park': 'Horton Plains',
    'Royal Manas National Park': 'Royal Manas National Park',
    'Chitwan National Park': 'Chitwan',
    'Bardiya National Park': 'Bardia',
    'Sundarbans': 'Sundarbans Reserved Forest',
    'Lawachara National Park': 'Lawachara',
    'Hingol National Park': 'Hingol',
    'Kirthar National Park': 'Kirthar National Park',
    'Lal Suhanra National Park': 'Lal Suhanra',
    'Deosai National Park': 'Deosai National Park',
    'Jigme Dorji National Park': 'Jigme Dorji National Park',
    'Sagarmatha National Park': 'Sagarmatha National Park',
    'Khunjerab National Park': 'Khunjerab National Park',
    'Chitral Gol National Park': 'Chitral Gol',
    'Indus River Dolphin Reserve': 'Indus River ( Indus Dolphin Reserve)',
    'Hanifaru Bay': 'B.Hanifaru',
    'South Ari Marine Protected Area': 'South Ari Marine Protected Area'}
QID_OVERRIDE = {"Velavadar Blackbuck National Park": "Q880724", "Indus River Dolphin Reserve": "Q15228665",
                "Hanifaru Bay": "Q5255926"}


def main():
    tq = wiki_title_to_qid([s[0] for s in SITES])
    for t, q in QID_OVERRIDE.items():
        if not tq.get(t, (None, None))[1]:
            tq[t] = (t, q)
    qids = [tq[s[0]][1] for s in SITES if tq.get(s[0], (None, None))[1]]
    vals = " ".join(f"wd:{q}" for q in qids)
    rows = sparql(f"""SELECT ?s ?coord ?area ?areau ?inc ?open ?sl ?iucnLabel ?herLabel ?countryLabel ?desc WHERE {{
      VALUES ?s {{ {vals} }}
      ?s wikibase:sitelinks ?sl .
      OPTIONAL {{ ?s wdt:P625 ?coord }}
      OPTIONAL {{ ?s p:P2046/psv:P2046 [ wikibase:quantityAmount ?area ; wikibase:quantityUnit ?areau ] }}
      OPTIONAL {{ ?s wdt:P571 ?inc }}
      OPTIONAL {{ ?s wdt:P1619 ?open }}
      OPTIONAL {{ ?s wdt:P814 ?iucn }}
      OPTIONAL {{ ?s wdt:P1435 ?her }}
      OPTIONAL {{ ?s wdt:P17 ?country }}
      OPTIONAL {{ ?s schema:description ?desc FILTER(lang(?desc)='en') }}
      SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }} }}""")
    wd = {}
    for r in rows:
        k = r["s"].rsplit("/", 1)[-1]
        d = wd.setdefault(k, {"coord": set(), "area": set(), "inc": set(), "iucn": set(), "her": set(),
                              "country": set(), "sl": int(r["sl"]), "desc": r.get("desc")})
        if "coord" in r:
            d["coord"].add(r["coord"])
        if "area" in r:
            f = {"Q712226": 1, "Q25343": 1e-6, "Q35852": 0.01, "Q232291": 2.589988, "Q81292": 0.004047}.get(
                r.get("areau", "").rsplit("/", 1)[-1])
            if f:
                d["area"].add(round(float(r["area"]) * f, 1))
        for f in ("inc", "open"):
            if f in r and re.match(r"-?\d{4}", r[f]):
                d["inc"].add(int(r[f][:4]))
        for f, src in (("iucn", "iucnLabel"), ("her", "herLabel"), ("country", "countryLabel")):
            if src in r and not re.fullmatch(r"Q\d+", r[src]):
                d[f].add(r[src])
    pa = pd.read_parquet(H.INTERIM / "infra" / "points_protected_areas.parquet")
    pa_q = pa.dropna(subset=["wikidata"]).sort_values("area_km2", ascending=False).drop_duplicates(
        "wikidata").set_index("wikidata")
    wdpa = pa[pa.source.str.startswith("wdpa")].sort_values("area_km2", ascending=False).drop_duplicates("name")
    wdpa = wdpa.set_index("name")
    out = []
    for title, kind, flag, text in SITES:
        q = tq.get(title, (None, None))[1]
        w = wd.get(q, {})
        lon = lat = np.nan
        coord_src = area = pa_year = iso_pa = None
        wn = WDPA_NAME.get(title)
        if wn and wn in wdpa.index:
            rec = wdpa.loc[wn]
            lon, lat, area, pa_year = float(rec.lon), float(rec.lat), float(rec.area_km2), rec.year
            iso_pa = rec.wdpa_iso3
            coord_src = area_src = f"WDPA ('{wn}')"
        elif q in pa_q.index:
            rec = pa_q.loc[q]
            lon, lat = float(rec.lon), float(rec.lat)
            coord_src = "infra/points_protected_areas (" + str(rec.source) + ")"
            pa_year = rec.year
            if w.get("area"):
                area, area_src = max(w["area"]), "wikidata P2046"
            elif pd.notna(rec.area_km2):
                area, area_src = float(rec.area_km2), "OSM polygon (infra domain)"
        if pd.isna(lon) and w.get("coord"):
            lon, lat = map(float, re.findall(r"[-\d.]+", sorted(w["coord"])[0])[:2])
            coord_src = "wikidata P625"
        if area is None:
            area, area_src = (max(w["area"]), "wikidata P2046") if w.get("area") else (np.nan, None)
        est = min(w["inc"]) if w.get("inc") else (int(pa_year) if pa_year is not None and pd.notna(pa_year) else None)
        out.append(dict(id="wl_" + (q or re.sub(r"\W+", "_", title.lower())), name=title, kind=kind, lon=lon, lat=lat,
                        flagship_species=json.dumps(flag), highlight=text, area_km2=area,
                        area_source=area_src,
                        established_year=est, iucn_category="; ".join(sorted(w.get("iucn", []))) or None,
                        heritage="; ".join(sorted(w.get("her", []))) or None,
                        country="; ".join(sorted(w.get("country", []))) or
                        {"MDV": "Maldives", "IND": "India", "PAK": "Pakistan", "LKA": "Sri Lanka"}.get(iso_pa), wd_description=w.get("desc"),
                        wikidata=q, sitelinks=w.get("sl"), coord_source=coord_src,
                        wikipedia=f"https://en.wikipedia.org/wiki/{title.replace(' ', '_')}",
                        sources=json.dumps(["wikidata", "wikipedia_wildlife_sites"] +
                                           (["infra_protected_areas"] if coord_src and ("infra" in coord_src or "WDPA" in coord_src) else []))))
    df = pd.DataFrame(out)
    miss = df[df.lon.isna()]
    if len(miss):
        print("NO COORDS:", miss.name.tolist())
    df = df[df.lon.notna()].copy()
    df["hex_id"] = H.lonlat_to_hex(df.lon.values, df.lat.values)
    adm = H.load_grid().set_index("hex_id").admin
    names = {"IND": "India", "PAK": "Pakistan", "BGD": "Bangladesh", "NPL": "Nepal", "BTN": "Bhutan", "LKA": "Sri Lanka",
             "MDV": "Maldives"}
    df["country"] = [c if isinstance(c, str) else names.get(adm.get(h)) for c, h in zip(df.country, df.hex_id)]
    df["established_year"] = df["established_year"].astype("Int64")
    df.to_parquet(OUT / "points_wildlife.parquet", index=False)
    print(len(df), "sites")
    print(df[["name", "wikidata", "lon", "lat", "area_km2", "established_year", "country", "hex_id", "coord_source"]].to_string())


if __name__ == "__main__":
    main()
