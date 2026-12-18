#!/bin/sh
# Renderiza la escena del metro de la home (metro.py): las dos placas y las capas del tren (un proceso por imagen:
# Metal tumba Blender 5.3 si se encadenan renders en una sesión). Lo que ya existe se salta (borrarlo para repetir).
# Uso: sh tools/blender/metro-render.sh [d|m ...]
cd "$(dirname "$0")/../.." || exit 1
B=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
C=tools/media/crudo/metro
for v in ${@:-d m}; do
  n=72; [ "$v" = m ] && n=48
  mkdir -p "$C/$v/tren"
  [ -f "$C/$v/placa.png" ] || "$B" -b --python tools/blender/metro.py -- --placa "$v" --spp 256 2>&1 | grep -E "RENDER|Error"
  f=0
  while [ $f -lt $n ]; do
    o=$(printf "%s/%s/tren/f-%03d.png" "$C" "$v" "$f")
    [ -f "$o" ] || "$B" -b --python tools/blender/metro.py -- --tren "$v" --frame $f --spp 128 2>&1 | grep -E "RENDER|Error"
    f=$((f + 1))
  done
done
