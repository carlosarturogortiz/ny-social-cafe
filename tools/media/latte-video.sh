#!/usr/bin/env bash
# RETIRADO (2026-12-03): el gancho en vídeo de la home ya no existe (la home usa la secuencia de banners.py). Solo histórico.
# Reconstruye latte-escritorio.mp4 (1600x900, crf 19) y latte-movil.mp4 (1024x896, crf 18) a partir de los clips aprobados.
# Uso: tools/media/latte-video.sh [carpeta-de-clips] [carpeta-de-salida]
#   clips  (por defecto tools/media/crudo/latte3-clips/): clip0.mp4 ... clip4.mp4 (24 fps, 121 fotogramas, 1920x1080)
#   salida (por defecto ny-workcafe/assets/video/)
# Línea de tiempo (30 fps, 214 fotogramas = 7,13 s): clip0 en 33 (8 a ~1,25x sin mezcla + 25 a ~4,5x con mezcla de 5),
# clips 1-3 a 3,75x (40 cada uno, mezcla de 3), clip 4 a 2,5x (60, mezcla de 2) y 1 fotograma final repetido.
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"
RAIZ="$(cd "$AQUI/../.." && pwd)"
C="${1:-$AQUI/crudo/latte3-clips}"
OUT="${2:-$RAIZ/ny-workcafe/assets/video}"
mkdir -p "$OUT"
W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT
mkdir -p "$W/f" "$W/t"
i=0
pick() { # clip mezcla índices... -> añade los fotogramas elegidos a $W/f
  local clip=$1 mix=$2; shift 2
  local expr; expr=$(printf "eq(n,%s)+" "$@"); expr=${expr%+}
  rm -f "$W"/t/*.png
  ffmpeg -loglevel error -y -i "$C/$clip.mp4" -vf "tmix=frames=$mix,select='$expr'" -fps_mode passthrough "$W/t/%03d.png"
  for p in "$W"/t/*.png; do i=$((i+1)); mv "$p" "$W/f/$(printf %03d $i).png"; done
}
pick clip0 1 0 1 2 3 4 5 6 7
B=""; for k in $(seq 24 -1 0); do B="$B $(awk -v k=$k 'BEGIN{printf "%d", 120-4.5*k+0.5}')"; done
pick clip0 5 $B
for c in 1 2 3; do pick clip$c 3 $(seq 0 3 117); done
pick clip4 2 $(seq 0 2 118)
i=$((i+1)); cp "$W/f/$(printf %03d $((i-1))).png" "$W/f/$(printf %03d $i).png"
[ "$i" -eq 214 ] || { echo "se esperaban 214 fotogramas, hay $i" >&2; exit 1; }

ffmpeg -loglevel error -y -framerate 30 -i "$W/f/%03d.png" -vf "scale=1600:900:flags=lanczos,format=yuv420p" \
  -c:v libx264 -profile:v high -crf 19 -preset slow -movflags +faststart -an -r 30 "$OUT/latte-escritorio.mp4"
python3 "$AQUI/latte-video-movil.py" "$W/f" "$W/m"
ffmpeg -loglevel error -y -framerate 30 -i "$W/m/%03d.png" -vf format=yuv420p \
  -c:v libx264 -profile:v high -crf 18 -preset slow -movflags +faststart -an -r 30 "$OUT/latte-movil.mp4"
# Póster móvil = primer fotograma (el escritorio usa k0-*.webp, que sale del render K0)
if [ -z "${SIN_POSTER:-}" ]; then (cd "$RAIZ" && node tools/media/png2webp.cjs "$W/m/001.png" "$OUT/latte-movil-poster.webp" 78); fi
# Imagen final móvil (reduced-motion) = último fotograma recortado
if [ -z "${SIN_POSTER:-}" ]; then (cd "$RAIZ" && node tools/media/png2webp.cjs "$W/m/214.png" "$OUT/latte-movil-final.webp" 82); fi
ls -l "$OUT"/latte-escritorio.mp4 "$OUT"/latte-movil.mp4
