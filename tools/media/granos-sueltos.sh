#!/usr/bin/env bash
# Granos sueltos de Brunch privados (assets/img/granos-sueltos/grano-1…4.webp): cuatro ángulos de un solo grano, sacados
# de los fotogramas del "grano portal" (T2) del render de la intro de la home (tools/blender/granos.py), que ya están en
# tools/media/crudo/granos/d/ (RGBA 1280x720, gitignored). No se renderiza nada nuevo ni se llama a ningún servicio.
#   1. Quita la sombra (el shadow catcher deja una sombra semitransparente abajo a la derecha): alfa < 215 → 0, rampa
#      hasta 250 (el borde del grano es opaco, así que solo se va la sombra y queda un borde limpio).
#   2. Recorta a la caja del alfa (cropdetect) y exporta a 200 px de ancho, WebP con alfa (q 80, alpha_q 85): 2-3 KB.
# Uso: tools/media/granos-sueltos.sh [carpeta de fotogramas]   (por defecto tools/media/crudo/granos/d)
set -euo pipefail
cd "$(dirname "$0")/../.."
FUENTE="${1:-tools/media/crudo/granos/d}"
TMP="tools/media/crudo/granos-sueltos"
SALIDA="ny-workcafe/assets/img/granos-sueltos"
mkdir -p "$TMP" "$SALIDA"
i=1
# 054: de frente, la ranura recta; 060 y 064: inclinado, la ranura en diagonal; 058: de espaldas (lado curvo).
for n in 054 060 064 058; do
  ffmpeg -loglevel error -y -i "$FUENTE/f-$n.png" \
    -vf "format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='clip((alpha(X,Y)-215)*255/35,0,255)'" "$TMP/t-$n.png"
  caja=$(ffmpeg -i "$TMP/t-$n.png" -vf "alphaextract,cropdetect=limit=0.05:round=2:reset=0:skip=0" -f null - 2>&1 | grep -o "crop=[0-9:]*" | tail -1)
  ffmpeg -loglevel error -y -i "$TMP/t-$n.png" -vf "$caja" "$TMP/c-$n.png"
  cwebp -quiet -q 80 -alpha_q 85 -m 6 -resize 200 0 "$TMP/c-$n.png" -o "$SALIDA/grano-$i.webp"
  echo "grano-$i.webp ← f-$n.png ($caja) $(wc -c < "$SALIDA/grano-$i.webp") bytes"
  i=$((i + 1))
done
