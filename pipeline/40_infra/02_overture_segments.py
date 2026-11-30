"""Stream Overture transportation segments in the South Asia bbox.

Outputs (cached reductions, data/raw/overture/):
  segments_major.parquet  rail (all classes) + motorway/trunk/primary roads, WKB geometry
  roads_all_cells.parquet length (km) of ALL road segments by class aggregated to 0.01deg cells
                          (segment midpoint), used for per-hex road density.
"""
import sys, math
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import numpy as np, pandas as pd
import pyarrow as pa, pyarrow.parquet as pq, pyarrow.compute as pc
import shapely
sys.path.insert(0, str(Path(__file__).resolve().parent))
import ovt

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/raw/overture/segments_major.parquet"
OUT_CELLS = ROOT / "data/raw/overture/roads_all_cells.parquet"
COLS = ["id", "names", "subtype", "class", "subclass", "rail_flags", "road_flags", "routes", "geometry", "bbox"]
MAJOR = {"motorway", "trunk", "primary"}


def flags(col):
    # list<struct<values: list<string>, between>> -> "a|b" (flags that apply anywhere)
    out = []
    for v in col.to_pylist():
        s = set()
        for e in v or []:
            s.update(e.get("values") or [])
        out.append("|".join(sorted(s)))
    return out


def seg_len_km(geoms):
    coords, idx = shapely.get_coordinates(geoms, return_index=True)
    lon = np.radians(coords[:, 0]); lat = np.radians(coords[:, 1])
    same = idx[1:] == idx[:-1]
    dlat = lat[1:] - lat[:-1]; dlon = lon[1:] - lon[:-1]
    a = np.sin(dlat / 2) ** 2 + np.cos(lat[1:]) * np.cos(lat[:-1]) * np.sin(dlon / 2) ** 2
    d = 2 * 6371.0 * np.arcsin(np.sqrt(np.clip(a, 0, 1)))
    d = np.where(same, d, 0.0)
    return np.bincount(idx[1:], weights=d, minlength=len(geoms))


def job(args):
    f, i = args
    fs = ovt.s3()
    t = pq.ParquetFile(f, filesystem=fs).read_row_group(i, columns=COLS)
    bb = t.column("bbox").combine_chunks()
    cx = (pc.struct_field(bb, "xmin").to_numpy(zero_copy_only=False) + pc.struct_field(bb, "xmax").to_numpy(zero_copy_only=False)) / 2
    cy = (pc.struct_field(bb, "ymin").to_numpy(zero_copy_only=False) + pc.struct_field(bb, "ymax").to_numpy(zero_copy_only=False)) / 2
    inb = (cx >= ovt.BBOX[0]) & (cx <= ovt.BBOX[2]) & (cy >= ovt.BBOX[1]) & (cy <= ovt.BBOX[3])
    t = t.filter(pa.array(inb)); cx = cx[inb]; cy = cy[inb]
    if t.num_rows == 0:
        return None, None
    sub = t.column("subtype").to_numpy(zero_copy_only=False).astype(object)
    cls = t.column("class").to_numpy(zero_copy_only=False).astype(object)
    # all-roads cell aggregation
    road = sub == "road"
    cells = None
    if road.any():
        g = shapely.from_wkb(t.column("geometry").filter(pa.array(road)).to_numpy(zero_copy_only=False))
        L = seg_len_km(g)
        cells = pd.DataFrame({"cx": np.floor(cx[road] * 100).astype(np.int32), "cy": np.floor(cy[road] * 100).astype(np.int32),
                              "cls": pd.Series(cls[road]).fillna("unknown").values, "km": L}).groupby(["cx", "cy", "cls"], as_index=False)["km"].sum()
    keep = (sub == "rail") | ((sub == "road") & np.isin(cls, list(MAJOR)))
    if not keep.any():
        return None, cells
    t = t.filter(pa.array(keep))
    names = t.column("names").combine_chunks()
    routes = t.column("routes").to_pylist()
    refs = ["|".join(sorted({(r.get("ref") or "") for r in (rs or []) if r.get("ref")})) for rs in routes]
    out = pa.table({
        "id": t.column("id"), "name": pc.struct_field(names, "primary"),
        "subtype": t.column("subtype"), "class": t.column("class"), "subclass": t.column("subclass"),
        "rail_flags": pa.array(flags(t.column("rail_flags"))), "road_flags": pa.array(flags(t.column("road_flags"))),
        "ref": pa.array(refs), "geometry": t.column("geometry"),
    })
    return out, cells


def main():
    if OUT.exists() and OUT_CELLS.exists():
        print("exists"); return
    fs = ovt.s3()
    jobs = []
    for f in ovt.files("transportation", "segment", fs):
        md = pq.ParquetFile(f, filesystem=fs).metadata
        jobs += [(f, i) for i in range(md.num_row_groups) if ovt.rg_in_bbox(md, i)]
    print(len(jobs), "row groups", flush=True)
    writer = None; n = 0; cell_parts = []
    with ThreadPoolExecutor(4) as ex:
        for k, (t, cells) in enumerate(ex.map(job, jobs)):
            if cells is not None:
                cell_parts.append(cells)
            if k % 50 == 0:
                print(k, n, flush=True)
                if len(cell_parts) > 50:
                    cell_parts = [pd.concat(cell_parts).groupby(["cx", "cy", "cls"], as_index=False)["km"].sum()]
            if t is None:
                continue
            if writer is None:
                writer = pq.ParquetWriter(str(OUT) + ".part", t.schema, compression="zstd")
            writer.write_table(t.cast(writer.schema)); n += t.num_rows
    writer.close()
    Path(str(OUT) + ".part").rename(OUT)
    pd.concat(cell_parts).groupby(["cx", "cy", "cls"], as_index=False)["km"].sum().to_parquet(OUT_CELLS)
    print("rows", n)


if __name__ == "__main__":
    main()
