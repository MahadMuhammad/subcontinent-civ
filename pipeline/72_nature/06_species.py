"""species.json — flagship species with GBIF keys, IUCN status (Wikidata P141), descriptions,
national/state symbol links (from national_symbols.json) and GBIF occurrence stats.

Descriptions are short hand-written summaries of each species' en.wikipedia article (cited).
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import CACHE, OUT, sparql, write_json  # noqa: E402
from species_list import SPECIES  # noqa: E402

DESC = {
    "bengal_tiger": "The tiger of the Indian subcontinent and the most numerous tiger population. India's 2022 tiger estimation put its wild tigers at about 3,682, roughly two-thirds to three-quarters of the world's wild tigers depending on the global estimate used. It hunts deer, wild pigs and gaur from the Himalayan foothills to the Sundarbans mangroves.",
    "asian_elephant": "The mainland Asian elephant of India, Nepal, Bhutan and Bangladesh, the largest land animal in Asia. It needs long migration corridors between forests and is central to Hindu iconography as Ganesha's form.",
    "sri_lankan_elephant": "The largest and darkest subspecies of Asian elephant, native to Sri Lanka; few males carry tusks. Herds gather in hundreds around the Minneriya reservoir in the dry season.",
    "indian_rhinoceros": "The greater one-horned rhinoceros of the Brahmaputra and Terai floodplain grasslands. Hunted to about 200 animals by 1900, it has recovered to about 4,075 (March 2025 estimate): 3,323 in India, where Kaziranga holds over 2,600, and 752 in Nepal, most of them in Chitwan.",
    "snow_leopard": "Elusive big cat of the high Himalaya, Karakoram, Hindu Kush and Pamir, living above the tree line where it hunts blue sheep and ibex. Its smoky-grey coat and long tail suit cliffs up to about 5,500 m.",
    "asiatic_lion": "The only wild lions outside Africa live in Gujarat, in and around Gir forest. Numbers have grown from perhaps 20 around 1900 to 891 in the May 2025 count (674 in 2020), and more than half now live outside Gir in satellite populations.",
    "indian_leopard": "The leopard of the Indian subcontinent, the most adaptable big cat of the region, living from deserts and forests to the edge of Mumbai (Sanjay Gandhi National Park).",
    "sri_lankan_leopard": "Sri Lanka's endemic leopard subspecies and the island's top predator; Yala National Park has one of the highest leopard densities recorded anywhere.",
    "clouded_leopard": "Medium-sized forest cat of the eastern Himalaya and northeast India with cloud-shaped blotches and the longest canine teeth relative to body size of any living cat; an expert climber.",
    "red_panda": "Small arboreal mammal of temperate bamboo forests in Nepal, Sikkim, Bhutan and Arunachal Pradesh; the state animal of Sikkim and the original 'panda'.",
    "sloth_bear": "Shaggy insect-eating bear of Indian and Sri Lankan forests that sucks termites from their mounds; mothers carry cubs on their backs.",
    "dhole": "The Asian wild dog, a whistling pack hunter of central and southern Indian forests able to take down sambar deer; endangered across most of its former Asian range.",
    "gaur": "The Indian bison, the largest wild bovine on Earth (bulls can exceed 1,000 kg), found in Western Ghats and central Indian forests.",
    "nilgai": "Asia's largest antelope, the 'blue bull', common on farmland of northern India and the Terai; often tolerated because of its name's association with the cow.",
    "blackbuck": "Strikingly marked antelope of Indian grasslands, among the fastest land animals; protected fiercely by the Bishnoi community of Rajasthan.",
    "markhor": "Wild goat of the Hindu Kush and Karakoram with spiralling horns; Pakistan's national animal. Community trophy-hunting programmes helped it recover.",
    "himalayan_ibex": "Sure-footed wild goat (Siberian ibex group) of the Karakoram, Ladakh and Himachal cliffs, with long curved horns; a main prey of the snow leopard.",
    "nilgiri_tahr": "Endangered mountain goat endemic to the high grasslands of the Western Ghats; state animal of Tamil Nadu, with its largest population in Eravikulam National Park.",
    "takin": "Stocky goat-antelope of the eastern Himalaya, Bhutan's national animal; Bhutanese legend credits the 15th-century saint Drukpa Kunley with creating it.",
    "lion_tailed_macaque": "Endangered rainforest monkey endemic to the Western Ghats, with a silver mane and a tufted, lion-like tail.",
    "purple_faced_langur": "Endangered leaf monkey endemic to Sri Lanka's wet zone forests, including the outskirts of Colombo.",
    "ganges_river_dolphin": "Nearly blind river dolphin of the Ganges-Brahmaputra-Meghna and Karnaphuli systems that navigates by echolocation; India's national aquatic animal.",
    "indus_river_dolphin": "Freshwater dolphin found only in the Indus in Pakistan (and a remnant in India's Beas river), fragmented by irrigation barrages; numbers have risen since hunting was banned in the 1970s.",
    "gharial": "Critically endangered fish-eating crocodilian with a long thin snout; males carry a bulbous 'ghara' (pot) on the snout tip. Most survive in the Chambal river.",
    "mugger_crocodile": "Broad-snouted marsh crocodile of rivers, lakes and reservoirs across the subcontinent from Iran to Sri Lanka; one of the few reptiles known to use sticks as lures.",
    "king_cobra": "The world's longest venomous snake (up to about 5.5 m), a snake-eater of the forests of the Western Ghats, Himalayan foothills and northeast; the only snake that builds a nest.",
    "olive_ridley": "Small sea turtle famous for 'arribadas', mass nestings of hundreds of thousands of females on Odisha beaches such as Gahirmatha and Rushikulya.",
    "indian_peafowl": "The peacock, India's national bird, with its iridescent train and courtship display; sacred in Hindu tradition as the mount of Kartikeya and common across the subcontinent.",
    "great_hornbill": "Large forest hornbill with a yellow casque, of the Western Ghats and northeast India; the female seals herself inside a tree hollow to nest. State bird of Kerala and Arunachal Pradesh.",
    "bengal_florican": "Critically endangered bustard of tall Terai and Brahmaputra floodplain grasslands, known for the male's leaping breeding display.",
    "himalayan_monal": "Iridescent pheasant of Himalayan forests and meadows, the 'Danphe', national bird of Nepal and state bird of Uttarakhand.",
    "chukar": "Red-legged partridge of rocky hillsides from the Middle East to the Himalaya; Pakistan's national bird.",
    "sri_lanka_junglefowl": "Colourful wild relative of the chicken, endemic to Sri Lanka and the country's national bird.",
    "whale_shark": "The largest living fish (up to about 18 m), a gentle plankton filter-feeder; South Ari Atoll in the Maldives hosts a year-round aggregation of young whale sharks.",
    "hilsa": "Oily anadromous herring that runs up the Padma, Meghna and Hooghly to spawn; the national fish of Bangladesh and a celebrated Bengali delicacy.",
}
IUCN_CODE = {"critically endangered": "CR", "endangered": "EN", "vulnerable": "VU", "near threatened": "NT",
             "least concern": "LC", "data deficient": "DD", "extinct in the wild": "EW"}
EXTRA_NAMES = {"bengal_tiger": ["Royal Bengal tiger", "tiger"], "asian_elephant": ["Indian elephant", "elephant"],
               "indian_peafowl": ["peafowl"], "himalayan_monal": ["monal", "danphe"],
               "ganges_river_dolphin": ["Gangetic dolphin", "Ganges dolphin"], "indian_rhinoceros": ["rhinoceros", "one-horned rhino"],
               "chukar": ["chukar"], "great_hornbill": [], "sri_lanka_junglefowl": ["junglefowl"],
               "hilsa": ["ilish", "hilsa"], "red_panda": ["red panda"], "snow_leopard": ["snow leopard"],
               "asiatic_lion": ["Asiatic lion"], "markhor": ["markhor"], "takin": ["takin"],
               "nilgiri_tahr": ["Nilgiri tahr"], "gaur": ["gaur", "Indian bison"], "blackbuck": ["blackbuck"],
               "sri_lankan_elephant": [], "indian_leopard": [], "clouded_leopard": ["clouded leopard"],
               "king_cobra": ["king cobra"], "olive_ridley": ["olive ridley"], "whale_shark": ["whale shark"]}


TYPE_OK = {"mammal": {"animal", "heritage_animal", "aquatic_animal", "mammal"},
           "bird": {"bird"}, "reptile": {"animal", "reptile", "aquatic_animal"},
           "fish": {"fish", "animal", "aquatic_animal"}}


def symbol_links():
    f = OUT / "national_symbols.json"
    if not f.exists():
        return {}
    data = json.loads(f.read_text())
    links = {}
    for ent in data.get("entities", []):
        for sym in ent.get("symbols", []):
            val = (sym.get("value") or "") + " " + (sym.get("scientific") or "")
            for s in SPECIES:
                if sym["type"] not in TYPE_OK[s["group"]] and not ("dolphin" in s["key"] and sym["type"] == "fish"):
                    continue
                pats = [s["name"].split(" (")[0], s["scientific"].split(" (")[0], s["gbif_name"]] + EXTRA_NAMES.get(s["key"], [])
                if s["key"] in ("sri_lankan_elephant", "sri_lankan_leopard") and ent["name"] != "Sri Lanka":
                    continue
                if s["key"] in ("asian_elephant", "indian_leopard", "bengal_tiger") and ent["name"] == "Sri Lanka":
                    continue
                if any(re.search(r"\b" + re.escape(p) + r"\b", val, re.I) for p in pats if p):
                    links.setdefault(s["key"], []).append(f"{ent['name']} ({sym['type']})")
    return {k: sorted(set(v)) for k, v in links.items()}


def main():
    meta = json.loads((CACHE / "gbif_occ" / "meta.json").read_text())
    names = sorted({s["scientific"].split(" (")[0] for s in SPECIES} | {s["gbif_name"] for s in SPECIES})
    vals = " ".join(f'"{n}"' for n in names)
    rows = sparql(f"""SELECT ?t ?name ?iucnLabel ?sl WHERE {{ VALUES ?name {{ {vals} }} ?t wdt:P225 ?name .
       OPTIONAL {{ ?t wdt:P141 ?iucn }} ?t wikibase:sitelinks ?sl .
       SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }} }}""")
    wd = {}
    for r in rows:   # keep the item with most sitelinks per name
        n = r["name"]
        if n not in wd or int(r["sl"]) > wd[n]["sl"]:
            wd[n] = {"qid": r["t"].rsplit("/", 1)[-1], "iucn": r.get("iucnLabel"), "sl": int(r["sl"])}
    links = symbol_links()
    out = []
    for s in SPECIES:
        sci = s["scientific"].split(" (")[0]
        w1, w2 = wd.get(sci, {}), wd.get(s["gbif_name"], {})
        iucn = w1.get("iucn") or w2.get("iucn")
        iucn_level = "taxon" if w1.get("iucn") else ("species" if w2.get("iucn") else None)
        m = meta.get(s["key"], {})
        out.append({
            "key": s["key"], "name": s["name"], "scientific": s["scientific"], "group": s["group"],
            "iucn": IUCN_CODE.get((iucn or "").lower()), "iucn_label": iucn,
            "iucn_note": None if iucn_level != "species" or sci == s["gbif_name"] else
            f"status of the species {s['gbif_name']} (no separate Wikidata status for {sci})",
            "description": DESC[s["key"]],
            "gbif_key": m.get("taxon_key"), "gbif_name": s["gbif_name"],
            "gbif_country_filter": m.get("countries") or None, "gbif_country_exclude": m.get("exclude") or None,
            "gbif_occ_total_bbox": m.get("gbif_total"), "gbif_occ_fetched": m.get("fetched"),
            "gbif_sampled": m.get("sampled"),
            "wikidata": (w1 or w2).get("qid"), "sitelinks": (w1 or w2).get("sl"),
            "wikipedia": f"https://en.wikipedia.org/wiki/{s['wiki'].replace(' ', '_')}",
            "national_symbol_of": links.get(s["key"], []),
            "sources": ["gbif_species_api", "gbif_occurrences", "wikidata", "wikipedia_species"] +
                       (["wikipedia_symbols"] if links.get(s["key"]) else []),
        })
    write_json(OUT / "species.json", out)
    for o in out:
        print(f"{o['key']:22s} {o['iucn']} {o['gbif_key']} {o['gbif_occ_fetched']} {o['national_symbol_of']}")


if __name__ == "__main__":
    main()
