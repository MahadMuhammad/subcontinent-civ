"""Nine advisors: data-driven insights + rankings computed from the integrated tables."""
from __future__ import annotations

import numpy as np
import pandas as pd

NAMES = {"IND": "India", "PAK": "Pakistan", "BGD": "Bangladesh", "NPL": "Nepal", "BTN": "Bhutan", "LKA": "Sri Lanka", "MDV": "Maldives"}


GP_PLURAL = {"Film": "film people", "Statesman": "statesmen", "Athlete": "athletes", "Writer": "writers", "Scientist": "scientists",
             "Musician": "musicians", "Prophet": "religious figures", "Artist": "artists", "Merchant": "merchants", "General": "generals",
             "Engineer": "engineers", "Admiral": "admirals", "Other": "others"}
TRADITION = {"Bahai": "Baháʼí"}
FUEL = {"Coal": "coal", "Hydro": "falling water", "Gas": "gas", "Solar": "sunlight", "Oil": "oil", "Wind": "wind", "Nuclear": "nuclear power"}
CLASS_NAME = {"Prophet": "Religious teacher", "Film": "Film person"}
CROP_NAME = {"tropical_fruit": "tropical fruit", "banana": "bananas", "temperate_fruit": "temperate fruit", "vegetables": "vegetables",
             "sugarcane": "sugarcane", "rice": "rice", "wheat": "wheat", "cotton": "cotton", "potato": "potatoes"}


def yr(y):
    y = int(y)
    return f"c. {-y} BCE" if y < 0 else str(y)


def pretty_power(n):
    from rules import pretty_power as pp
    return pp(n)


def dis_name(d):
    """'1970 Bhola cyclone' (no duplicated year)."""
    n = str(d.get("name") or "").strip()
    y = str(d.get("year") or str(d.get("date", ""))[:4])
    return n if (y and y in n) or not y else f"{n} ({y})"


def dis_desc(d):
    """Description without internal track ids / marker-placement notes and without repeating the death toll."""
    import re as _re
    t = str(d.get("description") or "")
    t = _re.split(r"\s*(Marker |No matching IBTrACS)", t)[0].strip()
    t = _re.sub(r";?\s*[\d,]+ deaths\s*", " ", t).replace(" (", " (").strip()
    t = _re.sub(r"\s+\(", " (", t)
    t = _re.sub(r"\s*\((?:English Wikipedia|NOAA|USGS|EM-DAT)[^)]*\)", "", t)  # sources are listed on the About page
    t = _re.sub(r"^Tropical cyclone that struck ([^,.]+), ([^,.]+)(?=\.|$)", r"A cyclone that struck \1 and \2", t)
    t = t.replace("Tropical cyclone that struck", "A cyclone that struck")
    t = _re.sub(r"\s{2,}", " ", t).strip(" ;")
    return t if t and not t.endswith(".") else t


def prune_row(r):
    return {k: v for k, v in r.items() if v is not None}


def words(v):
    """A count as a person says it: '1.5 billion', '791,000'."""
    if v is None or not np.isfinite(v):
        return "—"
    return f"{v/1e12:.1f} trillion" if v >= 1e12 else f"{v/1e9:.1f} billion" if v >= 1e9 else f"{v/1e6:.1f} million" if v >= 1e6 else f"{round(v, -3):,.0f}" if v >= 1e4 else f"{v:,.0f}"


def period(p):
    """'FY2025-26' -> '2025–26'"""
    return str(p).replace("FY", "").replace("-", "–") if isinstance(p, str) and p else ""


def work_line(c):
    """What a city's nickname rests on, in plain words (None when epithet_why has no share of workers)."""
    import re as _re
    w = c.get("epithet_why") or ""
    m = _re.match(r"([^:;]+): ([\d.]+)% of non-farm workers, ([\d.]+)× the national share", w)
    if m:
        what, share, times = m.group(1), m.group(2), m.group(3)
    else:
        m = _re.search(r"(?:^|; )([^;]+?) employ ([\d.]+)% of non-farm workers, ([\d.]+)×", w)
        if not m:
            return None
        what, share, times = m.group(1), m.group(2), m.group(3)
    what = what.replace(" & ", " and ")
    what = what if what[:2].isupper() else what[0].lower() + what[1:]
    return (f"{c['name']}, “{c['epithet']}”: of every 100 people working outside farming here, about {float(share):.0f} work in {what}. "
            f"That is about {'twice' if round(float(times)) == 2 else f'{float(times):.0f} times'} the share in {NAMES.get(c['country'], 'the country')} as a whole (2011).")


def held(note):
    """'Admin. by India; Claimed by Pakistan' -> 'run by India, claimed by Pakistan'"""
    return str(note).replace("Admin. by", "run by").replace("; Claimed by", ", claimed by").replace("; claimed by", ", claimed by")


def drank(D, col, n=10, asc=False, title=None, fmt="float1", unit="", min_pop=100_000, filt=None):
    d = D.copy()
    d["_i"] = np.arange(len(D))
    d = d[d[col].notna() & (d.pop_total.fillna(0) >= min_pop)]
    if filt is not None:
        d = d[filt(d)]
    d = d.sort_values(col, ascending=asc).head(n)
    return {"title": title or col, "table": "district", "column": col, "format": fmt, "unit": unit,
            "rows": [{"name": f"{r['name']}, {r.admin1} ({r.country})", "value": float(r[col]), "ref": {"type": "district", "id": int(r._i)}} for _, r in d.iterrows()]}


def crank(cities, key, n=10, title=None, fmt="int", unit="", f=None):
    cs = [c for c in cities if (f is None or f(c))]
    cs = sorted(cs, key=lambda c: -(key(c) or 0))[:n]
    return {"title": title, "table": "city", "column": "", "format": fmt, "unit": unit,
            "rows": [{"name": f"{c['name']} ({c['country']})", "value": float(key(c) or 0), "ref": {"type": "city", "id": c["id"]}} for c in cs]}


def hrank(rows, title, fmt="int", unit=""):
    return {"title": title, "table": "hex", "column": "", "format": fmt, "unit": unit, "rows": rows}


def city_of(cities, name):
    for c in cities:
        if c["name"] == name:
            return c
    return None


def gdp_reliable(d):
    """False where the gridded GDP-per-person sits below 0.4x its state/province population-weighted mean — a downscaling
    artefact in thinly populated mountain districts (Kullu, Kinnaur, Lahul & Spiti, Chamba: 0.14-0.20x Himachal's mean).
    Such districts are kept on the map but not ranked as 'poorest' (final review P1 #14)."""
    w = d.pop_2025 if "pop_2025" in d else d.pop_total
    ok = d.gdp_pc.notna() & w.notna()
    num = (d.gdp_pc * w).where(ok).groupby([d.country, d.admin1]).transform("sum")
    den = w.where(ok).groupby([d.country, d.admin1]).transform("sum")
    return ~(d.gdp_pc < 0.4 * num / den)


def make_advisors(ctx, hexes, D, cities, wonders):
    A = []
    sc = hexes[(hexes.scope == 1) & (hexes.water == 0)]
    sc = sc.assign(pop=sc["pop_admin"] if "pop_admin" in sc else sc["pop"], gdp=sc["gdp_admin"] if "gdp_admin" in sc else sc["gdp"])
    nat = sc.groupby("admin").agg(pop=("pop", "sum"), gdp=("gdp", "sum"), crop=("crop_value", "sum"), power=("power_mw", "sum"),
                                  works=("works", "sum"), gp=("great_people", "sum"), whs=("n_whs", "sum"))
    nat = nat[nat.index.isin(NAMES)]
    tot_pop = nat["pop"].sum(); tot_gdp = nat.gdp.sum()

    def cref(name):
        c = city_of(cities, name)
        return {"type": "city", "id": c["id"]} if c else None

    def ins(text, ref=None):
        return {"text": text, "ref": ref} if ref else {"text": text}

    # ------------------------------------------------ Economic (Gold)
    top_c = sorted(cities, key=lambda c: -c.get("gdp", 0))
    city_at = {c.get("hex"): c["name"] for c in cities}
    ec = []
    ec.append(ins(f"About {words(tot_pop)} people live in the seven countries, close to a quarter of everyone alive. Together they make ${words(tot_gdp)} a year, counted by what the money buys at home."))
    for iso in nat.sort_values("gdp", ascending=False).index[:3]:
        r = nat.loc[iso]
        ec.append(ins(f"{NAMES[iso]} makes ${words(r.gdp)} a year, or ${r.gdp/r['pop']:,.0f} for each person."))
    if top_c:
        a, b = top_c[0], top_c[1] if len(top_c) > 1 else None
        ec.append(ins(f"The city with the largest economy is {a['name']}, with ${words(a['gdp'])} a year" + (f". {b['name']} comes next with ${words(b['gdp'])}." if b else "."), {"type": "city", "id": a["id"]}))
    top_hex = sc.sort_values("gdp", ascending=False).head(1)  # by output, as in the facts
    if len(top_hex):
        h = top_hex.iloc[0]
        hc = city_at.get(h.id)
        ec.append(ins(f"The richest patch of land on the map{f' is in {hc}. It' if hc else ''} makes ${h.gdp/1e9:,.0f} billion a year.", {"type": "hex", "id": h.id}))
    A.append({"key": "economic", "name": "Economic Advisor", "title": "Treasurer of the Realm", "icon": "💰",
              "intro": "Where the money is made, and how far it goes. The northern plain is crowded and earns less for each person; the coasts and the southern states of India earn more.",
              "insights": ec,
              "rankings": [crank(cities, lambda c: c.get("gdp", 0) / 1e9, title="Largest city economies ($ billion a year)", fmt="float1"),
                           drank(D, "gdp_pc", title="Richest districts (economy per person, $ a year)", fmt="usd"),
                           drank(D, "gdp_pc", asc=True, title="Poorest districts (economy per person, $ a year)", fmt="usd", filt=lambda d: (d.n_hex.fillna(0) >= 3) & gdp_reliable(D).loc[d.index])] if "gdp_pc" in D else []})

    # ------------------------------------------------ Science
    univ = ctx.get("culture/points_universities.parquet")
    sci_rank = []
    si = [ins(f"Universities and institutes here have published about {words(nat.works.sum())} papers and books. {nat.works.max()/nat.works.sum()*100:.0f}% of them come from {NAMES[nat.works.idxmax()]}.")] if nat.works.sum() > 0 else []
    if univ is not None and len(univ):
        u = univ[univ.in_scope.fillna(True).astype(bool)].sort_values("works_count", ascending=False)
        sci_rank.append(hrank([{"name": f"{r['name']}", "value": float(r.works_count), "ref": {"type": "hex", "id": r.hex_id}} for _, r in u.head(12).iterrows()], "Where the most research is published (papers and books)"))
        for iso in ["PAK", "BGD", "NPL", "LKA"]:
            uu = u[u.country == iso] if "country" in u.columns else u.iloc[0:0]
            if len(uu):
                si.append(ins(f"In {NAMES[iso]}, {'the ' if uu.iloc[0]['name'].startswith('University of') else ''}{uu.iloc[0]['name']} has published the most: about {words(uu.iloc[0].works_count)} papers and books.", {"type": "hex", "id": uu.iloc[0].hex_id}))
    camp = [c for c in cities if any(d["type"] == "Campus" for d in c.get("districts", []))]
    si.append(ins(f"{len(camp)} cities on the map are places of learning, with a campus of their own."))
    if "literacy_rate" in D:
        hi = D.sort_values("literacy_rate", ascending=False).iloc[0]; lo = D[D.pop_total > 1e5].sort_values("literacy_rate").iloc[0]
        si.append(ins(f"In {hi['name']}, {hi.admin1}, {hi.literacy_rate:.0f} of every 100 people can read and write. In {lo['name']}, {lo.admin1}, it is {lo.literacy_rate:.0f}."))
    sci_rank += [crank(cities, lambda c: c["yields"].get("sci", 0), title="Science points, city by city"),
                 drank(D, "literacy_rate", title="Where most people can read and write (%)", fmt="pct"),
                 drank(D, "literacy_rate", asc=True, title="Where fewest people can read and write (%)", fmt="pct")]
    A.append({"key": "science", "name": "Science Advisor", "title": "Keeper of the Great Library", "icon": "🔬",
              "intro": "Where people study, and where new things are found out. It is counted by the papers and books that universities and institutes have published.",
              "insights": si, "rankings": sci_rank})

    # ------------------------------------------------ Culture
    whs = ctx.get("culture/points_whs.parquet")
    gp = ctx.get("culture/points_great_people.parquet")
    ci = []
    if whs is not None:
        w = whs[whs.in_scope.fillna(True).astype(bool)] if "in_scope" in whs else whs
        nw = sum(1 for x in wonders if "Heritage" in (x.get("category") or ""))
        ci.append(ins(f"The seven countries have {len(w)} World Heritage Sites" + (", and each one is a wonder on this map." if nw else ".")))
    if gp is not None and len(gp):
        g = gp[gp.in_scope.fillna(True).astype(bool)] if "in_scope" in gp else gp
        cnt = g.gp_class.value_counts()
        ci.append(ins(f"{len(g):,} well-known people were born here, among them " + ", ".join(f"{v:,} {GP_PLURAL.get(k, k.lower() + 's')}" for k, v in cnt.head(4).items()) + f" and {cnt.iloc[4]:,} {GP_PLURAL.get(cnt.index[4], cnt.index[4].lower() + 's')}."))
        top = g[g.hex_id.notna()].sort_values("sitelinks", ascending=False).head(1)
        if len(top):
            t = top.iloc[0]
            ci.append(ins(f"The person from this land written about in the most languages is {t['name']}, born in {t.birthplace}: {int(t.sitelinks)} languages on Wikipedia.", {"type": "hex", "id": t.hex_id}))
    cul_rank = [crank(cities, lambda c: c["yields"].get("cul", 0), title="Culture points, city by city"),
                crank(cities, lambda c: sum((c.get("great_people_counts") or {}).values()), title="Where the most well-known people were born")]
    if gp is not None and len(gp):
        gtop = gp[gp.hex_id.notna()].sort_values("sitelinks", ascending=False).head(15)
        cul_rank.append(hrank([{"name": f"{r['name']} — {CLASS_NAME.get(r.gp_class, r.gp_class)}" + (f", b. {yr(r.birth_year)}" if pd.notna(r.birth_year) else "") + (f", {r.birthplace}" if isinstance(r.birthplace, str) else ""),
                                "value": float(r.sitelinks), "ref": {"type": "hex", "id": r.hex_id}}
                               for _, r in gtop.iterrows()], "People written about in the most languages"))
    A.append({"key": "culture", "name": "Cultural Advisor", "title": "Patron of the Arts", "icon": "🎭",
              "intro": "The old places people travel to see, and the artists, writers, musicians and film-makers who grew up here.",
              "insights": ci, "rankings": cul_rank})

    # ------------------------------------------------ Religion
    # faiths are not ranked and their followers are not counted against each other: every tradition with a recorded place
    # of worship is listed, in alphabetical order, with its own best-known places
    ri = [ins("Buddhism, Hinduism, Jainism and Sikhism all began on this land. Many other faiths have lived here for centuries.")]
    relig = ctx.get("culture/points_religious_sites.parquet")
    rr = []
    if relig is not None and len(relig):
        ri.append(ins(f"The map marks {len(relig):,} places of worship and holy places. The best known of each faith are listed below, in alphabetical order of the faiths."))
        for trad in sorted(relig.tradition.dropna().unique(), key=lambda t: TRADITION.get(t, t)):
            t = relig[(relig.tradition == trad) & relig.hex_id.notna()].sort_values("sitelinks", ascending=False, kind="stable").head(6)
            rr.append(hrank([{"name": r_["name"], "value": float(r_.sitelinks), "ref": {"type": "hex", "id": r_.hex_id}} for _, r_ in t.iterrows()],
                            f"{TRADITION.get(trad, trad)} places written about in the most languages"))
    A.append({"key": "religion", "name": "Religious Advisor", "title": "Voice of the Faithful", "icon": "🕉️",
              "intro": "Temples, mosques, churches, monasteries, gurdwaras, synagogues and fire temples all stand on this land.",
              "insights": ri, "rankings": rr})

    # ------------------------------------------------ Growth (Food)
    fi = []
    crop = sc.groupby("crop").size().sort_values(ascending=False)
    if len(crop):
        fi.append(ins(f"Rice earns more than any other crop on {crop.get('rice', 0)/len(sc)*100:.0f}% of the land. Wheat comes first on {crop.get('wheat', 0)/len(sc)*100:.0f}%, and cotton on {crop.get('cotton', 0)/len(sc)*100:.0f}%."))
    tf = sc.sort_values("crop_value", ascending=False).head(10)
    fi.append(ins("The richest farmland lies in the two Punjabs, along the Ganges and in the river deltas, where rivers and canals meet the monsoon rain."))
    def hexname(r):
        d = int(r.district) if pd.notna(r.district) else -1
        place = f"{D.name.values[d]}, {D.admin1.values[d]}" if 0 <= d < len(D) else (r.river_name or "Farmland")
        return f"{place} — {CROP_NAME.get(r.crop, str(r.crop).replace('_', ' '))}" if isinstance(r.crop, str) else place
    ranks_f = [hrank([{"name": hexname(r), "value": float(r.crop_value / 1e6), "ref": {"type": "hex", "id": r.id}} for _, r in tf.iterrows()], "Most valuable farmland (main crop, $ million a year)", fmt="float1"),
               drank(D, "crop_value", title="Top farming districts (value of crops, $ a year)", fmt="usd")]
    A.append({"key": "growth", "name": "Growth Advisor", "title": "Minister of Granaries", "icon": "🌾",
              "intro": "What the fields, the herds and the fishing boats bring in. For many farmers the year turns on one thing: whether the monsoon comes on time.",
              "insights": fi, "rankings": ranks_f})

    # ------------------------------------------------ Industry (Production)
    pw = ctx.get("infra/points_power.parquet")
    ii = [ins(f"{nat.power.get('IND', 0)/nat.power.sum()*100:.0f}% of the power that stations on this map can make is in India. The list ends in 2021, and much more solar power has been built since.")] if nat.power.sum() > 0 else []
    pr = []
    if pw is not None and len(pw):
        p = pw[pw.in_scope.fillna(True).astype(bool)].sort_values("capacity_mw", ascending=False)
        fuel = p.groupby("fuel").capacity_mw.sum().sort_values(ascending=False)
        ii.append(ins(f"{FUEL.get(fuel.index[0], fuel.index[0]).capitalize()} gives {fuel.iloc[0]/fuel.sum()*100:.0f}% of that power, " + ", ".join(f"{FUEL.get(k, k.lower())} {v/fuel.sum()*100:.0f}%" for k, v in fuel.iloc[1:3].items()) + f" and {FUEL.get(fuel.index[3], fuel.index[3].lower())} {fuel.iloc[3]/fuel.sum()*100:.0f}%."))
        pr.append(hrank([{"name": f"{pretty_power(r['name'])} ({r.fuel})", "value": float(r.capacity_mw), "ref": {"type": "hex", "id": r.hex_id}} for _, r in p.head(12).iterrows()], "Largest power stations (megawatts)"))
    ep = [c for c in cities if c.get("epithet") and work_line(c)]
    for c in sorted(ep, key=lambda c: -c["pop"])[:4]:
        ii.append(ins(work_line(c), {"type": "city", "id": c["id"]}))
    pr += [crank(cities, lambda c: c["yields"].get("prod", 0), title="Industry points, city by city"),
           drank(D, "share_manufacturing", title="Where most people work in factories (share of workers)", fmt="share") if "share_manufacturing" in D else None,
           drank(D, "share_mining", title="Where most people work in mines (share of workers)", fmt="share") if "share_mining" in D else None]
    A.append({"key": "industry", "name": "Industry Advisor", "title": "Master of Forges", "icon": "⚒️",
              "intro": "Power stations, mines and factories, and the people who run them. Many a city here is known for the one thing it makes best.",
              "insights": ii, "rankings": [x for x in pr if x]})

    # ------------------------------------------------ Trade & infrastructure
    ap = ctx.get("infra/points_airports.parquet"); po = ctx.get("infra/points_ports.parquet")
    ti = []
    tr = []
    if ap is not None and len(ap):
        a = ap[ap.pax_annual.notna()].sort_values("pax_annual", ascending=False)
        if len(a):
            ti.append(ins(f"The busiest airport is {a.iloc[0]['name']}, with {words(a.iloc[0].pax_annual)} passengers a year" + (f" ({period(a.iloc[0].pax_period)})." if period(a.iloc[0].pax_period) else "."), {"type": "hex", "id": a.iloc[0].hex_id}))
            tr.append(hrank([{"name": r["name"] + (f" ({period(r.pax_period)})" if period(r.pax_period) else ""), "value": float(r.pax_annual / 1e6), "ref": {"type": "hex", "id": r.hex_id}} for _, r in a.head(12).iterrows()], "Busiest airports (million passengers a year)", fmt="float1"))
    if po is not None and len(po):
        p = po[po.cargo_mt.notna()].sort_values("cargo_mt", ascending=False)
        if len(p):
            per = lambda r: f" ({period(r.cargo_period)})" if isinstance(r.cargo_period, str) and r.cargo_period and "not stated" not in r.cargo_period else ""
            ti.append(ins(f"The port that handles the most cargo is {p.iloc[0]['name']}: {p.iloc[0].cargo_mt:.0f} million tonnes a year{per(p.iloc[0])}.", {"type": "hex", "id": p.iloc[0].hex_id}))
            tr.append(hrank([{"name": r["name"] + per(r), "value": float(r.cargo_mt), "ref": {"type": "hex", "id": r.hex_id}} for _, r in p.head(12).iterrows()], "Busiest seaports (million tonnes of cargo a year)", fmt="float1"))
    ti.append(ins(f"There are {round(sc.rail_km.sum(), -3):,.0f} km of railway track on the map, enough to go around the Earth {sc.rail_km.sum()/40075:.1f} times."))
    tr.append(drank(D, "rail_km", title="Districts with most railway track (km)", fmt="int"))
    if "hh_electricity" in D:
        tr.append(drank(D, "hh_electricity", asc=True, title="Where fewest homes had electricity when people were counted", fmt="share"))
    A.append({"key": "trade", "name": "Trade Advisor", "title": "Lord of Caravans", "icon": "🚂",
              "intro": "Airports, harbours, railways and roads: how people and goods cross the land.",
              "insights": ti, "rankings": tr})

    # ------------------------------------------------ Military & borders
    disputes = ctx.get("grid/disputes.json") or []
    mi = [ins(f"{len(disputes)} areas on this map are disputed. They are drawn with stripes, and the borders follow who runs each place today.")]
    for d in sorted(disputes, key=lambda d: -d["area_km2"])[:5]:
        mi.append(ins(f"{d['name']}: {held(d['note'])}. It covers about {round(d['area_km2'], -2 if d['area_km2'] >= 1000 else 0):,.0f} km²."))
    mil = ctx.get("infra/points_military.parquet")
    mr = []
    if mil is not None and len(mil) and "area_km2" in mil:
        mil = mil[~mil.kind.isin(["military_danger_area"]) & mil.hex_id.notna()]  # exclusion zones are not bases (North Sentinel)
        m = mil.sort_values("area_km2", ascending=False).head(10)
        mr.append(hrank([{"name": r["name"] if isinstance(r["name"], str) and r["name"] else "Military area", "value": float(r.area_km2), "ref": {"type": "hex", "id": r.hex_id}} for _, r in m.iterrows()], "Largest mapped military areas (km², OpenStreetMap)", fmt="float1"))
    mr.append({"title": "Disputed areas (km²)", "table": "hex", "column": "", "format": "int",
               "rows": [{"name": f"{d['name']} — {held(d['note'])}", "value": d["area_km2"]} for d in sorted(disputes, key=lambda d: -d["area_km2"])]})
    A.append({"key": "military", "name": "Military Advisor", "title": "Warden of the Marches", "icon": "🛡️",
              "intro": "This map takes no side in any dispute about borders. It shows who runs each area today, marks every disputed area with stripes, and can also show the borders as each government draws them.",
              "insights": mi, "rankings": mr})

    # ------------------------------------------------ Environment & disasters
    notable = ctx.get("hazards/disasters_notable.json")
    ei = []
    er = []
    if isinstance(notable, dict):
        notable = notable.get("disasters") or notable.get("items") or []
    if notable:
        nd = sorted(notable, key=lambda d: -(d.get("deaths") or 0))
        for d in nd[:5]:
            ei.append(ins(f"{dis_name(d)}: {'about ' if int(d.get('deaths') or 0) % 1000 == 0 else ''}{int(d.get('deaths') or 0):,} people died." + (f" {dis_desc(d)}" if dis_desc(d) else ""), {"type": "hex", "id": d["hex_id"]} if d.get("hex_id") else None))
        er.append({"title": "Deadliest disasters since 1900", "table": "hex", "column": "", "format": "int", "unit": "deaths",
                   "rows": [prune_row({"name": dis_name(d), "value": float(d.get("deaths") or 0), "ref": {"type": "hex", "id": d["hex_id"]} if d.get("hex_id") else None}) for d in nd[:15]]})
    ei.append(ins(f"Protected areas cover {np.nansum(sc.protected)*346/1e3:,.0f} thousand km² of the map; tree cover averages {np.nanmean(sc.forest)*100:.0f}%."))
    wet = sc.sort_values("precip", ascending=False).head(1)
    if len(wet):
        ei.append(ins(f"The wettest place on the map is near Mawsynram and Cherrapunji, with about {round(wet.iloc[0].precip, -2):,.0f} mm of rain in an average year. Parts of the Thar desert get less than 250 mm.", {"type": "hex", "id": wet.iloc[0].id}))
    er.append(drank(D, "hazard", title="Districts most at risk from disasters (score out of 100)", fmt="int"))
    er.append(drank(D, "forest", title="Districts with the most trees (share of land)", fmt="share"))
    A.append({"key": "environment", "name": "Environment Advisor", "title": "Steward of the Land", "icon": "🌿",
              "intro": "Rain, storms, floods and earthquakes shape life here. The worst of them came from the Bay of Bengal, the Himalaya and the Indus.",
              "insights": ei, "rankings": er})

    # ------------------------------------------------ Diplomacy / Demographics
    di = []
    for iso in nat.sort_values("pop", ascending=False).index:
        r = nat.loc[iso]
        nc = sum(1 for c in cities if c["country"] == iso)
        di.append(ins(f"{'The ' if iso == 'MDV' else ''}{NAMES[iso]}: about {words(r['pop'])} people, and {nc} {'city' if nc == 1 else 'cities'} on this map."))
    dr = [crank(cities, lambda c: c["pop"], title="Largest cities (people, 2025)", f=lambda c: not c.get("pop_estimate")),
          drank(D, "pop_total", title="Districts with the most people", fmt="int"),
          drank(D, "density", title="Most crowded districts (people in each km²)", fmt="int"),
          drank(D, "sex_ratio", asc=True, title="Fewest women for every 1,000 men", fmt="int")]
    A.append({"key": "diplomacy", "name": "Diplomatic Advisor", "title": "Envoy to the Seven Courts", "icon": "🕊️",
              "intro": "Seven countries share this land. Here are their people and their cities, side by side.",
              "insights": di, "rankings": dr})
    for a in A:
        a["rankings"] = [r for r in a["rankings"] if r and r.get("rows")]
    return {"advisors": A}
