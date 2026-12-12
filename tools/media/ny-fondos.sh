#!/usr/bin/env bash
# Fotos de Nueva York de fondo de la home (dueño, 2026-12-11): tonos de marca y WebP responsive en assets/img/ny/.
#   tools/media/ny-fondos.sh            (desde la raíz del repo; lee tools/media/crudo/ny/, que está en .gitignore)
#
# Las fuentes son fotos en blanco y negro (tres reescaladas en el estudio, lote 14; dumbo.avif tal cual, 937x677: nunca
# se manda a ningún servicio generativo ni se agranda). Cada foto se pasa a gris, se suaviza un poco (gblur) y se tiñe
# con un mapa de dos tonos: el gris g (0-1, con curva g^gamma) va de SOMBRA a LUZ.
#   claro (los banners, sobre el crema): SOMBRA #ddc9b4 (luminancia 0,60) -> LUZ #fbf5ec, gamma 0,75. Suave a
#     propósito: el caramelo de los títulos (#a35a2c) necesita detrás una luminancia >= 0,558 para 3:1, y el texto
#     pequeño #5b4538, >= 0,48 para 4,5:1 (tests/banners.spec.js lo mide con la foto pintada).
#   oscuro (La carta y el cierre, sobre el carbón): SOMBRA #0f0b09 -> LUZ #7d6754, gamma 1. Los velos de home.css
#     bajan lo más claro detrás del texto (tests/home.spec.js lo mide).
# Salida: <nombre>-<ancho>.webp (encuadre completo) y, para los banners, <nombre>-m-<ancho>.webp (recorte 2:3 para
# pantallas en vertical). cwebp (Homebrew), porque el ffmpeg de este Mac no tiene libwebp.
set -euo pipefail
cd "$(dirname "$0")/../.."
CRUDO=tools/media/crudo/ny
SAL=ny-workcafe/assets/img/ny
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$SAL"

CLARO="221 251 201 245 180 236 0.75"
OSCURO="15 125 11 103 9 84 1.0"

# exportar <fuente> <salida.webp> <tono> <blur> <ancho> [recorte 2:3: centro x 0-1]
exportar() {
  local src=$1 out=$2 tono=$3 blur=$4 ancho=$5 cx=${6:-}
  read -r r0 r1 g0 g1 b0 b1 ga <<<"$tono"
  local rec=""
  if [ -n "$cx" ]; then rec="crop=trunc(ih*2/3/2)*2:ih:trunc((iw-ih*2/3)*$cx/2)*2:0,"; fi
  ffmpeg -v error -y -i "$src" -vf "format=gray,gblur=sigma=$blur,${rec}scale=$ancho:-1:flags=lanczos,format=gbrp,geq=r='$r0+($r1-$r0)*pow(r(X\,Y)/255\,$ga)':g='$g0+($g1-$g0)*pow(g(X\,Y)/255\,$ga)':b='$b0+($b1-$b0)*pow(b(X\,Y)/255\,$ga)'" -frames:v 1 "$TMP/x.png"
  cwebp -quiet -q 74 -m 6 -sharp_yuv -metadata none "$TMP/x.png" -o "$out"
  printf '%-48s %s\n' "$out" "$(wc -c <"$out" | tr -d ' ') B"
}

# Banners (claros): 01 la pasarela del puente de Brooklyn, 02 el puente desde abajo, 03 Dumbo con el puente de Manhattan.
for w in 960 1600 2400; do
  exportar "$CRUDO/brooklyn-pasarela-2k.png" "$SAL/brooklyn-pasarela-$w.webp" "$CLARO" 1.2 $w
  exportar "$CRUDO/brooklyn-bajo-2k.png" "$SAL/brooklyn-bajo-$w.webp" "$CLARO" 1.2 $w
done
for w in 640 1024; do
  exportar "$CRUDO/brooklyn-pasarela-2k.png" "$SAL/brooklyn-pasarela-m-$w.webp" "$CLARO" 1.2 $w 0.5
  exportar "$CRUDO/brooklyn-bajo-2k.png" "$SAL/brooklyn-bajo-m-$w.webp" "$CLARO" 1.2 $w 0.62
done
# Dumbo: solo hasta su ancho nativo (937, y el recorte 2:3 a 450), con más suavizado.
exportar "$CRUDO/dumbo.avif" "$SAL/dumbo-937.webp" "$CLARO" 2 937
exportar "$CRUDO/dumbo.avif" "$SAL/dumbo-m-450.webp" "$CLARO" 2 450 0.5

# Oscuras: el Empire State detrás de "La carta" y la pasarela de noche detrás del cierre.
for w in 960 1600 2400; do
  exportar "$CRUDO/empire-2k.png" "$SAL/empire-$w.webp" "$OSCURO" 0.6 $w
  exportar "$CRUDO/brooklyn-pasarela-2k.png" "$SAL/brooklyn-pasarela-noche-$w.webp" "$OSCURO" 0.6 $w
done
