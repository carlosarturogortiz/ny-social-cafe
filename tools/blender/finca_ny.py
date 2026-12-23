"""Home de NY Workcafe, "Brunch y eventos privados": De la finca a NY (2026-12-21). Cycles, fotorrealista, US$0.

Una vista panorámica al atardecer desde el pretil de piedra de una terraza. En el pretil, en el centro, una taza de
NY Workcafe (la taza de cerámica de bebidas.py con el sticker NY de latte.py, un latte con corazón) de la que sube el
vapor: dos cintas que se abren, una hacia cada mundo. A la izquierda, el Eje Cafetero (Manizales): montañas verdes con
surcos de cafetos cargados de cerezas rojas, palmas de cera, guaduales y bruma en las cañadas. A la derecha, Nueva York:
edificios de ladrillo con escaleras de incendio, tanques de agua en las azoteas y el skyline detrás, en la bruma. Detrás
de la taza los dos mundos se juntan en la bruma del valle. En el pretil, una ramita de café con cerezas y unos granos.

Sin marcas: ni MTA, ni logos de café, ni sellos; los letreros del sitio no aparecen. Nada de fotos: todo sale de este
script y de las piezas de latte.py / bebidas.py / granos.py / privados.py / metro.py (cielo, bruma, ladrillo).

Capas para el parallax de la página (la cámara no se mueve; cada capa entera, sin holdout, para que al desplazarse
se vea lo de detrás):
    fondo   cielo, cordillera lejana, skyline lejano (opaca)
    medio   la colina cafetera con sus surcos, palmas, guadua y bruma; las manzanas de ladrillo (alfa)
    taza    el pretil, la taza, el vapor, la ramita y los granos (alfa)

Uso (un render por proceso: Metal tumba Blender 5.3 si se encadenan varios en una sesión):

    B=/Applications/Blender.app/Contents/MacOS/Blender
    $B -b --python tools/blender/finca_ny.py -- --encuadre d --capa completo --pct 50 --spp 64   # look-dev
    $B -b --python tools/blender/finca_ny.py -- --encuadre d --capa fondo     # crudo/finca-ny/d/fondo.png
    $B -b --python tools/blender/finca_ny.py -- --encuadre d --capa medio
    $B -b --python tools/blender/finca_ny.py -- --encuadre d --capa taza
    (lo mismo con --encuadre m: la composición vertical del teléfono, su propia cámara)
    $B -b --python tools/blender/finca_ny.py -- --encuadre d --capa detalle # el primer plano de cerca (look-dev)

Flags: --pct N, --spp N, --salida RUTA, --guardar (deja el .blend).
Unidades en metros. La taza en el origen sobre el pretil (z = 0, la cara de arriba del pretil); la cámara mira a +Y.
"""
import bpy, bmesh, math, os, random, sys, time, traceback
import numpy as np
from mathutils import Vector, Euler, Matrix, noise

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import latte as L
import bebidas as B
import granos as G
import privados as PV
import metro as MT

RAIZ = L.RAIZ
CRUDO = os.path.join(RAIZ, "tools", "media", "crudo", "finca-ny")
lin = MT.lin

# --- luz: hora dorada, el sol bajo a la izquierda y un poco detrás de la cámara (luz rasante sobre los surcos y las
# fachadas que miran a la izquierda; el cielo más cálido a la izquierda, más rosado a la derecha) -------------------
MT.SOL_ELEV = math.radians(7.0)
MT.SOL_AZ = math.radians(-132.0)        # desde +Y hacia +X (negativo = a la izquierda)
MT.NIEBLA_D = 4200.0
MT.CIELO_FUERZA = float(os.environ.get("FNY_CIELO", "1.55"))
MT.CIELO_TINTE = [(1.0, 0.50, 0.24, 1.0), (0.98, 0.84, 0.74, 1.0)]
MT.CIELO_TINTE_MEDIO = [(0.06, (1.0, 0.62, 0.34, 1.0)), (0.22, (1.0, 0.76, 0.54, 1.0)), (0.5, (1.0, 0.84, 0.70, 1.0))]
SOL_FUERZA = 6.5
SOL_COLOR = (1.0, 0.58, 0.30)
SUELO_Z = -18.0          # el piso de los dos mundos (la terraza está a 18 m)

RES = {"d": (2400, 1000), "m": (1000, 1250)}
CAMARAS = {
    # pos, pitch (+ arriba), lente, shift_y, sensor_fit
    "d": dict(pos=(0.0, -0.66, 0.112), pitch=0.0, lente=30.0, sy=0.0, fit="HORIZONTAL"),
    "m": dict(pos=(0.0, -0.70, 0.122), pitch=0.0, lente=34.0, sy=0.02, fit="VERTICAL"),
    # look-dev: la taza y la ramita de cerca
    "x": dict(pos=(0.0, -0.40, 0.09), pitch=-3.0, lente=50.0, sy=0.0, fit="HORIZONTAL"),
}


# ====================================================================================================== utilidades
def malla(nombre, vs, caras, mat=None, suave=True, uv=None):
    me = bpy.data.meshes.new(nombre)
    me.from_pydata([tuple(map(float, v)) for v in vs], [], [tuple(int(i) for i in f) for f in caras])
    me.validate()
    me.update()
    if uv is not None:
        capa = me.uv_layers.new(name="UVMap")
        lu = [uv[vi] for p in me.polygons for vi in p.vertices]
        capa.data.foreach_set("uv", np.asarray(lu, np.float32).ravel())
    if suave:
        me.shade_smooth()
    if mat is not None:
        for m in (mat if isinstance(mat, (list, tuple)) else [mat]):
            me.materials.append(m)
    return me


def objeto(nombre, datos, col, loc=None, rot=None, esc=None):
    o = bpy.data.objects.new(nombre, datos)
    col.objects.link(o)
    if loc is not None:
        o.location = loc
    if rot is not None:
        o.rotation_euler = rot
    if esc is not None:
        o.scale = esc if isinstance(esc, (tuple, list)) else (esc,) * 3
    return o


def coleccion(nombre, padre=None, enlazar=True):
    c = bpy.data.collections.new(nombre)
    if enlazar:
        (padre or bpy.context.scene.collection).children.link(c)
    return c


class Acum:
    """Acumula geometría (verts, caras, uv, índice de material) y la vuelca en una malla."""

    def __init__(self):
        self.v, self.f, self.uv, self.mi = [], [], [], []

    def add(self, vs, caras, uv=None, mi=0):
        b = len(self.v)
        self.v.extend(vs)
        self.uv.extend(uv if uv is not None else [(0.0, 0.0)] * len(vs))
        for f in caras:
            self.f.append(tuple(b + i for i in f))
            self.mi.append(mi)

    def malla(self, nombre, mats, suave=True):
        me = malla(nombre, self.v, self.f, mats, suave, self.uv)
        if len(mats) > 1:
            me.polygons.foreach_set("material_index", np.asarray(self.mi, np.int32))
            me.update()
        return me


def tubo(ac, pts, radios, n=6, mi=0, cerrar=False):
    """Tubo por una polilínea; radios: lista o número."""
    P = [Vector(p) for p in pts]
    vs, uv = [], []
    for k, p in enumerate(P):
        t = (P[min(k + 1, len(P) - 1)] - P[max(k - 1, 0)]).normalized()
        a = t.orthogonal().normalized()
        b = t.cross(a)
        rr = radios[k] if isinstance(radios, (list, tuple)) else radios
        for i in range(n):
            th = 2 * math.pi * i / n
            vs.append(tuple(p + (a * math.cos(th) + b * math.sin(th)) * rr))
            uv.append((i / n, k / max(1, len(P) - 1)))
    caras = []
    for k in range(len(P) - 1):
        for i in range(n):
            a0, a1 = k * n + i, k * n + (i + 1) % n
            caras.append((a0, a1, a1 + n, a0 + n))
    if cerrar:
        caras.append(tuple(range(n - 1, -1, -1)))
    ac.add(vs, caras, uv, mi)


def caja(ac, c, d, mi=0, rot=0.0):
    cx, cy, cz = c
    dx, dy, dz = d
    cs, sn = math.cos(rot), math.sin(rot)
    vs = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                x, y = sx * dx / 2, sy * dy / 2
                vs.append((cx + x * cs - y * sn, cy + x * sn + y * cs, cz + sz * dz / 2))
    ac.add(vs, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], mi=mi)


def suave(x, a, b):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


# ====================================================================================================== materiales
def nuevo(nombre):
    return MT.nuevo_mat(nombre)


def mat_follaje(nombre, c0, c1, c2=None, brillo=0.35, trasl=0.25, bruma=1.0, escala_var=0.6, coat=0.25):
    """Hoja: color por instancia/objeto (Random) y manchas; algo de translucidez (contraluz dorado)."""
    m, n, b = nuevo(nombre)
    info = n.add("ShaderNodeObjectInfo")
    co = n.coords("Object")
    r = info.outputs["Random"]
    var = n.ruido(escala_var, n.coords("Generated"), det=3)
    c = n.mix(r, lin(c0), lin(c1))
    if c2:
        c = n.mix(n.rampa(var, 0.55, 0.75), c, lin(c2))
    MT.conectar(n, c, b, "Base Color")
    MT.P(b, rough=brillo, coat=coat, coat_rough=0.12, spec=0.5)
    # translucidez: mezcla con un Translucent del mismo color
    out = next(x for x in m.node_tree.nodes if x.type == "OUTPUT_MATERIAL")
    tr = n.add("ShaderNodeBsdfTranslucent")
    n.link(c, tr.inputs["Color"])
    mx = n.add("ShaderNodeMixShader")
    mx.inputs[0].default_value = trasl
    n.link(b.outputs[0], mx.inputs[1])
    n.link(tr.outputs[0], mx.inputs[2])
    n.link(mx.outputs[0], out.inputs["Surface"])
    if bruma:
        MT.bruma(m, bruma)
    return m


def mat_simple(nombre, color, rough=0.6, bruma=1.0, var=None, escala=3.0, metal=0.0, coat=0.0):
    m, n, b = nuevo(nombre)
    co = n.coords("Object")
    if var:
        r = n.ruido(escala, co, det=5)
        MT.conectar(n, n.mix(n.rampa(r, 0.3, 0.75), lin(color), lin(var)), b, "Base Color")
    else:
        MT.P(b, color=lin(color))
    MT.P(b, rough=rough, metal=metal, coat=coat)
    if bruma:
        MT.bruma(m, bruma)
    return m


def mat_piedra_pretil():
    """Piedra caliza cálida del pretil (cara de arriba algo gastada, poros, manchas; el frente en sombra)."""
    m, n, b = nuevo("pretil_piedra")
    co = n.coords("Object")
    r1 = n.ruido(6.0, co, det=8, rough=0.6)
    r2 = n.ruido(40.0, co, det=4)
    vor = n.add("ShaderNodeTexVoronoi")
    vor.inputs["Scale"].default_value = 160.0
    n.link(co, vor.inputs["Vector"])
    poro = n.rampa(vor.outputs["Distance"], 0.0, 0.08, 1.0, 0.0)
    c = n.mix(n.rampa(r1, 0.3, 0.75), lin("#d8c2a2"), lin("#c8ad88"))
    c = n.mix(n.math("MULTIPLY", poro, 0.35), c, lin("#8f765a"))
    c = n.mix(n.rampa(r2, 0.6, 0.8, 0.0, 0.25), c, lin("#efe0c8"))
    MT.conectar(n, c, b, "Base Color")
    MT.conectar(n, n.rampa(r2, 0.2, 0.8, 0.55, 0.82), b, "Roughness")
    MT.conectar(n, n.bump(n.math("ADD", n.math("MULTIPLY", r2, 0.6), n.math("MULTIPLY", poro, -0.6)), 0.25, 0.0012), b, "Normal")
    return m


def mat_estuco():
    m, n, b = nuevo("pretil_estuco")
    co = n.coords("Object")
    r = n.ruido(3.0, co, det=7)
    MT.conectar(n, n.mix(n.rampa(r, 0.3, 0.75), lin("#e6d3b6"), lin("#d4bc98")), b, "Base Color")
    MT.P(b, rough=0.85)
    MT.conectar(n, n.bump(n.ruido(60.0, co, det=4), 0.12, 0.001), b, "Normal")
    return m


def mat_terreno():
    """Ladera: pasto y tierra roja entre los surcos (la tierra se asoma en franjas), más pasto arriba; bruma del valle."""
    m, n, b = nuevo("ladera")
    co = n.coords("Object")
    sx = n.sep(co)
    r = n.ruido(0.02, co, det=6)
    r2 = n.ruido(0.25, co, det=6)
    surco = n.math("SINE", n.math("MULTIPLY", sx[1], math.pi / 2.0 * 2))   # franjas cada 2 m (los surcos)
    tierra = n.math("MULTIPLY", n.rampa(surco, 0.4, 0.9), n.rampa(r2, 0.35, 0.6))
    c = n.mix(n.rampa(r, 0.3, 0.7), lin("#3d5d1e"), lin("#5a7a2a"))
    c = n.mix(n.math("MULTIPLY", tierra, 0.8), c, lin("#7a4630"))
    MT.conectar(n, c, b, "Base Color")
    MT.P(b, rough=0.92)
    MT.bruma(m, 1.0)
    return m


def mat_montana(nombre, c0, c1, bruma=1.0):
    m, n, b = nuevo(nombre)
    co = n.coords("Object")
    r = n.ruido(0.004, co, det=8, rough=0.6)
    r2 = n.ruido(0.03, co, det=6)
    c = n.mix(n.rampa(r, 0.3, 0.7), lin(c0), lin(c1))
    c = n.mix(n.rampa(r2, 0.55, 0.75, 0.0, 0.5), c, lin("#2b3a1c"))
    MT.conectar(n, c, b, "Base Color")
    MT.P(b, rough=0.95)
    MT.bruma(m, bruma)
    return m


def mat_bruma_niebla(nombre, densidad=0.55, escala=0.035, color="#f2e2cf"):
    """Bruma de cañada: un plano con alfa de ruido y degradado vertical (Generated), luz del sol de lado y del cielo."""
    m, n, b = nuevo(nombre)
    t = m.node_tree
    for x in list(t.nodes):
        if x.type == "BSDF_PRINCIPLED":
            t.nodes.remove(x)
    out = next(x for x in t.nodes if x.type == "OUTPUT_MATERIAL")
    gen = n.coords("Generated")
    sx = n.sep(gen)
    co = n.coords("Object")
    r = n.ruido(escala, n.escalar(co, (1.0, 1.0, 2.4)), det=5, rough=0.55, dist=0.6)
    a = n.rampa(r, 0.38, 0.75)
    # vertical: denso abajo, se deshace arriba; lados suaves
    v = n.math("MULTIPLY", n.rampa(sx[2], 0.0, 0.25), n.rampa(sx[2], 0.35, 1.0, 1.0, 0.0))
    h = n.math("MULTIPLY", n.rampa(sx[0], 0.0, 0.2), n.rampa(sx[0], 0.8, 1.0, 1.0, 0.0))
    a = n.math("MULTIPLY", n.math("MULTIPLY", a, v), n.math("MULTIPLY", h, densidad))
    tr = n.add("ShaderNodeBsdfTransparent")
    tl = n.add("ShaderNodeBsdfTranslucent")
    tl.inputs["Color"].default_value = lin(color)
    df = n.add("ShaderNodeBsdfDiffuse")
    df.inputs["Color"].default_value = lin(color)
    em = n.add("ShaderNodeEmission")
    em.inputs["Color"].default_value = lin(color)
    em.inputs["Strength"].default_value = 0.18
    s1 = n.add("ShaderNodeAddShader")
    n.link(tl.outputs[0], s1.inputs[0])
    n.link(df.outputs[0], s1.inputs[1])
    s2 = n.add("ShaderNodeAddShader")
    n.link(s1.outputs[0], s2.inputs[0])
    n.link(em.outputs[0], s2.inputs[1])
    mx = n.add("ShaderNodeMixShader")
    n.link(a, mx.inputs[0])
    n.link(tr.outputs[0], mx.inputs[1])
    n.link(s2.outputs[0], mx.inputs[2])
    n.link(mx.outputs[0], out.inputs["Surface"])
    try:
        m.surface_render_method = "BLENDED"
    except Exception:
        pass
    return m


def mat_vapor(nombre, fuerza=0.42, semilla=0.0, fin=0.72):
    """Vapor en cinta: alfa = borde suave (v) x hebras estiradas a lo largo (u) x entrada/salida; translúcido y con
    algo de emisión crema (lo enciende el sol de lado)."""
    m, n, b = nuevo(nombre)
    t = m.node_tree
    for x in list(t.nodes):
        if x.type == "BSDF_PRINCIPLED":
            t.nodes.remove(x)
    out = next(x for x in t.nodes if x.type == "OUTPUT_MATERIAL")
    uvn = n.add("ShaderNodeUVMap")
    uvn.uv_map = "UVMap"
    s = n.sep(uvn.outputs["UV"])
    u, v = s[0], s[1]
    vc = n.math("ABSOLUTE", n.math("SUBTRACT", n.math("MULTIPLY", v, 2.0), 1.0))
    borde = n.math("POWER", n.rampa(vc, 0.0, 1.0, 1.0, 0.0), 1.6)
    vec = n.add("ShaderNodeCombineXYZ")
    n.link(n.math("MULTIPLY", u, 7.0), vec.inputs[0])
    n.link(n.math("MULTIPLY", v, 1.6), vec.inputs[1])
    vec.inputs[2].default_value = semilla
    hebras = n.ruido(2.2, vec.outputs[0], det=6, rough=0.62, dist=0.9)
    hebras = n.rampa(hebras, 0.36, 0.76)
    vec2 = n.add("ShaderNodeCombineXYZ")
    n.link(n.math("MULTIPLY", u, 22.0), vec2.inputs[0])
    n.link(n.math("MULTIPLY", v, 4.0), vec2.inputs[1])
    vec2.inputs[2].default_value = semilla + 3.0
    fino = n.rampa(n.ruido(3.0, vec2.outputs[0], det=4, rough=0.5, dist=0.4), 0.3, 0.8, 0.55, 1.0)
    largo = n.math("MULTIPLY", n.rampa(u, 0.0, 0.06), n.rampa(u, fin, 1.0, 1.0, 0.0))
    a = n.math("MULTIPLY", n.math("MULTIPLY", borde, hebras), n.math("MULTIPLY", fino, largo))
    a = n.math("MULTIPLY", a, fuerza, clamp=True)
    col = lin("#fbf3e8")
    tr = n.add("ShaderNodeBsdfTransparent")
    tl = n.add("ShaderNodeBsdfTranslucent")
    tl.inputs["Color"].default_value = col
    df = n.add("ShaderNodeBsdfDiffuse")
    df.inputs["Color"].default_value = col
    em = n.add("ShaderNodeEmission")
    em.inputs["Color"].default_value = lin("#fff4e6")
    em.inputs["Strength"].default_value = 0.7     # más claro que el cielo (se lee sobre él) sin perder la forma
    s1 = n.add("ShaderNodeAddShader")
    n.link(tl.outputs[0], s1.inputs[0])
    n.link(df.outputs[0], s1.inputs[1])
    s2 = n.add("ShaderNodeAddShader")
    n.link(s1.outputs[0], s2.inputs[0])
    n.link(em.outputs[0], s2.inputs[1])
    mx = n.add("ShaderNodeMixShader")
    n.link(a, mx.inputs[0])
    n.link(tr.outputs[0], mx.inputs[1])
    n.link(s2.outputs[0], mx.inputs[2])
    n.link(mx.outputs[0], out.inputs["Surface"])
    return m


def mat_guadua():
    """Culmo de guadua: verde con vetas, nudos cada ~40 cm (un anillo pálido con su borde oscuro y relieve; la uv v va a
    lo largo del culmo), algunos culmos viejos amarillentos con liquen."""
    m, n, b = nuevo("guadua_culmo")
    uvn = n.add("ShaderNodeUVMap")
    uvn.uv_map = "UVMap"
    s_ = n.sep(uvn.outputs["UV"])
    info = n.add("ShaderNodeObjectInfo")
    co = n.coords("Object")
    nudo = n.math("FRACT", n.math("MULTIPLY", s_[1], 44.0))
    anillo = n.math("MAXIMUM", n.rampa(nudo, 0.0, 0.05, 1.0, 0.0), n.rampa(nudo, 0.97, 1.0))
    borde = n.math("MULTIPLY", n.rampa(nudo, 0.05, 0.09, 1.0, 0.0), n.rampa(nudo, 0.0, 0.05))
    veta = n.ruido(1.0, n.escalar(co, (40.0, 40.0, 1.2)), det=4)
    viejo = n.rampa(n.ruido(0.05, co, det=2), 0.55, 0.65)
    c = n.mix(n.rampa(veta, 0.3, 0.7), lin("#3a5a1c"), lin("#55762a"))
    c = n.mix(n.math("MULTIPLY", viejo, 0.7), c, lin("#8a8a44"))
    c = n.mix(anillo, c, lin("#c9c49a"))
    c = n.mix(n.math("MULTIPLY", borde, 0.8), c, lin("#1e2a10"))
    MT.conectar(n, c, b, "Base Color")
    MT.P(b, rough=0.38, coat=0.4, coat_rough=0.2)
    MT.conectar(n, n.bump(anillo, 0.6, 0.01), b, "Normal")
    MT.bruma(m, 1.0)
    return m


def mat_hoja_cerca():
    """La hoja de la ramita del pretil: verde oscuro de cafeto por las dos caras (la de privados.py tenía el envés verde
    muy pálido y, con la luz rasante del atardecer, las mitades curvadas salían casi blancas), el nervio central algo
    más claro, brillo satinado (no laca que refleje el cielo)."""
    m, n, b = nuevo("hoja_cerca")
    uvn = n.add("ShaderNodeUVMap")
    uvn.uv_map = "UVMap"
    s_ = n.sep(uvn.outputs["UV"])
    vc = n.math("ABSOLUTE", n.math("SUBTRACT", n.math("MULTIPLY", s_[1], 2.0), 1.0))
    nervio = n.rampa(vc, 0.0, 0.04, 1.0, 0.0)
    lat = n.math("SINE", n.math("MULTIPLY", n.math("SUBTRACT", n.math("MULTIPLY", s_[0], 9.0), n.math("MULTIPLY", vc, 2.2)), 2 * math.pi))
    lateral = n.math("MULTIPLY", n.rampa(lat, 0.9, 1.0), n.rampa(vc, 0.06, 0.85, 1.0, 0.0))
    var = n.ruido(6.0, uvn.outputs["UV"], det=4)
    c = n.mix(n.rampa(var, 0.3, 0.7), lin("#12321a"), lin("#1f4a22"))
    c = n.mix(n.math("MAXIMUM", nervio, n.math("MULTIPLY", lateral, 0.5)), c, lin("#4f6e34"))
    MT.conectar(n, c, b, "Base Color")
    MT.P(b, rough=0.55, coat=0.1, coat_rough=0.35, spec=0.3)
    MT.conectar(n, n.bump(n.math("MAXIMUM", nervio, n.math("MULTIPLY", lateral, 0.6)), 0.25, 0.0006), b, "Normal")
    return m


def mat_tronco_palma():
    """Tronco de palma de cera: gris claro casi blanco (la cera), anillos oscuros de las cicatrices, liquen."""
    m, n, b = nuevo("palma_tronco")
    co = n.coords("Object")
    sx = n.sep(co)
    anillo = n.math("FRACT", n.math("DIVIDE", sx[2], 0.32))
    marca = n.math("MULTIPLY", n.rampa(anillo, 0.0, 0.06, 1.0, 0.0), n.rampa(n.ruido(3.0, co, det=3), 0.3, 0.6, 0.4, 1.0))
    r = n.ruido(1.2, n.escalar(co, (3.0, 3.0, 0.4)), det=6)
    c = n.mix(n.rampa(r, 0.3, 0.7), lin("#c9c3b6"), lin("#a9a395"))
    c = n.mix(marca, c, lin("#4d4a42"))
    c = n.mix(n.rampa(n.ruido(0.6, co, det=5), 0.62, 0.72, 0.0, 0.6), c, lin("#7c8460"))
    MT.conectar(n, c, b, "Base Color")
    MT.P(b, rough=0.75)
    MT.bruma(m, 1.0)
    return m


# ====================================================================================================== el Eje Cafetero
CERCA = [(-3.3, 5.6), (-4.6, 6.9), (-5.9, 5.4), (-7.0, 7.4), (-8.4, 6.1)]   # cafetos al pie de la terraza (x, y)


def altura(x, y):
    """El Eje Cafetero (x < 0). Al pie de la terraza, a la izquierda, un bancal con unos cafetos cuyas copas asoman sobre
    el pretil (se ven las hojas y los racimos). Luego la ladera cae y vuelve a subir: la loma A (55-280 m) con los
    surcos en la cara que mira a la cámara; tras un collado con bruma, la loma B (potreros, monte, palmas de cera).
    Hacia el centro (x ~ 0) todo cae al valle, donde se junta con Nueva York."""
    sA = suave(-x, 6.0, 85.0)
    sB = suave(-x, 15.0, 190.0)
    valle = SUELO_Z - 4.0
    A = 36.0 * suave(y, 55.0, 150.0) * (1.0 - 0.45 * suave(y, 175.0, 280.0))
    Bh = 64.0 * suave(y, 270.0, 540.0)
    lomo = 5.0 * noise.noise(Vector((x / 60.0, y / 70.0, 0.3))) + 1.8 * noise.noise(Vector((x / 17.0, y / 19.0, 1.7)))
    canada = -6.0 * math.exp(-((x + 70 + 10 * math.sin(y / 45.0)) / 8.0) ** 2) * suave(y, 60.0, 130.0) * (1 - suave(y, 150.0, 200.0))
    z = valle + sA * (A + lomo + canada) + sB * Bh
    # el bancal de cerca (x -2.5..-11, y 3..10), que cae a la ladera detrás
    banco = suave(-x, 2.0, 3.0) * (1 - suave(y, 10.0, 16.0)) * suave(y, 1.0, 3.0)
    return z + banco * (-1.75 - z)


def ladera(col, M):
    X0, X1, Y0, Y1 = -420.0, 30.0, 2.0, 760.0
    nx, ny = 380, 380
    xs = X0 + (X1 - X0) * (np.arange(nx) / (nx - 1)) ** 1.0
    ys = Y0 + (Y1 - Y0) * (np.arange(ny) / (ny - 1)) ** 1.6
    vs = [(x, y, altura(x, y)) for y in ys for x in xs]
    caras = [(j * nx + i, j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i) for j in range(ny - 1) for i in range(nx - 1)]
    o = objeto("ladera", malla("ladera", vs, caras, M["ladera"]), col)
    return o


def hoja_simple(ac, base, d, lado, largo, ancho, caida, mi=0, giro=0.0):
    """Una hoja (elipse acuminada, plegada en V) desde base hacia d (unitario), con el haz hacia arriba; giro = cuánto
    se tuerce la lámina alrededor de su eje (rad)."""
    d = Vector(d).normalized()
    up = Vector((0, 0, 1))
    w = d.cross(up)
    if w.length < 1e-4:
        w = Vector((1, 0, 0))
    w.normalize()
    if giro:
        w = Matrix.Rotation(giro, 3, d) @ w
    nrm = w.cross(d)
    vs, uv, caras = [], [], []
    nu = 5
    for i in range(nu + 1):
        u = i / nu
        ww = math.sin(math.pi * min(1.0, u * 1.05)) ** 0.8 * ancho * 0.5
        p = Vector(base) + d * (largo * u) - nrm * (caida * largo * u * u)
        for s in (-1, 0, 1):
            vs.append(tuple(p + w * (s * ww) + nrm * (abs(s) * ww * 0.3)))
            uv.append((u, (s + 1) / 2))
    for i in range(nu):
        a = i * 3
        caras += [(a, a + 3, a + 4, a + 1), (a + 1, a + 4, a + 5, a + 2)]
    ac.add(vs, caras, uv, mi)


def cafeto(nombre, semilla, col, M, cargado=1.0):
    """Un cafeto arábica (~1,8 m), cónico y tupido: un tallo (o dos) con pisos de ramas laterales opuestas casi
    horizontales que se arquean, hojas opuestas grandes, brillantes y onduladas (lámina torcida al azar) y racimos
    de cerezas rojas (algunas pintonas) apretados en los nudos de la parte interior de las ramas."""
    rnd = random.Random(semilla)
    ac = Acum()
    alto = rnd.uniform(1.6, 2.0)
    tallos = [(0.0, 0.0, 1.0)] + [(rnd.uniform(-0.12, 0.12), rnd.uniform(-0.12, 0.12), rnd.uniform(0.75, 0.9)) for _ in range(rnd.randint(1, 2))]
    for (bx, by, hf) in tallos:
        inc = Vector((rnd.uniform(-0.08, 0.08), rnd.uniform(-0.08, 0.08), 1.0)).normalized()
        h = alto * hf
        pts = [Vector((bx, by, 0)) + inc * (h * k / 6) for k in range(7)]
        tubo(ac, pts, [0.024 * (1 - 0.75 * k / 6) for k in range(7)], n=5, mi=1)
        n_pisos = int(h / 0.075)
        for k in range(3, n_pisos + 1):
            z = h * k / n_pisos
            zf = z / h
            cen = Vector((bx, by, 0)) + inc * z
            largo_r = (0.72 * max(0.0, 1 - zf) ** 0.85 + 0.12) * rnd.uniform(0.85, 1.15)
            ang0 = k * 1.7 + rnd.uniform(-0.3, 0.3)
            for s in (0, math.pi):
                a = ang0 + s
                d = Vector((math.cos(a), math.sin(a), rnd.uniform(0.0, 0.18)))
                nn = max(3, int(largo_r / 0.09))
                rama = [cen + d * (largo_r * q / nn) + Vector((0, 0, -0.18 * largo_r * (q / nn) ** 2)) for q in range(nn + 1)]
                tubo(ac, rama, 0.006, n=3, mi=1)
                lat = d.cross(Vector((0, 0, 1))).normalized()
                for q in range(1, nn + 1):
                    p = rama[q]
                    for lado in (-1, 1):
                        dh = (lat * lado * rnd.uniform(0.7, 1.0) + d * rnd.uniform(0.35, 0.7) + Vector((0, 0, rnd.uniform(-0.1, 0.35)))).normalized()
                        lh = rnd.uniform(0.12, 0.17) * (1.05 - 0.3 * q / nn)
                        hoja_simple(ac, p, dh, lado, lh, lh * 0.44, rnd.uniform(0.12, 0.3), mi=0, giro=rnd.uniform(-0.7, 0.7))
                    if q <= max(2, nn - 2) and rnd.random() < 0.55 * cargado and zf < 0.85:
                        for c in range(rnd.randint(4, 10)):
                            off = Vector((rnd.uniform(-0.02, 0.02), rnd.uniform(-0.02, 0.02), rnd.uniform(-0.035, 0.0)))
                            esfera(ac, p + off, rnd.uniform(0.0075, 0.0095), mi=2 if rnd.random() < 0.78 else 3)
        # brote de arriba
        top = pts[-1]
        for j in range(4):
            a = j * math.pi / 2 + rnd.uniform(-0.3, 0.3)
            hoja_simple(ac, top, (math.cos(a) * 0.6, math.sin(a) * 0.6, 0.8), 1, 0.08, 0.035, 0.1, mi=0, giro=rnd.uniform(-0.5, 0.5))
    me = ac.malla(nombre, [M["hoja_cafe"], M["rama"], M["cereza"], M["pinton"]])
    return objeto(nombre, me, col)


def esfera(ac, c, r, mi=0, nu=6, nv=4):
    vs = [(c[0], c[1], c[2] - r)]
    for j in range(1, nv):
        ph = math.pi * j / nv
        for i in range(nu):
            th = 2 * math.pi * i / nu
            vs.append((c[0] + r * math.sin(ph) * math.cos(th), c[1] + r * math.sin(ph) * math.sin(th), c[2] - r * math.cos(ph)))
    vs.append((c[0], c[1], c[2] + r))
    caras = [(0, 1 + (i + 1) % nu, 1 + i) for i in range(nu)]
    for j in range(nv - 2):
        for i in range(nu):
            a = 1 + j * nu
            caras.append((a + i, a + (i + 1) % nu, a + nu + (i + 1) % nu, a + nu + i))
    top = len(vs) - 1
    a = 1 + (nv - 2) * nu
    caras += [(a + i, a + (i + 1) % nu, top) for i in range(nu)]
    ac.add(vs, caras, mi=mi)


def grupo_dispersar(var):
    """Nodos de geometría: un cafeto (de la colección de variantes) en cada vértice, giro y tamaño al azar."""
    g = bpy.data.node_groups.new("dispersar_cafetos", "GeometryNodeTree")
    g.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    g.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    nd, li = g.nodes, g.links
    gi, go = nd.new("NodeGroupInput"), nd.new("NodeGroupOutput")
    ci = nd.new("GeometryNodeCollectionInfo")
    ci.inputs["Separate Children"].default_value = True
    ci.inputs["Reset Children"].default_value = True
    ci.inputs["Collection"].default_value = var
    iop = nd.new("GeometryNodeInstanceOnPoints")
    iop.inputs["Pick Instance"].default_value = True
    li.new(gi.outputs["Geometry"], iop.inputs["Points"])
    li.new(ci.outputs[0], iop.inputs["Instance"])
    ri = nd.new("FunctionNodeRandomValue")
    ri.data_type = "INT"
    ri.inputs["Min"].default_value = 0
    ri.inputs["Max"].default_value = 99
    ri.inputs["Seed"].default_value = 3
    li.new(ri.outputs[2] if len(ri.outputs) > 2 else ri.outputs["Value"], iop.inputs["Instance Index"])
    rr = nd.new("FunctionNodeRandomValue")
    rr.data_type = "FLOAT_VECTOR"
    rr.inputs[0].default_value = (0.0, 0.0, 0.0)
    rr.inputs[1].default_value = (0.08, 0.08, 6.283)
    rr.inputs["Seed"].default_value = 7
    li.new(rr.outputs[0], iop.inputs["Rotation"])
    rs = nd.new("FunctionNodeRandomValue")
    rs.data_type = "FLOAT"
    rs.inputs["Min"].default_value = 0.8
    rs.inputs["Max"].default_value = 1.15
    rs.inputs["Seed"].default_value = 11
    fl = next(s for s in rs.outputs if s.type == "VALUE" and s.enabled)
    li.new(fl, iop.inputs["Scale"])
    li.new(iop.outputs[0], go.inputs[0])
    return g


def surcos(col, M, semilla=5):
    """Los cafetos en surcos (curvas de nivel aproximadas) sobre la ladera, con claros de pasto y de sombrío."""
    rnd = random.Random(semilla)
    var = coleccion("cafetos_var", enlazar=False)
    for k in range(5):
        cafeto(f"cafeto_{k}", 100 + k, var, M, cargado=1.0)
    pts = [(x, y, altura(x, y) - 0.03) for (x, y) in CERCA]
    y = 50.0
    while y < 470.0:
        ondula = rnd.uniform(0, 6.28)
        x = -7.0 - rnd.uniform(0, 1.2)
        xmin = -(y * 0.66 + 8.0)
        paso_x = 1.3 * (1.0 + y / 420.0)
        while x > xmin:
            yy = y + 2.2 * math.sin(x / 29.0 + ondula) + 0.9 * math.sin(x / 9.0 + ondula * 2)
            claro = noise.noise(Vector((x / 55.0, yy / 45.0, 4.2)))
            ok = (claro < 0.3) if yy < 240 else (claro < 0.05 and not (240 < yy < 300))
            if ok:
                pts.append((x + rnd.uniform(-0.2, 0.2), yy + rnd.uniform(-0.25, 0.25), altura(x, yy) - 0.05))
            x -= paso_x
        y += 2.3 * (1.0 + max(0.0, y - 80.0) / 300.0)
    me = bpy.data.meshes.new("surcos_pts")
    me.from_pydata(pts, [], [])
    o = objeto("surcos", me, col)
    mod = o.modifiers.new("dispersar", "NODES")
    mod.node_group = grupo_dispersar(var)
    print(f"cafetos: {len(pts)}")
    return o


def arbol_sombrio(ac, base, alto, rnd, mi_tronco=0, mi_hoja=1):
    """Árbol de sombrío (guamo / nogal cafetero): tronco que se abre en ramas y una copa ancha y aparasolada hecha de
    racimos de hojas en las puntas (nada de esferas)."""
    b = Vector(base)
    top = b + Vector((rnd.uniform(-0.6, 0.6), rnd.uniform(-0.6, 0.6), alto * 0.45))
    tubo(ac, [b, b + (top - b) * 0.5, top], [0.32, 0.26, 0.2], n=6, mi=mi_tronco)
    n_r = rnd.randint(6, 9)
    for k in range(n_r):
        a = 2 * math.pi * k / n_r + rnd.uniform(-0.3, 0.3)
        el = rnd.uniform(0.35, 0.8)
        L_ = alto * rnd.uniform(0.35, 0.55)
        d = Vector((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el)))
        punta = top + d * L_
        tubo(ac, [top, top + d * L_ * 0.5 + Vector((0, 0, 0.3)), punta], [0.16, 0.1, 0.05], n=5, mi=mi_tronco)
        # racimos: varias nubes de hojas alrededor de la punta y a lo largo de la rama
        for j in range(3):
            cen = top + d * L_ * (0.55 + 0.25 * j) + Vector((0, 0, alto * 0.06 * j))
            R = alto * rnd.uniform(0.11, 0.16)
            for q in range(70):
                u = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 0.55))).normalized()
                p = cen + u * R * rnd.uniform(0.5, 1.0)
                dl = (u + Vector((0, 0, 0.2))).normalized()
                hoja_simple(ac, p, dl, 1, alto * 0.03, alto * 0.016, 0.25, mi=mi_hoja, giro=rnd.uniform(-1.2, 1.2))


def palma_cera(ac, base, alto, rnd, mi_tronco=0, mi_hoja=1, mi_seca=2):
    """Palma de cera del Quindío: fuste altísimo, recto y pálido, más grueso abajo; copa de hojas pinnadas largas que
    se arquean y cuelgan (foliolos largos y colgantes en dos planos: la copa se ve lanuda y plateada por debajo), y
    alguna hoja seca colgando."""
    b = Vector(base)
    curva = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), 0)) * alto * 0.01
    n = 18
    pts = [b + Vector((0, 0, alto * k / n)) + curva * math.sin(math.pi * k / n * 0.8) for k in range(n + 1)]
    tubo(ac, pts, [0.42 - 0.17 * (k / n) ** 0.6 for k in range(n + 1)], n=8, mi=mi_tronco)
    top = pts[-1]
    tubo(ac, [top - Vector((0, 0, 0.8)), top + Vector((0, 0, 1.6))], [0.3, 0.24], n=8, mi=mi_hoja)
    n_h = rnd.randint(15, 19)
    for k in range(n_h):
        az = 2 * math.pi * k / n_h + rnd.uniform(-0.25, 0.25)
        el = rnd.uniform(-0.15, 1.15)
        seca = k % 6 == 0
        if seca:
            el = rnd.uniform(-1.2, -0.7)
        largo = rnd.uniform(5.4, 6.6) * (0.75 if seca else 1.0)
        d = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
        raq = []
        p = top + Vector((0, 0, 1.2))
        nq = 20
        for q in range(nq):
            raq.append(p.copy())
            p = p + d * (largo / (nq - 1))
            d = (d + Vector((0, 0, -0.085 - (0.12 if seca else 0)))).normalized()
        tubo(ac, raq, [0.06 * (1 - 0.6 * q / (nq - 1)) for q in range(nq)], n=4, mi=mi_seca if seca else mi_hoja)
        for q in range(2, nq):
            p = raq[q]
            t = (raq[min(q + 1, nq - 1)] - raq[q - 1]).normalized()
            lado_v = t.cross(Vector((0, 0, 1)))
            if lado_v.length < 1e-3:
                lado_v = Vector((1, 0, 0))
            lado_v.normalize()
            uq = q / nq
            lf = (1.25 * math.sin(math.pi * min(1.0, uq * 1.1)) ** 0.7 + 0.2) * (0.7 if seca else 1.0)
            for s in (-1, 1):
                for plano in (0.35, -0.25):
                    dl = (lado_v * s * (0.5 + plano) + Vector((0, 0, -0.85 if not seca else -1.2)) + t * 0.2).normalized()
                    hoja_simple(ac, p, dl, s, lf * rnd.uniform(0.85, 1.05), 0.09, 0.06, mi=mi_seca if seca else mi_hoja,
                                giro=rnd.uniform(-0.6, 0.6))


def guadual(ac, base, rnd, n=34, mi_culmo=0, mi_hoja=1):
    """Una mata de guadua: culmos verdes que suben juntos y se arquean hacia fuera (la mata se abre como un
    surtidor), con ramas en los nudos y follaje plumoso de hojas finas en la mitad de arriba."""
    b = Vector(base)
    for k in range(n):
        az = rnd.uniform(0, 2 * math.pi)
        r0 = rnd.uniform(0.0, 2.6)
        p0 = b + Vector((math.cos(az) * r0, math.sin(az) * r0, -0.3))
        h = rnd.uniform(14.0, 21.0)
        arco = rnd.uniform(1.2, 2.4) * (0.5 + r0 / 2.6)
        d = Vector((math.cos(az) * 0.06, math.sin(az) * 0.06, 1.0)).normalized()
        pts = []
        p = p0.copy()
        nq = 16
        for q in range(nq):
            pts.append(p.copy())
            p = p + d * (h / (nq - 1))
            d = (d + Vector((math.cos(az), math.sin(az), 0)) * arco * 0.11 * (q / nq) - Vector((0, 0, arco * 0.05 * (q / nq)))).normalized()
        tubo(ac, pts, [0.11 * (1 - 0.6 * q / (nq - 1)) for q in range(nq)], n=7, mi=mi_culmo)
        for q in range(4, nq):
            p = pts[q]
            for j in range(5 if q < nq - 3 else 6):
                dj = (Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-0.7, 0.1))).normalized() + (pts[q] - pts[q - 1]).normalized() * 0.4).normalized()
                L_ = rnd.uniform(0.6, 1.4)
                ramo = [p, p + dj * L_ * 0.5, p + dj * L_ + Vector((0, 0, -0.2))]
                tubo(ac, ramo, 0.012, n=3, mi=mi_culmo)
                for _ in range(18):
                    q2 = rnd.uniform(0.3, 1.0)
                    pp = Vector(ramo[0]).lerp(Vector(ramo[2]), q2)
                    dl = (dj * 0.6 + Vector((rnd.uniform(-0.7, 0.7), rnd.uniform(-0.7, 0.7), -0.9))).normalized()
                    hoja_simple(ac, pp, dl, 1, rnd.uniform(0.28, 0.42), 0.05, 0.25, mi=mi_hoja, giro=rnd.uniform(-0.8, 0.8))


def eje_cafetero(colm, colf, M):
    """El mundo de la izquierda: la ladera (medio), los cafetos, las palmas, la guadua, el sombrío y la bruma; la
    cordillera lejana va al fondo."""
    rnd = random.Random(11)
    ladera(colm, M)
    surcos(colm, M)
    # palmas de cera: en la loma B (potreros altos, a contraluz de la bruma) y alguna en el filo de la loma A
    ac = Acum()
    for (x, y, h) in [(-128, 470, 46), (-142, 492, 52), (-115, 500, 41), (-176, 520, 48), (-205, 548, 50), (-88, 452, 38),
                      (-98, 480, 44), (-240, 560, 47), (-262, 580, 52), (-160, 455, 40), (-66, 430, 34), (-124, 215, 30),
                      (-150, 230, 36), (-300, 600, 49)]:
        palma_cera(ac, (x, y, altura(x, y) - 0.5), h, rnd)
    objeto("palmas", ac.malla("palmas", [M["palma_tronco"], M["palma_hoja"], M["palma_seca"]]), colm)
    # guaduales en la cañada de la loma A y abajo junto al valle
    ac = Acum()
    for (x, y) in [(-70, 96), (-74, 120), (-26, 92), (-40, 108), (-52, 175)]:
        guadual(ac, (x, y, altura(x, y)), rnd, n=rnd.randint(26, 34))
    objeto("guadua", ac.malla("guadua", [M["guadua"], M["guadua_hoja"]]), colm)
    # sombrío: pocos árboles entre los cafetos; monte en el collado y en la falda de la loma B
    ac = Acum()
    for k in range(10):
        y = rnd.uniform(100, 220)
        x = -rnd.uniform(14, y * 0.6 + 8)
        arbol_sombrio(ac, (x, y, altura(x, y)), rnd.uniform(9, 14), rnd)
    for k in range(160):
        y = rnd.uniform(240, 560)
        x = -rnd.uniform(5, y * 0.62 + 10)
        if noise.noise(Vector((x / 70.0, y / 60.0, 8.0))) > -0.05 or y < 300:
            arbol_sombrio(ac, (x, y, altura(x, y)), rnd.uniform(11, 18), rnd)
    objeto("sombrio", ac.malla("sombrio", [M["tronco"], M["copa"]]), colm)
    # bruma: en el collado entre las lomas, en el valle del centro (donde se juntan los dos mundos) y al fondo
    for k, (x, y, w, h, z, dens) in enumerate([(-170, 300, 240, 20, -14, 0.3), (10, 360, 260, 24, -28, 0.32),
                                                (-40, 640, 420, 36, -10, 0.4), (60, 760, 520, 40, -28, 0.42),
                                                (-250, 950, 700, 60, 0, 0.42)]):
        me = malla(f"niebla_{k}", [(-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, 0, h), (-w / 2, 0, h)], [(0, 1, 2, 3)],
                   mat_bruma_niebla(f"niebla_{k}", dens, escala=2.5 / w), suave=False)
        objeto(f"niebla_{k}", me, colm, loc=(x, y, z))
    # la cordillera lejana: tres filos en la bruma (fondo)
    for k, (y0, amp, base, c0, c1) in enumerate([(1100, 210, 20, "#3e5a2c", "#2e4622"), (2200, 360, 40, "#43603a", "#35502e"),
                                                  (4200, 640, 60, "#55707a", "#4a6470")]):
        nx = 260
        vs, caras = [], []
        X0, X1 = -4200.0 * (y0 / 2200.0), 900.0 * (y0 / 2200.0)
        for j in range(3):
            for i in range(nx):
                x = X0 + (X1 - X0) * i / (nx - 1)
                yy = y0 + j * 160.0
                cresta = amp * (0.55 + 0.45 * noise.noise(Vector((x / (amp * 4.0), k * 3.1, 0.5))))
                cresta += amp * 0.18 * noise.noise(Vector((x / (amp * 1.1), k * 1.7, 2.5)))
                cresta *= 0.35 + 0.65 * suave(-x, -y0 * 0.15, y0 * 0.35)   # más bajas hacia la derecha (NY)
                z = SUELO_Z - 30 + (cresta + base) * (1.0 - 0.75 * j / 2) if j < 2 else SUELO_Z - 60
                vs.append((x, yy + 40 * noise.noise(Vector((x / 300.0, k, 3.0))), z))
        for j in range(2):
            for i in range(nx - 1):
                a = j * nx + i
                caras.append((a, a + 1, a + nx + 1, a + nx))
        objeto(f"cordillera_{k}", malla(f"cordillera_{k}", vs, caras, mat_montana(f"cordillera_{k}", c0, c1)), colf)


# ====================================================================================================== Nueva York
def escalera_incendio(ac, x0, x1, yf, z0, z1, piso=3.2, mi_metal=0, rnd=None):
    """Escalera de incendios de hierro negro en una fachada que mira a -Y (yf): balcones por piso con baranda de
    barrotes, escaleras en diagonal entre pisos y la escalera de mano abajo."""
    z = z0 + 4.2 - 0.25
    k = 0
    fondo = 1.05
    while z < z1 - 1.2:
        # plataforma (rejilla), baranda superior e intermedia y barrotes
        caja(ac, ((x0 + x1) / 2, yf - fondo / 2, z), (x1 - x0, fondo, 0.05), mi_metal)
        caja(ac, ((x0 + x1) / 2, yf - fondo, z + 0.95), (x1 - x0, 0.04, 0.04), mi_metal)
        caja(ac, ((x0 + x1) / 2, yf - fondo, z + 0.5), (x1 - x0, 0.025, 0.025), mi_metal)
        for xx in np.arange(x0, x1 + 0.01, 0.16):
            caja(ac, (xx, yf - fondo, z + 0.48), (0.026, 0.026, 0.95), mi_metal)
        for xx in (x0, x1):
            caja(ac, (xx, yf - fondo / 2, z + 0.95), (0.035, fondo, 0.035), mi_metal)
            caja(ac, (xx, yf - fondo / 2, z + 0.48), (0.018, fondo, 0.018), mi_metal)
        # ménsulas
        for xx in (x0 + 0.2, x1 - 0.2):
            caja(ac, (xx, yf - fondo / 2, z - 0.25), (0.05, fondo, 0.05), mi_metal, rot=0.0)
        # tramo de escalera al piso de abajo (largueros + peldaños)
        if k > 0:
            xa, xb = (x0 + 0.35, x0 + 0.35 + 2.3) if k % 2 else (x1 - 0.35 - 2.3, x1 - 0.35)
            for yy in (yf - 0.12, yf - 0.72):
                vs = []
                for (xx, zz) in ((xa, z - piso), (xb, z)) if k % 2 == 0 else ((xa, z), (xb, z - piso)):
                    vs.append((xx, yy, zz))
                tubo(ac, vs, 0.03, n=4, mi=mi_metal)
            for q in range(1, 12):
                t = q / 12
                xx = xa + (xb - xa) * t
                zz = (z - piso) + piso * (t if k % 2 == 0 else 1 - t)
                caja(ac, (xx, yf - 0.42, zz), (0.09, 0.6, 0.025), mi_metal)
        z += piso
        k += 1


def tanque_agua(ac, c, r=2.3, h=4.4, mi_madera=0, mi_metal=1, mi_techo=2):
    """Tanque de agua de madera en su torre: patas de acero con riostras, plataforma, duelas con aros de acero y el
    techo cónico con su remate."""
    x, y, z = c
    alto_patas = 3.2
    for k in range(6):
        a = 2 * math.pi * k / 6
        px, py = x + math.cos(a) * r * 0.8, y + math.sin(a) * r * 0.8
        tubo(ac, [(px, py, z), (px, py, z + alto_patas)], 0.11, n=6, mi=mi_metal)
        b = 2 * math.pi * (k + 1) / 6
        qx, qy = x + math.cos(b) * r * 0.8, y + math.sin(b) * r * 0.8
        tubo(ac, [(px, py, z + 0.3), (qx, qy, z + alto_patas - 0.3)], 0.04, n=4, mi=mi_metal)
        tubo(ac, [(qx, qy, z + 0.3), (px, py, z + alto_patas - 0.3)], 0.04, n=4, mi=mi_metal)
    caja(ac, (x, y, z + alto_patas), (r * 2.3, r * 2.3, 0.2), mi_metal)
    zb = z + alto_patas + 0.1
    # cuba: duelas (un cilindro de muchas caras con la madera; el material pinta las juntas)
    n = 40
    vs, caras, uv = [], [], []
    for j in range(2):
        for i in range(n):
            a = 2 * math.pi * i / n
            rr = r * (1.0 if j == 0 else 0.97)
            vs.append((x + rr * math.cos(a), y + rr * math.sin(a), zb + h * j))
            uv.append((i / n, j))
    for i in range(n):
        caras.append((i, (i + 1) % n, n + (i + 1) % n, n + i))
    ac.add(vs, caras, uv, mi_madera)
    # aros
    for k in range(7):
        zz = zb + 0.25 + (h - 0.5) * k / 6
        pts = [(x + (r + 0.025) * math.cos(2 * math.pi * i / 48), y + (r + 0.025) * math.sin(2 * math.pi * i / 48), zz) for i in range(49)]
        tubo(ac, pts, 0.022, n=4, mi=mi_metal)
    # techo cónico y remate
    vs = [(x + r * 1.06 * math.cos(2 * math.pi * i / n), y + r * 1.06 * math.sin(2 * math.pi * i / n), zb + h) for i in range(n)]
    vs.append((x, y, zb + h + r * 0.62))
    ac.add(vs, [(i, (i + 1) % n, n) for i in range(n)], mi=mi_techo)
    tubo(ac, [(x, y, zb + h + r * 0.6), (x, y, zb + h + r * 0.6 + 0.35)], [0.08, 0.03], n=6, mi=mi_metal)
    # escalera de gato
    tubo(ac, [(x - 0.25, y - r - 0.1, z + 0.2), (x - 0.25, y - r - 0.1, zb + h + 0.2)], 0.025, n=4, mi=mi_metal)
    tubo(ac, [(x + 0.25, y - r - 0.1, z + 0.2), (x + 0.25, y - r - 0.1, zb + h + 0.2)], 0.025, n=4, mi=mi_metal)
    for k in range(int((zb + h - z) / 0.35)):
        caja(ac, (x, y - r - 0.1, z + 0.4 + k * 0.35), (0.5, 0.03, 0.03), mi_metal)


def mat_madera_tanque():
    m, n, b = nuevo("tanque_madera")
    co = n.coords("Object")
    uvn = n.add("ShaderNodeUVMap")
    uvn.uv_map = "UVMap"
    s = n.sep(uvn.outputs["UV"])
    duela = n.math("FRACT", n.math("MULTIPLY", s[0], 40.0))
    junta = n.math("MAXIMUM", n.rampa(duela, 0.0, 0.06, 1.0, 0.0), n.rampa(duela, 0.94, 1.0))
    r = n.ruido(1.5, n.escalar(co, (4.0, 4.0, 0.5)), det=6)
    tono = n.add("ShaderNodeTexWhiteNoise")
    n.link(n.math("FLOOR", n.math("MULTIPLY", s[0], 40.0)), tono.inputs["W"] if "W" in tono.inputs else tono.inputs[0])
    c = n.mix(n.rampa(r, 0.3, 0.7), lin("#6e5440"), lin("#4a3a2e"))
    c = n.mix(n.math("MULTIPLY", tono.outputs[0], 0.4), c, lin("#8a7058"))
    c = n.mix(n.math("MULTIPLY", junta, 0.8), c, lin("#1e1813"))
    c = n.mix(n.rampa(n.ruido(0.8, n.escalar(co, (1, 1, 6)), det=5), 0.55, 0.75, 0.0, 0.5), c, lin("#2a221c"))
    MT.conectar(n, c, b, "Base Color")
    MT.P(b, rough=0.88)
    MT.conectar(n, n.bump(junta, 0.6, 0.01), b, "Normal")
    MT.bruma(m, 1.3)
    return m


# ---- fachadas de verdad (vuelta de realismo, 2026-12-23): ventanas con hueco, mochetas, vidrio retranqueado,
# marcos, dinteles y alféizares de piedra, cortinas, ventanas encendidas cálidas, aires acondicionados y la mugre que
# chorrea bajo los alféizares. El ladrillo es el de la avenida de metro.py (aparejo con mortero y relieve).
# Índices de material de la malla: ver MATS_FACHADA.
MATS_FACHADA = ("ladrillo", "piedra_marco", "vidrio_ventana", "ventana_luz", "cortina", "marco_ventana", "aire", "mugre")


def fachada_real(ac, eje, plano, u0, u1, z0, z1, rnd, mi_lad=0, piso=3.2, paso=2.45, hueco=(1.05, 1.68), fondo=0.3,
                 luz=0.07, cortina=0.3, aire=0.14):
    """Una fachada que mira a -Y (eje 'y': plano y = plano, u = x) o a -X (eje 'x': plano x = plano, u = y), de z0 a z1.
    El muro es una placa con huecos (u0..u1); cada hueco tiene mochetas de `fondo` m, el vidrio al fondo y su marco."""
    def P(u, n, z):
        return (u, plano + n, z) if eje == "y" else (plano + n, u, z)

    def quad(a, b, c, d, mi, uv=None):
        ac.add([P(*a), P(*b), P(*c), P(*d)], [(0, 1, 2, 3)], uv or [(0, 0), (1, 0), (1, 1), (0, 1)], mi)

    def box(u, n, z, du, dn, dz, mi):
        c = P(u, n, z)
        d = (du, dn, dz) if eje == "y" else (dn, du, dz)
        caja(ac, c, d, mi)

    W = u1 - u0
    nb = max(1, int((W - 1.2) / paso))
    margen = (W - nb * paso) / 2
    cols = [u0 + margen + paso * (i + 0.5) for i in range(nb)]
    hw, hh = hueco
    filas = []
    z = z0 + 4.2
    while z + hh + 0.6 < z1 - 1.2:
        filas.append(z)
        z += piso
    # la placa del muro: bandas horizontales completas y, en cada fila de ventanas, los machones entre huecos
    zs = [z0] + [v for f in filas for v in (f, f + hh)] + [z1]
    for i in range(0, len(zs) - 1, 2):
        quad((u0, 0, zs[i]), (u1, 0, zs[i]), (u1, 0, zs[i + 1]), (u0, 0, zs[i + 1]), mi_lad)
    for f in filas:
        bordes = [u0] + [v for c in cols for v in (c - hw / 2, c + hw / 2)] + [u1]
        for i in range(0, len(bordes) - 1, 2):
            quad((bordes[i], 0, f), (bordes[i + 1], 0, f), (bordes[i + 1], 0, f + hh), (bordes[i], 0, f + hh), mi_lad)
    for f in filas:
        for c in cols:
            a, b = c - hw / 2, c + hw / 2
            t, s = f + hh, f
            # mochetas (el grueso del muro)
            quad((a, 0, s), (a, fondo, s), (a, fondo, t), (a, 0, t), mi_lad)
            quad((b, fondo, s), (b, 0, s), (b, 0, t), (b, fondo, t), mi_lad)
            quad((a, fondo, t), (b, fondo, t), (b, 0, t), (a, 0, t), mi_lad)
            quad((a, 0, s), (b, 0, s), (b, fondo, s), (a, fondo, s), 1)
            r = rnd.random()
            vid = 3 if r < luz else 2
            quad((a, fondo - 0.04, s), (b, fondo - 0.04, s), (b, fondo - 0.04, t), (a, fondo - 0.04, t), vid)
            if vid == 2 and rnd.random() < cortina:      # cortina recogida a un lado o a media altura
                if rnd.random() < 0.5:
                    lado = rnd.choice((a, b - hw * 0.42))
                    quad((lado, fondo - 0.02, s), (lado + hw * 0.42, fondo - 0.02, s), (lado + hw * 0.42, fondo - 0.02, t), (lado, fondo - 0.02, t), 4)
                else:
                    zz = t - hh * rnd.uniform(0.3, 0.55)
                    quad((a, fondo - 0.02, zz), (b, fondo - 0.02, zz), (b, fondo - 0.02, t), (a, fondo - 0.02, t), 4)
            # marco y guillotina (bastidor de madera pintada)
            for uu in (a + 0.04, b - 0.04):
                box(uu, fondo - 0.07, (s + t) / 2, 0.08, 0.07, hh, 5)
            box(c, fondo - 0.07, t - 0.04, hw, 0.07, 0.08, 5)
            box(c, fondo - 0.09, (s + t) / 2 + 0.02, hw, 0.09, 0.07, 5)
            box(c, fondo - 0.07, (s + t) / 2 + 0.38, 0.035, 0.05, hh * 0.45, 5)
            # dintel y alféizar de piedra
            box(c, -0.03, t + 0.13, hw + 0.36, 0.14, 0.26, 1)
            box(c, -0.06, s - 0.05, hw + 0.2, 0.2, 0.1, 1)
            # mugre que chorrea bajo el alféizar (calcomanía con alfa)
            ac.add([P(a - 0.12, -0.004, s - 1.7), P(b + 0.12, -0.004, s - 1.7), P(b + 0.12, -0.004, s - 0.1), P(a - 0.12, -0.004, s - 0.1)],
                   [(0, 1, 2, 3)], [(0, 0), (1, 0), (1, 1), (0, 1)], 7)
            if rnd.random() < aire and vid == 2:      # aire acondicionado en la ventana de abajo
                box(c, -0.18, s + 0.24, 0.66, 0.5, 0.42, 6)
                box(c, -0.18, s + 0.03, 0.7, 0.5, 0.04, 6)
    return filas


def cornisa(ac, eje, plano, u0, u1, z, mi=1, vuelo=0.7):
    """Cornisa de lámina con ménsulas: tres escalones y una fila de ménsulas debajo."""
    def box(u, n, zz, du, dn, dz):
        caja(ac, (u, plano + n, zz) if eje == "y" else (plano + n, u, zz), (du, dn, dz) if eje == "y" else (dn, du, dz), mi)
    W = u1 - u0
    c = (u0 + u1) / 2
    box(c, -vuelo / 2, z + 0.15, W + 2 * vuelo, vuelo, 0.3)
    box(c, -vuelo * 0.35, z - 0.1, W + vuelo, vuelo * 0.7, 0.2)
    box(c, -0.12, z - 0.35, W + 0.3, 0.24, 0.3)
    k = u0 + 0.35
    while k < u1 - 0.3:
        box(k, -vuelo * 0.4, z - 0.32, 0.18, vuelo * 0.8, 0.5)
        k += 0.75
    # friso con un dentellón
    box(c, -0.05, z - 0.75, W + 0.1, 0.1, 0.25)


def mat_mugre():
    """Chorreones de mugre bajo los alféizares: oscuros arriba, se deshilachan hacia abajo."""
    m, n, b = nuevo("mugre_alfeizar")
    t = m.node_tree
    out = next(x for x in t.nodes if x.type == "OUTPUT_MATERIAL")
    uvn = n.add("ShaderNodeUVMap")
    uvn.uv_map = "UVMap"
    s = n.sep(uvn.outputs["UV"])
    vec = n.add("ShaderNodeCombineXYZ")
    n.link(n.math("MULTIPLY", s[0], 9.0), vec.inputs[0])
    n.link(n.math("MULTIPLY", s[1], 0.6), vec.inputs[1])
    info = n.add("ShaderNodeObjectInfo")
    n.link(n.math("MULTIPLY", n.sep(n.coords("Object"))[0], 3.1), vec.inputs[2])
    hilos = n.rampa(n.ruido(1.8, vec.outputs[0], det=4), 0.42, 0.7)
    caida = n.math("POWER", s[1], 1.6)
    lados = n.math("MULTIPLY", n.rampa(s[0], 0.0, 0.25), n.rampa(s[0], 0.75, 1.0, 1.0, 0.0))
    a = n.math("MULTIPLY", n.math("MULTIPLY", hilos, caida), n.math("MULTIPLY", lados, 0.55))
    MT.P(b, color=lin("#1c1410"), rough=0.9)
    tr = n.add("ShaderNodeBsdfTransparent")
    mx = n.add("ShaderNodeMixShader")
    n.link(a, mx.inputs[0])
    n.link(tr.outputs[0], mx.inputs[1])
    n.link(b.outputs[0], mx.inputs[2])
    for lk in list(out.inputs["Surface"].links):
        t.links.remove(lk)
    n.link(mx.outputs[0], out.inputs["Surface"])
    void = info
    return m


def edificio_real(colm, M, nombre, x0, x1, yf, fondo_ed, alto, rnd, mat="ladrillo_av", costado=False, tanque=None, escalera=None,
                  esc=None, tq=None):
    """Un edificio de ladrillo con la fachada de frente (y el costado izquierdo si se ve) de verdad, cornisa, pretil."""
    z0, z1 = SUELO_Z, SUELO_Z + alto
    ac = Acum()
    fachada_real(ac, "y", yf, x0, x1, z0, z1, rnd)
    cornisa(ac, "y", yf, x0, x1, z1 - 0.6)
    if costado:
        fachada_real(ac, "x", x0, yf, yf + fondo_ed, z0, z1, rnd)
        cornisa(ac, "x", x0, yf, yf + fondo_ed, z1 - 0.6)
    mats = [M[mat]] + [M[k] for k in MATS_FACHADA[1:]]
    objeto(nombre + "_fachada", ac.malla(nombre + "_fachada", mats, suave=False), colm)
    # el volumen, metido 0,32 m (detrás de los vidrios), y el pretil de la azotea
    MT.cajas(nombre, [((x0 + x1) / 2 + (0.32 if costado else 0) / 2, yf + 0.32 + (fondo_ed - 0.32) / 2, (z0 + z1) / 2,
                       x1 - x0 - (0.32 if costado else 0), fondo_ed - 0.32, alto - 0.02)], M[mat], colm)
    MT.cajas(nombre + "_pretil", [((x0 + x1) / 2, yf + 0.2, z1 + 0.45, x1 - x0, 0.4, 0.9),
                                  (x0 + 0.2, yf + fondo_ed / 2, z1 + 0.45, 0.4, fondo_ed, 0.9)], M[mat], colm)
    MT.cajas(nombre + "_remate", [((x0 + x1) / 2, yf + 0.2, z1 + 0.93, x1 - x0 + 0.1, 0.5, 0.08)], M["piedra_marco"], colm)
    if escalera and esc is not None:
        a, b = escalera
        escalera_incendio(esc, a, b, yf - 0.02, z0, z1 - 0.6)
    if tanque and tq is not None:
        tanque_agua(tq, tanque[:3], r=tanque[3], h=tanque[4])


def nueva_york(colm, colf, M):
    """Nueva York a la derecha: un edificio de ladrillo cerca (55 m: se lee el aparejo, las ventanas con hueco, la
    escalera de incendios y el tanque de agua), la manzana a 150 m con las mismas fachadas, una fila más alta detrás,
    y el skyline en la bruma (solo él y la cordillera se desvanecen)."""
    rnd = random.Random(2412)
    esc = Acum()
    tq = Acum()
    # el de cerca: frente a -Y en y = 52 y el costado que mira al valle (y al sol) en x = 9
    edificio_real(colm, M, "ny_cerca", 9.0, 33.0, 52.0, 22.0, 21.0, rnd, "ladrillo_av", costado=True,
                  tanque=(20.5, 63.0, SUELO_Z + 21.0 + 0.9, 1.95, 3.9), escalera=(14.2, 20.6), esc=esc, tq=tq)
    # la manzana a 150-175 m: alturas y retranqueos distintos
    x = 36.0
    lista = [(16, 17, 150, "ladrillo_av"), (20, 23, 158, "ladrillo_rojo"), (14, 15, 146, "ladrillo_av"),
             (22, 27, 170, "piedra_ny"), (18, 19, 152, "ladrillo_rojo"), (24, 24, 164, "ladrillo_av"),
             (20, 29, 176, "ladrillo_rojo"), (26, 21, 156, "ladrillo_av"), (22, 25, 166, "ladrillo_rojo")]
    x = 2.0
    for k, (w, h, yf, mat) in enumerate(lista):
        tanque = None
        if k in (1, 4, 6):
            tanque = (x + w * rnd.uniform(0.35, 0.65), yf + 12.0, SUELO_Z + h + 0.9, rnd.uniform(2.0, 2.5), rnd.uniform(3.9, 4.6))
        escalera = (x + w * 0.2, x + w * 0.2 + min(7.0, w * 0.45)) if k in (0, 1, 3, 4, 6) else None
        edificio_real(colm, M, f"ny_{k}", x, x + w, yf, 26.0, h, rnd, mat, costado=(k == 0), tanque=tanque, escalera=escalera,
                      esc=esc, tq=tq)
        if k in (3, 6):   # retranqueo: un cuerpo más alto y más atrás
            hb = h + rnd.uniform(8, 14)
            edificio_real(colm, M, f"ny_{k}b", x + 3, x + w - 3, yf + 10, 14.0, hb, rnd, mat)
        x += w + rnd.uniform(0.0, 0.6)
    # segunda fila, más atrás y más alta (las fachadas sencillas de metro.py: a 250 m ya no se distingue el hueco)
    FB = {k: bmesh.new() for k in ("piedra_marco", "marco_ventana", "aire", "vidrio_ventana", "ventana_luz", "negro_mate")}
    x = 4.0
    while x < 330:
        w = rnd.uniform(16, 30)
        h = rnd.uniform(26, 46)
        yf = rnd.uniform(240, 300)
        mat = rnd.choice(("ladrillo_av", "ladrillo_rojo", "piedra_ny", "ladrillo"))
        MT.cajas(f"ny2_{int(x)}", [(x + w / 2, yf + 15, SUELO_Z + h / 2, w, 30, h), (x + w / 2, yf + 0.2, SUELO_Z + h + 0.5, w + 0.6, 0.8, 1.0)],
                 M[mat], colm)
        MT.fachada(FB, rnd, False, -1, yf, x, x + w, h, z0=SUELO_Z)
        if rnd.random() < 0.45:
            tanque_agua(tq, (x + w * rnd.uniform(0.3, 0.7), yf + 12, SUELO_Z + h), r=2.5, h=4.6)
        x += w + rnd.uniform(0.5, 4)
    for k, bm in FB.items():
        MT.bm_a_objeto("ny_fachadas_" + k, bm, [M[k]], colm)
    objeto("ny_escaleras", esc.malla("ny_escaleras", [M["hierro"]], suave=False), colm)
    objeto("ny_tanques", tq.malla("ny_tanques", [M["tanque_madera"], M["hierro"], M["techo_tanque"]], suave=False), colm)
    MT.cajas("ny_calle", [(160, 400, SUELO_Z - 0.5, 400, 800, 1.0)], M["asfalto"], colm)
    # skyline (fondo): más torres, retranqueos, coronas y mástiles; se van en la bruma con la distancia
    for i in range(230):
        y = rnd.uniform(900, 4200)
        xr = rnd.uniform(0.0, 1.0)
        xx = y * (0.1 + 0.58 * xr)
        w, d = rnd.uniform(22, 50), rnd.uniform(22, 50)
        h = rnd.uniform(50, 190) * (0.45 + 0.8 * suave(xr, 0.0, 0.45)) * (0.7 + 0.3 * suave(y, 900, 2000))
        if rnd.random() < 0.12 and y > 2200:
            h = rnd.uniform(200, 300)
        if xr < 0.22:
            h = min(h, 0.07 * y)      # cerca del centro (detrás del vapor), torres más bajas
        mat = rnd.choice((M["torre"], M["torre"], M["piedra"], M["ladrillo"], M["piedra"]))
        lista = [(xx, y, SUELO_Z + h / 2, w, d, h)]
        zt = SUELO_Z + h
        for _ in range(rnd.choice((0, 1, 2, 2, 3))):
            w, d = w * rnd.uniform(0.6, 0.8), d * rnd.uniform(0.6, 0.8)
            h2 = h * rnd.uniform(0.08, 0.2)
            lista.append((xx, y, zt + h2 / 2, w, d, h2))
            zt += h2
        if rnd.random() < 0.25:
            lista.append((xx, y, zt + 3, w * 0.5, d * 0.5, 6))            # caja de máquinas / corona
        if rnd.random() < 0.12:
            lista.append((xx, y, zt + 20, 1.2, 1.2, 40))                 # mástil
        MT.cajas(f"torre_{i}", lista, mat, colf)
    ex, ey = 760.0, 2900.0
    pisos = [(70, 50, 0, 25), (58, 42, 25, 90), (44, 34, 90, 250), (30, 26, 250, 285), (22, 20, 285, 300), (14, 14, 300, 312)]
    MT.cajas("aguja", [(ex, ey, SUELO_Z + (a + b_) / 2, w, d, b_ - a) for (w, d, a, b_) in pisos], M["piedra"], colf)
    bm = bmesh.new()
    MT.cilindro_bm(bm, (ex, ey, SUELO_Z + 312), 3.0, 18, "Z", 16, r2=2.2)
    MT.cilindro_bm(bm, (ex, ey, SUELO_Z + 330), 1.0, 55, "Z", 12, r2=0.2)
    MT.bm_a_objeto("aguja_mastil", bm, [M["piedra"]], colf)
    # el suelo lejano bajo el skyline y la cordillera (para que el fondo no enseñe cielo bajo el horizonte)
    MT.cajas("suelo_lejano", [(0, 3000, SUELO_Z - 40, 12000, 5000, 2)], M["asfalto"], colf)


# ====================================================================================================== el pretil y la taza
def pretil(col, M):
    ac = Acum()
    # la losa de piedra (con un leve bisel en el canto de delante) y el muro de estuco debajo
    caja(ac, (0, 0.02, -0.04), (8.0, 0.44, 0.08), 0)
    caja(ac, (0, 0.03, -0.62), (8.0, 0.34, 1.08), 1)
    objeto("pretil", ac.malla("pretil", [M["piedra_pretil"], M["estuco"]], suave=False), col)


def taza_ny(col, M):
    prod = {"slug": "finca-ny", "liquido": [{"pos": 0, "color": "#8a5a34"}, {"pos": 1, "color": "#c9a070"}],
            "extras": ["arte:corazon"]}
    raiz, techo = B.taza("caliente", prod, col, M, escala=1.0, yaw=-24.0)
    raiz.location = (0.0, 0.0, 0.0)
    return raiz, techo


def cinta_vapor(col, nombre, pts, anchos, giro, mat, n_v=9):
    """Una cinta (tira) por una polilínea: el ancho por punto y un giro (rad) a lo largo; uv u a lo largo, v a lo ancho."""
    P = [Vector(p) for p in pts]
    vs, uv, caras = [], [], []
    nu = len(P)
    for k, p in enumerate(P):
        t = (P[min(k + 1, nu - 1)] - P[max(k - 1, 0)]).normalized()
        # normal de la cinta: hacia la cámara (-Y) girada por el giro alrededor de t
        cam = Vector((0, -1, 0))
        w = t.cross(cam)
        if w.length < 1e-4:
            w = Vector((1, 0, 0))
        w.normalize()
        w = Matrix.Rotation(giro[k], 3, t) @ w
        for j in range(n_v):
            v = j / (n_v - 1)
            vs.append(tuple(p + w * (anchos[k] * (v - 0.5))))
            uv.append((k / (nu - 1), v))
    for k in range(nu - 1):
        for j in range(n_v - 1):
            a = k * n_v + j
            caras.append((a, a + n_v, a + n_v + 1, a + 1))
    o = objeto(nombre, malla(nombre, vs, caras, mat, suave=True, uv=uv), col)
    o.visible_shadow = False
    return o


def bezier(p0, p1, p2, p3, n):
    out = []
    for i in range(n):
        t = i / (n - 1)
        out.append(tuple((1 - t) ** 3 * Vector(p0) + 3 * (1 - t) ** 2 * t * Vector(p1) + 3 * (1 - t) * t * t * Vector(p2) + t ** 3 * Vector(p3)))
    return out


VAPOR = {
    # alto: cuánto sube el penacho sobre el pretil antes de irse de lado; izq / der: cuánto deriva cada brazo (m, a la
    # profundidad de la taza). Asimétrico: hacia la finca sube más y llega más lejos; hacia NY es más corto y bajo.
    "d": dict(alto=0.25, izq=0.46, der=0.34),
    "m": dict(alto=0.28, izq=0.29, der=0.22),
}


def trazo_vapor(rnd, lado, V, sem, n=72):
    """Un hilo de vapor: sube del café retorciéndose (ruido), se frena y deriva de lado, cada vez más turbulento."""
    z0 = 0.066
    alcance = (V["izq"] if lado < 0 else V["der"]) * rnd.uniform(0.55, 1.15)
    sube = V["alto"] * (1.0 if lado < 0 else 0.62) * rnd.uniform(0.75, 1.12)
    giro_t = rnd.uniform(0.18, 0.34)            # cuándo empieza a irse de lado
    caida = 0.0 if lado < 0 else rnd.uniform(0.02, 0.07)
    p0 = Vector((rnd.uniform(-0.024, 0.024), rnd.uniform(-0.02, 0.02), z0))
    pts = []
    for i in range(n):
        t = i / (n - 1)
        lat = suave(t, giro_t * 0.6, 1.0) ** 1.35
        p = Vector((p0.x * (1 - t) + lado * alcance * lat,
                    p0.y + 0.16 * t * rnd.uniform(0.9, 1.1),
                    z0 + sube * (1 - (1 - min(1.0, t / 0.85)) ** 2) - caida * suave(t, 0.7, 1.0)))
        amp = 0.003 + 0.04 * t ** 1.4
        q = Vector((p.x * 9.0 + sem, p.y * 9.0, p.z * 7.0 - sem * 0.3))
        p += noise.noise_vector(q) * amp
        pts.append(tuple(p))
    return pts


def vapor(col, enc):
    """El vapor: sube de la taza en hilos que se retuercen, se frena y se va deshaciendo de lado, más hacia la finca y
    un poco menos hacia NY. Cada hilo es una tira fina con alfa de hebras (sin volúmenes: determinista) que empieza y
    se deshace en un punto distinto: nada de cuerdas simétricas."""
    V = VAPOR[enc]
    rnd = random.Random(9)
    k = 0
    for lado, cuantos in ((-1, 7), (1, 6), (0, 5)):
        for j in range(cuantos):
            sem = k * 3.7 + 1.3
            if lado == 0:     # hilos que solo suben y se pierden sobre la taza
                pts = trazo_vapor(rnd, rnd.choice((-1, 1)), dict(V, izq=0.05, der=0.05, alto=V["alto"] * 0.8), sem)
            else:
                pts = trazo_vapor(rnd, lado, V, sem)
            n = len(pts)
            w0, w1 = 0.007, rnd.uniform(0.05, 0.1) * (V["izq"] / 0.42 if enc == "m" else 1.0)
            anchos = [w0 + (w1 - w0) * (i / (n - 1)) ** 1.15 for i in range(n)]
            giro = [rnd.uniform(-0.6, 0.6) + 1.6 * math.sin(i / (n - 1) * math.pi * rnd.uniform(1.0, 2.2) + sem) for i in range(n)]
            fin = rnd.uniform(0.45, 0.85) if lado else rnd.uniform(0.3, 0.6)
            fuerza = rnd.uniform(0.6, 0.85) if lado else rnd.uniform(0.35, 0.5)
            cinta_vapor(col, f"vapor_{k}", pts, anchos, giro, mat_vapor(f"vapor_{k}", fuerza, sem, fin))
            k += 1


def ramita_y_granos(col, M):
    """En el pretil, a la izquierda de la taza: una ramita de café con hojas y un racimo de cerezas maduras; unos
    granos tostados sueltos a los dos lados."""
    rnd = random.Random(21)
    ac = Acum()
    base = Vector((-0.30, 0.06, 0.0045))
    rama = [base + Vector((0.20 * q / 6, -0.05 * q / 6 + 0.01 * math.sin(q), 0.004 + 0.002 * math.sin(q * 1.3))) for q in range(7)]
    tubo(ac, rama, [0.0032 - 0.0014 * q / 6 for q in range(7)], n=6, mi=1)
    for q, (lado, ang) in enumerate([(1, 0.6), (-1, -0.7), (1, 0.9), (-1, -0.5)]):
        p = rama[1 + q]
        d = (Vector((0.6, 0.0, 0.0)) + Vector((0, lado * 0.9, 0.0))).normalized()
        me_h = PV.hoja(f"hoja_r{q}", rnd.uniform(0.10, 0.13), rnd.uniform(0.042, 0.05), M["hoja_cerca"], 3 + q, curva=0.16, pliegue=0.16)
        o = objeto(f"hoja_r{q}", me_h, col, loc=p)
        o.rotation_euler = (math.radians(rnd.uniform(-8, 8)), math.radians(rnd.uniform(-14, -4)), math.atan2(d.y, d.x) + rnd.uniform(-0.3, 0.3))
    # racimo de cerezas en el nudo del medio
    for j in range(9):
        c = rama[3] + Vector((rnd.uniform(-0.016, 0.016), rnd.uniform(-0.014, 0.014), 0.008 + rnd.uniform(0, 0.008)))
        me_c = PV.cereza_malla(f"cereza_r{j}", rnd.uniform(0.0078, 0.0092), M["cereza_cerca"] if j % 4 else M["pinton_cerca"], 30 + j)
        o = objeto(f"cereza_r{j}", me_c, col, loc=c)
        o.rotation_euler = (rnd.uniform(0, 6.28), rnd.uniform(0, 6.28), rnd.uniform(0, 6.28))
    objeto("ramita", ac.malla("ramita", [M["hoja_cerca"], M["rama"]]), col)
    # granos
    for j, (x, y) in enumerate([(-0.16, 0.03), (-0.13, -0.04), (-0.205, -0.07), (0.13, -0.03), (0.17, 0.04), (0.205, -0.065), (0.24, 0.02)]):
        vs, caras, sur, _ = G.forma_grano(PV.GRANO * 0.82, 50 + j)
        o = objeto(f"grano_p{j}", G.malla(f"grano_p{j}", vs, caras, sur, M["grano"]), col)
        o.location = (x, y, 0.0045)
        o.rotation_euler = (math.radians(180 if j % 3 else 0), 0, rnd.uniform(0, 6.28))


# ====================================================================================================== escena
def materiales():
    if not bpy.data.node_groups.get("cielo_color"):
        grupo_cielo_propio()
    if not bpy.data.node_groups.get("cielo_bruma"):
        grupo_bruma_propio()
    M = MT.materiales()
    M.update(L.materiales())         # sticker, etc. (latte)
    M["piedra_pretil"] = mat_piedra_pretil()
    M["estuco"] = mat_estuco()
    M["ladera"] = mat_terreno()
    M["hoja_cafe"] = mat_follaje("hoja_cafeto", "#0e2b10", "#1c4318", "#2d5a1f", brillo=0.2, trasl=0.15, bruma=1.0, coat=0.7)
    M["rama"] = mat_simple("rama_cafeto", "#5a4a32", 0.7, 1.0)
    c = PV.mat_cereza("cereza_lejos", "#c4160c", "#8a0a07")
    MT.bruma(c, 1.0)
    M["cereza"] = c
    c = PV.mat_cereza("pinton_lejos", "#e0701a", "#c0480e")
    MT.bruma(c, 1.0)
    M["pinton"] = c
    M["palma_tronco"] = mat_tronco_palma()
    M["palma_hoja"] = mat_follaje("palma_hoja", "#2c4a26", "#3d5a30", "#7e8f6a", brillo=0.45, trasl=0.25, bruma=1.0)
    M["palma_seca"] = mat_follaje("palma_seca", "#7a6a48", "#5e5238", brillo=0.7, trasl=0.1, bruma=1.0)
    M["guadua"] = mat_guadua()
    M["guadua_hoja"] = mat_follaje("guadua_hoja", "#2f5418", "#4c7424", "#6a8a30", brillo=0.45, trasl=0.3, bruma=1.0)
    M["tronco"] = mat_simple("tronco", "#4a3f32", 0.8, 1.4)
    M["copa"] = mat_follaje("copa_sombrio", "#1f4419", "#355e24", "#4c7030", brillo=0.5, trasl=0.15, bruma=1.0, escala_var=0.15)
    M["cortina"] = mat_simple("cortina", "#dccbb0", 0.85, 1.0, var="#bca586", escala=6.0)
    M["mugre"] = mat_mugre()
    M["hierro"] = mat_simple("hierro_ny", "#161412", 0.55, 1.3, var="#3a2416", escala=4.0, metal=0.3)
    M["tanque_madera"] = mat_madera_tanque()
    M["techo_tanque"] = mat_simple("techo_tanque", "#2c2620", 0.8, 1.3, var="#4a3b2e")
    M["ladrillo_rojo"] = ladrillo_variante("ladrillo_rojo", (0.2, 0.065, 0.04), (0.26, 0.1, 0.06), 1.3)
    M["piedra_ny"] = ladrillo_variante("piedra_ny", (0.36, 0.3, 0.24), (0.42, 0.36, 0.28), 1.3, ancho=0.6, fila=0.35)
    # la ramita del pretil: las hojas y cerezas de privados.py, sin bruma
    M["hoja_cerca"] = mat_hoja_cerca()
    M["cereza_cerca"] = PV.mat_cereza("cereza_cerca", "#b3170f", "#7d0a08")
    M["pinton_cerca"] = PV.mat_cereza("pinton_cerca", "#d8681a", "#b8440e")
    M["grano"] = PV.mat_grano_tostado()
    # ventanas que devuelven el sol de la tarde (naranja), no ventanas encendidas
    b_ = next(x for x in M["ventana_luz"].node_tree.nodes if x.type == "BSDF_PRINCIPLED")
    b_.inputs["Emission Color"].default_value = (1.0, 0.6, 0.3, 1.0)     # interior encendido, cálido
    b_.inputs["Emission Strength"].default_value = 1.1
    # las fachadas de metro.py: ladrillo_av lleva bruma 5 (la avenida a 100-400 m). Aquí están a 110-130 m: 1,3.
    for k in ("ladrillo_av", "piedra_marco", "marco_ventana", "aire", "vidrio_ventana", "ventana_luz"):
        nt = M[k].node_tree
        for x in nt.nodes:
            if x.type == "GROUP" and x.node_tree and x.node_tree.name.startswith("cielo_bruma"):
                x.inputs["Densidad"].default_value = 1.3
    return M


def ladrillo_variante(nombre, c0, c1, densidad, ancho=0.21, fila=0.075):
    # copia del ladrillo de la avenida (metro.py) con otro tono y otro aparejo
    m2 = bpy.data.materials["ladrillo_av"].copy()
    m2.name = nombre
    nt = m2.node_tree
    for x in nt.nodes:
        if x.type == "TEX_BRICK":
            x.inputs["Brick Width"].default_value = ancho
            x.inputs["Row Height"].default_value = fila
    mixes = [x for x in nt.nodes if x.type == "MIX" and x.data_type == "RGBA"]
    # el primer mix es el tono base del ladrillo (c1 → c1 alternativo)
    if mixes:
        mixes[0].inputs[6].default_value = c0 + (1.0,)
        mixes[0].inputs[7].default_value = c1 + (1.0,)
    for x in nt.nodes:
        if x.type == "GROUP" and x.node_tree and x.node_tree.name.startswith("cielo_bruma"):
            x.inputs["Densidad"].default_value = densidad
    return m2


CIELO = [  # (elevación del rayo en grados, color sRGB): bruma dorada de la tarde, más clara arriba (se funde con el crema)
    (-5.0, "#e9a56c"), (0.0, "#f3b57a"), (2.5, "#f5c693"), (7.0, "#ecc49c"), (14.0, "#dcc1a5"), (30.0, "#c9bfb4"), (70.0, "#bcbfc0")]
HALO_SOL = (0.55, 6.0)
CIELO_LUZ = 0.4           # fuerza del cielo para la luz (la cámara lo ve a MT.CIELO_FUERZA)    # intensidad y exponente del halo hacia el sol


def grupo_cielo_propio():
    """Reemplaza el grupo "cielo_color" de metro.py (dirección -> color del cielo) por una bruma dorada propia, antes
    de que metro.py arme el suyo: la bruma de cada material y el mundo usan este mismo color."""
    g = bpy.data.node_groups.new("cielo_color", "ShaderNodeTree")
    g.interface.new_socket("Vector", in_out="INPUT", socket_type="NodeSocketVector")
    g.interface.new_socket("Color", in_out="OUTPUT", socket_type="NodeSocketColor")
    nd, li = g.nodes, g.links
    gi, go = nd.new("NodeGroupInput"), nd.new("NodeGroupOutput")
    nrm = nd.new("ShaderNodeVectorMath"); nrm.operation = "NORMALIZE"; li.new(gi.outputs[0], nrm.inputs[0])
    sep = nd.new("ShaderNodeSeparateXYZ"); li.new(nrm.outputs[0], sep.inputs[0])
    asn = nd.new("ShaderNodeMath"); asn.operation = "ARCSINE"; li.new(sep.outputs[2], asn.inputs[0])
    deg = nd.new("ShaderNodeMath"); deg.operation = "MULTIPLY"; deg.inputs[1].default_value = 180.0 / math.pi
    li.new(asn.outputs[0], deg.inputs[0])
    rz = nd.new("ShaderNodeMapRange"); rz.inputs["From Min"].default_value = CIELO[0][0]
    rz.inputs["From Max"].default_value = CIELO[-1][0]; rz.clamp = True; li.new(deg.outputs[0], rz.inputs["Value"])
    ramp = nd.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.interpolation = "B_SPLINE"
    span = CIELO[-1][0] - CIELO[0][0]
    pos = [(e - CIELO[0][0]) / span for e, _ in CIELO]
    cr.elements[0].position, cr.elements[0].color = pos[0], lin(CIELO[0][1])
    cr.elements[1].position, cr.elements[1].color = pos[-1], lin(CIELO[-1][1])
    for p_, (_, c) in zip(pos[1:-1], CIELO[1:-1]):
        e = cr.elements.new(p_); e.color = lin(c)
    li.new(rz.outputs["Result"], ramp.inputs["Fac"])
    dot = nd.new("ShaderNodeVectorMath"); dot.operation = "DOT_PRODUCT"
    li.new(nrm.outputs[0], dot.inputs[0]); dot.inputs[1].default_value = MT.sol_dir()
    mx = nd.new("ShaderNodeMath"); mx.operation = "MAXIMUM"; mx.inputs[1].default_value = 0.0
    li.new(dot.outputs["Value"], mx.inputs[0])
    pw = nd.new("ShaderNodeMath"); pw.operation = "POWER"; pw.inputs[1].default_value = HALO_SOL[1]
    li.new(mx.outputs[0], pw.inputs[0])
    hal = nd.new("ShaderNodeMath"); hal.operation = "MULTIPLY_ADD"; hal.inputs[1].default_value = HALO_SOL[0]
    hal.inputs[2].default_value = 1.0
    li.new(pw.outputs[0], hal.inputs[0])
    m2 = nd.new("ShaderNodeVectorMath"); m2.operation = "SCALE"
    li.new(ramp.outputs["Color"], m2.inputs[0]); li.new(hal.outputs[0], m2.inputs["Scale"])
    li.new(m2.outputs[0], go.inputs[0])
    return g


BRUMA_D0 = 230.0     # m: hasta aquí nada de bruma (el cafetal, el edificio de cerca y la manzana quedan nítidos)
BRUMA_D = 2600.0     # m: escala de la bruma más allá (la loma B apenas; la cordillera y el skyline se desvanecen)
LUZ_CIELO = "#aab8cc"  # el cielo que alumbra las sombras: frío (contraste de color con el sol dorado)


def grupo_bruma_propio():
    """Reemplaza el grupo "cielo_bruma" de metro.py (antes de que lo arme): la misma mezcla con el color del cielo en
    la dirección de la vista, pero solo pasados BRUMA_D0 metros: lo cercano no se lava."""
    g = bpy.data.node_groups.new("cielo_bruma", "ShaderNodeTree")
    g.interface.new_socket("Shader", in_out="INPUT", socket_type="NodeSocketShader")
    so = g.interface.new_socket("Densidad", in_out="INPUT", socket_type="NodeSocketFloat")
    so.default_value = 1.0
    g.interface.new_socket("Shader", in_out="OUTPUT", socket_type="NodeSocketShader")
    nd, li = g.nodes, g.links
    gi, go = nd.new("NodeGroupInput"), nd.new("NodeGroupOutput")
    geo = nd.new("ShaderNodeNewGeometry")
    cam = nd.new("ShaderNodeCameraData")
    neg = nd.new("ShaderNodeVectorMath"); neg.operation = "SCALE"; neg.inputs["Scale"].default_value = -1.0
    li.new(geo.outputs["Incoming"], neg.inputs[0])
    sxyz = nd.new("ShaderNodeSeparateXYZ"); li.new(neg.outputs[0], sxyz.inputs[0])
    mz = nd.new("ShaderNodeMath"); mz.operation = "MAXIMUM"; mz.inputs[1].default_value = 0.02
    li.new(sxyz.outputs[2], mz.inputs[0])
    cxyz = nd.new("ShaderNodeCombineXYZ")
    li.new(sxyz.outputs[0], cxyz.inputs[0]); li.new(sxyz.outputs[1], cxyz.inputs[1]); li.new(mz.outputs[0], cxyz.inputs[2])
    sky = nd.new("ShaderNodeGroup"); sky.node_tree = bpy.data.node_groups["cielo_color"]
    li.new(cxyz.outputs[0], sky.inputs[0])
    emi = nd.new("ShaderNodeEmission")
    li.new(sky.outputs[0], emi.inputs["Color"])
    emi.inputs["Strength"].default_value = MT.CIELO_FUERZA * MT.BRUMA_TONO
    d0 = nd.new("ShaderNodeMath"); d0.operation = "SUBTRACT"; d0.inputs[1].default_value = BRUMA_D0
    li.new(cam.outputs["View Distance"], d0.inputs[0])
    d1 = nd.new("ShaderNodeMath"); d1.operation = "MAXIMUM"; d1.inputs[1].default_value = 0.0
    li.new(d0.outputs[0], d1.inputs[0])
    m1 = nd.new("ShaderNodeMath"); m1.operation = "MULTIPLY"; m1.inputs[1].default_value = -1.0 / BRUMA_D
    li.new(d1.outputs[0], m1.inputs[0])
    m2 = nd.new("ShaderNodeMath"); m2.operation = "MULTIPLY"
    li.new(m1.outputs[0], m2.inputs[0]); li.new(gi.outputs["Densidad"], m2.inputs[1])
    m3 = nd.new("ShaderNodeMath"); m3.operation = "EXPONENT"; li.new(m2.outputs[0], m3.inputs[0])
    m4 = nd.new("ShaderNodeMath"); m4.operation = "SUBTRACT"; m4.inputs[0].default_value = 1.0
    li.new(m3.outputs[0], m4.inputs[1])
    mx = nd.new("ShaderNodeMixShader")
    li.new(m4.outputs[0], mx.inputs[0]); li.new(gi.outputs[0], mx.inputs[1]); li.new(emi.outputs[0], mx.inputs[2])
    li.new(mx.outputs[0], go.inputs[0])
    return g


def luz():
    sc = bpy.context.scene
    w = bpy.data.worlds.new("cielo")
    nt = w.node_tree
    bg = next(n for n in nt.nodes if n.type == "BACKGROUND")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sky = nt.nodes.new("ShaderNodeGroup")
    sky.node_tree = MT.grupo_color_cielo()
    nt.links.new(tc.outputs["Generated"], sky.inputs[0])
    # la cámara ve el cielo dorado; la luz del cielo (sombras, rebotes) es más fría: contraste de color
    mixc = nt.nodes.new("ShaderNodeMix"); mixc.data_type = "RGBA"
    lpc = nt.nodes.new("ShaderNodeLightPath")
    nt.links.new(lpc.outputs["Is Camera Ray"], mixc.inputs[0])
    mixc.inputs[6].default_value = lin(LUZ_CIELO)
    nt.links.new(sky.outputs[0], mixc.inputs[7])
    nt.links.new(mixc.outputs[2], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = MT.CIELO_FUERZA
    # la cámara ve el cielo entero; para la luz rinde menos (el sol dorado manda, con sombras)
    lp = nt.nodes.new("ShaderNodeLightPath")
    mp = nt.nodes.new("ShaderNodeMapRange")
    mp.inputs["From Min"].default_value, mp.inputs["From Max"].default_value = 0.0, 1.0
    mp.inputs["To Min"].default_value, mp.inputs["To Max"].default_value = CIELO_LUZ, MT.CIELO_FUERZA
    nt.links.new(lp.outputs["Is Camera Ray"], mp.inputs["Value"])
    nt.links.new(mp.outputs["Result"], bg.inputs["Strength"])
    sc.world = w
    ld = bpy.data.lights.new("sol", "SUN")
    ld.energy = SOL_FUERZA
    ld.color = SOL_COLOR
    ld.angle = math.radians(0.8)
    o = objeto("sol", ld, sc.collection)
    o.rotation_euler = MT.sol_dir().to_track_quat("Z", "Y").to_euler()
    return o


def luces_producto(col_luz, col_producto):
    """Relleno suave de frente para la taza (el sol la toca de lado): solo ilumina la colección de la taza."""
    for nombre, pos, energia, tam, color in (("relleno", (0.55, -0.9, 0.35), 9.0, 0.9, (1.0, 0.9, 0.8)),
                                             ("contra", (-0.6, 0.7, 0.4), 6.0, 0.5, (1.0, 0.72, 0.48))):
        ld = bpy.data.lights.new(nombre, "AREA")
        ld.energy = energia
        ld.size = tam
        ld.color = color
        o = objeto(nombre, ld, col_luz, loc=pos)
        o.rotation_euler = (Vector((0, 0, 0.05)) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
        try:
            o.light_linking.receiver_collection = col_producto
        except Exception as e:
            print("light linking:", e)


def camara(enc):
    sc = bpy.context.scene
    c = CAMARAS[enc]
    cd = bpy.data.cameras.new("cam_" + enc)
    cd.lens = c["lente"]
    cd.sensor_width = 36.0
    cd.sensor_fit = c["fit"]
    cd.shift_y = c["sy"]
    cd.clip_start = 0.02
    cd.clip_end = 20000
    o = objeto("cam_" + enc, cd, sc.collection, loc=c["pos"])
    o.rotation_euler = Euler((math.radians(90 + c["pitch"]), 0, 0), "XYZ")
    sc.camera = o
    w, h = RES[enc if enc in RES else "d"]
    sc.render.resolution_x, sc.render.resolution_y = w, h
    return o


def construir(enc):
    MT.limpiar()
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)
    t0 = time.time()
    M = materiales()
    fondo = coleccion("fondo")
    medio = coleccion("medio")
    taza = coleccion("taza")
    eje_cafetero(medio, fondo, M)
    nueva_york(medio, fondo, M)
    pretil(taza, M)
    prod = coleccion("producto", taza)
    taza_ny(prod, M)
    ramita_y_granos(taza, M)     # fuera de la luz de producto: su reflejo grande blanqueaba las hojas
    vapor(taza, enc)
    luces = coleccion("luces")
    luz()
    luces_producto(luces, prod)
    print(f"escena armada en {time.time() - t0:.1f} s")
    return M


def ajustes(spp):
    MT.render_ajustes(spp)
    sc = bpy.context.scene
    cy = sc.cycles
    cy.transparent_max_bounces = 64
    cy.volume_bounces = 1
    enum = MT.enum
    enum(sc.view_settings, "view_transform", "AgX", "Filmic", "Standard")
    enum(sc.view_settings, "look", os.environ.get("FNY_LOOK", "AgX - Medium High Contrast"), "None")
    sc.view_settings.exposure = float(os.environ.get("FNY_EXPO", "0.25"))


def capa(nombre):
    """Deja a la vista de la cámara solo la colección de la capa; las demás siguen dando luz, sombra y reflejos."""
    sc = bpy.context.scene
    capas = {"fondo": "fondo", "medio": "medio", "taza": "taza"}
    if nombre not in capas:
        return
    for c in ("fondo", "medio", "taza"):
        for o in bpy.data.collections[c].all_objects:
            o.visible_camera = (c == nombre)
    if nombre != "fondo":
        sc.render.film_transparent = True
        MT.enum(sc.render.image_settings, "color_mode", "RGBA")


def arg(args, k, defecto=None, tipo=str):
    if k in args:
        return tipo(args[args.index(k) + 1])
    return defecto


def muestra(spp, pct, salida):
    """Look-dev de las plantas: un cafeto, una palma de cera (escalada) y una mata de guadua (escalada), a la luz."""
    MT.limpiar()
    M = materiales()
    col = coleccion("muestra")
    cafeto("cafeto_m", 101, col, M).location = (-0.9, 0, 0)
    ac = Acum()
    palma_cera(ac, (0, 0, 0), 44.0, random.Random(3))
    o = objeto("palma_m", ac.malla("palma_m", [M["palma_tronco"], M["palma_hoja"], M["palma_seca"]]), col)
    o.scale = (0.05,) * 3
    o.location = (0.6, 0.4, -0.2)
    ac = Acum()
    guadual(ac, (0, 0, 0), random.Random(5), n=22)
    o = objeto("guadua_m", ac.malla("guadua_m", [M["guadua"], M["guadua_hoja"]]), col)
    o.scale = (0.09,) * 3
    o.location = (1.9, 1.0, -0.2)
    ac = Acum()
    arbol_sombrio(ac, (0, 0, 0), 12.0, random.Random(7))
    o = objeto("sombrio_m", ac.malla("sombrio_m", [M["tronco"], M["copa"]]), col)
    o.scale = (0.12,) * 3
    o.location = (3.2, 1.6, -0.2)
    MT.cajas("suelo_m", [(0, 0, -0.25, 30, 30, 0.1)], M["ladera"], col)
    luz()
    ajustes(spp)
    sc = bpy.context.scene
    cd = bpy.data.cameras.new("cam_muestra")
    cd.lens = 35
    o = objeto("cam_muestra", cd, sc.collection, loc=(1.2, -5.2, 1.0))
    o.rotation_euler = Euler((math.radians(88), 0, 0), "XYZ")
    sc.camera = o
    sc.render.resolution_x, sc.render.resolution_y = 1600, 900
    sc.render.resolution_percentage = pct
    sc.render.filepath = salida
    bpy.ops.render.render(write_still=True)


def _main(args):
    MT.activar_gpu()
    if "--muestra" in args:
        muestra(arg(args, "--spp", 64, int), arg(args, "--pct", 50, int), arg(args, "--salida") or os.path.join(CRUDO, "muestra.png"))
        return
    enc = arg(args, "--encuadre", "d")
    nombre = arg(args, "--capa", "completo")
    spp = arg(args, "--spp", 256, int)
    pct = arg(args, "--pct", 100, int)
    construir(enc if enc in ("d", "m") else "d")
    ajustes(spp)
    sc = bpy.context.scene
    camara("x" if nombre == "detalle" else enc)
    sc.render.resolution_percentage = pct
    capa(nombre)
    if "--guardar" in args:
        os.makedirs(CRUDO, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(CRUDO, f"finca-ny-{enc}.blend"))
    salida = arg(args, "--salida") or os.path.join(CRUDO, enc, nombre + ".png")
    os.makedirs(os.path.dirname(salida), exist_ok=True)
    sc.render.filepath = salida
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    print(f"RENDER {salida}: {time.time() - t0:.1f} s")


if __name__ == "__main__" and "--" in sys.argv:
    try:
        _main(sys.argv[sys.argv.index("--") + 1:])
    except Exception:
        traceback.print_exc()
        sys.exit(1)
