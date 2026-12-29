"""Home de NY Workcafe, "Te esperamos en la Calle 22 # 23-23": Del aire a la esquina (2026-12-28). Cycles, US$0.

Manizales al atardecer, de verdad: el relieve real (teselas SRTM) con el Nevado del Ruiz al sureste, la ciudad sobre su
cuchilla con sus ~11.800 edificios del centro sacados de las huellas de OpenStreetMap y las luces de ~50.000 más en las
lomas, las calles de OSM con sus faroles, las laderas de cafetal en surcos. La cámara baja desde lo alto hasta la
cuadra de la Calle 22 # 23-23 (Edificio Concha López, Local 102): la esquina con la Carrera 23, la Catedral Basílica al
frente, la Plaza de Bolívar detrás. Un pin dorado con el logo de NY Workcafe aterriza en la puerta del café. La luz pasa
de la hora dorada a la azul durante la bajada (el sol baja, las ventanas y los faroles se encienden).

Los datos los prepara tools/blender/ubicacion_datos.py (tools/media/crudo/ubicacion/datos.json; © colaboradores de
OpenStreetMap, ODbL). Unidades en metros: x al este, y al norte; el origen en el centro de la huella del Concha López,
z = 0 a la altura del terreno en la puerta del café.

Uso (un render por proceso: Metal tumba Blender 5.3 si se encadenan varios en una sesión):

    B=/Applications/Blender.app/Contents/MacOS/Blender
    $B -b --python tools/blender/ubicacion.py -- --encuadre d --t 1 --pct 50 --spp 32      # look-dev de un fotograma
    $B -b --python tools/blender/ubicacion.py -- --encuadre d --cuadro 7 --n 20             # el fotograma 7 de 20
    sh tools/blender/ubicacion-render.sh d m                                              # la secuencia y el fijo

Flags: --encuadre d|m, --t T (0..1, posición en la bajada) o --cuadro I --n N, --pct, --spp, --salida RUTA,
--guardar (deja el .blend). Cada render escribe al lado un .json con la proyección de las etiquetas (letreros,
referencias, pin) en ese fotograma, para la página.
"""
import bpy, bmesh, json, math, os, random, sys, time, traceback
import numpy as np
from mathutils import Vector, Matrix, Euler
from bpy_extras.object_utils import world_to_camera_view

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import metro as MT

RAIZ = os.path.abspath(os.path.join(AQUI, "..", ".."))
CRUDO = os.path.join(RAIZ, "tools", "media", "crudo", "ubicacion")
LOGO = os.path.join(RAIZ, "ny-workcafe", "assets", "img", "logo.png")
lin = MT.lin


class NN(MT.N):
    """MT.N con nodos Math de tres entradas (MULTIPLY_ADD, etc.)."""

    def math(self, op, a, b=None, c=None, clamp=False):
        nd = self.n.new("ShaderNodeMath")
        nd.operation = op
        nd.use_clamp = bool(clamp)
        for i, x in enumerate((a, b, c)):
            if x is None:
                continue
            if isinstance(x, (int, float)):
                nd.inputs[i].default_value = x
            else:
                self.l.new(x, nd.inputs[i])
        return nd.outputs[0]


def nuevo_mat(nombre):
    m, n, b = MT.nuevo_mat(nombre)
    return m, NN(m), b

RES = {"d": (1920, 1080), "m": (1080, 1920)}
SOL_AZ_DEG = 247.0          # puesta de sol de finales de diciembre a 5° N (desde el norte, hacia el este)
DATOS = None
Z0 = 0.0


def cargar_datos():
    global DATOS, Z0
    with open(os.path.join(CRUDO, "datos.json")) as f:
        DATOS = json.load(f)
    for k in ("dem_lejos", "dem_region", "dem_ciudad", "dem_centro"):
        D = DATOS[k]
        D["H"] = np.asarray(D["h"], np.float64)
        del D["h"]
    # el centro: suavizar el DSM (SRTM trae algo de los edificios y árboles: las calles ondularían)
    DATOS["dem_centro"]["H"] = suavizar(DATOS["dem_centro"]["H"], 2.2)
    p = DATOS["puerta"]
    Z0 = float(altura_np(np.array([p[0]]), np.array([p[1]]), absoluta=True)[0])


def suavizar(H, sigma):
    r = int(3 * sigma)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    P = np.pad(H, r, mode="edge")
    P = np.apply_along_axis(lambda v: np.convolve(v, k, mode="valid"), 0, P)
    P = np.apply_along_axis(lambda v: np.convolve(v, k, mode="valid"), 1, P)
    return P


def muestrear(D, x, y):
    R, paso, n = D["radio"], D["paso"], D["n"]
    fx = (x + R) / paso
    fy = (y + R) / paso
    ok = (fx >= 0) & (fy >= 0) & (fx <= n - 1) & (fy <= n - 1)
    i0 = np.clip(np.floor(fx).astype(int), 0, n - 2)
    j0 = np.clip(np.floor(fy).astype(int), 0, n - 2)
    tx = np.clip(fx - i0, 0, 1)
    ty = np.clip(fy - j0, 0, 1)
    H = D["H"]
    a = H[j0, i0] * (1 - tx) + H[j0, i0 + 1] * tx
    b = H[j0 + 1, i0] * (1 - tx) + H[j0 + 1, i0 + 1] * tx
    return a * (1 - ty) + b * ty, ok


def altura_np(x, y, absoluta=False):
    """Altura del terreno en (x, y): la rejilla más fina que cubra el punto (z relativa a Z0)."""
    x = np.asarray(x, np.float64)
    y = np.asarray(y, np.float64)
    z, ok = muestrear(DATOS["dem_lejos"], x, y)
    for k in ("dem_region", "dem_ciudad", "dem_centro"):
        zk, okk = muestrear(DATOS[k], x, y)
        D = DATOS[k]
        # mezcla suave en el último 6 % del borde (no hay escalón entre rejillas)
        m = np.clip((D["radio"] - np.maximum(np.abs(x), np.abs(y))) / (0.06 * D["radio"]), 0, 1) * okk
        z = z * (1 - m) + zk * m
    return z if absoluta else z - Z0


def alt(x, y):
    return float(altura_np(np.array([x]), np.array([y]))[0])


# ====================================================================================================== mallas
def malla_np(nombre, verts, polys, mats=(), indices_mat=None, uv=None, atributos=None, suave=False):
    """verts (N,3); polys: lista de listas de índices (o array (M,k)). uv: (total_loops, 2) en el orden de los loops."""
    me = bpy.data.meshes.new(nombre)
    verts = np.asarray(verts, np.float32)
    me.vertices.add(len(verts))
    me.vertices.foreach_set("co", verts.ravel())
    if isinstance(polys, np.ndarray):
        tam = np.full(len(polys), polys.shape[1], np.int32)
        plano = polys.ravel().astype(np.int32)
    else:
        tam = np.fromiter((len(p) for p in polys), np.int32, len(polys))
        plano = np.fromiter((i for p in polys for i in p), np.int32, int(tam.sum()))
    inicio = np.zeros(len(tam), np.int32)
    inicio[1:] = np.cumsum(tam)[:-1]
    me.loops.add(len(plano))
    me.loops.foreach_set("vertex_index", plano)
    me.polygons.add(len(tam))
    me.polygons.foreach_set("loop_start", inicio)
    me.update(calc_edges=True)
    for m in mats:
        me.materials.append(m)
    if indices_mat is not None:
        me.polygons.foreach_set("material_index", np.asarray(indices_mat, np.int32))
    if uv is not None:
        capa = me.uv_layers.new(name="UVMap")
        capa.data.foreach_set("uv", np.asarray(uv, np.float32).ravel())
    if atributos:
        for k, (dom, vals) in atributos.items():
            a = me.attributes.new(k, "FLOAT", dom)
            a.data.foreach_set("value", np.asarray(vals, np.float32))
    if suave:
        me.polygons.foreach_set("use_smooth", np.ones(len(tam), bool))
    me.validate()
    return me


def objeto(nombre, datos, col, loc=None):
    o = bpy.data.objects.new(nombre, datos)
    col.objects.link(o)
    if loc is not None:
        o.location = loc
    return o


def coleccion(nombre):
    return MT.coleccion(nombre)


# ===================================================================================================== terreno
COB_R = 9000.0      # las coberturas (rasters de OSM) cubren ±9 km
COB_RES = 2048
COB = {}


def rasterizar(polis, res=COB_RES, R=COB_R):
    """Rellena polígonos (en metros) en una rejilla booleana res x res de ±R (fila 0 = sur)."""
    g = np.zeros((res, res), bool)
    for p in polis:
        P = np.asarray(p, np.float64)
        if len(P) < 4:
            continue
        xs = (P[:, 0] + R) / (2 * R) * res
        ys = (P[:, 1] + R) / (2 * R) * res
        y0 = max(0, int(ys.min()))
        y1 = min(res - 1, int(ys.max()))
        if y1 < y0 or xs.max() < 0 or xs.min() > res:
            continue
        x1, ya, x2, yb = xs[:-1], ys[:-1], xs[1:], ys[1:]
        for fila in range(y0, y1 + 1):
            yc = fila + 0.5
            m = ((ya <= yc) & (yb > yc)) | ((yb <= yc) & (ya > yc))
            if not m.any():
                continue
            xi = np.sort(x1[m] + (yc - ya[m]) * (x2[m] - x1[m]) / (yb[m] - ya[m]))
            for u, v in zip(xi[0::2], xi[1::2]):
                g[fila, max(0, int(u + 0.5)):max(0, min(res, int(v + 0.5)))] = True
    return g


def coberturas():
    """Rasters de ±9 km: densidad urbana (centroides de edificios), bosque, café/finca y potrero (usos de OSM)."""
    if COB:
        return COB
    res, R = COB_RES, COB_R
    pts = np.asarray(DATOS["luces_ciudad"], np.float64)
    g = np.zeros((res, res), np.float64)
    i = ((pts[:, 0] + R) / (2 * R) * res).astype(int)
    j = ((pts[:, 1] + R) / (2 * R) * res).astype(int)
    ok = (i >= 0) & (j >= 0) & (i < res) & (j < res)
    np.add.at(g, (j[ok], i[ok]), 1.0)
    COB["urb"] = np.clip(suavizar(g, 2.2) / 0.1, 0, 1)
    S = DATOS["suelo_ciudad"] + [{"p": a["p"], "tipo": a["tipo"]} for a in DATOS["areas"]]
    def cerrados(tipos):
        return [x["p"] for x in S if x["tipo"] in tipos and len(x["p"]) > 3 and x["p"][0] == x["p"][-1]]
    COB["bosque"] = suavizar(rasterizar(cerrados(("wood", "forest", "scrub", "nature_reserve"))).astype(float), 1.0)
    COB["finca"] = suavizar(rasterizar(cerrados(("farmland", "orchard", "farmyard"))).astype(float), 1.0)
    COB["verde"] = suavizar(rasterizar(cerrados(("park", "grass", "meadow", "grassland", "village_green", "pitch",
                                                 "recreation_ground", "cemetery"))).astype(float), 1.0)
    return COB


def muestrear_cob(nombre, x, y):
    G = coberturas()[nombre]
    res, R = COB_RES, COB_R
    i = np.clip(((x + R) / (2 * R) * res).astype(int), 0, res - 1)
    j = np.clip(((y + R) / (2 * R) * res).astype(int), 0, res - 1)
    dentro = (np.abs(x) < R) & (np.abs(y) < R)
    return np.where(dentro, G[j, i], 0.0)


def ruido2(x, y, escala, sem=0):
    """Ruido de valor suave (numpy) para repartir fincas y monte donde OSM no dice nada."""
    rng = np.random.default_rng(sem)
    tab = rng.random((257, 257))
    u = x / escala + 1000.3
    v = y / escala + 1000.7
    iu = np.floor(u).astype(int)
    iv = np.floor(v).astype(int)
    fu = u - iu
    fv = v - iv
    fu = fu * fu * (3 - 2 * fu)
    fv = fv * fv * (3 - 2 * fv)
    iu %= 256
    iv %= 256
    a = tab[iv, iu] * (1 - fu) + tab[iv, iu + 1] * fu
    b = tab[iv + 1, iu] * (1 - fu) + tab[iv + 1, iu + 1] * fu
    return a * (1 - fv) + b * fv


def cobertura_vertices(X, Y, Z, paso):
    """Por vértice: urb, bosque, cafe, potrero (0..1) y pendiente. Lo que OSM no cubre se reparte por la pendiente,
    la altura y un ruido: monte en las cañadas empinadas, cafetal en las laderas medias bajo 2.100 m, potrero arriba."""
    gy, gx = np.gradient(Z, paso)
    pend = np.sqrt(gx ** 2 + gy ** 2)  # tan de la pendiente
    x, y = X.ravel(), Y.ravel()
    zabs = Z.ravel() + Z0
    pe = pend.ravel()
    urb = muestrear_cob("urb", x, y)
    n1 = ruido2(x, y, 900.0, 1) * 0.65 + ruido2(x, y, 260.0, 2) * 0.35
    n2 = ruido2(x, y, 520.0, 3) * 0.6 + ruido2(x, y, 140.0, 4) * 0.4
    bosque = np.maximum(muestrear_cob("bosque", x, y), np.clip((pe - 0.62) / 0.35, 0, 1) * np.clip((n1 - 0.3) / 0.2, 0, 1))
    bosque = np.maximum(bosque, np.clip((n1 - 0.62) / 0.1, 0, 1))
    cafe_alt = np.clip((2150 - zabs) / 250, 0, 1) * np.clip((zabs - 1050) / 150, 0, 1)
    cafe = np.maximum(muestrear_cob("finca", x, y), cafe_alt * np.clip((n2 - 0.42) / 0.12, 0, 1) * np.clip((pe - 0.12) / 0.1, 0, 1))
    verde = muestrear_cob("verde", x, y)
    urb = np.clip(urb - verde * 0.7, 0, 1)
    libre = 1 - urb
    bosque = bosque * libre
    cafe = cafe * libre * (1 - bosque)
    potrero = np.clip(libre - bosque - cafe, 0, 1)
    # árboles por m² (geometry nodes): monte tupido, sombrío en el cafetal, sueltos en el potrero y en los parques
    arb = bosque * 0.0045 + cafe * 0.0006 + potrero * 0.00025 + verde * libre * 0.002
    arb = arb * (np.maximum(np.abs(x), np.abs(y)) < 5500)
    return {"urb": urb, "bosque": bosque, "cafe": cafe, "potrero": potrero, "pend": np.clip(pe / 1.5, 0, 1),
            "arb": arb}


def rejilla(nombre, D, col, mat, hueco=0.0, hundir=0.0, padre=None):
    n, R = D["n"], D["radio"]
    us = np.linspace(-R, R, n)
    X, Y = np.meshgrid(us, us)
    Z = D["H"] - Z0
    if padre is not None:
        # el borde (6 %) baja o sube hasta la rejilla gruesa: sin escalón ni rendija entre las dos
        zp, _ = muestrear(padre, X, Y)
        m = np.clip((np.maximum(np.abs(X), np.abs(Y)) - 0.94 * R) / (0.06 * R), 0, 1)
        Z = Z * (1 - m) + (zp - Z0) * m
    attrs = cobertura_vertices(X, Y, Z, D["paso"])
    if hueco > 0:
        dentro = (np.abs(X) < hueco) & (np.abs(Y) < hueco)
        Z = np.where(dentro, Z - hundir, Z)
    V = np.stack([X.ravel(), Y.ravel(), Z.ravel()], 1)
    idx = np.arange(n * n).reshape(n, n)
    q = np.stack([idx[:-1, :-1].ravel(), idx[:-1, 1:].ravel(), idx[1:, 1:].ravel(), idx[1:, :-1].ravel()], 1)
    if hueco > 0:
        # fuera las caras con las cuatro esquinas dentro del hueco (las del borde se hunden bajo la malla fina)
        d = dentro.ravel()
        q = q[~(d[q[:, 0]] & d[q[:, 1]] & d[q[:, 2]] & d[q[:, 3]])]
    me = malla_np(nombre, V, q, [mat], suave=True, atributos={k: ("POINT", v) for k, v in attrs.items()})
    return objeto(nombre, me, col)


def terreno(col, M):
    D = DATOS
    rejilla("terreno_lejos", D["dem_lejos"], col, M["terreno"], hueco=D["dem_region"]["radio"] - 1700, hundir=3.0)
    rejilla("terreno_region", D["dem_region"], col, M["terreno"], hueco=D["dem_ciudad"]["radio"] - 350, hundir=1.5,
            padre=D["dem_lejos"])
    c = rejilla("terreno_ciudad", D["dem_ciudad"], col, M["terreno"], hueco=D["dem_centro"]["radio"] - 90, hundir=1.0,
                padre=D["dem_region"])
    z = rejilla("terreno_centro", D["dem_centro"], col, M["terreno"], padre=D["dem_ciudad"])
    return c, z


# ===================================================================================================== árboles
def proto_arbol(nombre, alto, copa, rnd, mat_tronco, mat_copa, col, forma="redonda"):
    """Un árbol de lejos: tronco y una copa de varios racimos (icoesferas deformadas con ruido)."""
    bm = bmesh.new()
    r_t = 0.12 + alto * 0.012
    bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=r_t, radius2=r_t * 0.6, depth=alto * 0.55,
                          matrix=Matrix.Translation((0, 0, alto * 0.275)))
    for f in bm.faces:
        f.material_index = 0
    n_r = 5 if forma == "redonda" else 3
    for k in range(n_r):
        ang = rnd.uniform(0, 2 * math.pi)
        rad = copa * (0.25 if k else 0.0) * rnd.uniform(0.6, 1.0)
        cz = alto * (0.62 + 0.12 * rnd.random()) if forma == "redonda" else alto * (0.55 + 0.35 * k / n_r)
        rr = copa * (0.55 if k else 0.7) * rnd.uniform(0.8, 1.1)
        m = Matrix.Translation((math.cos(ang) * rad, math.sin(ang) * rad, cz)) @ Matrix.Diagonal((1, 1, 0.78 if forma == "redonda" else 1.3, 1))
        res = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=rr, matrix=m)
        for v in res["verts"]:
            d = noise_v(v.co * (1.6 / copa) + Vector((k * 3.1, 0, 0)))
            v.co += (v.co - Vector((m.translation))).normalized() * d * rr * 0.28
        for f in {f for v in res["verts"] for f in v.link_faces}:
            f.material_index = 1
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat_tronco)
    me.materials.append(mat_copa)
    for pl in me.polygons:
        pl.use_smooth = True
    return objeto(nombre, me, col)


def noise_v(v):
    from mathutils import noise
    return noise.noise(v)


def mat_copa():
    m, n, b = nuevo_mat("copa")
    oi = n.add("ShaderNodeObjectInfo")
    r = oi.outputs["Random"]
    rampa = n.add("ShaderNodeValToRGB")
    cr = rampa.color_ramp
    cr.elements[0].position, cr.elements[0].color = 0.0, lin("#132009")
    cr.elements[1].position, cr.elements[1].color = 1.0, lin("#2f4419")
    e = cr.elements.new(0.6); e.color = lin("#1d2e12")
    n.link(r, rampa.inputs["Fac"])
    MT.conectar(n, rampa.outputs["Color"], b, "Base Color")
    MT.P(b, rough=0.75, spec=0.35)
    try:
        b.inputs["Subsurface Weight"].default_value = 0.0
    except KeyError:
        pass
    MT.conectar(n, n.bump(n.ruido(3.0, None, det=4), fuerza=0.6, dist=0.2), b, "Normal")
    return m


def gn_arboles(nombre, proto, semilla, factor, puntos=False):
    """Geometry nodes: puntos sobre el terreno con densidad = atributo 'arb' x factor (o los vértices tal cual si
    puntos=True) y una instancia del prototipo con giro y escala al azar."""
    g = bpy.data.node_groups.new(nombre, "GeometryNodeTree")
    g.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    g.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    nd, li = g.nodes, g.links
    gi, go = nd.new("NodeGroupInput"), nd.new("NodeGroupOutput")
    inst = nd.new("GeometryNodeInstanceOnPoints")
    if puntos:
        li.new(gi.outputs[0], inst.inputs["Points"])
    else:
        att = nd.new("GeometryNodeInputNamedAttribute")
        att.data_type = "FLOAT"
        att.inputs["Name"].default_value = "arb"
        mul = nd.new("ShaderNodeMath"); mul.operation = "MULTIPLY"; mul.inputs[1].default_value = factor
        li.new(att.outputs["Attribute"], mul.inputs[0])
        dist = nd.new("GeometryNodeDistributePointsOnFaces")
        dist.distribute_method = "RANDOM"
        dist.inputs["Density"].default_value = 1.0
        dist.inputs["Seed"].default_value = semilla
        li.new(gi.outputs[0], dist.inputs["Mesh"])
        li.new(mul.outputs[0], dist.inputs["Density"])
        li.new(dist.outputs["Points"], inst.inputs["Points"])
    oi = nd.new("GeometryNodeObjectInfo")
    oi.inputs["Object"].default_value = proto
    rrot = nd.new("FunctionNodeRandomValue"); rrot.data_type = "FLOAT_VECTOR"
    rrot.inputs["Min"].default_value = (0, 0, 0); rrot.inputs["Max"].default_value = (0.08, 0.08, 6.283)
    rrot.inputs["Seed"].default_value = semilla
    rsc = nd.new("FunctionNodeRandomValue"); rsc.data_type = "FLOAT"
    rsc.inputs["Min"].default_value = 0.65; rsc.inputs["Max"].default_value = 1.35; rsc.inputs["Seed"].default_value = semilla + 9
    li.new(oi.outputs["Geometry"], inst.inputs["Instance"])
    salida = lambda r, t: next(o for o in r.outputs if o.enabled and o.type == t)
    li.new(salida(rrot, "VECTOR"), inst.inputs["Rotation"])
    li.new(salida(rsc, "VALUE"), inst.inputs["Scale"])
    li.new(inst.outputs[0], go.inputs[0])
    return g


def arboles(col, M, terrenos):
    """Árboles instanciados sobre el terreno según el atributo 'arb' (por m²): cinco prototipos, cada uno con su
    reparto (instancias de un objeto: Cycles las sincroniza rápido; las de colección con 'Pick Instance', no)."""
    proto = coleccion("arboles_proto")
    rnd = random.Random(31)
    protos = [proto_arbol(f"arbol_{i}", alto, copa, rnd, M["tronco"], M["copa"], proto, forma)
              for i, (alto, copa, forma) in enumerate(((12, 4.2, "redonda"), (16, 5.5, "redonda"), (9, 3.4, "redonda"),
                                                       (14, 3.0, "alta"), (20, 6.5, "redonda")))]
    proto.hide_render = True
    for t in terrenos:
        for i, pr in enumerate(protos):
            o = objeto(f"{t.name}_arboles_{i}", t.data, col)
            o.modifiers.new("arboles", "NODES").node_group = gn_arboles(f"arboles_gn_{t.name}_{i}", pr, 11 + i * 7, 1 / len(protos))
    # los árboles de OSM (nodos natural=tree, sobre todo en el centro)
    pts = [(x, y) for x, y in DATOS["arboles"] if math.hypot(x, y) < 1600]
    if pts:
        P = np.asarray(pts, np.float64)
        Z = altura_np(P[:, 0], P[:, 1])
        me = bpy.data.meshes.new("arboles_osm")
        me.vertices.add(len(P))
        me.vertices.foreach_set("co", np.column_stack([P, Z]).astype(np.float32).ravel())
        o = objeto("arboles_osm", me, col)
        o.modifiers.new("arboles", "NODES").node_group = gn_arboles("arboles_osm_gn", protos[2], 5, 1.0, puntos=True)


# ===================================================================================================== edificios
def area_poli(p):
    a = 0.0
    for (x1, y1), (x2, y2) in zip(p[:-1], p[1:]):
        a += x1 * y2 - x2 * y1
    return a / 2


def pisos_estimados(e, rnd, cx, cy):
    """Pisos: los de OSM si los hay; si no, por el área de la huella (el centro histórico de Manizales es de 3 a 6
    pisos, con alguna torre de 10 a 14)."""
    if e.get("niv"):
        return max(1.0, min(40.0, e["niv"]))
    a = abs(area_poli(e["p"]))
    d = math.hypot(cx - 8, cy - 136)  # distancia a la Plaza de Bolívar
    centro = d < 700
    if a < 50:
        p = rnd.choice((1, 2, 2, 2, 3))
    elif a < 160:
        p = rnd.choice((2, 2, 3, 3, 3, 4))
    elif a < 500:
        p = rnd.choice((2, 3, 3, 4, 4, 5)) + (1 if centro and rnd.random() < 0.4 else 0)
    else:
        p = rnd.choice((3, 4, 4, 5, 6, 7)) + (1 if centro and rnd.random() < 0.4 else 0)
    if a > 300 and rnd.random() < (0.07 if centro else 0.03):
        p = rnd.choice((9, 10, 12, 14))
    return float(p)


EXCLUIR = {955166433}  # la Catedral: se modela aparte


def edificios(col, M):
    """Las huellas de OSM extruidas: muros con UV en metros (u = perímetro, v = altura sobre la base) para la fachada
    procedural; azotea plana (n-gono). Atributos por cara: sem (azar del edificio), alto (m), tipo (paleta)."""
    V, P, UV, MI = [], [], [], []
    sem_l, alto_l, tipo_l = [], [], []
    techos = []  # (x, y, z, r) tanques
    trastos = []  # (x, y, z, w, d, h, giro) cuartos de máquinas
    rnd = random.Random(22)
    nv = 0
    for e in DATOS["edificios"]:
        if e["id"] in EXCLUIR:
            continue
        p = e["p"]
        if p[0] != p[-1]:
            p = p + [p[0]]
        if len(p) < 4:
            continue
        a = area_poli(p)
        if abs(a) < 6:
            continue
        if a < 0:
            p = p[::-1]
        pts = np.asarray(p[:-1], np.float64)
        cx, cy = pts.mean(0)
        if math.hypot(cx, cy) > 1650:
            continue
        r = random.Random(e["id"])
        pisos = pisos_estimados(e, r, cx, cy)
        zs = altura_np(pts[:, 0], pts[:, 1])
        base = float(zs.min()) - 2.5
        suelo = float(altura_np(np.array([cx]), np.array([cy]))[0])
        top = suelo + (e["alto"] if e.get("alto") else pisos * 3.05 + 1.1)
        top = max(top, float(zs.max()) + 3.0)
        muro = top + 0.9
        sem = r.random()
        tipo = r.random()
        k = len(pts)
        # muros
        per = 0.0
        for i in range(k):
            a0, a1 = pts[i], pts[(i + 1) % k]
            L = float(np.hypot(*(a1 - a0)))
            b = nv
            V += [(a0[0], a0[1], base), (a1[0], a1[1], base), (a1[0], a1[1], muro), (a0[0], a0[1], muro)]
            P.append([b, b + 1, b + 2, b + 3])
            UV += [(per, base - suelo), (per + L, base - suelo), (per + L, muro - suelo), (per, muro - suelo)]
            MI.append(0)
            sem_l.append(sem); alto_l.append(muro - suelo); tipo_l.append(tipo)
            nv += 4
            per += L
        # azotea
        b = nv
        V += [(x, y, top) for x, y in pts]
        P.append(list(range(b, b + k)))
        UV += [(x * 0.25, y * 0.25) for x, y in pts]
        MI.append(1)
        sem_l.append(sem); alto_l.append(top - suelo); tipo_l.append(tipo)
        nv += k
        # cerca del final: cuartos de escalera y máquinas, aires y antenas en la azotea
        if math.hypot(cx + 15, cy - 20) < 420 and abs(a) > 80:
            for _ in range(1 + int(r.random() * 3)):
                i = r.randrange(k)
                q = pts[i] + (np.array([cx, cy]) - pts[i]) * r.uniform(0.3, 0.7)
                w_, d_, h_ = r.uniform(2.0, 4.5), r.uniform(2.0, 4.0), r.uniform(1.0, 3.0)
                trastos.append((q[0], q[1], top + h_ / 2, w_, d_, h_, r.uniform(0, math.pi)))
        # tanques de agua negros en algunas azoteas (los de polietileno de Colombia)
        if abs(a) > 60 and r.random() < 0.45:
            for _ in range(1 + int(r.random() * 2)):
                t = r.uniform(0.25, 0.75)
                i = r.randrange(k)
                q = pts[i] * (1 - t) + pts[(i + 1) % k] * t
                q = q + (np.array([cx, cy]) - q) * r.uniform(0.2, 0.5)
                techos.append((q[0], q[1], top, r.uniform(0.55, 0.8)))
    uv = np.asarray(UV, np.float32)
    # UV por loop: cada cara lista sus vértices en orden y los vértices no se comparten -> el uv del vértice
    plano = [i for pp in P for i in pp]
    uv_loops = uv[plano]
    me = malla_np("edificios", V, P, [M["fachada"], M["azotea"]], MI, uv=uv_loops,
                  atributos={"sem": ("FACE", sem_l), "alto": ("FACE", alto_l), "tipo": ("FACE", tipo_l)})
    o = objeto("edificios", me, col)
    tanques(col, M, techos)
    B = Bm()
    for (x, y, z, w_, d_, h_, g_) in trastos:
        B.caja((x, y, z), (w_, d_, h_), 0, rot=g_)
    B.objeto("trastos", [M["azotea_caja"]], col)
    return o


def tanques(col, M, lista):
    V, P = [], []
    n = 10
    for (x, y, z, r) in lista:
        b = len(V)
        h = r * 1.5
        for j in range(n):
            a = 2 * math.pi * j / n
            V.append((x + r * math.cos(a), y + r * math.sin(a), z))
            V.append((x + r * math.cos(a), y + r * math.sin(a), z + h))
        for j in range(n):
            j2 = (j + 1) % n
            P.append([b + 2 * j, b + 2 * j2, b + 2 * j2 + 1, b + 2 * j + 1])
        P.append([b + 2 * j + 1 for j in range(n)])
    if V:
        objeto("tanques", malla_np("tanques", V, P, [M["tanque"]], suave=True), col)


# ======================================================================================================= calles
ANCHO = {"primary": 11.0, "secondary": 9.5, "tertiary": 8.0, "residential": 6.5, "unclassified": 6.0,
         "living_street": 6.0, "service": 4.0, "pedestrian": 6.0, "primary_link": 7.0, "secondary_link": 7.0,
         "tertiary_link": 6.0, "trunk": 12.0, "trunk_link": 7.0}


def cinta(p, w, paso=4.0):
    """Puntos a lo largo de una polilínea cada <= paso m, con sus normales 2D (las de las esquinas promediadas)."""
    pts = []
    for a, b in zip(p[:-1], p[1:]):
        a = np.asarray(a, float)
        b = np.asarray(b, float)
        L = float(np.hypot(*(b - a)))
        k = max(1, int(math.ceil(L / paso)))
        for i in range(k):
            pts.append(a + (b - a) * i / k)
    pts.append(np.asarray(p[-1], float))
    pts = np.asarray(pts)
    if len(pts) < 2:
        return None
    t = np.gradient(pts, axis=0)
    t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-6)
    nrm = np.stack([-t[:, 1], t[:, 0]], 1)
    return pts, nrm


def calles(col, M):
    """Las vías de OSM como cintas sobre el terreno (asfalto, o adoquín donde OSM dice sett/paving) y, debajo, el
    andén de concreto a cada lado (2,2 m)."""
    V, P, UV, MI = [], [], [], []
    tipos_mat = {"sett": 1, "paving_stones": 1, "cobblestone": 1}
    for c in DATOS["calles"]:
        w = ANCHO.get(c["tipo"])
        if not w:
            continue
        try:
            if c.get("ancho"):
                w = max(4.0, min(16.0, float(c["ancho"].split()[0])))
        except ValueError:
            pass
        r = cinta(c["p"], w)
        if r is None:
            continue
        pts, nrm = r
        if np.min(np.hypot(pts[:, 0], pts[:, 1])) > 1700:
            continue
        zc = altura_np(pts[:, 0], pts[:, 1])
        s_ = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))])
        capas = [(w, 0.15 + 0.002 * (c["id"] % 7), tipos_mat.get(c.get("superficie"), 0))]
        if c["tipo"] not in ("service", "pedestrian") and math.hypot(*pts[len(pts) // 2]) < 1700:
            capas.append((w + 4.4, 0.11, 2))
        for (ww, dz, mi) in capas:
            izq = pts + nrm * ww / 2
            der = pts - nrm * ww / 2
            zi = np.maximum(altura_np(izq[:, 0], izq[:, 1]), zc) + dz
            zd = np.maximum(altura_np(der[:, 0], der[:, 1]), zc) + dz
            b0 = len(V)
            for i in range(len(pts)):
                V.append((izq[i, 0], izq[i, 1], zi[i]))
                V.append((der[i, 0], der[i, 1], zd[i]))
            for i in range(len(pts) - 1):
                P.append([b0 + 2 * i, b0 + 2 * i + 1, b0 + 2 * i + 3, b0 + 2 * i + 2])
                UV += [(s_[i], ww), (s_[i], 0), (s_[i + 1], 0), (s_[i + 1], ww)]
                MI.append(mi)
    me = malla_np("calles", V, P, [M["asfalto"], M["adoquin"], M["anden"]], MI, uv=UV)
    return objeto("calles", me, col)


# ============================================================================================ hitos del centro
class Bm:
    """Acumula geometría con índice de material en un bmesh."""

    def __init__(self):
        self.bm = bmesh.new()

    def caja(self, c, d, mi=0, rot=0.0):
        m = Matrix.Translation(c) @ Matrix.Rotation(rot, 4, "Z") @ Matrix.Diagonal((d[0], d[1], d[2], 1))
        r = bmesh.ops.create_cube(self.bm, size=1.0, matrix=m)
        for f in {f for v in r["verts"] for f in v.link_faces}:
            f.material_index = mi
        return r

    def prisma(self, c, r, z0, z1, n=8, r1=None, mi=0, rot=0.0):
        """Prisma o tronco de pirámide de n lados (r1 = radio arriba; 0 = aguja)."""
        r1 = r if r1 is None else r1
        res = bmesh.ops.create_cone(self.bm, cap_ends=True, segments=n, radius1=r, radius2=max(r1, 0.0001),
                                    depth=z1 - z0, matrix=Matrix.Translation((c[0], c[1], (z0 + z1) / 2)) @ Matrix.Rotation(rot + math.pi / n, 4, "Z"))
        for f in {f for v in res["verts"] for f in v.link_faces}:
            f.material_index = mi
        return res

    def tejado(self, c, ancho, largo, z0, z1, eje="y", mi=0):
        """Tejado a dos aguas: caballete a lo largo de 'eje'."""
        hx, hy = (ancho / 2, largo / 2) if eje == "y" else (largo / 2, ancho / 2)
        cx, cy = c
        if eje == "y":
            vs = [(cx - hx, cy - hy, z0), (cx + hx, cy - hy, z0), (cx + hx, cy + hy, z0), (cx - hx, cy + hy, z0),
                  (cx, cy - hy, z1), (cx, cy + hy, z1)]
            fs = [(0, 1, 4), (2, 3, 5), (0, 4, 5, 3), (1, 2, 5, 4)]
        else:
            vs = [(cx - hx, cy - hy, z0), (cx + hx, cy - hy, z0), (cx + hx, cy + hy, z0), (cx - hx, cy + hy, z0),
                  (cx - hx, cy, z1), (cx + hx, cy, z1)]
            fs = [(0, 4, 3), (1, 2, 5), (0, 1, 5, 4), (3, 4, 5, 2)]
        bv = [self.bm.verts.new(v) for v in vs]
        for f in fs:
            ff = self.bm.faces.new([bv[i] for i in f])
            ff.material_index = mi

    def objeto(self, nombre, mats, col, matriz=None):
        me = bpy.data.meshes.new(nombre)
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in mats:
            me.materials.append(m)
        o = objeto(nombre, me, col)
        if matriz is not None:
            o.matrix_world = matriz
        return o


def catedral(col, M):
    """La Catedral Basílica de Nuestra Señora del Rosario (neogótica, de concreto): planta en cruz sobre la huella de
    OSM (61 x 44 m, fachada principal al norte, hacia la Plaza de Bolívar), naves laterales con contrafuertes y
    pináculos, cuatro torres menores con agujas y la torre central de ~106 m con su linterna octogonal y la aguja.
    Aproximada (sin planos): se reconoce por la silueta."""
    ref = DATOS["referencias"]["catedral"]
    cx, cy = 12.0, 61.0
    zg = alt(cx, cy) - 1.5
    B = Bm()
    H = 0  # muro de concreto
    V = 1  # vitral oscuro
    T = 2  # tejado
    # nave central y transepto
    B.caja((0, 0, zg + 12.5), (20, 60, 25), H)
    B.tejado((0, 0), 20.6, 60.6, zg + 25, zg + 33, "y", T)
    B.caja((0, 1, zg + 12.5), (44, 17, 25), H)
    B.tejado((0, 1), 17.6, 44.6, zg + 25, zg + 33, "x", T)
    # naves laterales
    for sx in (-1, 1):
        B.caja((sx * 15.5, -1, zg + 8), (11, 56, 16), H)
        B.tejado((sx * 15.5, -1), 11.4, 56.4, zg + 16, zg + 19, "y", T)
        # contrafuertes y pináculos a lo largo
        for k in range(-4, 5):
            yy = k * 6.2
            if abs(yy - 1) < 9:
                continue
            B.caja((sx * 21.4, yy, zg + 9), (1.4, 1.6, 18), H)
            B.prisma((sx * 21.4, yy), 0.7, zg + 18, zg + 21.5, 4, 0.0, H)
            B.caja((sx * 10.6, yy, zg + 17), (1.0, 1.2, 14), H)
            B.prisma((sx * 10.6, yy), 0.6, zg + 25, zg + 28.5, 4, 0.0, H)
            # ventanales de las naves (alto y angosto)
            B.caja((sx * 21.05, yy + 3.1, zg + 8.5), (0.3, 2.0, 7.5), V)
            B.caja((sx * 10.05, yy + 3.1, zg + 20.5), (0.3, 1.8, 5.5), V)
    # cuatro torres menores en las esquinas del crucero
    for sx in (-1, 1):
        for sy in (-1, 1):
            tx, ty = sx * 12.5, 1 + sy * 11.5
            B.caja((tx, ty, zg + 22), (5.5, 5.5, 44), H)
            B.prisma((tx, ty), 3.2, zg + 44, zg + 49, 8, 3.0, H)
            B.prisma((tx, ty), 3.0, zg + 49, zg + 64, 8, 0.0, T)
            for ex in (-1, 1):
                for ey in (-1, 1):
                    B.prisma((tx + ex * 2.6, ty + ey * 2.6), 0.5, zg + 44, zg + 49, 4, 0.0, H)
            B.caja((tx + sx * 2.8, ty, zg + 34), (0.3, 1.4, 6.0), V)
            B.caja((tx, ty + sy * 2.8, zg + 34), (1.4, 0.3, 6.0), V)
    # fachada norte (hacia la plaza): hastial alto con rosetón y tres portales
    B.caja((0, 30.4, zg + 17), (24, 2.2, 34), H)
    B.prisma((0, 31.6), 4.2, zg + 21.8, zg + 22.2, 24, 4.2, V, rot=0)
    for px, w in ((-7.5, 3.0), (0, 4.2), (7.5, 3.0)):
        B.caja((px, 31.55, zg + 3.5 + w * 0.6), (w, 0.3, 7 + w * 1.2), V)
    for sx in (-1, 1):
        B.caja((sx * 12.5, 30.0, zg + 21), (3.0, 3.0, 42), H)
        B.prisma((sx * 12.5, 30.0), 1.9, zg + 42, zg + 52, 8, 0.0, T)
    B.prisma((0, 30.4), 2.0, zg + 34, zg + 40, 4, 0.0, H)
    # torre central sobre el crucero: cuerpo cuadrado, linterna octogonal, aguja y cruz
    B.caja((0, 1, zg + 46), (13, 13, 42), H)
    for ex in (-1, 1):
        for ey in (-1, 1):
            B.caja((ex * 6.6, 1 + ey * 6.6, zg + 50), (1.6, 1.6, 34), H)
            B.prisma((ex * 6.6, 1 + ey * 6.6), 0.9, zg + 67, zg + 73, 4, 0.0, H)
    for k in range(4):
        a = k * math.pi / 2
        for dz in (40.0, 56.0):
            B.caja((math.sin(a) * 6.55, 1 + math.cos(a) * 6.55, zg + dz), (1.6 if k % 2 == 0 else 0.3, 0.3 if k % 2 == 0 else 1.6, 9.0), V)
    B.prisma((0, 1), 5.4, zg + 67, zg + 84, 8, 5.0, H)
    for k in range(8):
        a = (k + 0.5) * math.pi / 4
        B.caja((math.sin(a) * 5.15, 1 + math.cos(a) * 5.15, zg + 75), (1.2, 1.2, 10), V, rot=-a)
    B.prisma((0, 1), 5.6, zg + 84, zg + 86, 8, 5.6, H)
    B.prisma((0, 1), 4.6, zg + 86, zg + 104, 8, 0.0, T)
    B.caja((0, 1, zg + 106), (0.35, 0.35, 4.0), M and 3)
    B.caja((0, 1, zg + 106.6), (2.0, 0.3, 0.35), 3)
    rot = math.radians(-2.4)
    mat = Matrix.Translation((cx, cy, 0)) @ Matrix.Rotation(rot, 4, "Z")
    o = B.objeto("catedral", [M["concreto_cat"], M["vitral"], M["tejado_cat"], M["oro"]], col, mat)
    # reflectores: desde las azoteas y la plaza, cálidos, hacia la torre y la fachada (la Catedral iluminada de noche)
    for i, (dx, dy, dz, ax, ay, az) in enumerate(((-34, -30, 14, 0, 1, 62), (36, -28, 14, 0, 1, 62), (-30, 52, 4, 0, 30, 30),
                                                  (30, 55, 4, 0, 30, 30), (-38, 8, 12, 0, 1, 80), (40, 6, 12, 0, 1, 80))):
        ld = bpy.data.lights.new(f"reflector_{i}", "SPOT")
        ld.energy = 0.0
        ld.color = (1.0, 0.78, 0.5)
        ld.spot_size = math.radians(34)
        ld.spot_blend = 0.5
        ld.shadow_soft_size = 0.4
        lo = objeto(f"reflector_{i}", ld, col, (cx + dx, cy + dy, zg + dz))
        lo.rotation_euler = (Vector((cx + ax, cy + ay, zg + az)) - lo.location).to_track_quat("-Z", "Y").to_euler()
    return o


def nubes(col):
    """Cirros altos (5,5 km sobre la ciudad), en vetas, encendidos de durazno por el lado del sol: el cielo de la tarde
    en Manizales casi nunca está limpio. Un plano con alfa de ruido estirado y emisión (no volumen: rápido)."""
    me = malla_np("nubes", [(-70000, -70000, 5500), (70000, -70000, 5500), (70000, 70000, 5500), (-70000, 70000, 5500)],
                  [[0, 1, 2, 3]])
    o = objeto("nubes", me, col)
    m = bpy.data.materials.new("nubes")
    try:
        m.use_nodes = True
    except Exception:
        pass
    nt = m.node_tree
    for x in list(nt.nodes):
        nt.nodes.remove(x)
    n = NN(m)
    out = n.add("ShaderNodeOutputMaterial")
    co = n.coords("Object")
    vet = n.escalar(co, (1 / 9000, 1 / 2600, 1.0))
    rot = n.add("ShaderNodeVectorRotate")
    rot.rotation_type = "Z_AXIS"
    rot.inputs["Angle"].default_value = math.radians(28)
    n.link(vet, rot.inputs["Vector"])
    r1 = n.ruido(1.0, rot.outputs[0], det=8, rough=0.62, dist=0.4)
    r2 = n.ruido(6.0, rot.outputs[0], det=4, rough=0.5)
    cob = n.math("MULTIPLY", n.rampa(r1, 0.52, 0.72), n.rampa(r2, 0.35, 0.65, 0.35, 1.0))
    geo = n.add("ShaderNodeNewGeometry")
    sv = sol_vec()
    dot = n.add("ShaderNodeVectorMath", operation="DOT_PRODUCT")
    n.link(geo.outputs["Incoming"], dot.inputs[0])
    dot.inputs[1].default_value = (-sv.x, -sv.y, 0.0)
    k = n.rampa(dot.outputs["Value"], -1.0, 1.0)
    c = n.mix(n.math("POWER", k, 2.0), NUBE[0], NUBE[1])
    em = n.add("ShaderNodeEmission")
    n.link(c, em.inputs["Color"])
    em.inputs["Strength"].default_value = CIELO_FUERZA
    tr = n.add("ShaderNodeBsdfTransparent")
    mx = n.add("ShaderNodeMixShader")
    n.link(n.math("MULTIPLY", cob, 0.7), mx.inputs[0])
    n.link(tr.outputs[0], mx.inputs[1])
    n.link(em.outputs[0], mx.inputs[2])
    n.link(mx.outputs[0], out.inputs["Surface"])
    me.materials.append(m)
    o.visible_shadow = False
    o.visible_diffuse = False
    o.visible_glossy = True
    return o


NUBE = [(1.6, 1.45, 1.75, 1.0), (4.2, 2.6, 1.7, 1.0)]  # (lado contrario al sol, hacia el sol), x CIELO_FUERZA


def plaza(col, M):
    """La Plaza de Bolívar: el piso de piedra a nivel (la huella de OSM) y el Bolívar Cóndor sobre su pedestal."""
    areas = [a for a in DATOS["areas"] if a["tipo"] == "square" and a.get("nombre") == "Plaza de Bolívar"]
    if not areas:
        return
    p = areas[0]["p"]
    pts = np.asarray(p[:-1] if p[0] == p[-1] else p, np.float64)
    if area_poli(list(map(tuple, pts)) + [tuple(pts[0])]) < 0:
        pts = pts[::-1]
    z = altura_np(pts[:, 0], pts[:, 1])
    zp = float(np.median(z)) + 0.25
    V = [(x, y, zp) for x, y in pts]
    me = malla_np("plaza", V, [list(range(len(V)))], [M["piedra_plaza"]], uv=None)
    o = objeto("plaza", me, col)
    # escalinata/borde hasta el terreno (la plaza en su plataforma)
    k = len(pts)
    Vb, Pb = [], []
    for i in range(k):
        a0, a1 = pts[i], pts[(i + 1) % k]
        b = len(Vb)
        Vb += [(a0[0], a0[1], zp - 6), (a1[0], a1[1], zp - 6), (a1[0], a1[1], zp), (a0[0], a0[1], zp)]
        Pb.append([b, b + 1, b + 2, b + 3])
    objeto("plaza_borde", malla_np("plaza_borde", Vb, Pb, [M["piedra_plaza"]]), col)
    # Bolívar Cóndor (bronce oscuro, figura de alas abiertas) sobre un pedestal alto
    bx, by = -13.0, 131.5
    B = Bm()
    B.caja((bx, by, zp + 1.5), (5.5, 5.5, 3.0), 0)
    B.caja((bx, by, zp + 6.5), (2.6, 2.6, 7.0), 0)
    B.prisma((bx, by), 0.9, zp + 10, zp + 15.5, 6, 0.5, 1)
    for sx in (-1, 1):
        r = B.prisma((bx + sx * 2.2, by), 0.5, zp + 13.5, zp + 14.2, 4, 0.2, 1)
        B.caja((bx + sx * 3.0, by - 0.4, zp + 15.2), (4.2, 0.6, 1.0), 1, rot=sx * 0.35)
    B.objeto("bolivar_condor", [M["piedra_plaza"], M["bronce"]], col)
    return o


def faroles(col, M, centro, radio, radio_luz):
    """Faroles de calle a lo largo de las vías cerca del centro de la escena: poste, brazo y luminaria encendida; los
    más cercanos con una luz de verdad (el charco de luz en el andén)."""
    B = Bm()
    luces = []
    for c in DATOS["calles"]:
        w = ANCHO.get(c["tipo"])
        if not w or c["tipo"] in ("service",):
            continue
        r = cinta(c["p"], w, paso=26.0)
        if r is None:
            continue
        pts, nrm = r
        for i, (q, nn) in enumerate(zip(pts, nrm)):
            d = math.hypot(q[0] - centro[0], q[1] - centro[1])
            if d > radio:
                continue
            lado = 1 if (i + c["id"]) % 2 else -1
            px, py = q + nn * lado * (w / 2 + 0.6)
            z = alt(px, py) + 0.15
            B.prisma((px, py), 0.09, z, z + 7.6, 6, 0.07, 0)
            hx, hy = px - nn[0] * lado * 1.4, py - nn[1] * lado * 1.4
            B.caja(((px + hx) / 2, (py + hy) / 2, z + 7.6), (abs(hx - px) + 0.1, abs(hy - py) + 0.1, 0.08), 0)
            B.caja((hx, hy, z + 7.5), (0.7, 0.7, 0.18), 1)
            if d < radio_luz:
                luces.append((hx, hy, z + 7.2))
    o = B.objeto("faroles", [M["poste"], M["luz_farol"]], col)
    for i, (x, y, z) in enumerate(luces):
        ld = bpy.data.lights.new(f"farol_{i}", "SPOT")
        ld.energy = 0.0  # se fija con la hora (ajustar_noche)
        ld.color = (1.0, 0.72, 0.45)
        ld.spot_size = math.radians(120)
        ld.spot_blend = 0.6
        ld.shadow_soft_size = 0.25
        lo = objeto(f"farol_{i}", ld, col, (x, y, z))
        lo.rotation_euler = (0, 0, 0)
    return o


def pin(col, M, t):
    """El pin dorado con el logo de NY Workcafe: aterriza en el andén frente a la puerta del café (Calle 22) entre
    t = 0,58 y 0,9, con un rebote corto; un aro de luz dorada en el piso cuando llega. Mira a la cámara (giro en z)."""
    p = DATOS["puerta"]
    x, y = p[0] + PIN_DX, p[1]
    z = alt(x, y) + 0.15
    k = (t - 0.58) / (0.9 - 0.58)
    if k <= 0:
        return None
    k = min(1.0, k)
    # caída con salida lenta y llegada con rebote corto
    alto_caida = 70.0
    if k < 0.82:
        u = k / 0.82
        dz = alto_caida * (1 - u * u)
    else:
        u = (k - 0.82) / 0.18
        dz = 3.0 * math.sin(math.pi * u) * (1 - u)
    if t > 0.9:
        dz = 0.0
    B = Bm()
    R = PIN_R
    hc = PIN_HC
    # cabeza (esfera) + punta (cono): la forma de marcador
    res = bmesh.ops.create_uvsphere(B.bm, u_segments=40, v_segments=24, radius=R, matrix=Matrix.Translation((0, 0, hc)))
    for f in {f for v in res["verts"] for f in v.link_faces}:
        f.material_index = 0
    B.prisma((0, 0), 0.02, 0.0, hc - R * 0.3, 40, R * 0.86, 0)   # cono con la punta abajo
    # aplanado de frente (una moneda con punta): la cara lleva el logo
    for v in B.bm.verts:
        v.co.y *= PIN_GROSOR
    o = B.objeto("pin", [M["oro"], M["logo"]], col)
    for pl in o.data.polygons:
        pl.use_smooth = True
    # disco del logo, al frente (-y local) de la cabeza
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, cap_ends=True, segments=48, radius=R * 0.84,
                            matrix=Matrix.Translation((0, -R * PIN_GROSOR - 0.05, hc)) @ Matrix.Rotation(math.pi / 2, 4, "X"))
    uvl = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for l in f.loops:
            l[uvl].uv = (0.5 + l.vert.co.x / (2 * R * 0.84), 0.5 + (l.vert.co.z - hc) / (2 * R * 0.84))
    md = bpy.data.meshes.new("pin_logo")
    bm.to_mesh(md)
    bm.free()
    md.materials.append(M["logo"])
    ol = objeto("pin_logo", md, col)
    ol.parent = o
    o.location = (x, y, z + dz)
    o["base"] = (x, y, z)
    # al llegar: un aro de luz en el piso y un charco de luz cálida en la calle (un foco encima, hacia abajo)
    if t >= 0.86:
        bm = bmesh.new()
        a = bmesh.ops.create_circle(bm, cap_ends=False, segments=72, radius=R * 1.15, matrix=Matrix.Translation((x, y, z + 0.08)))
        b2 = bmesh.ops.create_circle(bm, cap_ends=False, segments=72, radius=R * 0.95, matrix=Matrix.Translation((x, y, z + 0.08)))
        bmesh.ops.bridge_loops(bm, edges=list(bm.edges))
        ma = bpy.data.meshes.new("pin_aro")
        bm.to_mesh(ma)
        bm.free()
        ma.materials.append(M["aro"])
        objeto("pin_aro", ma, col)
        fl = bpy.data.lights.new("pin_charco", "SPOT")
        fl.energy = PIN_CHARCO * min(1.0, (t - 0.86) / 0.1)
        fl.color = (1.0, 0.72, 0.38)
        fl.spot_size = math.radians(95)
        fl.spot_blend = 0.9
        fl.shadow_soft_size = 2.0
        objeto("pin_charco", fl, col, (x, y, z + hc + R + 6.0))
        # y un brillo suave delante de la cara (el oro y el logo se leen en la penumbra)
        fp = bpy.data.lights.new("pin_cara", "POINT")
        fp.energy = PIN_CARA
        fp.color = (1.0, 0.86, 0.66)
        fp.shadow_soft_size = 3.0
        objeto("pin_cara", fp, col, (x, y, z + hc))
        bpy.data.objects["pin_cara"]["frente"] = True
    return o


PIN_GROSOR = 0.42  # el pin aplanado de frente (fracción del radio en y)
PIN_R = 8.5        # radio de la cabeza (m): el pin es un marcador, más alto que una casa, para que el destino no se pierda
PIN_HC = 26.0      # altura del centro de la cabeza sobre la calle
PIN_DX = -3.2      # el pin en el andén de la Calle 22, frente a la puerta del Local 102 (la fachada oeste del Concha López)
PIN_CHARCO = 140000.0  # W del foco que hace el charco de luz en la calle
PIN_CARA = 1500.0     # W del brillo delante de la cara del pin


def orientar_pin(cam):
    o = bpy.data.objects.get("pin")
    if not o:
        return
    d = cam.location - o.location   # matrix_world aún no está al día
    o.rotation_euler = (0, 0, math.atan2(d.y, d.x) + math.pi / 2)
    fp = bpy.data.objects.get("pin_cara")
    if fp:   # el brillo, 2,5 radios delante de la cara, hacia la cámara
        b = Vector(o["base"])
        h = Vector((d.x, d.y, 0)).normalized()
        fp.location = b + h * (PIN_R * 2.5) + Vector((0, 0, PIN_HC))


def letrero_esquina(col, M):
    """El poste de la esquina (Calle 22 × Carrera 23, andén del Edificio Sanz) con dos letreros verdes al estilo de
    Nueva York, a su tamaño real (los nombres legibles van en HTML sobre la escena)."""
    e = DATOS["esquina"]
    x, y = e[0] + 5.6, e[1] - 5.6
    z = alt(x, y) + 0.15
    B = Bm()
    B.prisma((x, y), 0.05, z, z + 3.6, 8, 0.045, 0)
    B.caja((x + 0.5, y, z + 3.35), (0.95, 0.03, 0.2), 1)     # Carrera 23 (corre de oeste a este)
    B.caja((x, y + 0.5, z + 3.1), (0.03, 0.95, 0.2), 1)      # Calle 22 (de norte a sur)
    B.objeto("letrero_esquina", [M["poste"], M["letrero"]], col)


def cebras(col, M):
    """Pasos de cebra en la esquina Calle 22 × Carrera 23 (los cuatro lados)."""
    e = DATOS["esquina"]
    B = Bm()
    for (dx, dy, horiz) in ((0, 7.5, True), (0, -7.5, True), (7.5, 0, False), (-7.5, 0, False)):
        for k in range(-3, 4):
            if horiz:
                cx, cy, d = e[0] + k * 1.1, e[1] + dy, (0.55, 3.0, 0.04)
            else:
                cx, cy, d = e[0] + dx, e[1] + k * 1.1, (3.0, 0.55, 0.04)
            B.caja((cx, cy, alt(cx, cy) + 0.19), d, 0)
    B.objeto("cebras", [M["pintura"]], col)


# ================================================================================================== materiales
def mat_terreno():
    """Las coberturas por vértice (urb, bosque, cafe, potrero) con ruido para romper los bordes; surcos de café que
    siguen las curvas de nivel; páramo, roca y nieve por la altura (el Nevado del Ruiz)."""
    m, n, b = nuevo_mat("terreno")
    co = n.coords("Object")
    sx = n.sep(co)
    z = sx[2]
    at = lambda k: n.add("ShaderNodeAttribute", attribute_name=k).outputs["Fac"]
    urb, bosque, cafe, potrero, pend = at("urb"), at("bosque"), at("cafe"), at("potrero"), at("pend")
    r1 = n.ruido(0.004, co, det=6, rough=0.62)
    r2 = n.ruido(0.03, co, det=5, rough=0.6)
    r3 = n.ruido(0.25, co, det=4, rough=0.55)
    # potreros: verdes amarillentos con parches (cada potrero un tono)
    vor = n.add("ShaderNodeTexVoronoi")
    vor.inputs["Scale"].default_value = 0.012
    n.link(co, vor.inputs["Vector"])
    parche = vor.outputs["Color"]
    psep = n.sep(parche)
    c_pot = n.mix(psep[0], lin("#46522a"), lin("#6b6f3a"))
    c_pot = n.mix(n.rampa(psep[1], 0.0, 1.0, 0.0, 0.6), c_pot, lin("#34431f"))
    # monte: dosel oscuro con copas (voronoi fino + ruido)
    vor2 = n.add("ShaderNodeTexVoronoi")
    vor2.inputs["Scale"].default_value = 0.16
    n.link(co, vor2.inputs["Vector"])
    copas = vor2.outputs["Distance"]
    c_bos = n.mix(n.rampa(r2, 0.3, 0.7), lin("#16240f"), lin("#2a3d18"))
    c_bos = n.mix(n.rampa(copas, 0.15, 0.6, 0.0, 0.6), c_bos, lin("#0c1509"))
    # cafetal: surcos (curvas de nivel cada 1,6 m de altura) de cafeto verde oscuro brillante con calles de tierra
    franja = n.math("SINE", n.math("MULTIPLY", z, 2 * math.pi / 1.6))
    franja = n.rampa(franja, -0.1, 0.7)
    c_caf = n.mix(franja, lin("#5a4630"), lin("#203816"))
    c_caf = n.mix(n.rampa(r3, 0.35, 0.65, 0.0, 0.35), c_caf, lin("#2d4a1c"))
    # la ciudad (donde no hay edificio modelado: el suelo entre casas lejanas, gris y teja)
    c_urb = n.mix(n.rampa(r3, 0.3, 0.7), lin("#6d655d"), lin("#7c5a48"))
    c_urb = n.mix(n.rampa(r2, 0.4, 0.7, 0.0, 0.5), c_urb, lin("#3f4a2a"))
    # mezcla por coberturas, con los bordes rotos por ruido
    rb = n.math("ADD", bosque, n.math("MULTIPLY_ADD", r1, 0.5, -0.25))
    rc = n.math("ADD", cafe, n.math("MULTIPLY_ADD", r1, 0.4, -0.2))
    ru = n.math("ADD", urb, n.math("MULTIPLY_ADD", r2, 0.5, -0.25))
    c = c_pot
    c = n.mix(n.rampa(rc, 0.4, 0.55), c, c_caf)
    c = n.mix(n.rampa(rb, 0.4, 0.55), c, c_bos)
    c = n.mix(n.rampa(ru, 0.35, 0.6), c, c_urb)
    # tierra roja en lo muy empinado, páramo y roca arriba, nieve en el Nevado
    altz = n.math("ADD", z, Z0)
    c = n.mix(n.math("MULTIPLY", n.rampa(pend, 0.55, 0.8), n.rampa(r2, 0.45, 0.6)), c, lin("#6e4a30"))
    c = n.mix(n.rampa(n.math("ADD", altz, n.math("MULTIPLY", r1, 300.0)), 3400, 3900), c, lin("#7d7048"))
    c = n.mix(n.rampa(n.math("ADD", altz, n.math("MULTIPLY", r2, 250.0)), 4350, 4650), c, lin("#5a544e"))
    nieve = n.math("MULTIPLY", n.rampa(n.math("ADD", altz, n.math("MULTIPLY", r2, 200.0)), 4650, 4800),
                   n.rampa(pend, 0.9, 0.5))
    c = n.mix(nieve, c, (0.86, 0.88, 0.92, 1.0))
    MT.conectar(n, c, b, "Base Color")
    rough = n.math("MULTIPLY_ADD", nieve, -0.4, 0.93)
    MT.conectar(n, rough, b, "Roughness")
    MT.P(b, spec=0.3)
    # relieve: copas del monte, surcos, grano fino
    h = n.math("ADD", n.math("MULTIPLY", n.rampa(rb, 0.4, 0.55), n.math("SUBTRACT", 1.0, copas)),
               n.math("MULTIPLY", n.rampa(rc, 0.4, 0.55), n.math("MULTIPLY", franja, 0.4)))
    h = n.math("ADD", h, n.math("MULTIPLY", n.ruido(0.8, co, det=4), 0.3))
    MT.conectar(n, n.bump(h, fuerza=0.45, dist=1.2), b, "Normal")
    return m


PALETA = ["#cfc6b8", "#d8d2c6", "#bfb19a", "#b39c7b", "#a07a5a", "#8a5f46", "#bdb8ae", "#9d9890",
          "#b08f6c", "#c7b195", "#949c90", "#ab9e8b", "#8e4f3a", "#c2b9a9"]


def mat_fachada():
    """Fachada procedural sobre UV en metros (u a lo largo del muro, v altura sobre el andén). Por edificio (atributo
    'tipo'): pañete de color, ladrillo a la vista o concreto; vanos de proporción distinta (verticales en los
    republicanos, corridos en los modernos); vidrio que refleja el cielo con cortinas de colores; marco y alféizar;
    franjas de entrepiso; locales con vitrina en el primer piso; mugre abajo y chorreones. Las ventanas encendidas
    (umbral 'ENCENDIDAS') y las vitrinas ('LOCALES') son pocas y cálidas."""
    m, n, b = nuevo_mat("fachada")
    uv = n.add("ShaderNodeUVMap")
    uvs = n.sep(uv.outputs["UV"])
    u, v = uvs[0], uvs[1]
    at = lambda k: n.add("ShaderNodeAttribute", attribute_name=k).outputs["Fac"]
    sem, alto, tipo = at("sem"), at("alto"), at("tipo")
    co = n.coords("Object")
    # paleta de muros por edificio
    rampa = n.add("ShaderNodeValToRGB")
    cr = rampa.color_ramp
    cr.interpolation = "CONSTANT"
    for i, hexa in enumerate(PALETA):
        e = cr.elements[0] if i == 0 else (cr.elements[1] if i == 1 else cr.elements.new(0))
        e.position = i / len(PALETA)
        e.color = lin(hexa)
    n.link(tipo, rampa.inputs["Fac"])
    muro = rampa.outputs["Color"]
    # ladrillo a la vista en ~25 % de los edificios (tipo en [0.55, 0.8))
    es_lad = n.math("MULTIPLY", n.math("GREATER_THAN", tipo, 0.55), n.math("LESS_THAN", tipo, 0.8))
    brick = n.add("ShaderNodeTexBrick")
    brick.inputs["Scale"].default_value = 1.0
    brick.inputs["Brick Width"].default_value = 0.25
    brick.inputs["Row Height"].default_value = 0.075
    brick.inputs["Mortar Size"].default_value = 0.008
    brick.inputs["Color1"].default_value = lin("#8a4a34")
    brick.inputs["Color2"].default_value = lin("#a35d40")
    brick.inputs["Mortar"].default_value = lin("#b9ab98")
    cuv = n.add("ShaderNodeCombineXYZ")
    n.link(u, cuv.inputs[0]); n.link(v, cuv.inputs[1])
    n.link(cuv.outputs[0], brick.inputs["Vector"])
    muro = n.mix(es_lad, muro, brick.outputs["Color"])
    # rejilla: pisos de 3,05 m; el paso y la forma del vano cambian por edificio
    moderno = n.math("GREATER_THAN", sem, 0.62)
    paso = n.math("ADD", n.math("MULTIPLY_ADD", sem, 0.8, 2.2), n.math("MULTIPLY", moderno, 0.6))
    piso = n.math("DIVIDE", v, 3.05)
    fila = n.math("FLOOR", piso)
    fy = n.math("FRACT", piso)
    colu = n.math("DIVIDE", u, paso)
    col_i = n.math("FLOOR", colu)
    fx = n.math("FRACT", colu)
    media = n.math("ADD", n.math("MULTIPLY_ADD", sem, 0.12, 0.2), n.math("MULTIPLY", moderno, 0.16))  # media anchura
    dx = n.math("ABSOLUTE", n.math("SUBTRACT", fx, 0.5))
    y0 = n.math("SUBTRACT", 0.3, n.math("MULTIPLY", moderno, 0.06))
    vx = n.math("LESS_THAN", dx, media)
    vy = n.math("MULTIPLY", n.math("GREATER_THAN", fy, y0), n.math("LESS_THAN", fy, 0.86))
    alto_ok = n.math("LESS_THAN", v, n.math("SUBTRACT", alto, 2.0))
    sobre = n.math("GREATER_THAN", fila, 0.5)
    ventana = n.math("MULTIPLY", n.math("MULTIPLY", vx, vy), n.math("MULTIPLY", alto_ok, sobre))
    # marco (borde del vano) y alféizar
    marco = n.math("MULTIPLY", n.math("MULTIPLY", n.math("LESS_THAN", dx, n.math("ADD", media, 0.025)),
                                      n.math("MULTIPLY", n.math("GREATER_THAN", fy, n.math("SUBTRACT", y0, 0.035)),
                                             n.math("LESS_THAN", fy, 0.89))),
                   n.math("MULTIPLY", alto_ok, sobre))
    marco = n.math("SUBTRACT", marco, ventana)
    # primer piso: locales (vitrina ancha con santamaría, la mitad abiertos)
    local = n.math("MULTIPLY", n.math("LESS_THAN", fila, 0.5),
                   n.math("MULTIPLY", n.math("LESS_THAN", dx, 0.4),
                          n.math("MULTIPLY", n.math("GREATER_THAN", fy, 0.03), n.math("LESS_THAN", fy, 0.8))))
    local = n.math("MULTIPLY", local, n.math("GREATER_THAN", v, 0.0))
    hueco = n.math("MAXIMUM", ventana, local)
    # azar por vano
    wn = n.add("ShaderNodeTexWhiteNoise")
    wn.noise_dimensions = "3D"
    cmb = n.add("ShaderNodeCombineXYZ")
    n.link(n.math("MULTIPLY", sem, 1000.0), cmb.inputs[0])
    n.link(fila, cmb.inputs[1])
    n.link(col_i, cmb.inputs[2])
    n.link(cmb.outputs[0], wn.inputs["Vector"])
    azar = wn.outputs["Value"]
    azar_c = wn.outputs["Color"]
    umbral = n.add("ShaderNodeValue"); umbral.label = "ENCENDIDAS"; umbral.outputs[0].default_value = 0.1
    umbral_l = n.add("ShaderNodeValue"); umbral_l.label = "LOCALES"; umbral_l.outputs[0].default_value = 0.5
    enc_v = n.math("MULTIPLY", ventana, n.math("LESS_THAN", azar, umbral.outputs[0]))
    enc_l = n.math("MULTIPLY", local, n.math("LESS_THAN", azar, umbral_l.outputs[0]))
    # cortinas: tela de color claro detrás del vidrio en ~60 % de los vanos
    cort = n.math("MULTIPLY", n.math("GREATER_THAN", n.sep(azar_c)[1], 0.4), ventana)
    tela = n.mix(n.sep(azar_c)[2], lin("#c9b9a0"), lin("#7d6a58"))
    vidrio = n.mix(n.math("MULTIPLY", cort, 0.55), lin("#141a20"), tela)
    # luz: cálida, más fuerte en las vitrinas; tras la cortina, más tenue
    tono = n.mix(n.sep(azar_c)[0], (1.0, 0.52, 0.2, 1), (1.0, 0.8, 0.56, 1))
    fuerza = n.math("MULTIPLY_ADD", n.sep(azar_c)[2], 0.9, 0.45)
    fuerza = n.math("MULTIPLY", fuerza, n.math("SUBTRACT", 1.0, n.math("MULTIPLY", cort, 0.45)))
    emi = n.math("ADD", n.math("MULTIPLY", enc_v, fuerza), n.math("MULTIPLY", enc_l, 2.4))
    # muro: franjas de entrepiso, mugre abajo y chorreones bajo los vanos
    franja = n.math("MULTIPLY", n.math("LESS_THAN", fy, 0.06), n.math("MULTIPLY", sobre, alto_ok))
    sucio = n.ruido(1.0, n.escalar(co, (0.6, 0.6, 0.08)), det=5, rough=0.6)
    base = n.rampa(v, 0.0, 2.5, 0.72, 1.0)
    val = n.math("MULTIPLY", n.rampa(sucio, 0.3, 0.75, 0.78, 1.04), base)
    muro_v = n.add("ShaderNodeHueSaturation")
    n.link(muro, muro_v.inputs["Color"])
    n.link(val, muro_v.inputs["Value"])
    c = n.mix(n.math("MULTIPLY", franja, 0.5), muro_v.outputs[0], lin("#d8d2c6"))
    c = n.mix(marco, c, lin("#d9d4cb"))
    c = n.mix(hueco, c, vidrio)
    MT.conectar(n, c, b, "Base Color")
    # vidrio liso y reflejante (cortinas mate), muro áspero
    rough = n.mix(hueco, 0.86, n.math("MULTIPLY_ADD", cort, 0.5, 0.05), tipo="FLOAT")
    MT.conectar(n, rough, b, "Roughness")
    spec = n.mix(hueco, 0.35, 1.0, tipo="FLOAT")
    MT.conectar(n, spec, b, "Specular IOR Level")
    MT.conectar(n, tono, b, "Emission Color")
    MT.conectar(n, emi, b, "Emission Strength")
    bump = n.bump(n.math("ADD", n.math("MULTIPLY", hueco, -1.0), n.math("MULTIPLY", franja, 0.4)), fuerza=0.6, dist=0.08)
    MT.conectar(n, bump, b, "Normal")
    return m


def mat_simple(nombre, hexa, rough=0.7, ruido=0.0, escala=1.0, metal=0.0):
    m, n, b = nuevo_mat(nombre)
    c = lin(hexa)
    if ruido > 0:
        r = n.ruido(escala, None, det=5)
        v = n.rampa(r, 0.25, 0.75, 1 - ruido, 1 + ruido)
        h = n.add("ShaderNodeHueSaturation")
        h.inputs["Color"].default_value = c
        n.link(v, h.inputs["Value"])
        MT.conectar(n, h.outputs[0], b, "Base Color")
    else:
        MT.P(b, color=c)
    MT.P(b, rough=rough, metal=metal)
    return m


def mat_azotea():
    m, n, b = nuevo_mat("azotea")
    sem = n.add("ShaderNodeAttribute", attribute_name="sem").outputs["Fac"]
    rampa = n.add("ShaderNodeValToRGB")
    cr = rampa.color_ramp
    cr.interpolation = "CONSTANT"
    cols = ["#7d776f", "#948e85", "#6a655e", "#8a4f34", "#7a4a33", "#857f76", "#a39d93", "#6f7175", "#86654c",
            "#9a5b3d", "#b1aba1"]
    for i, hexa in enumerate(cols):
        e = cr.elements[0] if i == 0 else (cr.elements[1] if i == 1 else cr.elements.new(0))
        e.position = i / len(cols)
        e.color = lin(hexa)
    n.link(sem, rampa.inputs["Fac"])
    r = n.ruido(0.4, None, det=6)
    v = n.rampa(r, 0.2, 0.8, 0.7, 1.1)
    h = n.add("ShaderNodeHueSaturation")
    n.link(rampa.outputs["Color"], h.inputs["Color"])
    n.link(v, h.inputs["Value"])
    MT.conectar(n, h.outputs[0], b, "Base Color")
    MT.P(b, rough=0.85)
    return m


def mat_asfalto():
    m, n, b = nuevo_mat("asfalto")
    co = n.coords("Object")
    r = n.ruido(0.6, co, det=6)
    v = n.rampa(r, 0.3, 0.7, 0.75, 1.15)
    h = n.add("ShaderNodeHueSaturation")
    h.inputs["Color"].default_value = lin("#3a3a3c")
    n.link(v, h.inputs["Value"])
    MT.conectar(n, h.outputs[0], b, "Base Color")
    MT.P(b, rough=0.72)
    return m


def mat_adoquin():
    m, n, b = nuevo_mat("adoquin")
    co = n.coords("Object")
    vor = n.add("ShaderNodeTexVoronoi")
    vor.feature = "DISTANCE_TO_EDGE"
    vor.inputs["Scale"].default_value = 3.5
    n.link(co, vor.inputs["Vector"])
    junta = n.rampa(vor.outputs["Distance"], 0.0, 0.06)
    c = n.mix(junta, lin("#2c2a28"), lin("#6a625a"))
    MT.conectar(n, c, b, "Base Color")
    MT.P(b, rough=0.8)
    MT.conectar(n, n.bump(junta, fuerza=0.5, dist=0.02), b, "Normal")
    return m


def mat_luz(nombre, color, fuerza):
    m, n, b = nuevo_mat(nombre)
    MT.P(b, color=(0.05, 0.05, 0.05), emi=color, emi_f=fuerza, rough=0.5)
    return m


def mat_concreto_cat():
    """El concreto gris de la Catedral, con chorreones de lluvia y la luz cálida de los reflectores abajo."""
    m, n, b = nuevo_mat("concreto_cat")
    co = n.coords("Object")
    sx = n.sep(co)
    chorreo = n.ruido(1.0, n.escalar(co, (3.0, 3.0, 0.15)), det=6, rough=0.6)
    r = n.ruido(0.8, co, det=5)
    c = n.mix(n.rampa(chorreo, 0.35, 0.7, 0.0, 0.6), lin("#9a958c"), lin("#5e5a54"))
    c = n.mix(n.rampa(r, 0.3, 0.7, 0.0, 0.3), c, lin("#7d776c"))
    MT.conectar(n, c, b, "Base Color")
    MT.P(b, rough=0.82)
    MT.conectar(n, n.bump(n.ruido(4.0, co, det=4), fuerza=0.25, dist=0.05), b, "Normal")
    return m


def mat_logo():
    """El disco del pin: crema con el logo de NY Workcafe (café oscuro) encima."""
    m, n, b = nuevo_mat("logo")
    tex = n.add("ShaderNodeTexImage")
    try:
        tex.image = bpy.data.images.load(LOGO, check_existing=True)
    except Exception as e:
        print("logo:", e)
    tex.extension = "CLIP"
    uv = n.add("ShaderNodeUVMap")
    mp = n.add("ShaderNodeMapping")
    # el logo (5380 x 3930) centrado en el disco, al 86 % del ancho
    mp.inputs["Location"].default_value = (0.07, 0.5 - 0.43 * 3930 / 5380, 0)
    mp.inputs["Scale"].default_value = (1 / 0.86, 1 / 0.86, 1)
    n.link(uv.outputs["UV"], mp.inputs["Vector"])
    n.link(mp.outputs[0], tex.inputs["Vector"])
    # carbón con el logo en crema (como en el header): las líneas finas se leen de lejos y brillan un poco
    crema = lin("#f4e9d6")
    carbon = lin("#1b1a18")
    c = n.mix(tex.outputs["Alpha"], carbon, crema)
    MT.conectar(n, c, b, "Base Color")
    MT.P(b, rough=0.45, coat=0.6, coat_rough=0.08)
    e = n.mix(tex.outputs["Alpha"], (0.0, 0.0, 0.0, 1.0), crema)
    MT.conectar(n, e, b, "Emission Color")
    b.inputs["Emission Strength"].default_value = 1.4
    return m


def mat_oro():
    m, n, b = nuevo_mat("oro")
    MT.P(b, color=(1.0, 0.72, 0.36), metal=1.0, rough=0.22, coat=0.5, coat_rough=0.05)
    return m


def mat_carro():
    """Pintura de carro, un color por carro (Object Info no sirve: van en una malla; el atributo 'pint')."""
    m, n, b = nuevo_mat("carro")
    pint = n.add("ShaderNodeAttribute", attribute_name="pint").outputs["Fac"]
    rp = n.add("ShaderNodeValToRGB")
    cr = rp.color_ramp
    cr.interpolation = "CONSTANT"
    for i, hexa in enumerate(["#e8e6e1", "#1c1d20", "#8d9095", "#b9bcbf", "#7a1712", "#1f3150", "#e2c21a", "#e9e9e6",
                              "#3a3d40", "#5b5f62"]):
        e = cr.elements[0] if i == 0 else (cr.elements[1] if i == 1 else cr.elements.new(0))
        e.position = i / 10
        e.color = lin(hexa)
    n.link(pint, rp.inputs["Fac"])
    MT.conectar(n, rp.outputs["Color"], b, "Base Color")
    MT.P(b, rough=0.3, coat=0.8, coat_rough=0.05, metal=0.3)
    return m


def carros(col, M, centro, radio):
    """Carros a lo largo de las calles cerca del final (parqueados a un lado y algunos andando con las luces
    encendidas), en el sentido de la vía. Cajas redondeadas: carrocería, cabina con vidrios oscuros, llantas, faros."""
    rnd = random.Random(8)
    V, P, MI, pint = [], [], [], []
    B = Bm()
    pv = []
    for c in DATOS["calles"]:
        if c["tipo"] not in ("tertiary", "secondary", "residential", "primary", "unclassified"):
            continue
        r = cinta(c["p"], 6.0, paso=7.5)
        if r is None:
            continue
        pts, nrm = r
        for i in range(1, len(pts) - 1):
            q = pts[i]
            if math.hypot(q[0] - centro[0], q[1] - centro[1]) > radio or rnd.random() > 0.42:
                continue
            t = pts[i + 1] - pts[i - 1]
            ang = math.atan2(t[1], t[0])
            lado = rnd.choice((-1, 1))
            off = lado * rnd.uniform(1.6, 2.4)
            x, y = q + nrm[i] * off
            z = alt(x, y) + 0.15
            L, W = rnd.uniform(3.9, 4.6), rnd.uniform(1.7, 1.85)
            col_i = len(pv)
            pv.append(rnd.random())
            caras0 = len(B.bm.faces)
            B.caja((x, y, z + 0.62), (L, W, 0.72), 0, rot=ang)
            cx_ = x - math.cos(ang) * 0.25
            cy_ = y - math.sin(ang) * 0.25
            B.caja((cx_, cy_, z + 1.22), (L * 0.52, W * 0.9, 0.55), 1, rot=ang)
            for sx in (-1, 1):
                for sy in (-1, 1):
                    wx = x + math.cos(ang) * sx * L * 0.33 - math.sin(ang) * sy * W * 0.45
                    wy = y + math.sin(ang) * sx * L * 0.33 + math.cos(ang) * sy * W * 0.45
                    B.caja((wx, wy, z + 0.33), (0.62, 0.22, 0.62), 2, rot=ang)
            if rnd.random() < 0.55:  # andando: faros y stops
                for sy in (-1, 1):
                    fx = x + math.cos(ang) * L * 0.5 - math.sin(ang) * sy * W * 0.34
                    fy = y + math.sin(ang) * L * 0.5 + math.cos(ang) * sy * W * 0.34
                    B.caja((fx, fy, z + 0.7), (0.06, 0.3, 0.14), 3, rot=ang)
                    bx = x - math.cos(ang) * L * 0.5 - math.sin(ang) * sy * W * 0.36
                    by = y - math.sin(ang) * L * 0.5 + math.cos(ang) * sy * W * 0.36
                    B.caja((bx, by, z + 0.8), (0.06, 0.28, 0.12), 4, rot=ang)
            for f in B.bm.faces[caras0:] if hasattr(B.bm.faces, "__getitem__") else []:
                pass
            pint.append((len(B.bm.faces), pv[-1]))
    o = B.objeto("carros", [M["carro"], M["vidrio_carro"], M["llanta"], M["faro"], M["stop"]], col)
    # color por carro: atributo de cara 'pint' según el rango de caras de cada uno
    vals = np.zeros(len(o.data.polygons), np.float32)
    ini = 0
    for fin, v in pint:
        vals[ini:fin] = v
        ini = fin
    a = o.data.attributes.new("pint", "FLOAT", "FACE")
    a.data.foreach_set("value", vals)
    return o


def materiales():
    return {
        "concreto_cat": mat_concreto_cat(),
        "azotea_caja": mat_simple("azotea_caja", "#a59f95", rough=0.85, ruido=0.2, escala=0.8),
        "carro": mat_carro(),
        "vidrio_carro": mat_simple("vidrio_carro", "#0d1014", rough=0.08),
        "llanta": mat_simple("llanta", "#151515", rough=0.7),
        "faro": mat_luz("faro", (1.0, 0.92, 0.8), 18.0),
        "stop": mat_luz("stop", (1.0, 0.06, 0.03), 10.0),
        "vitral": mat_luz("vitral", (1.0, 0.55, 0.25), 0.35),
        "tejado_cat": mat_simple("tejado_cat", "#4f4d4a", rough=0.55, ruido=0.12, escala=2.0),
        "oro": mat_oro(),
        "logo": mat_logo(),
        "aro": mat_luz("aro", (1.0, 0.74, 0.34), 6.0),
        "piedra_plaza": mat_simple("piedra_plaza", "#a49a8c", rough=0.7, ruido=0.15, escala=1.5),
        "bronce": mat_simple("bronce", "#2b2620", rough=0.4, metal=0.8),
        "poste": mat_simple("poste", "#2e3230", rough=0.5, metal=0.6),
        "luz_farol": mat_luz("luz_farol", (1.0, 0.78, 0.52), 25.0),
        "letrero": mat_simple("letrero", "#0d5c36", rough=0.4),
        "pintura": mat_simple("pintura", "#d9d6cf", rough=0.6),
        "anden": mat_simple("anden", "#8e877d", rough=0.85, ruido=0.12, escala=0.6),
        "terreno": mat_terreno(),
        "fachada": mat_fachada(),
        "azotea": mat_azotea(),
        "tanque": mat_simple("tanque", "#151515", rough=0.45),
        "asfalto": mat_asfalto(),
        "adoquin": mat_adoquin(),
        "luz_calle": mat_luz("luz_calle", (1.0, 0.72, 0.42), 30.0),
        "luz_casa": mat_luz("luz_casa", (1.0, 0.66, 0.36), 14.0),
        "copa": mat_copa(),
        "tronco": mat_simple("tronco", "#3a2e24", rough=0.9),
    }


# ================================================================================================ luces lejanas
def luces_lejanas(col, M):
    """Luces de los barrios: un punto emisivo por edificio fuera del centro modelado (en las lomas) y filas de faroles
    a lo largo de las vías. Instancias (geometry nodes) de una esfera pequeña."""
    pts = np.asarray(DATOS["luces_ciudad"], np.float64)
    d = np.hypot(pts[:, 0], pts[:, 1])
    pts = pts[(d > 1500) & (d < 9000)]
    rnd = np.random.default_rng(5)
    z = altura_np(pts[:, 0], pts[:, 1]) + rnd.uniform(3, 9, len(pts))
    casas = np.column_stack([pts, z])
    # faroles: cada 32 m a lo largo de las vías
    fs = []
    for v in DATOS["vias_ciudad"]:
        p = np.asarray(v["p"], np.float64)
        if len(p) < 2:
            continue
        seg = np.diff(p, axis=0)
        L = np.hypot(seg[:, 0], seg[:, 1])
        acum = 0.0
        for a, s, l in zip(p[:-1], seg, L):
            t = (32.0 - acum) % 32.0
            while t < l:
                fs.append(a + s * (t / l))
                t += 32.0
            acum = (acum + l) % 32.0
    fs = np.asarray(fs)
    dd = np.hypot(fs[:, 0], fs[:, 1])
    fs = fs[(dd > 1500) & (dd < 9000)]
    zf = altura_np(fs[:, 0], fs[:, 1]) + 7.0
    faroles = np.column_stack([fs, zf])
    nube("luces_casas", casas[rnd.random(len(casas)) < 0.55], M["luz_casa"], col, 1.4, sem=5)
    casas_lejanas(col, M, pts)
    nube("luces_vias", faroles, M["luz_calle"], col, 1.1, sem=7)


def orientaciones(pts):
    """Para cada punto, el ángulo de la vía más cercana (las casas lejanas se alinean con su calle)."""
    celda = 120.0
    cubo = {}
    for v in DATOS["vias_ciudad"]:
        p = np.asarray(v["p"], np.float64)
        for a, b in zip(p[:-1], p[1:]):
            mx, my = (a + b) / 2
            cubo.setdefault((int(mx // celda), int(my // celda)), []).append((a, b))
    out = np.zeros(len(pts))
    for k, (x, y) in enumerate(pts):
        ci, cj = int(x // celda), int(y // celda)
        mejor, ang = 1e9, 0.0
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                for a, b in cubo.get((ci + di, cj + dj), ()):
                    ab = b - a
                    L2 = ab @ ab
                    if L2 < 1e-6:
                        continue
                    t = max(0.0, min(1.0, ((x - a[0]) * ab[0] + (y - a[1]) * ab[1]) / L2))
                    d = math.hypot(a[0] + ab[0] * t - x, a[1] + ab[1] * t - y)
                    if d < mejor:
                        mejor, ang = d, math.atan2(ab[1], ab[0])
        out[k] = ang
    return out


def mat_casa_lejos():
    """Las casas lejanas (cajas instanciadas): muro de la paleta por instancia, bandas de ventanas, techo de teja,
    zinc o concreto."""
    m, n, b = nuevo_mat("casa_lejos")
    oi = n.add("ShaderNodeObjectInfo")
    r = oi.outputs["Random"]
    geo = n.add("ShaderNodeNewGeometry")
    nz = n.sep(geo.outputs["Normal"])[2]
    techo = n.math("GREATER_THAN", nz, 0.7)
    rp = n.add("ShaderNodeValToRGB")
    cr = rp.color_ramp
    cr.interpolation = "CONSTANT"
    for i, hexa in enumerate(PALETA):
        e = cr.elements[0] if i == 0 else (cr.elements[1] if i == 1 else cr.elements.new(0))
        e.position = i / len(PALETA)
        e.color = lin(hexa)
    n.link(r, rp.inputs["Fac"])
    rt = n.add("ShaderNodeValToRGB")
    ct = rt.color_ramp
    ct.interpolation = "CONSTANT"
    for i, hexa in enumerate(["#5a3a2b", "#7a4631", "#4f4c48", "#6b6760", "#8b5539", "#3f3d3b", "#76726a"]):
        e = ct.elements[0] if i == 0 else (ct.elements[1] if i == 1 else ct.elements.new(0))
        e.position = i / 7
        e.color = lin(hexa)
    n.link(n.math("FRACT", n.math("MULTIPLY", r, 13.7)), rt.inputs["Fac"])
    pos = n.sep(n.coords("Object"))
    banda = n.math("LESS_THAN", n.math("FRACT", n.math("MULTIPLY", pos[2], 2.6)), 0.45)
    muro = n.mix(n.math("MULTIPLY", banda, 0.6), rp.outputs["Color"], lin("#1d2126"))
    c = n.mix(techo, muro, rt.outputs["Color"])
    MT.conectar(n, c, b, "Base Color")
    MT.P(b, rough=0.85)
    return m


def casas_lejanas(col, M, pts):
    """Una caja por edificio de OSM fuera del centro modelado (1,5 a 9 km): tamaño y alto al azar, alineada con su
    calle, sobre el terreno (la ciudad de lejos, en la luz dorada, no un suelo gris)."""
    rnd = np.random.default_rng(12)
    ang = orientaciones(pts)
    z = altura_np(pts[:, 0], pts[:, 1]) - 2.0
    me = bpy.data.meshes.new("casas_lejanas")
    me.vertices.add(len(pts))
    me.vertices.foreach_set("co", np.column_stack([pts, z]).astype(np.float32).ravel())
    for k, val in (("rot", ang), ("sx", rnd.uniform(7, 15, len(pts))), ("sy", rnd.uniform(7, 13, len(pts))),
                   ("sz", rnd.choice([6.5, 8.5, 9.5, 11.5, 12.5, 15.5, 18.5], len(pts), p=[.12, .22, .2, .18, .14, .09, .05]))):
        a = me.attributes.new(k, "FLOAT", "POINT")
        a.data.foreach_set("value", np.asarray(val, np.float32))
    o = objeto("casas_lejanas", me, col)
    proto = bpy.data.meshes.new("casa_proto")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((0, 0, 0.5)))
    bm.to_mesh(proto)
    bm.free()
    proto.materials.append(mat_casa_lejos())
    po = objeto("casa_proto", proto, coleccion("oculto"))
    g = bpy.data.node_groups.new("casas_gn", "GeometryNodeTree")
    g.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    g.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    nd, li = g.nodes, g.links
    gi, go = nd.new("NodeGroupInput"), nd.new("NodeGroupOutput")
    inst = nd.new("GeometryNodeInstanceOnPoints")
    oi = nd.new("GeometryNodeObjectInfo")
    oi.inputs["Object"].default_value = po
    def att(nombre):
        a = nd.new("GeometryNodeInputNamedAttribute")
        a.data_type = "FLOAT"
        a.inputs["Name"].default_value = nombre
        return a.outputs["Attribute"]
    rot = nd.new("ShaderNodeCombineXYZ")
    li.new(att("rot"), rot.inputs[2])
    esc = nd.new("ShaderNodeCombineXYZ")
    li.new(att("sx"), esc.inputs[0]); li.new(att("sy"), esc.inputs[1]); li.new(att("sz"), esc.inputs[2])
    li.new(gi.outputs[0], inst.inputs["Points"])
    li.new(oi.outputs["Geometry"], inst.inputs["Instance"])
    li.new(rot.outputs[0], inst.inputs["Rotation"])
    li.new(esc.outputs[0], inst.inputs["Scale"])
    li.new(inst.outputs[0], go.inputs[0])
    o.modifiers.new("casas", "NODES").node_group = g
    return o


def nube(nombre, P, mat, col, radio, sem=0):
    me = bpy.data.meshes.new(nombre)
    me.vertices.add(len(P))
    me.vertices.foreach_set("co", np.asarray(P, np.float32).ravel())
    me.update()
    o = objeto(nombre, me, col)
    # esfera base
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=radio)
    esf = bpy.context.active_object
    esf.name = nombre + "_esfera"
    esf.data.materials.append(mat)
    for c in esf.users_collection:
        c.objects.unlink(esf)
    bpy.data.collections.get("oculto") or coleccion("oculto")
    bpy.data.collections["oculto"].objects.link(esf)
    g = bpy.data.node_groups.new(nombre + "_gn", "GeometryNodeTree")
    g.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    g.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    gi = g.nodes.new("NodeGroupInput")
    go = g.nodes.new("NodeGroupOutput")
    inst = g.nodes.new("GeometryNodeInstanceOnPoints")
    oi = g.nodes.new("GeometryNodeObjectInfo")
    oi.inputs[0].default_value = esf
    rv = g.nodes.new("FunctionNodeRandomValue")
    rv.data_type = "FLOAT"
    rv.inputs["Min"].default_value = 0.55
    rv.inputs["Max"].default_value = 1.35
    rv.inputs["Seed"].default_value = sem
    g.links.new(gi.outputs[0], inst.inputs["Points"])
    g.links.new(oi.outputs["Geometry"], inst.inputs["Instance"])
    g.links.new(rv.outputs[0], inst.inputs["Scale"])
    g.links.new(inst.outputs[0], go.inputs[0])
    mod = o.modifiers.new("gn", "NODES")
    mod.node_group = g
    return o


# ====================================================================================================== cielo
SOL = {"elev": 4.0, "az": SOL_AZ_DEG}


def sol_vec():
    e = math.radians(SOL["elev"])
    a = math.radians(SOL["az"])
    return Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)))


def mundo():
    sc = bpy.context.scene
    w = bpy.data.worlds.new("cielo")
    sc.world = w
    try:
        w.use_nodes = True
    except Exception:
        pass
    nt = w.node_tree
    nd, li = nt.nodes, nt.links
    for x in list(nd):
        nd.remove(x)
    out = nd.new("ShaderNodeOutputWorld")
    bg = nd.new("ShaderNodeBackground")
    sky = nd.new("ShaderNodeTexSky")
    MT.enum(sky, "sky_type", "MULTIPLE_SCATTERING", "SINGLE_SCATTERING", "NISHITA")
    sky.sun_disc = True
    sky.sun_size = math.radians(0.6)
    sky.sun_elevation = math.radians(SOL["elev"])
    # sun_rotation: desde +Y hacia +X? Se comprueba con la luz: el azimut desde el norte (+Y), hacia el este (+X)
    sky.sun_rotation = math.radians(SOL["az"])
    sky.altitude = 2200.0
    try:
        sky.air_density = 1.0
        sky.aerosol_density = 1.6
        sky.ozone_density = 1.0
    except Exception:
        pass
    # bajo el horizonte (la cámara alta lo ve detrás de las lomas lejanas, y la bruma lo usa): un color de horizonte,
    # cálido hacia el sol y gris rosado al lado contrario (el cielo de dispersión no deja cambiar la dirección)
    tc = nd.new("ShaderNodeTexCoord")
    nrm = nd.new("ShaderNodeVectorMath"); nrm.operation = "NORMALIZE"
    li.new(tc.outputs["Generated"], nrm.inputs[0])
    sep = nd.new("ShaderNodeSeparateXYZ")
    li.new(nrm.outputs[0], sep.inputs[0])
    sv = sol_vec()
    dot = nd.new("ShaderNodeVectorMath"); dot.operation = "DOT_PRODUCT"
    li.new(nrm.outputs[0], dot.inputs[0]); dot.inputs[1].default_value = (sv.x, sv.y, 0.0)
    mr = nd.new("ShaderNodeMapRange"); mr.inputs["From Min"].default_value = -1.0; mr.inputs["From Max"].default_value = 1.0
    li.new(dot.outputs["Value"], mr.inputs["Value"])
    pw = nd.new("ShaderNodeMath"); pw.operation = "POWER"; pw.inputs[1].default_value = 3.0
    li.new(mr.outputs["Result"], pw.inputs[0])
    hz = nd.new("ShaderNodeMix"); hz.data_type = "RGBA"
    li.new(pw.outputs[0], hz.inputs[0])
    hz.inputs[6].default_value = HORIZONTE[0]
    hz.inputs[7].default_value = HORIZONTE[1]
    f = nd.new("ShaderNodeMapRange"); f.inputs["From Min"].default_value = -0.004; f.inputs["From Max"].default_value = 0.004
    li.new(sep.outputs[2], f.inputs["Value"])
    mx = nd.new("ShaderNodeMix"); mx.data_type = "RGBA"
    li.new(f.outputs["Result"], mx.inputs[0])
    li.new(hz.outputs[2], mx.inputs[6])
    li.new(sky.outputs["Color"], mx.inputs[7])
    li.new(mx.outputs[2], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = CIELO_FUERZA
    li.new(bg.outputs[0], out.inputs["Surface"])
    w.mist_settings.start = BRUMA[0]
    w.mist_settings.depth = BRUMA[1]
    MT.enum(w.mist_settings, "falloff", "LINEAR")
    return w


CIELO_FUERZA = 0.19
HORIZONTE = [(1.95, 2.0, 2.4, 1.0), (3.6, 2.5, 1.6, 1.0)]   # (lado contrario al sol, hacia el sol), lineal, x fuerza
BRUMA = (1500.0, 25000.0)    # la bruma solo lejos: nada hasta 1,5 km; 1 - e^(-(d - 1,5 km) / 25 km)


def sol():
    sc = bpy.context.scene
    ld = bpy.data.lights.new("sol", "SUN")
    ld.energy = SOL_FUERZA
    ld.color = SOL_COLOR
    ld.angle = math.radians(0.55)
    o = objeto("sol", ld, sc.collection)
    v = sol_vec()
    o.rotation_euler = (-v).to_track_quat("-Z", "Y").to_euler()
    return o


SOL_FUERZA = 4.6
SOL_COLOR = (1.0, 0.52, 0.27)


def componer(cam):
    """Compositor: la bruma de lejos (la perspectiva aérea: según la niebla, hacia un color de horizonte que cambia con
    la dirección de la vista, cálido hacia el sol; el cielo mismo no se toca) y un bloom suave para las luces."""
    sc = bpy.context.scene
    vl = sc.view_layers[0]
    vl.use_pass_mist = True
    vl.use_pass_environment = True
    vl.use_pass_position = True
    g = bpy.data.node_groups.new("componer", "CompositorNodeTree")
    g.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    nd, li = g.nodes, g.links
    rl = nd.new("CompositorNodeRLayers")
    out = nd.new("NodeGroupOutput")
    img = rl.outputs["Image"]
    mist, env, pos = rl.outputs["Mist"], rl.outputs["Environment"], rl.outputs["Position"]

    def vm(op, a, b=None, esc=None):
        x = nd.new("ShaderNodeVectorMath")
        x.operation = op
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (tuple, list, Vector)):
                x.inputs[i].default_value = tuple(v)
            else:
                li.new(v, x.inputs[i])
        return x.outputs["Value"] if op in ("DOT_PRODUCT", "LENGTH") else x.outputs["Vector"]

    def ma(op, a, b=None):
        x = nd.new("ShaderNodeMath")
        x.operation = op
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                x.inputs[i].default_value = v
            else:
                li.new(v, x.inputs[i])
        return x.outputs[0]

    c = cam.matrix_world.translation
    d = vm("NORMALIZE", vm("SUBTRACT", pos, (c.x, c.y, c.z)))
    sv = sol_vec()
    sh = Vector((sv.x, sv.y, 0)).normalized()
    k = ma("POWER", ma("MULTIPLY_ADD", vm("DOT_PRODUCT", d, (sh.x, sh.y, 0.0)), 0.5) if False else
           ma("ADD", ma("MULTIPLY", vm("DOT_PRODUCT", d, (sh.x, sh.y, 0.0)), 0.5), 0.5), 3.0)
    col = nd.new("ShaderNodeMix")
    col.data_type = "RGBA"
    li.new(k, col.inputs[0])
    col.inputs[6].default_value = tuple(x * CIELO_FUERZA for x in HORIZONTE[0][:3]) + (1.0,)
    col.inputs[7].default_value = tuple(x * CIELO_FUERZA for x in HORIZONTE[1][:3]) + (1.0,)
    # perspectiva aérea por la distancia real (pase Position): nada hasta BRUMA[0], luego 1 - e^(-(d - d0) / D)
    dist = vm("LENGTH", vm("SUBTRACT", pos, (c.x, c.y, c.z)))
    ex = ma("EXPONENT", ma("DIVIDE", ma("MAXIMUM", ma("SUBTRACT", dist, BRUMA[0]), 0.0), -BRUMA[1]))
    fac = ma("SUBTRACT", 1.0, ex)
    # solo sobre lo que no es cielo: el pase Environment es la parte de cielo de cada píxel (en los bordes de las
    # siluetas, parcial); la cobertura del terreno ~ 1 - |env| / |color de horizonte| (el cielo junto al horizonte
    # tiene ese brillo). salida = (img - env)(1 - fac) + bruma · fac · cobertura + env
    lum = lambda x: vm("DOT_PRODUCT", x, (0.2126, 0.7152, 0.0722))
    cob = ma("SUBTRACT", 1.0, ma("DIVIDE", lum(env), ma("MAXIMUM", lum(col.outputs[2]), 1e-4)))
    cob = ma("MAXIMUM", ma("MINIMUM", cob, 1.0), 0.0)
    terr = vm("SUBTRACT", img, env)
    a1 = vm("SCALE", terr, None)
    sc1 = nd.new("ShaderNodeVectorMath"); sc1.operation = "SCALE"
    li.new(terr, sc1.inputs[0]); li.new(ma("SUBTRACT", 1.0, fac), sc1.inputs["Scale"])
    sc2 = nd.new("ShaderNodeVectorMath"); sc2.operation = "SCALE"
    li.new(col.outputs[2], sc2.inputs[0]); li.new(ma("MULTIPLY", fac, cob), sc2.inputs["Scale"])
    img = vm("ADD", vm("ADD", sc1.outputs["Vector"], sc2.outputs["Vector"]), env)
    dbg = os.environ.get("UBI_DEBUG")
    if dbg == "mist":
        img = mist
    try:
        cb = nd.new("CompositorNodeColorBalance")
        for k, v in (("Lift", (0.99, 1.0, 1.025)), ("Gain", (1.06, 1.0, 0.92))):
            next(i for i in cb.inputs if i.name == k and i.type == "RGBA").default_value = v + (1.0,)
        li.new(img, cb.inputs["Image"])
        img = cb.outputs["Image"]
    except Exception as e:
        print("balance:", e)
    gl = nd.new("CompositorNodeGlare")
    gl.inputs["Type"].default_value = "Bloom"
    gl.inputs["Quality"].default_value = "High"
    gl.inputs["Threshold"].default_value = 1.0
    gl.inputs["Strength"].default_value = 0.35
    gl.inputs["Size"].default_value = 0.5
    li.new(img, gl.inputs["Image"])
    li.new(gl.outputs["Image"], out.inputs[0])
    sc.compositing_node_group = g
    sc.render.use_compositing = True


BRUMA_MAX = 0.86


# ===================================================================================================== cámara
# Trayecto: claves (t, posición, mira, lente). t = 0 arriba (la ciudad y el Nevado), t = 1 el plano de dron en la esquina.
CAMINO = {
    # desde el noroeste, alto: la ciudad sobre su cuchilla y detrás, a la derecha, el Nevado del Ruiz; baja girando
    # hasta quedar a ~85 m sobre la esquina noroeste de la Plaza de Bolívar, mirando al sureste: la Catedral a la
    # izquierda, la esquina de la Calle 22 con la Carrera 23 y, 23 m más allá, el pin frente a la puerta del café, con
    # el Nevado al fondo. (Hasta el 2026-12-28 terminaba en el eje de la Calle 22 al sur del café, mirando al norte: el
    # pin tapaba la esquina, que quedaba justo detrás.)
    "d": [
        (0.0, (-4300.0, 2100.0, 1250.0), (2400.0, -2300.0, -250.0), 32.0),
        (0.5, (-1150.0, -1050.0, 460.0), (200.0, 80.0, -20.0), 30.0),
        (1.0, (-125.0, 100.0, 85.0), (-34.4, 57.7, 58.2), 22.0),
    ],
    "m": [
        (0.0, (-4300.0, 2100.0, 1300.0), (2400.0, -2300.0, -350.0), 24.0),
        (0.5, (-1050.0, -1000.0, 500.0), (150.0, 80.0, -40.0), 23.0),
        (1.0, (-120.0, 97.0, 90.0), (-36.1, 42.5, 59.4), 17.0),
    ],
}


def suave(t):
    return t * t * (3 - 2 * t)


def interpolar(enc, t):
    """Catmull-Rom entre las claves (posición y mira), con un tiempo suavizado (sale lento, llega lento)."""
    K = list(CAMINO[enc])
    fin = os.environ.get("UBI_FIN_" + enc.upper())   # look-dev: "x,y,z,mx,my,mz,lente" en lugar de la última clave
    if fin:
        v = [float(c) for c in fin.split(",")]
        K[-1] = (1.0, tuple(v[0:3]), tuple(v[3:6]), v[6])
    ts = [k[0] for k in K]
    tt = suave(min(1.0, max(0.0, t)))
    i = 0
    while i < len(K) - 2 and tt > ts[i + 1]:
        i += 1
    u = (tt - ts[i]) / (ts[i + 1] - ts[i])

    def cr(idx):
        p = [Vector(K[max(0, min(len(K) - 1, j))][idx]) for j in (i - 1, i, i + 1, i + 2)]
        u2, u3 = u * u, u * u * u
        return 0.5 * ((2 * p[1]) + (-p[0] + p[2]) * u + (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * u2 +
                      (-p[0] + 3 * p[1] - 3 * p[2] + p[3]) * u3)
    pos = cr(1)
    mira = cr(2)
    lente = K[i][3] + (K[i + 1][3] - K[i][3]) * u
    # la bajada en altura sigue una curva exponencial (de 1.500 m a 90 m: la velocidad aparente es pareja)
    return pos, mira, lente


def camara(enc, t):
    sc = bpy.context.scene
    cd = bpy.data.cameras.new("cam")
    o = objeto("cam", cd, sc.collection)
    pos, mira, lente = interpolar(enc, t)
    o.location = pos
    o.rotation_euler = (mira - pos).to_track_quat("-Z", "Y").to_euler()
    cd.lens = lente
    cd.sensor_width = 36.0
    cd.sensor_fit = "HORIZONTAL" if enc == "d" else "VERTICAL"
    cd.clip_start = 1.0
    cd.clip_end = 120000.0
    sc.camera = o
    return o


# ===================================================================================================== etiquetas
def anclas():
    p = DATOS["puerta"]
    e = DATOS["esquina"]
    refs = DATOS["referencias"]
    A = {
        "cafe": (p[0], p[1], alt(p[0], p[1]) + 2.0),
        "esquina": (e[0] + 5.5, e[1] - 5.5, alt(e[0] + 5.5, e[1] - 5.5) + 3.2),
    }
    pc = refs["plaza"]["centro"] if "plaza" in refs else (15.2, 126.2)
    A["plaza"] = (pc[0], pc[1], alt(pc[0], pc[1]) + 2.0)   # el centro de la plaza (desde el final, abajo a la izquierda)
    A["pin"] = (p[0] + PIN_DX, p[1], alt(p[0] + PIN_DX, p[1]) + PIN_HC + PIN_R + 1.0)
    for k in ("catedral", "gobernacion", "palacio_justicia", "parque_caldas", "inmaculada"):
        if k in refs:
            c = refs[k]["centro"]
            dz = {"catedral": 60.0, "gobernacion": 16.0, "plaza": 2.0}.get(k, 10.0)
            A[k] = (c[0], c[1], alt(c[0], c[1]) + dz)
    return A


def proyectar(sc, cam):
    dg = bpy.context.evaluated_depsgraph_get()
    out = {}
    origen = cam.matrix_world.translation
    for k, co in anclas().items():
        v = Vector(co)
        x, y, d = world_to_camera_view(sc, cam, v)
        vis = d > 0 and 0 <= x <= 1 and 0 <= y <= 1
        oculto = False
        if vis:
            dirv = (v - origen)
            L = dirv.length
            hit, loc, *_ = sc.ray_cast(dg, origen, dirv.normalized(), distance=L - 3.0)
            oculto = bool(hit)
        out[k] = {"x": round(x, 4), "y": round(1 - y, 4), "d": round(d, 1), "visible": bool(vis), "oculto": oculto}
    return out


# ===================================================================================================== armar
def construir(enc, t):
    MT.limpiar()
    for b in list(bpy.data.meshes):
        bpy.data.meshes.remove(b)
    cargar_datos()
    luz_dia(t)
    col_t = coleccion("terreno")
    col_c = coleccion("ciudad")
    col_l = coleccion("luces")
    M = materiales()
    ajustar_noche(M, t)
    tc, tz = terreno(col_t, M)
    arboles(coleccion("arboles"), M, [tc, tz])
    edificios(col_c, M)
    calles(col_c, M)
    luces_lejanas(col_l, M)
    col_h = coleccion("hitos")
    catedral(col_h, M)
    plaza(col_h, M)
    faroles(col_h, M, (-20.0, 30.0), 520.0, 260.0)
    letrero_esquina(col_h, M)
    carros(col_h, M, (-15.0, 0.0), 330.0)
    cebras(col_h, M)
    pin(col_h, M, t)
    nubes(col_h)
    ajustar_faroles(t)
    mundo()
    sol()
    if "oculto" in bpy.data.collections:
        bpy.data.collections["oculto"].hide_render = True
    return M


def luz_dia(t):
    """La hora: el sol baja de 6° a 0,6° con la bajada; las luces se encienden en la segunda mitad."""
    SOL["elev"] = 7.5 + (3.6 - 7.5) * suave(t)


def ajustar_noche(M, t):
    noche = max(0.0, min(1.0, (t - 0.25) / 0.75))
    for x in M["fachada"].node_tree.nodes:
        if x.label == "ENCENDIDAS":
            x.outputs[0].default_value = 0.0 + 0.12 * noche
        if x.label == "LOCALES":
            x.outputs[0].default_value = 0.1 + 0.55 * noche
    for k, f in (("luz_calle", 30.0), ("luz_casa", 14.0)):
        b = next(x for x in M[k].node_tree.nodes if x.type == "BSDF_PRINCIPLED")
        b.inputs["Emission Strength"].default_value = f * (0.15 + 0.85 * noche)


def ajustar_faroles(t):
    noche = max(0.0, min(1.0, (t - 0.25) / 0.75))
    for ld in bpy.data.lights:
        if ld.name.startswith("farol_"):
            ld.energy = 650.0 * (0.2 + 0.8 * noche)
        if ld.name.startswith("reflector_"):
            ld.energy = 90000.0 * (0.1 + 0.9 * noche)


def ajustes(spp):
    MT.render_ajustes(spp)
    sc = bpy.context.scene
    cy = sc.cycles
    cy.max_bounces = 6
    cy.diffuse_bounces = 2
    cy.glossy_bounces = 2
    cy.transmission_bounces = 2
    cy.adaptive_threshold = 0.02
    MT.enum(sc.view_settings, "view_transform", "AgX", "Filmic", "Standard")
    MT.enum(sc.view_settings, "look", os.environ.get("UBI_LOOK", "AgX - Medium High Contrast"), "None")
    sc.view_settings.exposure = float(os.environ.get("UBI_EXPO", "0.0"))


def arg(args, k, defecto=None, tipo=str):
    if k in args:
        return tipo(args[args.index(k) + 1])
    return defecto


def _main(args):
    MT.activar_gpu()
    enc = arg(args, "--encuadre", "d")
    n = arg(args, "--n", 0, int)
    if n:
        i = arg(args, "--cuadro", 0, int)
        t = i / (n - 1)
        nombre = f"f-{i:03d}"
    else:
        t = arg(args, "--t", 1.0, float)
        nombre = f"t-{t:.2f}"
    spp = arg(args, "--spp", 128, int)
    pct = arg(args, "--pct", 100, int)
    t0 = time.time()
    construir(enc, t)
    ajustes(spp)
    sc = bpy.context.scene
    cam = camara(enc, t)
    orientar_pin(cam)
    bpy.context.view_layer.update()   # matrix_world de la cámara y del pin al día (bruma, proyección)
    componer(cam)
    sc.render.resolution_x, sc.render.resolution_y = RES[enc]
    sc.render.resolution_percentage = pct
    print(f"ARMADO en {time.time() - t0:.1f} s")
    salida = arg(args, "--salida") or os.path.join(CRUDO, enc, nombre + ".png")
    os.makedirs(os.path.dirname(salida), exist_ok=True)
    if "--guardar" in args:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(CRUDO, f"ubicacion-{enc}.blend"))
    proy = proyectar(sc, cam)
    with open(os.path.splitext(salida)[0] + ".json", "w") as f:
        json.dump({"t": t, "encuadre": enc, "anclas": proy}, f, indent=1)
    sc.render.filepath = salida
    t1 = time.time()
    bpy.ops.render.render(write_still=True)
    print(f"RENDER {salida}: {time.time() - t1:.1f} s")


if __name__ == "__main__" and "--" in sys.argv:
    try:
        _main(sys.argv[sys.argv.index("--") + 1:])
    except Exception:
        traceback.print_exc()
        sys.exit(1)
