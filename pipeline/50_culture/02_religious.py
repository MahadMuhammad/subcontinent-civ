"""Religious sites by tradition, with fame = Wikidata sitelinks.

Two sources merged:
 A) Wikidata items whose P31 is (a subclass of) a place-of-worship class, per country.
 B) A curated list of canonical pilgrimage sites (English Wikipedia titles -> QIDs), so
    sites typed as e.g. 'archaeological site' or 'city' (Lumbini, Sarnath, Kushinagar,
    Anuradhapura) are still included.  Curated rows carry `set` tags (jyotirlinga, char_dham...).
"""
import re

from cult import *

BASES = {  # base class -> tradition tag
    "Q842402": "Hindu",      # Hindu temple
    "Q1344358": "Hindu",     # Jyotirlinga
    "Q4519595": "Hindu",     # Shakti Pitha
    "Q5766476": "Hindu",     # Hindu pilgrimage site
    "Q32815": "Islamic",     # mosque
    "Q2639699": "Islamic",   # dargah
    "Q833913": "Islamic",    # Sufi lodge / khanqah
    "Q337986": "Sikh",       # gurdwara
    "Q5393308": "Buddhist",  # Buddhist temple
    "Q180987": "Buddhist",   # stupa
    "Q844619": "Buddhist",   # vihara
    "Q1559394": "Buddhist",  # gompa
    "Q54074585": "Buddhist", # Tibetan Buddhist monastery
    "Q2613100": "Jain",      # Jain temple
    "Q16970": "Christian",   # church building
    "Q2977": "Christian",    # cathedral
    "Q163687": "Christian",  # basilica
    "Q34627": "Jewish",      # synagogue
    "Q44539": "temple",      # temple (generic; resolved by P140 / country)
    "Q697295": "shrine",     # shrine (generic)
    "Q15135589": "pilgrimage", # pilgrimage site (generic)
    "Q58621988": "temple",   # temple complex
    "Q21550442": "temple",   # cave temple
    "Q466449": "Hindu",      # ashram
    "Q44613": "monastery",   # monastery (generic)
}
DIRECT = {"Q1370598": "worship", "Q24398318": "worship"}  # place of worship / religious building (direct P31 only)
SPECIFIC = ["Hindu", "Islamic", "Sikh", "Buddhist", "Jain", "Christian", "Jewish"]

RELIGION_KEYWORDS = [  # P140 label keyword -> tradition
    ("hindu", "Hindu"), ("shaiv", "Hindu"), ("vaishnav", "Hindu"), ("shakt", "Hindu"), ("smarta", "Hindu"),
    ("islam", "Islamic"), ("sunni", "Islamic"), ("shia", "Islamic"), ("sufi", "Islamic"), ("muslim", "Islamic"),
    ("sikh", "Sikh"), ("buddh", "Buddhist"), ("theravada", "Buddhist"), ("mahayana", "Buddhist"),
    ("vajrayana", "Buddhist"), ("bön", "Buddhist"), ("jain", "Jain"), ("christ", "Christian"),
    ("catholic", "Christian"), ("church", "Christian"), ("anglican", "Christian"), ("orthodox", "Christian"),
    ("protestant", "Christian"), ("judaism", "Jewish"), ("zoroastr", "Zoroastrian"), ("bahá", "Bahai"),
    ("baha'i", "Bahai"),
]

# (enwiki title, tradition, set tag)
CURATED = [
    # Jyotirlingas (12)
    ("Somnath temple", "Hindu", "jyotirlinga"), ("Mallikarjuna Temple, Srisailam", "Hindu", "jyotirlinga"),
    ("Mahakaleshwar Jyotirlinga", "Hindu", "jyotirlinga"), ("Omkareshwar", "Hindu", "jyotirlinga"),
    ("Kedarnath Temple", "Hindu", "jyotirlinga;chota_char_dham"), ("Bhimashankar Temple", "Hindu", "jyotirlinga"),
    ("Kashi Vishwanath Temple", "Hindu", "jyotirlinga"), ("Trimbakeshwar Shiva Temple", "Hindu", "jyotirlinga"),
    ("Baidyanath Temple", "Hindu", "jyotirlinga"), ("Nageshwar Jyotirlinga", "Hindu", "jyotirlinga"),
    ("Ramanathaswamy Temple", "Hindu", "jyotirlinga;char_dham"), ("Grishneshwar Temple", "Hindu", "jyotirlinga"),
    # Char Dham + Chota Char Dham
    ("Badrinath Temple", "Hindu", "char_dham;chota_char_dham"), ("Dwarkadhish Temple", "Hindu", "char_dham"),
    ("Jagannath Temple, Puri", "Hindu", "char_dham"), ("Yamunotri Temple", "Hindu", "chota_char_dham"),
    ("Gangotri Temple", "Hindu", "chota_char_dham"),
    # other major Hindu
    ("Venkateswara Temple, Tirumala", "Hindu", "major"), ("Meenakshi Temple", "Hindu", "major"),
    ("Vaishno Devi Temple", "Hindu", "major;shakti_peetha"), ("Kamakhya Temple", "Hindu", "major;shakti_peetha"),
    ("Pashupatinath Temple", "Hindu", "major"), ("Muktinath", "Hindu", "major"),
    ("Sabarimala", "Hindu", "major"), ("Padmanabhaswamy Temple", "Hindu", "major"),
    ("Ranganathaswamy Temple, Srirangam", "Hindu", "major"), ("Brihadisvara Temple, Thanjavur", "Hindu", "major"),
    ("Akshardham (Delhi)", "Hindu", "major"), ("Kalighat Kali Temple", "Hindu", "shakti_peetha"),
    ("Dakshineswar Kali Temple", "Hindu", "major"), ("Hinglaj Mata", "Hindu", "shakti_peetha"),
    ("Katas Raj Temples", "Hindu", "major"), ("Dhakeshwari Temple", "Hindu", "shakti_peetha"),
    ("Guruvayur Temple", "Hindu", "major"), ("Siddhivinayak Temple, Mumbai", "Hindu", "major"),
     ("Lingaraja Temple", "Hindu", "major"),
    ("Virupaksha Temple, Hampi", "Hindu", "major"), ("Ram Mandir", "Hindu", "major"),
    ("Krishna Janmasthan Temple Complex", "Hindu", "major"), ("Banke Bihari Temple", "Hindu", "major"),
    ("Kataragama temple", "Hindu", "major"), ("Koneswaram Temple", "Hindu", "major"),
    ("Nallur Kandaswamy Temple", "Hindu", "major"), ("Janaki Mandir", "Hindu", "major"),
    ("Manakamana Temple", "Hindu", "major"), ("Har Ki Pauri", "Hindu", "major"),
    ("Kanyakumari Temple", "Hindu", "shakti_peetha"), ("Ambaji", "Hindu", "shakti_peetha"),
    ("Jawalamukhi", "Hindu", "shakti_peetha"), ("Tarapith", "Hindu", "shakti_peetha"),
    ("Naina Devi", "Hindu", "shakti_peetha"), ("Guhyeshwari Temple", "Hindu", "shakti_peetha"),
    ("Chamundeshwari Temple", "Hindu", "shakti_peetha"), ("Mahalakshmi Temple, Kolhapur", "Hindu", "shakti_peetha"),
    ("Annapurna Devi Mandir", "Hindu", "major"), ("Amarnath Temple", "Hindu", "major"),
    # Islamic
    ("Ajmer Sharif Dargah", "Islamic", "sufi"), ("Nizamuddin Dargah", "Islamic", "sufi"),
    ("Haji Ali Dargah", "Islamic", "sufi"), ("Data Darbar", "Islamic", "sufi"),
    ("Shrine of Lal Shahbaz Qalandar", "Islamic", "sufi"), ("Bari Imam", "Islamic", "sufi"),
    ("Shrine of Baba Farid", "Islamic", "sufi"), ("Shrine of Bahauddin Zakariya", "Islamic", "sufi"),
    ("Tomb of Shah Rukn-e-Alam", "Islamic", "sufi"), ("Shah Jalal Dargah", "Islamic", "sufi"),
    ("Hazratbal Shrine", "Islamic", "sufi"), ("Charar-e-Sharief", "Islamic", "sufi"),
    ("Tomb of Salim Chishti", "Islamic", "sufi"), 
    ("Jama Masjid, Delhi", "Islamic", "mosque"), ("Badshahi Mosque", "Islamic", "mosque"),
    ("Faisal Mosque", "Islamic", "mosque"), ("Baitul Mukarram", "Islamic", "mosque"),
    ("Wazir Khan Mosque", "Islamic", "mosque"), ("Shah Jahan Mosque, Thatta", "Islamic", "mosque"),
    ("Mecca Masjid, Hyderabad", "Islamic", "mosque"), ("Sixty Dome Mosque", "Islamic", "mosque"),
    ("Jama Masjid, Srinagar", "Islamic", "mosque"), ("Grand Jamia Mosque, Lahore", "Islamic", "mosque"),
    ("Taj-ul-Masajid", "Islamic", "mosque"), ("Cheraman Juma Mosque", "Islamic", "mosque"),
    ("Malé Friday Mosque", "Islamic", "mosque"), ("Masjid al-Sultan Muhammad Thakurufaanu al-Auzam", "Islamic", "mosque"),
    # rock-cut cave complexes whose tradition Wikidata does not state
    ("Ajanta Caves", "Buddhist", "major"), ("Karla Caves", "Buddhist", "major"), ("Kanheri Caves", "Buddhist", "major"),
    ("Ellora Caves", "Hindu", "major"), ("Elephanta Caves", "Hindu", "major"), ("Badami cave temples", "Hindu", "major"),
     ("Jami Ul-Alfar Mosque", "Islamic", "mosque"),
    # Sikh
    ("Golden Temple", "Sikh", "takht;major"), ("Gurdwara Janam Asthan", "Sikh", "major"),
    ("Gurdwara Darbar Sahib Kartarpur", "Sikh", "major"), ("Gurdwara Panja Sahib", "Sikh", "major"),
    ("Takht Sri Patna Sahib", "Sikh", "takht"), ("Takht Sri Hazur Sahib", "Sikh", "takht"),
    ("Takht Sri Keshgarh Sahib", "Sikh", "takht"), ("Takht Sri Damdama Sahib", "Sikh", "takht"),
    ("Akal Takht", "Sikh", "takht"), ("Gurudwara Bangla Sahib", "Sikh", "major"),
    ("Hemkund", "Sikh", "major"), ("Gurdwara Dera Sahib", "Sikh", "major"),
    ("Gurdwara Sis Ganj Sahib", "Sikh", "major"),
    # Buddhist
    ("Mahabodhi Temple", "Buddhist", "four_holy_sites"), ("Lumbini", "Buddhist", "four_holy_sites"),
    ("Sarnath", "Buddhist", "four_holy_sites"), ("Kushinagar", "Buddhist", "four_holy_sites"),
    ("Temple of the Tooth", "Buddhist", "major"), ("Jaya Sri Maha Bodhi", "Buddhist", "major"),
    ("Ruwanwelisaya", "Buddhist", "major"), ("Swayambhunath", "Buddhist", "major"),
    ("Boudhanath", "Buddhist", "major"), ("Paro Taktsang", "Buddhist", "major"),
    ("Punakha Dzong", "Buddhist", "major"), ("Tawang Monastery", "Buddhist", "major"),
    ("Hemis Monastery", "Buddhist", "major"), ("Rumtek Monastery", "Buddhist", "major"),
    ("Namdroling Monastery", "Buddhist", "major"), ("Tsuglagkhang", "Buddhist", "major"),
    ("Dambulla cave temple", "Buddhist", "major"), ("Kelaniya Raja Maha Vihara", "Buddhist", "major"),
    ("Sri Pada", "Buddhist", "major"), ("Sanchi Stupa", "Buddhist", "major"),
    ("Dharmarajika Stupa", "Buddhist", "major"), ("Takht-i-Bahi", "Buddhist", "major"),
    ("Somapura Mahavihara", "Buddhist", "major"), ("Kyichu Lhakhang", "Buddhist", "major"),
    ("Buddha Dordenma statue", "Buddhist", "major"), ("Rajgir", "Buddhist", "major"),
    ("Vaishali (ancient city)", "Buddhist", "major"), ("Shravasti", "Buddhist", "major"),
    # Jain
    ("Palitana temples", "Jain", "major"), ("Gommateshwara statue", "Jain", "major"),
    ("Dilwara Temples", "Jain", "major"), ("Ranakpur Jain Temple", "Jain", "major"),
    ("Shikharji", "Jain", "major"), ("Girnar", "Jain", "major"), ("Pawapuri", "Jain", "major"),
    ("Lal Mandir", "Jain", "major"), ("Sonagiri", "Jain", "major"), ("Kundalpur", "Jain", "major"),
    # Christian
    ("Basilica of Bom Jesus", "Christian", "major"), ("Basilica of Our Lady of Good Health", "Christian", "major"),
    ("Se Cathedral", "Christian", "major"), ("San Thome Basilica", "Christian", "major"),
    ("St. Philomena's Church, Mysore", "Christian", "major"), ("Mount Mary Church, Bandra", "Christian", "major"),
    ("St. Paul's Cathedral, Kolkata", "Christian", "major"), ("Christ Church, Shimla", "Christian", "major"),
    ("St. Anthony's Shrine, Kochchikade", "Christian", "major"), ("Shrine of Our Lady of Madhu", "Christian", "major"),
    ("Saint Patrick's Cathedral, Karachi", "Christian", "major"), ("Malayattoor", "Christian", "major"),
    ("Santa Cruz Cathedral Basilica, Kochi", "Christian", "major"),
    # Zoroastrian / Bahai / Jewish
    ("Iranshah Atash Behram", "Zoroastrian", "major"), ("Lotus Temple", "Bahai", "major"),
    ("Paradesi Synagogue", "Jewish", "major"),
]


NAME_RULES = [  # first match wins; applied to the English label (QA: Roza Bal "Hindu", Comilla Jagannath Temple "Islamic")
    ("Jain", r"\b(jain|jaina|digambar|digamber|svetambar|shwetambar|basadi|tirthankar)"),
    ("Sikh", r"\b(gurdwara|gurudwara|takht)\b"),
    ("Islamic", r"\b(mosque|masjid|dargah|darbar|roza|imambara|imambargah|eidgah|idgah|khanqah|mazar|ziarat)\b"),
    ("Buddhist", r"\b(stupa|vihara|vihare|viharaya|monastery|gompa|gonpa|pagoda|chaitya|dagoba|dzong|lhakhang|buddha|buddhist)\b"),
    ("Christian", r"\b(church|cathedral|basilica|chapel|convent)\b"),
    ("Hindu", r"\b(temple|mandir|kovil|koil|mutt|ashram|shiva|siva|vishnu|krishna|kali|durga|ganesh|hanuman|jagannath)\b"),
]


def name_tradition(label):
    l = (label or "").lower()
    for t, rx in NAME_RULES:
        if re.search(rx, l):
            return t
    return None


def main():
    clos = subclass_closure("relig_class_closure", BASES)
    clos = pd.concat([clos, pd.DataFrame({"cls": list(DIRECT), "base": list(DIRECT), "tag": list(DIRECT.values())})])
    # precedence: specific traditions beat generic tags
    clos["prio"] = clos["tag"].map(lambda t: 0 if t in SPECIFIC else 1)
    clos = clos.sort_values("prio").drop_duplicates("cls")
    cls_tag = dict(zip(clos["cls"], clos["tag"]))
    print("classes:", len(cls_tag))
    df = items_by_class("relig_items", list(cls_tag), extra_select="?rel",
                        extra_where="OPTIONAL { ?item wdt:P140 ?rel }", chunk=2000)
    df["sl"] = df["sl"].astype(int)
    rel_lab = labels("relig_religion_labels", df["rel"].dropna().unique())

    def rel_trad(q):
        l = (rel_lab.get(q) or "").lower()
        for k, t in RELIGION_KEYWORDS:
            if k in l:
                return t
        return None
    df["rel_trad"] = df["rel"].map(rel_trad)
    df["cls_tag"] = df["cls"].map(cls_tag)
    df = agg_first(df, list_cols=("cls", "rel", "rel_trad", "cls_tag"))

    def trad(r):
        tags = [t for t in r.cls_tag.split("; ") if t]
        spec = [t for t in tags if t in SPECIFIC]
        rt = [t for t in r.rel_trad.split("; ") if t]
        if spec:
            return spec[0], "class"
        if rt:
            return rt[0], "P140"
        nt = name_tradition(r.label if isinstance(r.label, str) else "")
        if nt:  # the item's own name ("... Jain Temple", "Jama Masjid", "Roza Bal") beats the country default
            return nt, "name"
        if r.country in ("IND", "NPL"):
            return ("Hindu", "inferred") if any(t in ("temple", "shrine", "pilgrimage", "worship") for t in tags) else (None, None)
        if r.country in ("LKA", "BTN"):
            return ("Buddhist", "inferred") if any(t in ("temple", "monastery", "shrine", "worship") for t in tags) else (None, None)
        if r.country in ("PAK", "BGD", "MDV"):
            return ("Islamic", "inferred") if any(t in ("shrine",) for t in tags) else (None, None)
        return None, None
    tt = df.apply(trad, axis=1)
    df["tradition"] = [a for a, b in tt]
    df["tradition_source"] = [b for a, b in tt]
    df = df[df["tradition"].notna()].copy()
    df["set"] = ""

    # curated
    t2q = enwiki_titles_to_qids([c[0] for c in CURATED], "relig_curated_titles")
    missing = [t for t, q in t2q.items() if not q]
    print("curated titles unresolved:", missing)
    cur = pd.DataFrame([(t2q[t], t, tr, st) for t, tr, st in CURATED if t2q.get(t)],
                       columns=["item", "title", "tradition", "set"])
    det = sparql_values("relig_curated_details", """
SELECT ?item ?label ?coord ?sl ?country WHERE { {VALUES}
  ?item wikibase:sitelinks ?sl .
  OPTIONAL { ?item wdt:P625 ?coord } OPTIONAL { ?item wdt:P17 ?country }
  OPTIONAL { ?item rdfs:label ?label FILTER(lang(?label)="en") } }""", cur["item"])
    det = det.drop_duplicates("item")
    cur = cur.merge(det, on="item", how="left")
    cur["country"] = cur["country"].map(QID2ISO)
    cur["sl"] = cur["sl"].astype(int)
    cur["label"] = cur["label"].fillna(cur["title"])
    cur["tradition_source"] = "curated"
    cur["cls"] = ""
    cur = cur.groupby("item", as_index=False).agg({"label": "first", "coord": "first", "sl": "first", "country": "first",
                                                    "tradition": "first", "tradition_source": "first", "cls": "first",
                                                    "set": lambda s: ";".join(sorted(set(";".join(s).split(";"))))})
    # merge: curated wins for tradition/set
    base = df[~df["item"].isin(cur["item"])]
    allr = pd.concat([base[["item", "label", "coord", "sl", "country", "tradition", "tradition_source", "cls", "set"]], cur],
                     ignore_index=True)
    allr = add_lonlat(allr)
    allr = to_hex(allr)
    allr = allr[allr["in_scope"] | allr["item"].isin(cur["item"])]
    allr["label"] = allr["label"].fillna(allr["item"])
    out = pd.DataFrame({
        "id": "rel_" + allr["item"], "name": allr["label"], "kind": "religious_site",
        "lon": allr["lon"], "lat": allr["lat"], "hex_id": allr["hex_id"], "wikidata": allr["item"],
        "sitelinks": allr["sl"].astype(int), "tradition": allr["tradition"],
        "tradition_source": allr["tradition_source"], "set": allr["set"].fillna(""),
        "classes": allr["cls"].fillna(""), "country": allr["country"].fillna(allr["admin"]),
        "curated": allr["item"].isin(cur["item"]),
    }).sort_values("sitelinks", ascending=False)
    out["rank_in_tradition"] = out.groupby("tradition")["sitelinks"].rank(ascending=False, method="first").astype(int)
    save(out, "points_religious_sites.parquet")
    print(out.groupby(["tradition"]).agg(n=("id", "size"), sl1=("sitelinks", lambda s: (s >= 1).sum())))
    print(out.groupby("tradition_source").size())
    for t, g in out.groupby("tradition"):
        print(t, "|", "; ".join(f"{a} ({b})" for a, b in zip(g.name.head(8), g.sitelinks.head(8))))
    nocoord = cur[cur["coord"].isna()]
    print("curated without coords:", nocoord["label"].tolist())


if __name__ == "__main__":
    main()
