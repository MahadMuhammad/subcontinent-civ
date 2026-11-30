#!/usr/bin/env bash
# Build the static site for your own domain (e.g. map.mmahad.com) and zip it.
#   bash scripts/package_site.sh map.mmahad.com
set -euo pipefail
cd "$(dirname "$0")/.."
DOMAIN="${1:-map.mmahad.com}"
(cd app && npm ci --silent 2>/dev/null || npm install --silent; npm run build)
echo "$DOMAIN" > app/dist/CNAME                      # GitHub Pages custom domain
true  # og.jpg ships from app/public
touch app/dist/.nojekyll                              # GitHub Pages: serve files as-is
# social previews need absolute URLs
sed -i "s|content=\"og.jpg\"|content=\"https://$DOMAIN/og.jpg\"|" app/dist/index.html
grep -q 'og:url' app/dist/index.html || sed -i "s|<meta property=\"og:type\" content=\"website\" />|<meta property=\"og:type\" content=\"website\" />\n  <meta property=\"og:url\" content=\"https://$DOMAIN/\" />|" app/dist/index.html
mkdir -p out && rm -f out/subcontinent-civ-site.zip
(cd app/dist && zip -qr ../../out/subcontinent-civ-site.zip .)
echo "site: app/dist  ->  out/subcontinent-civ-site.zip ($(du -h out/subcontinent-civ-site.zip | cut -f1))"
