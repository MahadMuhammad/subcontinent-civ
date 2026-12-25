"""Wow-feature data: monsoon animation, "Did you know?" fact cards and the guided tour.

Called at the end of 90_build_app.py with the final in-memory tables, so every number here is the
same number the app shows elsewhere.  Every fact/tour text is computed from our data; each fact
cites ids that exist in sources.json (facts whose sources cannot be resolved are dropped).

Outputs (app/public/data/):
  monsoon.json  {months, unit, source, max, data:{"1".."12": b64 <u2 per hex (mm, 65535 = no data)}, onset: b64 u1}
  facts.json    [{text, category, ref?, sources}]
  tour.json     {title, stops:[{id,title,text,x,y,zoom,lens,era,city,pedia,layers,worldview,dwell}]}
"""
from __future__ import annotations

import base64
import re

import numpy as np
import pandas as pd


CN = {"IND": "India", "PAK": "Pakistan", "BGD": "Bangladesh", "NPL": "Nepal", "BTN": "Bhutan", "LKA": "Sri Lanka", "MDV": "Maldives"}
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
MONTH_FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
NODATA = 65535
# capacity added after the WRI Global Power Plant Database snapshot (2021), for plants named in facts
MDV_LAND_KM2 = 298  # land area of the Maldives (Wikipedia, "Maldives"); its 86 hexes are mostly sea
POWER_LATER = {"Tarbela": " (4,888 MW since its fourth extension came online in 2018)"}
CATEGORIES = {"people", "land", "economy", "history", "culture", "nature", "cities", "faith", "science"}

# primary census source per country (district-level facts cite the column's sources restricted to that country)
CENSUS_SRC = {"IND": {"census2011_pca", "census2011_hlpca", "census2011_c01", "census2011_c16", "census2011_b18", "pigshell_mirror",
                      "danofer_mirror", "nfhs5_district", "nfhs5_mirror", "datameet_census2011_districts"},
              "PAK": {"pbs_census2023", "pbs_census2023_t11", "ajk_glance2025", "gb_glance2024"},
              "BGD": {"bbs_phc2022_hdx", "bbs_phc2022"}, "NPL": {"nso_nepal_census2021_wiki", "cbs_nepal_2021"},
              "LKA": {"dcs_cph2024_tables", "dcs_cph2024_report"}, "BTN": {"nsb_phcb2017_wiki"},
              "MDV": {"mbs_census2022", "maldives_constitution"}}


# ------------------------------------------------------------------ formatting helpers
def n0(v):
    return f"{int(round(float(v))):,}"


def n1(v):
    return f"{float(v):,.1f}"


def big(v):
    v = float(v)
    if abs(v) >= 1e9:
        return f"{v/1e9:,.2f} billion"
    if abs(v) >= 1e6:
        return f"{v/1e6:,.1f} million"
    return n0(v)


def pct(v, nd=0):
    return f"{float(v)*100:.{nd}f}%"


def yr(y):
    y = int(y)
    return f"{-y} BCE" if y < 0 else f"{y} CE" if y < 600 else str(y)


def b64(arr, dtype):
    return base64.b64encode(np.ascontiguousarray(arr, dtype=dtype).tobytes()).decode()


# ================================================================== MONSOON
def build_monsoon(ctx, hexes):
    """Monthly WorldClim 2.1 precipitation normals per hex, aligned to hexes.json order."""
    T = ctx.get("terrain/hex_terrain.parquet")
    n = len(hexes)
    if T is None:
        return {"months": MONTHS, "unit": "mm", "source": "worldclim_2_1", "max": 0,
                "data": {str(m): b64(np.full(n, NODATA), "<u2") for m in range(1, 13)}, "onset": b64(np.zeros(n), "u1")}
    T = T.drop_duplicates("hex_id").set_index("hex_id").reindex(hexes.id.values)
    P = np.stack([T[f"precip_{m:02d}_mm"].to_numpy(dtype=float) for m in range(1, 13)], axis=1)  # n x 12
    filled = T["climate_filled"].fillna(True).astype(bool).to_numpy() if "climate_filled" in T else np.zeros(n, bool)
    land_in = ((hexes.scope.values == 1) & (hexes.water.values == 0))
    # real WorldClim pixel, or an in-scope land hex (tiny atolls) gap-filled from the nearest hex (<300 km)
    has = np.isfinite(P).all(axis=1) & (~filled | land_in)
    vals = np.where(has[:, None], np.clip(np.round(P), 0, NODATA - 1), NODATA).astype(np.uint16)
    mx = float(np.percentile(P[has], 99)) if has.any() else 0.0
    # onset proxy: first month from May on with >= 100 mm of rain (0 = none)
    onset = np.zeros(n, np.uint8)
    for m in range(12, 4, -1):  # iterate backwards so the earliest qualifying month wins
        onset[has & (P[:, m - 1] >= 100)] = m
    out = {"months": MONTHS, "unit": "mm", "source": "worldclim_2_1", "period": "1970-2000 normals",
           "max": int(round(mx)), "data": {str(m): b64(vals[:, m - 1], "<u2") for m in range(1, 13)},
           "onset": b64(onset, "u1"),
           "onset_note": "Rough proxy for monsoon arrival: the first month from May onward whose 1970-2000 mean rainfall "
                         "reaches 100 mm (0 = never). Monthly normals cannot resolve onset dates; this is not the IMD onset date.",
           "note": "WorldClim 2.1 monthly precipitation normals (1970-2000), mean of ~4.6 km pixels per 20 km hex. "
                   "65535 = no data (open sea). Interpolated normals smooth extremes (Mawsynram hex ~6,800 mm/yr vs ~11,800 mm gauge)."}
    ctx.cache["_monsoon_P"] = (P, has, onset)
    print(f"  monsoon: {int(has.sum())} hexes with data, p99 monthly {mx:.0f} mm")
    return out


# ================================================================== FACTS
class Facts:
    def __init__(self, known_sources):
        self.known = known_sources
        self.items = []
        self.dropped = 0

    def add(self, text, cat, sources, ref=None):
        assert cat in CATEGORIES, cat
        src = [s for s in dict.fromkeys(sources or []) if s in self.known]
        if not src or not text:
            self.dropped += 1
            return
        text = re.sub(r"\s+", " ", text).strip()
        if any(f["text"] == text for f in self.items):
            return
        f = {"text": text, "category": cat, "sources": src}
        if ref is not None:
            f["ref"] = ref
        self.items.append(f)


def _safe(fn, name):
    try:
        fn()
    except Exception as e:  # one broken generator must not break the build
        import traceback
        print(f"  WARNING facts block '{name}' failed: {e!r}")
        traceback.print_exc(limit=2)


def build_facts(ctx, hexes, D, cities, wonders, features, eras, pedia, sources, coldict, meta):
    known = {s["id"] for s in sources}
    F = Facts(known)
    land = hexes[(hexes.scope == 1) & (hexes.water == 0) & hexes.admin.isin(list(CN))].copy()
    D = D.reset_index(drop=True)
    layers = features.get("layers", {})
    city_by_name = {}
    for c in cities:
        city_by_name.setdefault(c["name"], c)

    def csrc(col, countries=None):
        s = list((coldict.get(col) or {}).get("sources") or [])
        if countries:
            allowed = set().union(*[CENSUS_SRC.get(c, set()) for c in countries])
            r = [x for x in s if x in allowed]
            return r or s
        return s

    def dname(i):
        r = D.iloc[int(i)]
        a1 = r.admin1 if isinstance(r.admin1, str) and r.admin1 and r.admin1 not in r["name"] else None
        cn = CN.get(r.country, r.country)
        if a1 is None and r["name"].endswith(")"):  # "Leh (Ladakh)" -> "Leh (Ladakh, India)"
            return f"{r['name'][:-1]}, {cn})"
        return f"{r['name']} ({a1 + ', ' if a1 else ''}{cn})"

    def hname(row):
        d = int(row.district) if pd.notna(row.district) else -1
        if 0 <= d < len(D):
            return dname(d)
        return CN.get(row.admin, row.admin)

    def hdist(row):
        """'Leh district (Ladakh, India)': a hex value is a district's hex, not its town (Leh town is far milder)."""
        n = hname(row)
        return n.replace(" (", " district (", 1) if " (" in n and pd.notna(row.district) else n

    def href(hid):
        return {"type": "hex", "id": str(hid)}

    def dref(i):
        return {"type": "district", "id": int(i)}

    def cref(c):
        return {"type": "city", "id": int(c["id"])}

    def items(key):
        return (layers.get(key) or {}).get("items", [])

    def lsrc(key):
        return (layers.get(key) or {}).get("sources", [])

    # ------------------------------------------------------------ LAND (climate, terrain, peaks, rivers)
    def land_facts():
        L = land
        w = L.loc[L.precip.idxmax()]
        F.add(f"The wettest hex on the map averages {n0(w.precip)} mm of rain a year, in {hdist(w)} near Mawsynram and Cherrapunji "
              f"(WorldClim 1970–2000 normals, which smooth the local rain-gauge extremes).", "land", ["worldclim_2_1"], href(w.id))
        d = L.loc[L.precip.idxmin()]
        F.add(f"The driest hex in the seven countries gets just {n0(d.precip)} mm of rain a year, in {hdist(d)}.", "land", ["worldclim_2_1"], href(d.id))
        nwet = int((L.precip >= 3000).sum()); ndry = int((L.precip < 250).sum())
        F.add(f"{nwet:,} land hexes receive more than 3,000 mm of rain a year, while {ndry:,} get less than 250 mm — desert-level dryness.",
              "land", ["worldclim_2_1"])
        t = L.loc[L.tmax.idxmax()]
        F.add(f"The hottest summers are in {hdist(t)}: the warmest month's average daily maximum reaches {n1(t.tmax)} °C.", "land", ["worldclim_2_1"], href(t.id))
        c = L.loc[L.tmin.idxmin()]
        F.add(f"The coldest winters are on a high-plateau hex of {hdist(c)}, on average {n0(c.elev)} m up, where the coldest month's average nightly minimum is {n1(c.tmin)} °C.", "land", ["worldclim_2_1"], href(c.id))
        m = L.loc[L.tmean.idxmax()]
        F.add(f"The warmest hex year-round is in {hdist(m)}, with a mean annual temperature of {n1(m.tmean)} °C.", "land", ["worldclim_2_1"], href(m.id))
        e = L.loc[L.elev.idxmax()]
        F.add(f"The highest hex on average is in {hdist(e)}: its mean ground elevation is {n0(e.elev)} m.",
              "land", ["copernicus_dem_glo90"], href(e.id))
        rel = L.relief.value_counts(normalize=True)
        F.add(f"{pct(rel.get(2, 0))} of the land hexes are mountains and {pct(rel.get(1, 0))} are hills; the rest is flat.", "land",
              ["copernicus_dem_glo90"])
        mdv = L[L.admin == "MDV"]
        if len(mdv):  # the elevation model's Maldives maximum (21 m) is buildings and trees, not ground
            F.add("The Maldives is the world's lowest-lying country: its ground averages about 1.5 m above sea level and its highest "
                  "natural point is only about 2.4 m.", "land", ["wikipedia"],
                  next((cref(c_) for c_ in cities if c_["country"] == "MDV" and c_.get("capital") == "national"), None))
        T = ctx.get("terrain/hex_terrain.parquet")
        if T is not None and "dist_coast_km" in T:
            Tt = T.set_index("hex_id").reindex(L.id.values)
            i = int(np.nanargmax(Tt.dist_coast_km.values))
            r = L.iloc[i]
            F.add(f"The land hex farthest from the sea is {n0(Tt.dist_coast_km.values[i])} km from the nearest coast, in {hdist(r)}.",
                  "land", ["copernicus_dem_glo90", "naturalearth"], href(r.id))
        terr = meta.get("terrain") or {}
        tc = L.terrain.value_counts()
        if len(tc):
            k = tc.index[0]
            nm = (terr.get(k) or {}).get("name", k) if isinstance(terr, dict) else k
            F.add(f"The most common terrain is {str(nm).lower()}: {int(tc.iloc[0]):,} of {len(L):,} land hexes ({tc.iloc[0]/len(L)*100:.0f}%).",
                  "land", ["esa_worldcover_2021", "worldclim_2_1", "copernicus_dem_glo90"])
        feat = L.feature.value_counts()
        fmeta = meta.get("features") or {}
        for k in ("mangrove", "glacier"):
            if k in feat.index:
                nm = (fmeta.get(k) or {}).get("name", k) if isinstance(fmeta, dict) else k
                F.add(f"{int(feat[k]):,} land hexes carry the {str(nm).lower()} feature on this map ({int(feat[k])*346:,} km² at 346 km² per hex).",
                      "nature", ["esa_worldcover_2021"])
        if "river_name" in hexes:
            rv = L[L.river.fillna(0) > 0] if "river" in L else L.iloc[0:0]
            if len(rv):
                F.add(f"{len(rv):,} land hexes ({len(rv)/len(L)*100:.0f}%) have a major river running through them.", "land", ["hydrorivers_v10"])
        ms = L.monsoon.dropna()
        if len(ms):
            F.add(f"On an average land hex, {pct(ms.mean())} of the year's rain falls in just four months, June to September; "
                  f"on {int((ms >= 0.8).sum()):,} hexes it is over 80%.", "land", ["worldclim_2_1"])

    def monsoon_facts():
        P, has, onset = ctx.cache.get("_monsoon_P", (None, None, None))
        if P is None:
            return
        lm = has & (hexes.scope.values == 1) & (hexes.water.values == 0)
        idx = np.where(lm)[0]
        sub = P[idx]
        i, m = np.unravel_index(np.nanargmax(sub), sub.shape)
        r = hexes.iloc[idx[i]]
        F.add(f"In the WorldClim grid, the rainiest single month on any hex is {MONTH_FULL[m]} in {hdist(r)}, averaging {n0(sub[i, m])} mm "
              f"(the grid smooths extremes: rain gauges at Cherrapunji and Mawsynram record wetter months).", "land", ["worldclim_2_1"], href(r.id))
        wm = np.nanargmax(sub, axis=1)
        cnt = np.bincount(wm, minlength=12)
        F.add(f"July is the wettest month on {cnt[6]:,} land hexes and August on {cnt[7]:,}; only {int(cnt[10:].sum() + cnt[:2].sum()):,} "
              f"hexes peak between November and February — mostly in southeast India and Sri Lanka, watered by the northeast monsoon.",
              "land", ["worldclim_2_1"])
        on = onset[idx]
        if (on == 6).any():
            F.add(f"Using a simple proxy (first month from May with at least 100 mm of rain), {int((on == 5).sum()):,} land hexes are already wet in May, "
                  f"{int((on == 6).sum()):,} turn wet in June and {int((on == 7).sum()):,} only in July; {int((on == 0).sum()):,} never reach 100 mm in any month.",
                  "land", ["worldclim_2_1"])
        jan = sub[:, 0]
        F.add(f"In January, {int((jan < 10).sum()):,} of {len(jan):,} land hexes get less than 10 mm of rain — the dry season before the monsoon.",
              "land", ["worldclim_2_1"])

    def peak_facts():
        pk = ctx.get("nature/points_peaks.parquet")
        if pk is None or not len(pk):
            return
        pk = pk.sort_values("elevation_m", ascending=False)
        lay = {it["name"]: it for it in items("peaks")}
        psrc = ["wikipedia_highest_mountains", "wikipedia_peak_articles", "wikidata"]

        def pref(name):
            it = lay.get(name)
            return href(it["hex"]) if it else None
        ev = pk.iloc[0]
        F.add(f"{ev['name']} is {n0(ev.elevation_m)} m high and was first climbed in {int(ev.first_ascent_year)}; it sits on the {ev.country.replace(', ', '–')} border.",
              "land", psrc, pref(ev["name"]))
        n8 = int((pk.elevation_m >= 8000).sum())
        F.add(f"Our peak list includes {n8} summits above 8,000 m, all in the Himalaya and Karakoram along the borders of Nepal, Pakistan, India and China.",
              "land", psrc)
        n7 = int((pk.elevation_m >= 7000).sum())
        F.add(f"{n7} of the {len(pk)} peaks in our list rise above 7,000 m.", "land", psrc)
        k2 = pk.iloc[1]
        F.add(f"{k2['name']}, at {n0(k2.elevation_m)} m, is the second-highest mountain in our list; it was first climbed in {int(k2.first_ascent_year)}.",
              "land", psrc, pref(k2["name"]))
        un = pk[pk.unclimbed.fillna(False).astype(bool)] if "unclimbed" in pk else pk[pk.first_ascent_year.isna()]
        if len(un):
            u = un.iloc[0]
            F.add(f"The highest peak in our list with no recorded ascent is {u['name']} ({n0(u.elevation_m)} m) on the {u.country.replace(', ', '–')} border.", "land", psrc, pref(u["name"]))
            mp = un[un.name.str.contains("Machapuchare", na=False)]
            if len(mp):
                F.add(f"Machapuchare ({n0(mp.iloc[0].elevation_m)} m) in Nepal has no recorded ascent to its summit in our peak data.", "land", psrc,
                      pref(mp.iloc[0]["name"]))
        fa = pk[pk.first_ascent_year.notna()]
        if len(fa):
            o = fa.sort_values("first_ascent_year").iloc[0]
            F.add(f"The earliest recorded first ascent among our peaks is {o['name']} ({n0(o.elevation_m)} m) in {int(o.first_ascent_year)}.", "land", psrc,
                  pref(o["name"]))

    def river_facts():
        rv = ctx.get("nature/rivers.json") or []
        rv = [r for r in rv if r.get("length_km")]
        if not rv:
            return
        src = ["wikipedia_rivers", "wikidata"]
        inreg = [r for r in rv if any(k in str(r.get("countries")) for k in ("India", "Pakistan", "Bangladesh", "Nepal", "Bhutan", "Sri Lanka"))]
        top = sorted(inreg, key=lambda r: -r["length_km"])[:3]
        F.add("The three longest rivers flowing through the region: " + ", ".join(f"{r['name']} ({n0(r['length_km'])} km)" for r in top) + ".", "land", src)
        ind_only = [r for r in inreg if str(r.get("countries")).strip() == "India"]
        if ind_only:
            g = max(ind_only, key=lambda r: r["length_km"])
            F.add(f"The {g['name']} ({n0(g['length_km'])} km) is the longest river in our list that flows through India alone.", "land", src)
        dis = [r for r in inreg if r.get("discharge_m3s")]
        if dis:
            d = max(dis, key=lambda r: r["discharge_m3s"])
            F.add(f"The {d['name']} carries the largest average flow in our river list: about {n0(d['discharge_m3s'])} m³ of water per second, "
                  f"gathering the Ganges and Brahmaputra before they reach the Bay of Bengal.", "land", src)
        bp = next((r for r in rv if r["name"] == "Brahmaputra"), None); gg = next((r for r in rv if r["name"] == "Ganges"), None)
        if bp and gg and bp.get("discharge_m3s") and gg.get("discharge_m3s"):
            F.add(f"The Brahmaputra is shorter than the Indus but carries about {bp['discharge_m3s']/gg['discharge_m3s']:.1f}× the average flow of the Ganges "
                  f"({n0(bp['discharge_m3s'])} vs {n0(gg['discharge_m3s'])} m³/s).", "land", src)
        sl = [r for r in rv if str(r.get("countries")).strip() == "Sri Lanka"]
        if sl:
            m = max(sl, key=lambda r: r["length_km"])
            F.add(f"The {m['name']} ({n0(m['length_km'])} km) is the longest Sri Lankan river in our list.", "land", src)
        ind = next((r for r in rv if r["name"] == "Indus"), None)
        if ind and ind.get("basin_area_km2"):
            F.add(f"The Indus drains a basin of about {n0(ind['basin_area_km2'])} km² — {ind['basin_area_km2']/346.4:,.0f} hexes' worth.", "land", src)

    # ------------------------------------------------------------ NATURE
    def nature_facts():
        sp = ctx.get("nature/species.json") or []
        W = ctx.get("nature/hex_wildlife.parquet")
        gsrc = ["gbif_occurrences", "gbif_species_api"]
        if W is not None and sp:
            Wl = W[W.hex_id.isin(set(land.id))].set_index("hex_id")
            tot = {s["key"]: float(Wl.get(f"sp_{s['key']}", pd.Series(dtype=float)).sum()) for s in sp}
            k = max(tot, key=tot.get)
            s = next(x for x in sp if x["key"] == k)
            F.add(f"The most-recorded flagship animal in GBIF on our map is the {s['name']}: {n0(tot[k])} occurrence records across the seven countries.",
                  "nature", gsrc)
            if "n_species" in Wl:
                h = Wl.n_species.idxmax()
                r = hexes[hexes.id == h].iloc[0]
                F.add(f"The hex with the most flagship species on record is in {hname(r)}: {int(Wl.n_species.max())} of our {len(sp)} flagship species "
                      f"have been recorded there.", "nature", gsrc, href(h))
            for key in ("bengal_tiger", "snow_leopard", "asiatic_lion", "indian_rhinoceros", "red_panda", "ganges_river_dolphin", "indus_river_dolphin"):
                col = f"sp_{key}"
                if col not in Wl or Wl[col].fillna(0).max() <= 0:
                    continue
                s = next((x for x in sp if x["key"] == key), None)
                if not s:
                    continue
                h = Wl[col].idxmax()
                r = hexes[hexes.id == h].iloc[0]
                nh = int((Wl[col].fillna(0) > 0).sum())
                F.add(f"{s['name']} records cluster most in {hname(r)} ({n0(Wl[col].max())} GBIF occurrences in one hex); the species has been "
                      f"recorded in {nh:,} hexes in all.", "nature", gsrc, href(h))
        if sp:
            nsym = 0
            for s in sp:
                sy = s.get("national_symbol_of") or []
                nat = [x for x in sy if x.split(" (")[0] in CN.values()]
                if not nat or len(sy) < 2 or nsym >= 5:
                    continue
                nsym += 1
                F.add(f"The {s['name']} is an official symbol of " + ", ".join(x.replace("_", " ") for x in sy[:-1]) + " and " + sy[-1].replace("_", " ") + ".",
                      "nature", ["wikipedia_symbols", "wikipedia_species"])
            en = [s for s in sp if s.get("iucn") in ("EN", "CR")]
            if en:
                F.add(f"{len(en)} of our {len(sp)} flagship species are classed Endangered or Critically Endangered by the IUCN, including the "
                      + ", ".join(s["name"] for s in en[:4]) + ".", "nature", ["wikipedia_species", "gbif_species_api"])
        pa = [it for it in items("protected") if it["props"].get("area_km2") and not re.match(r"^(Nature Reserve|Protected Area|National Park)$", it["name"])]
        if pa:
            p = max(pa, key=lambda it: it["props"]["area_km2"])
            F.add(f"The largest named protected area on the map is {p['name']}, covering about {n0(p['props']['area_km2'])} km².", "nature", lsrc("protected"),
                  href(p["hex"]))
        L = land
        if "forest" in L:
            g = L.groupby("admin").forest.mean()
            g = g[g.index.isin(CN)]
            F.add(f"{CN[g.idxmax()]} is the most wooded of the seven countries, with {pct(g.max())} average tree cover per hex "
                  f"(India {pct(g.get('IND', 0))}, Pakistan {pct(g.get('PAK', 0))}).", "nature", ["esa_worldcover_2021"])
        if "forest" in D:
            dd = D[(D.n_hex.fillna(0) >= 3) & D.forest.notna()]
            i = dd.forest.idxmax()
            F.add(f"The most forested district is {dname(i)}, with {pct(dd.forest.max(), 1)} tree cover.", "nature", ["esa_worldcover_2021"], dref(i))
        ws = items("wildlife")
        if ws:
            F.add(f"The Wildlife layer marks {len(ws)} famous sanctuaries and national parks known for their flagship species.", "nature", lsrc("wildlife"))

    # ------------------------------------------------------------ PEOPLE
    def people_facts():
        tot = meta.get("totals", {})
        allp = (tot.get("ALL") or {}).get("pop")
        if allp:
            ip = tot["IND"]["pop"]
            F.add(f"The seven countries are home to {big(allp)} people (WorldPop 2025 estimate); India alone accounts for {ip/allp*100:.0f}%.", "people",
                  ["worldpop_r2025a"])
            dens = {k: v["pop"] / max(1, (meta["national"][k]["hexes"]) * 346.4) for k, v in tot.items() if k in CN}
            # Maldives hexes are mostly sea: use its land area (298 km², Wikipedia) instead of hex area
            if tot.get("MDV", {}).get("pop"):
                dens["MDV"] = tot["MDV"]["pop"] / MDV_LAND_KM2
            b = max(dens, key=dens.get)
            big_ = max((k for k in dens if k != "MDV"), key=dens.get)
            if b == "MDV":
                F.add(f"The Maldives is the most crowded of the seven countries: about {n0(dens['MDV'])} people per km² on its {MDV_LAND_KM2} km² of islands. "
                      f"Among the larger countries {CN[big_]} leads with about {n0(dens[big_])}, against {n0(dens['IND'])} in India and {n0(dens['BTN'])} in Bhutan.",
                      "people", ["worldpop_r2025a", "wikipedia"])
            else:
                F.add(f"{CN[b]} is the most crowded of the seven countries on this map: about {n0(dens[b])} people per km² of land, "
                      f"against {n0(dens['IND'])} in India and {n0(dens['BTN'])} in Bhutan.", "people", ["worldpop_r2025a"])
            mv = tot.get("MDV", {}).get("pop")
            if mv:
                F.add(f"The Maldives has about {big(mv)} people on {meta['national']['MDV']['hexes']} hexes of coral islands — "
                      f"the smallest population of the seven.", "people", ["worldpop_r2025a"])
        L = land
        h = L.loc[L.density.idxmax()]
        F.add(f"The most densely populated hex is in {hname(h)}: about {n0(h.density)} people per km², or {big(h['pop'])} people in 346 km².", "people",
              ["worldpop_r2025a"], href(h.id))
        nm = int((L["pop"] >= 1e6).sum())
        F.add(f"{nm} hexes each hold more than a million people.", "people", ["worldpop_r2025a"])
        n0p = int((L["pop"] < 346).sum())
        F.add(f"{n0p:,} land hexes have fewer than one person per km² — mostly high mountains and desert.", "people", ["worldpop_r2025a"])
        dd = D[D.pop_total.notna()]
        i = dd.pop_total.idxmax(); r = D.iloc[i]
        F.add(f"The most populous district is {dname(i)} with {n0(r.pop_total)} people at the {int(r.census_year)} census.", "people",
              csrc("pop_total", [r.country]), dref(i))
        dd = D[D.density.notna() & (D.pop_total.fillna(0) > 1e5)]
        i = dd.density.idxmax(); r = D.iloc[i]
        F.add(f"{dname(i)} is the densest district: {n0(r.density)} people per km² ({int(r.census_year)} census).", "people", csrc("density", [r.country]), dref(i))
        dd = D[D.literacy_rate.notna() & (D.pop_total.fillna(0) > 1e5)]
        hi = dd.literacy_rate.idxmax(); lo = dd.literacy_rate.idxmin()
        F.add(f"The most literate district is {dname(hi)} at {D.literacy_rate.iat[hi]:.1f}% ({int(D.census_year.iat[hi])} census).", "people",
              csrc("literacy_rate", [D.country.iat[hi]]), dref(hi))
        F.add(f"The least literate district is {dname(lo)}, where {D.literacy_rate.iat[lo]:.1f}% of people can read and write ({int(D.census_year.iat[lo])} census).",
              "people", csrc("literacy_rate", [D.country.iat[lo]]), dref(lo))
        for iso in ("PAK", "BGD", "NPL", "LKA"):
            x = dd[dd.country == iso]
            if len(x):
                a = x.literacy_rate.idxmax(); b = x.literacy_rate.idxmin()
                F.add(f"In {CN[iso]}, district literacy ranges from {D.literacy_rate.iat[b]:.0f}% in {D.name.iat[b]} to {D.literacy_rate.iat[a]:.0f}% "
                      f"in {D.name.iat[a]} ({int(D.census_year.iat[a])} census).", "people", csrc("literacy_rate", [iso]), dref(a))
        if "literacy_gap" in D:
            x = D[D.literacy_gap.notna() & (D.pop_total.fillna(0) > 1e5)]
            i = x.literacy_gap.idxmax()
            F.add(f"The widest gap between men's and women's literacy is in {dname(i)}: {D.literacy_male.iat[i]:.0f}% of men but only "
                  f"{D.literacy_female.iat[i]:.0f}% of women can read.", "people", csrc("literacy_male", [D.country.iat[i]]), dref(i))
        x = D[D.sex_ratio.notna() & (D.pop_total.fillna(0) > 1e5)]
        a = x.sex_ratio.idxmax(); b = x.sex_ratio.idxmin()
        F.add(f"{dname(a)} has the highest sex ratio of any large district: {n0(D.sex_ratio.iat[a])} women per 1,000 men.", "people",
              csrc("sex_ratio", [D.country.iat[a]]), dref(a))
        F.add(f"{dname(b)} has the lowest sex ratio of any large district: {n0(D.sex_ratio.iat[b])} women per 1,000 men.",
              "people", csrc("sex_ratio", [D.country.iat[b]]), dref(b))
        if "life_exp" in L:
            a = L.loc[L.life_exp.idxmax()]; b = L.loc[L.life_exp.idxmin()]
            F.add(f"Life expectancy by subnational region runs from {n1(b.life_exp)} years (around {hname(b)}) to {n1(a.life_exp)} years "
                  f"(around {hname(a)}).", "people", ["gdl_shdi"], href(a.id))
        if "shdi" in L:
            a = L.loc[L.shdi.idxmax()]
            F.add(f"The highest subnational Human Development Index on the map is {a.shdi:.3f}, in the region around {hname(a)}.", "people",
                  ["gdl_shdi"], href(a.id))
        india = D[(D.country == "IND") & (D.pop_total.fillna(0) > 1e5)]
        for col, txt, asc in [("x_hh_computer", "households with a computer", False), ("x_hh_car", "households with a car, jeep or van", False),
                              ("x_hh_mobile", "households with a mobile phone", False), ("hh_electricity", "households with electric lighting", True),
                              ("x_hh_no_assets", "households owning none of the listed assets (radio, TV, phone, bicycle, two-wheeler, car)", False)]:
            if col in india and india[col].notna().any():
                i = india[col].idxmin() if asc else india[col].idxmax()
                word = "lowest" if asc else "highest"
                F.add(f"In India's 2011 census, {dname(i)} had the {word} share of {txt}: {pct(D[col].iat[i])}.", "people", csrc(col, ["IND"]), dref(i))
        # (child marriage is skipped: implausible district values, e.g. Chandigarh 64% — see docs/notes/extras_notes.md)
        for col, tpl, asc in [("x_nfhs_stunting", "Child stunting is highest in {d}: {v:.0f}% of children under five are too short for their age", False),
                              ("x_nfhs_stunting", "Child stunting is lowest in {d}, at {v:.0f}% of children under five", True),
                              ("x_nfhs_women_10yr_school", "{d} leads India in women's schooling: {v:.0f}% of women have 10 or more years of school", False),
                              ("x_nfhs_institutional_births", "{d} has the lowest share of births in a health facility in India: {v:.0f}%", True)]:
            if col in india and india[col].notna().any():
                i = india[col].idxmin() if asc else india[col].idxmax()
                v = float(D[col].iat[i]); v = v * 100 if v <= 1 else v
                F.add(tpl.format(d=dname(i), v=v) + " (NFHS-5, 2019–21).", "people", csrc(col, ["IND"]), dref(i))
        if "x_lang_count_1pct" in india:
            i = india.x_lang_count_1pct.idxmax()
            F.add(f"{dname(i)} is the most multilingual district in India's 2011 census: {int(D.x_lang_count_1pct.iat[i])} languages are each spoken "
                  f"by at least 1% of its people.", "culture", csrc("x_lang_count_1pct", ["IND"]), dref(i))
        if "x_pop_transgender" in D and D.x_pop_transgender.notna().any():
            F.add(f"Pakistan's 2023 census counted {n0(D.x_pop_transgender.sum())} transgender people.", "people", csrc("x_pop_transgender", ["PAK"]))
        if "x_pop_hijra" in D and D.x_pop_hijra.notna().any():
            F.add(f"Bangladesh's 2022 census counted {n0(D.x_pop_hijra.sum())} people as hijra (third gender).", "people", csrc("x_pop_hijra", ["BGD"]))
        if "x_internet_use_5plus" in D and D.x_internet_use_5plus.notna().any():
            x = D[D.x_internet_use_5plus.notna()]
            a = x.x_internet_use_5plus.idxmax(); b = x.x_internet_use_5plus.idxmin()
            va, vb = float(D.x_internet_use_5plus.iat[a]), float(D.x_internet_use_5plus.iat[b])
            va, vb = (va * 100, vb * 100) if va <= 1 else (va, vb)
            F.add(f"In Bangladesh's 2022 census, internet use (age 5+) ranged from {vb:.0f}% in {D.name.iat[b]} to {va:.0f}% in {D.name.iat[a]}.", "people",
                  csrc("x_internet_use_5plus", ["BGD"]), dref(a))
        if "lang_main" in D:
            nl = D.lang_main.dropna().nunique()
            top = D.groupby("lang_main").pop_total.sum().sort_values(ascending=False)
            F.add(f"{nl} different languages are the main language of at least one district; by census population of those districts the biggest are "
                  + ", ".join(top.index[:3]) + ".", "culture", csrc("lang_main"))
        if "lang_family" in D and D.lang_family.notna().any():
            fam = D.groupby("lang_family").pop_total.sum().sort_values(ascending=False)
            F.add(f"Districts whose main language is {fam.index[0]} hold {fam.iloc[0]/fam.sum()*100:.0f}% of the census population; "
                  f"{fam.index[1]} districts hold {fam.iloc[1]/fam.sum()*100:.0f}%.", "culture", ["glottolog", "wikipedia"])
        if "script" in D and D.script.notna().any():
            F.add(f"District main languages here are written in {D.script.dropna().nunique()} different scripts.", "culture", ["wikipedia", "glottolog"])

    # ------------------------------------------------------------ FAITH
    def faith_facts():
        dd = D[D.pop_total.notna()]
        rs = csrc("rel_hindu")
        tot = {r: float(np.nansum(dd[f"rel_{r}"] * dd.pop_total)) for r in ("hindu", "muslim", "buddhist", "christian", "sikh", "jain") if f"rel_{r}" in dd}
        F.add("By the latest censuses (district totals), the region counts " + ", ".join(f"{big(v)} {k.title()}s" if k != "buddhist" else f"{big(v)} Buddhists"
                                                                              for k, v in sorted(tot.items(), key=lambda t: -t[1])[:4]) + ".",
              "faith", rs)
        big_ = dd[dd.pop_total > 1e5]
        for col, lab, filt in [("rel_christian", "Christian", None), ("rel_sikh", "Sikh", None), ("rel_buddhist", "Buddhist", lambda d: ~d.country.isin(["LKA", "BTN"])),
                               ("rel_jain", "Jain", None), ("rel_muslim", "Muslim", lambda d: d.country == "IND"),
                               ("rel_hindu", "Hindu", lambda d: d.country == "PAK"), ("rel_hindu", "Hindu", lambda d: d.country == "BGD"),
                               ("rel_muslim", "Muslim", lambda d: d.country == "LKA"), ("rel_christian", "Christian", lambda d: d.country == "PAK"),
                               ("rel_buddhist", "Buddhist", lambda d: d.country == "BGD")]:
            x = big_ if filt is None else big_[filt(big_)]
            x = x[x[col].notna()]
            if not len(x):
                continue
            i = x[col].idxmax()
            scope = "" if filt is None else (" outside Sri Lanka and Bhutan" if col == "rel_buddhist" and "LKA" not in set(x.country) and len(set(x.country)) > 1
                                             else f" in {CN[D.country.iat[i]]}")
            F.add(f"The district with the highest {lab} share{scope} is {dname(i)}: {pct(D[col].iat[i])} of its people ({int(D.rel_year.iat[i]) if pd.notna(D.rel_year.iat[i]) else int(D.census_year.iat[i])} census).",
                  "faith", csrc(col, [D.country.iat[i]]), dref(i))
        if "x_rel_kirat" in D and D.x_rel_kirat.notna().any():
            i = D.x_rel_kirat.idxmax()
            F.add(f"Kirat, the indigenous faith of the Kirati peoples, is followed by {pct(D.x_rel_kirat.iat[i])} of people in {dname(i)} (Nepal 2021 census).",
                  "faith", csrc("x_rel_kirat", ["NPL"]), dref(i))
        if "religion_major" in D:
            vc = D.religion_major.value_counts()
            F.add("Largest faith by district: " + ", ".join(f"{k.title()} in {v:,}" for k, v in vc.head(5).items()) + " districts.", "faith", rs)
        ws = items("worship")
        if ws:
            byt = {}
            for it in ws:
                t = it["props"].get("tradition")
                if re.search(r"Ellora|Elephanta", it["name"]):
                    continue  # multi-faith cave complexes (Hindu, Buddhist, Jain) — not ranked under one tradition
                if t and it["props"].get("sitelinks") and (t not in byt or it["props"]["sitelinks"] > byt[t]["props"]["sitelinks"]):
                    byt[t] = it
            for t, it in sorted(byt.items(), key=lambda kv: -kv[1]["props"]["sitelinks"])[:6]:
                F.add(f"The most widely documented {t} site on the map is {it['name']}, with articles in {it['props']['sitelinks']} Wikipedia language editions.",
                      "faith", lsrc("worship"), href(it["hex"]))
        L = land
        h = L.loc[L.faith.idxmax()]
        F.add(f"The hex with the highest Faith yield ({int(h.faith)}) is in {hname(h)}.", "faith", ["wikidata", "osm"], href(h.id))

    # ------------------------------------------------------------ ECONOMY
    def economy_facts():
        tot = meta.get("totals", {})
        g = (tot.get("ALL") or {}).get("gdp_usd")
        gsrc = ["kummu_gdppc_v4", "worldpop_r2025a", "wb_wdi"]
        if g:
            F.add(f"Together the seven countries produce about ${g/1e12:.1f} trillion of GDP a year at purchasing-power parity.", "economy", gsrc)
        cs = sorted([c for c in cities if c.get("gdp")], key=lambda c: -c["gdp"])
        if len(cs) >= 3:
            F.add(f"The richest city territory is {cs[0]['name']}, with an economy of about ${cs[0]['gdp']/1e9:,.0f} billion (PPP), ahead of "
                  f"{cs[1]['name']} (${cs[1]['gdp']/1e9:,.0f} B) and {cs[2]['name']} (${cs[2]['gdp']/1e9:,.0f} B).", "economy", gsrc, cref(cs[0]))
            for iso in ("PAK", "BGD", "NPL", "LKA"):
                c = next((c for c in cs if c["country"] == iso), None)
                if c:
                    F.add(f"{CN[iso]}'s largest city economy is {c['name']}, at about ${c['gdp']/1e9:,.0f} billion (PPP).", "economy", gsrc, cref(c))
        L = land
        h = L.loc[L.gdp.idxmax()]
        F.add(f"The single richest hex, in {hname(h)}, produces about ${h.gdp/1e9:,.0f} billion a year.", "economy", gsrc, href(h.id))
        dd = D[D.gdp_pc.notna() & (D.n_hex.fillna(0) >= 1) & (D.pop_total.fillna(0) > 1e5)]
        a = dd.gdp_pc.idxmax()
        F.add(f"The district with the highest GDP per person is {dname(a)}, at about ${n0(D.gdp_pc.iat[a])} a year (PPP, gridded estimate).",
              "economy", gsrc, dref(a))
        n = L.loc[L.ntl.idxmax()]
        F.add(f"The brightest hex at night in satellite imagery is in {hname(n)}.", "economy", ["ntl_viirslike_v2"], href(n.id))
        cr = L.loc[L.crop_value.idxmax()]
        F.add(f"The most valuable farm hex is in {hname(cr)}, with crops worth about ${cr.crop_value/1e6:,.0f} million a year (MapSPAM, main crop: "
              f"{str(cr.crop).replace('_', ' ')}).", "economy", ["mapspam2010"], href(cr.id))
        cc = L.crop.value_counts()
        if len(cc):
            F.add(f"Rice is the most valuable crop on {int(cc.get('rice', 0)):,} hexes, wheat on {int(cc.get('wheat', 0)):,} and cotton on {int(cc.get('cotton', 0)):,}.",
                  "economy", ["mapspam2010"])
        if "livestock" in L and L.livestock.notna().any():
            lv = L.loc[L.livestock.idxmax()]
            F.add(f"The hex with the most livestock is in {hname(lv)}: about {n0(lv.livestock)} animals (cattle, buffalo, goats, sheep and more).", "economy",
                  ["glw4"], href(lv.id))
        # power
        pw = [it for it in items("power") if it["props"].get("capacity_mw")]
        if pw:
            from rules import pretty_power
            p = max(pw, key=lambda it: it["props"]["capacity_mw"])
            F.add(f"The biggest power station on the map is {pretty_power(p['name'])}, a {p['props']['fuel'].lower()}-fired plant of {n0(p['props']['capacity_mw'])} MW.",
                  "economy", lsrc("power"), href(p["hex"]))
            for fu, word in [("Hydro", "hydroelectric"), ("Nuclear", "nuclear"), ("Solar", "solar"), ("Gas", "gas-fired")]:
                xs = [it for it in pw if it["props"].get("fuel") == fu]
                if xs:
                    q = max(xs, key=lambda it: it["props"]["capacity_mw"])
                    # the WRI database stops in 2021: say so, and note known later expansions (World Bank: Tarbela T4, 2018)
                    nm_ = pretty_power(q["name"])
                    later = next((v for k, v in POWER_LATER.items() if k in nm_), "")
                    tail = " Far larger solar parks have been built since." if fu == "Solar" else ""
                    F.add(f"The largest {word} plant in our power-plant data (WRI, plants up to 2021) is {nm_}, listed at {n0(q['props']['capacity_mw'])} MW{later}.{tail}",
                          "economy", lsrc("power") + (["wikipedia"] if later else []), href(q["hex"]))
            fuel = {}
            for it in pw:
                fuel[it["props"].get("fuel")] = fuel.get(it["props"].get("fuel"), 0) + it["props"]["capacity_mw"]
            tt = sum(fuel.values())
            F.add(f"Coal supplies {fuel.get('Coal', 0)/tt*100:.0f}% of the {tt/1000:,.0f} GW of mapped power-station capacity; hydro {fuel.get('Hydro', 0)/tt*100:.0f}% "
                  f"(plants in the WRI database up to 2021 — much more solar has been built since).", "economy", lsrc("power"))
        ap = [it for it in items("airports") if it["props"].get("pax_annual")]
        if ap:
            ap.sort(key=lambda it: -it["props"]["pax_annual"])
            a = ap[0]
            F.add(f"The busiest airport is {a['name']}, with {a['props']['pax_annual']/1e6:.1f} million passengers ({a['props'].get('pax_period', '')}).",
                  "economy", lsrc("airports"), href(a["hex"]))
            for iso, nm in (("PAK", "Pakistan"), ("BGD", "Bangladesh"), ("LKA", "Sri Lanka"), ("NPL", "Nepal")):
                adm = dict(zip(hexes.id, hexes.admin))
                x = [it for it in ap if adm.get(it["hex"]) == iso]
                if x:
                    F.add(f"Among airports with passenger counts in our data, {nm}'s busiest is {x[0]['name']} ({x[0]['props']['pax_annual']/1e6:.1f} million passengers, "
                          f"{x[0]['props'].get('pax_period', '')}).", "economy", lsrc("airports"), href(x[0]["hex"]))
        po = [it for it in items("ports") if it["props"].get("cargo_mt")]
        if po:
            po.sort(key=lambda it: -it["props"]["cargo_mt"])
            p = po[0]
            F.add(f"The busiest seaport by cargo is {p['name']}, handling {n0(p['props']['cargo_mt'])} million tonnes ({p['props'].get('cargo_period', '')}).",
                  "economy", lsrc("ports"), href(p["hex"]))
            te = [it for it in po if it["props"].get("teu_m")]
            if te:
                t = max(te, key=lambda it: it["props"]["teu_m"])
                F.add(f"The busiest container port in our data is {t['name']}, with {t['props']['teu_m']:.2f} million TEU (twenty-foot containers) a year.",
                      "economy", lsrc("ports"), href(t["hex"]))
        F.add(f"The map counts {land.rail_km.sum():,.0f} km of railway track across the seven countries.", "economy", ["osm", "overture_2026_11"])
        x = D[D.rail_km.notna()]
        i = x.rail_km.idxmax()
        F.add(f"{dname(i)} has the most railway track of any district: {n0(D.rail_km.iat[i])} km.", "economy", ["osm", "overture_2026_11"], dref(i))
        # epithets: location quotients from Census of India B-18
        lq = []
        for c in cities:
            m = re.search(r"^(.+?): ([\d.]+)% of non-farm workers, ([\d.]+)× the national share", c.get("epithet_why") or "")
            if m:
                lq.append((float(m.group(3)), float(m.group(2)), m.group(1), c))
        lq.sort(key=lambda t: -t[0])
        seen = set()
        must = {"Bengaluru", "Firozabad", "Tiruppur", "Surat"}
        for q, share, sector, c in lq:
            if sector in seen or (len(seen) >= 5 and c["name"] not in must):
                continue
            seen.add(sector)
            sec = sector if sector[:2].isupper() else sector[0].lower() + sector[1:]
            F.add(f"{c['name']} earns its epithet “{c['epithet']}”: {sec} account for {share:.1f}% of its non-farm workers, "
                  f"{q:.1f}× the national share (Census of India 2011).", "cities", ["census2011_b18"], cref(c))
            if len(seen) >= 8:
                break
        dm = ctx.get("culture/points_tallest_dams.parquet")
        if dm is not None and len(dm):
            dm = dm[dm.in_scope.fillna(True).astype(bool) & dm.height_m.notna()].sort_values("height_m", ascending=False)
            ex = dm[dm.status == "existing"]
            if len(ex):
                t = ex.iloc[0]
                F.add(f"The tallest completed dam is {t['name']} in {CN.get(t.country, t.country)}: {n1(t.height_m).rstrip('0').rstrip('.')} m high"
                      + (f", completed in {int(t.completed)}." if pd.notna(t.completed) else "."), "economy", ["wikipedia_tallest_dams", "wikidata"], href(t.hex_id))
            uc = dm[dm.status == "under_construction"]
            if len(uc):
                F.add("Even taller dams are under construction: " + ", ".join(f"{r['name']} ({n0(r.height_m)} m, {CN.get(r.country, r.country)})"
                                                                               for _, r in uc.head(2).iterrows()) + ".", "economy",
                      ["wikipedia_tallest_dams", "wikidata"], href(uc.iloc[0].hex_id))
        co = items("companies")
        if co:
            cc = sorted(cities, key=lambda c: -sum((c.get("company_counts") or {}).values()))
            c = cc[0]
            F.add(f"{c['name']} hosts the most company headquarters on the map ({sum(c['company_counts'].values()):,} in its territory, Wikidata).",
                  "economy", lsrc("companies"), cref(c))
        st = [it for it in items("stadiums") if it["props"].get("capacity")]
        if st:
            s = max(st, key=lambda it: it["props"]["capacity"])
            F.add(f"The biggest stadium is {s['name']} with {n0(s['props']['capacity'])} seats" + (f" ({s['props']['sport']})" if s["props"].get("sport") else "") + ".",
                  "culture", lsrc("stadiums"), href(s["hex"]))

    # ------------------------------------------------------------ HISTORY
    def history_facts():
        if not eras or not eras.get("grid"):
            return
        P = eras["polities"]
        lm = ((hexes.scope.values == 1) & (hexes.water.values == 0))
        nl = int(lm.sum())
        best = {}
        for y, b in eras["grid"].items():
            a = np.frombuffer(base64.b64decode(b), dtype="<i2")
            v, c = np.unique(a[lm & (a >= 0)], return_counts=True)
            for pid, cnt in zip(v, c):
                if cnt > best.get(int(pid), (0, 0))[0]:
                    best[int(pid)] = (int(cnt), int(y))
        hs = ["cliopatria", "historical_basemaps", "wikipedia"]
        top = sorted(best.items(), key=lambda t: -t[1][0])
        p0, (c0, y0) = top[0]
        F.add(f"In our history snapshots, the {P[p0]['name']} covers the largest share of the map: {c0/nl*100:.0f}% of the seven countries' land hexes in {yr(y0)}.",
              "history", hs)
        for name in ("Maurya Empire", "Mughal Empire", "Gupta Empire", "Kushan Empire", "Delhi Sultanate", "Chola Empire"):
            pid = next((p["id"] for p in P if p["name"] == name), None)
            if pid is None or pid not in best:
                continue
            c, y = best[pid]
            F.add(f"At its largest extent in our snapshots ({yr(y)}), the {name} covered {c/nl*100:.0f}% of the land hexes of today's seven countries"
                  + (f" — {c*346.4/1e6:.2f} million km²." if c * 346.4 > 1e6 else f" — about {c*346.4/1000:,.0f} thousand km²."), "history", hs)
        onm = [p for p in P if p.get("on_map")]
        F.add(f"The History slider steps through {len(eras['years'])} snapshots from {yr(eras['years'][0])} to {eras['years'][-1]}, "
              f"showing {len(onm)} different states, empires and kingdoms.", "history", hs)
        caps = [p for p in onm if p.get("capital")]
        if caps:
            from collections import Counter
            cc = Counter(p["capital"].split(",")[0].split("(")[0].strip() for p in caps)
            c, n = cc.most_common(1)[0]
            F.add(f"{c} served as the capital of {n} of the polities in our history data — more than any other city.", "history", hs)
        tl = eras.get("timeline") or []
        if tl:
            t0 = min(tl, key=lambda e: e["year"])
            F.add(f"The earliest event on our timeline ({yr(t0['year'])}): {t0['text']}", "history",
                  t0.get("sources") or ["wikipedia"], href(t0["hex_id"]) if t0.get("hex_id") in idset else None)
        # disasters
        nd = ctx.get("hazards/disasters_notable.json") or []
        nd = sorted([d for d in nd if d.get("deaths")], key=lambda d: -d["deaths"])
        if nd:
            def dsrc(d):
                return [s for s in str(d.get("source") or "").split(";") if s] or ["ncei_hazards"]
            d = nd[0]
            where = " in East Pakistan (now Bangladesh)" if int(d.get("year") or 0) < 1971 and "BGD" in (d.get("countries") or []) else ""
            F.add(f"The deadliest disaster in our records is the {d['name']}{where}, which killed about {n0(d['deaths'])} people.", "history", dsrc(d),
                  href(d["hex_id"]) if d.get("hex_id") in idset else None)
            eq = [x for x in nd if x["type"] == "earthquake"]
            if eq:
                srcd = " in the NOAA NCEI database" if "ncei_hazards" in dsrc(eq[0]) else ""
                F.add(f"The deadliest earthquake in our records is the {eq[0]['name']} ({n0(eq[0]['deaths'])} deaths{srcd}).", "history", dsrc(eq[0]),
                      href(eq[0]["hex_id"]) if eq[0].get("hex_id") in idset else None)
            cy = [x for x in nd if x["type"] == "cyclone"]
            ncy = sum(1 for x in cy if x["deaths"] >= 10000)
            F.add(f"{ncy} cyclones in our records each killed 10,000 people or more; nearly all struck the coasts of the Bay of Bengal.", "history",
                  ["wikipedia_deadliest_tc", "ibtracs"])
            ts = [x for x in nd if x["type"] == "tsunami"]
            if ts:
                F.add(f"In the seven countries, the {ts[0]['name']} killed about {n0(ts[0]['deaths'])} people.", "history", dsrc(ts[0]),
                      href(ts[0]["hex_id"]) if ts[0].get("hex_id") in idset else None)
        q = [it for it in items("quakes") if it["props"].get("mag")]
        if q:
            m = max(q, key=lambda it: it["props"]["mag"])
            pl = m["props"].get("place") or m["name"]
            pl = pl if pl[:4].isdigit() else f"{pl} earthquake of {m['props'].get('time', '')[:4]}"
            F.add(f"The strongest earthquake on the map is the {pl}, magnitude {m['props']['mag']}.",
                  "nature", lsrc("quakes"), href(m["hex"]))
            F.add(f"The USGS catalogue places {len(q):,} earthquakes of magnitude 5 or more on the map.", "nature", lsrc("quakes"))
        L = land
        if "quakes" in L:
            h = L.loc[L.quakes.idxmax()]
            F.add(f"The most earthquake-prone hex is in {hname(h)}, with {int(h.quakes)} recorded quakes of M5+.", "nature", ["usgs_comcat"], href(h.id))
        if "cyclones" in L:
            h = L.loc[L.cyclones.idxmax()]
            F.add(f"{int(h.cyclones)} cyclone tracks have crossed the hex in {hname(h)} — the most of any land hex.", "nature", ["ibtracs"], href(h.id))
        fl = [it for it in items("floods") if it["props"].get("displaced")]
        if fl:
            f = max(fl, key=lambda it: it["props"]["displaced"])
            where = f["name"].split("—")[-1].strip()
            F.add(f"The flood that displaced the most people in the Dartmouth Flood Observatory record struck {where} in {f['props'].get('began', '')[:4]}: "
                  f"about {big(f['props']['displaced'])} people had to leave their homes.", "nature", lsrc("floods"), href(f["hex"]))
        ts = [it for it in items("tsunami") if it["props"].get("year")]
        if ts:
            o = min(ts, key=lambda it: it["props"]["year"])
            F.add(f"The oldest tsunami run-up in the NOAA database on these coasts is dated {yr(o['props']['year'])}, at {o['name'].split(' (')[0]}.", "history",
                  lsrc("tsunami"), href(o["hex"]))

    # ------------------------------------------------------------ CITIES
    def city_facts():
        ci = ctx.cache.get("_cityinfo") or {}
        good = []
        for c in cities:
            r = ci.get(str(c["id"])) or {}
            fy = c.get("founded_year")  # set only for trustworthy dates (encyclopedia.AGE_OK)
            fs = str(r.get("founded_source") or "")
            if fy is not None and fs and not fs.startswith("wikipedia_text"):  # and not years scraped from article free text
                good.append((fy, c, r))
        good.sort(key=lambda t: t[0])
        csrc_ = ["wikipedia_en", "wikipedia", "wikidata"]
        if good:
            fy, c, r = good[0]
            F.add(f"Among our cities with a recorded founding date, {c['name']} reaches back furthest: {r.get('founded_text', yr(fy)).split(';')[0]}; "
                  f"continuous settlement since then is not established.", "cities",
                  csrc_, cref(c))
            F.add("Other ancient cities on the map: " + ", ".join(f"{c['name']} ({yr(fy)})" for fy, c, r in good[1:6]) + ".", "cities", csrc_, cref(good[1][1]))
            mod = [t for t in good if t[0] >= 1900]
            if mod:
                fy, c, r = max(mod, key=lambda t: t[1]["pop"])
                inc = [x for x in (c.get("includes") or []) if x != c["name"]]
                if inc:  # the urban area counts an older twin city (Islamabad + Rawalpindi)
                    F.add(f"{c['name']}, founded in {fy}, is one of the region's youngest big cities; with {' and '.join(inc)} its urban area has "
                          f"about {big(c['pop'])} people.", "cities", csrc_, cref(c))
                else:
                    F.add(f"{c['name']} is one of the region's youngest big cities: founded in {fy}, it now has {big(c['pop'])} people.", "cities", csrc_, cref(c))
        cs = sorted(cities, key=lambda c: -c["pop"])
        F.add(f"The largest urban area is {cs[0]['name']} with about {big(cs[0]['pop'])} people (GHSL 2025 urban centre), followed by "
              f"{cs[1]['name']} ({big(cs[1]['pop'])}) and {cs[2]['name']} ({big(cs[2]['pop'])}).", "cities", ["ghsl_ucdb_r2024a", "ghsl_pop_2025"], cref(cs[0]))
        n10 = sum(1 for c in cities if c["pop"] >= 1e7)
        F.add(f"{n10} cities on the map have more than 10 million people in their urban area.", "cities", ["ghsl_ucdb_r2024a", "ghsl_pop_2025"])
        nc = {}
        for c in cities:
            nc[c["country"]] = nc.get(c["country"], 0) + 1
        F.add(f"The map has {len(cities)} cities: " + ", ".join(f"{v} in {CN.get(k, k)}" for k, v in sorted(nc.items(), key=lambda t: -t[1])) + ".",
              "cities", ["ghsl_ucdb_r2024a", "wikipedia_lists"])
        caps = [c for c in cities if c.get("capital") == "national"]
        if caps:
            s = min(caps, key=lambda c: c["pop"])
            F.add(f"{s['name']} is the smallest of the seven seats of government, with about {n0(s['pop'])} people in its urban area.", "cities",
                  ["ghsl_ucdb_r2024a", "wikipedia_lists"], cref(s))
        gp = sorted(cities, key=lambda c: -sum((c.get("great_people_counts") or {}).values()))
        a = gp[0]; ga = a["great_people_counts"]
        top = max(ga, key=ga.get)
        F.add(f"{a['name']} is the birthplace of the most Great People on the map: {sum(ga.values()):,} notable people in Wikidata, "
              f"{ga[top]:,} of them in {top.lower()}.", "cities", ["wikidata"], cref(a))
        for c in gp[1:3]:
            g = c["great_people_counts"]
            F.add(f"{c['name']} has produced {sum(g.values()):,} notable people recorded in Wikidata, including {g.get('Scientist', 0)} scientists and "
                  f"{g.get('Writer', 0)} writers.", "cities", ["wikidata"], cref(c))
        wn = max(cities, key=lambda c: len(c.get("wonders") or []))
        F.add(f"{wn['name']} has the most Wonders in its territory: {len(wn['wonders'])}, including " + ", ".join(w["name"] for w in wn["wonders"][:3]) + ".",
              "cities", ["unesco_whc", "wikidata"], cref(wn))
        big_t = max(cities, key=lambda c: c.get("n_hexes") or 0)
        F.add(f"{big_t['name']} controls the largest city territory on the map: {big_t['n_hexes']} hexes.", "cities", ["ghsl_ucdb_r2024a", "worldpop_r2025a"], cref(big_t))
        ev = [(float(r["elevation_m"]), cities[int(k)]) for k, r in ci.items() if isinstance(r.get("elevation_m"), (int, float)) and int(k) < len(cities)]
        if ev:
            e, c = max(ev, key=lambda t: t[0])
            F.add(f"{c['name']} is the highest city on the map, at about {n0(e)} m above sea level.", "cities", ["wikipedia", "wikidata"], cref(c))
        nk = [(cities[int(k)], r["nicknames"]) for k, r in ci.items() if r.get("nicknames") and int(k) < len(cities)]
        nk.sort(key=lambda t: -t[0]["pop"])
        for c, names in nk[:6]:
            if re.search(r"capital", names[0], re.I):
                continue
            F.add(f"{c['name']} is nicknamed “{names[0]}”" + (f" and “{names[1]}”." if len(names) > 1 else "."), "cities", ["wikipedia", "wikidata"], cref(c))
    def lahore_facts():
        lh = city_by_name.get("Lahore")
        if lh:
            g = lh.get("great_people_counts") or {}
            F.add(f"Lahore's urban area has about {big(lh['pop'])} people; its Fort and Shalamar Gardens are a UNESCO World Heritage Site.", "cities",
                  ["ghsl_ucdb_r2024a", "unesco_whc"], cref(lh))
            if g:
                t = max(g, key=g.get)
                F.add(f"More notable athletes than film people were born in Lahore: {g.get('Athlete', 0)} athletes vs {g.get('Film', 0)} in film (Wikidata)."
                      if g.get("Athlete", 0) > g.get("Film", 0) else
                      f"Lahore is the birthplace of {sum(g.values())} notable people in Wikidata, most of them in {t.lower()}.", "cities", ["wikidata"], cref(lh))
            if lh.get("gdp"):
                F.add(f"Lahore's city territory produces about ${lh['gdp']/1e9:,.0f} billion a year (PPP), second in Pakistan only to "
                      f"{max([c for c in cities if c['country'] == 'PAK'], key=lambda c: c.get('gdp', 0))['name']}." if lh is not max([c for c in cities if c['country'] == 'PAK'], key=lambda c: c.get('gdp', 0))
                      else f"Lahore's city territory is Pakistan's richest, at about ${lh['gdp']/1e9:,.0f} billion a year (PPP).", "economy",
                      ["kummu_gdppc_v4", "worldpop_r2025a"], cref(lh))
            nob = [x for x in ((ctx.get("society/culture.json") or {}).get("nobel") or []) if x.get("birthplace") == "Lahore"]
            for x in nob:
                F.add(f"{x['name']}, Nobel laureate in {x['field']} ({x['year']}), was born in Lahore.", "science", x.get("sources") or ["wikidata"], cref(lh))

    # ------------------------------------------------------------ CULTURE & SCIENCE
    def culture_facts():
        W = ctx.get("culture/points_whs.parquet")
        if W is not None and len(W):
            W = W[W.in_scope.fillna(True).astype(bool)]
            cnt = W.countries.str.split(r"[,;\s]+").explode().value_counts()
            cnt = cnt[cnt.index.isin(CN)]
            F.add(f"The seven countries hold {len(W)} UNESCO World Heritage Sites: " + ", ".join(f"{CN[k]} {v}" for k, v in cnt.items()) + ".", "culture",
                  ["unesco_whc", "wikidata"])
            o = W.sort_values("year_inscribed")
            first = o[o.year_inscribed == o.year_inscribed.min()]
            F.add(f"The region's first World Heritage inscriptions came in {int(first.year_inscribed.iloc[0])}: " + ", ".join(first.name.head(4)) + ".",
                  "culture", ["unesco_whc"])
            nat = W[W.category.str.lower().str.contains("natural", na=False)]
            F.add(f"{len(nat)} of the region's World Heritage Sites are natural sites, including " + ", ".join(nat.name.head(3)) + ".", "nature", ["unesco_whc"])
            r = o.iloc[-1]
            F.add(f"The newest World Heritage Site in our data is {r['name']} ({CN.get(r.countries, r.countries)}), inscribed in {int(r.year_inscribed)}.", "culture",
                  ["unesco_whc"], href(r.hex_id) if r.hex_id in idset else None)
        G = ctx.get("society/points_gi.parquet")
        if G is not None and len(G):
            cnt = G.country.value_counts()
            F.add(f"Our map marks {len(G)} Geographical Indications — products legally tied to their place of origin: " + ", ".join(f"{CN.get(k, k)} {v}" for k, v in cnt.items())
                  + ".", "culture", lsrc("gi"))
            st = G[G.country == "IND"].state.value_counts()
            if len(st):
                F.add(f"{st.index[0]} has the most Geographical Indications of any Indian state ({st.iloc[0]}), followed by {st.index[1]} ({st.iloc[1]}).",
                      "culture", ["gi_registry_india", "wikipedia_gi_india"])
            y0 = G.year_registered.min()
            first = G[G.year_registered == y0]
            dj = first[first.name.str.contains("Darjeeling", na=False)]
            F.add(f"{(dj.iloc[0]['name'] if len(dj) else first.iloc[0]['name'])} was among the first Geographical Indications registered, in {int(y0)}"
                  f" — one of {len(first)} products registered that year.", "culture", ["gi_registry_india", "wikipedia_gi_india"],
                  href(dj.iloc[0].hex_id) if len(dj) and dj.iloc[0].hex_id in idset else None)
            cat = G.category.value_counts()
            F.add(f"Handicrafts make up {cat.filter(like='Handicraft').sum()/len(G)*100:.0f}% of the Geographical Indications on the map; agricultural products "
                  f"{cat.get('Agricultural', 0)/len(G)*100:.0f}%.", "culture", lsrc("gi"))
        gp = items("great_people")
        if gp:
            from collections import Counter
            cc = Counter(it["props"].get("gp_class") for it in gp)
            F.add(f"Wikidata records {len(gp):,} notable people born on this map; the largest groups are " + ", ".join(f"{v:,} in {k.lower()}" for k, v in cc.most_common(3)) + ".",
                  "culture", ["wikidata"])
            t = max(gp, key=lambda it: it["props"].get("sitelinks") or 0)
            F.add(f"The most widely documented person born in the region is {t['name']}, born in {t['props'].get('birthplace')}: "
                  f"{t['props']['sitelinks']} Wikipedia language editions have an article about them.", "culture", ["wikidata"], href(t["hex"]))
            for cls in ("Scientist", "Writer", "Musician", "Athlete", "Film"):
                xs = [it for it in gp if it["props"].get("gp_class") == cls]
                if xs:
                    t = max(xs, key=lambda it: it["props"].get("sitelinks") or 0)
                    F.add(f"The most widely documented {cls.lower() if cls != 'Film' else 'film person'} born here is {t['name']} "
                          f"({t['props'].get('birthplace')}, {t['props']['sitelinks']} Wikipedia editions).", "science" if cls == "Scientist" else "culture",
                          ["wikidata"], href(t["hex"]))
        if "great_people_per_m" in D:
            x = D[(D.pop_total.fillna(0) > 5e5) & D.great_people_per_m.notna()]
            i = x.great_people_per_m.idxmax()
            F.add(f"Per head, {dname(i)} has produced the most notable people of any district: {D.great_people_per_m.iat[i]:.0f} per million residents.",
                  "culture", ["wikidata", "worldpop_r2025a"], dref(i))
        cu = ctx.get("society/culture.json") or {}
        ich = cu.get("ich") or []
        if ich:
            F.add(f"{len(ich)} traditions from the seven countries are on UNESCO's Intangible Cultural Heritage lists, from Kutiyattam theatre and Yoga to "
                  f"rickshaw painting in Dhaka and Drametse Ngacham in Bhutan.", "culture", ["unesco_ich", "wikipedia_ich_lists"])
        fi = ctx.get("culture/points_film_industries.parquet")
        if fi is not None and len(fi):
            F.add(f"The map marks {len(fi)} film industries, each with its own centre — from Hindi cinema in Mumbai to Tamil cinema in Chennai and the cinema of Nepal.",
                  "culture", ["wikidata", "wikipedia"])
        mu = ctx.get("culture/points_museums.parquet")
        if mu is not None and len(mu):
            cm = max(cities, key=lambda c: int(re.search(r"(\d+) museums", " ".join(d.get("reason", "") for d in c.get("districts", []))).group(1))
                     if re.search(r"(\d+) museums", " ".join(d.get("reason", "") for d in c.get("districts", []))) else 0)
            m = re.search(r"(\d+) museums", " ".join(d.get("reason", "") for d in cm.get("districts", [])))
            if m:
                F.add(f"{cm['name']} has the most museums of any city on the map: {m.group(1)}.", "culture", ["wikidata"], cref(cm))
        arch = items("architecture")
        if arch:
            from collections import Counter
            cc = Counter(it["props"].get("style") for it in arch if it["props"].get("style") and it["props"].get("style") != "Other")
            F.add(f"Of the {len(arch)} landmark buildings in the Architecture layer, the most common styles are " + ", ".join(f"{k} ({v})" for k, v in cc.most_common(3)) + ".",
                  "culture", lsrc("architecture"))
        L = land
        h = L.loc[L.cul.idxmax()]
        F.add(f"The hex with the highest Culture yield ({int(h.cul)}) is in {hname(h)}.", "culture", ["unesco_whc", "wikidata"], href(h.id))

    def science_facts():
        cu = ctx.get("society/culture.json") or {}
        nob = cu.get("nobel") or []
        if nob:
            F.add(f"{len(nob)} Nobel laureates were born in the seven countries, from {nob[0]['name']} ({nob[0]['year']}) to {nob[-1]['name']} ({nob[-1]['year']}).",
                  "science", ["wikidata"])
            fields = {}
            for x in nob:
                fields[x["field"]] = fields.get(x["field"], 0) + 1
            F.add("Nobel prizes won by people born here, by field: " + ", ".join(f"{k} {v}" for k, v in sorted(fields.items(), key=lambda t: -t[1])) + ".",
                  "science", ["wikidata"])
            for x in nob:
                if x["name"] in ("Rabindranath Tagore", "Chandrasekhara Venkata Raman", "Abdus Salam", "Muhammad Yunus", "Malala Yousafzai", "Har Gobind Khorana",
                                 "Amartya Sen"):
                    c = city_by_name.get(x.get("birthplace"))
                    where = x.get("birthplace")
                    if x["name"] == "Har Gobind Khorana":  # Raipur in Punjab, not the capital of Chhattisgarh
                        # https://nobelprize.org/prizes/medicine/1968/khorana/biographical; the village is in Kabirwala tehsil,
                        # Khanewal District (https://en.wikipedia.org/wiki/Raipur,_Pakistan)
                        c, where = city_by_name.get("Khanewal"), "Raipur, a village in Punjab, now in Pakistan"
                    F.add(f"{x['name']} (Nobel Prize in {x['field']}, {x['year']}) was born in {where}.", "science", x.get("sources") or ["wikidata"],
                          cref(c) if c else None)
        for it in (cu.get("world_impact") or []):
            if it["name"] in ("Decimal place-value numerals and zero", "Chess (chaturanga)", "Wootz crucible steel", "Bose-Einstein statistics",
                              "Oral rehydration therapy", "Kerala school infinite series", "Crystallised sugar", "Ornamental buttons", "Mysorean rockets",
                              "Zinc distillation"):
                txt = str(it.get("text") or "").split(". ")[0].rstrip(".")
                if txt:
                    F.add(f"{it['name']} ({it.get('region')}, {it.get('period')}): {txt}.", "science", it.get("sources") or ["wikipedia"])
        un = [it for it in items("universities") if it["props"].get("works_count")]
        if un:
            u = max(un, key=lambda it: it["props"]["works_count"])
            F.add(f"The most prolific research institution is {u['name']}, with {n0(u['props']['works_count'])} scholarly works in OpenAlex.", "science",
                  lsrc("universities"), href(u["hex"]))
            fo = [it for it in un if it["props"].get("founded")]
            o = min(fo, key=lambda it: it["props"]["founded"]) if fo else None
            if o:
                F.add(f"The oldest founding year among the research institutions on the map belongs to {o['name']} ({o['props']['founded']}, per Wikidata).",
                      "science", lsrc("universities"), href(o["hex"]))
            cited = [it for it in un if it["props"].get("cited_by_count")]
            if cited:
                c = max(cited, key=lambda it: it["props"]["cited_by_count"])
                F.add(f"{c['name']}'s papers have been cited {big(c['props']['cited_by_count'])} times in OpenAlex — the most of any institution on the map.",
                      "science", lsrc("universities"), href(c["hex"]))
        L = land
        h = L.loc[L.works.idxmax()]
        F.add(f"The hex with the most research output is in {hname(h)}: {n0(h.works)} scholarly works by institutions located there.", "science", ["openalex"], href(h.id))
        camp = [c for c in cities if any(d["type"] == "Campus" for d in c.get("districts", []))]
        F.add(f"{len(camp)} of the {len(cities)} cities qualify for a Campus district on the strength of their research output.", "science", ["openalex", "ror"])
        sp = ctx.get("culture/points_space.parquet")
        if sp is not None and len(sp):
            ls = sp[sp.kind == "launch_site"]
            F.add(f"The map marks {len(ls)} rocket launch sites, including the Satish Dhawan Space Centre at Sriharikota and Sonmiani in Pakistan.", "science",
                  ["wikidata"], href(ls.iloc[0].hex_id) if ls.iloc[0].hex_id in idset else None)
        if "works_per_m" in D:
            x = D[(D.pop_total.fillna(0) > 5e5) & D.works_per_m.notna()]
            i = x.works_per_m.idxmax()
            F.add(f"Per head, {dname(i)} is the most research-intensive district: {n0(D.works_per_m.iat[i])} scholarly works per million residents.", "science",
                  ["openalex", "worldpop_r2025a"], dref(i))

    idset = set(hexes.id.values)
    for name, fn in [("land", land_facts), ("monsoon", monsoon_facts), ("peaks", peak_facts), ("rivers", river_facts), ("nature", nature_facts),
                     ("people", people_facts), ("faith", faith_facts), ("economy", economy_facts), ("history", history_facts),
                     ("lahore", lahore_facts), ("cities", city_facts), ("culture", culture_facts), ("science", science_facts)]:
        _safe(fn, name)
    facts = validate_facts(F.items, hexes, D, cities)
    print(f"  facts: {len(facts)} (dropped {F.dropped} without resolvable sources)")
    return facts


def validate_facts(facts, hexes, D, cities):
    ids = set(hexes.id.values)
    out = []
    for f in facts:
        r = f.get("ref")
        if r:
            ok = (r["type"] == "hex" and r["id"] in ids) or (r["type"] == "city" and 0 <= r["id"] < len(cities)) or \
                 (r["type"] == "district" and 0 <= r["id"] < len(D))
            if not ok:
                f.pop("ref")
        if re.search(r"\b(nan|None|NaN|inf)\b", f["text"]):
            print("  WARNING fact dropped (missing value):", f["text"][:100])
            continue
        out.append(f)
    if len(out) > 200:  # keep every category represented: drop from the largest categories first (last-added facts go first)
        from collections import Counter
        while len(out) > 200:
            cnt = Counter(f["category"] for f in out)
            big_cat = cnt.most_common(1)[0][0]
            j = max(i for i, f in enumerate(out) if f["category"] == big_cat)
            out.pop(j)
    return out


# ================================================================== TOUR
def build_tour(ctx, hexes, cities, features, eras, lenses, pedia, meta, facts_ctx=None):
    layers = features.get("layers", {})
    lens_keys = {l["key"] for l in lenses} | {"monsoon"}
    topics = {t["key"] for t in pedia.get("topics", [])}
    wv = {w["key"] for w in meta.get("worldviews", [])}
    years = set((eras or {}).get("years", []))
    L = hexes[(hexes.scope == 1) & (hexes.water == 0)]
    tot = meta.get("totals", {})
    ci = ctx.cache.get("_cityinfo") or {}

    def city(name, iso=None):
        for c in cities:
            if c["name"] == name and (iso is None or c["country"] == iso):
                return c
        return None

    def item(layer, pat):
        for it in (layers.get(layer) or {}).get("items", []):
            if re.search(pat, it["name"]):
                return it
        return None

    stops = []
    W_ = ctx.get("culture/points_whs.parquet")
    whs_year = dict(zip(W_.name, W_.year_inscribed)) if W_ is not None else {}
    pol = {p["name"]: p for p in (eras or {}).get("polities", [])}
    hriver = dict(zip(hexes.id, hexes.river_name)) if "river_name" in hexes else {}

    def stop(id_, title, text, x, y, zoom, lens=None, era=None, city_=None, pedia_=None, lay=None, worldview=None, dwell=10):
        if lens is not None and lens not in lens_keys:
            print("  tour: unknown lens", lens); lens = None
        if pedia_ is not None and pedia_ not in topics:
            print("  tour: unknown pedia topic", pedia_); pedia_ = None
        if worldview is not None and worldview not in wv:
            worldview = None
        if era is not None and era not in years:
            era = min(years, key=lambda y: abs(y - era)) if years else None
        if lay:
            lay = {k: v for k, v in lay.items() if k in layers} or None
        stops.append({"id": id_, "title": title, "text": re.sub(r"\s+", " ", text).strip(), "x": round(float(x), 1), "y": round(float(y), 1),
                      "zoom": zoom, "lens": lens, "era": era, "city": city_, "pedia": pedia_, "layers": lay, "worldview": worldview, "dwell": dwell})

    cx = float((L.x.min() + L.x.max()) / 2); cy = float((L.y.min() + L.y.max()) / 2)
    allp = tot.get("ALL", {}).get("pop", 0)
    stop("welcome", "Seven nations, one subcontinent",
         f"Bangladesh, Bhutan, India, the Maldives, Nepal, Pakistan and Sri Lanka, drawn as {len(L):,} land hexes of 346 km² each. "
         f"About {allp/1e9:.2f} billion people live here, and every hex is built from real data on terrain, people, economy and history.",
         cx, cy, 0.3, lens="political", dwell=12)

    pk = ctx.get("nature/points_peaks.parquet")
    ev = item("peaks", r"^Mount Everest$")
    if ev is not None and pk is not None:
        n8 = int((pk.elevation_m >= 8000).sum())
        e = L.loc[L.elev.idxmax()]
        stop("himalaya", "The roof of the world",
             f"Mount Everest rises {n0(ev['props']['elevation_m'])} m on the Nepal–China border and was first climbed in {ev['props']['first_ascent_year']}. "
             f"{n8} peaks in our list top 8,000 m, and the highest hexes average {n0(e.elev)} m of ground elevation.",
             ev["x"], ev["y"] - 60, 1.2, lens="elevation", lay={"peaks": True}, dwell=12)

    lh = city("Lahore", "PAK")
    rv = {r["name"]: r for r in (ctx.get("nature/rivers.json") or [])}
    if lh:
        g = lh.get("great_people_counts") or {}
        stop("lahore", "The Indus and Lahore",
             f"The Indus runs {n0(rv.get('Indus', {}).get('length_km', 0))} km to the Arabian Sea"
             + (f", and its tributary the {hriver[lh['hex']]} flows past Lahore. " if isinstance(hriver.get(lh["hex"]), str) else ". ")
             + f"Lahore's urban area holds about {big(lh['pop'])} people, its Fort and Shalamar Gardens are a World Heritage Site, "
             f"and {sum(g.values())} notable people in Wikidata were born here.",
             lh["x"], lh["y"], 3, city_=lh["id"], dwell=14)

    dl = city("Delhi", "IND")
    if dl and eras:
        P = eras["polities"]
        mg = next((p for p in P if p["name"] == "Mughal Empire"), None)
        lm = ((hexes.scope.values == 1) & (hexes.water.values == 0))
        share = ""
        if mg and "1650" in eras["grid"]:
            a = np.frombuffer(base64.b64decode(eras["grid"]["1650"]), dtype="<i2")
            share = f" In 1650 it held {int(((a == mg['id']) & lm).sum()) / lm.sum() * 100:.0f}% of the land hexes on this map."
        stop("mughal", "Mughal Delhi, 1650",
             f"The History slider rolls the map back in time. The Mughal Empire lasted from {mg['start'] if mg else 1526} to {mg['end'] if mg else 1857}, "
             f"with capitals at {', '.join(x.strip().split(' (')[0] for x in str(mg.get('capital', '')).split(';')[:4])}.{share} "
             f"Delhi's Red Fort became a World Heritage Site in {int(whs_year.get('Red Fort', 2007))}.",
             dl["x"], dl["y"], 1, era=1650, dwell=14)

    bl = city("Bengaluru", "IND")
    if bl:
        m = re.search(r"([\d.]+)% of non-farm workers, ([\d.]+)×", bl.get("epithet_why") or "")
        iisc = item("universities", r"Indian Institute of Science")
        stop("bengaluru", "Bengaluru, Silicon City",
             (f"IT services employ {m.group(1)}% of Bengaluru's non-farm workers, {m.group(2)}× India's national share (Census 2011). " if m else "")
             + (f"The Indian Institute of Science here has {n0(iisc['props']['works_count'])} scholarly works in OpenAlex, the most of any institution on the map. " if iisc else "")
             + f"Its city territory produces about ${bl['gdp']/1e9:,.0f} billion a year (PPP).",
             bl["x"], bl["y"], 3, city_=bl["id"], lens="research", dwell=12)

    mb = city("Mumbai", "IND")
    if mb:
        m = re.search(r"([\d.]+)% of non-farm workers, ([\d.]+)×", mb.get("epithet_why") or "")
        gh = L.loc[L.gdp.idxmax()]
        cc = mb.get("company_counts") or {}
        g = mb.get("great_people_counts") or {}
        stop("mumbai", "Mumbai: money, ships and film",
             f"The single richest hex on the map is in Mumbai, at about ${gh.gdp/1e9:,.0f} billion a year. "
             + (f"Banking and finance employ {m.group(2)}× the national share of workers. " if m else "")
             + f"Mumbai hosts {cc.get('Commercial Hub', 0)} financial company headquarters, and {g.get('Film', 0)} film people in Wikidata were born here.",
             mb["x"], mb["y"], 2.5, lens="y_gold", lay={"companies": True, "ports": True}, dwell=12)

    P_ = ctx.cache.get("_monsoon_P")
    if P_ is not None:
        P, has, onset = P_
        lm = has & (hexes.scope.values == 1) & (hexes.water.values == 0)
        ms = L.monsoon.dropna()
        w = L.loc[L.precip.idxmax()]
        stop("monsoon", "The monsoon",
             f"Watch a year of rain go by. On an average land hex, {ms.mean()*100:.0f}% of the year's rain falls from June to September. "
             f"In our climate grid the wettest hex gets {n0(np.nanmax(P[lm, 6]))} mm in July alone, and the Khasi Hills hex near Mawsynram averages {n0(w.precip)} mm a year; "
             f"rain gauges at Mawsynram and Cherrapunji record nearly 12,000 mm.",
             cx, cy + 100, 0.45, lens="monsoon", dwell=16)

    sb = item("whs", r"^Sundarbans National Park$") or item("whs", r"Sundarbans")
    if sb:
        Wl = ctx.get("nature/hex_wildlife.parquet")
        ntig = ""
        if Wl is not None and "sp_bengal_tiger" in Wl:
            nh = int((Wl[Wl.hex_id.isin(set(L.id))].sp_bengal_tiger.fillna(0) > 0).sum())
            ntig = f"Bengal tigers have GBIF records in {nh} hexes, and the tiger is the national animal of both India and Bangladesh. "
        mg_ = int((L.feature == "mangrove").sum())
        stop("sundarbans", "The Bengal delta and the Sundarbans",
             f"The Ganges, Brahmaputra and Meghna meet here; the Meghna carries about {n0(rv.get('Meghna', {}).get('discharge_m3s', 0))} m³ "
             f"of water a second into the Bay of Bengal. {ntig}The map has {mg_} mangrove hexes, most of them in the Sundarbans.",
             sb["x"] + 30, sb["y"], 1.5, lens="forest", lay={"wildlife": True}, dwell=13)

    dk = city("Dhaka", "BGD")
    if dk:
        stop("dhaka", "Dhaka",
             f"Dhaka's urban area holds about {big(dk['pop'])} people (GHSL 2025)"
             + (", the largest on the map. " if dk["pop"] >= max(c["pop"] for c in cities) else ". ")
             + f"Its city territory produces about ${dk['gdp']/1e9:,.0f} billion a year (PPP), and rickshaw painting in Dhaka is on UNESCO's Intangible Heritage list.",
             dk["x"], dk["y"], 3, city_=dk["id"], dwell=12)

    kt = city("Kathmandu", "NPL")
    if kt:
        r = ci.get(str(kt["id"])) or {}
        el = r.get("elevation_m")
        stop("kathmandu", "Kathmandu Valley",
             f"The Kathmandu Valley has been a World Heritage Site since {int(whs_year.get('Kathmandu Valley', 1979))}. "
             + (f"The city sits about {n0(el)} m above sea level" if isinstance(el, (int, float)) else "The city sits in a high Himalayan valley")
             + f", and its urban area holds about {big(kt['pop'])} people.",
             kt["x"], kt["y"], 3, city_=kt["id"], lay={"whs": True}, dwell=12)

    kd = city("Kandy", "LKA")
    if kd:
        W = ctx.get("culture/points_whs.parquet")
        nl = int((W.countries == "LKA").sum()) if W is not None else 0
        stop("kandy", "Sri Lanka and Kandy",
             f"Sri Lanka has {nl} World Heritage Sites on this map; Kandy has been one since {int(whs_year.get('Kandy', 1988))}. "
             + (f"It was the capital of the Kingdom of Kandy ({pol['Kingdom of Kandy']['start']}–{pol['Kingdom of Kandy']['end']}). " if "Kingdom of Kandy" in pol else "")
             + f"Kandy's urban area has about {n0(kd['pop'])} people.",
             kd["x"], kd["y"], 3, city_=kd["id"], lay={"whs": True}, dwell=12)

    ml = city("Malé", "MDV")
    if ml:
        mdv = L[L.admin == "MDV"]
        stop("maldives", "The Maldives atolls",
             f"The Maldives covers {len(mdv)} hexes of coral atolls stretched across the Indian Ocean. "
             f"It is the world's lowest-lying country: its highest natural point is only about 2.4 m above sea level. "
             f"The capital Malé has about {n0(ml['pop'])} people.",
             ml["x"], ml["y"] + 40, 1, lens="elevation", dwell=12)

    disp = {d["dispute_id"]: d for d in (ctx.get("grid/disputes.json") or [])}
    K = L[L.dispute.isin(["B05", "B03", "B04", "B07"])] if "dispute" in L else L.iloc[0:0]
    if len(K):
        kx, ky = float(K.x.mean()), float(K.y.mean())
        jk = disp.get("B05", {})
        stop("kashmir", "Kashmir: lines of control",
             f"Parts of Kashmir are administered by India, Pakistan and China, and each area is claimed differently. "
             f"This map shows who administers each area today and hatches every disputed area; the area administered by India, for example, covers about {n0(jk.get('area_km2', 0))} km².",
             kx, ky, 1.2, worldview="defacto", dwell=12)
        stop("kashmir_ind", "As claimed by India",
             "The Worldview menu redraws borders the way each government's official maps show them. This is the map as India claims it.",
             kx, ky, 1.2, worldview="ind", dwell=7)
        stop("kashmir_pak", "As claimed by Pakistan",
             "This is the same area as Pakistan's official maps show it. China's and Nepal's views are also in the Worldview menu. The map takes no side.",
             kx, ky, 1.2, worldview="pak", dwell=7)

    gp = (layers.get("great_people") or {}).get("items", [])
    if gp:
        t = max(gp, key=lambda it: it["props"].get("sitelinks") or 0)
        stop("great_people", "Great People",
             f"Wikidata records {len(gp):,} notable people born on this map, from scientists and poets to cricketers and film stars. "
             f"The most widely documented is {t['name']}, born in {t['props'].get('birthplace')}, with articles in {t['props']['sitelinks']} Wikipedia language editions. "
             f"The Civilopedia lists them all.",
             cx, cy, 0.35, lens="great_people", pedia_="great_people", lay={"great_people": True}, dwell=14)

    stop("end", "Your turn",
         "That's the tour. Pick a lens, open any city, roll back the centuries or ask the advisors. Every number on this map links to its source.",
         cx, cy, 0.3, dwell=10)
    print(f"  tour: {len(stops)} stops")
    return {"title": "A guided tour of the subcontinent", "stops": stops}


# ================================================================== integration review
def review(out_dir, sources):
    """Post-write consistency checks over the app data: unknown source ids, dangling refs, nulls in lists."""
    import json
    known = {s["id"] for s in sources}
    hx = json.loads((out_dir / "hexes.json").read_text())
    ids = set(hx["cols"]["id"]); n_d = json.loads((out_dir / "districts.json").read_text())["n"]
    cities = json.loads((out_dir / "cities.json").read_text())
    nc = len(cities)
    problems = []

    def chk_ref(ref, where):
        if not isinstance(ref, dict):
            return
        t, i = ref.get("type"), ref.get("id")
        ok = (t == "hex" and i in ids) or (t == "city" and isinstance(i, int) and 0 <= i < nc) or (t == "district" and isinstance(i, int) and 0 <= i < n_d)
        if not ok:
            problems.append(f"{where}: bad ref {ref}")

    def walk(o, where, depth=0):
        if isinstance(o, dict):
            for k, v in o.items():
                if k == "sources" and isinstance(v, list):
                    bad = [s for s in v if s not in known]
                    if bad:
                        problems.append(f"{where}.{k}: unknown sources {bad}")
                elif k == "sources" and v is not None and not isinstance(v, list):
                    problems.append(f"{where}.{k}: not a list ({type(v).__name__})")
                if k == "ref":
                    chk_ref(v, where)
                if v is None and where.split(".")[0] in ("facts", "advisors", "encyclopedia"):
                    problems.append(f"{where}.{k}: null")
                walk(v, f"{where}.{k}" if depth < 1 else where, depth + 1)
        elif isinstance(o, list):
            for v in o:
                if v is None and where.split(".")[0] in ("facts", "advisors", "encyclopedia", "lenses"):
                    problems.append(f"{where}: null list item")
                walk(v, where, depth + 1)
    for name in ("facts", "advisors", "encyclopedia", "lenses", "wonders", "features", "eras", "columns"):
        p = out_dir / f"{name}.json"
        if p.exists():
            walk(json.loads(p.read_text()), name)
    for w in json.loads((out_dir / "wonders.json").read_text()):
        if w.get("hex") not in ids:
            problems.append(f"wonder {w.get('name')}: hex {w.get('hex')} not on map")
    for c in cities:
        for x in c.get("wonders", []):
            if not isinstance(x.get("id"), int):
                problems.append(f"city {c['name']}: wonder without id")
    uniq = sorted(set(problems))
    print(f"  review: {len(uniq)} issues" + ("" if not uniq else ":"))
    for p in uniq[:40]:
        print("    -", p)
    return uniq
