"""Write data/interim/infra/columns.json (column dictionary for hex_infra and points/lines files)."""
import json
import pandas as pd
import common as C
OUT = C.OUT
OSM = ["osm", "overture_2026_11"]
PL = ["overture_2026_11"]

HEX = {
    "hex_id": ("Hex id", "", "Axial q_r id of the 20 km grid", None, []),
    "admin": ("Administering country", "ISO3", "From grid.parquet", None, []),
    "n_airports": ("Airports", "count", "OurAirports large+medium+small airports (excl. heliports, closed)", 2026, ["ourairports"]),
    "n_airports_large": ("Large airports", "count", "OurAirports type large_airport", 2026, ["ourairports"]),
    "n_airports_medium": ("Medium airports", "count", "OurAirports type medium_airport", 2026, ["ourairports"]),
    "n_airports_scheduled": ("Airports with scheduled service", "count", "OurAirports scheduled_service=yes", 2026, ["ourairports"]),
    "n_airbases_military": ("Military airfields", "count", "Airports flagged military (name pattern e.g. 'Air Force Station', 'PAF Base', or within 3 km of an OSM military aerodrome)", 2026, ["ourairports", "osm"]),
    "airport_pax_annual": ("Airport passengers", "passengers/yr", "Sum of latest annual passengers of airports in hex (India FY2025-26, Pakistan FY2024/25, others Wikidata latest year)", 2025, ["wikipedia_airports", "wikidata"]),
    "n_seaports": ("Seaports", "count", "World Port Index ports + named OSM port areas missing from WPI (snapped to nearest land hex <=25 km)", 2017, ["nga_wpi", "hotosm_exports"]),
    "port_cargo_mt": ("Port cargo traffic", "million tonnes/yr", "Annual cargo traffic actually handled (not capacity) of the ports in hex, latest year in each port's Wikipedia article (port-authority / Ministry of Ports reports); fiscal year varies by port, FY2019-20 to FY2025-26 - see points_ports.cargo_period", 2024, ["wikipedia_ports"]),
    "port_harbor_size_max": ("Largest harbour size", "1=very small..4=large", "WPI harbour size code of the largest port in hex", 2017, ["nga_wpi"]),
    "n_power_plants": ("Power plants", "count", "WRI GPPD plants + OSM plants (>=5 MW tagged capacity) not in GPPD", 2021, ["wri_gppd", "osm"]),
    "power_capacity_mw": ("Power capacity", "MW", "Installed capacity of all plants in hex", 2021, ["wri_gppd", "osm"]),
    "power_generation_gwh": ("Power generation", "GWh/yr", "Latest reported annual generation (GPPD, mostly 2017-2019, Indian plants only); 0 where not reported", 2019, ["wri_gppd"]),
    "n_mines_usgs": ("Mines (USGS)", "count", "USGS minfac mines/oil-gas facilities + MRDS producers/past producers", 2010, ["usgs_minfac", "usgs_mrds"]),
    "n_mineral_plants_usgs": ("Mineral plants (USGS)", "count", "USGS processing plants (cement, steel, alumina, refineries...)", 2010, ["usgs_minfac", "usgs_mrds"]),
    "n_quarries_osm": ("Quarries/mines (OSM)", "count", "OSM landuse=quarry polygons (named, >=0.25 km2 or with a resource tag)", 2026, OSM),
    "mine_commodity_main": ("Main mined commodity", "category", "Dominant commodity group in hex (USGS facilities weighted x10, OSM quarries by area)", 2026, ["usgs_minfac", "usgs_mrds", "osm"]),
    "military_area_km2": ("Military land", "km2", "Area of OSM landuse=military / military=* polygons (union)", 2026, OSM),
    "n_military_sites": ("Military sites", "count", "OSM military land-use polygons (named or >=0.1 km2), OSM military aerodromes, Overture places military_site", 2026, OSM),
    "industrial_area_km2": ("Industrial land", "km2", "OSM landuse=industrial + man_made=works polygons (union)", 2026, OSM),
    "commercial_area_km2": ("Commercial land", "km2", "OSM landuse=commercial/retail polygons (union)", 2026, OSM),
    "mine_area_km2": ("Quarry/mine land", "km2", "OSM landuse=quarry polygons (union)", 2026, OSM),
    "mine_area_coal_km2": ("Coal mine land", "km2", "OSM quarries tagged resource=coal/lignite or named colliery/OCP", 2026, OSM),
    "saltpan_area_km2": ("Salt pans", "km2", "OSM landuse=salt_pond", 2026, OSM),
    "aquaculture_area_km2": ("Aquaculture ponds", "km2", "OSM landuse=aquaculture", 2026, OSM),
    "rail_km": ("Railway length", "km", "OSM railway=rail/narrow_gauge (active, excl. metro/tram) length; track-km: parallel tracks mapped separately are each counted", 2026, OSM),
    "rail_km_construction": ("Railway under construction", "km", "OSM rail segments flagged under construction", 2026, OSM),
    "metro_km": ("Metro/tram length", "km", "OSM subway/light_rail/monorail/tram/funicular", 2026, OSM),
    "road_km_motorway": ("Motorways/expressways", "km", "OSM highway=motorway (excl. links)", 2026, OSM),
    "road_km_trunk": ("Trunk roads", "km", "OSM highway=trunk (national highways), excl. links", 2026, OSM),
    "road_km_primary": ("Primary roads", "km", "OSM highway=primary (state highways), excl. links", 2026, OSM),
    "road_km_major": ("Major roads", "km", "motorway+trunk+primary", 2026, OSM),
    "road_km_all": ("All roads/paths", "km", "All OSM highway segments incl. residential, tracks, paths (assigned by segment midpoint)", 2026, OSM),
    "powerline_km": ("Power lines", "km", "OSM power=line/cable length", 2026, OSM),
    "powerline_km_220kv": ("HV power lines (>=220 kV)", "km", "OSM power lines with voltage >= 220 kV", 2026, OSM),
    "powerline_km_other": ("Other power lines", "km", "OSM power lines < 220 kV or voltage unknown", 2026, OSM),
    "n_rail_stations": ("Railway stations", "count", "OSM railway=station", 2026, OSM),
    "n_rail_halts": ("Railway halts", "count", "OSM railway=halt", 2026, OSM),
    "n_dams": ("Dams", "count", "OSM waterway=dam features", 2026, OSM),
    "n_weirs": ("Weirs/barrages", "count", "OSM waterway=weir", 2026, OSM),
    "n_piers": ("Piers & quays", "count", "OSM man_made=pier/quay", 2026, OSM),
    "n_ferry_terminals": ("Ferry terminals", "count", "OSM amenity=ferry_terminal", 2026, OSM),
    "n_substations": ("Substations", "count", "OSM power=substation", 2026, OSM),
    "n_border_posts": ("Border posts", "count", "OSM barrier=border_control", 2026, OSM),
    "n_univ": ("Universities", "count", "Overture places college_university etc. whose name matches university/IIT/IIM/NIT/AIIMS...; conf>=0.5, de-duplicated", 2026, PL),
    "n_college": ("Colleges", "count", "Other Overture college_university places (conf>=0.5)", 2026, PL),
    "n_univ_osm": ("Universities (OSM)", "count", "OSM amenity=university (second source)", 2026, ["osm", "hotosm_exports"]),
    "n_college_osm": ("Colleges (OSM)", "count", "OSM amenity=college (second source)", 2026, ["osm", "hotosm_exports"]),
    "n_school": ("Schools", "count", "Overture places school categories (conf>=0.5)", 2026, PL),
    "n_hospital": ("Hospitals", "count", "Overture places hospital categories (conf>=0.5)", 2026, PL),
    "n_stadium": ("Stadiums", "count", "Overture places stadium/arena/cricket ground (conf>=0.5)", 2026, PL),
    "n_museum": ("Museums", "count", "Overture places *museum categories (conf>=0.5)", 2026, PL),
    "n_bank": ("Banks", "count", "Overture places bank / credit union (conf>=0.5)", 2026, PL),
    "n_atm": ("ATMs", "count", "Overture places atm (conf>=0.5)", 2026, PL),
    "n_cinema": ("Cinemas", "count", "Overture places movie_theater (conf>=0.5)", 2026, PL),
    "n_hotel": ("Hotels", "count", "Overture places hotel/resort/motel/hostel/guest house (conf>=0.5)", 2026, PL),
    "n_it_company": ("IT / software companies", "count", "Overture places software_development / information_technology_company / it_consultant", 2026, PL),
    "n_police": ("Police stations", "count", "Overture places police_station", 2026, PL),
    "n_fuel_station": ("Fuel stations", "count", "Overture places gas_station/fueling_station", 2026, PL),
    "n_bus_station": ("Bus stations", "count", "Overture places bus_station", 2026, PL),
    "n_worship": ("Places of worship", "count", "Overture places of worship (all religions, conf>=0.5)", 2026, PL),
    "n_worship_osm": ("Places of worship (OSM)", "count", "OSM amenity=place_of_worship (second source)", 2026, ["osm", "hotosm_exports"]),
    "n_protected_areas": ("Protected areas", "count", "Protected-area points (representative point) in hex", 2026, ["wdpa_2026_11", "osm"]),
    "protected_km2": ("Protected area", "km2", "Union of WDPA PAs (non-forest designations; India: Ramsar/WHS only) and OSM protected areas (excl. eco-sensitive zones, corridors, proposed), rasterised at 500 m", 2026, ["wdpa_2026_11", "osm"]),
    "protected_frac": ("Protected share", "0-1", "protected_km2 / hex area", 2026, ["wdpa_2026_11", "osm"]),
    "reserve_forest_km2": ("Reserve/protected forest", "km2", "WDPA Reserve/Protected Forest designations (mainly India, Sri Lanka), rasterised at 500 m", 2026, ["wdpa_2026_11"]),
    "reserve_forest_frac": ("Reserve forest share", "0-1", "reserve_forest_km2 / hex area", 2026, ["wdpa_2026_11"]),
    "n_pts_universities": ("University points", "count", "Rows of points_universities in hex", 2026, ["osm", "overture_2026_11"]),
    "n_pts_stadiums": ("Stadium points", "count", "Rows of points_stadiums in hex", 2026, ["osm", "overture_2026_11"]),
    "n_pts_museums": ("Museum points", "count", "Rows of points_museums in hex", 2026, ["osm", "overture_2026_11"]),
    "n_pts_worship": ("Notable places of worship", "count", "Wikidata places of worship (points_worship) in hex", 2026, ["wikidata"]),
    "worship_notable_sitelinks": ("Worship fame", "Wikipedia sitelinks", "Sum of Wikidata sitelink counts of notable places of worship in hex (fame proxy)", 2026, ["wikidata"]),
    "n_pts_dams": ("Dam points", "count", "Rows of points_dams in hex", 2026, OSM),
}
for f in ["coal", "gas", "oil", "hydro", "nuclear", "solar", "wind", "biomass", "other"]:
    HEX[f"power_mw_{f}"] = (f"{f.title()} power capacity", "MW", f"Capacity of {f} plants (primary fuel)", 2021, ["wri_gppd", "osm"])
for cg in ["coal", "iron", "bauxite_aluminium", "limestone_cement", "oil_gas"]:
    HEX[f"n_mines_{cg}"] = (f"{cg.replace('_', ' ').title()} sites", "count", f"Mines/plants/quarries with commodity group {cg} (USGS + OSM)", 2026, ["usgs_minfac", "usgs_mrds", "osm"])
for r in ["hindu", "muslim", "christian", "sikh", "buddhist", "jain", "jewish", "zoroastrian", "bahai", "unknown"]:
    HEX[f"n_worship_{r}"] = (f"{r.title()} places of worship", "count", f"Overture places of worship classified {r} (Overture category, else name keywords e.g. mandir/masjid/church/gurudwara/vihara/jain/derasar)", 2026, PL)

for r in ["hindu", "muslim", "christian", "sikh", "buddhist", "jain", "unknown"]:
    HEX[f"n_worship_osm_{r}"] = (f"{r.title()} places of worship (OSM)", "count", f"OSM amenity=place_of_worship classified {r} by name keywords (HOT exports carry no religion tag; unnamed -> unknown)", 2026, ["osm", "hotosm_exports"])

POINTS = {
    "points_airports.parquet": {"kind": "large_airport/medium_airport/small_airport/seaplane_base", "iata": "IATA code", "icao": "ICAO code",
                                "scheduled_service": "bool", "military": "bool, military airfield flag", "military_evidence": "why flagged",
                                "pax_annual": "annual passengers", "pax_period": "fiscal year / year of pax_annual", "pax_source": "source id of pax", "_sources": ["ourairports", "wikipedia_airports", "wikidata", "osm"]},
    "points_ports.parquet": {"harbor_size": "WPI harbour size", "harbor_type": "WPI harbour type", "cargo_mt": "annual cargo traffic handled (not capacity), million tonnes/yr", "cargo_period": "fiscal year / year of cargo_mt (always set when cargo_mt is set; 'year not stated' for Karachi)",
                             "cargo_note": "raw infobox text and any correction applied", "teu_period": "year of teu_m", "cargo_source": "wikipedia:<article>",
                             "teu_m": "containers, million TEU/yr", "source": "nga_wpi or osm_hot_export", "_sources": ["nga_wpi", "wikipedia_ports", "hotosm_exports"]},
    "points_power.parquet": {"fuel": "primary fuel", "capacity_mw": "MW", "commissioning_year": "year", "generation_gwh": "latest reported generation GWh",
                             "generation_year": "year of generation_gwh", "est_generation_gwh_2017": "WRI estimated generation 2017", "source": "wri_gppd or osm_overture", "_sources": ["wri_gppd", "osm"]},
    "points_mines.parquet": {"kind": "mine/plant/oil_gas/quarry_or_mine/salt_pan", "commodity": "raw commodity text", "commodity_group": "normalised group",
                             "status": "status / development stage", "capacity": "capacity text (USGS)", "area_km2": "OSM polygon area", "_sources": ["usgs_minfac", "usgs_mrds", "osm"]},
    "points_military.parquet": {"kind": "military_<osm class>/military_airfield/military_site", "area_km2": "polygon area", "_sources": ["osm", "overture_2026_11"]},
    "points_protected_areas.parquet": {"designation": "e.g. National Park, Wildlife Sanctuary, Tiger Reserve, Ramsar Site", "iucn_cat": "IUCN category",
                                       "area_km2": "km2", "year": "status year", "source": "wdpa/wdpa_point/osm_overture_landuse", "_sources": ["wdpa_2026_11", "osm"]},
    "points_universities.parquet": {"source": "osm_overture_landuse/osm_hot_export/overture_places", "area_km2": "campus polygon area", "_sources": ["osm", "hotosm_exports", "overture_2026_11"]},
    "points_stadiums.parquet": {"source": "osm_overture_landuse/overture_places", "_sources": ["osm", "overture_2026_11"]},
    "points_museums.parquet": {"source": "osm_hot_export/overture_places", "_sources": ["hotosm_exports", "overture_2026_11"]},
    "points_worship.parquet": {"religion": "hindu/muslim/christian/sikh/buddhist/jain/jewish/zoroastrian/bahai/unknown", "sitelinks": "number of Wikipedia language editions (fame proxy)", "_sources": ["wikidata"]},
    "points_rail_stations.parquet": {"kind": "railway_station/railway_halt", "_sources": ["osm"]},
    "points_dams.parquet": {"height_m": "OSM height tag", "length_km": "dam line length", "_sources": ["osm"]},
    "lines_rail.geojson": {"name": "line name", "gauge_class": "Overture rail class (standard_gauge = OSM railway=rail incl. broad gauge)", "status": "active/construction", "length_km": "km", "_sources": ["osm"]},
    "lines_roads.geojson": {"road_class": "motorway/trunk/primary", "ref": "route ref e.g. NH44", "name": "= ref", "length_km": "km", "_sources": ["osm"]},
    "lines_powerlines.geojson": {"voltage_kv": "kV (>=220 only)", "name": "e.g. '400 kV'", "length_km": "km", "_sources": ["osm"]},
}


def main():
    hx = pd.read_parquet(OUT / "hex_infra.parquet")
    d = {"hex_infra.parquet": {}}
    for c in hx.columns:
        if c not in HEX:
            print("WARN undocumented", c); continue
        lab, unit, desc, yr, src = HEX[c]
        d["hex_infra.parquet"][c] = {"label": lab, "unit": unit, "desc": desc, "year": yr, "sources": src}
    for f, cols in POINTS.items():
        src = cols.pop("_sources")
        e = {"id": {"label": "id", "desc": "stable id (source prefix + source id)"}, "name": {"label": "name"}, "lon": {"unit": "deg"}, "lat": {"unit": "deg"},
             "hex_id": {"desc": "containing hex (coastal/offshore points snapped to nearest in-scope hex)"}}
        for k, v in cols.items():
            e[k] = {"desc": v}
        for k in e:
            e[k]["sources"] = src
        d[f] = e
    json.dump(d, open(OUT / "columns.json", "w"), indent=1)
    print("columns.json", len(d["hex_infra.parquet"]))


if __name__ == "__main__":
    main()
