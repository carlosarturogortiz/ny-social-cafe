#!/usr/bin/env bash
# Uso: exportar.sh <crudo> <nombre>  -> assets/img/v2/<nombre>-{640,1280,1920}.webp (calidad 78)
# Si GRADE está definido (lo usa color.sh) se aplica como filtro previo de ffmpeg.
set -euo pipefail
[ $# -eq 2 ] || { echo "uso: $0 <crudo> <nombre>" >&2; exit 2; }
AQUI="$(cd "$(dirname "$0")" && pwd)"
RAIZ="$(cd "$AQUI/../.." && pwd)"
OUT="$RAIZ/ny-workcafe/assets/img/v2"
mkdir -p "$OUT"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
PRE="${GRADE:+$GRADE,}"
# La lista de codificadores se guarda primero: con pipefail, "ffmpeg | grep -q" puede fallar por
# SIGPIPE (grep sale al primer acierto y ffmpeg muere al seguir escribiendo).
ENCODERS="$(ffmpeg -hide_banner -encoders 2>/dev/null || true)"
for w in 640 1280 1920; do
  if grep -q libwebp <<<"$ENCODERS"; then
    ffmpeg -y -loglevel error -i "$1" -vf "${PRE}scale=${w}:-2:flags=lanczos" -c:v libwebp -quality 78 "$OUT/$2-$w.webp"
  else
    # ffmpeg sin libwebp: escala con ffmpeg y codifica con Chromium (Playwright)
    ffmpeg -y -loglevel error -i "$1" -vf "${PRE}scale=${w}:-2:flags=lanczos" "$TMP/$w.png"
    (cd "$RAIZ" && node "$AQUI/png2webp.cjs" "$TMP/$w.png" "$OUT/$2-$w.webp" 78)
  fi
done
