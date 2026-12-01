"""Overture Maps streaming helpers (bbox row-group pruning over anonymous S3)."""
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))   # -> pipeline/
from lib import hexgrid as H  # noqa: E402

if H.ca_bundle():   # proxy / custom CA (the AWS SDK inside Arrow does not read REQUESTS_CA_BUNDLE)
    os.environ.setdefault("AWS_CA_BUNDLE", H.ca_bundle())
import pyarrow.fs as pafs  # noqa: E402

RELEASE = "2026-11-18.0"
BUCKET = "overturemaps-us-west-2"
BBOX = (60.0, -1.0, 98.0, 37.5)


def s3():
    return pafs.S3FileSystem(anonymous=True, region="us-west-2", connect_timeout=30, request_timeout=120)


def files(theme, typ, fs=None):
    fs = fs or s3()
    sel = pafs.FileSelector(f"{BUCKET}/release/{RELEASE}/theme={theme}/type={typ}")
    return sorted([f.path for f in fs.get_file_info(sel) if f.path.endswith(".parquet") or "part-" in f.path])


def rg_stats(md, i, name):
    """min/max of a bbox sub-column for row group i."""
    rg = md.row_group(i)
    for j in range(rg.num_columns):
        c = rg.column(j)
        if c.path_in_schema == name:
            st = c.statistics
            return (st.min, st.max) if st is not None and st.has_min_max else (None, None)
    return (None, None)


def rg_in_bbox(md, i, bbox=BBOX):
    xmin = rg_stats(md, i, "bbox.xmin"); xmax = rg_stats(md, i, "bbox.xmax")
    ymin = rg_stats(md, i, "bbox.ymin"); ymax = rg_stats(md, i, "bbox.ymax")
    if None in (xmin[0], xmax[1], ymin[0], ymax[1]):
        return True
    return not (xmin[0] > bbox[2] or xmax[1] < bbox[0] or ymin[0] > bbox[3] or ymax[1] < bbox[1])


def col_size(md, i, prefix):
    rg = md.row_group(i)
    return sum(rg.column(j).total_compressed_size for j in range(rg.num_columns)
               if rg.column(j).path_in_schema.split(".")[0] == prefix)
