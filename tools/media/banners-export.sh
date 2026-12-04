#!/bin/bash
# Exporta la secuencia de banners de la home: banners-export.sh <carpeta-png> <carpeta-salida> <d|m> [calidad=70] [paso=1]
# Toma <carpeta-png>/f-NNN.png de cada <paso>-ésimo fotograma (m usa paso 2: 108 fotogramas), los codifica con
# png2webp.cjs (ffmpeg local no trae libwebp) como <carpeta-salida>/f-000.webp… renumerados, y actualiza
# <carpeta-salida>/../manifest.json (n, w, h, bytes del encuadre; tramos y fijos proporcionales al paso).
set -euo pipefail
[ $# -ge 3 ] || { echo "uso: $0 <carpeta-png> <carpeta-salida> <d|m> [calidad] [paso]" >&2; exit 2; }
ENT="$1"; SAL="$2"; ENC="$3"; Q="${4:-70}"; PASO="${5:-1}"
AQUI="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$SAL"
rm -f "$SAL"/f-*.webp
i=0
for f in $(seq 0 "$PASO" 215); do
  src="$(printf "%s/f-%03d.png" "$ENT" "$f")"
  [ -f "$src" ] || { echo "falta $src" >&2; exit 1; }
  node "$AQUI/png2webp.cjs" "$src" "$(printf "%s/f-%03d.webp" "$SAL" "$i")" "$Q"
  i=$((i+1))
done
python3 - "$SAL" "$ENC" "$PASO" "$Q" <<'PY'
import json, os, sys, glob
sal, enc, paso, q = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]
w, h = (1280, 720) if enc == "d" else (720, 1080)
fr = sorted(glob.glob(os.path.join(sal, "f-*.webp")))
tot = sum(os.path.getsize(x) for x in fr)
first = sum(os.path.getsize(x) for x in fr[::4])
mf = os.path.join(os.path.dirname(os.path.abspath(sal)), "manifest.json")
m = json.load(open(mf)) if os.path.exists(mf) else {}
m[enc] = {"n": len(fr), "w": w, "h": h, "bytes": tot}
T = {"1": [0, 53], "2": [54, 107], "3": [108, 161], "4": [162, 215]}
if enc == "d":
    m["tramos"] = T
    m.setdefault("fijos", {"1": 40, "2": 96, "3": 150, "4": 212})
else:
    m["tramos_m"] = {k: [a // paso, b // paso] for k, (a, b) in T.items()}
    m["fijos_m"] = {k: v // paso for k, v in m.get("fijos", {}).items()}
json.dump(m, open(mf, "w"), indent=2)
print(f"{enc}: {len(fr)} fotogramas, {tot} bytes, primera pasada (cada 4º) {first} bytes, q{q}")
PY
