#!/usr/bin/env bash
# The two films: ./make_films.sh feed   (X, 4:5, 1080x1350)      ./make_films.sh full   (16:9, 1920x1080)
#   builds the site, records every frame shot by shot, edits the music, encodes, and writes a poster and a contact sheet:
#   out/subcontinent_civ_<cut>.mp4, out/subcontinent_civ_<cut>_poster.png, out/contact_<cut>.jpg
# A run that was stopped goes on where it was: shots that are finished are kept (FRESH=1 starts over).
#   JOBS=2        two browsers side by side (never more)
#   ROUGH=1       half the pixels, quick encode -> ..._rough.mp4
#   SITE=DIR      record a site that is already built (for example out/pages) instead of building one
#   SKIP_BUILD=1  use the site built last time
#   TRAILER_PORT  local port (default 5180)      TRAILER_OUT  output folder (default out)
#   TRAILER_MUSIC_DIR  folder with Jalandhar.mp3, Dhaka.mp3 and Naraina.mp3 (default ../data/raw/incompetech)
set -euo pipefail
cd "$(dirname "$0")"
CUT=${1:-}; case "$CUT" in feed|full) ;; *) sed -n 2,11p "$0"; exit 2;; esac
export TRAILER_CUT=$CUT TRAILER_MUSIC_DIR=${TRAILER_MUSIC_DIR:-$PWD/../data/raw/incompetech}
PORT=${TRAILER_PORT:-5180}; OUT=${TRAILER_OUT:-out}; SITE_DIR=$PWD/build/app; mkdir -p build "$OUT"
R=""; SCALE=1; ENC=(-preset slow -crf 16 -maxrate 12M -bufsize 24M)
[[ -n "${ROUGH:-}" ]] && { R=_rough; SCALE=0.5; ENC=(-preset veryfast -crf 23); }
FR=frames_$CUT$R
for f in Naraina Dhaka Jalandhar; do [[ -s "$TRAILER_MUSIC_DIR/$f.mp3" ]] || { echo "missing $TRAILER_MUSIC_DIR/$f.mp3 (incompetech.com, CC BY 4.0)" >&2; exit 1; }; done

if [[ -n "${SITE:-}" ]]; then rm -rf build/app; cp -r "$SITE" build/app
elif [[ -z "${SKIP_BUILD:-}" ]]; then (cd ../app && node_modules/.bin/vite build --outDir "$SITE_DIR" --emptyOutDir --logLevel warn); fi
mkdir -p build/app/trailer/fonts; cp overlay/{films,overlay}.{js,css} build/app/trailer/
F=../app/node_modules/@fontsource
cp "$F"/cinzel/files/cinzel-latin-{400,600,700,900}-normal.woff2 "$F"/cormorant-garamond/files/cormorant-garamond-latin-{500-normal,500-italic,600-italic}.woff2 build/app/trailer/fonts/

python3 -m http.server "$PORT" --bind 127.0.0.1 -d build/app >build/server.log 2>&1 & SRV=$!
trap 'kill $SRV 2>/dev/null || true' EXIT
for _ in $(seq 50); do curl -sf "http://127.0.0.1:$PORT/trailer/films.js" -o /dev/null && break; sleep 0.2; done
kill -0 $SRV 2>/dev/null || { echo "port $PORT is taken: set TRAILER_PORT" >&2; exit 1; }

node capture.cjs --timeline
[[ -n "${FRESH:-}" ]] && rm -rf "$FR"; mkdir -p "$FR"
python3 -c "import json;[print(s['name'],s['f0'],s['f1']) for s in json.load(open('build/timeline_$CUT.json'))['shots']]" > build/shots_$CUT.txt
# JOBS=2: two browsers side by side, each takes the next shot that nobody has taken; every shot is recorded by one of them
JOBS=${JOBS:-1}; [[ $JOBS -le 2 ]] || JOBS=2
record() {
  local name f0 f1 n
  while read -r name f0 f1 <&3; do
    mkdir "build/taken_$CUT/$name" 2>/dev/null || continue
    n=$(find "$FR" -name 'f*.jpg' | awk -v a="$f0" -v b="$f1" '{sub(/.*\/f/,"");sub(/\.jpg/,"");if($0+0>=a&&$0+0<b)n++}END{print n+0}')
    [[ $n -ge $((f1 - f0)) ]] && continue
    node capture.cjs --out "$FR" --shots "$name" --scale $SCALE --url "http://127.0.0.1:$PORT/?sync=1" | grep -E 'error|warn|captured' | sed "s/^/$name: /" || true
  done 3< build/shots_$CUT.txt
}
rm -rf "build/taken_$CUT"; mkdir -p "build/taken_$CUT"
PIDS=(); for _ in $(seq "$JOBS"); do record & PIDS+=($!); done; wait "${PIDS[@]}"
WANT=$(python3 -c "import json;print(json.load(open('build/timeline_$CUT.json'))['frames'])"); HAVE=$(find "$FR" -name 'f*.jpg' | wc -l)
[[ $WANT -eq $HAVE ]] || { echo "$HAVE of $WANT frames: run again" >&2; exit 1; }

python3 $([[ $CUT == feed ]] && echo mix_films.py || echo mix_audio.py)
MP4=$OUT/subcontinent_civ_$CUT$R.mp4
MUSIC=$([[ $CUT == feed ]] && echo '"Naraina", "Mountain Emperor"' || echo '"Jalandhar", "Dhaka", "Naraina", "Ambush", "Mountain Emperor", "Sneak '"'n"' Get Caught"')
# the frames are full-range BT.601 JPEGs: they are converted to BT.709 and tagged so. A trace of grain keeps the dark smooth.
ffmpeg -v error -y -framerate 30 -i "$FR/f%05d.jpg" -i build/music_mix_$CUT.wav -map 0:v -map 1:a \
  -vf "scale=in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv:flags=lanczos+accurate_rnd,crop=trunc(iw/2)*2:trunc(ih/2)*2,noise=c0s=2:c0f=t,format=yuv420p" \
  -c:v libx264 "${ENC[@]}" -profile:v high -level 4.2 -pix_fmt yuv420p -g 60 -keyint_min 30 -flags +cgop \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
  -c:a aac -b:a 320k -ar 48000 -ac 2 -movflags +faststart -shortest -bsf:v filter_units=remove_types=6 -fflags +bitexact -flags:v +bitexact+cgop -flags:a +bitexact \
  -metadata title="Subcontinent Civ" -metadata comment="Music: $MUSIC by Kevin MacLeod (incompetech.com), CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/), edited. Map data (c) OpenStreetMap contributors. maps.mmahad.com" build/enc_$CUT.mp4
ffmpeg -v error -y -i build/enc_$CUT.mp4 -map 0 -c copy -map_metadata:g 0:g -map_metadata:s -1 -fflags +bitexact -movflags +faststart "$MP4"; rm -f build/enc_$CUT.mp4
PF=$(python3 -c "import json;print('%05d'%round(json.load(open('build/timeline_$CUT.json'))['poster']*30))")
ffmpeg -v error -y -i "$FR/f$PF.jpg" "$OUT/subcontinent_civ_${CUT}${R}_poster.png"
python3 contact_sheet_times.py "$FR" "$OUT/contact_$CUT$R.jpg"
ffprobe -v error -show_entries format=duration,size,bit_rate:stream=codec_name,profile,width,height,pix_fmt,r_frame_rate,color_space,color_primaries,color_transfer,color_range,sample_rate -of compact "$MP4"
ffmpeg -hide_banner -nostats -i "$MP4" -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I|Peak):"
echo "done: $MP4"
