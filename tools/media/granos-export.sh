#!/bin/bash
# Exporta la capa de granos de la intro: granos-export.sh <carpeta-png> <carpeta-salida> <d|m> [calidad=55] [niveles=16] [saltar]
#
# <carpeta-png> = salida de `granos.py --rango 0 95 --encuadre <d|m>` (f-000.png … f-095.png RGBA + granos.json).
# Cada fotograma conservado:
#   1. ffmpeg: premultiplica, escala con lanczos a 960×540 (d) / 540×810 (m) y vuelve a alfa recta (sin halos oscuros);
#   2. alfa cuantizado a <niveles> niveles (el alfa de WebP es sin pérdida: los degradados suaves de sombras, desenfoque
#      y profundidad de campo son lo que más pesa) y color a 0 donde el alfa es 0;
#   3. png2webp.cjs (Chrome; el ffmpeg local no trae libwebp) a <calidad> -> <carpeta-salida>/f-000.webp… renumerados.
# <saltar> = tramos "a-b,c-d" (fotogramas originales) donde se conserva solo uno de cada dos (los pares): colas de las
# transiciones. d y m deben exportarse con el mismo <saltar> (los índices t1/t2 del manifest son comunes).
# Actualiza <carpeta-salida>/../manifest.json: {d|m: {n, w, h, bytes}, fps, t1, t2, impacto, fotos, camara, portal},
# todo en índices de la secuencia exportada (camara: un objeto por fotograma; portal: uno por fotograma de T2).
# Todo se codifica y comprueba en una carpeta temporal; <carpeta-salida> y el manifest solo se reemplazan al final, si
# todo salió bien (un fallo a mitad deja la secuencia anterior entera, con su manifest).
set -euo pipefail
[ $# -ge 3 ] || { echo "uso: $0 <carpeta-png> <carpeta-salida> <d|m> [calidad=55] [niveles=16] [saltar=a-b,c-d]" >&2; exit 2; }
ENT="$1"; SAL="$2"; ENC="$3"; Q="${4:-55}"; NIV="${5:-16}"; SALTAR="${6:-}"
AQUI="$(cd "$(dirname "$0")" && pwd)"
FFMPEG=$(command -v ffmpeg || echo /opt/homebrew/bin/ffmpeg)
case "$ENC" in d) W=960; H=540;; m) W=540; H=810;; *) echo "encuadre d|m" >&2; exit 2;; esac
[ -f "$ENT/granos.json" ] || { echo "falta $ENT/granos.json (lo copia granos.py --rango)" >&2; exit 1; }
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/out"
# fotogramas conservados (originales), uno por línea; los bordes de las transiciones y el impacto nunca se saltan (el
# manifest los necesita en la secuencia exportada)
python3 - "$ENT/granos.json" "$SALTAR" > "$TMP/lista" <<'PY'
import json, sys
g = json.load(open(sys.argv[1]))
tramos = [tuple(map(int, t.split("-"))) for t in sys.argv[2].split(",") if t]
fijos = {g["t1"][0], g["t1"][1], g["t2"][0], g["t2"][1], g["impacto"]}
for f in range(g["n"]):
    if any(a <= f <= b and (f - a) % 2 for a, b in tramos) and f not in fijos:
        continue
    print(f)
PY
PASO=$((256 / NIV))
i=0
while read -r f; do
  src="$(printf "%s/f-%03d.png" "$ENT" "$f")"
  [ -f "$src" ] || { echo "falta $src" >&2; exit 1; }
  tmp="$TMP/$(printf "f-%03d.png" "$i")"
  "$FFMPEG" -nostdin -v error -y -i "$src" -vf "format=rgba,premultiply=inplace=1,scale=${W}:${H}:flags=lanczos+accurate_rnd+full_chroma_int,unpremultiply=inplace=1,lut=a='min(255\,round(val/${PASO})*${PASO})',geq=r='r(X\,Y)*gt(alpha(X\,Y)\,0)':g='g(X\,Y)*gt(alpha(X\,Y)\,0)':b='b(X\,Y)*gt(alpha(X\,Y)\,0)':a='alpha(X\,Y)'" \
    -frames:v 1 -update 1 "$tmp"
  out="$(printf "%s/out/f-%03d.webp" "$TMP" "$i")"
  # Chrome a veces devuelve un lienzo en blanco (p. ej. con la GPU ocupada por Blender): se comprueba la cobertura de
  # alfa del WebP contra la del PNG y se reintenta
  ok=0
  for intento in 1 2 3 4; do
    node "$AQUI/png2webp.cjs" "$tmp" "$out" "$Q" < /dev/null
    if python3 - "$FFMPEG" "$tmp" "$out" <<'PY'
import subprocess, sys
ff, a, b = sys.argv[1:4]
def alfa(r):
    raw = subprocess.run([ff, "-v", "error", "-i", r, "-f", "rawvideo", "-pix_fmt", "rgba", "-"],
                         stdout=subprocess.PIPE, check=True).stdout
    return sum(raw[3::4]) / (len(raw) // 4) / 255
x, y = alfa(a), alfa(b)
sys.exit(0 if abs(x - y) <= 0.004 + 0.02 * x else 1)
PY
    then ok=1; break; fi
    echo "f $f: el WebP no coincide con el PNG (intento $intento), se repite" >&2
  done
  [ $ok = 1 ] || { echo "ERROR: f $f no se pudo codificar bien" >&2; exit 1; }
  i=$((i+1))
done < "$TMP/lista"
mkdir -p "$SAL"
python3 - "$SAL" "$ENC" "$W" "$H" "$Q" "$NIV" "$ENT/granos.json" "$TMP/lista" "$TMP/out" "$TMP/manifest.json" <<'PY'
import json, os, sys, glob
sal, enc, w, h, q, niv, gj, lista, nuevos, mf_tmp = sys.argv[1:11]
g = json.load(open(gj))
src = [int(x) for x in open(lista).read().split()]
idx = {f: i for i, f in enumerate(src)}
fr = sorted(glob.glob(os.path.join(nuevos, "f-*.webp")))
assert len(fr) == len(src), (len(fr), len(src))
tot = sum(os.path.getsize(x) for x in fr)
first = sum(os.path.getsize(x) for x in fr[::4])
mf = os.path.join(os.path.dirname(os.path.abspath(sal)), "manifest.json")
m = json.load(open(mf)) if os.path.exists(mf) else {}
t1 = [idx[g["t1"][0]], idx[g["t1"][1]]]
t2 = [idx[g["t2"][0]], idx[g["t2"][1]]]
for k, v in (("t1", t1), ("t2", t2), ("impacto", idx[g["impacto"]])):
    if k in m and m[k] != v:
        sys.exit(f"{k} del manifest ({m[k]}) no coincide con este export ({v}): exporta d y m con el mismo 'saltar'")
m[enc] = {"n": len(fr), "w": int(w), "h": int(h), "bytes": tot}
m["fps"] = g["fps"]
m["t1"], m["t2"], m["impacto"] = t1, t2, idx[g["impacto"]]
nombres = {1: "cafe6", 2: "cafe2", 3: "cafe5"}
m.setdefault("fotos", {})[enc] = {str(n): g["fotos"][nom][enc]["object_position"] for n, nom in nombres.items()}
m.setdefault("camara", {})[enc] = [g["camara"][enc][f] for f in src]
m.setdefault("portal", {})[enc] = [g["portal"][enc][f - g["t2"][0]] for f in src if f >= g["t2"][0]]
orden = ["d", "m", "fps", "t1", "t2", "impacto", "fotos", "camara", "portal"]
m = {k: m[k] for k in orden if k in m}
with open(mf_tmp, "w") as fh:   # el script lo mueve junto con los fotogramas, al final
    json.dump(m, fh, separators=(",", ":"))
print(f"{enc}: {len(fr)} fotogramas ({w}x{h}), {tot} bytes, primera pasada (cada 4º) {first} bytes, q{q}, alfa {niv} niveles")
print("conservados:", ",".join(map(str, src)))
PY
# Todo bien: se reemplaza la secuencia y luego el manifest.
MF="$(cd "$SAL/.." && pwd)/manifest.json"
rm -f "$SAL"/f-*.webp
mv "$TMP"/out/f-*.webp "$SAL"/
mv "$TMP/manifest.json" "$MF"
