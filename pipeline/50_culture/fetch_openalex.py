"""Download OpenAlex institutions for IN, PK, BD, NP, LK, BT, MV (cursor paging) -> data/raw/openalex/."""
from cult import *

FIELDS = "id,display_name,ror,type,works_count,cited_by_count,geo,ids,summary_stats,country_code,homepage_url,display_name_acronyms,lineage"
CCS = ["IN", "PK", "BD", "NP", "LK", "BT", "MV"]


def fetch_country(cc):
    dest = RAW_OA / f"institutions_{cc}.json"
    if dest.exists():
        return json.loads(dest.read_text())
    # Keyless access allows page= paging up to 10,000 results (cursor paging needs an API key);
    # every country here has < 10,000 institutions.
    out, page = [], 1
    while True:
        r = S.get("https://api.openalex.org/institutions", params={
            "filter": f"country_code:{cc}", "per-page": 200, "page": page, "select": FIELDS}, timeout=60)
        r.raise_for_status()
        js = r.json()
        out += js["results"]
        if not js["results"] or len(out) >= js["meta"]["count"]:
            break
        page += 1
        time.sleep(0.3)
    dest.write_text(json.dumps(out))
    print(cc, len(out))
    return out


if __name__ == "__main__":
    for cc in CCS:
        fetch_country(cc)
