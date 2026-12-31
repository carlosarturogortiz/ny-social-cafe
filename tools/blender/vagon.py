"""Brunch privados, "Cotiza tu evento": viaje en metro (2026-12-30). Cycles, US$0, sin fotos ni marcas ajenas.

Dentro de un vagón, de frente a las puertas. Todas las capas salen de la misma cámara y la página las mueve:
    vagon      el interior, con el hueco de las puertas y los vidrios transparentes (alfa)
    puerta     las dos hojas cerradas (alfa)
    vaso       un vaso de café para llevar en la banca, con su sombra (alfa)
    tunel      la pared del túnel (el exportador la barre y la hace repetible)
    estacion   el andén: azulejo, cenefa y letreros de mosaico en blanco
    cafe       el mismo andén con la entrada de NY Workcafe: hueco transparente por el que se ve la mesa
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
VEN = dict(x0=0.62, z0=1.0, z1=1.6)       # ventanas a los lados (x1 depende del encuadre)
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


def vasos(enc):
    """25 lugares en las bancas, en tres filas de adelante hacia el respaldo, alternando lados y de las puertas hacia afuera."""
    s = []
    for fila, y in enumerate((-.41, -.27, -.13)):
        for i in range(5):
            for lado in (-1, 1):
                if i < 4 or (lado < 0 and fila == 2):
                    s.append((lado * (.71 + .1 * i + .045 * (fila % 2)), y, fila))
    return s


def manifest(enc):
    x1 = X1[enc]
    c = {"eje": EJE[enc], "puerta": rect(enc, -P["w"] / 2, P["w"] / 2, 0, 0, P["h"]),
         "led": rect(enc, -LED["w"] / 2 + .03, LED["w"] / 2 - .03, LED["y"], LED["z0"] + .025, LED["z1"] - .025),
         "avisos": [rect(enc, a, b, AVISO["y"], AVISO["z0"], AVISO["z1"]) for a, b in ((-x1 + .02, -VEN["x0"] - .1), (VEN["x0"] + .1, x1 - .02))],
         "letreros": [rect(enc, x - w / 2 + .06, x + w / 2 - .06, YP, z - h / 2 + .06, z + h / 2 - .06) for x, z, w, h in letreros(enc)],
         "portal": rect(enc, -PORTAL["w"] / 2, PORTAL["w"] / 2, YP, 0, PORTAL["h"]),
         "rotulo": rect(enc, -.95, .95, YP - .1, 2.42, 2.78)}
    base = vasos(enc)[0]
    f0 = 1 / (base[1] - CAM.y)
    d = 1.6 - CAM.y
    c["tunel"] = [round(EJE[enc] - .62 / d / ANCHO[enc], 5), round(1.24 / d / ANCHO[enc], 5)]    # un tramo: de costilla a costilla
    c["vaso0"] = cuadro(enc, base[0], base[1], .47)
    c["vasos"] = [cuadro(enc, x, y, .47) + [round((1 / (y - CAM.y)) / f0, 4)] for x, y, _ in vasos(enc)]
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
        vx0, vx1, vz0, vz1 = c - .15, c + .15, .98, 1.66
        for x0, x1, z0, z1 in ((c - w / 2, vx0, 0, h), (vx1, c + w / 2, 0, h), (vx0, vx1, 0, vz0), (vx0, vx1, vz1, h)):
            bloque("hoja", col, ((x0 + x1) / 2, .06, (z0 + z1) / 2), (x1 - x0, .035, z1 - z0), ac, .0)
        marco("goma", col, vx0, vx1, vz0, vz1, .016, .04, .02, goma)
        plano("vidrio", col, [(vx0, .06, vz0), (vx1, .06, vz0), (vx1, .06, vz1), (vx0, .06, vz1)], ME.mat_vidrio())
        bloque("junta", col, (s * .008, .04, h / 2), (.015, .03, h), goma, .002)
        bloque("placa", col, (c, .037, .42), (.36, .012, .62), pm("placa", "#b9ad9f", .35, 1.0), .01)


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


def vaso(col, x, y):
    papel, manga, tapa = pm("papel", "#f7ecdc", .55), pm("manga", "#8a5a36", .75), pm("tapa", "#2a1a12", .35, 0, .3)
    ob("vaso", torno("vaso", [(0, 0), (.031, 0), (.032, .003), (.043, .125), (.041, .125)], papel), col, (x, y, .467))
    ob("manga", torno("manga", [(.0352, .032), (.0366, .032), (.0418, .092), (.0402, .092)], manga), col, (x, y, .467))
    ob("tapa", torno("tapa", [(.0455, .121), (.0465, .124), (.0455, .131), (.042, .134), (.040, .146), (.034, .148), (.032, .143), (0, .143)], tapa), col, (x, y, .467))
    # grano de la casa en la manga
    ob("grano", ME.esfera_me("grano", .010, papel), col, (x, y - .0385, .467 + .062), (0, 0, 0)).scale = (.75, .25, 1.0)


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
    PV.mundo((1, .9, .78, 1), .25 if capa in ("vagon", "puerta", "vaso") else .06)
    if capa in ("vagon", "puerta", "vaso"):
        vagon(dentro, enc)
        luz("relleno", "AREA", (0, -2.4, 2.2), 34, (1, .9, .78), 1.6, (0, 0, .9))
        if capa == "puerta":
            hojas(cosa)
            for o in dentro.all_objects:
                if o.type == "MESH": o.visible_camera = False
        elif capa == "vaso":
            x, y, _ = vasos(enc)[0]; vaso(cosa, x, y)
            for o in dentro.all_objects:
                if o.type == "MESH":
                    if o.name.startswith("asiento"): o.is_shadow_catcher = True
                    else: o.visible_camera = o.visible_shadow = False
    elif capa == "tunel": tunel(cosa)
    else: anden(cosa, enc, capa == "cafe")
    L.enum(sc.view_settings, "view_transform", "AgX"); L.enum(sc.view_settings, "look", "AgX - Medium High Contrast", "None")
    sc.view_settings.exposure = float(os.environ.get("VIAJE_EXPO", "0.75"))
    sc.cycles.transparent_max_bounces = 24
    sc.render.film_transparent = capa not in ("tunel", "estacion")
    camara(enc)
    sc.render.resolution_percentage = arg(args, "--pct", 100, int)
    sc.render.filepath = salida
    t0 = time.time(); bpy.ops.render.render(write_still=True)
    print(f"RENDER {salida}: {time.time() - t0:.1f} s")


if __name__ == "__main__" and "--" in sys.argv:
    try:
        _main(sys.argv[sys.argv.index("--") + 1:])
    except Exception:
        traceback.print_exc(); sys.exit(1)
