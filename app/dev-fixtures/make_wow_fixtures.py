"""DEV FIXTURES for the "wow" features (monsoon.json, facts.json, tour.json).

NOT real data. Monthly rainfall is a synthetic split of the real annual `precip` column using a
made-up onset model (the south-west monsoon sweeping from Kerala to the north-west); facts and tour
text are placeholders marked "(fx)". Loaded only with ?fixtures=1 (or ?fx2=1), never shipped.
Re-run whenever app/public/data/hexes.json changes (monsoon grids are aligned to hex order):
    python3 app/dev-fixtures/make_wow_fixtures.py
"""
import base64
import json
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / "public" / "data"
hx = json.loads((DATA / "hexes.json").read_text())
cities = json.loads((DATA / "cities.json").read_text())
C = hx["cols"]
N = hx["n"]
X = np.array(C["x"], float)
Y = np.array(C["y"], float)
water = np.array(C["water"], int)
P = np.array([v if v is not None else np.nan for v in C["precip"]], float)
MS = np.array([v if v is not None else np.nan for v in C["monsoon"]], float)

# ---------------------------------------------------------------- monsoon (synthetic)
# onset: from the Kerala coast (~x -330, y -1150) the south-west branch moves ~55 km/day; the Bay of
# Bengal branch reaches the north-east early June
kx, ky = -330.0, -1150.0
dist = np.hypot(X - kx, (Y - ky) * 1.05)
onset_day = 145 + dist / 55.0
ne = (X > 700) & (Y > 200)
onset_day = np.where(ne, np.minimum(onset_day, 152 + np.abs(Y - 450) / 80), onset_day)
days = np.array([15, 46, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349], float)
monthly = np.zeros((12, N))
share = np.nan_to_num(MS, nan=0.6)
annual = np.nan_to_num(P, nan=0.0)
for m in range(12):
    # monsoon season: ramps up from onset, withdraws in late September / October
    on = 1 / (1 + np.exp(-(days[m] - onset_day) / 9.0))
    off = 1 / (1 + np.exp((days[m] - (285 - dist / 120)) / 12.0))
    season = on * off
    # winter rain (western disturbances in the north-west, north-east monsoon in the south-east)
    winter = (np.cos((days[m] - 20) / 365 * 2 * np.pi) + 1) / 2 * np.clip((Y - 600) / 600, 0, 1)
    nem = np.exp(-((days[m] - 320) / 35) ** 2) * np.clip((-Y - 700) / 500, 0, 1) * np.clip((X + 100) / 400, 0, 1)
    monthly[m] = share * season * 3.2 + (1 - share) * (0.25 + winter * 0.9 + nem * 3)
monthly = monthly / np.maximum(monthly.sum(0), 1e-9) * annual
monthly = np.clip(np.round(monthly), 0, 65000).astype(np.uint16)
nodata = (water > 0) | np.isnan(P)
monthly[:, nodata] = 65535
onset = np.zeros(N, np.uint8)
for i in range(N):
    if nodata[i]:
        continue
    for m in range(4, 12):  # May.. (first month >= 100 mm after April)
        if monthly[m, i] >= 100:
            onset[i] = m + 1
            break
mx = int(np.percentile(monthly[monthly < 65535], 99.5))
b64 = lambda a: base64.b64encode(a.astype("<u2").tobytes()).decode()
mon = {
    "months": ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    "unit": "mm", "source": "fixture_synthetic (fx)", "max": mx,
    "data": {str(m + 1): b64(monthly[m]) for m in range(12)},
    "onset": base64.b64encode(onset.tobytes()).decode(),
}
(HERE / "monsoon.json").write_text(json.dumps(mon))

# ---------------------------------------------------------------- facts / tour (placeholders)
by = {c["name"]: c for c in cities}
def cid(name):
    c = by.get(name)
    return c["id"] if c else None

facts = []
cats = ["Geography", "History", "People", "Culture", "Nature", "Economy"]
pairs = [
    ("Dhaka", "Dhaka is one of the most densely built cities on Earth (fx)."),
    ("Mumbai", "Mumbai's suburban railway carries millions of riders a day (fx)."),
    ("Kathmandu", "The Kathmandu valley holds seven World Heritage monument zones (fx)."),
    ("Thimphu", "Thimphu is one of the few capitals without traffic lights (fx)."),
    ("Colombo", "Colombo has been a trading port for more than 2,000 years (fx)."),
    ("Lahore", "Lahore's walled city once had thirteen gates (fx)."),
    ("Malé", "Malé is a whole capital city on one small coral island (fx)."),
    ("Varanasi", "Varanasi is often called one of the oldest living cities (fx)."),
    ("Karachi", "Karachi grew from a fishing village into a megacity in two centuries (fx)."),
    ("Kolkata", "Kolkata was the capital of British India until 1911 (fx)."),
]
for k, (n, t) in enumerate(pairs):
    f = {"text": t, "category": cats[k % len(cats)], "sources": []}
    if cid(n) is not None:
        f["ref"] = {"type": "city", "id": cid(n)}
    facts.append(f)
for k in range(10):
    facts.append({"text": f"Placeholder district fact #{k + 1} for layout testing (fx).", "category": cats[k % len(cats)], "ref": {"type": "district", "id": k * 37}, "sources": []})
facts.append({"text": "Fixture fact with a hex reference: the wettest hex on the map (fx).", "category": "Nature", "ref": {"type": "hex", "id": C["id"][int(np.nanargmax(P))]}, "sources": []})
(HERE / "facts.json").write_text(json.dumps(facts, ensure_ascii=False, indent=1))

def stop(sid, title, text, name=None, zoom=2.5, **kw):
    c = by.get(name) if name else None
    s = {"id": sid, "title": title, "text": text, "x": c["x"] if c else 0, "y": c["y"] if c else 0, "zoom": zoom,
         "lens": None, "era": None, "city": None, "pedia": None, "layers": None, "worldview": None, "dwell": 7}
    s.update(kw)
    return s

stops = [
    stop("home", "Seven nations, one map (fx)", "Welcome to the subcontinent. Every hex is 346 km² of real data (fx).", None, 0.27, x=-100, y=-150, dwell=6),
    stop("himalaya", "The roof of the world (fx)", "The Himalaya hold the highest peaks on Earth (fx).", "Kathmandu", 0.9, layers=["rivers"]),
    stop("monsoon", "The monsoon arrives (fx)", "Each summer the rains sweep north from Kerala (fx).", None, 0.3, x=-150, y=-200, lens="monsoon", dwell=9),
    stop("ganges", "The Ganges plain (fx)", "Hundreds of millions of people live on the Ganges plain (fx).", "Varanasi", 1.2, lens="density"),
    stop("history", "Empires of the past (fx)", "In 250 BCE the Maurya empire ruled most of the subcontinent (fx).", None, 0.3, x=-150, y=-100, era=-250, dwell=8),
    stop("dhaka", "Dhaka (fx)", "One of the densest cities on Earth (fx).", "Dhaka", 3, city=cid("Dhaka")),
    stop("borders", "Whose map? (fx)", "Kashmir is drawn differently by each government (fx).", "Srinagar", 1.2, worldview="ind"),
    stop("pedia", "The Civilopedia (fx)", "Everything on the map has a story (fx).", None, 0.27, x=-100, y=-150, pedia="history", dwell=6),
]
(HERE / "tour.json").write_text(json.dumps({"title": "A tour of the subcontinent (fx)", "stops": stops}, ensure_ascii=False, indent=1))
print("monsoon max", mx, "onset months", np.bincount(onset, minlength=13).tolist())
print("facts", len(facts), "tour stops", len(stops))
