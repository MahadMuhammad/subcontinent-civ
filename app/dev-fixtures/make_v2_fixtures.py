"""DEV FIXTURES for the v2 Civilopedia / eras UI (eras.json, encyclopedia.json, cityinfo.json).

NOT real data. Territories are synthetic weighted-Voronoi blobs around approximate capitals so the
history slider, map labels, legend and polity cards can be built before pipeline/70_history lands.
Rulers / dates are approximate and every summary says "(fx)".

Loaded by the app with ?fixtures=1 (all fixtures) or ?fx2=1 (only these v2 files, real base data).
Re-run whenever app/public/data/hexes.json changes (the eras grid is aligned to hex order):
    python3 app/dev-fixtures/make_v2_fixtures.py
"""
import base64
import json
from pathlib import Path

import numpy as np
from pyproj import Transformer

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / "public" / "data"
meta = json.loads((DATA / "meta.json").read_text())
hx = json.loads((DATA / "hexes.json").read_text())
cities = json.loads((DATA / "cities.json").read_text())
C = hx["cols"]
N = hx["n"]
X = np.array(C["x"], float)
Y = np.array(C["y"], float)
water = np.array(C["water"], int)
admin = np.array([a or "" for a in C["admin"]], object)
fwd = Transformer.from_crs("EPSG:4326", meta["hex"]["proj"], always_xy=True)


def xy(lon, lat):
    x, y = fwd.transform(lon, lat)
    return round(x / 1000, 2), round(y / 1000, 2)


def hexid(x, y):
    d = (X - x) ** 2 + (Y - y) ** 2
    return f"{C['q'][int(d.argmin())]}_{C['r'][int(d.argmin())]}"


# ------------------------------------------------------------------ polities
P = [
    # key, name, start, end, type, color, capital, lon, lat, summary, impact, rulers
    ("magadha", "Magadha", -684, -322, "kingdom", "#c9803a", "Rajagriha / Pataliputra", 85.1, 25.6,
     "A Gangetic kingdom that absorbed its rivals and became the core of later empires.", "Cradle of Buddhism and Jainism's early patronage.",
     [("Bimbisara", "c. 544–492 BCE"), ("Ajatashatru", "c. 492–460 BCE"), ("Mahapadma Nanda", "c. 345–329 BCE")]),
    ("achaemenid", "Achaemenid Empire", -550, -330, "empire", "#7a5aa8", "Persepolis", 70.5, 32.5,
     "Persian empire whose eastern satrapies reached the Indus.", "Brought Aramaic script, which shaped Kharosthi.", [("Darius I", "522–486 BCE")]),
    ("avanti", "Avanti", -600, -320, "kingdom", "#5f8f5a", "Ujjain", 75.8, 23.2, "One of the sixteen Mahajanapadas, centred on Ujjain.", None, [("Pradyota", "c. 6th c. BCE")]),
    ("anuradhapura", "Anuradhapura Kingdom", -377, 1017, "kingdom", "#3f8f8a", "Anuradhapura", 80.4, 8.3,
     "Sri Lanka's longest-lived kingdom, built on vast irrigation tanks.", "Preserved the Pali Canon of Theravada Buddhism.",
     [("Pandukabhaya", "437–367 BCE"), ("Devanampiya Tissa", "247–207 BCE"), ("Dutugemunu", "161–137 BCE")]),
    ("maurya", "Maurya Empire", -322, -185, "empire", "#d6a43a", "Pataliputra", 85.1, 25.6,
     "The first empire to unite most of the subcontinent, founded by Chandragupta.", "Ashoka's edicts spread Buddhism across Asia.",
     [("Chandragupta Maurya", "c. 321–297 BCE", "Founder, advised by Chanakya"), ("Bindusara", "c. 297–273 BCE"), ("Ashoka", "c. 268–232 BCE", "Converted to Buddhism after the Kalinga war")]),
    ("chola_early", "Early Cholas", -300, 300, "kingdom", "#b0413e", "Uraiyur", 78.7, 10.8, "Tamil kingdom of the Sangam age.", None, [("Karikala", "c. 1st c. CE")]),
    ("shunga", "Shunga Empire", -185, -73, "empire", "#a8763a", "Pataliputra", 83.5, 25.0, "Succeeded the Mauryas in the Gangetic plain.", None, [("Pushyamitra Shunga", "185–149 BCE")]),
    ("indogreek", "Indo-Greek Kingdom", -200, 10, "kingdom", "#4f7fb8", "Sagala", 72.0, 33.5, "Hellenistic kingdoms of the north-west.", "Fused Greek and Indian art (Gandhara).", [("Menander I", "c. 165–130 BCE")]),
    ("satavahana", "Satavahana Empire", -100, 220, "empire", "#8a5a9a", "Pratishthana", 76.5, 18.5, "Deccan empire that dominated trade with Rome.", None, [("Gautamiputra Satakarni", "c. 106–130 CE")]),
    ("kushan", "Kushan Empire", 30, 375, "empire", "#4a8ab0", "Purushapura (Peshawar)", 71.0, 33.0,
     "Central Asian empire straddling the Silk Road.", "Carried Mahayana Buddhism to China.", [("Kanishka", "c. 127–150 CE")]),
    ("gupta", "Gupta Empire", 320, 550, "empire", "#e0b84a", "Pataliputra", 82.5, 25.0,
     "Classical age of Sanskrit learning, mathematics and astronomy.", "Place-value decimal system and zero spread from here.",
     [("Chandragupta I", "c. 320–335"), ("Samudragupta", "c. 335–375"), ("Chandragupta II", "c. 375–415")]),
    ("vakataka", "Vakataka Dynasty", 250, 500, "kingdom", "#7f6aa0", "Vatsagulma", 78.0, 20.5, "Deccan allies of the Guptas; patrons of Ajanta.", None, []),
    ("pallava", "Pallava Dynasty", 275, 897, "kingdom", "#b84f6a", "Kanchipuram", 79.7, 12.8, "Tamil dynasty of temple builders.", "Shaped Southeast Asian scripts.", [("Narasimhavarman I", "630–668")]),
    ("harsha", "Empire of Harsha", 606, 647, "empire", "#c6923a", "Kannauj", 79.9, 27.0, "Last great north Indian empire before the Rajput age.", None, [("Harsha", "606–647")]),
    ("chalukya", "Chalukya Dynasty", 543, 753, "empire", "#6a8f4a", "Vatapi (Badami)", 75.7, 15.9, "Deccan dynasty of Badami.", None, [("Pulakeshin II", "610–642")]),
    ("pala", "Pala Empire", 750, 1161, "empire", "#a3a33a", "Gauda", 87.0, 24.8, "Buddhist dynasty of Bengal and Bihar.", "Patrons of Nalanda and Vikramashila.", [("Dharmapala", "770–810"), ("Devapala", "810–850")]),
    ("pratihara", "Gurjara-Pratihara", 730, 1036, "empire", "#a85a3a", "Kannauj", 76.0, 26.0, "Held back Arab expansion into India.", None, [("Mihira Bhoja", "836–885")]),
    ("rashtrakuta", "Rashtrakuta Dynasty", 753, 982, "empire", "#5a7a9a", "Manyakheta", 76.9, 17.2, "Deccan empire; built Kailasa at Ellora.", None, [("Amoghavarsha I", "814–878")]),
    ("chola", "Chola Empire", 848, 1279, "empire", "#c0392b", "Thanjavur", 79.1, 10.8,
     "Tamil maritime empire reaching Sri Lanka and Southeast Asia.", "Naval expeditions to Srivijaya.", [("Rajaraja I", "985–1014"), ("Rajendra I", "1014–1044")]),
    ("ghaznavid", "Ghaznavid Empire", 977, 1186, "empire", "#4a6a8a", "Ghazni", 68.4, 33.6, "Turkic empire raiding into the Punjab.", None, [("Mahmud of Ghazni", "998–1030")]),
    ("delhi", "Delhi Sultanate", 1206, 1526, "sultanate", "#2f7f5f", "Delhi", 77.2, 28.6,
     "Succession of Turkic and Afghan dynasties ruling from Delhi.", "Indo-Islamic architecture; repelled the Mongols.",
     [("Qutb ud-Din Aibak", "1206–1210"), ("Iltutmish", "1211–1236"), ("Razia Sultana", "1236–1240"), ("Alauddin Khalji", "1296–1316"), ("Muhammad bin Tughluq", "1325–1351")]),
    ("sena", "Sena Dynasty", 1070, 1230, "kingdom", "#9a9a4a", "Nabadwip", 88.4, 23.4, "Hindu dynasty of Bengal.", None, []),
    ("hoysala", "Hoysala Empire", 1026, 1343, "kingdom", "#5a9a7a", "Dorasamudra", 76.0, 13.2, "Builders of star-shaped temples.", None, []),
    ("kakatiya", "Kakatiya Dynasty", 1163, 1323, "kingdom", "#7a5a3a", "Warangal", 79.6, 18.0, "Telugu dynasty of Warangal.", None, [("Rudrama Devi", "1263–1289")]),
    ("vijayanagara", "Vijayanagara Empire", 1336, 1646, "empire", "#b8562e", "Hampi", 76.5, 15.3,
     "Southern Hindu empire whose capital was among the world's largest cities.", None, [("Harihara I", "1336–1356"), ("Krishnadevaraya", "1509–1529")]),
    ("bengal", "Bengal Sultanate", 1352, 1576, "sultanate", "#3a8a5a", "Gaur", 88.1, 24.9, "Wealthy sultanate of the Bengal delta.", None, []),
    ("bahmani", "Deccan Sultanates", 1347, 1686, "sultanate", "#4a7a6a", "Bidar / Bijapur / Golconda", 76.5, 17.5, "Bahmani Sultanate and its five successors.", None, []),
    ("kotte", "Kingdom of Kotte", 1412, 1597, "kingdom", "#3a7f8a", "Kotte", 79.9, 6.9, "Lowland Sri Lankan kingdom.", None, []),
    ("kandy", "Kingdom of Kandy", 1469, 1815, "kingdom", "#2f6f7a", "Kandy", 80.6, 7.3, "Highland kingdom; last independent Sinhalese state.", None, [("Vimaladharmasuriya I", "1592–1604")]),
    ("ahom", "Ahom Kingdom", 1228, 1826, "kingdom", "#8a6a2a", "Charaideo", 94.6, 26.9, "Repelled Mughal invasions of Assam.", None, []),
    ("mughal", "Mughal Empire", 1526, 1857, "empire", "#3d8a4f", "Agra / Delhi", 77.2, 28.0,
     "Persianate empire that ruled most of the subcontinent at its height.", "About a quarter of world GDP c. 1700; Taj Mahal.",
     [("Babur", "1526–1530"), ("Humayun", "1530–1556"), ("Akbar", "1556–1605"), ("Jahangir", "1605–1627"), ("Shah Jahan", "1628–1658"), ("Aurangzeb", "1658–1707")]),
    ("maratha", "Maratha Empire", 1674, 1818, "empire", "#e08a2e", "Raigad / Pune", 73.8, 18.5, "Hindu power that eclipsed the Mughals in the 18th century.", None, [("Shivaji", "1674–1680"), ("Bajirao I (Peshwa)", "1720–1740")]),
    ("mysore", "Kingdom of Mysore", 1399, 1950, "kingdom", "#9a4a7a", "Srirangapatna", 76.6, 12.4, "Southern kingdom; pioneered iron-cased rockets.", "Mysorean rockets inspired the Congreve rocket.", [("Hyder Ali", "1761–1782"), ("Tipu Sultan", "1782–1799")]),
    ("sikh", "Sikh Empire", 1799, 1849, "empire", "#d8b02a", "Lahore", 74.3, 31.6, "Punjab empire of Maharaja Ranjit Singh.", None, [("Ranjit Singh", "1801–1839")]),
    ("durrani", "Durrani Empire", 1747, 1826, "empire", "#5a6a9a", "Kandahar / Kabul", 67.0, 33.5, "Afghan empire of Ahmad Shah Durrani.", None, [("Ahmad Shah Durrani", "1747–1772")]),
    ("company", "East India Company", 1757, 1858, "colony", "#c0504a", "Calcutta", 88.0, 23.0, "Trading company that became a territorial power.", None, [("Robert Clive", "1757–1760 (governor)"), ("Warren Hastings", "1773–1785")]),
    ("hyderabad", "Hyderabad State", 1724, 1948, "state", "#7a7a3a", "Hyderabad", 78.5, 17.4, "Princely state of the Nizams.", None, []),
    ("nepal", "Nepal", 1768, None, "kingdom", "#c03a5a", "Kathmandu", 85.3, 27.7, "Unified by Prithvi Narayan Shah.", None, [("Prithvi Narayan Shah", "1743–1775")]),
    ("bhutan", "Bhutan", 1634, None, "kingdom", "#e8a03a", "Punakha / Thimphu", 90.4, 27.5, "Himalayan kingdom unified by Zhabdrung Ngawang Namgyal.", None, []),
    ("raj", "British Raj", 1858, 1947, "colony", "#d0605a", "Calcutta / New Delhi", 79.0, 23.0,
     "Crown rule over British India and its princely states.", "Railways, famines and the independence movement.", [("Queen Victoria", "1858–1901 (Empress from 1876)")]),
    ("afghanistan", "Afghanistan", 1823, None, "state", "#6a7a5a", "Kabul", 67.0, 34.0, "Emirate, kingdom and republic beyond the Khyber.", None, []),
    ("india", "India", 1947, None, "state", "#e3882f", "New Delhi", 77.2, 28.6, "Republic since 1950; the world's most populous country.", None, [("Jawaharlal Nehru", "1947–1964 (PM)")]),
    ("pakistan", "Pakistan", 1947, None, "state", "#2e8b57", "Karachi / Islamabad", 73.0, 33.7, "Dominion from 1947, Islamic Republic from 1956.", None, [("Muhammad Ali Jinnah", "1947–1948 (Governor-General)")]),
    ("bangladesh", "Bangladesh", 1971, None, "state", "#3a9a5a", "Dhaka", 90.4, 23.8, "Independent after the 1971 Liberation War.", None, [("Sheikh Mujibur Rahman", "1971–1975")]),
    ("srilanka", "Sri Lanka", 1948, None, "state", "#b0703a", "Colombo / Kotte", 79.9, 6.9, "Ceylon until 1972.", None, []),
    ("maldives", "Maldives", 1965, None, "state", "#c04a4a", "Malé", 73.5, 4.2, "Atoll nation, independent from 1965.", None, []),
]
KEY = {p[0]: i for i, p in enumerate(P)}

# (year, [(polity key, lon, lat, radius km), ...])  — synthetic territories
SNAP = {
    -500: [("magadha", 85.5, 25.3, 380), ("achaemenid", 69.5, 31.5, 520), ("avanti", 76.0, 23.0, 330), ("anuradhapura", 80.6, 8.3, 200)],
    -250: [("maurya", 80.0, 23.5, 1650), ("anuradhapura", 80.6, 8.0, 230), ("chola_early", 78.5, 10.3, 230)],
    -100: [("shunga", 82.5, 25.5, 520), ("indogreek", 71.5, 32.5, 520), ("satavahana", 77.0, 18.5, 640), ("anuradhapura", 80.6, 8.0, 250), ("chola_early", 78.5, 10.5, 260)],
    150: [("kushan", 72.0, 31.0, 900), ("satavahana", 77.5, 18.0, 650), ("anuradhapura", 80.6, 8.0, 250), ("chola_early", 78.5, 10.5, 250)],
    400: [("gupta", 82.0, 25.0, 900), ("vakataka", 78.0, 20.0, 430), ("pallava", 79.4, 12.6, 320), ("anuradhapura", 80.6, 8.0, 250)],
    640: [("harsha", 80.0, 26.5, 620), ("chalukya", 75.5, 16.5, 520), ("pallava", 79.4, 12.0, 330), ("anuradhapura", 80.6, 8.0, 250)],
    850: [("pala", 86.5, 25.0, 560), ("pratihara", 75.5, 26.5, 640), ("rashtrakuta", 76.5, 18.0, 620), ("pallava", 79.4, 11.5, 300), ("anuradhapura", 80.6, 8.0, 250)],
    1030: [("chola", 79.0, 11.0, 680), ("ghaznavid", 69.0, 32.5, 650), ("pala", 87.0, 25.0, 420), ("pratihara", 78.5, 26.5, 360)],
    1250: [("delhi", 76.5, 28.0, 700), ("sena", 88.5, 24.0, 300), ("hoysala", 76.2, 13.2, 330), ("kakatiya", 79.6, 18.0, 330), ("ahom", 94.0, 26.8, 180)],
    1340: [("delhi", 78.0, 24.5, 1350), ("ahom", 94.0, 26.8, 200)],
    1500: [("delhi", 77.5, 28.5, 420), ("vijayanagara", 77.5, 14.0, 640), ("bahmani", 76.5, 18.0, 420), ("bengal", 89.0, 24.0, 360), ("kotte", 80.2, 7.2, 200), ("ahom", 94.0, 26.8, 220)],
    1605: [("mughal", 77.0, 27.0, 1150), ("bahmani", 77.0, 16.5, 420), ("vijayanagara", 78.5, 12.5, 300), ("kandy", 80.6, 7.6, 220), ("ahom", 94.0, 26.8, 230), ("bhutan", 90.4, 27.4, 100)],
    1700: [("mughal", 78.0, 24.0, 1750), ("maratha", 73.8, 17.5, 260), ("kandy", 80.6, 7.6, 220), ("ahom", 94.0, 26.8, 230), ("bhutan", 90.4, 27.4, 110)],
    1800: [("maratha", 76.5, 21.0, 760), ("company", 87.5, 23.5, 650), ("company", 79.8, 13.5, 380), ("mysore", 76.6, 12.4, 250), ("sikh", 74.5, 31.5, 330), ("durrani", 67.0, 32.5, 700),
           ("hyderabad", 78.5, 17.4, 330), ("nepal", 84.5, 28.0, 320), ("kandy", 80.6, 7.6, 220), ("ahom", 94.0, 26.8, 230), ("bhutan", 90.4, 27.4, 110), ("mughal", 77.2, 28.6, 120)],
    1900: "modern1900",
    1950: "modern1950",
    2000: "modern2000",
}
YEARS = sorted(SNAP)
lonlat = Transformer.from_crs(meta["hex"]["proj"], "EPSG:4326", always_xy=True)
LON, LAT = lonlat.transform(X * 1000, Y * 1000)
land = water == 0


def blob(spec):
    g = np.full(N, -1, np.int16)
    best = np.full(N, np.inf)
    for key, lon, lat, rad in spec:
        cx, cy = xy(lon, lat)
        # slightly wobbly distance so borders aren't perfect circles
        d = np.hypot(X - cx, Y - cy) / rad * (1 + 0.08 * np.sin(X / 90 + rad) * np.cos(Y / 110))
        m = land & (d < 1) & (d < best)
        g[m] = KEY[key]
        best[m] = d[m]
    return g


def modern(year):
    g = np.full(N, -1, np.int16)
    m = {"NPL": "nepal", "BTN": "bhutan", "LKA": "srilanka" if year >= 1950 else "raj", "MDV": "maldives" if year >= 1965 else "raj"}
    if year < 1947:
        m.update({"IND": "raj", "PAK": "raj", "BGD": "raj"})
    else:
        m.update({"IND": "india", "PAK": "pakistan", "BGD": "bangladesh" if year >= 1971 else "pakistan"})
    for code, key in m.items():
        g[(admin == code) & land] = KEY[key]
    afg = land & (admin == "") & (LON < 71.5) & (LON > 60.5) & (LAT > 29.5) & (LAT < 38.5)
    g[afg & (g < 0)] = KEY["afghanistan"]
    return g


grid = {}
for yv in YEARS:
    s = SNAP[yv]
    g = modern(int(s[6:])) if isinstance(s, str) else blob(s)
    grid[str(yv)] = base64.b64encode(g.astype("<i2").tobytes()).decode()

polities = []
for i, (key, name, start, end, typ, color, cap, lon, lat, summ, impact, rulers) in enumerate(P):
    x, y = xy(lon, lat)
    polities.append({
        "id": i, "key": key, "name": name, "start": start, "end": end, "type": typ, "color": color, "capital": cap, "x": x, "y": y,
        "summary": summ + " (fx: dev fixture text)", "rulers": [{"name": r[0], "reign": r[1], "note": r[2] if len(r) > 2 else None, "qid": None} for r in rulers],
        "impact": impact, "wikidata": None, "sources": ["wikidata"],
    })

TL = [
    (-2600, "Harappan cities flourish", "Mohenjo-daro and Harappa: planned cities with drains and standard bricks.", 68.14, 27.33, "culture", -1900),
    (-563, "Birth of the Buddha", "Siddhartha Gautama is born at Lumbini.", 83.28, 27.47, "culture", None),
    (-326, "Alexander at the Hydaspes", "Alexander defeats Porus on the Jhelum.", 73.7, 32.9, "war", None),
    (-261, "Kalinga War", "Ashoka's conquest of Kalinga; he turns to Buddhism.", 85.8, 20.3, "war", None),
    (-250, "Buddhism reaches Sri Lanka", "Mahinda's mission to Anuradhapura.", 80.4, 8.35, "culture", None),
    (499, "Aryabhata's Aryabhatiya", "Place-value arithmetic and astronomy from Kusumapura.", 85.1, 25.6, "science", None),
    (1010, "Brihadeeswarar Temple completed", "Rajaraja Chola's great temple at Thanjavur.", 79.13, 10.78, "culture", None),
    (1193, "Qutb Minar begun", "The first monument of the Delhi Sultanate.", 77.18, 28.52, "empire", None),
    (1336, "Vijayanagara founded", "Harihara and Bukka found the city at Hampi.", 76.46, 15.33, "empire", None),
    (1526, "First Battle of Panipat", "Babur defeats Ibrahim Lodi; the Mughal Empire begins.", 76.97, 29.39, "war", None),
    (1632, "Taj Mahal begun", "Shah Jahan's tomb for Mumtaz Mahal at Agra.", 78.04, 27.17, "culture", 1653),
    (1757, "Battle of Plassey", "The East India Company wins Bengal.", 88.25, 23.8, "war", None),
    (1857, "Rebellion of 1857", "Uprising against Company rule begins at Meerut.", 77.7, 28.98, "war", None),
    (1913, "Tagore's Nobel Prize", "First non-European Nobel laureate in literature.", 88.36, 22.57, "culture", None),
    (1947, "Independence and Partition", "India and Pakistan become independent.", 77.21, 28.61, "independence", None),
    (1948, "Ceylon independent", "Ceylon becomes a dominion.", 79.86, 6.93, "independence", None),
    (1953, "First ascent of Everest", "Tenzing Norgay and Edmund Hillary reach the summit.", 86.925, 27.988, "science", None),
    (1971, "Bangladesh Liberation War", "Bangladesh becomes independent.", 90.41, 23.81, "independence", None),
    (2023, "Chandrayaan-3 lands", "First landing near the Moon's south pole.", 78.9, 13.7, "science", None),
]
timeline = []
for (yr, title, text, lon, lat, kind, end) in TL:
    x, y = xy(lon, lat)
    ev = {"year": yr, "title": title, "text": text + " (fx)", "lon": lon, "lat": lat, "x": x, "y": y, "kind": kind, "sources": ["wikidata"]}
    if end:
        ev["end_year"] = end
    timeline.append(ev)

eras = {"years": YEARS, "polities": polities, "grid": grid, "labels": {}, "timeline": timeline}
(HERE / "eras.json").write_text(json.dumps(eras, ensure_ascii=False))

# ------------------------------------------------------------------ cityinfo (keyed by REAL city ids; also carries name)
byname = {}
for c in cities:
    byname.setdefault(c["name"], c)
CI = {
    "Lahore": dict(founded_year=1000, founded_text="by the 11th century (legend: Lava, son of Rama)", nicknames=["Heart of Pakistan", "City of Gardens", "Paris of the East"],
                   known_for=["Mughal Badshahi Mosque and Lahore Fort", "Food streets of the Walled City", "Basant kite festival", "Seat of Ranjit Singh's Sikh Empire"],
                   landmarks=["Fort and Shalamar Gardens in Lahore", "Badshahi Mosque", "Minar-e-Pakistan", "Wazir Khan Mosque"], famous_food=["Nihari", "Lahori chargha", "Paye", "Lassi"], languages=["Punjabi", "Urdu"],
                   history="Capital of the Ghaznavids' Indian provinces, a Mughal imperial city, then of Ranjit Singh's Sikh Empire; Punjab's capital under British rule and since 1947."),
    "Delhi": dict(founded_year=-500, founded_text="Indraprastha of the Mahabharata; continuously settled since at least the 6th c. BCE", nicknames=["Dilwalon ki Dilli", "City of Djinns"],
                  known_for=["Capital of seven historic cities", "Qutb Minar and Red Fort", "Chandni Chowk street food"], landmarks=["Qutb complex", "Red Fort", "Humayun's Tomb", "India Gate"],
                  famous_food=["Butter chicken", "Chole bhature", "Paranthe"], languages=["Hindi", "Punjabi", "Urdu"], history="Seat of the Delhi Sultanate, the Mughals (from Shah Jahan) and, from 1911, British India; capital of the Republic of India."),
    "Varanasi": dict(founded_year=-1100, founded_text="c. 11th century BCE", nicknames=["Kashi", "City of Light"], known_for=["Ghats on the Ganges", "Banarasi silk", "Sarnath nearby"],
                     landmarks=["Kashi Vishwanath Temple", "Dashashwamedh Ghat"], famous_food=["Banarasi paan", "Kachori sabzi"], languages=["Hindi", "Bhojpuri"], history="One of the oldest continuously inhabited cities in the world; a centre of Hindu learning."),
    "Patna": dict(founded_year=-490, founded_text="as Pataliputra, c. 490 BCE", nicknames=["Pataliputra"], known_for=["Capital of the Maurya and Gupta empires"], landmarks=["Golghar", "Takht Sri Patna Sahib"], famous_food=["Litti chokha"], languages=["Hindi", "Magahi"],
                  history="Founded by Ajatashatru of Magadha; capital of the Mauryas and Guptas."),
    "Madurai": dict(founded_year=-300, founded_text="Sangam-era Pandya capital, c. 3rd c. BCE", nicknames=["Athens of the East", "City of Temples"], known_for=["Meenakshi Temple", "Jasmine"], landmarks=["Meenakshi Amman Temple"], famous_food=["Jigarthanda"], languages=["Tamil"], history="Capital of the Pandyas for over a millennium."),
    "Kathmandu": dict(founded_year=723, founded_text="traditionally 723 CE", nicknames=["City of Temples"], known_for=["Durbar Squares", "Newar art"], landmarks=["Kathmandu Valley", "Swayambhunath", "Pashupatinath Temple"], famous_food=["Momo", "Dal bhat"], languages=["Nepali", "Newar"], history="Seat of Malla kings, then of the unified Kingdom of Nepal from 1768."),
    "Kolkata": dict(founded_year=1690, founded_text="1690 (Job Charnock's settlement)", nicknames=["City of Joy", "Cultural capital of India"], known_for=["Capital of British India until 1911", "Durga Puja", "Bengal Renaissance"], landmarks=["Victoria Memorial", "Howrah Bridge"], famous_food=["Rosogolla", "Kathi roll", "Mishti doi"], languages=["Bengali"], history="Grew from three villages into the capital of the Raj."),
    "Mumbai": dict(founded_year=1507, founded_text="Portuguese Bom Bahia from 1534; islands settled long before", nicknames=["City of Dreams", "Maximum City"], known_for=["Bollywood", "Financial capital of India"], landmarks=["Chhatrapati Shivaji Maharaj Terminus", "Elephanta Caves", "Gateway of India"], famous_food=["Vada pav", "Pav bhaji"], languages=["Marathi", "Hindi"], history="Seven islands joined by land reclamation into India's commercial capital."),
    "Dhaka": dict(founded_year=1608, founded_text="Mughal provincial capital from 1608", nicknames=["City of Mosques", "Rickshaw capital of the world"], known_for=["Muslin", "Rickshaw art", "Language Movement of 1952"], landmarks=["Lalbagh Fort", "Ahsan Manzil", "National Parliament House"], famous_food=["Kacchi biryani", "Bakarkhani"], languages=["Bengali"], history="Mughal capital of Bengal, then capital of East Pakistan and, since 1971, Bangladesh."),
    "Karachi": dict(founded_year=1729, founded_text="1729 as Kolachi", nicknames=["City of Lights", "Mini Pakistan"], known_for=["Pakistan's largest port and city"], landmarks=["Mazar-e-Quaid"], famous_food=["Biryani", "Bun kebab"], languages=["Urdu", "Sindhi"], history="Fishing village turned port; first capital of Pakistan."),
    "Peshawar": dict(founded_year=-539, founded_text="as Purushapura, before the 6th c. BCE", nicknames=["City of Flowers"], known_for=["Gateway to the Khyber Pass", "Kushan capital"], landmarks=["Qissa Khwani Bazaar", "Mahabat Khan Mosque"], famous_food=["Chapli kebab"], languages=["Pashto", "Hindko"], history="One of the oldest cities of South Asia; capital of Kanishka."),
    "Multan": dict(founded_year=-326, founded_text="ancient; besieged by Alexander in 326 BCE", nicknames=["City of Saints"], known_for=["Sufi shrines", "Blue pottery"], landmarks=["Tomb of Shah Rukn-e-Alam"], famous_food=["Sohan halwa"], languages=["Saraiki"], history="Ancient city of the Malli; later a Sufi centre."),
    "Ujjain": dict(founded_year=-700, founded_text="Avanti's capital, c. 7th c. BCE", nicknames=["City of Temples"], known_for=["Simhastha Kumbh Mela", "Prime meridian of Indian astronomy"], landmarks=["Mahakaleshwar Temple"], famous_food=["Poha"], languages=["Hindi", "Malvi"], history="Capital of Avanti; seat of astronomers."),
    "Colombo": dict(founded_year=1505, founded_text="Portuguese fort 1517; port known to Arab traders earlier", nicknames=["Garden City of the East"], known_for=["Sri Lanka's commercial capital"], landmarks=["Gangaramaya Temple"], famous_food=["Kottu roti", "Hoppers"], languages=["Sinhala", "Tamil"], history="Trading port of the Portuguese, Dutch and British."),
    "Kandy": dict(founded_year=1469, founded_text="14th–15th c.", nicknames=["Senkadagala"], known_for=["Temple of the Tooth", "Esala Perahera"], landmarks=["Kandy"], famous_food=["Kiribath"], languages=["Sinhala"], history="Capital of the last Sinhalese kingdom until 1815."),
    "Anuradhapura": dict(founded_year=-437, founded_text="4th c. BCE", nicknames=["Sacred City"], known_for=["Sri Maha Bodhi", "Ancient stupas and tanks"], landmarks=["Anuradhapura"], famous_food=["Curd and treacle"], languages=["Sinhala"], history="Capital of Sri Lanka for over 1,300 years."),
    "Agra": dict(founded_year=1504, founded_text="refounded by Sikandar Lodi, 1504", nicknames=["City of the Taj"], known_for=["Taj Mahal", "Petha"], landmarks=["Taj Mahal", "Agra Fort", "Fatehpur Sikri"], famous_food=["Petha"], languages=["Hindi"], history="Mughal capital under Akbar and Shah Jahan."),
    "Jaipur": dict(founded_year=1727, founded_text="18 November 1727", nicknames=["Pink City"], known_for=["Planned city of Sawai Jai Singh II", "Jantar Mantar"], landmarks=["Jaipur", "Jantar Mantar", "Hawa Mahal"], famous_food=["Dal baati churma"], languages=["Hindi", "Rajasthani"], history="Planned capital of the Kachwaha Rajputs."),
    "Islamabad": dict(founded_year=1961, founded_text="1961 (planned capital)", nicknames=["City of Greens"], known_for=["Faisal Mosque", "Margalla Hills"], landmarks=["Faisal Mosque"], famous_food=[], languages=["Urdu", "Punjabi"], history="Built as Pakistan's new capital in the 1960s."),
    "Chandigarh": dict(founded_year=1953, founded_text="1953 (Le Corbusier's plan)", nicknames=["City Beautiful"], known_for=["Modernist urban plan"], landmarks=["The Architectural Work of Le Corbusier", "Rock Garden"], famous_food=[], languages=["Punjabi", "Hindi"], history="Planned capital of Punjab after Partition."),
    "Thimphu": dict(founded_year=1955, founded_text="capital since 1955", nicknames=[], known_for=["No traffic lights"], landmarks=["Tashichho Dzong"], famous_food=["Ema datshi"], languages=["Dzongkha"], history="Became the capital of Bhutan in 1955."),
    "Malé": dict(founded_year=1153, founded_text="royal seat by the 12th century", nicknames=["King's Island"], known_for=["One of the densest cities on earth"], landmarks=["Old Friday Mosque"], famous_food=["Mas huni"], languages=["Dhivehi"], history="Seat of the sultans of the Maldives."),
}
cityinfo = {}
for name, v in CI.items():
    c = byname.get(name)
    if not c:
        continue
    v = dict(v)
    v["landmarks"] = [{"name": n, "qid": None, "sitelinks": 10} for n in v["landmarks"]]
    v["name"] = name
    v["summary"] = f"{name} (fx): one-paragraph Wikipedia-style summary goes here. {v['history']}"
    v["wiki_url"] = "https://en.wikipedia.org/wiki/" + name.replace(" ", "_")
    v["age"] = 2025 - v["founded_year"]
    cityinfo[str(c["id"])] = v
(HERE / "cityinfo.json").write_text(json.dumps(cityinfo, ensure_ascii=False))

# ------------------------------------------------------------------ encyclopedia
cid = lambda n: {"type": "city", "id": byname[n]["id"]} if n in byname else None
hid = lambda lon, lat: {"type": "hex", "id": hexid(*xy(lon, lat))}


def item(name, sub, text, ref=None, url=None):
    o = {"name": name, "sub": sub, "text": text}
    if ref:
        o["ref"] = ref
    if url:
        o["url"] = url
    return o


topics = [
    {"key": "history", "title": "History", "icon": "📜", "group": "The Story", "intro": "Five thousand years in a few pages (fx).", "sections": [
        {"title": "The Indus civilisation", "body": "Planned cities of **baked brick** rose along the Indus around 2600 BCE (fx). See also [Empires & rulers](?pedia=empires).", "items": [
            item("Mohenjo-daro", "c. 2500–1900 BCE", "Great Bath, drains, granaries.", hid(68.14, 27.33), "https://en.wikipedia.org/wiki/Mohenjo-daro"),
            item("Harappa", "c. 2600–1900 BCE", "Type site of the civilisation.", hid(72.86, 30.63))], "sources": ["wikidata"]},
        {"title": "Classical age", "body": "Mauryas and Guptas unite the north (fx).", "items": [
            item("Ashoka's edicts", "c. 260 BCE", "Rock edicts across the subcontinent.", hid(85.8, 20.3)),
            item("Nalanda", "5th–12th c.", "Buddhist university in Bihar.", hid(85.44, 25.13))], "sources": []},
    ]},
    {"key": "impact", "title": "World impact", "icon": "🌍", "group": "The Story", "intro": "Ideas from the subcontinent that changed the world (fx).", "sections": [
        {"title": "Mathematics & science", "body": "", "items": [
            item("Zero and the decimal place-value system", "Gupta era · c. 5th c.", "Spread via Baghdad to Europe as 'Arabic' numerals.", cid("Patna")),
            item("Cotton textiles", "Indus · c. 5000 BCE", "Earliest cotton cultivation and weaving.", hid(68.14, 27.33)),
            item("Chess (chaturanga)", "Gupta era · c. 6th c.", "Ancestor of chess.", None, "https://en.wikipedia.org/wiki/Chaturanga"),
            item("Yoga", "ancient", "Practice now global.", cid("Varanasi")),
            item("Crystallised sugar", "Gupta era", "Khanda — origin of the word 'candy'.", None),
            item("Mysorean rockets", "1780s", "Iron-cased rockets that inspired the Congreve rocket.", hid(76.69, 12.42))], "sources": ["wikidata"]}]},
    {"key": "mountains", "title": "Mountains & rivers", "icon": "🏔️", "group": "The Land", "intro": "The roof of the world and the rivers it feeds (fx).", "sections": [
        {"title": "Highest peaks", "body": "Nine of the world's ten highest mountains are on this map.", "items": [
            item("Mount Everest", "8,849 m · Nepal / China", "First ascent 1953 by Tenzing Norgay and Edmund Hillary.", hid(86.925, 27.988)),
            item("K2", "8,611 m · Pakistan / China", "The savage mountain.", hid(76.513, 35.881)),
            item("Kangchenjunga", "8,586 m · Nepal / India", "Third highest.", hid(88.147, 27.703)),
            item("Nanga Parbat", "8,126 m · Pakistan", "Killer mountain.", hid(74.589, 35.237))], "sources": []},
        {"title": "Great rivers", "body": "", "items": [item("Ganges", "2,525 km", "Sacred river of Hinduism.", hid(88.0, 24.5)), item("Indus", "3,180 km", "Lifeline of Pakistan.", hid(70.0, 28.0))], "sources": []}]},
    {"key": "wildlife", "title": "Wildlife", "icon": "🐅", "group": "The Land", "intro": "Tigers, rhinos, snow leopards (fx).", "sections": [
        {"title": "Flagship species", "body": "", "items": [
            item("Bengal tiger", "Panthera tigris tigris · EN", "National animal of India and Bangladesh.", hid(89.2, 21.9)),
            item("Indian rhinoceros", "Rhinoceros unicornis · VU", "Kaziranga holds two-thirds.", hid(93.36, 26.58)),
            item("Snow leopard", "Panthera uncia · VU", "National animal of Pakistan? (markhor is) — fx", hid(75.5, 35.5))], "sources": []}]},
    {"key": "languages", "title": "Languages & scripts", "icon": "🗣️", "group": "The People", "intro": "Four language families, dozens of scripts (fx).", "sections": [
        {"title": "Families", "body": "Indo-Aryan in the north, **Dravidian** in the south, Tibeto-Burman in the Himalaya, Austroasiatic in pockets.", "items": [
            item("Hindi–Urdu", "Indo-Aryan", "Most spoken language of the region."), item("Bengali", "Indo-Aryan", "Language Movement 1952.", cid("Dhaka")), item("Tamil", "Dravidian", "Classical literature from the Sangam age.", cid("Madurai"))], "sources": []}]},
    {"key": "cuisine", "title": "Cuisine", "icon": "🍛", "group": "The People", "intro": "From nihari to hoppers (fx).", "sections": [
        {"title": "Signature dishes", "body": "", "items": [item("Nihari", "Lahore · Delhi", "Slow-cooked stew.", cid("Lahore")), item("Hoppers", "Sri Lanka", "Bowl-shaped pancakes.", cid("Colombo")), item("Momo", "Nepal", "Dumplings.", cid("Kathmandu"))], "sources": []}]},
    {"key": "famous", "title": "Famous things (GIs)", "icon": "🏷️", "group": "The People", "intro": "Geographical Indications (fx).", "sections": [
        {"title": "Registered GIs", "body": "", "items": [item("Darjeeling tea", "India · 2004", "First Indian GI.", hid(88.26, 27.04)), item("Banarasi sari", "India · 2009", "Silk brocade.", cid("Varanasi")), item("Jamdani", "Bangladesh · 2016", "Muslin weave.", cid("Dhaka"))], "sources": []}]},
    {"key": "architecture", "title": "Architecture & styles", "icon": "🕌", "group": "The People", "intro": "Dravidian, Nagara, Indo-Islamic, Indo-Saracenic (fx).", "sections": [
        {"title": "Styles", "body": "", "items": [item("Indo-Islamic", "12th–18th c.", "Domes, arches, minarets.", cid("Delhi")), item("Dravidian temple", "7th c. –", "Gopurams and vimanas.", cid("Madurai"))], "sources": []}]},
]
(HERE / "encyclopedia.json").write_text(json.dumps({"topics": topics}, ensure_ascii=False, indent=0))
print("eras", len(YEARS), "years,", len(polities), "polities,", N, "hexes; cityinfo", len(cityinfo), "; topics", len(topics))
