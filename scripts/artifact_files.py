"""Print the Artifact `files` map for deploy/ (non-font assets + all data), nulling previously published bundles."""
import json, os, sys
from pathlib import Path
D = str(Path(__file__).resolve().parents[1] / "deploy")
prev = sys.argv[1:]  # previously published asset paths to remove
files = {}
for f in os.listdir(D + "/assets"):
    if not f.endswith((".woff", ".woff2")):
        files["assets/" + f] = f"{D}/assets/{f}"
for f in os.listdir(D + "/data"):
    files["data/" + f] = {"from": f"{D}/data/{f}", "contentType": "text/markdown"} if f.endswith(".md") else f"{D}/data/{f}"
for p in prev:
    files.setdefault(p, None)
print(json.dumps(files))
