#!/bin/bash
# Exporta las imágenes de la carta-vitrina: carta-export.sh <carpeta-png> <carpeta-salida>
# Cada <slug>.png (4:5; con o sin alfa) se compone sobre crema #ecdfcc y sale como
# <slug>-480.webp y <slug>-800.webp (calidad 82, vía png2webp.cjs: ffmpeg local no trae libwebp).
set -euo pipefail
[ $# -eq 2 ] || { echo "uso: $0 <carpeta-png> <carpeta-salida>" >&2; exit 2; }
ENT="$1"; SAL="$2"
AQUI="$(cd "$(dirname "$0")" && pwd)"
CREMA="0xecdfcc"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
mkdir -p "$SAL"
n=0
for f in "$ENT"/*.png; do
  slug="$(basename "$f" .png)"
  for w in 480 800; do
    ffmpeg -v error -y -i "$f" -f lavfi -i "color=c=$CREMA:s=1200x1500" \
      -filter_complex "[0:v]scale=1200:1500:flags=lanczos,format=rgba[a];[1:v][a]overlay=shortest=1,scale=$w:-1:flags=lanczos,format=rgb24" \
      -frames:v 1 "$TMP/$slug-$w.png"
    node "$AQUI/png2webp.cjs" "$TMP/$slug-$w.png" "$SAL/$slug-$w.webp" 82
  done
  n=$((n+1))
done
echo "exportadas $n bebidas -> $SAL"
