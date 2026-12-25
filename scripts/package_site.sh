#!/usr/bin/env bash
# Build the public static site for your own domain and zip it (fallback for hosts other than Cloudflare Pages).
#   bash scripts/package_site.sh maps.mmahad.com   -> out/pages/ + out/subcontinent-civ-site.zip
# Runs the same public build as Cloudflare Pages (scripts/pages/build.sh), then adds GitHub Pages files
# (CNAME, .nojekyll) and absolute social-preview URLs for the domain. Needs: node, pnpm, zip.
set -euo pipefail
cd "$(dirname "$0")/.."
DOMAIN="${1:-maps.mmahad.com}"
[[ "$DOMAIN" =~ ^[A-Za-z0-9.-]+$ ]] || { echo "usage: $0 <domain>   (bare host name, e.g. map.example.com)" >&2; exit 2; }
command -v zip >/dev/null || { echo "zip is required" >&2; exit 1; }

bash scripts/pages/build.sh
echo "$DOMAIN" > out/pages/CNAME                      # GitHub Pages custom domain
touch out/pages/.nojekyll                              # GitHub Pages: serve files as-is
# canonical / social-preview / sitemap URLs are absolute and name maps.mmahad.com: point them at $DOMAIN
find out/pages/index.html out/pages/robots.txt out/pages/sitemap.xml out/pages/been.html out/pages/404.html out/pages/c -type f -print0 \
  | xargs -0 sed -i.bak "s|https://maps\.mmahad\.com/|https://$DOMAIN/|g"
find out/pages -maxdepth 2 -name '*.bak' -delete
rm -f out/subcontinent-civ-site.zip
(cd out/pages && zip -qr ../subcontinent-civ-site.zip .)
echo "site: out/pages  ->  out/subcontinent-civ-site.zip ($(du -h out/subcontinent-civ-site.zip | cut -f1))"
