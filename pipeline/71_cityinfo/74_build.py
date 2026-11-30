"""Step 4: build data/interim/cityinfo/city_info.parquet from the cached raw responses.

Inputs (all cached by 71/72/72b): Wikidata entities (wbgetentities), Wikipedia wikitext + intro
extracts (batched action=query), WDQS 'around' items (landmark/institution candidates), WDQS
people born in the city (P19); hand-checked overrides in curated.json.

Run: cd /home/user/subcontinent-civ && python3 pipeline/71_cityinfo/74_build.py
"""
from __future__ import annotations

import glob
import json
import math
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import net  # noqa: E402
import textutil as T  # noqa: E402
from lexicon import DISHES, GENERIC_DISHES, LANGUAGES, LANG_CANON  # noqa: E402

H = net.H
RAW = net.RAW
OUT = H.INTERIM / "cityinfo"
REF_YEAR = 2026
LICENSE_WP = "Text from English Wikipedia, CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/); facts from Wikidata (CC0)"


# ------------------------------------------------------------------ loading
def load_pages():
    alias, pages, intros = {}, {}, {}
    for f in sorted(glob.glob(str(RAW / "wp_wikitext_b" / "*.json"))):
        q = json.load(open(f)).get("query", {})
        for a in q.get("normalized", []) + q.get("redirects", []):
            alias[a["from"]] = a["to"]
        for p in q.get("pages", []):
            if "missing" in p or "revisions" not in p:
                continue
            r = p["revisions"][0]
            pages[p["title"]] = {"wikitext": r["slots"]["main"]["content"], "revid": r.get("revid"),
                                 "timestamp": r.get("timestamp"), "url": p.get("fullurl")}
    for f in sorted(glob.glob(str(RAW / "wp_intro_b" / "*.json"))):
        q = json.load(open(f)).get("query", {})
        for a in q.get("normalized", []) + q.get("redirects", []):
            alias[a["from"]] = a["to"]
        for p in q.get("pages", []):
            if p.get("extract"):
                intros[p["title"]] = p["extract"]
    return alias, pages, intros


def resolve(alias, t):
    seen = set()
    while t in alias and t not in seen:
        seen.add(t); t = alias[t]
    return t


def load_entities(prefix):
    E = {}
    for f in glob.glob(str(RAW / "wd_entities" / f"{prefix}_*.json")):
        E.update(json.load(open(f)).get("entities", {}))
    return E


def claims(e, P):
    cs = [c for c in (e.get("claims") or {}).get(P, []) if c.get("rank") != "deprecated"
          and c["mainsnak"].get("snaktype") == "value"]
    pref = [c for c in cs if c.get("rank") == "preferred"]
    return pref + [c for c in cs if c.get("rank") != "preferred"]


def wd_time(v):
    m = re.match(r"([+-])(\d+)-", v["time"])
    y = int(m.group(2)) * (-1 if m.group(1) == "-" else 1)
    return y, v.get("precision", 9)


def fmt_wd_time(y, prec):
    if prec <= 6:  # millennium
        n = (abs(y) - 1) // 1000 + 1
        return f"{ordinal(n)} millennium" + (" BCE" if y < 0 else "")
    if prec == 7:
        n = (abs(y) - 1) // 100 + 1
        return f"{ordinal(n)} century" + (" BCE" if y < 0 else "")
    if prec == 8:
        return f"{abs(y)}s" + (" BCE" if y < 0 else "")
    return f"{abs(y)}" + (" BCE" if y < 0 else "")


def wd_century_year(y, prec):
    """Representative year for a Wikidata date: start of the century/millennium."""
    if prec == 7:
        n = (abs(y) - 1) // 100 + 1
        return -(n * 100) if y < 0 else (n - 1) * 100 + 1
    if prec <= 6:
        n = (abs(y) - 1) // 1000 + 1
        return -(n * 1000) if y < 0 else (n - 1) * 1000 + 1
    return y


def ordinal(n):
    return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


# ------------------------------------------------------------------ year parsing
UNIT_AFTER = re.compile(r"^\s*(?:km|m\b|metres|meters|ft|feet|people|persons|inhabitants|%|per cent|percent|acres|hectares|"
                        r"sq|square|mm|cm|kg|tonnes|tons|households|families|houses|villages|students|beds|seats|"
                        r"crore|lakh|million|mw|kv|rupees|rs|years|year-old|men|soldiers|troops|ad\b|bce|bc\b|ce\b)", re.I)
CENT = re.compile(r"(?:(?:early|late|mid|middle|end of the|beginning of the|first half of the|second half of the)[ -])?"
                  r"(\d{1,2})(?:st|nd|rd|th)(?:[ -]and[ -]\d{1,2}(?:st|nd|rd|th))?[ -]centur(?:y|ies)(?:\s*(BCE|BC|B\.C\.|CE|AD|A\.D\.))?", re.I)
MILL = re.compile(r"(\d)(?:st|nd|rd|th)[ -]millenni(?:um|a)(?:\s*(BCE|BC|B\.C\.|CE|AD))?", re.I)
BCE = re.compile(r"(?:c\.\s*|circa\s+|around\s+|about\s+|ca\.\s*)?(\d{2,5})(?:\s*[–-]\s*\d{2,5})?\s*(BCE|BC|B\.C\.E?\.?|B\.C)", re.I)
AD = re.compile(r"(?:\b(?:AD|A\.D\.)\s*(\d{1,4})\b|(?<![–\-/\d])\b(\d{1,4})\s*(?:CE|AD|A\.D\.)\b)")
YEAR = re.compile(r"(?<![\d,.])(?<!per )(?<!of )(?<!than )(?<!over )(?<!about )(1[0-9]{3}|20[0-2][0-9])(?![\d,]|\s*(?:km|m\b|metres|ft|feet|meters|kilomet|miles|people|%|acres|hectares|sq|mm|males|females|persons|inhabitants|households|voters|students|children|men|women|boys|girls|families|houses|villages|cm|kg|tonnes|MW|seats|beds|AH\b|A\.H\.|Hijri|BS\b|B\.S\.|VS\b|V\.S\.|Vikram))")
YEAR3 = re.compile(r"\b(?:in|around|c\.|circa|by|since|from|year)\s+(\d{3})\b(?!\s*(?:km|m\b|metres|meters|ft|feet|people|%|acres|hectares|sq|mm|BCE|BC|years|kilomet|miles|households|persons))")


def parse_years(s):
    """[(year, span_text)] for every date expression in s (BCE negative; centuries -> start year)."""
    out = []
    taken = []

    def add(y, a, b):
        if any(a < e and b > s0 for s0, e in taken):
            return
        taken.append((a, b)); out.append((y, s[a:b]))

    for m in MILL.finditer(s):
        n = int(m.group(1)); bc = (m.group(2) or "").upper().startswith("B")
        add(-(n * 1000) if bc else (n - 1) * 1000 + 1, m.start(), m.end())
    for m in CENT.finditer(s):
        n = int(m.group(1)); bc = (m.group(2) or "").upper().startswith("B")
        if not 1 <= n <= 21:
            continue
        y = -(n * 100) if bc else (n - 1) * 100 + 1
        pre = m.group(0).lower()
        if not bc and ("late" in pre or "end of" in pre or "second half" in pre):
            y += 75
        elif not bc and ("mid" in pre or "middle" in pre):
            y += 50
        elif bc and ("late" in pre or "end of" in pre or "second half" in pre):
            y += 75
        elif bc and ("mid" in pre or "middle" in pre):
            y += 50
        add(y, m.start(), m.end())
    for m in BCE.finditer(s):
        add(-int(m.group(1)), m.start(), m.end())
    for m in AD.finditer(s):
        y = int(m.group(1) or m.group(2))
        if 1 <= y <= 2026:
            add(y, m.start(), m.end())
    for m in YEAR.finditer(s):
        y = int(m.group(1))
        if y <= 2026:
            add(y, m.start(), m.end())
    for m in YEAR3.finditer(s):
        y = int(m.group(1))
        if 300 <= y <= 999:
            add(y, m.start(1), m.end(1))
    return out


def year_label(y, span):
    span = span.strip()
    if re.search(r"centur|millenni|BC|CE|AD", span, re.I):
        return span
    return str(y) if y > 0 else f"{-y} BCE"


def age_from(y):
    if y is None:
        return None
    return REF_YEAR - y if y > 0 else REF_YEAR - y - 1


# ------------------------------------------------------------------ founding
FOUND_VERB = re.compile(r"\b(found(?:ed|ation|ing)|establish(?:ed|ment)|laid (?:out|the foundation)|built the (?:city|town)|"
                        r"settled|came into existence|was built|set up|was developed|was planned|planned city|"
                        r"incorporated as a|grew (?:up )?(?:around|from)|originated|was named)\b", re.I)
NOT_CITY = re.compile(r"\b(universit|college|school|company|corporation|municipal|municipality|committee|council|district|"
                      r"division|cantonment|church|cathedral|railway|factory|mills?\b|hospital|party|bank|newspaper|club|"
                      r"institute|board|mission|society|airport|museum|library|association|police|court|diocese|"
                      r"tehsil|taluk|subdivision|constituency|zila|plant|refinery|port trust|stadium|regiment|press|"
                      r"academy|team|league|union|electricity|post office|province|state of|region)\b", re.I)
ARCH = re.compile(r"\b(excavat|archaeolog|artefact|artifact|remains|neolithic|chalcolithic|harappan|indus valley|"
                  r"palaeolithic|paleolithic|mound|pottery)\w*", re.I)
MUNI_TITLE = re.compile(r"municip|corporation|council|district|division|incorporat|city status|metropolitan|cantonment|"
                        r"town area|nagar|panchayat|committee|notified|declared|upgraded|capital|formation|status|"
                        r"sub-metropolitan|merged|board|tehsil|reorgan|area", re.I)
FOUND_TITLE = re.compile(r"found|settl|establish|origin|built", re.I)


def mentions_city(sent, names):
    s = sent.lower()
    if re.search(r"\b(the|this) (city|town|village|settlement|place|capital|port|fort|cit)\b", s):
        return True
    return any(n and n.lower() in s for n in names)


MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October",
          "November", "December"]


def founding_from_infobox(ib):
    """Infobox established_title/date pairs -> list of candidates (kind founding|municipal)."""
    out = []
    keys = [("established_title", "established_date")] + [(f"established_title{i}", f"established_date{i}") for i in range(1, 8)]
    keys += [("", "founded"), ("", "established"), ("", "foundation"), ("", "founder")]
    for tk, dk in keys:
        dv = ib.get(dk, "")
        if not dv or dk == "founder":
            continue
        title = ib.get(tk, "") if tk else dk
        ys = parse_years(dv)
        if not ys:
            continue
        y, span = min(ys, key=lambda t: t[0])
        kind = "founding"
        if MUNI_TITLE.search(title) and not FOUND_TITLE.search(title):
            kind = "municipal"
        if MUNI_TITLE.search(dv) and not re.search(r"found|settl|as\s+[A-Z]", dv):
            kind = "municipal"
        dv = re.sub(r"\b(\d{4})-(\d{1,2})-(\d{1,2})\b", lambda m: f"{int(m.group(3))} {MONTHS[int(m.group(2))-1]} {m.group(1)}"
                    if 1 <= int(m.group(2)) <= 12 else m.group(0), dv)
        dv = re.sub(r"\b(\d{4})-(\d{1,2})\b(?!-)", lambda m: f"{MONTHS[int(m.group(2))-1]} {m.group(1)}" if 1 <= int(m.group(2)) <= 12 else m.group(0), dv)
        out.append({"year": y, "text": (dv if len(dv) < 90 else year_label(y, span)),
                    "title": title, "kind": kind})
    return out


FOUND_V = r"(?:founded|established|built|settled|laid out|set up|planned|constructed|created|developed|inhabited)"


def founding_regex(names):
    nm = "|".join(re.escape(n) for n in sorted(set(names), key=len, reverse=True) if n)
    subj = rf"(?:{nm}|the (?:present |modern |old |new |original )?(?:city|town|village|settlement|cit(?:y|ies) of \w+))" if nm else \
        r"(?:the (?:present |modern |old |new |original )?(?:city|town|village|settlement))"
    return re.compile(
        rf"\b{subj}\b(?:\s*\([^)]{{0,60}}\))?(?:,[^,.;]{{0,60}},)?\s+(?:was|were|is said to have been|is believed to have been|is thought to have been|"
        rf"had been|was first|was originally|has been)\s+(?:\w+\s+){{0,2}}{FOUND_V}\b"
        rf"|\b(?:founded|established|built|laid the foundations? (?:stone )?of|set up|laid out|planned)\s+(?:a |the )?"
        rf"(?:new |present |modern )?(?:city|town|village|settlement|capital|fort(?:ress)? town)?\s*(?:of |called |named |at )?{subj}\b"
        rf"|\bfoundation of (?:the )?(?:city|town|{nm or 'XXXX'})\b|^(?:Its|The town's|The city's) (?:foundation|founding) |^It was (?:founded|established|built|settled)\b"
        rf"|\b(?:{nm or 'XXXX'})['’]s (?:foundation|founding)\b"
        rf"|\b(?:city|town) (?:was )?(?:founded|established) (?:by|in)\b", re.I)


def founding_from_text(secs, names):
    """Founding sentences + earliest dated mention from lead/etymology/history sections."""
    found, mentions = [], []
    frx = founding_regex(names)
    for head, lvl, body in secs:
        hl = head.lower()
        if not (head == "" or re.search(r"histor|etymolog|origin|founding|ancient|toponym|name", hl)):
            continue
        if re.search(r"demograph|geograph|climate|econom|transport|sport|educat|politic|administ", hl):
            continue
        for s in T.split_sentences(body):
            ys = [(y, sp) for y, sp in parse_years(s) if -4000 <= y <= 2025]
            if not ys:
                continue
            if not mentions_city(s, names):
                continue
            y, sp = min(ys, key=lambda t: t[0])
            rec = {"year": y, "span": sp, "sentence": s, "section": head or "lead",
                   "arch": bool(ARCH.search(s))}
            m = frx.search(s)
            if m and re.search(r"newly (?:formed|created) \w+ district|district headquarters|headquarters of the|capital of the (?:newly )?\w+ district", s, re.I):
                m = None
            if m and not re.search(r"\b(universit|college|school|company|municipal|municipality|corporation|"
                                   r"cantonment|railway|factory|hospital|party|bank|newspaper|club|church|mission|"
                                   r"district|division|tehsil|taluk|headquarter|society|organi[sz]ation|minaret|shrine|"
                                   r"bridge|station|temple|mosque|gurudwara|gurdwara|plant|mill)\w*",
                                   s[max(0, m.start() - 40):m.end() + 40], re.I):
                # year closest to the founding phrase
                ys2 = sorted(ys, key=lambda t: abs(s.find(t[1]) - m.start()))
                rec["year"], rec["span"] = ys2[0]
                found.append(rec)
            mentions.append(dict(rec, year=y, span=sp))
    return found, mentions


MUNI_S = re.compile(r"\b(municipal(?:ity| committee| council| corporation| board)?|paurashava|pourashava|pourashova|"
                    r"town (?:area|committee)|notified area|nagar (?:palika|panchayat|nigam|parishad)|cantonment|upazila|"
                    r"thana|tehsil|taluka?|sub-?division|district headquarters?|town council|urban council|city council)\b", re.I)
MUNI_V = re.compile(r"\b(established|constituted|formed|created|founded|set up|came into existence|upgraded|declared|"
                    r"became|was made|incorporated|granted)\b", re.I)
SKIP_SEC = re.compile(r"climate|demograph|transport|sport|politic|econom|educat|infrastruct|notable|people|personalit|media|"
                      r"health|election|see also|reference|bibliograph|external|weather|population|religion|languag", re.I)


def fallback_dates(secs, names, _loose=True):
    """Last resort for small towns: earliest historical (<=1950) dated sentence about the town anywhere in the
    article (confidence 'first mention'), else the earliest municipal/administrative establishment ('municipal status')."""
    hist, muni, weak = [], [], []
    for head, lvl, body in secs:
        for s in T.split_sentences(body):
            ys = [(y, sp) for y, sp in parse_years(s) if -3000 <= y <= 2025]
            if not ys or not (mentions_city(s, names) or re.search(
                    r"^(?:It|The locality|The area|The municipality|The place)\b|\b(?:the locality|the municipality)\b", s)):
                continue
            if MUNI_S.search(s) and MUNI_V.search(s):
                y, sp = min(ys, key=lambda t: t[0])
                muni.append({"year": y, "text": year_label(y, sp), "source": f"wikipedia_text:{head or 'lead'}",
                             "kind": "municipal_text", "evidence": s, "span": sp})
            elif head and SKIP_SEC.search(head):
                y, sp = min(ys, key=lambda t: t[0])
                if (y <= 1950 and not re.search(r"climate|weather|demograph|population|census|reference|bibliograph|external|see also|election", head, re.I)
                        and not re.search(r"\b(census|population|born|died|birth|death|flood|earthquake|temperature|record)\b", s, re.I)):
                    weak.append({"year": y, "text": f"existed by {year_label(y, sp)}", "source": f"wikipedia_text:{head}",
                                 "kind": "first_mention", "evidence": s, "span": sp, "weak": True})
            elif not (head and SKIP_SEC.search(head)):
                y, sp = min(ys, key=lambda t: t[0])
                if (y <= 1950 or (re.search(r"histor|origin", head or "", re.I) and re.search(r"\b(first|founded|established|settled|constructed|built)\b", s))) and not re.search(r"\b(census|population|flood|earthquake|cyclone|election|elected|"
                                                r"born|died|match|tournament|record(?:ed)? (?:high|low)|temperature)\b", s, re.I):
                    hist.append({"year": y, "text": year_label(y, sp), "source": f"wikipedia_text:{head or 'lead'}",
                                 "kind": "first_mention", "evidence": s, "span": sp, "arch": bool(ARCH.search(s))})
    if hist:
        return min(hist, key=lambda x: x["year"])
    if muni:
        return min(muni, key=lambda x: x["year"])
    if weak:
        return min(weak, key=lambda x: x["year"])
    return None


def secondary_dates(cid, names, alias, pages, secondary):
    """Founding/municipal sentences about the city found in the surrounding admin unit's article."""
    for t in secondary.get(cid, []):
        pg = pages.get(resolve(alias, t))
        if not pg:
            continue
        secs2 = T.sections(T.wikitext_to_text(pg["wikitext"]))
        f2, _ = founding_from_text(secs2, names)
        f2 = [x for x in f2 if any(n.lower() in x["sentence"].lower() for n in names)]
        if f2:
            x = min(f2, key=lambda r: r["year"])
            return {"year": x["year"], "text": year_label(x["year"], x["span"]), "kind": "text_founding",
                    "source": f"wikipedia_text:{resolve(alias, t)}#{x['section']}", "evidence": x["sentence"],
                    "span": x["span"], "arch": x["arch"]}
        muni = []
        for head, lvl, body in secs2:
            for sn in T.split_sentences(body):
                ys = [(y, sp) for y, sp in parse_years(sn) if 1500 <= y <= 2025]
                if ys and MUNI_S.search(sn) and MUNI_V.search(sn) and (
                        any(re.search(r"(?<!District )(?<!district of )\b" + re.escape(n) + r"\b(?! [Dd]istrict| [Dd]ivision)", sn) for n in names) or (re.search(r"Upazila|Tehsil", t) and re.search(
                            r"\b(thana|upazila|tehsil|municipality|paurashava|pourashava)\b", sn, re.I) and not re.search(r"\b[A-Z][a-z]+ (?:was|became) (?:given|made|upgraded)", sn))):
                    y, sp = min(ys, key=lambda r: r[0])
                    muni.append({"year": y, "text": year_label(y, sp), "kind": "municipal_text",
                                 "source": f"wikipedia_text:{resolve(alias, t)}#{head or 'lead'}", "evidence": sn, "span": sp})
        if muni:
            return min(muni, key=lambda r: r["year"])
        hist = []
        for head, lvl, body in secs2:
            if head and not re.search(r"histor|etymolog|origin", head, re.I):
                continue
            for sn in T.split_sentences(body):
                ys = [(y, sp) for y, sp in parse_years(sn) if -3000 <= y <= 1950]
                if ys and any(re.search(r"(?<!District )(?<!district of )\b" + re.escape(n) + r"\b(?! [Dd]istrict| [Dd]ivision| [Tt]ehsil| [Ss]ub-?division)", sn) for n in names):
                    y, sp = min(ys, key=lambda r: r[0])
                    hist.append({"year": y, "text": year_label(y, sp), "kind": "first_mention",
                                 "source": f"wikipedia_text:{resolve(alias, t)}#{head or 'lead'}", "evidence": sn, "span": sp})
        if hist:
            return min(hist, key=lambda r: r["year"])
    return None


def short_context(sent, span, maxlen=110):
    s = re.sub(r"\s+", " ", sent).strip()
    if len(s) <= maxlen:
        return s
    i = s.find(span)
    a = max(0, i - 50); b = min(len(s), a + maxlen)
    return ("…" if a > 0 else "") + s[a:b].strip() + "…"


# ------------------------------------------------------------------ lists / misc
LIST_TPL = re.compile(r"^(?:unbulleted list|ubl|ublist|plainlist|plain list|flatlist|hlist|bulleted list|unbulleted|"
                      r"collapsible list|bulleted|ordered list|enum)$", re.I)


def split_list(raw):
    """Split an infobox list field (raw wikitext) into clean items (list templates parsed properly)."""
    import mwparserfromhell as mw
    if not raw or not raw.strip():
        return []
    raw = re.sub(r"(?s)<ref[^>]*/>|<ref[^>]*>.*?</ref>", "", raw)
    code = mw.parse(raw)
    pieces = []
    for node in code.nodes:
        if isinstance(node, mw.nodes.Template) and LIST_TPL.match(str(node.name).strip()):
            for p in node.params:
                if p.showkey and not str(p.name).strip().isdigit():
                    continue
                pieces += re.split(r"\n\*|\n", str(p.value))
        else:
            pieces.append(str(node))
    joined = []
    buf = "".join(x if isinstance(x, str) else "" for x in [])
    text_parts = []
    for p in pieces:
        text_parts += re.split(r"<br\s*/?>|\n\*|\n|•|;", p)
    out = []
    for p in text_parts:
        t = T.tidy(T.render(p))
        t = re.sub(r"\s*\([^()]*[\u0600-\u06FF\u0900-\u0DFF\u0F00-\u0FFF\u0780-\u07BF][^()]*\)", "", t)
        t = re.sub(r"\s*\((?:lit\.|literally|Sinhala|Urdu|Hindi|Tamil|Bengali)[^()]*\)", "", t)
        for q in re.split(r",\s+(?=[A-Z\"'“])", t):
            q = q.strip(" *,'\"“”‘’;:-")
            q = re.sub(r"^\d+\.\s*", "", q)
            if 2 < len(q) < 80 and not re.match(r"^(?:and|or|the|sources?)$", q, re.I) and "{{" not in q and "[[" not in q:
                out.append(q)
    return out


def num(s):
    if s is None:
        return None
    m = re.search(r"-?\d[\d,]*(?:\.\d+)?", str(s))
    if not m:
        return None
    try:
        return float(m.group(0).replace(",", ""))
    except ValueError:
        return None


def clean_summary(text):
    t = text
    # remove parentheticals with native scripts / pronunciation / language glosses
    for _ in range(3):
        t = re.sub(r"\s*\((?:[^()]*?[؀-ۿऀ-෿ༀ-࿿ހ-޿က-႟][^()]*?|"
                   r"[^()]*?(?:pronounced|pronunciation|IPA|lit\.|listen|Urdu:|Hindi:|Bengali:|Punjabi:|Sindhi:|"
                   r"Pashto:|Nepali:|Sinhala:|Tamil:|Telugu:|Kannada:|Malayalam:|Marathi:|Gujarati:|Odia:|Dzongkha:|"
                   r"Dhivehi:|Assamese:|Sanskrit:|Persian:|ISO:|romani[sz]ed)[^()]*?)\)", "", t)
    t = re.sub(r"\(\s*[;,]?\s*\)", "", t)
    t = re.sub(r"\s+([,.;])", r"\1", t)
    t = re.sub(r"\s{2,}", " ", t)
    return t.strip()


KNOWN = re.compile(r"\b(known for|famous for|renowned for|noted for|famed for|known as the|popularly known as|"
                   r"nicknamed|home to|houses the|headquarters of|is the seat of|major (?:centre|center|hub|producer|"
                   r"exporter|pilgrimage)|largest (?:producer|manufacturer|exporter|market|centre|center)|"
                   r"world heritage|unesco|pilgrimage (?:site|centre|center|destination|town|city)|famous|renowned)\b", re.I)


NICK_Q = re.compile(r"(?:known|called|referred to|nicknamed|dubbed|hailed|described|regarded|famed) as (?:the |a |an )?"
                    r"[\"“‘]([^\"”’]{3,45})[\"”’]")
NICK_W = re.compile(r"(?:known|called|referred to|nicknamed|dubbed|hailed|described) as (?:the |a |an )?((?:[A-Z][\w'’-]+ ){0,3}"
                    r"(?:City|Capital|Town|Valley|Gateway|Hub|Bowl|Paris|Venice|Manchester|Detroit|Oxford|Switzerland|"
                    r"Scotland|Queen|Jewel|Pearl|Garden|Heart|Abode|Cradle|Mecca|Rome|Kashi|Land|Silicon Valley|Paradise)"
                    r"(?: of (?:the )?(?:[A-Z][\w'’-]+ ?){1,4})?)")
NICK_KEY = re.compile(r"\b(City|Capital|Town|Land|Queen|Gateway|Paradise|Heaven|Pearl|Jewel|Garden|Heart|Venice|Paris|"
                      r"Manchester|Detroit|Oxford|Mecca|Rome|Abode|Cradle|Hub|Bowl|Kashi|Valley|Switzerland|Scotland|Silicon)\b")


def text_nicknames(secs, names):
    out = []
    for head, lvl, body in secs:
        if not (head == "" or re.search(r"etymolog|name|cultur|overview|nickname|touris|econom", head, re.I)):
            continue
        for s in T.split_sentences(body):
            if re.search(r"\b(formerly|previously|originally|old name|earlier|historically|was known as|were known as)\b", s, re.I):
                continue
            for rx in (NICK_Q, NICK_W):
                for m in rx.finditer(s):
                    v = m.group(1).strip(" ,.;")
                    if len(v.split()) < 2 or not NICK_KEY.search(v) or any(v.lower() == n.lower() for n in names):
                        continue
                    if v not in out:
                        out.append(v)
    return out[:5]


KF_STRONG = re.compile(r"\b(known for|famous for|renowned for|noted for|famed for|world'?s largest|largest (?:producer|"
                       r"manufacturer|exporter|market|centre|center)|major (?:centre|center|hub|producer|exporter)|"
                       r"world heritage|unesco|home to)\b", re.I)
KF_NEG = re.compile(r"\b(crime|violen|not known|riot|terror|pollut|slum|murder|killed|massacre|ranked (?:among )?the (?:most|least)|"
                    r"poverty|bomb|attack|flood|earthquake|famine|nightlife|night life|refugee)", re.I)


def known_for_items(secs, name, names=None):
    names = names or [name]
    cands = []
    order = 0
    for head, lvl, body in secs:
        hl = head.lower()
        if re.search(r"climate|demograph|geograph|politic|administ|governance|see also|references|further|"
                     r"external|notes|transport|population|neighbou?rhood|wards|notable people|personalit|"
                     r"history|etymolog|bibliograph|gallery|twin|sister", hl):
            continue
        w = 4 if head == "" else (3 if re.search(r"econom|industr|cultur|touris|landmark|attraction|cuisine|religio|"
                                                  r"heritage|art|craft|overview", hl) else 1)
        for s in T.split_sentences(body):
            order += 1
            if not KNOWN.search(s) or len(s) < 30 or KF_NEG.search(s):
                continue
            # narrative history sentences (past tense + year) are history, not 'known for'
            if re.search(r"\b(was|were|had|became)\b", s) and parse_years(s) and not KF_STRONG.search(s):
                continue
            about_city = bool(re.search(r"^(?:It|The city|The town|This city|" + "|".join(re.escape(n) for n in names) + r")\b", s)) \
                or any(n.lower() in s.lower() for n in names) or re.search(r"\bthe (?:city|town)\b", s)
            if not about_city:
                continue
            item = shorten_fact(s, name)
            if item:
                score = w + (3 if KF_STRONG.search(s) else 0) - order / 1000
                cands.append((score, item))
    seen, out = set(), []
    for w, it in sorted(cands, key=lambda x: -x[0]):
        k = re.sub(r"\W+", "", it.lower())[:40]
        if k in seen:
            continue
        seen.add(k); out.append(it)
        if len(out) >= 8:
            break
    return out


def shorten_fact(s, name):
    s = re.sub(r"\s+", " ", s).strip()
    m = re.search(r"\b(?:is|are|was|has been|became)\s+(?:also\s+|particularly\s+|especially\s+|widely\s+|well\s+|world[- ])*"
                  r"(known|famous|renowned|noted|famed) for (.+?)(?:\.$|;|, (?:which|and it|while|whereas|as well as being))", s)
    if m:
        body = m.group(2).strip().rstrip(".")
        if 3 < len(body) < 170:
            return f"{m.group(1).capitalize()} for {body}"
    m = re.search(r"\b(?:is|are) (?:also )?home to (.+?)(?:\.$|;|, (?:which|and it|while))", s)
    if m and len(m.group(1)) < 170:
        return "Home to " + m.group(1).strip().rstrip(".")
    if len(s) <= 200:
        return s.rstrip(".") + "."
    # trim to the clause containing the keyword
    km = KNOWN.search(s)
    parts = re.split(r"(?<=[,;])\s", s)
    acc = ""
    for p in parts:
        if acc and len(acc) + len(p) > 200:
            break
        acc = (acc + " " + p).strip()
        if km and km.start() < len(acc):
            break
    acc = acc.rstrip(",;")
    return acc + ("." if not acc.endswith(".") else "") if 30 < len(acc) <= 210 else None


DANGLING = re.compile(r"^(?:The latter|The former|He|She|They|His|Her|Their|This|These|Those|It|Its|However|Later|"
                      r"Thereafter|After this|After that|Subsequently|Meanwhile|Also|In addition)\b")


def history_paragraph(secs, max_sent=5, max_chars=950):
    hist = [(h, b) for h, l, b in secs if re.match(r"^(?:history|historical|early history|origin)", h, re.I)
            and not re.search(r"demograph|population", h, re.I)]
    if not hist:
        return None
    sents = []
    first = True
    for h, b in hist:
        ss = [s for s in T.split_sentences(b) if 25 < len(s) < 400 and not re.search(r"\bsee also\b|^Main article", s, re.I)]
        if not ss:
            continue
        if len(hist) == 1:
            pick = ss[:max_sent]
        else:
            dated = [s for s in ss if parse_years(s) and not DANGLING.match(s)]
            pick = ([ss[0]] if first and not DANGLING.match(ss[0]) else []) + dated[:1]
        first = False
        sents += [s for s in pick if s not in sents]
    out = []
    seen = set()
    for s in sents:
        key = re.sub(r"\W+", "", s.lower())[-60:]
        if key in seen or any(key in re.sub(r"\W+", "", o.lower()) for o in out):
            continue
        seen.add(key)
        if out and len(" ".join(out + [s])) > max_chars:
            break
        if not out and DANGLING.match(s):
            continue
        out.append(s)
        if len(out) >= max_sent:
            break
    return " ".join(out) if out else None


def pie_languages(wt):
    """Languages from {{Pie chart}} / {{bar box}} templates whose caption mentions language/mother tongue."""
    import mwparserfromhell as mw
    out = []
    try:
        code = mw.parse(wt)
    except Exception:
        return out
    for t in code.filter_templates():
        nm = str(t.name).strip().lower()
        if nm not in ("pie chart", "bar box", "piechart"):
            continue
        cap = " ".join(str(t.get(k).value) for k in ("caption", "title", "label") if t.has(k)).lower()
        if not re.search(r"language|tongue|linguist", cap):
            continue
        vals = {}
        for p in t.params:
            k = str(p.name).strip().lower()
            m = re.match(r"(label|value|bars?|left|right)(\d+)$", k)
            if m:
                vals.setdefault(int(m.group(2)), {})[m.group(1)] = T.tidy(T.render(p.value))
        for i in sorted(vals):
            v = vals[i]
            lab = v.get("label") or v.get("left1") or ""
            if not lab:
                continue
            share = num(v.get("value") or v.get("right") or "")
            lab = re.sub(r"\s*\(.*?\)", "", lab).strip()
            if lab.lower() in ("others", "other", "other languages", "others languages"):
                continue
            out.append({"name": lab, "share": share})
        year = re.search(r"(19|20)\d\d", cap)
        for o in out:
            o["year"] = int(year.group(0)) if year else None
        if out:
            break
    return out


LANG_RE = re.compile(r"\b(" + "|".join(sorted(set(LANGUAGES), key=len, reverse=True)) + r")\b")


def languages_for(wt, ib, secs):
    langs = []
    pie = pie_languages(wt)
    for p in sorted(pie, key=lambda d: -(d["share"] or 0)):
        nm = LANG_CANON.get(p["name"], p["name"])
        if nm not in [x["name"] for x in langs]:
            langs.append({"name": nm, "share_pct": p["share"], "year": p.get("year"), "src": "wikipedia_pie_chart"})
    # infobox official / spoken languages
    for k, v in ib.items():
        if k.startswith("_raw") or not k.startswith("demographics"):
            continue
        tk = k.replace("info", "title")
        if "info" in k and re.search(r"official|spoken|language|regional|native", ib.get(tk, "") + " " + ib.get(
                "demographics_type" + k[len("demographics"):k.index("_")], ""), re.I):
            for m in LANG_RE.finditer(v):
                nm = LANG_CANON.get(m.group(1), m.group(1))
                if nm not in [x["name"] for x in langs]:
                    langs.append({"name": nm, "share_pct": None, "year": None, "src": "wikipedia_infobox"})
    for kk in ("languages", "official_languages", "language"):
        for m in LANG_RE.finditer(ib.get(kk, "")):
            nm = LANG_CANON.get(m.group(1), m.group(1))
            if nm not in [x["name"] for x in langs]:
                langs.append({"name": nm, "share_pct": None, "year": None, "src": "wikipedia_infobox"})
    if len(langs) < 2:
        for head, lvl, body in secs:
            if re.search(r"language|linguist|demograph", head, re.I):
                for s in T.split_sentences(body):
                    if re.search(r"speak|spoken|language|tongue|lingua", s, re.I):
                        for m in LANG_RE.finditer(s):
                            nm = LANG_CANON.get(m.group(1), m.group(1))
                            if nm not in [x["name"] for x in langs] and nm not in ("Sanskrit", "Arabic", "Persian", "Portuguese", "French"):
                                langs.append({"name": nm, "share_pct": None, "year": None, "src": "wikipedia_text"})
    return langs[:10]


DISH_RE = {k: re.compile(r"\b(?:" + "|".join(v) + r")", re.I) for k, v in DISHES.items()}
FOOD_HEAD = re.compile(r"cuisine|food|culinary|dish|sweet|eat", re.I)
FOOD_SENT = re.compile(r"famous|known|popular|speciality|specialty|delicac|renowned|signature|favourite|favorite|"
                       r"street food|cuisine|dish|sweets|eater|restaurant", re.I)


def foods_for(secs):
    found = {}
    for head, lvl, body in secs:
        hl = head.lower()
        fsec = bool(FOOD_HEAD.search(hl))
        csec = fsec or bool(re.search(r"cultur|econom|touris|lead|^$|industr|agricult|market|festiv|lifestyle", hl)) or head == ""
        if not csec:
            continue
        for s in T.split_sentences(body):
            ok_generic = fsec or FOOD_SENT.search(s)
            if not (fsec or FOOD_SENT.search(s) or True):
                continue
            for dish, rx in DISH_RE.items():
                if rx.search(s):
                    if dish in GENERIC_DISHES and not ok_generic:
                        continue
                    if not fsec and not FOOD_SENT.search(s) and dish in GENERIC_DISHES:
                        continue
                    score = (3 if fsec else 1) + (1 if FOOD_SENT.search(s) else 0) + (0 if dish in GENERIC_DISHES else 1)
                    found[dish] = max(found.get(dish, 0), score)
    # drop generic if a specific variant exists
    if any(k.endswith("biryani") and k != "Biryani" for k in found):
        found.pop("Biryani", None)
    if "Kulfi falooda" in found:
        found.pop("Kulfi", None); found.pop("Falooda", None)
    if "Masala dosa" in found or "Neer dosa" in found:
        found.pop("Dosa", None)
    if "Pyaaz kachori" in found or "Mawa kachori" in found:
        found.pop("Kachori", None)
    if "Shorshe ilish" in found:
        found.pop("Hilsa (ilish)", None)
    return [k for k, v in sorted(found.items(), key=lambda kv: -kv[1]) if v >= 2][:8]


LANDMARK_T = re.compile(r"fort|castle|palace|mosque|masjid|temple|mandir|church|cathedral|basilica|gurdwara|shrine|dargah|"
                        r"mausoleum|tomb|stupa|monaster|vihara|dzong|chaitya|museum|art gallery|garden|park\b|monument|"
                        r"memorial|minaret|tower|gate|stepwell|ghat|market|bazaar|square|stadium|cricket ground|zoo|"
                        r"observatory|lake|reservoir|beach|waterfall|cave|archaeological site|heritage|haveli|bridge|"
                        r"library|theatre|theater|landmark|sculpture|statue|pillar|fountain|cemetery|place of worship|"
                        r"tourist attraction|botanical|religious building|religious site|imambara|baradari|chhatri|"
                        r"cenotaph|synagogue|pagoda|jantar mantar|clock|lighthouse|dam\b|island|hill\b|national park|"
                        r"wildlife sanctuary|ruins|city gate|step well|kund|tank\b|sun temple|jain|buddhist|hindu|"
                        r"sufi|madrasa|caravanserai|mahal|building|built structure|architectural|hammam|samadhi|obelisk|ashram|chorten|"
                        r"gompa|dagoba|matha?\b|mutt\b|dharamshala|bagh\b|fortification|citadel|rampart|well\b|baoli|"
                        r"necropolis|cave temple|rock-cut|sanctuary|forest|biosphere|wetland|mangrove|hill station|bay\b|"
                        r"harbou?r|port\b|promenade|esplanade|maidan|clock tower|ghanta ghar|amusement park|aquarium|"
                        r"planetarium|art centre|arts centre|cultural centre|auditorium|opera house|cinema|sports venue|cricket field|"
                        r"ancient city|archaeological|reservoir|pond|lake", re.I)
INSTIT_T = re.compile(r"universit|college|institut|school|academy|hospital|medical|research|polytechnic|madrasa|seminary|"
                      r"library|conservatory|IIT|IIM|AIIMS", re.I)
EXCL_T = re.compile(r"human settlement|city|town|village|neighbo|ward\b|district|division|constituency|tehsil|taluk|"
                    r"mandal|union council|suburb|locality|quarter|census|cantonment|railway station|metro station|"
                    r"bus station|station|river|canal|stream|road|street|highway|company|business|enterprise|"
                    r"organi[sz]ation|bank|newspaper|political party|club|team|electoral|assembly|parliament|police|"
                    r"airport|airline|hotel|shopping mall|residential|housing|sector|township|zone|region|list|"
                    r"administrative|municipal|urban|area\b|gram panchayat|colony|camp|military base|power station|"
                    r"factory|mine|steel plant|refinery|office building|skyscraper|high-rise", re.I)
STRONG_LM = re.compile(r"fort|palace|mosque|temple|church|cathedral|gurdwara|shrine|mausoleum|tomb|stupa|museum|garden|"
                       r"monument|memorial|minaret|ghat|stadium|dzong|monaster|zoo|lake|beach|archaeological|ruins|"
                       r"heritage|bazaar|market|gate|tower|imambara|haveli|mahal|park", re.I)


EVENT_T = re.compile(r"attack|bombing|murder|battle|massacre|riot|earthquake|flood|cyclone|election|accident|disaster|"
                     r"crash|siege|shooting|fire\b|war\b|protest|incident|explosion|stampede|collision|derailment|"
                     r"conflict|operation|terrorist|hijacking|assassination|explosive", re.I)


def classify_item(label, types):
    tl = types or ""
    if EVENT_T.search(tl):
        return None
    if re.match(r"^Q\d+$", label or ""):
        return None
    if INSTIT_T.search(tl) and not re.search(r"mosque|temple|church|shrine|museum", tl, re.I):
        return "institution"
    if STRONG_LM.search(tl):
        return "landmark"
    if EXCL_T.search(tl):
        return None
    if LANDMARK_T.search(tl):
        return "landmark"
    return None


def haversine(lon1, lat1, lon2, lat2):
    lon1, lat1, lon2, lat2 = map(np.radians, (lon1, lat1, lon2, lat2))
    a = np.sin((lat2 - lat1) / 2) ** 2 + np.cos(lat1) * np.cos(lat2) * np.sin((lon2 - lon1) / 2) ** 2
    return 6371 * 2 * np.arcsin(np.sqrt(a))


def around_tables(cities):
    p = RAW / "around_items.parquet"
    if not p.exists():
        return {}, {}
    A = pd.read_parquet(p)
    pt = A["coord"].str.extract(r"Point\(([-\d.eE]+) ([-\d.eE]+)\)").astype(float)
    A["ilon"], A["ilat"] = pt[0], pt[1]
    c = cities.set_index("wikidata")[["lon", "lat", "name"]]
    A = A[A["city"].isin(c.index)].copy()
    A["dist"] = haversine(A["ilon"].values, A["ilat"].values, c.loc[A["city"], "lon"].values, c.loc[A["city"], "lat"].values)
    A["cname"] = c.loc[A["city"], "name"].values
    # assign items fetched for several cities to the nearest one (unless the label names the farther city)
    A["named"] = [str(cn).lower() in str(l).lower() for cn, l in zip(A["cname"], A["itemLabel"])]
    A = A.sort_values(["item", "named", "dist"], ascending=[True, False, True]).drop_duplicates("item")
    A["cls"] = [classify_item(l, t) for l, t in zip(A["itemLabel"], A["types"])]
    A = A[A["cls"].notna()]
    A = A.sort_values(["city", "sl"], ascending=[True, False])
    lm, ins = {}, {}
    for q, g in A.groupby("city"):
        for cls, store, n in (("landmark", lm, 8), ("institution", ins, 8)):
            gg = g[g["cls"] == cls]
            seen, items = set(), []
            for _, r in gg.iterrows():
                k = re.sub(r"\W+", "", r["itemLabel"].lower())
                if k in seen:
                    continue
                seen.add(k)
                items.append({"name": r["itemLabel"], "qid": r["item"], "sitelinks": int(r["sl"]),
                              "type": (r["types"] or "").split("|")[0] or None, "dist_km": round(float(r["dist"]), 1)})
                if len(items) >= n:
                    break
            if items:
                store[q] = items
    return lm, ins


LM_SEC = re.compile(r"touris|landmark|attraction|places? of (?:interest|worship|tourist)|monument|sights|heritage|"
                    r"religious (?:places|sites)|temples|mosques|architecture|notable (?:places|sites)|parks", re.I)
BAD_LINK = re.compile(r"^(?:File|Image|Category|Wikipedia|Template|Help|Portal|wikt|w):|\b(?:district|division|state|province|"
                      r"tehsil|taluk|upazila|constituency|river|india|pakistan|bangladesh|nepal|sri lanka|bhutan|maldives|"
                      r"hinduism|islam|buddhism|jainism|sikhism|christianity|empire|dynasty|kingdom|sultanate|language|"
                      r"railway|airport|highway|national highway|road|list of|century|festival)\b", re.I)


def section_links(wt, city_titles):
    """Wikilinks from tourism/landmark sections of the city article (fallback landmark source)."""
    import mwparserfromhell as mw
    out = []
    try:
        code = mw.parse(wt)
    except Exception:
        return out
    for sec in code.get_sections(levels=[2, 3]):
        hs = sec.filter_headings()
        if not hs or not LM_SEC.search(str(hs[0].title)):
            continue
        for l in sec.filter_wikilinks():
            t = str(l.title).split("#")[0].strip()
            if not t or BAD_LINK.search(t) or t in city_titles or t in out:
                continue
            out.append(t)
    return out[:12]


def born_table():
    p = RAW / "born_people.parquet"
    if not p.exists():
        return {}
    B = pd.read_parquet(p)
    out = {}
    for q, g in B.groupby("city"):
        g = g.sort_values("sl", ascending=False).head(8)
        out[q] = [{"name": r["pLabel"], "qid": r["p"], "desc": r.get("desc") if isinstance(r.get("desc"), str) else None,
                   "born": (int(re.match(r"^\+?(-?\d+)-", str(r["born"])).group(1)) if isinstance(r.get("born"), str) and re.match(r"^\+?-?\d+-", str(r["born"])) else None),
                   "sitelinks": int(r["sl"])} for _, r in g.iterrows() if not re.match(r"^Q\d+$", str(r["pLabel"]))]
    return out


def wp_title_qids(titles):
    """{title: qid} via batched Wikipedia pageprops (cached)."""
    import hashlib
    out = {}
    titles = list(dict.fromkeys(titles))
    for k in range(0, len(titles), 50):
        ch = titles[k:k + 50]
        h = hashlib.md5("|".join(ch).encode()).hexdigest()[:16]
        j = net.get_json("wp_pageprops", f"pp_{h}", net.WP_API, params={
            "action": "query", "format": "json", "formatversion": 2, "redirects": 1, "prop": "pageprops",
            "ppprop": "wikibase_item", "titles": "|".join(ch)})
        q = j.get("query", {})
        al = {a["from"]: a["to"] for a in q.get("normalized", []) + q.get("redirects", [])}
        pg = {p["title"]: (p.get("pageprops") or {}).get("wikibase_item") for p in q.get("pages", [])}
        for t in ch:
            t2 = al.get(t, t); t2 = al.get(t2, t2)
            out[t] = pg.get(t2)
    return out


def expand_curated(curated):
    """Resolve curated pins/titles to {name, qid, ...} records."""
    A = pd.read_parquet(RAW / "around_items.parquet") if (RAW / "around_items.parquet").exists() else pd.DataFrame()
    byq = {} if A.empty else {r["item"]: r for _, r in A.sort_values("sl").iterrows()}
    titles = [t for c in curated.values() for t in c.get("institutions_titles", [])] + \
             [t for c in curated.values() for t, _ in c.get("people_titles", [])]
    tq = wp_title_qids(titles) if titles else {}
    for c in curated.values():
        if c.get("landmarks_pin_qids"):
            c["landmarks_pin"] = []
            for q in c["landmarks_pin_qids"]:
                r = byq.get(q)
                if r is not None:
                    c["landmarks_pin"].append({"name": r["itemLabel"], "qid": q, "sitelinks": int(r["sl"]),
                                               "type": (r["types"] or "").split("|")[0] or None})
        if c.get("institutions_titles"):
            c["institutions"] = [{"name": t, "qid": tq.get(t), "sitelinks": None, "type": "curated"} for t in c["institutions_titles"]]
        if c.get("people_titles"):
            c["notable_people_extra"] = [{"name": t, "qid": tq.get(t), "desc": d, "born": None, "sitelinks": None}
                                         for t, d in c["people_titles"]]
    return curated


# ------------------------------------------------------------------ main
def main():
    cities = pd.read_parquet(H.INTERIM / "cities" / "points_cities.parquet")
    titles = pd.read_csv(RAW / "titles.csv").set_index("id")
    alias, pages, intros = load_pages()
    E = load_entities("city")
    curated = json.loads((HERE / "curated.json").read_text()) if (HERE / "curated.json").exists() else {}
    curated = expand_curated(curated)
    # labels for sister cities
    sis_ids = sorted({c["mainsnak"]["datavalue"]["value"]["id"] for e in E.values() for c in claims(e, "P190")})
    SL = net.wd_entities(sis_ids, props="labels", tag="sister")
    lm_tab, ins_tab = around_tables(cities)
    secondary = {}
    if (RAW / "secondary_titles.csv").exists():
        for _, r in pd.read_csv(RAW / "secondary_titles.csv").iterrows():
            secondary.setdefault(r["key"], []).append(r["title"])
    born = born_table()
    all_titles = set(titles["title"].dropna()) | {resolve(alias, t) for t in titles["title"].dropna()}

    rows, cov = [], []
    for _, c in cities.iterrows():
        cid, q = c["id"], c["wikidata"]
        e = E.get(q, {})
        t = titles.loc[cid, "title"] if cid in titles.index else None
        ft = resolve(alias, t) if isinstance(t, str) else None
        pg = pages.get(ft) if ft else None
        intro = intros.get(ft) if ft else None
        wt = pg["wikitext"] if pg else ""
        ib = T.infobox(wt) if wt else {}
        text = T.wikitext_to_text(wt) if wt else ""
        secs = T.sections(text) if text else []
        names = list({c["name"], (ft or "").split(",")[0].split(" (")[0],
                      *(str(c["alt_names"]).split(";") if isinstance(c["alt_names"], str) else [])} - {""})
        names = [n.strip() for n in names if n and len(n.strip()) > 2]
        names += [p.strip() for n in list(names) for p in re.split(r"[-–&/]| and ", n) if len(p.strip()) > 3 and p.strip() not in names]
        cur = curated.get(cid, {})
        rec = {"key": cid, "name": c["name"], "country": c["country"], "wikidata": q,
               "wiki_title": ft, "wiki_url": (pg or {}).get("url") or (
                   "https://en.wikipedia.org/wiki/" + ft.replace(" ", "_") if ft else None),
               "wiki_revid": (pg or {}).get("revid"), "text_license": "CC BY-SA 4.0" if ft else None}

        # ---- summary
        summ = None
        if intro:
            summ = T.first_sentences(clean_summary(intro), 4, 650)
            if len(T.split_sentences(summ)) < 2:
                summ = T.first_sentences(clean_summary(intro), 3, 900)
        elif secs:
            summ = T.first_sentences(clean_summary(secs[0][2]), 3, 650)
        if not summ:
            d = ((e.get("descriptions") or {}).get("en") or {}).get("value")
            summ = f"{c['name']} is a {d}." if d else None
            rec["summary_source"] = "wikidata_description" if d else None
        else:
            rec["summary_source"] = "wikipedia_lead"
        rec["summary"] = cur.get("summary", summ)

        # ---- founding
        cands = []
        for f in founding_from_infobox(ib):
            cands.append({"year": f["year"], "text": f["text"], "source": f"wikipedia_infobox:{f['title'] or 'established'}",
                          "kind": f["kind"], "evidence": f"{f['title']}: {f['text']}"})
        for cl in claims(e, "P571"):
            y, pr = wd_time(cl["mainsnak"]["datavalue"]["value"])
            cands.append({"year": wd_century_year(y, pr), "text": fmt_wd_time(y, pr), "source": "wikidata:P571",
                          "kind": "wd_inception", "evidence": "Wikidata inception (P571)"})
            break
        p1249 = None
        for cl in claims(e, "P1249"):
            y, pr = wd_time(cl["mainsnak"]["datavalue"]["value"])
            p1249 = {"year": wd_century_year(y, pr), "text": fmt_wd_time(y, pr), "source": "wikidata:P1249",
                     "kind": "first_record", "evidence": "Wikidata earliest written record (P1249)"}
            break
        fsent, ment = founding_from_text(secs, names)
        for f in fsent:
            cands.append({"year": f["year"], "text": year_label(f["year"], f["span"]),
                          "source": f"wikipedia_text:{f['section']}", "kind": "text_founding",
                          "evidence": f["sentence"], "arch": f["arch"], "span": f["span"]})
        ment = [r for r in ment if r["year"] <= 1950]
        earliest = min(ment, key=lambda r: r["year"]) if ment else None

        chosen, conf = None, None
        if cur.get("founded_year") is not None:
            chosen = {"year": cur["founded_year"], "text": cur["founded_text"], "source": cur.get("founded_source", "curated"),
                      "evidence": cur.get("founded_evidence")}
            conf = cur.get("confidence")
        else:
            ib_found = [x for x in cands if x["kind"] == "founding"]
            wd_inc = [x for x in cands if x["kind"] == "wd_inception"]
            tx = [x for x in cands if x["kind"] == "text_founding"]
            pool = ib_found + wd_inc + tx
            pool = [x for x in pool if -3500 <= x["year"] <= 2025]
            if pool:
                chosen = min(pool, key=lambda x: x["year"])
                # a text-derived founding much earlier than an infobox/WD founding needs a city-specific verb
                if chosen["kind"] == "text_founding" and (ib_found or wd_inc):
                    ref = min(x["year"] for x in ib_found + wd_inc)
                    if ref - chosen["year"] > 1500 and not re.search(r"found|establish", chosen["evidence"], re.I):
                        chosen = min(ib_found + wd_inc, key=lambda x: x["year"])
            if (chosen is not None and chosen["kind"] in ("founding", "wd_inception") and chosen["year"] >= 1800
                    and earliest and chosen["year"] - earliest["year"] >= 150
                    and not re.search(r"found|settl|planned|new town|new city", str(chosen.get("evidence")), re.I)):
                chosen = {"year": earliest["year"], "text": year_label(earliest["year"], earliest["span"]),
                          "source": f"wikipedia_text:{earliest['section']}", "kind": "first_mention",
                          "evidence": earliest["sentence"], "arch": earliest["arch"], "span": earliest["span"],
                          "note": f"infobox/Wikidata date {cands and min(x['year'] for x in cands if x['kind'] in ('founding','wd_inception'))} looks like a municipal/administrative date"}
            if chosen is None and p1249:
                chosen = p1249
            if chosen is None and earliest:
                chosen = {"year": earliest["year"], "text": year_label(earliest["year"], earliest["span"]),
                          "source": f"wikipedia_text:{earliest['section']}", "kind": "first_mention",
                          "evidence": earliest["sentence"], "arch": earliest["arch"]}
            if chosen is None:
                muni = [x for x in cands if x["kind"] == "municipal"]
                if muni:
                    chosen = min(muni, key=lambda x: x["year"])
            if chosen is None:
                chosen = fallback_dates(secs, names)
            if chosen is None:
                chosen = secondary_dates(cid, names, alias, pages, secondary)
            if chosen is not None:
                k = chosen.get("kind")
                ev = chosen.get("evidence") or ""
                if chosen.get("arch") or (ARCH.search(ev) and chosen["year"] < 0):
                    conf = "archaeological"
                elif k in ("first_mention", "first_record"):
                    conf = "first mention"
                elif chosen["year"] >= 1900 and re.search(r"planned|new capital|purpose-built|designed by|master plan", ev + " " + (rec["summary"] or ""), re.I):
                    conf = "modern planned city"
                elif k in ("municipal", "municipal_text"):
                    conf = "municipal status"
                else:
                    conf = "documented founding"
                if k == "text_founding":
                    chosen["text"] = f"{chosen['text']} — " + short_context(ev, chosen.get("span", ""), 120)
                elif k == "first_mention" and chosen.get("weak"):
                    chosen["text"] = f"{chosen['text']} (earliest dated reference in the article) — " + short_context(ev, chosen.get("span", ""), 110)
                elif k == "first_mention":
                    chosen["text"] = f"first dated reference {chosen['text']} — " + short_context(ev, chosen.get("span", ""), 110)
                elif k == "municipal":
                    chosen["text"] = f"{chosen['text']} ({chosen['evidence'].split(':')[0]})"
                elif k == "municipal_text":
                    chosen["text"] = f"{chosen['text']} (municipal/administrative status) — " + short_context(ev, chosen.get("span", ""), 110)
        rec["founded_year"] = int(chosen["year"]) if chosen else None
        rec["founded_text"] = chosen["text"] if chosen else None
        rec["founded_source"] = chosen["source"] if chosen else None
        rec["founded_evidence"] = (chosen.get("evidence") or None) if chosen else None
        rec["confidence"] = conf
        rec["age_years"] = age_from(rec["founded_year"])
        fm = [x for x in ([p1249] if p1249 else []) + ([{"year": earliest["year"], "text": year_label(earliest["year"], earliest["span"]),
                                                          "source": f"wikipedia_text:{earliest['section']}"}] if earliest else [])]
        fm = min(fm, key=lambda x: x["year"]) if fm else None
        rec["first_mention_year"] = int(fm["year"]) if fm else None
        rec["first_mention_text"] = fm["text"] if fm else None
        rec["founding_candidates"] = json.dumps([{k: v for k, v in x.items() if k in ("year", "text", "source", "kind")}
                                                 for x in cands][:12], ensure_ascii=False)

        # ---- nicknames
        nick = []
        for cl in claims(e, "P1449"):
            v = cl["mainsnak"]["datavalue"]["value"]
            if v.get("language") == "en":
                nick.append(v["text"])
        for k in ("nickname", "nicknames", "nickname(s)", "other_name"):
            if k == "other_name":
                continue
            nick += split_list(ib.get("_raw_" + k, ""))
        nick = cur.get("nicknames", []) + nick + text_nicknames(secs, names)
        nick = [re.sub(r"^The\s+", "", x).strip() for x in nick if x.count("(") == x.count(")") and len(x) > 3
                and not re.match(r"^(?:UNESCO|by|and|or)$", x, re.I)]
        seen = set(); nick = [x for x in nick if not (x.lower() in seen or seen.add(x.lower()))]
        nick = [x for x in nick if not any(x.lower() != y.lower() and x.lower() in y.lower() for y in nick)]
        rec["nicknames"] = json.dumps(nick[:8], ensure_ascii=False)

        # ---- known_for, history, languages, food
        kf = cur.get("known_for") or known_for_items(secs, c["name"], names)
        rec["known_for"] = json.dumps(kf, ensure_ascii=False)
        rec["history"] = cur.get("history") or history_paragraph(secs)
        langs = languages_for(wt, ib, secs) if wt else []
        if cur.get("languages"):
            langs = [{"name": n, "share_pct": None, "year": None, "src": "curated"} for n in cur["languages"]] + \
                    [l for l in langs if l["name"] not in cur["languages"]]
        rec["languages"] = json.dumps([l["name"] for l in langs], ensure_ascii=False)
        rec["languages_detail"] = json.dumps(langs, ensure_ascii=False)
        food = foods_for(secs)
        if cur.get("famous_food"):
            food = cur["famous_food"] + [f for f in food if f not in cur["famous_food"]]
        rec["famous_food"] = json.dumps(food[:10], ensure_ascii=False)

        # ---- landmarks / institutions / people
        lms = lm_tab.get(q, [])
        if len(lms) < 3 and wt:
            extra = [t for t in section_links(wt, all_titles) if t not in {x["name"] for x in lms}]
            lms = lms + [{"name": t, "qid": None, "sitelinks": None, "type": "article section link", "_title": t}
                         for t in extra[:8 - len(lms)]]
        if cur.get("landmarks_pin"):
            pinned = [x for x in cur["landmarks_pin"]]
            lms = pinned + [x for x in lms if x["qid"] not in {p.get("qid") for p in pinned}]
        pend = [x["_title"] for x in lms if x.get("_title")]
        if pend:
            tq = wp_title_qids(pend)
            for x in lms:
                if x.get("_title"):
                    x["qid"] = tq.get(x.pop("_title"))
            lms = [x for x in lms if x.get("qid") or x.get("type") != "article section link"]
        rec["landmarks"] = json.dumps(lms[:max(8, len(cur.get("landmarks_pin", [])))], ensure_ascii=False)
        ins = ins_tab.get(q, [])
        if cur.get("institutions"):
            ins = cur["institutions"] + [x for x in ins if x["name"] not in {i["name"] for i in cur["institutions"]}]
        rec["institutions"] = json.dumps(ins[:10], ensure_ascii=False)
        ppl = born.get(q, [])
        if cur.get("notable_people_extra"):
            ppl = cur["notable_people_extra"] + [p for p in ppl if p["name"] not in {x["name"] for x in cur["notable_people_extra"]}]
        rec["notable_people_extra"] = json.dumps(ppl[:max(12, len(cur.get("notable_people_extra", [])))], ensure_ascii=False)

        # ---- sister cities / numbers / demonym
        sis = []
        for cl in claims(e, "P190"):
            sid = cl["mainsnak"]["datavalue"]["value"]["id"]
            lab = ((SL.get(sid, {}).get("labels") or {}).get("en") or {}).get("value")
            if lab and lab not in sis:
                sis.append(lab)
        rec["sister_cities"] = json.dumps(sis, ensure_ascii=False)
        elev = num(ib.get("elevation_m")); esrc = "wikipedia_infobox" if elev is not None else None
        if elev is None:
            for cl in claims(e, "P2044"):
                v = cl["mainsnak"]["datavalue"]["value"]; a = float(v["amount"])
                elev = a * 0.3048 if v["unit"].endswith("Q3710") else a; esrc = "wikidata:P2044"; break
        rec["elevation_m"] = round(elev, 1) if elev is not None and -50 < elev < 6000 else None
        rec["elevation_source"] = esrc if rec["elevation_m"] is not None else None
        area = num(ib.get("area_total_km2")); asrc = "wikipedia_infobox:area_total_km2" if area else None
        if not area:
            for cl in claims(e, "P2046"):
                v = cl["mainsnak"]["datavalue"]["value"]; a = float(v["amount"]); u = v["unit"].rsplit("/", 1)[-1]
                conv = {"Q712226": 1, "Q35852": 0.01, "Q232291": 2.58999, "Q81292": 0.0040468564, "Q25343": 1e-6}
                if u in conv:
                    area = a * conv[u]; asrc = "wikidata:P2046"; break
        rec["area_km2"] = round(area, 2) if area and area > 0 else None
        rec["area_source"] = asrc if rec["area_km2"] else None
        dem = ib.get("population_demonym") or ib.get("demonym") or None
        if dem:
            dem = re.sub(r"\s*\(.*?\)", "", dem).strip(" ,;") or None
        if not dem:
            for cl in claims(e, "P1549"):
                v = cl["mainsnak"]["datavalue"]["value"]
                if v.get("language") == "en":
                    dem = v["text"]; break
        rec["demonym"] = cur.get("demonym", dem)
        # ---- Lahore-style rich fields (null for others unless curated)
        for k in ("history_long", "culture_text", "fun_facts"):
            v = cur.get(k)
            rec[k] = json.dumps(v, ensure_ascii=False) if isinstance(v, list) else v
        rec["curated_fields"] = json.dumps(sorted(k for k in cur if not k.startswith("_") and not k.endswith(("_titles", "_qids"))))
        rec["sources"] = json.dumps(["wikipedia_en"] * bool(ft) + ["wikidata"] + (["curated_cityinfo"] if cur else []))
        rows.append(rec)

    df = pd.DataFrame(rows)
    # never write empty strings / empty JSON lists / NaN as values: use nulls instead
    for col in df.columns:
        if df[col].dtype == object or pd.api.types.is_string_dtype(df[col]):
            df[col] = df[col].map(lambda v: None if (v is None or (isinstance(v, float) and np.isnan(v))
                                                     or (isinstance(v, str) and v.strip() in ("", "[]", "{}", "null", "nan")))
                                  else v).astype(object)
    for col in ("founded_year", "age_years", "first_mention_year", "wiki_revid"):
        df[col] = df[col].astype("Int64")
    df.to_parquet(OUT / "city_info.parquet", index=False)
    print("rows", len(df))
    def has(col):
        s = df[col]
        if s.dropna().astype(str).str.startswith("[").all() and s.notna().any():
            return s.fillna("[]").map(lambda x: len(json.loads(x)) > 0)
        return s.notna()
    for col in ("summary", "founded_year", "nicknames", "known_for", "landmarks", "history", "languages",
                "famous_food", "institutions", "notable_people_extra", "sister_cities", "elevation_m", "area_km2", "demonym"):
        print(f"{col:22s} {has(col).sum():4d} / {len(df)}")
    print(df["confidence"].value_counts(dropna=False))


if __name__ == "__main__":
    main()
