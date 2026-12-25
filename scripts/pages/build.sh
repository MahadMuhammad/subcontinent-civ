#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../.."
root="$PWD"
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT

# Vite copies public/ verbatim. Prepare its inputs in a separate directory
# so local development and the committed source data retain their full contents.
tar -C app --exclude='./node_modules' --exclude='./dist' -cf - . | tar -C "$stage" -xf -
node scripts/pages/prepare-coverage.mjs --prepare-source "$stage/src"
node scripts/pages/prepare-coverage.mjs "$stage/public/data"
node scripts/pages/prepare-features.mjs "$stage/public/data"

cd "$stage"
pnpm install --frozen-lockfile
pnpm run build --outDir "$root/out/pages" --emptyOutDir
test -s "$root/out/pages/index.html"
diff -qr public/data "$root/out/pages/data"

# A page for every city (/c/<name>), so a link shows the city's own name before it is opened.
node --experimental-strip-types "$root/scripts/pages/city-pages.mjs" "$root/out/pages"
