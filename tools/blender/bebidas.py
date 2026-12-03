"""Bebidas NY Workcafe: el vaso de la home (latte.py) como base de todas las bebidas de la carta.

Una bebida por proceso (Metal tumba Blender en el tercer render de una misma sesión):

    Blender -b --python tools/blender/bebidas.py -- --producto "Latte Frío"
    Blender -b --python tools/blender/bebidas.py -- --muestra        # imprime los 6 nombres de la muestra
    Blender -b --python tools/blender/bebidas.py -- --lista          # imprime todos los productos y su base

Flags: --producto NOMBRE (data-product exacto, o el slug), --salida CARPETA, --prueba PCT SPP (borrador),
--guardar (guarda bebida.blend junto al render).
Salida: tools/media/crudo/bebidas/<slug>.png, 1200x1500, fondo transparente + sombra (shadow catcher).

Reutiliza de latte.py (sin tocarlo): materiales (PET, hielo realista con burbujas y fracturas, pitillo, sticker,
espresso, leche), constructores del vaso, el hielo, las luces de producto y la cámara (lente 70 mm).
Datos: bebidas.json (ver README). Unidades en metros.
"""
import bpy, bmesh, math, os, sys, json, time, random
from mathutils import Vector, Euler
import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import latte as L

RAIZ = L.RAIZ
JSON = os.path.join(AQUI, "bebidas.json")
SALIDA = os.path.join(RAIZ, "tools", "media", "crudo", "bebidas")
ANCHO_PX, ALTO_PX = 1200, 1500
CREMA_WEB = "#ecdfcc"          # el fondo de la carta: el vidrio refracta este crema y la sombra se compone encima
MUESTRA = ["Latte Frío", "Frappé de Café", "Cappuccino", "Espresso", "Jugo Maracuyá en Agua", "Soda Fresa"]
SENSOR = 36.0                  # el sensor cubre el lado mayor (alto en 4:5)
LENTE = 70

lin, nodo, material, ajustar, objeto, coleccion, enum = L.lin, L.nodo, L.material, L.ajustar, L.objeto, L.coleccion, L.enum


# --- datos -------------------------------------------------------------------------------------
def cargar():
    with open(JSON, encoding="utf8") as f:
        return json.load(f)


def buscar(nombre):
    datos = cargar()
    if nombre in datos:
        return nombre, datos[nombre]
    for k, v in datos.items():
        if v["slug"] == nombre or k.casefold() == nombre.casefold():
            return k, v
    raise SystemExit(f"Producto no encontrado: {nombre!r} (usa --lista)")


def extra(prod, clave, defecto=None):
    """extras es una lista de 'clave' o 'clave:valor'."""
    for e in prod.get("extras", []):
        k, _, v = e.partition(":")
        if k == clave:
            return v if v else True
    return defecto


# --- utilidades de material -------------------------------------------------------------------
def absorcion_desde_color(hexa, largo=0.08):
    """(color, densidad) de un volumen absorbente que, tras 'largo' metros, deja pasar 'hexa'."""
    c = np.clip(np.array(lin(hexa)[:3]), 1e-4, 0.999)
    sigma = -np.log(c) / largo
    dens = float(sigma.max())
    return tuple(float(x) for x in (1 - sigma / dens)) + (1.0,), dens


def mat_liquido_traslucido(nombre, hexa, turbio=0.0, largo=0.08, ior=1.33, sombra=0.55):
    """Líquido transparente teñido (jugo de agua, soda, té): absorción por color + algo de dispersión
    (turbidez) para que no parezca vidrio de color."""
    m, nt, b = material(nombre)
    ajustar(b, color=(1, 1, 1, 1), rough=0.02, ior=ior, trans=1.0)
    out = nodo(m, "OUTPUT_MATERIAL")
    col, dens = absorcion_desde_color(hexa, largo)
    ab = nt.nodes.new("ShaderNodeVolumeAbsorption")
    ab.inputs["Color"].default_value = col
    ab.inputs["Density"].default_value = dens
    if turbio > 0:
        sc = nt.nodes.new("ShaderNodeVolumeScatter")
        c2 = np.array(lin(hexa)[:3]) ** 0.8
        sc.inputs["Color"].default_value = tuple(float(x) for x in c2) + (1.0,)
        sc.inputs["Density"].default_value = turbio
        sc.inputs["Anisotropy"].default_value = 0.3
        ad = nt.nodes.new("ShaderNodeAddShader")
        nt.links.new(ab.outputs[0], ad.inputs[0])
        nt.links.new(sc.outputs[0], ad.inputs[1])
        nt.links.new(ad.outputs[0], out.inputs["Volume"])
    else:
        nt.links.new(ab.outputs[0], out.inputs["Volume"])
    L.sombra_suave(m, b, sombra)
    return m


def mat_liquido_opaco(base, nombre, capas, transparencia=None, pitillo=False):
    """Copia del latte aprobado (latte_capas: SSS, vetas, entrevé hielo y pitillo) con otras paradas de color.
    capas = [{'pos':0..1,'color':'#hex'}] de abajo (0) a arriba (1) del nivel NIVEL_LLENO."""
    m = base.copy()
    m.name = nombre
    nt = m.node_tree
    rampa = next(n for n in nt.nodes if n.type == "VALTORGB")
    cr = rampa.color_ramp
    while len(cr.elements) > 1:
        cr.elements.remove(cr.elements[-1])
    cr.elements[0].position, cr.elements[0].color = capas[0]["pos"], lin(capas[0]["color"])
    for c in capas[1:]:
        e = cr.elements.new(c["pos"])
        e.color = lin(c["color"])
    if transparencia is not None:
        for n in nt.nodes:
            if n.type == "MATH" and n.operation == "MULTIPLY" and abs(n.inputs[1].default_value - L.LATTE_TRANSPARENCIA) < 1e-6:
                n.inputs[1].default_value = transparencia
    nt.nodes["pit_on"].outputs[0].default_value = 1.0 if pitillo else 0.0
    return m


def mat_ceramica():
    m, nt, b = material("ceramica")
    ajustar(b, color=lin("#f7f4ee"), rough=0.10, ior=1.5, coat=0.6, coat_rough=0.03, spec=0.5,
            sss=0.08, sss_escala=0.002)
    return m


def mat_espuma(nombre, hexa, rough=0.38, sss=0.45):
    m, nt, b = material(nombre)
    ajustar(b, color=lin(hexa), rough=rough, sss=sss, sss_escala=0.004, sss_radio=(1.0, 0.8, 0.6), ior=1.35, coat=0.2, coat_rough=0.1)
    return m


# --- arte de la superficie (café caliente) ---------------------------------------------------
def _smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def _rgb(h):
    h = h.lstrip("#")
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


def _borrosa(a, n=5):
    for _ in range(n):
        a = (a + np.roll(a, 1, 0) + np.roll(a, -1, 0) + np.roll(a, 1, 1) + np.roll(a, -1, 1)) / 5
    return a


def _ruido(N, celda, rnd):
    """Ruido de valor suave (interpolación bilineal de una malla aleatoria)."""
    g = rnd.rand(N // celda + 3, N // celda + 3).astype(np.float32)
    idx = np.arange(N, dtype=np.float32) / celda
    i0 = idx.astype(int)
    f = idx - i0
    f = f * f * (3 - 2 * f)
    fila = g[i0][:, None, :] * (1 - f)[:, None, None] + g[i0 + 1][:, None, :] * f[:, None, None]
    fila = fila[:, 0, :]
    return fila[:, i0] * (1 - f)[None, :] + fila[:, i0 + 1] * f[None, :]


def imagen_arte(nombre, tipo, centro, borde, espuma="#f3e6d2", N=768, semilla=3):
    """Superficie de una taza vista desde arriba (sRGB): degradé centro->borde y dibujo orgánico de espuma.
    tipo: ninguno | tulipan (rosetta) | corazon | mancha | crema (espresso) | cacao | canela."""
    rnd = np.random.RandomState(semilla)
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    x = xx / (N - 1) * 2 - 1
    y = yy / (N - 1) * 2 - 1            # +y = hacia el fondo de la imagen (lejos de cámara)
    r = np.hypot(x, y)
    ang = np.arctan2(y, x)
    # deformación orgánica: ondulación grande + media + fina (bordes irregulares, no geométricos)
    n1, n2, n3, n4 = (_ruido(N, c, rnd) - 0.5 for c in (150, 150, 38, 38))
    wx = x + 0.055 * n1 + 0.022 * n3 + 0.008 * np.sin(17 * y + 0.4)
    wy = y + 0.055 * n2 + 0.022 * n4 + 0.008 * np.sin(6.0 * x + 0.2)
    c0, c1, cE = _rgb(centro), _rgb(borde), _rgb(espuma)
    t = _smooth(r, 0.30, 1.0)[..., None]
    img = c0 * (1 - t) + c1 * t
    forma = np.zeros_like(x)
    if tipo == "tulipan":                    # rosetta: hojas en arco desiguales, hilo central sinuoso
        tt = (wy + 0.58) / 1.14
        ok = (tt > 0) & (tt < 1)
        w = 0.47 * np.abs(np.sin(np.pi * np.clip(tt, 0, 1) ** 0.72)) ** 0.85 + 1e-3
        rel = np.abs(wx) / w
        env = (1 - _smooth(rel, 0.80, 1.0)) * ok
        fase = (wy + 0.22 * rel ** 1.4 + 0.10 * n3) / 0.122
        rayas = _smooth(np.sin(2 * np.pi * fase), -0.75, 0.15)
        forma = env * rayas
        hilo = (1 - _smooth(np.abs(wx + 0.020 * np.sin(11 * wy + 1) + 0.02 * n1), 0.007, 0.024)) * _smooth(tt, 0.02, 0.12)
        forma = forma * (1 - 0.85 * hilo)
    elif tipo == "corazon":                  # corazón dentro de corazón, pulso irregular
        u, v = wx / 0.50, (wy + 0.12) / 0.50
        blanco = np.zeros_like(x)
        for k, sc in enumerate((1.0, 0.72, 0.50, 0.32)):
            f = ((u / sc) ** 2 + (v / sc) ** 2 - 1) ** 3 - (u / sc) ** 2 * (v / sc) ** 3
            m = 1 - _smooth(f, -0.03, 0.07)
            blanco = blanco * (1 - m) + m * (1.0 if k % 2 == 0 else 0.0)
        forma = blanco
    elif tipo == "mancha":                   # macchiato: punto de espuma irregular
        rr = 0.30 * (1 + 0.14 * np.sin(3 * ang + 1) + 0.07 * np.sin(5 * ang + 2))
        forma = 1 - _smooth(np.hypot(wx, wy), rr * 0.70, rr)
    elif tipo == "crema":                    # espresso: crema avellana con vetas de tigre, aro oscuro, burbujitas
        pol = _ruido(N, 14, rnd)
        ri = np.clip(r * N * 0.5 * 0.35, 0, N - 1).astype(int)
        ti = np.clip((ang + np.pi) / (2 * np.pi) * (N - 1), 0, N - 1).astype(int)
        tig = pol[ri, ti]                                    # vetas radiales
        tig2 = _ruido(N, 60, rnd)[ri, ti]
        mot = _smooth(0.65 * tig + 0.35 * tig2, 0.38, 0.64)
        avell = _rgb("#c07a38")
        img = img * (1 - 0.8 * mot[..., None]) + avell * 0.8 * mot[..., None]
        oscuro = _smooth(_ruido(N, 90, rnd), 0.45, 0.7) * _smooth(r, 0.3, 0.9)
        img = img * (1 - 0.35 * oscuro[..., None]) + _rgb("#4a2410") * 0.35 * oscuro[..., None]
        aro = _smooth(r, 0.76, 0.97)[..., None]
        img = img * (1 - 0.62 * aro) + _rgb("#2a1206") * 0.62 * aro
        pts = np.zeros((N, N), np.float32)
        for _ in range(900):
            rr_, th = 0.12 + 0.85 * rnd.rand() ** 0.5, rnd.rand() * 2 * np.pi
            pts[int((rr_ * np.sin(th) + 1) / 2 * (N - 1)), int((rr_ * np.cos(th) + 1) / 2 * (N - 1))] = 1.0
        burb = np.clip(_borrosa(pts, 2) * 40, 0, 1) * (1 - _smooth(r, 0.96, 1.0))
        img = img * (1 - 0.55 * burb[..., None]) + _rgb("#d9aa6c") * 0.55 * burb[..., None]
    elif tipo in ("cacao", "canela"):        # polvo de cacao/canela, más denso al centro y a manchas
        gr = _ruido(N, 2, rnd)
        nube = _smooth(_ruido(N, 50, rnd) * 0.6 + _ruido(N, 14, rnd) * 0.4, 0.35 if tipo == "cacao" else 0.5, 0.7)
        gran = _smooth(gr, 0.30 if tipo == "cacao" else 0.62, 0.7) * nube * (1 - _smooth(r, 0.80, 0.97))
        col_ = _rgb("#9a6a42") if tipo == "cacao" else _rgb("#8b5a2b")
        img = img * (1 - 0.95 * gran[..., None]) + col_ * 0.95 * gran[..., None]
    if tipo in ("tulipan", "corazon", "mancha"):
        forma = np.clip(_borrosa(forma, 6), 0, 1)
        # espuma con micro-textura y leve sombra de relieve en el borde
        micro = (_ruido(N, 3, rnd) - 0.5) * 0.06
        borde_ = np.clip(forma * (1 - forma) * 4, 0, 1)
        cEm = cE[None, None, :] * (1 + micro[..., None]) * (1 - 0.07 * borde_[..., None])
        forma = forma[..., None]
        img = img * (1 - forma) + cEm * forma
    img = np.clip(img, 0, 1)
    out = np.ones((N, N, 4), np.float32)
    out[..., :3] = img
    im = bpy.data.images.new(nombre, N, N, alpha=False)
    im.pixels.foreach_set(out.ravel())
    im.pack()
    return im


def mat_superficie(nombre, img, brillo=0.22, sss=0.25, R=0.04, espuma=False):
    """Superficie del café: la imagen se proyecta con coordenadas de objeto (disco de radio R)."""
    m, nt, b = material(nombre)
    ajustar(b, rough=brillo, ior=1.34, sss=sss, sss_escala=0.003, sss_radio=(1.0, 0.6, 0.4), coat=0.25, coat_rough=0.08)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (0.5 / R, 0.5 / R, 1)
    mp.inputs["Location"].default_value = (0.5, 0.5, 0)
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    enum(tex, "extension", "EXTEND")
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], tex.inputs["Vector"])
    nt.links.new(tex.outputs["Color"], b.inputs["Base Color"])
    # micro-espuma: relieve fino de burbujas y brillo satinado
    ru = nt.nodes.new("ShaderNodeTexNoise")
    ru.inputs["Scale"].default_value = 1400.0 if espuma else 900.0
    ru.inputs["Detail"].default_value = 6.0
    bm_ = nt.nodes.new("ShaderNodeBump")
    bm_.inputs["Strength"].default_value = 0.22 if espuma else 0.08
    bm_.inputs["Distance"].default_value = 0.0004
    nt.links.new(tc.outputs["Object"], ru.inputs["Vector"])
    nt.links.new(ru.outputs["Fac"], bm_.inputs["Height"])
    nt.links.new(bm_.outputs["Normal"], b.inputs["Normal"])
    if espuma:
        ajustar(b, rough=0.30, sss=0.45)
    return m


def mat_te(nombre, hexa):
    """Infusión: superficie brillante y oscura, entrevé el fondo de la taza."""
    m, nt, b = material(nombre)
    ajustar(b, color=lin(hexa), rough=0.02, ior=1.33, sss=0.6, sss_escala=0.01, sss_radio=(1.0, 0.5, 0.2), coat=0.3, coat_rough=0.02)
    return m


# --- vasos ------------------------------------------------------------------------------------
def vaso_pet(col, M, hielo=True):
    """El vaso G de la home (PET, labio, sticker, pitillo y hielo realista)."""
    raiz = L.hacer_vaso("G", col, M)
    if not hielo:
        for o in list(bpy.data.collections["hielo_G"].objects):
            for h in list(o.children_recursive):
                bpy.data.objects.remove(h, do_unlink=True)
            bpy.data.objects.remove(o, do_unlink=True)
    return raiz


# --- taza de cerámica -------------------------------------------------------------------------
TAZAS = {
    "caliente": dict(h=0.062, r_top=0.0455, r_pie=0.027, g=0.0033, nivel=0.0535, asa=True, plato=0.0825, sticker=0.034),
    # Bebida XL 24 oz: vaso alto de cerámica sin plato ni asa, con el sticker NY y chantilly encima
    "xl": dict(h=0.125, r_top=0.0445, r_pie=0.031, g=0.0035, nivel=0.108, asa=False, plato=None, sticker=0.046, curva=0.9),
    "espresso": dict(h=0.037, r_top=0.0255, r_pie=0.0200, g=0.0026, nivel=0.0315, asa=True, plato=0.0555, sticker=0.018, curva=1.6),
}


def _r_ext(t, p, z):
    u = min(max((z - 0.003) / (p["h"] - 0.003), 0.0), 1.0)
    return p["r_pie"] + (p["r_top"] - p["r_pie"]) * math.sin(u * math.pi / 2) ** (0.85 if "curva" not in p else 1.0 / p["curva"])


def perfil_taza(p):
    h, g = p["h"], p["g"]
    f = []
    f.append((0.0, 0.0030))
    f.append((p["r_pie"] - 0.0042, 0.0030))
    f.append((p["r_pie"] - 0.0038, 0.0004))
    f.append((p["r_pie"] - 0.0010, 0.0000))
    f.append((p["r_pie"] + 0.0004, 0.0016))
    n = 26
    for i in range(1, n + 1):
        z = 0.003 + (h - 0.003) * i / n
        f.append((_r_ext(0, p, z), z))
    rt = p["r_top"]
    f += [(rt + 0.0002, h + 0.0006), (rt - g * 0.5, h + 0.0012), (rt - g + 0.0002, h + 0.0004)]
    zb = 0.0095
    for i in range(n, -1, -1):
        z = zb + (h - 0.0012 - zb) * i / n
        f.append((_r_ext(0, p, z) - g, z))
    f.append((0.0, zb - 0.0006))
    return f


def perfil_plato(R):
    return [(0.0, 0.0034), (R * 0.40, 0.0034), (R * 0.44, 0.0004), (R * 0.50, 0.0), (R * 0.54, 0.0010),
            (R * 0.70, 0.0052), (R * 0.90, 0.0102), (R * 0.985, 0.0128), (R * 1.0, 0.0134), (R * 0.985, 0.0138),
            (R * 0.955, 0.0132), (R * 0.88, 0.0098), (R * 0.70, 0.0062), (R * 0.50, 0.0050),
            (R * 0.30, 0.0050), (0.0, 0.0050)]


def asa_taza(col, mat, p, raiz):
    h = p["h"]
    zA, zB = h * 0.86, h * 0.30
    A = Vector((_r_ext(0, p, zA) - 0.0015, 0, zA))
    B = Vector((_r_ext(0, p, zB) - 0.0015, 0, zB))
    ext = 0.45 * h + 0.008
    P1 = A + Vector((ext * 0.80, 0, 0.004))
    P2 = B + Vector((ext * 0.95, 0, -0.002))
    pts, rad = [], []
    N = 36
    for i in range(N + 1):
        t = i / N
        q = (1 - t) ** 3 * A + 3 * (1 - t) ** 2 * t * P1 + 3 * (1 - t) * t * t * P2 + t ** 3 * B
        pts.append((q.x, q.y, q.z))
        rad.append(1.0 + 0.10 * math.sin(math.pi * t))
    o = L.curva("asa", pts, rad, col, mat, profundidad=h * 0.062 + 0.0004)
    o.parent = raiz
    o.data.use_fill_caps = True
    # sección algo aplanada (más ancha que gruesa), como un asa de porcelana
    o.scale = (1, 0.82, 1)
    return o


def sticker_taza(col, M, p, raiz, phi0):
    """El mismo sticker NY de la home, curvado sobre la taza."""
    im = bpy.data.images["sticker_tex"]
    ancho = p["sticker"]
    alto = ancho * im.size[1] / im.size[0]
    zc = p["h"] * 0.50
    U, V = 64, 48
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    vs = []
    for j in range(V + 1):
        fila = []
        for i in range(U + 1):
            u, v = i / U, j / V
            z = zc + (v - 0.5) * alto
            r = _r_ext(0, p, z) + 0.0004
            phi = phi0 + (u - 0.5) * ancho / r
            fila.append((bm.verts.new((r * math.cos(phi), r * math.sin(phi), z)), (u, v)))
        vs.append(fila)
    for j in range(V):
        for i in range(U):
            q = (vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i])
            f = bm.faces.new([a for a, _ in q])
            f.smooth = True
            for loop, (_, c) in zip(f.loops, q):
                loop[uv].uv = c
    me = bpy.data.meshes.new("sticker_taza")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(M["sticker"])
    objeto("sticker_taza", me, col, raiz)


def taza(kind, prod, col, M, escala=1.0, yaw=-24.0):
    """Taza + plato (+ asa, sticker, café con arte). Devuelve (raiz, techo_z)."""
    p = TAZAS[kind]
    cer = mat_ceramica()
    raiz = objeto("taza_raiz", None, col)
    raiz.scale = (escala,) * 3
    if p["plato"]:
        plato = objeto("plato", L.torno("plato", perfil_plato(p["plato"]), segs=160, tapa=False), col, raiz)
        plato.data.materials.append(cer)
    z_pozo = 0.0050 if p["plato"] else 0.0
    cup = objeto("taza", L.torno("taza", perfil_taza(p), segs=128, tapa=False), col, raiz)
    cup.data.materials.append(cer)
    cup.location.z = z_pozo
    cup.rotation_euler.z = math.radians(yaw)
    if p["asa"]:
        asa_taza(col, cer, p, cup)
    sticker_taza(col, M, p, cup, phi0=-math.pi / 2 - math.radians(yaw))
    # superficie del café
    liq = prod["liquido"]
    centro, borde = liq[-1]["color"], liq[0]["color"]
    arte = extra(prod, "arte", "ninguno")
    nz = float(extra(prod, "nivel", p["nivel"]))
    domo = float(extra(prod, "domo", 0.0))
    r_in = _r_ext(0, p, nz) - p["g"] - 0.0004
    if arte == "te":
        mat = mat_te("te_sup", centro)
    else:
        im = imagen_arte("arte_" + prod["slug"], arte, centro, borde, extra(prod, "espuma", "#f3e6d2"))
        mat = mat_superficie("cafe_sup", im, R=r_in, brillo=0.2 if arte != "ninguno" else 0.16,
                             espuma=arte in ("tulipan", "corazon", "mancha") or domo > 0)
    perfil = [(r_in * i / 16, nz + domo * (1 - (i / 16) ** 2.4)) for i in range(16)]
    perfil += [(r_in, nz + 0.0004), (r_in + 0.0006, nz + 0.0014)]
    sup = objeto("cafe", L.torno("cafe", perfil, segs=160, tapa=False), col, cup)
    sup.data.materials.append(mat)
    sup.rotation_euler.z = -math.radians(yaw)   # el arte queda mirando a cámara
    sup.location.z = 0.0
    techo = z_pozo + max(p["h"], nz + domo)
    if extra(prod, "chantilly"):
        mc = mat_espuma("chantilly", "#fbf6ee", rough=0.26, sss=0.6)
        ch = chantilly("chantilly", r_in * (0.66 if kind == "xl" else 0.93), 0.0, {"caliente": 0.040, "xl": 0.052}.get(kind, 0.03), col, mc, p=raiz)
        ch.parent = cup
        ch.location = (0, 0, nz - 0.001)
        ch.rotation_euler.z = -math.radians(yaw)
        techo = z_pozo + nz + {"caliente": 0.040, "xl": 0.052}.get(kind, 0.03)
    return raiz, techo * escala


# --- chantillí --------------------------------------------------------------------------------
def chantilly(nombre, r0, z0, alto, col, mat, p=None, vueltas=2.6, lobulos=11, semilla=4):
    """Crema batida de manga con boquilla de estrella: crestas finas e irregulares, capas apiladas, algo caída."""
    rnd = random.Random(semilla)
    ph = [rnd.uniform(0, 6.28) for _ in range(5)]
    U, V = 176, 96
    bm = bmesh.new()
    anillos = []
    for j in range(V + 1):
        t = j / V
        base = r0 * (1 - t ** 1.45) ** 0.55 * (1 + 0.10 * (1 - t) ** 2.5)
        capa = 1 + 0.085 * math.sin(2 * math.pi * vueltas * t + 0.6) * (1 - t * 0.5)
        z = z0 + alto * (t ** 0.8) - 0.004 * math.sin(math.pi * t) ** 2     # algo caída a media altura
        tw = math.pi * vueltas * t * 1.2
        fila = []
        for i in range(U):
            phi = 2 * math.pi * i / U
            cr = abs(math.cos(lobulos * 0.5 * phi - tw))
            ridge = (1 - (1 - cr) ** 1.6) * 2 - 1
            irreg = (0.035 * math.sin(3 * phi + ph[0] + 4 * t) + 0.025 * math.sin(7 * phi + ph[1] + 9 * t)
                     + 0.012 * math.sin(13 * phi + ph[2] + 15 * t))
            rr = base * capa * (1 + 0.15 * (0.35 + 0.65 * (1 - t)) * ridge + irreg) if base > 1e-5 else 0.0
            lean = 0.008 * t ** 2.2
            fila.append(bm.verts.new((rr * math.cos(phi) + lean, rr * math.sin(phi) + 0.002 * t, z)))
        anillos.append(fila)
    punta = bm.verts.new((0.008 + 0.0004, 0.002, z0 + alto + 0.0005 - 0.004 * 0))
    for a_, b_ in zip(anillos, anillos[1:]):
        for i in range(U):
            j = (i + 1) % U
            bm.faces.new((a_[i], a_[j], b_[j], b_[i]))
    for i in range(U):
        bm.faces.new((anillos[-1][i], anillos[-1][(i + 1) % U], punta))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = True
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    return objeto(nombre, me, col)


# --- cámara y luces ---------------------------------------------------------------------------
def encuadrar_producto(z0, z1, ancho, elev_deg, llenado=0.80, llenado_x=0.80, mira_dz=0.0, dx=0.0):
    """Cámara 4:5 con la lente de la home. Distancia: el sujeto (z0..z1, ancho) llena 'llenado' del alto o
    'llenado_x' del ancho, lo que quede más ajustado."""
    o = bpy.data.objects["camara"]
    c = o.data
    c.lens = LENTE
    c.sensor_width = SENSOR
    enum(c, "sensor_fit", "AUTO")
    # alto visible a distancia d (sensor_fit AUTO: SENSOR cubre el lado mayor, el alto en 4:5)
    k = SENSOR / LENTE
    S = max((z1 - z0) / llenado, ancho / llenado_x / (ANCHO_PX / ALTO_PX))
    d = S / k
    zc = (z0 + z1) / 2 + mira_dz
    mira = Vector((dx, 0, zc))
    e = math.radians(elev_deg)
    o.location = mira + Vector((0, -math.cos(e), math.sin(e))) * d
    o.rotation_euler = (mira - o.location).to_track_quat("-Z", "Y").to_euler()
    c.dof.use_dof = True
    c.dof.aperture_fstop = 8.0
    c.dof.focus_distance = (Vector((0, -0.01, zc * 0.8)) - o.location).length
    return d


def luz_sombra(col, receptor):
    """Luz grande y suave solo para el suelo receptor: la sombra cae atrás-derecha, suave y corta."""
    l = bpy.data.lights.new("luz_sombra", "AREA")
    enum(l, "shape", "RECTANGLE")
    l.size, l.size_y = 0.55, 0.55
    l.energy = 18.0
    o = objeto("luz_sombra", l, col)
    o.location = (-0.42, -0.34, 0.50)
    o.rotation_euler = (Vector((0.0, 0.03, 0.0)) - Vector(o.location)).to_track_quat("-Z", "Y").to_euler()
    o.light_linking.receiver_collection = receptor
    h = bpy.data.lights.new("luz_contacto", "AREA")
    enum(h, "shape", "RECTANGLE")
    h.size, h.size_y = 0.9, 0.9
    h.energy = 8.0
    c = objeto("luz_contacto", h, col)
    c.location = (0.0, -0.02, 0.8)
    c.rotation_euler = (0, 0, 0)
    c.light_linking.receiver_collection = receptor
    return o


def suelo_receptor(col, M):
    """Plano que solo recoge la sombra (shadow catcher). El ciclorama crema sigue existiendo para los rayos
    de refracción/reflejo (el vidrio ve el crema de la carta) pero no es visible para la cámara."""
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.42)
    me = bpy.data.meshes.new("suelo_receptor")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(M["fondo"])
    o = objeto("suelo_receptor", me, col)
    o.location.z = 0.00008
    o.is_shadow_catcher = True
    return o


# --- escena -----------------------------------------------------------------------------------
def render_base():
    sc = bpy.context.scene
    L.render_ajustes()
    sc.render.film_transparent = True
    sc.render.resolution_x, sc.render.resolution_y = ANCHO_PX, ALTO_PX
    sc.render.resolution_percentage = 100
    enum(sc.render.image_settings, "color_mode", "RGBA")
    enum(sc.render.image_settings, "color_depth", "8")


def construir(prod):
    L.limpiar()
    render_base()
    raiz = coleccion("BEBIDA")
    est = coleccion("estudio", raiz)
    M = L.materiales()
    nodo(M["fondo"], "BSDF_PRINCIPLED").inputs["Emission Color"].default_value = lin(CREMA_WEB)
    fon = L.fondo(est, M)
    fon.visible_camera = False                    # lo ve el vidrio, no la cámara
    fon.visible_shadow = False                    # ni proyecta ni recibe sombra: la sombra es solo del suelo receptor
    colprod = coleccion("producto", raiz)
    L.luces(est, colprod)
    L.camara(est)
    recep = coleccion("receptor", raiz)
    suelo_receptor(recep, M)
    luz_sombra(est, recep)
    return raiz, est, colprod, M


def nivel_cupula(base):
    return {"frio": L.NIVEL_LLENO, "soda": L.NIVEL_LLENO, "jugo": L.NIVEL_LLENO, "licuado": 0.118, "saludable": 0.118}.get(base, L.NIVEL_LLENO)


def burbujas_soda(col, M, nivel, cuantas=260, semilla=11):
    """Burbujas de gas: unas pegadas a la pared del vaso y otras subiendo por el líquido (una sola malla)."""
    rnd = random.Random(semilla)
    hielos = list(bpy.data.collections["hielo_G"].objects)

    def en_hielo(x, y, z):
        for c in hielos:
            loc = c.matrix_local.inverted() @ Vector((x, y, z))
            if abs(loc.x) < 0.0128 and abs(loc.y) < 0.0128 and abs(loc.z) < 0.0128:
                return True
        return False
    bm = bmesh.new()
    n = 0
    while n < cuantas:
        pared = rnd.random() < 0.55
        z = rnd.uniform(0.012, nivel - 0.003)
        a = rnd.uniform(0, 2 * math.pi)
        rmax = L.radio(max(z, L.Z_PASO)) - 0.0012
        r = rmax - 0.0003 if pared else rnd.uniform(0, rmax - 0.003) ** 1
        x, y = r * math.cos(a), r * math.sin(a)
        if en_hielo(x, y, z):
            continue
        rad = rnd.uniform(0.0007, 0.0021) if pared else rnd.uniform(0.0005, 0.0016)
        e = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=rad)
        for v in e["verts"]:
            v.co += Vector((x, y, z))
        n += 1
    for f in bm.faces:
        f.smooth = True
    me = bpy.data.meshes.new("burbujas")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(M["burbuja"])
    return objeto("burbujas", me, col, bpy.data.objects["vaso_G"])


def hojas_menta(col, semilla=5):
    """Tres hojas de hierbabuena asomando entre el hielo."""
    rnd = random.Random(semilla)
    m, nt, b = material("menta")
    ajustar(b, color=lin("#2f7d32"), rough=0.35, sss=0.5, sss_escala=0.003, sss_radio=(0.6, 1.0, 0.3), spec=0.5)
    objs = []
    for i, (x, y, z, rz, rx) in enumerate([(-0.012, 0.004, 0.128, 0.5, 0.9), (0.014, -0.006, 0.126, -0.8, 0.7), (0.002, 0.014, 0.132, 2.6, 1.0)]):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0)
        for v in bm.verts:
            v.co = Vector((v.co.x * 0.016, v.co.y * 0.0088 * (1 - 0.35 * max(0, v.co.x)), v.co.z * 0.0012 + 0.0006 * v.co.x ** 2 * 5))
            v.co.y += 0.0
        for f in bm.faces:
            f.smooth = True
        me = bpy.data.meshes.new(f"hoja_{i}")
        bm.to_mesh(me)
        bm.free()
        me.materials.append(m)
        o = objeto(f"hoja_{i}", me, col, bpy.data.objects["vaso_G"])
        o.location = (x, y, z)
        o.rotation_euler = (rx * 0.5, rx * 0.4, rz)
        objs.append(o)
    return objs


def escena_pet(prod, col, M):
    """frio | licuado | jugo | soda | saludable: vaso de la home con hielo (o sin él) y su líquido."""
    base = prod["base"]
    liq = prod["liquido"]
    con_hielo = not extra(prod, "sin_hielo", False)
    raiz = vaso_pet(col, M, hielo=con_hielo)
    pose = coleccion("POSE", coleccion("producto", bpy.data.collections["BEBIDA"]))
    nivel = float(extra(prod, "nivel", nivel_cupula(base)))
    top = L.ALTO
    if extra(prod, "traslucido"):
        mat = mat_liquido_traslucido("liq_" + prod["slug"], liq[0]["color"], turbio=float(extra(prod, "turbio", 0.0)),
                                     largo=float(extra(prod, "largo", 0.08)))
    elif prod["slug"] == "latte-frio":
        mat = M["latte"]
        mat.node_tree.nodes["pit_on"].outputs[0].default_value = 1.0
    else:
        espeso = base in ("licuado", "saludable") or extra(prod, "espeso")
        mat = mat_liquido_opaco(M["latte"], "liq_" + prod["slug"], liq,
                                transparencia=0.0 if espeso else float(extra(prod, "transparencia", L.LATTE_TRANSPARENCIA)),
                                pitillo=not espeso)
    if base == "licuado" or base == "saludable" or extra(prod, "espeso"):
        liquido = L.liquido("liquido", nivel, mat, pose, raiz, "G") if con_hielo else _liquido_liso("liquido", nivel, mat, pose, raiz)
    else:
        liquido = L.liquido("liquido", nivel, mat, pose, raiz, "G")
    if base == "licuado":
        textura_helada(mat)
        escarcha(pose, nivel, raiz)
    if base == "soda":
        burbujas_soda(pose, M, nivel)
        if extra(prod, "hierbabuena"):
            hojas_menta(pose)
    if extra(prod, "chantilly"):
        mc = mat_espuma("chantilly", "#fbf6ee", rough=0.34, sss=0.5)
        ch = chantilly("chantilly", 0.040, 0.0, 0.075, pose, mc)
        ch.parent = raiz
        ch.location = (-0.003, 0.0, nivel - 0.004)
        top = nivel + 0.071
    if not extra(prod, "pitillo", True):
        raiz_p = bpy.data.objects["pitillo_G"]
        raiz_p.hide_render = raiz_p.hide_viewport = True
    return top, 0.0976


def textura_helada(mat):
    """Licuado/frappé: cristales de hielo diminutos y vetas de mezcla sobre el color base (puntos claros)."""
    nt = mat.node_tree
    b = nodo(mat, "BSDF_PRINCIPLED")
    enlace = next(l for l in nt.links if l.to_socket == b.inputs["Base Color"])
    origen = enlace.from_socket
    tc = nt.nodes.new("ShaderNodeTexCoord")
    fino = nt.nodes.new("ShaderNodeTexNoise")
    fino.inputs["Scale"].default_value = 1100.0
    fino.inputs["Detail"].default_value = 3.0
    grande = nt.nodes.new("ShaderNodeTexNoise")
    grande.inputs["Scale"].default_value = 90.0
    grande.inputs["Detail"].default_value = 4.0
    rf = nt.nodes.new("ShaderNodeMapRange")
    rf.inputs["From Min"].default_value, rf.inputs["From Max"].default_value = 0.58, 0.68
    rg = nt.nodes.new("ShaderNodeMapRange")
    rg.inputs["From Min"].default_value, rg.inputs["From Max"].default_value = 0.35, 0.65
    rg.inputs["To Min"].default_value, rg.inputs["To Max"].default_value = 0.0, 0.18
    suma = nt.nodes.new("ShaderNodeMath")
    suma.operation = "ADD"
    suma.use_clamp = True
    mez = nt.nodes.new("ShaderNodeMix")
    mez.data_type = "RGBA"
    mez.inputs[7].default_value = (0.98, 0.95, 0.92, 1)
    for n_ in (fino, grande):
        nt.links.new(tc.outputs["Object"], n_.inputs["Vector"])
    nt.links.new(fino.outputs["Fac"], rf.inputs["Value"])
    nt.links.new(grande.outputs["Fac"], rg.inputs["Value"])
    rf.inputs["To Max"].default_value = 0.42
    nt.links.new(rf.outputs["Result"], suma.inputs[0])
    nt.links.new(rg.outputs["Result"], suma.inputs[1])
    nt.links.new(suma.outputs[0], mez.inputs[0])
    nt.links.new(origen, mez.inputs[6])
    nt.links.new(mez.outputs[2], b.inputs["Base Color"])


def escarcha(col, nivel, raiz):
    """Escarcha en la pared interior del vaso (parches de cristales), solo hasta el nivel del licuado."""
    g = 0.00065
    perfil = [(L.radio(max(z, L.Z_PASO)) - g, z) for z in [0.014 + (nivel - 0.014) * i / 24 for i in range(25)]]
    me = L.torno("escarcha", perfil, segs=160, tapa=False)
    m, nt, b = material("escarcha")
    ajustar(b, color=(0.97, 0.98, 1.0, 1), rough=0.55, spec=0.3)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    ru = nt.nodes.new("ShaderNodeTexNoise")
    ru.inputs["Scale"].default_value = 420.0
    ru.inputs["Detail"].default_value = 5.0
    gr = nt.nodes.new("ShaderNodeTexNoise")
    gr.inputs["Scale"].default_value = 40.0
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = 0.52, 0.66
    mr.inputs["To Max"].default_value = 0.55
    ma = nt.nodes.new("ShaderNodeMath")
    ma.operation = "MULTIPLY"
    nt.links.new(tc.outputs["Object"], ru.inputs["Vector"])
    nt.links.new(tc.outputs["Object"], gr.inputs["Vector"])
    nt.links.new(ru.outputs["Fac"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], ma.inputs[0])
    gm = nt.nodes.new("ShaderNodeMapRange")
    gm.inputs["From Min"].default_value, gm.inputs["From Max"].default_value = 0.4, 0.6
    nt.links.new(gr.outputs["Fac"], gm.inputs["Value"])
    nt.links.new(gm.outputs["Result"], ma.inputs[1])
    nt.links.new(ma.outputs[0], b.inputs["Alpha"])
    me.materials.append(m)
    return objeto("escarcha", me, col, raiz)


def _liquido_liso(nombre, nivel, mat, col, raiz):
    """Líquido sin huecos de hielo (licuados y batidos)."""
    g = 0.0003
    perfil = [(0.0, 0.0035), (0.0252 - g, 0.0035), (0.0300 - g, 0.0018), (0.0316 - g, 0.0035), (0.0326 - g, 0.0085), (0.0334 - g, 0.0102)]
    n = 30
    for i in range(0, n + 1):
        z = L.Z_PASO + (nivel - L.Z_PASO) * i / n
        perfil.append((L.radio(z) - 0.0009, z))
    perfil.append((0.0, nivel))
    me = L.torno(nombre, perfil, segs=160, tapa=False)
    o = objeto(nombre, me, col, raiz)
    me.materials.append(mat)
    return o


def escena_taza(prod, col, M):
    kind = "espresso" if prod["base"] == "espresso" else "xl" if extra(prod, "xl") else "caliente"
    raiz, techo = taza(kind, prod, col, M)
    p = TAZAS[kind]
    return techo, 2 * (p["plato"] or p["r_top"] * 1.1)


def limpiar_sombra(ruta, umbral=0.035):
    """El suelo receptor deja un velo de alfa (<4 %) por ruido y rebote: se resta con una rodilla suave solo
    en píxeles de sombra pura (RGB premultiplicado ~0), así no queda un rectángulo tenue sobre el crema."""
    im = bpy.data.images.load(ruta, check_existing=False)
    w, h = im.size
    px = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    pura = px[..., :3].max(axis=2) < 0.004
    a = px[..., 3]
    px[..., 3] = np.where(pura, np.clip((a - umbral) / (1 - umbral), 0, 1), a)
    im.pixels.foreach_set(px.ravel())
    im.filepath_raw = ruta
    im.file_format = "PNG"
    im.save()
    bpy.data.images.remove(im)


def render(nombre, prod, destino, pct=100, spp=None, guardar=False):
    raiz, est, colprod, M = construir(prod)
    base = prod["base"]
    pose = coleccion("POSE", colprod)
    if base in ("caliente", "espresso"):
        techo, ancho = escena_taza(prod, pose, M)
        if extra(prod, "xl"):   # vaso alto: cámara más baja, llena el alto
            d = encuadrar_producto(0.0, techo, ancho * 1.04, 14.0, llenado=0.80, llenado_x=0.94, mira_dz=0.014)
        else:
            d = encuadrar_producto(0.0, techo, ancho * 1.04, 34.0, llenado=0.70, llenado_x=0.94, mira_dz=0.010)
    else:
        techo, ancho = escena_pet(prod, pose, M)
        pit = extra(prod, "pitillo", True)
        top = max(techo, 0.211 if pit else techo)
        d = encuadrar_producto(0.0, top, ancho * 1.25, 7.0, llenado=0.80, mira_dz=-0.004)
    bpy.context.view_layer.update()
    sc = bpy.context.scene
    sc.render.resolution_percentage = pct
    sc.cycles.samples = spp or 128
    os.makedirs(destino, exist_ok=True)
    ruta = os.path.join(destino, prod["slug"] + ".png")
    sc.render.filepath = ruta
    if guardar:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(destino, prod["slug"] + ".blend"))
    t = time.time()
    bpy.ops.render.render(write_still=True)
    dt = time.time() - t
    limpiar_sombra(ruta)
    print(f"RENDER {nombre} [{base}] {dt:.1f} s -> {ruta}  (d={d:.3f} m)")
    return dt


if __name__ == "__main__" and "--" in sys.argv:
    args = sys.argv[sys.argv.index("--") + 1:]
    if "--muestra" in args:
        for n in MUESTRA:
            print(n)
    elif "--lista" in args:
        for k, v in cargar().items():
            print(f"{v['base']:10s} {v['slug']:34s} {k}")
    elif "--producto" in args:
        nombre, prod = buscar(args[args.index("--producto") + 1])
        L.activar_gpu()
        destino, pct, spp = SALIDA, 100, None
        if "--salida" in args:
            destino = os.path.abspath(args[args.index("--salida") + 1])
        if "--prueba" in args:
            j = args.index("--prueba")
            pct, spp = int(args[j + 1]), int(args[j + 2])
        render(nombre, prod, destino, pct, spp, guardar="--guardar" in args)
