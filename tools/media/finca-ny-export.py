"""De la finca a NY (home, "Brunch y eventos privados"): exporta las capas de tools/blender/finca_ny.py a
ny-workcafe/assets/img/finca-ny/{d,m}/.

Se corre con un Python con numpy (el de Blender) y usa ffmpeg y cwebp; no renderiza nada ni llama a ningún servicio:

    BPY=$(ls /Applications/Blender.app/Contents/Resources/*/python/bin/python3.* | head -1)
    "$BPY" -I tools/media/finca-ny-export.py [d m]

Por variante (d: render 2400x1000 -> 1920x800; m: render 1000x1250 -> 780x975):
  - el mismo retoque a las tres capas (saturación, contraste y el punto negro: AgX deja la tarde algo lavada);
  - profundidad: solo el fondo (cordillera, skyline) apenas desenfocado; el medio y la taza, nítidos;
  - fondo.webp (opaco, el cuadro entero), medio.webp y taza.webp (alfa, recortadas a su caja de alfa + 2 px);
  - fijo.webp: las tres compuestas (movimiento reducido y sin JS).
Imprime las cajas en % del cuadro (van al CSS de index.html: --x, --y, --w, --h de cada capa) y las deja en
tools/media/crudo/finca-ny/cajas.json; deja también el compuesto a resolución completa (crudo/finca-ny/<v>/completo-final.png).
"""
import json, os, subprocess, sys
import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, "..", ".."))
CRUDO = os.path.join(RAIZ, "tools", "media", "crudo", "finca-ny")
DEST = os.path.join(RAIZ, "ny-workcafe", "assets", "img", "finca-ny")
SALIDA = {"d": (1920, 800), "m": (780, 975)}
BLUR = {"fondo": 1.6, "medio": 0.0, "taza": 0.0}       # sigma en px del render: solo lo lejano, lo cercano nítido
SAT, CONTRASTE, NEGRO = 1.1, 1.08, 0.018                 # NEGRO: el punto negro (los oscuros vuelven a ser oscuros)
Q = {"fondo": ["-q", "72"], "medio": ["-q", "72", "-alpha_q", "80"], "taza": ["-q", "80", "-alpha_q", "88"],
     "fijo": ["-q", "72"]}


def leer(ruta):
    w, h = map(int, subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height",
                                    "-of", "csv=p=0", ruta], capture_output=True, text=True, check=True).stdout.strip().split(","))
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", ruta, "-f", "rawvideo", "-pix_fmt", "rgba64le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint16).reshape(h, w, 4).astype(np.float32) / 65535.0


def escribir(img, ruta, w=None, h=None):
    h0, w0 = img.shape[:2]
    a = (np.clip(img, 0, 1) * 65535 + 0.5).astype(np.uint16)
    vf = ["-vf", f"scale={w}:{h}:flags=lanczos"] if w else []
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgba64le", "-s", f"{w0}x{h0}", "-i", "-",
                    *vf, "-pix_fmt", "rgba", ruta], input=a.tobytes(), check=True)


def a_lineal(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def a_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def retoque(rgb):
    """Saturación alrededor de la luma y una S suave (en sRGB, como un ajuste de color)."""
    l = (rgb * np.array([0.2126, 0.7152, 0.0722], np.float32)).sum(-1, keepdims=True)
    rgb = l + (rgb - l) * SAT
    rgb = 0.5 + (rgb - 0.5) * CONTRASTE
    rgb = (rgb - NEGRO) / (1 - NEGRO)
    return np.clip(rgb, 0, 1)


def desenfoque(img, sigma):
    """Gauss aproximado con tres cajas (sumas acumuladas), separable, sobre RGBA premultiplicado."""
    if sigma <= 0:
        return img
    r = max(1, int(round(sigma * 0.95)))
    out = img.copy()
    for eje in (0, 1):
        for _ in range(3):
            pad = [(0, 0)] * 3
            pad[eje] = (r + 1, r)
            p = np.pad(out, pad, mode="edge")
            c = np.cumsum(p, axis=eje, dtype=np.float64)
            n = out.shape[eje]
            sl_a = [slice(None)] * 3
            sl_b = [slice(None)] * 3
            sl_a[eje] = slice(2 * r + 1, 2 * r + 1 + n)
            sl_b[eje] = slice(0, n)
            out = ((c[tuple(sl_a)] - c[tuple(sl_b)]) / (2 * r + 1)).astype(np.float32)
    return out


def capa(v, nombre):
    img = leer(os.path.join(CRUDO, v, nombre + ".png"))
    a = img[..., 3:4] if nombre != "fondo" else np.ones_like(img[..., :1])
    rgb = retoque(img[..., :3])
    pm = np.concatenate([a_lineal(rgb) * a, a], -1)
    pm = desenfoque(pm, BLUR[nombre])
    return pm          # lineal, premultiplicado


def a_straight_srgb(pm):
    a = pm[..., 3:4]
    rgb = np.where(a > 1e-4, pm[..., :3] / np.maximum(a, 1e-4), 0)
    return np.concatenate([a_srgb(rgb), a], -1)


def caja_alfa(a, umbral=2 / 255):
    ys, xs = np.where(a > umbral)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def exportar(v):
    W, H = SALIDA[v]
    d = os.path.join(DEST, v)
    tmp = os.path.join(CRUDO, v, "tmp")
    os.makedirs(d, exist_ok=True)
    os.makedirs(tmp, exist_ok=True)
    capas = {n: capa(v, n) for n in ("fondo", "medio", "taza")}
    h0, w0 = capas["fondo"].shape[:2]
    # compuesto (fijo): fondo, medio encima, taza encima (premultiplicado, lineal)
    comp = capas["fondo"].copy()
    for n in ("medio", "taza"):
        c = capas[n]
        comp = c + comp * (1 - c[..., 3:4])
    comp[..., 3] = 1
    escribir(a_straight_srgb(comp), os.path.join(CRUDO, v, "completo-final.png"))
    cajas = {}
    for n, pm in list(capas.items()) + [("fijo", comp)]:
        img = a_straight_srgb(pm)
        ruta = os.path.join(tmp, n + ".png")
        escribir(img, ruta, W, H)
        args = []
        if n in ("medio", "taza"):
            # la caja de alfa en el tamaño de salida (+2 px)
            a = pm[..., 3]
            x0, y0, x1, y1 = caja_alfa(a)
            sx, sy = W / w0, H / h0
            x0, y0 = max(0, int(x0 * sx) - 2), max(0, int(y0 * sy) - 2)
            x1, y1 = min(W, int(np.ceil(x1 * sx)) + 2), min(H, int(np.ceil(y1 * sy)) + 2)
            args = ["-crop", str(x0), str(y0), str(x1 - x0), str(y1 - y0), "-exact"]
            cajas[n] = {"x": round(100 * x0 / W, 3), "y": round(100 * y0 / H, 3), "w": round(100 * (x1 - x0) / W, 3),
                        "h": round(100 * (y1 - y0) / H, 3), "px": [x0, y0, x1 - x0, y1 - y0]}
        subprocess.run(["cwebp", "-quiet", *Q[n], "-m", "6", "-sharp_yuv", *args, ruta, "-o", os.path.join(d, n + ".webp")],
                       check=True)
    tam = {n: os.path.getsize(os.path.join(d, n + ".webp")) for n in ("fondo", "medio", "taza", "fijo")}
    print(v, json.dumps(cajas), json.dumps(tam), "capas:", tam["fondo"] + tam["medio"] + tam["taza"])
    return {"w": W, "h": H, "cajas": cajas, "bytes": tam}


if __name__ == "__main__":
    vs = [a for a in sys.argv[1:] if a in ("d", "m")] or ["d", "m"]
    ruta = os.path.join(CRUDO, "cajas.json")
    datos = json.load(open(ruta)) if os.path.exists(ruta) else {}
    for v in vs:
        datos[v] = exportar(v)
    json.dump(datos, open(ruta, "w"), indent=1)
