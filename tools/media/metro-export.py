"""Exporta la escena del metro de la home (renders de tools/blender/metro.py) a ny-workcafe/assets/img/metro/.

Se corre con el Python de Blender (trae numpy); sin argumentos exporta las dos variantes, o solo las que se pidan:

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python tools/media/metro-export.py [-- d m]

Por variante (d = 1600x900, m = 720x1560):
  - placa.webp: todo menos el tren (la cámara no se mueve: es el fondo fijo del lienzo);
  - f-NNN.webp: la capa del tren de cada fotograma (alfa, con su sombra proyectada), RECORTADA a su caja de alfa (+2 px):
    pesa poco y ocupa poca memoria decodificada; el manifest guarda [x, y, w, h, sx, sy, tx, ty, tw, th]: la caja en
    píxeles del render, un punto opaco del tren para la sonda del primer dibujo y la caja del tren solo (sin la sombra);
  - fijo.webp: placa + el último fotograma (el tren parado): movimiento reducido y sin JS.
Y letrero.webp (el letrero de la entrada, 720 px de ancho, alfa). Escribe manifest.json con los bytes y, por variante,
"valla": la caja [x0, y0, x1, y1] (px del render) del marco de la valla de 24 oz, proyectada con la cámara de metro.py
(las pruebas comprueban que el tren no la tapa y que se ve entera).
"""
import bpy, importlib.util, json, os, subprocess, numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, "..", ".."))
CRUDO = os.path.join(RAIZ, "tools", "media", "crudo", "metro")
DEST = os.path.join(RAIZ, "ny-workcafe", "assets", "img", "metro")
N = {"d": 72, "m": 48}
CWEBP = "cwebp"
Q_PLACA = ["-q", "78", "-m", "6", "-sharp_yuv"]
Q_TREN = ["-q", "80", "-alpha_q", "85", "-m", "6", "-sharp_yuv"]


def alfa(ruta):
    im = bpy.data.images.load(ruta)
    w, h = im.size
    a = np.empty(w * h * 4, dtype=np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(h, w, 4)[::-1, :, 3], w, h   # fila 0 = arriba


def run(*a):
    subprocess.run(list(a), check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def caja_valla(v):
    """La caja del marco de la valla en px del render de la variante v (la cámara y la valla de metro.py)."""
    from bpy_extras.object_utils import world_to_camera_view
    from mathutils import Vector
    spec = importlib.util.spec_from_file_location("metro", os.path.join(RAIZ, "tools", "blender", "metro.py"))
    M = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(M)
    M.limpiar()
    cam = M.camara(v)
    bpy.context.view_layer.update()
    V = M.VALLA
    W = V["ancho"]
    H = W / M.FOTO_PROPORCION
    m = 0.35
    yf = V["y"] - 0.6 - 0.45 / 2 + 0.05
    pts = [Vector((x, yf, z)) for x in (V["x1"] + m, V["x1"] - W - m) for z in (V["z0"] - m, V["z0"] + H + m)]
    w, h = M.RES[v]
    uv = [world_to_camera_view(bpy.context.scene, cam, p) for p in pts]
    xs = [c.x * w for c in uv]
    ys = [(1 - c.y) * h for c in uv]
    return [int(min(xs)), int(min(ys)), int(round(max(xs))), int(round(max(ys)))]


def variante(v):
    src = os.path.join(CRUDO, v)
    dst = os.path.join(DEST, v)
    os.makedirs(dst, exist_ok=True)
    run(CWEBP, *Q_PLACA, os.path.join(src, "placa.png"), "-o", os.path.join(dst, "placa.webp"))
    ult = os.path.join(src, "tren", f"f-{N[v] - 1:03d}.png")
    fijo_png = os.path.join(src, "fijo.png")
    run("ffmpeg", "-loglevel", "error", "-y", "-i", os.path.join(src, "placa.png"), "-i", ult, "-filter_complex",
        "[0][1]overlay=format=auto", "-frames:v", "1", fijo_png)
    run(CWEBP, *Q_PLACA, fijo_png, "-o", os.path.join(dst, "fijo.webp"))
    cuadros, W, H = [], 0, 0
    for f in range(N[v]):
        ruta = os.path.join(src, "tren", f"f-{f:03d}.png")
        a, W, H = alfa(ruta)
        filas = np.where(a.max(axis=1) > 0.004)[0]
        cols = np.where(a.max(axis=0) > 0.004)[0]
        y0, y1 = max(0, filas[0] - 2), min(H, filas[-1] + 3)
        x0, x1 = max(0, cols[0] - 2), min(W, cols[-1] + 3)
        # punto opaco más cercano al centro de la caja (la sonda del primer dibujo)
        sub = a[y0:y1, x0:x1]
        yy, xx = np.where(sub >= 0.99)
        cy, cx = (y1 - y0) / 2, (x1 - x0) / 2
        k = int(np.argmin((yy - cy) ** 2 + (xx - cx) ** 2))
        # la caja del tren solo (alfa >= 0,9: la sombra proyectada no llega a 0,6)
        ft = np.where(a.max(axis=1) >= 0.9)[0]
        ct = np.where(a.max(axis=0) >= 0.9)[0]
        cuadros.append([int(x0), int(y0), int(x1 - x0), int(y1 - y0), int(x0 + xx[k]), int(y0 + yy[k]),
                        int(ct[0]), int(ft[0]), int(ct[-1] + 1 - ct[0]), int(ft[-1] + 1 - ft[0])])
        run(CWEBP, *Q_TREN, "-crop", str(x0), str(y0), str(x1 - x0), str(y1 - y0), ruta,
            "-o", os.path.join(dst, f"f-{f:03d}.webp"))
    tam = lambda p: os.path.getsize(os.path.join(dst, p))
    tren = [tam(f"f-{f:03d}.webp") for f in range(N[v])]
    primera = tam("placa.webp") + sum(tren[f] for f in range(0, N[v], 4)) + tren[-1]
    return {"w": W, "h": H, "n": N[v], "f": cuadros, "valla": caja_valla(v),
            "bytes": {"placa": tam("placa.webp"), "fijo": tam("fijo.webp"), "tren": sum(tren), "primera": primera,
                      "total": tam("placa.webp") + sum(tren)}}


def main():
    import sys
    os.makedirs(DEST, exist_ok=True)
    pedidas = [a for a in (sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []) if a in ("d", "m")] or ["d", "m"]
    ruta = os.path.join(DEST, "manifest.json")
    man = json.load(open(ruta)) if os.path.exists(ruta) else {}
    for v in pedidas:
        man[v] = variante(v)
    run(CWEBP, "-q", "84", "-alpha_q", "90", "-m", "6", "-sharp_yuv", "-resize", "720", "0",
        os.path.join(CRUDO, "lookdev", "letrero.png"), "-o", os.path.join(DEST, "letrero.webp"))
    with open(ruta, "w") as fh:
        json.dump(man, fh, separators=(",", ":"))
    for v in man:
        print(v, man[v]["bytes"])


main()
