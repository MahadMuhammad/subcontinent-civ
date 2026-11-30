"""Parse the standardised 'Demographics' section (Census 2021 figures, NSO Nepal) of English
Wikipedia Nepal district articles."""
import re

REL = {"hinduism": "hindu", "hindu": "hindu", "buddhism": "buddhist", "buddhist": "buddhist", "islam": "muslim",
       "muslim": "muslim", "christianity": "christian", "christian": "christian", "kirat": "kirat",
       "kirati": "kirat", "kirat mundhum": "kirat", "prakriti": "prakriti", "animism": "prakriti",
       "bon": "bon", "jainism": "jain", "jain": "jain", "sikhism": "sikh", "sikh": "sikh", "other": "other",
       "others": "other"}


def _num(s):
    return float(s.replace(",", ""))


def _link_text(s):
    s = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", s)
    return re.sub(r"\s+", " ", s).strip()


def bars(text, title_re):
    """bar-percent or pie-chart (labelN/valueN) items of the box whose title matches title_re."""
    m0 = re.search(title_re, text)
    if not m0:
        return {}
    i = m0.start()
    seg = text[i: i + 5000]
    k = seg.find("\n}}")
    seg = seg[: k if k > 0 else len(seg)]
    out = {}
    for m in re.finditer(r"\{\{bar percent\|((?:\[\[[^\]]*\]\]|[^|{}])*)\|[^|{}]*\|([\d.]+)", seg):
        out[_link_text(m.group(1))] = float(m.group(2))
    if not out:
        labels = dict(re.findall(r"label(\d+)\s*=\s*((?:\[\[[^\]]*\]\]|[^\n|\[])+)", seg))
        values = dict(re.findall(r"value(\d+)\s*=\s*([\d.]+)", seg))
        for n, lab in labels.items():
            if n in values:
                out[_link_text(lab)] = float(values[n])
    return out


def religion_text(text):
    m = re.search(r"\nReligion: (.*?)(?:<ref|\n)", text)
    out = {}
    if m:
        for v, lab in re.findall(r"([\d.]+)% (?:were )?(\[\[[^\]]*\]\]|others?)", m.group(1)):
            out[_link_text(lab)] = float(v)
    return out


def parse(text):
    r = {}
    m = re.search(r"2021 (?:Nepal )?census\]?\]?,? [^.]*?had a (?:total )?population of ([\d,]+)", text)
    r["pop_total"] = _num(m.group(1)) if m else None
    m = re.search(r"of whom ([\d,]+) were male and ([\d,]+) female", text)
    if m:
        r["pop_male"], r["pop_female"] = _num(m.group(1)), _num(m.group(2))
        r.setdefault("sex_ratio_calc", 1000 * r["pop_female"] / r["pop_male"])
    m = re.search(r"literacy rate of ([\d.]+)%", text)
    r["literacy_rate"] = float(m.group(1)) if m else None
    m = re.search(r"sex ratio of ([\d,.]+) females per 1,?000 males", text)
    r["sex_ratio"] = _num(m.group(1)) if m else r.get("sex_ratio_calc")
    m = re.search(r"([\d,]+) \(([\d.]+)%\) lived in (?:urban municipalities|municipalities|urban areas?)", text)
    if m:
        r["pop_urban"] = _num(m.group(1)); r["urban_pct"] = float(m.group(2))
        if r["pop_total"] and abs(r["pop_urban"] - r["urban_pct"] * r["pop_total"] / 100) > 0.01 * r["pop_total"]:
            r["pop_urban"] = None; r["urban_flag"] = "inconsistent count/percent on Wikipedia"
    elif re.search(r"entire population live[sd]? in (?:rural municipalities|rural areas?)", text):
        r["pop_urban"] = 0.0
    elif re.search(r"entire population live[sd]? in (?:urban )?municipalities", text):
        r["pop_urban"] = r["pop_total"]
    m = re.search(r"\|\s*population_blank1_title\s*=\s*Households\s*\n\s*\|\s*population_blank1\s*=\s*([\d,]+)", text)
    r["households_infobox"] = _num(m.group(1)) if m else None
    rel = bars(text, r"Religions? in [^\n]*\(2021\)") or bars(text, r"Religions? in ") or religion_text(text)
    if not rel:
        m = re.search(r"Hinduism(?:\]\])? is the predominant religion, practi[cs]ed by ([\d.]+)% of the population", text)
        if m:
            rel = {"Hinduism": float(m.group(1)), "Others": 100 - float(m.group(1))}
    r["religion"] = {}
    for k, v in rel.items():
        key = REL.get(k.lower().split(" in ")[0].strip(), None)
        if key is None:
            key = "other"
        r["religion"][key] = r["religion"].get(key, 0) + v
    lang = bars(text, r"Languages (?:of|in) [^\n]*\(2021\)")
    r["lang_main"] = max(lang, key=lang.get) if lang else None
    r["lang_main_pct"] = max(lang.values()) if lang else None
    return r


def list_page_populations(text):
    """{district article title: 2021 population} from the per-province tables of 'List of districts of Nepal'."""
    import wikitable as W
    out = {}
    for t in W.tables(text):
        for r in t:
            if len(r) >= 5 and r[0].endswith("District") or (len(r) >= 5 and "District" in r[0] and "," in r[0]):
                v = W.num(r[4])
                if v == v and v > 1000:
                    out[r[0]] = v
    return out
