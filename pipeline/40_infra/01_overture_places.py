"""Stream Overture places within the South Asia bbox -> data/raw/overture/places_sa.parquet (slim).

Reads only bbox-intersecting row groups and only the columns we need; point
coordinates come from the bbox struct (places are points so xmin==xmax).
"""
import sys
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import pyarrow as pa, pyarrow.parquet as pq, pyarrow.compute as pc
sys.path.insert(0, str(Path(__file__).resolve().parent))
import ovt

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data/raw/overture/places_sa.parquet"
COLS = ["id", "names", "confidence", "basic_category", "taxonomy", "addresses", "brand", "operating_status", "bbox"]


def job(args):
    f, i = args
    fs = ovt.s3()
    t = pq.ParquetFile(f, filesystem=fs).read_row_group(i, columns=COLS)
    bb = t.column("bbox").combine_chunks()
    x = pc.struct_field(bb, "xmin"); y = pc.struct_field(bb, "ymin")
    m = pc.and_(pc.and_(pc.greater_equal(x, ovt.BBOX[0]), pc.less_equal(x, ovt.BBOX[2])),
                pc.and_(pc.greater_equal(y, ovt.BBOX[1]), pc.less_equal(y, ovt.BBOX[3])))
    t = t.filter(m)
    if t.num_rows == 0:
        return None
    names = t.column("names").combine_chunks()
    tax = t.column("taxonomy").combine_chunks()
    addr = t.column("addresses").combine_chunks()
    first = pc.list_element(addr, 0) if len(addr) else None
    out = pa.table({
        "id": t.column("id"),
        "name": pc.struct_field(names, "primary"),
        "confidence": t.column("confidence"),
        "basic_category": t.column("basic_category"),
        "category": pc.struct_field(tax, "primary"),
        "hierarchy": pc.binary_join(pc.struct_field(tax, "hierarchy"), ">"),
        "alternates": pc.binary_join(pc.struct_field(tax, "alternates"), "|"),
        "country": pc.struct_field(first, "country"),
        "region": pc.struct_field(first, "region"),
        "locality": pc.struct_field(first, "locality"),
        "brand_wikidata": pc.struct_field(t.column("brand").combine_chunks(), "wikidata"),
        "operating_status": t.column("operating_status"),
        "lon": pc.struct_field(t.column("bbox").combine_chunks(), "xmin"),
        "lat": pc.struct_field(t.column("bbox").combine_chunks(), "ymin"),
    })
    return out


def main():
    if OUT.exists():
        print("exists", OUT); return
    fs = ovt.s3()
    jobs = []
    for f in ovt.files("places", "place", fs):
        md = pq.ParquetFile(f, filesystem=fs).metadata
        jobs += [(f, i) for i in range(md.num_row_groups) if ovt.rg_in_bbox(md, i)]
    print(len(jobs), "row groups")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    writer = None; n = 0
    with ThreadPoolExecutor(4) as ex:
        for k, t in enumerate(ex.map(job, jobs)):
            if t is None:
                continue
            if writer is None:
                writer = pq.ParquetWriter(str(OUT) + ".part", t.schema, compression="zstd")
            writer.write_table(t.cast(writer.schema)); n += t.num_rows
            if k % 20 == 0:
                print(k, n, flush=True)
    writer.close()
    Path(str(OUT) + ".part").rename(OUT)
    print("rows", n)


if __name__ == "__main__":
    main()
