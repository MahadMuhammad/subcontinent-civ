#!/usr/bin/env bash
# Subcontinent Civ trailer pipeline:
#   build app -> serve on :5180 -> analyse music -> capture frames (Playwright, fake clock)
#   -> music edit + loudness normalisation -> encode mp4 -> poster + contact sheet.
#
#   ./make_trailer.sh            full render  -> out/subcontinent_civ_trailer.mp4 (+ poster, contact sheet)
#   PREVIEW=15 ./make_trailer.sh every 15th frame only -> build/preview/sheet_*.png (fast review)
#   SKIP_BUILD=1 / SKIP_CAPTURE=1 reuse the existing app build / frames
#   TRAILER_CUT=suspense ./make_trailer.sh   the suspense cut (shots_suspense.cjs)
#                        -> out/subcontinent_civ_trailer_suspense.mp4 (+ _web, poster, contact sheet)
set -euo pipefail
cd "$(dirname "$0")"
TR=$(pwd); ROOT=$(cd .. && pwd)
PORT=5180
CUT=${TRAILER_CUT:-main}; export TRAILER_CUT=$CUT
SUF=""; [[ "$CUT" != "main" ]] && SUF="_$CUT"
FRAMES=frames$SUF
mkdir -p build out

# 1. build a private copy of the app (data is copied from app/public/data at build time)
if [[ -z "${SKIP_BUILD:-}" ]]; then
  echo "== build app"
  (cd "$ROOT/app" && pnpm exec vite build --outDir "$TR/build/app" --emptyOutDir --logLevel warn)
fi
# overlay + fonts used by the title cards
mkdir -p build/app/trailer/fonts
cp overlay/overlay.js overlay/overlay.css build/app/trailer/
F="$ROOT/app/node_modules/@fontsource"
cp "$F"/cinzel/files/cinzel-latin-{400,600,700,900}-normal.woff2 \
   "$F"/cormorant-garamond/files/cormorant-garamond-latin-500-{normal,italic}.woff2 \
   "$F"/cormorant-garamond/files/cormorant-garamond-latin-600-italic.woff2 build/app/trailer/fonts/

# 2. beats / hits
if [[ ! -s build/music.json || -n "${REANALYSE:-}" ]]; then
  echo "== analyse music"
  python3 analyze_music.py 2>&1 | grep -v -i warn || true
fi

# 3. static server on :5180 (reuse one already serving build/app)
SRV_PID=""
if ! curl -sf "http://127.0.0.1:$PORT/trailer/overlay.js" -o /dev/null; then
  python3 -m http.server $PORT --bind 127.0.0.1 -d build/app >build/server.log 2>&1 &
  SRV_PID=$!
  trap '[[ -n "$SRV_PID" ]] && kill $SRV_PID 2>/dev/null || true' EXIT
  for _ in $(seq 50); do curl -sf "http://127.0.0.1:$PORT/" -o /dev/null && break; sleep 0.2; done
fi

# 4. capture
if [[ -n "${PREVIEW:-}" ]]; then
  rm -rf build/preview$SUF
  node capture.cjs --out build/preview$SUF --stride "$PREVIEW"
  ./contact_sheet.sh build/preview$SUF 1 6 6
  exit 0
fi
if [[ -z "${SKIP_CAPTURE:-}" ]]; then
  echo "== capture frames"
  rm -rf "$FRAMES" && mkdir -p "$FRAMES"
  node capture.cjs --out "$FRAMES"
fi

# 5. music edit
echo "== audio"
python3 mix_audio.py

# 6. encode (master at CRF 18 + a lighter web copy at CRF 25)
echo "== encode"
OUTMP4=out/subcontinent_civ_trailer$SUF.mp4
META=(-metadata title="Subcontinent Civ — trailer"
      -metadata comment="Music: $([[ $CUT == suspense ]] && echo 'Dhaka, ')Vadodora, Discovery Hit — Kevin MacLeod (incompetech.com), CC BY 4.0. Explore: map.mmahad.com")
ffmpeg -v error -y -framerate 30 -i $FRAMES/f%05d.jpg -i build/music_mix$SUF.wav \
  -map 0:v -map 1:a -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -profile:v high -level 4.2 \
  -c:a aac -b:a 256k -ar 48000 -movflags +faststart -shortest "${META[@]}" "$OUTMP4"
ffmpeg -v error -y -framerate 30 -i $FRAMES/f%05d.jpg -i build/music_mix$SUF.wav \
  -map 0:v -map 1:a -c:v libx264 -preset slow -crf 25 -pix_fmt yuv420p -profile:v high -level 4.2 \
  -c:a aac -b:a 160k -ar 48000 -movflags +faststart -shortest "${META[@]}" out/subcontinent_civ_trailer${SUF}_web.mp4

# 7. poster (end card with call to action + credits) and contact sheet (one frame per second)
PF=$(python3 -c "import json;t=json.load(open('build/timeline$SUF.json'));print(int(round((t.get('poster') or t['T_HIT']+3)*t['fps'])))")
ffmpeg -v error -y -i "$FRAMES/f$(printf %05d "$PF").jpg" -vf scale=640:-2:flags=lanczos out/subcontinent_civ_poster$SUF.png
ffmpeg -v error -y -framerate 30 -i "$FRAMES/f%05d.jpg" \
  -vf "select='not(mod(n\,30))',scale=320:180,drawtext=text='%{n}s':x=4:y=4:fontsize=14:fontcolor=white:box=1:boxcolor=black@0.6,tile=8x9:padding=2" \
  -frames:v 1 out/contact_sheet$SUF.png
ffprobe -v error -show_entries format=duration:stream=codec_name,width,height,r_frame_rate -of compact "$OUTMP4"
ls -la out/
ffmpeg -hide_banner -nostats -i "$OUTMP4" -af ebur128 -f null - 2>&1 | grep -E "^\s+I:|Peak:" | head -3 || true
echo "== done: $TR/$OUTMP4"
