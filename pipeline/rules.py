"""Civ translation rules: real data -> Civilization vocabulary.

Every rule is data-driven and documented in RULES (shown in the app's "?" panel).
Yields use log2 scales so +1 yield = a doubling of the underlying real quantity.
"""
from __future__ import annotations

import json
import math
import re
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import pandas as pd

from lib import hexgrid as H

SCOPE = H.SCOPE_ISO3
COUNTRIES = {
    "IND": {"name": "India", "color": "#E3882F", "capital": "New Delhi"},
    "PAK": {"name": "Pakistan", "color": "#2F8C55", "capital": "Islamabad"},
    "BGD": {"name": "Bangladesh", "color": "#2B7BB9", "capital": "Dhaka"},
    "NPL": {"name": "Nepal", "color": "#C2353B", "capital": "Kathmandu"},
    "BTN": {"name": "Bhutan", "color": "#F0B429", "capital": "Thimphu"},
    "LKA": {"name": "Sri Lanka", "color": "#8E4FA8", "capital": "Sri Jayawardenepura Kotte"},
    "MDV": {"name": "Maldives", "color": "#17A2A0", "capital": "Malé"},
    "CHN": {"name": "China", "color": "#8A8F98", "capital": "Beijing"},
    "AFG": {"name": "Afghanistan", "color": "#8A8F98", "capital": "Kabul"},
    "IRN": {"name": "Iran", "color": "#8A8F98", "capital": "Tehran"},
    "MMR": {"name": "Myanmar", "color": "#8A8F98", "capital": "Naypyidaw"},
    "TJK": {"name": "Tajikistan", "color": "#8A8F98", "capital": "Dushanbe"},
    "KGZ": {"name": "Kyrgyzstan", "color": "#8A8F98", "capital": "Bishkek"},
    "UZB": {"name": "Uzbekistan", "color": "#8A8F98", "capital": "Tashkent"},
    "TKM": {"name": "Turkmenistan", "color": "#8A8F98", "capital": "Ashgabat"},
    "KAZ": {"name": "Kazakhstan", "color": "#8A8F98", "capital": "Astana"},
    "OMN": {"name": "Oman", "color": "#8A8F98", "capital": "Muscat"},
    "ARE": {"name": "United Arab Emirates", "color": "#8A8F98", "capital": "Abu Dhabi"},
    "THA": {"name": "Thailand", "color": "#8A8F98", "capital": "Bangkok"},
    "LAO": {"name": "Laos", "color": "#8A8F98", "capital": "Vientiane"},
    "DSP": {"name": "Disputed (no administering country)", "color": "#B9B9B9", "capital": ""},
}
TERRAIN = {
    "grassland": {"name": "Grassland", "color": "#7DA343"},
    "plains": {"name": "Plains", "color": "#BFAE5A"},
    "desert": {"name": "Desert", "color": "#E3CF8F"},
    "tundra": {"name": "Tundra", "color": "#9AA28A"},
    "snow": {"name": "Snow", "color": "#EEF2F5"},
    "coast": {"name": "Coast", "color": "#5AA6C8"},
    "ocean": {"name": "Ocean", "color": "#2B6A96"},
    "lake": {"name": "Lake", "color": "#4C98C2"},
}
FEATURES = {
    "none": {"name": "No feature", "color": "#00000000"}, "forest": {"name": "Woods", "color": "#2F6B2F"},
    "jungle": {"name": "Rainforest", "color": "#1E5A32"}, "marsh": {"name": "Marsh", "color": "#5E8C6A"},
    "mangrove": {"name": "Mangroves", "color": "#2E6E58"}, "floodplains": {"name": "Floodplains", "color": "#A7C46A"},
    "oasis": {"name": "Oasis", "color": "#4FA36B"}, "reef": {"name": "Reef", "color": "#7FD1C8"},
    "glacier": {"name": "Glacier", "color": "#DDEBF5"},
}
YIELDS = [
    {"key": "food", "name": "Food", "color": "#7CC242", "icon": "🌾"},
    {"key": "prod", "name": "Production", "color": "#D9822B", "icon": "⚒️"},
    {"key": "gold", "name": "Gold", "color": "#F2C230", "icon": "🪙"},
    {"key": "sci", "name": "Science", "color": "#4FA3E0", "icon": "🔬"},
    {"key": "cul", "name": "Culture", "color": "#C47AE0", "icon": "🎭"},
    {"key": "faith", "name": "Faith", "color": "#E8E3C8", "icon": "🕯️"},
]
RELIGIONS = {
    "hindu": {"label": "Hinduism", "color": "#F28C28"}, "muslim": {"label": "Islam", "color": "#2E9E5B"},
    "christian": {"label": "Christianity", "color": "#4F7CD8"}, "sikh": {"label": "Sikhism", "color": "#F5C518"},
    "buddhist": {"label": "Buddhism", "color": "#C0392B"}, "jain": {"label": "Jainism", "color": "#E8E8E8"},
    "other": {"label": "Other / tribal / not stated", "color": "#8E8E8E"},
}

# ------------------------------------------------------------------ rule texts
RULES = {
    "hazard": "Disaster risk = 100 × (1 − Π(1 − 0.85·cᵢ)) over four components that rise smoothly from 0 to 1: earthquakes (M5+ count within 50 km and the largest magnitude within 100 km), cyclones (tracks within 100 km since 1970 × peak wind), floods (large flood events 1985–2019) and tsunamis (highest run-up within 40 km). Only places exposed to several hazards approach 100.",
    "gold": "Gold = round(log₂(hex GDP-PPP ÷ $250 M)), min 0. +1 Gold per doubling of GDP. GDP: Kummu et al. downscaled GDP per capita × WorldPop 2025, rescaled to World Bank 2025 national GDP-PPP.",
    "food": "Food = round(log₂(crop value ÷ $2.5 M)) (MapSPAM 2010 value of production, international $ 2004-06), +1 for large herds (≥ 50,000 tropical livestock units, GLW4). Water: Coast 1, Ocean 1, Reef +1, Lake 2 (fisheries).",
    "prod": "Production = terrain (Hills +1, Woods/Rainforest +1) + round(log₂(1 + power capacity MW ÷ 150)) + mining (+1 any mine or quarry, +1 if ≥ 2 km² mined land) + round(log₂(1 + industrial land km² ÷ 2)).",
    "sci": "Science = round(log₂(1 + scholarly works ÷ 500)) summed over research institutions in the hex (OpenAlex works_count, all years).",
    "cul": "Culture = 3 per UNESCO World Heritage Site + round(log₂(1 + museums)) + round(log₂(1 + notable artists, writers, musicians & film people born here)) (Wikidata).",
    "faith": "Faith = min(4, round(log₂(1 + places of worship ÷ 8))) (OpenStreetMap) + fame of the hex's most renowned religious site: 1 + round(log₂(Wikipedia language editions ÷ 10)), from 15 editions up (max 4) + 2 if it is a Holy Wonder.",
    "appeal": "Appeal = natural appeal from terrain (forest, coast, mountains, lakes, reefs) + 2×protected-area share − 1 if ≥ 5 km² of mines or industry.",
    "terrain": "Terrain from ESA WorldCover land-cover shares, WorldClim climate and Copernicus elevation: desert where bare/sparse land dominates under low rainfall, tundra/snow in cold high mountains, grassland in humid cropland and grass, plains where drier. Relief from elevation range and ruggedness.",
    "city_size": "Civ city size n from population p using Civilization VI's own population curve p ≈ 1000·n^2.8, i.e. n = (p/1000)^(1/2.8). p = GHSL 2025 urban-centre population (harmonized across countries) or the official census figure when no urban centre was matched.",
    "territory": "A city owns the hexes of its GHSL urban centre plus a ring radius of 1 (size < 12), 2 (size 12–24) or 3 (size ≥ 25) hexes, within its own country; contested hexes go to the city with the smaller distance ÷ radius.",
    "districts": "Civ districts are awarded when a city's real data clears a threshold (see each district's reason). A city may build 1 + ⌊(size − 1)/3⌋ districts (Civ VI rule), strongest first.",
    "citizens": "Citizens = the workforce of the census districts overlapping the city's territory (population-weighted), by industry (India: Census 2011 B-18 and PCA; elsewhere census/LFS sector shares), compared with the national share.",
    "great_people": "Great People = notable people (Wikidata humans with ≥ 5 Wikipedia language editions) by birthplace, classed by occupation.",
    "wonders": "Wonders follow published lists or ranks: every UNESCO World Heritage Site; peaks ≥ 8,000 m; top research institutions by OpenAlex output; holy sites by fame (Wikipedia editions) per tradition; largest stadiums, dams and power stations by capacity; space launch sites.",
    "resource": "One resource per hex. Strategic resources (coal, iron, bauxite, oil & gas) need a mapped mine, limestone/marble and salt a quarry or salt pan; luxury (tea, coffee, spices, cotton, sugar, jute, dates, rubber, coconut) and bonus resources (rice, wheat, cattle, goats & sheep, bananas, mangoes) need production, harvested area or herd size in the region's top 12% of hexes for that crop (MapSPAM, CROPGRIDS, GLW4). Mines win first; otherwise the crop for which the hex ranks highest in the region wins (small bonus for luxuries, small malus for livestock).",
}


_CULTURE_CORR = H.ROOT / "pipeline" / "50_culture" / "corrections.json"
CITY_CORR = H.ROOT / "pipeline" / "corrections" / "cities.json"


NAME_FIX = {  # spelling errors in upstream registries (World Port Index)
    "infra/points_ports.parquet": {"Muhamamad Bin Qasim": "Port Qasim (Muhammad Bin Qasim)", "Vishakhapatnam": "Visakhapatnam"},
}


_LABEL_CORR = H.ROOT / "pipeline" / "corrections" / "labels.json"


def label_fixes():
    """QID -> corrected English label (pipeline/corrections/labels.json)."""
    if not _LABEL_CORR.exists():
        return {}
    return {f["qid"]: f["name"] for f in json.loads(_LABEL_CORR.read_text()).get("labels", [])}


def city_corrections(key):
    """One list of pipeline/corrections/cities.json."""
    return (json.loads(CITY_CORR.read_text()) if CITY_CORR.exists() else {}).get(key, [])


def apply_corrections(rel, df):
    """Documented manual corrections of wrong upstream values (pipeline/50_culture/corrections.json), applied
    wherever the culture tables are read (the culture domain's own wonder builder applies them too)."""
    if rel in NAME_FIX and "name" in df.columns:
        df["name"] = df["name"].replace(NAME_FIX[rel])
    lf = label_fixes()
    if lf and "wikidata" in df.columns and "name" in df.columns and df["wikidata"].isin(list(lf)).any():
        df = df.copy()
        m = df["wikidata"].isin(list(lf))
        df.loc[m, "name"] = df.loc[m, "wikidata"].map(lf)
    if rel == "culture/points_great_people.parquet":
        df = sanitize_great_people(df)
    if rel == "society/points_gi.parquet" and "state" in df.columns:  # current state names, as for cities and districts
        df = df.copy()
        df["state"] = df["state"].str.replace(r"\bKerala\b", ADMIN1_FIX["Kerala"], regex=True)
    if not str(rel).startswith("culture/") or not _CULTURE_CORR.exists():
        return df
    corr = json.loads(_CULTURE_CORR.read_text())
    fn = Path(rel).name
    for c in corr:
        if c.get("file") != fn:
            continue
        m = np.ones(len(df), bool)
        for k, v in c["match"].items():
            m &= (df[k] == v).values if k in df.columns else np.zeros(len(df), bool)
        for k, v in c["set"].items():
            if k in df.columns:
                df.loc[m, k] = v
    return df


_SPECIES_CORR = H.ROOT / "pipeline" / "corrections" / "species.json"


def correct_species(sp):
    """Updated population figures for the flagship-species descriptions (pipeline/corrections/species.json): the
    description is replaced and its source URL kept, so the Civilopedia entry links to it."""
    if not _SPECIES_CORR.exists():
        return sp
    fix = {f["key"]: f for f in json.loads(_SPECIES_CORR.read_text()).get("species", [])}
    out = []
    for s in (sp if isinstance(sp, list) else []):
        f = fix.get(s.get("key"))
        if f:
            s = {**s, "description": f["description"], "description_source": f["source"], "description_as_of": f["as_of"]}
        out.append(s)
    return out if isinstance(sp, list) else sp


_GP_CORR = H.ROOT / "pipeline" / "corrections" / "great_people.json"
_GP_INSULT = re.compile(r"\b(joker|big chin|fool|idiot|stupid|moron|ugly|dumb|retard\w*|bitch|loser|clown|liar)\b", re.I)
_GP_CRIME = re.compile(r"\b(convicted|murderer|murder|rapist|criminal|terrorist|spy|gangster|smuggler)\b", re.I)
_GP_CRIME_OK_CLASS = {"Statesman", "General", "Other", "Prophet", "Merchant"}  # classes under which a crime may be what someone is notable for
_GP_FOREIGN_ORIGIN = re.compile(r",?\s+of (Saudi|Arab|Iraqi|Iranian|Persian|Afghan|Turkish|Egyptian|Yemeni) (origin|descent)", re.I)
_GP_DUMP_YEAR = 2026  # Wikidata query year (Nov 2026): a description year later than this is not trustworthy
# Who is left out of Great People is decided by name in corrections/great_people.json ('drop', with the rule and a reason for
# each person); no word in a description removes anybody. This pattern only names people for a person to look at: the build
# prints anyone whose description matches it and who is not yet listed in 'drop', 'reviewed_keep' or 'description'.
_GP_REVIEW = re.compile(r"\b(terroris[tm]s?|militants?|criminals?|gangsters?|mafia|murder(?:s|ed|er|ers)?|rapists?|smugglers?|"
                        r"convicted|accused|alleged(?:ly)?|victims?|blasphemy|assassins?|assassinated|hijackers?|killers?|killed by|"
                        r"bombers?|fugitive|traffick\w*|smuggl\w*|separatists?|maoists?|private limited)\b", re.I)
# a description that is only an office ("Prime Minister of Nepal"): with the years removed it reads as a present office
_GP_ONLY_OFFICE = re.compile(r"^(?!former)(?:[\w'.]+ ){0,3}?(?:deputy |union |chief |prime )*(?:minister|president|governor|chief justice|first lady|"
                             r"speaker of|mayor|ambassador|member of parliament|chief of \w+ ?(?:army|air|naval|staff))\b", re.I)
_GP_DEATH = {}  # item id -> year of death, from the points table, for the chronicle lists that do not have it
_GP_OFFICE = re.compile(r"\b(minister|president|governor|chief justice|speaker|mayor|chief of|chairman|ambassador|king|queen|ruler|sultan|"
                        r"emperor|maharaja|nawab|nizam|captain|bishop|secretary)\b", re.I)
_GP_SPELLING = [(re.compile(a, re.I), b) for a, b in [
    (r"\bSir Lankan\b", "Sri Lankan"), (r"\bcriketer\b", "cricketer"), (r"\binsian\b", "Indian"), (r"\bpakastani\b", "Pakistani"),
    (r"\bbangledeshi\b", "Bangladeshi"), (r"\bactres\b", "actress"), (r"\bplaywrite\b", "playwright"), (r"\bthanrlator\b", "translator")]]
_GP_PHONE = re.compile(r"(?<!\d)\+?\d(?:[ -]?\d){8,}(?!\d)|\S+@\S+\.\w+|https?://|www\.")  # contact details are never a description
_GP_MIN_AGE = 18  # living minors are not listed
_GP_NON_LATIN = re.compile(r"[\u0900-\u0DFF\u0600-\u06FF\u0F00-\u0FFF]")  # Indic, Arabic-script and Tibetan blocks


def sanitize_great_people(df, quiet=False):
    """Screen Wikidata descriptions of Great People (vandalism, impossible dates, wrong-person joins).
    Explicit fixes come from pipeline/corrections/great_people.json; generic rules:
      * insults -> neutral generated line "<Class> · b. <year> · <birthplace>"
      * years in the text later than the dump year -> neutral line
      * crime labels for people listed under an arts/science/sport class -> neutral line
      * the people listed by name under 'drop' are left out, and living minors by age; nobody is left out for a word
      * 'birth_year' and 'place' corrections are applied first (a null year: only the decade or century is known)
      * descriptions in a non-Latin script, or carrying an ORCID id, a telephone number, an address or a link -> neutral line
      * common misspellings (_GP_SPELLING) are corrected
      * 'of <Middle-Eastern> origin' suffixes (a recurring vandalism pattern) are stripped
      * a '(YYYY–YYYY)' life-span that disagrees with the birth year (P569) by > 1 year: dropped as a wrong-person join
        when the birthplace is only a country, otherwise the parenthetical is removed; a term of office (an office in the
        text, starting at the age of 15 or later) is kept."""
    df = df.copy()
    corr = json.loads(_GP_CORR.read_text()) if _GP_CORR.exists() else {}
    drop = {d["wikidata"] for d in corr.get("drop", [])}
    setd = {d["wikidata"]: d["description"] for d in corr.get("description", [])}
    setn = {d["wikidata"]: d["name"] for d in corr.get("name", [])}
    if setn:
        df["name"] = [setn.get(q, n) for q, n in zip(df["wikidata"], df["name"])]
    setb = {d["wikidata"]: d["birth_year"] for d in corr.get("birth_year", [])}
    df["birth_year"] = [(np.nan if setb[q] is None else float(setb[q])) if q in setb else b for q, b in zip(df["wikidata"], df["birth_year"])]
    if "hex_id" in df.columns:
        for f in corr.get("place", []):
            for k in ("lon", "lat", "hex_id"):
                df.loc[df["wikidata"] == f["wikidata"], k] = f[k]
    known = drop | set(setd) | {d["wikidata"] for d in corr.get("reviewed_keep", [])}
    countries = {"India", "Pakistan", "Bangladesh", "Nepal", "Bhutan", "Sri Lanka", "Maldives", "British India", "British Raj", "Ceylon",
                 "Dominion of India", "Dominion of Pakistan", "East Pakistan"}

    def neutral(r):
        by = r.get("birth_year")
        born = (f"b. {int(-by)} BCE" if by < 0 else f"b. {int(by)}") if pd.notna(by) else None
        bp = r.get("birthplace") if isinstance(r.get("birthplace"), str) else None
        return " · ".join(x for x in [str(r.get("gp_class") or "Notable person"), born, bp] if x)
    keep = np.ones(len(df), bool)
    out = []
    if "death_year" in df.columns:
        _GP_DEATH.update({q: int(y) for q, y in zip(df["wikidata"], df["death_year"]) if pd.notna(y)})
    n_fix = n_excl = 0
    review = []
    for i, r in enumerate(df.to_dict("records")):
        q = r.get("wikidata")
        d = r.get("description") if isinstance(r.get("description"), str) else ""
        by = r.get("birth_year")
        if q in drop or (pd.notna(by) and by > _GP_DUMP_YEAR - _GP_MIN_AGE):
            keep[i] = False; n_excl += 1; out.append(d); continue
        if q in setd:
            out.append(setd[q]); n_fix += 1; continue
        if q not in known and (_GP_REVIEW.search(d) or len(str(r.get("name") or "")) > 60):
            review.append(f"{q} {r.get('name')}: {d}")
        d0 = d
        d = _GP_FOREIGN_ORIGIN.sub("", d).strip()
        for rx, good in _GP_SPELLING:
            d = rx.sub(lambda m, g=good: g[0].upper() + g[1:] if m.group(0)[0].isupper() else g, d)
        years = [int(y) for y in re.findall(r"(?<!\d)(1[0-9]{3}|20[0-9]{2})(?!\d)", d)]
        if _GP_INSULT.search(d) or any(y > _GP_DUMP_YEAR for y in years) or _GP_NON_LATIN.search(d) or re.search(r"\bORCID\b", d) \
                or _GP_PHONE.search(d) \
                or (_GP_CRIME.search(d) and r.get("gp_class") not in _GP_CRIME_OK_CLASS):
            d = neutral(r)
        m = re.search(r"\s*\((?:born |b\. )?(\d{3,4})\s*[–-]\s*(\d{3,4})?\s*\)", d)
        term = m and pd.notna(by) and _GP_OFFICE.search(d) and int(m.group(1)) - int(by) >= 15
        if m and pd.notna(by) and not term and abs(int(m.group(1)) - int(by)) > 1:
            if r.get("birthplace") in countries:
                keep[i] = False; out.append(d); continue
            d = (d[:m.start()] + d[m.end():]).strip()
            m = None
        dy = r.get("death_year") if pd.notna(r.get("death_year")) else _GP_DEATH.get(q)
        if _GP_ONLY_OFFICE.search(d) and not term:  # the years are the person's own, not a term of office: say so
            if m and m.group(2) and pd.notna(by) and abs(int(m.group(1)) - int(by)) <= 1 and m.end() == len(d):
                d = f"{d[:m.start()]} (lived {m.group(1)}–{m.group(2)}){d[m.end():]}".strip()
            elif not m and dy and not years:
                d = f"{d} (died {int(dy)})"
        if d != d0:
            n_fix += 1
        out.append(d)
    df["description"] = out
    df = df[keep].reset_index(drop=True)
    for x in review:
        print("  great people: review by hand (not removed):", x)
    if not quiet:
        print(f"  great people: {n_fix} descriptions corrected, {n_excl} left out by name or as minors, "
              f"{int((~keep).sum()) - n_excl} wrong-person entries dropped")
    return df


def screen_people_list(people):
    """The Great People policy for the city chronicles' 'notable people' lists ({name, qid, desc, born, …}):
    the same exclusions and description fixes as sanitize_great_people."""
    if not people:
        return people
    df = pd.DataFrame([{"wikidata": p.get("qid"), "name": p.get("name"), "description": p.get("desc"),
                        "birth_year": p.get("born"), "gp_class": None, "birthplace": None, "_i": i} for i, p in enumerate(people)])
    df["birth_year"] = pd.to_numeric(df["birth_year"], errors="coerce")
    out = sanitize_great_people(df, quiet=True)
    res = []
    for r in out.to_dict("records"):
        p = dict(people[int(r["_i"])])
        p["name"] = r["name"]
        p["born"] = None if pd.isna(r["birth_year"]) else int(r["birth_year"])
        d0, d1 = p.get("desc"), r["description"]
        if isinstance(d0, str) and d1 != d0 and re.sub(r"\s*\([^()]*\d{3,4}[^()]*\)", "", d0).strip() == d1:
            d1 = d0  # only a year range was stripped: in these lists it is a term of office, not a mismatched life span
        if d0 is not None or d1:
            p["desc"] = None if str(d1).startswith("Notable person") else d1  # no class here: no neutral line
        res.append({k: v for k, v in p.items() if v is not None})
    return res


# admin1 names: one spelling per unit, current states (India's census districts are 2011 units; the 2014
# Telangana and 2019 Ladakh / DNH&DD reorganisations are applied so districts match cities). Original kept as admin1_census.
ADMIN1_FIX = {"K.P.": "Khyber Pakhtunkhwa", "Jammu & Kashmir": "Jammu and Kashmir", "NCT of Delhi": "Delhi",
              "Andaman & Nicobar Islands": "Andaman and Nicobar Islands", "Daman & Diu": "Dadra and Nagar Haveli and Daman and Diu",
              "Dadra & Nagar Haveli": "Dadra and Nagar Haveli and Daman and Diu", "Sudur Paschim Province": "Sudurpashchim Province",
              "Azad Kashmir": "Azad Jammu and Kashmir", "Islamabad": "Islamabad Capital Territory",
              # renamed by Act of Parliament in August 2026 (assent reported 18 August 2026, checked 2026-12-25):
              # https://www.onmanorama.com/news/kerala/2026/08/18/president-murmu-gives-assent-to-bill-renaming-kerala-as-keralam.html
              "Kerala": "Keralam"}
TELANGANA_2011 = {"Adilabad", "Nizamabad", "Karimnagar", "Medak", "Hyderabad", "Rangareddy", "Mahbubnagar", "Nalgonda", "Warangal", "Khammam"}
CITY_ADMIN1_FIX = {"Inaruwa": "Koshi Province",  # list gave the neighbouring district name "Bhojpur"
                   # in Mymensingh Division since it was formed in September 2015: https://en.wikipedia.org/wiki/Mymensingh_Division
                   "Jamalpur": "Mymensingh Division", "Sherpur": "Mymensingh Division"}


@dataclass
class Context:
    grid: pd.DataFrame
    interim: Path
    cache: dict = field(default_factory=dict)

    def get(self, rel):
        if rel in self.cache:
            return self.cache[rel]
        p = self.interim / rel
        v = None
        if p.exists():
            if p.suffix == ".parquet":
                v = pd.read_parquet(p)
                v = apply_corrections(rel, v)
            elif p.suffix == ".geojson":
                import geopandas as gpd
                v = gpd.read_file(p)
            else:
                v = json.loads(p.read_text())
                if rel == "nature/species.json":
                    v = correct_species(v)
        self.cache[rel] = v
        return v

    def hexdf(self, rel):
        d = self.get(rel)
        if d is None:
            return pd.DataFrame(index=self.grid.hex_id.values)
        return d.drop_duplicates("hex_id").set_index("hex_id").reindex(self.grid.hex_id.values)


def lg2(x):
    return np.log2(np.maximum(np.asarray(x, dtype=float), 0) + 0.0)


def ylog(x, unit, offset=0.0):
    """round(log2(x/unit)) clipped at 0, NaN->0."""
    x = np.nan_to_num(np.asarray(x, dtype=float), nan=0.0)
    with np.errstate(divide="ignore"):
        v = np.round(np.log2(np.maximum(x, 1e-12) / unit) + offset)
    return np.clip(v, 0, None).astype(int)


def ylog1(x, unit):
    """round(log2(1 + x/unit)), NaN->0."""
    x = np.nan_to_num(np.asarray(x, dtype=float), nan=0.0)
    return np.round(np.log2(1 + np.maximum(x, 0) / unit)).astype(int)


def points_per_hex(df, n_hex_index, col=None, agg="count"):
    if df is None or len(df) == 0:
        return pd.Series(0, index=n_hex_index)
    d = df[df.hex_id.notna()]
    if agg == "count":
        s = d.groupby("hex_id").size()
    else:
        s = d.groupby("hex_id")[col].agg(agg)
    return s.reindex(n_hex_index).fillna(0)


# ====================================================================== HEXES
def build_hexes(ctx: Context) -> pd.DataFrame:
    g = ctx.grid
    ids = g.hex_id.values
    T = ctx.hexdf("terrain/hex_terrain.parquet")
    P = ctx.hexdf("people/hex_people.parquet")
    INF = ctx.hexdf("infra/hex_infra.parquet")
    Z = ctx.hexdf("hazards/hex_hazards.parquet")
    h = pd.DataFrame({
        "id": ids, "q": g.q.values, "r": g.r.values,
        "x": (g.x.values / 1000).round(2), "y": (g.y.values / 1000).round(2),
        "admin": g.admin.fillna("").values, "scope": g.in_scope.astype(int).values,
        "dispute": g.dispute_id.fillna("").values,
    })
    # worldviews: identical to de facto everywhere except inside disputed areas, where a country's view
    # assigns the area to itself if it claims it (Natural Earth dispute notes).
    ISO = {"India": "IND", "Pakistan": "PAK", "China": "CHN", "Nepal": "NPL", "Bhutan": "BTN"}
    disputes = {d["dispute_id"]: d for d in (ctx.get("grid/disputes.json") or [])}
    adm = h.admin.values.copy()
    for k, did in enumerate(h.dispute.values):
        if did and did in disputes:
            a = ISO.get(disputes[did].get("administered_by") or "")
            adm[k] = a if a else "DSP"
    h["admin"] = adm
    for p in ["ind", "pak", "chn", "npl"]:
        pv = adm.copy()
        for k, did in enumerate(h.dispute.values):
            if did and did in disputes:
                claims = [ISO.get(x) for x in disputes[did].get("claimed_by", [])]
                if p.upper() in claims:
                    pv[k] = p.upper()
        h[f"pov_{p}"] = np.where(g.is_land.values, pv, "")
    # ---- terrain
    terr = T.get("civ_terrain", pd.Series("plains", index=T.index)).fillna("plains").values
    water = np.where(np.isin(terr, ["coast", "ocean"]), np.where(terr == "coast", 1, 2), 0)
    water = np.where(terr == "lake", 3, water)
    water = np.where(g.is_water.values & (water == 0), 2, water)
    h["water"] = water
    # land hexes the terrain domain treated as water (e.g. Siachen, which Natural Earth leaves out of admin-0)
    elev_m = T["elev_mean_m"].values.astype(float) if "elev_mean_m" in T.columns else np.zeros(len(T))
    fix = g.is_land.values & np.isin(terr, ["coast", "ocean"])
    terr = np.where(fix, np.where(np.nan_to_num(elev_m) > 4800, "snow", np.where(np.nan_to_num(elev_m) > 3500, "tundra", "plains")), terr)
    water = np.where(fix, 0, water)
    h["water"] = water
    h["terrain"] = terr
    h["feature"] = T.get("civ_feature", pd.Series("none", index=T.index)).fillna("none").values
    h["relief"] = T.get("civ_relief", pd.Series("flat", index=T.index)).map({"flat": 0, "hills": 1, "mountains": 2}).fillna(0).astype(int).values
    h.loc[fix & (np.nan_to_num(elev_m) > 4800), "feature"] = "glacier"
    h.loc[fix & (np.nan_to_num(elev_m) > 3500), "relief"] = 2
    h["river"] = T.get("has_major_river", pd.Series(False, index=T.index)).fillna(False).astype(int).values
    h["river_name"] = T.get("river_name", pd.Series(None, index=T.index)).values
    land = (water == 0)
    scope = g.in_scope.values & land

    # ---- raw lens columns
    def col(D, c, default=np.nan):
        return D[c].values.astype(float) if c in D.columns else np.full(len(D), default)
    h["elev"] = col(T, "elev_mean_m"); h["elev_max"] = col(T, "elev_max_m")
    h["precip"] = col(T, "precip_mm"); h["monsoon"] = col(T, "monsoon_share")
    h["tmax"] = col(T, "temp_max_warm_c"); h["tmin"] = col(T, "temp_min_cold_c"); h["tmean"] = col(T, "temp_mean_c")
    h["forest"] = col(T, "lc_tree"); h["built"] = col(T, "lc_built")
    h["pop"] = col(P, "pop_2025"); h["density"] = col(P, "pop_density_km2")
    h["gdp"] = col(P, "gdp_ppp_2025"); h["gdp_pc"] = col(P, "gdp_pc_ppp_2025")
    h["ntl"] = col(P, "ntl_sum"); h["rwi"] = col(P, "rwi_mean")
    h["crop_value"] = col(P, "crop_value_usd"); h["shdi"] = col(P, "shdi"); h["life_exp"] = col(P, "life_exp")
    h["school_years"] = col(P, "mean_school_years"); h["livestock"] = col(P, "lv_tlu")
    h["crop"] = P.get("dominant_crop", pd.Series(None, index=P.index)).values
    h["power_mw"] = col(INF, "power_capacity_mw", 0)
    h["rail_km"] = col(INF, "rail_km", 0); h["road_km"] = col(INF, "road_km_major", 0)
    h["protected"] = col(INF, "protected_frac", 0)
    h["worship"] = col(INF, "n_worship_osm", 0)
    h["industrial_km2"] = col(INF, "industrial_area_km2", 0)
    h["hazard"] = hazard_score(Z) if "tsunami_max_runup_m" in Z.columns else col(Z, "hazard_score")
    h["quakes"] = col(Z, "eq_n_m5"); h["cyclones"] = col(Z, "cyclone_n_tracks_100km"); h["floods"] = col(Z, "flood_n_events")

    # ---- culture point aggregates
    idx = pd.Index(ids)
    univ = ctx.get("culture/points_universities.parquet")
    works = points_per_hex(univ, idx, "works_count", "sum") if univ is not None else pd.Series(0, index=idx)
    h["works"] = works.values
    whs = ctx.get("culture/points_whs.parquet")
    h["n_whs"] = points_per_hex(whs, idx).values
    gp = ctx.get("culture/points_great_people.parquet")
    arts = {"Writer", "Artist", "Musician", "Film"}
    if gp is not None:
        gpa = gp[gp.gp_class.isin(arts)]
        h["gp_arts"] = points_per_hex(gpa, idx).values
        h["great_people"] = points_per_hex(gp, idx).values
    else:
        h["gp_arts"] = 0; h["great_people"] = 0
    rel = ctx.get("culture/points_religious_sites.parquet")
    h["holy_fame"] = points_per_hex(rel, idx, "sitelinks", "max").values if rel is not None else 0
    museums = col(INF, "n_museum", 0)

    # ---- yields
    tf = h.feature.values; rf = h.relief.values
    food = ylog(h.crop_value, 2.5e6) + (np.nan_to_num(h.livestock.values) >= 50_000)
    food = np.where(h.feature.values == "floodplains", np.maximum(food, 2), food)
    prod = (rf == 1).astype(int) + np.isin(tf, ["forest", "jungle"]).astype(int)
    prod = prod + ylog1(h.power_mw, 150)
    mines = col(INF, "n_mines_usgs", 0) + col(INF, "n_quarries_osm", 0)
    mine_area = col(INF, "mine_area_km2", 0)
    prod = prod + (np.nan_to_num(mines) > 0) + (np.nan_to_num(mine_area) >= 2) + ylog1(h.industrial_km2, 2)
    gold = ylog(col(P, "gdp_ppp_admin_2025") if "gdp_ppp_admin_2025" in P.columns else h.gdp, 2.5e8)  # administering country's output
    sci = ylog1(h.works, 500)
    cul = 3 * h.n_whs.values.astype(int) + ylog1(museums, 1) + ylog1(h.gp_arts, 1)
    h["_holy_wonder"] = False  # filled after wonders
    fame = np.nan_to_num(h.holy_fame.values.astype(float))
    faith = np.minimum(ylog1(h.worship, 8), 4) + np.where(fame >= 15, np.clip(np.round(np.log2(np.maximum(fame, 1) / 10)) + 1, 1, 4), 0)
    appeal = np.nan_to_num(col(T, "appeal_natural", 0)) + 2 * np.nan_to_num(h.protected.values) \
        - ((np.nan_to_num(mine_area) + h.industrial_km2.fillna(0).values) >= 5)
    for k, v in [("food", food), ("prod", prod), ("gold", gold), ("sci", sci), ("cul", cul), ("faith", faith)]:
        h[k] = np.where(scope, v, 0).astype(int)
    h["appeal"] = np.where(scope, np.round(appeal), 0).astype(int)
    # water yields (fisheries)
    h.loc[h.water.isin([1, 2]), "food"] = 1
    h.loc[h.water == 3, "food"] = 2
    if "has_reef" in T.columns:
        reef = T.has_reef.fillna(False).values.astype(bool) & (water > 0)
        h.loc[reef, "food"] += 1
        h.loc[reef & (h.feature.values == "none"), "feature"] = "reef"
    # atolls: tiny island hexes (mostly lagoon and sea) are reef-fringed coast tiles that live from fishing
    atoll = g.forced_island.values & g.in_scope.values & ((g.land_frac.values < 0.1) | ((g.land_frac.values < 0.25) & (g.admin.values == "MDV")))  # Malé is 0.10
    h.loc[atoll, "terrain"] = "coast"
    reefy = T.has_reef.fillna(False).values.astype(bool) if "has_reef" in T.columns else np.zeros(len(h), bool)
    h.loc[atoll, "feature"] = np.where(reefy[atoll], "reef", "none")
    h.loc[atoll, "relief"] = 0
    h.loc[atoll, "food"] = np.maximum(h.loc[atoll, "food"].values, 2)
    h["resource"] = assign_resources(h, P, INF, scope)
    h.loc[atoll & (h.resource.isna().values), "resource"] = "Fish"
    if "pop_admin_2025" in P.columns:
        h["pop_admin"] = col(P, "pop_admin_2025")
    if "gdp_ppp_admin_2025" in P.columns:
        h["gdp_admin"] = col(P, "gdp_ppp_admin_2025")
    h["district"] = -1
    return h


def hazard_score(Z):
    """Composite 0–100 disaster score without saturation (QA I20: 326 hexes and 7 districts tied at exactly 100 because any
    single component reaching 1, e.g. a ≥10 m tsunami run-up, forced 100). Components rise smoothly (1 − e^(−x/k)) and
    each counts at most 85 %, so only places exposed to several hazards approach 100."""
    def v(c, fill=0.0):
        return np.nan_to_num(Z[c].values.astype(float), nan=fill) if c in Z.columns else np.full(len(Z), fill)
    n_eq, m_eq = v("eq_n_m5"), v("eq_max_mag_100km", 5.0)
    eq = 0.5 * (1 - np.exp(-n_eq / 15)) + 0.5 * np.clip((m_eq - 5) / 3.5, 0, 1)
    tr, wind = v("cyclone_n_tracks_100km"), v("cyclone_max_wind_kt")
    cy = np.where(tr > 0, (1 - np.exp(-tr / 20)) * np.clip((wind - 34) / 86, 0.3, 1), 0)
    fl = 1 - np.exp(-v("flood_n_events") / 10)
    ts = 1 - np.exp(-v("tsunami_max_runup_m") / 8)
    out = 100 * (1 - (1 - 0.85 * eq) * (1 - 0.85 * cy) * (1 - 0.85 * fl) * (1 - 0.85 * ts))
    return np.where(Z.index.notna() & np.isfinite(Z["hazard_score"].values.astype(float)) if "hazard_score" in Z.columns else True, np.round(out, 1), np.nan)


def assign_resources(h, P, INF, scope):
    """One Civ resource per hex. A crop/livestock candidate is eligible where its quantity is at least max(absolute floor,
    the regional 88th percentile of hexes that have any of it); among eligible candidates the hex takes the one where it
    ranks highest within the region (quantile rank, so a crop grown in few places competes fairly with a widespread one),
    with a priority bonus: strategic mines +2, luxuries +0.3, staple crops 0, livestock −0.25 (herds are everywhere).
    QA data bug-bash: the old value/threshold ratio gave 867 'Spices' hexes (cumin & turmeric fields) and none in Kerala."""
    n = len(h)

    def c(D, k):
        return np.nan_to_num(D[k].values.astype(float)) if k in D.columns else np.zeros(n)
    # classic spices (pepper, cardamom, clove, cinnamon) + a quarter weight for turmeric, cumin/coriander and ginger
    sp = sum(c(P, k) for k in ["cg_harv_ha_black_pepper", "cg_harv_ha_cardamom_nutmeg", "cg_harv_ha_clove", "cg_harv_ha_cinnamon"]) \
        + 0.25 * sum(c(P, k) for k in ["cg_harv_ha_spices_other_turmeric", "cg_harv_ha_cumin_coriander_anise", "cg_harv_ha_ginger"])
    cand = [  # name, value, absolute floor, priority class, use percentile?
        ("Coal", c(INF, "n_mines_coal") + c(INF, "mine_area_coal_km2") / 2, 1, 2, False),
        ("Iron", c(INF, "n_mines_iron"), 1, 2, False),
        ("Aluminum", c(INF, "n_mines_bauxite_aluminium"), 1, 2, False),
        ("Oil", c(INF, "n_mines_oil_gas"), 1, 2, False),
        ("Marble", c(INF, "n_mines_limestone_cement"), 2, 1, False),
        ("Salt", c(INF, "saltpan_area_km2"), 2, 1, False),
        ("Tea", c(P, "cg_harv_ha_tea"), 300, 1, True),
        ("Coffee", c(P, "cg_harv_ha_coffee"), 300, 1, True),
        ("Spices", sp, 300, 1, True),
        ("Cotton", c(P, "prod_t_cotton"), 5000, 1, True),
        ("Sugar", c(P, "prod_t_sugarcane"), 300_000, 1, True),
        ("Jute", c(P, "cg_harv_ha_jute") + c(P, "cg_harv_ha_jute_like_fibre"), 500, 1, True),
        ("Dates", c(P, "cg_harv_ha_date_palm"), 40, 1, True),
        ("Rubber", c(P, "cg_harv_ha_rubber"), 300, 1, True),
        ("Coconut", c(P, "cg_harv_ha_coconut"), 1000, 1, True),
        ("Rice", c(P, "prod_t_rice"), 50_000, 0, True),
        ("Wheat", c(P, "prod_t_wheat"), 50_000, 0, True),
        ("Cattle", c(P, "lv_cattle") + c(P, "lv_buffaloes"), 50_000, -1, True),
        ("Goats & sheep", c(P, "lv_sheep") + c(P, "lv_goats"), 60_000, -1, True),
        ("Bananas", c(P, "cg_harv_ha_banana"), 500, 0, True),
        ("Mangoes", c(P, "cg_harv_ha_mango"), 800, 0, True),
    ]
    bonus_pct = {2: 2.0, 1: 0.3, 0: 0.0, -1: -0.25}
    bonus_abs = {2: 3.0, 1: 2.0}
    names, S = [], []
    for name, v, floor, prio, pct in cand:
        thr = floor
        if pct:
            nz = np.sort(v[scope & (v > 0)])
            if len(nz):
                thr = max(floor, float(np.quantile(nz, 0.88)))
                q = np.searchsorted(nz, v, side="right") / len(nz)
            else:
                q = np.zeros(n)
            score = (q - 0.88) / 0.12 + bonus_pct[prio]
        else:
            score = np.full(n, bonus_abs[prio])
        ok = scope & (v >= thr) & (v > 0)
        S.append(np.where(ok, score, -9.0)); names.append(name)
    S = np.vstack(S)
    best = S.argmax(0)
    res = np.where(S.max(0) > -9.0, np.array(names, dtype=object)[best], None)
    return np.where(scope, res, None)


# ====================================================================== DISTRICTS
def load_districts(ctx):
    parts, wparts = [], []
    for grp in ["india", "rest"]:
        d = ctx.get(f"districts/{grp}/districts.parquet")
        w = ctx.get(f"districts/{grp}/hex_district_weights.parquet")
        if d is not None:
            parts.append(d)
        if w is not None:
            wparts.append(w)
    if not parts:
        return None, None
    D = pd.concat(parts, ignore_index=True, sort=False)
    W = pd.concat(wparts, ignore_index=True, sort=False) if wparts else None
    return D, W


def hex_district_assignment(ctx, hexes, D, W):
    """Each in-scope land hex -> district of the SAME country as the hex's administrator with the largest overlap.
    Every district gets at least one hex (small dense urban districts take their best hex from a neighbour
    that has several). Also stores fractional hex->district population shares for aggregation."""
    if D is None or W is None:
        return np.full(len(hexes), -1)
    did_to_idx = {d: i for i, d in enumerate(D.district_id.values)}
    ctry = dict(zip(D.district_id, D.country))
    hidx = {h: i for i, h in enumerate(hexes.id.values)}
    w = W.copy()
    w["ctry"] = w.district_id.map(ctry)
    w["admin"] = w.hex_id.map(dict(zip(hexes.id, hexes.admin)))
    w = w[(w.ctry == w.admin) & w.hex_id.isin(hidx)].copy()
    w["d"] = w.district_id.map(did_to_idx); w["h"] = w.hex_id.map(hidx)
    ok_hex = (hexes.scope.values == 1) & (hexes.water.values == 0)
    w = w[ok_hex[w.h.values]]
    # fractional shares (for aggregation): normalise frac_of_hex over same-country districts per hex
    # dasymetric: a hex split between a dense city district and a rural one gives its people (and GDP, crops…) in
    # proportion to overlap area × √(census density), not area alone (QA: single-hex Mumbai City, Hyderabad, Kathmandu
    # districts got 40–60 % of their census population). The exponent 0.5 minimises |log(WorldPop 2025 / census)| over
    # all 1,003 districts (mean 0.125 with area only → 0.101; full density 0.117).
    dens = (D.pop_total / D.area_km2).replace([np.inf, -np.inf], np.nan)
    dens = np.sqrt(dens.fillna(dens.median()).values)
    w["wd"] = w.frac_of_hex * dens[w.d.values]
    tot = w.groupby("h").wd.transform("sum")
    w["share"] = w.wd / tot
    ctx.cache["_HS"] = w[["h", "d", "share", "frac_of_poly"]].reset_index(drop=True)
    best = w.sort_values(["h", "frac_of_hex"], ascending=[True, False]).drop_duplicates("h")
    out = np.full(len(hexes), -1)
    out[best.h.values] = best.d.values
    # guarantee every district at least one hex
    cnt = Counter(out[out >= 0].tolist())
    missing = [d for d in range(len(D)) if cnt.get(d, 0) == 0]
    missing.sort(key=lambda d: -(D.pop_total.values[d] if np.isfinite(D.pop_total.values[d]) else 0))
    for d in missing:
        cand = w[w.d == d].sort_values("frac_of_poly", ascending=False)
        for h in cand.h.values:
            cur = out[h]
            if cur < 0 or cnt.get(cur, 0) > 1:
                if cur >= 0:
                    cnt[cur] -= 1
                out[h] = d; cnt[d] = 1
                break
    # fill remaining in-scope land hexes from neighbours of the same country (islands / slivers)
    pos = {(q, r): k for k, (q, r) in enumerate(zip(hexes.q.values, hexes.r.values))}
    for _ in range(4):
        miss = np.nonzero((out < 0) & ok_hex)[0]
        if not len(miss):
            break
        for k in miss:
            for nb in H.neighbors(hexes.q.values[k], hexes.r.values[k]):
                j = pos.get(nb)
                if j is not None and out[j] >= 0 and D.country.values[out[j]] == hexes.admin.values[k]:
                    out[k] = out[j]; break
    print("districts without hex:", sum(1 for d in range(len(D)) if d not in set(out[out >= 0].tolist())))
    return out


EMP_LABELS = {
    "emp_cultivators": "Farmers", "emp_ag_labourers": "Farm labourers", "emp_mining": "Miners",
    "emp_manufacturing": "Factory workers", "emp_construction": "Builders", "emp_trade": "Traders & shopkeepers",
    "emp_transport": "Transport workers", "emp_hotels_restaurants": "Hospitality", "emp_it_services": "IT & software",
    "emp_media_telecom": "Media & telecom", "emp_finance": "Bankers & insurers", "emp_real_estate_business": "Business services",
    "emp_public_admin": "Civil servants & defence", "emp_education": "Teachers", "emp_health": "Doctors & nurses",
    "emp_utilities": "Power & water", "emp_arts_recreation": "Artists & entertainers", "emp_other_services": "Other services",
}
MFG_EPITHETS = {
    "emp_mfg_textiles": ("Textile City", "textiles & garments"), "emp_mfg_vehicles": ("Motor City", "vehicle manufacturing"),
    "emp_mfg_metals": ("Metal City", "basic metals (iron & steel, brass, aluminium)"), "emp_mfg_leather": ("Leather City", "leather goods"),
    "emp_mfg_nonmetallic": ("Glass & Ceramics City", "glass, ceramics & cement"), "emp_mfg_pharma": ("Pharma City", "pharmaceuticals"),
    "emp_mfg_chemicals": ("Chemical City", "chemicals"), "emp_mfg_electronics": ("Electronics City", "electronics"),
    "emp_mfg_machinery": ("Engineering City", "machinery"), "emp_mfg_food": ("Food-processing Town", "food processing"),
    "emp_mfg_wood_paper": ("Paper Town", "wood & paper"), "emp_mfg_rubber_plastics": ("Plastics Town", "rubber & plastics"),
    "emp_mining": ("Mining Town", "mining"), "emp_it_services": ("Silicon City", "IT services"),
    "emp_finance": ("Banking City", "banking & finance"), "emp_education": ("Education Hub", "education"),
    "emp_public_admin": ("Government Town", "public administration & defence"), "emp_hotels_restaurants": ("Tourist Town", "hotels & restaurants"),
    "emp_media_telecom": ("Media City", "media & telecom"), "emp_arts_recreation": ("Entertainment Capital", "arts & entertainment"),
    "emp_transport": ("Transport Hub", "transport"),
}


def build_districts(ctx):
    D, W = load_districts(ctx)
    ctx.cache["_D"] = D; ctx.cache["_W"] = W
    if D is None:
        return pd.DataFrame({"id": pd.Series(dtype=str), "name": pd.Series(dtype=str)})
    D = D.copy()
    D["admin1_census"] = D.admin1
    a1 = D.admin1.replace(ADMIN1_FIX)
    a1 = np.where((D.country == "IND") & (D.admin1 == "Andhra Pradesh") & D.name.isin(TELANGANA_2011), "Telangana", a1)
    a1 = np.where((D.country == "IND") & D.name.isin(["Leh (Ladakh)", "Kargil"]), "Ladakh", a1)
    D["admin1"] = a1
    for r in RELIGIONS:
        if f"rel_{r}" not in D.columns:
            D[f"rel_{r}"] = np.nan
    rel = D[[f"rel_{r}" for r in RELIGIONS]].astype(float)
    D["religion_major"] = np.where(rel.notna().any(axis=1), rel.fillna(-1).idxmax(axis=1).str.replace("rel_", ""), None)
    D["religion_major_share"] = rel.max(axis=1)
    trio = [c for c in ["emp_agriculture", "emp_industry", "emp_services"] if c in D.columns]
    if len(trio) == 3:
        ssum = D[trio].sum(axis=1, min_count=3)
        is_share = ssum.between(0.8, 1.2)
        base = D.workers_total.where(D.workers_total.notna(), D.pop_total * 0.4) if "workers_total" in D.columns else D.pop_total * 0.4
        for c_ in trio:
            D.loc[is_share, c_] = D.loc[is_share, c_] * base[is_share]
    D["urban_share"] = D.pop_urban / D.pop_total
    D["density"] = D.pop_total / D.area_km2
    D["literacy_gap"] = D.literacy_male - D.literacy_female
    # sector shares (all workers) for India-style detail
    if "emp_nonfarm_total" in D.columns:
        z = lambda c: D[c].fillna(0) if c in D.columns else 0
        tot_ind = z("emp_agriculture") + z("emp_nonfarm_total") - z("emp_unclassified")
        tot_3 = z("emp_agriculture") + z("emp_industry") + z("emp_services")
        # India rows: all workers from B-18 + PCA; Bangladesh rows: agriculture + industry + services (QA I1: shares up to 13.5)
        tot = np.where(D.emp_nonfarm_total.notna(), tot_ind, tot_3)
        for c in [c for c in D.columns if c.startswith("emp_") and c not in ("emp_nonfarm_total", "emp_unclassified")]:
            D[f"share_{c[4:]}"] = np.where((tot > 0) & D[c].notna(), D[c] / np.where(tot > 0, tot, 1), np.nan)
    return D


def district_aggregates(ctx, D, hexes):
    """Add hex-derived aggregates (GDP, crops, power, science, culture, hazards) to districts."""
    if D is None or not len(D):
        return D
    di = hexes.district.values
    HS = ctx.cache.get("_HS")
    sums = ["gdp", "pop", "crop_value", "power_mw", "works", "n_whs", "great_people", "worship", "rail_km",
            "food", "prod", "gold", "sci", "cul", "faith"]
    means = ["hazard", "shdi", "forest", "precip", "elev", "protected"]
    hx_ = hexes.copy()
    if "pop_admin" in hx_.columns:  # administering country's pixels only (QA I9: Bhutan border districts held Indian Duars people)
        hx_["pop"] = hx_["pop_admin"]
    if "gdp_admin" in hx_.columns:
        hx_["gdp"] = hx_["gdp_admin"]
    hv = hx_[sums + means].apply(pd.to_numeric, errors="coerce").values
    S = pd.DataFrame(hv[HS.h.values] * 1.0, columns=sums + means)
    for j, c in enumerate(sums):
        S[c] = S[c] * HS.share.values
    S["d"] = HS.d.values; S["wt"] = HS.share.values
    agg = S.groupby("d")[sums].sum(min_count=1)
    for c in means:
        v = S[c].values; ok = np.isfinite(v)
        agg[c] = pd.Series(v[ok] * S.wt.values[ok]).groupby(S.d.values[ok]).sum() / pd.Series(S.wt.values[ok]).groupby(S.d.values[ok]).sum()
    agg = agg.rename(columns={"pop": "pop_2025"})
    agg["n_hex"] = pd.Series(di[di >= 0]).value_counts()
    agg = agg.reindex(range(len(D)))
    for c in agg.columns:
        D[c] = agg[c].values
    D["gdp_pc"] = D.gdp / D.pop_2025
    D["crop_value_pc"] = D.crop_value / D.pop_2025
    D["works_per_m"] = D.works / (D.pop_2025 / 1e6)
    D["great_people_per_m"] = D.great_people / (D.pop_2025 / 1e6)
    return D


# ====================================================================== CITIES
def civ_city_size(pop):
    return int(max(1, round((max(pop, 1000) / 1000) ** (1 / 2.8))))


def build_cities(ctx):
    C = ctx.get("cities/points_cities.parquet")
    if C is None:
        return []
    C = C[C.hex_id.notna() & C.country.isin(SCOPE)].copy()
    C["admin1"] = C.admin1.replace(ADMIN1_FIX)
    C["admin1"] = [CITY_ADMIN1_FIX.get(n, a) for n, a in zip(C.name, C.admin1)]
    # current official city names and the other names the search accepts (pipeline/corrections/cities.json)
    ren = {(f["name"], f["country"]): f["to"] for f in city_corrections("renames")}
    miss = set(ren) - set(zip(C.name, C.country))
    if miss:
        raise SystemExit(f"city rename: no such city {sorted(miss)}")
    C["name"] = [ren.get((n, c), n) for n, c in zip(C.name, C.country)]
    alt_names = {(f["name"], f["country"]): list(f["alt_names"]) for f in city_corrections("alt_names")}
    miss = set(alt_names) - set(zip(C.name, C.country))
    if miss:
        raise SystemExit(f"city alt_names: no such city {sorted(miss)}")
    # Civ size uses the official census population (projected to 2025 when available). GHSL urban-centre
    # population is used instead only when it is the city's own primary centre and within 2.5x of the official
    # figure (big metros whose census city boundary is far smaller than the built-up area).
    # official figures missing in the cities domain, filled from Wikidata settlements (66_pop_fill.py)
    PF = ctx.get("cities/pop_fill.parquet")
    if PF is not None and len(PF):
        PF = PF[PF.is_settlement.fillna(False) & PF.pop_fill.notna()].drop_duplicates("id").set_index("id")
        m = C.pop_official.isna() & C.id.isin(PF.index)
        C.loc[m, "pop_official"] = C.loc[m, "id"].map(PF.pop_fill)
        C.loc[m, "pop_official_year"] = C.loc[m, "id"].map(PF.pop_fill_year)
        C.loc[m, "pop_official_type"] = "Wikidata population figure"
    # towns with no verifiable population of their own are dropped unless they are a capital
    C = C[C.pop_official.notna() | C.capital.notna()].copy()
    off = C.pop_official_2025_est if "pop_official_2025_est" in C.columns else C.pop_official
    off = off.astype("float64").fillna(C.pop_official.astype("float64"))
    ghsl = C.pop_ghsl_2025.astype("float64")
    ghsl_ok = ghsl.notna() & (C.ghsl_role == "primary") & off.notna() & (ghsl <= 2.5 * off)
    # towns with no census figure of their own: their own GHSL urban centre, else the WorldPop population of the
    # city's hex (both labelled as such) — never 0
    ghsl_only = off.isna() & ghsl.notna() & (C.ghsl_role == "primary")
    P = ctx.hexdf("people/hex_people.parquet")
    pc = "pop_admin_2025" if "pop_admin_2025" in P.columns else "pop_2025"
    hexpop = C.hex_id.map(P[pc]) if pc in P.columns else pd.Series(np.nan, index=C.index)
    C["pop_civ"] = np.where(ghsl_ok, np.maximum(ghsl, off), np.where(off.notna(), off, np.where(ghsl_only, ghsl, hexpop)))
    C["pop_src"] = np.where(ghsl_ok, "ghsl", np.where(off.notna(), "official", np.where(ghsl_only, "ghsl_only", "hex")))
    C["pop_civ"] = pd.to_numeric(C.pop_civ, errors="coerce").fillna(0)
    C = C.sort_values("pop_civ", ascending=False).reset_index(drop=True)
    x, y = H.lonlat_to_xy(C.lon.values, C.lat.values)
    has_est = "pop_official_2025_est" in C.columns
    out = []
    for i, r in C.iterrows():
        pop = float(r.pop_civ)
        inc = []
        try:
            inc = [d["name"] for d in json.loads(r.includes_json or "[]")]
        except Exception:
            pass
        yr = int(r.pop_official_year) if pd.notna(r.pop_official_year) else None
        otype = r.pop_official_type if isinstance(r.pop_official_type, str) and r.pop_official_type else "city"
        otype = otype.replace(" (census, via Wikipedia)", "").replace(" (census, via Wikidata)", "")
        if r.pop_src == "ghsl":
            psrc = "GHSL 2025 urban centre (built-up area)"
        elif r.pop_src == "official":
            psrc = f"Census {yr} {otype}" + (", projected to 2025" if has_est else "") if yr else f"Census {otype}"
        elif r.pop_src == "ghsl_only":
            psrc = "GHSL 2025 urban centre (built-up area; no census figure for the town itself)"
        else:
            psrc = "WorldPop 2025 population of the city's 20-km hex (no census figure for the town itself)"
        rec = {
            "id": int(i), "key": r.id, "name": r["name"], "country": r.country, "admin1": r.admin1,
            "x": round(float(x[i]) / 1000, 2), "y": round(float(y[i]) / 1000, 2), "hex": r.hex_id,
            "lon": round(float(r.lon), 4), "lat": round(float(r.lat), 4),
            "pop": int(pop), "pop_year": 2025 if (r.pop_src != "official" or has_est) else yr,
            "pop_source": psrc,
            "pop_urban_region": None if pd.isna(r.pop_ghsl_2025) else int(r.pop_ghsl_2025),
            "pop_official": None if pd.isna(r.pop_official) else int(r.pop_official),
            "pop_official_year": yr,
            "pop_official_type": otype if pd.notna(r.pop_official) else None,
            "size": civ_city_size(pop), "capital": r.capital if isinstance(r.capital, str) else None,
            "includes": inc, "alt_names": alt_names.get((r["name"], r.country), []), "wikidata": r.wikidata, "ghsl_id": None if pd.isna(r.ghsl_id) else int(r.ghsl_id),
            "_pop_src": r.pop_src, "pop_estimate": True if r.pop_src in ("ghsl_only", "hex") else None,
            "districts": [], "citizens": [], "yields": {}, "wonders": [], "great_people": {},
            "companies": [], "epithet": None, "facts": [],
        }
        out.append(rec)
    out = one_city_per_hex(ctx, out)
    out.sort(key=lambda c: -c["pop"])
    for k, c in enumerate(out):
        c["id"] = k
        c.pop("_pop_src", None)
    return out


def one_city_per_hex(ctx, cities):
    """Civ rule: one city per hex. Cities sharing a 20-km hex are merged into the capital (else the largest) when they
    are in the same state/province (twin towns, suburbs); a city of another state is moved to the nearest free land hex
    of its country (e.g. Vapi, Gujarat, next to Daman, the UT capital)."""
    rank = {"national": 0, "admin1": 1}
    g = ctx.grid
    land = dict(zip(g.hex_id, g.in_scope & g.is_land))
    adm = dict(zip(g.hex_id, g.admin.fillna("")))
    # a city centre must be a land hex of its own country (QA I17: Balurghat/Bangaon centred in Bangladesh, Nepalgunj in
    # India, Kollam/Visakhapatnam on a sea hex) -> nearest such hex to the true location
    for c in cities:
        if land.get(c["hex"]) and adm.get(c["hex"]) == c["country"]:
            continue
        q, r = H.id_to_qr(c["hex"])
        x0, y0 = H.lonlat_to_xy(np.array([c["lon"]]), np.array([c["lat"]]))
        best = None
        for ring in (1, 2, 3):
            for nq, nr in [(q + a, r + b) for a in range(-ring, ring + 1) for b in range(-ring, ring + 1) if max(abs(a), abs(b), abs(a + b)) == ring]:
                nid = f"{nq}_{nr}"
                if land.get(nid) and adm.get(nid) == c["country"]:
                    cx, cy = H.hex_center_xy(nq, nr)
                    d = (cx - x0[0]) ** 2 + (cy - y0[0]) ** 2
                    if best is None or d < best[0]:
                        best = (d, nid)
            if best:
                break
        if best:
            c["hex"] = best[1]
    byhex = defaultdict(list)
    for c in cities:
        byhex[c["hex"]].append(c)
    taken = set(byhex)
    keep = []
    for hid, cs in byhex.items():
        if len(cs) == 1:
            keep.append(cs[0]); continue
        cs = sorted(cs, key=lambda c: (rank.get(c["capital"], 2), -c["pop"]))
        prim = cs[0]
        keep.append(prim)
        for o in cs[1:]:
            if o["admin1"] == prim["admin1"]:
                prim["includes"] = list(dict.fromkeys(prim["includes"] + [o["name"]] + o["includes"]))
                same_uc = prim["_pop_src"] == "ghsl" and prim.get("ghsl_id") is not None and o.get("ghsl_id") == prim["ghsl_id"]
                if not same_uc:
                    prim["pop"] += o["pop"]
                    if o["_pop_src"] == "official" and prim["_pop_src"] == "official":
                        prim["pop_source"] = prim["pop_source"] + f" (incl. {o['name']})" if "(incl." not in prim["pop_source"] else prim["pop_source"].replace(")", f", {o['name']})")
                prim["size"] = civ_city_size(prim["pop"])
            else:
                q, r = H.id_to_qr(hid)
                x0, y0 = H.lonlat_to_xy(np.array([o["lon"]]), np.array([o["lat"]]))
                best = None
                for ring in (1, 2):
                    for nq, nr in [(q + a, r + b) for a in range(-ring, ring + 1) for b in range(-ring, ring + 1)
                                   if max(abs(a), abs(b), abs(a + b)) == ring]:
                        nid = f"{nq}_{nr}"
                        if nid in taken or not land.get(nid) or adm.get(nid) != o["country"]:
                            continue
                        cx, cy = H.hex_center_xy(nq, nr)
                        d = (cx - x0[0]) ** 2 + (cy - y0[0]) ** 2
                        if best is None or d < best[0]:
                            best = (d, nid, cx, cy)
                    if best:
                        break
                if best:
                    o["hex"] = best[1]; o["x"] = round(float(best[2]) / 1000, 2); o["y"] = round(float(best[3]) / 1000, 2)
                    taken.add(best[1])
                    keep.append(o)
                else:
                    prim["includes"] = list(dict.fromkeys(prim["includes"] + [o["name"]]))
    return keep


def assign_territory(ctx, hexes, cities):
    hexes["city"] = -1
    hexes["owner"] = -1
    if not cities:
        return hexes
    idx = {h: i for i, h in enumerate(hexes.id.values)}
    land = (hexes.water.values == 0) & (hexes.scope.values == 1)
    q = hexes.q.values; r = hexes.r.values
    best = np.full(len(hexes), np.inf)
    owner = np.full(len(hexes), -1)
    # GHSL footprints: hexes whose centre lies inside a city's urban centre polygon
    uc = ctx.get("cities/urban_centres.geojson")
    foot = defaultdict(set)
    if uc is not None and len(uc):
        import geopandas as gpd
        key2id = {c["key"]: c["id"] for c in cities}
        pts = gpd.GeoDataFrame({"hid": hexes.id.values}, geometry=gpd.points_from_xy(ctx.grid.lon.values, ctx.grid.lat.values), crs="EPSG:4326")
        j = gpd.sjoin(pts, uc[["city_id", "geometry"]].to_crs("EPSG:4326"), predicate="within")
        for hid, cid in zip(j.hid, j.city_id):
            if cid in key2id:
                foot[key2id[cid]].add(idx[hid])
    ctx.cache["_foot"] = foot
    for c in sorted(cities, key=lambda c: -c["pop"]):
        i = idx.get(c["hex"])
        if i is None:
            continue
        if hexes.city.values[i] < 0:
            hexes.iat[i, hexes.columns.get_loc("city")] = c["id"]
        rad = 1 if c["size"] < 12 else (2 if c["size"] < 25 else 3)
        dq = q - q[i]; dr = r - r[i]
        d = (np.abs(dq) + np.abs(dr) + np.abs(dq + dr)) / 2
        score = d / rad
        for k in foot.get(c["id"], ()):
            score[k] = min(score[k], 0.5 * d[k] / max(rad, 1))
        m = land & ((d <= rad) | np.isin(np.arange(len(d)), list(foot.get(c["id"], ())))) & (score < best) & (hexes.admin.values == c["country"])
        best[m] = score[m]
        owner[m] = c["id"]
        owner[i] = c["id"]; best[i] = -1
    hexes["owner"] = owner
    return hexes


def city_details(ctx, hexes, cities, D, wonders):
    """Districts, citizens, yields, great people, companies, epithet, facts for each city."""
    if not cities:
        return
    INF = ctx.hexdf("infra/hex_infra.parquet")
    hx = hexes.copy()
    hx["n_airports_large"] = INF.get("n_airports_large", pd.Series(0, index=INF.index)).fillna(0).values
    own = hexes.owner.values
    terr = defaultdict(list)
    for k, o in enumerate(own):
        if o >= 0:
            terr[o].append(k)
    ids = hexes.id.values
    hexset = {c["id"]: set(ids[terr[c["id"]]]) for c in cities}
    # point layers
    def pts(rel):
        d = ctx.get(rel)
        return d[d.hex_id.notna()] if d is not None else pd.DataFrame(columns=["hex_id"])
    univ = pts("culture/points_universities.parquet")
    gp = pts("culture/points_great_people.parquet")
    airports = pts("infra/points_airports.parquet")
    ports = pts("infra/points_ports.parquet")
    relig = pts("culture/points_religious_sites.parquet")
    whs = pts("culture/points_whs.parquet")
    comp = pts("culture/points_companies.parquet")
    stad = pts("culture/points_stadiums.parquet")
    space = pts("culture/points_space.parquet")
    if len(space) and "kind" in space.columns:
        space = space[space.kind.astype(str).str.contains("launch", case=False)]
    film = pts("culture/points_film_industries.parquet")
    wonder_by_hex = defaultdict(list)
    for w in wonders:
        wonder_by_hex[w["hex"]].append(w)
    # Epithets credit a landmark (World Heritage Site, holy site, airport, port) only to the city it belongs to: a site
    # in the city's own country whose nearest city centre (ties: the larger city) is this city. A territory can reach a
    # neighbour's landmarks (Tundla: the Taj Mahal, Muridke: Lahore Fort, Gandhinagar: old Ahmedabad, Vizianagaram:
    # Vizag airport) or cross a border (Brahmanbaria: Agartala airport, India).
    admin_of = dict(zip(hexes.id.values, hexes.admin.values))
    city_qr = [(c["id"], c["pop"], *H.id_to_qr(c["hex"])) for c in cities]
    _site_owner = {}

    def site_owner(hid):
        if hid not in _site_owner:
            q1, r1 = H.id_to_qr(hid)
            _site_owner[hid] = min(city_qr, key=lambda t: (max(abs(q1 - t[2]), abs(r1 - t[3]), abs(q1 - t[2] + r1 - t[3])), -t[1]))[0]
        return _site_owner[hid]

    def owned(c, hid):
        return admin_of.get(hid) == c["country"] and site_owner(hid) == c["id"]

    site_trad = (json.loads(CITY_CORR.read_text()) if CITY_CORR.exists() else {}).get("site_traditions", {})

    # national employment shares (India detail) and generic
    nat = {}
    if D is not None and len(D):
        for ctry, grp in D.groupby("country"):
            s = {}
            for c in [c for c in D.columns if (c.startswith("emp_") or c.startswith("x_emp_")) and c not in ("emp_nonfarm_total", "emp_unclassified", "x_emp_main_nonfarm", "x_emp_to_pop_15plus")]:
                v = grp[c].sum(min_count=1)
                if pd.notna(v):
                    s[c] = v
            nat[ctry] = s
    pcol = "pop_admin" if "pop_admin" in hexes.columns else "pop"
    gcol = "gdp_admin" if "gdp_admin" in hexes.columns else "gdp"
    pop = np.nan_to_num(hexes[pcol].values)
    HS = ctx.cache.get("_HS")
    hs_by_h = defaultdict(list)
    for h_, d_, sh_ in zip(HS.h.values, HS.d.values, HS.share.values):
        hs_by_h[h_].append((d_, sh_))

    for c in cities:
        ks = terr[c["id"]]
        H_ = hx.iloc[ks]
        hs = hexset[c["id"]]
        c["n_hexes"] = len(ks)
        c["yields"] = {y["key"]: int(H_[y["key"]].sum()) for y in YIELDS}
        c["gdp"] = float(np.nansum(H_[gcol].values)); c["pop_territory"] = float(np.nansum(H_[pcol].values))
        # --- containing census districts (pop-weighted)
        dw = Counter()
        for k in ks:
            for d_, sh in hs_by_h.get(k, ()):
                dw[d_] += pop[k] * sh
        dtot = sum(dw.values()) or 1
        # fraction of each census district's population that lives inside the city's territory
        fr = {k: float(min(1.0, v / D.pop_2025.values[k])) if (np.isfinite(D.pop_2025.values[k]) and D.pop_2025.values[k] > 0) else 0.0 for k, v in dw.items()}
        dist_rows = D.iloc[list(dw.keys())] if (D is not None and dw) else None
        c["census_districts"] = [{"id": int(k), "name": D.name.values[k], "w": round(v / dtot, 3)} for k, v in dw.most_common(4)] if dist_rows is not None else []

        def dmean(col):
            if dist_rows is None or col not in D.columns:
                return np.nan
            vals = D[col].values[list(dw.keys())].astype(float)
            wts = np.array([dw[k] for k in dw.keys()], dtype=float)
            ok = np.isfinite(vals)
            return float(np.sum(vals[ok] * wts[ok]) / np.sum(wts[ok])) if ok.any() and wts[ok].sum() > 0 else np.nan

        def dsum(col):
            if dist_rows is None or col not in D.columns:
                return np.nan
            return float(np.nansum([D[col].values[k] * fr[k] for k in dw]))

        # --- employment location quotients (city's census districts vs nation)
        emp_cols = [k for k in nat.get(c["country"], {}) if k not in ("emp_agriculture",) and k.startswith("emp_")]
        lq = {}
        if dist_rows is not None and emp_cols:
            city = {k2: float(np.nansum([D[k2].values[k] * fr[k] for k in dw])) for k2 in emp_cols}
            natc = nat[c["country"]]
            base_c = sum(v for k2, v in city.items() if not k2.startswith("emp_mfg_") and k2 not in ("emp_cultivators", "emp_ag_labourers", "emp_industry", "emp_services")) or sum(city.values())
            base_n = sum(v for k2, v in natc.items() if not k2.startswith("emp_mfg_") and k2 not in ("emp_cultivators", "emp_ag_labourers", "emp_industry", "emp_services", "emp_agriculture")) or 1
            for k2, v in city.items():
                if base_c > 0 and natc.get(k2, 0) > 0:
                    lq[k2] = ((v / base_c) / (natc[k2] / base_n), v / base_c)
        # --- citizens
        c["citizens"] = citizens_for(D, fr, nat.get(c["country"], {}), c["country"])
        # --- great people
        # born in the city: centre hex or its ring, its GHSL footprint, or a birthplace named after the city or a
        # merged town (QA: Guru Nanak (Nankana Sahib) was a Great Person of Lahore, 75 km away)
        cq, cr = H.id_to_qr(c["hex"])
        near_ids = {f"{cq + a}_{cr + b}" for a in (-1, 0, 1) for b in (-1, 0, 1) if abs(a + b) <= 1}
        foot_ids = set(ids[list(ctx.cache.get("_foot", {}).get(c["id"], ()))])
        names_ok = {c["name"].lower(), *[x.lower() for x in c.get("includes", [])]}
        g = gp[gp.hex_id.isin(hs)]
        if len(g):
            g = g[g.hex_id.isin(near_ids | foot_ids) | g.birthplace.fillna("").str.lower().isin(names_ok)]
        if len(g):
            cnt = g.gp_class.value_counts().to_dict()
            top = g.sort_values("sitelinks", ascending=False).head(40)
            c["great_people"] = {"counts": cnt, "total": int(len(g)),
                                 "top": [{"name": n, "class": k, "born": None if pd.isna(b) else int(b), "qid": q_,
                                          "desc": short_desc(dsc)}
                                         for n, k, b, q_, dsc in zip(top.name, top.gp_class, top.birth_year, top.wikidata,
                                                                     top.description if "description" in top.columns else [None] * len(top))]}
        # --- companies
        if len(comp) and "civ_district" in comp.columns:
            cc = comp[comp.hex_id.isin(hs)]
            if len(cc):
                sortcol = "sitelinks" if "sitelinks" in cc.columns else cc.columns[0]
                top = cc.sort_values(sortcol, ascending=False).head(8)
                c["companies"] = [{"name": n, "industry": ind, "district": dd} for n, ind, dd in
                                  zip(top.name, top.get("industry_label", top.get("industry", [""] * len(top))), top.civ_district)]
                c["company_counts"] = cc.civ_district.value_counts().to_dict()
        # --- wonders
        # territory order (grid index), not set order: set iteration of str ids changes with PYTHONHASHSEED
        c["wonders"] = [w["id"] for k in ids[ks] for w in wonder_by_hex.get(k, [])]

        # ================= Civ districts
        cand = []
        u = univ[univ.hex_id.isin(hs)].sort_values("cited_by_count" if "cited_by_count" in univ.columns else "works_count", ascending=False) if len(univ) else univ
        works = float(u.works_count.sum()) if len(u) else 0
        it_lq = lq.get("emp_it_services", (0, 0))
        if works >= 5000 or (it_lq[0] >= 2 and it_lq[1] >= 0.01):
            parts = []
            if works >= 5000:
                parts.append(f"{works:,.0f} scholarly works from {len(u)} institutions; most cited: {u.name.iloc[0]} (OpenAlex)")
            if it_lq[0] >= 2:
                parts.append(f"IT services employ {it_lq[1]*100:.1f}% of non-farm workers, {it_lq[0]:.1f}× the national share (Census 2011)")
            cand.append(("Campus", max(works / 5000, it_lq[0] / 2), "; ".join(parts)))
        fin = lq.get("emp_finance", (0, 0))
        ncomp_fin = c.get("company_counts", {}).get("Commercial Hub", 0)
        if fin[0] >= 1.6 or ncomp_fin >= 5:
            parts = []
            if fin[0] >= 1.6:
                parts.append(f"banking & insurance employ {fin[1]*100:.1f}% of non-farm workers, {fin[0]:.1f}× national")
            if ncomp_fin >= 5:
                parts.append(f"headquarters of {ncomp_fin} financial firms (Wikidata)")
            cand.append(("Commercial Hub", max(fin[0] / 1.6, ncomp_fin / 5), "; ".join(parts)))
        mfg = lq.get("emp_manufacturing", (0, 0))
        ind_km2 = float(H_.industrial_km2.sum()); pmw = float(H_.power_mw.sum())
        sub = sorted([(v[0], k2) for k2, v in lq.items() if k2.startswith("emp_mfg_") and v[1] >= 0.01], reverse=True)
        if mfg[0] >= 1.4 or ind_km2 >= 15 or pmw >= 2000:
            parts = []
            if mfg[0] >= 1.4:
                parts.append(f"manufacturing employs {mfg[1]*100:.0f}% of non-farm workers ({mfg[0]:.1f}× national)")
                if sub and sub[0][0] >= 2:
                    parts.append(f"strongest in {MFG_EPITHETS.get(sub[0][1], ('', sub[0][1]))[1]} ({sub[0][0]:.1f}×)")
            if ind_km2 >= 15:
                parts.append(f"{ind_km2:.0f} km² of industrial land (OpenStreetMap)")
            if pmw >= 2000:
                parts.append(f"{pmw:,.0f} MW of power stations (WRI GPPD/OSM)")
            cand.append(("Industrial Zone", max(mfg[0] / 1.4, ind_km2 / 15, pmw / 2000), "; ".join(parts)))
        same_country = [admin_of.get(h_) == c["country"] for h_ in ports.hex_id] if len(ports) else []
        pp = ports[ports.hex_id.isin(hs) & np.array(same_country, bool)] if len(ports) else ports
        port_own = air_own = False
        if len(pp):
            best = pp.sort_values(["cargo_mt"], ascending=False, na_position="last").iloc[0]
            port_own = owned(c, best.hex_id)
            big = (str(best.harbor_size).lower() in ("l", "m", "large", "medium")) or (pd.notna(best.cargo_mt) and best.cargo_mt >= 5)
            if big:
                per = best.cargo_period if isinstance(best.cargo_period, str) and best.cargo_period and "not stated" not in best.cargo_period else ""
                cg = (f" — {best.cargo_mt:.0f} Mt cargo" + (f" ({per})" if per else "")) if pd.notna(best.cargo_mt) else ""
                hsz = str(best.harbor_size) if isinstance(best.harbor_size, str) and best.harbor_size else ""
                cand.append(("Harbor", 1.5 + (0 if pd.isna(best.cargo_mt) else best.cargo_mt) / 50,
                             f"{best['name']}{cg}" + (f"; World Port Index harbor size {hsz}" if hsz else "")))
        ap = airports[airports.hex_id.isin(hs) & (airports.country == c["country"])] if len(airports) else airports  # never a foreign airport
        if len(ap):
            ap2 = ap.sort_values("pax_annual", ascending=False, na_position="last")
            a = ap2.iloc[0]
            air_own = owned(c, a.hex_id)
            if (pd.notna(a.pax_annual) and a.pax_annual >= 1e6) or (a.kind == "large_airport" and (pd.isna(a.pax_annual) or a.pax_annual >= 5e5)):
                pper = a.pax_period if isinstance(a.pax_period, str) and a.pax_period and "not stated" not in a.pax_period else ""
                txt = f"{a['name']}" + ((f" — {a.pax_annual/1e6:.1f} M passengers" + (f" ({pper})" if pper else "")) if pd.notna(a.pax_annual) else " (large airport, OurAirports)")
                cand.append(("Aerodrome", 1 + (0 if pd.isna(a.pax_annual) else a.pax_annual) / 1e7, txt))
        rs = relig[relig.hex_id.isin(hs)].sort_values("sitelinks", ascending=False) if len(relig) else relig
        if len(rs) and rs.sitelinks.iloc[0] >= 15:
            top = rs.head(3)
            cand.append(("Holy Site", rs.sitelinks.iloc[0] / 15, "; ".join(f"{n} ({site_trad.get(n, t)}, {s} Wikipedia editions)" for n, t, s in zip(top.name, top.tradition, top.sitelinks))))
        w_ = whs[whs.hex_id.isin(hs)] if len(whs) else whs
        nmus = float(INF.get("n_museum", pd.Series(0, index=INF.index)).reindex(ids[ks]).fillna(0).sum()) if "n_museum" in INF.columns else 0
        fl = film[film.hex_id.isin(hs)] if len(film) else film
        arts_gp = int(g.gp_class.isin(["Writer", "Artist", "Musician", "Film"]).sum()) if len(g) else 0
        if len(w_) or nmus >= 8 or len(fl) or arts_gp >= 15:
            parts = []
            if len(w_):
                parts.append("UNESCO World Heritage: " + ", ".join(w_.name.head(2)))
            if len(fl):
                parts.append("home of " + ", ".join(fl.name.head(2)))
            if nmus >= 8:
                parts.append(f"{nmus:.0f} museums")
            if arts_gp >= 15:
                parts.append(f"birthplace of {arts_gp} notable artists, writers, musicians & film people")
            cand.append(("Theater Square", 1 + len(w_) + len(fl) + arts_gp / 30, "; ".join(parts)))
        # the same evidence for the epithet, with only the World Heritage Sites that belong to this city (see owned())
        w_own = w_[[owned(c, h_) for h_ in w_.hex_id]] if len(w_) else w_
        cul_ep = "; ".join(([("UNESCO World Heritage: " + ", ".join(w_own.name.head(2)))] if len(w_own) else [])
                           + (["home of " + ", ".join(fl.name.head(2))] if len(fl) else [])
                           + ([f"{nmus:.0f} museums"] if nmus >= 8 else [])
                           + ([f"birthplace of {arts_gp} notable artists, writers, musicians & film people"] if arts_gp >= 15 else []))
        mil = float(np.nansum(INF.get("military_area_km2", pd.Series(0, index=INF.index)).reindex(ids[ks]).values)) if "military_area_km2" in INF.columns else 0
        pa = lq.get("emp_public_admin", (0, 0))
        if mil >= 8:
            cand.append(("Encampment", mil / 8, f"{mil:.0f} km² of military land and cantonments (OpenStreetMap)" + (f"; public administration & defence employ {pa[0]:.1f}× the national share" if pa[0] >= 1.5 else "")))
        st = stad[stad.hex_id.isin(hs)] if len(stad) and "capacity" in stad.columns else pd.DataFrame()
        if len(st) and st.capacity.max() >= 25000:
            s0 = st.sort_values("capacity", ascending=False).iloc[0]
            cand.append(("Entertainment Complex", s0.capacity / 25000, f"{s0['name']} ({s0.capacity:,.0f} seats)"))
        sp = space[space.hex_id.isin(hs)] if len(space) else space
        if len(sp):
            cand.append(("Spaceport", 5, ", ".join(sp.name.head(2))))
        cand = [(t, 1 + math.log2(max(sv, 1.0)), why) for t, sv, why in cand]
        cand.sort(key=lambda t: -t[1])
        allowed = 1 + (c["size"] - 1) // 3
        c["districts"] = [{"type": t, "reason": why, "score": round(float(s), 2)} for t, s, why in cand[:allowed]]
        c["districts_more"] = [{"type": t, "reason": why} for t, s, why in cand[allowed:]]
        # ================= epithet
        ep = None
        nat_cap = c.get("capital") == "national"
        mega = c["size"] >= 25
        # strongest specialisation (share × log LQ, ≥ 2.5 % of non-farm workers and ≥ 2× national); diverse megacities
        # need ≥ 2.5× for a manufacturing epithet. Public administration & defence never names a city ("Government Town"):
        # in census districts it measures soldiers, police and officials, so it labelled pilgrim towns (Haridwar,
        # Rishikesh) and garrison districts in conflict zones (Anantnag) — the same reason military land no longer makes
        # a "Garrison Town" (Jaffna). Both stay visible as the Encampment district and the citizens breakdown.
        def lq_ok(k2, v):
            if k2 not in MFG_EPITHETS or k2 == "emp_public_admin" or v[1] < 0.025 or v[0] < 2.0:
                return False
            return not (mega and k2.startswith("emp_mfg_") and v[0] < 2.5)
        best_lq = sorted([(v[1] * math.log2(v[0]), k2) for k2, v in lq.items() if lq_ok(k2, v)], reverse=True)
        best_lq = [(lq[k2][0], k2) for _, k2 in best_lq]
        # holy sites count for the epithet only in the city itself (centre hex or its ring, and owned by this city — see
        # owned()), not 40 km out (Sanchi ≠ Bhopal) or in a neighbouring city (Har ki Pauri is Haridwar's, not Rishikesh's)
        q0, r0 = H.id_to_qr(c["hex"])
        def near(hid):
            q1, r1 = H.id_to_qr(hid)
            return max(abs(q1 - q0), abs(r1 - r0), abs(q1 - q0 + r1 - r0)) <= 1
        rs_near = rs[[near(h_) and owned(c, h_) for h_ in rs.hex_id]] if len(rs) else rs
        if len(rs_near):  # the city's own centre hex first (Varanasi = Kashi Vishwanath, not Sarnath 10 km out)
            ctr = rs_near[rs_near.hex_id == c["hex"]]
            if len(ctr) > 1:  # within the centre hex, the city's dominant tradition first (Kashi Vishwanath before Sarnath)
                dom = rs.tradition.value_counts().index[0] if rs.tradition.notna().any() else None
                pref = ctr[(ctr.tradition == dom) & (ctr.sitelinks >= 30)]
                ctr = pd.concat([pref, ctr.drop(pref.index)])
            if len(ctr) and ctr.sitelinks.iloc[0] >= 30:
                rs_near = pd.concat([ctr, rs_near[rs_near.hex_id != c["hex"]]])
        top_holy = int(rs_near.sitelinks.iloc[0]) if len(rs_near) else 0
        # temple towns: many well-documented shrines in the city's own centre hex, none famous enough alone (Kanchipuram,
        # Haridwar, Mathura, Ujjain): the four best-documented shrines with ≥ 5 Wikipedia editions sum to ≥ 30
        ctr_all = rs_near[(rs_near.hex_id == c["hex"]) & (rs_near.sitelinks >= 5)].sort_values("sitelinks", ascending=False).head(4) if len(rs_near) else rs_near
        cluster = int(ctr_all.sitelinks.sum()) if len(ctr_all) >= 2 else 0
        w_near = whs[[near(h_) and owned(c, h_) for h_ in whs.hex_id]] if len(whs) else whs
        if len(w_near) and "sitelinks" in w_near.columns:  # the city's own centre hex first (Galle: the Old Town before Sinharaja)
            w_near = w_near.assign(_c=(w_near.hex_id != c["hex"]).astype(int)).sort_values(["_c", "sitelinks"], ascending=[True, False])
        holy_override = top_holy >= 35 and (not best_lq or best_lq[0][0] < 3) and c["size"] <= 24 and not nat_cap
        trad3 = {t for t in ctr_all.tradition.head(3) if isinstance(t, str)} if len(ctr_all) else set()
        temple_town = cluster >= 30 and len(trad3) == 1 and not c.get("capital") and c["size"] <= 24

        def holy_why(cluster_form=False):
            if not cluster_form:
                return f"{rs_near.name.iloc[0]} ({site_trad.get(rs_near.name.iloc[0], rs_near.tradition.iloc[0])}, {top_holy} Wikipedia language editions)"
            trads = ctr_all.tradition.map(lambda t: t if isinstance(t, str) else "").tolist()
            names = ctr_all.name.head(3).tolist()
            lst = ", ".join(names[:-1]) + " and " + names[-1] if len(names) > 1 else names[0]
            return f"{lst} ({trads[0]} shrines)" if len(set(trads[:3])) == 1 and trads[0] else lst
        byt0 = {t_: w_ for t_, s_, w_ in cand}
        if "Theater Square" in byt0:
            byt0["Theater Square"] = cul_ep
        strong_culture = "Theater Square" in byt0 and ("UNESCO" in byt0["Theater Square"] or arts_gp >= 300)
        if mega and strong_culture and best_lq and best_lq[0][1].startswith("emp_mfg_") and best_lq[0][0] < 4:
            best_lq = []  # a cultural capital is not named after one industry of its hinterland (Kolkata)
        alts = []
        for v_, k2 in best_lq[1:3]:
            nm_, wh_ = MFG_EPITHETS[k2]
            alts.append({"name": nm_, "why": f"{wh_[0].upper() + wh_[1:]}: {lq[k2][1]*100:.1f}% of non-farm workers, {v_:.1f}× the national share (Census of India 2011, table B-18)"})
        if "Theater Square" in byt0 and ("UNESCO" in byt0["Theater Square"] or "home of" in byt0["Theater Square"]):
            alts.append({"name": "City of Culture", "why": byt0["Theater Square"]})
        c["_ep_alts"] = alts
        c["_it_lq"] = float(lq.get("emp_it_services", (0, 0))[0])
        c["_fin"] = (float(fin[0]), float(fin[1]), int(ncomp_fin))
        ep_src = None
        if holy_override:
            ep = {"name": "Holy City", "why": holy_why()}; ep_src = "holy"
        elif len(w_near) and not mega and not nat_cap:  # a World Heritage Site in the city itself outranks an industry share (Agra = Taj Mahal)
            ep = {"name": "Heritage City", "why": "UNESCO World Heritage: " + ", ".join(w_near.name.head(3))}; ep_src = "heritage"
        elif best_lq:
            name, what = MFG_EPITHETS[best_lq[0][1]]
            if best_lq[0][1] == "emp_mfg_metals" and best_lq[0][0] >= 5:
                name = "Steel City"  # steel-plant towns (Jamshedpur, Bhilai, Bokaro, Rourkela…); brass/foundry towns stay "Metal City"
            if best_lq[0][1] == "emp_mfg_nonmetallic":
                name = "Glass City" if best_lq[0][0] >= 8 else "Kiln Town"
                what = "glass, ceramics, cement & bricks"
            ep = {"name": name, "why": f"{what[0].upper() + what[1:]}: {lq[best_lq[0][1]][1]*100:.1f}% of non-farm workers, {best_lq[0][0]:.1f}× the national share (Census of India 2011, table B-18)"}
            ep_src = "lq" if best_lq[0][0] < 6 else "lq_strong"
        elif cand:
            byt = {t_: (t_, s_, w_) for t_, s_, w_ in cand if t_ != "Encampment"}  # military land never names a city (see lq_ok)
            if "Theater Square" in byt:
                byt["Theater Square"] = ("Theater Square", byt["Theater Square"][1], cul_ep)
            cultural_capital = "Theater Square" in byt and ("UNESCO" in byt["Theater Square"][2] or arts_gp >= 300)
            prio = (["Theater Square"] if cultural_capital else []) + ["Harbor", "Theater Square", "Holy Site", "Spaceport", "Commercial Hub",
                                                                         "Industrial Zone", "Campus", "Aerodrome", "Entertainment Complex"]
            def ok(p_):
                if p_ not in byt:
                    return False
                if nat_cap and p_ not in ("Theater Square", "Harbor"):
                    return False  # otherwise a capital is simply the capital
                if p_ == "Harbor":
                    return port_own
                if p_ == "Holy Site":
                    return byt[p_][1] >= 2 and top_holy >= 30
                if p_ == "Aerodrome":  # never "Air Hub" without a real passenger count (Jaffna: 0.0 M) or for a neighbour's airport
                    return air_own and "M passengers" in byt[p_][2] and not byt[p_][2].split(" — ")[-1].startswith(("0.", "0 "))
                if p_ == "Theater Square":  # needs heritage, a film industry, many museums or many artists
                    w_ = byt[p_][2]
                    return "UNESCO" in w_ or ("home of" in w_ and not nat_cap) or nmus >= 15 or arts_gp >= 60
                return True
            pick = next((byt[p_] for p_ in prio if ok(p_)), None)
            if pick is None and not nat_cap:
                pick = next((byt[t[0]] for t in cand if t[0] in byt and (t[0] != "Holy Site" or top_holy >= 30)
                             and (t[0] != "Theater Square" or ok(t[0])) and (t[0] != "Aerodrome" or air_own)
                             and (t[0] != "Harbor" or port_own)), None)
            if pick is not None:
                t, s_, why = pick
                if t == "Holy Site" and len(rs_near):
                    why = holy_why()
                ep = {"name": {"Campus": "University Town", "Commercial Hub": "Merchant City", "Industrial Zone": "Factory Town",
                               "Harbor": "Port City", "Aerodrome": "Air Hub", "Holy Site": "Holy City", "Theater Square": "City of Culture",
                               "Entertainment Complex": "Sports City", "Spaceport": "Rocket City"}[t], "why": why}
                ep_src = t
        # a temple town (Kanchipuram, Haridwar, Mathura, Ujjain) is a Holy City rather than a moderate census-district
        # industry share or a university, factory, airport or stadium; heritage, culture and ports keep their epithet
        if temple_town and (ep_src in (None, "lq", "Campus", "Industrial Zone", "Commercial Hub", "Aerodrome", "Entertainment Complex")):
            ep = {"name": "Holy City", "why": holy_why(cluster_form=True)}
        if ep is None and nat_cap:
            ep = {"name": f"Capital of {COUNTRIES[c['country']]['name']}", "why": "National capital"}
        c["epithet"] = ep
        # ================= facts
        facts = []
        lit = dmean("literacy_rate")
        if np.isfinite(lit):
            facts.append({"label": "Literacy (census districts)", "value": f"{lit:.1f}%"})
        rmaj = None
        best_r = -1
        for rr in RELIGIONS:
            v = dmean(f"rel_{rr}")
            if np.isfinite(v) and v > best_r:
                best_r, rmaj = v, rr
        if rmaj:
            facts.append({"label": "Largest religion", "value": f"{RELIGIONS[rmaj]['label']} {best_r*100:.0f}%"})
        lang = None
        if dist_rows is not None and "lang_main" in D.columns:
            top_d = dw.most_common(1)[0][0]
            lang = D.lang_main.values[top_d]
            if isinstance(lang, str):
                facts.append({"label": "Main language", "value": lang})
        if c["pop_territory"] > 0:
            facts.append({"label": "GDP (PPP) of territory", "value": f"${c['gdp']/1e9:,.1f} B"})
            facts.append({"label": "GDP per person", "value": f"${c['gdp']/c['pop_territory']:,.0f}"})
        hz = np.nanmean(H_.hazard.values) if len(H_) and np.isfinite(H_.hazard.values).any() else np.nan
        if np.isfinite(hz):
            facts.append({"label": "Disaster risk score", "value": f"{hz:.0f}/100"})
        if c.get("pop_official"):
            facts.append({"label": f"Official population ({c['pop_official_year']})", "value": f"{c['pop_official']:,} ({c['pop_official_type']})"})
        c["facts"] = facts


CIT_INDIA = [
    ("Farmers", ["emp_cultivators"]), ("Farm labourers", ["emp_ag_labourers"]),
    ("Factory workers", ["emp_manufacturing"]), ("Miners", ["emp_mining"]), ("Builders", ["emp_construction"]),
    ("Traders", ["emp_trade"]), ("Transport", ["emp_transport"]), ("Hospitality", ["emp_hotels_restaurants"]),
    ("IT & telecom", ["emp_it_services", "emp_media_telecom"]), ("Finance & business", ["emp_finance", "emp_real_estate_business"]),
    ("Civil servants & defence", ["emp_public_admin"]), ("Teachers", ["emp_education"]), ("Health workers", ["emp_health"]),
    ("Other services", ["emp_other_services", "emp_arts_recreation", "emp_utilities"]),
]
CIT_GENERIC = [("Agriculture", ["emp_agriculture"]), ("Industry", ["emp_industry"]), ("Services", ["emp_services"])]
# Pakistan Census 2023 reports employment status (PBS table 14), not industry
CIT_PAK = [("Farmers & farm helpers", ["x_emp_own_account_agri", "x_emp_unpaid_helper_agri"]),
           ("Self-employed (non-farm)", ["x_emp_own_account_nonagri", "x_emp_unpaid_helper_nonagri"]),
           ("Employees", ["x_emp_paid_employee"]), ("Employers", ["x_emp_employer"])]


def citizens_for(D, dw, natc, country):
    if D is None or not dw:
        return []
    ks = list(dw.keys())
    spec = CIT_INDIA if country == "IND" else CIT_PAK if country == "PAK" else CIT_GENERIC
    cols = [c for _, cs in spec for c in cs]
    if not all(c in D.columns for c in cols):
        spec = CIT_GENERIC
        cols = [c for _, cs in spec for c in cs]
        if not all(c in D.columns for c in cols):
            return []
    vals = {lab: float(np.nansum([np.nansum([D[c].values[k] * dw[k] for k in ks]) for c in cs])) for lab, cs in spec}
    tot = sum(vals.values())
    ntot = sum(float(np.nansum([natc.get(c, 0) for c in cs])) for _, cs in spec)
    if tot <= 0 or ntot <= 0:
        return []
    out = []
    for lab, cs in spec:
        n = float(np.nansum([natc.get(c, 0) for c in cs]))
        out.append({"label": lab, "share": round(vals[lab] / tot, 4), "nat_share": round(n / ntot, 4)})
    return out


# ====================================================================== WONDERS
def fmt_metric(name, v):
    if name is None or (isinstance(name, float) and np.isnan(name)):
        return None
    name = str(name)
    if v is None or (isinstance(v, float) and not np.isfinite(v)):
        return name[0].upper() + name[1:]
    if "year" in name.lower():
        return f"{name[0].upper() + name[1:]}: {int(v)}"
    unit = "" if "(" in name else " m" if any(k in name.lower() for k in ("elevation", "height")) else (" MW" if "mw" in name.lower() or "capacity_mw" in name.lower() else "")
    num = f"{v:,.0f}" if abs(v) >= 10 else f"{v:.2g}"
    return f"{name[0].upper() + name[1:]}: {num}{unit}"



def build_wonders(ctx):
    W = ctx.get("culture/wonder_candidates.parquet")
    if W is None:
        return []
    W = W[W.hex_id.notna()].copy()
    # fame = Wikipedia language editions (sitelinks) of the wonder's Wikidata item, from any culture/nature point layer
    fame = {}
    for rel in ["culture/points_whs.parquet", "culture/points_religious_sites.parquet", "culture/points_natural.parquet",
                "culture/points_universities.parquet", "culture/points_stadiums.parquet", "culture/points_parks.parquet",
                "culture/points_film_industries.parquet", "culture/points_space.parquet", "nature/points_peaks.parquet"]:
        d = ctx.get(rel)
        if d is not None and "wikidata" in d.columns and "sitelinks" in d.columns:
            for q, sl in zip(d.wikidata, d.sitelinks):
                if isinstance(q, str) and pd.notna(sl):
                    fame[q] = max(fame.get(q, 0), int(sl))
    W["sitelinks"] = W.wikidata.map(fame) if "wikidata" in W.columns else np.nan
    out = []
    x, y = H.lonlat_to_xy(W.lon.values, W.lat.values)
    for i, (_, r) in enumerate(W.iterrows()):
        out.append({k: (None if (isinstance(v, float) and not np.isfinite(v)) else v) for k, v in {
            "id": len(out), "name": r["name"], "category": r.category, "hex": r.hex_id,
            "x": round(float(x[i]) / 1000, 2), "y": round(float(y[i]) / 1000, 2),
            "metric": fmt_metric(r.get("metric_name"), r.get("metric_value")), "metric_name": r.get("metric_name"),
            "value": r.get("metric_value"), "rank": r.get("rank_in_category"),
            "rule": r.get("rule_text"), "wikidata": r.get("wikidata"), "desc": r.get("description") if "description" in W.columns else None,
            "sitelinks": int(r.sitelinks) if pd.notna(r.get("sitelinks")) else None,
            "sources": [x for x in str(r.get("sources") or "").split(";") if x] or ["wikidata"],
        }.items() if not _empty(v)})
    return out


# ====================================================================== FEATURES & LINES
def _xy(lon, lat):
    x, y = H.lonlat_to_xy(np.asarray(lon, float), np.asarray(lat, float))
    return np.round(x / 1000, 2), np.round(y / 1000, 2)


def layer(df, name, icon, prop_cols, name_col="name", limit=None, sort=None, group="Infrastructure", desc=""):
    if df is None or not len(df):
        return None
    d = df[df.hex_id.notna()].copy()
    if sort:
        d = d.sort_values(sort, ascending=False, na_position="last")
    if limit:
        d = d.head(limit)
    x, y = _xy(d.lon.values, d.lat.values)
    items = []
    for i, (_, r) in enumerate(d.iterrows()):
        props = {}
        for c in prop_cols:
            if c in d.columns:
                v = r[c]
                if _empty(v):
                    continue
                if isinstance(v, (float, np.floating)) and float(v).is_integer() and c in INT_PROPS:
                    v = int(v)
                props[c] = v.item() if hasattr(v, "item") else v
        items.append({"name": r[name_col] if isinstance(r[name_col], str) else "", "x": float(x[i]), "y": float(y[i]), "hex": r.hex_id, "props": props})
    return {"name": name, "icon": icon, "group": group, "desc": desc, "items": items}


INT_PROPS = {"year", "commissioning_year", "founded", "opened", "year_inscribed", "birth_year", "students", "capacity",
             "established", "first_ascent_year", "year_registered", "employees"}
_LATIN = re.compile(r"^[\x00-\u024F\u1E00-\u1EFF\u2010-\u2027'’ ]+$")
POWER_ABBR = {"STPS": "Super Thermal Power Station", "TPS": "Thermal Power Station", "TPP": "Thermal Power Plant",
              "UMPP": "Ultra Mega Power Project", "HEP": "Hydroelectric Project", "HPS": "Hydro Power Station", "CCPP": "Combined Cycle Power Plant",
              "GPP": "Gas Power Plant", "GTPS": "Gas Turbine Power Station", "NPP": "Nuclear Power Plant", "APS": "Atomic Power Station",
              "SPP": "Solar Power Plant", "CPP": "Captive Power Plant", "PP": "Power Plant", "ST": "Stage", "II": "II", "III": "III", "IV": "IV",
              "NTPC": "NTPC", "NLC": "NLC", "BHEL": "BHEL", "GT": "Gas Turbine", "CCGT": "Combined Cycle Gas Turbine", "IPP": "IPP", "HPP": "Hydro Power Project"}
MIL_KIND = {"military_military": "Military area", "military_site": "Military site", "military_airfield": "Military airfield",
            "military_base": "Military base", "military_barracks": "Barracks", "military_training_area": "Training area",
            "military_range": "Firing range", "military_naval_base": "Naval base", "military_military_school": "Military school",
            "military_military_hospital": "Military hospital"}


def pretty_power(n):
    """WRI GPPD names are upper-case CEA codes ('VINDH_CHAL STPS'); expand abbreviations for display."""
    if not isinstance(n, str) or not (n.isupper() or "_" in n):
        return n
    n = n.replace("VINDH_CHAL", "VINDHYACHAL").replace("_", " ")
    return " ".join(POWER_ABBR.get(w, w.title()) for w in n.split())


def _latin(s):
    return isinstance(s, str) and bool(s.strip()) and bool(_LATIN.match(s))


def clean_feature_df(key, df):
    """Readable, never-empty names and props for the feature layers (QA M4 / lead: no empty rows)."""
    df = df.copy()
    nm = df["name"] if "name" in df.columns else pd.Series("", index=df.index)
    nm = nm.where(nm.map(_latin), "")
    if key == "mines":
        com = df.commodity.fillna("").astype(str).str.replace("_", " ").str.strip().str.lower()
        df["commodity"] = com.where(com != "", None)
        quarry = com.str.contains("limestone|aggregate|granite|stone|marble|sand|gravel|clay|laterite|dolomite|slate", regex=True) | (com == "")
        kindw = df.kind.map({"quarry_or_mine": "quarry", "mine": "mine", "plant": "plant", "salt_pan": "salt pan", "oil_gas": "oil & gas field"}).fillna("mine")
        kindw = kindw.where(~((df.kind == "quarry_or_mine") & ~quarry), "mine")
        fb = [(f"{c_.capitalize()} {k_}" if c_ else k_.capitalize()) for c_, k_ in zip(com, kindw)]
        nm = nm.where(nm != "", pd.Series(fb, index=df.index))
        df["name"] = nm
        df = df.drop_duplicates(["name", "hex_id", "kind"])
    elif key == "dams":
        df["name"] = nm.where(nm != "", "Dam")
    elif key == "military":
        df = df[~df.kind.isin(["military_danger_area"])]  # danger areas are firing/exclusion zones, not bases (QA I18: North Sentinel)
        nm = nm.loc[df.index]
        df["kind"] = df.kind.map(MIL_KIND).fillna("Military area")
        df["name"] = nm.where(nm != "", df.kind)
    elif key == "power":
        df["name"] = [pretty_power(n) if _latin(n) else f"{f} power station" for n, f in zip(df["name"], df.fuel.fillna("Other"))]
    elif key == "protected":
        df["name"] = nm.where(nm != "", df.designation.fillna("Protected area"))
        df = df.sort_values("area_km2", ascending=False).drop_duplicates(["hex_id", "designation"]) if "designation" in df.columns else df
    elif key == "floods":
        for c_ in ("displaced", "dead"):
            if c_ in df.columns:
                df[c_] = df[c_].where(df[c_] > 0)
    elif key == "tsunami":
        df = df.drop_duplicates(["name", "year"]) if "year" in df.columns else df
    else:
        df["name"] = nm.where(nm != "", df["name"] if "name" in df.columns else "")
    return df


LAYER_DESC = {
    "airports": "Airports (OurAirports); annual passengers from Wikipedia airport traffic lists where available.",
    "ports": "Seaports (NGA World Port Index); annual cargo traffic from Wikipedia port lists where available.",
    "power": "Power stations ≥ 1 MW (WRI Global Power Plant Database, plants up to 2021, plus OpenStreetMap).",
    "mines": "Mines, quarries, processing plants and salt pans (USGS mineral facilities, USGS MRDS, OpenStreetMap).",
    "dams": "Dams (OpenStreetMap and Wikidata).",
    "military": "Largest mapped military land (OpenStreetMap; danger/exclusion zones excluded).",
    "protected": "Largest protected areas (WDPA; OpenStreetMap for India).",
    "universities": "Universities and research institutes ranked by OpenAlex scholarly works.",
    "worship": "Religious sites ranked by fame (Wikipedia language editions).",
    "whs": "UNESCO World Heritage Sites (main coordinate).",
    "great_people": "Birthplaces of notable people (≥ 5 Wikipedia language editions). People whose recorded birthplace is only a country or state are not placed.",
    "companies": "Company headquarters (Wikidata).",
    "stadiums": "Stadiums (Wikidata seating capacity).",
    "natural": "Named natural landmarks (Wikidata), ranked by fame.",
    "quakes": "M5+ earthquakes since 1900 (USGS ComCat).",
    "floods": "Large floods (Dartmouth Flood Observatory archive).",
    "tsunami": "Tsunami run-up observations (NOAA NCEI).",
}
LAYER_SRC = {"airports": ["ourairports", "wikipedia_airports"], "ports": ["nga_wpi", "wikipedia_ports"], "power": ["wri_gppd", "osm"],
             "mines": ["usgs_minfac", "usgs_mrds", "osm"], "dams": ["osm", "wikidata"], "military": ["osm"], "protected": ["wdpa_2026_11", "osm"],
             "universities": ["openalex", "ror", "wikidata"], "worship": ["wikidata", "wikipedia"], "whs": ["unesco_whc", "wikidata"],
             "great_people": ["wikidata"], "companies": ["wikidata", "wikipedia"], "stadiums": ["wikidata"], "natural": ["wikidata"],
             "quakes": ["usgs_comcat"], "floods": ["dfo"], "tsunami": ["ncei_hazards"],
             "peaks": ["wikipedia_highest_mountains", "wikipedia_peak_articles", "wikidata"], "wildlife": ["wikipedia_wildlife_sites", "gbif_occurrences"],
             "architecture": ["wikidata", "wikipedia"], "gi": ["gi_registry_india", "wikipedia_gi_india", "wikipedia_gi_bangladesh", "ipo_pakistan", "wikipedia_products"]}


def build_features(ctx):
    L = {}
    g = ctx.get
    defs = [
        ("airports", g("infra/points_airports.parquet"), "Airports", "✈️", ["kind", "iata", "pax_annual", "pax_period", "municipality"], "pax_annual", None, "Transport"),
        ("ports", g("infra/points_ports.parquet"), "Seaports", "⚓", ["harbor_size", "cargo_mt", "cargo_period", "teu_m"], "cargo_mt", None, "Transport"),
        ("power", g("infra/points_power.parquet"), "Power stations", "⚡", ["fuel", "capacity_mw", "commissioning_year", "owner"], "capacity_mw", None, "Industry"),
        ("mines", g("infra/points_mines.parquet"), "Mines", "⛏️", ["commodity", "kind", "operator", "status"], None, None, "Industry"),
        ("dams", g("infra/points_dams.parquet"), "Dams", "🌊", ["height_m", "kind", "river"], None, None, "Industry"),
        ("military", g("infra/points_military.parquet"), "Military land", "🛡️", ["kind", "area_km2"], "area_km2", 900, "Military"),
        ("protected", g("infra/points_protected_areas.parquet"), "Protected areas", "🌳", ["designation", "iucn_cat", "area_km2", "year"], "area_km2", 900, "Nature"),
        ("universities", g("culture/points_universities.parquet"), "Research institutions", "🎓", ["works_count", "cited_by_count", "founded", "students", "city"], "works_count", 600, "Knowledge"),
        ("worship", g("culture/points_religious_sites.parquet"), "Religious sites", "🛕", ["tradition", "sitelinks"], "sitelinks", 900, "Faith"),
        ("whs", g("culture/points_whs.parquet"), "World Heritage Sites", "🏛️", ["category", "year_inscribed", "whs_id"], None, None, "Culture"),
        ("great_people", g("culture/points_great_people.parquet"), "Great People (birthplaces)", "⭐", ["gp_class", "birth_year", "birthplace", "sitelinks", "description"], "sitelinks", None, "Culture"),
        ("companies", g("culture/points_companies.parquet"), "Company headquarters", "🏢", ["industry_label", "civ_district", "employees", "stock_exchange"], "sitelinks", 1200, "Economy"),
        ("stadiums", g("culture/points_stadiums.parquet"), "Stadiums", "🏟️", ["capacity", "sport", "opened"], "capacity", 400, "Culture"),
        ("natural", g("culture/points_natural.parquet"), "Natural landmarks", "🏔️", ["kind", "elevation_m", "sitelinks"], "sitelinks", 600, "Nature"),
        ("quakes", g("hazards/points_earthquakes.parquet"), "Earthquakes M5+", "💥", ["mag", "time", "depth_km", "place"], "mag", 3000, "Disasters"),
        ("floods", g("hazards/points_floods.parquet"), "Major floods", "🌧️", ["began", "dead", "displaced", "severity"], "dead", 1200, "Disasters"),
        ("tsunami", g("hazards/points_tsunami.parquet"), "Tsunami run-ups", "🌊", ["year", "runup_m", "deaths"], None, 600, "Disasters"),
    ]
    for key, df, name, icon, props, sort, lim, grp in defs:
        if df is None:
            continue
        df = df[df.hex_id.notna()] if "hex_id" in df.columns else df
        if "in_scope" in df.columns and key not in ("quakes",):
            df = df[df.in_scope.fillna(True).astype(bool)]
        if "name" not in df.columns:
            df = df.assign(name=df.get("place", ""))
        df = clean_feature_df(key, df)
        lay = layer(df, name, icon, props, limit=lim, sort=sort if sort in df.columns else None, group=grp, desc=LAYER_DESC.get(key, ""))
        if lay:
            lay["default"] = False
            lay["sources"] = LAYER_SRC.get(key, [])
            L[key] = lay
    return {"layers": L}


def _proj_lines(gdf, tol_km=1.0, props=(), min_len_km=0):
    out = []
    if gdf is None or not len(gdf):
        return out
    g = gdf.to_crs(H.CRS_PROJ4)
    for _, r in g.iterrows():
        geom = r.geometry
        if geom is None or geom.is_empty:
            continue
        geom = geom.simplify(tol_km * 1000)
        parts = list(geom.geoms) if hasattr(geom, "geoms") else [geom]
        for p in parts:
            if p.length / 1000 < min_len_km:
                continue
            coords = [[round(x / 1000, 1), round(y / 1000, 1)] for x, y in p.coords]
            if len(coords) < 2:
                continue
            pr = {}
            for k in props:
                if k in r and pd.notna(r[k]):
                    v = r[k]
                    pr[k] = v.item() if hasattr(v, "item") else v
            out.append({"name": r.get("name") if isinstance(r.get("name"), str) else "", "props": pr, "coords": coords})
    return out


def build_lines(ctx):
    import geopandas as gpd
    L = {}
    L["rivers"] = _proj_lines(ctx.get("terrain/lines_rivers.geojson"), 1.0, ("dis_max_cms", "ord_stra_max"))
    for rv in L["rivers"]:
        dis = rv["props"].get("dis_max_cms", 100) or 100
        rv["props"]["order"] = int(np.clip(round(np.log2(max(dis, 50) / 50)) + 1, 1, 8))
    rail = ctx.get("infra/lines_rail.geojson")
    if rail is not None:
        rail = rail[rail.status.fillna("active") == "active"]
        L["rail"] = _proj_lines(rail, 1.5, ("gauge_class",), min_len_km=3)
    roads = ctx.get("infra/lines_roads.geojson")
    if roads is not None:
        roads = roads[roads.road_class.isin(["motorway", "trunk"])]
        L["roads"] = _proj_lines(roads, 1.5, ("road_class", "ref"), min_len_km=3)
    cyc = ctx.get("hazards/lines_cyclones.geojson")
    if cyc is not None:
        L["cyclones"] = _proj_lines(cyc, 2.0, tuple(c for c in cyc.columns if c != "geometry"))
    # disputed boundary lines (Line of Control, LAC, etc.)
    p = H.RAW / "naturalearth" / "ne_10m_admin_0_boundary_lines_disputed_areas"
    if p.exists():
        b = gpd.read_file(p).cx[58:100, -3:39]
        b = b.rename(columns={"NAME": "name"}) if "NAME" in b.columns else b
        keep = [c for c in ["name", "FEATURECLA", "NOTE"] if c in b.columns]
        L["border_disputed"] = _proj_lines(b, 0.5, tuple(keep))
    return L


# ====================================================================== LENSES
def cat_colors(n, base=()):
    """n distinct colours: the given palette first, then golden-angle hues (alternating lightness)."""
    import colorsys
    out = list(base)[:n]
    k = 0
    while len(out) < n:
        h = (k * 0.618033988749895 + 0.11) % 1.0
        l = 0.42 if k % 2 else 0.62
        r_, g_, b_ = colorsys.hls_to_rgb(h, l, 0.55)
        out.append("#%02x%02x%02x" % (int(r_ * 255), int(g_ * 255), int(b_ * 255)))
        k += 1
    return out


def build_lenses(ctx, hexes, districts):
    rel_cats = {k: {"label": v["label"], "color": v["color"]} for k, v in RELIGIONS.items()}
    crops = sorted(set(x for x in hexes.crop.dropna().unique()))
    pal = ["#2b83ba", "#abdda4", "#fdae61", "#d7191c", "#1a9641", "#a6611a", "#7b3294", "#c2a5cf", "#f4a582", "#92c5de",
           "#e66101", "#5e3c99", "#b2abd2", "#018571", "#80cdc1", "#dfc27d", "#bababa", "#4dac26", "#d01c8b", "#f1b6da"]
    crop_cats = {c: {"label": c.replace("_", " ").title(), "color": pal[i % len(pal)]} for i, c in enumerate(crops)}
    res = sorted(set(x for x in hexes.resource.dropna().unique()))
    res_col = {"Coal": "#333333", "Iron": "#8B4513", "Aluminum": "#B0B7C3", "Oil": "#111111", "Marble": "#E8E4DA", "Salt": "#F5F5F5",
               "Tea": "#3C8D2F", "Coffee": "#6F4E37", "Spices": "#D2691E", "Cotton": "#FAFAFA", "Sugar": "#E8D5B7", "Jute": "#C9B37E",
               "Dates": "#8B5A2B", "Rubber": "#556B2F", "Coconut": "#A0522D", "Rice": "#F0E68C", "Wheat": "#DAA520", "Cattle": "#A0785A",
               "Goats & sheep": "#DDDDDD", "Fish": "#3A86C8", "Bananas": "#FFE135", "Mangoes": "#FFB347"}
    res_cats = {r: {"label": r, "color": res_col.get(r, "#999")} for r in res}
    lang_cats = {}
    if districts is not None and "lang_main" in districts.columns:
        vc = districts.lang_main.value_counts()
        colors = cat_colors(len(vc), pal)
        for i, (k, _) in enumerate(vc.items()):  # every language gets a colour (QA I15: Khasi, Garo, Bodo… were blank)
            lang_cats[k] = {"label": k, "color": colors[i]}
    lenses = [
        # Map
        dict(key="political", name="Political", group="Map", icon="🏳️", column="admin", scale="cat",
             categories={k: {"label": v["name"], "color": v["color"]} for k, v in COUNTRIES.items()},
             desc="De facto administration (Natural Earth 1:10m). Disputed areas are hatched; switch Worldview to see each country's official claims.", rule="", sources=["naturalearth"]),
        dict(key="terrain", name="Terrain", group="Map", icon="⛰️", column="terrain", scale="cat",
             categories={k: {"label": v["name"], "color": v["color"]} for k, v in TERRAIN.items()},
             desc="Civ terrain classes.", rule=RULES["terrain"], sources=["esa_worldcover_2021", "worldclim_2_1", "copernicus_dem_glo90"]),
        dict(key="resources", name="Resources", group="Map", icon="💎", column="resource", scale="cat", categories=res_cats,
             desc="Dominant natural resource of each hex.", rule=RULES["resource"], sources=["mapspam2010", "glw4", "usgs_minfac", "glw4", "cropgrids"]),
        # Yields
        *[dict(key=f"y_{y['key']}", name=f"{y['name']} yield", group="Yields", icon=y["icon"], column=y["key"], scale="seq",
               palette=pal_y, domain=[0, dom], desc=f"{y['name']} yield per hex.", rule=RULES[y["key"]], sources=[])
          for y, pal_y, dom in zip(YIELDS, ["Greens", "Oranges", "YlOrBr", "Blues", "Purples", "Greys"], [7, 8, 10, 10, 8, 8])],
        dict(key="appeal", name="Appeal", group="Yields", icon="🌺", column="appeal", scale="div", palette="RdYlGn", domain=[-2, 0, 4],
             desc="Civ appeal (natural beauty).", rule=RULES["appeal"], sources=[]),
        # Land
        dict(key="elevation", name="Elevation", group="Land", icon="🏔️", column="elev", scale="seq", palette="Terrain", domain=[0, 5500], unit="m",
             desc="Mean elevation (Copernicus DEM GLO-90).", rule="", sources=["copernicus_dem_glo90"]),
        dict(key="rainfall", name="Rainfall", group="Land", icon="🌧️", column="precip", scale="log", palette="YlGnBu", domain=[100, 5000], unit="mm/yr",
             desc="Mean annual precipitation 1970–2000 (WorldClim 2.1).", rule="", sources=["worldclim_2_1"]),
        dict(key="monsoon", name="Monsoon share", group="Land", icon="☔", column="monsoon", scale="seq", palette="PuBu", domain=[0.2, 0.95], unit="share",
             desc="Share of annual rain falling June–September.", rule="", sources=["worldclim_2_1"]),
        dict(key="heat", name="Summer heat", group="Land", icon="🌡️", column="tmax", scale="seq", palette="YlOrRd", domain=[10, 45], unit="°C",
             desc="Mean daily max temperature of the warmest month (WorldClim 2.1).", rule="", sources=["worldclim_2_1"]),
        dict(key="forest", name="Tree cover", group="Land", icon="🌲", column="forest", scale="seq", palette="Greens", domain=[0, 0.9], unit="share",
             desc="Share of hex covered by trees (ESA WorldCover 2021).", rule="", sources=["esa_worldcover_2021"]),
        dict(key="protected", name="Protected areas", group="Land", icon="🐅", column="protected", scale="seq", palette="Greens", domain=[0, 1], unit="share",
             desc="Share of hex inside protected areas (WDPA; OSM for India).", rule="", sources=["wdpa_2026_11"]),
        # People
        dict(key="density", name="Population density", group="People", icon="👥", column="density", scale="log", palette="Magma", domain=[5, 20000], unit="per km²",
             desc="People per km², WorldPop 2025.", rule="", sources=["worldpop_r2025a"]),
        dict(key="religion", name="Religion", group="People", icon="🕌", table="district", column="religion_major", scale="cat", categories=rel_cats,
             intensity="religion_major_share", desc="Largest religion of each census district (shade = its share). India 2011, Pakistan 2023, Bangladesh 2022, Nepal 2021, Sri Lanka 2012, Maldives by constitution.", rule="", sources=[]),
        dict(key="literacy", name="Literacy", group="People", icon="📖", table="district", column="literacy_rate", scale="seq", palette="Viridis", domain=[30, 100], unit="%",
             desc="Literacy rate of each census district (national definitions; mostly age 7+ or 10+).", rule="", sources=[]),
        dict(key="women_lit_gap", name="Gender literacy gap", group="People", icon="⚖️", table="district", column="literacy_gap", scale="seq", palette="OrRd", domain=[0, 35], unit="pp",
             desc="Male minus female literacy rate, percentage points.", rule="", sources=[]),
        dict(key="sex_ratio", name="Sex ratio", group="People", icon="♀️", table="district", column="sex_ratio", scale="div", palette="PuOr", domain=[850, 1000, 1100], unit="F per 1000 M",
             desc="Females per 1,000 males (census).", rule="", sources=[]),
        dict(key="urban", name="Urbanization", group="People", icon="🏙️", table="district", column="urban_share", scale="seq", palette="Purples", domain=[0, 1], unit="share",
             desc="Urban share of district population (census).", rule="", sources=[]),
        dict(key="hdi", name="Human development", group="People", icon="🧭", column="shdi", scale="seq", palette="RdYlGn", domain=[0.45, 0.8],
             desc="Subnational Human Development Index 2022 (Global Data Lab).", rule="", sources=["gdl_shdi"]),
        dict(key="lifeexp", name="Life expectancy", group="People", icon="❤️", column="life_exp", scale="seq", palette="RdYlGn", domain=[62, 80], unit="years",
             desc="Life expectancy at birth by region, 2022 (Global Data Lab).", rule="", sources=["gdl_shdi"]),
        # Economy
        dict(key="gdp", name="GDP", group="Economy", icon="💰", column="gdp", scale="log", palette="YlOrBr", domain=[5e7, 5e10], unit="int$ PPP",
             desc="Gross domestic product per hex, PPP 2025.", rule=RULES["gold"], sources=["kummu_gdppc_v4", "wb_wdi", "worldpop_r2025a"]),
        dict(key="gdp_pc", name="GDP per person", group="Economy", icon="💵", column="gdp_pc", scale="log", palette="YlGn", domain=[2500, 40000], unit="int$ PPP",
             desc="GDP per capita, PPP 2025.", rule="", sources=["kummu_gdppc_v4"]),
        dict(key="lights", name="Night lights", group="Economy", icon="🌃", column="ntl", scale="log", palette="Inferno", domain=[10, 1e6],
             desc="Sum of night-time light radiance (VIIRS 2024).", rule="", sources=[]),
        dict(key="crops", name="Main crop", group="Economy", icon="🌾", column="crop", scale="cat", categories=crop_cats,
             desc="Crop with the largest production value (MapSPAM 2010).", rule="", sources=["mapspam2010"]),
        dict(key="power", name="Power capacity", group="Economy", icon="⚡", column="power_mw", scale="log", palette="Oranges", domain=[10, 5000], unit="MW",
             desc="Installed power-plant capacity per hex.", rule="", sources=["wri_gppd"]),
        dict(key="electricity", name="Electricity access", group="Economy", icon="💡", table="district", column="hh_electricity", scale="seq", palette="YlGnBu", domain=[0.2, 1], unit="share",
             desc="Share of households with electricity (census year of each country; India 2011 — far higher today).", rule="", sources=[]),
        dict(key="rail", name="Railways", group="Economy", icon="🚂", column="rail_km", scale="seq", palette="Greys", domain=[0, 80], unit="km",
             desc="Km of railway track per hex (OSM via Overture).", rule="", sources=["overture_2026_11"]),
        # Knowledge & culture
        dict(key="research", name="Research output", group="Knowledge", icon="🔬", column="works", scale="log", palette="Blues", domain=[100, 2e5], unit="works",
             desc="Scholarly works by institutions located in the hex (OpenAlex).", rule=RULES["sci"], sources=["openalex"]),
        dict(key="great_people", name="Great People", group="Knowledge", icon="⭐", column="great_people", scale="log", palette="Purples", domain=[1, 300],
             desc="Notable people born in the hex (Wikidata).", rule=RULES["great_people"], sources=["wikidata"]),
        # Hazards
        dict(key="hazard", name="Disaster risk", group="Disasters", icon="⚠️", column="hazard", scale="seq", palette="Reds", domain=[0, 100],
             desc="Composite of earthquakes, cyclones, floods and tsunamis.", rule=RULES["hazard"], sources=[]),
        dict(key="quakes", name="Earthquakes", group="Disasters", icon="💥", column="quakes", scale="log", palette="OrRd", domain=[1, 60],
             desc="M5+ earthquakes within 50 km since 1900 (USGS).", rule="", sources=[]),
        dict(key="cyclones", name="Cyclones", group="Disasters", icon="🌀", column="cyclones", scale="seq", palette="PuBu", domain=[0, 40],
             desc="Cyclone tracks passing within 100 km since 1970 (IBTrACS).", rule="", sources=[]),
    ]
    if lang_cats:
        lenses.insert(16, dict(key="language", name="Language", group="People", icon="🗣️", table="district", column="lang_main", scale="cat", categories=lang_cats,
                               desc="Main language / mother tongue of each district (where census reports it).", rule="", sources=[]))
    CENSUS = ["census2011_pca", "census2011_c01", "census2011_hlpca", "pbs_census2023", "bbs_phc2022_hdx", "nso_nepal_census2021_wiki",
              "dcs_cph2024_tables", "nsb_phcb2017_wiki", "mbs_census2022", "maldives_constitution"]
    LENS_SRC = {"y_food": ["mapspam2010", "glw4"], "y_prod": ["wri_gppd", "usgs_minfac", "osm", "overture_2026_11", "esa_worldcover_2021"],
                "y_gold": ["kummu_gdppc_v4", "worldpop_r2025a", "wb_wdi"], "y_sci": ["openalex"], "y_cul": ["unesco_whc", "wikidata", "overture_2026_11"],
                "y_faith": ["osm", "wikidata", "wikipedia"], "appeal": ["esa_worldcover_2021", "wdpa_2026_11", "copernicus_dem_glo90"],
                "religion": CENSUS, "literacy": CENSUS, "women_lit_gap": CENSUS, "sex_ratio": CENSUS, "urban": CENSUS,
                "electricity": ["census2011_hlpca", "pbs_census2023", "bbs_phc2022_hdx", "dcs_cph2024_tables", "mbs_census2022"],
                "language": ["census2011_c16", "nso_nepal_census2021_wiki", "pbs_census2023"], "lights": ["ntl_viirslike_v2"],
                "hazard": ["usgs_comcat", "ibtracs", "dfo", "ncei_hazards"], "quakes": ["usgs_comcat"], "cyclones": ["ibtracs"],
                "monsoon": ["worldclim_2_1"], "power": ["wri_gppd", "osm"]}
    for L in lenses:
        if not L.get("sources"):
            L["sources"] = LENS_SRC.get(L["key"], [])
        if L["key"] in LENS_SRC:
            L["sources"] = list(dict.fromkeys(L["sources"] + LENS_SRC[L["key"]]))
    # drop lenses whose column is empty
    keep = []
    for L in lenses:
        tbl = districts if L.get("table") == "district" else hexes
        if tbl is not None and L["column"] in tbl.columns and tbl[L["column"]].notna().any():
            keep.append(L)
    coldict = build_coldict(ctx, hexes, districts)
    return keep, coldict


HEX_COLS = {
    "elev": ("Elevation", "m", 0), "elev_max": ("Highest point", "m", 0), "precip": ("Rainfall", "mm/yr", 0),
    "monsoon": ("Monsoon share of rain", "share", 3), "tmax": ("Warmest-month max temp", "°C", 1), "tmin": ("Coldest-month min temp", "°C", 1),
    "tmean": ("Mean temperature", "°C", 1), "forest": ("Tree cover", "share", 3), "built": ("Built-up land", "share", 3),
    "pop": ("Population 2025", "people", 0), "density": ("Population density", "per km²", 1), "gdp": ("GDP (PPP) 2025", "int$", 0),
    "gdp_pc": ("GDP per person (PPP)", "int$", 0), "ntl": ("Night lights (sum)", "nW", 0), "rwi": ("Relative Wealth Index", "z", 3),
    "crop_value": ("Crop production value", "int$ 2004-06", 0), "shdi": ("Subnational HDI", "index", 3), "life_exp": ("Life expectancy", "years", 1),
    "school_years": ("Mean years of schooling", "years", 1), "livestock": ("Livestock", "TLU", 0), "crop": ("Main crop", "", None),
    "power_mw": ("Power capacity", "MW", 0), "rail_km": ("Railway track", "km", 1), "road_km": ("Major roads", "km", 1),
    "protected": ("Protected share", "share", 3), "worship": ("Places of worship (OSM)", "count", 0), "industrial_km2": ("Industrial land", "km²", 2),
    "hazard": ("Disaster risk score", "0-100", 0), "quakes": ("M5+ quakes within 50 km", "count", 0), "cyclones": ("Cyclone tracks within 100 km", "count", 0),
    "floods": ("Flood events", "count", 0), "works": ("Scholarly works", "count", 0), "n_whs": ("World Heritage Sites", "count", 0),
    "gp_arts": ("Notable artists born", "count", 0), "great_people": ("Great People born", "count", 0), "holy_fame": ("Fame of top religious site", "Wikipedia editions", 0),
    "resource": ("Resource", "", None), "river_name": ("River", "", None),
    "food": ("Food", "yield", 0), "prod": ("Production", "yield", 0), "gold": ("Gold", "yield", 0), "sci": ("Science", "yield", 0),
    "cul": ("Culture", "yield", 0), "faith": ("Faith", "yield", 0), "appeal": ("Appeal", "", 0),
}


HEX_SRC = {"elev": ["copernicus_dem_glo90"], "elev_max": ["copernicus_dem_glo90"], "precip": ["worldclim_2_1"], "monsoon": ["worldclim_2_1"],
           "tmax": ["worldclim_2_1"], "tmin": ["worldclim_2_1"], "tmean": ["worldclim_2_1"], "forest": ["esa_worldcover_2021"], "built": ["esa_worldcover_2021"],
           "pop": ["worldpop_r2025a"], "pop_admin": ["worldpop_r2025a"], "density": ["worldpop_r2025a"], "gdp": ["kummu_gdppc_v4", "worldpop_r2025a", "wb_wdi"],
           "gdp_admin": ["kummu_gdppc_v4", "worldpop_r2025a", "wb_wdi"], "gdp_pc": ["kummu_gdppc_v4", "wb_wdi"], "ntl": ["ntl_viirslike_v2"], "rwi": ["meta_rwi"],
           "crop_value": ["mapspam2010"], "crop": ["mapspam2010"], "shdi": ["gdl_shdi"], "life_exp": ["gdl_shdi"], "school_years": ["gdl_shdi"],
           "livestock": ["glw4"], "power_mw": ["wri_gppd", "osm"], "rail_km": ["osm", "overture_2026_11"], "road_km": ["osm", "overture_2026_11"],
           "protected": ["wdpa_2026_11", "osm"], "worship": ["osm"], "industrial_km2": ["osm"], "hazard": ["usgs_comcat", "ibtracs", "dfo", "ncei_hazards"],
           "quakes": ["usgs_comcat"], "cyclones": ["ibtracs"], "floods": ["dfo"], "works": ["openalex"], "n_whs": ["unesco_whc", "wikidata"],
           "gp_arts": ["wikidata"], "great_people": ["wikidata"], "holy_fame": ["wikidata", "wikipedia"], "river_name": ["hydrorivers_v10", "naturalearth_10m"],
           "resource": ["mapspam2010", "cropgrids", "glw4", "usgs_minfac", "osm"], "food": ["mapspam2010", "glw4"],
           "prod": ["wri_gppd", "usgs_minfac", "osm"], "gold": ["kummu_gdppc_v4", "worldpop_r2025a"], "sci": ["openalex"],
           "cul": ["unesco_whc", "wikidata", "overture_2026_11"], "faith": ["osm", "wikidata"], "appeal": ["esa_worldcover_2021", "wdpa_2026_11"]}
DIST_SRC = {"census_year": None}


def build_coldict(ctx, hexes, districts):
    dom = {}
    for p in sorted(ctx.interim.glob("**/columns.json")):
        try:
            j = json.loads(p.read_text())
        except Exception:
            continue
        for f, cols in j.items():
            if not isinstance(cols, dict):
                continue
            for c, v in cols.items():
                if not isinstance(v, dict):
                    continue
                cur = dom.setdefault(c, dict(v))
                srcs = v.get("sources") or []
                cur["sources"] = list(dict.fromkeys((cur.get("sources") or []) + (srcs if isinstance(srcs, list) else [srcs])))
    out = {"x": {"label": "x", "unit": "km", "nd": 2, "table": "hex"}, "y": {"label": "y", "unit": "km", "nd": 2, "table": "hex"}}
    CENSUS = ["census2011_pca", "pbs_census2023", "bbs_phc2022_hdx", "nso_nepal_census2021_wiki", "dcs_cph2024_tables", "nsb_phcb2017_wiki", "mbs_census2022"]
    if districts is not None:
        for c in districts.columns:
            d = dom.get(c, {})
            lab = d.get("label") or c.replace("x_", "").replace("_", " ").capitalize()
            nd = 4 if districts[c].dtype.kind == "f" else None
            srcs = d.get("sources", [])
            if c in ("pop_total", "pop_male", "pop_female", "pop_urban", "literacy_rate", "literacy_male", "literacy_female", "sex_ratio",
                     "households", "census_year", "workers_total", "work_participation") or c.startswith(("rel_", "hh_")):
                srcs = list(dict.fromkeys(srcs + CENSUS))
                lab = lab.replace(", Census 2011 PCA", "").replace(" (Census 2011)", "")
            out[c] = {"label": lab, "unit": d.get("unit", ""), "desc": d.get("desc", d.get("description", "")),
                      "sources": srcs, "nd": nd, "table": "district"}
    for c, (lab, unit, nd) in HEX_COLS.items():
        if c in hexes.columns:
            tbl = "both" if (districts is not None and c in districts.columns) else "hex"
            out[c] = {"label": lab, "unit": unit, "nd": nd, "table": tbl, "desc": RULES.get(c, ""), "sources": HEX_SRC.get(c, [])}
    if "pop_admin" in hexes.columns:
        out["pop_admin"] = {"label": "Population 2025 (administering country only)", "unit": "people", "nd": 0, "table": "hex", "sources": HEX_SRC["pop_admin"]}
    CEN = CENSUS
    B18 = ["census2011_b18", "census2011_pca", "bbs_phc2022_hdx"]
    derived = {
        "admin1_census": ("State/province at the census", "", "text", "Admin-1 name in the census vintage (e.g. Andhra Pradesh for Hyderabad in 2011)", CEN),
        "religion_major": ("Largest religion", "", "text", "Religion with the largest share of the district population (latest census)", CEN),
        "religion_major_share": ("Share of largest religion", "share 0-1", "share", "Population share of the largest religion", CEN),
        "urban_share": ("Urban share", "share 0-1", "share", "Urban population / total population (census)", CEN),
        "literacy_gap": ("Gender literacy gap", "pp", "float1", "Male minus female literacy rate, percentage points", CEN),
        "density": ("Population density", "per km²", "int", "Census population / district area", CEN),
        "n_hex": ("Hexes", "count", "int", "Map hexes assigned to the district", []),
        "gdp_pc": ("GDP per person (PPP)", "int$", "usd", "District GDP (sum of its hexes) / 2025 population", HEX_SRC["gdp"]),
        "crop_value_pc": ("Crop value per person", "int$ 2004-06", "usd", "MapSPAM crop production value / 2025 population", ["mapspam2010", "worldpop_r2025a"]),
        "works_per_m": ("Scholarly works per million people", "per M", "int", "OpenAlex works of institutions in the district per million residents", ["openalex", "worldpop_r2025a"]),
        "great_people_per_m": ("Great People per million people", "per M", "float1", "Notable people born in the district per million residents", ["wikidata", "worldpop_r2025a"]),
        "pop_2025": ("Population 2025 (WorldPop)", "people", "compact", "Sum of the district's hexes (administering country's pixels only)", ["worldpop_r2025a"]),
        "lang_family": ("Language family", "", "text", "Family of the district's main language", ["glottolog", "census2011_c16"]),
        "script": ("Writing script", "", "text", "Script of the district's main language", ["wikipedia"]),
        "city_founded": ("Founding year of the working city", "year", "year", "Founding year or earliest record of the city that works the hex (negative = BCE)", ["wikipedia", "wikidata"]),
        "sex_ratio": ("Sex ratio", "females per 1000 males", "int", "Females per 1,000 males (census)", CEN),
    }
    for c, (lab, unit, fmt, desc, srcs) in derived.items():
        if c in out:
            out[c].update({"label": lab, "unit": unit, "format": fmt, "desc": desc, "sources": list(srcs) or out[c].get("sources", [])})
    for c in list(out):
        if c.startswith("share_") and out[c].get("table") == "district":
            what = c[6:].replace("mfg_", "manufacturing: ").replace("_", " ")
            out[c].update({"label": f"Workers in {what}", "unit": "share of workers 0-1", "format": "share",
                           "desc": "Share of all workers (India: Census 2011 B-18 industrial categories + PCA farm workers; Bangladesh: PHC 2022 sector shares)",
                           "sources": B18})
    for c, v in out.items():
        if c.endswith("_year") or c == "rel_year" or c == "census_year":
            v["format"] = "year"
        if districts is not None and c in districts.columns and districts[c].dtype == bool:
            v["format"] = "text"
        v.setdefault("format", guess_format(c, v.get("unit", ""), v.get("nd")))
        v.setdefault("group", guess_group(c))
    for c in ("crop_value", "gdp", "gdp_pc", "gdp_admin"):
        if c in out:
            out[c]["format"] = "usd"
    if "shdi" in out:
        out["shdi"]["format"] = "float2"
    return out


def guess_format(c, unit, nd):
    u = (unit or "").lower()
    if c in ("crop", "resource", "river_name", "religion_major", "lang_main", "name", "admin1", "country", "district_id") or nd is None and unit == "":
        return "text"
    if "share" in u or c.startswith(("rel_", "w_", "hh_", "share_")) or c in ("urban_share", "monsoon", "forest", "protected", "religion_major_share"):
        return "share"
    if u in ("%",) or c.startswith("literacy") or "pct" in c or "rate" in c:
        return "pct"
    if "$" in u or "usd" in u or c.startswith("gdp"):
        return "usd"
    if c.endswith("year"):
        return "year"
    if nd == 0 or c.startswith(("pop", "n_", "emp_", "workers")) or u in ("count", "people", "persons"):
        return "int" if not c.startswith("pop") else "compact"
    return "float1"


def guess_group(c):
    for pre, g in [("rel_", "Religion"), ("religion", "Religion"), ("w_", "Workforce"), ("emp_", "Workforce"), ("share_", "Workforce"), ("workers", "Workforce"),
                   ("work_", "Workforce"), ("hh_", "Households"), ("x_hh_", "Households"), ("x_nfhs", "Health (NFHS-5)"), ("literacy", "Education"),
                   ("lang", "Language"), ("x_lang", "Language"), ("x_mother", "Language"), ("pop", "Population"), ("sex_ratio", "Population"),
                   ("urban", "Population"), ("density", "Population"), ("x_", "Other indicators")]:
        if c.startswith(pre):
            return g
    if c in ("food", "prod", "gold", "sci", "cul", "faith", "appeal", "resource"):
        return "Civ yields"
    if c in ("elev", "elev_max", "precip", "monsoon", "tmax", "tmin", "tmean", "forest", "built", "protected", "river_name"):
        return "Land & climate"
    if c in ("gdp", "gdp_pc", "ntl", "rwi", "crop_value", "crop", "livestock", "power_mw", "rail_km", "road_km", "industrial_km2", "crop_value_pc"):
        return "Economy"
    if c in ("hazard", "quakes", "cyclones", "floods"):
        return "Disasters"
    if c in ("works", "n_whs", "gp_arts", "great_people", "holy_fame", "worship", "works_per_m", "great_people_per_m"):
        return "Knowledge & culture"
    if c in ("shdi", "life_exp", "school_years"):
        return "Human development"
    return "General"


# ====================================================================== ADVISORS
def build_advisors(ctx, hexes, districts, cities, wonders):
    from advisors import make_advisors
    return make_advisors(ctx, hexes, districts, cities, wonders)


def collect_sources(ctx):
    out = [{"id": "naturalearth", "name": "Natural Earth 1:10m Cultural & Physical Vectors v5.1 (incl. disputed areas and country point-of-view layers)",
            "publisher": "Natural Earth", "url": "https://www.naturalearthdata.com/", "license": "Public domain",
            "year": 2023, "used_for": "Coastlines, de facto borders, disputed areas, worldviews, lakes", "domain": "base"},
           {"id": "incompetech", "name": "Music and sound effects by Kevin MacLeod: 'Dhaka', 'Hidden Wonders', 'Jalandhar', 'Our Story Begins', "
                                         "'Vadodora', 'Naraina' and 'Discovery Hit'; sound effects cut from 'Ambush', 'Naraina', 'Western Streets' and "
                                         "'Redletter'; the trailer's samples also from 'Mountain Emperor', 'Gustav Sting', 'Sneak 'n Get Caught', "
                                         "'Danse Macabre - Big Hit 1/2' and 'Hidden Wonders' (see DATA_LICENSE.md)",
            "publisher": "Kevin MacLeod (incompetech.com)", "url": "https://incompetech.com/", "license": "CC BY 4.0",
            "used_for": "Site music, intro films, sound effects and trailer", "domain": "media"},
           {"id": "nasa_bluemarble", "name": "Blue Marble imagery: NASA Earth Observatory",
            "publisher": "NASA Earth Observatory (Visible Earth)", "url": "https://visibleearth.nasa.gov/collection/1484/blue-marble",
            "license": "Public domain", "used_for": "Terrain colours of the continental-drift intro and the trailer", "domain": "media"}]
    seen = {"naturalearth", "incompetech", "nasa_bluemarble"}
    for f in sorted((H.ROOT / "pipeline" / "sources").glob("*.json")):
        try:
            for s in json.loads(f.read_text()):
                s = dict(s)
                s.setdefault("domain", f.stem)
                if s.get("id") in seen and s.get("domain") == f.stem:
                    continue
                seen.add(s.get("id"))
                out.append(s)
        except Exception as e:  # noqa
            print("bad sources file", f, e)
    return out


def build_meta(ctx, hexes, cities=None, districts=None):
    disputes = ctx.get("grid/disputes.json") or []
    nat = {}
    sc = hexes[hexes.scope == 1]
    for iso in SCOPE:
        s = sc[sc.admin == iso]
        pc = "pop_admin" if "pop_admin" in s.columns else "pop"
        gc = "gdp_admin" if "gdp_admin" in s.columns else "gdp"
        nat[iso] = {"hexes": int(len(s)), "pop": float(np.nansum(s[pc])), "gdp": float(np.nansum(s[gc])),
                    **{y["key"]: int(s[y["key"]].sum()) for y in YIELDS},
                    "cities": int(sum(1 for c in (cities or []) if c["country"] == iso))}
    return {
        "title": "Subcontinent Civ",
        "hex": {"d_km": H.HEX_D / 1000, "orientation": "pointy", "area_km2": round(H.HEX_AREA_KM2, 1), "proj": H.CRS_PROJ4},
        "bounds": {"minx": float(hexes.x.min()), "maxx": float(hexes.x.max()), "miny": float(hexes.y.min()), "maxy": float(hexes.y.max())},
        "countries": COUNTRIES, "scope": SCOPE, "national": nat, "disputes": disputes,
        "totals": {**{k: {"pop": v["pop"], "gdp_usd": v["gdp"], **{y["key"]: v[y["key"]] for y in YIELDS}} for k, v in nat.items()},
                   "ALL": {"pop": sum(v["pop"] for v in nat.values()), "gdp_usd": sum(v["gdp"] for v in nat.values()),
                           **{y["key"]: sum(v[y["key"]] for v in nat.values()) for y in YIELDS}}},
        "terrain": TERRAIN, "features": FEATURES, "yields": YIELDS, "religions": RELIGIONS, "rules": RULES,
        "relief": ["Flat", "Hills", "Mountains"], "water": ["Land", "Coast", "Ocean", "Lake"],
        "worldviews": [
            {"key": "defacto", "name": "De facto (lines of control)", "column": "admin"},
            {"key": "ind", "name": "As claimed by India", "column": "pov_ind"},
            {"key": "pak", "name": "As claimed by Pakistan", "column": "pov_pak"},
            {"key": "chn", "name": "As claimed by China", "column": "pov_chn"},
            {"key": "npl", "name": "As claimed by Nepal", "column": "pov_npl"},
        ],
    }


# ====================================================================== post-processing
def apply_wonder_faith(hexes, wonders):
    holy = {w["hex"] for w in wonders if "Holy" in (w.get("category") or "")}
    m = hexes.id.isin(holy) & (hexes.scope == 1)
    hexes.loc[m, "faith"] += 2


WONDER_ICONS = {"World Heritage": "🏛️", "Natural": "🏔️", "Holy": "🛕", "Library": "📚", "University": "🎓", "Stadium": "🏟️",
                "Engineering": "🌉", "Dam": "🌊", "Space": "🚀", "Power": "⚡"}


def _empty(v):
    if v is None or v is pd.NA:
        return True
    if isinstance(v, float) and not math.isfinite(v):
        return True
    if isinstance(v, str) and (not v.strip() or v.strip().lower() in ("nan", "none", "null", "undefined", "?", "unknown")):
        return True
    if isinstance(v, (list, dict, tuple)) and len(v) == 0:
        return True
    return False


def prune(d, keep=()):
    """Drop keys whose value is missing/empty so the app never shows an empty row (lead: 'when there's no data, do not
    mention that part')."""
    return {k: v for k, v in d.items() if k in keep or not _empty(v)}


def short_desc(s):
    """Wikidata description, without the trailing '(1869–1948)' life span (the app shows years separately). The years after
    an office ("Prime Minister of India (1984-1989)") are its term and stay: sanitize_great_people marks life spans there."""
    if not isinstance(s, str) or not s.strip():
        return None
    s = s.strip()
    if not _GP_ONLY_OFFICE.search(s):
        s = re.sub(r"\s*\((?:c\.\s*)?-?\d{1,4}\s*[–-]\s*(?:\d{1,4})?\)\s*$", "", s)
    s = re.sub(r"\s*\(born \d{4}\)\s*$", "", s)
    return (s[0].upper() + s[1:]) if s else None


CURATED_PEOPLE = json.loads((H.ROOT / "pipeline" / "curated_people.json").read_text()) if (H.ROOT / "pipeline" / "curated_people.json").exists() else []


def _epithet_postpass(cities):
    """Cross-city epithet rules (final review P0): the city with the most financial headquarters (and a finance
    location quotient >= 1.6) is the 'Financial Capital'; only the strongest IT city keeps 'Silicon City', the others
    fall back to their next specialisation or their cultural epithet."""
    fin = [c for c in cities if c.get("_fin") and c["_fin"][0] >= 1.6]
    if fin:
        f = max(fin, key=lambda c: c["_fin"][2])
        lqv, share, n = f["_fin"]
        f["epithet"] = {"name": "Financial Capital", "why": f"Headquarters of {n} financial firms, the most of any city on the map (Wikidata); "
                                                            f"banking & finance employ {share*100:.1f}% of non-farm workers, {lqv:.1f}× the national share "
                                                            f"(Census of India 2011, table B-18)"}
    sil = sorted([c for c in cities if isinstance(c.get("epithet"), dict) and c["epithet"].get("name") == "Silicon City"], key=lambda c: -c.get("_it_lq", 0))
    for c in sil[1:]:
        alt = next((a for a in c.get("_ep_alts", []) if a["name"] != "Silicon City"), None)
        if alt:
            c["epithet"] = alt
    # hand corrections where no rule can know a city's identity (pipeline/corrections/cities.json "epithets";
    # "epithet": null removes a misleading one)
    for f in city_corrections("epithets"):
        hit = [c for c in cities if c["name"] == f["name"] and c["country"] == f["country"]]
        if not hit:
            print(f"  epithet correction: no city {f['name']} ({f['country']})")
        for c in hit:
            c["epithet"] = {"name": f["epithet"], "why": f["why"]} if f.get("epithet") else None
    for c in cities:
        for k in ("_ep_alts", "_it_lq", "_fin"):
            c.pop(k, None)


def finalize_cities(cities, wonders):
    _epithet_postpass(cities)
    wid = {w["id"]: w for w in wonders}
    for w in wonders:
        w["icon"] = next((v for k, v in WONDER_ICONS.items() if k.lower() in (w.get("category") or "").lower()), "✨")
    for c in cities:
        c["wonders"] = [{"id": i, "name": wid[i]["name"], "category": wid[i]["category"]} for i in c.get("wonders", []) if i in wid]
        gp = c.get("great_people") or {}
        c["great_people_counts"] = gp.get("counts", {})
        c["great_people"] = [prune({"name": p["name"], "category": p["class"], "born": p["born"], "desc": p.get("desc")}) for p in gp.get("top", [])]
        for cp in CURATED_PEOPLE:
            if cp["city"] == c["name"] and cp["country"] == c["country"]:
                c["great_people"].insert(0, prune({"name": cp["name"], "category": cp["class"], "born": cp["born"],
                                                   "desc": cp["desc"], "pinned": True}))
        c["companies"] = [prune({"name": x["name"], "sector": next((str(v).split(";")[0].strip() for v in (x.get("industry"), x.get("district")) if not _empty(v)), None)})
                          for x in c.get("companies", []) if isinstance(x.get("name"), str) and x["name"]]
        c["gdp_usd_bn"] = round(c.get("gdp", 0) / 1e9, 2)
        ep = c.get("epithet")
        if isinstance(ep, dict):
            c["epithet"] = ep.get("name")
            c["epithet_why"] = ep.get("why")
        c["districts"] = [{"type": d["type"], "name": d["type"], "reason": d["reason"]} for d in c.get("districts", [])]
        hz = [f for f in c.get("facts", []) if f["label"] == "Disaster risk score"]
        if hz:
            v = float(hz[0]["value"].split("/")[0])
            c["hazards"] = [{"type": "Composite", "value": hz[0]["value"], "level": "high" if v >= 60 else "medium" if v >= 30 else "low",
                             "desc": "Earthquakes, cyclones, floods and tsunamis (see Disasters lens)"}]
        else:
            c["hazards"] = []
        c["facts"] = [f for f in c.get("facts", []) if not _empty(f.get("value"))]
        # never ship empty/missing fields the app would render as an empty row
        REQUIRED = ("id", "name", "country", "x", "y", "hex", "pop", "size", "yields")
        for k in [k for k, v in c.items() if k not in REQUIRED and _empty(v)]:
            del c[k]
    owner_of = {}
    for c in cities:
        for wd in c.get("wonders", []):
            owner_of.setdefault(wd["id"], c["id"])
    for w in wonders:
        if w["id"] in owner_of:
            w["city"] = owner_of[w["id"]]


def print_checks(hexes, D, cities, wonders):
    sc = hexes[(hexes.scope == 1) & (hexes.water == 0)]
    print("yield means:", {y: round(sc[y].mean(), 2) for y in ["food", "prod", "gold", "sci", "cul", "faith", "appeal"]})
    print("yield max:", {y: int(sc[y].max()) for y in ["food", "prod", "gold", "sci", "cul", "faith"]})
    print("hexes w/o district:", int((sc.district < 0).sum()), "of", len(sc))
    print("resources:", sc.resource.value_counts().head(12).to_dict())
    for c in cities[:8]:
        print(f"  {c['name']}: size {c['size']} pop {c['pop']:,} districts {[d['type'] for d in c['districts']]} epithet {c.get('epithet')}")
    print("wonders", len(wonders))
