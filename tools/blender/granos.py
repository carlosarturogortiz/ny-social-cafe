"""Home de NY Workcafe, sección intro: capa de granos de café sobre las 3 fotos (secuencia con alfa guiada por el scroll).

Dos transiciones (fotogramas a 24 fps, cámara lenta: escala de tiempo de la física TS):
  T1 "la foto se vuelve granos"  (foto 1 -> foto 2), fotogramas T1: la foto 1 está proyectada (desde la cámara, con
      el recorte exacto de la página) sobre un mosaico de granos que cubre el marco; un grano entra desde detrás de la
      cámara y golpea; desde el punto de impacto una onda suelta los granos (cuerpos rígidos): saltan hacia la cámara,
      se voltean (cara tostada con la ranura), chocan entre sí y caen fuera del lienzo. Debajo (en la página) está la
      foto 2 real. Fotograma 0 = la foto 1 tal cual (emisión pura, vista Standard).
  T2 "el grano portal"  (foto 2 -> foto 3), fotogramas T2: un grano grande entra girando desde arriba (cámara cenital),
      rebota, se mece y queda al centro con la ranura hacia arriba; se abre por la ranura en dos mitades que ruedan
      hacia fuera y caen dentro del portal; por la abertura (una lente de dos arcos exportada por fotograma) se ve la foto
      3 real, que crece hasta llenar el marco; de la abertura saltan granos pequeños que chocan entre sí y vuelven a caer
      dentro del portal.

Uso (un render por proceso: Metal tumba Blender 5.3 en el tercero de una misma sesión):

    B=/Applications/Blender.app/Contents/MacOS/Blender
    $B -b --python tools/blender/granos.py -- --construir                    # arma, hornea la física, guarda el .blend
    $B -b --python tools/blender/granos.py -- --frame 0 --encuadre d         # un fotograma final -> crudo/granos/d/f-000.png
    $B -b --python tools/blender/granos.py -- --rango 0 103 --encuadre m     # un proceso por fotograma (reanuda)
    $B -b --python tools/blender/granos.py -- --animatic                     # escritorio, 50 %, pocas muestras
    $B -b --python tools/blender/granos.py -- --componer                     # animatic.mp4 + fijos sobre las fotos reales

Flags extra: --calidad final|animatic, --prueba PCT SPP, --salida CARPETA, --forzar, --destino CARPETA (--componer).
Un fallo sale con código 1 (Blender solo saldría con 0; también vale `$B -b --python-exit-code 1 --python …`).
Las fotos tienen personas: solo se usan aquí, en local (nunca a modelos generativos ni servicios de red).
Unidades en metros. Fotogramas de la historia f = 0..N-1; en la escena de Blender SF(f) = f + 1.
"""
import bpy, bmesh, json, math, os, random, subprocess, sys, time, traceback
import numpy as np
from mathutils import Vector, Matrix, Euler, Quaternion, noise

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import latte as L

RAIZ = L.RAIZ
CRUDO = os.path.join(RAIZ, "tools", "media", "crudo", "granos")
CACHE = os.path.join(CRUDO, "cache")
BLEND = os.path.join(CACHE, "granos.blend")
DATOS = os.path.join(CRUDO, "granos.json")
FOTOS_DIR = os.path.join(RAIZ, "ny-workcafe", "assets", "img", "v2")
FOTOS_PNG = os.path.join(CRUDO, "fotos")
FFMPEG = "/opt/homebrew/bin/ffmpeg" if os.path.exists("/opt/homebrew/bin/ffmpeg") else "ffmpeg"

# --- historia ---------------------------------------------------------------------------------------------
N1 = 48                        # fotogramas de T1
N = 96                         # total (T2 = 48)
T1 = (0, N1 - 1)
T2 = (N1, N - 1)
FPS = 24
TS = 0.30                      # escala de tiempo de la física (cámara lenta x3,3)
DT = TS / FPS                  # segundos de simulación por fotograma
G = 9.81


def SF(f):
    """Fotograma de la escena de Blender (la caché de cuerpos rígidos empieza en 1)."""
    return f + 1


# --- encuadres: a sangre (el lienzo de granos ES el escenario: mismo cover y foco que la <img>) ---------------
MARCO = {"d": (16, 9), "m": (2, 3)}
PX_MARCO = {"d": (1280, 720), "m": (720, 1080)}            # píxeles del render final (= escenario)
MARGEN = {"d": (0.0, 0.0, 0.0, 0.0), "m": (0.0, 0.0, 0.0, 0.0)}   # sin margen: los granos salen por la pantalla
RADIO = {"d": 0.0, "m": 0.0}                               # sin esquinas
FOTOS = {1: "cafe6", 2: "cafe2", 3: "cafe5"}
# punto de foco (object-position x, y en 0..1) por foto y encuadre: decide el recorte "cover"
FOCO = {"cafe6": {"d": (0.50, 0.55), "m": (0.50, 0.50)},
        "cafe2": {"d": (0.50, 0.45), "m": (0.50, 0.50)},
        "cafe5": {"d": (0.50, 0.47), "m": (0.55, 0.50)}}
CREMA_BANNER = "#f1e2d0"                                   # fondo del banner 04 (costura de arriba)
CARBON = "#1b1a18"                                         # --c-carbon, "La carta" (costura de abajo)

ANCHO_T1 = {"d": 0.190, "m": 0.085}       # ancho del escenario en metros (escena T1, pared vertical)
ANCHO_T2 = {"d": 0.160, "m": 0.100}       # ancho del escenario en metros (escena T2, mesa vista desde arriba)
ORIGEN = {("t1", "d"): Vector((0, 0, 0)), ("t1", "m"): Vector((4, 0, 0)),
          ("t2", "d"): Vector((8, 0, 0)), ("t2", "m"): Vector((12, 0, 0))}
# energía de las luces (W) para un escenario de referencia; se aplican al armar y otra vez en poner() (se afinan sin
# re-hornear). T1: pared vertical; T2: mesa vista desde arriba.
LUCES = {"luz_t1": 2.4, "relleno_t1": 0.45, "rasante_t1": 0.9, "contra_t1": 3.2, "filo_t1": 2.6, "filo2_t1": 1.6,
         "luz_t2": 1.9, "relleno_t2": 0.40, "contra_t2": 1.3}
MUNDO = 0.05
F_T1 = 9.0                                 # diafragma de T1 en vuelo (en reposo f/64: la foto nítida)
F_T2 = 13.0
LENTE = {"t1": 105.0, "t2": 50.0}         # mm sobre sensor de 36 mm; T2 más angular: el bote se lee en perspectiva
EMPUJE = {"t1": 0.045, "t2": 0.055}       # "respiración" de cámara: acercamiento máximo a mitad de la transición

# granos (arábica tostado): largo, ancho y grueso relativos
GRANO_L = 0.0105
GRANO_W = 0.74
GRANO_T = 0.52

# T1
F_IMPACTO = 7                              # el grano que entra toca el mosaico (el lienzo opaco empieza aquí)
IMPACTO_UV = {"d": (0.64, 0.42), "m": (0.55, 0.34)}   # punto de impacto (x der, y abajo); lejos del texto
VEL_ONDA = 0.045                           # anchos de escenario por fotograma
CAPA = 0.0030                              # separación en profundidad entre las 3 capas del mosaico
COBERTURA = 0.62                           # radio relativo del retículo hexagonal (>= 0,577 cubre el plano)

# T2 (fotogramas locales t = f - T2[0]); el grano portal tiene su propia cámara lenta (TS_P)
TS_P = 0.42
DTP = TS_P / 24.0
PORTAL_L = {"d": 0.28, "m": 0.40}          # largo del grano portal / ancho del escenario
PORTAL_UV = {"d": (0.62, 0.50), "m": (0.50, 0.38)}    # donde se queda (lejos del texto)
T_ATERRIZA = 5
T_ABRE = (20, 28)
T_HUNDE = 28
T_LENTE = (24, 36)                         # la lente crece de la abertura a la pantalla entera
T_SALTAN = (20, 26)                        # granos pequeños (y cascarilla) que salen del portal
N_PEQUENOS = {"d": 20, "m": 14}
SALTO = {"d": 0.62, "m": 0.20}
Z0_PORTAL = {"d": 0.62, "m": 0.50}         # altura de entrada / distancia de la cámara (en m más lejos de la cámara)             # altura del bote / largo del grano (en m la cámara está más cerca)
N_CASCARILLA = {"d": 9, "m": 7}


def suave(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def suave2(x):
    x = min(1.0, max(0.0, x))
    return x * x * x * (x * (6 * x - 15) + 10)


def lin(h):
    return L.lin(h)


def lienzo(enc):
    """(ancho, alto, izq, arriba) en píxeles del render final."""
    fw, fh = PX_MARCO[enc]
    ml, mt, mr, mb = [round(x * fw) for x in MARGEN[enc]]
    return fw + ml + mr, fh + mt + mb, ml, mt


def recorte(foto, enc, ancho, alto):
    """Rectángulo (x, y, w, h) en píxeles de la imagen de ancho x alto para object-fit: cover con el foco elegido."""
    a = MARCO[enc][0] / MARCO[enc][1]
    px, py = FOCO[foto][enc]
    if ancho / alto > a:
        h = alto
        w = alto * a
        return (px * (ancho - w), 0.0, w, h)
    w = ancho
    h = ancho / a
    return (0.0, py * (alto - h), w, h)


# --- nodos ---------------------------------------------------------------------------------------------------
def nd(nt, tipo, **kw):
    n = nt.nodes.new(tipo)
    for k, v in kw.items():
        if k in n.inputs:
            n.inputs[k].default_value = v
        else:
            setattr(n, k, v)
    return n


def ln(nt, a, b):
    nt.links.new(a, b)


def sock(n, nombre, tipo=None, salida=False):
    lst = n.outputs if salida else n.inputs
    for s in lst:
        if s.name == nombre and (tipo is None or s.type == tipo):
            return s
    raise KeyError(nombre)


def mezcla(nt, fac, a, b, modo="MIX"):
    """Mezcla de colores (ShaderNodeMix RGBA). fac/a/b: socket o valor."""
    n = nt.nodes.new("ShaderNodeMix")
    n.data_type = "RGBA"
    n.blend_type = modo
    for nombre, v in (("Factor", fac), ("A", a), ("B", b)):
        s = sock(n, nombre, "VALUE" if nombre == "Factor" else "RGBA")
        if isinstance(v, bpy.types.NodeSocket):
            ln(nt, v, s)
        else:
            s.default_value = v
    return sock(n, "Result", "RGBA", True)


def mate(nt, op, a, b=None, c=None, clamp=False):
    n = nt.nodes.new("ShaderNodeMath")
    n.operation = op
    n.use_clamp = clamp
    for i, v in enumerate((a, b, c)):
        if v is None:
            continue
        if isinstance(v, bpy.types.NodeSocket):
            ln(nt, v, n.inputs[i])
        else:
            n.inputs[i].default_value = v
    return n.outputs[0]


def rango(nt, v, a, b, c, d, interp="LINEAR"):
    n = nt.nodes.new("ShaderNodeMapRange")
    n.interpolation_type = interp
    n.clamp = True
    if isinstance(v, bpy.types.NodeSocket):
        ln(nt, v, n.inputs["Value"])
    else:
        n.inputs["Value"].default_value = v
    n.inputs["From Min"].default_value = a
    n.inputs["From Max"].default_value = b
    n.inputs["To Min"].default_value = c
    n.inputs["To Max"].default_value = d
    return n.outputs["Result"]


def sdf_caja(nt, X, Y, hx, hy, r):
    """Distancia con signo a un rectángulo de semilados hx, hy con esquinas de radio r (negativa dentro)."""
    qx = mate(nt, "SUBTRACT", mate(nt, "ABSOLUTE", X), hx - r)
    qy = mate(nt, "SUBTRACT", mate(nt, "ABSOLUTE", Y), hy - r)
    fx, fy = mate(nt, "MAXIMUM", qx, 0.0), mate(nt, "MAXIMUM", qy, 0.0)
    fuera = mate(nt, "SQRT", mate(nt, "ADD", mate(nt, "MULTIPLY", fx, fx), mate(nt, "MULTIPLY", fy, fy)))
    dentro_ = mate(nt, "MINIMUM", mate(nt, "MAXIMUM", qx, qy), 0.0)
    return mate(nt, "SUBTRACT", mate(nt, "ADD", fuera, dentro_), r)


def material_vacio(nombre):
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    return m, nt, out


def nodos_tostado(nt, escala, bump_dist, relieve=0.45, grieta_k=0.025, cascarilla=0.55, arrugas=8.0):
    """Superficie de grano tostado (arábica, tueste medio-oscuro): tono variable por grano y en manchas, brillo
    aceitoso en parches (coat), arrugas finas a lo largo, ranura con restos de cascarilla clara. Devuelve el BSDF."""
    tc = nd(nt, "ShaderNodeTexCoord")
    vm = nd(nt, "ShaderNodeVectorMath", operation="SCALE")
    ln(nt, tc.outputs["Object"], vm.inputs[0])
    vm.inputs["Scale"].default_value = escala
    co = vm.outputs[0]
    info = nd(nt, "ShaderNodeObjectInfo")

    # tono: manchas grandes + variación por grano
    n1 = nd(nt, "ShaderNodeTexNoise", Scale=1.3, Detail=6.0, Roughness=0.55)
    ln(nt, co, n1.inputs["Vector"])
    rampa = nd(nt, "ShaderNodeValToRGB")
    el = rampa.color_ramp.elements
    el[0].position, el[0].color = 0.28, lin("#25170e")
    el[1].position, el[1].color = 0.74, lin("#5a3b24")
    e = el.new(0.50)
    e.color = lin("#3d2717")
    ln(nt, n1.outputs["Fac"], rampa.inputs["Fac"])
    hsv = nd(nt, "ShaderNodeHueSaturation")
    ln(nt, rampa.outputs["Color"], hsv.inputs["Color"])
    ln(nt, rango(nt, info.outputs["Random"], 0, 1, 0.82, 1.20), hsv.inputs["Value"])
    ln(nt, rango(nt, mate(nt, "FRACT", mate(nt, "MULTIPLY", info.outputs["Random"], 7.31)), 0, 1, 0.485, 0.515),
       hsv.inputs["Hue"])
    ln(nt, rango(nt, mate(nt, "FRACT", mate(nt, "MULTIPLY", info.outputs["Random"], 13.7)), 0, 1, 0.80, 1.0),
       hsv.inputs["Saturation"])
    col = hsv.outputs["Color"]
    # aristas y puntas algo más tostadas
    geo = nd(nt, "ShaderNodeNewGeometry")
    borde = rango(nt, geo.outputs["Pointiness"], 0.50, 0.58, 1.0, 0.72)
    mul = nt.nodes.new("ShaderNodeMix")
    mul.data_type = "RGBA"
    mul.blend_type = "MULTIPLY"
    sock(mul, "Factor", "VALUE").default_value = 1.0
    ln(nt, col, sock(mul, "A", "RGBA"))
    cmb = nd(nt, "ShaderNodeCombineColor")
    for i in range(3):
        ln(nt, borde, cmb.inputs[i])
    ln(nt, cmb.outputs[0], sock(mul, "B", "RGBA"))
    col = sock(mul, "Result", "RGBA", True)

    # cascarilla (silverskin) clara dentro de la ranura, en parches
    surco = nd(nt, "ShaderNodeAttribute", attribute_type="GEOMETRY", attribute_name="surco")
    n4 = nd(nt, "ShaderNodeTexNoise", Scale=9.0, Detail=3.0)
    ln(nt, co, n4.inputs["Vector"])
    cas = mate(nt, "MULTIPLY", rango(nt, surco.outputs["Fac"], 0.12, 0.55, 0.0, 1.0, "SMOOTHSTEP"),
               rango(nt, n4.outputs["Fac"], 0.42, 0.62, 0.0, 1.0), clamp=True)
    col = mezcla(nt, mate(nt, "MULTIPLY", cas, cascarilla), col, lin("#85694b"))

    # rugosidad y aceite en parches
    n2 = nd(nt, "ShaderNodeTexNoise", Scale=4.0, Detail=4.0)
    ln(nt, co, n2.inputs["Vector"])
    rug = rango(nt, n2.outputs["Fac"], 0.35, 0.65, 0.36, 0.62)
    rug = mate(nt, "ADD", rug, mate(nt, "MULTIPLY", cas, 0.45), clamp=True)
    n3 = nd(nt, "ShaderNodeTexNoise", Scale=2.2, Detail=2.0)
    ln(nt, co, n3.inputs["Vector"])
    aceite = mate(nt, "MULTIPLY", rango(nt, n3.outputs["Fac"], 0.42, 0.66, 0.0, 0.55, "SMOOTHSTEP"),
                  mate(nt, "SUBTRACT", 1.0, cas), clamp=True)
    # aceite distinto por grano (unos recién tostados, brillantes; otros más secos)
    aceite = mate(nt, "MULTIPLY", aceite, rango(nt, mate(nt, "FRACT", mate(nt, "MULTIPLY", info.outputs["Random"], 3.7)),
                                                 0, 1, 0.35, 1.45))

    # relieve: arrugas a lo largo + poros
    # arrugas: ruido estirado a lo largo (X) + poros finos + grietas suaves (voronoi)
    est = nd(nt, "ShaderNodeVectorMath", operation="MULTIPLY")
    ln(nt, co, est.inputs[0])
    est.inputs[1].default_value = (0.6, arrugas, arrugas)
    arr = nd(nt, "ShaderNodeTexNoise", Scale=5.0, Detail=5.0, Roughness=0.6, Distortion=0.4)
    ln(nt, est.outputs[0], arr.inputs["Vector"])
    n5 = nd(nt, "ShaderNodeTexNoise", Scale=60.0, Detail=2.0)
    ln(nt, co, n5.inputs["Vector"])
    gri = nd(nt, "ShaderNodeTexVoronoi", Scale=9.0, feature="DISTANCE_TO_EDGE")
    ln(nt, co, gri.inputs["Vector"])
    grieta = rango(nt, gri.outputs["Distance"], 0.0, 0.025, -1.0, 0.0)
    alt = mate(nt, "ADD", mate(nt, "MULTIPLY", arr.outputs["Fac"], 0.65), mate(nt, "MULTIPLY", n5.outputs["Fac"], 0.25))
    alt = mate(nt, "ADD", alt, mate(nt, "MULTIPLY", grieta, grieta_k))
    bump = nd(nt, "ShaderNodeBump", Strength=relieve, Distance=bump_dist)
    ln(nt, alt, bump.inputs["Height"])

    b = nd(nt, "ShaderNodeBsdfPrincipled")
    ln(nt, col, b.inputs["Base Color"])
    ln(nt, rug, b.inputs["Roughness"])
    ln(nt, aceite, b.inputs["Coat Weight"])
    b.inputs["Coat Roughness"].default_value = 0.16
    b.inputs["Coat IOR"].default_value = 1.45
    b.inputs["Specular IOR Level"].default_value = 0.45
    ln(nt, bump.outputs["Normal"], b.inputs["Normal"])
    ln(nt, bump.outputs["Normal"], b.inputs["Coat Normal"])
    return b.outputs[0], bump.outputs["Normal"]


def mat_tostado(nombre, largo, relieve=0.45, grieta_k=0.025, cascarilla=0.55, arrugas=8.0):
    m, nt, out = material_vacio(nombre)
    sh, _ = nodos_tostado(nt, 1.0 / largo, largo * 0.012, relieve, grieta_k, cascarilla, arrugas)
    ln(nt, sh, out.inputs["Surface"])
    return m


def mat_interior(nombre, largo, grueso):
    """Corte longitudinal (por la ranura) de un grano tostado: endospermo denso, marrón medio casi uniforme y mate, de
    grano muy fino (sin vetas, capas ni moteado grande), apenas más oscuro junto a la cáscara (el tueste entra de fuera
    hacia dentro), y la línea pálida de la cascarilla del pliegue que nace en el borde de la ranura y se curva hacia
    dentro. largo y grueso (T) del grano en metros: el perfil del corte es el de forma_grano en y = 0."""
    m, nt, out = material_vacio(nombre)
    tc = nd(nt, "ShaderNodeTexCoord")
    vm = nd(nt, "ShaderNodeVectorMath", operation="SCALE")
    ln(nt, tc.outputs["Object"], vm.inputs[0])
    vm.inputs["Scale"].default_value = 1.0 / largo
    co = vm.outputs[0]                                   # en largos de grano
    Tl = grueso / largo
    sep = nd(nt, "ShaderNodeSeparateXYZ")
    ln(nt, co, sep.inputs[0])
    X, Z = sep.outputs["X"], sep.outputs["Z"]
    # perfil del corte (forma_grano en y = 0): borde de la ranura z_c(t) y lomo z_t(t), t = 2x
    t = mate(nt, "ABSOLUTE", mate(nt, "MULTIPLY", X, 2.0))
    r = mate(nt, "SQRT", mate(nt, "MAXIMUM", 0.0, mate(nt, "SUBTRACT", 1.0, mate(nt, "POWER", t, 2.3))))
    z_t = mate(nt, "MULTIPLY", 0.64 * Tl, mate(nt, "POWER", r, 0.85))
    cierre = rango(nt, mate(nt, "DIVIDE", mate(nt, "SUBTRACT", 1.0, t), 0.24), 0.0, 1.0, 0.0, 1.0, "SMOOTHSTEP")
    z_c = mate(nt, "ADD", mate(nt, "MULTIPLY", -0.36 * Tl, mate(nt, "POWER", r, 0.6)),
               mate(nt, "MULTIPLY", 0.56 * Tl, cierre))
    alto = mate(nt, "MAXIMUM", mate(nt, "SUBTRACT", z_t, z_c), 1e-4)
    # distancia al borde del corte (en largos): el tueste oscurece una franja fina junto a la cáscara
    borde = mate(nt, "MINIMUM", mate(nt, "SUBTRACT", Z, z_c), mate(nt, "SUBTRACT", z_t, Z))
    tostado = rango(nt, borde, 0.0, 0.030, 1.0, 0.0, "SMOOTHSTEP")
    # grano fino: ruido de alta frecuencia de poca amplitud + poros diminutos
    fino = nd(nt, "ShaderNodeTexNoise", Scale=320.0, Detail=3.0, Roughness=0.6)
    ln(nt, co, fino.inputs["Vector"])
    poro = nd(nt, "ShaderNodeTexVoronoi", Scale=170.0, feature="F1")
    ln(nt, co, poro.inputs["Vector"])
    medio = nd(nt, "ShaderNodeTexNoise", Scale=7.0, Detail=2.0)
    ln(nt, co, medio.inputs["Vector"])
    col = mezcla(nt, rango(nt, medio.outputs["Fac"], 0.3, 0.7, 0.0, 1.0), lin("#5b3920"), lin("#634026"))
    col = mezcla(nt, rango(nt, fino.outputs["Fac"], 0.35, 0.65, 0.0, 0.22), col, lin("#3e2512"))
    col = mezcla(nt, rango(nt, fino.outputs["Fac"], 0.55, 0.80, 0.0, 0.16), col, lin("#7a5333"))
    col = mezcla(nt, rango(nt, poro.outputs["Distance"], 0.0, 0.10, 0.55, 0.0, "SMOOTHSTEP"), col, lin("#2e1a0c"))
    col = mezcla(nt, mate(nt, "MULTIPLY", tostado, 0.65), col, lin("#33200f"))
    # cascarilla del pliegue: nace en el borde de la ranura cerca de las puntas y se mete hasta ~45 % del grueso
    # del corte a mitad del largo (el grano está plegado sobre sí mismo); fina, pálida y con cortes
    campana = mate(nt, "MAXIMUM", 0.0, mate(nt, "SUBTRACT", 1.0, mate(nt, "POWER", mate(nt, "DIVIDE",
                   mate(nt, "SUBTRACT", mate(nt, "MULTIPLY", X, 2.0), 0.12), 0.80), 2.0)))
    z_l = mate(nt, "ADD", z_c, mate(nt, "MULTIPLY", alto, mate(nt, "ADD", 0.16, mate(nt, "MULTIPLY", 0.36, campana))))
    d = mate(nt, "ABSOLUTE", mate(nt, "SUBTRACT", Z, z_l))
    corte = nd(nt, "ShaderNodeTexNoise", Scale=9.0, Detail=1.0)
    ln(nt, co, corte.inputs["Vector"])
    vivo = mate(nt, "MULTIPLY", rango(nt, corte.outputs["Fac"], 0.36, 0.46, 0.0, 1.0),
                mate(nt, "GREATER_THAN", campana, 0.02))
    linea = mate(nt, "MULTIPLY", rango(nt, d, 0.0012, 0.0040, 0.85, 0.0, "SMOOTHSTEP"), vivo, clamp=True)
    halo = mate(nt, "MULTIPLY", rango(nt, d, 0.004, 0.014, 0.35, 0.0, "SMOOTHSTEP"), vivo)
    col = mezcla(nt, halo, col, lin("#3a2312"))
    col = mezcla(nt, linea, col, lin("#a38a66"))
    bump = nd(nt, "ShaderNodeBump", Strength=0.18, Distance=largo * 0.003)
    ln(nt, mate(nt, "ADD", fino.outputs["Fac"], mate(nt, "MULTIPLY", poro.outputs["Distance"], 0.6)),
       bump.inputs["Height"])
    b = nd(nt, "ShaderNodeBsdfPrincipled", Roughness=0.78, **{"Specular IOR Level": 0.30})
    ln(nt, col, b.inputs["Base Color"])
    ln(nt, bump.outputs["Normal"], b.inputs["Normal"])
    ln(nt, b.outputs[0], out.inputs["Surface"])
    return m


def mat_mosaico(enc, img):
    """Granos del mosaico de T1. En reposo (atributo de objeto 'suelta' = 0): emisión pura de la foto proyectada
    (sale idéntica a la <img> con la vista Standard), transparente fuera del marco redondeado y sin sombra.
    Al soltarse: la foto queda 'impresa' en el lomo del grano (base + algo de emisión) y el resto es grano tostado."""
    m, nt, out = material_vacio(f"grano_mosaico_{enc}")
    m.cycles.emission_sampling = "NONE"
    suelta = nd(nt, "ShaderNodeAttribute", attribute_type="OBJECT", attribute_name="suelta").outputs["Fac"]
    cara = nd(nt, "ShaderNodeAttribute", attribute_type="GEOMETRY", attribute_name="cara").outputs["Fac"]
    uvf = nd(nt, "ShaderNodeUVMap", uv_map="foto")
    tex = nd(nt, "ShaderNodeTexImage", image=img, extension="EXTEND", interpolation="Linear")
    ln(nt, uvf.outputs["UV"], tex.inputs["Vector"])
    foto = tex.outputs["Color"]

    # marco redondeado en coordenadas del marco (UV 'marco' = x, y en anchos de marco, centrado)
    fw, fh = PX_MARCO[enc]
    hh = 0.5 * fh / fw
    r = RADIO[enc]
    uvm = nd(nt, "ShaderNodeUVMap", uv_map="marco")
    sep = nd(nt, "ShaderNodeSeparateXYZ")
    ln(nt, uvm.outputs["UV"], sep.inputs[0])
    dist = sdf_caja(nt, sep.outputs["X"], sep.outputs["Y"], 0.5, hh, r)
    px = 1.0 / fw
    dentro = rango(nt, dist, -0.5 * px, 0.5 * px, 1.0, 0.0)

    tost, normal = nodos_tostado(nt, 1.0 / GRANO_L, GRANO_L * 0.012)
    em_reposo = nd(nt, "ShaderNodeEmission", Strength=1.0)
    ln(nt, foto, em_reposo.inputs["Color"])
    impreso = nd(nt, "ShaderNodeBsdfPrincipled", Roughness=0.45, **{"Specular IOR Level": 0.40,
                                                                      "Coat Weight": 0.35, "Coat Roughness": 0.18})
    ln(nt, mezcla(nt, 0.40, foto, lin("#4a2f1c"), "MULTIPLY"), impreso.inputs["Base Color"])
    ln(nt, normal, impreso.inputs["Normal"])
    em_vuelo = nd(nt, "ShaderNodeEmission", Strength=0.12)
    ln(nt, foto, em_vuelo.inputs["Color"])
    suma = nd(nt, "ShaderNodeAddShader")
    ln(nt, impreso.outputs[0], suma.inputs[0])
    ln(nt, em_vuelo.outputs[0], suma.inputs[1])
    sh_foto = nd(nt, "ShaderNodeMixShader")
    ln(nt, suelta, sh_foto.inputs[0])
    ln(nt, em_reposo.outputs[0], sh_foto.inputs[1])
    ln(nt, suma.outputs[0], sh_foto.inputs[2])

    # cuánto de foto: en reposo todo lo visible; en vuelo el lomo (cara hacia la cámara en reposo), dentro del marco
    tueste = nd(nt, "ShaderNodeAttribute", attribute_type="OBJECT", attribute_name="tueste").outputs["Fac"]
    lomo = mate(nt, "MULTIPLY", rango(nt, cara, 0.45, 0.80, 0.0, 1.0, "SMOOTHSTEP"), dentro)
    lomo = mate(nt, "MULTIPLY", lomo, mate(nt, "SUBTRACT", 1.0, tueste))
    m_foto = mate(nt, "ADD", mate(nt, "MULTIPLY", mate(nt, "SUBTRACT", 1.0, suelta), 1.0),
                  mate(nt, "MULTIPLY", suelta, lomo), clamp=True)
    sh = nd(nt, "ShaderNodeMixShader")
    ln(nt, m_foto, sh.inputs[0])
    ln(nt, tost, sh.inputs[1])
    ln(nt, sh_foto.outputs[0], sh.inputs[2])

    # alfa: en reposo solo dentro del marco; al soltarse, el grano entero
    alfa = mate(nt, "ADD", dentro, suelta, clamp=True)
    transp = nd(nt, "ShaderNodeBsdfTransparent")
    sh2 = nd(nt, "ShaderNodeMixShader")
    ln(nt, alfa, sh2.inputs[0])
    ln(nt, transp.outputs[0], sh2.inputs[1])
    ln(nt, sh.outputs[0], sh2.inputs[2])
    # (en reposo los granos solo son visibles a la cámara: poner() apaga sus rayos de sombra/difusos/brillo)
    ln(nt, sh2.outputs[0], out.inputs["Surface"])
    return m


def mat_respaldo(enc, img):
    """Respaldo del mosaico en reposo: la misma foto (emisión pura) en un plano detrás de los granos, recortada al
    marco redondeado. Tapa cualquier rendija sub-píxel entre óvalos; poner() lo apaga al empezar la onda."""
    m, nt, out = material_vacio(f"respaldo_{enc}")
    m.cycles.emission_sampling = "NONE"
    uv = nd(nt, "ShaderNodeUVMap", uv_map="UVMap")
    tex = nd(nt, "ShaderNodeTexImage", image=img, extension="EXTEND", interpolation="Linear")
    ln(nt, uv.outputs["UV"], tex.inputs["Vector"])
    em = nd(nt, "ShaderNodeEmission", Strength=1.0)
    ln(nt, tex.outputs["Color"], em.inputs["Color"])
    fw, fh = PX_MARCO[enc]
    hh, r = 0.5 * fh / fw, RADIO[enc]
    sep = nd(nt, "ShaderNodeSeparateXYZ")
    ln(nt, uv.outputs["UV"], sep.inputs[0])
    X = mate(nt, "SUBTRACT", sep.outputs["X"], 0.5)
    Y = mate(nt, "MULTIPLY", mate(nt, "SUBTRACT", sep.outputs["Y"], 0.5), fh / fw)
    dist = sdf_caja(nt, X, Y, 0.5, hh, r)
    dentro = rango(nt, dist, -0.5 / fw, 0.5 / fw, 1.0, 0.0)
    # la onda se come el respaldo: solo queda donde los granos siguen quietos (distancia al impacto > 'radio')
    ix, iy = IMPACTO_UV[enc]
    rx = mate(nt, "SUBTRACT", sep.outputs["X"], ix)
    ry = mate(nt, "MULTIPLY", mate(nt, "SUBTRACT", mate(nt, "SUBTRACT", 1.0, sep.outputs["Y"]), iy), fh / fw)
    dimp = mate(nt, "SQRT", mate(nt, "ADD", mate(nt, "MULTIPLY", rx, rx), mate(nt, "MULTIPLY", ry, ry)))
    radio = nd(nt, "ShaderNodeAttribute", attribute_type="OBJECT", attribute_name="radio").outputs["Fac"]
    dentro = mate(nt, "MULTIPLY", dentro, mate(nt, "GREATER_THAN", dimp, radio))
    tr = nd(nt, "ShaderNodeBsdfTransparent")
    mx = nd(nt, "ShaderNodeMixShader")
    ln(nt, dentro, mx.inputs[0])
    ln(nt, tr.outputs[0], mx.inputs[1])
    ln(nt, em.outputs[0], mx.inputs[2])
    ln(nt, mx.outputs[0], out.inputs["Surface"])
    return m


def mat_receptor(nombre):
    m, nt, out = material_vacio(nombre)
    b = nd(nt, "ShaderNodeBsdfPrincipled", Roughness=0.9)
    b.inputs["Base Color"].default_value = lin("#808080")
    ln(nt, b.outputs[0], out.inputs["Surface"])
    return m


# --- geometría del grano --------------------------------------------------------------------------------------
def forma_grano(largo, semilla, n_l=24, n_v=36, curva=0.10, irreg=1.0, surco=True, ancho=None, grueso=None):
    """Grano de arábica tostado: óvalo con lomo abombado (+Z local), cara plana (-Z) con la ranura en S a lo largo
    de X, labios algo levantados y forma irregular por grano. Devuelve (verts, caras, surco por vértice)."""
    rnd = random.Random(semilla)
    fw_, ft_ = rnd.uniform(0.95, 1.05), rnd.uniform(0.94, 1.06)
    W = ancho if ancho else GRANO_W * largo * fw_
    T = grueso if grueso else GRANO_T * largo * ft_
    t_up, t_dn = 0.64 * T, 0.36 * T
    off = Vector((rnd.uniform(-90, 90), rnd.uniform(-90, 90), rnd.uniform(-90, 90)))
    asim = rnd.uniform(-0.07, 0.07)
    fase = rnd.uniform(-0.4, 0.4)
    ts = [-math.cos(math.pi * i / (n_l - 1)) for i in range(1, n_l - 1)]
    fis = []
    for j in range(n_v):
        s = -1 + 2 * j / n_v
        fis.append(-math.pi / 2 + math.pi * s * (0.36 + 0.64 * s * s))
    vs, sur = [], []
    for t in ts:
        r = max(0.0, 1 - abs(t) ** 2.3) ** 0.5
        a = 0.5 * W * r * (1 + asim * t)
        for fi in fis:
            c, sn = math.cos(fi), math.sin(fi)
            y = a * c
            if sn >= 0:
                z = t_up * r ** 0.85 * sn ** 0.80
            else:
                z = -t_dn * r ** 0.6 * (-sn) ** 0.55
            k = 0.0
            if surco and sn < 0:
                yc = curva * 0.5 * W * math.sin(2.3 * t + fase) * r
                ws = 0.045 * 0.5 * W * (0.55 + 0.45 * r)
                cierre = suave((1 - abs(t)) / 0.24) * min(1.0, -sn * 3)
                k = math.exp(-((y - yc) / ws) ** 2) * cierre
                z += 0.46 * T * k
                z += 0.10 * T * math.exp(-((y - yc) / (0.32 * 0.5 * W)) ** 2) * cierre    # pliegue ancho
            nv = noise.noise(Vector((t * 1.5, c * 1.2, sn * 1.2)) + off)
            f = 1 + 0.045 * irreg * nv
            vs.append((0.5 * largo * t * (1 + 0.01 * irreg * nv), y * f, z * (f if z > 0 else 1 + 0.25 * (f - 1))))
            sur.append(k)
    n_r = len(ts)
    polo0 = len(vs)
    vs.append((-0.5 * largo, 0.0, 0.08 * T))
    sur.append(0.0)
    polo1 = len(vs)
    vs.append((0.5 * largo, 0.0, 0.08 * T))
    sur.append(0.0)
    caras = []
    for i in range(n_r - 1):
        for j in range(n_v):
            a0 = i * n_v + j
            a1 = i * n_v + (j + 1) % n_v
            caras.append((a0, a1, a1 + n_v, a0 + n_v))
    for j in range(n_v):
        caras.append((polo0, (j + 1) % n_v, j))
        caras.append((polo1, (n_r - 1) * n_v + j, (n_r - 1) * n_v + (j + 1) % n_v))
    return vs, caras, sur, (W, T, t_up, t_dn)


def malla(nombre, vs, caras, sur=None, mat=None, suave_=True):
    me = bpy.data.meshes.new(nombre)
    me.from_pydata(vs, [], caras)
    me.update()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    if sur is not None:
        at = me.attributes.new("surco", "FLOAT", "POINT")
        at.data.foreach_set("value", np.asarray(sur, np.float32))
    if suave_:
        me.shade_smooth()
    if mat:
        me.materials.append(mat)
    me.update()
    return me


def objeto(nombre, datos, col):
    o = bpy.data.objects.new(nombre, datos)
    col.objects.link(o)
    return o


def coleccion(nombre, padre=None):
    c = bpy.data.collections.new(nombre)
    (padre or bpy.context.scene.collection).children.link(c)
    return c


def verts_mundo(o):
    me = o.data
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3).astype(np.float64)
    M = np.array(o.matrix_world)
    return co @ M[:3, :3].T + M[:3, 3]


def proyectar(cam, pts, res):
    """Puntos del mundo -> (u, v) del lienzo (0..1, v hacia arriba) con la matriz de proyección real de la cámara."""
    dg = bpy.context.evaluated_depsgraph_get()
    P = np.array(cam.calc_matrix_camera(dg, x=res[0], y=res[1], scale_x=1.0, scale_y=1.0))
    V = np.array(cam.matrix_world.inverted())
    h = np.c_[pts, np.ones(len(pts))] @ (P @ V).T
    return (h[:, :2] / h[:, 3:4] + 1.0) * 0.5


def a_marco(uv, enc):
    """(u, v) del lienzo -> (fx, fy) del marco: 0..1, y hacia abajo."""
    Cw, Ch, ml, mt = lienzo(enc)
    fw, fh = PX_MARCO[enc]
    return np.c_[(uv[:, 0] * Cw - ml) / fw, ((1 - uv[:, 1]) * Ch - mt) / fh]


# --- escena común ---------------------------------------------------------------------------------------------
def render_base():
    L.render_ajustes()
    sc = bpy.context.scene
    sc.render.fps = FPS
    sc.frame_start, sc.frame_end = SF(0), SF(N - 1)
    sc.render.film_transparent = True
    L.enum(sc.render.image_settings, "color_mode", "RGBA")
    L.enum(sc.render.image_settings, "color_depth", "8")
    sc.render.use_motion_blur = True
    sc.render.motion_blur_shutter = 0.3
    cy = sc.cycles
    cy.caustics_reflective = cy.caustics_refractive = False
    cy.max_bounces = 8
    cy.transmission_bounces = 4
    cy.transparent_max_bounces = 12
    cy.glossy_bounces = 4
    cy.diffuse_bounces = 3
    cy.samples = 128
    cy.adaptive_threshold = 0.015
    w = sc.world
    bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (0.80, 0.74, 0.68, 1)
    bg.inputs["Strength"].default_value = 0.10


def camara(nombre, col, loc, rot, enc, lente):
    c = bpy.data.cameras.new(nombre)
    c.lens = lente
    c.sensor_width = 36.0
    c.sensor_fit = "HORIZONTAL"
    c.clip_start = 0.005
    c.clip_end = 5.0
    c.dof.use_dof = True
    c.dof.aperture_fstop = 8.0
    o = objeto(nombre, c, col)
    o.location = loc
    o.rotation_euler = rot
    return o


def distancia_camara(enc, ancho_m, tr="t1"):
    Cw, Ch, ml, mt = lienzo(enc)
    k = ancho_m / PX_MARCO[enc][0]
    return Cw * k * LENTE[tr] / 36.0, k


def empuje(f, enc):
    """Acercamiento de cámara (fracción de la distancia) en el fotograma f: 0 en el primer y último fotograma de cada
    transición (costuras exactas con las <img>), máximo a la mitad, con derivada nula en los extremos."""
    if f <= T1[1]:
        a, b, A = F_IMPACTO, T1[1], EMPUJE["t1"]
    else:
        a, b, A = T2[0], T2[1], EMPUJE["t2"]
    u = min(1.0, max(0.0, (f - a) / (b - a)))
    return A * math.sin(math.pi * u) ** 2


def ancla(enc, tr):
    """Punto del escenario (fracción x, y) hacia el que avanza la cámara: la acción."""
    return IMPACTO_UV[enc] if tr == "t1" else PORTAL_UV[enc]


def area(nombre, col, pos, mira, w, h, clave, escala, color=(1.0, 0.975, 0.95)):
    l = bpy.data.lights.new(nombre, "AREA")
    L.enum(l, "shape", "RECTANGLE")
    l.size, l.size_y = w, h
    l.energy = LUCES[clave] * escala
    l.color = color
    o = objeto(nombre, l, col)
    o.location = pos
    o.rotation_euler = (Vector(mira) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    o["clave"] = clave
    o["base"] = escala
    return o


def sin_sombra(o):
    """La luz no proyecta sombra (ni sobre el receptor ni entre granos)."""
    for obj, prop in ((o.data, "use_shadow"), (getattr(o.data, "cycles", None), "cast_shadow")):
        if obj is not None and hasattr(obj, prop):
            setattr(obj, prop, False)


def plano(nombre, col, centro, ancho, alto, normal_y=False, mat=None):
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5)
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    if mat:
        me.materials.append(mat)
    o = objeto(nombre, me, col)
    o.location = centro
    o.scale = (ancho, alto, 1)
    if normal_y:
        o.rotation_euler = (math.pi / 2, 0, 0)    # normal hacia -Y (mira a la cámara de T1)
    return o


def caja_pasiva(nombre, col, centro, dims):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    o = objeto(nombre, me, col)
    o.location = centro
    o.scale = dims
    o.hide_render = True
    o.display_type = "WIRE"
    return o


def cuerpos(objs, tipo, forma, masa=0.00015, friccion=0.5, rebote=0.35, margen=0.0002):
    vl = bpy.context.view_layer
    for o in vl.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    vl.objects.active = objs[0]
    bpy.ops.rigidbody.objects_add(type=tipo)
    for o in objs:
        rb = o.rigid_body
        rb.collision_shape = forma
        rb.use_margin = True
        rb.collision_margin = margen
        rb.friction = friccion
        rb.restitution = rebote
        if tipo == "ACTIVE":
            rb.mass = masa
            rb.linear_damping = 0.04
            rb.angular_damping = 0.08
            rb.use_deactivation = False
        o.select_set(False)


def soltar(o, f_suelta, pos, rot_q, vel, omega, visual=None, tueste=2):
    """Cinemático en reposo hasta f_suelta-1; entre f_suelta-1 y f_suelta se mueve vel*DT (y gira omega*DT); en
    f_suelta+1 pasa a dinámico y Bullet hereda esa velocidad (lineal y angular)."""
    o.rotation_mode = "QUATERNION"
    o.location = pos
    o.rotation_quaternion = rot_q
    o.keyframe_insert("location", frame=SF(f_suelta - 1))
    o.keyframe_insert("rotation_quaternion", frame=SF(f_suelta - 1))
    w = Vector(omega)
    dq = Quaternion(w.normalized(), w.length * DT) if w.length > 1e-9 else Quaternion()
    o.location = Vector(pos) + Vector(vel) * DT
    o.rotation_quaternion = dq @ rot_q
    o.keyframe_insert("location", frame=SF(f_suelta))
    o.keyframe_insert("rotation_quaternion", frame=SF(f_suelta))
    o.rigid_body.kinematic = True
    o.keyframe_insert("rigid_body.kinematic", frame=SF(f_suelta))
    o.rigid_body.kinematic = False
    o.keyframe_insert("rigid_body.kinematic", frame=SF(f_suelta + 1))
    o.rigid_body.kinematic = True
    if visual is not None:
        visual["f_suelta"] = f_suelta
        visual["suelta"] = 0.0
        visual.keyframe_insert('["suelta"]', frame=SF(f_suelta - 1))
        # la impresión de la foto se "tuesta" en `tueste` fotogramas (0 = ya tostado al soltarse); la cáscara del
        # grano se ve desde el primer fotograma en movimiento (suelta = 1 en f_suelta)
        visual["tueste"] = 0.0 if tueste > 0 else 1.0
        visual.keyframe_insert('["tueste"]', frame=SF(f_suelta - 1))
        if tueste > 0:
            visual["tueste"] = 0.30
            visual.keyframe_insert('["tueste"]', frame=SF(f_suelta))
            visual["tueste"] = 1.0
            visual.keyframe_insert('["tueste"]', frame=SF(f_suelta + tueste))
        visual["suelta"] = 1.0
        visual.keyframe_insert('["suelta"]', frame=SF(f_suelta))
        visual["suelta"] = 0.0


def colgar(visual, proxy):
    """El grano visible cuelga del casco de física (mismo espacio local)."""
    visual.parent = proxy
    visual.matrix_parent_inverse = Matrix.Identity(4)
    visual.matrix_basis = Matrix.Identity(4)


def casco(nombre, col, largo, semilla, ancho, grueso, encoge=0.92):
    vs, cs, _, _ = forma_grano(largo, semilla, n_l=9, n_v=12, irreg=0.0, surco=False, ancho=ancho, grueso=grueso)
    vs = [(x * encoge, y * encoge, z * 0.96) for x, y, z in vs]
    o = objeto(nombre, malla(nombre, vs, cs, suave_=False), col)
    o.hide_render = True
    o.display_type = "WIRE"
    return o


# --- T1: la foto se vuelve granos -------------------------------------------------------------------------------
def escena_t1(enc, img, M):
    sc = bpy.context.scene
    org = ORIGEN[("t1", enc)]
    col = coleccion(f"t1_{enc}")
    fw_m = ANCHO_T1[enc]
    fw, fh = PX_MARCO[enc]
    D, k = distancia_camara(enc, fw_m)
    fh_m = fh * k
    Cw, Ch, ml, mt = lienzo(enc)
    ccx = (Cw / 2 - ml - fw / 2) * k
    ccy = (Ch / 2 - mt - fh / 2) * k
    cam = camara(f"cam_t1_{enc}", col, org + Vector((ccx, -D, -ccy)), (math.pi / 2, 0, 0), enc, LENTE["t1"])
    cam.data.dof.focus_distance = D
    cam["reposo"] = cam.location.copy()

    def mundo(fx, fy, y=0.0):     # (fx, fy) del marco -> mundo sobre la pared (y = profundidad)
        return org + Vector(((fx - 0.5) * fw_m, y, (0.5 - fy) * fh_m))

    # pared = receptor de sombra (cubre todo el lienzo) + colisionador pasivo detrás
    rec = plano(f"receptor_t1_{enc}", col, org + Vector((ccx, 0.0, -ccy)), Cw * k * 1.3, Ch * k * 1.3, True,
                M["receptor"])
    rec.is_shadow_catcher = True
    # respaldo: plano del marco con la foto, a ras de la pared (solo cámara, solo en reposo)
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5)
    me = bpy.data.meshes.new(f"respaldo_t1_{enc}")
    bm.to_mesh(me)
    bm.free()
    lay = me.uv_layers.new(name="UVMap")
    for lp in me.loops:
        co = me.vertices[lp.vertex_index].co
        lay.data[lp.index].uv = (co.x + 0.5, co.y + 0.5)
    me.materials.append(M[f"respaldo_{enc}"])
    res_ = objeto(me.name, me, col)
    res_.matrix_world = Matrix.Translation(org + Vector((0, -0.0001, 0))) @ Matrix.Rotation(math.pi / 2, 4, "X") \
        @ Matrix.Diagonal((fw_m, fh_m, 1, 1))
    res_.visible_shadow = res_.visible_diffuse = res_.visible_glossy = res_.visible_transmission = False
    res_["radio"] = 0.0
    pared = caja_pasiva(f"pared_t1_{enc}", col, org + Vector((ccx, 0.01, -ccy)), (Cw * k * 3, 0.02, Ch * k * 3))
    # repisa invisible justo bajo el borde inferior de la pantalla: algunos granos rebotan ahí antes de salir
    # (inclinada hacia la cámara: rebotan y resbalan fuera; queda por debajo de los granos del borde)
    repisa = caja_pasiva(f"repisa_t1_{enc}", col, org + Vector((0.10 * fw_m, -0.010, -fh_m / 2 - 0.016)),
                         (0.60 * fw_m, 0.020, 0.004))
    repisa.rotation_euler = (math.radians(28), 0, 0)

    # luces (relativas al marco): principal cálida arriba-izquierda-delante, relleno, cenital rasante
    e = fw_m / 0.142
    area(f"luz_t1_{enc}", col, org + Vector((-0.9, -1.25, 1.0)) * fw_m * 2.4, org, 0.18 * e, 0.18 * e,
         "luz_t1", e * e, (1.0, 0.95, 0.90))
    area(f"relleno_t1_{enc}", col, org + Vector((1.2, -1.4, -0.2)) * fw_m * 2.4, org, 0.40 * e, 0.40 * e,
         "relleno_t1", e * e, (0.95, 0.97, 1.0))
    area(f"rasante_t1_{enc}", col, org + Vector((0.2, -0.35, 1.3)) * fw_m * 2.4, org + Vector((0, -0.01, 0)),
         0.35 * e, 0.08 * e, "rasante_t1", e * e)
    # contraluces casi a ras de la pared (arriba-derecha, arriba e izquierda-abajo), SIN sombra (no rayan el receptor):
    # dibujan un filo claro y brillos de aceite en el contorno de cada cáscara, que así se separa de las fotos oscuras
    for o_ in (area(f"contra_t1_{enc}", col, org + Vector((0.75, -0.06, 0.85)) * fw_m * 2.4,
                    org + Vector((0, -0.03, 0)), 0.30 * e, 0.06 * e, "contra_t1", e * e, (1.0, 0.93, 0.85)),
               area(f"filo_t1_{enc}", col, org + Vector((-0.10, -0.035, 1.05)) * fw_m * 2.4,
                    org + Vector((0.05 * fw_m, -0.025, 0)), 0.55 * e, 0.05 * e, "filo_t1", e * e, (1.0, 0.92, 0.82)),
               area(f"filo2_t1_{enc}", col, org + Vector((-1.05, -0.05, -0.45)) * fw_m * 2.4,
                    org + Vector((0, -0.03, 0)), 0.06 * e, 0.40 * e, "filo2_t1", e * e, (0.92, 0.95, 1.0))):
        sin_sombra(o_)

    # mosaico: retículo hexagonal de óvalos que se solapan en 3 capas de profundidad (cubre el marco sin huecos)
    a = 0.5 * GRANO_L
    b = 0.5 * GRANO_W * GRANO_L
    s = a / COBERTURA
    dz = s * math.sqrt(3) / 2 * (b / a)
    rnd = random.Random(11 if enc == "d" else 12)
    granos = []        # (centro_x, centro_z, capa, giro, largo, semilla)
    j = 0
    z = -fh_m / 2 - b
    while z <= fh_m / 2 + b:
        x = -fw_m / 2 - a - (s / 2 if j % 2 else 0)
        i = 0
        while x <= fw_m / 2 + a:
            q = i - (j - (j & 1)) // 2
            capa = (q - j) % 3
            granos.append((x + rnd.uniform(-0.07, 0.07) * s, z + rnd.uniform(-0.07, 0.07) * dz, capa,
                           rnd.uniform(-0.26, 0.26), GRANO_L * rnd.uniform(0.94, 1.06), rnd.randrange(10 ** 6)))
            x += s
            i += 1
        z += dz
        j += 1

    vis = []
    R0 = Matrix.Rotation(-math.pi / 2, 4, "X")      # cara plana (-Z local, la ranura) hacia la cámara (-Y)

    def hacer(n, gx, gz, capa, giro, largo, semilla):
        vs, cs, sur, (W, T, t_up, t_dn) = forma_grano(largo, semilla)
        me = malla(f"g1{enc}_{n:03d}", vs, cs, sur, M[f"mosaico_{enc}"])
        o = objeto(me.name, me, col)
        yc = -t_up - 0.0003 - capa * CAPA          # lomo contra la pared, cara plana (ranura) hacia la cámara
        o.matrix_world = Matrix.Translation(org + Vector((gx, yc, gz))) @ Matrix.Rotation(giro, 4, "Y") @ R0
        o["capa"] = capa
        o["dims"] = (largo, W, T)
        o["semilla"] = semilla
        o["suelta"] = 0.0
        vis.append(o)
        return o

    for n, g in enumerate(granos):
        hacer(n, *g)
    bpy.context.view_layer.update()

    # cobertura: rayos desde la cámara a una rejilla del marco; donde no hay grano se añade uno delante
    for vuelta in range(5):
        dg = bpy.context.evaluated_depsgraph_get()
        huecos = []
        nx, ny = (256, 144) if enc == "d" else (120, 180)
        for iy in range(ny):
            for ix in range(nx):
                fx, fy = (ix + 0.5) / nx, (iy + 0.5) / ny
                p = mundo(fx, fy)
                d = (p - cam.location).normalized()
                ok, loc, nor, idx, ob, mat = sc.ray_cast(dg, cam.location, d)
                if not ok or not ob.name.startswith(f"g1{enc}_"):
                    huecos.append((fx, fy))
        print(f"T1 {enc}: cobertura vuelta {vuelta}: {len(huecos)} huecos de {nx * ny}")
        if not huecos:
            break
        tomados = []
        for fx, fy in huecos:
            if any(abs(fx - u) * fw_m < a * 0.7 and abs(fy - v) * fh_m < b * 0.7 for u, v in tomados):
                continue
            tomados.append((fx, fy))
            p = mundo(fx, fy)
            hacer(len(vis), p.x - org.x, p.z - org.z, 3 + vuelta, rnd.uniform(-0.3, 0.3),
                  GRANO_L * rnd.uniform(0.96, 1.04), rnd.randrange(10 ** 6))
        bpy.context.view_layer.update()
    else:
        raise RuntimeError(f"T1 {enc}: el mosaico no cubre el marco")

    # UV de la foto (proyección desde la cámara en reposo), UV del marco y 'cara' (lomo hacia la cámara)
    res = (Cw, Ch)
    # la textura ya es el recorte de la página a la resolución del marco (un texel por píxel del render)
    for o in vis:
        me = o.data
        pw = verts_mundo(o)
        uv = proyectar(cam, pw, res)
        fxy = a_marco(uv, enc)
        u_img = fxy[:, 0]
        v_img = 1.0 - fxy[:, 1]
        mx = fxy[:, 0] - 0.5
        my = (fxy[:, 1] - 0.5) * fh / fw
        nor = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get("normal", nor)
        R = np.array(o.matrix_world)[:3, :3]
        nw = nor.reshape(-1, 3) @ R.T
        vd = np.array(cam.location) - pw
        vd /= np.linalg.norm(vd, axis=1, keepdims=True)
        cara = (nw * vd).sum(1) / np.maximum(np.linalg.norm(nw, axis=1), 1e-9)
        li = np.empty(len(me.loops), np.int32)
        me.loops.foreach_get("vertex_index", li)
        for nombre, uu, vv in (("foto", u_img, v_img), ("marco", mx, my)):
            lay = me.uv_layers.new(name=nombre)
            lay.data.foreach_set("uv", np.c_[uu[li], vv[li]].astype(np.float32).ravel())
        me.uv_layers.active = me.uv_layers["foto"]
        at = me.attributes.new("cara", "FLOAT", "POINT")
        at.data.foreach_set("value", cara.astype(np.float32))

    # física: casco convexo por grano; onda de suelta desde el impacto
    P = mundo(*IMPACTO_UV[enc])
    cascos = []
    for o in vis:
        largo, W, T = o["dims"]
        c = casco(o.name + "_c", col, largo, o["semilla"], W, T)
        c.matrix_world = o.matrix_world.copy()
        colgar(o, c)
        cascos.append(c)
    cuerpos(cascos, "ACTIVE", "CONVEX_HULL")
    for c in cascos:
        c.rigid_body.kinematic = True
    cuerpos([pared, repisa], "PASSIVE", "BOX")
    for x_ in (pared, repisa):
        x_.rigid_body.restitution = 0.45
        x_.rigid_body.friction = 0.4
    ultimo = 0
    for c, o in zip(cascos, vis):
        p = c.matrix_world.translation
        rel = Vector((p.x - P.x, 0.0, p.z - P.z))
        d = rel.length / fw_m
        fr = F_IMPACTO + 1 + int(round(d / (VEL_ONDA * (1.5 if enc == "m" else 1.0)) + rnd.uniform(0, 1.6)))
        ultimo = max(ultimo, fr)
        er = rel.normalized() if rel.length > 1e-6 else Vector((0, 0, 1))
        # la onda empuja hacia los lados y abajo, poco hacia arriba (si no, la perspectiva los saca por arriba)
        er = Vector((er.x * 0.75, 0.0, er.z * (0.35 if er.z > 0 else 1.0)))
        # onda de choque: los cercanos saltan primero y más fuerte
        vr = 0.30 * math.exp(-d / 0.14) + 0.03 + rnd.uniform(0, 0.04)
        vp = 0.05 + 0.40 * math.exp(-d / 0.16) + rnd.uniform(0, 0.05)
        tueste = 2
        if d < 0.22 and rnd.random() < 0.10:                  # unos pocos salen disparados hacia la cámara
            vp = rnd.uniform(0.9, 1.5)
            vr *= 0.5
            tueste = 0                                       # grandes y desenfocados: grano tostado, sin foto
        elif rnd.random() < 0.25:                            # otros se van rodando contra la pared
            vp *= 0.35
        vel = er * vr + Vector((0, -vp, -rnd.uniform(0.02, 0.12)))
        if vel.z > 0:
            vel.z *= 0.5
        beta = rnd.uniform(-0.7, 0.7) + (0 if rnd.random() < 0.5 else math.pi)
        eje = Vector((math.cos(beta), 0, math.sin(beta)))
        om = eje * rnd.uniform(28, 50) * (1.3 if d < 0.2 else 1.0) + Vector((0, rnd.uniform(-8, 8), 0))
        q = c.matrix_world.to_quaternion()
        soltar(c, fr, c.matrix_world.translation.copy(), q, vel, om, o, tueste)
    print(f"T1 {enc}: {len(vis)} granos en el mosaico; la onda suelta el último en f {ultimo}")

    # el grano que golpea: llega desde detrás/encima de la cámara (fuera de cuadro en f 0)
    vs, cs, sur, (W, T, t_up, t_dn) = forma_grano(GRANO_L * 1.08, 77)
    gi = objeto(f"impacto_{enc}", malla(f"impacto_{enc}", vs, cs, sur, M["tostado"]), col)
    ci = casco(f"impacto_{enc}_c", col, GRANO_L * 1.08, 77, W, T)
    colgar(gi, ci)
    cuerpos([ci], "ACTIVE", "CONVEX_HULL", masa=0.0008, rebote=0.3)
    frente = -(0.0003 + 3 * CAPA + GRANO_T * GRANO_L)
    H = P + Vector((0, frente - 0.6 * T, 0))
    S = P + Vector((-0.30 * fw_m, -0.55 * D, 0.48 * fw_m))      # arriba-izquierda, cerca de la cámara: entra grande
    tau = F_IMPACTO * DT
    V0 = (H - S - Vector((0, 0, -0.5 * G * tau * tau))) / tau
    eje = Vector((0.3, 0.2, 1.0)).normalized()
    ci.rotation_mode = "QUATERNION"
    for f in range(0, F_IMPACTO):
        t = f * DT
        ci.location = S + V0 * t + Vector((0, 0, -0.5 * G * t * t))
        ci.rotation_quaternion = Quaternion(eje, 38.0 * t) @ Euler((0.4, 0.2, 0.0)).to_quaternion()
        ci.keyframe_insert("location", frame=SF(f))
        ci.keyframe_insert("rotation_quaternion", frame=SF(f))
    ci.rigid_body.kinematic = True
    ci.keyframe_insert("rigid_body.kinematic", frame=SF(F_IMPACTO - 1))
    ci.rigid_body.kinematic = False
    ci.keyframe_insert("rigid_body.kinematic", frame=SF(F_IMPACTO))
    ci.rigid_body.kinematic = True
    return col


# --- T2: el grano portal ----------------------------------------------------------------------------------------
def _dims_portal(enc):
    """(largo, grueso) del grano portal en metros (mismo azar que mitades_portal: semilla 4242)."""
    Lp = PORTAL_L[enc] * ANCHO_T2[enc]
    _, _, _, (W, T, _, _) = forma_grano(Lp, 4242, n_l=6, n_v=8, curva=0.0, irreg=0.6)
    return Lp, T


def mitades_portal(enc, col, M):
    """Grano grande partido por la ranura (plano y=0 local) en dos mitades sólidas; la cara del corte es 'interior'."""
    Lp = PORTAL_L[enc] * ANCHO_T2[enc]
    vs, cs, sur, dims = forma_grano(Lp, 4242, n_l=110, n_v=150, curva=0.0, irreg=0.6)
    out = []
    for lado in (1, -1):
        me = malla(f"portal_{enc}_{'a' if lado > 0 else 'b'}", vs, cs, sur, M["portal"])
        me.materials.append(M[f"interior_{enc}"])
        bm = bmesh.new()
        bm.from_mesh(me)
        geo = bm.verts[:] + bm.edges[:] + bm.faces[:]
        r = bmesh.ops.bisect_plane(bm, geom=geo, plane_co=(0, 0, 0), plane_no=(0, 1, 0),
                                   clear_inner=lado > 0, clear_outer=lado < 0)
        bordes = [e for e in r["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
        for e in bordes:
            e.smooth = False
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=Lp * 1e-5)
        borde = [e for e in bm.edges if e.is_boundary]
        tapa = bmesh.ops.holes_fill(bm, edges=borde, sides=0)
        tri = bmesh.ops.triangulate(bm, faces=tapa["faces"], quad_method="BEAUTY", ngon_method="BEAUTY")
        for f in tri["faces"]:
            if isinstance(f, bmesh.types.BMFace):
                f.material_index = 1
                f.smooth = False
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        me.update()
        o = objeto(me.name, me, col)
        # casco de física de la mitad (baja resolución)
        vs2, cs2, _, _ = forma_grano(Lp, 4242, n_l=12, n_v=16, curva=0.0, irreg=0.0, surco=False,
                                     ancho=dims[0], grueso=dims[1])
        me2 = malla(me.name + "_c", vs2, cs2, suave_=False)
        bm = bmesh.new()
        bm.from_mesh(me2)
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0),
                               plane_no=(0, 1, 0), clear_inner=lado > 0, clear_outer=lado < 0)
        bm.to_mesh(me2)
        bm.free()
        # la ranura (y el corte) en S: el mismo corrimiento en las dos mitades, así encajan
        for me_ in (me, me2):
            for v in me_.vertices:
                t = 2 * v.co.x / Lp
                v.co.y += 0.07 * 0.5 * dims[0] * math.sin(2.3 * t) * max(0.0, 1 - abs(t) ** 2.3) ** 0.5
            me_.update()
        c = objeto(me2.name, me2, col)
        c.hide_render = True
        c.display_type = "WIRE"
        colgar(o, c)
        out.append((lado, o, c))
    return out, dims, Lp


def _rz(a):
    return Matrix.Rotation(a, 4, "Z")


def pose_portal(t, enc, cascos_np, dims, Lp):
    """Matrices de mundo (relativas al origen del escenario) de las dos mitades en el fotograma local t (puede ser
    fraccionario). Animación de cuerpo rígido analítica (tiempo propio TS_P): entra rápido girando desde arriba-izquierda,
    golpea, da un bote alto (se lee por la perspectiva y la sombra que se separa) girando sobre su eje largo, un bote
    corto, un último cabeceo y queda con la ranura arriba; se abre (las mitades ruedan hacia fuera) y se hunde en el portal."""
    W, T, t_up, t_dn = dims
    fw_m = ANCHO_T2[enc]
    fh_m = fw_m * PX_MARCO[enc][1] / PX_MARCO[enc][0]
    D, k = distancia_camara(enc, fw_m, "t2")
    R0 = Matrix.Rotation(math.pi, 4, "X")          # ranura hacia arriba, lomo apoyado
    yaw_f = -0.17
    u0, v0_ = PORTAL_UV[enc]
    C = Vector(((u0 - 0.5) * fw_m, (0.5 - v0_) * fh_m))
    # caída y botes (tiempo de simulación con TS_P)
    z0 = Z0_PORTAL[enc] * D
    t1 = T_ATERRIZA
    tau1 = t1 * DTP
    v0 = (z0 - 0.5 * G * tau1 * tau1) / tau1
    vb1 = math.sqrt(2 * G * SALTO[enc] * Lp)       # bote alto (en largos de grano)
    t2 = t1 + 2 * vb1 / G / DTP
    vb2 = math.sqrt(2 * G * 0.12 * Lp)
    t3 = t2 + 2 * vb2 / G / DTP
    S = C + Vector((-0.55 * fw_m, 0.42 * fw_m))
    P1 = C + Vector((-0.10 * Lp, 0.10 * Lp))
    P2 = C + Vector((0.03 * Lp, 0.02 * Lp))
    h = 0.0
    tumb = roll = 0.0
    yaw = yaw_f
    if t <= t1:
        u = t / t1
        tt = t * DTP
        h = max(0.0, z0 - v0 * tt - 0.5 * G * tt * tt)
        xy = S.lerp(P1, u)
        tumb = 5.2 * (1 - u)                           # gira rápido (desenfoque de movimiento)
        yaw = yaw_f + 2.6 * (1 - u)
        roll = 1.4 * (1 - u)
    elif t <= t2:
        u = (t - t1) / (t2 - t1)
        tt = (t - t1) * DTP
        h = max(0.0, vb1 * tt - 0.5 * G * tt * tt)
        xy = P1.lerp(P2, u)
        if enc == "d":
            roll = 2 * math.pi * suave(u)              # da una vuelta entera sobre su eje largo en el aire
        else:                                          # en m el bote es corto: una vuelta entera se emborrona
            roll = 0.55 * math.sin(math.pi * u)
        tumb = 0.35 * math.sin(math.pi * u)
        yaw = yaw_f + 0.25 * (1 - u)
    elif t <= t3:
        u = (t - t2) / (t3 - t2)
        tt = (t - t2) * DTP
        h = max(0.0, vb2 * tt - 0.5 * G * tt * tt)
        xy = P2.lerp(C, u)
        tumb = 0.10 * math.sin(math.pi * u)
        roll = -0.16 * math.sin(math.pi * u)
    else:
        u = t - t3
        xy = C
        roll = -0.09 * math.exp(-u / 1.6) * math.sin(2 * math.pi * u / 3.2)
        tumb = 0.04 * math.exp(-u / 1.6) * math.sin(2 * math.pi * u / 3.6)
    Rb = Matrix.Rotation(yaw, 4, "Z") @ Matrix.Rotation(tumb, 4, "Y") @ Matrix.Rotation(roll, 4, "X")

    # apertura / hundimiento por mitad (en el marco del grano: X largo, Y ancho, Z arriba; origen = centro)
    alfa = 0.95 * suave2((t - T_ABRE[0]) / (T_ABRE[1] - T_ABRE[0]))
    th = max(0.0, (t - T_HUNDE) * DTP)
    alfa += 0.45 * suave((t - T_HUNDE) / 8.0)
    hunde = 0.5 * G * th * th
    abre = 0.16 * W * min(alfa, 0.95) + 0.05 * fw_m * suave((t - T_HUNDE) / 8.0)
    # el crujido: un temblor corto justo antes de abrirse
    if T_ABRE[0] - 2 <= t <= T_ABRE[0] + 1:
        roll += 0.03 * math.sin((t - T_ABRE[0]) * 7.0)
    mats = {}
    allv = []
    for lado, vloc in cascos_np.items():
        vB = vloc @ np.array(R0)[:3, :3].T            # al revés: ranura arriba
        sig = 1.0 if vB[:, 1].mean() > 0 else -1.0
        piv = Vector((0.0, sig * 0.25 * W, -t_up))
        O = Matrix.Translation(piv) @ Matrix.Rotation(-sig * alfa, 4, "X") @ Matrix.Translation(-piv)
        O = Matrix.Translation(Vector((0.0, sig * abre, 0.0))) @ O
        vO = vB @ np.array(O)[:3, :3].T + np.array(O)[:3, 3]
        vR = vO @ np.array(Rb)[:3, :3].T
        mats[lado] = (O, vR)
        allv.append(vR)
    zmin = min(v[:, 2].min() for v in allv)
    out = {}
    for lado, (O, vR) in mats.items():
        if t < T_ABRE[0]:
            zc = h - zmin
        else:
            zc = -vR[:, 2].min()                       # cada mitad rueda apoyada sobre su lomo
        zc -= hunde
        Mw = Matrix.Translation(Vector((xy.x, xy.y, zc))) @ Rb @ O @ R0
        out[lado] = Mw
    return out


def lente_geometrica(enc, cam, org, mitades_np, res):
    """Abertura entre las dos mitades proyectada al marco: lente de dos arcos (cx, cy en fracción del marco; w, h en
    anchos de marco; rot en grados, sentido horario de pantalla). None si no hay abertura."""
    fw, fh = PX_MARCO[enc]
    asp = fh / fw
    pts = {}
    for lado, pw in mitades_np.items():
        pw = pw[pw[:, 2] > org.z + 0.0005]
        if len(pw) < 10:
            return None
        fxy = a_marco(proyectar(cam, pw, res), enc)
        pts[lado] = np.c_[fxy[:, 0], fxy[:, 1] * asp]          # unidades isótropas (anchos de marco)
    A, B = pts[1], pts[-1]
    ca, cb = A.mean(0), B.mean(0)
    n = (ca - cb) / max(np.linalg.norm(ca - cb), 1e-9)
    ax = np.array([-n[1], n[0]])
    todos = np.r_[A, B]
    c0 = (ca + cb) / 2
    al = (todos - c0) @ ax
    largo = al.max() - al.min()
    cmed = c0 + ax * (al.max() + al.min()) / 2
    # silueta visible: los vértices de las dos mitades rasterizados (con dilatación) en una rejilla fina; desde el
    # centro se camina por la normal hasta tocar silueta a cada lado (los vértices ocultos bajo el lomo no cuentan)
    paso = 1.0 / 600
    o0 = todos.min(0) - 0.02
    ij = np.floor((todos - o0) / paso).astype(int)
    occ = np.zeros(tuple(ij.max(0) + 4), bool)
    for di in (-2, -1, 0, 1, 2):
        for dj in (-2, -1, 0, 1, 2):
            if di * di + dj * dj <= 5:
                occ[np.clip(ij[:, 0] + di, 0, occ.shape[0] - 1), np.clip(ij[:, 1] + dj, 0, occ.shape[1] - 1)] = True

    def libre(p):
        i, j = np.floor((p - o0) / paso).astype(int)
        if i < 0 or j < 0 or i >= occ.shape[0] or j >= occ.shape[1]:
            return True
        return not occ[i, j]

    def borde(sig):
        d = 0.0
        while d < 0.6 and libre(cmed + n * sig * d):
            d += paso
        return d

    if not libre(cmed):
        return None
    ia, ib = borde(1.0), -borde(-1.0)
    h = ia - ib
    if h <= 2 * paso:
        return None
    centro = cmed + n * (ia + ib) / 2
    return dict(cx=centro[0], cy=centro[1] / asp, w=largo, h=min(largo, h * 1.04 + 3.0 / fw),
                rot=(math.degrees(math.atan2(ax[1], ax[0])) + 90.0) % 180.0 - 90.0)   # la lente es simétrica


def lente_portal(t, enc, geo):
    """Lente del fotograma local t a partir de la abertura geométrica (geo) + crecimiento hasta un círculo que cubre el
    marco, y transformación de la foto 3 (s, dx, dy: transform-origin en el centro del marco; dx, dy en fracción del
    ancho / alto del marco)."""
    fw, fh = PX_MARCO[enc]
    asp = fh / fw
    diag = math.hypot(1.0, asp) * 1.04
    u = suave((t - T_LENTE[0]) / (T_LENTE[1] - T_LENTE[0]))
    if geo is None:
        d = dict(cx=0.5, cy=0.5, w=0.0, h=0.0, rot=0.0)
    else:
        d = dict(geo)
    if u > 0:
        d["w"] = d["w"] + (diag - d["w"]) * u
        d["h"] = min(d["w"], d["h"] + (diag - d["h"]) * u)
        d["cx"] += (0.5 - d["cx"]) * u
        d["cy"] += (0.5 - d["cy"]) * u
    v = suave2((t - T_ABRE[0]) / (T_LENTE[1] - T_ABRE[0]))
    d["s"] = 0.6 + 0.4 * v
    d["dx"] = (d["cx"] - 0.5) * (1 - v)
    d["dy"] = (d["cy"] - 0.5) * (1 - v)
    if t >= T_LENTE[1]:
        d.update(cx=0.5, cy=0.5, w=diag, h=diag, s=1.0, dx=0.0, dy=0.0)
    if d["w"] <= 0 or d["h"] <= 0:
        d.update(w=0.0, h=0.0)
    return {k_: round(float(v_), 5) for k_, v_ in d.items()}


def escena_t2(enc, M):
    org = ORIGEN[("t2", enc)]
    col = coleccion(f"t2_{enc}")
    fw_m = ANCHO_T2[enc]
    fw, fh = PX_MARCO[enc]
    D, k = distancia_camara(enc, fw_m, "t2")
    Cw, Ch, ml, mt = lienzo(enc)
    ccx = (Cw / 2 - ml - fw / 2) * k
    ccy = (Ch / 2 - mt - fh / 2) * k
    cam = camara(f"cam_t2_{enc}", col, org + Vector((ccx, -ccy, D)), (0, 0, 0), enc, LENTE["t2"])
    cam["reposo"] = cam.location.copy()
    rec = plano(f"receptor_t2_{enc}", col, org + Vector((ccx, -ccy, 0.0)), Cw * k * 1.3, Ch * k * 1.3,
                False, M["receptor"])
    rec.is_shadow_catcher = True
    s_ = fw_m / 0.14
    area(f"luz_t2_{enc}", col, org + Vector((-0.34, 0.22, 0.30)) * s_, org, 0.16 * s_, 0.16 * s_, "luz_t2",
         s_ * s_, (1.0, 0.95, 0.90))
    area(f"relleno_t2_{enc}", col, org + Vector((0.42, -0.30, 0.30)) * s_, org, 0.5 * s_, 0.5 * s_, "relleno_t2",
         s_ * s_, (0.95, 0.97, 1.0))
    area(f"contra_t2_{enc}", col, org + Vector((0.30, 0.40, 0.10)) * s_, org + Vector((0, 0, 0.02 * s_)),
         0.40 * s_, 0.06 * s_, "contra_t2", s_ * s_, (1.0, 0.93, 0.85))

    mitades, dims, Lp = mitades_portal(enc, col, M)
    cascos_np = {}
    for lado, o, c in mitades:
        cascos_np[lado] = np.array([v.co[:] for v in c.data.vertices])
    cuerpos([c for _, _, c in mitades], "ACTIVE", "CONVEX_HULL")
    for lado, o, c in mitades:
        c.rigid_body.kinematic = True
        c.rotation_mode = "QUATERNION"
    previo = {}
    for f in range(T2[0] - 1, N):
        t = f - T2[0]
        poses = pose_portal(max(0, t), enc, cascos_np, dims, Lp)
        for lado, o, c in mitades:
            Mw = Matrix.Translation(org) @ poses[lado]
            q = Mw.to_quaternion()
            if lado in previo and previo[lado].dot(q) < 0:      # mismo hemisferio: sin vueltas falsas
                q.negate()
            previo[lado] = q
            c.location = Mw.translation
            c.rotation_quaternion = q
            c.keyframe_insert("location", frame=SF(f))
            c.keyframe_insert("rotation_quaternion", frame=SF(f))

    # granos pequeños que saltan del portal (salen desde debajo del plano por la abertura)
    rnd = random.Random(31 if enc == "d" else 32)
    n_p = N_PEQUENOS[enc]
    pequenos = []
    W, T, t_up, t_dn = dims
    for i in range(n_p):
        largo = GRANO_L * rnd.uniform(0.92, 1.08)
        vs, cs, sur, (w_, t_, _, _) = forma_grano(largo, 900 + i + (0 if enc == "d" else 500), n_l=32, n_v=44)
        o = objeto(f"pequeno_{enc}_{i:02d}", malla(f"pequeno_{enc}_{i:02d}", vs, cs, sur, M["tostado"]), col)
        c = casco(o.name + "_c", col, largo, 900 + i, w_, t_)
        colgar(o, c)
        pequenos.append((o, c))
    cuerpos([c for _, c in pequenos], "ACTIVE", "CONVEX_HULL", masa=0.00015, rebote=0.4)
    rafagas = []
    f0, f1 = T_SALTAN
    for i in range(n_p):
        rafagas.append(f0 + int((f1 - f0) * (i // 3) / max(1, (n_p - 1) // 3)))
    for i, (o, c) in enumerate(pequenos):
        t = rafagas[i]
        poses = pose_portal(t, enc, cascos_np, dims, Lp)
        # centro y ejes del grano portal en el fotograma de la salida
        Ma = poses[1]
        Mb = poses[-1]
        cen = (Ma.translation + Mb.translation) / 2
        eje = (Ma.to_3x3() @ Vector((1, 0, 0))).normalized()
        nrm = Vector((-eje.y, eje.x, 0)).normalized()
        sep = abs((Ma.translation - Mb.translation).dot(nrm))
        a_lo = rnd.uniform(-0.30, 0.30) * Lp
        a_tr = rnd.uniform(-0.10, 0.10) * max(sep, 0.2 * W)
        p = org + Vector((cen.x + eje.x * a_lo + nrm.x * a_tr, cen.y + eje.y * a_lo + nrm.y * a_tr, -0.6 * largo - 0.004))
        lado = 1 if a_tr >= 0 else -1
        vz = rnd.uniform(0.70, 1.05)
        vel = Vector((0, 0, vz)) + nrm * lado * rnd.uniform(0.04, 0.20) + eje * rnd.uniform(-0.12, 0.12)
        vel += Vector(((rnd.random() - 0.5) * 0.06, (rnd.random() - 0.5) * 0.06, 0))
        om = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))).normalized() * rnd.uniform(15, 45)
        q = Euler((rnd.uniform(0, 6.28), rnd.uniform(0, 6.28), rnd.uniform(0, 6.28))).to_quaternion()
        c.rotation_mode = "QUATERNION"
        c.location = p
        c.rotation_quaternion = q
        c["sale"] = t + T2[0]
        o["sale"] = t + T2[0]
        soltar(c, T2[0] + t, p, q, vel, om)
    # al crujir la ranura: escamas de cascarilla (pálidas, translúcidas, frenadas por el aire) y esquirlas tostadas
    rnd2 = random.Random(51 if enc == "d" else 52)
    trozos = []
    for i in range(N_CASCARILLA[enc]):
        esquirla = False
        me = malla_escama(f"cascara_{enc}_{i:02d}", GRANO_L * rnd2.uniform(0.38, 0.62), 800 + i)
        me.materials.append(M["cascarilla"])
        o = objeto(me.name, me, col)
        c = objeto(me.name + "_c", me.copy(), col)
        c.hide_render = True
        c.display_type = "WIRE"
        colgar(o, c)
        trozos.append((o, c, esquirla))
    cuerpos([c for _, c, _ in trozos], "ACTIVE", "CONVEX_HULL", masa=0.00002, rebote=0.2, margen=0.0001)
    for i, (o, c, esquirla) in enumerate(trozos):
        t = T_ABRE[0] + i % 4
        poses = pose_portal(t, enc, cascos_np, dims, Lp)
        Ma, Mb = poses[1], poses[-1]
        cen = (Ma.translation + Mb.translation) / 2
        eje = (Ma.to_3x3() @ Vector((1, 0, 0))).normalized()
        nrm = Vector((-eje.y, eje.x, 0)).normalized()
        a_lo = rnd2.uniform(-0.32, 0.32) * Lp
        p = org + Vector((cen.x + eje.x * a_lo, cen.y + eje.y * a_lo, T + 0.002 + rnd2.uniform(0, 0.002)))
        lado = 1 if rnd2.random() < 0.5 else -1
        vel = Vector((0, 0, rnd2.uniform(0.6, 1.0))) + nrm * lado * rnd2.uniform(0.08, 0.30) + \
            eje * rnd2.uniform(-0.08, 0.08)
        om = Vector((rnd2.uniform(-1, 1), rnd2.uniform(-1, 1), rnd2.uniform(-1, 1))).normalized() * rnd2.uniform(20, 60)
        q = Euler((rnd2.uniform(0, 6.28), rnd2.uniform(0, 6.28), rnd2.uniform(0, 6.28))).to_quaternion()
        c.rotation_mode = "QUATERNION"
        c["sale"] = o["sale"] = t + T2[0]
        soltar(c, T2[0] + t, p, q, vel, om)
        if not esquirla:
            c.rigid_body.linear_damping = 0.75       # la cascarilla flota
            c.rigid_body.angular_damping = 0.3
    return col, mitades, cascos_np, dims, Lp


def malla_escama(nombre, largo, semilla):
    """Cascarilla (chaff) de café: lámina de papel muy fina, alargada, enrollada sobre su eje largo y algo torcida,
    con el contorno rasgado (el material recorta además los bordes con alfa)."""
    rnd = random.Random(semilla)
    ancho = largo * rnd.uniform(0.34, 0.50)
    curva = rnd.uniform(1.6, 3.2)          # ángulo total del enrollado (rad)
    torsion = rnd.uniform(-0.9, 0.9)
    n_l, n_a = 18, 9
    vs, cs, uvs = [], [], []
    off = rnd.uniform(0, 100)
    for i in range(n_l):
        u = i / (n_l - 1)
        x = (u - 0.5) * largo
        # ancho que se estrecha hacia las puntas, con bordes rasgados
        w = ancho * (0.35 + 0.65 * math.sin(math.pi * u) ** 0.6) * (1 + 0.22 * noise.noise(Vector((u * 5, off, 0))))
        R = max(w, 1e-6) / curva
        for j in range(n_a):
            v = j / (n_a - 1)
            a = (v - 0.5) * curva + torsion * (u - 0.5)
            y, z = R * math.sin(a), R * (1 - math.cos(a))
            z += 0.06 * largo * math.sin(math.pi * u * rnd.uniform(0.8, 1.2))        # combada a lo largo
            z += 0.012 * largo * noise.noise(Vector((u * 9, v * 4, off)))           # arrugada
            vs.append((x, y, z))
            uvs.append((u, v))
    for i in range(n_l - 1):
        for j in range(n_a - 1):
            a0 = i * n_a + j
            cs.append((a0, a0 + 1, a0 + n_a + 1, a0 + n_a))
    me = malla(nombre, vs, cs)
    me.materials.clear()
    lay = me.uv_layers.new(name="UVMap")
    li = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get("vertex_index", li)
    lay.data.foreach_set("uv", np.asarray(uvs, np.float32)[li].ravel())
    return me


def mat_cascarilla():
    """Cascarilla de café: papel finísimo dorado pálido, fibroso a lo largo, translúcido (la luz pasa y se ve más
    claro a contraluz), bordes rasgados y algo transparentes; mate."""
    m, nt, out = material_vacio("cascarilla")
    uv = nd(nt, "ShaderNodeUVMap", uv_map="UVMap")
    sep = nd(nt, "ShaderNodeSeparateXYZ")
    ln(nt, uv.outputs["UV"], sep.inputs[0])
    info = nd(nt, "ShaderNodeObjectInfo")
    # fibras a lo largo (u): ruido estirado
    est = nd(nt, "ShaderNodeCombineXYZ")
    ln(nt, mate(nt, "MULTIPLY", sep.outputs["X"], 2.0), est.inputs["X"])
    ln(nt, mate(nt, "MULTIPLY", sep.outputs["Y"], 26.0), est.inputs["Y"])
    ln(nt, mate(nt, "MULTIPLY", info.outputs["Random"], 50.0), est.inputs["Z"])
    fib = nd(nt, "ShaderNodeTexNoise", Scale=3.0, Detail=6.0, Roughness=0.6)
    ln(nt, est.outputs[0], fib.inputs["Vector"])
    col = mezcla(nt, rango(nt, fib.outputs["Fac"], 0.3, 0.7, 0.0, 1.0), lin("#b8925e"), lin("#dcc49a"))
    # alguna mancha tostada (restos del grano)
    man = nd(nt, "ShaderNodeTexNoise", Scale=4.0, Detail=2.0)
    ln(nt, est.outputs[0], man.inputs["Vector"])
    col = mezcla(nt, rango(nt, man.outputs["Fac"], 0.58, 0.72, 0.0, 0.6), col, lin("#7a5531"))
    # borde rasgado: alfa por distancia al borde (v) + ruido
    v = sep.outputs["Y"]
    dv = mate(nt, "MINIMUM", v, mate(nt, "SUBTRACT", 1.0, v))
    ras = nd(nt, "ShaderNodeTexNoise", Scale=14.0, Detail=3.0)
    ln(nt, est.outputs[0], ras.inputs["Vector"])
    corte = mate(nt, "ADD", dv, mate(nt, "MULTIPLY", mate(nt, "SUBTRACT", ras.outputs["Fac"], 0.5), 0.35))
    alfa = rango(nt, corte, 0.02, 0.10, 0.0, 0.92)
    b = nd(nt, "ShaderNodeBsdfPrincipled", Roughness=0.85, **{"Specular IOR Level": 0.25})
    ln(nt, col, b.inputs["Base Color"])
    tl = nd(nt, "ShaderNodeBsdfTranslucent")
    ln(nt, col, tl.inputs["Color"])
    mx = nd(nt, "ShaderNodeMixShader")
    mx.inputs[0].default_value = 0.45
    ln(nt, b.outputs[0], mx.inputs[1])
    ln(nt, tl.outputs[0], mx.inputs[2])
    tr = nd(nt, "ShaderNodeBsdfTransparent")
    mx2 = nd(nt, "ShaderNodeMixShader")
    ln(nt, alfa, mx2.inputs[0])
    ln(nt, tr.outputs[0], mx2.inputs[1])
    ln(nt, mx.outputs[0], mx2.inputs[2])
    ln(nt, mx2.outputs[0], out.inputs["Surface"])
    return m


def _fcurves(o):
    act = o.animation_data.action
    if hasattr(act, "fcurves") and len(getattr(act, "fcurves", [])):
        return list(act.fcurves)
    out = []
    for layer in getattr(act, "layers", []):
        for strip in layer.strips:
            for bag in strip.channelbags:
                out += list(bag.fcurves)
    return out


# --- construcción ------------------------------------------------------------------------------------------------
def camara_pose(f, enc):
    """Posición de la cámara en f: avanza hacia el ancla (un punto del plano de la foto) una fracción empuje(f) de la
    distancia; el ancla queda quieta en pantalla y el plano escala 1 / (1 - e) alrededor de ella."""
    tr = "t1" if f <= T1[1] else "t2"
    cam = bpy.data.objects[f"cam_{tr}_{enc}"]
    org = ORIGEN[(tr, enc)]
    fw_m = ANCHO_T1[enc] if tr == "t1" else ANCHO_T2[enc]
    fh_m = fw_m * PX_MARCO[enc][1] / PX_MARCO[enc][0]
    ax, ay = ancla(enc, tr)
    if tr == "t1":
        A = org + Vector(((ax - 0.5) * fw_m, 0.0, (0.5 - ay) * fh_m))
    else:
        A = org + Vector(((ax - 0.5) * fw_m, (0.5 - ay) * fh_m, 0.0))
    p0 = Vector(cam["reposo"])
    e = empuje(f, enc)
    return cam, p0 + (A - p0) * e, e


def camaras_vivas(enc):
    for f in range(0, N):
        cam, p, e = camara_pose(f, enc)
        cam.location = p
        cam.keyframe_insert("location", frame=SF(f))


def fotos_png():
    os.makedirs(FOTOS_PNG, exist_ok=True)
    rutas = {}
    for n, nombre in FOTOS.items():
        src = os.path.join(FOTOS_DIR, f"{nombre}-1920.webp")
        dst = os.path.join(FOTOS_PNG, f"{nombre}.png")
        if not os.path.exists(dst) or os.path.getmtime(dst) < os.path.getmtime(src):
            subprocess.run([FFMPEG, "-v", "error", "-y", "-i", src, dst], check=True)
        rutas[n] = dst
    return rutas


def construir():
    L.limpiar()
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)
    sc = bpy.context.scene
    if sc.rigidbody_world:
        bpy.ops.rigidbody.world_remove()
    render_base()
    bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"
    rutas = fotos_png()
    img1 = {}
    for enc in ("d", "m"):
        # recorte "cover" de la página (mismo foco) escalado con lanczos al tamaño del marco del render
        src = rutas[1]
        dst = os.path.join(FOTOS_PNG, f"{FOTOS[1]}-{enc}.png")
        x, y, w, h = recorte(FOTOS[1], enc, 1920, 2560)
        subprocess.run([FFMPEG, "-v", "error", "-y", "-i", src, "-vf",
                        f"crop={w:.0f}:{h:.0f}:{x:.0f}:{y:.0f},scale={PX_MARCO[enc][0]}:{PX_MARCO[enc][1]}:flags=lanczos",
                        dst], check=True)
        im = bpy.data.images.load(dst)
        im.colorspace_settings.name = "sRGB"
        im.pack()
        img1[enc] = im
    M = {"tostado": mat_tostado("grano_tostado", GRANO_L),
         "portal": mat_tostado("grano_portal", PORTAL_L["d"] * ANCHO_T2["d"], relieve=0.75, grieta_k=0.045,
                               cascarilla=0.14, arrugas=4.5),
         "interior_d": mat_interior("grano_interior_d", *_dims_portal("d")),
         "interior_m": mat_interior("grano_interior_m", *_dims_portal("m")),
         "cascarilla": mat_cascarilla(),
         "receptor": mat_receptor("receptor"),
         "mosaico_d": mat_mosaico("d", img1["d"]), "mosaico_m": mat_mosaico("m", img1["m"]),
         "respaldo_d": mat_respaldo("d", img1["d"]), "respaldo_m": mat_respaldo("m", img1["m"])}
    bpy.ops.rigidbody.world_add()
    rw = sc.rigidbody_world
    rw.time_scale = TS
    rw.substeps_per_frame = 24
    rw.solver_iterations = 24
    rw.use_split_impulse = True
    rw.point_cache.frame_start = SF(0)
    rw.point_cache.frame_end = SF(N - 1)
    sc.gravity = (0, 0, -G)
    for enc in ("d", "m"):
        escena_t1(enc, img1[enc], M)
        escena_t2(enc, M)
        camaras_vivas(enc)
    hornear()


def hornear():
    sc = bpy.context.scene
    t = time.time()
    sc.frame_set(SF(0))
    bpy.ops.ptcache.bake_all(bake=True)
    rw = sc.rigidbody_world
    assert rw is not None and rw.point_cache.is_baked, "la caché de cuerpos rígidos no quedó horneada"
    print(f"HORNEADO: {time.time() - t:.1f} s")
    sc.frame_set(SF(0))


def datos_escena():
    """Tras hornear: lente del portal por fotograma (T2) y chequeos (granos que quedan en el lienzo al final)."""
    sc = bpy.context.scene
    out = {"n": N, "fps": FPS, "t1": list(T1), "t2": list(T2), "impacto": F_IMPACTO, "encuadres": {}, "fotos": {},
           "camara": {}, "portal": {}}
    # cámara viva: el plano de la foto escala s alrededor del ancla (ax, ay) del escenario; la página aplica lo mismo a
    # las <img> que quedan bajo el lienzo (foto 2 en T1; fotos 2 y 3 en T2). s = 1 en el primer/último fotograma.
    for enc in ("d", "m"):
        lst = []
        for f in range(N):
            tr = "t1" if f <= T1[1] else "t2"
            e = empuje(f, enc)
            ax, ay = ancla(enc, tr)
            lst.append({"s": round(1.0 / (1.0 - e), 5), "ax": ax, "ay": ay})
        out["camara"][enc] = lst
    for enc in ("d", "m"):
        Cw, Ch, ml, mt = lienzo(enc)
        fw, fh = PX_MARCO[enc]
        out["encuadres"][enc] = {"marco_proporcion": list(MARCO[enc]), "w": Cw, "h": Ch,
                                 "marco": [ml, mt, fw, fh], "margen": list(MARGEN[enc]), "radio": RADIO[enc]}
    for n, nombre in FOTOS.items():
        iw, ih = 1920, (2560 if nombre != "cafe2" else 1440)
        out["fotos"][nombre] = {"n": n}
        for enc in ("d", "m"):
            x, y, w, h = recorte(nombre, enc, iw, ih)
            px, py = FOCO[nombre][enc]
            out["fotos"][nombre][enc] = {"object_position": f"{px * 100:.0f}% {py * 100:.0f}%",
                                         "recorte_1920": [round(x), round(y), round(w), round(h)],
                                         "recorte_rel": [round(x / iw, 5), round(y / ih, 5), round(w / iw, 5),
                                                         round(h / ih, 5)]}
    for enc in ("d", "m"):
        org = ORIGEN[("t2", enc)]
        cam = bpy.data.objects[f"cam_t2_{enc}"]
        Cw, Ch, ml, mt = lienzo(enc)
        mit = [o for o in bpy.data.objects if o.name.startswith(f"portal_{enc}_") and not o.name.endswith("_c")]
        lst = []
        geo = None
        for f in range(T2[0], T2[1] + 1):
            t = f - T2[0]
            if T_ABRE[0] <= t <= T_HUNDE:          # después del hundimiento se mantiene la última abertura y crece
                sc.frame_set(SF(f))
                dg = bpy.context.evaluated_depsgraph_get()
                mp = {}
                for o in mit:
                    lado = 1 if o.name.endswith("_a") else -1
                    mp[lado] = verts_mundo(o.evaluated_get(dg))[::7]
                g = lente_geometrica(enc, cam, org, mp, (Cw, Ch))
                geo = g if g is not None else geo
            lst.append(lente_portal(t, enc, geo))
        out["portal"][enc] = lst
    # chequeo: granos dentro del lienzo en los últimos fotogramas de cada transición
    for enc in ("d", "m"):
        for tr, fin, pref in (("t1", T1[1], f"g1{enc}_"), ("t2", T2[1], f"pequeno_{enc}_")):
            cam = bpy.data.objects[f"cam_{tr}_{enc}"]
            Cw, Ch, ml, mt = lienzo(enc)
            for f in (fin - 6, fin - 3, fin):
                sc.frame_set(SF(f))
                vivos = []
                for o in bpy.data.objects:
                    if o.name.startswith(pref) and not o.name.endswith("_c"):
                        p = o.matrix_world.translation
                        if tr == "t2" and p.z < ORIGEN[("t2", enc)].z - 0.004:
                            continue
                        uv = proyectar(cam, np.array([p[:]]), (Cw, Ch))[0]
                        if -0.02 < uv[0] < 1.02 and -0.02 < uv[1] < 1.02:
                            vivos.append(o.name)
                print(f"CHEQUEO {tr} {enc} f {f}: {len(vivos)} granos en el lienzo {vivos[:6]}")
    sc.frame_set(SF(0))
    with open(DATOS, "w") as fh_:
        json.dump(out, fh_, indent=1)
    print("DATOS ->", DATOS)
    return out


# --- render ------------------------------------------------------------------------------------------------------
CALIDAD = {"final": dict(spp=128, umbral=0.015, pct=100),
           "animatic": dict(spp=16, umbral=0.06, pct=50)}


def poner(f, enc):
    sc = bpy.context.scene
    tr = "t1" if f <= T1[1] else "t2"
    for c in bpy.data.collections:
        if c.name[:3] in ("t1_", "t2_"):
            c.hide_render = c.name != f"{tr}_{enc}"
    cam = bpy.data.objects[f"cam_{tr}_{enc}"]
    sc.camera = cam
    Cw, Ch, ml, mt = lienzo(enc)
    sc.render.resolution_x, sc.render.resolution_y = Cw, Ch
    if tr == "t1":
        D, k = distancia_camara(enc, ANCHO_T1[enc])
        u = suave((f - F_IMPACTO) / 6.0)
        cam.data.dof.aperture_fstop = 64.0 * (1 - u) + F_T1 * u     # nítido en reposo (= la foto)
        cam.data.dof.focus_distance = D - 0.006
    else:
        D, k = distancia_camara(enc, ANCHO_T2[enc], "t2")
        cam.data.dof.aperture_fstop = F_T2
        cam.data.dof.focus_distance = D - PORTAL_L[enc] * ANCHO_T2[enc] * GRANO_T * 0.5
    for o in bpy.data.objects:
        if o.type == "LIGHT" and o.get("base"):
            o.data.energy = LUCES[o["clave"]] * o["base"]
    w = sc.world
    next(n for n in w.node_tree.nodes if n.type == "BACKGROUND").inputs["Strength"].default_value = MUNDO
    # mosaico en reposo: solo lo ve la cámara (si no, oscurece el receptor alrededor del marco: sombra y oclusión).
    # Con el sombreador no basta: Cycles no evalúa así los rayos de sombra; se hace con la visibilidad por objeto.
    # Antes del impacto la página muestra la <img> de la foto 1: el lienzo solo lleva el grano que entra y su sombra
    # (el mosaico y el respaldo aparecen en F_IMPACTO, idénticos a la foto).
    if tr == "t1":
        resp = bpy.data.objects[f"respaldo_t1_{enc}"]
        resp.hide_render = f < F_IMPACTO
        v_ = VEL_ONDA * (1.5 if enc == "m" else 1.0)
        resp["radio"] = max(0.0, (f - F_IMPACTO - 0.5) * v_ + 0.045)
        for o in bpy.data.objects:
            if o.name.startswith(f"g1{enc}_") and not o.name.endswith("_c"):
                v = f >= o["f_suelta"]
                o.visible_shadow = o.visible_diffuse = o.visible_glossy = o.visible_transmission = v
                o.hide_render = f < F_IMPACTO
    # granos pequeños: invisibles mientras esperan bajo la mesa
    for o in bpy.data.objects:
        if (o.name.startswith(f"pequeno_{enc}_") or o.name.startswith(f"cascara_{enc}_")) and \
                not o.name.endswith("_c"):
            o.hide_render = f < o["sale"]
    sc.frame_set(SF(f))
    # foco con la cámara viva: en T1 el plano del mosaico, en T2 la mitad de la altura del grano portal
    org = ORIGEN[(tr, enc)]
    if tr == "t1":
        cam.data.dof.focus_distance = (org.y - 0.006) - cam.matrix_world.translation.y
    else:
        # el foco sigue al grano portal (centro de sus mitades), con un mínimo de media altura de grano
        zs = [o.matrix_world.translation.z for o in bpy.data.objects
              if o.name.startswith(f"portal_{enc}_") and not o.name.endswith("_c")]
        zg = max(sum(zs) / len(zs) - org.z, PORTAL_L[enc] * ANCHO_T2[enc] * GRANO_T * 0.5) if zs else \
            PORTAL_L[enc] * ANCHO_T2[enc] * GRANO_T * 0.5
        cam.data.dof.focus_distance = cam.matrix_world.translation.z - org.z - zg
    # en reposo (antes del impacto) el mosaico es emisión pura: sin desenfoque de movimiento
    sc.render.use_motion_blur = not (tr == "t1" and f < F_IMPACTO - 4)
    # en reposo la foto sale nítida (filtro estrecho, sin denoiser: la emisión no tiene ruido) -> costura con la <img>
    reposo = tr == "t1" and f == F_IMPACTO
    sc.cycles.filter_width = 0.6 if reposo else 1.2
    sc.cycles.use_denoising = not reposo


def limpiar_alfa(ruta, umbral=0.03):
    """El receptor de sombra deja un velo de alfa (<3 %) por ruido: se resta solo en píxeles de sombra pura."""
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
    sc.render.resolution_percentage = pct or q["pct"]
    os.makedirs(salida, exist_ok=True)
    ruta = os.path.join(salida, f"f-{f:03d}.png")
    # Se renderiza y limpia con otro nombre y solo al final queda f-NNN.png: un proceso que muere entre el render y
    # limpiar_alfa no deja un PNG sin limpiar que --rango (que reanuda saltando los existentes) daría por bueno.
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
        sys.exit("la caché de cuerpos rígidos del .blend no está horneada: ejecuta primero --construir")


def _arg(args, clave, n=1, defecto=None):
    if clave not in args:
        return defecto
    j = args.index(clave)
    return args[j + 1] if n == 1 else args[j + 1:j + 1 + n]


def rango_render(a, b, enc, calidad, salida, extra, forzar=False):
    """Un proceso de Blender por fotograma (Metal se cae en el tercer render de una sesión)."""
    t = time.time()
    if not os.path.exists(BLEND):
        sys.exit(f"falta {BLEND}: ejecuta primero --construir")
    os.makedirs(salida, exist_ok=True)
    if os.path.exists(DATOS):
        with open(DATOS) as fh, open(os.path.join(salida, "granos.json"), "w") as gh:
            gh.write(fh.read())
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
        else:
            sys.exit(f"ERROR: el fotograma {f} [{enc}] falló en 3 intentos (código {r.returncode}); "
                     f"se detiene el rango {a}-{b}. Revisa la caché (¿sin hornear?) y repite sin --forzar.")
        for ln_ in r.stdout.splitlines():
            if ln_.startswith("RENDER"):
                print(ln_, flush=True)
    print(f"RANGO {a}-{b} [{enc}] {time.time() - t:.0f} s")


# --- animatic: composición sobre las fotos reales, como en la página ------------------------------------------------
def _leer(ruta, w=None, h=None, filtro=None):
    vf = []
    if filtro:
        vf.append(filtro)
    if w:
        vf.append(f"scale={w}:{h}:flags=lanczos")
    cmd = [FFMPEG, "-v", "error", "-i", ruta] + (["-vf", ",".join(vf)] if vf else []) + \
          ["-f", "rawvideo", "-pix_fmt", "rgba", "-"]
    raw = subprocess.run(cmd, stdout=subprocess.PIPE, check=True).stdout
    if not w:
        pr = subprocess.run([FFMPEG.replace("ffmpeg", "ffprobe"), "-v", "error", "-select_streams", "v",
                             "-show_entries", "stream=width,height", "-of", "csv=p=0", ruta],
                            stdout=subprocess.PIPE, text=True, check=True).stdout.strip().split(",")
        w, h = int(pr[0]), int(pr[1])
    return np.frombuffer(raw, np.uint8).reshape(h, w, 4).astype(np.float32) / 255.0


def _escribir_png(ruta, img):
    h, w = img.shape[:2]
    raw = (np.clip(img[..., :3], 0, 1) * 255 + 0.5).astype(np.uint8).tobytes()
    subprocess.run([FFMPEG, "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-i", "-",
                    ruta], input=raw, check=True)


def _lente_mascara(X, Y, p, aa):
    """Máscara de la lente (X, Y en anchos de marco, Y hacia abajo)."""
    if p["w"] <= 0 or p["h"] <= 0:
        return np.zeros_like(X)
    r = math.radians(p["rot"])
    cx, cy = p["cx"], p["cy_iso"]
    a = (X - cx) * math.cos(r) + (Y - cy) * math.sin(r)
    b = -(X - cx) * math.sin(r) + (Y - cy) * math.cos(r)
    w2, sg = p["w"] / 2, min(p["h"], p["w"]) / 2
    R = (w2 * w2 + sg * sg) / (2 * sg)
    d = np.sqrt(a * a + (np.abs(b) + (R - sg)) ** 2) - R
    return np.clip(0.5 - d / aa, 0, 1)


def _hex(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)


def _muestrear(img, H, W, box, s=1.0, ax=0.5, ay=0.5):
    """Dibuja img (que llena la caja 'box' = x0, y0, w, h del viewport) escalada s alrededor del ancla (ax, ay) de la
    caja. Devuelve (rgba HxWx4, cobertura HxWx1)."""
    x0, y0, bw, bh = box
    ih, iw = img.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    # punto de la caja (fracción) que cae en el píxel, deshaciendo la escala alrededor del ancla
    u = ((xx + 0.5 - x0) / bw - ax) / s + ax
    v = ((yy + 0.5 - y0) / bh - ay) / s + ay
    dentro = ((u >= 0) & (u <= 1) & (v >= 0) & (v <= 1)).astype(np.float32)[..., None]
    px = np.clip(u * iw - 0.5, 0, iw - 1.001)
    py = np.clip(v * ih - 0.5, 0, ih - 1.001)
    i0, j0 = py.astype(int), px.astype(int)
    fy, fx = (py - i0)[..., None], (px - j0)[..., None]
    out = (img[i0, j0] * (1 - fx) * (1 - fy) + img[i0, j0 + 1] * fx * (1 - fy) +
           img[i0 + 1, j0] * (1 - fx) * fy + img[i0 + 1, j0 + 1] * fx * fy)
    return out, dentro


def componer(origen, destino, enc="d", sufijo="", datos=None, ext="png", video="animatic"):
    """Simula la página a sangre: header carbón arriba; escenario = pantalla bajo el header; la caja del render
    (16:9 o 2:3) cubre el escenario (cover, centrada) y dentro van la foto que toca (con la cámara viva), la foto 3
    por la lente y el lienzo de granos; texto crema sobre un velo oscuro (izquierda en d, abajo en m) y 3 puntos.
    Costuras: al inicio la sección sube desde el crema del banner con un degradado crema -> transparente que se va con
    el scroll; al final un degradado transparente -> carbón y la sección se va dejando ver "La carta" (carbón).
    datos: granos.json (fotogramas de Blender, PNG) o el manifest.json exportado (índices de la secuencia WebP, ext
    "webp"): mismas claves t1, t2, impacto, camara, portal. Salida: {video}{sufijo}.mp4 + fijos PNG."""
    if datos is None:
        with open(DATOS) as fh_:
            datos = json.load(fh_)
    t1a, t1b = datos["t1"]
    t2a, t2b = datos["t2"]
    imp = datos["impacto"]
    VW, VH = (1280, 720) if enc == "d" else (600, 1200)
    HDR = 56 if enc == "d" else 64
    SH = VH - HDR
    rw, rh = PX_MARCO[enc]
    esc = max(VW / rw, SH / rh)
    bw, bh = rw * esc, rh * esc
    bx, by_rel = (VW - bw) / 2, (SH - bh) / 2          # caja relativa al escenario
    crema, carbon, crema_b = _hex("#f4e5d3"), _hex(CARBON), _hex(CREMA_BANNER)
    fotos = {}
    for n, nombre in FOTOS.items():
        x, y, w, h = recorte(nombre, enc, 1920, 2560 if nombre != "cafe2" else 1440)
        fotos[n] = _leer(os.path.join(FOTOS_PNG, f"{nombre}.png"), rw, rh,
                         f"crop={round(w)}:{round(h)}:{round(x)}:{round(y)}")
    yy, xx = np.mgrid[0:VH, 0:VW].astype(np.float32)
    cam = datos["camara"][enc]

    def escena(stage_y, base, f=None, capa=None, lente=None):
        """Escenario (fotos + granos) con su borde superior en stage_y del viewport."""
        box = (bx, stage_y + by_rel, bw, bh)
        c = cam[f] if f is not None else {"s": 1.0, "ax": 0.5, "ay": 0.5}
        img, cob = _muestrear(fotos[base], VH, VW, box, c["s"], c["ax"], c["ay"])
        out = img[..., :3]
        if lente is not None and lente["w"] > 0:
            p = dict(lente)
            X = (xx + 0.5 - box[0]) / bw
            Y = (yy + 0.5 - box[1]) / bw
            # la lente está en coordenadas de pantalla de la caja (ya incluye la cámara)
            p["cy_iso"] = p["cy"] * bh / bw
            mk = _lente_mascara(X, Y, p, 1.2 / bw)[..., None]
            # foto 3: su transformación (s, dx, dy alrededor del centro) y luego la cámara
            # (dx, dy desplazan; s escala alrededor del centro desplazado) + cámara alrededor del ancla
            u = ((xx + 0.5 - box[0]) / bw - c["ax"]) / c["s"] + c["ax"]
            v = ((yy + 0.5 - box[1]) / bh - c["ay"]) / c["s"] + c["ay"]
            u = (u - 0.5 - p["dx"]) / p["s"] + 0.5
            v = (v - 0.5 - p["dy"]) / p["s"] + 0.5
            ih, iw = fotos[3].shape[:2]
            px_ = np.clip(u * iw - 0.5, 0, iw - 1.001)
            py_ = np.clip(v * ih - 0.5, 0, ih - 1.001)
            i0, j0 = py_.astype(int), px_.astype(int)
            fy, fx = (py_ - i0)[..., None], (px_ - j0)[..., None]
            F3 = fotos[3]
            f3 = (F3[i0, j0] * (1 - fx) * (1 - fy) + F3[i0, j0 + 1] * fx * (1 - fy) +
                  F3[i0 + 1, j0] * (1 - fx) * fy + F3[i0 + 1, j0 + 1] * fx * fy)
            out = out * (1 - mk) + f3[..., :3] * mk
        if capa is not None:
            g, cb = _muestrear(capa, VH, VW, box, 1.0)
            a = g[..., 3:4] * cb
            out = out * (1 - a) + g[..., :3] * a
        return out

    def texto(out, stage_y, activo):
        o = out.copy()
        sy = yy - stage_y
        if enc == "d":
            velo = np.clip(1 - xx / (0.55 * VW), 0, 1) ** 1.6 * 0.62
        else:
            velo = np.clip((sy - 0.52 * SH) / (0.48 * SH), 0, 1) ** 1.3 * 0.75
        o = o * (1 - velo[..., None])
        bloques = []
        if enc == "d":
            x0, y0 = 88, 0.30 * SH
            bloques = [(x0, y0, 360, 30), (x0, y0 + 42, 300, 30), (x0, y0 + 100, 380, 12), (x0, y0 + 122, 370, 12),
                       (x0, y0 + 144, 330, 12), (x0, y0 + 166, 250, 12), (x0, y0 + 206, 170, 14)]
        else:
            x0, y0 = 36, 0.66 * SH
            bloques = [(x0, y0, 420, 28), (x0, y0 + 40, 330, 28), (x0, y0 + 96, 520, 12), (x0, y0 + 118, 500, 12),
                       (x0, y0 + 140, 470, 12), (x0, y0 + 162, 300, 12), (x0, y0 + 200, 190, 14)]
        for bx_, by_, w_, h_ in bloques:
            m_ = (xx >= bx_) & (xx < bx_ + w_) & (sy >= by_) & (sy < by_ + h_)
            o[m_] = o[m_] * 0.08 + crema * 0.92
        cy_ = stage_y + SH - (30 if enc == "d" else 26)
        for i in range(3):
            cx_ = VW / 2 + (i - 1) * 22
            d = np.sqrt((xx - cx_) ** 2 + (yy - cy_) ** 2)
            a = np.clip(4.5 - d, 0, 1)[..., None] * (1.0 if i == activo else 0.45)
            o = o * (1 - a) + crema * a
        return o

    def pagina(stage_y, cuerpo, grad_arriba=None, grad_abajo=None, fondo_abajo=None):
        """Viewport: banner crema arriba del escenario, carbón debajo, header encima de todo."""
        out = np.empty((VH, VW, 3), np.float32)
        out[:] = crema_b
        visible = (yy >= stage_y) & (yy < stage_y + SH)
        out[visible] = cuerpo[visible]
        if fondo_abajo is not None:
            m_ = yy >= stage_y + SH
            out[m_] = carbon
        if grad_arriba is not None:               # crema -> transparente, pegado al inicio de la sección
            gy0, gh = grad_arriba
            t = np.clip((yy - gy0) / gh, 0, 1)
            a = ((1 - t) ** 1.5 * (yy >= stage_y))[..., None]
            out = out * (1 - a) + crema_b * a
        if grad_abajo is not None:                # transparente -> carbón, pegado al final de la sección
            gy1, gh = grad_abajo
            t = np.clip((gy1 - yy) / gh, 0, 1)
            a = ((1 - t) ** 1.5 * (yy < gy1))[..., None]
            out = out * (1 - a) + carbon * a
        out[yy < HDR] = carbon                    # header
        hm = (yy < HDR) & (yy > HDR / 2 - 7) & (yy < HDR / 2 + 7)
        out[hm & (xx > 32) & (xx < 132)] = crema * 0.9
        for i in range(4 if enc == "d" else 0):
            out[hm & (xx > VW - 420 + i * 90) & (xx < VW - 360 + i * 90)] = crema * 0.6
        return out

    tmp = os.path.join(destino, f"_cuadros{sufijo}")
    os.makedirs(tmp, exist_ok=True)
    for viejo in os.listdir(tmp):
        os.remove(os.path.join(tmp, viejo))
    n = 0

    def guardar(img):
        nonlocal n
        _escribir_png(os.path.join(tmp, f"c-{n:04d}.png"), img)
        n += 1

    def capa_de(f):
        return _leer(os.path.join(origen, f"f-{f:03d}.{ext}"))

    fijos = {}
    G = 0.42 * SH
    # 1) costura de arriba: la sección sube desde el crema del banner; luego el degradado sigue subiendo y se va
    reposo1 = texto(escena(HDR, 1), HDR, 0)
    for k in range(16):
        u = suave2((k + 1) / 16)
        sy_ = VH - (VH - HDR) * u
        cuerpo = texto(escena(sy_, 1), sy_, 0)
        guardar(pagina(sy_, cuerpo, grad_arriba=(sy_, G)))
        if k == 7:
            fijos["0-costura-crema"] = pagina(sy_, cuerpo, grad_arriba=(sy_, G))
    for k in range(10):
        u = suave((k + 1) / 10)
        guardar(pagina(HDR, reposo1, grad_arriba=(HDR - G * u, G)))
    for _ in range(10):
        guardar(pagina(HDR, reposo1))
    fijos["1-foto1-pagina"] = pagina(HDR, reposo1)
    # 2) T1: antes del impacto la <img> de la foto 1 + el grano que entra; desde el impacto, foto 2 bajo el lienzo
    for f in range(t1a, t1b + 1):
        base = 1 if f < imp else 2
        cuerpo = texto(escena(HDR, base, f if base == 2 else None, capa_de(f)), HDR, 0 if f < imp + 13 else 1)
        img = pagina(HDR, cuerpo)
        guardar(img)
        if f == imp:
            fijos["2-t1-inicio"] = img
        if f == imp + 9:
            fijos["3-t1-medio"] = img
    reposo2 = texto(escena(HDR, 2), HDR, 1)
    for _ in range(12):
        guardar(pagina(HDR, reposo2))
    # 3) T2: foto 2 (cámara viva) + foto 3 por la lente + lienzo
    for f in range(t2a, t2b + 1):
        lente = datos["portal"][enc][f - t2a]
        cuerpo = texto(escena(HDR, 2, f, capa_de(f), lente), HDR, 1 if f - t2a < 30 else 2)
        img = pagina(HDR, cuerpo)
        guardar(img)
        if f - t2a == 11:
            fijos["4-t2-bote"] = img
        if f - t2a == 26:
            fijos["5-t2-medio"] = img
        if f == t2b:
            fijos["6-t2-final"] = img
    reposo3 = texto(escena(HDR, 3), HDR, 2)
    fijos["7-foto3-pagina"] = pagina(HDR, reposo3)
    for _ in range(12):
        guardar(pagina(HDR, reposo3))
    # 4) costura de abajo: entra el degradado transparente -> carbón y la sección se va hacia arriba
    for k in range(10):
        u = suave((k + 1) / 10)
        guardar(pagina(HDR, reposo3, grad_abajo=(VH + G * (1 - u), G)))
    for k in range(16):
        u = suave2((k + 1) / 16)
        sy_ = HDR - (SH + 0.3 * VH) * u
        cuerpo = texto(escena(sy_, 3), sy_, 2)
        img = pagina(sy_, cuerpo, grad_abajo=(sy_ + SH, G), fondo_abajo=True)
        guardar(img)
        if k == 6:
            fijos["8-costura-carbon"] = img
    for _ in range(8):
        guardar(img)
    for k_, img in fijos.items():
        _escribir_png(os.path.join(destino, f"{k_}{sufijo}.png"), img)
    mp4 = os.path.join(destino, f"{video}{sufijo}.mp4")
    subprocess.run([FFMPEG, "-v", "error", "-y", "-framerate", str(FPS), "-i", os.path.join(tmp, "c-%04d.png"),
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-movflags", "+faststart", mp4],
                   check=True)
    print("COMPOSICION ->", mp4, f"({n} cuadros)")


def _main(args):
    if "--componer" in args:
        enc_c = _arg(args, "--encuadre", defecto="d")
        suf = "" if enc_c == "d" else "-m"
        mf = _arg(args, "--manifest")
        if mf:      # revisión de la secuencia exportada: WebP de <manifest>/../<enc>/ con los datos del manifest
            with open(mf) as fh_:
                dm = json.load(fh_)
            componer(os.path.abspath(_arg(args, "--salida", defecto=os.path.join(os.path.dirname(mf), enc_c))),
                     os.path.abspath(_arg(args, "--destino", defecto=CRUDO)), enc_c, suf, dm, "webp",
                     _arg(args, "--nombre", defecto="final"))
            sys.exit(0)
        componer(os.path.abspath(_arg(args, "--salida", defecto=os.path.join(CRUDO, "animatic" + suf))),
                 os.path.abspath(_arg(args, "--destino", defecto=os.path.join(CRUDO, "animatic" + suf))), enc_c, suf)
        sys.exit(0)
    L.activar_gpu()
    if "--construir" in args:
        t = time.time()
        # Sin restos: si construir() o el horneado fallan no queda un .blend ni un granos.json viejos que --rango o
        # --frame usarían sin quejarse.
        for viejo in (BLEND, DATOS):
            if os.path.exists(viejo):
                os.remove(viejo)
        construir()
        os.makedirs(CACHE, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=BLEND)
        datos_escena()
        print(f"CONSTRUIDO en {time.time() - t:.0f} s -> {BLEND}")
    if "--datos" in args:
        _abrir()
        datos_escena()
    enc = _arg(args, "--encuadre", defecto="d")
    calidad = _arg(args, "--calidad", defecto="final")
    pct = spp = None
    extra = []
    if "--prueba" in args:
        pct, spp = [int(x) for x in _arg(args, "--prueba", 2)]
        extra = ["--prueba", str(pct), str(spp)]
    if "--animatic" in args:
        suf = "" if enc == "d" else "-m"
        salida = os.path.abspath(_arg(args, "--salida", defecto=os.path.join(CRUDO, "animatic" + suf)))
        rango_render(0, N - 1, enc, "animatic", salida, extra, "--forzar" in args)
    elif "--rango" in args:
        a, b = [int(x) for x in _arg(args, "--rango", 2)]
        salida = os.path.abspath(_arg(args, "--salida", defecto=os.path.join(CRUDO, enc)))
        rango_render(a, b, enc, calidad, salida, extra, "--forzar" in args)
    elif "--frame" in args:
        _abrir()
        salida = os.path.abspath(_arg(args, "--salida", defecto=os.path.join(CRUDO, enc)))
        render_fotograma(int(_arg(args, "--frame")), enc, calidad, salida, pct, spp)


if __name__ == "__main__" and "--" in sys.argv:
    # Blender sigue y sale con 0 tras una excepción en --python: un fallo sale con código 1 (sys.exit sigue igual).
    try:
        _main(sys.argv[sys.argv.index("--") + 1:])
    except SystemExit:
        raise
    except BaseException:
        traceback.print_exc()
        sys.stdout.flush()
        sys.exit(1)
