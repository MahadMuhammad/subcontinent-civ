"""Step 3 (cities): columns.json, sources registry and the auto-generated spot-check part of NOTES.md."""
import json, sys
from pathlib import Path
import pandas as pd
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import hexgrid as H

OUT = H.INTERIM / "cities"
SRC = H.ROOT / "pipeline" / "sources" / "cities.json"

S_WP_IN = ["census_india_2011", "wikipedia_lists"]
COLS = {
    "points_cities.parquet": {
        "id": {"label": "City id", "desc": "<ISO3>-<national rank, 3 digits>"},
        "name": {"label": "Name", "desc": "Civ city name (metro primary; official current English spelling where the list uses it)"},
        "alt_names": {"label": "Other names", "desc": "Wikipedia article title when it differs from name (often the older spelling)"},
        "kind": {"label": "Kind", "desc": "always 'city'"},
        "country": {"label": "Country", "desc": "ISO3"},
        "admin1": {"label": "State / province / division", "desc": "from the source list; else Natural Earth admin-1 (nearest polygon)", "sources": ["naturalearth_admin1"]},
        "lon": {"label": "Longitude", "unit": "deg", "desc": "see coord_src"},
        "lat": {"label": "Latitude", "unit": "deg", "desc": "see coord_src"},
        "hex_id": {"label": "Hex", "desc": "grid hex containing the city point (hexgrid.lonlat_to_hex)"},
        "pop_official": {"label": "Population (official)", "unit": "persons",
                         "desc": "Official census figure. India: 2011 Urban Agglomeration where the UA is in the million-plus table, else 2011 city (statutory town) population; metros that absorb other million-plus UAs (Delhi + Ghaziabad + Faridabad; Mumbai + Vasai-Virar) sum the UA figures. Pakistan 2023 city; Bangladesh 2022 city corporation (or paurashava from Wikidata, mixed years); Nepal 2021 municipality; Sri Lanka 2012 municipal council; Bhutan 2017 PHCB thromde/town; Maldives 2022 census (sum of islands/districts of the city). For metros outside India pop_official = sum of member municipalities. Missing figures (GHSL-only centres, small capitals) are filled from census figures on Wikidata (P1082 with census method / census-year date) or the English Wikipedia infobox (population_total with a census-year population_as_of) - see pop_official_src. Still NaN for 31 cities (incl. capitals Gilgit, Kurunegala, Badulla, Deukhuri) with no census-dated figure.",
                         "sources": ["census_india_2011", "pbs_census_2023", "bbs_census_2022", "cbs_nepal_2021", "dcs_srilanka_2012", "nsb_bhutan_2017", "mbs_maldives_2022", "wikipedia_lists", "wikidata_settlements"]},
        "pop_official_year": {"label": "Census year", "desc": "year of pop_official"},
        "pop_official_src": {"label": "Official population source", "desc": "list source id (wp_india_cities, wp_pakistan_cities, ...) or, for filled figures, wikidata:<QID> / wikipedia:<article>", "sources": ["wikipedia_lists", "wikidata_settlements"]},
        "pop_official_2025_est": {"label": "Official population projected to 2025", "unit": "persons", "year": 2025,
                                  "desc": "pop_official x pop_official_growth_factor: the census figure grown to 2025 with the country's World Bank urban population growth rate (SP.URB.GROW, annual %) compounded year by year from the census year (2025 = WB 2025 value). Same city definition as pop_official (city / UA / metro sum), so it is a 'city' size, not GHSL's 'urban region'. Caveat: national urban growth includes rural-to-urban reclassification and new towns, so it can over- or under-state an individual city (Sri Lanka and Nepal urban growth is ~0-1 %/yr because of narrow official urban definitions).",
                                  "sources": ["wb_urban_growth"]},
        "pop_official_growth_factor": {"label": "Growth factor census year -> 2025", "unit": "ratio", "desc": "prod over years y = census_year+1..2025 of (1 + SP.URB.GROW_y/100), city's country", "sources": ["wb_urban_growth"]},
        "pop_official_type": {"label": "Population type", "desc": "city / UA / metro (sum of member cities) / metro (sum of UAs) / municipality / city corporation / paurashava/city / metropolitan city / sub-metropolitan city / town (thromde) / city (sum of island/district pops)"},
        "pop_city_proper": {"label": "City-proper population", "unit": "persons", "desc": "census figure for the primary municipality itself (before UA / metro aggregation)"},
        "pop_ua_2011": {"label": "UA population 2011 (India)", "unit": "persons", "year": 2011, "desc": "Census of India 2011 urban agglomeration, million-plus UAs only", "sources": ["census_india_2011"]},
        "pop_ghsl_2025": {"label": "Urban-centre population 2025 (GHSL)", "unit": "persons", "year": 2025,
                          "desc": "GHS-UCDB R2024A urban-centre population (2025 epoch) — harmonised 'metro' pop (degree-of-urbanisation definition: contiguous 1 km cells >=1500 people/km2, centre >=50,000). Given only to the largest Civ city inside a centre (ghsl_role='primary'); NaN for cities sharing a centre or not inside one. Caution: in dense rural plains (Kerala, Bihar, Bangladesh) centres can be much larger than the city (e.g. Kozhikode 7.6M).",
                          "sources": ["ghsl_ucdb_r2024a"]},
        "ghsl_id": {"label": "GHSL urban centre id", "desc": "ID_UC_G0 of the urban centre the city point falls in (or name-matched / nearest within 5 km, see ghsl_match)", "sources": ["ghsl_ucdb_r2024a"]},
        "ghsl_name": {"label": "GHSL centre name", "desc": "GC_UCN_MAI_2025"},
        "ghsl_role": {"label": "GHSL role", "desc": "primary = largest Civ city in that centre (gets pop_ghsl_2025); shares_centre = another Civ city inside the same centre"},
        "ghsl_foreign_dropped": {"label": "Foreign GHSL centre dropped", "desc": "GHSL urban centre the city point fell in but which GHSL assigns to another country; the match was dropped (pop_ghsl_2025 NaN). Only Phuntsholing (Jaigaon, IND)."},
        "ghsl_ids_all": {"label": "All GHSL centres", "desc": "';'-separated ids of all urban centres of the metro incl. absorbed satellites (footprints in urban_centres.geojson)"},
        "capital": {"label": "Capital", "desc": "'national' / 'admin1' (state, UT, province, division capital) / None. Colombo carries 'national' (executive capital) alongside Sri Jayawardenepura Kotte which is folded into it."},
        "wikidata": {"label": "Wikidata QID", "sources": ["wikidata_settlements"]},
        "rank_national": {"label": "National rank", "desc": "rank by pop_official within the country; cities without an official figure follow, ordered by pop_ghsl_2025"},
        "includes": {"label": "Includes", "desc": "satellite cities/towns folded into this metro ('; '-separated)"},
        "includes_json": {"label": "Includes (JSON)", "desc": "list of {name, pop_official, wikidata} for the folded satellites"},
        "source": {"label": "Record source", "desc": "which input produced the primary record"},
        "article": {"label": "Wikipedia article", "desc": "English Wikipedia title (used for coordinates/QID)"},
        "coord_src": {"label": "Coordinate source", "desc": "wikipedia_article (primary coordinates) / wikidata (P625) / ghsl_centroid / wikipedia_list"},
        "ghsl_match": {"label": "GHSL match method", "desc": "point_in_polygon / name_within_60km / nearest_within_5km / name_within_15km (GHSL-only additions)"},
    },
    "urban_centres.geojson": {
        "ghsl_id": {"label": "GHSL urban centre id", "sources": ["ghsl_ucdb_r2024a"]},
        "ghsl_name": {"label": "Centre name (GHSL)"},
        "ghsl_names": {"label": "All names listed by GHSL"},
        "ghsl_country": {"label": "Country (GHSL)"},
        "pop_ghsl_2025": {"label": "Population 2025", "unit": "persons", "year": 2025, "sources": ["ghsl_ucdb_r2024a"]},
        "ghsl_area_km2": {"label": "Area", "unit": "km2", "year": 2025},
        "city_id": {"label": "Civ city", "desc": "points_cities.id owning this footprint (primary city or the metro that absorbed it)"},
        "cities_in_centre": {"label": "Civ cities touching this centre"},
    },
}

SOURCES = [
    {"id": "ghsl_ucdb_r2024a", "name": "GHS Urban Centre Database R2024A (GHS-UCDB 2025), V1.2 — Central & Southern Asia regional file",
     "publisher": "European Commission, Joint Research Centre (JRC)",
     "url": "https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/GHS_UCDB_GLOBE_R2024A/GHS_UCDB_REGION_R2024A/GHS_UCDB_REGION_CENTRAL_AND_SOUTHERN_ASIA_R2024A/V1-2/",
     "license": "CC BY 4.0 (EC reuse notice)", "year": 2025,
     "used_for": "urban-centre polygons (metro footprints), harmonised 2025 urban-centre population, metro dedup",
     "notes": "doi:10.2905/1a338be6-7eaf-480c-9664-3a8ade88cbcd. Mari Rivero et al. (2024)."},
    {"id": "census_india_2011", "name": "Census of India 2011 — cities and urban agglomerations (Class I, million-plus UAs)",
     "publisher": "Office of the Registrar General & Census Commissioner, India", "url": "https://censusindia.gov.in",
     "license": "Government of India open data", "year": 2011, "used_for": "India city / UA populations",
     "notes": "censusindia.gov.in unreachable from the pipeline (connection reset); figures taken from English Wikipedia tables citing the census: 'List of cities in India by population' and 'List of million-plus urban agglomerations in India'."},
    {"id": "pbs_census_2023", "name": "7th Population and Housing Census 2023 — city populations", "publisher": "Pakistan Bureau of Statistics",
     "url": "https://www.pbs.gov.pk", "license": "Government of Pakistan", "year": 2023, "used_for": "Pakistan city populations",
     "notes": "via English Wikipedia 'List of cities in Pakistan by population' (cites PBS 2023 tables)."},
    {"id": "bbs_census_2022", "name": "Population and Housing Census 2022", "publisher": "Bangladesh Bureau of Statistics",
     "url": "https://bbs.gov.bd", "license": "Government of Bangladesh", "year": 2022, "used_for": "Bangladesh city-corporation populations",
     "notes": "via English Wikipedia 'List of cities and towns in Bangladesh' (city corporations table). Other paurashavas from Wikidata (mixed years 2011–2022)."},
    {"id": "cbs_nepal_2021", "name": "National Population and Housing Census 2021", "publisher": "National Statistics Office (CBS), Nepal",
     "url": "https://censusnepal.cbs.gov.np", "license": "Government of Nepal", "year": 2021, "used_for": "Nepal municipality populations",
     "notes": "via English Wikipedia 'List of cities in Nepal' (metropolitan, sub-metropolitan, municipalities >=100k)."},
    {"id": "dcs_srilanka_2012", "name": "Census of Population and Housing 2012", "publisher": "Department of Census and Statistics, Sri Lanka",
     "url": "https://www.statistics.gov.lk", "license": "Government of Sri Lanka", "year": 2012, "used_for": "Sri Lanka municipal populations",
     "notes": "via English Wikipedia 'List of cities in Sri Lanka' (municipality 2012 census column)."},
    {"id": "nsb_bhutan_2017", "name": "Population and Housing Census of Bhutan 2017", "publisher": "National Statistics Bureau of Bhutan",
     "url": "https://www.nsb.gov.bt", "license": "Government of Bhutan", "year": 2017, "used_for": "Bhutan town populations",
     "notes": "via English Wikipedia infoboxes (population_total) of Thimphu, Phuntsholing, Paro, Gelephu, Samdrup Jongkhar."},
    {"id": "mbs_maldives_2022", "name": "Census 2022", "publisher": "Maldives Bureau of Statistics", "url": "https://statisticsmaldives.gov.mv",
     "license": "Government of Maldives", "year": 2022, "used_for": "Malé / Addu City / Fuvahmulah populations",
     "notes": "via English Wikipedia 'List of cities in the Maldives' (island/district rows summed per city)."},
    {"id": "wikipedia_lists", "name": "English Wikipedia list pages and article coordinates", "publisher": "Wikimedia Foundation / Wikipedia contributors",
     "url": "https://en.wikipedia.org/w/api.php", "license": "CC BY-SA 4.0", "year": 2026,
     "used_for": "census tables (mirror of the official figures above), article primary coordinates, Wikidata QIDs",
     "notes": "Fetched with the MediaWiki parse/query API; cached in data/raw/wikipedia_cities/."},
    {"id": "wikidata_settlements", "name": "Wikidata — settlements with population, towns, capitals (SPARQL)", "publisher": "Wikimedia Foundation / Wikidata contributors",
     "url": "https://query.wikidata.org/", "license": "CC0", "year": 2026,
     "used_for": "QIDs, coordinates, extra India (2011 census pop >=100k) and Bangladesh (paurashava) cities, names of GHSL-only centres",
     "notes": "queries in data/raw/wikidata/*.rq"},
    {"id": "wb_urban_growth", "name": "World Development Indicators: Urban population growth (annual %), SP.URB.GROW", "publisher": "World Bank (from UN World Urbanization Prospects)",
     "url": "https://api.worldbank.org/v2/country/IND;PAK;BGD;NPL;BTN;LKA;MDV/indicator/SP.URB.GROW", "license": "CC BY 4.0", "year": 2025,
     "used_for": "pop_official_2025_est (projection of census city populations to 2025)", "notes": "Cached as data/raw/worldbank/SP.URB.GROW_1995_2025_scope7.json (values 1995-2025)."},
    {"id": "naturalearth_admin1", "name": "Natural Earth 10m admin-1 states/provinces", "publisher": "Natural Earth",
     "url": "https://www.naturalearthdata.com", "license": "Public domain", "year": 2023, "used_for": "admin1 fill where the list gives none", "notes": ""},
]


def main():
    c = pd.read_parquet(OUT / "points_cities.parquet")
    (OUT / "columns.json").write_text(json.dumps(COLS, indent=1, ensure_ascii=False))
    SRC.parent.mkdir(parents=True, exist_ok=True)
    SRC.write_text(json.dumps(SOURCES, indent=1, ensure_ascii=False))
    lines = ["\n## Auto-generated summary (63_cities_docs.py)\n",
             f"Total Civ cities: **{len(c)}**  —  " + ", ".join(f"{k} {v}" for k, v in c.country.value_counts().items()),
             f"\nCities with official pop >= 100k: {(c.pop_official >= 100000).sum()}; capitals: "
             f"{(c.capital == 'national').sum()} national, {(c.capital == 'admin1').sum()} admin1.\n",
             "### Top 15 per country (spot check)\n"]
    for iso, g in c.groupby("country"):
        lines.append(f"**{iso}**\n\n| # | name | pop_official | type | year | GHSL 2025 | includes |\n|---|---|---|---|---|---|---|")
        for r in g.head(15).itertuples():
            inc = (r.includes or "")
            inc = inc if len(inc) < 80 else inc[:77] + "..."
            lines.append(f"| {r.rank_national} | {r.name} | {r.pop_official if pd.notna(r.pop_official) else ''} | "
                         f"{r.pop_official_type or ''} | {r.pop_official_year if pd.notna(r.pop_official_year) else ''} | "
                         f"{r.pop_ghsl_2025 if pd.notna(r.pop_ghsl_2025) else ''} | {inc} |")
        lines.append("")
    notes = (OUT / "NOTES.md")
    head = notes.read_text().split("\n## Auto-generated summary")[0] if notes.exists() else "# Cities\n"
    notes.write_text(head.rstrip() + "\n" + "\n".join(lines) + "\n")


if __name__ == "__main__":
    main()
