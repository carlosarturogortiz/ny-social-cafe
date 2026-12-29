"""Del aire a la esquina (home, "Te esperamos en la Calle 22 # 23-23"): exporta la secuencia de tools/blender/ubicacion.py
a ny-workcafe/assets/img/ubicacion/{d,m}/ y escribe el manifest con la proyección de las etiquetas por fotograma.

Se corre con un Python con numpy (el de Blender) y usa ffmpeg y cwebp; no renderiza nada ni llama a ningún servicio:

    BPY=$(ls /Applications/Blender.app/Contents/Resources/*/python/bin/python3.* | head -1)
    "$BPY" -I tools/media/ubicacion-export.py [d m]

Por variante (d: render 1920x1080; m: render 1080x1920):
  - f-NNN.webp: los fotogramas de la bajada, reducidos (SALIDA) y algo más comprimidos (se ven pasar);
  - fijo.webp: el plano final nítido (FIJO): el final de la secuencia, movimiento reducido y sin JS;
  - manifest.json: {v: {n, w, h, fijo: [w, h], anclas: [{clave: [x, y, visible]}, ...]}} (x, y en 0..1 del cuadro;
    visible = dentro del cuadro: la etiqueta es una píldora encima de la escena, así que no se oculta si un edificio tapa el punto).
Los fotogramas van pequeños y comprimidos (se ven pasar, en 0,8 pantallas); el fijo es el que se mira y va nítido.
Imprime los bytes de cada variante.
"""
import json, os, subprocess, sys

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, "..", ".."))
sys.path.insert(0, os.path.join(RAIZ, "tools", "blender"))
import ubicacion_camino as CAM
CRUDO = os.path.join(os.environ.get("CRUDO") or os.path.join(RAIZ, "tools", "media", "crudo", "ubicacion"))
DEST = os.path.join(RAIZ, "ny-workcafe", "assets", "img", "ubicacion")
SALIDA = {"d": (960, 540), "m": (432, 768)}
FIJO = {"d": (1600, 900), "m": (900, 1600)}
Q = {"d": 30, "m": 28}
Q_FIJO = {"d": 66, "m": 72}


def webp(src, dst, w, h, q):
    tmp = dst + ".png"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-vf", f"scale={w}:{h}:flags=lanczos", "-pix_fmt", "rgb24",
                    tmp], check=True)
    subprocess.run(["cwebp", "-quiet", "-q", str(q), "-m", "6", "-sharp_yuv", "-af", tmp, "-o", dst], check=True)
    os.remove(tmp)
    return os.path.getsize(dst)


def exportar(v):
    src = os.path.join(CRUDO, v)
    cuadros = sorted(f for f in os.listdir(src) if f.startswith("f-") and f.endswith(".png"))
    if not cuadros:
        raise SystemExit(f"no hay fotogramas en {src}")
    dst = os.path.join(DEST, v)
    os.makedirs(dst, exist_ok=True)
    for f in os.listdir(dst):
        if f.endswith(".webp"):
            os.remove(os.path.join(dst, f))
    total = 0
    anclas, cam = [], []
    w, h = SALIDA[v]
    for i, f in enumerate(cuadros):
        total += webp(os.path.join(src, f), os.path.join(dst, f"f-{i:03d}.webp"), w, h, Q[v])
        with open(os.path.join(src, f[:-4] + ".json")) as fh:
            j = json.load(fh)
        a = j["anclas"]
        (px, py, pz), rumbo, inc, lente = j["cam"]
        cam.append([round(px, 2), round(py, 2), round(pz, 2), round(rumbo, 5), round(inc, 5), round(lente, 3)])
        anclas.append({k: [x["x"], x["y"], int(x["visible"])] for k, x in a.items()})
    fw, fh_ = FIJO[v]
    fijo = webp(os.path.join(src, "fijo.png"), os.path.join(dst, "fijo.webp"), fw, fh_, Q_FIJO[v])
    with open(os.path.join(src, "fijo.json")) as fh:
        af = json.load(fh)["anclas"]
    print(f"{v}: {len(cuadros)} fotogramas {total / 1024:.1f} KB (media {total / len(cuadros) / 1024:.1f}), fijo {fijo / 1024:.1f} KB,"
          f" total {(total + fijo) / 1024:.1f} KB")
    return {"n": len(cuadros), "w": w, "h": h, "fijo": [fw, fh_], "sensor": CAM.SENSOR[v], "cam": cam, "anclas": anclas,
            "anclas_fijo": {k: [x["x"], x["y"], int(x["visible"])] for k, x in af.items()}}


def main(vs):
    ruta = os.path.join(DEST, "manifest.json")
    man = {}
    if os.path.exists(ruta):
        with open(ruta) as f:
            man = json.load(f)
    for v in vs:
        man[v] = exportar(v)
    with open(ruta, "w") as f:
        json.dump(man, f, separators=(",", ":"))
    print("manifest:", os.path.getsize(ruta), "B")


if __name__ == "__main__":
    main(sys.argv[1:] or ["d", "m"])
