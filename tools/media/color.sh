#!/usr/bin/env bash
# Uso: color.sh <fuente> <nombre>  -> mismo resultado que exportar.sh, solo con curvas/balance de ffmpeg
set -euo pipefail
[ $# -eq 2 ] || { echo "uso: $0 <fuente> <nombre>" >&2; exit 2; }
export GRADE="curves=all='0/0 0.25/0.23 0.5/0.52 0.75/0.78 1/1',colorbalance=rs=0.04:gs=0.01:bs=-0.05:rm=0.03:bm=-0.03"
exec "$(dirname "$0")/exportar.sh" "$1" "$2"
