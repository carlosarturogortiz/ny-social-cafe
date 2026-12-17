#!/usr/bin/env bash
# Brunch privados sobre crema (2026-12-17): exporta la hoja de sprites de tools/blender/granos_crema.py
# (tools/media/crudo/granos-crema/hoja.png, 4 x 3 celdas de 480 px, gitignored) a UN atlas WebP con alfa:
# ny-workcafe/assets/img/granos-crema/granos.webp. No renderiza nada ni llama a ningún servicio.
#   1. Cada celda se recorta a la caja de su alfa (cropdetect sobre el alfa) y se escala a LADO px por su lado mayor.
#   2. Va a su hueco del atlas (COLS x FILAS huecos de HUECO px, el sprite en la esquina de arriba a la izquierda + 4 px):
#      los huecos separan los sprites (sin sangrado al escalar).
#   3. Imprime las cajas [x, y, w, h] del atlas en el orden de las piezas (PIEZAS de granos_crema.py): van a SPRITES
#      en assets/js/privados.js. También quedan en tools/media/crudo/granos-crema/atlas.json.
# Uso: tools/media/granos-crema-export.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
C=tools/media/crudo/granos-crema
T=$C/tmp
O=ny-workcafe/assets/img/granos-crema
mkdir -p "$T" "$O"
CELDA=480; COLS=4; FILAS=3; LADO=320; HUECO=$((LADO + 8))
AW=$((COLS * HUECO)); AH=$((FILAS * HUECO))
ffmpeg -loglevel error -y -i "$C/hoja.png" -vf "format=rgba" "$T/hoja8.png"
entradas=(); filtro=""; cajas=()
for k in $(seq 0 $((COLS * FILAS - 1))); do
  i=$((k % COLS)); j=$((k / COLS))
  ffmpeg -loglevel error -y -i "$T/hoja8.png" -vf "crop=$CELDA:$CELDA:$((i * CELDA)):$((j * CELDA))" "$T/celda-$k.png"
  caja=$(ffmpeg -i "$T/celda-$k.png" -vf "alphaextract,cropdetect=limit=0.02:round=2:reset=0:skip=0" -f null - 2>&1 | grep -o "crop=[0-9:]*" | tail -1)
  IFS=: read -r cw ch cx cy <<< "${caja#crop=}"
  # escala por el lado mayor
  if [ "$cw" -ge "$ch" ]; then w=$LADO; h=$(( (ch * LADO + cw / 2) / cw )); else h=$LADO; w=$(( (cw * LADO + ch / 2) / ch )); fi
  ffmpeg -loglevel error -y -i "$T/celda-$k.png" -vf "$caja,scale=$w:$h:flags=lanczos" "$T/sprite-$k.png"
  x=$((i * HUECO + 4)); y=$((j * HUECO + 4))
  cajas+=("[$x, $y, $w, $h]")
  entradas+=(-i "$T/sprite-$k.png")
  prev=$([ "$k" = 0 ] && echo "0:v" || echo "a$((k - 1))")
  filtro+="[$prev][$((k + 1)):v]overlay=$x:$y:format=auto[a$k];"
done
ffmpeg -loglevel error -y -f lavfi -i "color=c=black@0.0:s=${AW}x${AH},format=rgba" "${entradas[@]}" \
  -filter_complex "${filtro%;}" -map "[a$((COLS * FILAS - 1))]" -frames:v 1 "$T/atlas.png"
cwebp -quiet -q 82 -alpha_q 90 -m 6 -sharp_yuv -exact "$T/atlas.png" -o "$O/granos.webp"
json="{ \"atlas\": [$AW, $AH], \"sprites\": [$(IFS=,; echo "${cajas[*]}")] }"
echo "$json" > "$C/atlas.json"
echo "granos.webp: $(wc -c < "$O/granos.webp") bytes, ${AW}x${AH}"
echo "$json"
