"""Nine advisors: data-driven insights + rankings computed from the integrated tables."""
from __future__ import annotations

import numpy as np
import pandas as pd

NAMES = {"IND": "India", "PAK": "Pakistan", "BGD": "Bangladesh", "NPL": "Nepal", "BTN": "Bhutan", "LKA": "Sri Lanka", "MDV": "Maldives"}


GP_PLURAL = {"Film": "film people", "Statesman": "statesmen", "Athlete": "athletes", "Writer": "writers", "Scientist": "scientists",
             "Musician": "musicians", "Prophet": "religious figures", "Artist": "artists", "Merchant": "merchants", "General": "generals",
             "Engineer": "engineers", "Admiral": "admirals", "Other": "others"}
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
    t = _re.sub(r"\s{2,}", " ", t).strip(" ;")
    return t if t and not t.endswith(".") else t


def prune_row(r):
    return {k: v for k, v in r.items() if v is not None}


def fmt_num(v, unit=""):
    if v is None or not np.isfinite(v):
        return "—"
    a = abs(v)
    s = f"{v/1e12:.2f} T" if a >= 1e12 else f"{v/1e9:.1f} B" if a >= 1e9 else f"{v/1e6:.1f} M" if a >= 1e6 else f"{v/1e3:.0f} k" if a >= 1e4 else f"{v:,.0f}" if a >= 100 else f"{v:.2g}"
    return s + unit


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
    ec = []
    ec.append(ins(f"The seven nations hold {tot_pop/1e9:.2f} billion people — about a quarter of humanity — and produce ${tot_gdp/1e12:.1f} trillion a year at purchasing-power parity."))
    for iso in nat.sort_values("gdp", ascending=False).index[:3]:
        r = nat.loc[iso]
        ec.append(ins(f"{NAMES[iso]}: ${r.gdp/1e12:.2f} T GDP (PPP), ${r.gdp/r['pop']:,.0f} per person."))
    if top_c:
        a, b = top_c[0], top_c[1] if len(top_c) > 1 else None
        ec.append(ins(f"Richest city territory: {a['name']} with ${a['gdp']/1e9:,.0f} B" + (f", ahead of {b['name']} (${b['gdp']/1e9:,.0f} B)." if b else "."), {"type": "city", "id": a["id"]}))
    top_hex = sc.sort_values("gdp", ascending=False).head(1)  # by output, as in the facts and the tour (the Gold yield is capped)
    if len(top_hex):
        h = top_hex.iloc[0]
        ec.append(ins(f"The single richest hex produces ${h.gdp/1e9:,.0f} B a year in 346 km², a yield of {int(h.gold)} Gold.", {"type": "hex", "id": h.id}))
    A.append({"key": "economic", "name": "Economic Advisor", "title": "Treasurer of the Realm", "icon": "💰",
              "intro": "Gold is GDP. Every +1 Gold on a hex means its economy is twice as large. The Indo-Gangetic plain is crowded but poorer per head; the coasts and the southern states punch above their weight.",
              "insights": ec,
              "rankings": [crank(cities, lambda c: c.get("gdp", 0) / 1e9, title="Largest city economies (GDP-PPP, $ B)", fmt="float1"),
                           drank(D, "gdp_pc", title="Richest districts (GDP per person, PPP $)", fmt="usd"),
                           drank(D, "gdp_pc", asc=True, title="Poorest districts (GDP per person, PPP $)", fmt="usd", filt=lambda d: (d.n_hex.fillna(0) >= 3) & gdp_reliable(D).loc[d.index])] if "gdp_pc" in D else []})

    # ------------------------------------------------ Science
    univ = ctx.get("culture/points_universities.parquet")
    sci_rank = []
    si = [ins(f"OpenAlex lists {fmt_num(nat.works.sum())} scholarly works by institutions in the region; {NAMES[nat.works.idxmax()]} accounts for {nat.works.max()/nat.works.sum()*100:.0f}%.")] if nat.works.sum() > 0 else []
    if univ is not None and len(univ):
        u = univ[univ.in_scope.fillna(True).astype(bool)].sort_values("works_count", ascending=False)
        sci_rank.append(hrank([{"name": f"{r['name']}", "value": float(r.works_count), "ref": {"type": "hex", "id": r.hex_id}} for _, r in u.head(12).iterrows()], "Top research institutions (OpenAlex works)"))
        for iso in ["PAK", "BGD", "NPL", "LKA"]:
            uu = u[u.country == iso] if "country" in u.columns else u.iloc[0:0]
            if len(uu):
                si.append(ins(f"{NAMES[iso]}'s research leader: {uu.iloc[0]['name']} ({fmt_num(uu.iloc[0].works_count)} works).", {"type": "hex", "id": uu.iloc[0].hex_id}))
    camp = [c for c in cities if any(d["type"] == "Campus" for d in c.get("districts", []))]
    si.append(ins(f"{len(camp)} cities qualify for a Campus district."))
    if "literacy_rate" in D:
        hi = D.sort_values("literacy_rate", ascending=False).iloc[0]; lo = D[D.pop_total > 1e5].sort_values("literacy_rate").iloc[0]
        si.append(ins(f"Literacy spans from {lo.literacy_rate:.0f}% in {lo['name']} ({lo.admin1}) to {hi.literacy_rate:.0f}% in {hi['name']} ({hi.admin1})."))
    sci_rank += [crank(cities, lambda c: c["yields"].get("sci", 0), title="Science yield by city"),
                 drank(D, "literacy_rate", title="Most literate districts (%)", fmt="pct"),
                 drank(D, "literacy_rate", asc=True, title="Least literate districts (%)", fmt="pct")]
    A.append({"key": "science", "name": "Science Advisor", "title": "Keeper of the Great Library", "icon": "🔬",
              "intro": "Science is research output: scholarly works by universities and institutes. The IITs, IISc and AIIMS dominate, but every nation has its flagship.",
              "insights": si, "rankings": sci_rank})

    # ------------------------------------------------ Culture
    whs = ctx.get("culture/points_whs.parquet")
    gp = ctx.get("culture/points_great_people.parquet")
    ci = []
    if whs is not None:
        w = whs[whs.in_scope.fillna(True).astype(bool)] if "in_scope" in whs else whs
        nw = sum(1 for x in wonders if "Heritage" in (x.get("category") or ""))
        ci.append(ins(f"{len(w)} UNESCO World Heritage Sites lie in the seven nations" + (" — each one is a Wonder on this map." if nw else ".")))
    if gp is not None and len(gp):
        g = gp[gp.in_scope.fillna(True).astype(bool)] if "in_scope" in gp else gp
        cnt = g.gp_class.value_counts()
        ci.append(ins(f"Wikidata records {len(g):,} notable people born here: " + ", ".join(f"{v:,} {GP_PLURAL.get(k, k.lower() + 's')}" for k, v in cnt.head(5).items()) + "."))
        top = g[g.hex_id.notna()].sort_values("sitelinks", ascending=False).head(1)
        if len(top):
            t = top.iloc[0]
            ci.append(ins(f"The most widely documented person born in the region: {t['name']} ({t.gp_class.lower()}), born in {t.birthplace} — {int(t.sitelinks)} Wikipedia editions.", {"type": "hex", "id": t.hex_id}))
    cul_rank = [crank(cities, lambda c: c["yields"].get("cul", 0), title="Culture yield by city"),
                crank(cities, lambda c: sum((c.get("great_people_counts") or {}).values()), title="Most Great People born (city territory)")]
    if gp is not None and len(gp):
        gtop = gp[gp.hex_id.notna()].sort_values("sitelinks", ascending=False).head(15)
        cul_rank.append(hrank([{"name": f"{r['name']} — {r.gp_class}" + (f", b. {yr(r.birth_year)}" if pd.notna(r.birth_year) else "") + (f", {r.birthplace}" if isinstance(r.birthplace, str) else ""),
                                "value": float(r.sitelinks), "ref": {"type": "hex", "id": r.hex_id}}
                               for _, r in gtop.iterrows()], "Most famous Great People (Wikipedia editions)"))
    A.append({"key": "culture", "name": "Cultural Advisor", "title": "Patron of the Arts", "icon": "🎭",
              "intro": "Culture comes from World Heritage, museums and the artists, writers, musicians and film-makers each place has produced.",
              "insights": ci, "rankings": cul_rank})

    # ------------------------------------------------ Religion
    ri = []
    if "religion_major" in D:
        dd = D[D.pop_total.notna()]
        for r, lab in [("hindu", "Hindu"), ("muslim", "Muslim"), ("buddhist", "Buddhist"), ("christian", "Christian"), ("sikh", "Sikh")]:
            if f"rel_{r}" in dd:
                n = float(np.nansum(dd[f"rel_{r}"] * dd.pop_total))
                maj = int((dd.religion_major == r).sum())
                ri.append(ins(f"{lab}: {fmt_num(n)} adherents at the latest censuses; the largest faith in {maj} districts."))
    relig = ctx.get("culture/points_religious_sites.parquet")
    rr = []
    if relig is not None and len(relig):
        for trad in relig.tradition.dropna().value_counts().index[:6]:
            t = relig[relig.tradition == trad].sort_values("sitelinks", ascending=False).head(6)
            rr.append(hrank([{"name": r_["name"], "value": float(r_.sitelinks), "ref": {"type": "hex", "id": r_.hex_id}} for _, r_ in t.iterrows()], f"Most renowned {trad} sites (Wikipedia editions)"))
    rr += [drank(D, "rel_muslim", title="Most Muslim districts in India", fmt="share", filt=lambda d: d.country == "IND"),
           drank(D, "rel_hindu", title="Most Hindu districts outside India", fmt="share", filt=lambda d: d.country != "IND"),
           drank(D, "rel_christian", title="Most Christian districts", fmt="share"),
           drank(D, "rel_buddhist", title="Most Buddhist districts", fmt="share")]
    A.append({"key": "religion", "name": "Religious Advisor", "title": "Voice of the Faithful", "icon": "🕉️",
              "intro": "The birthplace of four world religions — Hinduism, Buddhism, Jainism and Sikhism — and home to over a quarter of the world's Muslims. Faith yield counts places of worship and renowned holy sites.",
              "insights": ri, "rankings": rr})

    # ------------------------------------------------ Growth (Food)
    fi = []
    crop = sc.groupby("crop").size().sort_values(ascending=False)
    if len(crop):
        fi.append(ins(f"Rice is king: it is the most valuable crop on {crop.get('rice', 0):,} hexes; wheat leads on {crop.get('wheat', 0):,}, cotton on {crop.get('cotton', 0):,}."))
    tf = sc.sort_values("crop_value", ascending=False).head(10)
    fi.append(ins("The richest farmland is in the two Punjabs, the Gangetic plain and the deltas — where floodplains and canals meet monsoon rain."))
    def hexname(r):
        d = int(r.district) if pd.notna(r.district) else -1
        place = f"{D.name.values[d]}, {D.admin1.values[d]}" if 0 <= d < len(D) else (r.river_name or "Farm hex")
        return f"{place} — {CROP_NAME.get(r.crop, str(r.crop).replace('_', ' '))}" if isinstance(r.crop, str) else place
    ranks_f = [hrank([{"name": hexname(r), "value": float(r.crop_value / 1e6), "ref": {"type": "hex", "id": r.id}} for _, r in tf.iterrows()], "Most productive farm hexes (crop value, $ M; main crop)", fmt="float1"),
               drank(D, "crop_value", title="Top farming districts (crop value, int$)", fmt="usd")]
    A.append({"key": "growth", "name": "Growth Advisor", "title": "Minister of Granaries", "icon": "🌾",
              "intro": "Food is the real value of crops grown on each hex (MapSPAM), plus herds and fisheries. The monsoon decides everything: look at the Monsoon lens.",
              "insights": fi, "rankings": ranks_f})

    # ------------------------------------------------ Industry (Production)
    pw = ctx.get("infra/points_power.parquet")
    ii = [ins(f"Mapped power-station capacity: {nat.power.sum()/1000:,.0f} GW, {nat.power.get('IND', 0)/nat.power.sum()*100:.0f}% of it in India (WRI Global Power Plant Database, plants up to 2021 — far more solar has been built since).")] if nat.power.sum() > 0 else []
    pr = []
    if pw is not None and len(pw):
        p = pw[pw.in_scope.fillna(True).astype(bool)].sort_values("capacity_mw", ascending=False)
        fuel = p.groupby("fuel").capacity_mw.sum().sort_values(ascending=False)
        ii.append(ins("Capacity by fuel: " + ", ".join(f"{k} {v/1000:,.0f} GW" for k, v in fuel.head(5).items()) + "."))
        pr.append(hrank([{"name": f"{pretty_power(r['name'])} ({r.fuel})", "value": float(r.capacity_mw), "ref": {"type": "hex", "id": r.hex_id}} for _, r in p.head(12).iterrows()], "Largest power stations (MW)"))
    ep = [c for c in cities if c.get("epithet") and "non-farm workers" in (c.get("epithet_why") or "")]
    for c in sorted(ep, key=lambda c: -c["pop"])[:4]:
        ii.append(ins(f"{c['name']} — “{c['epithet']}”: {c['epithet_why']}.", {"type": "city", "id": c["id"]}))
    pr += [crank(cities, lambda c: c["yields"].get("prod", 0), title="Production yield by city"),
           drank(D, "share_manufacturing", title="Most industrial districts (manufacturing share of workers)", fmt="share") if "share_manufacturing" in D else None,
           drank(D, "share_mining", title="Mining districts (share of workers)", fmt="share") if "share_mining" in D else None]
    A.append({"key": "industry", "name": "Industry Advisor", "title": "Master of Forges", "icon": "⚒️",
              "intro": "Production combines power stations, mines and industrial land with the hills and forests Civ players know. City epithets come from each city's real industrial specialization.",
              "insights": ii, "rankings": [x for x in pr if x]})

    # ------------------------------------------------ Trade & infrastructure
    ap = ctx.get("infra/points_airports.parquet"); po = ctx.get("infra/points_ports.parquet")
    ti = []
    tr = []
    if ap is not None and len(ap):
        a = ap[ap.pax_annual.notna()].sort_values("pax_annual", ascending=False)
        if len(a):
            ti.append(ins(f"Busiest airport: {a.iloc[0]['name']} with {a.iloc[0].pax_annual/1e6:.1f} M passengers" + (f" ({a.iloc[0].pax_period})." if isinstance(a.iloc[0].pax_period, str) and a.iloc[0].pax_period else "."), {"type": "hex", "id": a.iloc[0].hex_id}))
            tr.append(hrank([{"name": r["name"] + (f" ({r.pax_period})" if isinstance(r.pax_period, str) and r.pax_period else ""), "value": float(r.pax_annual / 1e6), "ref": {"type": "hex", "id": r.hex_id}} for _, r in a.head(12).iterrows()], "Busiest airports (M passengers per year)", fmt="float1"))
    if po is not None and len(po):
        p = po[po.cargo_mt.notna()].sort_values("cargo_mt", ascending=False)
        if len(p):
            per = lambda r: f" ({r.cargo_period})" if isinstance(r.cargo_period, str) and r.cargo_period and "not stated" not in r.cargo_period else ""
            ti.append(ins(f"Biggest port by cargo: {p.iloc[0]['name']} ({p.iloc[0].cargo_mt:.0f} Mt{per(p.iloc[0]).replace(' (', ', ').replace(')', '')}).", {"type": "hex", "id": p.iloc[0].hex_id}))
            tr.append(hrank([{"name": r["name"] + per(r), "value": float(r.cargo_mt), "ref": {"type": "hex", "id": r.hex_id}} for _, r in p.head(12).iterrows()], "Busiest seaports (Mt cargo per year)", fmt="float1"))
    ti.append(ins(f"Railway track on the map: {sc.rail_km.sum():,.0f} km (every track counted)."))
    tr.append(drank(D, "rail_km", title="Districts with most railway track (km)", fmt="int"))
    if "hh_electricity" in D:
        tr.append(drank(D, "hh_electricity", asc=True, title="Lowest household electricity access (census)", fmt="share"))
    A.append({"key": "trade", "name": "Trade Advisor", "title": "Lord of Caravans", "icon": "🚂",
              "intro": "Airports, seaports, railways and highways — the trade routes of the subcontinent.",
              "insights": ti, "rankings": tr})

    # ------------------------------------------------ Military & borders
    disputes = ctx.get("grid/disputes.json") or []
    mi = [ins(f"{len(disputes)} disputed areas touch the map ({sum(d['area_km2'] for d in disputes):,.0f} km²). They are drawn with hatching on de facto lines of control; the Worldview menu shows each government's claims.")]
    for d in sorted(disputes, key=lambda d: -d["area_km2"])[:5]:
        mi.append(ins(f"{d['name']}: {d['note']} ({d['area_km2']:,.0f} km²)."))
    mil = ctx.get("infra/points_military.parquet")
    mr = []
    if mil is not None and len(mil) and "area_km2" in mil:
        mil = mil[~mil.kind.isin(["military_danger_area"]) & mil.hex_id.notna()]  # exclusion zones are not bases (North Sentinel)
        m = mil.sort_values("area_km2", ascending=False).head(10)
        mr.append(hrank([{"name": r["name"] if isinstance(r["name"], str) and r["name"] else "Military area", "value": float(r.area_km2), "ref": {"type": "hex", "id": r.hex_id}} for _, r in m.iterrows()], "Largest mapped military areas (km², OpenStreetMap)", fmt="float1"))
    mr.append({"title": "Disputed areas (km²)", "table": "hex", "column": "", "format": "int",
               "rows": [{"name": f"{d['name']} — {d['note']}", "value": d["area_km2"]} for d in sorted(disputes, key=lambda d: -d["area_km2"])]})
    A.append({"key": "military", "name": "Military Advisor", "title": "Warden of the Marches", "icon": "🛡️",
              "intro": "Encampments come from mapped military land and cantonments. This map takes no side in border disputes: it shows who administers each area today, hatches every disputed area, and lets you view each country's official claims.",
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
            ei.append(ins(f"{dis_name(d)}: {int(d.get('deaths') or 0):,} deaths." + (f" {dis_desc(d)}" if dis_desc(d) else ""), {"type": "hex", "id": d["hex_id"]} if d.get("hex_id") else None))
        er.append({"title": "Deadliest disasters since 1900", "table": "hex", "column": "", "format": "int", "unit": "deaths",
                   "rows": [prune_row({"name": dis_name(d), "value": float(d.get("deaths") or 0), "ref": {"type": "hex", "id": d["hex_id"]} if d.get("hex_id") else None}) for d in nd[:15]]})
    ei.append(ins(f"Protected areas cover {np.nansum(sc.protected)*346/1e3:,.0f} thousand km² of the map; tree cover averages {np.nanmean(sc.forest)*100:.0f}%."))
    wet = sc.sort_values("precip", ascending=False).head(1)
    if len(wet):
        ei.append(ins(f"Wettest hex: {wet.iloc[0].precip:,.0f} mm a year (WorldClim) near Mawsynram–Cherrapunji; the Thar gets under 250 mm.", {"type": "hex", "id": wet.iloc[0].id}))
    er.append(drank(D, "hazard", title="Most disaster-exposed districts (risk score)", fmt="int"))
    er.append(drank(D, "forest", title="Most forested districts (tree cover)", fmt="share"))
    A.append({"key": "environment", "name": "Environment Advisor", "title": "Steward of the Land", "icon": "🌿",
              "intro": "Monsoons, cyclones, earthquakes and floods shape life here. Himalayan quakes, Bay of Bengal cyclones and Indus floods dominate the disaster record.",
              "insights": ei, "rankings": er})

    # ------------------------------------------------ Diplomacy / Demographics
    di = []
    for iso in nat.sort_values("pop", ascending=False).index:
        r = nat.loc[iso]
        nc = sum(1 for c in cities if c["country"] == iso)
        di.append(ins(f"{NAMES[iso]}: {fmt_num(r['pop'])} people (WorldPop 2025), {nc} {'city' if nc == 1 else 'cities'} on the map, {int(sc[sc.admin == iso].shape[0]):,} hexes."))
    dr = [crank(cities, lambda c: c["pop"], title="Largest cities (population: urban centre or census city, 2025)", f=lambda c: not c.get("pop_estimate")),
          drank(D, "pop_total", title="Most populous districts (census)", fmt="int"),
          drank(D, "density", title="Densest districts (people per km²)", fmt="int"),
          drank(D, "sex_ratio", asc=True, title="Lowest sex ratio (females per 1000 males)", fmt="int")]
    A.append({"key": "diplomacy", "name": "Diplomatic Advisor", "title": "Envoy to the Seven Courts", "icon": "🕊️",
              "intro": "Seven sovereign nations share one subcontinent. Each civilization's people, cities and lands at a glance.",
              "insights": di, "rankings": dr})
    for a in A:
        a["rankings"] = [r for r in a["rankings"] if r and r.get("rows")]
    return {"advisors": A}
