"""Major rivers of South Asia (+ edge rivers) -> data/interim/nature/rivers.json

Numbers: Wikipedia infobox (length, basin size, mean discharge at mouth) as primary because it
is the curated, cited figure readers see; Wikidata (P2043 length, P2053 watershed area,
P2225 discharge, P885 origin, P403 mouth, P17 country) as fallback/cross-check.
Cultural / context notes are short hand-written summaries of the linked Wikipedia article.
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

from bs4 import BeautifulSoup

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import H, OUT, sparql, wiki_html, wiki_title_to_qid, write_json  # noqa: E402

RIVERS = [
    # key, display name, wikipedia title, other names, note (cultural/context)
    ("indus", "Indus", "Indus River", ["Sindhu", "Sengge Tsangpo"],
     "Cradle of the Indus Valley (Harappan) civilisation; gave its name to India and Hindustan; lifeline of Pakistan's irrigation via the 1960 Indus Waters Treaty system."),
    ("ganges", "Ganges", "Ganges", ["Ganga", "Padma (in Bangladesh)"],
     "Holiest river of Hinduism, worshipped as the goddess Ganga; Varanasi, Prayagraj and Haridwar stand on its banks; its basin is among the most densely populated on Earth."),
    ("brahmaputra", "Brahmaputra", "Brahmaputra River", ["Yarlung Tsangpo", "Siang", "Jamuna (in Bangladesh)"],
     "Rises near Mount Kailash as the Yarlung Tsangpo, cuts the world's deepest canyon around Namcha Barwa, braids across Assam (Majuli river island) and joins the Ganges in Bangladesh."),
    ("yarlung_tsangpo", "Yarlung Tsangpo", "Yarlung Tsangpo", ["Brahmaputra (upper course)"],
     "The upper Brahmaputra across southern Tibet; its Great Bend gorge through the eastern Himalaya is one of the deepest canyons on Earth."),
    ("jamuna", "Jamuna", "Jamuna River (Bangladesh)", ["Brahmaputra (lower course)"],
     "The Brahmaputra's main channel in Bangladesh; one of the world's widest braided rivers, crossed by the Bangabandhu (Jamuna) Bridge."),
    ("padma", "Padma", "Padma River", ["Ganges (in Bangladesh)"],
     "The Ganges' main distributary in Bangladesh; the Padma Bridge (2022) is the country's largest infrastructure project."),
    ("meghna", "Meghna", "Meghna River", [],
     "Collects the combined Ganges-Brahmaputra flow and the Surma-Barak rivers and empties into the Bay of Bengal through a vast estuary."),
    ("hooghly", "Hooghly", "Hooghly River", ["Bhagirathi-Hooghly"],
     "Western distributary of the Ganges on which Kolkata and Haora stand; historic gateway of the East India Company."),
    ("yamuna", "Yamuna", "Yamuna", ["Jamuna"],
     "Longest tributary of the Ganges; flows past Delhi, Mathura and Agra (Taj Mahal) and meets the Ganges at the Triveni Sangam, Prayagraj."),
    ("chambal", "Chambal", "Chambal River", [],
     "Ravine-cut tributary of the Yamuna; the National Chambal Sanctuary is a stronghold of the gharial and Ganges river dolphin."),
    ("son", "Son", "Son River", ["Sone"], "Large southern tributary of the Ganges draining the Vindhya and Kaimur hills."),
    ("ghaghara", "Ghaghara (Karnali)", "Ghaghara", ["Karnali", "Sarayu"],
     "Rises near Lake Manasarovar as the Karnali, Nepal's longest river; joins the Ganges in Bihar. Ayodhya stands on its Sarayu reach."),
    ("gandaki", "Gandaki (Narayani)", "Gandaki River", ["Narayani", "Kali Gandaki"],
     "The Kali Gandaki gorge between Dhaulagiri and Annapurna is among the deepest on Earth; shaligram fossils from its bed are sacred to Vaishnavas."),
    ("kosi", "Kosi", "Kosi River", ["Koshi", "Sapta Koshi"],
     "Drains Everest and Kangchenjunga; called the 'Sorrow of Bihar' for its devastating floods and shifting course."),
    ("teesta", "Teesta", "Teesta River", ["Tista"],
     "Lifeline of Sikkim and north Bengal; water sharing of the Teesta is a long-running India-Bangladesh issue."),
    ("manas", "Manas", "Manas River", [], "Major river of Bhutan; its lower course flows through Royal Manas National Park and India's Manas tiger reserve (a World Heritage Site)."),
    ("narmada", "Narmada", "Narmada River", ["Rewa"],
     "Sacred west-flowing river in a rift valley between the Vindhya and Satpura ranges; the Sardar Sarovar Dam is one of India's largest."),
    ("tapti", "Tapti", "Tapti River", ["Tapi"], "West-flowing river of the Deccan reaching the Arabian Sea at Surat."),
    ("mahanadi", "Mahanadi", "Mahanadi", [], "Major river of Chhattisgarh and Odisha; the Hirakud Dam is one of the longest earthen dams in the world."),
    ("godavari", "Godavari", "Godavari River", ["Dakshina Ganga"],
     "Longest river of peninsular India, called the 'Dakshina Ganga' (Ganges of the South); the Kumbh-style Pushkaram festival is held on its banks."),
    ("krishna", "Krishna", "Krishna River", [],
     "Peninsular river whose delta is a rice bowl of Andhra Pradesh; Nagarjuna Sagar Dam and ancient Amaravati Buddhist sites lie on it."),
    ("kaveri", "Kaveri", "Kaveri", ["Cauvery"],
     "Sacred river of the south, 'Dakshina Ganga' of Tamil culture; its delta fed the Chola kingdom and its water sharing is a Karnataka-Tamil Nadu dispute."),
    ("jhelum", "Jhelum", "Jhelum River", ["Vitasta"],
     "Rises at Verinag in the Kashmir Valley and flows past Srinagar; the Battle of the Hydaspes (326 BCE, Alexander vs Porus) was fought on its banks."),
    ("chenab", "Chenab", "Chenab River", ["Chandrabhaga", "Asikni"],
     "One of the five rivers of the Punjab; setting of the Heer Ranjha and Sohni Mahiwal love legends. Crossed by the Chenab Rail Bridge, the world's highest railway arch bridge."),
    ("ravi", "Ravi", "Ravi River", ["Iravati", "Parushni"], "Punjab river on which Lahore stands; the 1929 Purna Swaraj declaration was made on its banks."),
    ("beas", "Beas", "Beas River", ["Vipasha"], "Punjab river marking the eastern limit of Alexander the Great's campaign (326 BCE)."),
    ("sutlej", "Sutlej", "Sutlej", ["Satluj", "Langqen Zangbo"],
     "Longest of the five Punjab rivers, rising near Lake Rakshastal in Tibet; the Bhakra Dam on it powered India's Green Revolution."),
    ("kabul", "Kabul", "Kabul River", [], "Flows from Afghanistan through the Khyber Pakhtunkhwa plains to join the Indus at Attock."),
    ("mahaweli", "Mahaweli", "Mahaweli River", ["Mahaweli Ganga"],
     "Longest river of Sri Lanka, rising near Adam's Peak and flowing past Kandy to Trincomalee; the Mahaweli scheme irrigates the dry zone."),
    ("kelani", "Kelani", "Kelani River", ["Kelani Ganga"], "Sri Lankan river reaching the sea at Colombo; the Kelaniya temple is a major Buddhist pilgrimage site."),
    ("karnaphuli", "Karnaphuli", "Karnaphuli River", [], "River of the Chittagong Hill Tracts; Bangladesh's main seaport, Chittagong, sits at its mouth."),
    ("irrawaddy", "Irrawaddy", "Irrawaddy River", ["Ayeyarwady"], "Myanmar's great river (neighbour context), rising near the India-China-Myanmar tri-junction."),
    ("salween", "Salween", "Salween River", ["Thanlwin", "Nu River"], "Long free-flowing river of the Hengduan Mountains and Myanmar (neighbour context)."),
    ("amu_darya", "Amu Darya", "Amu Darya", ["Oxus", "Panj"], "The ancient Oxus; its Panj headwaters in the Pamir and Wakhan form the Afghanistan-Tajikistan border (neighbour context)."),
]
# Where the infobox number describes the whole Ganges-Brahmaputra-Meghna system rather than the river
PREFER_WD = {"ganges": (["basin_area_km2", "discharge_m3s"],
                        "Wikipedia infobox gives Ganges-Brahmaputra-Meghna system totals (basin 1,999,000 km2, "
                        "runoff to the Bay of Bengal 43,704 m3/s); Wikidata values for the Ganges proper are used.")}


def short(t, n=160):
    if not t:
        return t
    t = re.sub(r"\s+([,;:.])", r"\1", t)
    first = re.split(r"(?<=[a-z\)])\. ", t)[0]
    return first if len(first) <= n else first[:n].rsplit(" ", 1)[0] + "…"


UNIT = {"Q828224": 1.0, "Q11573": 0.001, "Q712226": 1.0, "Q25343": 1e-6, "Q794261": 1.0, "Q35852": 0.01,
        "Q253276": 1.609344}


def infobox(title):
    """Infobox rows as an ordered dict; sub-rows ('• location', '• average') are keyed
    '<parent>.<sub>' (e.g. 'Source.location', 'Discharge.average')."""
    try:
        html, _ = wiki_html(title)
    except Exception as e:  # noqa: BLE001
        print("  no html", title, e)
        return {}
    soup = BeautifulSoup(html, "lxml")
    box = soup.find("table", class_=re.compile("infobox"))
    if not box:
        return {}
    for sup in box.find_all("sup", class_=re.compile("reference")):
        sup.decompose()
    rows, parent = {}, ""
    for tr in box.find_all("tr"):
        th, td = tr.find("th"), tr.find("td")
        if not (th and td):
            continue
        k = th.get_text(" ", strip=True)
        v = re.sub(r"\s+", " ", td.get_text(" ", strip=True))
        if k.startswith("•") or k[:1].islower():
            k = parent + "." + k.lstrip("• ").strip()
        else:
            parent = k
        if k not in rows:
            rows[k] = v
    return rows


def first_num(text, unit_pat):
    if not text:
        return None
    m = re.search(r"([\d][\d,]*(?:\.\d+)?)\s*(?:" + unit_pat + r")", text)
    return float(m.group(1).replace(",", "")) if m else None


def pick(box, *keys):
    for want in keys:
        for k, v in box.items():
            if k.lower() == want.lower() and v:
                return v
    return None


def wikidata(qids):
    vals = " ".join(f"wd:{q}" for q in qids)
    rows = sparql(f"""SELECT ?r ?len ?lenu ?area ?areau ?dis ?disu ?originLabel ?mouthLabel ?countryLabel ?sl WHERE {{
      VALUES ?r {{ {vals} }}
      ?r wikibase:sitelinks ?sl .
      OPTIONAL {{ ?r p:P2043 ?ls . ?ls wikibase:rank ?lr . FILTER(?lr != wikibase:DeprecatedRank) ?ls psv:P2043 [ wikibase:quantityAmount ?len ; wikibase:quantityUnit ?lenu ] . }}
      OPTIONAL {{ ?r p:P2053/psv:P2053 [ wikibase:quantityAmount ?area ; wikibase:quantityUnit ?areau ] . }}
      OPTIONAL {{ ?r p:P2225/psv:P2225 [ wikibase:quantityAmount ?dis ; wikibase:quantityUnit ?disu ] . }}
      OPTIONAL {{ ?r wdt:P885 ?origin . }}
      OPTIONAL {{ ?r wdt:P403 ?mouth . }}
      OPTIONAL {{ ?r wdt:P17 ?country . }}
      SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }} }}""")
    out = {}
    for r in rows:
        k = r["r"].rsplit("/", 1)[-1]
        d = out.setdefault(k, {"len": set(), "area": set(), "dis": set(), "origin": set(), "mouth": set(),
                               "country": set(), "sl": int(r["sl"])})
        for f, u in (("len", "lenu"), ("area", "areau"), ("dis", "disu")):
            if f in r:
                d[f].add((float(r[f]), r.get(u, "").rsplit("/", 1)[-1]))
        for f, src in (("origin", "originLabel"), ("mouth", "mouthLabel"), ("country", "countryLabel")):
            if src in r and not re.fullmatch(r"Q\d+", r[src]):
                d[f].add(r[src])
    return out


def conv(vals, kind):
    res = []
    for v, u in vals:
        if kind == "len":
            f = {"Q828224": 1, "Q11573": 0.001, "Q253276": 1.609344}.get(u)
        elif kind == "area":
            f = {"Q712226": 1, "Q25343": 1e-6, "Q35852": 0.01, "Q232291": 2.589988}.get(u)
        else:
            f = {"Q794261": 1}.get(u)
        if f:
            res.append(round(v * f, 1))
    return sorted(set(res))


def main():
    tq = wiki_title_to_qid([r[2] for r in RIVERS])
    wd = wikidata([q for _, q in tq.values() if q])
    out = []
    for key, name, title, alt, note in RIVERS:
        q = tq.get(title, (None, None))[1]
        w = wd.get(q, {})
        box = infobox(title)
        length = first_num(pick(box, "Length"), r"km")
        basin = first_num(pick(box, "Basin size"), r"km\s*2|km²|sq\.? ?km|square kilomet")
        dis_txt = pick(box, "Discharge.average", "Discharge")
        discharge = first_num(dis_txt, r"m\s*3\s*/\s*s|m³/s|cubic met")
        src_loc = "; ".join(x for x in (pick(box, "Source"), pick(box, "Source.location")) if x) or None
        mouth_loc = "; ".join(x for x in (pick(box, "Mouth"), pick(box, "Mouth.location")) if x) or None
        countries_box = pick(box, "Countries", "Country")
        wl, wa, wdis = conv(w.get("len", []), "len"), conv(w.get("area", []), "area"), conv(w.get("dis", []), "dis")
        rec = {
            "key": key, "name": name, "other_names": alt, "wikipedia": f"https://en.wikipedia.org/wiki/{title.replace(' ', '_')}",
            "wikidata": q, "sitelinks": w.get("sl"),
            "length_km": length if length else (max(wl) if wl else None),
            "basin_area_km2": basin if basin else (max(wa) if wa else None),
            "discharge_m3s": discharge if discharge else (max(wdis) if wdis else None),
            "discharge_text": dis_txt,
            "source": short(src_loc) or (", ".join(sorted(w.get("origin", []))) or None),
            "mouth": short(mouth_loc) or (", ".join(sorted(w.get("mouth", []))) or None),
            "countries": short(countries_box) or ", ".join(sorted(w.get("country", []))) or None,
            "wikidata_length_km": wl, "wikidata_basin_km2": wa, "wikidata_discharge_m3s": wdis,
            "wikidata_origin": sorted(w.get("origin", [])), "wikidata_mouth": sorted(w.get("mouth", [])),
            "wikidata_countries": sorted(w.get("country", [])),
            "note": note,
            "value_source": {"length_km": "wikipedia_infobox" if length else ("wikidata" if wl else None),
                             "basin_area_km2": "wikipedia_infobox" if basin else ("wikidata" if wa else None),
                             "discharge_m3s": "wikipedia_infobox" if discharge else ("wikidata" if wdis else None)},
            "sources": ["wikipedia_rivers", "wikidata"],
            "data_note": None,
        }
        if key in PREFER_WD:
            fields, msg = PREFER_WD[key]
            for fld, wv in (("basin_area_km2", wa), ("discharge_m3s", wdis)):
                if fld in fields and wv:
                    rec[fld] = max(wv)
                    rec["value_source"][fld] = "wikidata"
            rec["data_note"] = msg
        out.append(rec)
        print(f"{name:22s} len={rec['length_km']} basin={rec['basin_area_km2']} Q={rec['discharge_m3s']} | wd {wl} {wa} {wdis}")
    write_json(OUT / "rivers.json", out)


if __name__ == "__main__":
    main()
