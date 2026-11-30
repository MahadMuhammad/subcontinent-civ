"""points_gi.parquet: Geographical Indications ("famous things").

India: Wikipedia 'List of geographical indications in India' (mirror of the GI Registry, Chennai;
       ~610 rows), geolocated in this order:
         1. Wikidata coordinates (P625, else P131 -> P625) of the linked article, if inside the GI's state
         2. a district of that state named in the GI name (Census-2011 district polygons, representative point)
         3. a city from data/interim/cities/points_cities.parquet named in the GI name (same state)
         4. state representative point (geo_precision = 'state')
       Foreign GIs registered in India (Portugal, USA, Germany) are dropped.
Bangladesh: Wikipedia 'List of geographical indications in Bangladesh' (DPDT register), district centroid.
Pakistan / Sri Lanka / Nepal / Bhutan / Maldives: curated famous products with explicit status
       (registered GI / foreign GI registration / collective trademark / famous product) and sources.
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import geopandas as gpd
import numpy as np
import pandas as pd
import soc
from soc import H

TELANGANA = ["Adilabad", "Nizamabad", "Karimnagar", "Medak", "Hyderabad", "Rangareddy", "Mahbubnagar", "Nalgonda",
             "Warangal", "Khammam"]
STATE_FIX = {"Jammu and Kashmir": "Jammu & Kashmir", "Andaman and Nicobar Islands": "Andaman & Nicobar Islands",
             "Pondicherry": "Puducherry", "Delhi": "NCT of Delhi", "Uttarkhand": "Uttarakhand"}
FOREIGN = {"Portugal", "United States of America", "Germany", "Italy", "France", "Peru", "United Kingdom"}
DIST_ALIAS = {"Darjeeling": "Darjiling", "Kutch": "Kachchh", "Mysuru": "Mysore", "Kanchipuram": "Kancheepuram",
              "Kancheepuram": "Kancheepuram", "Banaras": "Varanasi", "Benares": "Varanasi", "Kashi": "Varanasi",
              "Bhagalpur": "Bhagalpur", "Belagavi": "Belgaum", "Kalaburagi": "Gulbarga", "Ballari": "Bellary",
              "Shivamogga": "Shimoga", "Vijayapura": "Bijapur", "Tumakuru": "Tumkur", "Mangaluru": "Dakshina Kannada",
              "Udupi": "Udupi", "Coorg": "Kodagu", "Kozhikode": "Kozhikode", "Calicut": "Kozhikode", "Alleppey": "Alappuzha",
              "Palakkad": "Palakkad", "Tirunelveli": "Tirunelveli", "Nagercoil": "Kanniyakumari", "Thanjavur": "Thanjavur",
              "Tanjore": "Thanjavur", "Madurai": "Madurai", "Salem": "Salem", "Kovai": "Coimbatore", "Ooty": "The Nilgiris",
              "Nilgiri": "The Nilgiris", "Pochampally": "Nalgonda", "Nirmal": "Adilabad", "Gadwal": "Mahbubnagar",
              "Narayanpet": "Mahbubnagar", "Siddipet": "Medak", "Pokaran": "Jaisalmer", "Bikaneri": "Bikaner",
              "Sanganeri": "Jaipur", "Sanganer": "Jaipur", "Bagru": "Jaipur", "Molela": "Rajsamand", "Kota": "Kota",
              "Agra": "Agra", "Lucknow": "Lucknow", "Kannauj": "Kannauj", "Moradabad": "Moradabad", "Firozabad": "Firozabad",
              "Banarasi": "Varanasi", "Muzaffarpur": "Muzaffarpur", "Shahi Litchi": "Muzaffarpur", "Malda": "Maldah",
              "Bardhaman": "Barddhaman", "Burdwan": "Barddhaman", "Bankura": "Bankura", "Nadia": "Nadia",
              "Santiniketan": "Birbhum", "Shantiniketan": "Birbhum", "Joynagar": "South Twenty Four Parganas",
              "Purulia": "Puruliya", "Cooch Behar": "Koch Bihar", "Kolkata": "Kolkata", "Kolkatti": "Kolkata",
              "Bastar": "Bastar", "Dantewada": "Dakshin Bastar Dantewada", "Chanderi": "Ashoknagar", "Maheshwar": "Khargone",
              "Ratlam": "Ratlam", "Gwalior": "Gwalior", "Jhabua": "Jhabua", "Paithani": "Aurangabad", "Paithan": "Aurangabad",
              "Kolhapuri": "Kolhapur", "Nashik": "Nashik", "Nasik": "Nashik", "Solapur": "Solapur", "Solapuri": "Solapur",
              "Puneri": "Pune", "Sangli": "Sangli", "Ratnagiri": "Ratnagiri", "Alphonso": "Ratnagiri", "Jalgaon": "Jalgaon",
              "Nagpur": "Nagpur", "Mahabaleshwar": "Satara", "Kangra": "Kangra", "Kullu": "Kullu", "Kinnauri": "Kinnaur",
              "Chamba": "Chamba", "Pashmina": "Srinagar", "Kani": "Srinagar", "Basohli": "Kathua", "Assam": None,
              "Muga": "Kamrup", "Tezpur": "Sonitpur", "Joha": None, "Naga": None, "Mizo": None, "Kandhamal": "Kandhamal",
              "Koraput": "Koraput", "Kotpad": "Koraput", "Sambalpuri": "Sambalpur", "Bomkai": "Ganjam",
              "Berhampur": "Ganjam", "Puri": "Puri", "Pipli": "Puri", "Cuttack": "Cuttack", "Mayurbhanj": "Mayurbhanj",
              "Bhagalpuri": "Bhagalpur", "Madhubani": "Madhubani", "Sikki": "Madhubani", "Gaya": "Gaya", "Silao": "Nalanda",
              "Banaganapalle": "Kurnool", "Guntur": "Guntur", "Machilipatnam": "Krishna", "Srikalahasti": "Chittoor",
              "Srikalahasthi": "Chittoor", "Tirupati": "Chittoor", "Kondapalli": "Krishna", "Uppada": "East Godavari",
              "Mangalagiri": "Guntur", "Venkatagiri": "Sri Potti Sriramulu Nellore", "Bobbili": "Vizianagaram",
              "Araku": "Visakhapatnam", "Etikoppaka": "Visakhapatnam", "Dharmavaram": "Anantapur", "Bandar": "Krishna",
              "Arani": "Tiruvannamalai", "Kovilpatti": "Thoothukkudi", "Dindigul": "Dindigul", "Palani": "Dindigul",
              "Kumbakonam": "Thanjavur", "Swamimalai": "Thanjavur", "Erode": "Erode", "Bhavani": "Erode",
              "Karaikudi": "Sivaganga", "Chettinad": "Sivaganga", "Virudhunagar": "Virudhunagar", "Srivilliputtur": "Virudhunagar",
              "Manapparai": "Tiruchirappalli", "Kodaikanal": "Dindigul", "Aranmula": "Pathanamthitta", "Payyanur": "Kannur",
              "Balaramapuram": "Thiruvananthapuram", "Kuthampully": "Thrissur", "Chendamangalam": "Ernakulam",
              "Wayanad": "Wayanad", "Malabar": None, "Pokkali": "Ernakulam", "Kaipad": "Kannur", "Nilambur": "Malappuram",
              "Tirur": "Malappuram", "Vazhakulam": "Ernakulam", "Marayoor": "Idukki", "Kanthalloor": "Idukki",
              "Goa": None, "Feni": "North Goa", "Bebinca": None, "Hapus": "Ratnagiri", "Devgad": "Sindhudurg",
              "Vengurla": "Sindhudurg", "Waigaon": "Wardha", "Bhiwapur": "Nagpur", "Ajara": "Kolhapur", "Ambemohar": "Pune",
              "Mangalwedha": "Solapur", "Sangola": "Solapur", "Lasalgaon": "Nashik", "Jalna": "Jalna", "Beed": "Bid",
              "Marathwada": None, "Kesar": "Junagadh", "Gir": "Junagadh", "Bhalia": "Ahmadabad", "Surti": "Surat",
              "Surat": "Surat", "Patan": "Patan", "Patola": "Patan", "Jamnagari": "Jamnagar", "Ahmedabad": "Ahmadabad",
              "Sankheda": "Vadodara", "Agates of Cambay": "Anand", "Khambhat": "Anand", "Pethapur": "Gandhinagar",
              "Tangaliya": "Surendranagar", "Rogan": "Kachchh", "Ajrakh": "Kachchh", "Ajrak": "Kachchh",
              "Bagh": "Dhar", "Datia": "Datia", "Tikamgarh": "Tikamgarh", "Rewa": "Rewa", "Sundarja": "Rewa",
              "Nagina": "Bijnor", "Khurja": "Bulandshahr", "Bhadohi": "Sant Ravidas Nagar (Bhadohi)", "Mirzapur": "Mirzapur",
              "Chunar": "Mirzapur", "Gorakhpur": "Gorakhpur", "Nizamabad": "Azamgarh", "Mathura": "Mathura",
              "Saharanpur": "Saharanpur", "Meerut": "Meerut", "Pilibhit": "Pilibhit", "Ghazipur": "Ghazipur",
              "Kalanamak": "Siddharthnagar", "Malihabadi": "Lucknow", "Dussehri": "Lucknow", "Chikan": "Lucknow",
              "Allahabadi": "Allahabad", "Prayagraj": "Allahabad", "Pratapgarh": "Pratapgarh", "Hathras": "Mahamaya Nagar",
              "Almora": "Almora", "Munsyari": "Pithoragarh", "Tehri": "Tehri Garhwal", "Uttarakhand": None,
              "Kumaon": None, "Garhwal": None, "Dehradun": "Dehradun", "Ramnagar": "Nainital", "Nainital": "Nainital",
              "Bodo": None, "Karbi": "Karbi Anglong", "Dima": "Dima Hasao", "Boka": None, "Judima": "Dima Hasao",
              "Sualkuchi": "Kamrup", "Majuli": "Jorhat", "Asharikandi": "Dhubri", "Sarthebari": "Barpeta",
              "Dalle": "Sikkim", "Mizoram": None, "Tripura": None, "Manipur": None, "Shaphee": None, "Chakhao": None,
              "Tawang": "Tawang", "Apatani": "Lower Subansiri", "Idu": "Dibang Valley", "Khaw": None,
              "Wancho": "Longding", "Adi": None, "Lakadong": "Jaintia Hills", "Memong": None, "Larnai": "Jaintia Hills",
              "Garo": None, "Khasi": None, "Chakshesang": "Phek", "Ladakh": "Leh (Ladakh)", "Leh": "Leh (Ladakh)",
              "Kargil": "Kargil", "Anantnag": "Anantnag", "Mushkbudji": "Anantnag", "Ramban": "Ramban",
              "Bhaderwah": "Doda", "Basmati": None, "Gondh": None, "Sohrai": "Hazaribagh", "Andaman": None}


def parse_india():
    t = soc.wikitext("List of geographical indications in India")
    rows = re.split(r"\n\|-[^\n]*", t[t.find("{|"):])[1:]
    out = []
    for r in rows:
        r = r.split("\n|}")[0]
        cells = [c.strip() for c in re.split(r"\n\||\|\|", "\n" + r.strip().lstrip("|")) if c.strip()]
        if len(cells) < 6:
            continue
        name_raw = cells[2]
        m = re.search(r"\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]", name_raw)
        link = m.group(1).strip() if m else None
        out.append(dict(serial=soc.strip_wiki(cells[0]), application_no=soc.strip_wiki(cells[1]),
                        name=soc.strip_wiki(name_raw), wiki_title=link, type_raw=soc.strip_wiki(cells[3]).strip("|"),
                        state_raw=soc.strip_wiki(cells[4]), year_text=soc.strip_wiki(cells[5])))
    return pd.DataFrame(out)


CAT = {"handicraft": "Handicraft", "handicrafts": "Handicraft", "handi crafts": "Handicraft", "textiles": "Handicraft (textile)",
       "agricultural": "Agricultural", "agriculture": "Agricultural", "food stuff": "Foodstuff", "manufactured": "Manufactured",
       "natural": "Natural goods", "natural goods": "Natural goods", "mineral": "Natural goods"}


def article_district(title, sub):
    """Most-mentioned district of the state in the lead (first 4000 chars) of the GI's Wikipedia article."""
    try:
        txt = soc.strip_wiki(soc.wikitext(title))[:4000]
    except Exception:
        return None
    best, bestn = None, 0
    for _, d in sub.iterrows():
        nm = re.sub(r"\s*\(.*\)", "", d["name"])
        keys = [nm] + [a for a, t in DIST_ALIAS.items() if t == d["name"] and a != nm]
        n = sum(len(re.findall(r"\b" + re.escape(k) + r"\b", txt)) for k in keys if len(k) >= 4)
        if n > bestn:
            best, bestn = d, n
    return best


def wd_coords(titles):
    titles = sorted(set(t for t in titles if isinstance(t, str)))
    out = []
    for i in range(0, len(titles), 120):
        part = titles[i:i + 120]
        vals = " ".join('"%s"@en' % t.replace("\\", "").replace('"', '\\"') for t in part)
        d = soc.sparql(f"gi_titles_{i // 120:02d}", '''SELECT ?title ?item ?coord ?pcoord ?sl WHERE {
  VALUES ?title { %s }
  ?art schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?title.
  ?item wikibase:sitelinks ?sl.
  OPTIONAL { ?item wdt:P625 ?coord }
  OPTIONAL { ?item wdt:P131 ?p. ?p wdt:P625 ?pcoord }
}''' % vals)
        out.append(d)
    d = pd.concat(out, ignore_index=True)
    d["c"] = d.coord.fillna(d.pcoord)
    d["src"] = np.where(d.coord.notna(), "wikidata P625", np.where(d.pcoord.notna(), "wikidata P131 P625", None))
    d = d.sort_values("src").drop_duplicates("title")
    ll = d.c.map(soc.parse_point)
    d["wlon"] = [a for a, b in ll]; d["wlat"] = [b for a, b in ll]
    return d.set_index("title")[["item", "wlon", "wlat", "src", "sl"]]


def main():
    g = gpd.read_file(H.INTERIM / "districts" / "india" / "districts.geojson")
    dist = pd.read_parquet(H.INTERIM / "districts" / "india" / "districts.parquet")[["district_id", "name", "admin1"]]
    g = g[["district_id", "geometry"]].merge(dist, on="district_id")
    g["state"] = np.where(g.name.isin(TELANGANA) & (g.admin1 == "Andhra Pradesh"), "Telangana", g.admin1)
    g.loc[g.name.isin(["Leh (Ladakh)", "Kargil"]), "state"] = "Ladakh"
    rp = g.to_crs(H.CRS_PROJ4).representative_point().to_crs(4326)
    g["rlon"], g["rlat"] = rp.x, rp.y
    st = g.dissolve(by="state").reset_index()
    srp = st.to_crs(H.CRS_PROJ4).representative_point().to_crs(4326)
    st_pt = {s: (x, y) for s, x, y in zip(st.state, srp.x, srp.y)}
    cities = pd.read_parquet(H.INTERIM / "cities" / "points_cities.parquet")
    cities = cities[cities.country == "IND"]

    gi = parse_india()
    gi["states"] = gi.state_raw.map(lambda s: [STATE_FIX.get(x.strip(), x.strip()) for x in s.split(",") if x.strip()])
    n0 = len(gi)
    gi = gi[~gi.states.map(lambda l: any(x in FOREIGN for x in l))].copy()
    print("India GI rows", n0, "after dropping foreign", len(gi))
    wd = wd_coords(gi.wiki_title)

    def in_state(lon, lat, states):
        if not np.isfinite(lon):
            return None
        from shapely.geometry import Point
        p = Point(lon, lat)
        hit = g[g.contains(p)]
        if len(hit) and hit.state.iloc[0] in states:
            return hit.iloc[0]
        return None

    recs = []
    for r in gi.itertuples():
        states = r.states
        lon = lat = np.nan; prec = None; did = None; qid = None; sl = np.nan
        w = wd.loc[r.wiki_title] if isinstance(r.wiki_title, str) and r.wiki_title in wd.index else None
        if w is not None:
            qid, sl = w["item"], float(w["sl"])
            hit = in_state(w.wlon, w.wlat, states)
            if hit is not None:
                lon, lat, prec, did = w.wlon, w.wlat, w.src, hit.district_id
        if prec is None and len(states) == 1:
            sub = g[g.state == states[0]]
            words = r.name
            best = None
            for alias, target in DIST_ALIAS.items():
                if target and re.search(r"\b" + re.escape(alias) + r"\b", words, re.I) and (sub.name == target).any():
                    best = sub[sub.name == target].iloc[0]; break
            if best is None:
                for _, d in sub.sort_values("name", key=lambda s: -s.str.len()).iterrows():
                    nm = re.sub(r"\s*\(.*\)", "", d["name"])
                    if len(nm) >= 4 and re.search(r"\b" + re.escape(nm) + r"\b", words, re.I):
                        best = d; break
            if best is not None:
                lon, lat, prec, did = best.rlon, best.rlat, "district", best.district_id
            else:
                cs = cities[cities.admin1.fillna("").str.contains(states[0].split(" ")[0], case=False)]
                for _, c in cs.iterrows():
                    if len(c["name"]) >= 4 and re.search(r"\b" + re.escape(c["name"]) + r"\b", words, re.I):
                        lon, lat, prec = c.lon, c.lat, "city"; break
            if prec is None and isinstance(r.wiki_title, str):
                best = article_district(r.wiki_title, sub)
                if best is not None:
                    lon, lat, prec, did = best.rlon, best.rlat, "district (named in article)", best.district_id
        if prec is None:
            s0 = states[0]
            if s0 in st_pt:
                lon, lat = st_pt[s0]; prec = "state" if len(states) == 1 else "multi-state (first listed)"
        yr = re.match(r"(\d{4})", r.year_text or "")
        recs.append(dict(id=f"gi_IND_{r.serial}", name=r.name, kind="geographical_indication",
                         category=CAT.get(r.type_raw.lower().strip(), r.type_raw), country="IND",
                         state=", ".join(states), district_id=did, lon=lon, lat=lat, geo_precision=prec,
                         year_registered=int(yr.group(1)) if yr else None, year_text=r.year_text,
                         gi_status="registered GI (India GI Registry)", application_no=r.application_no,
                         wikidata=qid, sitelinks=sl,
                         wiki_url=soc.wp_url(r.wiki_title) if isinstance(r.wiki_title, str) else None,
                         text=None, source="wikipedia_gi_india; gi_registry_india"))
    ind = pd.DataFrame(recs)
    if ind.district_id.isna().any():   # attach district for city/state points
        from shapely.geometry import Point
        for i in ind.index[ind.district_id.isna() & ind.lon.notna()]:
            hit = g[g.contains(Point(ind.at[i, "lon"], ind.at[i, "lat"]))]
            if len(hit):
                ind.at[i, "district_id"] = hit.district_id.iloc[0]
    print(ind.geo_precision.value_counts(dropna=False).to_string())
    print(ind.category.value_counts().to_string())

    bgd = bangladesh()
    other = curated()
    df = pd.concat([ind, bgd, other], ignore_index=True)
    df = soc.to_hex(df, keep_outside=True)
    df["year_registered"] = pd.to_numeric(df.year_registered, errors="coerce").astype("Int64")
    df.to_parquet(soc.OUT / "points_gi.parquet", index=False)
    print(len(df), "GI/famous products;", df.country.value_counts().to_dict(), "no hex:", df.hex_id.isna().sum())


def bangladesh():
    t = soc.wikitext("List of geographical indications in Bangladesh")
    rows = re.split(r"\n\|-[^\n]*", t[t.find("{|"):])[1:]
    rest = pd.read_parquet(H.INTERIM / "districts" / "rest" / "districts.parquet")
    b = rest[rest.country == "BGD"][["district_id", "name", "x_lon", "x_lat"]]
    gg = gpd.read_file(H.INTERIM / "districts" / "rest" / "districts.geojson")
    gg = gg[gg.district_id.str.startswith("BGD")]
    rp = gg.to_crs(H.CRS_PROJ4).representative_point().to_crs(4326)
    pts = dict(zip(gg.district_id, zip(rp.x, rp.y)))
    ALIAS = {"Bogra": "Bogura", "Comilla": "Cumilla", "Netrokona": "Netrakona", "Chapai Nawabganj": "Chapainababganj",
             "Chapainawabganj": "Chapainababganj", "Rangpur Division": "Rangpur"}
    out = []
    for r in rows:
        r = r.split("\n|}")[0]
        cells = [c.strip() for c in re.split(r"\n\||\|\|", "\n" + r.strip().lstrip("|")) if c.strip() or True]
        cells = [c for c in cells][1:] if cells and cells[0] == "" else cells
        if len(cells) < 6 or not re.match(r"^\d+$", soc.strip_wiki(cells[0])):
            continue
        name = soc.strip_wiki(cells[1]); typ = soc.strip_wiki(cells[2])
        reg = soc.strip_wiki(cells[3]); cert = soc.strip_wiki(cells[4]); place = soc.strip_wiki(cells[5])
        m = re.search(r"\[\[([^\]|#]+)", cells[1]); link = m.group(1) if m else None
        yr = re.search(r"(\d{4})", reg or cert or "")
        first = re.sub(r" District$", "", place.split(",")[0].strip())
        first = ALIAS.get(first, first)
        hit = b[b.name.str.lower() == first.lower()]
        if len(hit):
            did = hit.district_id.iloc[0]; lon, lat = pts[did]; prec = "district"
        else:
            did = None; lon = lat = np.nan; prec = "national (no point)"
        out.append(dict(id=f"gi_BGD_{soc.strip_wiki(cells[0])}", name=name, kind="geographical_indication",
                        category=CAT.get(typ.lower(), typ.title()), country="BGD", state=place, district_id=did,
                        lon=lon, lat=lat, geo_precision=prec, year_registered=int(yr.group(1)) if yr else None,
                        year_text=f"registered {reg}; certificate {cert}".strip(), gi_status="registered GI (Bangladesh DPDT)",
                        wiki_url=soc.wp_url(link) if link else None, source="wikipedia_gi_bangladesh; dpdt_bangladesh"))
    d = pd.DataFrame(out)
    print("Bangladesh GIs", len(d))
    return d


# (name, category, country, place, lon, lat, status, year, text, wikipedia title)
CURATED = [
    ("Basmati rice (Pakistan)", "Agricultural", "PAK", "Kalar tract, Punjab", 74.2, 32.2,
     "registered GI (IPO Pakistan, GI Act 2020)", 2021,
     "Long-grain aromatic rice of the Punjab plains; FAO places Pakistan's original basmati area in the Kalar tract between the Ravi and Chenab.", "Basmati"),
    ("Himalayan pink salt", "Natural goods", "PAK", "Khewra, Jhelum District", 73.03, 32.65,
     "famous product (GI registration status not verified)", None,
     "Rock salt mined in the Salt Range, chiefly at the Khewra Salt Mine, and exported worldwide.", "Himalayan salt"),
    ("Sindhri mango", "Agricultural", "PAK", "Mirpur Khas, Sindh", 69.0, 25.53,
     "registered GI (Pakistan)", None, "Early-season mango cultivar from Sindh, registered as a geographical indication in Pakistan.",
     "Sindhri mango"),
    ("Chaunsa mango", "Agricultural", "PAK", "Multan / Rahim Yar Khan, Punjab", 71.47, 30.2,
     "famous product (GI registration status not verified)", None, "Late-season sweet mango widely grown in southern Punjab.",
     "Chaunsa mango"),
    ("Multani sohan halwa", "Foodstuff", "PAK", "Multan", 71.47, 30.2, "famous product", None,
     "Dense sweet of wheat, milk, sugar and ghee associated with Multan.", "Sohan halwa"),
    ("Peshawari chappal", "Handicraft", "PAK", "Peshawar", 71.58, 34.01, "famous product", None,
     "Traditional leather sandal of Peshawar and Khyber Pakhtunkhwa.", "Peshawari chappal"),
    ("Kinnow", "Agricultural", "PAK", "Sargodha, Punjab", 72.67, 32.08, "famous product", None,
     "Mandarin hybrid; Sargodha district is the main growing area in Pakistan.", "Kinnow"),
    ("Ajrak (Sindh)", "Handicraft (textile)", "PAK", "Sindh (Hala, Bhit Shah)", 68.6, 25.6, "famous product", None,
     "Block-printed cloth in indigo and madder, a symbol of Sindhi identity.", "Ajrak"),
    ("Ceylon tea", "Agricultural", "LKA", "Central Highlands (Nuwara Eliya)", 80.78, 6.97,
     "certification mark (Sri Lanka Tea Board Lion Logo, registered in 98 countries)", None,
     "Black tea of Sri Lanka's hill country; the Lion Logo marks 100% Ceylon tea packed in Sri Lanka.", "Ceylon tea"),
    ("Ceylon cinnamon", "Agricultural", "LKA", "Southern & Western provinces", 80.2, 6.2,
     "EU Protected Geographical Indication (2022)", 2022,
     "True cinnamon, Cinnamomum verum, native to Sri Lanka; the island has long been the main producer.", "Cinnamomum verum"),
    ("Nepal orthodox tea (Ilam)", "Agricultural", "NPL", "Ilam", 87.93, 26.91,
     "collective trademark (Nepal Tea Quality); no GI law in Nepal", None,
     "High-grown orthodox tea of eastern Nepal, centred on Ilam.", "Nepali tea"),
    ("Chyangra pashmina", "Handicraft (textile)", "NPL", "Kathmandu", 85.32, 27.71,
     "collective trademark (Chyangra Pashmina, Nepal Pashmina Industries Association)", None,
     "Fine cashmere from the Himalayan Chyangra goat, woven mainly in the Kathmandu valley.", "Pashmina"),
    ("Lokta paper", "Handicraft", "NPL", "Baglung / Kathmandu", 83.59, 28.27, "famous product", None,
     "Handmade paper from the bark of Daphne shrubs, used for official documents for centuries.", "Lokta paper"),
    ("Bhutanese red rice", "Agricultural", "BTN", "Paro valley", 89.41, 27.43, "famous product", None,
     "Medium-grain red japonica rice grown at altitude, a staple of Bhutanese cuisine.", "Bhutanese red rice"),
    ("Maldives fish (hikimas)", "Foodstuff", "MDV", "Malé", 73.51, 4.18, "famous product", None,
     "Cured, dried skipjack tuna, the base of Maldivian cooking and a historic export.", "Maldive fish"),
]


def curated():
    out = []
    for i, (n, c, co, place, lon, lat, status, yr, text, title) in enumerate(CURATED):
        out.append(dict(id=f"gi_{co}_c{i:02d}", name=n, kind="geographical_indication" if status.startswith(("registered GI", "EU Protected")) else "famous_product",
                        category=c, country=co, state=place, district_id=None, lon=lon, lat=lat,
                        geo_precision="town/region (curated)", year_registered=yr, year_text=None, gi_status=status,
                        wiki_url=soc.wp_url(title), text=text, source="wikipedia_products; " +
                        {"PAK": "ipo_pakistan", "LKA": "srilanka_tea_board_eu_pgi", "NPL": "nepal_trademarks",
                         "BTN": "wikipedia_products", "MDV": "wikipedia_products"}[co]))
    return pd.DataFrame(out)


if __name__ == "__main__":
    main()
