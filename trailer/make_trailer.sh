#!/usr/bin/env bash
# Subcontinent Civ trailer pipeline:
#   build app -> serve on 127.0.0.1:$TRAILER_PORT -> analyse music -> capture frames (Playwright, fake clock)
#   -> music edit + loudness normalisation -> encode mp4 -> poster + contact sheet.  See trailer/README.md.
#
#   ./make_trailer.sh            full render  -> out/subcontinent_civ_trailer.mp4 (+ poster, contact sheet)
#   PREVIEW=15 ./make_trailer.sh every 15th frame only -> build/preview/sheet_*.png (fast review)
#   SKIP_BUILD=1 / SKIP_CAPTURE=1 reuse the existing app build / frames
#   TRAILER_CUT=suspense ./make_trailer.sh   the suspense cut (shots_suspense.cjs)
#                        -> out/subcontinent_civ_trailer_suspense.mp4 (+ _web, poster, contact sheet)
#   TRAILER_CUT=challenge ./make_trailer.sh  the quiz cut (shots_challenge.cjs) -> ..._challenge.mp4
#   TRAILER_CUT=hook ./make_trailer.sh       the hook cut (shots_hook.cjs) -> ..._hook.mp4
#   TRAILER_CUT=rewind ./make_trailer.sh     the REWIND / PLAY cut (shots_rewind.cjs) -> ..._rewind.mp4 (+ a 9:16 vertical copy)
#   TRAILER_PORT=5180    local port for the static server (default 5180)
#   TRAILER_OUT=out      output directory for mp4 / poster / contact sheet (relative to trailer/ or absolute)
#   TRAILER_MUSIC_DIR    folder with the incompetech mp3s (default data/raw/incompetech; fetched if missing)
set -euo pipefail
cd "$(dirname "$0")"
TR=$(pwd); ROOT=$(cd .. && pwd)
PORT=${TRAILER_PORT:-5180}
CUT=${TRAILER_CUT:-main}; export TRAILER_CUT=$CUT
case "$CUT" in main|suspense|challenge|hook|rewind) ;; *) echo "TRAILER_CUT must be 'main' (default), 'suspense', 'challenge', 'hook' or 'rewind', got '$CUT'" >&2; exit 2;; esac
SUF=""; [[ "$CUT" != "main" ]] && SUF="_$CUT"
FRAMES=frames$SUF
OUT=${TRAILER_OUT:-out}
export TRAILER_MUSIC_DIR=${TRAILER_MUSIC_DIR:-$ROOT/data/raw/incompetech}
mkdir -p build "$OUT"

# 0. preflight: tools and music (Kevin MacLeod, incompetech.com, CC BY 4.0)
for tool in node pnpm python3 ffmpeg ffprobe curl; do
  command -v "$tool" >/dev/null || { echo "missing required tool: $tool (see trailer/README.md)" >&2; exit 1; }
done
python3 -c "import librosa, numpy" 2>/dev/null || { echo "missing Python packages: pip install -r trailer/requirements.txt" >&2; exit 1; }
mkdir -p "$TRAILER_MUSIC_DIR"
TRACKS=("Vadodora" "Discovery Hit" "Dhaka")
[[ "$CUT" == challenge || "$CUT" == hook || "$CUT" == rewind ]] && TRACKS+=("Jalandhar")
[[ "$CUT" == rewind ]] && TRACKS+=("Naraina")
for track in "${TRACKS[@]}"; do
  f="$TRAILER_MUSIC_DIR/$track.mp3"
  if [[ ! -s "$f" ]]; then
    echo "== fetch music: $track.mp3"
    curl -sSLf --retry 4 --retry-delay 5 -m 300 -o "$f.part" \
      "https://incompetech.com/music/royalty-free/mp3-royaltyfree/${track// /%20}.mp3" && mv "$f.part" "$f" \
      || { rm -f "$f.part"; echo "could not download $track.mp3: put it in $TRAILER_MUSIC_DIR by hand" >&2; exit 1; }
  fi
done

[[ -d "$ROOT/app/node_modules" ]] || { echo "app dependencies missing: (cd app && pnpm install --frozen-lockfile)" >&2; exit 1; }

# 1. build a private copy of the app (data is copied from app/public/data at build time)
if [[ -z "${SKIP_BUILD:-}" ]]; then
  echo "== build app"
  (cd "$ROOT/app" && pnpm exec vite build --outDir "$TR/build/app" --emptyOutDir --logLevel warn)
fi
# overlay + fonts used by the title cards
mkdir -p build/app/trailer/fonts
cp overlay/overlay.js overlay/overlay.css build/app/trailer/
for f in overlay/drift*; do if [[ -f $f ]]; then cp "$f" build/app/trailer/; fi; done   # hook cut: continental drift
F="$ROOT/app/node_modules/@fontsource"
cp "$F"/cinzel/files/cinzel-latin-{400,600,700,900}-normal.woff2 \
   "$F"/cormorant-garamond/files/cormorant-garamond-latin-500-{normal,italic}.woff2 \
   "$F"/cormorant-garamond/files/cormorant-garamond-latin-600-italic.woff2 build/app/trailer/fonts/

# 2. beats / hits
if [[ ! -s build/music.json || -n "${REANALYSE:-}" ]]; then
  echo "== analyse music"
  PYTHONWARNINGS=ignore python3 analyze_music.py   # librosa deprecation warnings are noise; errors still stop the run
fi
if { [[ "$CUT" == challenge || "$CUT" == hook || "$CUT" == rewind ]] && ! grep -q jalandhar_beats_full build/music.json; } ||
   { [[ "$CUT" == rewind ]] && ! grep -q naraina_beats_full build/music.json; }; then
  echo "== analyse music (Jalandhar, Naraina)"
  PYTHONWARNINGS=ignore python3 analyze_music.py --extra
fi

# 3. static server on 127.0.0.1:$PORT (reuse one already serving build/app)
SRV_PID=""
if ! curl -sf "http://127.0.0.1:$PORT/trailer/overlay.js" -o /dev/null; then
  python3 -m http.server "$PORT" --bind 127.0.0.1 -d build/app >build/server.log 2>&1 &
  SRV_PID=$!
  trap '[[ -n "$SRV_PID" ]] && kill $SRV_PID 2>/dev/null || true' EXIT
  for _ in $(seq 50); do curl -sf "http://127.0.0.1:$PORT/" -o /dev/null && break; sleep 0.2; done
  curl -sf "http://127.0.0.1:$PORT/" -o /dev/null || { echo "static server did not start on port $PORT (see build/server.log)" >&2; exit 1; }
fi
URL="http://127.0.0.1:$PORT/?sync=1"

# 4. capture
if [[ -n "${PREVIEW:-}" ]]; then
  rm -rf build/preview$SUF
  node capture.cjs --out build/preview$SUF --stride "$PREVIEW" --url "$URL"
  ./contact_sheet.sh build/preview$SUF 1 6 6
  exit 0
fi
if [[ -z "${SKIP_CAPTURE:-}" ]]; then
  echo "== capture frames"
  rm -rf "$FRAMES" && mkdir -p "$FRAMES"
  node capture.cjs --out "$FRAMES" --url "$URL"
fi

# 5. music edit
echo "== audio"
python3 mix_audio.py

# 6. encode (master at CRF 18 + a lighter web copy at CRF 25)
echo "== encode"
OUTMP4=$OUT/subcontinent_civ_trailer$SUF.mp4
META=(-metadata title="Subcontinent Civ — trailer"
      -metadata comment="Music: $(case $CUT in suspense) echo 'Dhaka, Vadodora';; challenge) echo 'Jalandhar';; hook) echo 'Jalandhar; sound effects cut from Ambush, Naraina, Sneak n Get Caught, Western Streets; end sting';; rewind) echo 'Jalandhar, Dhaka, Naraina; sound effects cut from Ambush, Mountain Emperor, Naraina, Sneak n Get Caught';; *) echo 'Vadodora';; esac)$([[ $CUT == rewind ]] || echo ', Discovery Hit') — Kevin MacLeod (incompetech.com), CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). maps.mmahad.com")
ffmpeg -v error -y -framerate 30 -i $FRAMES/f%05d.jpg -i build/music_mix$SUF.wav \
  -map 0:v -map 1:a -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -profile:v high -level 4.2 \
  -c:a aac -b:a 256k -ar 48000 -movflags +faststart -shortest "${META[@]}" "$OUTMP4"
ffmpeg -v error -y -framerate 30 -i $FRAMES/f%05d.jpg -i build/music_mix$SUF.wav \
  -map 0:v -map 1:a -c:v libx264 -preset slow -crf 25 -pix_fmt yuv420p -profile:v high -level 4.2 \
  -c:a aac -b:a 160k -ar 48000 -movflags +faststart -shortest "${META[@]}" "$OUT/subcontinent_civ_trailer${SUF}_web.mp4"

# 6b. rewind cut: a 9:16 vertical copy (1080x1920): the centre of the frame, scaled to fill the width, over a blurred fill
if [[ "$CUT" == rewind ]]; then
  ffmpeg -v error -y -framerate 30 -i $FRAMES/f%05d.jpg -i build/music_mix$SUF.wav -filter_complex \
    "[0:v]split[a][b];[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=24:2,eq=brightness=-0.12[bg];[b]crop=1600:1080:160:0,scale=1080:-2[fg];[bg][fg]overlay=0:(H-h)/2[v]" \
    -map '[v]' -map 1:a -c:v libx264 -preset slow -crf 23 -pix_fmt yuv420p -profile:v high -level 4.2 \
    -c:a aac -b:a 160k -ar 48000 -movflags +faststart -shortest "${META[@]}" "$OUT/subcontinent_civ_trailer${SUF}_vertical.mp4"
fi

# 7. poster (end card with call to action + credits) and contact sheet (one frame per second)
PF=$(python3 -c "import json;t=json.load(open('build/timeline$SUF.json'));print(int(round((t.get('poster') or t['T_HIT']+3)*t['fps'])))")
ffmpeg -v error -y -i "$FRAMES/f$(printf %05d "$PF").jpg" -vf scale=$([[ $CUT == rewind ]] && echo 1920 || echo 640):-2:flags=lanczos "$OUT/subcontinent_civ_poster$SUF.png"
ffmpeg -v error -y -framerate 30 -i "$FRAMES/f%05d.jpg" \
  -vf "select='not(mod(n\,30))',scale=320:180,drawtext=text='%{n}s':x=4:y=4:fontsize=14:fontcolor=white:box=1:boxcolor=black@0.6,tile=$([[ $CUT == rewind ]] && echo 10x10 || echo 8x9):padding=2" \
  -frames:v 1 "$OUT/contact_sheet$SUF.png"
ffprobe -v error -show_entries format=duration:stream=codec_name,width,height,r_frame_rate -of compact "$OUTMP4"
ls -la "$OUT"/
ffmpeg -hide_banner -nostats -i "$OUTMP4" -af ebur128 -f null - 2>&1 | grep -E "^\s+I:|Peak:" | head -3 || true
[[ "$OUTMP4" = /* ]] || OUTMP4="$TR/$OUTMP4"
echo "== done: $OUTMP4"
