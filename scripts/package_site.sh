#!/usr/bin/env bash
# Build the static site for your own domain (e.g. map.mmahad.com) and zip it.
#   bash scripts/package_site.sh map.mmahad.com
set -euo pipefail
cd "$(dirname "$0")/.."
DOMAIN="${1:-map.mmahad.com}"
bash scripts/pages/build.sh
echo "$DOMAIN" > out/pages/CNAME                      # GitHub Pages custom domain
true  # og.jpg ships from app/public
touch out/pages/.nojekyll                              # GitHub Pages: serve files as-is
# social previews need absolute URLs
sed -i.bak "s|content=\"og.jpg\"|content=\"https://$DOMAIN/og.jpg\"|" out/pages/index.html
grep -q 'og:url' out/pages/index.html || sed -i.bak "s|<meta property=\"og:type\" content=\"website\" />|<meta property=\"og:type\" content=\"website\" />\n  <meta property=\"og:url\" content=\"https://$DOMAIN/\" />|" out/pages/index.html
rm -f out/pages/index.html.bak out/subcontinent-civ-site.zip
(cd out/pages && zip -qr ../subcontinent-civ-site.zip .)
echo "site: out/pages  ->  out/subcontinent-civ-site.zip ($(du -h out/subcontinent-civ-site.zip | cut -f1))"
