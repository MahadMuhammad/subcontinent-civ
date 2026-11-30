"""Step 5: columns.json, pipeline/sources/cityinfo.json and the coverage part of NOTES.md.

Run: cd /home/user/subcontinent-civ && python3 pipeline/71_cityinfo/75_docs.py
"""
import json
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H  # noqa: E402

OUT = H.INTERIM / "cityinfo"
WP = ["wikipedia_en"]
WD = ["wikidata"]
CU = ["curated_cityinfo"]

COLS = {
    "key": ("City key", "", "= points_cities.id", []),
    "name": ("Name", "", "City name (from points_cities)", []),
    "country": ("Country", "ISO3", "", []),
    "wikidata": ("Wikidata QID", "", "", WD),
    "wiki_title": ("Wikipedia article", "", "English Wikipedia article used (after redirects); search-resolved for cities without a sitelink", WP),
    "wiki_url": ("Wikipedia URL", "", "Link for attribution", WP),
    "wiki_revid": ("Wikipedia revision id", "", "Revision the text was taken from", WP),
    "text_license": ("Text licence", "", "CC BY-SA 4.0 for every text field derived from Wikipedia — show attribution + wiki_url", WP),
    "summary_source": ("Summary source", "", "'wikipedia_lead' or 'wikidata_description'", WP + WD),
    "summary": ("Summary", "", "First 2–4 sentences of the Wikipedia lead (plain-text extract, pronunciation/native-script parentheticals removed)", WP),
    "founded_year": ("Founded (year)", "year", "Best founding / first-attestation year; negative = BCE; centuries map to their first year (e.g. 6th century BCE = -600, 11th century = 1001)", WP + WD + CU),
    "founded_text": ("Founded (text)", "", "Human-readable, hedged statement of the date and its basis", WP + WD + CU),
    "founded_source": ("Founded source", "", "wikidata:P571 / wikidata:P1249 / wikipedia_infobox:<field> / wikipedia_text:<article section> / wikipedia_en:<article>#<section> (curated)", WP + WD + CU),
    "founded_evidence": ("Founding evidence", "", "The sentence or infobox field the date was taken from", WP),
    "confidence": ("Date confidence", "", "'archaeological' (excavated settlement), 'documented founding' (dated founding act or infobox Founded/Settled), 'first mention' (earliest dated reference, city existed by then), 'modern planned city', 'municipal status' (only an administrative/municipal date was available), 'estimated' (scholarly range, e.g. Lahore 1st–7th c. CE)", WP + CU),
    "age_years": ("Age", "years", "2026 − founded_year (no year 0: BCE years count one less)", WP + CU),
    "first_mention_year": ("First mention (year)", "year", "Earliest dated reference to the city (Wikidata P1249 or the article's history section), ≤ 1950", WP + WD),
    "first_mention_text": ("First mention (text)", "", "", WP + WD),
    "founding_candidates": ("Founding candidates", "json", "All candidate dates considered [{year,text,source,kind}] (audit trail)", WP + WD),
    "nicknames": ("Nicknames", "json list", "Wikidata P1449 (en) + infobox nickname(s) + 'known as the …' phrases in the article + curated", WP + WD + CU),
    "known_for": ("Known for", "json list", "3–8 short facts: sentences of the article containing known/famous for, home to, UNESCO, hub/centre etc. (curated for Lahore)", WP + CU),
    "history": ("History", "", "3–6 sentence paragraph from the article's History section(s): first sentence + one dated sentence per sub-section", WP + CU),
    "history_long": ("History (long)", "json list", "Era-by-era history [{era,text}] — Lahore only", CU),
    "culture_text": ("Culture", "", "Culture paragraph — Lahore only", CU),
    "fun_facts": ("Fun facts", "json list", "Lahore only", CU),
    "languages": ("Languages", "json list", "Languages spoken, ordered by census share where a Wikipedia language pie chart exists, else infobox official languages / Languages section", WP + CU),
    "languages_detail": ("Languages (detail)", "json", "[{name, share_pct, year, src}] — share_pct from the article's census pie chart (mostly Census of India 2011 / Pakistan 2017–2023)", WP),
    "famous_food": ("Famous food", "json list", "Dishes associated with the city: curated for ~60 major cities, else dish lexicon matched in Cuisine/Culture/Economy sections of the article", WP + CU),
    "landmarks": ("Landmarks", "json list", "Up to 8 [{name,qid,sitelinks,type,dist_km}]: Wikidata items within a population-scaled radius (4–15 km) of the city, classified as monument/religious/museum/park/fort etc., ranked by sitelinks; fallback = links from the article's tourism/landmark sections", WD + WP),
    "institutions": ("Institutions", "json list", "Up to 10 universities/colleges/schools/hospitals/libraries near the city (Wikidata), ranked by sitelinks; curated list for Lahore", WD + CU),
    "notable_people_extra": ("Notable people", "json list", "People born in the city (Wikidata P19), ranked by sitelinks (≥ 8), [{name,qid,desc,born,sitelinks}]; Lahore: curated people born in or closely associated with the city", WD + CU),
    "sister_cities": ("Sister cities", "json list", "Wikidata P190 twinned administrative bodies (English labels)", WD),
    "elevation_m": ("Elevation", "m", "Wikipedia infobox elevation_m, else Wikidata P2044", WP + WD),
    "elevation_source": ("Elevation source", "", "", WP + WD),
    "area_km2": ("Area", "km²", "Official city area: Wikipedia infobox area_total_km2, else Wikidata P2046 (units converted)", WP + WD),
    "area_source": ("Area source", "", "", WP + WD),
    "demonym": ("Demonym", "", "Infobox population_demonym, else Wikidata P1549 (en)", WP + WD),
    "curated_fields": ("Curated fields", "json list", "Which fields were overridden by curated.json (hand-checked against the article)", CU),
    "sources": ("Sources", "json list", "Source ids used for this row", WP + WD + CU),
}


def main():
    cols = {"city_info.parquet": {k: {"label": v[0], "unit": v[1], "desc": v[2], "year": 2026, "sources": v[3]}
                                  for k, v in COLS.items()}}
    df = pd.read_parquet(OUT / "city_info.parquet")
    missing = [c for c in df.columns if c not in COLS]
    assert not missing, missing
    (OUT / "columns.json").write_text(json.dumps(cols, indent=1, ensure_ascii=False))

    src = [
        {"id": "wikipedia_en", "name": "English Wikipedia — city articles (lead, infobox, History/Culture/Cuisine/Tourism sections)",
         "publisher": "Wikimedia Foundation / Wikipedia contributors", "url": "https://en.wikipedia.org/w/api.php",
         "license": "CC BY-SA 4.0 (text); attribute 'Wikipedia contributors' and link wiki_url", "year": 2026,
         "used_for": "summaries, founding dates/text, history, known_for, nicknames, languages, dishes, elevation/area/demonym (infobox)",
         "notes": "Fetched Nov 2026 via action=query (batched wikitext revisions + exintro plain-text extracts, 20 titles/request; the REST /page/summary endpoint was 429-throttled on the shared IP, so the lead comes from TextExtracts). Revision ids stored per row (wiki_revid). Derived text is a verbatim/condensed excerpt and inherits CC BY-SA 4.0."},
        {"id": "wikidata", "name": "Wikidata (entities via wbgetentities; WDQS SPARQL)",
         "publisher": "Wikimedia Foundation / Wikidata contributors", "url": "https://www.wikidata.org/",
         "license": "CC0 1.0", "year": 2026,
         "used_for": "P571 inception, P1249 earliest record, P1449 nickname, P190 sister cities, P2044 elevation, P2046 area, P1549 demonym, P19 people born in the city, nearby items (landmarks/institutions, wikibase:around), sitelink counts",
         "notes": "query.wikidata.org and www.wikidata.org were intermittently 429/504 (shared IP); requests cached under data/raw/cityinfo/."},
        {"id": "curated_cityinfo", "name": "Hand-checked overrides (pipeline/71_cityinfo/make_curated.py)",
         "publisher": "Subcontinent Civ pipeline", "url": "pipeline/71_cityinfo/make_curated.py", "license": "CC BY-SA 4.0 (restates Wikipedia content)",
         "year": 2026,
         "used_for": "founding dates of ~30 ancient/flagship cities (hedged text, each citing the Wikipedia article section it restates), famous food of ~60 major cities (common culinary associations), a few nicknames, and the extended Lahore entry (history_long, culture_text, known_for, institutions, people, fun facts)",
         "notes": "Every curated founding date restates the city's English Wikipedia article (section in founded_source). Lahore texts were written from the Wikipedia articles on Lahore, Lahore Fort, Badshahi Mosque, Shalimar Gardens, Wazir Khan Mosque, Minar-e-Pakistan, Lahore Resolution and linked biographies."},
    ]
    (H.ROOT / "pipeline" / "sources" / "cityinfo.json").write_text(json.dumps(src, indent=1, ensure_ascii=False))

    # coverage table
    def n(x):
        try:
            return len(json.loads(x)) if isinstance(x, str) else 0
        except ValueError:
            return 0
    rows = []
    for _, r in df.iterrows():
        rows.append(f"| {r['key']} | {r['name']} | {'Y' if isinstance(r['summary'], str) else '-'} | "
                    f"{'' if pd.isna(r['founded_year']) else int(r['founded_year'])} | {r['confidence'] or '-'} | "
                    f"{'Y' if isinstance(r['history'], str) else '-'} | {n(r['nicknames'])} | {n(r['known_for'])} | "
                    f"{n(r['landmarks'])} | {n(r['languages'])} | {n(r['famous_food'])} | {n(r['institutions'])} | "
                    f"{n(r['notable_people_extra'])} |")
    hdr = ("| key | name | summary | founded | confidence | history | nick | known_for | landmarks | langs | food | instit | people |\n"
           "|---|---|---|---|---|---|---|---|---|---|---|---|---|\n")
    (OUT / "coverage_table.md").write_text(hdr + "\n".join(rows) + "\n")
    stats = {}
    for c in ["summary", "founded_year", "history", "nicknames", "known_for", "landmarks", "languages", "famous_food",
              "institutions", "notable_people_extra", "sister_cities", "elevation_m", "area_km2", "demonym"]:
        s = df[c]
        if s.dropna().astype(str).str.startswith("[").all() and s.notna().any() and c not in ("summary", "history"):
            stats[c] = int(s.map(n).gt(0).sum())
        else:
            stats[c] = int(s.notna().sum())
    both = int((df["summary"].notna() & df["founded_year"].notna()).sum())
    stats["summary+founded"] = both
    (OUT / "coverage_stats.json").write_text(json.dumps({"n": len(df), "counts": stats,
                                                         "confidence": df["confidence"].fillna("none").value_counts().to_dict(),
                                                         "by_country_founded": df.groupby("country")["founded_year"].apply(lambda s: f"{s.notna().sum()}/{len(s)}").to_dict()},
                                                        indent=1))
    head = (Path(__file__).resolve().parent / "notes_head.md").read_text()
    conf = df["confidence"].fillna("none").value_counts().to_dict()
    lah = df[df["key"] == "PAK-002"].iloc[0]
    st = "\n".join(f"| {k} | {v} | {100 * v / len(df):.1f}% |" for k, v in stats.items())
    spot = []
    for k in ["PAK-002", "IND-031", "BGD-001", "NPL-001", "LKA-001", "BTN-001", "MDV-001", "PAK-001", "LKA-006", "IND-017"]:
        r = df[df["key"] == k].iloc[0]
        spot.append(f"* {r['name']} ({k}): founded {r['founded_year']} ({r['confidence']}) — {r['founded_text']}; age {r['age_years']}")
    txt = (head + "\n## Coverage (" + str(len(df)) + " cities)\n\n| field | cities | share |\n|---|---|---|\n" + st +
           "\n\nDate confidence: " + ", ".join(f"{k} {v}" for k, v in conf.items()) +
           "\n\nFounded by country: " + json.dumps(df.groupby("country")["founded_year"].apply(lambda s: f"{s.notna().sum()}/{len(s)}").to_dict()) +
           "\n\n## Spot checks\n" + "\n".join(spot) +
           "\n\n## Per-city coverage table\n\n(nick/known_for/landmarks/langs/food/instit/people = number of items)\n\n" +
           hdr + "\n".join(rows) + "\n")
    (OUT / "NOTES.md").write_text(txt)
    print(json.dumps(stats, indent=1))


if __name__ == "__main__":
    main()
