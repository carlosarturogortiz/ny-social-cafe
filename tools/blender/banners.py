"""Home de NY Workcafe: animación continua de los 4 banners (secuencia de fotogramas guiada por el scroll).

Fondo TRANSPARENTE (película transparente + vidrio transparente + suelo receptor de sombras): la página pone el crema y
los títulos gigantes detrás del lienzo; el vidrio deja ver las letras, la sombra de contacto va en el alfa.

Historia (fotogramas 0-215 a 24 fps, cámara lenta x4):
  01 El ritual      0-53    el grupo + portafiltro arriba, ladeado y cortado por el borde (GRUPO_T1: solo boquillas, cesta y
                            el arranque del maneral); el vaso G flota inclinado (~15°) bajo él, con un leve vaivén,
                            y dos hilos de espresso caen dentro; 3 cubos caen al café (sobre 3 que ya estaban) y 5 cruzan
                            en primer plano, desenfocados (cuerpos rígidos; el vaso es un colisionador cinemático que se mueve).
  02 Café y leche   54-107  el portafiltro sale por arriba; el vaso deriva hacia la zona del título y baja; una cuerda de
                            café y leche entra desde la izquierda, se enrosca alrededor del vaso (hélice) y entra por la
                            boca; cuatro cubos orbitan (cinemáticos).
  03 El espacio     108-161 la cola de la cuerda entra y salpica (corona); el vaso se llena de latte en capas, se endereza,
                            baja y se posa en una mesa imaginaria (toca en T_C, se mece amortiguado); la sombra de contacto
                            crece; los cubos que orbitaban caen a la mesa junto al vaso.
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
BASE = 0.022                  # fondo macizo (grueso: refracta el fondo)
FILETE = 0.003
ESCALAS = {"G": 1.0, "M": 0.885, "P": 0.78}
POS_X = {"G": 0.0, "M": -0.0955, "P": -0.182}      # P, M, G de izquierda a derecha
HIELO_LADO = 0.028
NIVEL_LLENO = 0.120
NIVEL_CAFE = (0.064, 0.080)   # espresso en el vaso durante el tramo 1 (sube con los hilos) y hasta que entra la cuerda
FLOTA = 0.030                 # al llenarse el vaso el hielo sube (flota) y asoma sobre el latte
F_FLOTA = (144, 170)
LOGO_Z, LOGO_ANCHO = 0.079, 0.054

# --- grupo + portafiltro -------------------------------------------------------------------------------
Z_BOQUILLA = 0.340            # punta de las boquillas (el vaso flota debajo, alto: luego baja a la mesa)
PF_GIRO = -35.0               # el maneral apunta adelante-izquierda (se lee el mango)
PF_GIRO_M = -10.0             # m: el maneral mira casi a la cámara (no cruza el título gigante)
# Tramo 01 (dueño 2026-12-11: "la manopla ... no se vea completa sino parcialmente"): el grupo entra desde el borde de
# arriba, más alto (dz) y ladeado (inclina: gira alrededor del centro de las boquillas, en el plano de la cámara; > 0 sube
# el lado izquierdo, donde va el maneral), así el cuadro corta el maneral y se ven las boquillas, el fondo de la cesta y
# el arranque del mango. Los hilos siguen cayendo en vertical desde cada boquilla. Mientras el grupo sube y sale
# (GRUPO_SUELTA) la pose vuelve a la de siempre: ya en 53 (la clave de desenfoque de 54) y desde 54 todo es idéntico (el
# tramo 02 no se re-renderiza).
GRUPO_T1 = {"d": dict(dz=0.008, inclina=16.0), "m": dict(dz=0.018, inclina=18.0)}
GRUPO_SUELTA = (46, 53)

# --- vuelo del vaso G (flota inclinado, baja y se posa) ---------------------------------------------------
# El vaso G se mueve como un sólido: matriz pose_vaso(t). Sus coordenadas locales son las de siempre (fondo en el
# origen, eje Z); el hielo es física con el vaso como colisionador cinemático; líquido, cuerda y salpicaduras se arman
# en coordenadas del vaso y se llevan al mundo. Al final (t >= T_C) queda derecho en el origen: el tramo 04 no cambia.
PIV = H / 2                   # el vaso gira alrededor de su centro
R_APOYO = 0.0300              # radio del aro de apoyo del fondo (toca la mesa con un punto de este aro)
T_C = 148                     # fotograma en que toca la mesa imaginaria
BOCA0 = Vector((-0.012, 0.0, Z_BOQUILLA - 0.068))     # centro de la boca en el fotograma 0 (los hilos caen dentro)
# (f, bx, by, h, inclinación lateral°, hacia la cámara°, giro propio°): bx, by = centro del fondo; h = altura del punto
# más bajo del fondo sobre la mesa. Inclinación negativa: la boca se inclina a la izquierda. "boca" = se calcula para
# que el centro de la boca quede en BOCA0 + (dx, dy, dz).
VUELO = [
    (0, "boca", (0.0, 0.0, 0.0), -15.0, 6.0, 0.0),
    (30, "boca", (-0.002, 0.0, -0.010), -15.5, 6.0, -4.0),
    (54, "boca", (-0.020, 0.004, -0.032), -16.0, 5.0, -10.0),
    (82, -0.100, 0.012, 0.085, -11.0, 4.0, -26.0),
    (108, -0.066, 0.008, 0.062, -8.0, 3.0, -20.0),
    (130, -0.020, 0.002, 0.026, -5.0, 1.5, -6.0),
    (T_C, 0.0, 0.0, 0.0, -2.6, 0.8, 0.0),
]
ASIENTA = dict(periodo=10.0, tau=6.0, bote=0.0007)     # vaivén amortiguado sobre el canto del fondo al posarse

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


def hermite(claves, t, i):
    """Interpolación cúbica (Catmull-Rom no uniforme) del campo i de claves [(f, ...)]: velocidad continua en las
    claves (un vaso que flota no se detiene en cada clave). Los extremos usan la pendiente de un lado."""
    ts = [k[0] for k in claves]
    if t <= ts[0]:
        return claves[0][i]
    if t >= ts[-1]:
        return claves[-1][i]
    j = max(q for q in range(len(ts) - 1) if ts[q] <= t)

    def m(q):
        a_, b_ = max(q - 1, 0), min(q + 1, len(ts) - 1)
        return (claves[b_][i] - claves[a_][i]) / (ts[b_] - ts[a_])
    t0, t1 = ts[j], ts[j + 1]
    dt = t1 - t0
    u = (t - t0) / dt
    p0, p1 = claves[j][i], claves[j + 1][i]
    return ((2 * u ** 3 - 3 * u ** 2 + 1) * p0 + (u ** 3 - 2 * u ** 2 + u) * dt * m(j) +
            (-2 * u ** 3 + 3 * u ** 2) * p1 + (u ** 3 - u ** 2) * dt * m(j + 1))


def _rot(a, b, sp):
    """Inclinación lateral a (eje Y; negativa = boca a la izquierda), hacia la cámara b (eje X), giro propio sp (eje Z)."""
    return (Matrix.Rotation(math.radians(a), 3, "Y") @ Matrix.Rotation(math.radians(b), 3, "X") @
            Matrix.Rotation(math.radians(sp), 3, "Z"))


def _bajo(R):
    """Altura (negativa) del punto más bajo del aro de apoyo respecto del centro del fondo."""
    return -R_APOYO * math.hypot(R[2][0], R[2][1])


def _matriz(bx, by, h, a, b, sp):
    R = _rot(a, b, sp)
    return Matrix.Translation((bx, by, h - _bajo(R))) @ R.to_4x4()


def _vuelo():
    """VUELO con las claves 'boca' resueltas a (f, bx, by, h, a, b, sp)."""
    out = []
    for k in VUELO:
        if k[1] == "boca":
            f, _, d, a, b, sp = k
            R = _rot(a, b, sp)
            base = BOCA0 + Vector(d) - R @ Vector((0, 0, H))
            out.append((f, base.x, base.y, base.z + _bajo(R), a, b, sp))
        else:
            out.append(k)
    return out


_POSE = {}


def pose_vaso(t):
    """Matriz de mundo del vaso G en el instante t (fotograma de la historia, admite fracciones)."""
    t = round(t, 4)
    if t in _POSE:
        return _POSE[t]
    V = _vuelo()
    if t < T_C:
        bx, by, h, a, b, sp = [hermite(V, t, i) for i in range(1, 7)]
        w = 1.0 - suave((t - 96) / 40)                       # vaivén de flotación (se apaga antes de posarse)
        h += 0.0028 * math.sin(2 * math.pi * t / 40) * w
        a += 1.1 * math.sin(2 * math.pi * t / 52 + 0.7) * w
        b += 0.8 * math.sin(2 * math.pi * t / 46 + 2.0) * w
        bx += 0.0018 * math.sin(2 * math.pi * t / 58 + 1.3) * w
        h = max(h, 0.0)
        M = _matriz(bx, by, h, a, b, sp)
    else:
        # posado: se mece sobre el canto del fondo (oscilador amortiguado desde la inclinación y la velocidad con que
        # llega) y da un bote mínimo; el centro del fondo no se mueve
        u = t - T_C
        w_ = 2 * math.pi / ASIENTA["periodo"]
        z_ = 1.0 / ASIENTA["tau"]
        _, bx, by, _, a0, b0, sp = V[-1]
        va = (hermite(V, T_C, 4) - hermite(V, T_C - 1, 4))
        vb = (hermite(V, T_C, 5) - hermite(V, T_C - 1, 5))
        e = math.exp(-z_ * u)
        a = e * (a0 * math.cos(w_ * u) + (va + z_ * a0) / w_ * math.sin(w_ * u))
        b = e * (b0 * math.cos(w_ * u) + (vb + z_ * b0) / w_ * math.sin(w_ * u))
        h = ASIENTA["bote"] * max(0.0, math.sin(math.pi * u / 6)) * (u < 6)
        M = _matriz(bx, by, h, a, b, sp)
    _POSE[t] = M
    return M


def a_mundo(t, p):
    return pose_vaso(t) @ Vector(p)


def a_local(t, p):
    return pose_vaso(t).inverted() @ Vector(p)


_OLA = {}
OLA = dict(periodo=24.0, amort=0.45, escala=0.30, tope=6.0)   # vaivén propio del líquido (fotogramas), cuánto sigue a la
                                                              # aceleración (un anuncio: más calmo que la física) y tope°


def normal_liquido(t):
    """Normal (mundo) de la superficie del líquido del vaso G: sigue la gravedad efectiva (g menos la aceleración del
    vaso, a escala de la cámara lenta) con un retardo oscilante amortiguado: el café se mece cuando el vaso acelera, gira
    o se posa."""
    if not _OLA:
        paso = 0.25
        w = 2 * math.pi / OLA["periodo"]
        z = OLA["amort"]
        th = Vector((0.0, 0.0))
        vel = Vector((0.0, 0.0))
        k = 1.0 / (24.0 / TS) ** 2           # (fotograma)^-2 -> s^-2 reales: la física corre a TS
        tt = -24.0
        while tt <= N_FOTOGRAMAS + 2:
            p = [pose_vaso(tt + d) @ Vector((0, 0, PIV)) for d in (-1, 0, 1)]
            acc = (p[2] - 2 * p[1] + p[0]) / k
            obj = Vector((math.atan2(acc.x, 9.81 + acc.z), math.atan2(acc.y, 9.81 + acc.z))) * OLA["escala"]
            vel += (w * w * (obj - th) - 2 * z * w * vel) * paso
            th += vel * paso
            _OLA[round(tt, 2)] = th.copy()
            tt += paso
    t4 = math.floor(t * 4) / 4
    a_ = _OLA.get(round(t4, 2), Vector((0, 0)))
    b_ = _OLA.get(round(t4 + 0.25, 2), a_)
    th = a_.lerp(b_, (t - t4) / 0.25)
    tope = math.radians(OLA["tope"])
    tx, ty = max(-tope, min(tope, th.x)), max(-tope, min(tope, th.y))
    return Vector((math.tan(tx), math.tan(ty), 1.0)).normalized()


def normal_local(t):
    return (pose_vaso(t).to_3x3().transposed() @ normal_liquido(t)).normalized()


def z_sup(t, nivel, x, y):
    """Altura local de la superficie del líquido en (x, y) local: plano por (0, 0, nivel) con la normal del líquido."""
    n = normal_local(t)
    return nivel - (n.x * x + n.y * y) / n.z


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


VAHO = (0.012, 0.11)  # cobertura del vaho (mín, máx en parches): sobre las letras más oscuras se leía como parches lechosos
                      # (antes 0,06-0,42 y luego 0,03-0,24)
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
    mr.inputs["To Min"].default_value, mr.inputs["To Max"].default_value = VAHO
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
    M["caustica_clara"] = mat_caustica("caustica_clara", (1.0, 0.97, 0.9, 1), (1.0, 0.93, 0.8, 1), 0.10)
    M["caustica_ambar"] = mat_caustica("caustica_ambar", (1.0, 0.72, 0.42, 1), (1.0, 0.82, 0.6, 1), 0.08)
    # corona: lámina fina de latte con el borde translúcido (UV.y = altura relativa)
    m, nt, b = material("corona")
    ajustar(b, color=lin("#9a7656"), rough=0.03, ior=1.36, coat=0.5, coat_rough=0.02, sss=0.12, sss_escala=0.0012,
            sss_radio=(1.0, 0.8, 0.6), trans=0.08, spec=0.6)
    uvn = nt.nodes.new("ShaderNodeUVMap")
    sp = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(uvn.outputs["UV"], sp.inputs[0])
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = 0.5, 1.0
    mr.inputs["To Min"].default_value, mr.inputs["To Max"].default_value = 0.0, 0.35
    nt.links.new(sp.outputs["Y"], mr.inputs["Value"])
    mx = nt.nodes.new("ShaderNodeMixShader")
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    nt.links.new(mr.outputs["Result"], mx.inputs["Fac"])
    nt.links.new(b.outputs[0], mx.inputs[1])
    nt.links.new(tr.outputs[0], mx.inputs[2])
    _shadow_mix(m, mx.outputs[0], 0.5)
    M["corona"] = m
    # pitillo con anillos por UV (la malla está en coordenadas de mundo)
    m = M["pitillo"].copy()
    m.name = "pitillo_uv"
    nt = m.node_tree
    tc = next(n for n in nt.nodes if n.type == "TEX_COORD")
    sp = next(n for n in nt.nodes if n.bl_idname == "ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["UV"], sp.inputs[0])
    lk = next(l for l in nt.links if l.from_socket == sp.outputs["Z"])
    dest = lk.to_socket
    nt.links.remove(lk)
    nt.links.new(sp.outputs["Y"], dest)
    M["pitillo_uv"] = m
    # fondo: degradado suave de luz (el vidrio grueso refracta algo más que un crema plano)
    ntf = M["fondo"].node_tree
    bf = nodo(M["fondo"], "BSDF_PRINCIPLED")
    lkf = next(l for l in ntf.links if l.to_socket == bf.inputs["Emission Strength"])
    tcf = ntf.nodes.new("ShaderNodeTexCoord")
    dv = ntf.nodes.new("ShaderNodeVectorMath")
    dv.operation = "DISTANCE"
    dv.inputs[1].default_value = (0.05, 0.75, 0.30)
    ntf.links.new(tcf.outputs["Object"], dv.inputs[0])
    gr = ntf.nodes.new("ShaderNodeMapRange")
    gr.inputs["From Min"].default_value, gr.inputs["From Max"].default_value = 0.3, 1.5
    gr.inputs["To Min"].default_value, gr.inputs["To Max"].default_value = 1.10, 0.86
    ntf.links.new(dv.outputs["Value"], gr.inputs["Value"])
    mulf = ntf.nodes.new("ShaderNodeMath")
    mulf.operation = "MULTIPLY"
    ntf.links.new(lkf.from_socket, mulf.inputs[0])
    ntf.links.new(gr.outputs["Result"], mulf.inputs[1])
    ntf.links.new(mulf.outputs[0], bf.inputs["Emission Strength"])
    M["latte_g"] = mat_latte("latte_g")
    M["espresso_vaso"] = mat_espresso("espresso_vaso")
    M["latte_final"] = mat_latte("latte_final")
    paleta(M["latte_final"], 1.0, NIVEL_LLENO)
    return M


LATTE_VISTA = 0.10    # fracción de rayos de cámara/transmisión que atraviesan el latte (se entrevé el hielo; con fondo
                      # transparente también deja pasar algo de la página: menos que antes, 0,16)
PAL_FINAL = ["#eee5d6", "#e6d8c4", "#cdb294", "#a8835f", "#7d5233", "#55301a", "#5e361e"]
POS_FINAL = [0.0, 0.24, 0.42, 0.58, 0.72, 0.88, 1.0]
# el café recién servido (= espresso_vaso): café rico, más oscuro abajo, y la crema tostada bajo la superficie
PAL_INICIO = ["#341a0d", "#3c1f10", "#462614", "#512d18", "#5d361e", "#7a5232", "#9a7350"]
POS_INICIO = [0.0, 0.25, 0.50, 0.72, 0.87, 0.95, 1.0]
ESPRESSO_VISTA = 0.05   # como LATTE_VISTA, para el espresso: casi opaco (más se leía aguado)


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
    mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = -0.75, 0.75
    val = op("ADD", val, op("MULTIPLY", op("SUBTRACT", ruido(op("MULTIPLY", V, 60.0), op("MULTIPLY", U, 9.0), 1.0, 8.0), 0.5), 0.9))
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
    """Latte en capas por altura (coordenadas del objeto, o de un vacío derecho que sigue al vaso G: las capas quedan
    horizontales aunque el vaso se incline) con vetas; deja entrever el hielo sumergido."""
    m, nt, b = material(nombre)
    ajustar(b, rough=0.10, sss=0.25, sss_escala=0.004, ior=1.36, sss_radio=(1.0, 0.75, 0.55))
    tc = nt.nodes.new("ShaderNodeTexCoord")
    tc.name = "coords"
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
    mul.inputs[1].default_value = LATTE_VISTA
    nt.links.new(vis.outputs[0], mul.inputs[0])
    mx = nt.nodes.new("ShaderNodeMixShader")
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    nt.links.new(mul.outputs[0], mx.inputs["Fac"])
    nt.links.new(b.outputs[0], mx.inputs[1])
    nt.links.new(tr.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], out.inputs["Surface"])
    return m


def mat_espresso(nombre):
    """Espresso dentro del vaso G (tramos 01-02). Con el vidrio transparente un líquido que solo absorbe salía casi negro
    (la luz que lo cruza va al alfa sin su tinte): aquí es café opaco con subsuperficie rojiza (la luz entra y vuelve a
    salir: brilla ámbar en los bordes y bajo los brillos) y la crema tostada bajo la superficie. Mismas capas por altura
    que el latte (PAL_INICIO, coordenadas del vacío derecho), así el paso al latte en F_LLENA no salta."""
    m = mat_latte(nombre)
    nt = m.node_tree
    b = nodo(m, "BSDF_PRINCIPLED")
    ajustar(b, rough=0.05, coat=0.4, coat_rough=0.03, sss=0.35, sss_escala=0.004, sss_radio=(1.0, 0.55, 0.30),
            spec=0.55, ior=1.34)
    vista = next(n for n in nt.nodes if n.type == "MATH" and n.operation == "MULTIPLY"
                 and abs(n.inputs[1].default_value - LATTE_VISTA) < 1e-6)
    vista.inputs[1].default_value = ESPRESSO_VISTA
    paleta(m, 0.0, NIVEL_CAFE[0])
    nt.nodes["vetas"].inputs["To Min"].default_value = -0.025
    nt.nodes["vetas"].inputs["To Max"].default_value = 0.025
    return m


def nivel_ref(t, nivel):
    """Altura del líquido del vaso G (en su centro) en coordenadas del vacío derecho ref_latte_G: con el vaso inclinado
    es algo menor que 'nivel' (coordenadas del vaso); así la crema y la capa de arriba quedan justo bajo la superficie."""
    o = a_mundo(t, (0, 0, 0))
    return z_liquido_mundo(t, nivel, o.x, o.y) - o.z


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
    v = 0.06 + 0.06 * suave(p) + 0.08 * math.sin(math.pi * min(1.0, p))   # el café se desangra en la leche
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
    # regueros: una gota grande que baja dejando una estela fina de agua (lentes cada vez menores hacia arriba)
    rnd2 = random.Random(semilla + 3)
    for _ in range(7):
        phi = rnd2.uniform(-math.pi, math.pi)
        if abs(phi + math.pi / 2) * R1 < LOGO_ANCHO * 0.6:
            phi += 1.2
        z0 = rnd2.uniform(0.02, 0.07)
        largo = rnd2.uniform(0.025, 0.06)
        n_ = 26
        for q in range(n_):
            u = q / (n_ - 1)
            z = z0 + largo * u
            r = 0.0024 * (1 - u) ** 0.5 if q == 0 else 0.00085 * (1 - 0.6 * u) + 0.0002
            ph = phi + 0.0015 * math.sin(u * 9) / r_out(z)
            n_v = Vector((math.cos(ph), math.sin(ph), -pend)).normalized()
            t1 = Vector((-math.sin(ph), math.cos(ph), 0.0))
            t2 = n_v.cross(t1).normalized()
            if t2.z < 0:
                t2 = -t2
            c = Vector((r_out(z) * math.cos(ph), r_out(z) * math.sin(ph), z)) - n_v * (0.12 * r)
            el = 1.5 if q == 0 else 1.8
            res = bmesh.ops.create_icosphere(bm, subdivisions=2 if q == 0 else 1, radius=1.0)
            for v in res["verts"]:
                x, y, w = v.co
                v.co = c + t1 * (x * r) + t2 * (w * r * el) + n_v * (y * r * (0.5 if q == 0 else 0.3))
    for f in bm.faces:
        f.smooth = True
    me = bpy.data.meshes.new("gotas")
    bm.to_mesh(me)
    bm.free()
    print(f"gotas: {len(puestas)}")
    return me


def malla_caustica():
    """Plano en el piso detrás del vaso (lejos de la luz principal) donde se dibuja la luz concentrada por el vidrio."""
    bm = bmesh.new()
    bm.loops.layers.uv.new("UVMap")
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5, calc_uvs=True)
    for v in bm.verts:
        v.co = Vector((v.co.x * 0.075, v.co.y * 0.105, 0.0))
    me = bpy.data.meshes.new("caustica")
    bm.to_mesh(me)
    bm.free()
    ang = math.atan2(1.0, 1.15)            # dirección opuesta a la luz principal (-1,15, -1)
    me.transform(Matrix.Translation((0.030 * math.cos(ang), 0.030 * math.sin(ang), 0.0003)) @
                 Matrix.Rotation(ang - math.pi / 2, 4, "Z") @ Matrix.Translation((0, 0.022, 0)))
    return me


def mat_caustica(nombre, centro_col, borde_col, fuerza):
    """Elipse de luz con un filo brillante y franjas de color (dispersión del vidrio grueso) y moteado interior."""
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type != "OUTPUT_MATERIAL":
            nt.nodes.remove(n)
    out = nodo(m, "OUTPUT_MATERIAL")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (2.0, 2.0, 1.0)
    nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])

    def op(tipo, a, b_=None):
        n = nt.nodes.new("ShaderNodeMath")
        n.operation = tipo
        for i, v in enumerate((a, b_)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                nt.links.new(v, n.inputs[i])
        return n.outputs[0]
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    sub = nt.nodes.new("ShaderNodeVectorMath")
    sub.operation = "SUBTRACT"
    sub.inputs[1].default_value = (1.0, 1.0, 0.0)
    nt.links.new(mp.outputs["Vector"], sub.inputs[0])
    nt.links.new(sub.outputs[0], sep.inputs[0])
    dist = op("SQRT", op("ADD", op("POWER", sep.outputs["X"], 2.0), op("POWER", sep.outputs["Y"], 2.0)))
    ru = nt.nodes.new("ShaderNodeTexNoise")
    ru.inputs["Scale"].default_value = 2.5
    ru.inputs["Detail"].default_value = 3.0
    nt.links.new(sub.outputs[0], ru.inputs["Vector"])
    d2 = op("ADD", dist, op("MULTIPLY", op("SUBTRACT", ru.outputs["Fac"], 0.5), 0.35))

    def anillo(r0, w):
        return op("EXPONENT", op("MULTIPLY", op("POWER", op("DIVIDE", op("SUBTRACT", d2, r0), w), 2.0), -1.0))
    filo_az = anillo(0.80, 0.05)
    filo_na = anillo(0.88, 0.06)
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = 0.85, 0.55
    nt.links.new(d2, mr.inputs["Value"])
    moteado = op("MULTIPLY", mr.outputs["Result"], op("MULTIPLY", ru.outputs["Fac"], 0.55))

    def emis(col, fuerza_in):
        e = nt.nodes.new("ShaderNodeEmission")
        e.inputs["Color"].default_value = col
        nt.links.new(fuerza_in, e.inputs["Strength"])
        return e.outputs[0]
    e1 = emis((0.75, 0.85, 1.0, 1), op("MULTIPLY", filo_az, fuerza * 0.6))
    e2 = emis(borde_col, op("MULTIPLY", filo_na, fuerza))
    e3 = emis(centro_col, op("MULTIPLY", moteado, fuerza * 0.7))
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    a1 = nt.nodes.new("ShaderNodeAddShader")
    a2 = nt.nodes.new("ShaderNodeAddShader")
    a3 = nt.nodes.new("ShaderNodeAddShader")
    nt.links.new(tr.outputs[0], a1.inputs[0])
    nt.links.new(e1, a1.inputs[1])
    nt.links.new(a1.outputs[0], a2.inputs[0])
    nt.links.new(e2, a2.inputs[1])
    nt.links.new(a2.outputs[0], a3.inputs[0])
    nt.links.new(e3, a3.inputs[1])
    nt.links.new(a3.outputs[0], out.inputs["Surface"])
    return m


def hacer_vaso(clave, col, M, mallas, colrb=None):
    s = ESCALAS[clave]
    raiz = objeto("vaso_" + clave, None, col)
    raiz.empty_display_size = 0.05
    raiz.scale = (s, s, s)
    raiz.location.x = POS_X[clave]
    objeto("vidrio_" + clave, mallas["vidrio"], col, raiz)       # G también cuelga de su raíz: el vaso vuela
    objeto("vaho_" + clave, mallas["vaho"], col, raiz)
    objeto("gotas_" + clave, mallas["gotas"], col, raiz)
    objeto("logo_" + clave, mallas["logo"], col, raiz)
    # (la cáustica falsa sobre el piso crema ya no va: con fondo transparente solo se puede oscurecer la página)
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
# cubos que caen en el tramo 1: (dx, dy, dz) sobre el centro de la boca en el fotograma 0 (mundo)
CAEN = [(0.004, -0.020, 0.022), (-0.006, 0.022, 0.040), (0.010, -0.020, 0.072)]
FONDO = [(0.008, 0.006, 0.06), (-0.008, -0.006, 0.10), (0.0, 0.004, 0.14)]     # coordenadas del vaso
# primer plano (mundo): cruzan la zona del título, delante de todo y desenfocados
FRENTE = [(-0.090, -0.20, 0.62, 0.55, 0.6, 0.3), (-0.165, -0.24, 0.70, 0.57, 0.5, 0.4),
          (-0.035, -0.18, 0.80, 0.59, 0.4, -0.6), (-0.125, -0.28, 0.90, 0.61, 0.6, -0.3),
          (-0.070, -0.31, 1.02, 0.63, 0.5, 0.5)]
F_FRENTE_FUERA = 64
ORBITA_SUELTA = [112, 116, 120, 124]     # fotograma en que cada cubo deja de orbitar y cae a la mesa
ORBITA_DESTINO = [(0.105, 0.035, 0.20), (0.075, 0.10, 0.23), (0.135, -0.025, 0.25), (0.05, 0.14, 0.27)]   # mundo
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
    """Posición y giro (cinemáticos) del cubo i que orbita alrededor del vaso con la cuerda (tramo 2; coordenadas del
    vaso, que se mueve) hasta soltarse a un lado: cae con física a la mesa imaginaria, rebota y queda junto al sitio
    donde se posa el vaso G (lejos de M y P)."""
    f1 = ORBITA_SUELTA[i]
    u = min(1.0, max(0.0, (f - ORBITA_INICIO) / (f1 - ORBITA_INICIO)))
    a = math.radians(40 + 90 * i) + 2 * math.pi * 1.0 * u
    R = 0.45 + (0.125 - 0.45) * sale(u / 0.25) if u < 0.25 else 0.125 + 0.012 * math.sin(u * 9 + i)
    z = 0.40 - 0.02 * i + (0.10 + 0.03 * i - 0.40 + 0.02 * i) * sale(u / 0.7) + 0.012 * math.sin(2 * math.pi * 1.4 * u + i)
    p = a_mundo(f, (R * math.cos(a), R * math.sin(a), z))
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
    col_v.rigid_body.kinematic = True          # se mueve con el vuelo (las claves se ponen tras asentar el fondo)
    col_v.matrix_world = pose_vaso(0)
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
        o.location = a_mundo(0, p)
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
    animar_vaso(col_v)
    # 2) los que caen (en el aire en el fotograma 0, sobre la boca)
    for i, p in enumerate(CAEN):
        o = hacer_hielo_rb(colhielo, colnucleo, M, f"hielo_cae_{i}", 800 + i)
        o.location = BOCA0 + Vector(p)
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


def animar_vaso(*obs):
    """Claves de la pose del vaso G en cada fotograma (y uno antes y después: desenfoque de movimiento)."""
    for o in obs:
        o.rotation_mode = "XYZ"
        prev = None
        for f in range(-1, N_FOTOGRAMAS + 1):
            loc, rot, _ = pose_vaso(f).decompose()
            e = rot.to_euler("XYZ", prev) if prev is not None else rot.to_euler("XYZ")
            o.location, o.rotation_euler = loc, e
            prev = e
            o.keyframe_insert("location", frame=SF(f))
            o.keyframe_insert("rotation_euler", frame=SF(f))
        for fc in _fcurves(o):
            for k in fc.keyframe_points:
                k.interpolation = "LINEAR"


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
    bpy.ops.ptcache.bake_all(bake=True)   # si falla, que falle: una caché sin hornear simula distinto por fotograma
    rw = sc.rigidbody_world
    assert rw is not None and rw.point_cache.is_baked, "la caché de cuerpos rígidos no quedó horneada"
    print(f"HORNEADO: {time.time() - t:.1f} s")
    sc.frame_set(SF(0))


# --- luces, cámara ------------------------------------------------------------------------------------
def suelo_receptor(col, M):
    """Mesa imaginaria: plano que solo recoge sombras (shadow catcher). No se ve; su sombra queda en el alfa."""
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5)
    for v in bm.verts:
        v.co = Vector((v.co.x * 2.4, v.co.y * 1.08 - 0.06, 0.0))      # y de -0,60 a 0,48: no pasa de donde el ciclorama sube
    me = bpy.data.meshes.new("suelo_receptor")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(M["fondo"])
    o = objeto("suelo_receptor", me, col)
    o.location.z = 0.00008
    o.is_shadow_catcher = True
    o.visible_glossy = False
    o.visible_transmission = SOMBRA_RECEPTOR_VIDRIO
    return o


def luces(col, producto, receptor=None):
    def area(nombre, pos, mira, w, h, energia, solo_producto=True, color=(1.0, 0.985, 0.96), receptor_=None):
        l = bpy.data.lights.new(nombre, "AREA")
        enum(l, "shape", "RECTANGLE")
        l.size, l.size_y = w, h
        l.energy = energia
        l.color = color
        o = objeto(nombre, l, col)
        o.location = pos
        o.rotation_euler = (Vector(mira) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
        if receptor_ is not None:
            o.light_linking.receiver_collection = receptor_
        elif solo_producto:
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
    if receptor is not None:
        # solo para la mesa imaginaria: la sombra de contacto (arriba, suave) y una sombra hacia atrás-derecha que
        # coincide con la luz principal (adelante-izquierda). No iluminan el producto.
        area("sombra_contacto", (0.0, -0.06, 0.65), (0, 0, 0), SOMBRA["contacto"][0], SOMBRA["contacto"][0],
             SOMBRA["contacto"][1], receptor_=receptor)
        area("sombra_clave", (-0.55, -0.32, 0.30), (0, 0, 0), SOMBRA["clave"][0], SOMBRA["clave"][0],
             SOMBRA["clave"][1], receptor_=receptor)
        area("sombra_ambiente", (0.0, 0.05, 0.75), (0, 0, 0), SOMBRA["ambiente"][0], SOMBRA["ambiente"][0],
             SOMBRA["ambiente"][1], receptor_=receptor)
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


SOMBRA = {"contacto": (0.35, 5.0), "ambiente": (1.20, 4.0), "clave": (0.35, 6.0)}   # (lado m, W) de las luces que solo
# ven la mesa: la de contacto (pequeña, arriba) oscurece bajo el vaso; la clave, baja desde adelante-izquierda (como la
# principal), tira la sombra hacia atrás-derecha, donde se ve junto al fondo del vaso con la cámara casi a ras de la mesa
# Sombra en la mesa según la altura del fondo del vaso G (SOMBRA_CERCA, m): las luces de contacto y clave del receptor
# van de SOMBRA_VUELO (vaso alto) a 1 (en la mesa); la ambiente (muy grande: sombra tenue y difusa) no cambia. En m la
# sombra del vaso que flota casi no existe: caería bajo la UI pequeña de abajo.
SOMBRA_VUELO = {"d": 0.55, "m": 0.0}
SOMBRA_CERCA = {"d": 0.07, "m": 0.045}
# Sombra de contacto que se lee con la cámara casi a ras de la mesa: un disco plano en la mesa (solo cámara y
# transmisión: también se ve a través del vidrio) con caída suave tipo oclusión alrededor del fondo, algo corrida hacia
# atrás-derecha (la luz principal viene de adelante-izquierda). Aparece en los últimos 'cerca' m de la bajada, se
# aprieta y oscurece al tocar; M y P la llevan siempre (entran deslizando sobre la mesa).
SOMBRA_DECAL = dict(opacidad=0.62, cerca=0.05, radio=0.0300, caida=0.0110, abre=0.55, corre=(0.004, 0.010),
                    color="#1c110a", lado=0.10)
SOMBRA_CUBO = dict(opacidad=0.30, cerca=0.03, radio=0.010, caida=0.0045, lado=0.04)   # bajo los cubos que caen a la mesa
SOMBRA_RECEPTOR_VIDRIO = False  # True: el receptor también se ve a través del vidrio (más lento; los discos ya se ven)


def altura_fondo(t):
    """Altura sobre la mesa del punto más bajo del aro de apoyo del vaso G."""
    M = pose_vaso(t)
    return M.translation.z + _bajo(M.to_3x3())


def sombra_mesa(f, enc):
    """Luces del receptor y disco de sombra de contacto del vaso G en el fotograma f."""
    h = altura_fondo(f)
    c = 1.0 - suave(h / SOMBRA_CERCA[enc])
    k = SOMBRA_VUELO[enc] + (1.0 - SOMBRA_VUELO[enc]) * c
    for clave in ("contacto", "clave"):
        bpy.data.lights["sombra_" + clave].energy = SOMBRA[clave][1] * k
    dc = bpy.data.objects.get("sombra_decal_G")
    if dc is not None:
        _key3(dc, f, lambda ff: setattr(dc, "location", (a_mundo(ff, (0, 0, 0)).x, a_mundo(ff, (0, 0, 0)).y, 0.00015)),
              "location")
        nt = dc.active_material.node_tree
        nt.nodes["opacidad"].outputs[0].default_value = SOMBRA_DECAL["opacidad"] * (1.0 - suave(h / SOMBRA_DECAL["cerca"]))
        nt.nodes["caida"].outputs[0].default_value = SOMBRA_DECAL["caida"] + SOMBRA_DECAL["abre"] * h
    return c


def _mat_decal(nombre, radio, caida, opacidad, corre, lado):
    """Negro cálido con alfa = opacidad * exp(-(r - radio) / caida) (r desde el centro corrido 'corre'), sin borde en
    'lado'. Los nodos 'opacidad' y 'caida' se cambian por fotograma."""
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type != "OUTPUT_MATERIAL":
            nt.nodes.remove(n)

    def val(nom, v):
        n = nt.nodes.new("ShaderNodeValue")
        n.name = n.label = nom
        n.outputs[0].default_value = v
        return n.outputs[0]

    def op(tipo, a, b_):
        n = nt.nodes.new("ShaderNodeMath")
        n.operation = tipo
        for k, v in enumerate((a, b_)):
            if isinstance(v, (int, float)):
                n.inputs[k].default_value = v
            else:
                nt.links.new(v, n.inputs[k])
        return n.outputs[0]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sub = nt.nodes.new("ShaderNodeVectorMath")
    sub.operation = "SUBTRACT"
    sub.inputs[1].default_value = (corre[0], corre[1], 0.0)
    nt.links.new(tc.outputs["Object"], sub.inputs[0])
    ln = nt.nodes.new("ShaderNodeVectorMath")
    ln.operation = "LENGTH"
    nt.links.new(sub.outputs[0], ln.inputs[0])
    r = ln.outputs["Value"]
    x = op("MAXIMUM", op("DIVIDE", op("SUBTRACT", r, radio), val("caida", caida)), 0.0)
    a = op("MULTIPLY", op("EXPONENT", op("MULTIPLY", x, -1.0), 0.0), val("opacidad", opacidad))
    a = op("MULTIPLY", a, op("SUBTRACT", 1.0, op("POWER", op("MINIMUM", op("DIVIDE", r, lado), 1.0), 6.0)))
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = lin(SOMBRA_DECAL["color"])
    em.inputs["Strength"].default_value = 1.0
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    mx = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(op("MAXIMUM", a, 0.0), mx.inputs["Fac"])
    nt.links.new(tr.outputs[0], mx.inputs[1])
    nt.links.new(em.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], nodo(m, "OUTPUT_MATERIAL").inputs["Surface"])
    return m


def _disco(nombre, lado, mat, col, padre=None):
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, cap_ends=True, segments=96, radius=lado)
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    o = objeto(nombre, me, col, padre)
    o.location.z = 0.00015
    o.visible_diffuse = o.visible_glossy = o.visible_shadow = o.visible_volume_scatter = False
    o.visible_camera = o.visible_transmission = True
    return o


def sombra_decal(col):
    """Discos de sombra de contacto (ver SOMBRA_DECAL) bajo G, M y P, y uno pequeño bajo cada cubo que cae a la mesa."""
    D = SOMBRA_DECAL
    for clave in ("G", "M", "P"):
        m = _mat_decal("sombra_decal_" + clave, D["radio"], D["caida"], D["opacidad"], D["corre"], D["lado"])
        _disco("sombra_decal_" + clave, D["lado"], m, col, None if clave == "G" else bpy.data.objects["vaso_" + clave])
    C = SOMBRA_CUBO
    for i in range(len(ORBITA_SUELTA)):
        m = _mat_decal(f"sombra_decal_cubo_{i}", C["radio"], C["caida"], 0.0, (0.002, 0.004), C["lado"])
        _disco(f"sombra_decal_cubo_{i}", C["lado"], m, col)


def sombra_cubos(f):
    """Los discos de los cubos de la órbita siguen al cubo (x, y) y se oscurecen al acercarse a la mesa."""
    C = SOMBRA_CUBO
    for i in range(len(ORBITA_SUELTA)):
        dc = bpy.data.objects.get(f"sombra_decal_cubo_{i}")
        cubo = bpy.data.objects.get(f"hielo_orbita_{i}")
        if dc is None or cubo is None:
            continue
        mw = cubo.matrix_world
        pts = [mw @ Vector(c) for c in cubo.bound_box]
        zmin = min(p.z for p in pts)
        cen = sum(pts, Vector()) / 8
        dc.location = (cen.x, cen.y, 0.00015)
        vis = f >= ORBITA_SUELTA[i] and not cubo.hide_render
        op_ = C["opacidad"] * (1.0 - suave(zmin / C["cerca"])) if vis else 0.0
        dc.hide_render = op_ <= 0.002
        dc.active_material.node_tree.nodes["opacidad"].outputs[0].default_value = op_


TRANSP_RUGOSIDAD = 0.16    # hasta esta rugosidad el vidrio/hielo es "transparente" (alfa); más rugoso (vaho, escarcha) tapa
# (fotograma, x, z de mira, distancia, elevación°, shift x, shift y). Tramos 01-03: la cámara casi quieta y el vaso
# cruza el cuadro (baja y pasa por la zona del título, a la izquierda/centro en d y por el centro en m); 04 igual que
# antes (los tres vasos a la derecha en d, arriba en m).
CAM = {
    "d": dict(lente=85, f=4.0, res=(1280, 720), claves=[
        (0, -0.005, 0.236, 1.46, 4.0, -0.12, 0.0), (44, -0.010, 0.230, 1.45, 4.0, -0.12, 0.0),
        (82, -0.030, 0.196, 1.42, 4.5, -0.12, 0.0), (112, -0.020, 0.164, 1.32, 5.0, -0.12, 0.0),
        (136, -0.006, 0.130, 1.18, 5.5, -0.12, 0.0), (161, 0.0, 0.112, 1.10, 6.0, -0.13, 0.0),
        (170, 0.0, 0.110, 1.08, 6.0, -0.14, 0.0), (196, -0.100, 0.112, 1.07, 6.5, -0.14, 0.0),
        (215, -0.100, 0.112, 1.05, 6.5, -0.14, 0.0)]),
    # m (2:3): en la página el título gigante ocupa el tercio de arriba y el texto pequeño empieza hacia la mitad
    # (03: justo bajo el título). En 01-03 la cámara se aleja (~0,7-0,8) y sube la acción a la derecha: en 01 el grupo
    # queda casi todo sobre el borde de arriba (solo tapa el pie de la primera línea) y el maneral mira a la cámara
    # (PF_GIRO_M); el vaso no baja al texto pequeño en ningún reposo (medido en la página a 390x844 y 360x740).
    "m": dict(lente=85, f=4.0, res=(720, 1080), claves=[
        (0, 0.000, 0.238, 1.575, 4.0, -0.079, -0.22), (44, -0.004, 0.232, 1.5625, 4.0, -0.079, -0.22),
        (82, -0.060, 0.190, 1.706, 4.5, -0.246, -0.103), (112, -0.045, 0.158, 1.70, 5.0, -0.19, -0.20),
        (136, -0.012, 0.122, 1.726, 5.5, -0.153, -0.288), (161, 0.0, 0.090, 1.47, 6.0, -0.08, -0.25),
        (172, 0.0, 0.080, 1.10, 6.0, 0.0, -0.06), (196, -0.087, 0.058, 1.21, 6.5, 0.0, -0.12),
        (215, -0.087, 0.058, 1.19, 6.5, 0.0, -0.12)]),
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
    x, z, d, e, sx, sy = [hermite(cfg["claves"], f, i) for i in range(1, 7)]
    o = bpy.data.objects["camara"]
    c = o.data
    mira = Vector((x, 0.0, z))
    el = math.radians(e)
    o.location = mira + Vector((0, -math.cos(el), math.sin(el))) * d
    o.rotation_euler = (mira - o.location).to_track_quat("-Z", "Y").to_euler()
    c.lens = cfg["lente"]
    c.shift_x, c.shift_y = sx, sy
    c.dof.aperture_fstop = cfg["f"]
    foco = a_mundo(f, (0, -0.025, PIV)) if f < 162 else Vector((x, -0.025, min(z, 0.13)))
    c.dof.focus_distance = (foco - o.location).dot((mira - o.location).normalized())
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
    # fondo transparente: la página pone el crema y los títulos detrás. "Vidrio transparente": lo que se ve a través
    # del vidrio, el hielo y las gotas sale en el alfa (las letras se ven por el vaso); brillos y reflejos quedan.
    sc.render.film_transparent = True
    sc.cycles.film_transparent_glass = True
    sc.cycles.film_transparent_roughness = TRANSP_RUGOSIDAD
    enum(sc.render.image_settings, "color_mode", "RGBA")


def construir():
    L.limpiar()
    render_base()
    raiz = coleccion("BANNERS")
    est = coleccion("estudio", raiz)
    M = L.materiales()
    materiales_banners(M)
    fon = L.fondo(est, M)
    fon.visible_camera = False           # el crema lo pone la página
    fon.visible_transmission = False     # a través del vidrio se ve la página (alfa), no el ciclorama
    fon.visible_shadow = False           # la sombra va solo al suelo receptor
    prod = coleccion("producto", raiz)
    recep = coleccion("receptor", raiz)
    suelo_receptor(recep, M)
    luces(est, prod, recep)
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
    animar_vaso(bpy.data.objects["vaso_G"])
    sombra_decal(coleccion("sombra_decal", raiz))
    ref = objeto("ref_latte_G", None, vasos)          # derecho, sigue al fondo del vaso G: capas del latte horizontales
    M["latte_g"].node_tree.nodes["coords"].object = ref
    M["espresso_vaso"].node_tree.nodes["coords"].object = ref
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
    eventos_hielo()
    punto_impacto()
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
            dentro.append((o, Matrix.Translation((0, 0, FLOTA)) @ o.matrix_world))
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


def dentro_vaso(o, f=None):
    """¿El cubo está dentro del vaso G (en sus coordenadas, en el fotograma f; por defecto el actual)?"""
    if f is None:
        f = bpy.context.scene.frame_current - 1
    p = a_local(f, o.matrix_world.translation)
    return p.xy.length < r_in(min(max(p.z, BASE), H)) and 0 < p.z < H + 0.01


def eventos_hielo():
    """Cuándo y dónde cada cubo entra en el café (tramo 1): ahí salpica."""
    sc = bpy.context.scene
    obs = list(bpy.data.collections["hielo_G"].objects)
    prev = {}
    ev = []
    for f in range(0, 70):
        sc.frame_set(SF(f))
        lv = nivel_g(f)
        for o in obs:
            p = a_local(f, o.matrix_world.translation)
            if o.name in prev:
                q = prev[o.name]
                fondo_ = p.z - HIELO_LADO * 0.45
                if q.z - HIELO_LADO * 0.45 > lv >= fondo_ and (q.z - p.z) > 0.002 and p.xy.length < r_in(lv) and o.name not in [e[0] for e in ev]:
                    ev.append((o.name, f, p.x, p.y, (q.z - p.z)))
            prev[o.name] = p
    sc["eventos"] = [[f, x, y, v] for _, f, x, y, v in ev]
    print("salpicaduras de hielo:", [(n, f) for n, f, *_ in ev])
    sc.frame_set(SF(0))


def punto_impacto():
    """Donde cae la cuerda: el hueco del hielo asentado con la superficie del café más a la vista."""
    sc = bpy.context.scene
    sc.frame_set(SF(100))
    hielos = [a_local(100, o.matrix_world.translation) for o in bpy.data.collections["hielo_G"].objects
              if dentro_vaso(o, 100)]
    mejor = None
    for i in range(-9, 10):
        for j in range(-9, 10):
            x, y = i * 0.002, j * 0.002
            if math.hypot(x, y) > 0.016:
                continue
            tope = max([h.z + HIELO_LADO * 0.55 * max(0.0, 1 - (Vector((x, y)) - h.xy).length / (HIELO_LADO * 0.85))
                        for h in hielos] + [0.0])
            clave = tope + 0.15 * math.hypot(x, y)
            if mejor is None or clave < mejor[0]:
                mejor = (clave, x, y, tope)
    _, x, y, tope = mejor
    sc["impacto"] = [x, y, tope]
    print(f"impacto: ({x:.3f}, {y:.3f}) hielo hasta {tope:.3f}")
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


def peso_t1(t):
    """1 en el tramo 01 (pose GRUPO_T1), 0 desde GRUPO_SUELTA[1] (la pose de siempre); suave entre medio."""
    a, b = GRUPO_SUELTA
    return 1.0 - suave((t - a) / (b - a))


def matriz_grupo(t, enc):
    """Matriz de mundo de grupo_raiz en t: la subida de siempre (pose_grupo) más la pose del tramo 01 (GRUPO_T1),
    ladeada alrededor del centro de las boquillas."""
    g, w = GRUPO_T1[enc], peso_t1(t)
    z0 = pose_grupo(t)
    piv = Vector((0.0, 0.0, z0 + L.MAQ_Z_BOQUILLA))
    rot = Matrix.Rotation(math.radians(g["inclina"] * w), 4, "Y")
    return (Matrix.Translation(piv + Vector((0.0, 0.0, g["dz"] * w))) @ rot @ Matrix.Translation(-piv) @
            Matrix.Translation(Vector((L.MAQ_GRUPO_X, 0.0, z0))))


def boquilla(t, enc, sx):
    """Punta de la boquilla sx (-1, 1) en coordenadas de mundo en t (sin leer la escena: vale para t fraccionario)."""
    giro = math.radians(PF_GIRO_M if enc == "m" else PF_GIRO)
    return (matriz_grupo(t, enc) @ Matrix.Translation(Vector((-L.MAQ_GRUPO_X, 0.0, 0.0))) @
            Matrix.Rotation(giro, 4, "Z") @ Vector((sx * L.SEP_BOQUILLA, 0.0, L.MAQ_Z_BOQUILLA)))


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
        return NIVEL_CAFE[0] + (NIVEL_CAFE[1] - NIVEL_CAFE[0]) * suave(f / 50)
    if f < F_LLENA[0]:
        return NIVEL_CAFE[1]
    return NIVEL_CAFE[1] + (NIVEL_LLENO - NIVEL_CAFE[1]) * suave2((f - F_LLENA[0]) / (F_LLENA[1] - F_LLENA[0]))


def flota(f):
    return FLOTA * suave((f - F_FLOTA[0]) / (F_FLOTA[1] - F_FLOTA[0]))


def _rayo_abajo(x, y, z0, t):
    sc = bpy.context.scene
    dg = bpy.context.evaluated_depsgraph_get()
    o = Vector((x, y, z0))
    for _ in range(8):
        hit, loc, nrm, idx, ob, _m = sc.ray_cast(dg, o, Vector((0, 0, -1)))
        if not hit:
            return None
        if a_local(t, loc).z < H + 0.004 and ob.name.startswith(("hielo", "rb_hielo")) or ob.name in ("vidrio_G", "rb_vidrio"):
            return loc.z
        o = loc + Vector((0, 0, -1e-4))
    return None


# --- líquidos animados (topología fija -> desenfoque de movimiento por deformación) ------------------------
MB = 0.25          # medio obturador (0,5 de fotograma)


def _tubo(centros, radios, seg, marcos=None, ovalo=1.0, tapas=True):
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
    if tapas:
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
def gen_chorro(i, sx, xy, z_bot, enc):
    z_t1 = boquilla(0, enc, sx).z      # la boquilla en la pose del tramo 01 (quieta hasta que el grupo sube)

    def gen(t):
        z_sp = boquilla(t, enc, sx).z
        z_suelta = Z_BOQUILLA + (z_t1 - Z_BOQUILLA) * peso_t1(t)    # de donde se corta el hilo (desde 54: Z_BOQUILLA)
        if t >= 44:
            tt = (t - 44) / 24 * TS
            z_top = z_suelta + 0.0005 - (0.55 * tt + 4.9 * tt * tt)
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
            caida = max(0.0, z_suelta - z)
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


def z_liquido_mundo(t, nivel, x, y):
    """Altura de mundo de la superficie del café del vaso G bajo (x, y) de mundo (plano horizontal que se mece)."""
    c = a_mundo(t, (0, 0, nivel))
    n = normal_liquido(t)
    return c.z - (n.x * (x - c.x) + n.y * (y - c.y)) / n.z


def malla_liquido_g(nombre, t, nivel):
    """Líquido del vaso G en coordenadas del vaso: la superficie es el plano del líquido (horizontal en el mundo, se
    mece), no la tapa del torno. Derecho y quieto -> el torno de siempre, con menisco."""
    n = normal_local(t)
    if n.z > math.cos(math.radians(0.25)):
        return malla_liquido(nombre, nivel)
    me = malla_liquido(nombre, min(H - 0.004, nivel + 0.035))
    bm = bmesh.new()
    bm.from_mesh(me)
    res = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, nivel),
                                 plane_no=n, clear_outer=True)
    bordes = [e for e in res["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
    tapa = bmesh.ops.holes_fill(bm, edges=bordes, sides=0)["faces"]
    if tapa:
        # menisco: el líquido sube un poco contra la pared
        ins = bmesh.ops.inset_region(bm, faces=tapa, thickness=0.0035, depth=0.0)
        for v in {v for f_ in ins["faces"] for v in f_.verts} - {v for f_ in tapa for v in f_.verts}:
            v.co += n * 0.0007
        bmesh.ops.triangulate(bm, faces=tapa)
    for f_ in bm.faces:
        f_.smooth = True
    bm.to_mesh(me)
    bm.free()
    return me


def chorros(col, M, f, enc):
    """Dos hilos de espresso de las boquillas al hielo o al café; al irse el portafiltro, el hilo se corta y cae."""
    nivel = nivel_g(f)
    for i, sx in enumerate((-1, 1)):
        p = boquilla(f, enc, sx)
        zh = _rayo_abajo(p.x, p.y, p.z - 0.001, f)
        zl = z_liquido_mundo(f, nivel, p.x, p.y)
        z_bot = max(zl, zh if zh is not None else zl)
        g = gen_chorro(i, sx, (p.x, p.y), z_bot, enc)
        malla_mb(f"chorro_{i}", g, f, col, M["hilo"])


# cuerda de café y leche -----------------------------------------------------------------------------
IMPACTO = [0.0, 0.0, 0.0]       # (x, y, tope del hielo) en coordenadas del vaso donde cae la cuerda; lo fija poner()
N_CUERDA, SEG_CUERDA = 420, 28
F_CABEZA = (56, 100)             # la cabeza de la cuerda entra por la izquierda y llega a la boca
F_COLA = (106, 128)              # la cola se enrosca hacia la boca y cae dentro (corona en F_IMPACTO)
F_LLENA = (102, 140)             # el vaso se llena de latte
HEL = dict(a0=math.radians(172), sentido=-1, vueltas=2.4, giro=0.030, s1=0.30, s2=0.84, r_ext=0.42, r_hel=0.060, z_in=0.100,
           z_hel=0.030)          # la cuerda llega desde la izquierda a media altura (cruza el título), pasa primero por detrás del
                                 # vaso (se ve a través del vidrio) y se enrosca; nunca barre la esquina de la UI


def camino(s, t, z_imp):
    """Centro de la cuerda (mundo). En coordenadas del vaso: s = 0 es el extremo de fuera (llega desde la izquierda,
    por delante del título, en espiral que se cierra), s1-s2 una hélice que envuelve el vaso subiendo por fuera, y desde
    s2 pasa sobre el borde y cae en el líquido (IMPACTO). La hélice gira despacio alrededor del vaso."""
    a = HEL["a0"] + HEL["sentido"] * (2 * math.pi * HEL["vueltas"] * s + HEL["giro"] * (t - F_CABEZA[0]))
    s1, s2 = HEL["s1"], HEL["s2"]
    k = 0.0
    if s < s1:
        v = s / s1
        r = HEL["r_hel"] + (HEL["r_ext"] - HEL["r_hel"]) * (1 - v) ** 2.5
        z = HEL["z_in"] + (HEL["z_hel"] - HEL["z_in"]) * suave(v)
    elif s < s2:
        v = (s - s1) / (s2 - s1)
        r = HEL["r_hel"] - 0.004 * v
        z = HEL["z_hel"] + (H + 0.018 - HEL["z_hel"]) * v
    else:
        v = (s - s2) / (1 - s2)
        k = suave(v / 0.6)
        r = (HEL["r_hel"] - 0.004) * (1 - k)
        kz = suave((v - 0.25) / 0.75)
        z = (1 - kz) * (H + 0.018 + 0.030 * v) + kz * z_imp
    p = (r * math.cos(a) + IMPACTO[0] * k, r * math.sin(a) + IMPACTO[1] * k, z)
    return a_mundo(t, p)


def tramo_espiral(t):
    """(s_cola, s_cabeza) visibles de la cuerda en el instante t."""
    if t < F_CABEZA[0] or t > F_COLA[1] + 2:
        return None
    sh = min(1.0, ((t - F_CABEZA[0]) / (F_CABEZA[1] - F_CABEZA[0])) ** 0.85)
    st = 0.0 if t < F_COLA[0] else suave((t - F_COLA[0]) / (F_COLA[1] - F_COLA[0]))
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
        phi = 2 * math.pi * 1.2 * ss[i] + 0.10 * (t - F_CABEZA[0])   # la cuerda gira sobre sí misma (marmolado)
        b = ts[i].cross(nn)
        marcos.append((nn * math.cos(phi) + b * math.sin(phi), -nn * math.sin(phi) + b * math.cos(phi)))
    rs = []
    for i, s in enumerate(ss):
        estira = 1.0 + 0.22 * noise.noise(Vector((s * 7.0, t * 0.03, 1.7))) + 0.10 * math.sin(s * 21 + t * 0.07)
        r = 0.0086 * (1 - 0.32 * suave((s - 0.5) / 0.5)) * max(0.6, estira)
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
                turb = 0.08 * noise.noise(co[j] * 140 + Vector((0, 0, t * 0.05))) + \
                    0.05 * noise.noise(co[j] * 420 + Vector((t * 0.08, 0, 0)))          # ondas finas de superficie
                co[j] = co[j] + d * turb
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
F_IMPACTO = F_COLA[1]    # la cola de la cuerda cae en el latte ya alto: corona sobre la superficie líquida


def _nivel_vis(t):
    return nivel_g(t)


def _mundo(gen):
    """Generador en coordenadas del vaso G -> mundo (con la pose del vaso en ese instante, también en t±0,25)."""
    def g(t):
        r = gen(t)
        if r is None:
            return None
        co, fa, uv = r
        M = pose_vaso(t)
        return [M @ Vector(c) for c in co], fa, uv
    return g


def gen_corona():
    """Salpicadura tipo fotografía de alta velocidad sobre la superficie del latte: corona de pared fina (borde
    translúcido) con dedos y gotas en las puntas, gotitas satélite, y después el chorro de rebote (Worthington) con su
    gota. Topología fija."""
    NT, NH, DEDOS, SAT = 96, 10, 12, 26
    rnd = random.Random(5)
    angs = [2 * math.pi * (d + rnd.uniform(-0.3, 0.3)) / DEDOS for d in range(DEDOS)]
    altos = [rnd.uniform(0.25, 0.9) for _ in range(DEDOS)]
    anchos = [rnd.uniform(0.10, 0.20) for _ in range(DEDOS)]
    sats = [(rnd.uniform(0, 2 * math.pi), rnd.uniform(1.5, 8.0), rnd.uniform(0.22, 0.5), rnd.uniform(0.0004, 0.0009))
            for _ in range(SAT)]
    cx, cy = IMPACTO[0], IMPACTO[1]
    rmax = r_in(NIVEL_LLENO) - math.hypot(cx, cy) - 0.003

    def dedo_en(th):
        m = 0.0
        for a_, h_, w_ in zip(angs, altos, anchos):
            d = math.atan2(math.sin(th - a_), math.cos(th - a_))
            m = max(m, h_ * math.exp(-(d / w_) ** 2))
        return m

    def rb_(tc):
        return min(rmax / 1.45, 0.003 + 0.013 * sale(tc / 12))

    def alto_(tc):
        return 0.016 * (math.sin(math.pi * min(max(tc, 0) / 16, 1.0)) ** 0.6)

    def nada(z):
        return _esfera(Vector((cx, cy, z)), 1e-6)

    def gen(t):
        tc = t - F_IMPACTO
        z0 = z_sup(t, _nivel_vis(t), cx, cy)
        c0 = Vector((cx, cy, z0))
        partes = []
        # corona (lámina); UV.y = altura relativa -> borde translúcido en el material
        co, fa, uv = [], [], []
        viva = 0 <= tc <= 16
        for j in range(NH):
            h = j / (NH - 1)
            for k in range(NT):
                th = 2 * math.pi * k / NT
                if viva:
                    rb, alto = rb_(tc), alto_(tc)
                    hh = alto * h * (1 + dedo_en(th) * h) * (1 + 0.25 * noise.noise(Vector((th * 2, 0.3, t * 0.05))))
                    r = rb * (1 + 0.45 * h * h) + 0.0012 * noise.noise(Vector((th * 3, h * 4, t * 0.1)))
                    co.append(c0 + Vector((r * math.cos(th), r * math.sin(th), hh)))
                else:
                    co.append(c0)
        for j in range(NH - 1):
            for k in range(NT):
                k2 = (k + 1) % NT
                fa.append((j * NT + k, j * NT + k2, (j + 1) * NT + k2, (j + 1) * NT + k))
                uv.append([(k / NT, j / (NH - 1)), (k2 / NT, j / (NH - 1)), (k2 / NT, (j + 1) / (NH - 1)), (k / NT, (j + 1) / (NH - 1))])
        partes.append((co, fa, uv))
        # gotas en las puntas de los dedos: crecen y se desprenden
        for d in range(DEDOS):
            th = angs[d]
            r = 0.0010 + 0.0005 * altos[d]
            if 0 <= tc <= 7:
                rb, alto = rb_(tc), alto_(tc)
                punta = c0 + Vector((rb * 1.45 * math.cos(th), rb * 1.45 * math.sin(th), alto * (1 + altos[d]) * 1.02))
                c, f_ = _esfera(punta, r * (0.4 + 0.6 * tc / 7), sub=2)
            elif 7 < tc <= 30:
                tt = (tc - 7) / 24 * TS
                rb7 = rb_(7) * 1.45
                p0 = Vector((cx + rb7 * math.cos(th), cy + rb7 * math.sin(th), _nivel_vis(F_IMPACTO + 7) + alto_(7) * (1 + altos[d])))
                v = Vector((0.15 * math.cos(th), 0.15 * math.sin(th), 0.30 + 0.12 * altos[d]))
                pp = p0 + v * tt + Vector((0, 0, -4.905 * tt * tt))
                if pp.z < z0 or (pp.xy.length > r_in(min(max(pp.z, BASE), H)) - r and pp.z < H):
                    c, f_ = nada(z0)
                else:
                    c, f_ = _esfera(pp, r, sub=2)                 # gota esférica: el desenfoque la estira
            else:
                c, f_ = nada(z0)
            partes.append((c, f_, None))
        # gotitas satélite
        for (th, nace, vz, r) in sats:
            tt = (tc - nace) / 24 * TS
            if tt > 0 and tc < 40:
                rb = rb_(nace) * 1.3
                p0 = Vector((cx + rb * math.cos(th), cy + rb * math.sin(th), _nivel_vis(F_IMPACTO + nace) + alto_(nace)))
                v = Vector((0.12 * math.cos(th), 0.12 * math.sin(th), vz))
                pp = p0 + v * tt + Vector((0, 0, -4.905 * tt * tt))
                if pp.z < z0 or (pp.xy.length > r_in(min(max(pp.z, BASE), H)) - r and pp.z < H):
                    c, f_ = nada(z0)
                else:
                    c, f_ = _esfera(pp, r)
            else:
                c, f_ = nada(z0)
            partes.append((c, f_, None))
        # chorro de rebote y su gota
        n = 16
        if 12 <= tc <= 34:
            u = (tc - 12) / 22
            hj = 0.034 * math.sin(math.pi * u)
            pts = [c0 + Vector((0, 0, hj * q / (n - 1))) for q in range(n)]
            rad = [0.0032 * (1.2 - 0.6 * q / (n - 1)) * (1 - 0.3 * u) for q in range(n)]
            rad[-1] = rad[-2] * 0.6
        else:
            pts = [c0] * n
            rad = [1e-6] * n
        partes.append(_tubo(pts, rad, 12))
        if 12 <= tc <= 22:
            u = (tc - 12) / 22
            cima = c0 + Vector((0, 0, 0.034 * math.sin(math.pi * u) + 0.002))
            c, f_ = _esfera(cima, 0.0034 * min(1.0, (tc - 12) / 4 + 0.3), sub=2)
        elif 22 < tc <= 40:
            tt = (tc - 22) / 24 * TS
            p0 = c0 + Vector((0, 0, 0.034 * math.sin(math.pi * 10 / 22) + 0.006))
            pp = p0 + Vector((0, 0, 0.32 * tt - 4.905 * tt * tt))
            c, f_ = _esfera(pp, 0.0034, sub=2) if pp.z > z0 else nada(z0)
        else:
            c, f_ = nada(z0)
        partes.append((c, f_, None))
        return _juntar(partes)

    def viva(t):
        return 0 <= t - F_IMPACTO <= 40
    return gen, viva


def gen_salpicadura(z_imp):
    """Primer contacto de la cuerda (al llegar la cabeza a la boca): gotitas que saltan del hielo/café. Topología fija."""
    rnd = random.Random(77)
    G = []
    for i in range(50):
        G.append((rnd.uniform(F_CABEZA[1] + 1, F_CABEZA[1] + 24), rnd.uniform(0.25, 0.65), rnd.uniform(0.02, 0.12), rnd.uniform(0, 2 * math.pi),
                  rnd.uniform(0.0004, 0.0011)))

    def gen(t):
        partes = []
        p0 = Vector((IMPACTO[0], IMPACTO[1], z_imp + 0.002))
        for (nace, vz, vh, ang, r) in G:
            tt = (t - nace) / 24 * TS
            ok = tt > 0
            if ok:
                v = Vector((vh * math.cos(ang), vh * math.sin(ang), vz))
                p = p0 + v * tt + Vector((0, 0, -4.905 * tt * tt))
                if p.z < p0.z - 0.004 or (p.xy.length > r_in(min(max(p.z, BASE), H)) - r and p.z < H):
                    ok = False
            c, fa = _esfera(p, r) if ok else _esfera(p0, 1e-6)
            partes.append((c, fa, None))
        return _juntar(partes)
    return gen


def gen_salpicadura_hielo(eventos):
    """Tramo 1: cada cubo que entra en el café levanta una corona pequeña de gotas de espresso."""
    rnd = random.Random(19)
    gotas = []
    for (fe, x, y, v) in eventos:
        for _ in range(12):
            gotas.append((fe, x, y, rnd.uniform(0, 2 * math.pi), rnd.uniform(0.18, 0.5) * min(1.5, v / 0.006 + 0.4),
                          rnd.uniform(0.02, 0.09), rnd.uniform(0.0004, 0.0012)))

    def gen(t):
        partes = []
        for (fe, x, y, ang, vz, vh, r) in gotas:
            tt = (t - fe) / 24 * TS
            px, py = x + 0.010 * math.cos(ang), y + 0.010 * math.sin(ang)
            lv = z_sup(fe, nivel_g(fe), px, py)
            p0 = Vector((px, py, lv))
            ok = 0 < tt < 0.12
            if ok:
                g_l = pose_vaso(fe).to_3x3().transposed() @ Vector((0, 0, -1))    # gravedad en coordenadas del vaso
                v = Vector((vh * math.cos(ang), vh * math.sin(ang), vz))
                p = p0 + v * tt + g_l * (4.905 * tt * tt)
                if p.z < z_sup(t, nivel_g(t), p.x, p.y) or p.xy.length > r_in(min(max(p.z, BASE), H)) - r:
                    ok = False
            c, fa = _esfera(p, r, sub=2) if ok else _esfera(p0, 1e-6)
            partes.append((c, fa, None))
        return _juntar(partes)
    return gen


def liquidos(col, M, f, z_imp):
    if tramo_espiral(f) is not None:
        malla_mb("cuerda", gen_cuerda(z_imp), f, col, M["marmol"])
        malla_mb("ramales", gen_ramales(z_imp), f, col, M["marmol"])
    gc, viva = gen_corona()
    if viva(f):
        malla_mb("corona", _mundo(gc), f, col, M["corona"], solidificar=0.0005)
    if F_CABEZA[1] + 1 <= f <= F_CABEZA[1] + 30:
        malla_mb("salpicadura", _mundo(gen_salpicadura(z_imp)), f, col, M["gota_latte"])


def gen_pitillo(clave, B, d, q0, eje_cab):
    """Pitillo en coordenadas de mundo (sigue al vaso que se desliza); bajo el nivel del latte se ve desplazado
    y algo más ancho, como lo muestra la refracción del vidrio y del líquido."""
    s_ = ESCALAS[clave]

    def gen(t):
        pose = pose_pitillo(clave, t) or (0.42, 0.0)
        off, cab = pose
        R = (Quaternion(eje_cab, cab) @ q0).to_matrix()
        W = Matrix.Translation((pose_vaso_x(clave, t), 0, 0)) @ Matrix.Scale(s_, 4)
        nivel = nivel_g(t) if clave == "G" else NIVEL_LLENO
        n = 46
        cs, rs, vs = [], [], []
        for q in range(n):
            z = PIT_LARGO * q / (n - 1)
            pl = B + d * off + R @ Vector((0, 0, z))
            bajo = suave((nivel + 0.001 - pl.z) / 0.003)
            pl = pl + Vector((0.0016, 0.0, 0.0)) * bajo
            cs.append(W @ pl)
            rs.append(PIT_R * s_ * (1 + 0.12 * bajo))
            vs.append(z)
        co, fa, uv = _tubo(cs, rs, 32, tapas=False)
        uv = [[(u, vs[int(v)]) for (u, v) in cara] for cara in uv]
        return co, fa, uv
    return gen


def poner(f, enc):
    """Deja la escena en el fotograma f de la historia (0-215), encuadre 'd' (16:9) o 'm' (2:3)."""
    sc = bpy.context.scene
    sc.frame_set(SF(f))
    Mn = bpy.data.materials
    M = {"espresso_vaso": Mn["espresso_vaso"], "hilo": Mn["espresso_hilo"], "marmol": Mn["marmol"], "gota_latte": Mn["gota_latte"], "cinta_cafe": Mn["cinta_cafe"], "leche": Mn["leche"],
         "latte_g": Mn["latte_g"], "corona": Mn["corona"], "pitillo_uv": Mn["pitillo_uv"]}
    col = _limpiar_dinamico()
    IMPACTO[:] = list(sc["impacto"])
    # el hielo del vaso G flota y sube cuando el vaso se llena (desplazamiento sobre la física horneada)
    for o in bpy.data.collections["hielo_G"].objects:
        if not dentro_vaso(o.parent if o.parent else o):
            continue
        rinv = o.parent.matrix_world.to_3x3().inverted()
        _key3(o, f, lambda ff, o=o, rinv=rinv: setattr(o, "location", rinv @ Vector((0, 0, flota(ff)))), "location")
    poner_camara(f, enc)
    bpy.data.objects["portafiltro_izq"].rotation_euler.z = math.radians(PF_GIRO_M if enc == "m" else PF_GIRO)
    sombra_mesa(f, enc)
    sombra_cubos(f)
    # los cubos del primer plano acaban en el piso cerca de la cámara (fuera de cuadro en 01-02): se apagan antes de que
    # la cámara baje en 03
    for o in bpy.data.collections["hielo_frente"].objects:
        for x in [o] + list(o.children_recursive):
            x.hide_render = f >= F_FRENTE_FUERA
    # grupo: entra cortado por el borde de arriba en el tramo 1 (GRUPO_T1) y sale por arriba al empezar el tramo 2
    gr = bpy.data.objects["grupo_raiz"]

    def _pose_gr(ff):
        loc, rot, _s = matriz_grupo(ff, enc).decompose()
        gr.location = loc
        gr.rotation_euler = rot.to_euler("XYZ")
    _key3(gr, f, _pose_gr, "location")
    _key3(gr, f, _pose_gr, "rotation_euler")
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
    # pitillos: malla por fotograma (desenfoque de la caída y refracción bajo el nivel del latte)
    B = Vector(sc["pit_base"])
    d = Vector(sc["pit_dir"])
    q0 = Vector((0, 0, 1)).rotation_difference(d)
    eje_cab = d.cross(Vector((0, 0, 1))).normalized()
    for clave in ("G", "M", "P"):
        bpy.data.objects["pitillo_" + clave].hide_render = True
        if pose_pitillo(clave, f) is not None:
            malla_mb("pitillo_mb_" + clave, gen_pitillo(clave, B, d, q0, eje_cab), f, col, M["pitillo_uv"],
                     solidificar=0.00045)
    # vacío derecho que sigue al fondo del vaso G: coordenadas de las capas del latte
    ref = bpy.data.objects["ref_latte_G"]
    _key3(ref, f, lambda ff: setattr(ref, "location", a_mundo(ff, (0, 0, 0))), "location")
    bpy.context.view_layer.update()
    # chorros de espresso (antes del líquido: el rayo busca el hielo)
    if f < 66:
        chorros(col, M, f, enc)
    if f <= 70 and len(sc.get("eventos", [])):
        malla_mb("salpica_hielo", _mundo(gen_salpicadura_hielo([tuple(e) for e in sc["eventos"]])), f, col, M["hilo"])
    # líquido del vaso G (en coordenadas del vaso: cuelga de su raíz, que lleva el desenfoque de movimiento)
    nivel = nivel_g(f)
    liq = objeto("liquido_G", malla_liquido_g("liquido_G", f, nivel), col, bpy.data.objects["vaso_G"])
    if f < F_LLENA[0]:
        paleta(M["espresso_vaso"], 0.0, nivel_ref(f, nivel))
        M["espresso_vaso"].node_tree.nodes["vetas"].inputs["To Min"].default_value = -0.025
        M["espresso_vaso"].node_tree.nodes["vetas"].inputs["To Max"].default_value = 0.025
        liq.data.materials.append(M["espresso_vaso"])
    else:
        paleta(M["latte_g"], (f - F_LLENA[0]) / (F_LLENA[1] + 6 - F_LLENA[0]), nivel_ref(f, nivel))
        liq.data.materials.append(M["latte_g"])
    b = liq.modifiers.new("hielo", "BOOLEAN")
    enum(b, "operation", "DIFFERENCE")
    enum(b, "operand_type", "COLLECTION")
    b.collection = bpy.data.collections["hielo_G"]
    enum(b, "solver", "MANIFOLD", "FLOAT")
    # cuerda, corona y salpicaduras: caen en el hueco del hielo donde el café está a la vista
    if 54 <= f <= 190:
        z_imp = max(z_sup(f, nivel, IMPACTO[0], IMPACTO[1]), IMPACTO[2])
        liquidos(col, M, f, z_imp)
    bpy.context.view_layer.update()


# --- render ----------------------------------------------------------------------------------------------
CALIDAD = {"final": dict(spp=160, umbral=0.012, rebotes=24, pct=100),
           "animatic": dict(spp=20, umbral=0.05, rebotes=12, pct=50)}


def limpiar_alfa(ruta, umbral=0.03):
    """El suelo receptor deja un velo de alfa (<3 %) por ruido y rebote: se resta solo en píxeles de sombra pura
    (RGB ~0), así no queda un rectángulo tenue sobre el crema de la página."""
    import numpy as np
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
    sc.render.film_transparent = True
    enum(sc.render.image_settings, "color_mode", "RGBA")
    os.makedirs(salida, exist_ok=True)
    ruta = os.path.join(salida, f"f-{f:03d}.png")
    # se renderiza y limpia con otro nombre: un proceso que muere a medias no deja un PNG que --rango daría por bueno
    tmp = os.path.join(salida, f"f-{f:03d}.tmp.png")
    sc.render.filepath = tmp
    t1 = time.time()
    bpy.ops.render.render(write_still=True)
    limpiar_alfa(tmp)
    os.replace(tmp, ruta)
    t2 = time.time()
    linea = f"f {f:3d} [{enc}/{calidad}] pose {t1 - t0:.1f} s, render {t2 - t1:.1f} s -> {ruta}"
    print("RENDER", linea)
    with open(os.path.join(salida, "tiempos.log"), "a") as fh:
        fh.write(linea + "\n")
    return t2 - t1


def _abrir():
    if os.path.abspath(bpy.data.filepath or "") != os.path.abspath(BLEND):
        if not os.path.exists(BLEND):
            sys.exit(f"falta {BLEND}: ejecuta primero --construir")
        bpy.ops.wm.open_mainfile(filepath=BLEND)
    rw = bpy.context.scene.rigidbody_world
    if rw is None or not rw.point_cache.is_baked:
        sys.exit("la caché de cuerpos rígidos del .blend no está horneada: ejecuta --construir")


def _arg(args, clave, n=1, defecto=None):
    if clave not in args:
        return defecto
    j = args.index(clave)
    return args[j + 1] if n == 1 else args[j + 1:j + 1 + n]


def rango(a, b, enc, calidad, salida, extra, forzar=False, paso=1):
    """Un proceso de Blender por fotograma (Metal se cae en el tercer render de una sesión). paso 2: uno de cada dos
    (la secuencia m de la página usa los pares)."""
    t = time.time()
    if not os.path.exists(BLEND):
        sys.exit(f"falta {BLEND}: ejecuta primero --construir")
    for f in range(a, b + 1, paso):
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
        else:
            sys.exit(f"ERROR: el fotograma {f} [{enc}] falló en 3 intentos (código {r.returncode}); "
                     f"se detiene el rango {a}-{b}. Revisa el caché (¿sin hornear?) y repite sin --forzar.")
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
    paso = int(_arg(args, "--paso", defecto="1"))
    if "--animatic" in args:
        defecto = os.path.join(CRUDO, "animatic" if enc == "d" else "animatic-m")
        salida = os.path.abspath(_arg(args, "--salida", defecto=defecto))
        rango(0, N_FOTOGRAMAS - 1, enc, "animatic", salida, extra, "--forzar" in args, paso=2 if enc == "m" else paso)
    elif "--rango" in args:
        a, b = [int(x) for x in _arg(args, "--rango", 2)]
        salida = os.path.abspath(_arg(args, "--salida", defecto=os.path.join(CRUDO, enc)))
        rango(a, b, enc, calidad, salida, extra, "--forzar" in args, paso=paso)
    elif "--frame" in args:
        _abrir()
        salida = os.path.abspath(_arg(args, "--salida", defecto=os.path.join(CRUDO, enc)))
        render_fotograma(int(_arg(args, "--frame")), enc, calidad, salida, pct, spp)
