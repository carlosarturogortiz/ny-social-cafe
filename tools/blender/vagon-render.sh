#!/usr/bin/env bash
# Viaje en metro (Brunch privados, Cotiza tu evento): las capas finales de tools/blender/vagon.py, un proceso por imagen.
#   bash tools/blender/vagon-render.sh ["d m"] ["vagon puerta ..." | vasos]   -> tools/media/crudo/viaje/<v>/
# Después: el Python de Blender con tools/media/viaje-export.py
set -eu
cd "$(dirname "$0")/../.."
B=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
VASOS="$(printf 'porta-%s ' 0 1 2 3)$(printf 'vaso-%s ' $(seq 0 12))"
[ "${2:-}" = vasos ] && set -- "$1" "manifest $VASOS"
for v in ${1:-d m}; do for c in ${2:-manifest vagon puerta $VASOS estacion cafe tunel aire vigas panorama}; do
  "$B" -b --python tools/blender/vagon.py -- --encuadre "$v" --capa "$c" --spp "${SPP:-160}" --pct "${PCT:-84}" 2>&1 | grep -E "RENDER|Error" || true
done; done
