"""Step 1 (cities): download raw inputs (cached) — GHSL UCDB R2024A (Central & Southern Asia),
Wikipedia census list pages, Wikidata settlements per country."""
import sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import hexgrid as H
import wiki, wdq

UCDB_URL = ("https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/GHS_UCDB_GLOBE_R2024A/GHS_UCDB_REGION_R2024A/"
            "GHS_UCDB_REGION_CENTRAL_AND_SOUTHERN_ASIA_R2024A/V1-2/GHS_UCDB_REGION_CENTRAL_AND_SOUTHERN_ASIA_R2024A_V1_2.zip")
UCDB_DIR = H.RAW / "ghsl_ucdb_r2024a"
UCDB_GPKG = UCDB_DIR / "GHS_UCDB_REGION_CENTRAL_AND_SOUTHERN_ASIA_R2024A.gpkg"

WP_PAGES = [
    "List of cities in India by population",
    "List of million-plus urban agglomerations in India",
    "List of cities in Pakistan by population",
    "List of cities and towns in Bangladesh",
    "List of cities in Nepal",
    "List of cities in Sri Lanka",
    "List of cities in the Maldives",
]
COUNTRY_QID = {"IND": "Q668", "PAK": "Q843", "BGD": "Q902", "NPL": "Q837", "BTN": "Q917", "LKA": "Q854", "MDV": "Q826"}


def wd_query(cc, minpop):
    return f"""SELECT ?item ?itemLabel ?pop ?date ?coord ?article ?enAlt
 (GROUP_CONCAT(DISTINCT ?p31; separator="|") AS ?types) (GROUP_CONCAT(DISTINCT ?cap; separator="|") AS ?capital_of) WHERE {{
  ?item wdt:P17 wd:{cc}; p:P1082 ?st. ?st ps:P1082 ?pop. FILTER(?pop >= {minpop})
  OPTIONAL {{ ?st pq:P585 ?date }}
  ?item wdt:P625 ?coord; wdt:P31 ?p31.
  OPTIONAL {{ ?item wdt:P1376 ?cap }}
  OPTIONAL {{ ?article schema:about ?item; schema:isPartOf <https://en.wikipedia.org/> }}
  SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }}
}} GROUP BY ?item ?itemLabel ?pop ?date ?coord ?article ?enAlt"""


# capitals (national + admin1) straight from Wikidata: items that are capital of (P1376) something in scope
CAP_Q = """SELECT ?item ?itemLabel ?coord ?of ?ofLabel ?ofType ?article WHERE {
  VALUES ?country { wd:Q668 wd:Q843 wd:Q902 wd:Q837 wd:Q854 wd:Q917 wd:Q826 }
  ?item wdt:P1376 ?of; wdt:P625 ?coord.
  ?of wdt:P17 ?country. ?of wdt:P31 ?ofType.
  VALUES ?ofType { wd:Q6256 wd:Q3624078 wd:Q131541 wd:Q15240466 wd:Q467745 wd:Q270496 wd:Q1062710 wd:Q15072309 wd:Q17149264 wd:Q1207592 wd:Q854 wd:Q15041 wd:Q12443800 wd:Q4835091 wd:Q10313802 wd:Q2140220 wd:Q15284 }
  OPTIONAL { ?article schema:about ?item; schema:isPartOf <https://en.wikipedia.org/> }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}"""


TOWNS_Q = """SELECT ?item ?itemLabel ?country ?coord (MAX(?p) AS ?pop) WHERE {
  VALUES ?country { wd:Q668 wd:Q843 wd:Q902 wd:Q837 wd:Q854 wd:Q917 wd:Q826 }
  VALUES ?t { wd:Q515 wd:Q3957 wd:Q1549591 wd:Q6936225 wd:Q112684326 wd:Q16830604 wd:Q18918041 wd:Q58339518 wd:Q6958514 wd:Q105074756 wd:Q15284 wd:Q23759397 wd:Q200250 wd:Q174844 wd:Q2264924 wd:Q902814 }
  ?item wdt:P31 ?t; wdt:P17 ?country; wdt:P625 ?coord.
  OPTIONAL { ?item wdt:P1082 ?p }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
} GROUP BY ?item ?itemLabel ?country ?coord"""

SEATS_Q = """SELECT ?item ?itemLabel ?country ?coord WHERE {
  VALUES ?country { wd:Q668 wd:Q843 wd:Q902 wd:Q837 wd:Q854 wd:Q917 wd:Q826 }
  ?item wdt:P1376 ?d; wdt:P17 ?country; wdt:P625 ?coord.
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
} """


def main():
    H.fetch(UCDB_URL, UCDB_DIR / "ucdb_csa_v1_2.zip", min_bytes=10_000_000)
    if not UCDB_GPKG.exists():
        import zipfile
        with zipfile.ZipFile(UCDB_DIR / "ucdb_csa_v1_2.zip") as z:
            z.extract(UCDB_GPKG.name, UCDB_DIR)
    for p in WP_PAGES:
        wiki.wp_html(p); time.sleep(2)
    for iso, q in COUNTRY_QID.items():
        minpop = 90000 if iso in ("IND",) else (60000 if iso in ("PAK", "BGD") else 2000)
        wdq.sparql_df(wd_query(q, minpop), f"cities_{iso}_v2")
        time.sleep(3)
    wdq.sparql_df(CAP_Q, "capitals_v2")
    wdq.sparql_df(TOWNS_Q, "towns_all_v1")
    wdq.sparql_df(SEATS_Q, "seats_v1")


if __name__ == "__main__":
    main()
