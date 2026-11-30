"""national_symbols.json — natural national / state / provincial symbols (animal, bird, flower,
tree, fruit, aquatic & heritage animal, fish, reptile, butterfly ...) for the 7 countries,
Indian states/UTs and Pakistani provinces/territories, parsed from en.wikipedia:

* "National symbols of <country>" pages (tables for India, Pakistan, Sri Lanka, Maldives; prose
  sentences for Bangladesh, Nepal, Bhutan, matched with regular expressions)
* "List of Indian state symbols" (one table per state/UT under its heading)
* "List of animals representing first-level administrative country subdivisions" (Pakistan
  provincial animal + bird) and the Punjab / Sindh province articles (prose).
Wikidata P2238 (official symbol) was checked but is almost empty for the region.
"""
from __future__ import annotations

import datetime as dt
import re
import sys
from pathlib import Path

from bs4 import BeautifulSoup

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import OUT, qid, sparql, wiki_html, write_json  # noqa: E402

NAT = re.compile(r"\b(animal|bird|flower|tree|fruit|aquatic|fish|reptile|butterfly|mammal|insect|amphibian)\b", re.I)
BINOM = re.compile(r"^[A-Z][a-z]+(?: [a-z×][a-z\-]+){1,2}$")
COUNTRY_PAGES = {"India": ("IND", "National symbols of India"), "Pakistan": ("PAK", "National symbols of Pakistan"),
                 "Bangladesh": ("BGD", "National symbols of Bangladesh"), "Nepal": ("NPL", "National symbols of Nepal"),
                 "Bhutan": ("BTN", "National symbols of Bhutan"), "Sri Lanka": ("LKA", "National symbols of Sri Lanka"),
                 "Maldives": ("MDV", "National symbols of the Maldives")}


def url(title):
    return "https://en.wikipedia.org/wiki/" + title.replace(" ", "_")


def soup_of(title):
    html, _ = wiki_html(title)
    s = BeautifulSoup(html, "lxml")
    for sup in s.find_all("sup"):
        sup.decompose()
    for st in s.find_all(["style", "script"]):
        st.decompose()
    return s


def norm_type(label):
    l = label.lower()
    if "heritage" in l and "animal" in l:
        return "heritage_animal"
    if "aquatic" in l:
        return "aquatic_animal"
    m = NAT.search(l)
    return m.group(1).lower() if m else None


def cell_value(td):
    sci = None
    for i in td.find_all("i"):
        t = i.get_text(" ", strip=True)
        if BINOM.match(t):
            sci = t
            break
    name = None
    from_link = False
    for a in td.find_all("a"):
        h = a.get("href", "")
        t = a.get_text(" ", strip=True)
        if ("/wiki/" in h or h.startswith("./")) and ":" not in h.split("/")[-1] and t and not BINOM.match(t):
            name = t
            from_link = True
            break
    raw = re.sub(r"\s+", " ", td.get_text(" ", strip=True))
    if not name:
        name = re.split(r"\s*[\(\[]", raw)[0]
        name = re.split(r"[^\x00-\x7F’‘é]", name)[0].strip() or raw[:60]
    if not sci:
        m = re.search(r"\(\s*([A-Z][a-z]+ [a-z×][a-z\-]+(?: [a-z\-]+)?)\s*\)", raw)
        sci = m.group(1) if m else None
    m = re.match(r"^(.*?\S)\s+([A-Z][a-z]+ [a-z][a-z\-]+(?: [a-z][a-z\-]+)?)$", name)
    if m and not sci and not from_link:
        name, sci = m.group(1), m.group(2)
    elif sci and name.endswith(" " + sci):
        name = name[: -len(sci) - 1]
    return name.strip(" ,;/"), sci, raw


def table_symbols(soup, by_heading=False):
    out, head = [], None
    body = soup.find("div", class_="mw-parser-output") or soup
    for el in body.find_all(["h2", "h3", "h4", "table"]):
        if el.name != "table":
            head = re.sub(r"\s*\[\s*edit\s*\]\s*", "", el.get_text(" ", strip=True))
            continue
        if "wikitable" not in " ".join(el.get("class", [])):
            continue
        for tr in el.find_all("tr"):
            cells = tr.find_all(["th", "td"])
            if len(cells) < 2:
                continue
            label = cells[0].get_text(" ", strip=True)
            typ = norm_type(label)
            if not typ or len(label) > 45:
                continue
            name, sci, raw = cell_value(cells[1])
            notes = cells[-1].get_text(" ", strip=True)[:300] if len(cells) >= 4 else None
            out.append(dict(entity=head if by_heading else None, type=typ, label=label, value=name, scientific=sci,
                            raw=raw[:200], notes=notes, section=head))
    return out


T = r"(?P<t>animal|bird|flower|tree|fruit|fish)"
V = r"(?P<v>[A-Za-z][\w'\- ]{1,40}?)"
SCI = r"\(\s*(?:[^()]*?\s)?(?P<s>[A-Z][a-z]+ [a-z]+(?: [a-z]+)?)\s*\)"
PROSE = [
    r"The national " + T + r"(?: of \w+)? is (?:the )?" + V + r"\s*" + SCI,
    r"The " + V + r"\s*" + SCI + r",? is (?:regarded as )?the national " + T,
    r"The " + V + r"\s*\([^()]*\)[^.()]{0,60}?" + SCI + r",? is the national " + T,
    r"\b" + V + r"\s*" + SCI + r" as the national " + T,
    r"The national " + T + r"(?: of \w+)? is (?:the )?" + V + r"\s*[.;]",
    r"The " + V + r" is the national " + T,
    r"(?:declared )?(?:the )?(?P<v>cow) as (?:its|the) national (?P<t>animal)",
]


def prose_symbols(soup):
    body = soup.find("div", class_="mw-parser-output") or soup
    kill = [tb for tb in body.find_all("table") if re.search(r"navbox|sidebar", " ".join(tb.get("class", [])))]
    for tb in kill:
        if tb.attrs is not None:
            tb.extract()
    txt = re.sub(r"\s+", " ", body.get_text(" ", strip=True))
    found = {}
    for pat in PROSE:
        for m in re.finditer(pat, txt):
            t = m.group("t").lower()
            v = m.group("v").strip()
            v = re.sub(r"^(?:the|its|is) ", "", v, flags=re.I)
            if t in found or len(v) > 40 or v.lower().startswith(("country", "national", "and ")):
                continue
            s = m.groupdict().get("s")
            ctx = txt[max(0, m.start() - 20): m.end() + 60]
            found[t] = dict(type=t, label=f"National {t}", value=v[0].upper() + v[1:], scientific=s, raw=ctx[:200],
                            notes=("described as 'regarded as' national " + t) if "regarded as" in ctx else None)
    return list(found.values())


def pakistan_provinces():
    title = "List of animals representing first-level administrative country subdivisions"
    soup = soup_of(title)
    body = soup.find("div", class_="mw-parser-output") or soup
    out = []
    started = False
    for el in body.find_all(["h2", "h3", "table"]):
        if el.name != "table":
            started = el.get_text(" ", strip=True).startswith("Pakistan")
            continue
        if not started:
            continue
        for tr in el.find_all("tr"):
            c = tr.find_all(["th", "td"])
            if len(c) < 2 or c[0].name != "td":
                continue
            ent = c[0].get_text(" ", strip=True)
            if ent in ("Pakistan",):
                continue
            names = [a.get_text(" ", strip=True) for a in c[1].find_all("a")
                     if a.get_text(strip=True) and ":" not in a.get("href", "").split("/")[-1]]
            raw = c[1].get_text(" | ", strip=True)
            if len(names) >= 2:
                out.append((ent, "animal", "Provincial animal", names[0], raw))
                out.append((ent, "bird", "Provincial bird", names[1], raw))
    recs = {}
    for ent, typ, label, v, raw in out:
        ent = {"The Punjab": "Punjab (Pakistan)", "Gilgit–Baltistan": "Gilgit-Baltistan"}.get(ent, ent)
        recs.setdefault(ent, []).append(dict(type=typ, label=label, value=v, scientific=None, raw=raw[:200], notes=None,
                                             source_url=url(title), source="wikipedia_symbols"))
    # prose in province articles (provincial tree etc.)
    for ent, page in (("Sindh", "Sindh"), ("Punjab (Pakistan)", "Punjab, Pakistan")):
        s = soup_of(page)
        txt = re.sub(r"\s+", " ", s.get_text(" ", strip=True))
        for m in re.finditer(r"([A-Z][\w']+ [\w']+) ,? (?:is )?the provincial (animal|bird|tree|flower)", txt):
            v, t = m.group(1).strip(), m.group(2)
            if any(x["type"] == t and x["value"].lower() == v.lower() for x in recs.get(ent, [])):
                continue
            prev = [x for x in recs.get(ent, []) if x["type"] == t]
            note = None
            if prev:
                note = f"conflicts with '{prev[0]['value']}' in the subdivision-animals list"
            recs.setdefault(ent, []).append(dict(type=t, label=f"Provincial {t}", value=v, scientific=None,
                                                 raw=txt[m.start(): m.end() + 40][:200], notes=note,
                                                 source_url=url(page), source="wikipedia_symbols"))
    return recs


def main():
    ents = []
    for cname, (iso, page) in COUNTRY_PAGES.items():
        s = soup_of(page)
        syms = [x for x in table_symbols(s) if x["section"] is None or "unofficial" not in (x["section"] or "").lower()
                or True]
        if not syms:
            syms = prose_symbols(s)
        clean = []
        seen = set()
        for x in syms:
            k = (x["type"], x["value"])
            if k in seen:
                continue
            seen.add(k)
            x.pop("entity", None)
            sec = x.pop("section", None)
            x["official"] = not (sec and "unofficial" in sec.lower()) and not (x.get("notes") or "").startswith("described as")
            x["source_url"] = url(page)
            x["source"] = "wikipedia_symbols"
            clean.append(x)
        ents.append(dict(name=cname, level="country", country=iso, symbols=clean))
    # Indian states / UTs
    page = "List of Indian state symbols"
    st = {}
    soup = soup_of(page)
    body = soup.find("div", class_="mw-parser-output") or soup
    mains = {}
    for hn in body.find_all("div", class_="hatnote"):
        if "Main article" in hn.get_text():
            hd = hn.find_previous(["h2", "h3"])
            a = hn.find("a")
            if hd and a:
                mains[re.sub(r"\s*\[\s*edit\s*\]\s*", "", hd.get_text(" ", strip=True))] = a.get("title")
    rows = table_symbols(soup, by_heading=True)
    have = {x["entity"] for x in rows}
    for ent, sub in mains.items():
        if ent not in have and sub:
            try:
                sub_rows = table_symbols(soup_of(sub))
            except RuntimeError as e:
                print("  could not fetch", sub, e)
                continue
            for x in sub_rows:
                x["entity"] = ent
                x["sub_page"] = sub
            rows += sub_rows
            print("  followed", ent, "->", sub, len(sub_rows))
    for x in rows:
        sub = x.pop("sub_page", None)
        e = x.pop("entity")
        if not e or e.lower() in ("contents", "references", "see also", "notes"):
            continue
        x.pop("section", None)
        x["official"] = True
        x["source_url"] = url(sub or page)
        x["source"] = "wikipedia_symbols"
        if (x["type"], x["value"]) not in {(y["type"], y["value"]) for y in st.get(e, [])}:
            st.setdefault(e, []).append(x)
    for e, syms in st.items():
        ents.append(dict(name=e, level="state", country="IND", symbols=syms))
    for e, syms in pakistan_provinces().items():
        for x in syms:
            x["official"] = True
        ents.append(dict(name=e, level="province", country="PAK", symbols=syms))
    # validate scientific names against Wikidata (P225) and add English common names
    scis = sorted({x["scientific"] for e in ents for x in e["symbols"] if x.get("scientific")})
    found = {}
    for i in range(0, len(scis), 100):
        vals = " ".join('"' + v.replace('"', "") + '"' for v in scis[i:i + 100])
        for r in sparql(f"""SELECT ?t ?name ?lab ?wt ?sl WHERE {{ VALUES ?name {{ {vals} }} ?t wdt:P225 ?name ;
               wikibase:sitelinks ?sl . OPTIONAL {{ ?t rdfs:label ?lab FILTER(lang(?lab)='en') }}
               OPTIONAL {{ ?a schema:about ?t ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?wt }} }}"""):
            n = r["name"]
            lab = r.get("lab")
            wt = r.get("wt")
            if (not lab or lab == n) and wt and wt != n:
                lab = wt
            if n not in found or int(r["sl"]) > found[n][2]:
                found[n] = (qid(r["t"]), lab, int(r["sl"]))
    for e in ents:
        for x in e["symbols"]:
            sc = x.get("scientific")
            if sc and sc in found:
                x["taxon_wikidata"], lab = found[sc][0], found[sc][1]
                x["common_name_en"] = lab if lab and lab != sc else None
            else:
                x["taxon_wikidata"], x["common_name_en"] = None, None
                if sc:
                    x["scientific"] = None   # not a valid taxon name (parse artefact)
            if not re.search(r"[A-Za-z]", x["value"] or ""):
                x["value_local"], x["value"] = x["value"], x.get("common_name_en") or x.get("scientific") or x["value"]
    write_json(OUT / "national_symbols.json", {"generated": dt.date.today().isoformat(),
                                              "note": "Natural symbols only (animals, birds, plants, fish...). Values as given by the cited Wikipedia page; 'official' is False for symbols the page lists as unofficial or 'regarded as'.",
                                              "entities": ents})
    for e in ents:
        print(f"{e['level']:8s} {e['name'][:28]:28s}", "; ".join(f"{x['type']}={x['value']}" for x in e["symbols"])[:230])
    print(len(ents), "entities", sum(len(e["symbols"]) for e in ents), "symbols")


if __name__ == "__main__":
    main()
