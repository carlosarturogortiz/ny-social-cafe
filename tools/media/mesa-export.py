"""Exporta "La mesa se sirve": tools/media/crudo/mesa/<v>/*.png -> ny-workcafe/assets/img/mesa/ (webp + mesa.json).

    /Applications/Blender.app/Contents/Resources/5.3/python/bin/python3.13 -I tools/media/mesa-export.py [d] [m]

(El Python de Blender: trae numpy.) Cada capa se recorta a lo que pinta; mesa.json guarda dónde va, en fracciones del
cuadro. Los 25 puestos salen de una sola imagen: el render "indice" dice de qué puesto es cada píxel (las sombras van al
puesto más cercano) y cada puesto se empaca en un atlas.
"""
import json, os, subprocess, sys
import numpy as np

RAIZ = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
CRUDO = os.environ.get("CRUDO") or os.path.join(RAIZ, "tools", "media", "crudo", "mesa")
DEST = os.path.join(RAIZ, "ny-workcafe", "assets", "img", "mesa")
TAM = {"d": (1600, 900), "m": (900, 900)}
TIPOS = ("cumple", "negocios", "taller", "corporativo", "networking", "lanzamiento", "otro")
PAQUETES = ("basico", "medio", "full")
Q = {"base": 68, "luces": 40, "capa": 62}
N = 25


def leer(ruta, w, h, filtro="lanczos"):
    b = subprocess.run(["ffmpeg", "-v", "error", "-i", ruta, "-vf", f"format=rgba,scale={w}:{h}:flags={filtro}", "-f", "rawvideo",
                        "-pix_fmt", "rgba", "-"], check=True, capture_output=True).stdout
    return np.frombuffer(b, np.uint8).reshape(h, w, 4).copy()


def webp(a, dst, q, alfa=True):
    h, w = a.shape[:2]
    tmp = dst + ".png"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", f"{w}x{h}", "-i", "-",
                    "-pix_fmt", "rgba" if alfa else "rgb24", tmp], input=a.tobytes(), check=True)
    subprocess.run(["cwebp", "-quiet", "-q", str(q), "-alpha_q", "70", "-m", "6", "-sharp_yuv", "-af", tmp, "-o", dst], check=True)
    os.remove(tmp)
    return os.path.getsize(dst)


def caja(m, margen=2):
    ys, xs = np.where(m.any(1))[0], np.where(m.any(0))[0]
    h, w = m.shape
    return max(0, xs[0] - margen), max(0, ys[0] - margen), min(w, xs[-1] + 1 + margen), min(h, ys[-1] + 1 + margen)


def limpia(a):
    """Quita el velo casi invisible y las motas sueltas del receptor de sombra (se verían encima de las capas de atrás)."""
    a[a[..., 3] < 7] = 0
    r = 4
    s = np.pad(a[..., 3].astype(np.int64), ((r + 1, r), (r + 1, r))).cumsum(0).cumsum(1)
    n = 2 * r + 1
    media = (s[n:, n:] - s[:-n, n:] - s[n:, :-n] + s[:-n, :-n]) / (n * n)
    a[(media < 9) & (a[..., 3] < 200)] = 0
    return a


def frac(c, w, h):
    x0, y0, x1, y1 = (int(v) for v in c)
    return [round(x0 / w, 5), round(y0 / h, 5), round((x1 - x0) / w, 5), round((y1 - y0) / h, 5)]


def puestos(src, dst, w, h):
    a = limpia(leer(os.path.join(src, "puestos.png"), w, h))
    r = leer(os.path.join(src, "indice.png"), w, h, "neighbor")
    k = np.rint(r[..., 0] / 9.0).astype(np.int16)
    k[(r[..., 3] < 128) | (np.abs(r[..., 0] - k * 9) > 1) | (k > N)] = 0
    vistos = sorted(set(np.unique(k)) - {0})
    if len(vistos) != N:
        raise SystemExit(f"el índice trae {len(vistos)} puestos, no {N}: {vistos}")
    # Las sombras y los bordes, al puesto vecino; solo alrededor de él y desvaneciéndose (las motas lejanas se van).
    vivo, alcance = a[..., 3] > 0, max(24, h // 13)
    paso = np.where(k > 0, 0, alcance).astype(np.int16)
    for n in range(1, alcance):
        antes = k.copy()                        # los cuatro lados a la vez: la sombra cae hacia la cámara, nunca es del puesto de adelante
        lados = ((0, 1), (0, 1), (1, 1), (1, -1), (0, -1)) if n < 2 else ((0, 1),) if n % 3 else ((0, 1), (1, 1), (1, -1))
        for eje, d in lados:
            v = np.roll(antes, d, eje)
            nuevo = vivo & (k == 0) & (v > 0)
            k[nuevo], paso[nuevo] = v[nuevo], n
    a[..., 3] = (a[..., 3] * np.clip(1.6 * (1 - paso / alcance), 0, 1)).astype(np.uint8)
    a[paso >= 2, :3] = 0                        # lejos del borde solo hay sombra: sin los destellos del filo de oro
    vivo = a[..., 3] > 3
    piezas = []
    for i in range(1, N + 1):
        m = vivo & (k == i)
        c = caja(m, 1)
        s = a[c[1]:c[3], c[0]:c[2]].copy()
        s[~m[c[1]:c[3], c[0]:c[2]]] = 0
        piezas.append((i - 1, c, s))
    ancho = max(900 if w > 1000 else 640, max(p[2].shape[1] for p in piezas) + 2)
    x = y = fila = 0
    pos = {}
    for i, c, s in sorted(piezas, key=lambda p: -p[2].shape[0]):
        hh, ww = s.shape[:2]
        if x + ww + 2 > ancho:
            x, y, fila = 0, y + fila + 2, 0
        pos[i] = (x, y); x += ww + 2; fila = max(fila, hh)
    atlas = np.zeros((y + fila, ancho, 4), np.uint8)
    lista = []
    for i, c, s in piezas:
        px, py = pos[i]
        atlas[py:py + s.shape[0], px:px + s.shape[1]] = s
        lista.append({"en": frac(c, w, h), "de": [px, py, int(s.shape[1]), int(s.shape[0])]})
    b = webp(atlas, os.path.join(dst, "puestos.webp"), Q["capa"])
    return {"atlas": [int(ancho), int(atlas.shape[0])], "lista": lista}, b


def exportar(v):
    w, h = TAM[v]
    src, dst = os.path.join(CRUDO, v), os.path.join(DEST, v)
    os.makedirs(dst, exist_ok=True)
    for f in os.listdir(dst):
        if f.endswith(".webp"):
            os.remove(os.path.join(dst, f))
    man = json.load(open(os.path.join(src, "manifest.json")))
    pesos = {"base": webp(leer(os.path.join(src, "base.png"), w, h), os.path.join(dst, "base.webp"), Q["base"], False),
             "luces": webp(leer(os.path.join(src, "luces.png"), w // 2, h // 2), os.path.join(dst, "luces.webp"), Q["luces"], False)}
    man["puestos"], pesos["puestos"] = puestos(src, dst, w, h)
    man["capas"] = {}
    for n in [f"tipo-{t}-{p}" for t in TIPOS for p in ("lados", "centro")] + [f"paquete-{k}-{p}" for k in PAQUETES for p in ("lejos", "cerca")]:
        a = limpia(leer(os.path.join(src, n + ".png"), w, h))
        if not a[..., 3].any():
            continue
        c = caja(a[..., 3] > 0)
        pesos[n] = webp(a[c[1]:c[3], c[0]:c[2]], os.path.join(dst, n + ".webp"), Q["capa"])
        man["capas"][n] = frac(c, w, h)
    print(v, {k: round(b / 1024) for k, b in pesos.items()}, "total", round(sum(pesos.values()) / 1024), "KB")
    return man


if __name__ == "__main__":
    ruta = os.path.join(DEST, "mesa.json")
    todo = json.load(open(ruta)) if os.path.exists(ruta) else {}
    for v in sys.argv[1:] or ["d", "m"]:
        todo[v] = exportar(v)
    json.dump(todo, open(ruta, "w"), separators=(",", ":"))
