"""Brunch privados, "Cotiza tu evento": viaje en metro (2026-12-30). Cycles, US$0, sin fotos ni marcas ajenas.

Dentro de un vagón, de frente a las puertas. Todas las capas salen de la misma cámara y la página las mueve:
    vagon      el interior, con el hueco de las puertas y los vidrios transparentes (alfa)
    puerta     las dos hojas cerradas (alfa)
    porta-K    un portavasos de cartón vacío a cada lado (K = 0..3; su sombra la pone viaje-export.py) (alfa)
    vaso-K     el vaso K de cada lado (K = 0..12) ya en su puesto: lo que tapa el cartón o un vaso anterior no sale (alfa)
    tunel      la pared del túnel (el exportador la barre y la hace repetible)
    estacion   el andén: azulejo, cenefa y letreros de mosaico en blanco
    cafe       el mismo andén con la entrada de NY Workcafe: hueco transparente por el que se ve la mesa
    aire       un andén elevado, al aire libre: baranda, techo y letreros en blanco (alfa; detrás, una foto de Nueva York)
    vigas      un tramo de la estructura del puente por el que va el tren (alfa, se repite)
    panorama   lo que se ve al cruzar el río: el puente de Brooklyn, el agua y Manhattan al atardecer (franja larga)
    manifest   dónde cae cada cosa (JSON, fracciones del cuadro)
Uso: Blender -b --python tools/blender/vagon.py -- --encuadre d --capa vagon [--pct N] [--spp N] [--salida RUTA]
Metros. La pared de las puertas es y = 0, el piso z = 0; la cámara mira a +Y sin inclinarse (lens shift).
"""
import bpy, json, math, os, random, sys, time, traceback
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mesa as ME
import latte as L, granos as G, privados as PV, metro as MT, finca_ny as F
from mesa import pm, bloque, tubo, torno, ob, luz, plano, nd, ln, lin, arg

CRUDO = os.path.join(L.RAIZ, "tools", "media", "crudo", "viaje")
CAM = Vector((0, -2.6, 1.3))
ALTO, ARRIBA = 1.0, 0.375                 # tangentes: el cuadro abarca 1,0 de alto y su borde de arriba está en +0,375
ANCHO, EJE, RES = ME.ANCHO, ME.EJE, ME.RES
P = dict(w=1.0, h=1.93)                   # hueco de las puertas
VEN = dict(x0=0.6, z0=0.93, z1=1.62)       # ventanas a los lados (x1 depende del encuadre)
X1 = {"d": 1.3, "m": 1.24}
LED = dict(w=1.02, z0=1.995, z1=2.185, y=-0.09)
AVISO = dict(z0=1.655, z1=1.9, y=-0.03)
YP = 2.4                                  # la pared del andén
PORTAL = dict(w=1.55, h=2.25)
N = 25


def cuadro(enc, x, y, z):
    d = y - CAM.y
    return [round(EJE[enc] + x / d / ANCHO[enc], 5), round((ARRIBA - (z - CAM.z) / d) / ALTO, 5)]


def rect(enc, x0, x1, y, z0, z1):
    return cuadro(enc, x0, y, z1) + cuadro(enc, x1, y, z0)


def letreros(enc):
    """Los letreros de mosaico: centrados en lo que se ve por cada ventana."""
    k = (YP - CAM.y) / -CAM.y
    xc, w = (VEN["x0"] + X1[enc]) / 2 * k, (X1[enc] - VEN["x0"]) * k * 0.86
    zc = CAM.z + (1.33 - CAM.z) * k
    return [(s * xc, zc, w, 0.52) for s in (-1, 1)]


def letreros_aire(enc):
    """Los del andén al aire libre: más bajos, para que por la ventana se vea la ciudad."""
    k = (YP - CAM.y) / -CAM.y
    return [(x, CAM.z + (1.05 - CAM.z) * k, w, .3) for x, _, w, _ in letreros(enc)]


BANDA = (0.18, 0.58)                      # la franja del cuadro que se ve por las ventanas (fracciones del alto)
LARGO = 5.2                               # largo del panorama, en altos de cuadro
VIGA = 0.62                               # un tramo de la estructura, en altos de cuadro


PASO = 0.097                              # entre vasos de un portavasos
PORTAS = [(.735, -.182), (.955, -.182), (.735, -.378), (.955, -.378)]    # por lado: primero los del respaldo


def lugares(lado):
    """Los puestos de un lado, en el orden en que se llenan: siempre de atrás hacia adelante, para que el nuevo quede delante."""
    return [(lado * (x + dx * PASO / 2), y - dy * PASO / 2, k) for k, (x, y) in enumerate(PORTAS) for dy in (-1, 1) for dx in (-1, 1)]


def manifest(enc):
    x1 = X1[enc]
    c = {"eje": EJE[enc], "puerta": rect(enc, -P["w"] / 2, P["w"] / 2, 0, 0, P["h"]),
         "led": rect(enc, -LED["w"] / 2 + .03, LED["w"] / 2 - .03, LED["y"], LED["z0"] + .025, LED["z1"] - .025),
         "avisos": [rect(enc, a, b, AVISO["y"], AVISO["z0"], AVISO["z1"]) for a, b in ((-x1 + .02, -VEN["x0"] - .1), (VEN["x0"] + .1, x1 - .02))],
         "letreros": [rect(enc, x - w / 2 + .06, x + w / 2 - .06, YP, z - h / 2 + .06, z + h / 2 - .06) for x, z, w, h in letreros(enc)],
         "letreros_aire": [rect(enc, x - w / 2 + .04, x + w / 2 - .04, YP, z - h / 2 + .03, z + h / 2 - .05) for x, z, w, h in letreros_aire(enc)],
         "mural": rect(enc, -.98, .98, YP, .72, 1.92), "banda": BANDA, "largo": LARGO, "viga": VIGA,
         "portal": rect(enc, -PORTAL["w"] / 2, PORTAL["w"] / 2, YP, 0, PORTAL["h"]),
         "rotulo": rect(enc, -.95, .95, YP - .1, 2.42, 2.78)}
    d = 1.6 - CAM.y
    c["portas"] = [[cuadro(enc, s * x + a * .103, y + b * .096, .466) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for x, y in PORTAS for s in (-1, 1)]    # huella, para la sombra
    c["tubos"] = [cuadro(enc, s * (VEN["x0"] - .04 + .015), -.48, .5)[0] for s in (-1, 1)]    # borde de afuera de las barandas
    c["tunel"] = [round(EJE[enc] - .62 / d / ANCHO[enc], 5), round(1.24 / d / ANCHO[enc], 5)]    # un tramo: de costilla a costilla
    return c


# -------------------------------------------------------------------------------------------------------- materiales
def mat_acero():
    m, nt, out = G.material_vacio("acero_vagon")
    tc = nd(nt, "ShaderNodeTexCoord"); mp = nd(nt, "ShaderNodeMapping"); mp.inputs["Scale"].default_value = (2, 2, 260)
    ln(nt, tc.outputs["Object"], mp.inputs[0])
    n = nd(nt, "ShaderNodeTexNoise", Scale=1.0, Detail=3.0); ln(nt, mp.outputs[0], n.inputs["Vector"])
    b = nd(nt, "ShaderNodeBsdfPrincipled", Metallic=1.0)
    b.inputs["Base Color"].default_value = lin("#c9c0b4")
    ln(nt, G.rango(nt, n.outputs["Fac"], .3, .7, .26, .42), b.inputs["Roughness"])
    ln(nt, b.outputs[0], out.inputs["Surface"])
    return m


def mat_piso():
    m, nt, out = G.material_vacio("piso_vagon")
    tc = nd(nt, "ShaderNodeTexCoord")
    v = nd(nt, "ShaderNodeTexVoronoi", Scale=150.0); ln(nt, tc.outputs["Object"], v.inputs["Vector"])
    s = nd(nt, "ShaderNodeSeparateColor"); ln(nt, v.outputs["Color"], s.inputs[0])
    c = G.mezcla(nt, G.mate(nt, "GREATER_THAN", s.outputs[0], .82), lin("#2b221d"), lin("#8a6f58"))
    b = nd(nt, "ShaderNodeBsdfPrincipled", Roughness=.34); ln(nt, c, b.inputs["Base Color"])
    ln(nt, b.outputs[0], out.inputs["Surface"])
    return m


def mat_azulejo(nombre, w, h, c1, c2, junta, desfase=.5, rough=.16):
    """Azulejo en la pared del andén (x, z)."""
    m, nt, out = G.material_vacio(nombre)
    g = nd(nt, "ShaderNodeNewGeometry"); s = nd(nt, "ShaderNodeSeparateXYZ"); ln(nt, g.outputs["Position"], s.inputs[0])
    cb = nd(nt, "ShaderNodeCombineXYZ"); ln(nt, s.outputs[0], cb.inputs[0]); ln(nt, s.outputs[2], cb.inputs[1])
    br = nd(nt, "ShaderNodeTexBrick", Scale=1.0); br.offset = desfase
    for k, v in {"Mortar Size": min(w, h) * .035, "Mortar Smooth": .2, "Brick Width": w, "Row Height": h, "Bias": 0.0}.items():
        br.inputs[k].default_value = v
    br.inputs["Color1"].default_value, br.inputs["Color2"].default_value = lin(c1), lin(c2)
    br.inputs["Mortar"].default_value = lin(junta)
    ln(nt, cb.outputs[0], br.inputs["Vector"])
    b = nd(nt, "ShaderNodeBsdfPrincipled", Roughness=rough); ln(nt, br.outputs["Color"], b.inputs["Base Color"])
    bu = nd(nt, "ShaderNodeBump", Strength=.5, Distance=.004); bu.invert = True
    ln(nt, br.outputs["Fac"], bu.inputs["Height"]); ln(nt, bu.outputs[0], b.inputs["Normal"])
    ln(nt, b.outputs[0], out.inputs["Surface"])
    return m


# ------------------------------------------------------------------------------------------------------------ vagón
def marco(nombre, col, x0, x1, z0, z1, g, y, fondo, mat):
    """Marco rectangular de ancho g alrededor del hueco."""
    xc, zc = (x0 + x1) / 2, (z0 + z1) / 2
    for a, b, c, d in ((xc, z1 + g / 2, x1 - x0 + 2 * g, g), (xc, z0 - g / 2, x1 - x0 + 2 * g, g), (x0 - g / 2, zc, g, z1 - z0), (x1 + g / 2, zc, g, z1 - z0)):
        bloque(nombre, col, (a, y, b), (c, fondo, d), mat, .006)


def hojas(col):
    ac, goma = mat_acero(), pm("goma", "#14110f", .7)
    w, h = P["w"] / 2, P["h"]
    for s in (-1, 1):
        c = s * w / 2
        vx0, vx1, vz0, vz1 = c - .185, c + .185, .84, 1.74
        for x0, x1, z0, z1 in ((c - w / 2, vx0, 0, h), (vx1, c + w / 2, 0, h), (vx0, vx1, 0, vz0), (vx0, vx1, vz1, h)):
            bloque("hoja", col, ((x0 + x1) / 2, .06, (z0 + z1) / 2), (x1 - x0, .035, z1 - z0), ac, .0)
        marco("goma", col, vx0, vx1, vz0, vz1, .016, .04, .02, goma)
        plano("vidrio", col, [(vx0, .06, vz0), (vx1, .06, vz0), (vx1, .06, vz1), (vx0, .06, vz1)], ME.mat_vidrio())
        bloque("junta", col, (s * .008, .04, h / 2), (.015, .03, h), goma, .002)
        bloque("placa", col, (c, .037, .4), (.36, .012, .56), pm("placa", "#b9ad9f", .35, 1.0), .01)


def vagon(col, enc):
    ac = mat_acero()
    crema, claro = pm("panel_crema", "#e6d5bd", .38, 0, .3), pm("techo", "#f1e6d6", .5)
    cafe, habano = pm("faldon", "#3b2418", .45, 0, .2), pm("banca", "#a8683a", .3, 0, .55)
    habano2 = pm("banca2", "#8a5230", .3, 0, .55)
    goma, negro = pm("goma", "#14110f", .7), pm("led_caja", "#0c0a09", .28, 0, .5)
    x1, XL = X1[enc], 4.6
    pw, ph = P["w"] / 2, P["h"]
    v0, v1, z0, z1 = VEN["x0"], x1, VEN["z0"], VEN["z1"]
    for s in (-1, 1):
        def pan(a, b, c, d, mat):
            bloque("panel", col, (s * (a + b) / 2, .03, (c + d) / 2), (b - a, .06, d - c), mat, 0)
        pan(pw, v0, 0, 2.3, crema); pan(v0, v1, 0, z0, crema); pan(v0, v1, z1, 2.3, crema); pan(v1, v1 + .2, 0, 2.3, crema)
        marco("ventana", col, min(s * v0, s * v1), max(s * v0, s * v1), z0, z1, .022, -.006, .03, ac)
        marco("goma", col, min(s * v0, s * v1) + .012, max(s * v0, s * v1) - .012, z0 + .012, z1 - .012, .012, .004, .02, goma)
        plano("vidrio", col, [(s * v0, .03, z0), (s * v1, .03, z0), (s * v1, .03, z1), (s * v0, .03, z1)], ME.mat_vidrio())
        # más allá: otra ventana y otra puerta (escritorio)
        a = v1 + .2
        pan(a, a + 1.0, 0, z0, crema); pan(a, a + 1.0, z1, 2.3, crema); pan(a + 1.0, XL, 0, 2.3, crema)
        marco("ventana", col, min(s * a, s * (a + 1)), max(s * a, s * (a + 1)), z0, z1, .022, -.006, .03, ac)
        plano("vidrio", col, [(s * a, .03, z0), (s * (a + 1), .03, z0), (s * (a + 1), .03, z1), (s * a, .03, z1)], ME.mat_vidrio())
        # banca: asientos moldeados
        b0, largo = v0 - .02, XL - v0
        bloque("faldon", col, (s * (b0 + largo / 2), -.16, .2), (largo, .3, .36), cafe, .01)
        for i in range(9):
            x = b0 + .22 + i * .44
            mat = habano if i % 2 == 0 else habano2
            bloque("asiento", col, (s * x, -.245, .43), (.43, .45, .07), mat, .03)
            bloque("respaldo", col, (s * x, -.045, .7), (.43, .06, .44), mat, .028, (math.radians(-6), 0, 0))
        # tubos: junto a la puerta, baranda de la banca y pasamanos
        tubo("tubo", col, [(s * .445, -.5, 0), (s * .445, -.5, 2.4)], .015, ac, 20)
        tubo("baranda", col, [(s * (b0 - .02), -.03, .95), (s * (b0 - .02), -.42, .95), (s * (b0 - .02), -.48, .9), (s * (b0 - .02), -.48, .1)], .014, ac, 16)
        tubo("pasamanos", col, [(s * .445, -.5, 1.99), (s * XL, -.5, 1.99)], .015, ac, 16)
        for i in range(7):
            x = s * (pw + .12 + i * .3)
            bloque("correa", col, (x, -.5, 1.945), (.028, .008, .09), goma, .003)
            me = bpy.data.meshes.new("aro")
            pts = [(x + 0.036 * math.sin(t * math.tau / 28), -.5, 1.866 + 0.036 * math.cos(t * math.tau / 28)) for t in range(29)]
            tubo("aro", col, pts, .0075, pm("aro", "#f0e2cc", .3, 0, .5), 10)
        # marco del aviso
        a0, a1 = (v0 + .1, x1 - .02)
        bloque("aviso", col, (s * (a0 + a1) / 2, -.012, (AVISO["z0"] + AVISO["z1"]) / 2), (a1 - a0, .02, AVISO["z1"] - AVISO["z0"]), pm("aviso", "#f4e5d3", .5), .004)
        marco("aviso_marco", col, min(s * a0, s * a1), max(s * a0, s * a1), AVISO["z0"], AVISO["z1"], .012, -.018, .024, ac)
        bloque("jamba", col, (s * (pw + .022), -.012, ph / 2), (.044, .05, ph), ac, .008)
    bloque("dintel", col, (0, .03, (ph + 2.3) / 2), (2 * pw, .06, 2.3 - ph), crema, 0)
    bloque("dintel_ac", col, (0, -.012, ph + .02), (2 * pw + .088, .05, .04), ac, .008)
    bloque("led", col, (0, -.045, (LED["z0"] + LED["z1"]) / 2), (LED["w"], .09, LED["z1"] - LED["z0"]), negro, .012)
    # umbral, piso, techo
    bloque("umbral", col, (0, -.04, .006), (2 * pw + .1, .16, .014), ac, .003)
    bloque("piso", col, (0, -1.6, -.02), (2 * XL, 3.2, .04), mat_piso(), 0)
    bloque("techo", col, (0, -1.6, 2.33), (2 * XL, 3.4, .04), claro, 0)
    for s in (-1, 1):
        bloque("lampara", col, (s * 1.35, -.62, 2.3), (2.2, .16, .03), pm("lampara", "#ffe6c4", .5, emis=5.0), .008)


def mat_carton(nombre, color, escala, fuerza):
    m, nt, out = G.material_vacio(nombre)
    tc = nd(nt, "ShaderNodeTexCoord"); n = nd(nt, "ShaderNodeTexNoise", Scale=escala, Detail=6.0); ln(nt, tc.outputs["Object"], n.inputs["Vector"])
    b = nd(nt, "ShaderNodeBsdfPrincipled", Roughness=.92); c = lin(color)
    ln(nt, G.mezcla(nt, G.rango(nt, n.outputs["Fac"], .35, .7, 0, 1), c, [v * .72 for v in c[:3]] + [1]), b.inputs["Base Color"])
    bu = nd(nt, "ShaderNodeBump", Strength=fuerza, Distance=.002); ln(nt, n.outputs["Fac"], bu.inputs["Height"]); ln(nt, bu.outputs[0], b.inputs["Normal"])
    ln(nt, b.outputs[0], out.inputs["Surface"])
    return m


def porta(col, x, y):
    """Portavasos de pulpa de cartón para cuatro: bandeja con cuatro nidos y el lomo del centro."""
    m = mat_carton("pulpa", "#a98a66", 160, .5)
    o = bloque("porta", col, (x, y, .467 + .024), (.206, .192, .048), m, .016)
    lomo = bloque("lomo", col, (x, y, .467 + .05), (.03, .15, .024), m, .01)
    for dx in (-1, 1):
        for dy in (-1, 1):
            c = ob("nido", torno("nido", [(0, .006), (.0345, .006), (.0405, .07), (0, .07)], m), col, (x + dx * PASO / 2, y + dy * PASO / 2, .467))
            c.hide_render = True; c.display_type = "WIRE"
            for q in (o, lomo):
                b = q.modifiers.new("nido", "BOOLEAN"); b.operation, b.object, b.solver = "DIFFERENCE", c, "EXACT"
    return [o, lomo]


def vaso(col, x, y, k):
    """Vaso para llevar, ninguno igual a otro: giro, inclinación, tamaño y manga cambian."""
    rnd = random.Random(k * 7 + 3); z0, e = .467 + .008, rnd.choice((1, 1, .95))
    papel, tapa = pm("papel", "#f3e6d3", .5), pm("tapa", "#1d130e", .32, 0, .35)
    manga = [mat_carton("manga_a", "#9a6b42", 60, .25), mat_carton("manga_b", "#3f281c", 60, .25)][rnd.random() < .3]
    g = bpy.data.objects.new("vaso", None); col.objects.link(g); ps = []
    def p(nombre, perfil, mat, loc=(0, 0, 0)): q = ob(nombre, torno(nombre, perfil, mat), col, loc); q.parent = g; ps.append(q); return q
    p("papel", [(0, .004), (.029, .004), (.030, 0), (.0315, 0), (.0425, .134), (.0445, .1355), (.0445, .139), (.041, .139)], papel)
    p("manga", [(.0357, .046), (.0368, .0455), (.0413, .101), (.0402, .1015)], manga)
    p("tapa", [(.0463, .1335), (.0473, .135), (.0473, .1395), (.0455, .1425), (.0428, .1435), (.0405, .1555), (.0385, .1575), (.0355, .1572), (.034, .1525), (0, .1515)], tapa)
    boca = bloque("boca", col, (0, -.0375, .1578), (.011, .0035, .0012), pm("boca", "#050302", .9), 0); boca.parent = g; ps.append(boca)
    # sello de la casa en la manga: un disco crema con un grano
    a = math.radians(rnd.uniform(-15, 15))
    for r_, d_, m_ in ((.0125, .0398, papel), (.0062, .0406, pm("grano_s", "#3b2418", .6))):
        q = ob("sello", ME.esfera_me("sello", r_, m_), col, (math.sin(a) * d_, -math.cos(a) * d_, .0745)); q.scale = (1 if r_ > .01 else .7, .12, 1); q.rotation_euler = (math.radians(-4), 0, a); q.parent = g; ps.append(q)
    g.location, g.scale = (x + rnd.uniform(-.001, .001), y, z0), (e, e, e)
    g.rotation_euler = (math.radians(rnd.uniform(-1.4, 1.4)), math.radians(rnd.uniform(-1.6, 1.6)), 0)
    boca.location = (math.sin(b := rnd.uniform(-2.6, 2.6)) * .037, -math.cos(b) * .037, .1578); boca.rotation_euler = (0, 0, b)
    return ps


# ------------------------------------------------------------------------------------------------------------ afuera
def anden(col, enc, cafe):
    cr = mat_azulejo("azulejo", .152, .076, "#eadcc6", "#dfcdb2", "#a8937b")
    band = mat_azulejo("cenefa", .038, .038, "#6b4026", "#8a5a36", "#d8c3a4", 0, .25)
    band2 = mat_azulejo("cenefa2", .038, .038, "#3b2418", "#54331f", "#c9b190", 0, .25)
    fondo_l = mat_azulejo("letrero_m", .026, .026, "#3a2419", "#33200f", "#2a1a12", 0, .3)
    oro = mat_azulejo("oro_m", .026, .026, "#d5ab62", "#bd8f49", "#5a3a26", 0, .25)
    pw, ph = PORTAL["w"] / 2, PORTAL["h"]
    def pared(x0, x1, z0, z1, y, mat, g=.03):
        bloque("pared", col, ((x0 + x1) / 2, y + g / 2, (z0 + z1) / 2), (x1 - x0, g, z1 - z0), mat, 0)
    tramos = ((-7, -pw), (pw, 7)) if cafe else ((-7, 7),)
    for a, b in tramos:
        pared(a, b, 0, 3.6, YP, cr); pared(a, b, 0, .16, YP - .012, band2)
        if not cafe or True: pared(a, b, 2.02, 2.22, YP - .008, band); pared(a, b, 2.0, 2.04, YP - .012, band2); pared(a, b, 2.2, 2.24, YP - .012, band2)
    if cafe: pared(-pw, pw, ph, 3.6, YP, cr)
    for x, z, w, h in letreros(enc):
        pared(x - w / 2 - .02, x + w / 2 + .02, z - h / 2 - .02, z + h / 2 + .02, YP - .022, band2)
        pared(x - w / 2, x + w / 2, z - h / 2, z + h / 2, YP - .03, oro)
        pared(x - w / 2 + .04, x + w / 2 - .04, z - h / 2 + .04, z + h / 2 - .04, YP - .034, fondo_l)
    # piso del andén con la franja táctil
    bloque("anden", col, (0, 1.5, -.03), (14, 2.6, .05), pm("concreto", "#9c8b79", .6), 0)
    bloque("tactil", col, (0, .55, -.002), (14, .5, .012), pm("tactil", "#d5a94e", .6), .003)
    if cafe:
        md, lat = PV.mat_madera("madera_portal", tono=.9, gastada=.1, escala=1.0), pm("laton", "#c79a52", .25, 1.0)
        for s in (-1, 1):
            bloque("poste", col, (s * (pw + .07), YP - .05, ph / 2), (.14, .16, ph), md, .012)
            bloque("filo", col, (s * (pw + .006), YP - .135, ph / 2), (.012, .02, ph), lat, .003)
            # faroles de pared y matas
            ob("globo", ME.esfera_me("globo", .085, pm("globo_v", "#ffd9a0", .4, emis=6.0)), col, (s * (pw + .36), YP - .17, 1.86))
            tubo("brazo", col, [(s * (pw + .36), YP - .02, 1.72), (s * (pw + .36), YP - .17, 1.72), (s * (pw + .36), YP - .17, 1.79)], .012, lat, 12)
            luz("farol", "POINT", (s * (pw + .36), YP - .32, 1.86), 9, (1, .75, .48), .09)
            ob("maceta", torno("maceta", [(0, 0), (.13, 0), (.17, .34), (.15, .34), (.14, .3), (0, .3)], pm("maceta", "#3b2418", .6)), col, (s * (pw + .36), YP - .28, 0))
            rnd = random.Random(5 + s)
            hoja = pm("hoja_p", "#51613a", .45, 0, .3)
            for i in range(26):
                a, l, c = rnd.uniform(0, math.tau), rnd.uniform(.3, .58), rnd.uniform(.25, .8)
                b = Vector((s * (pw + .36), YP - .28, .3)); d = Vector((math.cos(a) * c, math.sin(a) * c, 1)).normalized()
                t = Vector((-math.sin(a), math.cos(a), 0)) * .032
                m = b + d * l * .55; e = b + d * l + Vector((0, 0, -.06))
                ob("hoja", F.malla("hoja", [tuple(b), tuple(m + t), tuple(e), tuple(m - t)], [(0, 1, 2, 3)], hoja, False), col)
        bloque("cabezal", col, (0, YP - .05, ph + .07), (PORTAL["w"] + .28, .16, .14), md, .012)
        bloque("rotulo", col, (0, YP - .07, 2.6), (2.1, .06, .44), pm("rotulo", "#1d1713", .4, 0, .3), .012)
        marco("rotulo_m", col, -1.03, 1.03, 2.4, 2.8, .014, YP - .1, .016, lat)
        luz("adentro", "AREA", (0, YP + .3, 2.1), 40, (1, .74, .48), .9, (0, .6, 0))
    for x in (-4.5, -1.5, 1.5, 4.5):
        luz("anden_l", "AREA", (x, 1.0, 3.5), 55, (1, .87, .72), 1.6, (x, YP, 1.2))


def aire(col, enc):
    ac, osc = pm("hierro_a", "#3a2a20", .5, .5), pm("panel_a", "#191411", .45, 0, .3)
    blanco, md = pm("filete", "#f3e4cd", .5), PV.mat_madera("madera_anden", tono=1.0, gastada=.3, escala=1.0)
    for x, z, w, h in letreros_aire(enc):
        bloque("letrero", col, (x, YP, z), (w, .04, h), osc, .006)
        bloque("filete", col, (x, YP - .024, z + h / 2 - .025), (w, .006, .014), blanco, 0)
        for s in (-1, 1): bloque("pie", col, (x + s * (w / 2 - .06), YP + .03, z / 2), (.05, .05, z), ac, .004)
    # baranda, bajo la línea de las ventanas de las puertas
    k = (YP - CAM.y) / -CAM.y
    alto = CAM.z + (.9 - CAM.z) * k
    for z, g in ((alto, .06), (.12, .05)): bloque("baranda", col, (0, YP + .06, z), (14, .06, g), ac, .008)
    for i in range(-60, 61): bloque("barrote", col, (i * .11, YP + .06, (alto + .12) / 2), (.018, .018, alto - .12), ac, 0)
    for x in (-3.3, 3.3): bloque("columna", col, (x, YP - .05, 1.7), (.18, .18, 3.4), ac, .01)
    zt = CAM.z + (1.765 - CAM.z) * k                       # alero: asoma apenas por arriba de las ventanas
    bloque("alero", col, (0, YP + .02, zt + .16), (14, .1, .3), md, .01)
    for i in range(-24, 25): bloque("diente", col, (i * .29, YP - .04, zt + .02), (.2, .02, .07), md, .01)
    for i in range(26): bloque("tabla", col, (0, .32 + i * .1, -.03), (14, .094, .05), md, .003)
    bloque("tactil", col, (0, .42, .0), (14, .3, .012), pm("tactil", "#d5a94e", .6), .003)
    luz("sol_a", "SUN", (0, 0, 5), 2.6, (1, .72, .45), .03, None).rotation_euler = (math.radians(62), 0, math.radians(-38))


def vigas(col):
    """Un tramo (VIGA altos de cuadro = 1 aquí): un montante, dos tirantes y el cordón de abajo. Cámara ortográfica de frente."""
    ac = pm("hierro_v", "#4a3224", .55, .35); rem = pm("remache", "#5e4230", .5, .4)
    for k in range(-2, 3):
        x = k * 1.0
        bloque("montante", col, (x, 0, 0), (.05, .06, 4), ac, .004)
        for s in (-1, 1): bloque("ala", col, (x + s * .032, -.035, 0), (.016, .02, 4), rem, .002)
        for i in range(-18, 19): ob("r", ME.esfera_me("r", .0055, rem, 2), col, (x, -.034, i * .045))
        tubo("tirante", col, [(x, .05, -.62), (x + 1, .05, .62)], .009, ac, 12)
    bloque("cordon", col, (0, -.02, -.27), (8, .05, .035), ac, .004)
    bloque("cordon", col, (0, -.02, -.31), (8, .03, .012), rem, .002)
    luz("sol_v", "SUN", (0, -5, 5), 2.2, (1, .74, .5), .05).rotation_euler = (math.radians(55), 0, math.radians(-35))


# ------------------------------------------------------------------------------------------------------ el río (panorama)
ESC = 250.0                               # metros por alto de cuadro
PICADO, ORILLA = math.radians(6), 392.0


def mat_edificio():
    m, nt, out = G.material_vacio("edificio")
    g = nd(nt, "ShaderNodeNewGeometry"); s = nd(nt, "ShaderNodeSeparateXYZ"); ln(nt, g.outputs["Position"], s.inputs[0])
    oi = nd(nt, "ShaderNodeObjectInfo")
    def reja(v, paso, lleno):
        q = G.mate(nt, "DIVIDE", v, paso)
        return G.mate(nt, "LESS_THAN", G.mate(nt, "FRACT", q), lleno), G.mate(nt, "FLOOR", q)
    hx, ix = reja(s.outputs[0], 1.05, .5); hz, iz = reja(s.outputs[2], 1.25, .55)
    cb = nd(nt, "ShaderNodeCombineXYZ"); ln(nt, ix, cb.inputs[0]); ln(nt, iz, cb.inputs[1]); ln(nt, oi.outputs["Random"], cb.inputs[2])
    w = nd(nt, "ShaderNodeTexWhiteNoise"); ln(nt, cb.outputs[0], w.inputs["Vector"])
    vent = G.mate(nt, "MULTIPLY", hx, hz)
    luzv = G.mate(nt, "MULTIPLY", vent, G.mate(nt, "GREATER_THAN", w.outputs["Value"], .8))
    base = G.mezcla(nt, oi.outputs["Random"], lin("#4a3436"), lin("#7d5a4c"))
    b = nd(nt, "ShaderNodeBsdfPrincipled", Roughness=.55)
    ln(nt, G.mezcla(nt, G.mate(nt, "MULTIPLY", vent, .55), base, lin("#241c24")), b.inputs["Base Color"])
    b.inputs["Emission Color"].default_value = lin("#ffc983"); ln(nt, G.mate(nt, "MULTIPLY", luzv, 1.5), b.inputs["Emission Strength"])
    # bruma del atardecer según la distancia
    e = nd(nt, "ShaderNodeEmission", Strength=1.0); e.inputs[0].default_value = lin("#b9674f")
    mx = nd(nt, "ShaderNodeMixShader"); ln(nt, G.rango(nt, s.outputs[1], 380, 660, .04, .6), mx.inputs[0])
    ln(nt, b.outputs[0], mx.inputs[1]); ln(nt, e.outputs[0], mx.inputs[2]); ln(nt, mx.outputs[0], out.inputs["Surface"])
    return m


def mat_cielo_rio(z0, z1):
    m, nt, out = G.material_vacio("cielo_rio")
    g = nd(nt, "ShaderNodeNewGeometry"); s = nd(nt, "ShaderNodeSeparateXYZ"); ln(nt, g.outputs["Position"], s.inputs[0])
    r = nd(nt, "ShaderNodeValToRGB"); el = r.color_ramp.elements
    el[0].position, el[0].color = 0, lin("#ffb35c"); el[1].position, el[1].color = 1, lin("#4c4170")
    for p, c in ((.3, "#ff9a4e"), (.52, "#ec7a55"), (.76, "#a85a74")): el.new(p).color = lin(c)
    ln(nt, G.rango(nt, s.outputs[2], z0, z1, 0, 1), r.inputs[0])
    mp = nd(nt, "ShaderNodeMapping"); mp.inputs["Scale"].default_value = (.0035, 1, .028); ln(nt, g.outputs["Position"], mp.inputs[0])
    n = nd(nt, "ShaderNodeTexNoise", Scale=1.0, Detail=7.0); ln(nt, mp.outputs[0], n.inputs["Vector"])
    c = G.mezcla(nt, G.rango(nt, n.outputs["Fac"], .5, .74, 0, .62), r.outputs[0], lin("#ffc489"))
    e = nd(nt, "ShaderNodeEmission", Strength=1.0); ln(nt, c, e.inputs[0]); ln(nt, e.outputs[0], out.inputs["Surface"])
    return m


def mat_granito():
    m, nt, out = G.material_vacio("granito")
    g = nd(nt, "ShaderNodeTexCoord"); s = nd(nt, "ShaderNodeSeparateXYZ"); ln(nt, g.outputs["Object"], s.inputs[0])
    gp = nd(nt, "ShaderNodeNewGeometry"); sp = nd(nt, "ShaderNodeSeparateXYZ"); ln(nt, gp.outputs["Position"], sp.inputs[0])
    cb = nd(nt, "ShaderNodeCombineXYZ"); ln(nt, G.mate(nt, "SUBTRACT", sp.outputs[0], G.mate(nt, "MULTIPLY", sp.outputs[1], .8)), cb.inputs[0]); ln(nt, sp.outputs[2], cb.inputs[1])
    br = nd(nt, "ShaderNodeTexBrick", Scale=1.0)
    for k, v in {"Mortar Size": .1, "Mortar Smooth": .4, "Brick Width": 3.4, "Row Height": 1.35, "Bias": 0.0}.items(): br.inputs[k].default_value = v
    br.inputs["Color1"].default_value, br.inputs["Color2"].default_value, br.inputs["Mortar"].default_value = lin("#d6ab8a"), lin("#a98268"), lin("#5e453b")
    ln(nt, cb.outputs[0], br.inputs["Vector"])
    n = nd(nt, "ShaderNodeTexNoise", Scale=.09, Detail=6.0); ln(nt, gp.outputs["Position"], n.inputs["Vector"])
    b = nd(nt, "ShaderNodeBsdfPrincipled", Roughness=.85)
    ln(nt, G.mezcla(nt, G.rango(nt, n.outputs["Fac"], .4, .7, 0, .4), br.outputs["Color"], lin("#7d5c4e")), b.inputs["Base Color"])
    ln(nt, b.outputs[0], out.inputs["Surface"])
    return m


def torre_puente(col, x, mat):
    """Una torre del puente de Brooklyn: dos ojivas, contrafuertes y cornisas. De frente al río (el tablero la cruza en x)."""
    # vista de tres cuartos: la cara con las ojivas gira hacia la cámara
    grupo = bpy.data.objects.new("torre", None); col.objects.link(grupo)
    cu = bpy.data.curves.new("torre", "CURVE"); cu.dimensions, cu.fill_mode, cu.extrude = "2D", "BOTH", 4
    def poli(ps):
        sp = cu.splines.new("POLY"); sp.points.add(len(ps) - 1); sp.use_cyclic_u = True
        for q, (a, b) in zip(sp.points, ps): q.co = (a, b, 0, 1)
    poli([(-21, -2), (21, -2), (21, 78), (-21, 78)])
    for s in (-1, 1):
        c, w, z0, z1 = s * 9.6, 5.2, 37, 58
        arco = []
        for i in range(9): t = i / 8 * math.radians(60); arco.append((c - w + 2 * w * (1 - math.cos(t)), z1 + 2 * w * math.sin(t)))
        der = [(2 * c - a, b) for a, b in reversed(arco[:-1])]
        poli([(c + w, z0), (c - w, z0)] + arco + der)
    o = ob("torre_cara", cu, col, (0, 0, 0), (math.pi / 2, 0, 0)); cu.materials.append(mat); o.parent = grupo
    for a in (-19.5, 0, 19.5):
        for lado in (-1, 1): bloque("contrafuerte", col, (a, lado * 5, 38), (4.6, 2.4, 80), mat, .3).parent = grupo
    for z, g, e in ((79, 3.2, 47), (82, 2.6, 44), (36, 1.8, 45), (4, 8, 50)): bloque("cornisa", col, (0, 0, z), (e, 14, g), mat, .3).parent = grupo
    grupo.location = (x, 0, 0); grupo.rotation_euler = (0, 0, math.radians(24))


def barco(col, x, y, casco, L=30):
    """Un ferry de dos pisos: ventanas encendidas, puente de mando en cada punta y chimenea."""
    c, bl = pm("casco" + casco, casco, .5), pm("cubierta" + casco, "#f1e2cc", .5)
    v, nt, out = G.material_vacio("ventanas_ferry"); e = nd(nt, "ShaderNodeEmission", Strength=1.1); e.inputs[0].default_value = lin("#ffcf8c"); ln(nt, e.outputs[0], out.inputs["Surface"])
    bloque("casco", col, (x, y, 1.1), (L, 8, 2.2), c, .7); bloque("borda", col, (x, y, 2.4), (L + 1.4, 8.6, .5), bl, .1)
    for z, l in ((3.6, .86), (5.9, .7)):
        bloque("piso", col, (x, y, z), (L * l, 7, 2), c, .15); bloque("techo", col, (x, y, z + 1.1), (L * l + .8, 7.6, .28), bl, .05)
        n = int(L * l / 1.5)
        for i in range(n): bloque("ventana", col, (x - L * l / 2 + (i + .5) * L * l / n, y - 3.55, z + .15), (.8, .1, .8), v, 0)
    for s in (-1, 1): bloque("mando", col, (x + s * L * .27, y, 7.9), (2.6, 4, 1.6), bl, .2)
    bloque("chimenea", col, (x, y, 8.4), (2.2, 2.2, 3), c, .2); tubo("mastil", col, [(x + L * .2, y, 7), (x + L * .2, y, 11.5)], .13, bl, 6)


def panorama(col):
    rnd = random.Random(1883)
    piedra = mat_granito(); cable = pm("cable_p", "#2c1b16", .6); tab = pm("tablero", "#38241c", .7)
    W = LARGO * ESC
    T1, T2, H, D = .386 * W, .386 * W + 486, 82, 40
    for x in (T1, T2): torre_puente(col, x, piedra)
    # tablero con celosía
    for y in (-10, 10):
        bloque("tablero", col, (W * .43, y, D), (W * .98, 1.2, 1.5), tab, 0); bloque("tablero", col, (W * .43, y, D + 6), (W * .98, .7, .8), tab, 0)
        for i in range(int(W / 9)):
            tubo("celosia", col, [(i * 9, y, D), (i * 9 + 4.5, y, D + 6), (i * 9 + 9, y, D)], .28, tab, 6)
    # cables: catenaria, péndolas y los tirantes en abanico
    def z_cable(x):
        if T1 <= x <= T2: u = (x - (T1 + T2) / 2) / 243; return D + 7 + (H - D - 7) * u * u
        d = (T1 - x if x < T1 else x - T2) / 285; return H - (H - D - 2) * min(1, d) ** .92
    for y in (-11, 11):
        xs = [T1 - 285 + i * (1056 / 90) for i in range(91)]
        tubo("principal", col, [(x, y, z_cable(x)) for x in xs], .75, cable, 8)
        for i in range(int(1056 / 7.5)):
            x = T1 - 285 + i * 7.5
            if z_cable(x) - D > 2: tubo("pendola", col, [(x, y, D), (x, y, z_cable(x))], .16, cable, 5)
        for t in (T1, T2):
            for s in (-1, 1):
                for i in range(1, 15): tubo("abanico", col, [(t, y, H - 2), (t + s * i * 9.2, y, D)], .14, cable, 5)
    # agua
    m, nt, out = G.material_vacio("agua"); tc = nd(nt, "ShaderNodeNewGeometry")
    mp = nd(nt, "ShaderNodeMapping"); mp.inputs["Scale"].default_value = (.045, .012, 1); ln(nt, tc.outputs["Position"], mp.inputs[0])
    n = nd(nt, "ShaderNodeTexNoise", Scale=1.0, Detail=5.0); ln(nt, mp.outputs[0], n.inputs["Vector"])
    bu = nd(nt, "ShaderNodeBump", Strength=.35, Distance=2.5); ln(nt, n.outputs["Fac"], bu.inputs["Height"])
    b = nd(nt, "ShaderNodeBsdfPrincipled", Roughness=.12); b.inputs["Base Color"].default_value = lin("#231f2c"); b.inputs["IOR"].default_value = 1.6
    ln(nt, bu.outputs[0], b.inputs["Normal"]); ln(nt, b.outputs[0], out.inputs["Surface"])
    plano("agua", col, [(-400, -900, 0), (W + 400, -900, 0), (W + 400, ORILLA, 0), (-400, ORILLA, 0)], m)
    ed = mat_edificio()
    def torre(x, y, w, h, escalones=0, punta=0):
        z = 0
        if y > ORILLA + 40: bloque("edificio", col, (x, y, -30), (w, 22, 60), ed, 0)     # hasta el suelo, detrás de la orilla
        for i in range(escalones + 1):
            q = 1 - i * .24; hh = h * (.62 if escalones and i == 0 else (.38 / max(1, escalones) if escalones else 1))
            bloque("edificio", col, (x, y, z + hh / 2), (w * q, 22 * q, hh), ed, 0); z += hh
        if punta: tubo("punta", col, [(x, y, z), (x, y, z + punta)], .5, cable, 6)
    # Brooklyn a la izquierda (bajo), y Manhattan que crece hacia la derecha
    x = -40
    while x < W + 60:
        u = x / W
        alto = 5 + 6 * rnd.random() if u < .5 else 8 + (6 + 26 * math.exp(-((u - .74) / .13) ** 2)) * rnd.uniform(.3, 1)
        w = rnd.uniform(5, 11); torre(x + w / 2, ORILLA + rnd.uniform(0, 30), w, alto, rnd.random() < .3)
        if u > .5: torre(x + rnd.uniform(0, 8), ORILLA + rnd.uniform(90, 230), rnd.uniform(5.5, 9.5), min(36, alto * rnd.uniform(1.0, 1.4)) - 9, rnd.choice((0, 0, 1, 2)), rnd.choice((0, 0, 0, 4)))
        x += w + rnd.uniform(-1, 2)
    torre(W * .685, ORILLA + 50, 8.5, 33, 0, 8)         # la más alta del sur
    torre(W * .885, ORILLA + 45, 11, 29, 3, 8)          # la escalonada, con aguja
    bloque("muelle", col, (W / 2, ORILLA - 4, 1), (W + 900, 8, 3), tab, 0)
    # lo de este lado: un ferry y un remolcador
    barco(col, W * .5, 150, "#b9a58c", 24); barco(col, W * .27, 230, "#c8641f")
    plano("cielo", col, [(-900, 900, -200), (W + 900, 900, -200), (W + 900, 900, 500), (-900, 900, 500)], mat_cielo_rio(-60, 5))
    luz("sol", "SUN", (0, 0, 500), 5.5, (1, .5, .22), .02).rotation_euler = (math.radians(76), 0, math.radians(-62))


def camara_orto(capa):
    sc = bpy.context.scene; cd = bpy.data.cameras.new("cam"); cd.type = "ORTHO"; cd.clip_end = 6000
    o = ob("cam", cd, sc.collection); sc.camera = o
    alto = BANDA[1] - BANDA[0]
    if capa == "panorama":
        W = LARGO * ESC
        # el horizonte (la orilla, z=0) cae a la altura de los ojos del vagón
        eje = Vector((0, math.cos(PICADO), -math.sin(PICADO))); arriba = Vector((0, math.sin(PICADO), math.cos(PICADO)))
        c = Vector((W / 2, ORILLA, 0)) + arriba * ((ARRIBA - (BANDA[0] + BANDA[1]) / 2) * ESC)
        o.location, o.rotation_euler = c - eje * 1500, (math.pi / 2 - PICADO, 0, 0)
        cd.ortho_scale = W; sc.render.resolution_x, sc.render.resolution_y = int(LARGO * 900), int(alto * 900)
    else:
        o.location, o.rotation_euler = (.5, -5, 0), (math.pi / 2, 0, 0)
        cd.ortho_scale = 1.0; sc.render.resolution_x, sc.render.resolution_y = int(VIGA * 900), int(alto * 900)


def tunel(col):
    muro = pm("muro", "#4a3c33", .85); hierro = pm("hierro_t", "#241c18", .6, .4)
    bloque("muro", col, (0, 1.6, 1.3), (16, .1, 5), muro, 0)
    paso = 2 * (1.6 - CAM.y) * ANCHO["d"] / 2
    for i in range(-6, 7):
        bloque("costilla", col, (i * 1.24, 1.45, 1.3), (.16, .26, 5), hierro, .02)
        ob("foco", ME.esfera_me("foco", .06, pm("foco", "#ffcf8c", .4, emis=30.0)), col, (i * 1.24 + .62, 1.45, 1.75))
        luz("foco_l", "POINT", (i * 1.24 + .62, 1.2, 1.75), 9, (1, .72, .42), .06)
    for z, r in ((.75, .05), (.92, .03), (1.02, .03), (2.25, .06)):
        tubo("cable", col, [(-8, 1.42, z), (8, 1.42, z)], r, pm("cable", "#6e4a33", .6), 14)


def camara(enc):
    sc = bpy.context.scene
    cd = bpy.data.cameras.new("cam"); o = ob("cam", cd, sc.collection, CAM, (math.pi / 2, 0, 0)); sc.camera = o
    rx, ry = RES[enc]
    sc.render.resolution_x, sc.render.resolution_y = rx, ry
    mayor = max(ANCHO[enc], ALTO)                     # sensor AUTO: el lado mayor
    cd.sensor_width, cd.lens = 36, 36 / mayor
    cd.shift_x = (.5 - EJE[enc]) * ANCHO[enc] / mayor
    cd.shift_y = (ARRIBA - ALTO / 2) / mayor
    cd.clip_start = .05


def _main(args):
    enc, capa = arg(args, "--encuadre", "d"), arg(args, "--capa", "vagon")
    salida = arg(args, "--salida") or os.path.join(CRUDO, enc, capa + (".json" if capa == "manifest" else ".png"))
    os.makedirs(os.path.dirname(salida), exist_ok=True)
    if capa == "manifest":
        json.dump(manifest(enc), open(salida, "w")); return
    MT.activar_gpu(); MT.limpiar()
    for m in list(bpy.data.materials): bpy.data.materials.remove(m)
    dentro, cosa = F.coleccion("vagon"), F.coleccion("cosa")
    PV.render_base(arg(args, "--spp", 160, int))
    sc = bpy.context.scene
    PV.mundo((1, .9, .78, 1), .25 if capa.split("-")[0] in ("vagon", "puerta", "vaso", "porta") else .4 if capa in ("aire", "vigas", "panorama") else .06)
    if capa.split("-")[0] in ("vagon", "puerta", "vaso", "porta"):
        vagon(dentro, enc)
        luz("relleno", "AREA", (0, -2.4, 2.2), 34, (1, .9, .78), 1.6, (0, 0, .9))
        if capa == "puerta":
            hojas(cosa)
            for o in dentro.all_objects:
                if o.type == "MESH": o.visible_camera = False
        elif capa[:4] in ("vaso", "port"):
            k = int(capa.split("-")[1]); es_v = capa.startswith("vaso"); nuevos, viejos = [], []
            for lado in (-1, 1):
                L_ = lugares(lado); q_ = L_[k][2] if es_v else k
                for i, (x, y) in enumerate(PORTAS[:q_ + 1]): (nuevos if not es_v and i == k else viejos).extend(porta(cosa, lado * x, y))
                for i, (x, y, c_) in enumerate(L_):
                    if i < k if es_v else c_ < k: viejos += vaso(cosa, x, y, i * 2 + (lado > 0))
                    elif es_v and i == k: nuevos += vaso(cosa, x, y, i * 2 + (lado > 0))
            for o in viejos: o.is_holdout = True
            for o in list(dentro.all_objects):            # list(): cambiar is_holdout corta el recorrido de la colección
                if o.type == "MESH":
                    if o.name.startswith("baranda"): o.is_holdout = True      # el tubo va por delante del cartón
                    else: o.visible_camera = False
            sc.render.use_border = True                       # solo las bancas
            sc.render.border_min_x, sc.render.border_max_x, sc.render.border_min_y, sc.render.border_max_y = 0, 1, .22, .5
    elif capa == "tunel": tunel(cosa)
    elif capa == "aire": aire(cosa, enc)
    elif capa == "vigas": vigas(cosa)
    elif capa == "panorama": panorama(cosa)
    else: anden(cosa, enc, capa == "cafe")
    L.enum(sc.view_settings, "view_transform", "AgX"); L.enum(sc.view_settings, "look", "AgX - Medium High Contrast", "None")
    sc.view_settings.exposure = float(os.environ.get("VIAJE_EXPO", {"panorama": "0.1", "vigas": "0.2", "aire": "0.3"}.get(capa, "0.75")))
    sc.cycles.transparent_max_bounces = 24
    sc.render.film_transparent = capa not in ("tunel", "estacion", "panorama")
    camara_orto(capa) if capa in ("vigas", "panorama") else camara(enc)
    sc.render.resolution_percentage = arg(args, "--pct", 100, int)
    sc.render.filepath = salida
    t0 = time.time(); bpy.ops.render.render(write_still=True)
    print(f"RENDER {salida}: {time.time() - t0:.1f} s")


if __name__ == "__main__" and "--" in sys.argv:
    try:
        _main(sys.argv[sys.argv.index("--") + 1:])
    except Exception:
        traceback.print_exc(); sys.exit(1)
