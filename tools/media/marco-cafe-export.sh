#!/bin/sh
# El marco de café de la tarjeta de 24 oz (home, 2026-12-18): exporta los adornos de las esquinas de
# tools/blender/marco_cafe.py (tools/media/crudo/marco-cafe/{ne,so}.png, 720 px, alfa, gitignored) a
# ny-workcafe/assets/img/marco-cafe/{ne,so}.webp (480 px: la esquina mide hasta 13,5 rem, a 2x). No renderiza nada.
# Uso: sh tools/media/marco-cafe-export.sh
cd "$(dirname "$0")/../.." || exit 1
mkdir -p ny-workcafe/assets/img/marco-cafe
for e in ne so; do
  cwebp -quiet -q 84 -alpha_q 90 -m 6 -sharp_yuv -resize 480 0 "tools/media/crudo/marco-cafe/$e.png" \
    -o "ny-workcafe/assets/img/marco-cafe/$e.webp"
done
ls -l ny-workcafe/assets/img/marco-cafe
