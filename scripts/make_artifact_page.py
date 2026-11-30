"""Convert a Vite-built index.html into an artifact page fragment (host adds doctype/head/body)."""
import re, sys, json
from pathlib import Path
d = Path(sys.argv[1])
html = (d / "index.html").read_text()
title = re.search(r"<title>(.*?)</title>", html, re.S).group(1)
links = re.findall(r'<link rel="stylesheet"[^>]*>', html)
scripts = re.findall(r'<script type="module"[^>]*></script>', html)
body = re.search(r"<body[^>]*>(.*)</body>", html, re.S).group(1)
fix = lambda s: s.replace('href="./', 'href="').replace('src="./', 'src="')
thumb = '<link rel="artifact-thumbnail" href="thumb.jpg">\n' if (d / "thumb.jpg").exists() else ""
page = (f"<title>{title}</title>\n" + thumb +
        "<style>html,body{height:100%;margin:0;background:#0b1820;color:#e9e2c8}:root{padding:0 !important}</style>\n"
        + "\n".join(fix(l) for l in links) + "\n" + body + "\n" + "\n".join(fix(s) for s in scripts) + "\n")
(d / "artifact.html").write_text(page)
for js in (d / "assets").glob("*.js"):
    t = js.read_text(encoding="utf-8")
    if "\ufffd" in t:
        js.write_text(t.replace("\ufffd", "\\uFFFD"), encoding="utf-8")
files = {str(p.relative_to(d)): str(p) for p in sorted(d.rglob("*")) if p.is_file() and p.name not in ("index.html", "artifact.html", "artifact_files.json")}
(d / "artifact_files.json").write_text(json.dumps(files, indent=0))
print(title, len(files), "files", sum(Path(v).stat().st_size for v in files.values()) / 1e6, "MB")
