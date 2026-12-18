"""Home de NY Workcafe, la oferta de 24 oz: el metro elevado de Nueva York al atardecer (Cycles, fotorrealista).

Un andén elevado al aire libre (franja amarilla táctil), dos vías sobre la estructura de acero (durmientes, rieles, tercer
riel con su tabla, pasarela de baranda naranja), una avenida de ladrillo con tanques de agua y, al fondo, un skyline
genérico con bruma cálida (torres de vidrio y de piedra y una aguja tipo Empire State; sin logos ni marcas). Un tren de
acero inoxidable cepillado (6 carros: puertas, ventanas, interior iluminado, frente negro con faros y un letrero LED ámbar
"24 oz Express") llega por la vía A y frena hasta detenerse junto al andén. El sol, bajo (≈4,5°), entra por detrás a la
derecha: roza el costado del tren que se ve y deja la ciudad a contraluz.

Aparte, el letrero de la entrada (--letrero): baranda de fundición verde con friso, puntas y farol de globo verde y
blanco, y el panel negro VACÍO con su filete blanco: el texto ("Subway", "24 oz · Express" y el círculo de la línea C) lo
pone la página en HTML encima (el render es de frente, ortográfico, para que el panel sea un rectángulo exacto).

Sin modelos de terceros ni fotos: todo sale de este script (las fotos de referencia del dueño no se usan para nada aquí).
Unidades en metros; la vía va a lo largo de +Y (lejos = +Y), el riel A en x = 0, su cara de rodadura en z = 0.

Uso (un render por proceso: Metal tumba Blender 5.3 si se encadenan varios en una sesión):

    B=/Applications/Blender.app/Contents/MacOS/Blender
    $B -b --python tools/blender/metro.py -- --foto d-parado            # look-dev: compuesto entero (tren incluido)
    $B -b --python tools/blender/metro.py -- --foto d-llega
    $B -b --python tools/blender/metro.py -- --foto m-parado
    $B -b --python tools/blender/metro.py -- --letrero                  # el letrero de la entrada, fondo transparente
    $B -b --python tools/blender/metro.py -- --placa d                  # la placa (todo menos el tren)
    $B -b --python tools/blender/metro.py -- --tren d --frame 12        # capa del tren (alfa + sombras), fotograma 12

Flags: --pct N (resolución), --spp N, --salida RUTA, --cielo (depuración: panorama del cielo).
"""
import bpy, bmesh, math, os, random, sys, time
from mathutils import Vector, Matrix, Euler

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, "..", ".."))
CRUDO = os.path.join(RAIZ, "tools", "media", "crudo", "metro")

# --- escena -----------------------------------------------------------------------------------------------------
VIA_A, VIA_B = 0.0, -3.9          # ejes de las vías (x)
MEDIA_TROCHA = 1.435 / 2
ANDEN_Z = 1.05                    # cara del andén sobre la cara de rodadura
ANDEN_X0, ANDEN_X1 = 1.56, 6.3
CALLE_Z = -9.0
Y_FIN = 1600.0                    # hasta dónde llegan las vías (se pierden en la bruma)

CARRO_L, CARRO_W, ENTRE = 15.6, 2.69, 0.78
N_CARROS = 6
Y_PARADA = 11.5                   # el frente del tren parado (cara negra), en y
Y_ARRANQUE = 250.0                # el frente en el fotograma 0

SOL_ELEV = math.radians(3.5)
SOL_AZ = math.radians(12.0)       # a la derecha de +Y (desde arriba, de +Y hacia +X)
NIEBLA_D = 3200.0                 # distancia de la bruma (1 - e^(-d/D))

N_FRAMES = {"d": 72, "m": 48}
RES = {"d": (1600, 900), "m": (720, 1560)}


def sol_dir():
    return Vector((math.sin(SOL_AZ) * math.cos(SOL_ELEV), math.cos(SOL_AZ) * math.cos(SOL_ELEV), math.sin(SOL_ELEV)))


# --- utilidades ---------------------------------------------------------------------------------------------------
def lin(hexa):
    h = hexa.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c) + (1.0,)


def enum(obj, prop, *preferidos):
    for p in preferidos:
        try:
            setattr(obj, prop, p)
            return p
        except (TypeError, ValueError):
            continue
    return getattr(obj, prop)


def coleccion(nombre, padre=None):
    c = bpy.data.collections.get(nombre) or bpy.data.collections.new(nombre)
    padre = padre or bpy.context.scene.collection
    if c.name not in padre.children:
        padre.children.link(c)
    return c


def objeto(nombre, datos, col, padre=None, loc=None):
    o = bpy.data.objects.new(nombre, datos)
    col.objects.link(o)
    if padre:
        o.parent = padre
    if loc is not None:
        o.location = loc
    return o


def malla(nombre, verts, caras, mats=(), suave=False, uv=None):
    me = bpy.data.meshes.new(nombre)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in caras])
    me.update()
    for m in mats:
        me.materials.append(m)
    if suave:
        for p in me.polygons:
            p.use_smooth = True
    if uv:
        lay = me.uv_layers.new(name="UVMap")
        for li, l in enumerate(me.loops):
            lay.data[li].uv = uv(me.vertices[l.vertex_index].co)
    return me


def cajas(nombre, lista, mat, col, padre=None, loc=None, uv=None):
    """Muchas cajas en una sola malla: lista de (cx, cy, cz, dx, dy, dz)."""
    vs, fs = [], []
    for (cx, cy, cz, dx, dy, dz) in lista:
        b = len(vs)
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    vs.append((cx + sx * dx / 2, cy + sy * dy / 2, cz + sz * dz / 2))
        # índices: (sx,sy,sz) -> b + 4*(sx>0) + 2*(sy>0) + (sz>0)
        fs += [(b + 0, b + 1, b + 3, b + 2), (b + 4, b + 6, b + 7, b + 5), (b + 0, b + 4, b + 5, b + 1),
               (b + 2, b + 3, b + 7, b + 6), (b + 0, b + 2, b + 6, b + 4), (b + 1, b + 5, b + 7, b + 3)]
    me = malla(nombre, vs, fs, [mat], uv=uv)
    return objeto(nombre, me, col, padre, loc)


def a3(u, v, d, plano):
    return {"YZ": (d, u, v), "XZ": (u, d, v), "XY": (u, v, d)}[plano]


def rrect(cu, cv, w, h, r, n=5):
    r = min(r, w / 2 - 1e-4, h / 2 - 1e-4)
    pts = []
    for (ox, oy, a0) in ((cu + w / 2 - r, cv + h / 2 - r, 0), (cu - w / 2 + r, cv + h / 2 - r, 90),
                         (cu - w / 2 + r, cv - h / 2 + r, 180), (cu + w / 2 - r, cv - h / 2 + r, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((ox + r * math.cos(a), oy + r * math.sin(a)))
    return pts


def prisma_bm(bm, loop, plano, d0, d1):
    a = [bm.verts.new(a3(u, v, d0, plano)) for (u, v) in loop]
    b = [bm.verts.new(a3(u, v, d1, plano)) for (u, v) in loop]
    n = len(loop)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(a)
    bm.faces.new(list(reversed(b)))


def anillo_bm(bm, ext, intr, plano, d0, d1):
    n = len(ext)
    e0 = [bm.verts.new(a3(u, v, d0, plano)) for (u, v) in ext]
    e1 = [bm.verts.new(a3(u, v, d1, plano)) for (u, v) in ext]
    i0 = [bm.verts.new(a3(u, v, d0, plano)) for (u, v) in intr]
    i1 = [bm.verts.new(a3(u, v, d1, plano)) for (u, v) in intr]
    for k in range(n):
        j = (k + 1) % n
        bm.faces.new((e0[k], e0[j], e1[j], e1[k]))
        bm.faces.new((i0[j], i0[k], i1[k], i1[j]))
        bm.faces.new((e1[k], e1[j], i1[j], i1[k]))
        bm.faces.new((e0[j], e0[k], i0[k], i0[j]))


def bm_a_objeto(nombre, bm, mats, col, padre=None, loc=None, suave=False, uv=None, normales=True):
    if normales:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    if suave:
        for p in me.polygons:
            p.use_smooth = True
    if uv:
        lay = me.uv_layers.new(name="UVMap")
        for li, l in enumerate(me.loops):
            lay.data[li].uv = uv(me.vertices[l.vertex_index].co)
    return objeto(nombre, me, col, padre, loc)


def caja_bm(bm, cx, cy, cz, dx, dy, dz):
    vs = []
    for sx_ in (-1, 1):
        for sy_ in (-1, 1):
            for sz_ in (-1, 1):
                vs.append(bm.verts.new((cx + sx_ * dx / 2, cy + sy_ * dy / 2, cz + sz_ * dz / 2)))
    for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
        bm.faces.new([vs[i] for i in f])


def cilindro_bm(bm, c, r, h, eje="Z", n=24, r2=None):
    """Cilindro (o tronco de cono) cerrado. c = centro de la base."""
    r2 = r if r2 is None else r2
    base, tapa = [], []
    for i in range(n):
        a = 2 * math.pi * i / n
        p0 = Vector((r * math.cos(a), r * math.sin(a), 0))
        p1 = Vector((r2 * math.cos(a), r2 * math.sin(a), h))
        if eje == "X":
            p0, p1 = Vector((p0.z, p0.x, p0.y)), Vector((p1.z, p1.x, p1.y))
        elif eje == "Y":
            p0, p1 = Vector((p0.x, p0.z, p0.y)), Vector((p1.x, p1.z, p1.y))
        base.append(bm.verts.new(Vector(c) + p0))
        tapa.append(bm.verts.new(Vector(c) + p1))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((base[i], base[j], tapa[j], tapa[i]))
    bm.faces.new(list(reversed(base)))
    bm.faces.new(tapa)


def aplicar(o):
    """Aplica los modificadores (sin operadores: sirve en segundo plano)."""
    dg = bpy.context.evaluated_depsgraph_get()
    ev = o.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev)
    viejo = o.data
    o.modifiers.clear()
    o.data = me
    if viejo.users == 0:
        bpy.data.meshes.remove(viejo)
    return o


# --- materiales -----------------------------------------------------------------------------------------------
class N:
    """Atajos para armar árboles de nodos."""

    def __init__(self, mat):
        self.m = mat
        self.t = mat.node_tree
        self.n = self.t.nodes
        self.l = self.t.links

    def add(self, tipo, **kw):
        nd = self.n.new(tipo)
        for k, v in kw.items():
            if k.startswith("i_"):
                nd.inputs[k[2:].replace("_", " ")].default_value = v
            else:
                try:
                    setattr(nd, k, v)
                except (TypeError, AttributeError):
                    pass
        return nd

    def link(self, a, b):
        self.l.new(a, b)

    def math(self, op, a, b=None, clamp=False):
        nd = self.n.new("ShaderNodeMath")
        nd.operation = op
        nd.use_clamp = clamp
        for i, x in enumerate((a, b)):
            if x is None:
                continue
            if isinstance(x, (int, float)):
                nd.inputs[i].default_value = x
            else:
                self.l.new(x, nd.inputs[i])
        return nd.outputs[0]

    def mix(self, fac, a, b, tipo="RGBA", modo="MIX"):
        nd = self.n.new("ShaderNodeMix")
        nd.data_type = tipo
        if tipo == "RGBA":
            nd.blend_type = modo
        ins = {"FLOAT": (0, 2, 3), "RGBA": (0, 6, 7), "VECTOR": (0, 4, 5)}[tipo]
        outi = {"FLOAT": 0, "RGBA": 2, "VECTOR": 1}[tipo]
        for idx, x in zip(ins, (fac, a, b)):
            if isinstance(x, (int, float)):
                nd.inputs[idx].default_value = x
            elif isinstance(x, tuple):
                nd.inputs[idx].default_value = x if len(x) == 4 or tipo != "RGBA" else x + (1.0,)
            else:
                self.l.new(x, nd.inputs[idx])
        return nd.outputs[outi]

    def ruido(self, escala, vec=None, det=4.0, rough=0.55, dist=0.0, salida="Fac"):
        nd = self.add("ShaderNodeTexNoise")
        nd.inputs["Scale"].default_value = escala
        nd.inputs["Detail"].default_value = det
        nd.inputs["Roughness"].default_value = rough
        nd.inputs["Distortion"].default_value = dist
        if vec is not None:
            self.link(vec, nd.inputs["Vector"])
        return nd.outputs[salida]

    def rampa(self, entrada, a, b, va=0.0, vb=1.0):
        """Mapa lineal con clamp: entrada a..b -> va..vb."""
        nd = self.add("ShaderNodeMapRange")
        nd.inputs["From Min"].default_value = a
        nd.inputs["From Max"].default_value = b
        nd.inputs["To Min"].default_value = va
        nd.inputs["To Max"].default_value = vb
        nd.clamp = True
        self.link(entrada, nd.inputs["Value"])
        return nd.outputs["Result"]

    def coords(self, tipo="Object"):
        return self.add("ShaderNodeTexCoord").outputs[tipo]

    def escalar(self, vec, s):
        nd = self.add("ShaderNodeVectorMath", operation="MULTIPLY")
        self.link(vec, nd.inputs[0])
        nd.inputs[1].default_value = s
        return nd.outputs[0]

    def sep(self, vec):
        nd = self.add("ShaderNodeSeparateXYZ")
        self.link(vec, nd.inputs[0])
        return nd.outputs

    def bump(self, altura, fuerza=0.3, dist=0.01, normal=None):
        nd = self.add("ShaderNodeBump")
        nd.inputs["Strength"].default_value = fuerza
        nd.inputs["Distance"].default_value = dist
        self.link(altura, nd.inputs["Height"])
        if normal is not None:
            self.link(normal, nd.inputs["Normal"])
        return nd.outputs["Normal"]


def nuevo_mat(nombre):
    m = bpy.data.materials.new(nombre)
    try:
        m.use_nodes = True
    except Exception:
        pass
    t = m.node_tree
    b = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
    return m, N(m), b


def P(b, **kw):
    nombres = {"color": "Base Color", "metal": "Metallic", "rough": "Roughness", "ior": "IOR", "alpha": "Alpha",
               "trans": "Transmission Weight", "aniso": "Anisotropic", "aniso_rot": "Anisotropic Rotation",
               "coat": "Coat Weight", "coat_rough": "Coat Roughness", "spec": "Specular IOR Level",
               "emi": "Emission Color", "emi_f": "Emission Strength", "sss": "Subsurface Weight"}
    for k, v in kw.items():
        if k == "color" or k == "emi":
            v = v if len(v) == 4 else tuple(v) + (1.0,)
        b.inputs[nombres[k]].default_value = v


def conectar(n, salida, b, entrada):
    n.link(salida, b.inputs[entrada])


def grupo_color_cielo(nombre="cielo_color"):
    """Dirección -> color del cielo: el cielo físico por un tinte de atardecer (por altura) y un halo hacia el sol."""
    g = bpy.data.node_groups.get(nombre)
    if g:
        return g
    g = bpy.data.node_groups.new(nombre, "ShaderNodeTree")
    g.interface.new_socket("Vector", in_out="INPUT", socket_type="NodeSocketVector")
    g.interface.new_socket("Color", in_out="OUTPUT", socket_type="NodeSocketColor")
    nd, li = g.nodes, g.links
    gi, go = nd.new("NodeGroupInput"), nd.new("NodeGroupOutput")
    nrm = nd.new("ShaderNodeVectorMath"); nrm.operation = "NORMALIZE"; li.new(gi.outputs[0], nrm.inputs[0])
    sky = nd.new("ShaderNodeTexSky"); configurar_cielo(sky); li.new(nrm.outputs[0], sky.inputs["Vector"])
    sep = nd.new("ShaderNodeSeparateXYZ"); li.new(nrm.outputs[0], sep.inputs[0])
    # tinte por altura (z del rayo): horizonte durazno/ámbar, medio crema, arriba un gris cálido
    rz = nd.new("ShaderNodeMapRange"); rz.inputs["From Min"].default_value = -0.02; rz.inputs["From Max"].default_value = 0.6
    rz.clamp = True; li.new(sep.outputs[2], rz.inputs["Value"])
    ramp = nd.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.interpolation = "B_SPLINE"
    cr.elements[0].position, cr.elements[0].color = 0.0, CIELO_TINTE[0]
    cr.elements[1].position, cr.elements[1].color = 1.0, CIELO_TINTE[-1]
    for pos, c in CIELO_TINTE_MEDIO:
        e = cr.elements.new(pos); e.color = c
    li.new(rz.outputs["Result"], ramp.inputs["Fac"])
    # halo del sol: (max(0, dir . sol))^k
    dot = nd.new("ShaderNodeVectorMath"); dot.operation = "DOT_PRODUCT"
    li.new(nrm.outputs[0], dot.inputs[0]); dot.inputs[1].default_value = sol_dir()
    mx = nd.new("ShaderNodeMath"); mx.operation = "MAXIMUM"; mx.inputs[1].default_value = 0.0
    li.new(dot.outputs["Value"], mx.inputs[0])
    pw = nd.new("ShaderNodeMath"); pw.operation = "POWER"; pw.inputs[1].default_value = 10.0
    li.new(mx.outputs[0], pw.inputs[0])
    hal = nd.new("ShaderNodeMath"); hal.operation = "MULTIPLY_ADD"; hal.inputs[1].default_value = HALO; hal.inputs[2].default_value = 1.0
    li.new(pw.outputs[0], hal.inputs[0])
    m1 = nd.new("ShaderNodeMix"); m1.data_type = "RGBA"; m1.blend_type = "MULTIPLY"; m1.inputs[0].default_value = 1.0
    li.new(sky.outputs["Color"], m1.inputs[6]); li.new(ramp.outputs["Color"], m1.inputs[7])
    m2 = nd.new("ShaderNodeVectorMath"); m2.operation = "SCALE"
    li.new(m1.outputs[2], m2.inputs[0]); li.new(hal.outputs[0], m2.inputs["Scale"])
    li.new(m2.outputs[0], go.inputs[0])
    return g


CIELO_TINTE = [(1.0, 0.46, 0.2, 1.0), (0.8, 0.72, 0.7, 1.0)]
CIELO_TINTE_MEDIO = [(0.05, (1.0, 0.6, 0.32, 1.0)), (0.2, (1.0, 0.78, 0.58, 1.0)), (0.5, (0.92, 0.8, 0.74, 1.0))]
HALO = 1.1


def grupo_cielo(nombre="cielo_bruma"):
    """Grupo de shader: mezcla el shader de entrada con el color del cielo en la dirección de la vista (bruma)."""
    g = bpy.data.node_groups.get(nombre)
    if g:
        return g
    g = bpy.data.node_groups.new(nombre, "ShaderNodeTree")
    g.interface.new_socket("Shader", in_out="INPUT", socket_type="NodeSocketShader")
    s = g.interface.new_socket("Densidad", in_out="INPUT", socket_type="NodeSocketFloat")
    s.default_value = 1.0
    g.interface.new_socket("Shader", in_out="OUTPUT", socket_type="NodeSocketShader")
    nd = g.nodes
    li = g.links
    gi = nd.new("NodeGroupInput")
    go = nd.new("NodeGroupOutput")
    geo = nd.new("ShaderNodeNewGeometry")
    cam = nd.new("ShaderNodeCameraData")
    neg = nd.new("ShaderNodeVectorMath"); neg.operation = "SCALE"; neg.inputs["Scale"].default_value = -1.0
    li.new(geo.outputs["Incoming"], neg.inputs[0])
    sxyz = nd.new("ShaderNodeSeparateXYZ"); li.new(neg.outputs[0], sxyz.inputs[0])
    mz = nd.new("ShaderNodeMath"); mz.operation = "MAXIMUM"; mz.inputs[1].default_value = 0.02
    li.new(sxyz.outputs[2], mz.inputs[0])
    cxyz = nd.new("ShaderNodeCombineXYZ")
    li.new(sxyz.outputs[0], cxyz.inputs[0]); li.new(sxyz.outputs[1], cxyz.inputs[1]); li.new(mz.outputs[0], cxyz.inputs[2])
    nrm = nd.new("ShaderNodeVectorMath"); nrm.operation = "NORMALIZE"; li.new(cxyz.outputs[0], nrm.inputs[0])
    sky = nd.new("ShaderNodeGroup")
    sky.node_tree = grupo_color_cielo()
    li.new(nrm.outputs[0], sky.inputs[0])
    emi = nd.new("ShaderNodeEmission")
    li.new(sky.outputs[0], emi.inputs["Color"])
    emi.inputs["Strength"].default_value = CIELO_FUERZA * BRUMA_TONO
    # fac = 1 - exp(-d * densidad / D)
    m1 = nd.new("ShaderNodeMath"); m1.operation = "MULTIPLY"; m1.inputs[1].default_value = -1.0 / NIEBLA_D
    li.new(cam.outputs["View Distance"], m1.inputs[0])
    m2 = nd.new("ShaderNodeMath"); m2.operation = "MULTIPLY"
    li.new(m1.outputs[0], m2.inputs[0]); li.new(gi.outputs["Densidad"], m2.inputs[1])
    m3 = nd.new("ShaderNodeMath"); m3.operation = "EXPONENT"; li.new(m2.outputs[0], m3.inputs[0])
    m4 = nd.new("ShaderNodeMath"); m4.operation = "SUBTRACT"; m4.inputs[0].default_value = 1.0
    li.new(m3.outputs[0], m4.inputs[1])
    mx = nd.new("ShaderNodeMixShader")
    li.new(m4.outputs[0], mx.inputs[0])
    li.new(gi.outputs[0], mx.inputs[1])
    li.new(emi.outputs[0], mx.inputs[2])
    li.new(mx.outputs[0], go.inputs[0])
    return g


def bruma(mat, densidad=1.0):
    """Inserta la bruma entre el shader de superficie y la salida del material."""
    t = mat.node_tree
    out = next(n for n in t.nodes if n.type == "OUTPUT_MATERIAL")
    lk = out.inputs["Surface"].links[0]
    src = lk.from_socket
    t.links.remove(lk)
    gn = t.nodes.new("ShaderNodeGroup")
    gn.node_tree = grupo_cielo()
    gn.inputs["Densidad"].default_value = densidad
    t.links.new(src, gn.inputs[0])
    t.links.new(gn.outputs[0], out.inputs["Surface"])


CIELO_FUERZA = 0.22
BRUMA_TONO = 0.85
CIELO_AIRE = 1.0
CIELO_AEROSOL = 1.2


def configurar_cielo(sky):
    enum(sky, "sky_type", "MULTIPLE_SCATTERING", "SINGLE_SCATTERING", "NISHITA")
    for k, v in (("sun_disc", False), ("sun_elevation", SOL_ELEV), ("sun_rotation", ROT_CIELO()),
                 ("altitude", 30.0), ("air_density", CIELO_AIRE), ("aerosol_density", CIELO_AEROSOL), ("ozone_density", 1.0)):
        try:
            setattr(sky, k, v)
        except (AttributeError, TypeError):
            pass


def ROT_CIELO():
    # el sol del cielo en la dirección de sol_dir(): sun_rotation se mide desde +Y hacia +X, como SOL_AZ (comprobado con --cielo)
    return CIELO_OFFSET + SOL_AZ


CIELO_OFFSET = 0.0


def materiales():
    M = {}

    # acero inoxidable cepillado (los carros): cepillado a lo largo (u = y), ondulación de chapa, mugre abajo
    m, n, b = nuevo_mat("acero_inox")
    co = n.coords("Object")
    tan = n.add("ShaderNodeTangent", direction_type="UV_MAP")
    try:
        tan.uv_map = "UVMap"
    except Exception:
        pass
    conectar(n, tan.outputs[0], b, "Tangent")
    rayas = n.ruido(1.0, n.escalar(co, (90.0, 0.6, 90.0)), det=6, rough=0.6)
    onda = n.ruido(0.9, co, det=2, rough=0.5)
    z = n.sep(co)[2]
    sucio = n.rampa(z, 1.15, 2.0, 1.0, 0.0)
    manchas = n.ruido(3.5, co, det=5, rough=0.65)
    sucio = n.math("MULTIPLY", sucio, n.rampa(manchas, 0.3, 0.65, 0.6, 1.0))
    # chorreones verticales (bajo las ventanas y desde el techo), más fuertes abajo
    chorro = n.ruido(1.0, n.escalar(co, (2.0, 26.0, 0.7)), det=5, rough=0.6)
    chorro = n.math("MULTIPLY", n.rampa(chorro, 0.56, 0.7), n.rampa(z, 1.0, 3.4, 0.75, 0.25))
    # zonas apagadas entre brillos (parches grandes)
    apagado = n.rampa(n.ruido(0.35, co, det=3), 0.35, 0.65)
    base = n.mix(n.rampa(rayas, 0.3, 0.7), (0.62, 0.61, 0.585, 1), (0.76, 0.745, 0.72, 1))
    base = n.mix(n.math("MULTIPLY", apagado, 0.5), base, (0.46, 0.44, 0.41, 1))
    base = n.mix(n.math("MULTIPLY", chorro, 0.55), base, (0.28, 0.25, 0.21, 1))
    base = n.mix(sucio, base, (0.16, 0.135, 0.11, 1))
    conectar(n, base, b, "Base Color")
    P(b, metal=1.0, aniso=0.45, aniso_rot=0.0)
    rough = n.rampa(rayas, 0.25, 0.75, 0.11, 0.21)
    rough = n.math("ADD", rough, n.math("MULTIPLY", apagado, 0.12))
    rough = n.math("ADD", rough, n.math("MULTIPLY", chorro, 0.18))
    rough = n.math("ADD", rough, n.math("MULTIPLY", sucio, 0.4))
    conectar(n, rough, b, "Roughness")
    alt = n.math("ADD", n.math("MULTIPLY", onda, 1.0), n.math("MULTIPLY", rayas, 0.06))
    conectar(n, n.bump(alt, 0.05, 0.004), b, "Normal")
    M["acero"] = m

    # acero liso (puertas, bordes): el mismo, algo más brillante
    m2 = m.copy(); m2.name = "acero_puerta"; M["acero_puerta"] = m2

    # frente negro (fibra de vidrio pintada con laca)
    m, n, b = nuevo_mat("frente_negro")
    co = n.coords("Object")
    sucio = n.ruido(4.0, co, det=5)
    zf = n.sep(co)[2]
    polvo = n.math("MULTIPLY", n.rampa(zf, 0.9, 1.9, 1.0, 0.0), n.rampa(n.ruido(6.0, co, det=6), 0.3, 0.6, 0.5, 1.0))
    chorro = n.rampa(n.ruido(1.0, n.escalar(co, (24.0, 2.0, 0.8)), det=5), 0.55, 0.68)
    c = n.mix(n.rampa(sucio, 0.45, 0.7), (0.014, 0.013, 0.013, 1), (0.035, 0.03, 0.025, 1))
    c = n.mix(n.math("MULTIPLY", chorro, 0.6), c, (0.06, 0.05, 0.04, 1))
    c = n.mix(polvo, c, (0.11, 0.085, 0.06, 1))
    conectar(n, c, b, "Base Color")
    conectar(n, n.math("ADD", n.rampa(sucio, 0.4, 0.7, 0.22, 0.45), n.math("MULTIPLY", polvo, 0.4)), b, "Roughness")
    P(b, coat=0.5, coat_rough=0.12)
    M["negro"] = m

    m, n, b = nuevo_mat("caucho")
    P(b, color=(0.012, 0.012, 0.012), rough=0.62)
    M["caucho"] = m

    m, n, b = nuevo_mat("vidrio_tren")
    P(b, color=(0.55, 0.6, 0.58), trans=1.0, rough=0.02, ior=1.52)
    M["vidrio"] = m

    m, n, b = nuevo_mat("interior")
    P(b, color=(0.55, 0.53, 0.48), rough=0.45)
    M["interior"] = m

    m, n, b = nuevo_mat("piso_tren")
    P(b, color=(0.08, 0.075, 0.07), rough=0.7)
    M["piso"] = m

    m, n, b = nuevo_mat("asientos")
    P(b, color=(0.10, 0.13, 0.17), rough=0.32)
    M["asientos"] = m

    m, n, b = nuevo_mat("luz_techo")
    P(b, color=(1, 1, 1), emi=(1.0, 0.9, 0.76), emi_f=7.0)
    M["luz_techo"] = m

    m, n, b = nuevo_mat("faro")
    P(b, color=(1, 1, 1), emi=(1.0, 0.93, 0.82), emi_f=60.0, rough=0.1)
    M["faro"] = m

    m, n, b = nuevo_mat("marcador_ambar")
    P(b, color=(1, 0.6, 0.2), emi=(1.0, 0.42, 0.05), emi_f=25.0)
    M["ambar"] = m

    m, n, b = nuevo_mat("piloto_rojo")
    P(b, color=(0.25, 0.01, 0.01), rough=0.15, coat=1.0)
    M["rojo"] = m

    m, n, b = nuevo_mat("cromo")
    P(b, color=(0.8, 0.8, 0.8), metal=1.0, rough=0.12)
    M["cromo"] = m

    # bajos del carro: gris oscuro con polvo de freno (óxido)
    m, n, b = nuevo_mat("bajos")
    co = n.coords("Object")
    r = n.ruido(2.5, co, det=6)
    conectar(n, n.mix(n.rampa(r, 0.35, 0.7), (0.03, 0.026, 0.022, 1), (0.1, 0.06, 0.035, 1)), b, "Base Color")
    P(b, rough=0.82, metal=0.2)
    M["bajos"] = m

    # rueda / riel: cara de rodadura pulida, el resto oxidado
    m, n, b = nuevo_mat("riel")
    geo = n.add("ShaderNodeNewGeometry")
    nz = n.sep(geo.outputs["Normal"])[2]
    pz = n.sep(geo.outputs["Position"])[2]
    pulido = n.math("MULTIPLY", n.rampa(nz, 0.85, 0.95), n.rampa(pz, -0.02, -0.002))
    co = n.coords("Object")
    ox = n.ruido(6.0, co, det=6)
    oxido = n.mix(n.rampa(ox, 0.35, 0.7), (0.07, 0.03, 0.015, 1), (0.12, 0.05, 0.022, 1))
    conectar(n, n.mix(pulido, oxido, (0.62, 0.6, 0.58, 1)), b, "Base Color")
    conectar(n, n.mix(pulido, 0.35, 1.0, tipo="FLOAT"), b, "Metallic")
    conectar(n, n.mix(pulido, 0.8, 0.22, tipo="FLOAT"), b, "Roughness")
    bruma(m)
    M["riel"] = m

    # durmientes de madera (creosota, gastados)
    m, n, b = nuevo_mat("durmiente")
    co = n.coords("Object")
    veta = n.add("ShaderNodeTexWave", wave_type="BANDS")
    veta.inputs["Scale"].default_value = 3.0
    veta.inputs["Distortion"].default_value = 6.0
    veta.inputs["Detail"].default_value = 4.0
    n.link(n.escalar(co, (0.4, 6.0, 6.0)), veta.inputs["Vector"])
    var = n.ruido(0.6, co, det=2)
    col = n.mix(n.rampa(veta.outputs[1], 0.2, 0.8), (0.045, 0.034, 0.026, 1), (0.085, 0.066, 0.05, 1))
    col = n.mix(n.rampa(var, 0.35, 0.65), col, (0.11, 0.1, 0.09, 1), modo="MIX")
    conectar(n, col, b, "Base Color")
    P(b, rough=0.88)
    conectar(n, n.bump(veta.outputs[1], 0.25, 0.003), b, "Normal")
    bruma(m)
    M["durmiente"] = m

    m, n, b = nuevo_mat("tabla_tercer_riel")
    co = n.coords("Object")
    v = n.ruido(3.0, n.escalar(co, (4.0, 0.3, 4.0)), det=5)
    conectar(n, n.mix(n.rampa(v, 0.3, 0.7), (0.09, 0.08, 0.07, 1), (0.16, 0.14, 0.11, 1)), b, "Base Color")
    P(b, rough=0.9)
    bruma(m)
    M["tabla"] = m

    # estructura de acero del elevado: pintura verde oscura gastada con chorreones de óxido
    m, n, b = nuevo_mat("acero_estructura")
    co = n.coords("Object")
    chorreo = n.ruido(2.0, n.escalar(co, (3.0, 3.0, 0.25)), det=6)
    r = n.ruido(5.0, co, det=6)
    c = n.mix(n.rampa(chorreo, 0.5, 0.75), (0.028, 0.036, 0.032, 1), (0.08, 0.038, 0.02, 1))
    conectar(n, c, b, "Base Color")
    conectar(n, n.rampa(r, 0.3, 0.7, 0.45, 0.8), b, "Roughness")
    bruma(m)
    M["estructura"] = m

    # baranda naranja (pintura de seguridad gastada)
    m, n, b = nuevo_mat("baranda_naranja")
    co = n.coords("Object")
    r = n.ruido(8.0, co, det=6)
    c = n.mix(n.rampa(r, 0.55, 0.72), lin("#c4521f"), (0.06, 0.03, 0.02, 1))
    conectar(n, c, b, "Base Color")
    P(b, rough=0.5)
    bruma(m)
    M["naranja"] = m

    # concreto del andén: losas con juntas (1,5 m a lo largo, 1,2 m a lo ancho), manchas, chicles, más sucio al borde
    m, n, b = nuevo_mat("concreto")
    co = n.coords("Object")
    sx = n.sep(co)
    fy = n.math("FRACT", n.math("DIVIDE", sx[1], 1.5))
    fx = n.math("FRACT", n.math("DIVIDE", n.math("SUBTRACT", sx[0], ANDEN_X0 + 0.6), 1.22))
    junta = n.math("MAXIMUM", n.rampa(fy, 0.0, 0.005, 1.0, 0.0), n.rampa(fy, 0.995, 1.0, 0.0, 1.0))
    junta = n.math("MAXIMUM", junta, n.math("MAXIMUM", n.rampa(fx, 0.0, 0.004, 1.0, 0.0), n.rampa(fx, 0.996, 1.0, 0.0, 1.0)))
    man = n.ruido(0.9, co, det=7, rough=0.62)
    man2 = n.ruido(7.0, co, det=4)
    gr = n.ruido(60.0, co, det=2)
    vor = n.add("ShaderNodeTexVoronoi")
    vor.inputs["Scale"].default_value = 9.0
    n.link(co, vor.inputs["Vector"])
    chicle = n.rampa(vor.outputs["Distance"], 0.0, 0.05, 1.0, 0.0)
    chicle = n.math("MULTIPLY", chicle, n.rampa(n.ruido(3.0, co, det=1), 0.55, 0.6))
    borde = n.rampa(sx[0], ANDEN_X0 + 0.6, ANDEN_X0 + 1.6, 1.0, 0.0)
    c = n.mix(n.rampa(man, 0.3, 0.72), (0.23, 0.215, 0.2, 1), (0.13, 0.122, 0.112, 1))
    c = n.mix(n.rampa(man2, 0.45, 0.7, 0.0, 0.3), c, (0.32, 0.3, 0.27, 1))
    c = n.mix(n.math("MULTIPLY", borde, 0.45), c, (0.06, 0.055, 0.05, 1))
    c = n.mix(n.math("MULTIPLY", junta, 0.85), c, (0.04, 0.038, 0.035, 1))
    c = n.mix(chicle, c, (0.05, 0.05, 0.05, 1))
    conectar(n, c, b, "Base Color")
    conectar(n, n.rampa(gr, 0.3, 0.7, 0.62, 0.86), b, "Roughness")
    conectar(n, n.bump(n.math("SUBTRACT", gr, junta), 0.18, 0.002), b, "Normal")
    bruma(m)
    M["concreto"] = m

    m, n, b = nuevo_mat("banca_naranja")
    co = n.coords("Object")
    r = n.ruido(9.0, co, det=6)
    conectar(n, n.mix(n.rampa(r, 0.55, 0.75), lin("#c25a1e"), lin("#8a3c14")), b, "Base Color")
    P(b, rough=0.38, coat=0.4)
    bruma(m)
    M["banca"] = m

    # franja amarilla táctil (domos truncados cada 6 cm)
    m, n, b = nuevo_mat("franja_amarilla")
    co = n.coords("Object")
    sx = n.sep(co)
    fx = n.math("SUBTRACT", n.math("FRACT", n.math("DIVIDE", sx[0], 0.06)), 0.5)
    fy = n.math("SUBTRACT", n.math("FRACT", n.math("DIVIDE", sx[1], 0.06)), 0.5)
    d = n.math("SQRT", n.math("ADD", n.math("MULTIPLY", fx, fx), n.math("MULTIPLY", fy, fy)))
    domo = n.rampa(d, 0.22, 0.32, 1.0, 0.0)
    man = n.ruido(2.0, co, det=6)
    c = n.mix(n.rampa(man, 0.4, 0.75), lin("#d9a91a"), (0.25, 0.18, 0.06, 1))
    conectar(n, c, b, "Base Color")
    P(b, rough=0.55)
    conectar(n, n.bump(domo, 0.6, 0.004), b, "Normal")
    bruma(m)
    M["amarillo"] = m

    m, n, b = nuevo_mat("goma_borde")
    P(b, color=(0.02, 0.02, 0.02), rough=0.7)
    bruma(m)
    M["goma"] = m

    # rejilla de la pasarela
    m, n, b = nuevo_mat("rejilla")
    P(b, color=(0.05, 0.05, 0.05), metal=0.6, rough=0.6)
    bruma(m)
    M["rejilla"] = m

    # baranda del andén (verde oscuro)
    m, n, b = nuevo_mat("baranda_verde")
    co = n.coords("Object")
    r = n.ruido(6.0, co, det=6)
    conectar(n, n.mix(n.rampa(r, 0.55, 0.75), lin("#24392f"), (0.06, 0.035, 0.02, 1)), b, "Base Color")
    P(b, rough=0.45)
    bruma(m)
    M["baranda_verde"] = m

    m, n, b = nuevo_mat("asfalto")
    co = n.coords("Object")
    r = n.ruido(0.3, co, det=5)
    conectar(n, n.mix(n.rampa(r, 0.3, 0.7), (0.035, 0.034, 0.033, 1), (0.06, 0.058, 0.055, 1)), b, "Base Color")
    P(b, rough=0.85)
    bruma(m)
    M["asfalto"] = m

    # fachadas: ladrillo / piedra con rejilla de ventanas (algunas encendidas), vidrio de torre
    for clave, cols, piso, vano, vidrio_f in (
            ("ladrillo", ((0.13, 0.055, 0.035), (0.19, 0.095, 0.06), (0.16, 0.12, 0.09)), 3.3, 2.0, 0.0),
            ("piedra", ((0.3, 0.25, 0.19), (0.25, 0.22, 0.19), (0.34, 0.28, 0.21)), 3.6, 2.0, 0.0),
            ("torre", ((0.06, 0.07, 0.08), (0.09, 0.085, 0.08), (0.05, 0.06, 0.065)), 4.0, 1.6, 1.0)):
        m, n, b = nuevo_mat("fachada_" + clave)
        co = n.coords("Object")
        info = n.add("ShaderNodeObjectInfo")
        rnd = info.outputs["Random"]
        sx = n.sep(co)
        h = n.math("ADD", sx[0], sx[1])
        vano_e = n.math("ADD", n.math("MULTIPLY", rnd, vano * 0.45), vano * 0.8)
        piso_e = n.math("ADD", n.math("MULTIPLY", rnd, piso * 0.2), piso * 0.92)
        fu = n.math("FRACT", n.math("DIVIDE", h, vano_e))
        fz = n.math("FRACT", n.math("DIVIDE", sx[2], piso_e))
        if vidrio_f:
            ven = n.math("MULTIPLY", n.rampa(fu, 0.04, 0.06), n.rampa(fz, 0.12, 0.14))
        else:
            ven = n.math("MULTIPLY", n.math("MULTIPLY", n.rampa(fu, 0.3, 0.32), n.rampa(fu, 0.68, 0.7, 1.0, 0.0)),
                         n.math("MULTIPLY", n.rampa(fz, 0.32, 0.34), n.rampa(fz, 0.76, 0.78, 1.0, 0.0)))
        # celda de cada ventana -> encendida o no
        celda = n.add("ShaderNodeCombineXYZ")
        n.link(n.math("FLOOR", n.math("DIVIDE", h, vano_e)), celda.inputs[0])
        n.link(n.math("FLOOR", n.math("DIVIDE", sx[2], piso_e)), celda.inputs[1])
        n.link(rnd, celda.inputs[2])
        wn = n.add("ShaderNodeTexWhiteNoise", noise_dimensions="3D")
        n.link(celda.outputs[0], wn.inputs["Vector"])
        enc = n.rampa(wn.outputs["Value"], 0.965, 0.967)
        c1 = n.mix(n.rampa(rnd, 0.0, 0.5), cols[0], cols[1])
        c1 = n.mix(n.rampa(rnd, 0.5, 1.0), c1, cols[2])
        if not vidrio_f:   # algunos pintados (crema gastado)
            c1 = n.mix(n.rampa(n.math("FRACT", n.math("MULTIPLY", rnd, 7.0)), 0.86, 0.88), c1, (0.42, 0.36, 0.28, 1))
        var = n.ruido(0.15, co, det=4)
        c1 = n.mix(n.rampa(var, 0.3, 0.7, 0.0, 0.35), c1, (0.03, 0.03, 0.03, 1), modo="MULTIPLY")
        vid = (0.015, 0.016, 0.018, 1) if not vidrio_f else (0.03, 0.035, 0.04, 1)
        conectar(n, n.mix(ven, c1, vid), b, "Base Color")
        conectar(n, n.mix(ven, 0.85, 0.08, tipo="FLOAT"), b, "Roughness")
        conectar(n, n.mix(ven, 0.0, 0.6 if vidrio_f else 0.0, tipo="FLOAT"), b, "Metallic")
        P(b, emi=(1.0, 0.72, 0.42))
        conectar(n, n.math("MULTIPLY", n.math("MULTIPLY", ven, enc), 1.2), b, "Emission Strength")
        bruma(m)
        M[clave] = m

    m, n, b = nuevo_mat("tanque_agua")
    co = n.coords("Object")
    v = n.ruido(2.0, n.escalar(co, (6.0, 6.0, 0.4)), det=5)
    conectar(n, n.mix(n.rampa(v, 0.3, 0.7), (0.07, 0.05, 0.035, 1), (0.13, 0.1, 0.07, 1)), b, "Base Color")
    P(b, rough=0.85)
    bruma(m)
    M["tanque"] = m

    m, n, b = nuevo_mat("techo")
    P(b, color=(0.06, 0.055, 0.05), rough=0.9)
    bruma(m)
    M["techo"] = m

    m, n, b = nuevo_mat("negro_mate")
    P(b, color=(0.015, 0.015, 0.015), rough=0.55)
    bruma(m)
    M["negro_mate"] = m
    m, n, b = nuevo_mat("luz_verde")
    P(b, color=(0.1, 1, 0.5), emi=(0.15, 1.0, 0.45), emi_f=18.0)
    M["luz_verde"] = m
    # fachadas cercanas de la avenida: aparejo de ladrillo con mortero, hollín y chorreones; marcos y piedra aparte.
    # Bruma 5 veces más densa: se quedan atrás, en la luz del atardecer.
    m, n, b = nuevo_mat("ladrillo_av")
    co = n.coords("Object")
    sx = n.sep(co)
    uz = n.add("ShaderNodeCombineXYZ")
    n.link(n.math("ADD", sx[0], sx[1]), uz.inputs[0])
    n.link(sx[2], uz.inputs[1])
    info = n.add("ShaderNodeObjectInfo")
    rnd = info.outputs["Random"]
    lad = n.add("ShaderNodeTexBrick")
    lad.inputs["Scale"].default_value = 1.0
    lad.inputs["Mortar Size"].default_value = 0.012
    lad.inputs["Brick Width"].default_value = 0.21
    lad.inputs["Row Height"].default_value = 0.075
    lad.offset = 0.5
    lad.squash = 1.0
    n.link(uz.outputs[0], lad.inputs["Vector"])
    c1 = n.mix(n.rampa(rnd, 0.0, 0.6), (0.15, 0.06, 0.038, 1), (0.21, 0.1, 0.06, 1))
    c1 = n.mix(n.rampa(rnd, 0.6, 1.0), c1, (0.17, 0.13, 0.1, 1))
    c2 = n.mix(0.5, c1, (0.09, 0.04, 0.025, 1))
    n.link(c1, lad.inputs["Color1"])
    n.link(c2, lad.inputs["Color2"])
    lad.inputs["Mortar"].default_value = (0.2, 0.18, 0.15, 1)
    col = lad.outputs["Color"]
    chorro = n.rampa(n.ruido(1.0, n.escalar(uz.outputs[0], (3.0, 0.25, 1.0)), det=5), 0.5, 0.72)
    hollin = n.rampa(n.ruido(0.25, co, det=4), 0.4, 0.7, 0.0, 0.6)
    col = n.mix(n.math("MULTIPLY", chorro, 0.6), col, (0.03, 0.025, 0.02, 1))
    col = n.mix(hollin, col, (0.05, 0.04, 0.035, 1))
    conectar(n, col, b, "Base Color")
    conectar(n, n.rampa(lad.outputs["Fac"], 0.0, 1.0, 0.82, 0.95), b, "Roughness")
    conectar(n, n.bump(n.math("SUBTRACT", 1.0, lad.outputs["Fac"]), 0.5, 0.006), b, "Normal")
    bruma(m, 5.0)
    M["ladrillo_av"] = m
    for clave, color, rough in (("piedra_marco", (0.3, 0.255, 0.2), 0.8), ("marco_ventana", (0.3, 0.29, 0.26), 0.55),
                                ("aire", (0.33, 0.31, 0.27), 0.45), ("vidrio_ventana", (0.008, 0.009, 0.01), 0.05)):
        m, n, b = nuevo_mat(clave)
        co = n.coords("Object")
        r = n.ruido(3.0, co, det=5)
        conectar(n, n.mix(n.rampa(r, 0.4, 0.75, 0.0, 0.5), color, (0.04, 0.035, 0.03, 1)), b, "Base Color")
        P(b, rough=rough)
        if clave == "vidrio_ventana":
            P(b, spec=0.8)
        bruma(m, 5.0)
        M[clave] = m
    m, n, b = nuevo_mat("ventana_luz")
    P(b, color=(0.02, 0.02, 0.02), rough=0.1, emi=(1.0, 0.72, 0.45), emi_f=1.6)
    bruma(m, 5.0)
    M["ventana_luz"] = m
    M["led"] = material_led()
    return M


# --- letrero LED ámbar "24 oz Express" (matriz de puntos 5x8) ------------------------------------------------------
GLIFOS = {
    "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####", "....."],
    "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#.", "....."],
    "o": [".....", ".....", ".###.", "#...#", "#...#", "#...#", ".###.", "....."],
    "z": [".....", ".....", "#####", "...#.", "..#..", ".#...", "#####", "....."],
    "E": ["#####", "#....", "#....", "####.", "#....", "#....", "#####", "....."],
    "x": [".....", ".....", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "....."],
    "p": [".....", ".....", "####.", "#...#", "#...#", "####.", "#....", "#...."],
    "r": [".....", ".....", "#.##.", "##..#", "#....", "#....", "#....", "....."],
    "e": [".....", ".....", ".###.", "#...#", "#####", "#....", ".###.", "....."],
    "s": [".....", ".....", ".####", "#....", ".###.", "....#", "####.", "....."],
}
LED_TEXTO = "24 oz Express"
LED_PAD = 2


def matriz_led():
    cols = []
    for i, ch in enumerate(LED_TEXTO):
        if ch == " ":
            cols += [[0] * 8] * 2
            continue
        g = GLIFOS[ch]
        for cx in range(5):
            cols.append([1 if g[r][cx] == "#" else 0 for r in range(8)])
        cols.append([0] * 8)
    cols = cols[:-1]
    w = len(cols) + 2 * LED_PAD
    h = 8 + 2
    return cols, w, h


def material_led():
    cols, w, h = matriz_led()
    img = bpy.data.images.new("led_24oz", w, h, alpha=False)
    px = [0.0] * (w * h * 4)
    for x, col in enumerate(cols):
        for r in range(8):
            if col[r]:
                yy = h - 2 - r  # fila 0 de la imagen = abajo
                k = (yy * w + x + LED_PAD) * 4
                px[k:k + 4] = [1.0, 1.0, 1.0, 1.0]
    for i in range(3, len(px), 4):
        px[i] = 1.0
    img.pixels = px
    img.pack()
    m, n, b = nuevo_mat("led")
    uv = n.add("ShaderNodeTexCoord").outputs["UV"]
    tex = n.add("ShaderNodeTexImage", interpolation="Closest")
    tex.image = img
    n.link(uv, tex.inputs["Vector"])
    # punto redondo por celda
    cel = n.escalar(uv, (float(w), float(h), 1.0))
    s = n.sep(cel)
    fx = n.math("SUBTRACT", n.math("FRACT", s[0]), 0.5)
    fy = n.math("SUBTRACT", n.math("FRACT", s[1]), 0.5)
    d = n.math("SQRT", n.math("ADD", n.math("MULTIPLY", fx, fx), n.math("MULTIPLY", fy, fy)))
    punto = n.rampa(d, 0.3, 0.42, 1.0, 0.0)
    on = n.math("MULTIPLY", punto, n.sep(tex.outputs["Color"])[0] if False else tex.outputs["Color"])
    # apagados: puntos ámbar muy tenues
    fuerza = n.math("ADD", n.math("MULTIPLY", on, 14.0), n.math("MULTIPLY", punto, 0.04))
    P(b, color=(0.01, 0.008, 0.006), rough=0.25, emi=(1.0, 0.42, 0.04), coat=1.0, coat_rough=0.05)
    conectar(n, fuerza, b, "Emission Strength")
    return m


# --- la vía, la estructura, el andén -----------------------------------------------------------------------------
def perfil_riel():
    """Sección del riel (u = x, v = z), cara de rodadura en z = 0, en sentido antihorario."""
    der = [(0.075, -0.172), (0.075, -0.16), (0.02, -0.15), (0.009, -0.13), (0.012, -0.05), (0.036, -0.04),
           (0.036, -0.012), (0.03, -0.002)]
    izq = [(-u, v) for (u, v) in reversed(der)]
    return der + [(0.0, 0.0)] + izq


def riel(nombre, x, y0, y1, M, col):
    bm = bmesh.new()
    loop = perfil_riel()
    loop = [(u + x, v) for (u, v) in loop]
    prisma_bm(bm, loop, "XZ", y0, y1)
    return bm_a_objeto(nombre, bm, [M["riel"]], col)


def via(nombre, x, M, col, rnd, tercer_lado=-1):
    # durmientes cada 0,6 m (cada uno algo distinto)
    lista = []
    y = -30.0
    while y < Y_FIN:
        lista.append((x + rnd.uniform(-0.03, 0.03), y, -0.172 - 0.075 + rnd.uniform(-0.006, 0.006),
                      2.55 + rnd.uniform(-0.04, 0.04), 0.2 + rnd.uniform(-0.015, 0.015), 0.15))
        y += 0.6 + rnd.uniform(-0.03, 0.03)
    cajas(nombre + "_durmientes", lista, M["durmiente"], col)
    riel(nombre + "_riel_i", x - MEDIA_TROCHA, -30, Y_FIN, M, col)
    riel(nombre + "_riel_d", x + MEDIA_TROCHA, -30, Y_FIN, M, col)
    # placas de asiento bajo los rieles
    placas = []
    y = -30.0
    while y < Y_FIN:
        for s in (-1, 1):
            placas.append((x + s * MEDIA_TROCHA, y, -0.177, 0.34, 0.18, 0.012))
        y += 0.6
    cajas(nombre + "_placas", placas[:6000], M["estructura"], col)
    # tercer riel con su tabla de protección, sobre ménsulas cada 3 m
    xt = x + tercer_lado * (MEDIA_TROCHA + 0.75)
    riel(nombre + "_tercer", xt, -30, Y_FIN, M, col).location.z = 0.05
    cajas(nombre + "_tabla", [(xt, (Y_FIN - 30) / 2, 0.16, 0.32, Y_FIN + 30, 0.035)], M["tabla"], col)
    mens = []
    y = -28.0
    while y < Y_FIN:
        mens.append((xt, y, 0.06, 0.08, 0.06, 0.22))
        mens.append((xt, y, 0.155, 0.36, 0.06, 0.03))
        y += 3.0
    cajas(nombre + "_mensulas", mens, M["estructura"], col)


def senales(M, col):
    """Semáforos de vía entre las dos vías: poste negro, cabeza con dos focos (verde encendido abajo)."""
    bm, ver = bmesh.new(), bmesh.new()
    for ys in (60.0, 210.0, 420.0):
        xs = (VIA_A + VIA_B) / 2 + 0.25
        cilindro_bm(bm, (xs, ys, -0.2), 0.06, 3.4, "Z", 12)
        caja_bm(bm, xs, ys, 3.0, 0.34, 0.26, 0.8)
        caja_bm(bm, xs, ys - 0.15, 3.25, 0.3, 0.12, 0.04)
        cilindro_bm(ver, (xs, ys - 0.135, 2.8), 0.075, 0.01, "Y", 16)
    bm_a_objeto("senales", bm, [M["negro_mate"]], col)
    bm_a_objeto("senales_luz", ver, [M["luz_verde"]], col)


def estructura(M, col):
    vigas = []
    largo = Y_FIN + 40
    cy = (Y_FIN - 40) / 2
    for xv in (VIA_A, VIA_B):
        for s in (-1, 1):
            vigas.append((xv + s * 0.75, cy, -0.32 - 0.5, 0.3, largo, 1.0))     # alma (aprox.)
            vigas.append((xv + s * 0.75, cy, -0.335, 0.42, largo, 0.03))        # ala superior
    # vigas de borde (fachada del elevado)
    vigas.append((-7.4, cy, -0.9, 0.25, largo, 1.3))
    vigas.append((ANDEN_X1 + 0.2, cy, -0.4, 0.25, largo, 1.2))
    cajas("vigas", vigas, M["estructura"], col)
    trav = []
    y = -30.0
    while y < 900:
        trav.append(((-7.4 + ANDEN_X1) / 2, y, -1.45, ANDEN_X1 + 7.4, 0.35, 0.5))
        y += 5.0
    cajas("travesanos", trav, M["estructura"], col)
    colum = []
    y = -25.0
    while y < 900:
        for xc in (-7.4, ANDEN_X1 + 0.2):
            colum.append((xc, y, (CALLE_Z - 1.4) / 2, 0.55, 0.55, -CALLE_Z - 1.4 + 0.2 + 0.0))
        y += 15.0
    cajas("columnas", colum, M["estructura"], col)
    # pasarela con baranda naranja al borde izquierdo
    cajas("pasarela", [(-6.6, cy, -0.12, 1.1, largo, 0.04)], M["rejilla"], col)
    post, barras = [], []
    y = -28.0
    while y < 700:
        post.append((-7.2, y, 0.38, 0.06, 0.06, 1.0))
        y += 1.8
    for zb in (0.86, 0.45):
        barras.append((-7.2, (700 - 28) / 2, zb, 0.055, 700 + 28, 0.055))
    bm = bmesh.new()
    for (cx, cy_, cz, dx, dy, dz) in post:
        cilindro_bm(bm, (cx, cy_, cz - dz / 2), 0.03, dz, "Z", 10)
    for (cx, cy_, cz, dx, dy, dz) in barras:
        cilindro_bm(bm, (cx, cy_ - dy / 2, cz), 0.028, dy, "Y", 10)
    bm_a_objeto("baranda_naranja", bm, [M["naranja"]], col, suave=True)


def anden(M, col, rnd):
    y0, y1 = -20.0, 170.0
    cy, ly = (y0 + y1) / 2, y1 - y0
    cajas("anden_losa", [((ANDEN_X0 + 0.6 + ANDEN_X1) / 2, cy, ANDEN_Z - 0.12, ANDEN_X1 - ANDEN_X0 - 0.6, ly, 0.24)],
          M["concreto"], col)
    cajas("anden_franja", [(ANDEN_X0 + 0.3, cy, ANDEN_Z - 0.115, 0.6, ly, 0.24)], M["amarillo"], col)
    # el canto del andén hacia la vía (concreto) y la tabla de goma
    cajas("anden_canto", [(ANDEN_X0 + 0.15, cy, ANDEN_Z - 0.62, 0.3, ly, 0.76)], M["concreto"], col)
    cajas("anden_goma", [(ANDEN_X0 - 0.02, cy, ANDEN_Z - 0.32, 0.04, ly, 0.2)], M["goma"], col)
    # baranda del fondo del andén (verde) y faroles
    bm = bmesh.new()
    y = y0
    while y < y1:
        cilindro_bm(bm, (ANDEN_X1 - 0.1, y, ANDEN_Z), 0.04, 1.15, "Z", 10)
        y += 2.4
    for zb in (1.12, 0.62, 0.15):
        cilindro_bm(bm, (ANDEN_X1 - 0.1, y0, ANDEN_Z + zb), 0.03, ly, "Y", 10)
    bm_a_objeto("anden_baranda", bm, [M["baranda_verde"]], col, suave=True)
    # bancas de madera pintada (naranja) sobre patas negras
    bm = bmesh.new()
    pat = bmesh.new()
    for yb in (8.0, 31.0, 58.0, 92.0):
        xb = ANDEN_X1 - 1.25
        for k in range(4):   # tablas del asiento
            caja_bm(bm, xb - 0.2 + k * 0.11, yb, ANDEN_Z + 0.45, 0.09, 2.6, 0.035)
        for k in range(3):   # respaldo
            caja_bm(bm, xb + 0.26, yb, ANDEN_Z + 0.6 + k * 0.12, 0.035, 2.6, 0.09)
        for yy in (-1.1, 0.0, 1.1):
            caja_bm(pat, xb, yb + yy, ANDEN_Z + 0.22, 0.5, 0.06, 0.44)
            caja_bm(pat, xb + 0.26, yb + yy, ANDEN_Z + 0.55, 0.04, 0.06, 0.5)
        bm_a_objeto(f"banca_{int(yb)}", bm, [M["banca"]], col)
        bm = bmesh.new()
    bm.free()
    bm_a_objeto("bancas_patas", pat, [M["baranda_verde"]], col)
    # faroles del andén
    bm = bmesh.new()
    y = 6.0
    while y < y1:
        cilindro_bm(bm, (ANDEN_X1 - 0.5, y, ANDEN_Z), 0.05, 3.4, "Z", 12)
        cilindro_bm(bm, (ANDEN_X1 - 1.4, y, ANDEN_Z + 3.4), 0.03, 0.9, "X", 8)
        y += 14.0
    bm_a_objeto("anden_faroles", bm, [M["baranda_verde"]], col, suave=True)


# --- la ciudad -------------------------------------------------------------------------------------------------
def edificio(nombre, x, y, w, d, h, mat, col, z0=CALLE_Z, cornisa=True, M=None):
    lista = [(x, y, z0 + h / 2, w, d, h)]
    if cornisa:
        lista.append((x, y, z0 + h - 0.3, w + 0.5, d + 0.5, 0.6))
    return cajas(nombre, lista, mat, col)


def tanque(bm, x, y, z, r=2.2, h=3.6):
    for sx in (-1, 1):
        for sy in (-1, 1):
            cilindro_bm(bm, (x + sx * r * 0.6, y + sy * r * 0.6, z), 0.12, 2.6, "Z", 6)
    cilindro_bm(bm, (x, y, z + 2.6), r, h, "Z", 20)
    cilindro_bm(bm, (x, y, z + 2.6 + h), r * 1.05, 1.4, "Z", 20, r2=0.15)


def caja_eje(bm, normal_x, cu, cn, cz, du, dn, dz):
    """Caja en el plano de una fachada: u a lo largo de la fachada, n hacia afuera (normal en X o en Y)."""
    if normal_x:
        caja_bm(bm, cn, cu, cz, dn, du, dz)
    else:
        caja_bm(bm, cu, cn, cz, du, dn, dz)


def fachada(B, rnd, normal_x, signo, plano, u0, u1, h, z0=CALLE_Z):
    """Ventanas con marco, dintel y alféizar (con relieve: el vidrio queda 14 cm adentro de los marcos), aires
    acondicionados, cornisa escalonada con dentículos e imposta. plano = coordenada de la fachada; signo = hacia afuera."""
    W = u1 - u0
    def en(cn):
        return plano + signo * cn
    # imposta sobre el primer piso y cornisa escalonada
    caja_eje(B["piedra_marco"], normal_x, (u0 + u1) / 2, en(0.06), z0 + 3.75, W + 0.1, 0.12, 0.3)
    for (dz0, dz1, sal) in ((1.45, 1.05, 0.14), (1.05, 0.7, 0.32), (0.7, 0.35, 0.55)):
        caja_eje(B["piedra_marco"], normal_x, (u0 + u1) / 2, en(sal / 2), z0 + h - (dz0 + dz1) / 2, W + sal * 2, sal, dz0 - dz1)
    k = u0 + 0.2
    while k < u1 - 0.2:
        caja_eje(B["piedra_marco"], normal_x, k, en(0.2), z0 + h - 1.12, 0.12, 0.4, 0.14)
        k += 0.38
    nb = max(1, int((W - 1.4) / 2.5))
    paso = (W - 1.4) / nb
    piso = 3.2
    z = z0 + 4.0 + 1.0
    while z < z0 + h - 2.0:
        for i in range(nb):
            u = u0 + 0.7 + paso * (i + 0.5)
            luz = rnd.random() < 0.05
            caja_eje(B["ventana_luz" if luz else "vidrio_ventana"], normal_x, u, en(0.005), z, 1.0, 0.01, 1.55)
            for su in (-1, 1):   # jambas
                caja_eje(B["marco_ventana"], normal_x, u + su * 0.56, en(0.08), z, 0.12, 0.16, 1.7)
            caja_eje(B["marco_ventana"], normal_x, u, en(0.03), z + 0.02, 1.0, 0.05, 0.06)    # travesaño (guillotina)
            caja_eje(B["piedra_marco"], normal_x, u, en(0.1), z + 0.9, 1.42, 0.2, 0.22)       # dintel
            caja_eje(B["piedra_marco"], normal_x, u, en(0.09), z - 0.83, 1.32, 0.18, 0.09)    # alféizar
            if rnd.random() < 0.13:   # aire acondicionado en la mitad de abajo
                caja_eje(B["aire"], normal_x, u, en(0.25), z - 0.5, 0.62, 0.5, 0.4)
                caja_eje(B["negro_mate"], normal_x, u, en(0.505), z - 0.5, 0.5, 0.01, 0.28)
        z += piso


def escalera_incendio(bm, xf, lado, yc, h, piso=3.3):
    """Escalera de incendios en la fachada que mira a la vía: balcones por piso, barandas y tramos en diagonal."""
    z = CALLE_Z + piso * 1.2
    k = 0
    while z < CALLE_Z + h - 1.5:
        caja_bm(bm, xf + lado * 0.45, yc, z, 0.9, 3.4, 0.05)
        caja_bm(bm, xf + lado * 0.88, yc, z + 0.95, 0.04, 3.4, 0.04)
        for yy in (-1.68, 1.68):
            caja_bm(bm, xf + lado * 0.45, yc + yy, z + 0.5, 0.9, 0.03, 1.0)
        # tramo diagonal hacia el piso de abajo
        ya = yc + (0.9 if k % 2 else -0.9)
        v = [bm.verts.new((xf + lado * 0.3, ya - 0.7, z)), bm.verts.new((xf + lado * 0.3, ya + 0.7, z - piso)),
             bm.verts.new((xf + lado * 0.6, ya + 0.7, z - piso)), bm.verts.new((xf + lado * 0.6, ya - 0.7, z))]
        bm.faces.new(v)
        z += piso
        k += 1


def ciudad(M, col, rnd):
    tq = bmesh.new()
    esc = bmesh.new()
    FB = {k: bmesh.new() for k in ("piedra_marco", "marco_ventana", "aire", "vidrio_ventana", "ventana_luz", "negro_mate")}
    # avenida: edificios bajos de ladrillo a ambos lados del elevado
    for lado in (-1, 1):
        y = -40.0
        while y < 900:
            w = rnd.uniform(9, 22)
            d = rnd.uniform(14, 26)
            x = lado * (rnd.uniform(30, 42) + d / 2) if lado < 0 else (rnd.uniform(26, 36) + d / 2)
            h = rnd.uniform(7, 17) if y < 250 else rnd.uniform(10, 30)
            cerca = y < 450
            mat = M["ladrillo"] if rnd.random() < 0.75 else M["piedra"]
            if cerca and mat is M["ladrillo"]:
                mat = M["ladrillo_av"]
            edificio(f"av_{lado}_{int(y)}", x, y + w / 2, d, w, h, mat, col, cornisa=not cerca)
            if cerca:
                # la fachada que mira a la vía y la que mira a la cámara
                fachada(FB, rnd, True, -lado, x - lado * d / 2, y, y + w, h)
                fachada(FB, rnd, False, -1, y, x - d / 2, x + d / 2, h)
            # pretil en la azotea
            cajas(f"av_{lado}_{int(y)}_pretil", [(x - lado * d / 2 * 0.98, y + w / 2, CALLE_Z + h + 0.5, 0.25, w, 1.0)],
                  mat, col)
            if mat in (M["ladrillo"], M["ladrillo_av"]) and rnd.random() < 0.55 and h > 9:
                escalera_incendio(esc, x - lado * d / 2, -lado, y + w / 2 + rnd.uniform(-w / 5, w / 5), h)
            if rnd.random() < 0.35:
                tanque(tq, x + rnd.uniform(-d / 4, d / 4), y + w / 2 + rnd.uniform(-w / 4, w / 4), CALLE_Z + h)
            if rnd.random() < 0.4:
                cajas(f"av_{lado}_{int(y)}_casetas", [(x + rnd.uniform(-3, 3), y + w / 2, CALLE_Z + h + 1.3, 3.5, 3.0, 2.6)],
                      M["techo"], col)
            y += w + rnd.uniform(0.0, 1.5)
    # manzanas medias (más altas)
    for i in range(260):
        y = rnd.uniform(500, 1600)
        x = rnd.uniform(-900, 900)
        if abs(x) < 40 + y * 0.02:
            continue
        w, d = rnd.uniform(15, 40), rnd.uniform(15, 40)
        h = rnd.uniform(20, 70) if rnd.random() < 0.8 else rnd.uniform(70, 140)
        mat = rnd.choice((M["ladrillo"], M["piedra"], M["piedra"], M["torre"]))
        edificio(f"med_{i}", x, y, w, d, h, mat, col)
        if h < 50 and rnd.random() < 0.35:
            tanque(tq, x, y, CALLE_Z + h, 2.6, 4.2)
    # el skyline lejano (Midtown genérico)
    for i in range(170):
        y = rnd.uniform(1700, 3600)
        x = rnd.uniform(-1700, 1500)
        w, d = rnd.uniform(25, 55), rnd.uniform(25, 55)
        h = rnd.uniform(90, 260) if rnd.random() < 0.75 else rnd.uniform(260, 380)
        mat = rnd.choice((M["torre"], M["torre"], M["piedra"]))
        lista = [(x, y, CALLE_Z + h / 2, w, d, h)]
        if rnd.random() < 0.5:   # retranqueos
            h2 = h * rnd.uniform(0.15, 0.35)
            lista.append((x, y, CALLE_Z + h + h2 / 2, w * 0.7, d * 0.7, h2))
            if rnd.random() < 0.5:
                h3 = h * 0.12
                lista.append((x, y, CALLE_Z + h + h2 + h3 / 2, w * 0.45, d * 0.45, h3))
        if rnd.random() < 0.15:
            lista.append((x, y, CALLE_Z + h + 30, 1.5, 1.5, 60))
        elif rnd.random() < 0.3:   # cajas de máquinas / coronas
            lista.append((x, y, CALLE_Z + h + 4, w * 0.5, d * 0.35, 8))
        cajas(f"torre_{i}", lista, mat, col)
    # aguja tipo Empire State (genérica): base, retranqueos, torre, corona escalonada y mástil
    ex, ey = -265.0, 2300.0
    pisos = [(70, 50, 0, 25), (58, 42, 25, 90), (44, 34, 90, 260), (30, 26, 260, 300), (22, 20, 300, 318),
             (15, 15, 318, 330), (10, 10, 330, 338)]
    lista = [(ex, ey, CALLE_Z + (z0 + z1) / 2, w, d, z1 - z0) for (w, d, z0, z1) in pisos]
    cajas("aguja", lista, M["piedra"], col)
    bm = bmesh.new()
    cilindro_bm(bm, (ex, ey, CALLE_Z + 338), 3.5, 22, "Z", 16, r2=2.5)
    cilindro_bm(bm, (ex, ey, CALLE_Z + 360), 1.2, 62, "Z", 12, r2=0.25)
    bm_a_objeto("aguja_mastil", bm, [M["piedra"]], col)
    bm_a_objeto("tanques_agua", tq, [M["tanque"]], col)
    bm_a_objeto("escaleras_incendio", esc, [M["negro_mate"]], col, normales=False)
    for k, bm in FB.items():
        bm_a_objeto("fachadas_" + k, bm, [M[k]], col)
    # suelo de la calle
    cajas("calle", [(0, 2000, CALLE_Z - 0.5, 8000, 8000, 1.0)], M["asfalto"], col)


# --- el tren -----------------------------------------------------------------------------------------------------
def perfil_carro():
    der = [(0.0, 3.62), (0.45, 3.612), (0.8, 3.588), (1.0, 3.555), (1.12, 3.51), (1.2, 3.455), (1.26, 3.385),
           (1.3, 3.3), (1.328, 3.2), (1.342, 3.08), (1.345, 2.95), (1.345, 1.08), (1.34, 1.01), (1.32, 0.972),
           (1.285, 0.955)]
    izq = [(-x, z) for (x, z) in reversed(der[1:])]
    return der + [(0.0, 0.955)] + izq  # recorre: arriba-centro -> lado derecho -> abajo -> lado izquierdo


PUERTAS = (-5.85, -1.95, 1.95, 5.85)   # centros de las puertas (y local)
PUERTA_W, PUERTA_Z0, PUERTA_Z1 = 1.30, 1.13, 3.02
VENT_Z0, VENT_Z1 = 1.93, 2.86


def ventanas_laterales():
    """(yc, ancho) de las ventanas fijas de un costado."""
    v = []
    for yc in (0.0, 3.9, -3.9):
        v += [(yc - 0.54, 0.96), (yc + 0.54, 0.96)]
    v += [(7.05, 0.8), (-7.05, 0.8)]
    return v


def carro_malla(M):
    """La caja de un carro (local: centro en el origen, largo en y), con huecos de puertas y ventanas."""
    L = CARRO_L
    perfil = perfil_carro()
    n = len(perfil)
    vs, fs = [], []
    for y in (-L / 2, L / 2):
        for (x, z) in perfil:
            vs.append((x, y, z))
    for i in range(n):
        j = (i + 1) % n
        fs.append((i, j, n + j, n + i))
    me = malla("carro_caja", vs, fs, [M["acero"], M["interior"], M["interior"]],
               uv=lambda co: (co.y * 0.35, co.z * 0.35 + co.x * 0.1))
    tmp = coleccion("_tmp")
    o = objeto("carro_tmp", me, tmp)
    so = o.modifiers.new("grosor", "SOLIDIFY")
    so.thickness = 0.055
    so.offset = -1.0
    so.material_offset = 1
    so.material_offset_rim = 2
    so.use_even_offset = True
    # cortadores: puertas y ventanas en los dos costados
    bm = bmesh.new()
    for s in (-1, 1):
        x0, x1 = s * 1.2, s * 1.5
        for yc in PUERTAS:
            prisma_bm(bm, rrect(yc, (PUERTA_Z0 + PUERTA_Z1) / 2, PUERTA_W, PUERTA_Z1 - PUERTA_Z0, 0.06), "YZ",
                      min(x0, x1), max(x0, x1))
        for (yc, w) in ventanas_laterales():
            prisma_bm(bm, rrect(yc, (VENT_Z0 + VENT_Z1) / 2, w, VENT_Z1 - VENT_Z0, 0.09), "YZ", min(x0, x1),
                      max(x0, x1))
    corte = bm_a_objeto("carro_cortes", bm, [M["caucho"]], tmp)
    corte.hide_render = True
    bo = o.modifiers.new("huecos", "BOOLEAN")
    bo.operation = "DIFFERENCE"
    bo.object = corte
    enum(bo, "solver", "EXACT", "MANIFOLD", "FAST")
    try:
        bo.material_mode = "TRANSFER"
    except Exception:
        pass
    aplicar(o)
    me = o.data
    me.name = "carro_caja"
    for p in me.polygons:
        p.use_smooth = False
    bpy.data.objects.remove(o)
    bpy.data.objects.remove(corte)
    return me


def detalles_carro(M, delantero):
    """Piezas del carro (local) agrupadas por material: dict mat -> bmesh."""
    L = CARRO_L
    B = {k: bmesh.new() for k in ("acero_puerta", "vidrio", "caucho", "interior", "piso", "asientos", "luz_techo",
                                  "bajos", "riel", "cromo", "negro", "faro", "ambar", "rojo", "led", "acero")}

    def caja(clave, cx, cy, cz, dx, dy, dz):
        bm = B[clave]
        verts = []
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    verts.append(bm.verts.new((cx + sx * dx / 2, cy + sy * dy / 2, cz + sz * dz / 2)))
        for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
            bm.faces.new([verts[i] for i in f])

    xs = 1.345
    for s in (-1, 1):
        # hojas de puerta (rebajadas 3 cm) con su ventana, la goma del centro y la guía de abajo
        for yc in PUERTAS:
            for h in (-1, 1):
                hw = PUERTA_W / 2 - 0.01
                cyh = yc + h * hw / 2
                xh = s * (xs - 0.045)
                ext = rrect(cyh, (PUERTA_Z0 + PUERTA_Z1) / 2 + 0.005, hw, PUERTA_Z1 - PUERTA_Z0 - 0.02, 0.03)
                inn = rrect(cyh, 2.42, 0.4, 0.82, 0.05)
                anillo_bm(B["acero_puerta"], ext, inn, "YZ", xh - 0.012, xh + 0.012)
                anillo_bm(B["caucho"], rrect(cyh, 2.42, 0.44, 0.86, 0.06), inn, "YZ", xh - 0.016, xh + 0.016)
                prisma_bm(B["vidrio"], inn, "YZ", xh - 0.004, xh + 0.004)
            caja("caucho", s * (xs - 0.04), yc, (PUERTA_Z0 + PUERTA_Z1) / 2, 0.03, 0.035, PUERTA_Z1 - PUERTA_Z0 - 0.02)
            caja("caucho", s * (xs - 0.07), yc, (PUERTA_Z0 + PUERTA_Z1) / 2, 0.02, PUERTA_W, PUERTA_Z1 - PUERTA_Z0)
        # ventanas fijas: vidrio a media pared y su goma
        for (yc, w) in ventanas_laterales():
            inn = rrect(yc, (VENT_Z0 + VENT_Z1) / 2, w - 0.06, VENT_Z1 - VENT_Z0 - 0.06, 0.07)
            prisma_bm(B["vidrio"], inn, "YZ", s * (xs - 0.032), s * (xs - 0.024))
            anillo_bm(B["caucho"], rrect(yc, (VENT_Z0 + VENT_Z1) / 2, w, VENT_Z1 - VENT_Z0, 0.09), inn, "YZ",
                      s * (xs - 0.05), s * (xs - 0.012))
        # costura vertical de los paneles y el larguero de abajo
        caja("bajos", s * 1.30, 0, 0.9, 0.08, L - 0.6, 0.12)
    # interior: piso, techo con dos franjas de luz, bancas, barras
    caja("piso", 0, 0, 1.12, 2.5, L - 0.2, 0.04)
    caja("interior", 0, 0, 3.32, 2.3, L - 0.2, 0.02)
    for s in (-1, 1):
        caja("luz_techo", s * 0.52, 0, 3.3, 0.16, L - 1.4, 0.02)
        for (ya, yb) in ((-5.2, -2.6), (-1.3, 1.3), (2.6, 5.2)):
            caja("asientos", s * 1.05, (ya + yb) / 2, 1.55, 0.45, yb - ya, 0.08)
            caja("asientos", s * 1.26, (ya + yb) / 2, 1.85, 0.06, yb - ya, 0.55)
    for yc in PUERTAS:
        cilindro_bm(B["cromo"], (0, yc, 1.14), 0.02, 2.15, "Z", 10)
    cilindro_bm(B["cromo"], (0.62, -L / 2 + 0.3, 2.95), 0.018, L - 0.6, "Y", 8)
    cilindro_bm(B["cromo"], (-0.62, -L / 2 + 0.3, 2.95), 0.018, L - 0.6, "Y", 8)
    # testeros (cierres de los extremos) con su ventana de paso
    for ye, sgn in ((-L / 2 + 0.025, -1), (L / 2 - 0.025, 1)):
        if delantero and sgn < 0:
            continue
        perfil = [(x, z) for (x, z) in perfil_carro()]
        ext = [(x * 0.995, z) for (x, z) in perfil]
        inn = rrect(0, 2.1, 0.78, 1.9, 0.05)
        # testero: placa con hueco (anillo entre el perfil y la puerta de paso)
        bm = B["acero"]
        a = [bm.verts.new((x, ye - 0.02, z)) for (x, z) in ext]
        b = [bm.verts.new((x, ye + 0.02, z)) for (x, z) in ext]
        for k in range(len(ext)):
            j = (k + 1) % len(ext)
            bm.faces.new((a[k], a[j], b[j], b[k]))
        bm.faces.new(a)
        bm.faces.new(list(reversed(b)))
        prisma_bm(B["vidrio"], rrect(0, 2.4, 0.5, 0.8, 0.05), "XZ", ye + sgn * 0.022, ye + sgn * 0.03)
    # bogies: bastidor, ruedas, cajas de grasa; bajos: cajas de equipos
    for yb in (-5.5, 5.5):
        caja("bajos", 0, yb, 0.58, 2.3, 2.7, 0.32)
        caja("bajos", 0, yb, 0.82, 1.4, 1.2, 0.18)
        for s in (-1, 1):
            for ya in (-1.1, 1.1):
                cilindro_bm(B["riel"], (s * (MEDIA_TROCHA - 0.065), yb + ya, 0.43), 0.43, 0.13, "X", 28)
                cilindro_bm(B["bajos"], (s * 1.08, yb + ya, 0.43), 0.13, 0.16, "X", 14)
            caja("bajos", s * 1.2, yb, 0.36, 0.12, 0.35, 0.06)  # zapata del tercer riel
            for ya in (-0.55, 0.55):
                cilindro_bm(B["bajos"], (s * 1.05, yb + ya, 0.62), 0.09, 0.26, "Z", 12)
    rnd = random.Random(7)
    y = -3.8
    while y < 3.8:
        w = rnd.uniform(0.5, 1.4)
        caja("bajos", rnd.uniform(-0.3, 0.3), y + w / 2, 0.73, rnd.uniform(1.6, 2.3), w, rnd.uniform(0.25, 0.4))
        y += w + rnd.uniform(0.08, 0.3)
    # techo: canalones
    for s in (-1, 1):
        caja("acero", s * 1.27, 0, 3.38, 0.04, L - 0.4, 0.03)
    if delantero:
        frente(B, caja)
    return B


def frente(B, caja):
    """La cabina: máscara negra, puerta de acero con ventana, parabrisas, letrero LED, faros, defensa."""
    L = CARRO_L
    yf = -L / 2
    perfil = perfil_carro()
    # máscara negra: el perfil, adelantado 14 cm con el borde redondeado (dos anillos)
    bm = B["negro"]
    capas = [(0.0, 1.0), (-0.07, 0.985), (-0.12, 0.955), (-0.14, 0.93)]
    loops = []
    for (dy, k) in capas:
        loops.append([bm.verts.new((x * k, yf + dy, 0.955 + (z - 0.955) * (k if z > 2 else 1.0)
                                    if False else z - (1 - k) * (z - 2.3) * 0.15)) for (x, z) in perfil])
    for a, b in zip(loops, loops[1:]):
        for i in range(len(perfil)):
            j = (i + 1) % len(perfil)
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(list(reversed(loops[-1])))
    yc = yf - 0.14   # cara frontal
    # puerta de acero inoxidable con ventana
    anillo_bm(B["acero_puerta"], rrect(0, 2.08, 0.74, 1.88, 0.04), rrect(0, 2.42, 0.44, 0.78, 0.05), "XZ",
              yc - 0.025, yc + 0.005)
    anillo_bm(B["caucho"], rrect(0, 2.42, 0.48, 0.82, 0.06), rrect(0, 2.42, 0.44, 0.78, 0.05), "XZ",
              yc - 0.03, yc + 0.005)
    prisma_bm(B["vidrio"], rrect(0, 2.42, 0.45, 0.79, 0.05), "XZ", yc - 0.012, yc - 0.004)
    for s in (-1, 1):
        # parabrisas
        cx = s * 0.83
        anillo_bm(B["caucho"], rrect(cx, 2.5, 0.68, 0.9, 0.08), rrect(cx, 2.5, 0.62, 0.84, 0.06), "XZ",
                  yc - 0.02, yc + 0.005)
        prisma_bm(B["vidrio"], rrect(cx, 2.5, 0.63, 0.85, 0.06), "XZ", yc - 0.01, yc - 0.002)
        # limpiaparabrisas
        caja("negro", cx - s * 0.05, yc - 0.022, 2.18, 0.5, 0.012, 0.018)
        # faros (abajo) con su carcasa y el piloto rojo apagado
        anillo_bm(B["cromo"], rrect(s * 0.86, 1.48, 0.46, 0.2, 0.09), rrect(s * 0.86, 1.48, 0.4, 0.15, 0.07), "XZ",
                  yc - 0.03, yc + 0.005)
        cilindro_bm(B["faro"], (s * 0.76, yc - 0.012, 1.48), 0.062, 0.02, "Y", 24)
        cilindro_bm(B["cromo"], (s * 0.76, yc - 0.006, 1.48), 0.072, 0.012, "Y", 24)
        cilindro_bm(B["rojo"], (s * 0.97, yc - 0.012, 1.48), 0.045, 0.02, "Y", 20)
        # marcadores ámbar arriba (Express)
        cilindro_bm(B["ambar"], (s * 1.08, yc + 0.02, 3.2), 0.04, 0.03, "Y", 16)
        # agarraderas
        cilindro_bm(B["cromo"], (s * 0.42, yc - 0.06, 1.5), 0.015, 0.9, "Z", 8)
    # letrero LED: panel negro con el texto ámbar y su bisel
    ancho, alto, zc = 1.92, 0.29, 3.21
    bm = B["led"]
    v = [bm.verts.new((-ancho / 2, yc - 0.012, zc - alto / 2)), bm.verts.new((ancho / 2, yc - 0.012, zc - alto / 2)),
         bm.verts.new((ancho / 2, yc - 0.012, zc + alto / 2)), bm.verts.new((-ancho / 2, yc - 0.012, zc + alto / 2))]
    f = bm.faces.new(v)
    uvl = bm.loops.layers.uv.new("UVMap")
    for lp, uvv in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        lp[uvl].uv = uvv
    anillo_bm(B["cromo"], rrect(0, zc, ancho + 0.06, alto + 0.06, 0.02), rrect(0, zc, ancho, alto, 0.005), "XZ",
              yc - 0.03, yc + 0.005)
    # defensa (antitrepadora estriada) y enganche
    for k in range(4):
        caja("acero_puerta", 0, yc - 0.06, 1.0 + k * 0.035, 2.5, 0.12, 0.022)
    caja("bajos", 0, yc + 0.05, 0.8, 2.4, 0.2, 0.3)
    caja("bajos", 0, yc - 0.35, 0.72, 0.22, 0.7, 0.2)
    caja("bajos", 0, yc - 0.66, 0.72, 0.3, 0.12, 0.3)


def _envolvente(pts):
    pts = sorted(set(pts))
    def giro(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    abajo, arriba = [], []
    for p in pts:
        while len(abajo) >= 2 and giro(abajo[-2], abajo[-1], p) <= 0:
            abajo.pop()
        abajo.append(p)
    for p in reversed(pts):
        while len(arriba) >= 2 and giro(arriba[-2], arriba[-1], p) <= 0:
            arriba.pop()
        arriba.append(p)
    return abajo[:-1] + arriba[:-1]


def sombra_tren(col, raiz):
    """La sombra del tren sobre la vía: su volumen proyectado según el sol (bajo y enfrente: larga hacia la cámara y algo a
    la izquierda), en el plano justo sobre los rieles. Dos polígonos (núcleo y penumbra) negros semitransparentes que
    viajan con el tren; solo están en la capa del tren (la placa no tiene tren)."""
    s = sol_dir()
    zp = 0.015
    largo = N_CARROS * (CARRO_L + ENTRE)
    pts = []
    for x in (-1.3, 1.3):
        for y in (-0.15, largo):
            for z in (0.3, 3.5):
                k = (z - zp) / s.z
                pts.append((round(x - s.x * k, 3), round(y - s.y * k, 3)))
    casco = _envolvente(pts)
    cx = sum(p[0] for p in casco) / len(casco)
    cy = sum(p[1] for p in casco) / len(casco)
    for nombre, enc, alfa, dz in (("sombra_penumbra", 0.0, 0.22, 0.0), ("sombra_nucleo", 0.35, 0.42, 0.002)):
        vs = []
        for (x, y) in casco:
            dx, dy = x - cx, y - cy
            d = math.hypot(dx, dy) or 1.0
            vs.append((x - dx / d * enc, y - dy / d * enc, zp + dz))
        m, n, b = nuevo_mat("mat_" + nombre)
        P(b, color=(0.0, 0.0, 0.0), rough=1.0, alpha=alfa, spec=0.0)
        me = malla(nombre, vs, [list(range(len(vs)))], [m])
        o = objeto(nombre, me, col, raiz)
        o.visible_shadow = False


def tren(M, col):
    me_caja = carro_malla(M)
    piezas_d = detalles_carro(M, True)
    piezas = detalles_carro(M, False)

    def mallas(B, sufijo):
        out = []
        for clave, bm in B.items():
            if len(bm.verts) == 0:
                bm.free()
                continue
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
            me = bpy.data.meshes.new(f"carro_{clave}{sufijo}")
            bm.to_mesh(me)
            bm.free()
            me.materials.append(M[clave] if clave in M else M["acero"])
            if clave in ("acero_puerta", "acero"):
                lay = me.uv_layers.new(name="UVMap") if not me.uv_layers else me.uv_layers[0]
                for li, l in enumerate(me.loops):
                    co = me.vertices[l.vertex_index].co
                    lay.data[li].uv = (co.y * 0.35, co.z * 0.35)
            out.append(me)
        return out

    md = mallas(piezas_d, "_d")
    mr = mallas(piezas, "")
    raiz = objeto("tren", None, col)
    carros = []
    for i in range(N_CARROS):
        c = objeto(f"carro_{i}", None, col, raiz)
        c.location = (VIA_A, CARRO_L / 2 + i * (CARRO_L + ENTRE), 0)
        cuerpo = objeto(f"carro_{i}_caja", me_caja, col, c)
        for me in (md if i == 0 else mr):
            objeto(f"carro_{i}_{me.name}", me, col, c)
        carros.append(c)
    sombra_tren(col, raiz)
    return raiz, carros


def pose_tren(raiz, carros, t):
    """t en 0..1: el frente desde Y_ARRANQUE hasta Y_PARADA, frenando (desaceleración constante hasta t = 0,9; luego
    detenido, con un leve cabeceo que se asienta)."""
    tm = min(t / 0.9, 1.0)
    y = Y_PARADA + (Y_ARRANQUE - Y_PARADA) * (1 - tm) ** 2
    raiz.location = (0, y, 0)
    if t < 0.9:
        cab = 0.0018
    else:
        u = (t - 0.9) / 0.1
        cab = 0.0018 * math.cos(u * math.pi * 1.6) * math.exp(-u * 3.0)
    for c in carros:
        c.rotation_euler = (cab, 0, 0)
    return y


# --- luz y cámara --------------------------------------------------------------------------------------------
def luz_y_mundo():
    sc = bpy.context.scene
    w = bpy.data.worlds.new("cielo")
    try:
        w.use_nodes = True
    except Exception:
        pass
    nt = w.node_tree
    bg = next(n for n in nt.nodes if n.type == "BACKGROUND")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sky = nt.nodes.new("ShaderNodeGroup")
    sky.node_tree = grupo_color_cielo()
    nt.links.new(tc.outputs["Generated"], sky.inputs[0])
    nt.links.new(sky.outputs[0], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = CIELO_FUERZA
    sc.world = w
    ld = bpy.data.lights.new("sol", "SUN")
    ld.energy = SOL_FUERZA
    ld.color = SOL_COLOR
    ld.angle = math.radians(0.6)
    o = objeto("sol", ld, sc.collection)
    o.rotation_euler = sol_dir().to_track_quat("Z", "Y").to_euler()
    return o


SOL_FUERZA = 6.0
SOL_COLOR = (1.0, 0.62, 0.36)

CAMARAS = {
    # pos, yaw (grados, + = a la izquierda), pitch, lente, shift_x, shift_y
    "d": dict(pos=(2.3, -2.5, 2.3), yaw=0.0, pitch=0.0, lente=32.0, sx=-0.06, sy=0.03),
    "m": dict(pos=(2.25, 4.0, 2.3), yaw=12.5, pitch=0.0, lente=25.0, sx=0.0, sy=0.0),
}


def camara(clave):
    sc = bpy.context.scene
    c = CAMARAS[clave]
    cd = bpy.data.cameras.new("cam_" + clave)
    cd.lens = c["lente"]
    cd.sensor_width = 36.0
    cd.shift_x, cd.shift_y = c["sx"], c["sy"]
    cd.clip_start = 0.05
    cd.clip_end = 10000
    o = objeto("cam_" + clave, cd, sc.collection)
    o.location = c["pos"]
    o.rotation_euler = Euler((math.radians(90 + c["pitch"]), 0, math.radians(c["yaw"])), "XYZ")
    sc.camera = o
    w, h = RES[clave]
    sc.render.resolution_x, sc.render.resolution_y = w, h
    return o


def render_ajustes(spp=256):
    sc = bpy.context.scene
    try:
        sc.render.engine = "CYCLES"
    except TypeError as e:
        print(e)
    cy = sc.cycles
    enum(cy, "device", "GPU")
    cy.samples = spp
    cy.use_adaptive_sampling = True
    cy.adaptive_threshold = 0.012
    cy.use_denoising = True
    enum(cy, "denoiser", "OPENIMAGEDENOISE")
    cy.max_bounces = 10
    cy.glossy_bounces = 6
    cy.diffuse_bounces = 3
    cy.transmission_bounces = 8
    cy.transparent_max_bounces = 8
    cy.caustics_reflective = False
    cy.caustics_refractive = False
    cy.blur_glossy = 1.0
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = False
    enum(sc.render.image_settings, "file_format", "PNG")
    enum(sc.render.image_settings, "color_mode", "RGB")
    enum(sc.render.image_settings, "color_depth", "16", "8")
    enum(sc.view_settings, "view_transform", "AgX", "Filmic", "Standard")
    enum(sc.view_settings, "look", "AgX - Medium High Contrast", "AgX - Base Contrast", "None")
    sc.view_settings.exposure = EXPOSICION


EXPOSICION = 0.0
BLOOM = 0.35


def componer():
    """Compositor: un bloom suave (faros, letrero LED, el borde del sol en el acero)."""
    sc = bpy.context.scene
    try:
        g = bpy.data.node_groups.new("componer", "CompositorNodeTree")
        g.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
        rl = g.nodes.new("CompositorNodeRLayers")
        gl = g.nodes.new("CompositorNodeGlare")
        gl.inputs["Type"].default_value = "Bloom"
        gl.inputs["Quality"].default_value = "High"
        gl.inputs["Threshold"].default_value = 1.2
        gl.inputs["Strength"].default_value = BLOOM
        gl.inputs["Size"].default_value = 0.55
        out = g.nodes.new("NodeGroupOutput")
        g.links.new(rl.outputs["Image"], gl.inputs["Image"])
        g.links.new(gl.outputs["Image"], out.inputs[0])
        sc.compositing_node_group = g
        sc.render.use_compositing = True
    except Exception as e:
        print("compositor:", e)



def activar_gpu():
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        for tipo in ("METAL", "OPTIX", "CUDA", "HIP", "ONEAPI"):
            try:
                prefs.compute_device_type = tipo
                break
            except TypeError:
                continue
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type != "CPU"
    except Exception as e:
        print("GPU:", e)


def limpiar():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    for c in list(bpy.data.collections):
        bpy.data.collections.remove(c)


def construir():
    limpiar()
    t0 = time.time()
    M = materiales()
    rnd = random.Random(2412)
    fondo = coleccion("fondo")
    via("via_a", VIA_A, M, fondo, rnd, tercer_lado=-1)
    via("via_b", VIA_B, M, fondo, rnd, tercer_lado=-1)
    estructura(M, fondo)
    senales(M, fondo)
    anden(M, fondo, rnd)
    ciudad(M, fondo, rnd)
    ctren = coleccion("tren")
    raiz, carros = tren(M, ctren)
    tmp = bpy.data.collections.get("_tmp")
    if tmp:
        bpy.data.collections.remove(tmp)
    luz_y_mundo()
    print(f"escena armada en {time.time() - t0:.1f} s")
    return raiz, carros


# --- el letrero de la entrada --------------------------------------------------------------------------------------
LETRERO = dict(ancho=2.4, alto=0.62)


def letrero():
    """Baranda de fundición verde, friso con relieve y puntas, farol de globo, panel negro vacío con filete blanco."""
    limpiar()
    sc = bpy.context.scene
    col = coleccion("letrero")
    M = {}
    m, n, b = nuevo_mat("fundicion_verde")
    co = n.coords("Object")
    r1 = n.ruido(14.0, co, det=8, rough=0.7)
    r2 = n.ruido(3.0, co, det=6)
    desconchado = n.rampa(n.math("ADD", n.math("MULTIPLY", r1, 0.6), n.math("MULTIPLY", r2, 0.4)), 0.6, 0.64)
    ao = n.add("ShaderNodeAmbientOcclusion")
    ao.inputs["Distance"].default_value = 0.03
    verde = n.mix(n.rampa(r2, 0.3, 0.7), lin("#2c5546"), lin("#24493c"))
    verde = n.mix(n.rampa(ao.outputs["AO"], 0.2, 1.0, 1.0, 0.0), verde, (0.03, 0.05, 0.04, 1))
    c = n.mix(desconchado, verde, (0.09, 0.045, 0.025, 1))
    conectar(n, c, b, "Base Color")
    conectar(n, n.mix(desconchado, 0.42, 0.8, tipo="FLOAT"), b, "Roughness")
    conectar(n, n.bump(n.math("ADD", r1, n.math("MULTIPLY", desconchado, -1.5)), 0.25, 0.002), b, "Normal")
    M["verde"] = m
    m, n, b = nuevo_mat("esmalte_negro")
    co = n.coords("Object")
    r = n.ruido(6.0, co, det=6)
    conectar(n, n.mix(n.rampa(r, 0.55, 0.8), (0.005, 0.005, 0.0055, 1), (0.011, 0.0105, 0.01, 1)), b, "Base Color")
    conectar(n, n.rampa(r, 0.4, 0.8, 0.3, 0.42), b, "Roughness")
    P(b, coat=0.25, coat_rough=0.2)
    M["negro"] = m
    m, n, b = nuevo_mat("esmalte_blanco")
    P(b, color=(0.8, 0.79, 0.76), rough=0.25, coat=0.6)
    M["blanco"] = m
    m, n, b = nuevo_mat("globo")
    P(b, color=(0.9, 0.88, 0.84), rough=0.35, sss=0.4, emi=(1.0, 0.86, 0.66), emi_f=1.2)
    M["globo"] = m

    A, H = LETRERO["ancho"], LETRERO["alto"]
    # panel (cara en y = 0) y filete blanco
    cajas("panel", [(0, 0.025, 0, A, 0.05, H)], M["negro"], col)
    cajas("filete", [(0, -0.0015, H / 2 - 0.05, A - 0.06, 0.003, 0.012)], M["blanco"], col)
    bm = bmesh.new()
    # marco del panel (ángulo de hierro)
    for (cx, cz, dx, dz) in ((0, H / 2 + 0.02, A + 0.08, 0.04), (0, -H / 2 - 0.02, A + 0.08, 0.04),
                             (-A / 2 - 0.02, 0, 0.04, H + 0.08), (A / 2 + 0.02, 0, 0.04, H + 0.08)):
        prisma_bm(bm, rrect(cx, cz, dx, dz, 0.004, 1), "XZ", -0.02, 0.06)
    # postes a los lados
    for s in (-1, 1):
        prisma_bm(bm, rrect(s * (A / 2 + 0.09), 0.1, 0.11, H + 0.36, 0.01, 2), "XZ", -0.04, 0.08)
    # friso: viga con molduras, relieve de rombos y una fila de puntas
    z0 = H / 2 + 0.04
    prisma_bm(bm, rrect(0, z0 + 0.11, A + 0.34, 0.22, 0.008, 2), "XZ", -0.01, 0.07)
    cilindro_bm(bm, (-(A + 0.36) / 2, -0.012, z0 + 0.012), 0.016, A + 0.36, "X", 12)
    cilindro_bm(bm, (-(A + 0.36) / 2, -0.012, z0 + 0.208), 0.018, A + 0.36, "X", 12)
    paso = 0.115
    k = -A / 2 - 0.12
    while k < A / 2 + 0.12:
        # rombo en relieve (pirámide baja) y dos medias puntas que forman el zigzag
        cx, cz = k + paso / 2, z0 + 0.11
        a = [bm.verts.new((cx - paso * 0.42, -0.01, cz)), bm.verts.new((cx, -0.01, cz - 0.07)),
             bm.verts.new((cx + paso * 0.42, -0.01, cz)), bm.verts.new((cx, -0.01, cz + 0.07))]
        p = bm.verts.new((cx, -0.04, cz))
        for i in range(4):
            bm.faces.new((a[i], a[(i + 1) % 4], p))
        bm.faces.new(list(reversed(a)))
        # puntas arriba
        bx = k + paso / 2
        base = [bm.verts.new((bx - 0.022, 0.015, z0 + 0.225)), bm.verts.new((bx + 0.022, 0.015, z0 + 0.225)),
                bm.verts.new((bx + 0.022, 0.045, z0 + 0.225)), bm.verts.new((bx - 0.022, 0.045, z0 + 0.225))]
        tip = bm.verts.new((bx, 0.03, z0 + 0.29))
        for i in range(4):
            bm.faces.new((base[i], base[(i + 1) % 4], tip))
        bm.faces.new(list(reversed(base)))
        k += paso
    # el farol: poste estriado, collarín, globo (abajo blanco, arriba casquete verde)
    px = -A / 2 - 0.09
    cilindro_bm(bm, (px, 0.02, z0 + 0.23), 0.05, 0.05, "Z", 24)
    n_e = 24
    zf0, zf1 = z0 + 0.28, z0 + 0.4
    a = []
    b2 = []
    for i in range(n_e * 2):
        ang = 2 * math.pi * i / (n_e * 2)
        rr = 0.034 if i % 2 == 0 else 0.03
        a.append(bm.verts.new((px + rr * math.cos(ang), 0.02 + rr * math.sin(ang), zf0)))
        b2.append(bm.verts.new((px + rr * 0.85 * math.cos(ang), 0.02 + rr * 0.85 * math.sin(ang), zf1)))
    for i in range(len(a)):
        j = (i + 1) % len(a)
        bm.faces.new((a[i], a[j], b2[j], b2[i]))
    cilindro_bm(bm, (px, 0.02, zf1), 0.045, 0.04, "Z", 24)
    cilindro_bm(bm, (px, 0.02, zf1 + 0.04), 0.03, 0.05, "Z", 24, r2=0.05)
    fundicion_bm = bm
    bm = bmesh.new()
    gc = Vector((px, 0.02, zf1 + 0.2))
    rg = 0.13
    # casquete verde (media esfera superior, algo más ancha) y el remate
    seg, an = 12, 24
    filas = []
    for j in range(seg + 1):
        th = (math.pi / 2) * j / seg
        filas.append([bm.verts.new(gc + Vector((rg * 1.03 * math.cos(th) * math.cos(2 * math.pi * i / an),
                                                rg * 1.03 * math.cos(th) * math.sin(2 * math.pi * i / an),
                                                rg * 1.03 * math.sin(th) * 0.95))) for i in range(an)])
    for j in range(seg):
        for i in range(an):
            k2 = (i + 1) % an
            bm.faces.new((filas[j][i], filas[j][k2], filas[j + 1][k2], filas[j + 1][i]))
    bm.faces.new(list(reversed(filas[0])))
    bm_a_objeto("casquete", bm, [M["verde"]], col, suave=True)
    bm = bmesh.new()
    cilindro_bm(bm, (px, 0.02, gc.z + rg * 0.95), 0.018, 0.05, "Z", 12, r2=0.006)
    bm_a_objeto("remate", bm, [M["verde"]], col, suave=True)
    bm = fundicion_bm
    bm_a_objeto("fundicion", bm, [M["verde"]], col, suave=False)
    # el globo de vidrio (media esfera inferior + un poco)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=20, radius=rg,
                              matrix=Matrix.Translation(gc - Vector((0, 0, 0.01))))
    for v in list(bm.verts):
        if v.co.z > gc.z + 0.01:
            pass
    bm_a_objeto("globo", bm, [M["globo"]], col, suave=True)
    # luz y cámara (de frente, ortográfica: el panel es un rectángulo exacto para el HTML)
    w = bpy.data.worlds.new("cielo")
    try:
        w.use_nodes = True
    except Exception:
        pass
    nt = w.node_tree
    bg = next(n for n in nt.nodes if n.type == "BACKGROUND")
    sky = nt.nodes.new("ShaderNodeTexSky")
    configurar_cielo(sky)
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = CIELO_FUERZA
    sc.world = w
    ld = bpy.data.lights.new("sol", "SUN")
    ld.energy = SOL_FUERZA
    ld.color = SOL_COLOR
    ld.angle = math.radians(0.6)
    o = objeto("sol", ld, col)
    # sol rasante desde la derecha y algo de frente (realza el relieve del friso)
    d = Vector((0.75, -0.6, 0.28)).normalized()
    o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    cd = bpy.data.cameras.new("cam_letrero")
    cd.type = "ORTHO"
    cd.ortho_scale = A + 0.36
    o = objeto("cam_letrero", cd, col)
    o.location = (-0.09, -6.0, 0.25)
    o.rotation_euler = Euler((math.radians(90), 0, 0), "XYZ")
    sc.camera = o
    # encuadre: ancho A + 0.5 -> 1600 px; alto desde el borde de los barrotes hasta el globo
    z_alto, z_bajo = gc.z + rg + 0.07, -H / 2 - 0.1
    alto_m = z_alto - z_bajo
    o.location.z = (z_alto + z_bajo) / 2
    ancho_m = A + 0.36
    sc.render.resolution_x = 1600
    sc.render.resolution_y = int(round(1600 * alto_m / ancho_m))
    # el panel en fracciones del cuadro (para el HTML encima)
    x0 = ((-A / 2) - (o.location.x - ancho_m / 2)) / ancho_m
    y0 = (z_alto - H / 2) / alto_m
    return dict(A=A, H=H, ancho_cuadro=ancho_m, alto_cuadro=alto_m, panel_izq=x0, panel_arriba=y0,
                panel_ancho=A / ancho_m, panel_alto=H / alto_m)


# --- CLI ---------------------------------------------------------------------------------------------------------
FOTOS = {"d-parado": ("d", 1.0), "d-llega": ("d", 0.62), "m-parado": ("m", 1.0), "m-llega": ("m", 0.55)}


def capa_tren():
    """La capa del tren: el resto de la escena en holdout (tapa al tren donde va delante; alfa 0 en todo lo demás).
    El receptor de sombras no sirve: recoge también luz indirecta y la bruma y deja alfa en toda la vía y el andén
    (106-215 KB por fotograma); la sombra del tren es una malla propia (sombra_tren)."""
    bpy.context.view_layer.layer_collection.children["fondo"].holdout = True


def guardar(ruta):
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    sc = bpy.context.scene
    sc.render.filepath = ruta
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    dt = time.time() - t0
    print(f"RENDER {ruta}: {dt:.1f} s")
    return dt


def arg(args, k, defecto=None, tipo=str):
    if k in args:
        return tipo(args[args.index(k) + 1])
    return defecto


if __name__ == "__main__" and "--" in sys.argv:
    args = sys.argv[sys.argv.index("--") + 1:]
    activar_gpu()
    spp = arg(args, "--spp", 256, int)
    pct = arg(args, "--pct", 100, int)
    salida = arg(args, "--salida")
    if "--cielo" in args:
        limpiar()
        luz_y_mundo()
        render_ajustes(16)
        cd = bpy.data.cameras.new("pano")
        cd.type = "PANO"
        for k, v in (("panorama_type", "EQUIRECTANGULAR"),):
            try:
                setattr(cd, k, v)
            except Exception:
                try:
                    setattr(cd.cycles, k, v)
                except Exception as e:
                    print("pano:", e)
        o = objeto("pano", cd, bpy.context.scene.collection)
        o.rotation_euler = Euler((math.radians(90), 0, 0), "XYZ")
        bpy.context.scene.camera = o
        bpy.context.scene.render.resolution_x, bpy.context.scene.render.resolution_y = 512, 256
        guardar(salida or os.path.join(CRUDO, "debug", "cielo.png"))
    elif "--letrero" in args:
        info = letrero()
        render_ajustes(spp)
        sc = bpy.context.scene
        sc.render.film_transparent = True
        enum(sc.render.image_settings, "color_mode", "RGBA")
        sc.render.resolution_percentage = pct
        print("LETRERO", info)
        guardar(salida or os.path.join(CRUDO, "lookdev", "letrero.png"))
    else:
        raiz, carros = construir()
        render_ajustes(spp)
        componer()
        sc = bpy.context.scene
        sc.render.resolution_percentage = pct
        if "--foto" in args:
            nombre = arg(args, "--foto")
            clave, t = FOTOS[nombre]
            camara(clave)
            y = pose_tren(raiz, carros, t)
            print(f"frente del tren en y = {y:.1f}")
            guardar(salida or os.path.join(CRUDO, "lookdev", nombre + ".png"))
        elif "--placa" in args:
            clave = arg(args, "--placa")
            camara(clave)
            bpy.data.collections["tren"].hide_render = True
            guardar(salida or os.path.join(CRUDO, clave, "placa.png"))
        elif "--tren" in args:
            clave = arg(args, "--tren")
            f = arg(args, "--frame", 0, int)
            camara(clave)
            pose_tren(raiz, carros, f / (N_FRAMES[clave] - 1))
            capa_tren()
            sc.render.film_transparent = True
            enum(sc.render.image_settings, "color_mode", "RGBA")
            guardar(salida or os.path.join(CRUDO, clave, "tren", f"f-{f:03d}.png"))
