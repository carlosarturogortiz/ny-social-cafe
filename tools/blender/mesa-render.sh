#!/usr/bin/env bash
# "La mesa se sirve" (Brunch privados, Cotiza tu evento): las capas finales de tools/blender/mesa.py, un proceso por imagen.
#   sh tools/blender/mesa-render.sh            # d y m, todas -> tools/media/crudo/mesa/<v>/
#   sh tools/blender/mesa-render.sh "m" "base puestos"
# PCT 84 = 1612x907 y 907x907: justo por encima de lo que se exporta (1600x900, 900x900). SPP: muestras de las capas (la base, 220).
# Después: el Python de Blender con tools/media/mesa-export.py
set -eu
cd "$(dirname "$0")/../.."
B=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
CAPAS=${2:-manifest base puestos indice tipo-cumple-lados tipo-cumple-centro tipo-negocios-lados tipo-negocios-centro tipo-taller-lados tipo-taller-centro tipo-corporativo-lados tipo-corporativo-centro tipo-networking-lados tipo-networking-centro tipo-lanzamiento-lados tipo-lanzamiento-centro tipo-otro-lados tipo-otro-centro paquete-basico-lejos paquete-basico-cerca paquete-medio-lejos paquete-medio-cerca paquete-full-lejos paquete-full-cerca luces}
mkdir -p tools/media/crudo/mesa
for v in ${1:-d m}; do for c in $CAPAS; do
  "$B" -b --python tools/blender/mesa.py -- --encuadre "$v" --capa "$c" --spp "$([ "$c" = base ] && echo 220 || echo "${SPP:-64}")" --pct "${PCT:-84}" > "tools/media/crudo/mesa/render-$v-$c.log" 2>&1
  grep -h "RENDER\|Error" "tools/media/crudo/mesa/render-$v-$c.log" || true
done; done
