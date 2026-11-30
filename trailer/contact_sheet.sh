#!/usr/bin/env bash
# contact_sheet.sh DIR [EVERY] [COLS] -> DIR/sheet_*.png (frames tiled, 6x6 per sheet)
set -euo pipefail
DIR=${1:-frames}; EVERY=${2:-1}; COLS=${3:-6}; ROWS=${4:-6}
rm -f "$DIR"/sheet_*.png
ffmpeg -v error -y -framerate 30 -pattern_type glob -i "$DIR/f*.jpg" \
  -vf "select='not(mod(n\,$EVERY))',scale=400:225,drawtext=text='%{n}':x=6:y=6:fontsize=16:fontcolor=white:box=1:boxcolor=black@0.6,tile=${COLS}x${ROWS}:padding=3" \
  -fps_mode vfr "$DIR/sheet_%02d.png"
ls "$DIR"/sheet_*.png
