"""Brunch privados, "Cotiza tu evento": la mesa se sirve (2026-12-29). Cycles, US$0, sin fotos ni marcas ajenas.

Un salón neoyorquino al anochecer: una mesa larga de madera, ladrillo, un ventanal con el skyline, lámparas y un letrero
que cuelga. La cámara no se mueve; cada respuesta del formulario enciende una capa con alfa (sombra incluida: la mesa, el
piso y las paredes son receptores de sombra).

    base                    el salón con la mesa vacía, el calendario y el letrero en blanco (opaca)
    puestos / indice        los 25 puestos (silla, plato, servilleta, taza) y el mismo cuadro con un color por puesto
    tipo-<k>-lados, -centro la decoración (cumple, negocios, taller, corporativo, networking, lanzamiento, otro): lo de
                            alrededor y lo de la mesa, aparte, para que cada cosa tape lo que tiene detrás
    paquete-<k>-lejos, -cerca  la comida (basico, medio, full), detrás y delante del centro de mesa
    luces                   solo la luz de las guirnaldas encendidas, sobre negro (la página la suma con "screen")
    manifest                sin render: dónde caen el letrero y la hoja del calendario (JSON)

Uso (un render por proceso, ver mesa-render.sh):
    Blender -b --python tools/blender/mesa.py -- --encuadre d --capa base [--pct N] [--spp N] [--salida RUTA] [--todo]
Metros. La cara de arriba de la mesa es z = 0; la mesa va hacia +Y; la cámara mira a +Y sin inclinarse (lens shift), así el
letrero y las paredes de frente salen rectángulos. En el cuadro, tan = z / distancia: de -0,70 a +0,30.
"""
import bpy, bmesh, json, math, os, random, sys, time, traceback
from mathutils import Vector, Euler

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import latte as L
import bebidas as B
import granos as G
import privados as PV
import metro as MT
import finca_ny as F

CRUDO = os.path.join(L.RAIZ, "tools", "media", "crudo", "mesa")
lin, nd, ln = G.lin, G.nd, G.ln
CAM = Vector((0.0, -2.1, 1.45))
RES = {"d": (1920, 1080), "m": (1080, 1080)}
ANCHO = {"d": 16 / 9, "m": 1.0}          # tangente que abarca el ancho (el alto abarca 1,0)
EJE = {"d": 0.345, "m": 0.5}             # dónde cae el eje de la mesa (fracción del ancho)
PISO = -0.75
TIPOS = ("cumple", "negocios", "taller", "corporativo", "networking", "lanzamiento", "otro")
PAQUETES = ("basico", "medio", "full")
N_PUESTOS = 25
LETRERO = dict(y=-0.6, z=1.45 + 1.5 * 0.198, w=0.93, h=0.255)
CALENDARIO = dict(x=0.0, y=0.03, w=0.25, h=0.225, z0=0.03, inc=math.radians(14))


# ------------------------------------------------------------------------------------------------ materiales y piezas
def pm(nombre, hexa, rough=0.5, metal=0.0, coat=0.0, emis=0.0, trans=0.0, ior=1.45, sss=0.0):
    m = bpy.data.materials.get(nombre)
    if m:
        return m
    m, nt, out = G.material_vacio(nombre)
    b = nd(nt, "ShaderNodeBsdfPrincipled")
    b.inputs["Base Color"].default_value = lin(hexa)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Transmission Weight"].default_value = trans
    b.inputs["IOR"].default_value = ior
    b.inputs["Subsurface Weight"].default_value = sss
    b.inputs["Subsurface Scale"].default_value = 0.01
    if emis:
        b.inputs["Emission Color"].default_value = lin(hexa)
        b.inputs["Emission Strength"].default_value = emis
    ln(nt, b.outputs[0], out.inputs["Surface"])
    return m


def mat_vidrio():
    """Vidrio fino barato y limpio en capas con alfa: casi transparente, con reflejo en los bordes."""
    m = bpy.data.materials.get("vidrio_fino")
    if m:
        return m
    m, nt, out = G.material_vacio("vidrio_fino")
    t = nd(nt, "ShaderNodeBsdfTransparent")
    t.inputs[0].default_value = (0.93, 0.95, 0.95, 1)
    g = nd(nt, "ShaderNodeBsdfGlossy", Roughness=0.03)
    lw = nd(nt, "ShaderNodeLayerWeight", Blend=0.35)
    mx = nd(nt, "ShaderNodeMixShader")
    ln(nt, G.rango(nt, lw.outputs["Facing"], 0.0, 1.0, 0.05, 0.75), mx.inputs[0])
    ln(nt, t.outputs[0], mx.inputs[1]); ln(nt, g.outputs[0], mx.inputs[2])
    ln(nt, mx.outputs[0], out.inputs["Surface"])
    return m


def mat_ladrillo():
    m, nt, out = G.material_vacio("ladrillo_salon")
    tc = nd(nt, "ShaderNodeTexCoord")
    br = nd(nt, "ShaderNodeTexBrick", Scale=1.0)
    for k, v in {"Mortar Size": 0.006, "Mortar Smooth": 0.3, "Brick Width": 0.23, "Row Height": 0.077, "Bias": -0.2}.items():
        br.inputs[k].default_value = v
    br.inputs["Color1"].default_value = lin("#96543a"); br.inputs["Color2"].default_value = lin("#6e3a28")
    br.inputs["Mortar"].default_value = lin("#6b5244")
    ln(nt, tc.outputs["UV"], br.inputs["Vector"])
    n = nd(nt, "ShaderNodeTexNoise", Scale=2.2, Detail=6.0)
    ln(nt, tc.outputs["UV"], n.inputs["Vector"])
    c = G.mezcla(nt, G.rango(nt, n.outputs["Fac"], 0.35, 0.7, 0.0, 0.55), br.outputs["Color"], lin("#4c2c20"))
    b = nd(nt, "ShaderNodeBsdfPrincipled", Roughness=0.85)
    ln(nt, c, b.inputs["Base Color"])
    bu = nd(nt, "ShaderNodeBump", Strength=0.7, Distance=0.006)
    ln(nt, br.outputs["Fac"], bu.inputs["Height"]); bu.invert = True
    ln(nt, bu.outputs[0], b.inputs["Normal"])
    ln(nt, b.outputs[0], out.inputs["Surface"])
    return m


def mat_torre():
    """Edificio lejano al anochecer: volumen azul humo que se aclara con la distancia y ventanas cálidas al azar."""
    m, nt, out = G.material_vacio("torre_noche")
    g = nd(nt, "ShaderNodeNewGeometry")
    s = nd(nt, "ShaderNodeSeparateXYZ"); ln(nt, g.outputs["Position"], s.inputs[0])
    def reja(v, paso, lleno):
        x = G.mate(nt, "FRACT", G.mate(nt, "DIVIDE", v, paso))
        return G.mate(nt, "LESS_THAN", x, lleno), G.mate(nt, "FLOOR", G.mate(nt, "DIVIDE", v, paso))
    hx, ix = reja(s.outputs[0], 0.34, 0.42)
    hz, iz = reja(s.outputs[2], 0.46, 0.5)
    cb = nd(nt, "ShaderNodeCombineXYZ"); ln(nt, ix, cb.inputs[0]); ln(nt, iz, cb.inputs[1])
    oi = nd(nt, "ShaderNodeObjectInfo"); ln(nt, oi.outputs["Random"], cb.inputs[2])
    w = nd(nt, "ShaderNodeTexWhiteNoise"); ln(nt, cb.outputs[0], w.inputs["Vector"])
    sn = nd(nt, "ShaderNodeSeparateXYZ"); ln(nt, g.outputs["Normal"], sn.inputs[0])
    frente = G.mate(nt, "LESS_THAN", sn.outputs[1], -0.5)      # ventanas solo de frente; la azotea y los costados, lisos
    luz = G.mate(nt, "MULTIPLY", G.mate(nt, "MULTIPLY", G.mate(nt, "MULTIPLY", hx, hz), frente), G.mate(nt, "GREATER_THAN", w.outputs["Value"], 0.70))
    lej = G.rango(nt, s.outputs[1], 30.0, 90.0, 0.0, 1.0)
    cuerpo = G.mezcla(nt, lej, lin("#1d1c28"), lin("#6a5058"))
    cuerpo = G.mezcla(nt, G.mate(nt, "MULTIPLY", oi.outputs["Random"], 0.55), cuerpo, lin("#59434a"))
    cuerpo = G.mezcla(nt, frente, G.mezcla(nt, 0.5, cuerpo, lin("#8a6a68")), cuerpo)
    ven = G.mezcla(nt, lej, lin("#ffc27a"), lin("#d99a68"))
    e = nd(nt, "ShaderNodeEmission", Strength=1.0)
    ln(nt, G.mezcla(nt, luz, cuerpo, ven), e.inputs[0])
    ln(nt, e.outputs[0], out.inputs["Surface"])
    return m


def mat_cielo():
    m, nt, out = G.material_vacio("cielo_noche")
    g = nd(nt, "ShaderNodeNewGeometry")
    s = nd(nt, "ShaderNodeSeparateXYZ"); ln(nt, g.outputs["Position"], s.inputs[0])
    r = nd(nt, "ShaderNodeValToRGB")
    el = r.color_ramp.elements
    el[0].position, el[0].color = 0.0, lin("#e08a55")
    el[1].position, el[1].color = 1.0, lin("#2b3350")
    for p, c in ((0.18, "#d78668"), (0.42, "#8a6478"), (0.7, "#4c4c6c")):
        el.new(p).color = lin(c)
    ln(nt, G.rango(nt, s.outputs[2], -2.0, 16.0, 0.0, 1.0), r.inputs[0])
    e = nd(nt, "ShaderNodeEmission", Strength=1.0)
    ln(nt, r.outputs[0], e.inputs[0]); ln(nt, e.outputs[0], out.inputs["Surface"])
    return m


def mat_farol():
    """Papel de arroz encendido: claro al centro, ámbar en el borde, con las costillas marcadas."""
    m, nt, out = G.material_vacio("farol")
    lw = nd(nt, "ShaderNodeLayerWeight", Blend=0.5)
    tc = nd(nt, "ShaderNodeTexCoord"); s = nd(nt, "ShaderNodeSeparateXYZ"); ln(nt, tc.outputs["Object"], s.inputs[0])
    cos = G.mate(nt, "SINE", G.mate(nt, "MULTIPLY", s.outputs[2], 190.0))
    c = nd(nt, "ShaderNodeValToRGB"); el = c.color_ramp.elements
    el[0].color, el[1].color = lin("#ffe6b8"), lin("#a5562a"); el.new(0.5).color = lin("#f0b26c")
    ln(nt, G.mate(nt, "ADD", lw.outputs["Facing"], G.mate(nt, "MULTIPLY", cos, 0.05), clamp=True), c.inputs[0])
    e = nd(nt, "ShaderNodeEmission", Strength=0.95)
    ln(nt, c.outputs[0], e.inputs[0]); ln(nt, e.outputs[0], out.inputs["Surface"])
    return m


def ob(nombre, me, col, loc=(0, 0, 0), rot=(0, 0, 0), mat=None):
    o = bpy.data.objects.new(nombre, me)
    if mat is not None and not me.materials:
        me.materials.append(mat)
    col.objects.link(o)
    o.location, o.rotation_euler = loc, rot
    return o


def torno(nombre, perfil, mat, segs=64, tapa=False):
    me = L.torno(nombre, perfil, segs=segs, tapa=tapa)
    me.materials.append(mat)
    return me


def bloque(nombre, col, c, d, mat, bisel=0.004, rot=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * d[0], v.co.y * d[1], v.co.z * d[2]))
    if bisel:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bisel, min(d) * 0.45), segments=3, affect="EDGES", profile=0.5)
    me = bpy.data.meshes.new(nombre); bm.to_mesh(me); bm.free()
    return ob(nombre, me, col, c, rot, mat)


def esfera_me(nombre, r, mat, sub=3):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    for f in bm.faces: f.smooth = True
    me = bpy.data.meshes.new(nombre); bm.to_mesh(me); bm.free(); me.materials.append(mat)
    return me


def tubo(nombre, col, pts, r, mat, n=10):
    ac = F.Acum(); F.tubo(ac, pts, r, n, cerrar=True)
    return ob(nombre, ac.malla(nombre, [mat]), col)


def plano(nombre, col, vs, mat, uv=None):
    me = F.malla(nombre, vs, [(0, 1, 2, 3)], mat, False, uv)
    return ob(nombre, me, col)


def luz(nombre, tipo, loc, energia, color, tam=0.1, mira=None, col=None):
    ld = bpy.data.lights.new(nombre, tipo)
    ld.energy, ld.color = energia, color
    if tipo == "AREA": ld.size = tam
    elif tipo in ("POINT", "SPOT"): ld.shadow_soft_size = tam
    o = ob(nombre, ld, col or bpy.context.scene.collection, loc)
    if mira is not None:
        o.rotation_euler = (Vector(mira) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return o


# ------------------------------------------------------------------------------------------------ el salón (base)
def salon(rec, env):
    """rec: superficies que reciben sombra en las capas (mesa, piso, paredes); env: lo demás del salón."""
    madera = PV.mat_madera("mesa_madera", tono=1.5, gastada=0.25, escala=1.0)
    oscura = PV.mat_madera("piso_madera", tono=0.8, gastada=0.12, escala=0.7)
    hierro = pm("hierro_salon", "#15120f", 0.45, 0.7)
    lad = mat_ladrillo()
    # la mesa: cuatro tablones, faldón y patas de hierro
    for i in range(4):
        PV.caja(f"tablon{i}", rec, (-0.4125 + i * 0.275, 3.2, -0.0225), (0.2735, 7.6, 0.045), madera, bisel=0.003)
    for y in (0.0, 2.2, 4.4, 6.6):
        for s in (-1, 1):
            bloque("pata", env, (s * 0.42, y, PISO / 2 - 0.03), (0.05, 0.05, -PISO - 0.05), hierro)
        bloque("travesano", env, (0, y, -0.07), (0.9, 0.05, 0.05), hierro)
    for i in range(46):
        PV.caja(f"piso{i}", rec, (-5.0 + i * 0.22, 3.0, PISO - 0.012), (0.217, 14.0, 0.024), oscura, bisel=0.002)
    # paredes: la del fondo con el hueco del ventanal, y las de los lados
    yb, vx, vz0, vz1, alto = 8.6, 2.75, -0.05, 2.75, 3.35
    def pared(n, x0, x1, z0, z1):
        plano(n, rec, [(x0, yb, z0), (x1, yb, z0), (x1, yb, z1), (x0, yb, z1)], lad, [(x0, z0), (x1, z0), (x1, z1), (x0, z1)])
    pared("fondo_i", -5, -vx, PISO, alto); pared("fondo_d", vx, 5, PISO, alto)
    pared("fondo_b", -vx, vx, PISO, vz0); pared("fondo_a", -vx, vx, vz1, alto)
    for s in (-1, 1):
        x = s * 3.6
        plano("lado", rec, [(x, -4, PISO), (x, yb, PISO), (x, yb, alto), (x, -4, alto)], lad, [(-4, PISO), (yb, PISO), (yb, alto), (-4, alto)])
        bloque("zocalo", env, (x - s * 0.03, 2.3, PISO + 0.5), (0.06, 12.6, 1.0), pm("zocalo", "#1d2a22", 0.5, coat=0.3), 0.01)
        bloque("riel", env, (x - s * 0.05, 2.3, PISO + 1.02), (0.1, 12.6, 0.05), pm("riel_oro", "#a98546", 0.35, 0.9), 0.008)
        # apliques de globo y cuadros sin texto
        for y in (2.6, 5.6):
            ob("globo", esfera_me("globo", 0.09, pm("globo_luz", "#ffd9a0", 0.4, emis=6.0)), env, (x - s * 0.16, y, 1.35))
            tubo("brazo", env, [(x, y, 1.2), (x - s * 0.1, y, 1.17), (x - s * 0.16, y, 1.26)], 0.012, pm("laton", "#b08a45", 0.3, 1.0))
            luz("aplique", "POINT", (x - s * 0.2, y, 1.35), 26.0, (1.0, 0.68, 0.40), 0.09)
        for y, h in ((4.1, 0.8), (7.0, 0.7)):
            bloque("marco", env, (x - s * 0.02, y, 1.15), (0.04, h * 0.8, h), pm("marco_cuadro", "#241811", 0.4, coat=0.4), 0.008)
            bloque("lamina", env, (x - s * 0.042, y, 1.15), (0.006, h * 0.62, h * 0.8), pm("lamina", "#c9a77c", 0.8), 0)
    # ventanal de cuadrícula de hierro
    for i in range(7):
        x = -vx + i * 2 * vx / 6
        bloque("montante", env, (x, yb, (vz0 + vz1) / 2), (0.075 if i % 2 == 0 else 0.04, 0.09, vz1 - vz0), hierro)
    for z in (vz0, 0.62, 1.32, 2.02, vz1):
        bloque("peinazo", env, (0, yb, z), (2 * vx, 0.08, 0.06 if z in (vz0, vz1) else 0.036), hierro)
    PV.caja("repisa", env, (0, yb - 0.14, vz0 - 0.02), (2 * vx + 0.2, 0.3, 0.05), madera)
    # techo oscuro de lata estampada, con vigas
    techo = pm("techo", "#241c17", 0.55, 0.25)
    plano("techo", env, [(-5, -4, alto), (5, -4, alto), (5, yb, alto), (-5, yb, alto)], techo)
    for i in range(20):
        bloque("casetonx", env, (0, -3.6 + i * 0.62, alto - 0.012), (10, 0.05, 0.03), techo, 0.01)
    for i in range(17):
        bloque("casetony", env, (-5 + i * 0.62, 2.3, alto - 0.012), (0.05, 12.6, 0.03), techo, 0.01)
    # la ciudad
    tor, rnd = mat_torre(), random.Random(23)
    for i in range(150):
        y = rnd.uniform(26, 95)
        x = rnd.uniform(-0.62, 0.62) * (y + 2.1)
        w = rnd.uniform(3.0, 6.5) * (0.6 + y / 90)
        d = y + 2.1                             # la altura, en tangente vista desde la cámara: silueta baja con picos
        h = 1.45 + d * (rnd.uniform(-0.09, -0.02) if y < 50 else rnd.uniform(-0.04, 0.03) + (rnd.uniform(.02, .06) if rnd.random() < .22 else 0))
        z0 = -14
        MT.cajas(f"torre{i}", [(x, y, (z0 + h) / 2, w, w, h - z0), (x, y, h + 0.35, w * 0.6, w * 0.6, 0.9)], tor, env)
    x, y = -10.5, 78.0                          # la aguja escalonada, a la izquierda del letrero
    pisos = [(8, -14, 4.6), (6.2, 4.6, 6.6), (4.4, 6.6, 8.0), (2.4, 8.0, 8.9), (0.4, 8.9, 11.2)]
    MT.cajas("aguja", [(x, y, (a + b) / 2, w, w, b - a) for w, a, b in pisos], tor, env)
    for k, (tx, ty) in enumerate(((4.3, 24.0), (-7.0, 25.0))):     # tanques de agua cerca
        mt = pm("tanque_noche", "#8a5f48", 0.9, emis=0.3)
        ob("tanque", torno("tanque", [(0, -1.0), (0.95, -1.0), (0.95, 0.9), (1.05, 0.92), (0, 1.75)], mt, 32), env, (tx, ty, 1.55)).scale = (.8, .8, .8)
        MT.cajas("azotea", [(tx, ty, -7.4, 6.5, 5, 13.0)] + [(tx + a * .55, ty + b * .55, 0.0, .08, .08, 2.0) for a in (-1, 1) for b in (-1, 1)], tor, env)
    plano("cielo", env, [(-90, 110, -30), (90, 110, -30), (90, 110, 70), (-90, 110, 70)], mat_cielo())
    # lámparas de campana, dos filas
    neg, oro = pm("campana", "#14110f", 0.35, 0.3, 0.6), pm("campana_oro", "#d1a24e", 0.3, 0.9)
    perf = [(0.02, 0.16), (0.045, 0.15), (0.06, 0.12), (0.13, 0.07), (0.19, 0.0), (0.186, 0.0), (0.125, 0.062), (0.05, 0.115), (0, 0.12)]
    for y in (1.7, 4.2, 6.7):
        for s in (-1, 1):
            p = (s * 1.12, y, 1.92)
            ob("campana", torno("campana", perf[:5], neg, 48), env, p)
            ob("campana_dentro", torno("campana_dentro", perf[4:], oro, 48), env, p)
            ob("bombillo", esfera_me("bombillo", 0.045, pm("bombillo", "#ffcf8a", 0.4, emis=26.0)), env, (p[0], y, 1.96))
            tubo("cable", env, [(p[0], y, 2.07), (p[0], y, alto)], 0.006, neg, 6)
            luz("lampara", "SPOT", (p[0], y, 1.95), 150.0, (1.0, 0.74, 0.48), 0.06, (p[0] * 0.55, y, 0)).data.spot_size = math.radians(125)
    guirnalda(env, encendida=False)
    letrero(env); calendario(env)
    # luz general: el relleno cálido desde detrás de la cámara y el azul de la calle
    luz("relleno", "AREA", (0.6, -3.2, 2.7), 170.0, (1.0, 0.82, 0.66), 2.4, (0, 1.8, 0))
    luz("calle", "AREA", (0, yb - 0.25, 1.5), 26.0, (0.62, 0.68, 1.0), 2.6, (0, 2, 0))
    sc = bpy.context.scene
    sc.world = bpy.data.worlds.new("mundo"); sc.world.use_nodes = True
    PV.mundo(lin("#6a5040"), 0.55)


def puntos_guirnalda():
    pts = []
    for (a, b, n, c) in (((-3.5, 1.9, 2.35), (3.5, 3.2, 2.45), 15, 0.36), ((3.5, 4.0, 2.55), (-3.5, 5.4, 2.55), 15, 0.4),
                         ((-3.5, 6.2, 2.75), (3.5, 7.4, 2.75), 15, 0.4)):
        A, Z = Vector(a), Vector(b)
        pts.append([A.lerp(Z, i / (2 * n)) - Vector((0, 0, c * 4 * (i / (2 * n)) * (1 - i / (2 * n)))) for i in range(2 * n + 1)])
    return pts


def guirnalda(col, encendida):
    cab = pm("cable_guirnalda", "#0f0d0b", 0.7)
    mat = pm("foco_on", "#ffc878", 0.4, emis=60.0) if encendida else pm("foco_off", "#c9a77c", 0.12, coat=0.8)
    me = torno("foco" + str(encendida), [(0, -0.075), (0.02, -0.068), (0.031, -0.045), (0.026, -0.022), (0.012, 0.0)], mat, 20)
    cas = torno("casquillo", [(0.013, -0.004), (0.014, 0.03), (0, 0.032)], cab, 14)
    for k, pts in enumerate(puntos_guirnalda()):
        tubo(f"cuerda{k}", col, pts, 0.006, cab, 6)
        for i, p in enumerate(pts[1::2]):
            ob("foco", me, col, p - Vector((0, 0, 0.035))); ob("casq", cas, col, p - Vector((0, 0, 0.035)))
            if encendida:
                luz("foco_l", "POINT", p - Vector((0, 0, 0.1)), 5.0, (1.0, 0.66, 0.32), 0.03, col=col)


def letrero(col):
    c = LETRERO
    y, z, w, h = c["y"], c["z"], c["w"], c["h"]
    bloque("letrero", col, (0, y + 0.02, z), (w, 0.03, h), pm("letrero_negro", "#141311", 0.9), 0.006)
    oro = pm("letrero_oro", "#c8a052", 0.28, 1.0)
    for g, t in ((0.0, 0.011), (0.021, 0.003)):
        a, b = w / 2 - g, h / 2 - g
        for sx in (-1, 1):
            bloque("filete", col, (sx * (a - t / 2), y, z), (t, 0.014, 2 * b), oro, 0.002)
            bloque("filete", col, (0, y, z + sx * (b - t / 2)), (2 * a, 0.014, t), oro, 0.002)
    for s in (-1, 1):
        tubo("cadena", col, [(s * w * 0.36, y + 0.02, z + h / 2), (s * w * 0.36, y + 0.02, z + 1.2)], 0.004, oro, 8)
    luz("luz_letrero", "AREA", (0, y - 0.7, z + 0.55), 3.2, (1.0, 0.86, 0.7), 0.5, (0, y, z), col)


def hoja_calendario():
    """Las 4 esquinas de la hoja (arriba izq., arriba der., abajo der., abajo izq.)."""
    c = CALENDARIO
    q = []
    for sx, t in ((-1, 1), (1, 1), (1, 0), (-1, 0)):
        q.append(Vector((c["x"] + sx * c["w"] / 2, c["y"] + t * c["h"] * math.sin(c["inc"]), c["z0"] + t * c["h"] * math.cos(c["inc"]))))
    return q


def calendario(col):
    c = CALENDARIO
    q = hoja_calendario()
    cen = sum(q, Vector()) / 4
    rot = (-c["inc"], 0, 0)
    nor = Vector((0, -math.cos(c["inc"]), math.sin(c["inc"])))
    bloque("cal_taco", col, cen - nor * 0.012, (c["w"], 0.022, c["h"]), pm("papel", "#f6eee2", 0.8), 0.002, rot)
    eje = (q[0] + q[1]) / 2 - (q[2] + q[3]) / 2; eje.normalize()
    bloque("cal_lomo", col, q[0].lerp(q[1], 0.5) + eje * 0.014 - nor * 0.012, (c["w"] + 0.016, 0.034, 0.034), pm("cal_cafe", "#4b2a1a", 0.5, coat=0.4), 0.005, rot)
    PV.caja("cal_base", col, (c["x"], c["y"] + 0.045, 0.012), (c["w"] + 0.03, 0.12, 0.024), bpy.data.materials["mesa_madera"])


# ------------------------------------------------------------------------------------------------ los puestos
def sitios():
    s = []
    for k in range(N_PUESTOS - 1):
        s.append((-1 if k % 2 == 0 else 1, 0.62 + (k // 2) * 0.52))
    return s + [(0, 6.72)]


def silla(col):
    neg = pm("silla", "#1a1310", 0.35, coat=0.6)
    esterilla = pm("esterilla", "#b98d57", 0.6)
    obs = [ob("asiento", torno("asiento", [(0, 0.0), (0.185, 0.0), (0.2, -0.012), (0.2, -0.03), (0, -0.032)], neg, 48), col, (0, 0, -0.30)),
           ob("tejido", torno("tejido", [(0, 0.006), (0.165, 0.004)], esterilla, 40), col, (0, 0, -0.30))]
    # el espaldar curvado (hacia +X local) y las patas
    def arco(a, z):
        return [(0.19 + 0.05 * math.sin(math.pi * i / 24) * 0 + 0.02 + 0.05 * z * math.sin(math.pi * i / 24), a * math.cos(math.pi * i / 24), -0.33 + z * math.sin(math.pi * i / 24) ** 0.6) for i in range(25)]
    obs.append(tubo("espaldar", col, arco(0.18, 0.56), 0.013, neg))
    obs.append(tubo("espaldar2", col, arco(0.10, 0.44), 0.009, neg))
    for sx in (-1, 1):
        for sy in (-1, 1):
            obs.append(tubo("pata_s", col, [(sx * 0.12, sy * 0.12, -0.32), (sx * 0.17, sy * 0.17, PISO)], 0.013, neg, 8))
    return obs


def puestos(col, M):
    lz, oro = pm("loza", "#f4ece0", 0.18, coat=0.6), pm("filo_oro", "#c8a052", 0.25, 1.0)
    lino, franja = pm("lino", "#e9dcc8", 0.9), pm("franja", "#7a4a2c", 0.9)
    tmp = F.coleccion("plantillas", enlazar=False)
    prod = {"slug": "mesa", "liquido": [{"pos": 0, "color": "#8a5a34"}, {"pos": 1, "color": "#c9a070"}], "extras": ["arte:corazon"]}
    raiz, _ = B.taza("caliente", prod, tmp, M, escala=1.0, yaw=-24.0)
    pl = [ob("plato_p", torno("plato_p", [(0, 0.004), (0.085, 0.004), (0.10, 0.010), (0.132, 0.019), (0.134, 0.0175), (0.10, 0.006), (0.08, 0.0), (0, 0.0)], lz, 72), tmp),
          ob("filo", torno("filo", [(0.1285, 0.0186), (0.1335, 0.0200), (0.1345, 0.0176)], oro, 72), tmp),
          bloque("serv", tmp, (0, 0, 0.017), (0.085, 0.17, 0.012), lino, 0.005),
          bloque("serv_f", tmp, (0, 0.045, 0.0175), (0.0865, 0.014, 0.0135), franja, 0.004)]
    sil = silla(tmp)
    bpy.context.scene.collection.children.link(tmp); bpy.context.view_layer.update()
    tz = [o for o in tmp.objects if o.type == "MESH" and o not in pl and o not in sil]
    from mathutils import Matrix
    mats = {o.name: o.matrix_world.copy() for o in tmp.objects}
    for k, (s, y) in enumerate(sitios()):
        def poner(obs, T):
            for o in obs:
                c = bpy.data.objects.new(f"p{k}_{o.name}", o.data)
                col.objects.link(c); c.matrix_world = T @ mats[o.name]
                c.color = (((k + 1) * 9) / 255.0, 0, 0, 1)
        T = Matrix.Translation
        if s:
            poner(pl, T((s * 0.36, y, 0)) @ Matrix.Rotation(math.radians(90 if s > 0 else -90), 4, "Z"))
            poner(tz, T((s * 0.205, y + 0.13, 0)))
            poner(sil, T((s * 0.86, y, 0)) @ Matrix.Rotation(0 if s > 0 else math.pi, 4, "Z"))
        else:
            poner(pl, T((0, y, 0)))
            poner(tz, T((0.2, y - 0.02, 0)))
            poner(sil, T((0, y + 0.62, 0)) @ Matrix.Rotation(math.pi / 2, 4, "Z"))
    bpy.context.scene.collection.children.unlink(tmp)


# ------------------------------------------------------------------------------------------------ la decoración
YD = 2.05                                   # el centro de mesa
def ramo(col, c, r, colores, n, rnd, hojas=26, sem=0):
    """Flores redondas (rosetas de pétalos) y hojas sobre una bóveda."""
    mats = [pm("flor_" + h, h, 0.7, sss=0.25) for h in colores]
    mh = [pm("hoja_a", "#5f7352", 0.6), pm("hoja_b", "#33472f", 0.55)]
    meh = [PV.hoja(f"hoja_r{sem}{i}", 0.13, 0.05, mh[i], 5 + i) for i in range(2)]
    ros = []
    for j, m in enumerate(mats):
        ac = F.Acum()
        for capa in range(4):
            for i in range(5 + capa * 2):
                a = 2 * math.pi * (i + capa * .37) / (5 + capa * 2)
                e = math.radians(80 - capa * 24)
                d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
                t = Vector((-math.sin(a), math.cos(a), 0)); u = d.cross(t)
                R, w = 0.55 + capa * 0.15, 0.36 + capa * 0.06
                P = [d * R * 0.35, d * R + t * w - u * .1, d * R * 1.08 + u * w * .7 * -1, d * R - t * w - u * .1]
                ac.add([tuple(p) for p in P], [(0, 1, 2, 3)])
        me = ac.malla(f"roseta{sem}{j}", [m]); ros.append(me)
    for i in range(n):
        th, ph = rnd.uniform(0, 2 * math.pi), math.acos(rnd.uniform(0.05, 1))
        d = Vector((math.cos(th) * math.sin(ph), math.sin(th) * math.sin(ph), math.cos(ph)))
        o = ob("flor", rnd.choice(ros), col, Vector(c) + d * r * rnd.uniform(.8, 1.05), d.to_track_quat("Z", "Y").to_euler())
        o.scale = (rnd.uniform(0.045, 0.07) * (r / .15),) * 3
    for i in range(hojas):
        th, ph = rnd.uniform(0, 2 * math.pi), rnd.uniform(0.6, 1.9)
        d = Vector((math.cos(th) * math.sin(ph), math.sin(th) * math.sin(ph), math.cos(ph)))
        o = ob("hoja_ramo", rnd.choice(meh), col, Vector(c) + d * r * .7, d.to_track_quat("X", "Z").to_euler())
        o.scale = (rnd.uniform(1, 1.6) * (r / .15),) * 3


def florero(col, x, y, h=0.17, r=0.055, mat=None):
    ob("florero", torno("florero", [(0, 0), (r * .8, 0), (r, h * .35), (r * .72, h * .8), (r * .8, h), (r * .7, h), (0, h * .8)], mat or pm("ceramica_verde", "#2f4438", 0.3, coat=0.5), 48), col, (x, y, 0))


def vela(col, x, y, h=0.12, r=0.03, luzw=1.6):
    ob("vela", torno("vela", [(0, 0), (r, 0), (r, h), (r * .8, h - .004), (0, h - .008)], pm("cera", "#f3e7d3", 0.5, sss=0.5), 32), col, (x, y, 0))
    ob("llama", torno("llama", [(0, 0), (.007, .009), (.005, .022), (0, .036)], pm("llama", "#ffb45a", 0.5, emis=45), 16), col, (x, y, h + .006))
    luz("llama_l", "POINT", (x, y, h + .05), luzw, (1, .62, .28), .015, col=col)


def globo(col, p, r, hexa, ancla, i=0):
    me = torno("globo" + hexa, [(0, -1.22), (.05, -1.2), (.035, -1.13), (.28, -.98), (.62, -.68), (.88, -.25), (.98, .15), (.9, .55), (.62, .86), (.3, .99), (0, 1.03)],
               pm("latex" + hexa, hexa, 0.18, 0.75 if hexa in ("#c8a052",) else 0.0, 0.8, sss=.05), 48)
    o = ob("globo_f", me, col, p, (0.12 * math.sin(i), 0.1 * math.cos(i * 2), i)); o.scale = (r,) * 3
    a, b = Vector(p) - Vector((0, 0, r * 1.2)), Vector(ancla)
    tubo("cordel", col, [a.lerp(b, t / 8) + Vector((0.03 * math.sin(t * 1.3 + i), 0, 0)) for t in range(9)], 0.0022, pm("cordel", "#d9c4a0", 0.8), 5)


def caballete(col, x, y, w=0.95, h=1.25, z=0.35, fondo="#22302a", giro=0.0):
    """Un tablero en un caballete de madera, de pie en el piso. Devuelve su cara (para dibujarle encima)."""
    mad = pm("caballete", "#8c6239", 0.55, coat=.2)
    e = ob("caballete", None, col, (x, y, 0), (0, 0, giro))
    hijos = [bloque("tablero", col, (0, 0, z), (w, .03, h), mad, .008), bloque("cara", col, (0, -.018, z), (w - .09, .006, h - .09), pm("cara" + fondo, fondo, .8), 0)]
    for s in (-1, 1):
        hijos.append(tubo("pata_c", col, [(s * w * .3, .02, z + h * .62), (s * w * .46, -.02, PISO)], .018, mad))
    hijos.append(tubo("pata_c", col, [(0, .04, z + h * .55), (0, .55, PISO)], .018, mad))
    hijos.append(bloque("repisa_c", col, (0, -.05, z - h / 2 - .01), (w + .05, .09, .03), mad))
    for o in hijos: o.parent = e
    return e


def trazo(col, padre, pts, r, hexa, z=0):
    o = tubo("trazo", col, [(x, -.025, v) for x, v in pts], r, pm("trazo" + hexa, hexa, .8), 6); o.parent = padre
    return o


def portatil(col, x, y, giro):
    e = ob("portatil", None, col, (x, y, 0), (0, 0, giro))
    al = pm("aluminio", "#b9b4ac", .35, .9)
    P = [bloque("base_p", col, (0, 0, .009), (.31, .21, .016), al, .006), bloque("teclas", col, (0, .025, .0175), (.27, .1, .002), pm("teclas", "#1c1a18", .6), 0),
         bloque("tapa_p", col, (0, .135, .11), (.31, .008, .205), al, .004, (-.32, 0, 0)), bloque("pantalla", col, (0, .1295, .11), (.292, .002, .185), pm("pantalla", "#e8d2b2", .5, emis=.22), 0, (-.32, 0, 0))]
    for i, h in enumerate((.05, .08, .065, .11)):
        P.append(bloque("barra_p", col, (-.09 + i * .06, .1255 + (.055 + h / 2 * .95 - .11) * .331, .055 + h / 2 * .95), (.032, .003, h), pm("barra_p", "#6b3a20", .6), 0, (-.32, 0, 0)))
    for o in P: o.parent = e


def d_cumple(col, rnd):
    crema, oro = pm("crema_torta", "#f7ead6", .45, sss=.4), pm("letrero_oro", "#c8a052", .28, 1.0)
    lz = pm("loza", "#f4ece0", .18, coat=.6)
    ob("pedestal", torno("pedestal", [(0, 0), (.09, 0), (.085, .01), (.025, .03), (.025, .08), (.19, .095), (.195, .108), (0, .108)], lz, 72), col, (0, YD, 0))
    for r, z, h, m in ((.165, .108, .115, crema), (.115, .223, .10, pm("torta_cafe", "#7b4a2d", .45, sss=.2))):
        ob("torta", torno("torta%d" % (r * 1000), [(0, 0), (r, 0), (r + .004, .006), (r, h - .012), (r - .012, h), (0, h)], m, 96), col, (0, YD, z))
        n = int(r * 130)
        for i in range(n):
            a = 2 * math.pi * i / n
            ob("perla", esfera_me("perla", .0115, oro if m is not crema else pm("perla_cafe", "#5a3018", .3, coat=.6), 2), col, (r * math.cos(a), YD + r * math.sin(a), z + .008))
    for i in range(7):
        a = 2 * math.pi * i / 7
        x, y = .075 * math.cos(a), YD + .075 * math.sin(a)
        ob("velita", torno("velita", [(0, 0), (.005, 0), (.005, .075), (0, .076)], pm("velita", "#d9a441", .5), 12), col, (x, y, .323))
        ob("llama", torno("llama", [(0, 0), (.007, .009), (.005, .022), (0, .036)], pm("llama", "#ffb45a", .5, emis=45), 16), col, (x, y, .403))
    luz("velas_l", "POINT", (0, YD, .5), 3.4, (1, .62, .28), .05, col=col)
    cs = ("#c8a052", "#f1dfc6", "#8c4a30", "#c8a052", "#4b2a1a", "#e3b98c", "#c8a052")
    for s in (-1, 1):
        for i in range(8):
            p = (s * (1.5 + rnd.uniform(-.28, .36)), 2.9 + rnd.uniform(-.35, 1.2), .72 + .13 * i + rnd.uniform(-.06, .06))
            globo(col, p, rnd.uniform(.135, .19), cs[(i + (s > 0)) % 7], (s * 1.45, 3.3, PISO + .1), i)
    for i in range(60):
        o = bloque("confeti", col, (rnd.uniform(-.13, .13) * 1.1, rnd.uniform(YD - .8, YD + .8), .002), (.012, .012, .001), pm("conf%d" % (i % 3), ("#c8a052", "#8c4a30", "#f1dfc6")[i % 3], .4, .5), 0, (0, 0, rnd.uniform(0, 3)))
    pts = [Vector((-3.3, 3.3, 2.0)).lerp(Vector((3.3, 3.3, 2.0)), i / 24) - Vector((0, 0, .42 * 4 * (i / 24) * (1 - i / 24))) for i in range(25)]
    tubo("cuerda_b", col, pts, .004, pm("cordel", "#d9c4a0", .8), 6)
    for i in range(24):
        a, b = pts[i], pts[i + 1]
        q = a.lerp(b, .5) - Vector((0, 0, .24))
        me = F.malla("banderin%d" % i, [a.lerp(b, .06), a.lerp(b, .94), q], [(0, 1, 2)], pm("bander%d" % (i % 3), ("#c8a052", "#8c4a30", "#f1dfc6")[i % 3], .8), False); ob("banderin", me, col)


def d_negocios(col, rnd):
    portatil(col, -.1, YD - .12, .22); portatil(col, .1, YD + .42, -.18)
    for i, h in enumerate(("#4b2a1a", "#c8a052", "#2f4438")):
        bloque("libreta", col, (.105, YD - .2, .009 + i * .017), (.14, .2, .015), pm("lib" + h, h, .6), .004, (0, 0, .12 * i))
    tubo("boligrafo", col, [(.07, YD - .28, .062), (.14, YD - .14, .062)], .0045, pm("letrero_oro", "#c8a052", .28, 1.0), 10)
    for s in (-1,):
        e = caballete(col, s * 1.75, 3.9, 1.35, 1.0, .72, "#f1e4d0", -.0)
        for i, h in enumerate((.18, .27, .24, .38, .52)):
            o = bloque("barra", col, (-.45 + i * .18, -.024, .36 + h / 2), (.11, .008, h), pm("barra%d" % (i == 4), "#c8a052" if i == 4 else "#7a4a2c", .7), 0); o.parent = e
        trazo(col, e, [(-.5, .36), (.5, .36)], .004, "#4b2a1a")
        trazo(col, e, [(-.45, .68), (-.27, .78), (-.09, .76), (.09, .92), (.27, 1.05)], .009, "#2f4438")
    e = caballete(col, 1.75, 3.9, .95, 1.2, .55, "#22302a")
    for i, (a, w) in enumerate(((.85, .3), (.7, .22), (.55, .27), (.4, .16))):
        trazo(col, e, [(-.3, a), (-.26, a - .04), (-.2, a + .05)], .007, "#e0b45e"); trazo(col, e, [(-.12, a), (-.12 + w, a)], .007, "#efe2cc")


def d_taller(col, rnd):
    vid, neg = mat_vidrio(), pm("silla", "#1a1310", .35, coat=.6)
    cafe, lz = pm("cafe_negro", "#2a140a", .1, coat=.8), pm("loza", "#f4ece0", .18, coat=.6)
    for i, y in enumerate((YD - .35, YD, YD + .35)):
        x = (-.06, .07, -.05)[i]
        ob("jarra", torno("jarra", [(0, .002), (.055, .002), (.062, .03), (.045, .1), (.038, .125), (.045, .14)], vid, 48), col, (x, y, 0))
        ob("cafe_j", torno("cafe_j%d" % i, [(0, .004), (.052, .004), (.0585, .03), (.054 - .004 * i, .055), (0, .055)], cafe, 48), col, (x, y, 0))
        ob("cono", torno("cono", [(.028, .145), (.03, .155), (.06, .15), (.06, .156), (.032, .16), (.068, .245), (.063, .245), (.025, .165)], lz, 48), col, (x, y, 0))
        ob("filtro", torno("filtro", [(.02, .17), (.058, .245), (.062, .262), (.059, .262), (.018, .172)], pm("filtro", "#e8d3b0", .9), 40), col, (x, y, 0))
        ob("cafe_c", torno("cafe_c", [(0, .222), (.049, .232)], cafe, 32), col, (x, y, 0))
    kr = pm("kraft", "#b98c5a", .9)
    bloque("papel_k", col, (0, YD, .0012), (.34, 1.35, .0016), kr, 0)
    # tetera de cuello
    ob("tetera", torno("tetera", [(0, 0), (.075, 0), (.08, .01), (.062, .11), (.05, .125), (.015, .135), (.012, .15), (0, .152)], neg, 48), col, (.09, YD - .62, 0))
    tubo("pico", col, [(.02, YD - .62, .03), (-.05, YD - .62, .05), (-.07, YD - .62, .11), (-.1, YD - .62, .14)], .006, neg)
    tubo("mango", col, [(.15, YD - .62, .11), (.2, YD - .62, .11), (.2, YD - .62, .04)], .008, neg)
    ob("tarro", torno("tarro", [(0, 0), (.035, 0), (.035, .09), (.031, .09), (.031, .01), (0, .01)], pm("ceramica_verde", "#2f4438", .3, coat=.5), 40), col, (-.1, YD + .62, 0))
    for i in range(7):
        a = i * .9
        tubo("lapiz", col, [(-.1 + .012 * math.cos(a), YD + .62 + .012 * math.sin(a), .015), (-.1 + .05 * math.cos(a), YD + .62 + .05 * math.sin(a), .19)], .0045, pm("lapiz%d" % (i % 3), ("#c8a052", "#8c4a30", "#efe2cc")[i % 3], .5), 8)
    rg = random.Random(4)
    mg = PV.granos_malla(4)[0]
    for i in range(46):
        PV.poner_grano(col, mg, f"grano_t{i}", Vector((rg.uniform(-.14, .14), rg.uniform(YD - .6, YD + .6), .004)), Vector((0, 0, 1)), rg)
    for s in (-1, 1):
        e = caballete(col, s * 1.72, 3.6, 1.0, 1.25, .55, "#22302a" if s < 0 else "#f1e4d0")
        t = "#efe2cc" if s < 0 else "#4b2a1a"
        # una taza con vapor, dibujada
        trazo(col, e, [(-.22, .62), (-.18, .32), (.12, .32), (.16, .62), (-.22, .62)], .009, t)
        trazo(col, e, [(.155, .56), (.26, .55), (.24, .42), (.135, .42)], .009, t)
        for k in (-.12, 0, .1):
            trazo(col, e, [(k - .02 + .03 * math.sin(j * .9), .7 + j * .035) for j in range(9)], .007, "#c8a052")
        trazo(col, e, [(-.32, .24), (.32, .24)], .007, t)


def d_corporativo(col, rnd):
    cer = pm("ceramica_verde", "#2f4438", .3, coat=.5)
    for y, h in ((YD, .2), (YD + 1.15, .22)):
        florero(col, 0, y, h, .06, cer); ramo(col, (0, y, h + .1), .15, ("#f4e6d2", "#e2b48c", "#c8894f"), 26, rnd, sem=int(y * 10))
    vid = mat_vidrio()
    for i, (x, y) in enumerate(((.1, YD - .42), (-.1, YD - .5))):
        ob("jarra_j", torno("jarra_j", [(0, .003), (.05, .003), (.058, .02), (.05, .13), (.034, .17), (.044, .21)], vid, 48), col, (x, y, 0))
        ob("jugo", torno("jugo", [(0, .006), (.047, .006), (.0545, .02), (.047, .13), (0, .13)], pm("jugo", "#e8932c", .15, sss=.4), 40), col, (x, y, 0))
    for i in range(3):
        bloque("carpeta", col, (0, YD - .75, .004 + i * .008), (.21, .29, .007), pm("carp%d" % i, ("#4b2a1a", "#f1e4d0", "#c8a052")[i], .6), .002, (0, 0, .1 * i - .1))
    for s in (-1, 1):                                    # columnas con flores
        ob("columna", torno("columna", [(0, PISO), (.2, PISO), (.2, PISO + .06), (.13, PISO + .1), (.13, .28), (.19, .32), (.19, .37), (0, .37)], pm("yeso", "#e9dcc8", .6), 56), col, (s * 1.62, 3.5, 0))
        ramo(col, (s * 1.62, 3.5, .62), .3, ("#f4e6d2", "#e2b48c", "#c8894f", "#f4e6d2"), 40, rnd, 40, sem=3 + s)


def d_networking(col, rnd):
    papel = mat_farol()
    for i, (x, y, z, r) in enumerate(((-1.55, 2.9, 1.55, .25), (-1.05, 3.7, 1.86, .2), (-2.1, 3.9, 1.35, .3), (1.55, 2.9, 1.5, .24), (1.1, 3.8, 1.9, .2), (2.1, 4.1, 1.42, .3), (-1.6, 5.2, 1.95, .24), (1.6, 5.4, 2.0, .24))):
        prf = [(r * math.sin(math.pi * (j + .55) / 25) * (1 - .035 * (j % 2)), -r * .92 * math.cos(math.pi * (j + .55) / 25)) for j in range(24)]
        ob("farol", torno("farol%d" % i, prf, papel, 48), col, (x, y, z)); tubo("hilo", col, [(x, y, z + r * .9), (x, y, 3.3)], .003, pm("cable_guirnalda", "#0f0d0b", .7), 5)
        luz("farol_l", "POINT", (x, y, z), 4.0, (1, .72, .42), r * .8, col=col)
    cint = ("#8c4a30", "#2f4438", "#c8a052")
    for i in range(6):
        x, y, g = (-.09, .08, -.07, .1, -.08, .06)[i], YD - .62 + i * .24, rnd.uniform(-.5, .5)
        bloque("escarapela", col, (x, y, .004), (.09, .125, .005), pm("papel", "#f6eee2", .8), .002, (0, 0, g))
        bloque("esc_banda", col, (x - .038 * -math.sin(g) * 1, y + .038 * math.cos(g), .0072), (.088, .036, .001), pm("esc" + cint[i % 3], cint[i % 3], .6), 0, (0, 0, g))
        px, py = x - .062 * math.sin(g), y + .062 * math.cos(g)
        tubo("cinta", col, [(px + .05 * math.sin(2 * math.pi * j / 20 + g) * (1 if i % 2 else -1), py + .055 * (1 - math.cos(2 * math.pi * j / 20)), .006 + .003 * math.sin(j)) for j in range(21)], .0035, pm("esc" + cint[i % 3], cint[i % 3], .6), 6)
    for x, y in ((0, YD + .95), (-.09, YD + 1.2), (.09, YD + 1.25)):
        vela(col, x, y, .1 + .05 * (x == 0), .034)


def d_lanzamiento(col, rnd):
    oro, caf = pm("letrero_oro", "#c8a052", .28, 1.0), pm("caja_cafe", "#3a1f13", .4, coat=.5)
    ob("tarima", torno("tarima", [(0, 0), (.21, 0), (.21, .045), (.2, .05), (0, .05)], oro, 80), col, (0, YD, 0))
    bloque("caja_p", col, (0, YD, .05 + .13), (.25, .25, .26), caf, .006, (0, 0, .5))
    bloque("tapa_p2", col, (0, YD, .05 + .27), (.268, .268, .05), caf, .006, (0, 0, .5))
    for a in (.5, .5 + math.pi / 2):
        bloque("cinta_c", col, (0, YD, .05 + .148), (.036, .272, .302), oro, .002, (0, 0, a))
    for i in range(6):
        a = i * math.pi / 3 + .3
        tubo("mono", col, [(math.cos(a) * .1 * math.sin(math.pi * j / 14) * (1 if j < 15 else 0), YD + math.sin(a) * .1 * math.sin(math.pi * j / 14), .345 + .075 * math.sin(math.pi * j / 14) ** 1 * (1 - .5 * j / 14)) for j in range(15)], .011, oro, 10)
    tel = pm("telon", "#5a2219", .75, coat=.1)
    for s in (-1, 1):
        ac, n = F.Acum(), 90
        vs = []
        for j in range(12):
            z = PISO + (3.35 - PISO) * j / 11
            for i in range(n + 1):
                u = i / n
                vs.append((s * (1.75 + .95 * u + (.35 * (1 - math.sin(math.pi * min(1, j / 5.5) / 2)) * (1 - u))), 4.6 + .07 * math.sin(u * 44) + .02 * math.sin(u * 17 + j * .4), z))
        ac.add(vs, [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(11) for i in range(n)])
        ob("telon", ac.malla("telon%d" % s, [tel]), col)
    for i in range(150):
        x, y, z = rnd.gauss(0, .75), rnd.uniform(1.3, 4.0), rnd.uniform(.12, 1.7)
        if abs(x) < .3 and z < .5: continue
        bloque("confeti", col, (x, y, z), (.05, .026, .001), oro if i % 3 else pm("conf2", "#f1dfc6", .4, .5), 0, (rnd.uniform(0, 3), rnd.uniform(0, 3), rnd.uniform(0, 3)))
    o = luz("foco_p", "SPOT", (0, YD - .7, 2.7), 130.0, (1, .86, .66), .04, (0, YD, .1), col); o.data.spot_size = math.radians(24)


def d_otro(col, rnd):
    florero(col, 0, YD, .19, .065, pm("loza", "#f4ece0", .18, coat=.6)); ramo(col, (0, YD, .29), .16, ("#f4e6d2", "#b9603f", "#e2b48c"), 24, rnd, 34, sem=8)
    mh = [PV.hoja("euc%d" % i, .085, .05, pm("euc%d" % i, ("#6f8168", "#566a52")[i], .65), i) for i in range(2)]
    for i in range(120):
        y = YD + (.25 + (i % 60) * .018) * (1 if i < 60 else -1)
        o = ob("eucalipto", mh[i % 2], col, (.03 * math.sin(y * 9), y, .012 + .01 * (i % 3)), (rnd.uniform(-.3, .3), rnd.uniform(-.7, .1), rnd.uniform(0, 6.3)))
    for x, y in ((-.1, YD - .38), (.1, YD - .52), (-.09, YD - .72), (.1, YD + .42), (-.1, YD + .6), (.1, YD + .85)):
        vela(col, x, y, rnd.uniform(.07, .15), .028)
    mg = [PV.hoja("hg%d" % i, .1, .062, pm("hg%d" % i, ("#5c8350", "#3f6538")[i], .4, coat=.3), 20 + i) for i in range(2)]
    for s in (-1, 1):                                    # dos macetas grandes a los lados
        ob("maceta", torno("maceta", [(0, PISO), (.2, PISO), (.26, PISO + .42), (.235, PISO + .42), (.22, PISO + .36), (0, PISO + .36)], pm("loza", "#f4ece0", .18, coat=.6), 56), col, (s * 1.62, 3.3, 0))
        tubo("tallo", col, [(s * 1.62, 3.3, PISO + .3), (s * 1.6, 3.3, .1), (s * 1.63, 3.3, .5)], .02, pm("tallo", "#5a4430", .8))
        for i in range(74):
            a, z = i * 2.4, -.2 + i * .0135
            o = ob("hoja_g", mg[i % 2], col, (s * 1.62, 3.3, z), (rnd.uniform(-.4, .4), -.25 - .75 * (i / 74), a)); o.scale = (4.6 - 1.6 * i / 74,) * 3


# ------------------------------------------------------------------------------------------------ la comida
def tabla(col, y, w=.26, l=.44):
    PV.caja("tabla", col, (0, y, .012), (w, l, .022), pm("tabla", "#9c6b3e", .5, coat=.2), .008)


def trenza(col, y):
    m, nt, out = G.material_vacio("pan")
    b = nd(nt, "ShaderNodeBsdfPrincipled", Roughness=.42); b.inputs["Coat Weight"].default_value = .35
    lw = nd(nt, "ShaderNodeNewGeometry"); s = nd(nt, "ShaderNodeSeparateXYZ"); ln(nt, lw.outputs["Normal"], s.inputs[0])
    n = nd(nt, "ShaderNodeTexNoise", Scale=26.0, Detail=5.0)
    ln(nt, G.mezcla(nt, G.mate(nt, "MULTIPLY", G.rango(nt, s.outputs[2], -.1, .9, 0, 1), G.rango(nt, n.outputs[0], .3, .7, .55, 1.0)), lin("#e3b271"), lin("#8e4a1c")), b.inputs["Base Color"])
    ln(nt, b.outputs[0], out.inputs["Surface"])
    for k in range(3):
        pts, rad, N = [], [], 70
        for i in range(N + 1):
            t = i / N; a = t * 2 * math.pi * 2.6 + k * 2 * math.pi / 3; e = math.sin(math.pi * min(1, max(0, t))) ** .35
            pts.append((.052 * math.sin(a) * e, y - .185 + .37 * t, .058 + .017 * math.sin(2 * a) * e)); rad.append(.004 + .034 * e)
        tubo("trenza", col, pts, rad, m, 18)


def copa_fruta(col, x, y):
    vid = mat_vidrio(); rnd = random.Random(int(abs(x * 100) + y * 100))
    ob("vaso_f", torno("vaso_f", [(0, .002), (.03, .002), (.034, .01), (.042, .1), (.0405, .1), (.0325, .011)], vid, 40), col, (x, y, 0))
    cs = ("#c22a1f", "#e9a02c", "#7fa23a", "#3c2450", "#d8452e", "#f0c14a")
    for i in range(34):
        a, r, z = rnd.uniform(0, 6.3), rnd.uniform(0, .024), .018 + i * .0027
        h = cs[rnd.randrange(6)]
        ob("fruta", esfera_me("fruta" + h, .0125, pm("fruta" + h, h, .25, coat=.5, sss=.2), 2), col, (x + r * math.cos(a), y + r * math.sin(a), z), (a, a, a)).scale = (1, 1, rnd.uniform(.7, 1.1))


def parfait(col, x, y):
    vid = mat_vidrio(); rnd = random.Random(int(x * 1000 + y * 77))
    ob("copa_pf", torno("copa_pf", [(0, .002), (.032, .002), (.03, .006), (.009, .014), (.012, .03), (.036, .05), (.043, .14), (.0415, .14), (.034, .052), (0, .036)], vid, 40), col, (x, y, 0))
    for r0, r1, z0, z1, h, ro in ((.016, .034, .038, .056, "#b8792f", .9), (.0345, .037, .056, .083, "#fbf4e6", .35), (.037, .0385, .083, .096, "#8e2430", .3), (.0385, .040, .096, .125, "#fbf4e6", .35)):
        ob("capa_pf", torno("capa%s%d" % (h, z0 * 1000), [(0, z0), (r0, z0), (r1, z1), (0, z1 + .002)], pm("pf" + h, h, ro, sss=.3), 40), col, (x, y, 0))
    for i in range(15):
        a, r = rnd.uniform(0, 6.3), rnd.uniform(0, .032)
        h = ("#a01d28", "#2c2350", "#c98a3c")[i % 3]
        ob("fresa", esfera_me("bay" + h, .0105 if i % 3 < 2 else .007, pm("bay" + h, h, .3, coat=.4), 2), col, (x + r * math.cos(a), y + r * math.sin(a), .131 + rnd.uniform(0, .01)))


def tostada(col, x, y, g, z=.024):
    e = ob("tostada", None, col, (x, y, z), (0, 0, g))
    P = [bloque("pan_t", col, (0, 0, .009), (.1, .115, .018), pm("miga", "#c98f4e", .8), .008), bloque("guac", col, (0, 0, .021), (.086, .1, .009), pm("guac", "#8fa444", .55, sss=.2), .004)]
    P.append(ob("clara", torno("clara", [(0, .0305), (.02, .0305), (.034, .028), (.038, .024)], pm("clara", "#fbf6ea", .35, sss=.4), 32), col)); P.append(ob("yema", torno("yema", [(0, .043), (.009, .0405), (.0155, .034), (.017, .029)], pm("yema", "#eb9a1c", .15, coat=.8), 28), col, (.004, .003, 0)))
    for i in range(4):
        P.append(ob("tomatico", esfera_me("tomatico", .009, pm("tomatico", "#b8281a", .2, coat=.7), 2), col, (-.03 + .02 * i, -.042 + .004 * (i % 2), .03)))
    for o in P: o.parent = e


def wrap(col, x, y, g, z=.024):
    e = ob("wrap", None, col, (x, y, z), (0, 0, g))
    m = pm("tortilla", "#dcb27a", .7)
    c = torno("wrap_c", [(0, 0), (.029, 0), (.032, .006), (.032, .105), (.0285, .112)], m, 36); o = ob("wrap_c", c, col, (0, 0, .032), (math.pi / 2 - .0, 0, 0)); o.parent = e
    f = torno("wrap_f", [(0, .1105), (.0285, .1105)], pm("relleno_w", "#e9d9b4", .7), 30); o = ob("wrap_f", f, col, (0, 0, .032), (math.pi / 2, 0, 0)); o.parent = e
    rnd = random.Random(int(y * 100))
    for i in range(16):
        a, r = rnd.uniform(0, 6.3), rnd.uniform(0, .021); h = ("#7f9c3c", "#c9853f", "#b8321f", "#f0e2c0")[i % 4]
        o = ob("rell", esfera_me("rell" + h, .0075, pm("rell" + h, h, .5), 2), col, (r * math.cos(a), -.1115, .032 + r * math.sin(a))); o.scale = (1.2, .5, 1); o.parent = e
    o = bloque("papel_w", col, (0, .05 - .0, .031), (.071, .06, .068), pm("papel_w", "#efe2cc", .85), .03); o.location = (0, -.03, .032); o.parent = e


def mimosas(col, y, n=8):
    ob("bandeja", torno("bandeja", [(0, .004), (.155, .004), (.16, .016), (.165, .016), (.16, 0), (0, 0)], pm("letrero_oro", "#c8a052", .28, 1.0), 72), col, (0, y, 0))
    vid, jugo = mat_vidrio(), pm("mimosa", "#f2a12e", .12, sss=.35)
    pos = [(0, 0)] + [(.105 * math.cos(2 * math.pi * i / (n - 1)), .105 * math.sin(2 * math.pi * i / (n - 1))) for i in range(n - 1)]
    for x, dy in pos:
        ob("flauta", torno("flauta", [(0, .001), (.028, .001), (.026, .004), (.004, .008), (.0035, .07), (.014, .085), (.024, .13), (.0225, .215), (.0215, .215), (.0225, .13), (0, .08)], vid, 36), col, (x, y + dy, .005))
        ob("mimosa", torno("mimosa", [(0, .082), (.012, .087), (.0215, .13), (.0212, .188), (0, .188)], jugo, 30), col, (x, y + dy, .005))
        o = ob("rodaja", torno("rodaja", [(0, -.002), (.017, -.002), (.018, 0), (.017, .002), (0, .002)], pm("rodaja", "#e8841c", .4, sss=.3), 28), col, (x + .022, y + dy, .222), (0, math.pi / 2, 1.2))


def comida(col, k):
    """Cerca (y 0,75-1,45) y al fondo (y ≥ 4,2): detrás del centro de mesa no se ve y no se pone."""
    if k == "basico":
        tabla(col, .98); trenza(col, .98)
        for y, xs in ((.62, (-.06, .06)), (1.32, (-.1, 0, .1))):
            for x in xs: copa_fruta(col, x, y)
        for y in (4.3, 5.4): tabla(col, y); trenza(col, y)
    elif k == "medio":
        tabla(col, .93, .27, .40)
        for i, (x, y) in enumerate(((-.065, .82), (.065, .85), (-.06, 1.0), (.068, 1.02))): tostada(col, x, y, .15 * (-1) ** i)
        for x, y in ((-.1, 1.28), (.0, 1.33), (.1, 1.28), (-.075, .6), (.075, .6)): parfait(col, x, y)
        tabla(col, 4.4, .27, .5)
        for i in range(6): tostada(col, -.065 + .13 * (i % 2), 4.24 + .15 * (i // 2), 0)
        for x in (-.1, 0, .1): parfait(col, x, 4.85)
    else:
        mimosas(col, 1.24)
        tabla(col, .82, .29, .3)
        for i, (x, y) in enumerate(((-.085, .86), (.0, .88), (.085, .86))): wrap(col, x, y, .12 * (i - 1) * -1)
        for x in (-.1, .1): parfait(col, x, .6)
        mimosas(col, 4.5); tabla(col, 5.0, .29, .3)
        for x in (-.085, 0, .085): wrap(col, x, 5.03, 0)


# ------------------------------------------------------------------------------------------------ cámara y capas
def camara(enc):
    sc = bpy.context.scene
    cd = bpy.data.cameras.new("cam"); w = ANCHO[enc]
    cd.sensor_fit, cd.sensor_width, cd.lens = "HORIZONTAL", 36.0, 36.0 / w
    cd.shift_x, cd.shift_y = 0.5 - EJE[enc], -0.20 / w
    cd.clip_start, cd.clip_end = .05, 400
    sc.camera = ob("cam", cd, sc.collection, CAM, (math.pi / 2, 0, 0))
    sc.render.resolution_x, sc.render.resolution_y = RES[enc]


def en_cuadro(enc, p):
    d = p.y - CAM.y
    return [round(EJE[enc] + (p.x - CAM.x) / d / ANCHO[enc], 5), round(0.30 - (p.z - CAM.z) / d, 5)]


def manifest(enc):
    c = LETRERO
    g = .032
    a = en_cuadro(enc, Vector((-c["w"] / 2 + g, c["y"] - .005, c["z"] + c["h"] / 2 - g)))
    b = en_cuadro(enc, Vector((c["w"] / 2 - g, c["y"] - .005, c["z"] - c["h"] / 2 + g)))
    return {"letrero": a + b, "calendario": [en_cuadro(enc, p) for p in hoja_calendario()]}


def arg(args, k, defecto=None, tipo=str):
    return tipo(args[args.index(k) + 1]) if k in args else defecto


def _main(args):
    enc, capa = arg(args, "--encuadre", "d"), arg(args, "--capa", "base")
    salida = arg(args, "--salida") or os.path.join(CRUDO, enc, capa + (".json" if capa == "manifest" else ".png"))
    os.makedirs(os.path.dirname(salida), exist_ok=True)
    if capa == "manifest":
        json.dump(manifest(enc), open(salida, "w")); print(manifest(enc)); return
    MT.activar_gpu(); MT.limpiar()
    for m in list(bpy.data.materials): bpy.data.materials.remove(m)
    t0 = time.time()
    M = L.materiales()
    rec, env, cosa = F.coleccion("receptores"), F.coleccion("salon"), F.coleccion("cosa")
    salon(rec, env)
    rnd = random.Random(7)
    todo = "--todo" in args
    partes = arg(args, "--partes", "").split(",") if todo else [capa]
    for p in partes:
        if p in ("puestos", "indice"): puestos(cosa, M)
        elif p.startswith("tipo-"): globals()["d_" + p.split("-")[1]](cosa, rnd)
        elif p.startswith("paquete-"): comida(cosa, p.split("-")[1])
        elif p == "luces": guirnalda(cosa, True)
    parte = capa.split("-")[2] if capa.count("-") == 2 and not todo else None
    if parte:
        bpy.context.view_layer.update()
        for o in list(cosa.all_objects):
            if o.type not in ("MESH", "LIGHT"): continue
            c = sum((o.matrix_world @ Vector(v) for v in o.bound_box), Vector()) / 8 if o.type == "MESH" else o.matrix_world.translation
            es = ("cerca" if c.y < 1.9 else "lejos") if parte in ("cerca", "lejos") else ("centro" if abs(c.x) < .45 and (c.z < .75 or o.type == "LIGHT") else "lados")
            if es != parte: o.hide_render = True
    PV.render_base(arg(args, "--spp", 200, int))
    sc = bpy.context.scene
    L.enum(sc.view_settings, "view_transform", "AgX"); L.enum(sc.view_settings, "look", "AgX - Medium High Contrast", "None")
    sc.view_settings.exposure = float(os.environ.get("MESA_EXPO", "0.55"))
    sc.cycles.transparent_max_bounces = 24
    camara(enc)
    sc.render.resolution_percentage = arg(args, "--pct", 100, int)
    if capa == "base" or todo:
        sc.render.film_transparent = False
    elif capa == "luces":
        # solo lo que añaden las guirnaldas encendidas: las demás luces apagadas, sobre negro
        sc.render.film_transparent = False
        PV.mundo((0, 0, 0, 1), 0)
        for o in env.all_objects:
            if o.type == "LIGHT": o.hide_render = True
        for o in sc.collection.objects:
            if o.type == "LIGHT": o.hide_render = True
        for m in bpy.data.materials:
            if m.name.startswith(("bombillo", "globo_luz")):
                next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Emission Strength"].default_value = 0
            if m.name.startswith(("torre_noche", "cielo_noche")):
                next(n for n in m.node_tree.nodes if n.type == "EMISSION").inputs["Strength"].default_value = 0
    elif capa == "indice":
        m, nt, out = G.material_vacio("indice")
        oi = nd(nt, "ShaderNodeObjectInfo"); e = nd(nt, "ShaderNodeEmission", Strength=1.0)
        ln(nt, oi.outputs["Color"], e.inputs[0]); ln(nt, e.outputs[0], out.inputs["Surface"])
        bpy.context.view_layer.material_override = m
        for c in (rec, env): c.hide_render = True
        L.enum(sc.view_settings, "view_transform", "Raw"); L.enum(sc.view_settings, "look", "None"); sc.view_settings.exposure = 0
        sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.use_adaptive_sampling = 1, False, False
        sc.cycles.filter_width = .01; L.enum(sc.render.image_settings, "color_depth", "8")
    else:
        # el salón entero es receptor: si no, el techo o las lámparas contarían como objetos nuevos y oscurecerían la mesa.
        # Un receptor también tapa lo que tiene detrás (el letrero, las lámparas).
        for c in (rec, env):
            for o in c.all_objects:
                if o.type == "MESH": o.is_shadow_catcher = True
    print(f"escena en {time.time() - t0:.1f} s")
    sc.render.filepath = salida
    t0 = time.time(); bpy.ops.render.render(write_still=True)
    print(f"RENDER {salida}: {time.time() - t0:.1f} s")


if __name__ == "__main__" and "--" in sys.argv:
    try:
        _main(sys.argv[sys.argv.index("--") + 1:])
    except Exception:
        traceback.print_exc(); sys.exit(1)
