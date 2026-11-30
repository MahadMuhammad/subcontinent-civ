"""district_language.parquet: main language + family + script for every district of
data/interim/districts/{india,rest}/districts.parquet.

India  : lang_main / lang_main_share / x_lang_second (Census 2011 C-16, from districts/india)
Nepal  : lang_main / x_lang_main_share (Census 2021, from districts/rest); Jajarkot from Wikipedia
Pakistan (4 provinces + ICT): PBS Census-2023 Table 11 mother tongue (downloaded here)
         AJK / GB (not in Census-2023 tables) + Chitral ('Others'): Wikipedia district articles
Bangladesh: Bengali (BBS 2022); hill districts from BBS 2022 ethnicity (via Wikipedia);
         regional variety (Chittagonian / Sylheti) from Wikipedia language articles
Sri Lanka: DCS Census 2024 ethnicity (districts/rest x_eth_*) -> Sinhala vs Tamil
         (Sri Lankan Tamil + Indian Tamil + Moor, Moors being mainly Tamil-speaking)
Bhutan : no census language table -> Wikipedia dzongkhag 'Languages' sections
Maldives: Dhivehi (national language, Constitution art. 11)
Family : Glottolog 5 classification path (CLDF, raw.githubusercontent.com/glottolog/glottolog-cldf)
Script : langmeta.LANGS (Wikipedia language infoboxes / official usage per country)
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "31_districts_rest"))
import numpy as np
import pandas as pd
import soc
from soc import H
import langmeta as LM
import pak_parse as P  # read-only reuse of the districts_rest PBS parser

RAW = soc.RAW
GL = RAW / "glottolog"
PBS = RAW / "pbs2023"


def download():
    for f in ("languages.csv", "values.csv"):
        H.fetch(f"https://raw.githubusercontent.com/glottolog/glottolog-cldf/master/cldf/{f}", GL / f, min_bytes=10000)
    for u in P.UNITS:
        H.fetch(f"https://www.pbs.gov.pk/wp-content/uploads/2020/07/table_11_{u}.xlsx", PBS / f"table_11_{u}.xlsx", min_bytes=5000)


def glottolog():
    L = pd.read_csv(GL / "languages.csv")
    V = pd.read_csv(GL / "values.csv", low_memory=False)
    cl = V[V.Parameter_ID == "classification"].set_index("Language_ID").Value
    names = L.set_index("ID").Name
    L["_lv"] = (L.Level != "language").astype(int)   # prefer languages; macrolanguages (e.g. Gondi 'gon') are families
    byiso = L[L.ISO639P3code.notna()].sort_values("_lv").drop_duplicates("ISO639P3code").set_index("ISO639P3code")
    out = {}
    for label, (iso, script, wp) in LM.LANGS.items():
        if iso not in byiso.index:
            out[label] = dict(glottocode=None, lang_family="Unclassified", lang_family_top=None, lang_subgroup=None)
            continue
        r = byiso.loc[iso]
        path = str(cl.get(r.ID, "")).split("/") if isinstance(cl.get(r.ID), str) else []
        pn = [names.get(p, p) for p in path]
        top = pn[0] if pn else None
        if not path and str(r.Is_Isolate).lower() == "true":
            fam, top, sub = "Language isolate (Burushaski)", "Isolate", None
        elif LM.GL_INDOARYAN in path:
            fam = "Dardic (Indo-Aryan)" if iso in LM.DARDIC_ISO else "Indo-Aryan"
            sub = None
        elif LM.GL_IRANIAN in path:
            fam, sub = "Iranian", None
        elif LM.GL_NURISTANI in path:
            fam, sub = "Nuristani", None
        elif LM.GL_DRAVIDIAN in path:
            fam, sub = "Dravidian", pn[1] if len(pn) > 1 else None
        elif LM.GL_SINOTIBETAN in path:
            fam, sub = "Tibeto-Burman (Sino-Tibetan)", pn[1] if len(pn) > 1 else None
        elif LM.GL_AUSTROASIATIC in path:
            fam = "Austroasiatic (Munda)" if LM.GL_MUNDA in path else "Austroasiatic"
            sub = pn[1] if len(pn) > 1 else None
        else:
            fam, sub = (top or "Unclassified"), None
        out[label] = dict(glottocode=r.ID, glottolog_name=r.Name, lang_family=fam, lang_family_top=top,
                          lang_subgroup=sub)
    return out


def pakistan(rest):
    rows = []
    for u in P.UNITS:
        df = P.read(PBS, "11", u)
        hdr = [P.norm(c) for c in df.iloc[2].tolist()]
        for name, i, b in P.blocks(df):
            r = P.first_row(b, "ALL SEXES")
            d = {LM.PAK_COLS.get(h, h): P.num(r[k]) for k, h in enumerate(hdr) if k > 0}
            d["census_name"] = name
            rows.append(d)
    t = pd.DataFrame(rows)
    langs = [c for c in LM.PAK_COLS.values()]
    sh = t[langs].div(t["TOTAL"], axis=0)
    order = np.argsort(-sh.values, axis=1)
    t["lang_main"] = [langs[o[0]] for o in order]
    t["share"] = [sh.values[i, o[0]] for i, o in enumerate(order)]
    t["lang_second"] = [langs[o[1]] for o in order]
    t["lang_second_share"] = [sh.values[i, o[1]] for i, o in enumerate(order)]
    t["name"] = t.census_name.str.title()
    p = rest[rest.country == "PAK"][["district_id", "name"]]
    m = p.merge(t, on="name", how="left")
    m["lang_source"] = np.where(m.lang_main.notna(), "pbs_census2023_t11", None)
    m["lang_year"] = np.where(m.lang_main.notna(), 2023, np.nan)
    m["lang_confidence"] = np.where(m.lang_main.notna(), "census", None)
    # Chitral: 'Others' = Khowar (documented)
    for nm, note in {"Upper Chitral": "Census 'Others' (99.8%) is Khowar per Wikipedia 'Upper Chitral District'.",
                     "Lower Chitral": "Census 'Others' (87.8%) is mainly Khowar per Wikipedia 'Lower Chitral District'; Pashto 9.4%, Kalasha 1.6%."}.items():
        k = m.name == nm
        m.loc[k, "lang_main"] = "Khowar"; m.loc[k, "lang_note"] = note
        m.loc[k, "lang_source"] = "pbs_census2023_t11; wikipedia_district_articles"
    # AJK & GB (documented, Wikipedia district articles)
    DOC = {
        "Mirpur": ("Pahari-Pothwari", 0.85, "Gujari", 0.10, "Mirpuri Pahari ~85%, Gujari ~10% (Wikipedia 'Mirpur District')"),
        "Kotli": ("Pahari-Pothwari", 0.50, "Gujari", 0.35, "Pahari 50%, Gujari 35% (Wikipedia 'Kotli District')"),
        "Bhimber": ("Punjabi", 0.35, "Pahari-Pothwari", 0.30, "Punjabi 35%, Pahari (Mirpuri) 30%, Dogri 30%, Gujari 5% (Wikipedia 'Bhimber District')"),
        "Muzaffarabad": ("Pahari-Pothwari", 0.50, "Gujari", 0.35, "Pahari 50%, Gujari 35%, Kashmiri 15% (Wikipedia 'Muzaffarabad District')"),
        "Jhelum Valley": ("Pahari-Pothwari", 0.50, "Gujari", 0.35, "Hattian Bala: Pahari and Gujari main languages (Wikipedia 'Hattian Bala District')"),
        "Neelum": ("Hindko", np.nan, "Gujari", np.nan, "Hindko ('Parmi') is the language of wider communication; also Kashmiri, Shina, Gujari (Wikipedia 'Neelum District')"),
        "Poonch": ("Pahari-Pothwari", 0.94, "Gujari", 0.065, "Poonchi Pahari 94%, Gujari 6-7% (Wikipedia 'Poonch District, Pakistan')"),
        "Haveli": ("Pahari-Pothwari", 0.65, "Gujari", 0.30, "Chibhali Pahari 65%, Gujari 30%, Kashmiri 5% (Wikipedia 'Haveli District')"),
        "Bagh": ("Pahari-Pothwari", 0.95, "Gujari", 0.03, "Dhundi-Kairali Pahari 95%, Gujari 3% (Wikipedia 'Bagh District')"),
        "Sudhnoti": ("Pahari-Pothwari", 0.95, "Gujari", 0.04, "Poonchi Pahari ~95%, Gujari 4% (Wikipedia 'Sudhanoti District')"),
        "Gilgit": ("Shina", np.nan, None, np.nan, "Shina-speaking peoples of Gilgit, Chilas, Astore and Diamir (Wikipedia 'Gilgit-Baltistan')"),
        "Diamer": ("Shina", np.nan, None, np.nan, "Shina spoken by almost all groups (Wikipedia 'Diamer District')"),
        "Astore": ("Shina", np.nan, None, np.nan, "Shina (Wikipedia 'Gilgit-Baltistan')"),
        "Hunza": ("Burushaski", np.nan, "Wakhi", np.nan, "Shina in lower, Burushaski in central (most populous), Wakhi in upper Hunza (Wikipedia 'Hunza District')"),
        "Nagar": ("Burushaski", np.nan, "Shina", np.nan, "Burushaski in Nagar valley; Shina in Chalt (Wikipedia 'Burushaski', 'Nagar Valley')"),
        "Ghizer": ("Shina", np.nan, "Khowar", np.nan, "Mixed: Shina (Punial), Khowar (Gupis, Yasin), Burushaski (Yasin), Wakhi (Ishkoman) - assignment low confidence"),
        "Skardu": ("Balti", np.nan, None, np.nan, "Baltistan: Balti (Wikipedia 'Balti language')"),
        "Ghanche": ("Balti", np.nan, None, np.nan, "Baltistan: Balti (Wikipedia 'Balti language')"),
        "Shigar": ("Balti", np.nan, None, np.nan, "Baltistan: Balti (Wikipedia 'Balti language')"),
        "Kharmang": ("Balti", np.nan, None, np.nan, "Baltistan: Balti (Wikipedia 'Balti language')"),
    }
    for nm, (l1, s1, l2, s2, note) in DOC.items():
        k = m.name == nm
        assert k.sum() == 1, nm
        m.loc[k, ["lang_main", "share", "lang_second", "lang_second_share", "lang_note"]] = [l1, s1, l2, s2, note]
        m.loc[k, "lang_source"] = "wikipedia_district_articles"
        m.loc[k, "lang_confidence"] = "low" if nm in ("Ghizer", "Neelum") else "documented"
    m.loc[m.name == "Ghizer", "lang_confidence"] = "low"
    return m.drop(columns=[c for c in m.columns if c not in
                           ["district_id", "lang_main", "share", "lang_second", "lang_second_share", "lang_source",
                            "lang_year", "lang_confidence", "lang_note"]])


def bangladesh(rest):
    b = rest[rest.country == "BGD"][["district_id", "name"]].copy()
    b["lang_main"] = "Bengali"; b["share"] = np.nan
    b["lang_source"] = "bbs_phc2022"
    b["lang_note"] = "Bengali is the national language and the mother tongue of the great majority; BBS 2022 does not tabulate district language shares (only ethnicity)"
    b["lang_year"] = 2022; b["lang_confidence"] = "documented"
    HILL = {"Rangamati": ("Chakma", 0.4263, "Bengali", 0.4242,
                          "BBS 2022 ethnicity used as language proxy: Chakma 42.63%, Bengali 42.42%, Marma 7.94% (Wikipedia 'Rangamati Hill District')"),
            "Khagrachhari": ("Bengali", 0.5107, "Chakma", 175165 / 714119,
                             "BBS 2022: indigenous 48.93% (Chakma 175,165, Tripura 98,500, Marma 74,210) (Wikipedia 'Khagrachhari District')"),
            "Bandarban": ("Bengali", 0.5885, "Marma", 84170 / 481106,
                          "BBS 2022: Bengali 58.85%; Marma 84,170, Mro 51,448, Tripura 22,572 (Wikipedia 'Bandarban District')")}
    for nm, (l1, s1, l2, s2, note) in HILL.items():
        k = b.name.str.startswith(nm[:6])
        assert k.sum() == 1, (nm, b.name.tolist())
        b.loc[k, ["lang_main", "share", "lang_second", "lang_second_share", "lang_note"]] = [l1, s1, l2, s2, note]
        b.loc[k, "lang_source"] = "bbs_phc2022; wikipedia_district_articles"
        b.loc[k, "lang_confidence"] = "census-ethnicity-proxy"
    VAR = {"Chattogram": "Chittagonian", "Chittagong": "Chittagonian", "Cox's Bazar": "Chittagonian",
           "Sylhet": "Sylheti", "Maulvibazar": "Sylheti", "Moulvibazar": "Sylheti", "Sunamganj": "Sylheti (east)",
           "Habiganj": "Sylheti (north-east)"}
    for nm, v in VAR.items():
        k = b.name == nm
        b.loc[k, "lang_variety"] = v
    return b.drop(columns=["name"])


def srilanka(rest):
    s = rest[rest.country == "LKA"].copy()
    sin = s.x_eth_sinhalese.astype(float)
    tam = (s.x_eth_sl_tamil.astype(float) + s.x_eth_indian_tamil.astype(float) + s.x_eth_moor.astype(float))
    out = pd.DataFrame({"district_id": s.district_id})
    out["lang_main"] = np.where(sin >= tam, "Sinhala", "Tamil")
    out["share"] = np.where(sin >= tam, sin, tam)
    out["lang_second"] = np.where(sin >= tam, "Tamil", "Sinhala")
    out["lang_second_share"] = np.where(sin >= tam, tam, sin)
    out["lang_source"] = "dcs_cph2024_tables"
    out["lang_year"] = 2024; out["lang_confidence"] = "census-ethnicity-proxy"
    out["lang_note"] = ("Share = Sinhalese ethnic share, or Sri Lankan Tamil + Indian Tamil + Moor share (Moors "
                        "are mainly Tamil-speaking; Wikipedia 'Sri Lankan Moors').")
    return out


def bhutan(rest):
    B = {"Bumthang": ("Bumthangkha", "documented", "Bumthangkha (Wikipedia 'Bumthang District')"),
         "Chhukha": ("Dzongkha", "low", "Dzongkha and Nepali (Lhotshamkha, south incl. Phuentsholing) (Wikipedia 'Chukha District')"),
         "Dagana": ("Nepali", "low", "Southern foothill dzongkhag of the Lhotshampa; Dzongkha in the north (Wikipedia 'Languages of Bhutan' map)"),
         "Gasa": ("Dzongkha", "documented", "Dzongkha; Layakha and Lunanakha in the north (Wikipedia 'Gasa District')"),
         "Haa": ("Dzongkha", "documented", "Western Bhutan, Dzongkha heartland (Wikipedia 'Dzongkha')"),
         "Lhuentse": ("Kurtöp", "documented", "Kurtöp is spoken in Lhuntse (Wikipedia 'Kurtöp language')"),
         "Mongar": ("Tshangla", "documented", "Tshangla dominant in the east and lingua franca; Chali, Gongduk, Chocangaca in parts (Wikipedia 'Mongar District')"),
         "Paro": ("Dzongkha", "documented", "Dzongkha dominant (Wikipedia 'Paro District')"),
         "Pemagatshel": ("Tshangla", "documented", "Tshangla (Wikipedia 'Pemagatshel District')"),
         "Punakha": ("Dzongkha", "documented", "Western Bhutan, Dzongkha heartland (Wikipedia 'Dzongkha')"),
         "Samdrup Jongkhar": ("Tshangla", "documented", "Eastern Bhutan, Tshangla lingua franca (Wikipedia 'Tshangla language')"),
         "Samtse": ("Nepali", "documented", "Nepali dominant (Lhotshampa) (Wikipedia 'Samtse District')"),
         "Sarpang": ("Nepali", "documented", "Nepali dominant (Lhotshampa) (Wikipedia 'Sarpang District')"),
         "Thimphu": ("Dzongkha", "documented", "Dzongkha dominant (Wikipedia 'Thimphu District')"),
         "Trashigang": ("Tshangla", "documented", "Tshangla dominant (Wikipedia 'Trashigang District')"),
         "Trashiyangtse": ("Dzala", "low", "Dzala (north), Tshangla (south), Chocha Ngacha (Wikipedia 'Trashiyangtse District')"),
         "Trongsa": ("Bumthangkha", "low", "Bumthangkha (north/east), Nyenkha (west), Khengkha (south-east) (Wikipedia 'Trongsa District')"),
         "Tsirang": ("Nepali", "documented", "Nepali dominant (Wikipedia 'Tsirang District')"),
         "Wangdue Phodrang": ("Dzongkha", "documented", "Dzongkha in western two-thirds (Wikipedia 'Wangdue Phodrang District')"),
         "Zhemgang": ("Khengkha", "documented", "Khengkha dominant (Wikipedia 'Zhemgang District')")}
    b = rest[rest.country == "BTN"][["district_id", "name"]].copy()
    b["lang_main"] = b.name.map(lambda n: B[n][0])
    b["lang_confidence"] = b.name.map(lambda n: B[n][1])
    b["lang_note"] = b.name.map(lambda n: B[n][2]) + "; no census mother-tongue table (PHCB 2017)."
    b["share"] = np.nan; b["lang_source"] = "wikipedia_district_articles"; b["lang_year"] = np.nan
    return b.drop(columns=["name"])


def main():
    download()
    ind = pd.read_parquet(H.INTERIM / "districts" / "india" / "districts.parquet")
    rest = pd.read_parquet(H.INTERIM / "districts" / "rest" / "districts.parquet")
    base = pd.concat([ind[["district_id", "name", "admin1", "country"]],
                      rest[["district_id", "name", "admin1", "country"]].astype(object)], ignore_index=True)

    i = ind[["district_id", "lang_main", "lang_main_share", "x_lang_second", "x_lang_second_share"]].rename(
        columns={"lang_main_share": "share", "x_lang_second": "lang_second", "x_lang_second_share": "lang_second_share"})
    i["lang_source"] = "census2011_c16"; i["lang_year"] = 2011; i["lang_confidence"] = "census"
    VARI = {"Leh (Ladakh)": ("Ladakhi", "Census 'Bhotia' group; locally Ladakhi"),
            "Tawang": ("Monpa", "Census 'Bhotia' group includes Monpa mother tongues"),
            "West Kameng": ("Monpa", "Census 'Bhotia' group includes Monpa mother tongues"),
            "Kargil": ("Purgi / Balti", "Census 'Tibetan' group includes Balti/Purgi; Perso-Arabic script widely used")}
    nm = ind.set_index("district_id").name
    i["lang_variety"] = i.district_id.map(lambda d: VARI.get(nm[d], (None,))[0])
    i["lang_note"] = i.district_id.map(lambda d: VARI.get(nm[d], (None, None))[1])
    i["lang_note"] = i.lang_note.fillna("Census 2011 language = grouping of mother tongues (e.g. Hindi includes Bhojpuri, Rajasthani etc.)")

    n = rest[rest.country == "NPL"][["district_id", "name", "lang_main", "x_lang_main_share"]].rename(
        columns={"x_lang_main_share": "share"}).astype(object)
    n["lang_source"] = "nso_nepal_census2021_wiki"; n["lang_year"] = 2021; n["lang_confidence"] = "census"
    k = n.lang_main.isna() & (n.name == "Jajarkot")
    n.loc[k, ["lang_main", "share", "lang_note"]] = ["Nepali", 0.9835, "Census 2021 Nepali 98.35% (Wikipedia 'Jajarkot District')"]
    n.loc[n.lang_main == "Khash", "lang_note"] = "Nepal Census 2021 records 'Khash' (Khas speech of Karnali) separately from Nepali"
    n = n.drop(columns=["name"])

    mv = rest[rest.country == "MDV"][["district_id"]].copy()
    mv["lang_main"] = "Dhivehi"; mv["share"] = np.nan; mv["lang_source"] = "maldives_constitution"
    mv["lang_confidence"] = "documented"; mv["lang_note"] = "Dhivehi is the national language and near-universal mother tongue"

    parts = [i, n, pakistan(rest), bangladesh(rest), srilanka(rest), bhutan(rest), mv]
    lang = pd.concat([p.astype(object) for p in parts], ignore_index=True)
    assert lang.district_id.is_unique
    d = base.merge(lang, on="district_id", how="left")
    assert d.lang_main.notna().all(), d[d.lang_main.isna()]

    gl = glottolog()
    unknown = set(d.lang_main) - set(LM.LANGS)
    assert not unknown, unknown
    for c in ["glottocode", "lang_family", "lang_family_top", "lang_subgroup"]:
        d[c] = d.lang_main.map(lambda l: gl[l].get(c))
    d["lang_iso639_3"] = d.lang_main.map(lambda l: LM.LANGS[l][0] if l != "Bajjika" else None)
    d["lang_wikipedia"] = d.lang_main.map(lambda l: soc.wp_url(LM.LANGS[l][2]))
    d["script"] = [LM.COUNTRY_SCRIPT.get((c, l), LM.LANGS[l][1]) for c, l in zip(d.country, d.lang_main)]
    d.loc[d.name == "Kargil", "script"] = "Perso-Arabic / Tibetan"
    d.loc[(d.country == "BGD") & (d.lang_main == "Chakma"), "script"] = "Chakma (Ajhapat) / Bengali"
    d["lang_second_family"] = d.lang_second.map(lambda l: gl[l]["lang_family"] if l in gl else None)
    for c in ["share", "lang_second_share", "lang_year"]:
        d[c] = pd.to_numeric(d[c], errors="coerce")
    d["lang_year"] = d.lang_year.astype("Int64")
    cols = ["district_id", "name", "admin1", "country", "lang_main", "share", "lang_family", "lang_family_top",
            "lang_subgroup", "script", "lang_variety", "lang_second", "lang_second_share", "lang_second_family",
            "lang_iso639_3", "glottocode", "lang_wikipedia", "lang_year", "lang_source", "lang_confidence", "lang_note"]
    d = d[cols]
    for c in d.columns:
        if d[c].dtype == object:
            d[c] = d[c].where(d[c].notna(), None)
    d.to_parquet(soc.OUT / "district_language.parquet", index=False)
    print(len(d), "districts")
    print(d.groupby("country").lang_main.value_counts().to_string())
    print(d.lang_family.value_counts().to_string())
    print(d.script.value_counts().to_string())


if __name__ == "__main__":
    main()
