"""culture.json: cuisine, dance, music, festivals, crafts, ich, languages, scripts, sports,
world_impact, nobel (+ nobel_associated).

* curated sections: culture_data.py (1-2 sentence neutral summaries; every item links its
  English Wikipedia article, verified to exist; coordinates = representative city)
* ich: Wikipedia 'List of Intangible Cultural Heritage elements in {India,Bangladesh,Pakistan}'
  (mirrors of ich.unesco.org) + Wikidata P3259 for Sri Lanka / Bhutan / Nepal / Maldives
* languages: speakers from Census of India 2011 C-16 (raw tables of districts/india) and PBS
  Census-2023 Table 11 (raw tables downloaded by 01_district_language.py); family = Glottolog
* nobel: Wikidata (P166 Nobel prizes, P19 place of birth in the 7 countries)
"""
import glob
import importlib.util
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np
import pandas as pd
import soc
from soc import H
import culture_data as C
import langmeta as LM

spec = importlib.util.spec_from_file_location("dl", Path(__file__).resolve().parent / "01_district_language.py")
DL = importlib.util.module_from_spec(spec); spec.loader.exec_module(DL)

MISSING = []


def url_for(title):
    try:
        soc.wikitext(title)
        return soc.wp_url(title)
    except KeyError:
        MISSING.append(title)
        return None


def place(key):
    p = C.PLACES.get(key) if key else None
    return (round(p[0], 4), round(p[1], 4)) if p else (None, None)


def item(name, countries, region, pkey, period, text, title, **extra):
    lon, lat = place(pkey)
    d = dict(name=name, country=countries if countries != ["REG"] else ["REG"], region=region, lon=lon, lat=lat,
             period=period, text=text, url=url_for(title) if title else None, sources=["wikipedia"])
    d.update(extra)
    return {k: v for k, v in d.items() if v is not None}


def curated(rows):
    return [item(*r) for r in rows]


def world_impact():
    out = []
    for (name, co, region, pk, period, text, evidence, status, title) in C.WORLD_IMPACT:
        out.append(item(name, co, region, pk, period, text, title, evidence=evidence, status=status,
                        contested=("contest" in status or "debat" in status or "disput" in status or "philosoph" in status)))
    return out


# ------------------------------------------------------------------ ICH
def ich_wikipedia(country, iso):
    t = soc.wikitext(f"List of Intangible Cultural Heritage elements in {country}")
    out = []
    # split by section heading to know the list
    parts = re.split(r"\n(==+[^\n]+==+)", t)
    section = "Representative List"
    for p in parts:
        if p.startswith("=="):
            h = p.strip("= ").lower()
            if "urgent" in h:
                section = "Urgent Safeguarding List"
            elif "good" in h or "register" in h:
                section = "Register of Good Safeguarding Practices"
            elif "representative" in h:
                section = "Representative List"
            continue
        for row in re.split(r"\n\|-[^\n]*", p):
            m = re.search(r'!\s*scope="row"[^|]*\|(.*)', row)
            if not m:
                continue
            lines = [m.group(1)] + [l[1:] for l in row.split("\n")[1:] if l.startswith("|")]
            name_raw = lines[0]
            shared = re.search(r"\{\{efn\|Shared with ([^}]*)\}\}", name_raw)
            name = soc.strip_wiki(re.sub(r"\s*\+?\s*\{\{efn\|.*?\}\}", "", name_raw))
            name = re.sub(r"\s*\+$", "", name)
            if name.count(",") > 3 and "Nowruz" in name:
                name = "Nowruz (Nawrouz)"
            year = next((int(soc.strip_wiki(c)) for c in lines[1:] if re.fullmatch(r"\s*\d{4}\s*", soc.strip_wiki(c) or "")), None)
            no = re.search(r"ich\.unesco\.org/en/(\w+)/([\w\-]+)", row)
            link = re.search(r"\[\[([^\]|#]+)", name_raw)
            cells = [soc.strip_wiki(c) for c in lines[1:]]
            desc = [c for c in cells if len(c) > 40]
            region = None
            if country == "India" and len(cells) >= 4:
                region = cells[3]
            out.append(dict(name=name, country=[iso], region=region or country, period=str(year) if year else None,
                            year_inscribed=year, list=section,
                            ich_url=f"https://ich.unesco.org/en/{no.group(1)}/{no.group(2)}" if no else None,
                            shared_with=shared.group(1).strip().rstrip(".") if shared else None,
                            text=(desc[0][:400] if desc else name),
                            url=soc.wp_url(link.group(1)) if link else None,
                            sources=["wikipedia_ich_lists", "unesco_ich"]))
    return out


def ich_wikidata():
    d = soc.sparql("ich_elements", '''SELECT ?i ?iLabel ?st ?stLabel ?c ?date ?sl WHERE {
  VALUES ?c { %s }
  ?i p:P3259 ?s. ?s ps:P3259 ?st. OPTIONAL { ?s pq:P580 ?date }
  { ?i wdt:P17 ?c } UNION { ?i wdt:P495 ?c } UNION { ?s pq:P17 ?c }
  ?i wikibase:sitelinks ?sl.
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}''' % soc.COUNTRY_VALUES)
    keep = {"Representative List of the Intangible Cultural Heritage of Humanity": "Representative List",
            "List of Intangible Cultural Heritage in Need of Urgent Safeguarding": "Urgent Safeguarding List",
            "Masterpieces of the Oral and Intangible Heritage of Humanity": "Representative List (proclaimed Masterpiece)"}
    d = d[d.stLabel.isin(keep) & d.c.isin([soc.COUNTRIES[k] for k in ("LKA", "BTN", "NPL", "MDV")])]
    # 'Diwali' duplicates India's 2025 'Deepavali' element (Wikipedia lists it for India only);
    # 'Peacock dance' (2006, Sri Lanka) could not be verified on the UNESCO lists -> excluded
    d = d[~d.iLabel.isin(["Diwali", "Peacock dance"])]
    out = []
    for q, g in d.groupby("i"):
        r = g.iloc[0]
        yrs = [soc.year_of(x) for x in g.date if isinstance(x, str)]
        yrs = [y for y in yrs if np.isfinite(y)]
        y = int(min(yrs)) if yrs else None
        out.append(dict(name=r.iLabel, country=sorted({soc.QID2ISO[c] for c in g.c}), region=soc.CNAME[soc.QID2ISO[r.c]],
                        period=str(y) if y else None, year_inscribed=y, list=keep[g.stLabel.iloc[0]],
                        text=f"{r.iLabel}: element of UNESCO's {keep[g.stLabel.iloc[0]]} ({soc.CNAME[soc.QID2ISO[r.c]]}).",
                        wikidata=q, url=f"https://www.wikidata.org/wiki/{q}", sources=["wikidata", "unesco_ich"]))
    return out


# ------------------------------------------------------------------ languages
def speakers_india():
    fr = []
    for p in glob.glob(str(H.INTERIM / "districts" / "india" / "raw" / "census_c16" / "*.bin")):
        x = pd.read_excel(p, header=None, dtype=str)
        x = x[x[0].astype(str).str.match(r"^C\d{4}")]
        x = x[(x[2].str.strip() != "000") & (x[3].str.strip().isin(["00000", "0"]))]
        fr.append(pd.DataFrame({"mt": x[5].str.strip(), "name": x[6].str.strip(), "p": pd.to_numeric(x[7], errors="coerce")}))
    a = pd.concat(fr)
    a = a[a.mt.str.endswith("000")]
    a["name"] = a.name.str.replace(r"^\d+\s+", "", regex=True).str.title()
    return a.groupby("name").p.sum()


def speakers_pakistan():
    P = DL.P
    tot = {}
    for u in P.UNITS:
        df = P.read(DL.PBS, "11", u)
        hdr = [P.norm(c) for c in df.iloc[2].tolist()]
        for name, i, b in P.blocks(df):
            r = P.first_row(b, "ALL SEXES")
            for k, h in enumerate(hdr):
                if k > 1:
                    lab = LM.PAK_COLS.get(h, h)
                    tot[lab] = tot.get(lab, 0) + (P.num(r[k]) if np.isfinite(P.num(r[k])) else 0)
    return pd.Series(tot)


def languages(dist):
    gl = DL.glottolog()
    ind, pak = speakers_india(), speakers_pakistan()
    n_dist = dist.groupby("lang_main").size()
    out = []
    for lab, status in C.LANGUAGES:
        iso, script, wp = LM.LANGS[lab]
        sp = {}
        if lab in ind.index:
            sp["IND_2011"] = int(ind[lab])
        if lab in pak.index:
            sp["PAK_2023"] = int(pak[lab])
        g = gl.get(lab, {})
        countries = sorted(set(dist.loc[dist.lang_main == lab, "country"]) | {k[:3] for k in sp})
        scripts = sorted({LM.COUNTRY_SCRIPT.get((c, lab), script) for c in (countries or ["IND"])})
        out.append(dict(name=lab, country=countries, region=None, family=g.get("lang_family"),
                        family_top=g.get("lang_family_top"), subgroup=g.get("lang_subgroup"), glottocode=g.get("glottocode"),
                        iso639_3=iso, script=" / ".join(scripts), speakers=sp or None,
                        speakers_note=("Mother-tongue speakers: Census of India 2011 (C-16 language group) and PBS Census 2023 "
                                       "(Table 11, excl. AJK/GB)") if sp else None,
                        n_districts_main=int(n_dist.get(lab, 0)), official_status=status,
                        text=f"{lab} ({g.get('lang_family')}; {' / '.join(scripts)} script). {status}",
                        url=url_for(wp), sources=["glottolog", "wikipedia"] + (["census2011_c16"] if "IND_2011" in sp else [])
                        + (["pbs_census2023_t11"] if "PAK_2023" in sp else [])))
    return out


# ------------------------------------------------------------------ Nobel
def nobel():
    d = soc.sparql("nobel_born_region", '''SELECT ?p ?pLabel ?award ?awardLabel ?date ?bp ?bpLabel ?bpc ?coord ?sl ?dob ?dod WHERE {
  VALUES ?bpc { %s }
  VALUES ?award { wd:Q38104 wd:Q37922 wd:Q44585 wd:Q80061 wd:Q35637 wd:Q47170 }
  ?p p:P166 ?st . ?st ps:P166 ?award . OPTIONAL { ?st pq:P585 ?date }
  ?p wdt:P19 ?bp . ?bp wdt:P17 ?bpc .
  OPTIONAL { ?bp wdt:P625 ?coord }
  OPTIONAL { ?p wdt:P569 ?dob }
  OPTIONAL { ?p wdt:P570 ?dod }
  ?p wikibase:sitelinks ?sl .
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}''' % soc.COUNTRY_VALUES)
    LABEL_FIX = {"Q34743": "Rudyard Kipling"}   # English label missing in the label service response
    FIELD = {"Q38104": "Physics", "Q37922": "Literature", "Q44585": "Chemistry", "Q80061": "Physiology or Medicine",
             "Q35637": "Peace", "Q47170": "Economic Sciences"}
    out = []
    for (q, aw), g in d.groupby(["p", "award"]):
        r = g.iloc[0]
        name = LABEL_FIX.get(q, r.pLabel)
        lon, lat = soc.parse_point(r.coord)
        yr = int(soc.year_of(r.date)) if isinstance(r.date, str) else None
        by = soc.year_of(r.dob); dy = soc.year_of(r.dod)
        cur = soc.CNAME[soc.QID2ISO[r.bpc]]
        out.append(dict(name=name, country=[soc.QID2ISO[r.bpc]], region=f"born in {r.bpLabel} (today {cur})",
                        lon=round(lon, 4) if np.isfinite(lon) else None, lat=round(lat, 4) if np.isfinite(lat) else None,
                        period=str(yr), year=yr, field=FIELD[aw], birthplace=r.bpLabel, birth_year=int(by) if np.isfinite(by) else None,
                        death_year=int(dy) if np.isfinite(dy) else None, wikidata=q, sitelinks=int(r.sl),
                        text=f"{name} ({int(by) if np.isfinite(by) else '?'}-{int(dy) if np.isfinite(dy) else ''}), Nobel {'Prize in ' if FIELD[aw] not in ('Peace','Economic Sciences') else ''}{FIELD[aw]} {yr}; born in {r.bpLabel}, in present-day {cur}.".replace("Nobel Peace", "Nobel Peace Prize").replace("Nobel Economic Sciences", "Nobel Memorial Prize in Economic Sciences"),
                        url=f"https://www.wikidata.org/wiki/{q}", sources=["wikidata"]))
    out.sort(key=lambda x: x["year"])
    assoc = [dict(name=n, country=["IND"], region="not born in the region", period=str(y), year=y, field=f.replace("Nobel ", "").replace(" Prize", ""),
                  relation="resident/citizen, born outside the 7 countries", text=t, url=url_for(w), sources=["wikipedia"])
             for (n, f, y, t, w) in C.NOBEL_ASSOCIATED]
    return out, assoc


def main():
    dist = pd.read_parquet(soc.OUT / "district_language.parquet")
    ich = ich_wikipedia("India", "IND") + ich_wikipedia("Bangladesh", "BGD") + ich_wikipedia("Pakistan", "PAK") + ich_wikidata()
    nob, assoc = nobel()
    out = {
        "_meta": {"generated_by": "pipeline/73_society/04_culture.py",
                  "note": "Every item: name, country (ISO3 list; 'REG' = region-wide), region, lon/lat (representative city, optional), "
                          "period, text (1-2 neutral sentences), url (source article), sources (ids in pipeline/sources/society.json).",
                  "sources_file": "pipeline/sources/society.json"},
        "cuisine": curated(C.CUISINE), "dance": curated(C.DANCE), "music": curated(C.MUSIC),
        "festivals": curated(C.FESTIVALS), "crafts": curated(C.CRAFTS), "ich": ich,
        "languages": languages(dist), "scripts": curated(C.SCRIPTS), "sports": curated(C.SPORTS),
        "world_impact": world_impact(), "nobel": nob, "nobel_associated": assoc,
    }
    (soc.OUT / "culture.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
    for k, v in out.items():
        if k != "_meta":
            print(f"{k:18s} {len(v)}")
    if MISSING:
        print("Wikipedia titles not found:", MISSING)


if __name__ == "__main__":
    main()
