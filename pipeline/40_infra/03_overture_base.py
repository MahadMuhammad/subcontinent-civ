"""Stream selected Overture base-theme features (OSM-derived) in the South Asia bbox.

Outputs data/raw/overture/base_infrastructure.parquet and base_land_use.parquet
(id, name, subtype, class, wikidata, source_tags JSON, WKB geometry).
"""
import sys, json
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import pyarrow as pa, pyarrow.parquet as pq, pyarrow.compute as pc
sys.path.insert(0, str(Path(__file__).resolve().parent))
import ovt

ROOT = Path(__file__).resolve().parents[2]
KEEP = {
    "infrastructure": {
        "power": {"power_line", "plant", "substation", "cable"},
        "airport": {"airport", "military_airport", "international_airport", "regional_airport", "runway", "airstrip", "heliport", "private_airport", "seaplane_airport"},
        "transit": {"railway_station", "railway_halt", "subway_station", "ferry_terminal"},
        "water": {"dam", "weir", "breakwater"},
        "pier": None, "quay": None,
        "utility": {"pipeline"},
        "tower": {"cooling"},
        "barrier": {"border_control"},
    },
    "land_use": {
        "military": None, "protected": None, "resource_extraction": None,
        "developed": {"industrial", "works", "commercial", "retail"},
        "education": {"university", "college"},
        "recreation": {"stadium"},
        "religious": None, "medical": {"hospital"}, "landfill": None,
        "entertainment": {"zoo", "theme_park"}, "aquaculture": None,
        "transportation": {"railway"},
    },
}


def make_job(typ):
    keep = KEEP[typ]
    cols = ["id", "names", "subtype", "class", "wikidata", "source_tags", "geometry", "bbox"]

    def job(args):
        f, i = args
        t = pq.ParquetFile(f, filesystem=ovt.s3()).read_row_group(i, columns=cols)
        bb = t.column("bbox").combine_chunks()
        cx = (pc.struct_field(bb, "xmin").to_numpy(zero_copy_only=False) + pc.struct_field(bb, "xmax").to_numpy(zero_copy_only=False)) / 2
        cy = (pc.struct_field(bb, "ymin").to_numpy(zero_copy_only=False) + pc.struct_field(bb, "ymax").to_numpy(zero_copy_only=False)) / 2
        sub = t.column("subtype").to_numpy(zero_copy_only=False).astype(object)
        cls = t.column("class").to_numpy(zero_copy_only=False).astype(object)
        m = (cx >= ovt.BBOX[0]) & (cx <= ovt.BBOX[2]) & (cy >= ovt.BBOX[1]) & (cy <= ovt.BBOX[3])
        ok = np.array([(s in keep) and (keep[s] is None or c in keep[s]) for s, c in zip(sub, cls)], dtype=bool)
        m &= ok
        if not m.any():
            return None
        t = t.filter(pa.array(m))
        tags = [json.dumps(dict(v), ensure_ascii=False) if v else None for v in t.column("source_tags").to_pylist()]
        return pa.table({"id": t.column("id"), "name": pc.struct_field(t.column("names").combine_chunks(), "primary"),
                         "subtype": t.column("subtype"), "class": t.column("class"), "wikidata": t.column("wikidata"),
                         "source_tags": pa.array(tags, pa.string()), "geometry": t.column("geometry")})
    return job


def run(typ):
    out = ROOT / f"data/raw/overture/base_{typ}.parquet"
    if out.exists():
        print("exists", out); return
    fs = ovt.s3(); jobs = []
    for f in ovt.files("base", typ, fs):
        md = pq.ParquetFile(f, filesystem=fs).metadata
        jobs += [(f, i) for i in range(md.num_row_groups) if ovt.rg_in_bbox(md, i)]
    print(typ, len(jobs), "row groups", flush=True)
    parts = []
    with ThreadPoolExecutor(4) as ex:
        for t in ex.map(make_job(typ), jobs):
            if t is not None:
                parts.append(t)
    t = pa.concat_tables(parts)
    pq.write_table(t, out, compression="zstd")
    print(typ, t.num_rows)


if __name__ == "__main__":
    for typ in (sys.argv[1:] or ["infrastructure", "land_use"]):
        run(typ)
