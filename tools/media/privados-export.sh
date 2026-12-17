#!/usr/bin/env bash
# Brunch privados: exporta los renders de tools/blender/privados.py (gitignored, en tools/media/crudo/privados/) a
# ny-workcafe/assets/img/privados/ (WebP con alfa). No renderiza nada ni llama a ningún servicio.
#   saco-d.webp    la capa del letrero en escritorio (la región de piso de REGION_D, 423x422 = el original de la foto,
#                  con un desenfoque de 0,6 px y grano de luminancia para igualar la foto)
#   saco-m.webp    la del teléfono (480x300 -> 400 px de ancho)
#   caida-d|m.webp la caída: los 34 fotogramas recortados a su caja (caida-*/caja.json) en una tira horizontal
#   ventana-marco.webp, ventana-planta.webp (recortada a su alfa; imprime su caja en fracciones del marco para el CSS),
#   postigo-{i,d}-{frente,dorso}.webp
# 2026-12-17: el saco salió del letrero (el dueño: "quita el saco de la imagen"; el letrero pasó a crema con granos
# flotando, tools/blender/granos_crema.py + granos-crema-export.sh). saco-* y caida-* ya no se exportan salvo con SACO=1
# (por si se vuelve a él); la página no los usa y no están en el repo.
# Uso: tools/media/privados-export.sh            (SACO=1 tools/media/privados-export.sh: también el saco y la caída)
set -euo pipefail
cd "$(dirname "$0")/../.."
C=tools/media/crudo/privados
T=$C/tmp
O=ny-workcafe/assets/img/privados
mkdir -p "$T" "$O"
webp() { # entrada salida calidad [ancho]
  ffmpeg -loglevel error -y -i "$1" -vf "format=rgba${4:+,scale=$4:-1:flags=lanczos}" "$T/8bit.png"
  cwebp -quiet -q "$3" -alpha_q 90 -m 6 -sharp_yuv "$T/8bit.png" -o "$2"
  echo "$(basename "$2"): $(wc -c < "$2") bytes"
}
# --- el saco (retirado: solo con SACO=1) ---
if [ "${SACO:-0}" = 1 ]; then
# Como fotografiado en el salón: la foto del letrero (1600 px a ~2x) es más blanda y tiene grano; el render se
# desenfoca un poco y lleva un grano de luminancia fino (solo en el color: el alfa no se toca).
FOTO="gblur=sigma=0.6,format=yuva444p,noise=c0s=7:c0f=u,format=rgba"
FOTO_M="gblur=sigma=0.35,format=yuva444p,noise=c0s=5:c0f=u,format=rgba"
ffmpeg -loglevel error -y -i "$C/saco-d.png" -vf "format=rgba,$FOTO" "$T/saco-d-b.png"
webp "$T/saco-d-b.png" "$O/saco-d.webp" 82
ffmpeg -loglevel error -y -i "$C/saco-m.png" -vf "format=rgba,$FOTO_M" "$T/saco-m-b.png"
webp "$T/saco-m-b.png" "$O/saco-m.webp" 82 400
for e in d m; do
  read -r x0 y0 x1 y1 n < <(python3 -c "import json;d=json.load(open('$C/caida-$e/caja.json'));print(*d['caja'],d['n'])")
  w=$((x1 - x0)); h=$((y1 - y0))
  # la caída solo con el desenfoque (granos de 3 px: el grano no se ve y triplicaba el peso de la tira)
  # y sin el ruido de alfa 1-3 que deja el shadow catcher en CPU (77 000 píxeles que triplicaban el peso)
  grano="colorlevels=aimin=0.03,gblur=sigma=0.6"; [ "$e" = m ] && grano="colorlevels=aimin=0.03,gblur=sigma=0.35"
  ffmpeg -loglevel error -y -start_number 1 -i "$C/caida-$e/%04d.png" -vf "format=rgba,crop=$w:$h:$x0:$y0,$grano,tile=${n}x1" -frames:v 1 "$T/tira-$e.png"
  if [ "$e" = m ]; then
    # el teléfono va a 400/480 del render: la tira igual
    ffmpeg -loglevel error -y -i "$T/tira-$e.png" -vf "scale=iw*400/480:-1:flags=lanczos" "$T/tira-$e-r.png"
    mv "$T/tira-$e-r.png" "$T/tira-$e.png"
  fi
  webp "$T/tira-$e.png" "$O/caida-$e.webp" 80
done
fi
# --- la ventana ---
V=$C/ventana
webp "$V/marco.png" "$O/ventana-marco.webp" 78 840
for p in i d; do for c in frente dorso; do
  webp "$V/postigo-$p-$c.png" "$O/postigo-$p-$c.webp" 76 266
done; done
caja=$(ffmpeg -i "$V/planta.png" -vf "format=rgba,alphaextract,format=gray,cropdetect=limit=6:round=2:reset=0:skip=0" -f null - 2>&1 | grep -o "crop=[0-9:]*" | tail -1)
ffmpeg -loglevel error -y -i "$V/planta.png" -vf "$caja" "$T/planta-c.png"
read -r W H < <(ffprobe -v error -show_entries stream=width,height -of csv=p=0:s=x "$V/planta.png" | tr x ' ')
webp "$T/planta-c.png" "$O/ventana-planta.webp" 80 "$(python3 -c "c='$caja'[5:].split(':');print(round(int(c[0])*840/$W))")"
python3 -c "
c=[int(v) for v in '$caja'[5:].split(':')]; W,H=$W,$H
print('planta (CSS, fracciones del marco): left %.2f%%; top %.2f%%; width %.2f%%; height %.2f%%' % (c[2]/W*100, c[3]/H*100, c[0]/W*100, c[1]/H*100))"
echo "total: $(cat "$O"/*.webp | wc -c) bytes"
