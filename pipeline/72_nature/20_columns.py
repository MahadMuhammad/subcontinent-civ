"""Write data/interim/nature/columns.json (column dictionary for every nature output)."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import OUT, write_json  # noqa: E402
from species_list import SPECIES  # noqa: E402

W, WD, WP = "wikipedia_highest_mountains", "wikidata", "wikipedia_peak_articles"


def c(label, unit="", desc="", year=None, sources=()):
    return {"label": label, "unit": unit, "desc": desc, "year": year, "sources": list(sources)}


def main():
    cols = {}
    cols["points_peaks.parquet"] = {
        "id": c("Peak id", desc="'peak_' + Wikidata QID"),
        "name": c("Name", desc="Common English name (Wikipedia list / article title)", sources=[W]),
        "kind": c("Kind", desc="'peak' = summit >= 7,200 m with >= 500 m prominence from the Wikipedia list (rank NaN = listed sub-peak); 'notable_peak' = hand-picked lower summit (national/state high point, sacred or iconic peak)"),
        "lon": c("Longitude", "deg", sources=[W, WD]), "lat": c("Latitude", "deg", sources=[W, WD]),
        "hex_id": c("Hex id", desc="Grid hex containing the summit (H.lonlat_to_hex)"),
        "rank": c("World rank", desc="Rank in 'List of highest mountains on Earth' (prominence >= 500 m)", year=2026, sources=[W]),
        "elevation_m": c("Elevation", "m", "Summit elevation as given by Wikipedia (Everest 8,849 m = 2020 survey 8,848.86 m)", 2026, [W, WP]),
        "elevation_source": c("Elevation source", desc="wikipedia_highest_mountains | wikipedia_infobox | wikidata"),
        "elevation_wd_m": c("Elevation (Wikidata)", "m", "Median of non-deprecated Wikidata P2044 values, for comparison", 2026, [WD]),
        "prominence_m": c("Topographic prominence", "m", "Height above the key col", 2026, [W, WP, WD]),
        "range": c("Range / sub-range", desc="Mountain range as given by the list (e.g. 'Baltoro Karakoram'); Wikidata P4552 for notable peaks", sources=[W, WD]),
        "range_wd": c("Range (Wikidata P4552)", sources=[WD]),
        "region_group": c("Mountain system", desc="Himalaya / Karakoram / Hindu Kush / Pamir / Hengduan / Notable lower summit (derived from range and longitude)"),
        "parent": c("Parent mountain", desc="Line-parent peak in the Wikipedia list", sources=[W]),
        "first_ascent_year": c("First ascent year", desc="From the list column, else the article infobox, else Wikidata P793=first ascent date. NaN when unclimbed/unknown or not meaningful (walk-up hills)", sources=[W, WP, WD]),
        "first_ascensionists": c("First ascensionists", desc="Climbers (or team) of the first ascent, cleaned from the article infobox 'First ascent' row", sources=[WP, WD]),
        "first_ascent": c("First ascent (infobox text)", desc="Cleaned infobox text (date + climbers)", sources=[WP]),
        "unclimbed": c("Unclimbed", desc="True when the list/infobox says unclimbed (e.g. Gangkhar Puensum, highest unclimbed mountain); None = not assessed", sources=[W, WP]),
        "country": c("Country / region administered by", desc="Countries from the Wikipedia list column (administering countries); Wikidata P17 for notable peaks", sources=[W, WD]),
        "country_iso3": c("Country ISO3 codes", desc="JSON list"),
        "admin_hex": c("Hex administrator", desc="grid.parquet admin (ISO3) of the summit hex"),
        "in_scope_hex": c("Hex in scope", desc="Summit hex is an in-scope hex of the 7 countries"),
        "disputed_note": c("Disputed-area note", desc="From grid dispute_id of the summit hex (Natural Earth disputed areas), with hand overrides for the Saltoro Ridge (Siachen) and the Gilgit-Baltistan/Xinjiang Karakoram crest"),
        "alt_names": c("Other names", desc="JSON list (e.g. Sagarmatha, Chomolungma)", sources=[W]),
        "note": c("Why notable", desc="Hand-written reason a lower summit is included"),
        "wiki_title": c("Wikipedia article", sources=[WP]), "wikidata": c("Wikidata QID", sources=[WD]),
        "sitelinks": c("Wikipedia language editions", "count", "Wikidata sitelinks (fame proxy)", 2026, [WD]),
        "sources": c("Source ids", desc="JSON list of pipeline/sources/nature.json ids"),
    }
    G = ["gbif_occurrences"]
    hw = {
        "hex_id": c("Hex id"),
        "gbif_occ_total": c("Flagship-species records", "count", "GBIF occurrence records (1990-2026) of the 35 flagship species in the hex, summed over species. Reflects observer effort (eBird/iNaturalist hotspots, parks, cities), NOT abundance or true range.", 2026, G),
        "n_species": c("Flagship species recorded", "count", "Number of the 35 flagship species with >= 1 GBIF record in the hex (presence evidence, biased by observer effort)", 2026, G),
    }
    for s in SPECIES:
        note = ""
        if s["key"] in ("indian_peafowl", "great_hornbill"):
            note = " SAMPLED: species had >25k records; at most 300 (min 5) records per GADM level-2 unit were fetched, so counts are relative within the species only."
        if s.get("countries"):
            note += f" Records restricted to country {s['countries']}."
        if s.get("exclude"):
            note += f" Records from {s['exclude']} excluded (counted under the other population)."
        hw[f"sp_{s['key']}"] = c(f"{s['name']} records", "count",
                                 f"GBIF occurrences of {s['gbif_name']} (accepted taxonKey, incl. subspecies) in the hex, 1990-2026, coordinate uncertainty <= 40 km or unknown (obscured iNaturalist records of threatened species are randomised within a ~0.2 deg cell, so placement can be off by ~1 hex).{note}",
                                 2026, G)
    cols["hex_wildlife.parquet"] = hw
    S = ["wikidata", "wikipedia_wildlife_sites", "infra_protected_areas"]
    cols["points_wildlife.parquet"] = {
        "id": c("Site id", desc="'wl_' + Wikidata QID"), "name": c("Name", sources=["wikipedia_wildlife_sites"]),
        "kind": c("Kind", desc="tiger_reserve / national_park / river_sanctuary / marine_sanctuary / marine_area / mangrove / forest_reserve / valley"),
        "lon": c("Longitude", "deg", sources=S), "lat": c("Latitude", "deg", sources=S), "hex_id": c("Hex id"),
        "flagship_species": c("Flagship species", desc="JSON list of species.json keys"),
        "highlight": c("Highlight", desc="One-line hand-written summary of the Wikipedia article", sources=["wikipedia_wildlife_sites"]),
        "area_km2": c("Area", "km2", "WDPA polygon area when matched by name, else Wikidata P2046, else OSM polygon area (core zone; tiger reserves incl. buffer can be larger)", 2026, S),
        "area_source": c("Area source"), "established_year": c("Established", "year", "Wikidata P571/P1619 (inception/opening), else WDPA STATUS_YR", sources=S),
        "iucn_category": c("IUCN protected-area category", sources=[WD]), "heritage": c("Heritage designation", desc="Wikidata P1435 (e.g. World Heritage Site)", sources=[WD]),
        "country": c("Country", sources=[WD]), "wd_description": c("Wikidata description", sources=[WD]),
        "wikidata": c("Wikidata QID", sources=[WD]), "sitelinks": c("Wikipedia language editions", "count", sources=[WD]),
        "coord_source": c("Coordinate source"), "wikipedia": c("Wikipedia URL"), "sources": c("Source ids", desc="JSON list"),
    }
    cols["species.json"] = {
        "key": c("Species key"), "name": c("Common name"), "scientific": c("Scientific name (as commonly cited for the regional population)"),
        "group": c("Group", desc="mammal / bird / reptile / fish"),
        "iucn": c("IUCN Red List category", desc="CR/EN/VU/NT/LC from Wikidata P141 (taxon itself, else parent species - see iucn_note)", sources=[WD]),
        "description": c("Description", desc="1-2 sentence summary of the Wikipedia article", sources=["wikipedia_species"]),
        "gbif_key": c("GBIF taxonKey", sources=["gbif_species_api"]),
        "gbif_occ_total_bbox": c("GBIF records in bbox", "count", "All matching occurrences 1990-2026 in the grid bbox before sampling/filters", 2026, G),
        "gbif_occ_fetched": c("GBIF records fetched", "count", sources=G),
        "national_symbol_of": c("Official symbol of", desc="Entities in national_symbols.json whose symbol matches this species", sources=["wikipedia_symbols"]),
    }
    cols["rivers.json"] = {
        "length_km": c("Length", "km", "Wikipedia infobox (fallback Wikidata P2043)", 2026, ["wikipedia_rivers", WD]),
        "basin_area_km2": c("Drainage basin", "km2", "Wikipedia infobox 'Basin size' (fallback Wikidata P2053)", 2026, ["wikipedia_rivers", WD]),
        "discharge_m3s": c("Mean discharge", "m3/s", "Wikipedia infobox 'Discharge - average' (location varies, see discharge_text; fallback Wikidata P2225)", 2026, ["wikipedia_rivers", WD]),
        "source": c("Source (headwaters)", sources=["wikipedia_rivers"]), "mouth": c("Mouth", sources=["wikipedia_rivers"]),
        "countries": c("Countries", sources=["wikipedia_rivers"]), "note": c("Cultural / context note", desc="Hand-written summary of the article", sources=["wikipedia_rivers"]),
        "wikidata_length_km": c("Length (Wikidata)", "km", sources=[WD]), "value_source": c("Which source each number came from"),
    }
    cols["national_symbols.json"] = {
        "entities[].name": c("Country / state / province"), "entities[].level": c("country | state (India incl. UTs) | province (Pakistan)"),
        "symbols[].type": c("Symbol type", desc="animal, bird, flower, tree, fruit, fish, aquatic_animal, heritage_animal, reptile, butterfly, mammal, amphibian"),
        "symbols[].value": c("Symbol", desc="Name as given on the cited page (local-language names kept, English in common_name_en)", sources=["wikipedia_symbols"]),
        "symbols[].scientific": c("Scientific name", desc="Validated against Wikidata P225", sources=["wikipedia_symbols", WD]),
        "symbols[].official": c("Official", desc="False when the page calls it unofficial / 'regarded as'"),
        "symbols[].source_url": c("Source page"),
    }
    cols["gbif_country_richness.json"] = {
        "<group>_species": c("Species recorded", "count", "Distinct GBIF speciesKeys with >= 1 georeferenced PRESENT record 1990-2026 in the country", 2026, ["gbif_country_richness"]),
        "<group>_occurrences": c("Occurrence records", "count", sources=["gbif_country_richness"]),
    }
    write_json(OUT / "columns.json", cols)
    print("columns.json written:", {k: len(v) for k, v in cols.items()})


if __name__ == "__main__":
    main()
