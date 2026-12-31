"""NY WORKCAFE — brunch-privados.html, "Nuestro espacio": Entrar al café (2026-12-30).

De cada foto REAL del local (las originales; nada generado: el hero-bg de v2 es una versión retocada con IA y no se usa)
saca, por variante (d horizontal, m para pantallas verticales), en ny-workcafe/assets/img/recorrido/<variante>/:
  K.webp        la toma (recorte y un poco de calidez para que las cinco parezcan de la misma hora)
  K-fondo.webp  la misma toma sin lo que está cerca, rellenada con lo de alrededor (borrosa: solo asoma detrás de un borde)
  K-prof.webp   dos mapas de cercanía lado a lado (claro = cerca): el de la toma y el del fondo
y manifest.json. La profundidad la mide en este Mac el modelo de Apple DepthAnythingV2SmallF16 (Apache 2.0, 50 MB, no va
en el repo): https://huggingface.co/apple/coreml-depth-anything-v2-small. Mide distancias; no crea ni cambia imágenes.

  swiftc -O -sdk <SDK del compilador> tools/media/profundidad.swift -o <carpeta>/prof
  PROF=<carpeta>/prof MODELO=<carpeta>/DA.mlpackage TMP_R=<carpeta temporal> \
    /Applications/Blender.app/Contents/Resources/5.3/python/bin/python3.13 -I tools/media/recorrido-export.py
"""
import json, os, subprocess, sys
import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(os.path.dirname(AQUI))
IMG = os.path.join(RAIZ, 'ny-workcafe/assets/img')
SAL = os.path.join(IMG, 'recorrido')
TMP = os.environ['TMP_R']
# (foto, recorte x y ancho alto en px de la original, ancho de salida, calidad, ganancia RGB)
CALIDO = (1.05, 1.0, 0.90)
NOCHE = (1.08, 0.985, 0.82)
TOMAS = {
    'd': [
        ('hero-bg', (0, 10, 1600, 1067), 1600, 66, NOCHE),
        ('cafe2', (0, 60, 4032, 2688), 1680, 48, CALIDO),
        ('cafe3', (0, 0, 4032, 2688), 1680, 54, CALIDO),
        ('cafe6', (820, 1600, 1900, 1267), 1680, 60, CALIDO),
        ('cafe5', (0, 820, 3024, 2016), 1500, 60, (1.02, 1.0, 0.96)),
    ],
    'm': [
        ('hero-bg', (380, 0, 1086, 1086), 1086, 66, NOCHE),
        ('cafe2', (1008, 0, 3024, 3024), 1120, 44, CALIDO),
        ('cafe3', (500, 0, 2800, 3024), 1080, 48, CALIDO),
        ('cafe6', (847, 1330, 2177, 2400), 1080, 54, CALIDO),
        ('cafe5', (0, 0, 3024, 4032), 1000, 58, (1.02, 1.0, 0.96)),
    ],
}
RADIO = 22      # px (del mapa, 512 de ancho): hasta dónde hacia adentro de un objeto cercano se rellena el fondo
SALTO = 0.055   # diferencia de cercanía que cuenta como borde


def correr(*a, **k):
    return subprocess.run([str(x) for x in a], check=True, **k)


def fuente(n):
    """La original: en el disco o, si falta, la de git."""
    p = os.path.join(IMG, n + '.webp')
    if os.path.exists(p):
        return p
    p = os.path.join(TMP, n + '.webp')
    with open(p, 'wb') as f:
        correr('git', '-C', RAIZ, 'show', f'HEAD:ny-workcafe/assets/img/{n}.webp', stdout=f)
    return p


def leer(p, w, h, canales=3):
    r = correr('ffmpeg', '-v', 'error', '-i', p, '-vf', f'scale={w}:{h}:flags=area', '-f', 'rawvideo', '-pix_fmt',
               'rgb24' if canales == 3 else 'gray', '-', stdout=subprocess.PIPE).stdout
    a = np.frombuffer(r, np.uint8).reshape(h, w, -1).astype(np.float32) / 255
    return a if canales == 3 else a[..., 0]


def escribir(p, a, q):
    a = np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8)
    if a.ndim == 2:
        a = np.repeat(a[..., None], 3, 2)
    t = os.path.join(TMP, os.path.basename(p) + '.ppm')
    with open(t, 'wb') as f:
        f.write(b'P6\n%d %d\n255\n' % (a.shape[1], a.shape[0]) + a.tobytes())
    correr('cwebp', '-quiet', '-m', '6', '-q', q, t, '-o', p)


def filtro(a, r, f):
    """Mínimo o máximo en un cuadrado de radio r."""
    for eje in (0, 1):
        b = np.pad(a, [(r, r) if e == eje else (0, 0) for e in (0, 1)], mode='edge')
        a = f.reduce([np.roll(b, -k, eje) for k in range(2 * r + 1)])
        a = np.take(a, range(a.shape[eje] - 2 * r), eje)
    return a


def alisar(D, r=6, s=0.03, veces=2):
    """Alisa la cercanía sin tocar los bordes (bilateral): sin esto, las líneas rectas ondulan al avanzar la cámara."""
    for _ in range(veces):
        P = np.pad(D, r, mode='edge'); num = np.zeros_like(D); den = np.zeros_like(D)
        for dy in range(-r, r + 1, 2):
            for dx in range(-r, r + 1, 2):
                V = P[r + dy:r + dy + D.shape[0], r + dx:r + dx + D.shape[1]]
                w = np.exp(-(dx * dx + dy * dy) / (r * r) - ((V - D) / s) ** 2)
                num += V * w; den += w
        D = num / den
    return D


def rellenar(a, m):
    """Rellena a donde m es 0 con lo de alrededor (pirámide: promedia hacia arriba y completa hacia abajo)."""
    h, w = m.shape
    if min(h, w) <= 2:
        s = m.sum()
        media = (a * m[..., None]).sum((0, 1)) / max(s, 1e-6)
        return a * m[..., None] + media * (1 - m[..., None])
    H, W = (h + 1) // 2 * 2, (w + 1) // 2 * 2
    pa = np.pad(a * m[..., None], ((0, H - h), (0, W - w), (0, 0)), mode='edge')
    pm = np.pad(m, ((0, H - h), (0, W - w)), mode='edge')
    sa = pa.reshape(H // 2, 2, W // 2, 2, -1).sum((1, 3))
    sm = pm.reshape(H // 2, 2, W // 2, 2).sum((1, 3))
    baja = rellenar(sa / np.maximum(sm, 1e-6)[..., None], np.minimum(sm, 1))
    # subir con interpolación bilineal
    y = np.clip((np.arange(h) + .5) / 2 - .5, 0, H // 2 - 1); x = np.clip((np.arange(w) + .5) / 2 - .5, 0, W // 2 - 1)
    y0, x0 = y.astype(int), x.astype(int)
    y1, x1 = np.minimum(y0 + 1, H // 2 - 1), np.minimum(x0 + 1, W // 2 - 1)
    fy, fx = (y - y0)[:, None, None], (x - x0)[None, :, None]
    sube = (baja[y0][:, x0] * (1 - fx) + baja[y0][:, x1] * fx) * (1 - fy) + (baja[y1][:, x0] * (1 - fx) + baja[y1][:, x1] * fx) * fy
    return a * m[..., None] + sube * (1 - m[..., None])


def main():
    trabajos, pares = [], []
    for v, ts in TOMAS.items():
        os.makedirs(os.path.join(SAL, v), exist_ok=True)
        for k, (n, (x, y, w, h), ancho, q, g) in enumerate(ts, 1):
            alto = round(ancho * h / w / 2) * 2
            png = os.path.join(TMP, f'{v}-{k}.png')
            correr('ffmpeg', '-v', 'error', '-y', '-i', fuente(n), '-vf',
                   f'crop={w}:{h}:{x}:{y},scale={ancho}:{alto}:flags=lanczos,colorchannelmixer=rr={g[0]}:gg={g[1]}:bb={g[2]}', png)
            pares += [png, os.path.join(TMP, f'{v}-{k}.bin')]
            trabajos.append((v, k, png, ancho, alto, q))
    correr(os.environ['PROF'], os.environ['MODELO'], *pares, stdout=subprocess.DEVNULL)
    man = {'d': [], 'm': []}
    for v, k, png, ancho, alto, q in trabajos:
        b = open(os.path.join(TMP, f'{v}-{k}.bin'), 'rb').read()
        i = b.index(b'\n'); pw, ph = map(int, b[:i].split())
        D = np.frombuffer(b[i + 1:], np.float32).reshape(ph, pw).copy()
        # a la proporción de la toma, 512 en el lado de ancho
        w = 512; h = round(w * alto / ancho / 2) * 2
        yi = np.clip(((np.arange(h) + .5) * ph / h - .5).round().astype(int), 0, ph - 1)
        xi = np.clip(((np.arange(w) + .5) * pw / w - .5).round().astype(int), 0, pw - 1)
        D = D[yi][:, xi]
        lo, hi = np.percentile(D, 0.5), np.percentile(D, 99.7)
        D = np.clip((D - lo) / (hi - lo), 0, 1)
        # el fondo: sin lo que sobresale hacia la cámara a menos de RADIO de un borde
        cerca = (D - filtro(D, RADIO, np.minimum)) > SALTO + 0.10 * D
        cerca = filtro(cerca.astype(np.float32), 4, np.maximum)
        foto = leer(png, w, h)
        fondo = rellenar(foto, 1 - cerca)
        Df = rellenar(D[..., None], 1 - cerca)[..., 0]
        # el objeto se lleva un filo de lo que lo rodea: el corte de la malla cae fuera de él
        Dt = alisar(filtro(D, 5, np.maximum))
        base = os.path.join(SAL, v, str(k))
        correr('cwebp', '-quiet', '-m', '6', '-q', q, png, '-o', base + '.webp')
        escribir(base + '-fondo.webp', fondo, 50)
        doble = np.concatenate([Dt, np.minimum(Df, Dt)], 1)
        escribir(base + '-prof.webp', doble, 82)
        man[v].append({'w': ancho, 'h': alto, 'pw': w, 'ph': h, 'media': round(float(doble.mean()) * 255, 1)})
        escribir(os.path.join(TMP, f'ver-{v}-{k}.webp'), np.concatenate([foto, fondo, np.repeat(Dt[..., None], 3, 2)], 1), 80)
    with open(os.path.join(SAL, 'manifest.json'), 'w') as f:
        json.dump(man, f, separators=(',', ':'))
    for v in man:
        t = sum(os.path.getsize(os.path.join(SAL, v, x)) for x in os.listdir(os.path.join(SAL, v)))
        print(v, round(t / 1024), 'KB', {x: round(os.path.getsize(os.path.join(SAL, v, x)) / 1024) for x in sorted(os.listdir(os.path.join(SAL, v)))})


main()
