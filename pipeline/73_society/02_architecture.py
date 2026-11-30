"""points_architecture.parquet: notable buildings with an architectural style.

Sources (Wikidata, CC0):
 A. every item in the 7 countries with P149 (architectural style) + P625 coordinates
 B. buildings whose *type* implies a style (P31 = dzong, stupa, gurdwara, stepwell, chhatri,
    pagoda in Nepal, haveli) with >= 3 sitelinks  -> style_source = 'type'
 C. works (P84 architect) of the regional modernist masters (Le Corbusier, Louis Kahn, Geoffrey
    Bawa, Charles Correa, B. V. Doshi, Muzharul Islam, Laurie Baker, Habib Rahman, Raj Rewal,
    Achyut Kanvinde, Anant Raje)  -> 'Modernist'
Styles are normalised to a short list (style) and the raw Wikidata labels kept (style_raw).
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np
import pandas as pd
import soc

NORM = [
    ("Dutch colonial", ["dutch colonial"]),
    ("Kandyan", ["kandyan"]),
    ("Rock-cut", ["rock-cut", "cave temple"]),
    ("Newar (pagoda)", ["newa"]),
    ("Bengal temple (chala / ratna)", ["chala", "ratna", "dalan", "jor-bangla"]),
    ("Kalinga (Odisha temple)", ["deul", "kalinga"]),
    ("Dravidian (South Indian temple)", ["dravidian", "tamil architecture", "kovil"]),
    ("Vesara / Deccan temple (Chalukya, Hoysala, Kakatiya)", ["hoysala", "vesara", "chalukya", "kakatiya"]),
    ("Nagara / Maru-Gurjara (North Indian temple)", ["māru-gurjara", "maru-gurjara", "nagara"]),
    ("Hindu temple (other)", ["hindu"]),
    ("Mughal", ["mughal", "timurid", "wah gardens"]),
    ("Sultanate (Delhi, Bengal, Deccan)", ["tughlaq", "sultanate", "qutb shahi", "deccani", "bahmani", "lodi"]),
    ("Indo-Saracenic", ["indo-saracenic"]),
    ("Indo-Islamic", ["islamic", "iran", "seljuk", "moroccan", "persian"]),
    ("Rajput", ["rajasthani", "rajput"]),
    ("Sikh", ["sikh"]),
    ("Buddhist (stupa / vihara)", ["buddhist", "greco-buddhist", "stupa", "dagoba"]),
    ("Rock-cut", ["rock-cut", "cave temple"]),
    ("Dzong (Bhutanese)", ["dzong"]),
    ("Newar (pagoda)", ["newa", "pagoda"]),
    ("Kerala", ["kerala"]),
    ("Meitei", ["meitei"]),
    ("Stepwell", ["stepwell"]),
    ("Gothic Revival (colonial)", ["gothic", "victorian", "jacobethan", "tudor"]),
    ("Portuguese colonial (Baroque / Manueline)", ["portuguese", "manueline", "baroque"]),
    ("Neoclassical / colonial", ["neoclassic", "doric", "palladian", "renaissance", "georgian", "italianate", "edwardian",
                                  "colonial", "indo-european", "greek", "bungalow", "eclectic", "stripped classicism"]),
    ("Art Deco", ["art deco", "art nouveau"]),
    ("Modernist / contemporary", ["modern", "brutalis", "international style", "functionalism", "expressionis",
                                  "high-tech", "futuris", "postmodern"]),
    ("Haveli / vernacular", ["haveli", "vernacular", "timber-framed", "chhatri"]),
    ("Dutch colonial", ["dutch"]),
    ("Kandyan", ["kandyan"]),
]


def norm_style(label):
    if not isinstance(label, str):
        return None
    l = label.lower()
    for name, keys in NORM:
        if any(k in l for k in keys):
            return name
    return "Other"


TYPE_STYLE = {"Q386952": "dzong", "Q180987": "stupa", "Q337986": "Sikh architecture", "Q1473950": "stepwell",
              "Q936941": "chhatri", "Q7882520": "haveli", "Q199451": "pagoda", "Q3888975": "pagoda"}

ARCHITECTS = ["Le Corbusier", "Louis Kahn", "Geoffrey Bawa", "Charles Correa", "Balkrishna Doshi", "Muzharul Islam",
              "Laurie Baker", "Habib Rahman", "Raj Rewal", "Achyut Kanvinde", "Anant Raje", "Pierre Jeanneret",
              "Minnette de Silva", "Joseph Allen Stein", "Mazharul Islam"]


CURATED = {
    "Punakha Dzong": "dzong", "Rinpung Dzong": "dzong", "Trongsa Dzong": "dzong", "Tashichho Dzong": "dzong",
    "Wangdue Phodrang Dzong": "dzong", "Paro Taktsang": "Buddhist architecture",
    "Pashupatinath Temple": "Newa architecture (pagoda)", "Nyatapola Temple": "Newa architecture (pagoda)",
    "Changu Narayan Temple": "Newa architecture (pagoda)", "Kathmandu Durbar Square": "Newa architecture",
    "Bhaktapur Durbar Square": "Newa architecture", "Swayambhunath": "stupa",
    "Meenakshi Temple": "Dravidian architecture", "Shore Temple": "Dravidian architecture",
    "Ranganathaswamy Temple, Srirangam": "Dravidian architecture",
    "Kandariya Mahadeva Temple": "Nagara", "Khajuraho Group of Monuments": "Nagara",
    "Lingaraja Temple": "Kalinga architecture", "Jagannath Temple, Puri": "Kalinga architecture",
    "Sun Temple, Modhera": "Maru-Gurjara architecture", "Dilwara Temples": "Maru-Gurjara architecture",
    "Hoysaleswara Temple": "Hoysala architecture", "Chennakeshava Temple, Belur": "Hoysala architecture",
    "Pattadakal": "Badami Chalukya architecture", "Ramappa Temple": "Kakatiya architecture",
    "Kailasa Temple, Ellora": "rock-cut architecture", "Ajanta Caves": "rock-cut architecture (Buddhist)",
    "Mahabodhi Temple": "Buddhist architecture", "Ruwanwelisaya": "stupa", "Jetavanaramaya": "stupa",
    "Temple of the Tooth": "Kandyan (Buddhist) architecture", "Dambulla cave temple": "rock-cut architecture (Buddhist)",
    "Amber Fort": "Rajput architecture", "Mehrangarh": "Rajput architecture", "Chittor Fort": "Rajput architecture",
    "City Palace, Udaipur": "Rajput architecture", "Jaisalmer Fort": "Rajput architecture",
    "Gol Gumbaz": "Deccani (Sultanate) architecture", "Tomb of Shah Rukn-e-Alam": "Tughlaq (Sultanate) architecture",
    "Sixty Dome Mosque": "Bengal Sultanate architecture", "Adina Mosque": "Bengal Sultanate architecture",
    "Lalbagh Fort": "Mughal architecture", "Shah Jahan Mosque, Thatta": "Mughal architecture",
    "Wazir Khan Mosque": "Mughal architecture", "Red Fort": "Mughal architecture", "Agra Fort": "Mughal architecture",
    "Basilica of Bom Jesus": "baroque (Portuguese colonial) architecture", "Se Cathedral": "Portuguese Manueline / baroque architecture",
    "Galle Fort": "Dutch colonial architecture", "Mysore Palace": "Indo-Saracenic architecture",
    "Writers' Building": "Neoclassical architecture", "Indian Institute of Management Ahmedabad": "modern architecture",
    "Malé Friday Mosque": "coral-stone mosque (Islamic architecture)", "Ahsan Manzil": "Indo-Saracenic architecture",
    "Mazar-e-Quaid": "modern architecture", "Minar-e-Pakistan": "modern Mughal-Islamic architecture",
    "Gurdwara Darbar Sahib Kartarpur": "Sikh architecture", "Swaminarayan Akshardham (Delhi)": "Maru-Gurjara architecture",
}


def main():
    A = soc.sparql("architecture_p149", '''SELECT ?item ?itemLabel ?style ?styleLabel ?coord ?inception ?country ?sl ?archLabel WHERE {
  VALUES ?country { %s }
  ?item wdt:P149 ?style; wdt:P17 ?country; wdt:P625 ?coord.
  OPTIONAL { ?item wdt:P571 ?inception }
  OPTIONAL { ?item wdt:P84 ?arch }
  ?item wikibase:sitelinks ?sl.
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}''' % soc.COUNTRY_VALUES)
    A["style_source"] = "P149"
    tv = " ".join(f"wd:{q}" for q in TYPE_STYLE)
    B = soc.sparql("architecture_type", '''SELECT ?item ?itemLabel ?type ?coord ?inception ?country ?sl ?archLabel WHERE {
  VALUES ?country { %s }
  VALUES ?type { %s }
  ?item wdt:P31 ?type; wdt:P17 ?country; wdt:P625 ?coord; wikibase:sitelinks ?sl.
  FILTER(?sl >= 3)
  OPTIONAL { ?item wdt:P571 ?inception }
  OPTIONAL { ?item wdt:P84 ?arch }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}''' % (soc.COUNTRY_VALUES, tv))
    B["styleLabel"] = B["type"].map(TYPE_STYLE)
    # pagodas only count as Newar style in Nepal
    B = B[~((B.styleLabel == "pagoda") & (B.country != "Q837"))]
    B["style_source"] = "type (P31)"
    av = " ".join(f'"{a}"@en' for a in ARCHITECTS)
    C = soc.sparql("architecture_modernists", '''SELECT ?item ?itemLabel ?coord ?inception ?country ?sl ?archLabel WHERE {
  VALUES ?country { %s }
  VALUES ?an { %s }
  ?arch rdfs:label ?an; wdt:P31 wd:Q5.
  ?item wdt:P84 ?arch; wdt:P17 ?country; wdt:P625 ?coord; wikibase:sitelinks ?sl.
  OPTIONAL { ?item wdt:P571 ?inception }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}''' % (soc.COUNTRY_VALUES, av))
    C["styleLabel"] = "modern architecture"
    C["style_source"] = "architect (P84)"
    # D. curated canonical examples (enwiki title -> style label as stated in the article)
    titles = " ".join('"%s"@en' % t.replace('"', '\\"') for t in CURATED)
    D = soc.sparql("architecture_curated", '''SELECT ?item ?itemLabel ?title ?coord ?inception ?country ?sl ?archLabel WHERE {
  VALUES ?title { %s }
  ?art schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?title.
  ?item wdt:P625 ?coord; wikibase:sitelinks ?sl.
  OPTIONAL { ?item wdt:P17 ?country }
  OPTIONAL { ?item wdt:P571 ?inception }
  OPTIONAL { ?item wdt:P84 ?arch }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}''' % titles)
    D["styleLabel"] = D.title.map(CURATED)
    D["style_source"] = "curated (Wikipedia article)"
    miss = set(CURATED) - set(D.title)
    if miss:
        print("curated titles not resolved:", sorted(miss))
    df = pd.concat([A, B, C, D], ignore_index=True)
    df = df[~df.itemLabel.str.match(r"^Q\d+$", na=False)]
    df["style_norm"] = df.styleLabel.map(norm_style)
    df.loc[df.styleLabel.str.match(r"^Q\d+$", na=False), "style_norm"] = None
    df["year"] = df.inception.map(soc.year_of)
    ll = df.coord.map(soc.parse_point)
    df["lon"] = [a for a, b in ll]; df["lat"] = [b for a, b in ll]
    df["sl"] = pd.to_numeric(df.sl)
    # P149-sourced style beats type/architect-implied; keep all distinct styles per item
    pri = {"P149": 0, "architect (P84)": 1, "curated (Wikipedia article)": 1, "type (P31)": 2}
    df["pri"] = df.style_source.map(pri)
    df = df.sort_values(["item", "pri"])
    rows = []
    for q, g in df.groupby("item", sort=False):
        g1 = g[g.pri == g.pri.min()]
        styles = [s for s in dict.fromkeys(g1.style_norm.dropna()) if s]
        if not styles:
            styles = [s for s in dict.fromkeys(g.style_norm.dropna()) if s]
        if not styles:
            continue
        # prefer a specific style over generic "Indo-Islamic"/"Hindu temple (other)"/"Other" as the primary
        generic = {"Indo-Islamic", "Hindu temple (other)", "Other", "Haveli / vernacular"}
        styles = sorted(styles, key=lambda s: s in generic)
        r = g.iloc[0]
        rows.append(dict(id=f"arch_{q}", name=r.itemLabel, kind="building", style=styles[0],
                         styles="; ".join(styles),
                         style_raw="; ".join(dict.fromkeys(x for x in g.styleLabel.dropna())),
                         style_source=g1.style_source.iloc[0], year=g.year.min(),
                         architect="; ".join(dict.fromkeys(x for x in g.archLabel.dropna() if not str(x).startswith("Q"))) or None,
                         country=soc.QID2ISO.get(r.country), lon=r.lon, lat=r.lat, wikidata=q, sitelinks=int(r.sl)))
    out = pd.DataFrame(rows)
    out = soc.to_hex(out)
    out["year"] = out.year.astype("Int64")
    out["wiki_url"] = "https://www.wikidata.org/wiki/" + out.wikidata
    out = out.sort_values("sitelinks", ascending=False).reset_index(drop=True)
    out.to_parquet(soc.OUT / "points_architecture.parquet", index=False)
    print(len(out), "buildings")
    print(out["style"].value_counts().to_string())
    print(out.country.value_counts().to_string())
    print(out.head(25)[["name", "style", "year", "country", "sitelinks"]].to_string())


if __name__ == "__main__":
    main()
