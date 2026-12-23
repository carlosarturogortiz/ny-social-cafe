#!/usr/bin/env bash
# De la finca a NY (home, "Brunch y eventos privados"): renderiza las capas finales de tools/blender/finca_ny.py, un
# proceso de Blender por imagen (Metal tumba Blender 5.3 si se encadenan renders en una sesión).
#   sh tools/blender/finca-ny-render.sh            # d y m: fondo, medio, taza -> tools/media/crudo/finca-ny/<v>/
#   sh tools/blender/finca-ny-render.sh m          # solo una variante
# Después: tools/media/finca-ny-export.sh
set -eu
cd "$(dirname "$0")/../.."
B=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
VARIANTES=${*:-d m}
for v in $VARIANTES; do
  for capa in fondo medio taza; do
    spp=256; [ "$capa" = taza ] && spp=384
    t0=$(date +%s)
    "$B" -b --python tools/blender/finca_ny.py -- --encuadre "$v" --capa "$capa" --spp $spp > "tools/media/crudo/finca-ny/render-$v-$capa.log" 2>&1
    echo "$v/$capa: $(( $(date +%s) - t0 )) s"
  done
done
