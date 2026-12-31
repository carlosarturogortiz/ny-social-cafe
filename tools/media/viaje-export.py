"""Exporta el viaje en metro: tools/media/crudo/viaje/<v>/*.png -> ny-workcafe/assets/img/viaje/ (webp + viaje.json).

    /Applications/Blender.app/Contents/Resources/5.3/python/bin/python3.13 -I tools/media/viaje-export.py [d] [m]

viaje.json: dónde cae cada cosa, en fracciones del cuadro. El túnel es un solo tramo barrido, que se repite sin costura.
"""
import importlib.util, json, os, sys
import numpy as np
AQUI = os.path.dirname(os.path.abspath(__file__))
sp = importlib.util.spec_from_file_location("mesa_export", os.path.join(AQUI, "mesa-export.py")); X = importlib.util.module_from_spec(sp); sp.loader.exec_module(X)
CRUDO, DEST = os.path.join(X.RAIZ, "tools", "media", "crudo", "viaje"), os.path.join(X.RAIZ, "ny-workcafe", "assets", "img", "viaje")


NY = os.environ.get("CRUDO_NY") or os.path.join(X.RAIZ, "tools", "media", "crudo", "ny")
# Fotos de la casa (en blanco y negro) que se ven por la ventana o en el vagón: solo se tiñen aquí, en este Mac.
# recorte: x, y, ancho, alto en fracciones de la foto
VISTAS = {"dumbo": ("dumbo.avif", (0, .045, 1, .443)), "empire": ("empire-2k.png", (0, .035, 1, .477))}
CUADROS = {"mural": ("brooklyn-pasarela-2k.png", (.13, .1, .74, .81), (760, 465)), "aviso-puente": ("brooklyn-bajo-2k.png", (.42, .16, .5, .33), (360, 133)),
           "aviso-empire": ("empire-2k.png", (.22, .03, .5, .275), (360, 133))}
ATARDECER = ((0, "#1b1016"), (.22, "#432630"), (.42, "#84463f"), (.62, "#cf7848"), (.8, "#f6b06a"), (1, "#ffe3b3"))
SEPIA = ((0, "#1f1510"), (.5, "#8a6446"), (1, "#f6ecdf"))


def tenir(ruta, rec, tam, mapa, cielo=False):
    w, h = tam
    x, y, a, b = rec
    r = X.subprocess.run(["ffmpeg", "-v", "error", "-i", ruta, "-vf", f"crop=iw*{a}:ih*{b}:iw*{x}:ih*{y},scale={w}:{h}:flags=lanczos,format=gray",
                          "-frames:v", "1", "-f", "rawvideo", "-"], check=True, capture_output=True).stdout
    g = np.frombuffer(r, np.uint8).reshape(h, w) / 255.0
    lo, hi = np.percentile(g, (1, 99)); g = np.clip((g - lo) / (hi - lo), 0, 1) ** .85
    rgb = lambda c: np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], float)
    ps, cs = [p for p, _ in mapa], np.array([rgb(c) for _, c in mapa])
    o = np.stack([np.interp(g, ps, cs[:, i]) for i in range(3)], -1)
    if cielo:                                                   # arriba, el violeta del panorama
        t = np.clip(1 - np.linspace(0, 1.9, h), 0, 1)[:, None, None] * .55
        o = o * (1 - t) + o * (rgb("#a85f86") / 255 * 1.15) * t
    return np.dstack([np.clip(o, 0, 255), np.full((h, w), 255.0)]).astype(np.uint8)


def comunes():
    peso = {}
    for n, (f, rec) in VISTAS.items():
        peso[n] = X.webp(tenir(os.path.join(NY, f), rec, (1125, 360), ATARDECER, True), os.path.join(DEST, n + ".webp"), 54, False)
    for n, (f, rec, tam) in CUADROS.items():
        peso[n] = X.webp(tenir(os.path.join(NY, f), rec, tam, SEPIA), os.path.join(DEST, n + ".webp"), 54, False)
    src = os.path.join(CRUDO, "m")
    a = X.leer(os.path.join(src, "panorama.png"), 4680, 360); peso["panorama"] = X.webp(a, os.path.join(DEST, "panorama.webp"), 66, False)
    a = X.leer(os.path.join(src, "vigas.png"), 558, 360); peso["vigas"] = X.webp(a, os.path.join(DEST, "vigas.webp"), 72)
    f = a.astype(float); f[..., :3] *= f[..., 3:] / 255; k = 200   # a toda marcha son un velo parejo: que no parpadeen
    f = sum(np.roll(f, d, 1) for d in range(k)) / k; f[..., :3] /= np.maximum(f[..., 3:], 1) / 255
    peso["vigas-b"] = X.webp(np.clip(f, 0, 255).astype(np.uint8)[:, ::1], os.path.join(DEST, "vigas-b.webp"), 50)
    print("comunes", {k: round(b / 1024, 1) for k, b in peso.items()}, "total", round(sum(peso.values()) / 1024), "KB")


def sombra(huella, w, h):
    """La sombra de contacto de un portavasos: su huella en la banca, difuminada."""
    yy, xx = np.mgrid[:h, :w]; ps = [(x * w, y * h + .004 * h) for x, y in huella]
    lado = [(b[0] - a[0]) * (yy - a[1]) - (b[1] - a[1]) * (xx - a[0]) for a, b in zip(ps, ps[1:] + ps[:1])]
    m = np.all([l <= 0 for l in lado], 0) | np.all([l >= 0 for l in lado], 0); m = m.astype(float); k = int(.012 * h) | 1
    g = 2 * k; m = np.pad(m, g)                                    # con margen: que no dé la vuelta por el otro borde
    for _ in range(3):
        for eje in (0, 1): m = sum(np.roll(m, d - k // 2, eje) for d in range(k)) / k
    return m[g:-g, g:-g] * .62


def vasos(lee, man, w, h, ruta):
    """Portavasos y vasos, cada uno recortado, en una sola lámina. Cada uno: dónde va en el cuadro y dónde está en la lámina."""
    piezas = []
    for q in range(4):
        a = X.limpia(lee(f"porta-{q}"))
        for s in (0, 1):
            if q == 3 and s: continue                              # con 25 invitados, el último portavasos es solo el de la izquierda
            f = a.astype(float); f[:, corte(man, w):] *= s; f[:, :corte(man, w)] *= 1 - s
            al, so = f[..., 3] / 255, sombra(man["portas"][q * 2 + s], w, h); t0 = int(man["tubos"][s] * w)
            if s: so[:, :t0 + 1] = 0                               # no mancha la baranda, que va por delante
            else: so[:, t0:] = 0
            t = al + so * (1 - al)
            f[..., :3] *= (al / np.maximum(t, 1e-6))[..., None]; f[..., :3] += np.array([28, 12, 6]) * ((so * (1 - al)) / np.maximum(t, 1e-6))[..., None]
            f[..., 3] = t * 255; piezas.append(("p", q * 2 + s, f))
    for k in range(25):
        a = X.limpia(lee(f"vaso-{k // 2}")).copy(); c = corte(man, w)
        if k % 2: a[:, :c] = 0
        else: a[:, c:] = 0
        piezas.append(("v", k, a))
    x = y = alto = 0; W, puestos = 640, []
    for t, k, a in piezas:
        a = np.clip(a, 0, 255).astype(np.uint8); a[a[..., 3] < 5] = 0
        c = X.caja(a[..., 3] > 0, 1); z = a[c[1]:c[3], c[0]:c[2]]; H_, W_ = z.shape[:2]
        if x + W_ > W: x, y, alto = 0, y + alto + 2, 0
        puestos.append((t, c, x, y, z)); x += W_ + 2; alto = max(alto, H_)
    H = y + alto; lam = np.zeros((H, W, 4), np.uint8); man["portas"], man["vasos"] = [], []; man.pop("tubos")
    for t, c, x, y, z in puestos:
        H_, W_ = z.shape[:2]; lam[y:y + H_, x:x + W_] = z
        # dónde va + background-size y background-position (en %)
        man["portas" if t == "p" else "vasos"].append([round(n, 5) for n in X.frac(c, w, h)] + [round(n, 3) for n in (100 * W / W_, 100 * H / H_, 100 * x / (W - W_), 100 * y / (H - H_))])
    return X.webp(lam, ruta, 82)


corte = lambda man, w: int(man["eje"] * w)


def exportar(v):
    w, h = X.TAM[v]
    src, dst = os.path.join(CRUDO, v), os.path.join(DEST, v)
    os.makedirs(dst, exist_ok=True)
    man, peso = json.load(open(os.path.join(src, "manifest.json"))), {}
    lee = lambda n: X.leer(os.path.join(src, n + ".png"), w, h)
    for n, q, alfa in (("vagon", 80, True), ("estacion", 74, False), ("cafe", 76, True), ("aire", 74, True)):
        peso[n] = X.webp(lee(n), os.path.join(dst, n + ".webp"), q, alfa)
    a = lee("puerta"); c = X.caja(a[..., 3] > 0, 0)
    peso["puerta"] = X.webp(a[c[1]:c[3], c[0]:c[2]], os.path.join(dst, "puerta.webp"), 80); man["hojas"] = X.frac(c, w, h)
    peso["vasos"] = vasos(lee, man, w, h, os.path.join(dst, "vasos.webp"))
    x0, p = man["tunel"]; i, n = int(round(x0 * w)), int(round(p * w))
    t = lee("tunel")[:, i:i + n].astype(float); k = max(3, int(n * .42))
    t = sum(np.roll(t, d, 1) for d in range(k)) / k; t[..., 3] = 255
    peso["tunel"] = X.webp(np.clip(t * 1.25, 0, 255).astype(np.uint8), os.path.join(dst, "tunel.webp"), 60, False); man["tunel"] = round(n / w, 5)
    print(v, {k: round(b / 1024, 1) for k, b in peso.items()}, "total", round(sum(peso.values()) / 1024), "KB")
    return man


if __name__ == "__main__":
    ruta = os.path.join(DEST, "viaje.json")
    todo = json.load(open(ruta)) if os.path.exists(ruta) else {}
    comunes()
    for v in sys.argv[1:] or ["d", "m"]:
        todo[v] = exportar(v)
    json.dump(todo, open(ruta, "w"), separators=(",", ":"))
