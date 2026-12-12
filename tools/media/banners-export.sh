#!/bin/bash
# Exporta la secuencia de banners de la home (WebP con alfa, cwebp de libwebp):
#
#   banners-export.sh <carpeta-png> <carpeta-salida> <d|m> [q=50] [paso=1] [ancho=nativo]
#
# Toma <carpeta-png>/f-NNN.png (RGBA, de tools/blender/banners.py) de cada <paso>-ésimo fotograma (m usa paso 2: 108
# fotogramas) y los escribe como <carpeta-salida>/f-000.webp… renumerados; actualiza <carpeta-salida>/../manifest.json
# (n, w, h, bytes del encuadre; tramos y fijos, proporcionales al paso en m). Seguro: codifica en una carpeta temporal
# junto a la salida y solo si todos los fotogramas salen bien reemplaza los .webp y el manifiesto.
#
# Alfa: el alfa con pérdida de libwebp (-alpha_q < 100) cuantiza a pocos niveles elegidos por k-medias y la sombra
# suave de la mesa (y el hielo desenfocado) salía en anillos duros. En su lugar, antes de codificar (numpy, con el
# Python que trae Blender): reduce al ancho final con alfa premultiplicado (ffmpeg, lanczos), < 2 % -> 0 y > 98 % -> 1,
# cuantiza el alfa a NIVELES fijos (más densos abajo, donde viven las sombras) con tramado Bayer 4x4 donde el alfa es
# un degradado suave (gradiente < SUAVE por píxel) y al nivel más cercano en lo demás; borra el RGB bajo alfa 0. cwebp
# guarda ese alfa sin pérdida (paleta de pocos niveles: pesa poco y no hace bandas). RGB: -q, -sns 80, -m 6, -sharp_yuv.
# El número de fotogramas y los tramos se leen de tools/blender/banners.py (N_FOTOGRAMAS, TRAMOS; otro archivo con
# BANNERS_PY), no se repiten aquí. FIJOS (fotogramas de d, uno dentro de cada tramo: los reposos de movimiento reducido,
# p. ej. "30,80,160,212"): si no se da, se conservan los del manifiesto (una exportación de m no deshace los de una de
# d); sin manifiesto, 30,80,160,212. NIVELES, SUAVE y BLENDER_PY se cambian con variables de entorno.
# PARCIAL=a-b (fotogramas de la escena, a múltiplo del paso): solo re-codifica esos (salida f-<f/paso>.webp, con los
# mismos ajustes), reemplaza solo esos archivos y en el manifiesto solo cambia "bytes" de ese encuadre (n, w, h, tramos y
# fijos quedan; la secuencia publicada puede tener menos tramos que banners.py, p. ej. 3 tramos / 162 fotogramas).
set -euo pipefail
[ $# -ge 3 ] || { echo "uso: $0 <carpeta-png> <carpeta-salida> <d|m> [q] [paso] [ancho]" >&2; exit 2; }
ENT="$1"; SAL="$2"; ENC="$3"; Q="${4:-50}"; PASO="${5:-1}"; ANCHO="${6:-0}"
FIJOS="${FIJOS:-}"
PARCIAL="${PARCIAL:-}"
ESCENA="${BANNERS_PY:-$(cd "$(dirname "$0")/../blender" && pwd)/banners.py}"
NIVELES="${NIVELES:-0,10,22,36,54,78,110,150,200,255}"
SUAVE="${SUAVE:-8}"
BPY="${BLENDER_PY:-$(ls /Applications/Blender.app/Contents/Resources/*/python/bin/python3.* 2>/dev/null | head -1)}"
command -v cwebp >/dev/null || { echo "falta cwebp (brew install webp)" >&2; exit 1; }
command -v ffmpeg >/dev/null || { echo "falta ffmpeg" >&2; exit 1; }
[ -x "$BPY" ] && "$BPY" -I -c "import numpy" 2>/dev/null || { echo "falta un python con numpy (BLENDER_PY)" >&2; exit 1; }
case "$ENC" in d|m) ;; *) echo "encuadre: d o m" >&2; exit 2 ;; esac
# N_FOTOGRAMAS y TRAMOS de la escena (literales: se leen con ast, sin importar bpy).
LEE='import ast, json, sys
v = {}
for n in ast.parse(open(sys.argv[1], encoding="utf-8").read()).body:
    if isinstance(n, ast.Assign) and len(n.targets) == 1 and getattr(n.targets[0], "id", None) in ("N_FOTOGRAMAS", "TRAMOS"):
        v[n.targets[0].id] = ast.literal_eval(n.value)
print(v["N_FOTOGRAMAS"], json.dumps({str(k): list(t) for k, t in v["TRAMOS"].items()}, separators=(",", ":")))'
LEIDO="$(python3 -I -c "$LEE" "$ESCENA")"
NFOT="${LEIDO%% *}"; TRAMOS="${LEIDO#* }"
[ -n "$NFOT" ] && [ -n "$TRAMOS" ] || { echo "no se pudieron leer N_FOTOGRAMAS y TRAMOS de $ESCENA" >&2; exit 1; }
mkdir -p "$SAL"
SAL="$(cd "$SAL" && pwd)"
TMP="$(mktemp -d "$SAL.tmp.XXXXXX")"
trap 'rm -rf "$TMP"' EXIT
cat > "$TMP/alfa.py" <<'PY'
import sys, subprocess, numpy as np
ent, sal, ancho, niveles, suave = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4], float(sys.argv[5])
NIV = np.array([int(x) for x in niveles.split(",")], np.float32)
p = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height",
                    "-of", "csv=p=0", ent], capture_output=True, text=True, check=True)
w0, h0 = map(int, p.stdout.strip().split(","))
w, h = (ancho, round(h0 * ancho / w0)) if ancho else (w0, h0)
vf = "format=rgba" + (f",premultiply=inplace=1,scale={w}:{h}:flags=lanczos,unpremultiply=inplace=1" if w != w0 else "")
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", ent, "-vf", vf, "-f", "rawvideo", "-pix_fmt", "rgba", "-"],
                     capture_output=True, check=True).stdout
px = np.frombuffer(raw, np.uint8).reshape(h, w, 4).copy()
a = np.clip((px[..., 3].astype(np.float32) - 5) * 255 / 246, 0, 255)
pad = np.pad(a, 1, mode="edge")
g = np.maximum(np.abs(pad[1:-1, 2:] - pad[1:-1, :-2]), np.abs(pad[2:, 1:-1] - pad[:-2, 1:-1]))
tramar = (g < suave) & (a > 0) & (a < 250)
B = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]], np.float32) / 16 + 1 / 32
umbral = np.tile(B, (h // 4 + 1, w // 4 + 1))[:h, :w]
i = np.clip(np.searchsorted(NIV, a, side="right") - 1, 0, len(NIV) - 2)
lo, hi = NIV[i], NIV[i + 1]
fr = (a - lo) / np.maximum(hi - lo, 1e-6)
a = np.where(tramar, np.where(fr > umbral, hi, lo), np.where(fr > 0.5, hi, lo))
px[..., 3] = a.astype(np.uint8)
px[px[..., 3] == 0, :3] = 0
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", f"{w}x{h}", "-i", "-",
                "-frames:v", "1", sal], input=px.tobytes(), check=True)
PY
if [ -n "$PARCIAL" ]; then
  P0="${PARCIAL%-*}"; P1="${PARCIAL#*-}"
  [ $((P0 % PASO)) -eq 0 ] && [ "$P0" -le "$P1" ] || { echo "PARCIAL=a-b con a múltiplo del paso ($PASO)" >&2; exit 2; }
  LISTA="$(seq "$P0" "$PASO" "$P1")"
else
  LISTA="$(seq 0 "$PASO" $((NFOT - 1)))"
fi
for f in $LISTA; do
  i=$((f / PASO))
  src="$(printf "%s/f-%03d.png" "$ENT" "$f")"
  [ -f "$src" ] || { echo "falta $src" >&2; exit 1; }
  "$BPY" -I "$TMP/alfa.py" "$src" "$TMP/p.png" "$ANCHO" "$NIVELES" "$SUAVE"
  cwebp -quiet -q "$Q" -sns 80 -alpha_q 100 -alpha_filter best -m 6 -sharp_yuv "$TMP/p.png" \
    -o "$(printf "%s/f-%03d.webp" "$TMP" "$i")"
done
rm -f "$TMP/p.png" "$TMP/alfa.py"
if [ -n "$PARCIAL" ]; then
  python3 - "$TMP" "$SAL" "$ENC" <<'PY'
import json, os, sys, glob
tmp, sal, enc = sys.argv[1:4]
mf = os.path.join(os.path.dirname(sal), "manifest.json")
m = json.load(open(mf))
nuevos = {os.path.basename(x): x for x in sorted(glob.glob(os.path.join(tmp, "f-*.webp")))}


def lienzo(p):
    b = open(p, "rb").read(30)
    assert b[:4] == b"RIFF" and b[8:12] == b"WEBP" and b[12:16] == b"VP8X", p
    return 1 + int.from_bytes(b[24:27], "little"), 1 + int.from_bytes(b[27:30], "little")


for nom, p in nuevos.items():
    assert int(nom[2:5]) < m[enc]["n"], f"{nom} fuera de la secuencia publicada ({m[enc]['n']})"
    assert lienzo(p) == (m[enc]["w"], m[enc]["h"]), f"{nom}: {lienzo(p)} != {m[enc]['w']}x{m[enc]['h']}"
todos = [os.path.join(sal, f"f-{k:03d}.webp") for k in range(m[enc]["n"])]
assert all(os.path.exists(x) for x in todos), "a la secuencia publicada le faltan fotogramas"
tamano = lambda x: os.path.getsize(nuevos.get(os.path.basename(x), x))
antes, tot = m[enc]["bytes"], sum(tamano(x) for x in todos)
m[enc]["bytes"] = tot
json.dump(m, open(os.path.join(tmp, "manifest.json"), "w"), indent=2)
print(f"{enc}: {len(nuevos)} fotogramas re-codificados, {antes} -> {tot} bytes, "
      f"fotograma 0 {tamano(todos[0])} bytes, primera pasada (cada 4º) {sum(tamano(x) for x in todos[::4])} bytes")
PY
  mv "$TMP"/f-*.webp "$SAL"/
  mv "$TMP/manifest.json" "$(dirname "$SAL")/manifest.json"
  exit 0
fi
python3 - "$TMP" "$SAL" "$ENC" "$PASO" "$Q" "$FIJOS" "$NFOT" "$TRAMOS" <<'PY'
import json, os, sys, glob
tmp, sal, enc, paso, q, fijos = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), sys.argv[5], sys.argv[6]
nfot, T = int(sys.argv[7]), json.loads(sys.argv[8])
fr = sorted(glob.glob(os.path.join(tmp, "f-*.webp")))
assert len(fr) == len(range(0, nfot, paso)), f"{len(fr)} fotogramas, se esperaban {len(range(0, nfot, paso))}"


def lienzo(p):                      # VP8X (cwebp lo escribe siempre con alfa): ancho-1 y alto-1 en 24 bits
    b = open(p, "rb").read(30)
    assert b[:4] == b"RIFF" and b[8:12] == b"WEBP" and b[12:16] == b"VP8X", p
    return 1 + int.from_bytes(b[24:27], "little"), 1 + int.from_bytes(b[27:30], "little")


w, h = lienzo(fr[0])
assert all(lienzo(x) == (w, h) for x in fr)
tot = sum(os.path.getsize(x) for x in fr)
first = sum(os.path.getsize(x) for x in fr[::4])
mf = os.path.join(os.path.dirname(sal), "manifest.json")
m = json.load(open(mf)) if os.path.exists(mf) else {}
m[enc] = {"n": len(fr), "w": w, "h": h, "bytes": tot}
if fijos:
    F = dict(zip(sorted(T), (int(x) for x in fijos.split(","))))
elif "fijos" in m:                  # sin FIJOS: los del manifiesto (no deshace los de una exportación anterior)
    F = {k: int(v) for k, v in m["fijos"].items()}
else:
    F = dict(zip(sorted(T), (30, 80, 160, 212)))
assert sorted(F) == sorted(T), f"un fijo por tramo: {F}"
for k, v in F.items():
    assert T[k][0] <= v <= T[k][1], f"fijo {k}={v} fuera de su tramo {T[k]}"
m["tramos"] = T
m["fijos"] = F
if enc == "m":
    m["tramos_m"] = {k: [a // paso, b // paso] for k, (a, b) in T.items()}
    m["fijos_m"] = {k: v // paso for k, v in F.items()}
orden = ["d", "tramos", "fijos", "m", "tramos_m", "fijos_m"]
m = {k: m[k] for k in orden if k in m} | {k: v for k, v in m.items() if k not in orden}
json.dump(m, open(os.path.join(tmp, "manifest.json"), "w"), indent=2)
print(f"{enc}: {len(fr)} fotogramas {w}x{h}, {tot} bytes, primera pasada (cada 4º) {first} bytes, "
      f"fotograma 0 {os.path.getsize(fr[0])} bytes, máximo {max(os.path.getsize(x) for x in fr)} bytes, q{q}")
PY
# todo salió bien: reemplaza los fotogramas y el manifiesto
rm -f "$SAL"/f-*.webp
mv "$TMP"/f-*.webp "$SAL"/
mv "$TMP/manifest.json" "$(dirname "$SAL")/manifest.json"
