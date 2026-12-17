"""Brunch privados sobre crema (2026-12-17): granos tostados, cerezas y hojas de café para flotar sobre el fondo crema
del letrero y de "Nuestro espacio" (brunch-privados.html, assets/js/privados.js, granos()).

El dueño: "quita el saco de la imagen, deja los granos de café con inmersión … cambia el fondo a uno de nuestros tonos
que los haga resaltar". Aquí no hay saco ni piso: una hoja de sprites (una rejilla de COLS x FILAS celdas) vista desde
arriba con cámara ortográfica, fondo transparente y SIN sombra (la sombra de contacto sobre el crema la pone la página,
para que se separe del grano con la profundidad). Cada celda lleva una pieza (PIEZAS): ocho granos en ángulos distintos
(la ranura arriba, de tres cuartos, de espaldas, de canto), una cereza roja, un par de cerezas, una hoja y una ramita con
dos hojas y un racimo. El grano y los materiales son los de privados.py (granos.py: forma_grano, mat_tostado; cereza y
hoja de privados.py). La luz es de estudio cálida y el mundo es el propio crema (#f4e5d3): los brillos del grano
reflejan crema, no gris ni violeta (el gris violáceo del saco venía de reflejos fríos).

Uso (un render por proceso: Metal tumba Blender 5.3 en el tercero de una misma sesión):

    B=/Applications/Blender.app/Contents/MacOS/Blender
    $B -b --python tools/blender/granos_crema.py -- --hoja                 # crudo/granos-crema/hoja.png (+ celdas.json)
    $B -b --python tools/blender/granos_crema.py -- --hoja --prueba 50 64  # borrador
    tools/media/granos-crema-export.sh                                     # -> ny-workcafe/assets/img/granos-crema/

Flags: --prueba PCT SPP, --guardar (deja el .blend), --salida CARPETA.
"""
import bpy, json, math, os, sys, traceback
from mathutils import Vector, Matrix, Euler

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import latte as L
import granos as G
import privados as P

CRUDO = os.path.join(L.RAIZ, "tools", "media", "crudo", "granos-crema")
lin = L.lin
ln, mate = G.ln, G.mate

COLS, FILAS = 4, 3
CELDA = 0.032          # m por celda
PX_CELDA = 480         # px por celda en el render (el sprite más grande sale de ~400 px)
LLENO = 0.8            # fracción de la celda que ocupa la pieza (por su lado mayor)

# Ángulos (grados, XYZ) de cada grano. El grano de granos.py tiene el lomo hacia +Z y la ranura hacia -Z; la cámara mira
# desde +Z, así que X = 180 enseña la ranura.
PIEZAS = [
    {"tipo": "grano", "rot": (180, 0, 24), "semilla": 3},        # 1 la ranura de frente
    {"tipo": "grano", "rot": (180 - 38, 12, -32), "semilla": 7},  # 2 la ranura de tres cuartos
    {"tipo": "grano", "rot": (8, -10, 58), "semilla": 11},        # 3 de espaldas (el lomo)
    {"tipo": "grano", "rot": (95, 4, -14), "semilla": 5},         # 4 de canto (la ranura en el borde)
    {"tipo": "grano", "rot": (180 + 30, -14, 112), "semilla": 13},  # 5 la ranura, inclinado al otro lado
    {"tipo": "grano", "rot": (40, 18, -70), "semilla": 17},       # 6 de espaldas, de tres cuartos
    {"tipo": "grano", "rot": (180 - 16, -22, 150), "semilla": 23},  # 7 la ranura, otro grano
    {"tipo": "grano", "rot": (130, 40, 20), "semilla": 29},       # 8 girando (casi de punta)
    {"tipo": "cereza"},                                           # 9 una cereza roja
    {"tipo": "par"},                                              # 10 dos cerezas con su pedúnculo
    {"tipo": "hoja"},                                             # 11 una hoja de café
    {"tipo": "rama"},                                             # 12 ramita: dos hojas y un racimo
]


def centrar(objs):
    """Caja (mundo) de varios objetos de malla."""
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in objs if o.type == "MESH" for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi


def pieza(k, d, col, mats):
    """Arma la pieza k bajo un vacío en el origen; devuelve el vacío y sus objetos."""
    raiz = bpy.data.objects.new(f"pieza_{k}", None)
    col.objects.link(raiz)
    objs = []
    t = d["tipo"]
    if t == "grano":
        vs, caras, sur, _ = G.forma_grano(P.GRANO, d["semilla"])
        o = G.objeto(f"grano_{k}", G.malla(f"grano_{k}", vs, caras, sur, mats["grano"]), col)
        o.rotation_euler = Euler([math.radians(a) for a in d["rot"]], "XYZ")
        objs.append(o)
    elif t == "cereza":
        o = G.objeto(f"cereza_{k}", P.cereza_malla(f"cereza_{k}", 0.0095, mats["roja"], 4), col)
        o.rotation_euler = (math.radians(72), math.radians(-18), math.radians(30))   # el ombligo de lado
        objs.append(o)
        objs.append(pedunculo(f"ped_{k}", col, mats["rama"], o, Vector((-0.010, 0.004, 0.0))))
    elif t == "par":
        a = G.objeto(f"cereza_{k}a", P.cereza_malla(f"cereza_{k}a", 0.0092, mats["roja"], 6), col)
        b = G.objeto(f"cereza_{k}b", P.cereza_malla(f"cereza_{k}b", 0.0086, mats["pinton"], 9), col)
        a.location = (-0.0072, -0.002, 0)
        b.location = (0.0078, 0.0035, -0.001)
        a.rotation_euler = (math.radians(70), 0, math.radians(-40))
        b.rotation_euler = (math.radians(-64), math.radians(10), math.radians(50))
        objs += [a, b]
        objs.append(G.objeto(f"ped_{k}", P.tubo(f"ped_{k}", [(-0.006, 0.006, 0.006), (-0.001, 0.012, 0.008), (0.004, 0.016, 0.007),
                                                            (0.007, 0.009, 0.005)], 0.0009, mats["rama"]), col))
    elif t == "hoja":
        me = P.hoja(f"hoja_{k}", 0.15, 0.062, mats["hoja"], 3, curva=0.42, pliegue=0.26)
        o = G.objeto(f"hoja_{k}", me, col)
        o.rotation_euler = (math.radians(-14), math.radians(18), math.radians(28))
        objs.append(o)
    elif t == "rama":
        rama_pts = [(-0.035, -0.002, 0.0), (-0.015, 0.0, 0.003), (0.005, 0.002, 0.004), (0.02, 0.0, 0.003)]
        objs.append(G.objeto(f"rama_{k}", P.tubo(f"rama_{k}", rama_pts, lambda u: 0.0016 * (1 - 0.35 * u), mats["rama"]), col))
        h1 = G.objeto(f"hoja_{k}a", P.hoja(f"hoja_{k}a", 0.075, 0.032, mats["hoja"], 5, curva=0.4, pliegue=0.26), col)
        h1.location = (0.0, 0.002, 0.004)
        h1.rotation_euler = (math.radians(-10), math.radians(8), math.radians(62))
        h2 = G.objeto(f"hoja_{k}b", P.hoja(f"hoja_{k}b", 0.068, 0.029, mats["hoja"], 8, curva=0.38, pliegue=0.24), col)
        h2.location = (0.0, -0.002, 0.004)
        h2.rotation_euler = (math.radians(12), math.radians(-6), math.radians(-58))
        objs += [h1, h2]
        for j, (dx, dy, dz, m) in enumerate([(-0.004, 0.004, 0.012, "roja"), (0.008, 0.009, 0.010, "roja"), (0.007, -0.006, 0.011, "pinton")]):
            c = G.objeto(f"racimo_{k}{j}", P.cereza_malla(f"racimo_{k}{j}", 0.0088, mats[m], 20 + j), col)
            c.location = (dx, dy, dz)
            c.rotation_euler = (math.radians(60 + 25 * j), math.radians(-15 * j), math.radians(40 * j))
            objs.append(c)
    for o in objs:
        o.parent = raiz
    return raiz, objs


def pedunculo(nombre, col, mat, cereza, extremo):
    """Un pedúnculo corto que sale del hombro de la cereza."""
    base = Vector((-0.0062, 0.0022, 0.004))
    pts = [base, base.lerp(extremo, 0.5) + Vector((0, 0, 0.002)), extremo + Vector((0, 0, 0.0015))]
    return G.objeto(nombre, P.tubo(nombre, [tuple(p) for p in pts], lambda u: 0.0011 * (1 - 0.3 * u), mat), col)


def brillo(m, coat, aspereza):
    """Brillo de la capa de laca del Principled: en la cereza, un valor fijo; en el grano (cuyo Coat Weight viene del
    aceite en parches de granos.py) ese aceite se refuerza (x coat*2 + 0,12): grano recién tostado, con brillo."""
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Coat Roughness"].default_value = aspereza
    enl = b.inputs["Coat Weight"].links
    if enl:
        fuente = enl[0].from_socket
        nt.links.remove(enl[0])
        ln(nt, mate(nt, "ADD", mate(nt, "MULTIPLY", fuente, coat * 2), 0.12, clamp=True), b.inputs["Coat Weight"])
    else:
        b.inputs["Coat Weight"].default_value = coat
    return m


def espresso(m):
    """El grano de privados.py, un punto más oscuro (tueste espresso) y algo menos anaranjado sobre el crema."""
    for n in m.node_tree.nodes:
        if n.type == "VALTORGB" and len(n.color_ramp.elements) == 3:
            el = sorted(n.color_ramp.elements, key=lambda e: e.position)
            el[0].color, el[1].color, el[2].color = lin("#150802"), lin("#301407"), lin("#52260d")
    return m


def luces(col, centro):
    """Estudio cálido: principal arriba a la izquierda, relleno grande delante a la derecha, contraluz para el canto."""
    P.area("principal", col, centro + Vector((-0.30, 0.22, 0.26)), centro, 0.14, 0.14, 5.2, P.kelvin(4700))
    P.area("relleno", col, centro + Vector((0.32, -0.26, 0.26)), centro, 0.5, 0.4, 0.9, P.kelvin(5200))
    P.area("contraluz", col, centro + Vector((0.05, 0.42, 0.12)), centro, 0.5, 0.1, 7, P.kelvin(4200))
    P.mundo(lin("#f4e5d3"), 0.16)   # el entorno es el crema de la página: brillos cálidos


def render_hoja(salida, pct=None, spp=None, guardar=False):
    L.limpiar()
    sc = P.render_base(spp or 384)
    col = G.coleccion("granos_crema")
    mats = {
        "grano": brillo(espresso(P.mat_grano_tostado()), coat=0.6, aspereza=0.2),
        "roja": brillo(P.mat_cereza("cereza_roja", "#560810", "#951a17"), coat=0.35, aspereza=0.2),
        "pinton": P.mat_cereza("cereza_pinton", "#a8361a", "#cf7a26"),
        "hoja": P.mat_hoja(),
        "rama": P.mat_rama(),
    }
    W, H = COLS * CELDA, FILAS * CELDA
    celdas = []
    for k, d in enumerate(PIEZAS):
        raiz, objs = pieza(k, d, col, mats)
        lo, hi = centrar(objs)
        lado = max(hi.x - lo.x, hi.y - lo.y)
        s = LLENO * CELDA / lado
        c = (lo + hi) / 2
        i, j = k % COLS, k // COLS
        destino = Vector(((i + 0.5) * CELDA - W / 2, H / 2 - (j + 0.5) * CELDA, 0))
        raiz.scale = (s, s, s)
        raiz.location = destino - c * s
        celdas.append({"k": k + 1, "tipo": d["tipo"], "col": i, "fila": j})
    cam_d = bpy.data.cameras.new("cam")
    cam_d.type = "ORTHO"
    cam_d.ortho_scale = W
    cam = G.objeto("cam", cam_d, col)
    cam.location = (0, 0, 0.5)
    cam.rotation_euler = (0, 0, 0)
    cam_d.clip_start, cam_d.clip_end = 0.01, 2
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = COLS * PX_CELDA, FILAS * PX_CELDA
    if pct:
        sc.render.resolution_percentage = pct
    luces(col, Vector((0, 0, 0)))
    os.makedirs(salida, exist_ok=True)
    sc.render.filepath = os.path.join(salida, "hoja.png")
    with open(os.path.join(salida, "celdas.json"), "w") as f:
        json.dump({"cols": COLS, "filas": FILAS, "px_celda": PX_CELDA * (pct or 100) // 100, "celdas": celdas}, f, indent=1)
    if guardar:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(salida, "hoja.blend"))
    bpy.ops.render.render(write_still=True)
    print("hoja:", sc.render.filepath)


def _main(args):
    salida = os.path.abspath(G._arg(args, "--salida", defecto=CRUDO))
    pct = spp = None
    if "--prueba" in args:
        pct, spp = [int(x) for x in G._arg(args, "--prueba", 2)]
    if "--hoja" in args:
        render_hoja(salida, pct, spp, guardar="--guardar" in args)
    else:
        print(__doc__)


if __name__ == "__main__" and "--" in sys.argv:
    try:
        _main(sys.argv[sys.argv.index("--") + 1:])
    except SystemExit:
        raise
    except BaseException:
        traceback.print_exc()
        sys.stdout.flush()
        sys.exit(1)
