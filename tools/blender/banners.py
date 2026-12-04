"""Home de NY Workcafe: animación continua de los 4 banners (secuencia de fotogramas guiada por el scroll).

Historia (fotogramas 0-215 a 24 fps, cámara lenta x4):
  01 El ritual      0-53    solo el grupo + portafiltro (maneral) entrando por arriba; dos hilos de espresso caen al
                            vaso de vidrio; ocho cubos de hielo caen (cuerpos rígidos), chocan, rebotan y se asientan.
  02 Café y leche   54-107  el portafiltro sale por arriba; café y leche bajan enroscados en espiral; cuatro cubos
                            orbitan alrededor (cinemáticos).
  03 El espacio     108-161 la espiral entra en el vaso y salpica; el vaso se llena de latte en capas; los cubos que
                            orbitaban se sueltan y caen al vaso (vuelven a ser cuerpos rígidos).
  04 Latte Frío     162-215 la cámara se abre; M y P entran deslizando; cae un pitillo verde dentro de cada vaso.

Uso (un render por proceso: Metal tumba Blender 5.3 en el tercero de una misma sesión):

    B=/Applications/Blender.app/Contents/MacOS/Blender
    $B -b --python tools/blender/banners.py -- --construir                   # arma, hornea el hielo, guarda el .blend
    $B -b --python tools/blender/banners.py -- --frame 0 --encuadre d        # un fotograma final (1280x720)
    $B -b --python tools/blender/banners.py -- --rango 0 215 --encuadre m    # un proceso por fotograma (720x1080)
    $B -b --python tools/blender/banners.py -- --animatic                    # 640x360, pocas muestras, escritorio

Flags extra: --calidad final|animatic, --prueba PCT SPP, --salida CARPETA, --forzar (re-renderiza lo que ya existe).
Reutiliza de latte.py (sin tocarlo): hielo aprobado (latte3: cubos irregulares, burbujas, fracturas, IOR 1,31),
espresso, cintas de café y leche, pitillo, sticker NY, ciclorama crema, el grupo de la Nuova Simonelli y sus materiales.
Unidades en metros.
"""
import bpy, bmesh, math, os, random, subprocess, sys, time
from mathutils import Vector, Matrix, Euler, Quaternion, noise

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import latte as L

RAIZ = L.RAIZ
CRUDO = os.path.join(RAIZ, "tools", "media", "crudo", "banners")
CACHE = os.path.join(CRUDO, "cache")
BLEND = os.path.join(CACHE, "banners.blend")

# --- historia ---------------------------------------------------------------------------------------
TRAMOS = {1: (0, 53), 2: (54, 107), 3: (108, 161), 4: (162, 215)}
N_FOTOGRAMAS = 216
TS = 0.25                     # escala de tiempo (cámara lenta x4) para física y gotas


def SF(f):
    """Fotograma de la escena de Blender (la caché de cuerpos rígidos empieza en 1)."""
    return f + 1


# --- vaso de vidrio (highball grueso, algo cónico) -----------------------------------------------------
H = 0.150                     # alto
R0, R1 = 0.0330, 0.0392       # radio exterior abajo / en el borde
PARED = 0.0031                # grosor de la pared
BASE = 0.015                  # fondo macizo
FILETE = 0.003
ESCALAS = {"G": 1.0, "M": 0.885, "P": 0.78}
POS_X = {"G": 0.0, "M": -0.0955, "P": -0.182}      # P, M, G de izquierda a derecha
HIELO_LADO = 0.0245
NIVEL_LLENO = 0.112
LOGO_Z, LOGO_ANCHO = 0.079, 0.054

# --- grupo + portafiltro -------------------------------------------------------------------------------
Z_BOQUILLA = 0.235            # punta de las boquillas
PF_GIRO = -35.0               # el maneral apunta adelante-izquierda (se lee el mango)

CREMA = L.CREMA
lin, nodo, material, ajustar, objeto, coleccion, enum = L.lin, L.nodo, L.material, L.ajustar, L.objeto, L.coleccion, L.enum


def r_out(z):
    return R0 + (R1 - R0) * z / H


def r_in(z):
    return r_out(z) - PARED


def suave(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def suave2(x):
    x = min(1.0, max(0.0, x))
    return x * x * x * (x * (6 * x - 15) + 10)


def sale(x):
    x = min(1.0, max(0.0, x))
    return 1 - (1 - x) ** 3


# --- materiales nuevos ---------------------------------------------------------------------------------
def _shadow_mix(m, shader_out, paso):
    nt = m.node_tree
    out = nodo(m, "OUTPUT_MATERIAL")
    lp = nt.nodes.new("ShaderNodeLightPath")
    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = paso
    mix = nt.nodes.new("ShaderNodeMixShader")
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    nt.links.new(lp.outputs["Is Shadow Ray"], mul.inputs[0])
    nt.links.new(mul.outputs[0], mix.inputs["Fac"])
    nt.links.new(shader_out, mix.inputs[1])
    nt.links.new(tr.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])


ICE_VELO = 2.0        # velo lechoso del hielo: menos que en latte.py (aquí se ven 3-4 capas de cubos a la vez)


def materiales_banners(M):
    next(n for n in M["hielo"].node_tree.nodes if n.type == "VOLUME_SCATTER").inputs["Density"].default_value = ICE_VELO
    nt = M["hielo"].node_tree
    b = nodo(M["hielo"], "BSDF_PRINCIPLED")
    b.inputs["Specular IOR Level"].default_value = 0.68
    lk = next(l for l in nt.links if l.to_socket == b.inputs["Roughness"])
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    mr = nt.nodes.new("ShaderNodeMapRange")                  # escarcha en aristas y esquinas (curvatura)
    mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = 0.50, 0.565
    mr.inputs["To Min"].default_value, mr.inputs["To Max"].default_value = 0.0, 0.16
    nt.links.new(geo.outputs["Pointiness"], mr.inputs["Value"])
    for n in nt.nodes:                                       # escarcha en parches de latte.py: más sutil aquí
        if n.type == "MAP_RANGE" and abs(n.inputs["To Max"].default_value - 0.22) < 1e-6:
            n.inputs["To Max"].default_value = 0.11
    ad = nt.nodes.new("ShaderNodeMath")
    ad.operation = "ADD"
    ad.use_clamp = True
    nt.links.new(lk.from_socket, ad.inputs[0])
    nt.links.new(mr.outputs["Result"], ad.inputs[1])
    nt.links.new(ad.outputs[0], b.inputs["Roughness"])
    next(n for n in M["espresso"].node_tree.nodes if n.type == "VOLUME_ABSORPTION").inputs["Density"].default_value = 1100.0
    # planos de fractura: lámina plateada fina (el vidrio de IOR 0,76 se veía como raya negra de canto)
    m = bpy.data.materials.new("fractura")
    m.use_nodes = True
    ntf = m.node_tree
    for n in list(ntf.nodes):
        if n.type != "OUTPUT_MATERIAL":
            ntf.nodes.remove(n)
    gl = ntf.nodes.new("ShaderNodeBsdfGlossy")
    gl.inputs["Roughness"].default_value = 0.12
    tr = ntf.nodes.new("ShaderNodeBsdfTransparent")
    mx = ntf.nodes.new("ShaderNodeMixShader")
    mx.inputs["Fac"].default_value = 0.28
    ntf.links.new(tr.outputs[0], mx.inputs[1])
    ntf.links.new(gl.outputs[0], mx.inputs[2])
    _shadow_mix(m, mx.outputs[0], 1.0)
    M["fractura"] = m
    # sombra de contacto: el crema del ciclorama es sobre todo emisión (no recibe sombra), así que la oclusión
    # ambiental cercana oscurece la emisión bajo los vasos y el hielo -> se apoyan en el piso
    nt = M["fondo"].node_tree
    b = nodo(M["fondo"], "BSDF_PRINCIPLED")
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.inputs["Distance"].default_value = 0.045
    ao.samples = 4
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["To Min"].default_value, mr.inputs["To Max"].default_value = 0.42, 0.85
    nt.links.new(ao.outputs["AO"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], b.inputs["Emission Strength"])
    m, nt, b = material("vidrio")
    ajustar(b, color=(0.975, 0.992, 0.985, 1), rough=0.0, ior=1.52, trans=1.0)
    L.sombra_suave(m, b, 0.86)
    M["vidrio"] = m

    m, nt, b = material("gota")
    ajustar(b, color=(1, 1, 1, 1), rough=0.0, ior=1.333, trans=1.0)
    L.sombra_suave(m, b, 0.95)
    M["gota"] = m

    # vaho: película de microgotas (vidrio esmerilado de IOR ~1) en parches; deja ver el contenido difuso
    m = bpy.data.materials.new("vaho")
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type != "OUTPUT_MATERIAL":
            nt.nodes.remove(n)
    gl = nt.nodes.new("ShaderNodeBsdfGlass")
    gl.inputs["IOR"].default_value = 1.04
    gl.inputs["Roughness"].default_value = 0.22
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    ru = nt.nodes.new("ShaderNodeTexNoise")
    ru.inputs["Scale"].default_value = 160.0
    ru.inputs["Detail"].default_value = 6.0
    ru.inputs["Roughness"].default_value = 0.6
    nt.links.new(tc.outputs["Object"], ru.inputs["Vector"])
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = 0.40, 0.62
    mr.inputs["To Min"].default_value, mr.inputs["To Max"].default_value = 0.06, 0.42
    nt.links.new(ru.outputs["Fac"], mr.inputs["Value"])
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs[0])
    fade = nt.nodes.new("ShaderNodeMapRange")       # el borde (donde se bebe) queda limpio
    fade.inputs["From Min"].default_value, fade.inputs["From Max"].default_value = H - 0.034, H - 0.014
    fade.inputs["To Min"].default_value, fade.inputs["To Max"].default_value = 1.0, 0.0
    nt.links.new(sep.outputs["Z"], fade.inputs["Value"])
    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    nt.links.new(mr.outputs["Result"], mul.inputs[0])
    nt.links.new(fade.outputs["Result"], mul.inputs[1])
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(mul.outputs[0], mix.inputs["Fac"])
    nt.links.new(tr.outputs[0], mix.inputs[1])
    nt.links.new(gl.outputs[0], mix.inputs[2])
    _shadow_mix(m, mix.outputs[0], 1.0)
    M["vaho"] = m

    # hilo de espresso: café oscuro brillante con algo de dispersión (la crema le da el borde rojizo)
    m, nt, b = material("espresso_hilo")
    ajustar(b, color=lin("#2e1306"), rough=0.04, ior=1.36, coat=0.6, coat_rough=0.02, sss=0.08,
            sss_escala=0.003, sss_radio=(1.0, 0.35, 0.12), spec=0.6)
    M["hilo"] = m
    M["marmol"] = mat_marmol()
    m, nt, b = material("gota_latte")        # salpicadura: latte recién mezclado, brillante
    ajustar(b, color=lin("#b39478"), rough=0.04, ior=1.36, coat=0.5, coat_rough=0.02, sss=0.15,
            sss_escala=0.0015, sss_radio=(1.0, 0.85, 0.7), spec=0.6)
    M["gota_latte"] = m
    M["latte_g"] = mat_latte("latte_g")
    M["latte_final"] = mat_latte("latte_final")
    paleta(M["latte_final"], 1.0, NIVEL_LLENO)
    return M


PAL_FINAL = ["#efe6d8", "#efe6d8", "#d9c4a8", "#a98361", "#7a4f31", "#4a2614", "#6a3d22"]
POS_FINAL = [0.0, 0.26, 0.40, 0.54, 0.70, 0.86, 1.0]
PAL_INICIO = ["#2a1408", "#33190b", "#40200f", "#55301a", "#6e4428", "#5e3920", "#4a2a16"]
POS_INICIO = [0.0, 0.18, 0.34, 0.52, 0.70, 0.86, 1.0]


def mat_marmol():
    """Cinta de café y leche: un solo líquido espeso con las dos vetas marmoleándose (UV: x = a lo ancho,
    y = metros a lo largo). Subsuperficie + capa brillante."""
    m, nt, b = material("marmol")
    ajustar(b, rough=0.05, ior=1.36, coat=0.45, coat_rough=0.02, sss=0.45, sss_escala=0.004,
            sss_radio=(1.0, 0.8, 0.6), spec=0.6)
    uv = nt.nodes.new("ShaderNodeUVMap")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(uv.outputs["UV"], sep.inputs[0])

    def op(tipo, a, b_=None, c=None):
        n = nt.nodes.new("ShaderNodeMath")
        n.operation = tipo
        for i, v in enumerate((a, b_, c)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                nt.links.new(v, n.inputs[i])
        return n.outputs[0]

    def ruido(x, y, esc, det=4.0):
        cmb = nt.nodes.new("ShaderNodeCombineXYZ")
        nt.links.new(x, cmb.inputs[0])
        nt.links.new(y, cmb.inputs[1])
        r = nt.nodes.new("ShaderNodeTexNoise")
        r.inputs["Scale"].default_value = esc
        r.inputs["Detail"].default_value = det
        r.inputs["Distortion"].default_value = 0.6
        nt.links.new(cmb.outputs[0], r.inputs["Vector"])
        return r.outputs["Fac"]
    U, V = sep.outputs["X"], sep.outputs["Y"]
    ang = op("MULTIPLY", U, 2 * math.pi)                     # X = vuelta alrededor de la cuerda (periódico)
    n1 = ruido(op("MULTIPLY", V, 25.0), op("MULTIPLY", U, 0.0), 1.0)
    fase = op("ADD", op("MULTIPLY", op("SUBTRACT", n1, 0.5), 3.5), op("MULTIPLY", V, 40.0))
    val = op("SINE", op("ADD", ang, fase))
    mr = nt.nodes.new("ShaderNodeMapRange")
    enum(mr, "interpolation_type", "SMOOTHSTEP")
    mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = -0.25, 0.25
    nt.links.new(val, mr.inputs["Value"])
    n2 = ruido(op("MULTIPLY", op("COSINE", ang), 2.0), op("ADD", op("MULTIPLY", op("SINE", ang), 2.0), op("MULTIPLY", V, 15.0)), 1.0, 6.0)
    mr2 = nt.nodes.new("ShaderNodeMapRange")
    enum(mr2, "interpolation_type", "SMOOTHSTEP")
    mr2.inputs["From Min"].default_value, mr2.inputs["From Max"].default_value = 0.58, 0.66
    nt.links.new(n2, mr2.inputs["Value"])
    leche = op("MULTIPLY", mr.outputs["Result"], op("SUBTRACT", 1.0, op("MULTIPLY", mr2.outputs["Result"], 0.6)))
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    ent = {i.name: i for i in mix.inputs if i.type == "RGBA"}
    ent["A"].default_value = lin("#3e1d0c")
    ent["B"].default_value = lin("#efe6d8")
    nt.links.new(leche, next(i for i in mix.inputs if i.name == "Factor" and i.type == "VALUE"))
    nt.links.new(next(o for o in mix.outputs if o.type == "RGBA"), b.inputs["Base Color"])
    return m


def mat_latte(nombre):
    """Latte en capas por altura (coordenadas del objeto) con vetas; deja entrever el hielo sumergido."""
    m, nt, b = material(nombre)
    ajustar(b, rough=0.10, sss=0.25, sss_escala=0.004, ior=1.36, sss_radio=(1.0, 0.75, 0.55))
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    niv = nt.nodes.new("ShaderNodeValue")
    niv.name = niv.label = "nivel"
    niv.outputs[0].default_value = NIVEL_LLENO
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = BASE
    nt.links.new(niv.outputs[0], mr.inputs["From Max"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.name = "capas"
    cr = ramp.color_ramp
    enum(cr, "interpolation", "EASE", "LINEAR")
    cr.elements[0].position = 0.0
    cr.elements[1].position = 1.0
    for p in POS_FINAL[1:-1]:
        cr.elements.new(p)
    esc = nt.nodes.new("ShaderNodeVectorMath")
    esc.operation = "MULTIPLY"
    esc.inputs[1].default_value = (38.0, 38.0, 9.0)
    ru = nt.nodes.new("ShaderNodeTexNoise")
    ru.inputs["Scale"].default_value = 1.0
    ru.inputs["Detail"].default_value = 5.0
    ru.inputs["Distortion"].default_value = 0.8
    amp = nt.nodes.new("ShaderNodeMapRange")
    amp.name = "vetas"
    amp.inputs["To Min"].default_value = -0.06
    amp.inputs["To Max"].default_value = 0.06
    add = nt.nodes.new("ShaderNodeMath")
    add.operation = "ADD"
    nt.links.new(tc.outputs["Object"], sep.inputs[0])
    nt.links.new(tc.outputs["Object"], esc.inputs[0])
    nt.links.new(esc.outputs[0], ru.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], mr.inputs["Value"])
    nt.links.new(ru.outputs["Fac"], amp.inputs["Value"])
    nt.links.new(amp.outputs["Result"], add.inputs[0])
    nt.links.new(mr.outputs["Result"], add.inputs[1])
    nt.links.new(add.outputs[0], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], b.inputs["Base Color"])
    # visión directa (cámara o a través del vidrio): deja pasar una fracción -> se entrevé el hielo
    out = nodo(m, "OUTPUT_MATERIAL")
    lp = nt.nodes.new("ShaderNodeLightPath")
    vis = nt.nodes.new("ShaderNodeMath")
    vis.operation = "ADD"
    vis.use_clamp = True
    nt.links.new(lp.outputs["Is Camera Ray"], vis.inputs[0])
    nt.links.new(lp.outputs["Is Transmission Ray"], vis.inputs[1])
    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = 0.16
    nt.links.new(vis.outputs[0], mul.inputs[0])
    mx = nt.nodes.new("ShaderNodeMixShader")
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    nt.links.new(mul.outputs[0], mx.inputs["Fac"])
    nt.links.new(b.outputs[0], mx.inputs[1])
    nt.links.new(tr.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], out.inputs["Surface"])
    return m


def paleta(m, p, nivel):
    """p=0: café recién servido (oscuro abajo, claro arriba); p=1: latte terminado (leche abajo, café arriba)."""
    nt = m.node_tree
    nt.nodes["nivel"].outputs[0].default_value = nivel
    cr = nt.nodes["capas"].color_ramp
    k = suave(p)
    for i, e in enumerate(cr.elements):
        a, b_ = lin(PAL_INICIO[i]), lin(PAL_FINAL[i])
        e.color = tuple(a[j] + (b_[j] - a[j]) * k for j in range(3)) + (1.0,)
        e.position = POS_INICIO[i] + (POS_FINAL[i] - POS_INICIO[i]) * k
    v = 0.06 + 0.10 * math.sin(math.pi * min(1.0, p))      # más vetas mientras se mezcla
    nt.nodes["vetas"].inputs["To Min"].default_value = -v
    nt.nodes["vetas"].inputs["To Max"].default_value = v


# --- geometría del vaso ------------------------------------------------------------------------------
def malla_vaso(segs=192):
    perfil = [(0.0, 0.0018), (0.012, 0.0016), (0.024, 0.0009), (0.0272, 0.0), (0.0298, 0.0), (0.0317, 0.0007),
              (0.0327, 0.0021)]
    htop = H - PARED / 2
    n = 48
    for i in range(n + 1):
        z = 0.0035 + (htop - 0.0035) * i / n
        perfil.append((r_out(z), z))
    cx = r_out(htop) - PARED / 2
    for k in range(1, 12):
        a = math.pi * k / 12
        perfil.append((cx + PARED / 2 * math.cos(a), htop + PARED / 2 * math.sin(a)))
    z_f = BASE + FILETE
    for i in range(n + 1):
        z = htop - (htop - z_f) * i / n
        perfil.append((r_in(z), z))
    c = r_in(z_f) - FILETE
    for k in range(1, 7):
        a = -math.pi / 2 * k / 6
        perfil.append((c + FILETE * math.cos(a), z_f + FILETE * math.sin(a)))
    perfil.append((0.0, BASE))
    return L.torno("vidrio", perfil, segs=segs, tapa=False)


def malla_liquido(nombre, nivel):
    g = 0.00025
    z_f = BASE + FILETE
    c = r_in(z_f) - FILETE
    perfil = [(0.0, BASE + g)]
    for k in range(6, 0, -1):
        a = -math.pi / 2 * k / 6
        z = z_f + (FILETE - g) * math.sin(a)
        if z < nivel - 0.0005:
            perfil.append((c + (FILETE - g) * math.cos(a), z))
    n = 24
    if nivel > z_f + 0.001:
        for i in range(n + 1):
            z = z_f + (nivel - z_f) * i / n
            perfil.append((r_in(z) - g, z + (0.0009 if i == n else 0.0)))
    rr = r_in(nivel) - g
    perfil += [(rr - 0.0012, nivel + 0.0002), (rr - 0.004, nivel), (0.0, nivel)]
    return L.torno(nombre, perfil, segs=160, tapa=False)


def malla_vaho():
    perfil = [(r_out(z) + 0.00015, z) for z in [0.004 + (H - 0.006 - 0.004) * i / 40 for i in range(41)]]
    return L.torno("vaho", perfil, segs=192, tapa=False)


def malla_logo():
    im = bpy.data.images["sticker_tex"]
    alto = LOGO_ANCHO * im.size[1] / im.size[0]
    U, V = 96, 72
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    vs = []
    for j in range(V + 1):
        fila = []
        for i in range(U + 1):
            u, v = i / U, j / V
            z = LOGO_Z + (v - 0.5) * alto
            r = r_out(z) + 0.0004
            phi = -math.pi / 2 + (u - 0.5) * LOGO_ANCHO / r
            fila.append((bm.verts.new((r * math.cos(phi), r * math.sin(phi), z)), (u, v)))
        vs.append(fila)
    for j in range(V):
        for i in range(U):
            q = (vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i])
            f = bm.faces.new([a for a, _ in q])
            f.smooth = True
            for loop, (_, cc) in zip(f.loops, q):
                loop[uv].uv = cc
    me = bpy.data.meshes.new("logo")
    bm.to_mesh(me)
    bm.free()
    return me


def malla_gotas(semilla=21):
    """Condensación: muchas microgotas, gotas medianas y algunas grandes algo alargadas por la gravedad.
    Lentes de agua sobre la pared exterior (menos sobre el logo, para que se lea)."""
    rnd = random.Random(semilla)
    alto_logo = LOGO_ANCHO * 0.95
    puestas = []
    celdas = {}
    C = 0.004

    def libre(phi, z, r):
        x = phi * r_out(z)
        i, j = int(x / C), int(z / C)
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                for (x2, z2, r2) in celdas.get((i + di, j + dj), ()):
                    if math.hypot(x - x2, z - z2) < (r + r2) * 1.15:
                        return False
        return True

    def poner(phi, z, r, el, sub):
        x = phi * r_out(z)
        celdas.setdefault((int(x / C), int(z / C)), []).append((x, z, r))
        puestas.append((phi, z, r, el, sub))

    for (cuantas, rmin, rmax, el, sub, intentos) in ((34, 0.0017, 0.0027, 1.45, 3, 4000),
                                                     (260, 0.0008, 0.0015, 1.12, 2, 8000),
                                                     (1500, 0.00030, 0.00065, 1.0, 1, 12000)):
        n = 0
        for _ in range(intentos):
            if n >= cuantas:
                break
            phi = rnd.uniform(-math.pi, math.pi)
            z = 0.010 + (H - 0.022) * (rnd.random() ** 0.8)
            r = rnd.uniform(rmin, rmax)
            sobre_logo = abs(phi + math.pi / 2) * r_out(z) < LOGO_ANCHO * 0.52 and abs(z - LOGO_Z) < alto_logo * 0.5
            if sobre_logo and (sub > 1 or rnd.random() > 0.25):
                continue
            if z > H - 0.016 and rnd.random() > 0.3:
                continue
            if libre(phi, z, r):
                poner(phi, z, r, el, sub)
                n += 1
    bm = bmesh.new()
    pend = (R1 - R0) / H
    for (phi, z, r, el, sub) in puestas:
        n_ = Vector((math.cos(phi), math.sin(phi), -pend)).normalized()
        t1 = Vector((-math.sin(phi), math.cos(phi), 0.0))
        t2 = n_.cross(t1).normalized()
        if t2.z < 0:
            t2 = -t2
        c = Vector((r_out(z) * math.cos(phi), r_out(z) * math.sin(phi), z)) - n_ * (0.14 * r)
        res = bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
        for v in res["verts"]:
            x, y, w = v.co
            zz = w * el * (1.08 if w < 0 else 0.92) if el > 1.0 else w
            v.co = c + t1 * (x * r) + t2 * (zz * r) + n_ * (y * r * 0.52)
    for f in bm.faces:
        f.smooth = True
    me = bpy.data.meshes.new("gotas")
    bm.to_mesh(me)
    bm.free()
    print(f"gotas: {len(puestas)}")
    return me


def hacer_vaso(clave, col, M, mallas, colrb=None):
    s = ESCALAS[clave]
    raiz = objeto("vaso_" + clave, None, col)
    raiz.empty_display_size = 0.05
    raiz.scale = (s, s, s)
    raiz.location.x = POS_X[clave]
    padre = None if clave == "G" else raiz
    v = objeto("vidrio_" + clave, mallas["vidrio"], col, padre)
    if clave == "G":
        v.location = raiz.location
    objeto("vaho_" + clave, mallas["vaho"], col, raiz)
    objeto("gotas_" + clave, mallas["gotas"], col, raiz)
    objeto("logo_" + clave, mallas["logo"], col, raiz)
    return raiz


# --- pitillo -----------------------------------------------------------------------------------------
PIT_R, PIT_LARGO = 0.0032, 0.225


def malla_pitillo():
    bm = bmesh.new()
    segs, n = 40, 46
    anillos = []
    for i in range(n + 1):
        z = PIT_LARGO * i / n
        anillos.append([bm.verts.new((PIT_R * math.cos(2 * math.pi * j / segs), PIT_R * math.sin(2 * math.pi * j / segs), z))
                        for j in range(segs)])
    for a_, b_ in zip(anillos, anillos[1:]):
        for j in range(segs):
            bm.faces.new((a_[j], a_[(j + 1) % segs], b_[(j + 1) % segs], b_[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = True
    me = bpy.data.meshes.new("pitillo")
    bm.to_mesh(me)
    bm.free()
    return me


# --- hielo con física -----------------------------------------------------------------------------------
CAEN = [(0.004, -0.021, 0.174), (-0.006, 0.021, 0.180), (-0.010, -0.021, 0.212), (0.012, 0.021, 0.216)]
FONDO = [(0.010, 0.008, 0.045), (-0.011, -0.009, 0.050), (0.009, -0.012, 0.085), (-0.010, 0.011, 0.088),
         (0.0, 0.0, 0.125), (0.004, -0.004, 0.160), (-0.005, 0.005, 0.200), (0.012, 0.010, 0.240),
         (-0.010, -0.010, 0.280), (0.0, 0.012, 0.320), (0.008, -0.006, 0.360), (-0.006, 0.008, 0.400),
         (0.003, 0.0, 0.440)]
# cubos en primer plano (entre la cámara y el vaso, desenfocados): caen desde fuera de cuadro, golpean un
# deflector invisible (fuera de cuadro) y cruzan girando -> profundidad.  (x, y, z0, z_deflector, inclinación x, y)
FRENTE = [(0.030, -0.33, 0.52, 0.45, 0.6, 0.3), (-0.045, -0.40, 0.60, 0.47, 0.5, 0.4),
          (0.085, -0.30, 0.70, 0.49, 0.4, -0.6), (-0.005, -0.46, 0.80, 0.51, 0.6, -0.3),
          (0.050, -0.52, 0.92, 0.53, 0.5, 0.5)]
ORBITA_SUELTA = [112, 118, 124, 130]     # fotograma en que cada cubo deja de orbitar y cae
ORBITA_DESTINO = [(0.105, 0.035, 0.20), (0.075, 0.10, 0.23), (0.135, -0.025, 0.25), (0.05, 0.14, 0.27)]
ORBITA_INICIO = 54


def _rb(o, tipo, forma, margen=0.0004, masa=0.011, friccion=0.3, rebote=0.2):
    bpy.context.view_layer.objects.active = o
    for x in bpy.context.selected_objects:
        x.select_set(False)
    o.select_set(True)
    bpy.ops.rigidbody.object_add()
    rb = o.rigid_body
    rb.type = tipo
    rb.collision_shape = forma
    rb.use_margin = True
    rb.collision_margin = margen
    rb.friction = friccion
    rb.restitution = rebote
    if tipo == "ACTIVE":
        rb.mass = masa
        rb.linear_damping = 0.08
        rb.angular_damping = 0.12
        rb.use_deactivation = False
    return rb


def orbita(i, f):
    """Posición y giro (cinemáticos) del cubo i que orbita la espiral (tramo 2) hasta soltarse a un lado del
    vaso: al soltarse cae con física al piso crema, rebota y queda junto al vaso G (lejos de M y P)."""
    f1 = ORBITA_SUELTA[i]
    u = min(1.0, max(0.0, (f - ORBITA_INICIO) / (f1 - ORBITA_INICIO)))
    a = math.radians(40 + 90 * i) + 2 * math.pi * 1.1 * u
    R = 0.55 + (0.15 - 0.55) * sale(u / 0.22) if u < 0.22 else 0.15 + 0.01 * math.sin(u * 9 + i)
    z = 0.56 - 0.02 * i + (0.30 - 0.56 + 0.02 * i) * sale(u / 0.7) + 0.012 * math.sin(2 * math.pi * 1.4 * u + i)
    p = Vector((R * math.cos(a), R * math.sin(a), z))
    p = p.lerp(Vector(ORBITA_DESTINO[i]), suave((u - 0.72) / 0.28))
    w = sale(u)    # el giro frena al soltarse (la física no hereda la velocidad)
    rot = Euler((0.4 * i + 2 * math.pi * 0.7 * w, 1.1 * i + 2 * math.pi * 0.45 * w, 0.6 + 2 * math.pi * 0.3 * w))
    return p, rot


def retocar_hielo(o, M, colnucleo, semilla):
    """Fracturas con material claro y un núcleo de burbujas finas (el corazón blanquecino del hielo real)."""
    ch = next(c for c in o.children if c.name.endswith("_burb"))
    me = ch.data
    bm = bmesh.new()
    bm.from_mesh(me)
    visto = set()
    for f in bm.faces:
        if f.index in visto:
            continue
        isla, pila = [], [f]
        visto.add(f.index)
        while pila:
            g = pila.pop()
            isla.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in visto:
                        visto.add(h.index)
                        pila.append(h)
        if len(isla) == 18:          # disco de fractura de latte.py (cono de 16 lados con tapas); las burbujas tienen 80
            for g in isla:
                g.material_index = 1
    bm.to_mesh(me)
    bm.free()
    me.materials.append(M["fractura"])
    rnd = random.Random(semilla * 7 + 1)
    bm = bmesh.new()
    for _ in range(46):
        c = Vector((rnd.gauss(0, 0.22), rnd.gauss(0, 0.22), rnd.gauss(0, 0.16))) * HIELO_LADO
        r = rnd.uniform(0.00022, 0.0006)
        res = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r)
        sc_ = rnd.uniform(1.0, 2.2)
        for v in res["verts"]:
            v.co = Vector((v.co.x, v.co.y, v.co.z * sc_)) + c
    for fc in bm.faces:
        fc.smooth = True
    me2 = bpy.data.meshes.new(o.name + "_nucleo")
    bm.to_mesh(me2)
    bm.free()
    me2.materials.append(M["burbuja"])
    objeto(o.name + "_nucleo", me2, colnucleo, o)


def hacer_hielo_rb(col, colnucleo, M, nombre, semilla):
    """Cubo visible (latte3) colgando de un casco convexo de pocos vértices que es el cuerpo rígido:
    Bullet con el casco de la malla completa (~1.500 vértices) tardaba más de 40 min en hornear."""
    o = L.hacer_hielo(nombre, HIELO_LADO, col, M, semilla=semilla, col_nucleo=colnucleo)
    retocar_hielo(o, M, colnucleo, semilla)
    pts = [v.co.copy() for v in o.data.vertices]
    elegidos = [max(pts, key=lambda q: q.length)]
    dist = [(q - elegidos[0]).length for q in pts]
    for _ in range(47):                      # muestreo por punto más lejano: conserva la silueta
        i = max(range(len(pts)), key=lambda k: dist[k])
        elegidos.append(pts[i])
        dist = [min(dist[k], (pts[k] - pts[i]).length) for k in range(len(pts))]
    bm = bmesh.new()
    vs = [bm.verts.new(q) for q in elegidos]
    bmesh.ops.convex_hull(bm, input=vs)
    me = bpy.data.meshes.new("rb_" + nombre)
    bm.to_mesh(me)
    bm.free()
    rb = objeto("rb_" + nombre, me, bpy.data.collections["fisica"])
    rb.hide_render = True
    rb.display_type = "WIRE"
    o.parent = rb
    return rb


def montar_fisica(colhielo, colnucleo, M, vidrio):
    sc = bpy.context.scene
    if sc.rigidbody_world is None:
        bpy.ops.rigidbody.world_add()
    rw = sc.rigidbody_world
    rw.substeps_per_frame = 30
    rw.solver_iterations = 30
    rw.use_split_impulse = True
    rw.point_cache.frame_start = SF(0)
    rw.point_cache.frame_end = SF(N_FOTOGRAMAS - 1)
    # colisionador del vaso: el mismo perfil con 48 lados (el de 192 lados hacía lento el horneado)
    col_v = objeto("rb_vidrio", malla_vaso(segs=48), bpy.data.collections["fisica"])
    col_v.hide_render = True
    col_v.display_type = "WIRE"
    _rb(col_v, "PASSIVE", "MESH", margen=0.0002, friccion=0.3, rebote=0.3)
    # piso para cubos que reboten fuera
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=1.5)
    me = bpy.data.meshes.new("piso_fisica")
    bm.to_mesh(me)
    bm.free()
    piso = objeto("piso_fisica", me, bpy.data.collections["fisica"])
    piso.hide_render = True
    _rb(piso, "PASSIVE", "BOX", margen=0.0002, friccion=0.5, rebote=0.2)
    # 1) asentar los cubos que ya están en el vaso al empezar
    rnd = random.Random(5)
    fondo = []
    for i, p in enumerate(FONDO):
        o = hacer_hielo_rb(colhielo, colnucleo, M, f"hielo_fondo_{i}", 700 + i)
        o.location = p
        o.rotation_euler = (rnd.uniform(0, 6.28), rnd.uniform(0, 6.28), rnd.uniform(0, 6.28))
        _rb(o, "ACTIVE", "CONVEX_HULL")
        fondo.append(o)
    rw.time_scale = 1.0
    for f in range(SF(0), SF(80)):
        sc.frame_set(f)
    quietos = [o.matrix_world.copy() for o in fondo]
    sc.frame_set(SF(0))
    for o, mw in zip(fondo, quietos):
        o.matrix_world = mw
    rw.time_scale = TS
    # 2) los que caen (en el aire en el fotograma 0)
    for i, p in enumerate(CAEN):
        o = hacer_hielo_rb(colhielo, colnucleo, M, f"hielo_cae_{i}", 800 + i)
        o.location = p
        o.rotation_euler = (rnd.uniform(0, 6.28), rnd.uniform(0, 6.28), rnd.uniform(0, 6.28))
        _rb(o, "ACTIVE", "CONVEX_HULL")
    # 2b) primer plano: deflector invisible + cubo que cae sobre él y sale girando
    colfr = bpy.data.collections["hielo_frente"]
    for i, (x, y, z0, zd, tx, ty) in enumerate(FRENTE):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(0.05, 0.05, 0.006), verts=bm.verts)
        me = bpy.data.meshes.new(f"deflector_{i}")
        bm.to_mesh(me)
        bm.free()
        d = objeto(f"deflector_{i}", me, bpy.data.collections["fisica"])
        d.location = (x + 0.006, y + 0.004, zd)
        d.rotation_euler = (tx, ty, 0.0)
        d.hide_render = True
        _rb(d, "PASSIVE", "BOX", margen=0.0003, friccion=0.2, rebote=0.35)
        o = hacer_hielo_rb(colfr, colnucleo, M, f"hielo_frente_{i}", 950 + i)
        o.location = (x, y, z0)
        o.rotation_euler = (rnd.uniform(0, 6.28), rnd.uniform(0, 6.28), rnd.uniform(0, 6.28))
        _rb(o, "ACTIVE", "CONVEX_HULL", rebote=0.35)
    # 3) los que orbitan la espiral: cinemáticos hasta soltarse
    for i in range(len(ORBITA_SUELTA)):
        o = hacer_hielo_rb(colhielo, colnucleo, M, f"hielo_orbita_{i}", 900 + i)
        _rb(o, "ACTIVE", "CONVEX_HULL")
        o.rigid_body.kinematic = True
        for f in [0] + list(range(ORBITA_INICIO, ORBITA_SUELTA[i] + 1)):
            p, r = orbita(i, f)
            o.location, o.rotation_euler = p, r
            o.keyframe_insert("location", frame=SF(f))
            o.keyframe_insert("rotation_euler", frame=SF(f))
        o.rigid_body.keyframe_insert("kinematic", frame=SF(ORBITA_SUELTA[i]) - 1)
        o.rigid_body.kinematic = False
        o.rigid_body.keyframe_insert("kinematic", frame=SF(ORBITA_SUELTA[i]))
        if o.animation_data and o.animation_data.action:
            for fc in _fcurves(o):
                if "kinematic" in fc.data_path:
                    for k in fc.keyframe_points:
                        k.interpolation = "CONSTANT"
    sc.frame_set(SF(0))


def _fcurves(o):
    act = o.animation_data.action
    if hasattr(act, "fcurves") and len(getattr(act, "fcurves", [])):
        return list(act.fcurves)
    out = []   # acciones por capas (Blender 4.4+)
    for layer in getattr(act, "layers", []):
        for strip in layer.strips:
            for bag in strip.channelbags:
                out += list(bag.fcurves)
    return out


def hornear():
    sc = bpy.context.scene
    t = time.time()
    try:
        bpy.ops.ptcache.bake_all(bake=True)
    except Exception as e:
        print("bake_all:", e)
        for f in range(SF(0), SF(N_FOTOGRAMAS)):
            sc.frame_set(f)
    print(f"HORNEADO: {time.time() - t:.1f} s")
    sc.frame_set(SF(0))


# --- luces, cámara ------------------------------------------------------------------------------------
def luces(col, producto):
    def area(nombre, pos, mira, w, h, energia, solo_producto=True, color=(1.0, 0.985, 0.96)):
        l = bpy.data.lights.new(nombre, "AREA")
        enum(l, "shape", "RECTANGLE")
        l.size, l.size_y = w, h
        l.energy = energia
        l.color = color
        o = objeto(nombre, l, col)
        o.location = pos
        o.rotation_euler = (Vector(mira) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
        if solo_producto:
            o.light_linking.receiver_collection = producto
        return o
    calida, neutra = (1.0, 0.965, 0.92), (1.0, 0.985, 0.97)     # cálido neutro (no naranja)
    area("luz_principal", (-1.15, -1.0, 0.85), (0, 0, 0.16), 1.1, 1.1, 22.0, color=calida)
    area("luz_relleno", (1.3, -0.9, 0.45), (0, 0, 0.14), 1.4, 1.2, 7.0, color=neutra)
    # tiras de contraluz: filos brillantes en el vidrio, el líquido y las gotas de condensación
    area("tira_izq", (-0.50, 0.50, 0.25), (0, 0, 0.16), 0.06, 1.1, 24.0, color=neutra)
    area("tira_der", (0.50, 0.50, 0.25), (0, 0, 0.16), 0.06, 1.1, 24.0, color=calida)
    area("rim_alto", (0.25, 0.45, 0.75), (0, 0, 0.18), 0.5, 0.12, 14.0, color=calida)
    area("chispa", (-0.35, -0.55, 0.30), (0, 0, 0.10), 0.05, 0.05, 1.6, color=neutra)   # brillo puntual en las gotas
    area("luz_cenital", (0.0, -0.1, 1.2), (0, 0, 0.0), 1.0, 1.0, 2.2, solo_producto=False)
    # banderas negras fuera de cuadro: dan el filo oscuro del vidrio grueso (técnica de producto)
    m, nt, b = material("bandera")
    ajustar(b, color=(0.004, 0.004, 0.004, 1), rough=0.9)
    for s in (-1, 1):
        bm = bmesh.new()
        bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5)
        me = bpy.data.meshes.new(f"bandera_{s}")
        bm.to_mesh(me)
        bm.free()
        me.materials.append(m)
        o = objeto(f"bandera_{s}", me, col)
        o.location = (s * 0.40, 0.05, 0.25)
        o.scale = (0.6, 1.3, 1.0)
        o.rotation_euler = (Vector((0, 0, 0.2)) - o.location).to_track_quat("Z", "Y").to_euler()
        o.visible_camera = False
        o.visible_shadow = False
    # techo negro (solo en reflejos/refracción): contraste en las caras de arriba del hielo y el borde del vaso
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5)
    me = bpy.data.meshes.new("techo_negro")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(m)
    o = objeto("techo_negro", me, col)
    o.location = (0.0, 0.25, 0.95)
    o.scale = (0.9, 0.5, 1.0)
    o.rotation_euler = (math.pi, 0, 0)
    o.visible_camera = False
    o.visible_shadow = False
    o.visible_diffuse = False


# (fotograma, x, z de mira, distancia, elevación°)
CAM = {
    "d": dict(lente=85, shift=(-0.14, 0.0), f=4.0, res=(1280, 720), claves=[
        (0, 0.0, 0.137, 1.22, 4.0), (40, 0.0, 0.137, 1.20, 4.0), (72, 0.0, 0.258, 1.76, 6.0),
        (104, 0.0, 0.255, 1.72, 6.0), (126, 0.0, 0.112, 0.98, 6.0), (160, 0.0, 0.108, 0.94, 6.0),
        (168, 0.0, 0.108, 0.94, 6.0), (196, -0.100, 0.112, 1.07, 6.5), (215, -0.100, 0.112, 1.05, 6.5)]),
    "m": dict(lente=85, shift=(0.0, -0.12), f=4.0, res=(720, 1080), claves=[
        (0, 0.0, 0.118, 1.02, 4.0), (40, 0.0, 0.118, 1.00, 4.0), (72, 0.0, 0.261, 1.20, 6.0),
        (104, 0.0, 0.258, 1.18, 6.0), (126, 0.0, 0.096, 0.83, 6.0), (160, 0.0, 0.094, 0.80, 6.0),
        (168, 0.0, 0.094, 0.80, 6.0), (196, -0.087, 0.066, 1.06, 6.5), (215, -0.087, 0.066, 1.04, 6.5)]),
}


def camara(col):
    c = bpy.data.cameras.new("camara")
    c.sensor_width = 36
    c.sensor_fit = "AUTO"
    c.dof.use_dof = True
    c.clip_start = 0.05
    o = objeto("camara", c, col)
    bpy.context.scene.camera = o
    return o


def poner_camara(f, enc):
    cfg = CAM[enc]
    ks = cfg["claves"]
    a = ks[0]
    b = ks[-1]
    for k0, k1 in zip(ks, ks[1:]):
        if k0[0] <= f <= k1[0]:
            a, b = k0, k1
            break
    u = suave2((f - a[0]) / max(1, b[0] - a[0])) if a is not b else 0.0
    x, z, d, e = [a[i] + (b[i] - a[i]) * u for i in (1, 2, 3, 4)]
    o = bpy.data.objects["camara"]
    c = o.data
    mira = Vector((x, 0.0, z))
    el = math.radians(e)
    o.location = mira + Vector((0, -math.cos(el), math.sin(el))) * d
    o.rotation_euler = (mira - o.location).to_track_quat("-Z", "Y").to_euler()
    c.lens = cfg["lente"]
    c.shift_x, c.shift_y = cfg["shift"]
    c.dof.aperture_fstop = cfg["f"]
    c.dof.focus_distance = (Vector((x, -0.025, min(z, 0.13))) - o.location).length
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = cfg["res"]


# --- construcción ---------------------------------------------------------------------------------------
def render_base():
    L.render_ajustes()
    sc = bpy.context.scene
    sc.render.fps = 24
    sc.frame_start, sc.frame_end = SF(0), SF(N_FOTOGRAMAS - 1)
    sc.render.use_motion_blur = True
    sc.render.motion_blur_shutter = 0.5
    sc.cycles.samples = 160
    sc.cycles.adaptive_threshold = 0.012
    sc.render.resolution_x, sc.render.resolution_y = CAM["d"]["res"]


def construir():
    L.limpiar()
    render_base()
    raiz = coleccion("BANNERS")
    est = coleccion("estudio", raiz)
    M = L.materiales()
    materiales_banners(M)
    L.fondo(est, M)
    prod = coleccion("producto", raiz)
    luces(est, prod)
    camara(est)
    vasos = coleccion("vasos", prod)
    nucleo = coleccion("nucleo", prod)            # burbujas del hielo y piso de física
    mallas = {"vidrio": malla_vaso(), "vaho": malla_vaho(), "gotas": malla_gotas(), "logo": malla_logo()}
    mallas["vidrio"].materials.append(M["vidrio"])
    mallas["vaho"].materials.append(M["vaho"])
    mallas["gotas"].materials.append(M["gota"])
    mallas["logo"].materials.append(M["sticker"])
    for clave in ("G", "M", "P"):
        hacer_vaso(clave, vasos, M, mallas)
    # grupo + portafiltro (solo esa parte de la Nuova Simonelli)
    colg = coleccion("grupo", prod)
    Mq = L.materiales_maquina()
    gr = objeto("grupo_raiz", None, colg)
    gr.location = (L.MAQ_GRUPO_X, 0.0, Z_BOQUILLA - L.MAQ_Z_BOQUILLA)
    L.hacer_grupo("izq", Mq, colg, gr)
    bpy.data.objects["portafiltro_izq"].rotation_euler.z = math.radians(PF_GIRO)
    # pitillos (ocultos hasta el tramo 4)
    mp = malla_pitillo()
    mp.materials.append(M["pitillo"])
    for clave in ("G", "M", "P"):
        o = objeto("pitillo_" + clave, mp, vasos, bpy.data.objects["vaso_" + clave])
        sol = o.modifiers.new("grosor", "SOLIDIFY")
        sol.thickness = 0.00045
        o.rotation_mode = "QUATERNION"
    # líquido lleno de M y P (G se arma por fotograma)
    for clave in ("M", "P"):
        o = objeto("latte_" + clave, malla_liquido("latte_" + clave, NIVEL_LLENO), vasos, bpy.data.objects["vaso_" + clave])
        o.data.materials.append(M["latte_final"])
    coleccion("DINAMICO", prod)
    # física del hielo
    colhielo = coleccion("hielo_G", prod)
    coleccion("hielo_frente", prod)
    coleccion("fisica", raiz)
    montar_fisica(colhielo, nucleo, M, bpy.data.objects["vidrio_G"])
    hornear()
    copiar_hielo_mp(vasos, nucleo)
    elegir_pitillo()
    for clave in ("M", "P"):
        o = bpy.data.objects["latte_" + clave]
        b = o.modifiers.new("hielo", "BOOLEAN")
        enum(b, "operation", "DIFFERENCE")
        enum(b, "operand_type", "COLLECTION")
        b.collection = bpy.data.collections["hielo_" + clave]
        enum(b, "solver", "MANIFOLD", "FLOAT")
    for m in bpy.data.materials:          # los que solo usa poner() (espresso, cintas, latte_g) deben guardarse
        m.use_fake_user = True
    bpy.context.scene.frame_set(SF(0))
    return "ok"


def copiar_hielo_mp(vasos, nucleo):
    """M y P llevan el mismo hielo asentado de G (a escala): copias estáticas sin física."""
    sc = bpy.context.scene
    sc.frame_set(SF(N_FOTOGRAMAS - 1))
    dentro = []
    for o in bpy.data.collections["hielo_G"].objects:
        p = o.matrix_world.translation
        if math.hypot(p.x, p.y) < r_in(max(p.z, BASE)) and 0 < p.z < H + 0.01:
            dentro.append((o, o.matrix_world.copy()))
        else:
            print("hielo fuera del vaso:", o.name, tuple(round(c, 3) for c in p))
    sc["hielo_final"] = [list(mw.translation) for _, mw in dentro]
    for clave in ("M", "P"):
        col = coleccion("hielo_" + clave, bpy.data.collections["producto"])
        raiz = bpy.data.objects["vaso_" + clave]
        for o, mw in dentro:
            c = objeto(f"{o.name}_{clave}", o.data, col, raiz)
            c.matrix_basis = mw
            for ch in o.children:
                b = objeto(f"{ch.name}_{clave}", ch.data, nucleo, c)
                b.matrix_basis = ch.matrix_basis.copy()
    sc.frame_set(SF(0))


def elegir_pitillo():
    """Elige el eje del pitillo (coordenadas del vaso) entre el hielo asentado: libre sobre el líquido y dentro del borde."""
    sc = bpy.context.scene
    hielos = [Vector(p) for p in sc["hielo_final"]]
    mejor = None
    for bx in range(-5, 6):
        for by in range(-5, 6):
            B = Vector((bx * 0.004, by * 0.004, BASE + 0.0015))
            if B.xy.length > r_in(BASE) - 0.007:
                continue
            for k in range(16):
                ang = 2 * math.pi * k / 16
                for tilt in (11, 14, 17):
                    t = math.radians(tilt)
                    d = Vector((math.sin(t) * math.cos(ang), math.sin(t) * math.sin(ang), math.cos(t)))
                    sH = (H - B.z) / d.z
                    top = B + d * sH
                    if top.xy.length > r_in(H) - PIT_R - 0.0025:
                        continue
                    hol = 1.0
                    for i in range(14):
                        z = NIVEL_LLENO - 0.03 + 0.06 * i / 13
                        q = B + d * ((z - B.z) / d.z)
                        for h in hielos:
                            hol = min(hol, (q - h).length - 0.0148)
                    # preferencia: inclinado hacia la derecha y el fondo (lejos del logo)
                    puntos = hol + 0.002 * (d.x > 0) + 0.002 * (d.y > 0)
                    if mejor is None or puntos > mejor[0]:
                        mejor = (puntos, B, d, hol)
    _, B, d, hol = mejor
    sc["pit_base"] = list(B)
    sc["pit_dir"] = list(d)
    print(f"pitillo: base {tuple(round(c, 4) for c in B)} dir {tuple(round(c, 3) for c in d)} holgura {hol * 1000:.1f} mm")


# --- pose por fotograma ---------------------------------------------------------------------------------
PIT_CAE = {"P": 174, "M": 184, "G": 194}
DESLIZA = {"M": (162, 184), "P": (166, 190)}


def pose_grupo(f):
    return Z_BOQUILLA - L.MAQ_Z_BOQUILLA + 0.36 * suave((f - 46) / 26)


def pose_vaso_x(clave, f):
    if clave == "G":
        return 0.0
    f0, f1 = DESLIZA[clave]
    return POS_X[clave] - 0.55 * (1 - sale((f - f0) / (f1 - f0)))


def pose_pitillo(clave, f):
    """Desplazamiento a lo largo del eje y cabeceo (rad) del pitillo que cae, rebota y se asienta."""
    f0 = PIT_CAE[clave]
    t = f - f0
    if t < 0:
        return None
    caida = 9.0
    if t < caida:
        u = t / caida
        return 0.42 * (1 - u * u), 0.0
    v = t - caida
    off = 0.007 * math.exp(-v / 3.0) * abs(math.sin(v * 0.75))
    cab = math.radians(3.5) * math.exp(-v / 5.0) * math.sin(v * 0.9)
    return off, cab


def _key3(o, f, fn, ruta):
    """Fija la pose en f-1, f, f+1 (desenfoque de movimiento) con fn(f) -> aplica."""
    for ff in (f - 1, f, f + 1):
        fn(ff)
        o.keyframe_insert(ruta, frame=SF(ff))
    fn(f)


def _limpiar_dinamico():
    col = bpy.data.collections["DINAMICO"]
    for o in list(col.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for bloque in (bpy.data.meshes, bpy.data.curves):
        for d in list(bloque):
            if d.users == 0:
                bloque.remove(d)
    return col


def nivel_g(f):
    if f <= 50:
        return 0.0195 + 0.016 * suave(f / 50)
    if f < 112:
        return 0.0355
    return 0.0355 + (NIVEL_LLENO - 0.0355) * suave2((f - 112) / 44)


def _rayo_abajo(x, y, z0, excluir=()):
    sc = bpy.context.scene
    dg = bpy.context.evaluated_depsgraph_get()
    o = Vector((x, y, z0))
    for _ in range(8):
        hit, loc, nrm, idx, ob, _m = sc.ray_cast(dg, o, Vector((0, 0, -1)))
        if not hit:
            return None
        if loc.z < H + 0.004 and ob.name.startswith(("hielo", "rb_hielo")) or ob.name in ("vidrio_G", "rb_vidrio"):
            return loc.z
        o = loc + Vector((0, 0, -1e-4))
    return None


# --- líquidos animados (topología fija -> desenfoque de movimiento por deformación) ------------------------
MB = 0.25          # medio obturador (0,5 de fotograma)


def _tubo(centros, radios, seg, marcos=None, ovalo=1.0):
    """Malla de tubo a lo largo de 'centros' (topología fija: len(centros)*seg vértices + 2 tapas)."""
    n = len(centros)
    ts = [(centros[min(i + 1, n - 1)] - centros[max(i - 1, 0)]) for i in range(n)]
    ts = [t.normalized() if t.length > 1e-9 else Vector((0, 0, -1)) for t in ts]
    if marcos is None:
        ref = Vector((1, 0, 0)) if abs(ts[0].x) < 0.9 else Vector((0, 1, 0))
        nn = (ref - ts[0] * ref.dot(ts[0])).normalized()
        marcos = []
        for i in range(n):
            nn = (nn - ts[i] * nn.dot(ts[i]))
            nn = nn.normalized() if nn.length > 1e-9 else Vector((1, 0, 0))
            marcos.append((nn, ts[i].cross(nn)))
    co, fa, uv = [], [], []
    for i in range(n):
        a_, b_ = marcos[i]
        for k in range(seg):
            ang = 2 * math.pi * k / seg
            co.append(centros[i] + (a_ * math.cos(ang) + b_ * math.sin(ang) * ovalo) * radios[i])
    for i in range(n - 1):
        for k in range(seg):
            k2 = (k + 1) % seg
            fa.append((i * seg + k, i * seg + k2, (i + 1) * seg + k2, (i + 1) * seg + k))
            uv.append([(k / seg, i), ((k + 1) / seg, i), ((k + 1) / seg, i + 1), (k / seg, i + 1)])
    fa.append(tuple(range(seg - 1, -1, -1)))
    uv.append([(0.5, 0)] * seg)
    fa.append(tuple((n - 1) * seg + k for k in range(seg)))
    uv.append([(0.5, n - 1)] * seg)
    return co, fa, uv


def _esfera(centro, r, eje=None, estira=1.0, sub=1):
    """Gota (icosfera) estirada a lo largo de 'eje'. Devuelve coords y caras locales (índices desde 0)."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    rot = Vector((0, 0, 1)).rotation_difference(eje).to_matrix() if eje is not None and eje.length > 1e-9 else Matrix.Identity(3)
    co = [centro + rot @ Vector((v.co.x * r / math.sqrt(estira), v.co.y * r / math.sqrt(estira), v.co.z * r * estira))
          for v in bm.verts]
    fa = [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    return co, fa


def _juntar(partes):
    co, fa, uv = [], [], []
    for c, f, u in partes:
        base = len(co)
        co += c
        fa += [tuple(i + base for i in x) for x in f]
        uv += u if u is not None else [[(0.0, 0.0)] * len(x) for x in f]
    return co, fa, uv


def malla_mb(nombre, gen, f, col, mat, solidificar=0.0):
    """Crea la malla en f y le añade dos claves de forma (f-0,25 y f+0,25) animadas: Cycles desenfoca la deformación."""
    r0 = gen(f)
    if r0 is None:
        return None
    co, fa, uv = r0
    if not fa:
        return None
    me = bpy.data.meshes.new(nombre)
    me.from_pydata([tuple(c) for c in co], [], fa)
    lay = me.uv_layers.new(name="UVMap")
    plano = [c for cara in uv for p in cara for c in p]
    lay.data.foreach_set("uv", plano)
    me.shade_smooth()
    me.materials.append(mat)
    o = objeto(nombre, me, col)
    if solidificar:
        s_ = o.modifiers.new("grosor", "SOLIDIFY")
        s_.thickness = solidificar
    o.shape_key_add(name="Basis", from_mix=False)
    for nom, dt in (("antes", -MB), ("despues", MB)):
        r = gen(f + dt)
        c = r[0] if r is not None and len(r[0]) == len(co) else co
        sk = o.shape_key_add(name=nom, from_mix=False)
        sk.data.foreach_set("co", [x for v in c for x in v])
        for fr, val in ((SF(f) + dt, 1.0), (SF(f), 0.0), (SF(f) - dt, 0.0)):
            sk.value = val
            sk.keyframe_insert("value", frame=fr)
        sk.value = 0.0
    return o


# hilos de espresso ---------------------------------------------------------------------------------------
def gen_chorro(i, sx, xy, z_bot):
    def gen(t):
        z_sp = pose_grupo(t) + L.MAQ_Z_BOQUILLA
        if t >= 44:
            tt = (t - 44) / 24 * TS
            z_top = Z_BOQUILLA + 0.0005 - (0.55 * tt + 4.9 * tt * tt)
            z_top = min(z_top, z_sp)
        else:
            z_top = z_sp + 0.0005
        if z_top < z_bot + 0.0005:
            z_top = z_bot + 0.0005
        n = 60
        cs, rs = [], []
        for k in range(n):
            u = k / (n - 1)
            z = z_top + (z_bot - z_top) * u
            caida = max(0.0, Z_BOQUILLA - z)
            kk = min(1.0, caida / 0.03)
            ang = caida * 140 + t * 0.5 + i * 2.0
            w = 0.00028 * kk * math.cos(ang) + 0.00015 * noise.noise(Vector((caida * 40, t * 0.15, i * 7.0)))
            w2 = 0.00028 * kk * math.sin(ang)
            cs.append(Vector((xy[0] + w, xy[1] + w2, z)))
            corto = min(1.0, (z_top - z_bot) / 0.004)
            rs.append(0.0021 * corto * (1.0 - 0.36 * min(1.0, caida / 0.12) ** 0.6) *
                      (1.0 + 0.07 * math.sin(caida * 190 + t * 0.4 + i)))
        return _tubo(cs, rs, 14)
    return gen


def chorros(col, M, f):
    """Dos hilos de espresso de las boquillas al hielo o al café; al irse el portafiltro, el hilo se corta y cae."""
    pf = bpy.data.objects["portafiltro_izq"]
    nivel = nivel_g(f)
    for i, sx in enumerate((-1, 1)):
        p = pf.matrix_world @ Vector((sx * L.SEP_BOQUILLA, 0.0, L.MAQ_Z_BOQUILLA))
        zh = _rayo_abajo(p.x, p.y, p.z - 0.001)
        z_bot = max(nivel, zh if zh is not None else nivel)
        g = gen_chorro(i, sx, (p.x, p.y), z_bot)
        malla_mb(f"chorro_{i}", g, f, col, M["hilo"])


# cuerda de café y leche -----------------------------------------------------------------------------
ESP_Z0 = 0.50
N_CUERDA, SEG_CUERDA = 420, 28


def camino(s, t, z_imp):
    """Centro de la cuerda: baja enroscada (~2 vueltas), se cierra hacia la boca y cae al vaso como un chorro."""
    a = math.radians(200) + 2 * math.pi * 2.0 * s + 0.045 * (t - ORBITA_INICIO)
    R = (0.112 - 0.012 * suave(s / 0.4)) * (1 - suave((s - 0.5) / 0.45))
    z = ESP_Z0 + (z_imp - ESP_Z0) * (0.85 * s + 0.15 * s * s)
    return Vector((R * math.cos(a), R * math.sin(a), z))


def tramo_espiral(t):
    """(s_cola, s_cabeza) visibles de la espiral en el instante t."""
    if t < 56 or t > 152:
        return None
    sh = min(1.0, ((t - 56) / 60) ** 0.85)
    st = 0.0 if t < 126 else suave((t - 126) / 26)
    if sh - st < 0.004:
        return None
    return st, sh


def _cuerda_geo(t, z_imp):
    tr = tramo_espiral(t)
    if tr is None:
        return None
    st, sh = tr
    N = N_CUERDA
    ss = [st + (sh - st) * i / (N - 1) for i in range(N)]
    cs = [camino(s, t, z_imp) for s in ss]
    ts = [(cs[min(i + 1, N - 1)] - cs[max(i - 1, 0)]).normalized() for i in range(N)]
    n0 = Vector((0, 0, 1)).cross(ts[0])
    n0 = n0.normalized() if n0.length > 1e-6 else Vector((1, 0, 0))
    marcos, nn = [], n0
    for i in range(N):
        nn = (nn - ts[i] * nn.dot(ts[i])).normalized()
        phi = 2 * math.pi * 1.2 * ss[i] + 0.10 * (t - 56)       # la cuerda gira sobre sí misma (marmolado)
        b = ts[i].cross(nn)
        marcos.append((nn * math.cos(phi) + b * math.sin(phi), -nn * math.sin(phi) + b * math.cos(phi)))
    rs = []
    for i, s in enumerate(ss):
        r = 0.0088 * (1 - 0.48 * suave((s - 0.55) / 0.45)) * (1 + 0.07 * math.sin(s * 21 + t * 0.07))
        if sh < 0.999 and s > sh - 0.03:                         # cabeza redondeada
            r *= math.sqrt(max(0.0, 1 - ((s - (sh - 0.03)) / 0.03) ** 2)) * 0.85 + 0.15
        if st > 0.0 and s < st + 0.08:                          # la cola se adelgaza a un hilo
            r *= 0.12 + 0.88 * suave((s - st) / 0.08)
        rs.append(r)
    return ss, cs, marcos, rs


def gen_cuerda(z_imp):
    def gen(t):
        g = _cuerda_geo(t, z_imp)
        if g is None:
            return None
        ss, cs, marcos, rs = g
        # ondulación de superficie (líquido vivo)
        co, fa, uv = _tubo(cs, rs, SEG_CUERDA, marcos, ovalo=0.86)
        largo = [0.0]
        for i in range(1, len(cs)):
            largo.append(largo[-1] + (cs[i] - cs[i - 1]).length)
        for i in range(len(cs)):
            for k in range(SEG_CUERDA):
                j = i * SEG_CUERDA + k
                d = co[j] - cs[i]
                co[j] = co[j] + d * (0.09 * noise.noise(co[j] * 140 + Vector((0, 0, t * 0.05))))
        uv = [[(u, largo[min(int(v), len(largo) - 1)]) for (u, v) in cara] for cara in uv]
        return co, fa, uv
    return gen


def gen_ramales(z_imp):
    """Hilos secundarios que se desprenden de la cuerda (cada uno termina en una gota) y gotas sueltas."""
    S_RAM = [0.22, 0.36, 0.48, 0.60, 0.70]
    rnd = random.Random(31)
    GOTAS = [(rnd.uniform(0.08, 0.78), rnd.random(), rnd.uniform(0.0011, 0.0024), 1 if g % 2 else -1) for g in range(16)]

    def gen(t):
        g = _cuerda_geo(t, z_imp)
        partes = []
        for k, s0 in enumerate(S_RAM):
            vivo = g is not None and g[0][0] + 0.04 < s0 < g[0][-1] - 0.04
            if vivo:
                ss, cs, marcos, rs = g
                j = min(range(len(ss)), key=lambda q: abs(ss[q] - s0))
                c, (ax, bx), r = cs[j], marcos[j], rs[j]
                sale_ = (ax * math.cos(k * 1.7) + bx * math.sin(k * 1.7)).normalized()
                fase = (t * 0.03 + k * 0.29) % 1.0
                Lr = 0.006 + 0.030 * fase
                n = 12
                pts = [c + sale_ * (r * 0.8 + Lr * u) + Vector((0, 0, -0.5 * Lr * u * u)) for u in [q / (n - 1) for q in range(n)]]
                rad = [r * 0.30 * (1 - 0.75 * (q / (n - 1))) * (1.0 + 1.4 * max(0.0, (q - n + 3) / 2)) for q in range(n)]
            else:
                pts = [Vector((0, 0, z_imp))] * 12
                rad = [1e-6] * 12
            partes.append(_tubo(pts, rad, 8))
        for (s0, fase0, r, lado) in GOTAS:
            vivo = g is not None and g[0][0] + 0.03 < s0 < g[0][-1] - 0.03
            if vivo:
                ss, cs, marcos, rs = g
                j = min(range(len(ss)), key=lambda q: abs(ss[q] - s0))
                c, (ax, bx), rc = cs[j], marcos[j], rs[j]
                fase = (t * 0.035 + fase0) % 1.0
                d = (ax * lado).normalized()
                p = c + d * (rc + 0.002 + 0.024 * fase) + Vector((0, 0, -0.012 * fase * fase))
                co, fa = _esfera(p, r * (1 - 0.4 * fase), d, 1.0 + 0.8 * (1 - fase))
            else:
                co, fa = _esfera(Vector((0, 0, z_imp)), 1e-6)
            partes.append((co, fa, None))
        return _juntar(partes)
    return gen


# corona de la salpicadura ------------------------------------------------------------------------------
F_IMPACTO = 116


def gen_corona(z_imp):
    """Corona: lámina que se abre y sube desde el punto de impacto con puntas (dedos) y gotas en las puntas;
    después se desploma. Topología fija."""
    NT, NH, DEDOS = 96, 9, 11
    rnd = random.Random(5)
    fases = [rnd.uniform(0, 6.28) for _ in range(DEDOS)]
    angs = [2 * math.pi * (d + rnd.uniform(-0.3, 0.3)) / DEDOS for d in range(DEDOS)]
    altos = [rnd.uniform(0.25, 0.9) for _ in range(DEDOS)]
    anchos = [rnd.uniform(0.10, 0.20) for _ in range(DEDOS)]

    def dedo_en(th):
        m = 0.0
        for a_, h_, w_ in zip(angs, altos, anchos):
            d = math.atan2(math.sin(th - a_), math.cos(th - a_))
            m = max(m, h_ * math.exp(-(d / w_) ** 2))
        return m

    def estado(t):
        tc = t - F_IMPACTO
        if tc < 0 or tc > 22:
            return None
        rb = 0.003 + 0.012 * sale(tc / 11)
        alto = 0.015 * (math.sin(math.pi * min(tc / 22, 1.0)) ** 0.6)
        return tc, rb, alto

    def gen(t):
        e = estado(t)
        partes = []
        co, fa, uv = [], [], []
        if e is None:
            co = [Vector((0, 0, z_imp))] * (NT * NH)
        else:
            tc, rb, alto = e
            for j in range(NH):
                h = j / (NH - 1)
                for k in range(NT):
                    th = 2 * math.pi * k / NT
                    dedo = dedo_en(th)
                    hh = alto * h * (1 + dedo * h) * (1 + 0.25 * noise.noise(Vector((th * 2, 0.3, t * 0.05))))
                    r = rb * (1 + 0.5 * h * h) + 0.0014 * noise.noise(Vector((th * 3, h * 4, t * 0.1)))
                    co.append(Vector((r * math.cos(th), r * math.sin(th), z_imp + hh)))
        for j in range(NH - 1):
            for k in range(NT):
                k2 = (k + 1) % NT
                fa.append((j * NT + k, j * NT + k2, (j + 1) * NT + k2, (j + 1) * NT + k))
                uv.append([(0, 0)] * 4)
        partes.append((co, fa, uv))
        # gotas en las puntas: se desprenden y vuelan (balística en cámara lenta)
        for d in range(DEDOS):
            th = angs[d]
            if e is None:
                c, fa_ = _esfera(Vector((0, 0, z_imp)), 1e-6)
            else:
                tc, rb, alto = e
                punta = Vector(((rb * 1.5) * math.cos(th), (rb * 1.5) * math.sin(th), z_imp + alto * (1 + altos[d]) * 1.02))
                r = 0.0011 + 0.0006 * math.sin(fases[d])
                if tc > 7:
                    tt = (tc - 7) / 24 * TS
                    v = Vector((0.18 * math.cos(th), 0.18 * math.sin(th), 0.35 + 0.1 * math.sin(fases[d])))
                    rb7 = (0.003 + 0.012 * sale(7 / 11)) * 1.5
                    p0 = Vector((rb7 * math.cos(th), rb7 * math.sin(th),
                                 z_imp + 0.015 * math.sin(math.pi * 7 / 22) ** 0.6 * (1 + altos[d]) * 1.02))
                    punta = p0 + v * tt + Vector((0, 0, -4.905 * tt * tt))
                    vel = v + Vector((0, 0, -9.81 * tt))
                    if punta.xy.length > r_in(min(max(punta.z, BASE), H)) - r and punta.z < H:
                        punta = Vector((0, 0, z_imp)); r = 1e-6
                    c, fa_ = _esfera(punta, r, vel.normalized(), 1.0 + min(1.5, vel.length * 2.5))
                else:
                    c, fa_ = _esfera(punta, r * (0.4 + 0.6 * min(1.0, tc / 7)))
            partes.append((c, fa_, None))
        return _juntar(partes)
    return gen, estado


def gen_salpicadura(z_imp):
    """Gotas que saltan donde el chorro golpea el hielo (balística en cámara lenta). Topología fija."""
    rnd = random.Random(77)
    G = []
    for i in range(80):
        G.append((rnd.uniform(118, 146), rnd.uniform(0.30, 0.80), rnd.uniform(0.02, 0.16), rnd.uniform(0, 2 * math.pi),
                  rnd.uniform(0.0005, 0.0015) * (1.0 if rnd.random() > 0.15 else 1.4)))

    def gen(t):
        partes = []
        p0 = Vector((0.0, 0.0, z_imp + 0.002))
        for (nace, vz, vh, ang, r) in G:
            tt = (t - nace) / 24 * TS
            ok = tt > 0
            if ok:
                v = Vector((vh * math.cos(ang), vh * math.sin(ang), vz))
                p = p0 + v * tt + Vector((0, 0, -4.905 * tt * tt))
                vel = v + Vector((0, 0, -9.81 * tt))
                if (p.z < p0.z - 0.004 and vel.z < 0) or (p.xy.length > r_in(min(max(p.z, BASE), H)) - r and p.z < H):
                    ok = False
            if ok:
                c, fa = _esfera(p, r, vel.normalized(), 1.0 + min(2.0, vel.length * 2.6))
            else:
                c, fa = _esfera(p0, 1e-6)
            partes.append((c, fa, None))
        return _juntar(partes)
    return gen


def liquidos(col, M, f, z_imp, z_cor):
    if tramo_espiral(f) is not None:
        malla_mb("cuerda", gen_cuerda(z_imp), f, col, M["marmol"])
        malla_mb("ramales", gen_ramales(z_imp), f, col, M["marmol"])
    gc, est = gen_corona(z_cor)
    if est(f) is not None:
        malla_mb("corona", gc, f, col, M["gota_latte"], solidificar=0.0008)
    if 118 <= f <= 158:
        malla_mb("salpicadura", gen_salpicadura(z_cor), f, col, M["gota_latte"])


def poner(f, enc):
    """Deja la escena en el fotograma f de la historia (0-215), encuadre 'd' (16:9) o 'm' (2:3)."""
    sc = bpy.context.scene
    sc.frame_set(SF(f))
    Mn = bpy.data.materials
    M = {"espresso": Mn["espresso"], "hilo": Mn["espresso_hilo"], "marmol": Mn["marmol"], "gota_latte": Mn["gota_latte"], "cinta_cafe": Mn["cinta_cafe"], "leche": Mn["leche"],
         "latte_g": Mn["latte_g"]}
    col = _limpiar_dinamico()
    poner_camara(f, enc)
    # grupo: sale por arriba al empezar el tramo 2
    gr = bpy.data.objects["grupo_raiz"]
    _key3(gr, f, lambda ff: setattr(gr.location, "z", pose_grupo(ff)), "location")
    vis_grupo = f < 76
    for o in [gr] + list(gr.children_recursive):
        o.hide_render = not vis_grupo
    # vasos M y P: entran deslizando en el tramo 4
    for clave in ("M", "P"):
        r = bpy.data.objects["vaso_" + clave]
        si = f >= DESLIZA[clave][0]
        for o in [r] + list(r.children_recursive):
            o.hide_render = not si
        if si:
            _key3(r, f, lambda ff, r=r, clave=clave: setattr(r.location, "x", pose_vaso_x(clave, ff)), "location")
    # pitillos
    B = Vector(sc["pit_base"])
    d = Vector(sc["pit_dir"])
    q0 = Vector((0, 0, 1)).rotation_difference(d)
    eje_cab = d.cross(Vector((0, 0, 1))).normalized()
    for clave in ("G", "M", "P"):
        o = bpy.data.objects["pitillo_" + clave]
        pose = pose_pitillo(clave, f)
        o.hide_render = pose is None
        if pose is None:
            continue

        def aplicar(ff, o=o, clave=clave):
            pp = pose_pitillo(clave, ff) or (0.42, 0.0)
            off, cab = pp
            o.location = B + d * off
            o.rotation_quaternion = Quaternion(eje_cab, cab) @ q0
        for ff in (f - 1, f, f + 1):
            aplicar(ff)
            o.keyframe_insert("location", frame=SF(ff))
            o.keyframe_insert("rotation_quaternion", frame=SF(ff))
        aplicar(f)
    bpy.context.view_layer.update()
    # chorros de espresso (antes del líquido: el rayo busca el hielo)
    if f < 66:
        chorros(col, M, f)
    # líquido del vaso G
    nivel = nivel_g(f)
    liq = objeto("liquido_G", malla_liquido("liquido_G", nivel), col)
    if f < 114:
        liq.data.materials.append(M["espresso"])
    else:
        paleta(M["latte_g"], (f - 114) / 42, nivel)
        liq.data.materials.append(M["latte_g"])
    b = liq.modifiers.new("hielo", "BOOLEAN")
    enum(b, "operation", "DIFFERENCE")
    enum(b, "operand_type", "COLLECTION")
    b.collection = bpy.data.collections["hielo_G"]
    enum(b, "solver", "MANIFOLD", "FLOAT")
    # espiral y salpicadura: golpean lo más alto del hielo en el centro
    if 54 <= f <= 158:
        # el chorro golpea la parte alta del montón de hielo (ahí se abre la corona, a la vista)
        tops = [o.matrix_world.translation.z + 0.010 for o in bpy.data.collections["hielo_G"].objects
                if o.matrix_world.translation.xy.length < 0.018 and o.matrix_world.translation.z < H]
        z_imp = max([nivel] + tops)
        todos = [o.matrix_world.translation.z + 0.010 for o in bpy.data.collections["hielo_G"].objects
                 if o.matrix_world.translation.xy.length < r_in(H) and o.matrix_world.translation.z < H]
        z_cor = max([z_imp] + [z - 0.006 for z in todos])
        liquidos(col, M, f, z_imp, z_cor)
    bpy.context.view_layer.update()


# --- render ----------------------------------------------------------------------------------------------
CALIDAD = {"final": dict(spp=160, umbral=0.012, rebotes=24, pct=100),
           "animatic": dict(spp=20, umbral=0.05, rebotes=12, pct=50)}


def render_fotograma(f, enc, calidad, salida, pct=None, spp=None):
    sc = bpy.context.scene
    t0 = time.time()
    poner(f, enc)
    q = CALIDAD[calidad]
    cy = sc.cycles
    cy.samples = spp or q["spp"]
    cy.adaptive_threshold = q["umbral"]
    cy.transmission_bounces = cy.max_bounces = q["rebotes"]
    sc.render.resolution_percentage = pct or q["pct"]
    os.makedirs(salida, exist_ok=True)
    ruta = os.path.join(salida, f"f-{f:03d}.png")
    sc.render.filepath = ruta
    t1 = time.time()
    bpy.ops.render.render(write_still=True)
    t2 = time.time()
    linea = f"f {f:3d} [{enc}/{calidad}] pose {t1 - t0:.1f} s, render {t2 - t1:.1f} s -> {ruta}"
    print("RENDER", linea)
    with open(os.path.join(salida, "tiempos.log"), "a") as fh:
        fh.write(linea + "\n")
    return t2 - t1


def _abrir():
    if os.path.abspath(bpy.data.filepath or "") != os.path.abspath(BLEND):
        bpy.ops.wm.open_mainfile(filepath=BLEND)


def _arg(args, clave, n=1, defecto=None):
    if clave not in args:
        return defecto
    j = args.index(clave)
    return args[j + 1] if n == 1 else args[j + 1:j + 1 + n]


def rango(a, b, enc, calidad, salida, extra, forzar=False):
    """Un proceso de Blender por fotograma (Metal se cae en el tercer render de una sesión)."""
    t = time.time()
    for f in range(a, b + 1):
        ruta = os.path.join(salida, f"f-{f:03d}.png")
        if os.path.exists(ruta) and not forzar:
            continue
        cmd = [bpy.app.binary_path, "-b", BLEND, "--python", os.path.abspath(__file__), "--",
               "--frame", str(f), "--encuadre", enc, "--calidad", calidad, "--salida", salida] + extra
        for intento in range(3):
            r = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
            if r.returncode == 0 and os.path.exists(ruta):
                break
            print(f"f {f}: falló (intento {intento + 1})\n" + r.stdout[-1500:])
        for ln in r.stdout.splitlines():
            if ln.startswith("RENDER"):
                print(ln, flush=True)
    print(f"RANGO {a}-{b} [{enc}] {time.time() - t:.0f} s")


if __name__ == "__main__" and "--" in sys.argv:
    args = sys.argv[sys.argv.index("--") + 1:]
    L.activar_gpu()
    if "--construir" in args:
        t = time.time()
        construir()
        os.makedirs(CACHE, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=BLEND)
        print(f"CONSTRUIDO en {time.time() - t:.0f} s -> {BLEND}")
    enc = _arg(args, "--encuadre", defecto="d")
    calidad = _arg(args, "--calidad", defecto="final")
    pct = spp = None
    extra = []
    if "--prueba" in args:
        pct, spp = [int(x) for x in _arg(args, "--prueba", 2)]
        extra = ["--prueba", str(pct), str(spp)]
    if "--animatic" in args:
        salida = os.path.abspath(_arg(args, "--salida", defecto=os.path.join(CRUDO, "animatic")))
        rango(0, N_FOTOGRAMAS - 1, "d", "animatic", salida, extra, "--forzar" in args)
    elif "--rango" in args:
        a, b = [int(x) for x in _arg(args, "--rango", 2)]
        salida = os.path.abspath(_arg(args, "--salida", defecto=os.path.join(CRUDO, enc)))
        rango(a, b, enc, calidad, salida, extra, "--forzar" in args)
    elif "--frame" in args:
        _abrir()
        L.activar_gpu()
        salida = os.path.abspath(_arg(args, "--salida", defecto=os.path.join(CRUDO, enc)))
        render_fotograma(int(_arg(args, "--frame")), enc, calidad, salida, pct, spp)
