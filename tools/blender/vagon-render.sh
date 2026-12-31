#!/usr/bin/env bash
# Viaje en metro (Brunch privados, Cotiza tu evento): las capas finales de tools/blender/vagon.py, un proceso por imagen.
#   bash tools/blender/vagon-render.sh ["d m"] ["vagon puerta ..."]   -> tools/media/crudo/viaje/<v>/
# Después: el Python de Blender con tools/media/viaje-export.py
set -eu
cd "$(dirname "$0")/../.."
B=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
for v in ${1:-d m}; do for c in ${2:-manifest vagon puerta vaso estacion cafe tunel}; do
  "$B" -b --python tools/blender/vagon.py -- --encuadre "$v" --capa "$c" --spp "${SPP:-160}" --pct "${PCT:-84}" 2>&1 | grep -E "RENDER|Error" || true
done; done
