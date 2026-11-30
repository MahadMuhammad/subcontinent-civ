"""Great People: notable humans (Q5) born (P19) in a place located in one of the 7 countries.

Step 1 (per country): list humans whose birthplace has P17 = country and sitelinks >= MIN_SL.
Step 2 (VALUES chunks): details (label, birth/death date, birthplace + coords, occupations, P39 count).
Step 3: occupation labels -> Civ Great Person class by keyword scoring (see CLASS_RULES).
Births in historical states (British India etc.) are covered because Wikidata birthplaces carry
their modern country; the final location is the birthplace coordinate -> hex.
"""
from cult import *

MIN_SL = 5

Q_LIST = """
SELECT ?item ?sl WHERE {
  ?b wdt:P17 wd:%s .
  ?item wdt:P19 ?b ; wdt:P31 wd:Q5 ; wikibase:sitelinks ?sl .
  FILTER(?sl >= %d)
}"""

Q_DETAIL = """
SELECT ?item (MAX(?label_) AS ?label) (MAX(?mul_) AS ?mul) (MAX(?desc_) AS ?desc) (MIN(?birth_) AS ?birth) (MIN(?death_) AS ?death)
       (SAMPLE(?bp_) AS ?bp) (SAMPLE(?bpcoord_) AS ?bpcoord) (MAX(?bplabel_) AS ?bplabel) (MAX(?bpmul_) AS ?bpmul)
       (GROUP_CONCAT(DISTINCT STRAFTER(STR(?occ_), "entity/"); separator=" ") AS ?occs)
       (COUNT(DISTINCT ?pos_) AS ?n_positions) (SAMPLE(?gender_) AS ?gender) (SAMPLE(?sl_) AS ?sl)
       (GROUP_CONCAT(DISTINCT STRAFTER(STR(?mil_), "entity/"); separator=" ") AS ?military)
WHERE { {VALUES}
  ?item wikibase:sitelinks ?sl_ .
  OPTIONAL { ?item rdfs:label ?label_ FILTER(lang(?label_)="en") }
  OPTIONAL { ?item rdfs:label ?mul_ FILTER(lang(?mul_)="mul") }
  OPTIONAL { ?item schema:description ?desc_ FILTER(lang(?desc_)="en") }
  OPTIONAL { ?item wdt:P569 ?birth_ }
  OPTIONAL { ?item wdt:P570 ?death_ }
  OPTIONAL { ?item wdt:P19 ?bp_ . OPTIONAL { ?bp_ wdt:P625 ?bpcoord_ }
             OPTIONAL { ?bp_ rdfs:label ?bplabel_ FILTER(lang(?bplabel_)="en") }
             OPTIONAL { ?bp_ rdfs:label ?bpmul_ FILTER(lang(?bpmul_)="mul") } }
  OPTIONAL { ?item wdt:P106 ?occ_ }
  OPTIONAL { ?item wdt:P39 ?pos_ }
  OPTIONAL { ?item wdt:P241 ?mil_ }
  OPTIONAL { ?item wdt:P21 ?gender_ }
} GROUP BY ?item"""

# class -> (weight, keyword regex on occupation labels / English description). Order = tie-break priority.
CLASS_RULES = [
    ("Prophet", 2.0, r"\b(guru|saint|sufi|mystic|religious leader|spiritual|swami|monk|nun\b|yogi|imam|pir\b|preacher|theologian|missionary|prophet|bhakti|sant\b|rishi|sage\b|bishop|priest|cleric|islamic scholar|ulama|mufti|lama\b|tirthankara|ascetic|religious teacher|founder of (sikhism|buddhism|jainism|a religion|the religion)|hindu philosopher|acharya|avatar|deity|goddess|god\b)"),
    ("Admiral", 2.5, r"\b(admiral|naval officer|navy officer|sailor|seaman)"),
    ("General", 2.0, r"(military officer|military personnel|army officer|soldier|army general|\bgeneral\b(?! secretary| manager| practitioner)|field marshal|military leader|air force officer|military commander|marshal of|fighter pilot|warrior|chief of (army|the army) staff)"),
    ("Scientist", 1.6, r"(scientist|physicist|chemist|mathematician|biologist|astronomer|astrophysicist|statistician|botanist|zoologist|geologist|economist|physician|medical doctor|researcher|ornithologist|ecologist|biochemist|geneticist|neuroscientist|virologist|immunologist|microbiologist|pharmacologist|meteorologist|oceanographer|crystallographer|anthropologist|archaeologist|linguist|historian|sociologist|psychologist|demographer|surgeon|\bdoctor\b|epidemiologist|cardiologist|oncologist|agronomist|entomologist|palaeontologist|paleontologist|cosmologist|geographer|indologist|sanskritist|philologist|polymath)"),
    ("Engineer", 1.6, r"(engineer|inventor|technologist|aerospace|astronaut|programmer|software developer|computer scientist)"),
    ("Merchant", 1.4, r"(businessperson|business executive|entrepreneur|industrialist|banker|merchant|trader\b|investor|businessman|businesswoman|chief executive|financier|manufacturer|venture capitalist|hotelier|tycoon|billionaire)"),
    ("Athlete", 2.0, r"(cricketer|cricket player|athlete|footballer|football player|hockey player|wrestler|boxer|sprinter|runner\b|sport shooter|archer|badminton|tennis|chess|grandmaster|swimmer|weightlifter|kabaddi|mountaineer|cyclist|jockey|golfer|squash player|javelin|judoka|racing driver|cricket umpire|cricket coach|climber|basketball|volleyball|polo player|bodybuilder|martial artist|sportsperson|sportsman|sportswoman)"),
    ("Musician", 1.4, r"(musician|singer|composer|instrumentalist|sitar|tabla|sarod|vocalist|songwriter|rapper|guitarist|drummer|violinist|flautist|pianist|qawwal|music director|record producer|disc jockey|percussionist|veena|shehnai|santoor|conductor)"),
    ("Artist", 1.3, r"(painter|sculptor|architect|\bartist|illustrator|cartoonist|photographer|designer|calligrapher|printmaker|craftsman|potter|dancer|choreographer|bharatanatyam|kathak|odissi)"),
    ("Film", 1.2, r"(actor|actress|film director|filmmaker|film producer|screenwriter|cinematographer|television presenter|\bmodel\b|film editor|comedian|stunt|youtuber|television producer|television director|theatre director|film)"),
    ("Writer", 1.0, r"(writer|poet|novelist|author|essayist|journalist|playwright|translator|lyricist|biographer|literary|columnist|short story|autobiographer|editor|critic|scholar|philosopher|grammarian|dramatist)"),
    ("Statesman", 1.0, r"(politician|statesman|diplomat|monarch|\bking\b|queen|ruler|emperor|sultan|maharaja|nawab|prime minister|president|governor|civil servant|lawyer|judge|jurist|activist|social worker|revolutionary|independence|freedom fighter|social reformer|trade unionist|administrator|bureaucrat|chief minister|nobleman|aristocrat|prince|princess|regent|zamindar|police officer|founder of pakistan|founder of bangladesh|nationalist|dynasty)"),
]
PROPHET_STRONG = (r"founder of (buddhism|jainism|sikhism|a religion|the religion)|\btheologian|\b(buddhist|hindu|jain|sikh|vedanta|advaita|vaishnava|shaiva)"
                  r" (philosopher|monk|teacher|scholar|saint|guru)|\btirthankara|\bsikh guru")
STATESMAN_STRONG = r"\b(prime minister|president of (india|pakistan|bangladesh|nepal|sri lanka|the maldives)|chief minister|head of state|governor-general|chief adviser)"
# Wikidata description leads with a former profession; the person is known for holding office (QA data bug-bash)
CLASS_OVERRIDE = {"Q41914": "Statesman"}  # Manmohan Singh, Prime Minister of India 2004-2014 ("Indian economist, ...")
CLASSES = [c for c, _, _ in CLASS_RULES] + ["Other"]

VAGUE_PLACES = {
    # countries and historical polities / regions
    "india", "pakistan", "bangladesh", "nepal", "bhutan", "sri lanka", "ceylon", "maldives", "british india", "british raj",
    "dominion of india", "dominion of pakistan", "east pakistan", "west pakistan", "east bengal", "hindustan", "indian subcontinent",
    "south india", "north india", "east india", "west india", "central india", "northeast india", "south asia", "deccan",
    "bengal", "punjab", "kashmir", "sindh", "baluchistan", "balochistan", "khyber pakhtunkhwa", "north-west frontier province",
    "azad kashmir", "gilgit-baltistan", "jammu and kashmir", "jammu & kashmir", "ladakh", "assam", "bihar", "odisha", "orissa",
    "kerala", "tamil nadu", "karnataka", "andhra pradesh", "telangana", "maharashtra", "gujarat", "rajasthan", "madhya pradesh",
    "uttar pradesh", "uttarakhand", "himachal pradesh", "haryana", "west bengal", "jharkhand", "chhattisgarh", "goa", "sikkim",
    "manipur", "meghalaya", "mizoram", "nagaland", "tripura", "arunachal pradesh", "lakshadweep", "andaman and nicobar islands",
    "malabar", "travancore", "cochin", "coorg", "konkan", "awadh", "oudh", "mysore state", "bombay state", "madras state",
    "madras presidency", "bombay presidency", "bengal presidency", "hyderabad state", "united provinces", "central provinces",
    "east bengal", "terai", "madhesh", "sudurpashchim",  # bare Nepali province names that are also places (Lumbini, Gandaki…) are matched only as "X Province"
}


def is_vague_place(label: str) -> bool:
    l = (label or "").strip().lower()
    if not l:
        return False
    if l in VAGUE_PLACES:
        return True
    return bool(re.search(r"(presidency|province|princely state| state|empire|sultanate|kingdom|dominion|division|region)$", l)) \
        and not re.search(r"(hospital|house|fort|palace|cantonment)", l)
_ORDER = {c: i for i, c in enumerate(CLASSES)}


def classify(occ_labels, n_pos, desc):
    """1) earliest class keyword in the English description (descriptions usually lead with the
    primary occupation, e.g. 'Indian cricketer and politician'); 2) else weighted vote over
    occupation (P106) labels, capped at 3 hits per class, +0.8 Statesman if any P39 position held."""
    scores = {}
    for c, w, rx in CLASS_RULES:
        hits = sum(1 for l in occ_labels if re.search(rx, l))
        if hits:
            scores[c] = min(hits, 3) * w
    if n_pos and n_pos > 0:
        scores["Statesman"] = scores.get("Statesman", 0) + 0.8
    ranked = [c for c, _ in sorted(scores.items(), key=lambda kv: (-kv[1], _ORDER[kv[0]]))]
    d = (desc or "").lower()
    d = re.sub(r"\(.*?\)", "", d)
    # strong signals anywhere in the description beat the earliest-keyword rule (QA: the Buddha, Nagarjuna and
    # Adi Shankara were "Writer" via "philosopher"; Ronald Ross "Writer"; heads of government "Scientist")
    if re.search(PROPHET_STRONG, d):
        return "Prophet", ";".join(["Prophet"] + [c for c in ranked if c != "Prophet"]), "description_strong"
    if re.search(STATESMAN_STRONG, d) and not re.search(r"\b(army|military|general|air chief|admiral)\b", d):
        return "Statesman", ";".join(["Statesman"] + [c for c in ranked if c != "Statesman"]), "description_strong"
    best_pos, best = None, None
    for c, _, rx in CLASS_RULES:
        m = re.search(rx, d)
        if m and (best_pos is None or m.start() < best_pos):
            best_pos, best = m.start(), c
    if best:
        return best, ";".join([best] + [c for c in ranked if c != best]), "description"
    if ranked:
        return ranked[0], ";".join(ranked), "occupations"
    return "Other", "", "none"


def main():
    lists = []
    for iso, q in COUNTRIES.items():
        df = sparql(f"gp_list_{iso}", Q_LIST % (q, MIN_SL))
        df["country_birthplace"] = iso
        print(iso, len(df))
        lists.append(df)
    lst = pd.concat(lists).drop_duplicates("item")
    det = sparql_values("gp_details_v2", Q_DETAIL, lst["item"], chunk=400)
    det["label"] = det["label"].fillna(det["mul"]); det["bplabel"] = det["bplabel"].fillna(det["bpmul"])
    det = det.drop_duplicates("item").merge(lst[["item", "country_birthplace"]], on="item", how="left")
    det["occs"] = det["occs"].fillna(""); occs = sorted(set(" ".join(det["occs"]).split()))
    olab = labels("gp_occupation_labels", occs)
    print("occupations:", len(occs))
    mil_navy = {"Q37496", "Q1774424", "Q1150380"}  # navy-type branches (heuristic, see NOTES)
    res = []
    for r in det.itertuples():
        ol = [(olab.get(o) or "").lower() for o in (r.occs if isinstance(r.occs, str) else "").split()]
        npos = int(float(r.n_positions)) if isinstance(r.n_positions, str) else 0
        cls, all_c, how = classify(ol, npos, r.desc if isinstance(r.desc, str) else "")
        if r.item in CLASS_OVERRIDE:  # documented per-person fixes where the description misleads the classifier
            cls, how = CLASS_OVERRIDE[r.item], "override"
        res.append((cls, all_c, "; ".join(x for x in ol if x), how))
    det["gp_class"] = [x[0] for x in res]
    det["gp_classes"] = [x[1] for x in res]
    det["occupations"] = [x[2] for x in res]
    det["class_rule"] = [x[3] for x in res]
    det["birth_year"] = det["birth"].map(year_of)
    det["death_year"] = det["death"].map(year_of)
    det = add_lonlat(det, "bpcoord")
    det = to_hex(det)
    # Birthplaces that are a country, state/province, division or historical region (e.g. "India", "Kerala",
    # "Madras Presidency") carry the region's centroid or capital coordinate; snapping them to a hex piled ~2,000
    # people onto Kochi, Lucknow and empty centroid hexes. Keep the people (counted nationally) but give them no hex.
    vague = det["bplabel"].fillna("").map(is_vague_place)
    print("vague birthplaces (no hex):", int(vague.sum()), det.loc[vague, "bplabel"].value_counts().head(12).to_dict())
    det["birthplace_vague"] = vague
    det.loc[vague, "hex_id"] = None
    det["sitelinks"] = det["sl"].astype(int)
    det["gender"] = det["gender"].map({"Q6581097": "male", "Q6581072": "female"}).fillna("other/unknown")
    out = pd.DataFrame({
        "id": "gp_" + det["item"], "name": det["label"].fillna(det["item"]), "kind": "great_person",
        "lon": det["lon"], "lat": det["lat"], "hex_id": det["hex_id"], "wikidata": det["item"],
        "sitelinks": det["sitelinks"], "gp_class": det["gp_class"], "gp_classes": det["gp_classes"], "class_rule": det["class_rule"],
        "birth_year": det["birth_year"], "death_year": det["death_year"], "birthplace": det["bplabel"],
        "birthplace_qid": det["bp"], "country_birthplace": det["country_birthplace"], "admin_hex": det["admin"],
        "in_scope": det["in_scope"], "gender": det["gender"], "occupations": det["occupations"],
        "n_positions_held": pd.to_numeric(det["n_positions"], errors="coerce"), "description": det["desc"],
        "birthplace_vague": det["birthplace_vague"],
    }).sort_values("sitelinks", ascending=False)
    out = out[out["in_scope"]]
    out["rank_in_class"] = out.groupby("gp_class")["sitelinks"].rank(ascending=False, method="first").astype(int)
    save(out, "points_great_people.parquet")
    print(out.groupby("gp_class").size().sort_values(ascending=False))
    for c, g in out.groupby("gp_class"):
        print(c, "|", "; ".join(f"{a} ({b})" for a, b in zip(g.name.head(10), g.birthplace.head(10))))


if __name__ == "__main__":
    main()
