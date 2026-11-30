"""Step 2 (cities): harmonise official census city lists + Wikidata + GHSL UCDB into Civ cities.

Inputs (all cached by 61_cities_fetch.py):
  * Wikipedia list pages that tabulate official census figures (India 2011 cities + UAs, Pakistan 2023,
    Bangladesh 2022 city corporations, Nepal 2021, Sri Lanka 2012, Maldives 2022)
  * Wikidata settlements with population (QIDs, coordinates, extra towns: India/Bangladesh/Bhutan)
  * GHSL UCDB R2024A urban-centre polygons (2025 epoch) for metro footprints and a harmonised metro pop

Outputs:
  data/interim/cities/points_cities.parquet
  data/interim/cities/urban_centres.geojson
"""
from __future__ import annotations
import io, json, re, sys, time, unicodedata, urllib.parse
from pathlib import Path

import numpy as np
import pandas as pd
import geopandas as gpd
from shapely.geometry import Point

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import hexgrid as H
import wiki
import city_pops
from importlib import import_module
fetch = import_module("61_cities_fetch")

OUT = H.INTERIM / "cities"
OUT.mkdir(parents=True, exist_ok=True)
MOLL = "ESRI:54009"
ISO_NAME = {"IND": "India", "PAK": "Pakistan", "BGD": "Bangladesh", "NPL": "Nepal", "BTN": "Bhutan",
            "LKA": "Sri Lanka", "MDV": "Maldives"}

# ------------------------------------------------------------------ names
ALIASES = {  # old/alt spelling -> canonical (lower-case, normalised)
    "bangalore": "bengaluru", "gurgaon": "gurugram", "allahabad": "prayagraj", "calcutta": "kolkata",
    "bombay": "mumbai", "madras": "chennai", "trivandrum": "thiruvananthapuram", "calicut": "kozhikode",
    "cochin": "kochi", "poona": "pune", "baroda": "vadodara", "mysore": "mysuru", "mangalore": "mangaluru",
    "belgaum": "belagavi", "gulbarga": "kalaburagi", "shimoga": "shivamogga", "tumkur": "tumakuru",
    "bellary": "ballari", "pondicherry": "puducherry", "port blair": "sri vijaya puram",
    "srivijayapuram": "sri vijaya puram", "chittagong": "chattogram", "comilla": "cumilla",
    "barisal": "barishal", "bogra": "bogura", "jessore": "jashore", "durg bhilainagar": "bhilai",
    "durg-bhilainagar": "bhilai", "bhilai nagar": "bhilai", "hubli-dharwad": "hubballi-dharwad",
    "hubli dharwad": "hubballi-dharwad", "aurangabad maharashtra": "chhatrapati sambhajinagar",
    "gurgaon city": "gurugram", "sas nagar": "mohali", "sahibzada ajit singh nagar": "mohali",
    "new bombay": "navi mumbai", "lyallpur": "faisalabad", "sri jayewardenepura kotte": "sri jayawardenepura kotte",
    "kotte": "sri jayawardenepura kotte", "phuentsholing": "phuntsholing", "male": "male", "malé": "male",
    "dehiwala- mount lavinia": "dehiwala-mount lavinia", "dehiwala mount lavinia": "dehiwala-mount lavinia",
    "janakpurdham": "janakpur", "janakpur dham": "janakpur", "dera ghazi khan": "dera ghazi khan",
    "d.g. khan": "dera ghazi khan", "gangtok": "gangtok", "vizag": "visakhapatnam", "benares": "varanasi",
    "kanpur nagar": "kanpur", "ahilyanagar": "ahmednagar", "chhatrapati sambhajinagar": "aurangabad",
    "dharashiv": "osmanabad", "mumbai suburban": "mumbai",
}


def norm(s: str) -> str:
    if s is None or (isinstance(s, float) and np.isnan(s)):
        return ""
    s = str(s)
    s = re.sub(r"\[.*?\]|\(.*?\)|[‡†*#]", "", s)
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    s = s.lower().strip()
    s = re.sub(r"\b(municipal corporation|city corporation|metropolitan city|sub-metropolitan city|municipality|city|u\.a\.)\b", "", s)
    s = re.sub(r"[^a-z0-9\- ]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return ALIASES.get(s, s)


def clean_name(s):
    return re.sub(r"\s+(Municipal Corporation|Municipality|City Corporation|Paurashava)$", "", str(s)).strip()


def num(v):
    if v is None:
        return np.nan
    if isinstance(v, (int, float, np.integer, np.floating)):
        return float(v)
    m = re.match(r"\s*([\d,\.]+)", str(v))
    if not m:
        return np.nan
    try:
        return float(m.group(1).replace(",", ""))
    except ValueError:
        return np.nan


def coord_from_text(s):
    if not isinstance(s, str):
        return (np.nan, np.nan)
    m = re.search(r"(-?[\d.]+)°([NS])\s*(-?[\d.]+)°([EW])", s.split("/")[-1])
    if not m:
        return (np.nan, np.nan)
    lat = float(m.group(1)) * (1 if m.group(2) == "N" else -1)
    lon = float(m.group(3)) * (1 if m.group(4) == "E" else -1)
    return (lon, lat)


def link_title(link):
    if not isinstance(link, str) or not link.startswith("/wiki/"):
        return None
    return urllib.parse.unquote(link[6:]).replace("_", " ").split("#")[0]


def wp_tables(title):
    return pd.read_html(io.StringIO(wiki.wp_html(title)), extract_links="body")


def cell(t, i, j):
    v = t.iat[i, j]
    return v if isinstance(v, tuple) else (v, None)


# ------------------------------------------------------------------ sources
def load_wikidata():
    """All settlement-like Wikidata items for the 7 countries: one row per item with best population."""
    frames = []
    for iso in ISO_NAME:
        d = pd.read_csv(H.RAW / "wikidata" / f"cities_{iso}_v2.csv")
        d["iso"] = iso
        frames.append(d)
    d = pd.concat(frames, ignore_index=True)
    for c in ["item", "types", "capital_of"]:
        d[c] = d[c].fillna("").astype(object).map(lambda v: str(v).replace("http://www.wikidata.org/entity/", ""))
    d["year"] = pd.to_numeric(d["date"].astype(object).map(lambda v: str(v)[:4]), errors="coerce")
    d["article"] = d["article"].astype(object).map(
        lambda a: urllib.parse.unquote(a.replace("https://en.wikipedia.org/wiki/", "")).replace("_", " ")
        if isinstance(a, str) else None)
    xy = d["coord"].str.extract(r"Point\(([-\d.]+) ([-\d.]+)\)").astype(float)
    d["lon"], d["lat"] = xy[0], xy[1]
    bad_types = {"Q1149652", "Q122987743", "Q122987724", "Q122987738", "Q122987710", "Q131541", "Q12443800",
                 "Q3146899", "Q82794", "Q6465", "Q467745", "Q2140220", "Q620471", "Q23442", "Q15072309",
                 "Q6256", "Q3624078", "Q1207592", "Q622499", "Q123705", "Q188509", "Q34763", "Q152732",
                 "Q2985357", "Q3812392", "Q1907114", "Q702492", "Q20725872", "Q108822885", "Q56436498", "Q42744322", "Q1802419", "Q17149264", "Q1062710", "Q12759805"}
    d["bad"] = d["types"].map(lambda t: bool(set(t.split("|")) & bad_types))
    d["bad"] |= d["itemLabel"].astype(str).str.contains(
        r"district|block|mandal|taluk|tehsil|diocese|division|constituency|Lok Sabha|Assembly|State\b|Pradesh|"
        r"circle|range|tahsil|Region|Upazila|Thana|Atoll|Dzongkhag|Province|Zone|refugee|camp|Union Council|"
        r"Rural Municipality|Gaunpalika|Island$|Cantonment Board|tehsil|Agency|Valley|Metropolitan Area|"
        r"Metropolitan Region|Urban Agglomeration|Capital Region|Planning Area|eparchy|archdiocese|archeparchy", case=False, regex=True)
    d = d[~d["bad"] & d["lon"].notna()].copy()
    # best population per item: India prefers census 2011, others the latest dated statement
    d["is2011"] = (d["iso"] == "IND") & (d["year"] == 2011)
    d = d.sort_values(["item", "is2011", "year"], na_position="first")
    d = d.drop_duplicates("item", keep="last").reset_index(drop=True)
    d["nname"] = d["itemLabel"].map(norm)
    return d


def src_india():
    rows = []
    t = wp_tables("List of cities in India by population")[0]
    for i in range(len(t)):
        name, link = cell(t, i, 0)
        state = cell(t, i, 1)[0]
        if state == "India":
            continue
        lon, lat = coord_from_text(cell(t, i, 5)[0])
        rows.append(dict(name=re.sub(r"[‡†*]", "", name).strip(), article=link_title(link), country="IND",
                         admin1=state, pop_official=num(cell(t, i, 2)[0]), pop_official_year=2011,
                         pop_official_type="city", lon=lon, lat=lat, src="wp_india_cities"))
    ua = wp_tables("List of million-plus urban agglomerations in India")[0]
    uas = []
    for i in range(len(ua)):
        name, link = cell(ua, i, 0)
        lvl = cell(ua, i, 1)[0]
        uas.append(dict(name=re.sub(r"\[.*?\]", "", name).strip(), article=link_title(link), level=lvl,
                        admin1=cell(ua, i, 2)[0], pop=num(cell(ua, i, 4)[0])))
    return rows, pd.DataFrame(uas)


def src_pakistan():
    ts = wp_tables("List of cities in Pakistan by population")
    t = ts[0]
    rows = []
    for i in range(len(t)):
        name, link = cell(t, i, 0)
        lon, lat = coord_from_text(cell(t, i, 6)[0])
        rows.append(dict(name=name.strip(), article=link_title(link), country="PAK", admin1=cell(t, i, 4)[0],
                         pop_official=num(cell(t, i, 1)[0]), pop_official_year=2023, pop_official_type="city",
                         lon=lon, lat=lat, src="wp_pakistan_cities"))
    return rows


def src_bangladesh():
    t = wp_tables("List of cities and towns in Bangladesh")[2]
    rows = []
    for i in range(len(t)):
        name, link = cell(t, i, 0)
        rows.append(dict(name=name.strip(), article=link_title(link), country="BGD", admin1=cell(t, i, 4)[0] + " Division",
                         pop_official=num(cell(t, i, 1)[0]), pop_official_year=2022,
                         pop_official_type="city corporation", lon=np.nan, lat=np.nan, src="wp_bangladesh_cc"))
    return rows


def src_nepal():
    ts = wp_tables("List of cities in Nepal")
    rows = []
    for k, typ in [(1, "metropolitan city"), (2, "sub-metropolitan city"), (3, "municipality")]:
        t = ts[k]
        for i in range(len(t)):
            name, link = cell(t, i, 0)
            p = num(cell(t, i, 4)[0])
            if typ == "municipality" and not p >= 100000:
                continue
            rows.append(dict(name=name.strip(), article=link_title(link), country="NPL",
                             admin1=cell(t, i, 3)[0] + " Province", pop_official=p, pop_official_year=2021,
                             pop_official_type=typ, lon=np.nan, lat=np.nan, src="wp_nepal_cities"))
    return rows


def src_srilanka():
    t = wp_tables("List of cities in Sri Lanka")[0]
    rows = []
    for i in range(len(t)):
        name, link = cell(t, i, 0)
        # name cell holds English + Sinhala + Tamil; keep leading latin part
        en = re.match(r"[A-Za-z\-\. ]+", name).group(0).strip()
        lon, lat = coord_from_text(cell(t, i, 10)[0])
        rows.append(dict(name=en, article=link_title(link), country="LKA", admin1=cell(t, i, 4)[0] + " Province",
                         pop_official=num(cell(t, i, 6)[0]), pop_official_year=2012,
                         pop_official_type="municipality", lon=lon, lat=lat, src="wp_srilanka_cities",
                         pop_conurbation_2012=num(cell(t, i, 5)[0])))
    return rows


def src_maldives():
    t = wp_tables("List of cities in the Maldives")[2]
    tot = {}
    for i in range(len(t)):
        atoll = str(cell(t, i, 0)[0])
        p = num(cell(t, i, 2)[0])
        key = "Malé" if atoll.startswith("Malé") else ("Addu City" if "Addu City" in atoll else None)
        if key and p == p:
            tot[key] = tot.get(key, 0) + p
    t1 = wp_tables("List of cities in the Maldives")[1]
    for i in range(len(t1)):
        if str(cell(t1, i, 1)[0]).startswith("Fuvahmulah"):
            tot["Fuvahmulah"] = num(cell(t1, i, 5)[0])
    rows = []
    for k, art in [("Malé", "Malé"), ("Addu City", "Addu City"), ("Fuvahmulah", "Fuvahmulah")]:
        rows.append(dict(name=k, article=art, country="MDV", admin1=None, pop_official=tot.get(k, np.nan),
                         pop_official_year=2022, pop_official_type="city (sum of island/district pops)",
                         lon=np.nan, lat=np.nan, src="wp_maldives_cities"))
    return rows


# Bhutan: the 4 thromdes + Paro; Bhutan's 2017 census (PHCB) urban pops read from the English Wikipedia
# infoboxes (wikitext) — values are kept only if the infobox gives a number.
BHUTAN = ["Thimphu", "Phuntsholing", "Gelephu", "Samdrup Jongkhar", "Paro, Bhutan"]

# National + admin1 capitals (states/UTs, provinces, divisions).  Names are matched to list rows or
# Wikidata; `article` used to resolve coordinates.  (country, name, article, admin1, level)
CAPITALS = [
    ("IND", "New Delhi", "New Delhi", "Delhi", "national"),
    ("PAK", "Islamabad", "Islamabad", "Islamabad Capital Territory", "national"),
    ("BGD", "Dhaka", "Dhaka", "Dhaka Division", "national"),
    ("NPL", "Kathmandu", "Kathmandu", "Bagmati Province", "national"),
    ("BTN", "Thimphu", "Thimphu", "Thimphu", "national"),
    ("LKA", "Sri Jayawardenepura Kotte", "Sri Jayawardenepura Kotte", "Western Province", "national"),
    ("LKA", "Colombo", "Colombo", "Western Province", "national"),  # executive / commercial capital
    ("MDV", "Malé", "Malé", None, "national"),
    # India states
    ("IND", "Amaravati", "Amaravati", "Andhra Pradesh", "admin1"),
    ("IND", "Itanagar", "Itanagar", "Arunachal Pradesh", "admin1"),
    ("IND", "Dispur", "Dispur", "Assam", "admin1"),
    ("IND", "Patna", "Patna", "Bihar", "admin1"),
    ("IND", "Raipur", "Raipur", "Chhattisgarh", "admin1"),
    ("IND", "Panaji", "Panaji", "Goa", "admin1"),
    ("IND", "Gandhinagar", "Gandhinagar", "Gujarat", "admin1"),
    ("IND", "Chandigarh", "Chandigarh", "Chandigarh", "admin1"),  # Punjab, Haryana, UT
    ("IND", "Shimla", "Shimla", "Himachal Pradesh", "admin1"),
    ("IND", "Ranchi", "Ranchi", "Jharkhand", "admin1"),
    ("IND", "Bengaluru", "Bengaluru", "Karnataka", "admin1"),
    ("IND", "Thiruvananthapuram", "Thiruvananthapuram", "Kerala", "admin1"),
    ("IND", "Bhopal", "Bhopal", "Madhya Pradesh", "admin1"),
    ("IND", "Mumbai", "Mumbai", "Maharashtra", "admin1"),
    ("IND", "Imphal", "Imphal", "Manipur", "admin1"),
    ("IND", "Shillong", "Shillong", "Meghalaya", "admin1"),
    ("IND", "Aizawl", "Aizawl", "Mizoram", "admin1"),
    ("IND", "Kohima", "Kohima", "Nagaland", "admin1"),
    ("IND", "Bhubaneswar", "Bhubaneswar", "Odisha", "admin1"),
    ("IND", "Jaipur", "Jaipur", "Rajasthan", "admin1"),
    ("IND", "Gangtok", "Gangtok", "Sikkim", "admin1"),
    ("IND", "Chennai", "Chennai", "Tamil Nadu", "admin1"),
    ("IND", "Hyderabad", "Hyderabad", "Telangana", "admin1"),
    ("IND", "Agartala", "Agartala", "Tripura", "admin1"),
    ("IND", "Lucknow", "Lucknow", "Uttar Pradesh", "admin1"),
    ("IND", "Dehradun", "Dehradun", "Uttarakhand", "admin1"),
    ("IND", "Kolkata", "Kolkata", "West Bengal", "admin1"),
    # India union territories
    ("IND", "Sri Vijaya Puram", "Port Blair", "Andaman and Nicobar Islands", "admin1"),
    ("IND", "Daman", "Daman, Daman and Diu", "Dadra and Nagar Haveli and Daman and Diu", "admin1"),
    ("IND", "Delhi", "Delhi", "Delhi", "admin1"),
    ("IND", "Srinagar", "Srinagar", "Jammu and Kashmir", "admin1"),
    ("IND", "Jammu", "Jammu", "Jammu and Kashmir", "admin1"),  # winter capital
    ("IND", "Leh", "Leh", "Ladakh", "admin1"),
    ("IND", "Kavaratti", "Kavaratti", "Lakshadweep", "admin1"),
    ("IND", "Puducherry", "Pondicherry", "Puducherry", "admin1"),
    # Pakistan provinces / territories
    ("PAK", "Lahore", "Lahore", "Punjab", "admin1"),
    ("PAK", "Karachi", "Karachi", "Sindh", "admin1"),
    ("PAK", "Peshawar", "Peshawar", "Khyber Pakhtunkhwa", "admin1"),
    ("PAK", "Quetta", "Quetta", "Balochistan", "admin1"),
    ("PAK", "Gilgit", "Gilgit", "Gilgit-Baltistan", "admin1"),
    ("PAK", "Muzaffarabad", "Muzaffarabad", "Azad Kashmir", "admin1"),
    # Bangladesh divisions
    ("BGD", "Chattogram", "Chittagong", "Chattogram Division", "admin1"),
    ("BGD", "Khulna", "Khulna", "Khulna Division", "admin1"),
    ("BGD", "Rajshahi", "Rajshahi", "Rajshahi Division", "admin1"),
    ("BGD", "Sylhet", "Sylhet", "Sylhet Division", "admin1"),
    ("BGD", "Barishal", "Barisal", "Barishal Division", "admin1"),
    ("BGD", "Rangpur", "Rangpur, Bangladesh", "Rangpur Division", "admin1"),
    ("BGD", "Mymensingh", "Mymensingh", "Mymensingh Division", "admin1"),
    # Nepal provinces
    ("NPL", "Biratnagar", "Biratnagar", "Koshi Province", "admin1"),
    ("NPL", "Janakpur", "Janakpur", "Madhesh Province", "admin1"),
    ("NPL", "Hetauda", "Hetauda", "Bagmati Province", "admin1"),
    ("NPL", "Pokhara", "Pokhara", "Gandaki Province", "admin1"),
    ("NPL", "Deukhuri", "Deukhuri", "Lumbini Province", "admin1"),
    ("NPL", "Birendranagar", "Birendranagar", "Karnali Province", "admin1"),
    ("NPL", "Godawari", "Godawari, Kailali", "Sudurpashchim Province", "admin1"),
    # Sri Lanka provinces
    ("LKA", "Kandy", "Kandy", "Central Province", "admin1"),
    ("LKA", "Galle", "Galle", "Southern Province", "admin1"),
    ("LKA", "Jaffna", "Jaffna", "Northern Province", "admin1"),
    ("LKA", "Trincomalee", "Trincomalee", "Eastern Province", "admin1"),
    ("LKA", "Kurunegala", "Kurunegala", "North Western Province", "admin1"),
    ("LKA", "Anuradhapura", "Anuradhapura", "North Central Province", "admin1"),
    ("LKA", "Badulla", "Badulla", "Uva Province", "admin1"),
    ("LKA", "Ratnapura", "Ratnapura", "Sabaragamuwa Province", "admin1"),
]

# Satellites always folded into a metro (in addition to the GHSL-footprint rule).  satellite -> metro
FORCE_MERGE = {
    "IND": {"new delhi": "delhi", "ghaziabad": "delhi", "faridabad": "delhi", "gurugram": "delhi", "noida": "delhi",
            "greater noida": "delhi", "loni": "delhi", "delhi cantonment": "delhi",
            "thane": "mumbai", "navi mumbai": "mumbai", "kalyan-dombivli": "mumbai", "ulhasnagar": "mumbai",
            "ambarnath": "mumbai", "badlapur": "mumbai", "kulgaon badlapur": "mumbai", "mira-bhayandar": "mumbai",
            "bhiwandi": "mumbai", "vasai-virar": "mumbai", "panvel": "mumbai", "mira bhayandar": "mumbai",
            "vasai virar": "mumbai", "kalyan dombivli": "mumbai",
            "howrah": "kolkata", "secunderabad": "hyderabad", "pimpri-chinchwad": "pune", "pimpri chinchwad": "pune",
            "dispur": "guwahati", "mohali": "chandigarh", "panchkula": "chandigarh",
            "bidhannagar": "kolkata", "rajarhat gopalpur": "kolkata", "gopalpur": "kolkata",
            "bahadurgarh": "delhi"},
    "PAK": {"rawalpindi": "islamabad", "kotri": "hyderabad"},
    "BGD": {"narayanganj": "dhaka", "gazipur": "dhaka", "tongi": "dhaka", "savar": "dhaka", "siddhirganj": "dhaka",
            "tarabo": "dhaka", "sreepur": "dhaka", "kaliakair": "dhaka"},
    "NPL": {"lalitpur": "kathmandu", "bhaktapur": "kathmandu", "budhanilkantha": "kathmandu", "tarakeshwar": "kathmandu",
            "gokarneshwar": "kathmandu", "tokha": "kathmandu", "chandragiri": "kathmandu", "suryabinayak": "kathmandu",
            "kageshwari-manohara": "kathmandu", "kageshwari manohara": "kathmandu", "nagarjun": "kathmandu",
            "kirtipur": "kathmandu", "madhyapur thimi": "kathmandu", "godawari lalitpur": "kathmandu"},
    "LKA": {"dehiwala-mount lavinia": "colombo", "moratuwa": "colombo", "sri jayawardenepura kotte": "colombo",
            "kolonnawa": "colombo"},
}
LIST_ERRORS = {"mahasi", "shirur"}
INSIDE_OTHER = {"tongi", "siddhirganj"}  # Tongi is in Gazipur City Corp., Siddhirganj in Narayanganj City Corp.
# capitals that are separate places and must never be folded into a neighbour by the GHSL rule
PROTECT = {"gandhinagar", "cuttack", "secunderabad_never"}
GHSL_ONLY_MIN = 250_000  # GHSL 2025 urban-centre pop threshold for adding centres without a listed city
MERGE_KM = 30.0       # GHSL rule: same urban centre AND within this distance of the metro's primary
MERGE_RATIO = 0.5     # ... AND satellite smaller than this share of the primary (twin cities stay separate)
PRIMARY_NAME = {"islamabad": "Islamabad", "delhi": "Delhi", "chattogram": "Chattogram", "barishal": "Barishal",
                "phuntsholing": "Phuntsholing"}
BTN_ADMIN1 = {"Thimphu": "Thimphu", "Phuntsholing": "Chukha", "Paro": "Paro", "Gelephu": "Sarpang",
              "Samdrup Jongkhar": "Samdrup Jongkhar"}
BGD_DIV = {"chittagong": "Chattogram", "chattogram": "Chattogram", "barisal": "Barishal", "barishal": "Barishal",
           "dhaka": "Dhaka", "khulna": "Khulna", "rajshahi": "Rajshahi", "rangpur": "Rangpur", "sylhet": "Sylhet",
           "mymensingh": "Mymensingh"}


def haversine_km(lon1, lat1, lon2, lat2):
    lon1, lat1, lon2, lat2 = map(np.radians, [lon1, lat1, lon2, lat2])
    a = np.sin((lat2 - lat1) / 2) ** 2 + np.cos(lat1) * np.cos(lat2) * np.sin((lon2 - lon1) / 2) ** 2
    return 6371.0 * 2 * np.arcsin(np.sqrt(a))


def wikitext_pops(titles):
    """population_total from infoboxes (one batched API call)."""
    dest = wiki.RAW_WP / "info" / "bhutan_wikitext.json"
    url = ("https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=revisions&rvprop=content"
           "&rvslots=main&titles=" + urllib.parse.quote("|".join(titles)))
    wiki._curl(url, dest)
    j = json.loads(dest.read_text())["query"]
    redir = {r["from"]: r["to"] for r in j.get("redirects", [])}
    out = {}
    pages = {p["title"]: p for p in j["pages"].values()}
    for t in titles:
        p = pages.get(redir.get(t, t))
        if not p or "revisions" not in p:
            continue
        txt = p["revisions"][0]["slots"]["main"]["*"]
        m = re.search(r"\|\s*population_total\s*=\s*([\d,]+)", txt)
        y = re.search(r"\|\s*population_as_of\s*=\s*[^\n]*?(\d{4})", txt)
        out[t] = (num(m.group(1)) if m else np.nan, int(y.group(1)) if y else np.nan)
    return out


# ------------------------------------------------------------------ main
def main():
    wd = load_wikidata()
    wd_by_article = {a: r for a, r in zip(wd["article"], wd.to_dict("records")) if a}

    ind_rows, ua = src_india()
    rows = ind_rows + src_pakistan() + src_bangladesh() + src_nepal() + src_srilanka() + src_maldives()

    # Bhutan
    bp = wikitext_pops(BHUTAN)
    for t in BHUTAN:
        p, y = bp.get(t, (np.nan, np.nan))
        rows.append(dict(name=t.split(",")[0], article=t, country="BTN", admin1=None, pop_official=p,
                         pop_official_year=y, pop_official_type="town (thromde)", lon=np.nan, lat=np.nan,
                         src="wp_bhutan_infobox"))

    df = pd.DataFrame(rows)
    df["nname"] = df["name"].map(norm)
    # list-page rows that are not cities (CD blocks / tehsil totals mis-listed as cities)
    df = df[~((df.country == "IND") & df.nname.isin(LIST_ERRORS))].reset_index(drop=True)

    # Wikidata extras: India (census-2011 pop >= 100k) and Bangladesh (pourashavas >= 100k)
    have = set(zip(df.country, df.nname))
    have_art = set(df.article.dropna())
    extra = []
    for r in wd.itertuples():
        if r.iso not in ("IND", "BGD"):
            continue
        if not (r.pop >= 100000):
            continue
        if r.iso == "IND" and not (r.year == 2011):
            continue
        if r.iso == "BGD" and not (r.year >= 2011):
            continue
        if (r.iso, r.nname) in have or (r.article in have_art):
            continue
        t = set(r.types.split("|"))
        if not t & {"Q515", "Q1549591", "Q486972", "Q3957", "Q18918041", "Q58339518", "Q6936225", "Q51929311",
                    "Q11271835", "Q200250", "Q174844", "Q105074756", "Q15284", "Q112684326", "Q6958514",
                    "Q1637706", "Q5119", "Q7930989", "Q1907114"}:
            continue
        extra.append(dict(name=r.itemLabel, article=r.article, country=r.iso, admin1=None, pop_official=r.pop,
                          pop_official_year=int(r.year), pop_official_type="city" if r.iso == "IND" else "paurashava/city",
                          lon=r.lon, lat=r.lat, src="wikidata", nname=r.nname))
    print("wikidata extras:", pd.Series([e["country"] for e in extra]).value_counts().to_dict())
    df = pd.concat([df, pd.DataFrame(extra)], ignore_index=True)
    df = df[~((df.country == "IND") & df.nname.isin(LIST_ERRORS))].reset_index(drop=True)

    # capitals: attach to existing rows or add
    df["capital"] = None
    caps = []
    for iso, name, art, adm, lvl in CAPITALS:
        n = norm(name)
        m = df.index[(df.country == iso) & ((df.nname == n) | (df.article == art))]
        if len(m):
            i = m[0]
            if df.at[i, "capital"] != "national":
                df.at[i, "capital"] = lvl
            if adm and (pd.isna(df.at[i, "admin1"]) or iso == "LKA"):
                df.at[i, "admin1"] = adm
        else:
            caps.append(dict(name=name, article=art, country=iso, admin1=adm, pop_official=np.nan,
                             pop_official_year=np.nan, pop_official_type=None, lon=np.nan, lat=np.nan,
                             src="capital_list", nname=n, capital=lvl))
    df = pd.concat([df, pd.DataFrame(caps)], ignore_index=True)

    # ---- Wikidata QIDs / coordinates via article title, then name+country
    df["wikidata"] = None
    df["coord_src"] = np.where(df.lon.notna(), "wikipedia_list", None)
    for i, r in df.iterrows():
        w = wd_by_article.get(r.article)
        if w is None:
            cand = wd[(wd.iso == r.country) & (wd.nname == r.nname)]
            if len(cand) and pd.notna(r.lon):
                dd = haversine_km(r.lon, r.lat, cand.lon.values, cand.lat.values)
                cand = cand[dd < 25]
            if len(cand):
                w = cand.sort_values("pop", ascending=False).iloc[0].to_dict()
        if w is not None:
            df.at[i, "wikidata"] = w["item"]
            # Wikidata coordinates preferred: several list-page coordinates are rounded / wrong
            # (e.g. Bareilly is given as 28.17N 78.38E in the list vs 28.36N 79.42E)
            if pd.isna(r.lon) or haversine_km(r.lon, r.lat, w["lon"], w["lat"]) < 150:
                df.at[i, "coord_src"] = "wikidata"
                df.at[i, "lon"], df.at[i, "lat"] = w["lon"], w["lat"]
            if pd.isna(r.pop_official) and r.country in ("BTN",) and w.get("pop") == w.get("pop"):
                pass
    # Wikipedia article coordinates (infobox/primary coordinates) are the most reliable point source:
    # list-page and Wikidata coordinates for some Indian cities are rounded to 0.1 deg or off by 10-30 km.
    titles = [a for a in df.article.dropna().unique()]
    info = wiki.wp_titles_info(titles, tag="cities_all")
    for i, r in df.iterrows():
        inf = info.get(r.article)
        if not inf:
            continue
        if inf.get("lon") is not None:
            if pd.isna(r.lon) or haversine_km(r.lon, r.lat, inf["lon"], inf["lat"]) < 150:
                df.at[i, "lon"], df.at[i, "lat"] = inf["lon"], inf["lat"]
                df.at[i, "coord_src"] = "wikipedia_article"
        if df.at[i, "wikidata"] is None and inf.get("qid"):
            df.at[i, "wikidata"] = inf["qid"]
    miss = df[df.lon.isna()]
    if len(miss):
        try:
            _uc = gpd.read_file(fetch.UCDB_GPKG, layer="GHSL_UCDB_THEME_GENERAL_CHARACTERISTICS_GLOBE_R2024A",
                                engine="pyogrio", columns=["GC_UCN_LIS_2025", "GC_CNT_GAD_2025"])
            _uc["pt"] = _uc.geometry.representative_point().to_crs(4326)
            for i, r in miss.iterrows():
                m = _uc[(_uc.GC_CNT_GAD_2025 == ISO_NAME[r.country]) &
                        _uc.GC_UCN_LIS_2025.fillna("").map(lambda t: r.nname in [norm(x) for x in t.split(";")])]
                if len(m) == 1:
                    df.at[i, "lon"], df.at[i, "lat"] = m.pt.iloc[0].x, m.pt.iloc[0].y
                    df.at[i, "coord_src"] = "ghsl_name_match"
        except Exception as e:
            print("ghsl coord fallback failed", e)
        miss = df[df.lon.isna()]
        print("WARNING no coords:", miss[["country", "name", "article"]].values.tolist())
    df = df[df.lon.notna()].copy()

    # ---- pre-dedupe identical places (same QID or same name within 15 km)
    df["pop_sort"] = df.pop_official.fillna(0)
    df = df.sort_values(["pop_sort"], ascending=False).reset_index(drop=True)
    drop = set()
    for iso, g in df.groupby("country"):
        idx = g.index.tolist()
        for a_i, a in enumerate(idx):
            if a in drop:
                continue
            for b in idx[a_i + 1:]:
                if b in drop:
                    continue
                same = (df.at[a, "wikidata"] is not None and df.at[a, "wikidata"] == df.at[b, "wikidata"]) or \
                       (df.at[a, "nname"] == df.at[b, "nname"] and
                        haversine_km(df.at[a, "lon"], df.at[a, "lat"], df.at[b, "lon"], df.at[b, "lat"]) < 15)
                if same:
                    drop.add(b)
                    for c in ["capital", "admin1", "wikidata"]:
                        if (df.at[a, c] is None or (isinstance(df.at[a, c], float) and np.isnan(df.at[a, c]))) and df.at[b, c] is not None:
                            df.at[a, c] = df.at[b, c]
                    if df.at[b, "capital"] == "national":
                        df.at[a, "capital"] = "national"
    df = df.drop(index=list(drop)).reset_index(drop=True)

    # ---- attach India UA figures
    df["pop_ua_2011"] = np.nan
    df["ua_level"] = None
    for u in ua.itertuples():
        n = norm(u.name)
        m = df.index[(df.country == "IND") & ((df.nname == n) | (df.article == u.article))]
        if len(m) == 0:
            w = wd_by_article.get(u.article)
            if w is None:
                inf = wiki.wp_titles_info([u.article], tag="ua_extra").get(u.article)
                if inf and inf.get("lon") is not None:
                    w = {"lon": inf["lon"], "lat": inf["lat"], "item": inf.get("qid")}
            if w is None:
                print("UA unmatched", u.name)
                continue
            df.loc[len(df)] = {**{c: None for c in df.columns}, "name": u.name, "article": u.article,
                               "country": "IND", "admin1": u.admin1, "pop_official": np.nan,
                               "pop_official_year": 2011, "pop_official_type": "UA", "lon": w["lon"],
                               "lat": w["lat"], "src": "wp_india_ua", "nname": norm(u.name),
                               "wikidata": w["item"], "coord_src": "wikidata", "pop_sort": 0}
            m = [len(df) - 1]
        i = m[0]
        df.at[i, "pop_ua_2011"] = u.pop
        df.at[i, "ua_level"] = u.level

    # ---- GHSL urban centres
    uc = gpd.read_file(fetch.UCDB_GPKG, layer="GHSL_UCDB_THEME_GENERAL_CHARACTERISTICS_GLOBE_R2024A", engine="pyogrio")
    uc = uc[uc.GC_CNT_GAD_2025.isin(ISO_NAME.values())].copy()
    uc = uc.rename(columns={"ID_UC_G0": "ghsl_id", "GC_UCN_MAI_2025": "ghsl_name", "GC_UCN_LIS_2025": "ghsl_names",
                            "GC_POP_TOT_2025": "pop_ghsl_2025", "GC_UCA_KM2_2025": "ghsl_area_km2",
                            "GC_CNT_GAD_2025": "ghsl_country"})
    cen = gpd.read_file(fetch.UCDB_GPKG, layer="UC_centroids", engine="pyogrio", read_geometry=False)
    cen = cen.rename(columns={"ID_UC_G0": "ghsl_id", "GC_UCC_LON_2025": "clon", "GC_UCC_LAT_2025": "clat"})
    # NB: the centroid layer's *_LON/*_LAT fields are Mollweide metres, not degrees
    cen["clon"], cen["clat"] = gpd.GeoSeries(gpd.points_from_xy(cen.clon, cen.clat), crs=MOLL).to_crs(4326).pipe(
        lambda g: (g.x.values, g.y.values))
    uc = uc.merge(cen[["ghsl_id", "clon", "clat"]], on="ghsl_id", how="left")
    iso_of = {v: k for k, v in ISO_NAME.items()}
    uc["iso"] = uc.ghsl_country.map(iso_of)
    name_rows = []
    for r in uc.itertuples():
        for nm in set([r.ghsl_name] + str(r.ghsl_names).split(";")):
            name_rows.append((r.iso, norm(nm), r.ghsl_id, r.clon, r.clat, r.pop_ghsl_2025))
    gnames = pd.DataFrame(name_rows, columns=["iso", "nname", "ghsl_id", "clon", "clat", "gpop"])
    pts = gpd.GeoDataFrame(df[["lon", "lat"]].copy(), geometry=gpd.points_from_xy(df.lon, df.lat), crs=4326).to_crs(MOLL)
    j = gpd.sjoin(pts, uc[["ghsl_id", "geometry"]], how="left", predicate="within")
    j = j[~j.index.duplicated()]
    df["ghsl_id"] = j["ghsl_id"]
    df["ghsl_match"] = np.where(df.ghsl_id.notna(), "point_in_polygon", None)
    for i in df.index[df.ghsl_id.isna()]:
        r = df.loc[i]
        cand = gnames[(gnames.iso == r.country) & (gnames.nname == r.nname)]
        if len(cand):
            dd = haversine_km(r.lon, r.lat, cand.clon.values, cand.clat.values)
            unique_name = cand.ghsl_id.nunique() == 1 and r.coord_src != "wikipedia_article"
            cand = cand.assign(d=dd)
            cand = cand if unique_name else cand[dd < 60]
            cand = cand.sort_values("d")
        if len(cand):
            k = cand.iloc[0]
            df.at[i, "ghsl_id"] = k.ghsl_id
            df.at[i, "ghsl_match"] = "name_within_60km"
            if r.coord_src != "wikipedia_article":
                df.at[i, "lon"], df.at[i, "lat"] = k.clon, k.clat
                df.at[i, "coord_src"] = "ghsl_centroid"
    un = df.ghsl_id.isna()
    if un.any():
        pts = gpd.GeoDataFrame(df.loc[un, ["lon", "lat"]].copy(), geometry=gpd.points_from_xy(df.loc[un, "lon"], df.loc[un, "lat"]), crs=4326).to_crs(MOLL)
        jn = gpd.sjoin_nearest(pts, uc[["ghsl_id", "geometry"]], how="left", max_distance=5000)
        jn = jn[~jn.index.duplicated()]
        df.loc[un, "ghsl_id"] = jn["ghsl_id"]
        df.loc[un & df.ghsl_id.notna(), "ghsl_match"] = "nearest_within_5km"
    ucpop = uc.set_index("ghsl_id")["pop_ghsl_2025"]

    # ---- metro merge
    df["xpop"] = df.pop_ua_2011.fillna(df.pop_official).fillna(0)
    df = df.sort_values("xpop", ascending=False).reset_index(drop=True)
    parent = {}
    # forced merges (by name within country)
    for iso, mp in FORCE_MERGE.items():
        for sat, met in mp.items():
            si = df.index[(df.country == iso) & (df.nname == sat)]
            mi = df.index[(df.country == iso) & (df.nname == met)]
            if len(si) and len(mi) and si[0] != mi[0]:
                parent[si[0]] = mi[0]
    # GHSL rule
    for gid, g in df[df.ghsl_id.notna()].groupby("ghsl_id"):
        if len(g) < 2:
            continue
        idx = [i for i in g.index if i not in parent]
        if not idx:
            continue
        prim = idx[0]
        for s in idx[1:]:
            if df.at[s, "nname"] in PROTECT or df.at[s, "capital"] in ("national", "admin1") and df.at[s, "nname"] not in ("dispur", "new delhi", "sri jayawardenepura kotte"):
                continue
            d = haversine_km(df.at[prim, "lon"], df.at[prim, "lat"], df.at[s, "lon"], df.at[s, "lat"])
            if d <= MERGE_KM and df.at[s, "xpop"] < MERGE_RATIO * max(df.at[prim, "xpop"], 1):
                parent[s] = prim

    def root(i):
        while i in parent:
            i = parent[i]
        return i
    df["metro"] = [root(i) for i in df.index]

    ua_sep = set(norm(n) for n in ua.name)  # entries listed as their own UA/town in the million-plus table
    cities = []
    for m, g in df.groupby("metro"):
        p = df.loc[m]
        members = g.drop(index=m)
        cap = "national" if (g.capital == "national").any() else ("admin1" if (g.capital == "admin1").any() else None)
        name = PRIMARY_NAME.get(p.nname, clean_name(p["name"]))
        alt = sorted(set([x for x in [p.get("article")] if isinstance(x, str) and x.split(",")[0] != name]))
        if p.country == "IND" and pd.notna(p.pop_ua_2011):
            pop = p.pop_ua_2011 + members[members.nname.isin(ua_sep)].apply(
                lambda r: r.pop_ua_2011 if pd.notna(r.pop_ua_2011) else r.pop_official, axis=1).sum()
            ptype = "UA" if not members.nname.isin(ua_sep).any() else "metro (sum of UAs)"
            year = 2011
        elif len(members):
            # localities that lie inside another member's municipal limits are not added again
            pop = g[~g.nname.isin(INSIDE_OTHER)].pop_official.sum(min_count=1)
            ptype = "metro (sum of member cities)"
            year = p.pop_official_year
        else:
            pop, ptype, year = p.pop_official, p.pop_official_type, p.pop_official_year
        gid = p.ghsl_id
        ghsl_all = sorted(set(int(x) for x in g.ghsl_id.dropna()))
        includes = [dict(name=r["name"], pop_official=None if pd.isna(r.pop_official) else int(r.pop_official),
                         wikidata=r.wikidata) for _, r in members.iterrows()]
        cities.append(dict(name=name, alt_names=alt, country=p.country, admin1=p.admin1, lon=p.lon, lat=p.lat,
                           pop_official=pop, pop_official_year=year, pop_official_type=ptype,
                           pop_city_proper=p.pop_official, pop_ua_2011=p.pop_ua_2011,
                           ghsl_id=gid, ghsl_ids_all=ghsl_all, capital=cap, wikidata=p.wikidata, includes=includes,
                           source=p.src, article=p.article, coord_src=p.coord_src, ghsl_match=p.ghsl_match))
    c = pd.DataFrame(cities)

    # GHSL pop: whole urban centre to the largest Civ city inside it; others sharing the centre get NaN
    c["ghsl_shared"] = c.groupby("ghsl_id")["ghsl_id"].transform("size").fillna(1) > 1
    c["xpop"] = c.pop_official.fillna(0)
    c = c.sort_values("xpop", ascending=False)
    first = ~c.duplicated("ghsl_id") & c.ghsl_id.notna()
    c["pop_ghsl_2025"] = np.where(first, c.ghsl_id.map(ucpop), np.nan)
    c["ghsl_name"] = c.ghsl_id.map(uc.set_index("ghsl_id")["ghsl_name"])
    c["ghsl_role"] = np.where(c.ghsl_id.isna(), None, np.where(first, "primary", "shares_centre"))

    # GHSL-only urban centres: large centres (>= GHSL_ONLY_MIN in 2025) that contain no listed city.  Added only
    # when the centre's name matches a Wikidata city/town/municipality within 15 km (skips rural-dense
    # "village-named" conglomerations, e.g. in Bihar / Kerala).  pop_official stays NaN.
    covered = set(int(x) for a in c.ghsl_ids_all for x in a)
    towns = pd.concat([pd.read_csv(H.RAW / "wikidata" / "towns_all_v1.csv"),
                       pd.read_csv(H.RAW / "wikidata" / "seats_v1.csv")], ignore_index=True)
    towns["iso"] = towns.country.str.split("/").str[-1].map({v: k for k, v in fetch.COUNTRY_QID.items()})
    towns["item"] = towns["item"].str.split("/").str[-1]
    xy = towns["coord"].str.extract(r"Point\(([-\d.]+) ([-\d.]+)\)").astype(float)
    towns["lon"], towns["lat"] = xy[0], xy[1]
    towns["nname"] = towns.itemLabel.map(norm)
    add = []
    for r in uc[(~uc.ghsl_id.isin(covered)) & (uc.pop_ghsl_2025 >= GHSL_ONLY_MIN)].itertuples():
        nms = [norm(x) for x in [r.ghsl_name] + str(r.ghsl_names).split(";")]
        t = towns[(towns.iso == r.iso) & towns.nname.isin(nms)]
        if not len(t):
            continue
        dd = haversine_km(r.clon, r.clat, t.lon.values, t.lat.values)
        t = t.assign(d=dd, rank=[nms.index(n) for n in t.nname])[dd < 15].sort_values(["rank", "d"])
        if not len(t):
            continue
        k = t.iloc[0]
        if (c.wikidata == k["item"]).any():
            continue
        add.append(dict(name=clean_name(k.itemLabel), alt_names=[], country=r.iso, admin1=None, lon=k.lon, lat=k.lat,
                        pop_official=np.nan, pop_official_year=np.nan, pop_official_type=None,
                        pop_city_proper=np.nan, pop_ua_2011=np.nan, ghsl_id=r.ghsl_id, ghsl_ids_all=[int(r.ghsl_id)],
                        capital=None, wikidata=k["item"], includes=[], source="ghsl_ucdb+wikidata_town",
                        article=None, coord_src="wikidata", ghsl_match="name_within_15km",
                        ghsl_shared=False, xpop=0.0, pop_ghsl_2025=r.pop_ghsl_2025, ghsl_name=r.ghsl_name,
                        ghsl_role="primary"))
    print("GHSL-only centres added:", pd.Series([a["country"] for a in add]).value_counts().to_dict())
    c = pd.concat([c, pd.DataFrame(add)], ignore_index=True)

    # admin1 fill from Natural Earth (spatial)
    ne = gpd.read_file(H.RAW / "naturalearth" / "ne_10m_admin_1_states_provinces" / "ne_10m_admin_1_states_provinces.shp",
                       columns=["name", "adm0_a3"], engine="pyogrio")
    ne = ne[ne.adm0_a3.isin(list(ISO_NAME) + ["KAS"])]
    cp = gpd.GeoDataFrame(c[["lon", "lat"]], geometry=gpd.points_from_xy(c.lon, c.lat), crs=4326)
    jn = gpd.sjoin_nearest(cp.to_crs(H.CRS_PROJ4), ne.to_crs(H.CRS_PROJ4)[["name", "geometry"]], how="left", max_distance=20000)
    jn = jn[~jn.index.duplicated()]
    c["admin1"] = c["admin1"].where(c["admin1"].notna(), jn["name"])

    # admin1 harmonisation for Bangladesh divisions / Bhutan dzongkhags
    def fix_adm(r):
        a = r.admin1
        if r.country == "BGD" and isinstance(a, str):
            k = norm(a.replace(" Division", ""))
            return BGD_DIV.get(k, a.replace(" Division", "")) + " Division"
        if r.country == "BTN":
            return BTN_ADMIN1.get(r["name"], a)
        return a
    c["admin1"] = c.apply(fix_adm, axis=1)

    # QA C5: drop GHSL urban-centre matches that lie in another country (e.g. Phuntsholing -> Jaigaon, India)
    uc_iso = uc.set_index("ghsl_id")["iso"]
    giso = c.ghsl_id.map(uc_iso)
    foreign = c.ghsl_id.notna() & giso.notna() & (giso != c.country)
    print("GHSL matches in another country dropped:", c.loc[foreign, ["name", "country", "ghsl_name"]].assign(
        ghsl_iso=giso[foreign]).values.tolist())
    c["ghsl_foreign_dropped"] = np.where(foreign, c.ghsl_id.map(uc.set_index("ghsl_id")["ghsl_name"]) + " (" + giso + ")", None)
    c.loc[foreign, ["ghsl_id", "pop_ghsl_2025", "ghsl_name"]] = np.nan
    c.loc[foreign, "ghsl_role"] = None
    c["ghsl_ids_all"] = [[x for x in a if uc_iso.get(x, cc) == cc] for a, cc in zip(c.ghsl_ids_all, c.country)]

    # keep rule: >=100k official (or GHSL primary >=100k with an official figure missing), capitals, BTN/MDV towns
    keep = (c.pop_official >= 100000) | c.capital.notna() | c.country.isin(["BTN", "MDV"]) | \
           (c.pop_official.isna() & (c.pop_ghsl_2025 >= 100000))
    # QA I14/C5: fill missing official (census) populations from Wikidata / Wikipedia, project to 2025
    c = city_pops.fill_missing_official(c)
    c = city_pops.project_2025(c)
    c = c[keep].copy()

    c["hex_id"] = H.lonlat_to_hex(c.lon.values, c.lat.values)
    # rank: official population first; cities without an official figure follow, ordered by GHSL pop
    c["rk1"] = c.pop_official.fillna(-1)
    c["rk2"] = c.pop_ghsl_2025.fillna(0)
    c = c.sort_values(["country", "rk1", "rk2"], ascending=[True, False, False])
    c["rank_national"] = c.groupby("country").cumcount() + 1
    c = c.sort_values(["country", "rank_national"]).reset_index(drop=True)
    c["id"] = [f"{iso}-{k:03d}" for iso, k in zip(c.country, c.rank_national)]
    c["kind"] = "city"
    c["includes_json"] = c.includes.map(json.dumps)
    c["includes"] = c.includes.map(lambda a: "; ".join(x["name"] for x in a))
    c["ghsl_ids_all"] = c.ghsl_ids_all.map(lambda a: ";".join(str(x) for x in a))
    c["alt_names"] = c.alt_names.map(lambda a: "; ".join(a))
    c["ghsl_id"] = c.ghsl_id.astype("Int64")
    for col in ["pop_official", "pop_city_proper", "pop_ua_2011", "pop_ghsl_2025", "pop_official_2025_est"]:
        c[col] = c[col].round().astype("Int64")
    c["pop_official_year"] = pd.to_numeric(c.pop_official_year, errors="coerce").astype("Int64")
    cols = ["id", "name", "alt_names", "kind", "country", "admin1", "lon", "lat", "hex_id", "pop_official",
            "pop_official_year", "pop_official_type", "pop_official_src", "pop_official_2025_est",
            "pop_official_growth_factor", "pop_city_proper", "pop_ua_2011", "pop_ghsl_2025", "ghsl_id",
            "ghsl_name", "ghsl_role", "ghsl_ids_all", "ghsl_foreign_dropped", "capital", "wikidata", "rank_national", "includes", "includes_json", "source", "article", "coord_src", "ghsl_match"]
    c[cols].to_parquet(OUT / "points_cities.parquet", index=False)
    print(c.country.value_counts().to_dict(), len(c))

    # urban centre footprints (primary matches + shared), simplified 200 m, EPSG:4326
    ex = c[["id", "ghsl_ids_all", "ghsl_id", "ghsl_role"]].copy()
    ex["ghsl_ids_all"] = ex.ghsl_ids_all.str.split(";")
    ex = ex.explode("ghsl_ids_all")
    ex = ex[ex.ghsl_ids_all.fillna("") != ""]
    ex["gid"] = ex.ghsl_ids_all.astype(int)
    # a centre belongs to the city for which it is the primary centre, else to the metro that absorbed it
    ex["is_primary"] = (ex.gid == ex.ghsl_id) & (ex.ghsl_role == "primary")
    ex = ex.sort_values("is_primary", ascending=False)
    city_of = ex.drop_duplicates("gid").set_index("gid")["id"]
    u = uc[uc.ghsl_id.isin(ex.gid)].copy()
    u["city_id"] = u.ghsl_id.map(city_of)
    u["cities_in_centre"] = u.ghsl_id.map(ex.groupby("gid")["id"].apply(lambda s: "; ".join(sorted(set(s)))))
    u["geometry"] = u.geometry.simplify(200, preserve_topology=True)
    u = u.to_crs(4326)
    u["pop_ghsl_2025"] = u.pop_ghsl_2025.round().astype(int)
    u[["ghsl_id", "ghsl_name", "ghsl_names", "ghsl_country", "pop_ghsl_2025", "ghsl_area_km2", "city_id",
       "cities_in_centre", "geometry"]].to_file(OUT / "urban_centres.geojson", driver="GeoJSON",
                                                 COORDINATE_PRECISION=5)
    print("urban centres", len(u))


if __name__ == "__main__":
    main()
