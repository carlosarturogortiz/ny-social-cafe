"""El marco de café de la tarjeta de 24 oz (home, section.ritual, 2026-12-18): los adornos de las esquinas.

El dueño: "el cuadro blanco con la información de la bebida debería tener un marco con diseño cafetero". El marco es CSS
(café oscuro con un filete de oro por dentro); aquí salen los adornos de dos esquinas opuestas (arriba a la derecha y
abajo a la izquierda: arriba a la izquierda está el farol del letrero "Subway"): en cada esquina nacen dos ramitas de
café (una por cada lado del marco, con sus pares de hojas) y, donde se juntan, un racimo de cerezas rojas (una pintona)
y unos granos tostados. Vista cenital ortográfica, fondo transparente, sin sombra (la pone la página con drop-shadow).
Las piezas son las de granos_crema.py / privados.py / granos.py (grano, cereza, hoja, tallo y sus materiales); la luz,
la de estudio cálida de granos_crema.py con el mundo crema.

Lienzo: un cuadrado de LADO m; la esquina de la tarjeta (el canto de afuera del marco) queda en ESQUINA (m, desde el
centro), y la página pone la imagen con esa esquina sobre la esquina de la tarjeta (las fracciones van en el CSS).

Uso (un render por proceso):

    B=/Applications/Blender.app/Contents/MacOS/Blender
    $B -b --python tools/blender/marco_cafe.py -- --esquina ne        # crudo/marco-cafe/ne.png
    $B -b --python tools/blender/marco_cafe.py -- --esquina so
    $B -b --python tools/blender/marco_cafe.py -- --esquina ne --prueba 50 64
    tools/media/marco-cafe-export.sh                                   # -> ny-workcafe/assets/img/marco-cafe/
"""
import bpy, math, os, random, sys, traceback
from mathutils import Vector, Euler

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import latte as L
import granos as G
import privados as P
import granos_crema as GC

CRUDO = os.path.join(L.RAIZ, "tools", "media", "crudo", "marco-cafe")
lin = L.lin

LADO = 0.30                 # m: el lienzo
PX = 720                    # px del render (cuadrado)
ESQUINA = (0.06, 0.06)      # la esquina de la tarjeta, desde el centro del lienzo (arriba a la derecha)


def curva(p0, d, largo, comba, n=14):
    """Polilínea de un tallo: desde p0 en la dirección d, combándose hacia la normal (comba en m al final)."""
    d = Vector(d).normalized()
    nrm = Vector((-d.y, d.x, 0))
    pts = []
    for i in range(n + 1):
        u = i / n
        pts.append(Vector(p0) + d * largo * u + nrm * comba * u * u + Vector((0, 0, 0.003)))
    return pts


def en(pts, u):
    """Punto y tangente de la polilínea en la fracción u."""
    k = min(int(u * (len(pts) - 1)), len(pts) - 2)
    f = u * (len(pts) - 1) - k
    p = pts[k].lerp(pts[k + 1], f)
    return p, (pts[k + 1] - pts[k]).normalized()


def hoja_en(nombre, col, mats, base, ang, largo, ancho, semilla, inclina=0.0):
    me = P.hoja(nombre, largo, ancho, mats["hoja"], semilla, curva=0.36, pliegue=0.24)
    o = G.objeto(nombre, me, col)
    o.location = base
    o.rotation_euler = Euler((inclina, math.radians(-6), ang), "XYZ")
    return o


def cereza_en(nombre, col, mats, pos, r, mat, semilla):
    o = G.objeto(nombre, P.cereza_malla(nombre, r, mats[mat], semilla), col)
    o.location = pos
    rnd = random.Random(semilla)
    o.rotation_euler = (math.radians(rnd.uniform(50, 80)), math.radians(rnd.uniform(-20, 20)), math.radians(rnd.uniform(0, 360)))
    return o


def grano_en(nombre, col, mats, pos, rot, semilla, largo=0.017):
    vs, caras, sur, _ = G.forma_grano(largo, semilla)
    o = G.objeto(nombre, G.malla(nombre, vs, caras, sur, mats["grano"]), col)
    o.location = pos
    o.rotation_euler = Euler([math.radians(a) for a in rot], "XYZ")
    return o


def ramita(col, mats, base, d, largo, comba, semilla, lado_afuera, nombre):
    """Un tallo con 4 pares de hojas (las de afuera más grandes) y un par de cerezas en el primer nudo."""
    rnd = random.Random(semilla)
    pts = curva(base, d, largo, comba)
    G.objeto(nombre + "_tallo", P.tubo(nombre + "_tallo", [tuple(p) for p in pts], lambda u: 0.0026 * (1 - 0.55 * u),
                                       mats["tallo"]), col)
    for k, u in enumerate((0.34, 0.74)):
        p, t = en(pts, u)
        esc = 1.0 - 0.25 * k
        a_t = math.atan2(t.y, t.x)
        for lado in (-1, 1):
            afuera = lado == lado_afuera
            ang = a_t + lado * math.radians(rnd.uniform(38, 52) if afuera else rnd.uniform(30, 40))
            lg = (0.082 if afuera else 0.052) * esc * rnd.uniform(0.92, 1.08)
            hoja_en(f"{nombre}_h{k}{lado}", col, mats, p + Vector((0, 0, 0.001)), ang, lg, lg * 0.38,
                    semilla + k * 7 + lado, inclina=math.radians(lado * rnd.uniform(4, 12)))
        if k == 0:
            nrm = Vector((-t.y, t.x, 0)) * lado_afuera
            for j in range(2):
                cereza_en(f"{nombre}_c{j}", col, mats, p + nrm * (0.009 + 0.006 * j) + t * (0.004 - 0.01 * j)
                          + Vector((0, 0, 0.009)), 0.0078, "verde" if j == 0 else "pinton", semilla + 40 + j)
    return pts


def esquina(col, mats, semilla):
    """Las dos ramitas que nacen en la esquina (a lo largo del canto de arriba hacia la izquierda y del canto de la
    derecha hacia abajo), el racimo en la esquina y los granos."""
    C = Vector((ESQUINA[0], ESQUINA[1], 0))
    rnd = random.Random(semilla)
    ramita(col, mats, C + Vector((-0.004, 0.002, 0)), (-1, 0.05, 0), 0.2, 0.012, semilla + 1, 1, "arriba")
    ramita(col, mats, C + Vector((0.002, -0.004, 0)), (0.05, -1, 0), 0.165, -0.01, semilla + 2, -1, "derecha")
    # el racimo: cerezas apretadas sobre la esquina, de las maduras (rojas, carmín) a la pintona y la verde
    racimo = [(-0.006, 0.004, "roja"), (0.007, 0.007, "carmin"), (0.002, -0.008, "roja"), (0.013, -0.004, "pinton"),
              (-0.01, -0.01, "verde"), (0.0, 0.016, "roja")]
    for j, (dx, dy, m) in enumerate(racimo):
        o = cereza_en(f"racimo_{j}", col, mats, C + Vector((dx, dy, 0.011 + 0.002 * (j % 2))), 0.0092, m, semilla + 60 + j)
        o.scale = (1.0, 1.0, 1.18)      # la cereza de café es ovalada
    # granos tostados: una mano de ellos derramada fuera de la esquina y a lo largo de los dos cantos
    for j, (dx, dy, rot) in enumerate([(0.034, 0.022, (180, 0, 30)), (0.018, 0.042, (12, -8, 115)),
                                       (0.044, -0.012, (180 - 25, 10, -60)), (0.05, 0.048, (175, 8, 160)),
                                       (-0.05, 0.026, (180, 4, 8)), (-0.1, 0.03, (14, -6, 72)),
                                       (0.028, -0.06, (10, 6, 84)), (0.03, -0.115, (180, -10, -20))]):
        grano_en(f"grano_{j}", col, mats, C + Vector((dx, dy, 0.006)), rot, semilla + 80 + j)
    # y cerezas sueltas de varias maduraciones junto a los granos
    for j, (dx, dy, m) in enumerate([(-0.076, 0.03, "pinton"), (0.03, -0.088, "verde"), (0.045, 0.03, "carmin")]):
        cereza_en(f"suelta_{j}", col, mats, C + Vector((dx, dy, 0.009)), 0.0085, m, semilla + 120 + j).scale = (1, 1, 1.18)


def tallo_lenoso():
    """El tallo de la rama de café: leñoso, pardo grisáceo (no el verde del brote)."""
    m, nt, out = G.material_vacio("tallo")
    b = nt.nodes.new("ShaderNodeBsdfPrincipled")
    b.inputs["Base Color"].default_value = lin("#5c4632")
    b.inputs["Roughness"].default_value = 0.75
    nt.links.new(b.outputs[0], out.inputs["Surface"])
    return m


def render(nombre, salida, pct=None, spp=None):
    L.limpiar()
    sc = P.render_base(spp or 384)
    col = G.coleccion("marco_cafe")
    mats = {
        "grano": GC.brillo(GC.espresso(P.mat_grano_tostado()), coat=0.6, aspereza=0.2),
        "roja": GC.brillo(P.mat_cereza("cereza_roja", "#4e0710", "#8f1717"), coat=0.35, aspereza=0.2),
        "carmin": GC.brillo(P.mat_cereza("cereza_carmin", "#6e0d12", "#b42a1c"), coat=0.35, aspereza=0.2),
        "pinton": P.mat_cereza("cereza_pinton", "#a8361a", "#cf7a26"),
        "verde": P.mat_cereza("cereza_verde", "#55701f", "#93a83c"),
        "tallo": tallo_lenoso(),
        "hoja": P.mat_hoja(),
        "rama": P.mat_rama(),
    }
    raiz = bpy.data.objects.new("esquina", None)
    col.objects.link(raiz)
    semilla = {"ne": 11, "so": 29}[nombre]
    esquina(col, mats, semilla)
    for o in list(col.objects):
        if o is not raiz and o.parent is None:
            o.parent = raiz
    if nombre == "so":     # la misma esquina girada media vuelta (con otras hojas): abajo a la izquierda
        raiz.rotation_euler = (0, 0, math.pi)
    cam_d = bpy.data.cameras.new("cam")
    cam_d.type = "ORTHO"
    cam_d.ortho_scale = LADO
    cam = G.objeto("cam", cam_d, col)
    cam.location = (0, 0, 0.5)
    cam_d.clip_start, cam_d.clip_end = 0.01, 2
    sc.camera = cam
    sc.render.resolution_x = sc.render.resolution_y = PX
    if pct:
        sc.render.resolution_percentage = pct
    GC.luces(col, Vector((0, 0, 0)))
    os.makedirs(salida, exist_ok=True)
    sc.render.filepath = os.path.join(salida, nombre + ".png")
    bpy.ops.render.render(write_still=True)
    print("ESQUINA", sc.render.filepath)


def _main(args):
    salida = os.path.abspath(G._arg(args, "--salida", defecto=CRUDO))
    pct = spp = None
    if "--prueba" in args:
        pct, spp = [int(x) for x in G._arg(args, "--prueba", 2)]
    if "--esquina" in args:
        render(G._arg(args, "--esquina"), salida, pct, spp)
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
