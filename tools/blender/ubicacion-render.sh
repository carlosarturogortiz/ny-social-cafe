#!/usr/bin/env bash
# Del aire a la esquina (home, "Te esperamos en la Calle 22 # 23-23"): renderiza la secuencia de tools/blender/ubicacion.py,
# un proceso de Blender por fotograma (Metal tumba Blender 5.3 si se encadenan renders en una sesión).
#   sh tools/blender/ubicacion-render.sh          # d y m: los fotogramas y el fijo -> tools/media/crudo/ubicacion/<v>/
#   sh tools/blender/ubicacion-render.sh m        # solo una variante
#   FORZAR=1 sh ...                               # rehace los que ya existen
#   N_D=30 N_M=26 SPP=96 FIJO_SPP=256 PCT=100     # (los valores por defecto)
# Antes: tools/blender/ubicacion_datos.py (datos.json). Después: tools/media/ubicacion-export.py
set -eu
cd "$(dirname "$0")/../.."
B=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
VARIANTES=${*:-d m}
SPP=${SPP:-96}
FIJO_SPP=${FIJO_SPP:-256}
PCT=${PCT:-100}
C=${CRUDO:-tools/media/crudo/ubicacion}   # CRUDO=…/anim PCT=25 SPP=8: el animatic
for v in $VARIANTES; do
  if [ "$v" = d ]; then n=${N_D:-30}; else n=${N_M:-26}; fi
  mkdir -p "$C/$v"
  i=0
  while [ $i -lt $n ]; do
    f=$(printf "%s/%s/f-%03d.png" "$C" "$v" $i)
    if [ -n "${FORZAR:-}" ] || [ ! -f "$f" ]; then
      t0=$(date +%s)
      "$B" -b --python tools/blender/ubicacion.py -- --encuadre "$v" --cuadro $i --n $n --spp "$SPP" --pct "$PCT" --salida "$f" \
        > "$C/render-$v-$i.log" 2>&1 || { echo "$v/$i falló (ver $C/render-$v-$i.log)"; exit 1; }
      echo "$v/f-$i: $(( $(date +%s) - t0 )) s"
    fi
    i=$((i + 1))
  done
  if [ -n "${FORZAR:-}" ] || [ ! -f "$C/$v/fijo.png" ]; then
    t0=$(date +%s)
    "$B" -b --python tools/blender/ubicacion.py -- --encuadre "$v" --t 1 --spp "$FIJO_SPP" --pct "$PCT" \
      --salida "$C/$v/fijo.png" > "$C/render-$v-fijo.log" 2>&1 || { echo "$v/fijo falló"; exit 1; }
    echo "$v/fijo: $(( $(date +%s) - t0 )) s"
  fi
done
