"""Exporta el viaje en metro: tools/media/crudo/viaje/<v>/*.png -> ny-workcafe/assets/img/viaje/ (webp + viaje.json).

    /Applications/Blender.app/Contents/Resources/5.3/python/bin/python3.13 -I tools/media/viaje-export.py [d] [m]

viaje.json: dónde cae cada cosa, en fracciones del cuadro. El túnel es un solo tramo barrido, que se repite sin costura.
"""
import importlib.util, json, os, sys
import numpy as np
AQUI = os.path.dirname(os.path.abspath(__file__))
sp = importlib.util.spec_from_file_location("mesa_export", os.path.join(AQUI, "mesa-export.py")); X = importlib.util.module_from_spec(sp); sp.loader.exec_module(X)
CRUDO, DEST = os.path.join(X.RAIZ, "tools", "media", "crudo", "viaje"), os.path.join(X.RAIZ, "ny-workcafe", "assets", "img", "viaje")


def exportar(v):
    w, h = X.TAM[v]
    src, dst = os.path.join(CRUDO, v), os.path.join(DEST, v)
    os.makedirs(dst, exist_ok=True)
    man, peso = json.load(open(os.path.join(src, "manifest.json"))), {}
    lee = lambda n: X.leer(os.path.join(src, n + ".png"), w, h)
    for n, q, alfa in (("vagon", 80, True), ("estacion", 74, False), ("cafe", 76, True)):
        peso[n] = X.webp(lee(n), os.path.join(dst, n + ".webp"), q, alfa)
    a = lee("puerta"); c = X.caja(a[..., 3] > 0, 0)
    peso["puerta"] = X.webp(a[c[1]:c[3], c[0]:c[2]], os.path.join(dst, "puerta.webp"), 80); man["hojas"] = X.frac(c, w, h)
    a = X.limpia(lee("vaso")); x, y = man["vaso0"][0] * w, man["vaso0"][1] * h; r = .075 * h
    m = np.zeros(a.shape[:2], bool); m[int(y - 1.2 * r):int(y + .45 * r), int(x - .75 * r):int(x + .75 * r)] = True
    c = X.caja((a[..., 3] > 0) & m, 1); a[~m] = 0
    peso["vaso"] = X.webp(a[c[1]:c[3], c[0]:c[2]], os.path.join(dst, "vaso.webp"), 80); man["vaso"] = X.frac(c, w, h)
    x0, p = man["tunel"]; i, n = int(round(x0 * w)), int(round(p * w))
    t = lee("tunel")[:, i:i + n].astype(float); k = max(3, int(n * .42))
    t = sum(np.roll(t, d, 1) for d in range(k)) / k; t[..., 3] = 255
    peso["tunel"] = X.webp(np.clip(t * 1.25, 0, 255).astype(np.uint8), os.path.join(dst, "tunel.webp"), 60, False); man["tunel"] = round(n / w, 5)
    print(v, {k: round(b / 1024, 1) for k, b in peso.items()}, "total", round(sum(peso.values()) / 1024), "KB")
    return man


if __name__ == "__main__":
    ruta = os.path.join(DEST, "viaje.json")
    todo = json.load(open(ruta)) if os.path.exists(ruta) else {}
    for v in sys.argv[1:] or ["d", "m"]:
        todo[v] = exportar(v)
    json.dump(todo, open(ruta, "w"), separators=(",", ":"))
