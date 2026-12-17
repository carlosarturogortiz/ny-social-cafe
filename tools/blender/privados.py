"""Brunch privados (ny-workcafe/brunch-privados.html): dos escenas de Blender para la página (2026-12-15).

A. "El saco" (letrero de la cabecera): un costal de fique abierto en el piso de madera del salón, derramando granos
   tostados, con unas cerezas rojas y dos hojas de café. La cámara reproduce la de la foto cafe4 (vertical 1920x2560,
   la del letrero): nivel, a 1,25 m del piso, focal de 1924 px (26 mm equivalentes), horizonte en Y = 1242. Así el saco
   queda a escala real y en la perspectiva del piso de la foto. Fondo transparente, suelo *shadow catcher* (sombras de
   contacto suaves). Dos encuadres:
     d  la banda apaisada del escritorio (cafe4-banda: Y 717-1997 del original): el saco va en el único trozo de piso
        sin personas (REGION_D, en fracciones de la banda); privados.js lo pone en esas mismas fracciones.
     m  el teléfono (la banda de 18 rem no enseña piso: el texto la tapa), así que el saco va en la esquina inferior
        derecha del letrero, junto a los botones: cámara propia más cerca y algo más alta, la misma luz.
   Además, "caída": unos pocos granos que ruedan del saco al montón (fotogramas con todo lo demás en holdout, para
   que el saco y el montón los tapen donde toca); privados.js los anima como tira de sprites después del load.

B. "La ventana" (sección "En todos los paquetes"): ventana de una finca cafetera de Caldas, madera natural envejecida
   (tonos habano/café), dos postigos de cuarterones con bisagras de hierro, alféizar con una matera de barro y una mata
   de café con cerezas. Cámara ortográfica de frente (6° desde arriba, para ver el alféizar). Capas con alfa:
     marco          marco + alféizar (+ la sombra de la mata), el vano transparente
     planta         la matera con la mata (va encima de todo)
     postigo-<i|d>-<frente|dorso>   cada cara de cada postigo, del tamaño exacto de su mitad del vano
   La página abre los postigos con CSS 3D (rotateY desde la bisagra) al hacer scroll; por el vano se ve la foto cafe6.

Uso (un render por proceso: Metal tumba Blender 5.3 en el tercero de una misma sesión):

    B=/Applications/Blender.app/Contents/MacOS/Blender
    $B -b --python tools/blender/privados.py -- --saco d            # crudo/privados/saco-d.png
    $B -b --python tools/blender/privados.py -- --saco m            # crudo/privados/saco-m.png
    $B -b --python tools/blender/privados.py -- --caida d           # crudo/privados/caida-d/0001..png (CPU, un proceso)
    $B -b --python tools/blender/privados.py -- --caida m
    $B -b --python tools/blender/privados.py -- --ventana marco     # y planta, postigo-i-frente, postigo-i-dorso, …
    $B -b --python tools/blender/privados.py -- --prueba-foto d     # el saco sobre la foto (comprobar escala y luz)
    tools/media/privados-export.sh                                  # -> ny-workcafe/assets/img/privados/

Flags: --prueba PCT SPP (borrador), --guardar (deja el .blend junto al PNG). Las fotos tienen personas: solo se usan
aquí, en local, como referencia de encuadre (nunca a modelos generativos ni servicios de red).
"""
import bpy, json, math, os, random, sys, traceback
import numpy as np
from mathutils import Vector, Matrix, Euler, Quaternion, noise

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import latte as L
import granos as G

RAIZ = L.RAIZ
CRUDO = os.path.join(RAIZ, "tools", "media", "crudo", "privados")
lin = L.lin
nd, ln, mate, rango, mezcla, sock = G.nd, G.ln, G.mate, G.rango, G.mezcla, G.sock

# ======================================================================================================== cámara
# Foto cafe4 (original vertical 1920x2560). La banda del escritorio es Y 717-1997 (cwebp -crop 0 717 1920 1280).
FOTO_W, FOTO_H = 1920, 2560
F_PX = 1924.0            # focal en píxeles (26 mm equivalentes; cuadra con la altura de las sillas a ~3,2 m)
ALTO_CAM = 1.25          # m: el horizonte pasa por las cabezas de los que están sentados
HORIZONTE_Y = 1242.0     # px del original
BANDA_Y0, BANDA_ALTO = 717, 1280
# Piso libre de personas en la banda (fracciones x, y de cafe4-banda): entre las sillas del centro y el señor de gris.
REGION_D = (0.565, 0.67, 0.785, 1.0)
# Encuadre móvil (píxeles del render): esquina inferior derecha del letrero, ~9,5 x 6 rem a 3x.
RES_M = (480, 300)


def banda_a_px(fx, fy):
    return fx * FOTO_W, BANDA_Y0 + fy * BANDA_ALTO


def camara_foto(col):
    c = bpy.data.cameras.new("cam_foto")
    c.sensor_fit = "HORIZONTAL"
    c.sensor_width = 36.0
    c.lens = 36.0 * F_PX / FOTO_W
    c.clip_start, c.clip_end = 0.05, 60
    c.dof.use_dof = True
    c.dof.aperture_fstop = 2.2
    o = G.objeto("cam_foto", c, col)
    o.location = (0.0, 0.0, ALTO_CAM)
    o.rotation_euler = (math.radians(90.0 - math.degrees(math.atan((FOTO_H / 2 - HORIZONTE_Y) / F_PX))), 0.0, 0.0)
    bpy.context.view_layer.update()
    return o


def rayo_suelo(cam, X, Y):
    """Píxel (X, Y) del original de la foto -> punto del piso (z = 0)."""
    d = Vector(((X - FOTO_W / 2) / F_PX, (FOTO_H / 2 - Y) / F_PX, -1.0))
    d = cam.matrix_world.to_3x3() @ d
    o = cam.matrix_world.translation
    t = -o.z / d.z
    return o + d * t


def proyecta(cam, p):
    """Punto del mundo -> píxel (X, Y) del original."""
    q = cam.matrix_world.inverted() @ Vector(p)
    return FOTO_W / 2 + F_PX * q.x / -q.z, FOTO_H / 2 - F_PX * q.y / -q.z


# ======================================================================================================== utilidades
def malla_np(nombre, vs, caras, mat=None, suave=True, uv=None):
    me = bpy.data.meshes.new(nombre)
    me.from_pydata([tuple(v) for v in vs], [], [tuple(f) for f in caras])
    me.validate()
    me.update()
    if uv is not None:
        capa = me.uv_layers.new(name="UVMap")
        lu = [uv[vi] for p in me.polygons for vi in p.vertices]
        capa.data.foreach_set("uv", np.asarray(lu, np.float32).ravel())
    if suave:
        me.shade_smooth()
    if mat:
        me.materials.append(mat)
    return me


def rejilla(nu, nv, f, cerrada_u=False):
    """Malla (nu x nv) a partir de f(i, j) -> (x, y, z); caras quad; uv = (i/(nu-1), j/(nv-1))."""
    vs, uv = [], []
    for i in range(nu):
        for j in range(nv):
            vs.append(f(i, j))
            uv.append((i / (nu - (0 if cerrada_u else 1)), j / (nv - 1)))
    caras = []
    iu = nu if cerrada_u else nu - 1
    for i in range(iu):
        for j in range(nv - 1):
            a = i * nv + j
            b = ((i + 1) % nu) * nv + j
            caras.append((a, b, b + 1, a + 1))
    return vs, caras, uv


def area(nombre, col, pos, mira, w, h, energia, color=(1, 1, 1), forma="RECTANGLE"):
    l = bpy.data.lights.new(nombre, "AREA")
    L.enum(l, "shape", forma)
    l.size, l.size_y = w, h
    l.energy = energia
    l.color = color
    o = G.objeto(nombre, l, col)
    o.location = pos
    o.rotation_euler = (Vector(mira) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    return o


def kelvin(t):
    """Color aproximado de un cuerpo negro (lineal), normalizado al canal mayor."""
    t = t / 100.0
    r = 255 if t <= 66 else 329.7 * (t - 60) ** -0.1332
    g = 99.47 * math.log(t) - 161.1 if t <= 66 else 288.1 * (t - 60) ** -0.0755
    b = 255 if t >= 66 else (0 if t <= 19 else 138.5 * math.log(t - 10) - 305.0)
    c = [max(0, min(255, x)) / 255 for x in (r, g, b)]
    c = [((x + 0.055) / 1.055) ** 2.4 for x in c]
    m = max(c)
    return tuple(x / m for x in c)


def render_base(spp=256):
    L.render_ajustes()
    sc = bpy.context.scene
    sc.render.film_transparent = True
    L.enum(sc.render.image_settings, "color_mode", "RGBA")
    L.enum(sc.render.image_settings, "color_depth", "16")
    cy = sc.cycles
    cy.caustics_reflective = cy.caustics_refractive = False
    cy.max_bounces = 8
    cy.diffuse_bounces = 4
    cy.glossy_bounces = 4
    cy.transmission_bounces = 4
    cy.transparent_max_bounces = 8
    cy.samples = spp
    cy.adaptive_threshold = 0.01
    if not sc.world:
        sc.world = bpy.data.worlds.new("mundo")
    sc.world.use_nodes = True
    return sc


def mundo(color, fuerza):
    w = bpy.context.scene.world
    bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = color
    bg.inputs["Strength"].default_value = fuerza


def mat_receptor():
    m, nt, out = G.material_vacio("receptor")
    b = nd(nt, "ShaderNodeBsdfPrincipled", Roughness=0.95)
    b.inputs["Base Color"].default_value = lin("#c9a77c")
    b.inputs["Specular IOR Level"].default_value = 0.15
    ln(nt, b.outputs[0], out.inputs["Surface"])
    return m


# ======================================================================================================== materiales
def mat_fique():
    """Yute/fique de costal: tafetán flojo e irregular (hilos de ~5 mm de grueso y separación desiguales, ondulados), huecos
    oscuros entre hilos, vetas de fibra a lo largo de cada hilo, pelusa (sheen + relieve fino), dorado-tostado a pardo
    cálido con manchas de uso. Sin patrón de cuadros: el color varía a lo largo del hilo, no por bloques."""
    m, nt, out = G.material_vacio("fique")
    uv = nd(nt, "ShaderNodeUVMap", uv_map="UVMap")
    sep = nd(nt, "ShaderNodeSeparateXYZ")
    ln(nt, uv.outputs["UV"], sep.inputs[0])
    paso = 0.0068
    U0 = mate(nt, "MULTIPLY", sep.outputs["X"], 1 / paso)
    V0 = mate(nt, "MULTIPLY", sep.outputs["Y"], 1 / paso)
    co = nd(nt, "ShaderNodeCombineXYZ")
    ln(nt, U0, co.inputs["X"])
    ln(nt, V0, co.inputs["Y"])
    # hilos ondulados y desiguales: desplazamiento lento + otro más rápido por hilo
    d1 = nd(nt, "ShaderNodeTexNoise", Scale=0.05, Detail=4.0)
    ln(nt, co.outputs[0], d1.inputs["Vector"])
    d2 = nd(nt, "ShaderNodeTexNoise", Scale=0.22, Detail=2.0)
    ln(nt, co.outputs[0], d2.inputs["Vector"])
    U = mate(nt, "ADD", U0, mate(nt, "ADD", mate(nt, "MULTIPLY", d1.outputs["Fac"], 3.6), mate(nt, "MULTIPLY", d2.outputs["Fac"], 0.55)))
    V = mate(nt, "ADD", V0, mate(nt, "ADD", mate(nt, "MULTIPLY", d1.outputs["Fac"], 3.0), mate(nt, "MULTIPLY", d2.outputs["Fac"], 0.5)))
    iu, iv = mate(nt, "FLOOR", U), mate(nt, "FLOOR", V)
    fu, fv = mate(nt, "FRACT", U), mate(nt, "FRACT", V)
    # grueso de cada hilo (0,55..0,9 de la celda): por hilo, al azar
    def grueso(i, sem):
        w = nd(nt, "ShaderNodeTexWhiteNoise")
        w.noise_dimensions = "1D"
        ln(nt, mate(nt, "ADD", i, sem), w.inputs["W"])
        return rango(nt, w.outputs["Value"], 0, 1, 0.45, 0.92)
    gu, gv = grueso(iu, 13.0), grueso(iv, 71.0)
    # nudos y adelgazamientos a lo largo de cada hilo (el yute es desparejo): el grueso varía con la posición
    def desparejo(i, a_lo_largo, sem):
        n = nd(nt, "ShaderNodeTexNoise", Scale=1.0, Detail=2.0)
        v = nd(nt, "ShaderNodeCombineXYZ")
        ln(nt, mate(nt, "ADD", mate(nt, "MULTIPLY", i, 3.7), sem), v.inputs["X"])
        ln(nt, mate(nt, "MULTIPLY", a_lo_largo, 0.45), v.inputs["Y"])
        ln(nt, v.outputs[0], n.inputs["Vector"])
        return rango(nt, n.outputs["Fac"], 0.3, 0.7, 0.62, 1.3)
    gu = mate(nt, "MINIMUM", mate(nt, "MULTIPLY", gu, desparejo(iu, V, 5.0)), 0.98)
    gv = mate(nt, "MINIMUM", mate(nt, "MULTIPLY", gv, desparejo(iv, U, 9.0)), 0.98)
    # perfil del hilo: 1 en el centro, 0 fuera de su grueso
    def perfil(f, g):
        x = mate(nt, "DIVIDE", mate(nt, "ABSOLUTE", mate(nt, "SUBTRACT", f, 0.5)), mate(nt, "MULTIPLY", g, 0.5))
        return mate(nt, "SQRT", mate(nt, "MAXIMUM", mate(nt, "SUBTRACT", 1.0, mate(nt, "MULTIPLY", x, x)), 0.0))
    pu, pv = perfil(fu, gu), perfil(fv, gv)
    # tafetán: arriba la urdimbre si (iu + iv) es par; el de arriba sube en el centro de la celda del otro
    par = mate(nt, "ABSOLUTE", mate(nt, "MODULO", mate(nt, "ADD", iu, iv), 2.0))
    su = mate(nt, "ADD", 0.45, mate(nt, "MULTIPLY", mate(nt, "SINE", mate(nt, "MULTIPLY", fv, math.pi)), 0.55))
    sv = mate(nt, "ADD", 0.45, mate(nt, "MULTIPLY", mate(nt, "SINE", mate(nt, "MULTIPLY", fu, math.pi)), 0.55))
    hu = mate(nt, "MULTIPLY", pu, su)
    hv = mate(nt, "MULTIPLY", pv, sv)
    arriba_u = mate(nt, "MULTIPLY", hu, mate(nt, "SUBTRACT", 1.0, par))
    arriba_v = mate(nt, "MULTIPLY", hv, par)
    abajo = mate(nt, "MULTIPLY", mate(nt, "MAXIMUM", hu, hv), 0.55)
    h = mate(nt, "MAXIMUM", mate(nt, "MAXIMUM", arriba_u, arriba_v), abajo)
    # fibras a lo largo de cada hilo (estiradas en su dirección) y pelusa fina
    fu_n = nd(nt, "ShaderNodeTexNoise", Scale=1.0, Detail=6.0, Roughness=0.7)
    vu = nd(nt, "ShaderNodeCombineXYZ")
    ln(nt, mate(nt, "MULTIPLY", U, 7.0), vu.inputs["X"])
    ln(nt, mate(nt, "MULTIPLY", V, 0.5), vu.inputs["Y"])
    ln(nt, vu.outputs[0], fu_n.inputs["Vector"])
    fv_n = nd(nt, "ShaderNodeTexNoise", Scale=1.0, Detail=6.0, Roughness=0.7)
    vv = nd(nt, "ShaderNodeCombineXYZ")
    ln(nt, mate(nt, "MULTIPLY", U, 0.5), vv.inputs["X"])
    ln(nt, mate(nt, "MULTIPLY", V, 7.0), vv.inputs["Y"])
    ln(nt, vv.outputs[0], fv_n.inputs["Vector"])
    fib = nd(nt, "ShaderNodeMix")
    fib.data_type = "FLOAT"
    ln(nt, par, fib.inputs[0])
    ln(nt, fv_n.outputs["Fac"], fib.inputs[2])     # par = 0: arriba la urdimbre (va a lo largo de V)
    ln(nt, fu_n.outputs["Fac"], fib.inputs[3])
    fibra = fib.outputs[0]
    pel = nd(nt, "ShaderNodeTexNoise", Scale=3.5, Detail=10.0, Roughness=0.8)
    ln(nt, co.outputs[0], pel.inputs["Vector"])
    altura = mate(nt, "ADD", mate(nt, "MULTIPLY", h, 0.5), mate(nt, "MULTIPLY", fibra, 0.35))
    altura = mate(nt, "ADD", altura, mate(nt, "MULTIPLY", pel.outputs["Fac"], 0.2))
    # color: dorado-tostado con vetas de fibra, manchas de uso grandes y huecos oscuros
    rampa = nd(nt, "ShaderNodeValToRGB")
    el = rampa.color_ramp.elements
    el[0].position, el[0].color = 0.25, lin("#5c452a")
    el[1].position, el[1].color = 0.8, lin("#a2845a")
    e = el.new(0.52)
    e.color = lin("#7f6342")
    ln(nt, fibra, rampa.inputs["Fac"])
    col = rampa.outputs["Color"]
    man = nd(nt, "ShaderNodeTexNoise", Scale=0.012, Detail=6.0, Roughness=0.65)
    ln(nt, co.outputs[0], man.inputs["Vector"])
    col = mezcla(nt, rango(nt, man.outputs["Fac"], 0.38, 0.72, 0.0, 0.55), col, lin("#574330"))
    hueco = rango(nt, h, 0.0, 0.3, 1.0, 0.0)
    col = mezcla(nt, mate(nt, "MULTIPLY", hueco, 0.5), col, lin("#2a1d12"))
    # la luz del salón lo llevaba al naranja: más amarillo y algo menos saturado (yute de verdad, sin rosado)
    hs = nd(nt, "ShaderNodeHueSaturation", Hue=0.53, Saturation=0.85)
    ln(nt, col, hs.inputs["Color"])
    col = hs.outputs["Color"]
    b = nd(nt, "ShaderNodeBsdfPrincipled", Roughness=0.95)
    ln(nt, col, b.inputs["Base Color"])
    b.inputs["Sheen Weight"].default_value = 0.45
    b.inputs["Sheen Roughness"].default_value = 0.45
    b.inputs["Sheen Tint"].default_value = lin("#cfc0a0")
    b.inputs["Specular IOR Level"].default_value = 0.25
    bump = nd(nt, "ShaderNodeBump", Strength=0.65, Distance=0.002)
    ln(nt, altura, bump.inputs["Height"])
    ln(nt, bump.outputs["Normal"], b.inputs["Normal"])
    ln(nt, b.outputs[0], out.inputs["Surface"])
    return m


def mat_grano_tostado():
    """El grano de granos.py, más cálido y saturado (espresso / chocolate), con un poco menos de brillo azulado."""
    m = G.mat_tostado("tostado", GRANO, relieve=0.45, cascarilla=0.45)
    nt = m.node_tree
    for n in nt.nodes:
        if n.type == "VALTORGB" and len(n.color_ramp.elements) == 3:
            el = sorted(n.color_ramp.elements, key=lambda e: e.position)
            el[0].color, el[1].color, el[2].color = lin("#1d0a02"), lin("#3e1a07"), lin("#68300f")
        if n.type == "HUE_SAT":
            # el tono por grano iba de 0,485 a 0,515 (algunos al granate): ahora hacia el café anaranjado
            for nombre, (lo, hi) in (("Hue", (0.505, 0.53)), ("Saturation", (0.9, 1.0))):
                enl = n.inputs[nombre].links
                if enl and enl[0].from_node.type == "MAP_RANGE":
                    enl[0].from_node.inputs["To Min"].default_value = lo
                    enl[0].from_node.inputs["To Max"].default_value = hi
        if n.type == "BSDF_PRINCIPLED":
            n.inputs["Coat Roughness"].default_value = 0.3
            n.inputs["Coat IOR"].default_value = 1.2
            n.inputs["Coat Tint"].default_value = lin("#d9a070")
            n.inputs["Specular IOR Level"].default_value = 0.25
    return m


def mat_cereza(nombre, c1, c2):
    m, nt, out = G.material_vacio(nombre)
    tc = nd(nt, "ShaderNodeTexCoord")
    n = nd(nt, "ShaderNodeTexNoise", Scale=60.0, Detail=3.0)
    ln(nt, tc.outputs["Object"], n.inputs["Vector"])
    info = nd(nt, "ShaderNodeObjectInfo")
    col = mezcla(nt, mate(nt, "ADD", mate(nt, "MULTIPLY", info.outputs["Random"], 0.7),
                          mate(nt, "MULTIPLY", n.outputs["Fac"], 0.3)), lin(c1), lin(c2))
    b = nd(nt, "ShaderNodeBsdfPrincipled", Roughness=0.32)
    ln(nt, col, b.inputs["Base Color"])
    b.inputs["Subsurface Weight"].default_value = 0.25
    b.inputs["Subsurface Radius"].default_value = (0.004, 0.0008, 0.0006)
    b.inputs["Coat Weight"].default_value = 0.55
    b.inputs["Coat Roughness"].default_value = 0.12
    bump = nd(nt, "ShaderNodeBump", Strength=0.15, Distance=0.0004)
    ln(nt, n.outputs["Fac"], bump.inputs["Height"])
    ln(nt, bump.outputs["Normal"], b.inputs["Normal"])
    ln(nt, b.outputs[0], out.inputs["Surface"])
    return m


def mat_hoja():
    """Hoja de café: verde oscuro brillante por el haz, nervio central claro y nervios laterales en arco."""
    m, nt, out = G.material_vacio("hoja_cafe")
    uv = nd(nt, "ShaderNodeUVMap", uv_map="UVMap")
    sep = nd(nt, "ShaderNodeSeparateXYZ")
    ln(nt, uv.outputs["UV"], sep.inputs[0])
    u, v = sep.outputs["X"], sep.outputs["Y"]            # u: base -> punta (0..1); v: -1..1 a lo ancho (→ 0..1)
    vc = mate(nt, "ABSOLUTE", mate(nt, "SUBTRACT", mate(nt, "MULTIPLY", v, 2.0), 1.0))
    nervio = rango(nt, vc, 0.0, 0.035, 1.0, 0.0)
    lat = mate(nt, "SINE", mate(nt, "MULTIPLY", mate(nt, "SUBTRACT", mate(nt, "MULTIPLY", u, 9.0),
                                                     mate(nt, "MULTIPLY", vc, 2.2)), 2 * math.pi))
    lateral = mate(nt, "MULTIPLY", rango(nt, lat, 0.88, 1.0, 0.0, 1.0), rango(nt, vc, 0.05, 0.85, 1.0, 0.0))
    nerv = mate(nt, "MAXIMUM", nervio, mate(nt, "MULTIPLY", lateral, 0.6))
    n = nd(nt, "ShaderNodeTexNoise", Scale=8.0, Detail=4.0)
    ln(nt, uv.outputs["UV"], n.inputs["Vector"])
    col = mezcla(nt, n.outputs["Fac"], lin("#14301a"), lin("#21452a"))
    col = mezcla(nt, mate(nt, "MULTIPLY", nerv, 0.7), col, lin("#7d9a4e"))
    geo = nd(nt, "ShaderNodeNewGeometry")
    envés = mezcla(nt, nerv, lin("#5f7a45"), lin("#9db27a"))
    col = mezcla(nt, geo.outputs["Backfacing"], col, envés)
    b = nd(nt, "ShaderNodeBsdfPrincipled", Roughness=0.38)
    ln(nt, col, b.inputs["Base Color"])
    b.inputs["Coat Weight"].default_value = 0.3
    b.inputs["Coat Roughness"].default_value = 0.22
    b.inputs["Subsurface Weight"].default_value = 0.0
    b.inputs["Transmission Weight"].default_value = 0.0
    bump = nd(nt, "ShaderNodeBump", Strength=0.35, Distance=0.0008, invert=True)
    ln(nt, nerv, bump.inputs["Height"])
    ln(nt, bump.outputs["Normal"], b.inputs["Normal"])
    ln(nt, bump.outputs["Normal"], b.inputs["Coat Normal"])
    ln(nt, b.outputs[0], out.inputs["Surface"])
    return m


def mat_rama():
    m, nt, out = G.material_vacio("rama")
    b = nd(nt, "ShaderNodeBsdfPrincipled", Roughness=0.7)
    b.inputs["Base Color"].default_value = lin("#5b6b35")
    ln(nt, b.outputs[0], out.inputs["Surface"])
    return m


# ======================================================================================================== geometría
def hoja(nombre, largo, ancho, mat, semilla, curva=0.25, pliegue=0.18):
    """Hoja elíptica de punta acuminada, plegada por el nervio, con el borde ondulado y curvada a lo largo (+X)."""
    rnd = random.Random(semilla)
    nu, nv = 36, 13
    def f(i, j):
        u = i / (nu - 1)
        v = j / (nv - 1) * 2 - 1
        w = math.sin(math.pi * min(1, u * 1.04)) ** 0.75 * (1 - 0.35 * u ** 3)
        w *= 1 - 0.55 * max(0.0, u - 0.82) / 0.18                   # punta acuminada
        y = 0.5 * ancho * w * v
        x = largo * u
        z = pliegue * ancho * abs(v) * w                            # pliegue en V por el nervio
        z += 0.012 * largo * math.sin(u * 9 + v * 2 + semilla) * abs(v) ** 2      # borde ondulado
        z -= curva * largo * (u - 0.45) ** 2 * 0.8                  # arqueada a lo largo
        return (x, y, z)
    vs, caras, uv = rejilla(nu, nv, f)
    me = malla_np(nombre, vs, caras, mat, uv=uv)
    return me


def cereza_malla(nombre, r, mat, semilla):
    rnd = random.Random(semilla)
    nu, nv = 24, 14
    def f(i, j):
        th = 2 * math.pi * i / nu
        ph = math.pi * j / (nv - 1)
        s = math.sin(ph)
        z = -math.cos(ph) * r * 1.12
        rr = r * s * (1 + 0.04 * math.sin(3 * th + semilla))
        if ph > math.pi * 0.86:                                     # el ombligo de la punta
            rr *= 0.9
        return (rr * math.cos(th), rr * math.sin(th), z)
    vs, caras, uv = rejilla(nu, nv, f, cerrada_u=True)
    me = malla_np(nombre, vs, caras, mat, uv=None)
    return me


def tubo(nombre, puntos, radio, mat, n=8):
    """Tubo por una polilínea (tallos)."""
    vs, caras = [], []
    P = [Vector(p) for p in puntos]
    for k, p in enumerate(P):
        t = (P[min(k + 1, len(P) - 1)] - P[max(k - 1, 0)]).normalized()
        a = t.orthogonal().normalized()
        b = t.cross(a)
        rr = radio(k / (len(P) - 1)) if callable(radio) else radio
        for i in range(n):
            th = 2 * math.pi * i / n
            vs.append(p + (a * math.cos(th) + b * math.sin(th)) * rr)
    for k in range(len(P) - 1):
        for i in range(n):
            a0, a1 = k * n + i, k * n + (i + 1) % n
            caras.append((a0, a1, a1 + n, a0 + n))
    return malla_np(nombre, vs, caras, mat)


# --------------------------------------------------------------------------------------------- el saco y el montón
SACO_R = 0.19            # radio del costal (m)
SACO_H = 0.40            # altura hasta el doblez
GRANO = 0.0145           # largo de un grano (m): algo grande para que se lea a ~3,8 m


def saco_malla(mat):
    """Costal de yute lleno y pesado: se asienta y se ensancha abajo, bultos irregulares, el cuello más estrecho con
    pliegues flojos que se juntan bajo la boca, y la boca doblada hacia fuera en un rollo grueso y desigual que cuelga
    por fuera con el borde ondulado. La boca no está a nivel (el saco se ha vencido un poco)."""
    nu, nv = 140, 64
    v_doblez = 0.76
    def f(i, j):
        th = 2 * math.pi * i / nu
        s = j / (nv - 1)
        c, sn = math.cos(th), math.sin(th)
        n1 = noise.noise(Vector((c * 0.9, sn * 0.9, s * 1.5 + 7)))               # bultos grandes
        n2 = noise.noise(Vector((c * 3.2, sn * 3.2, s * 4.5 + 3)))               # arrugas
        n3 = noise.noise(Vector((c * 1.6 + 5, sn * 1.6, 1.0)))                   # por ángulo (boca, pliegues)
        alto = SACO_H * (1 + 0.05 * n3 + 0.035 * math.cos(th - 0.6))            # la boca, vencida
        if s <= v_doblez:
            t = s / v_doblez
            z = alto * t
            cuello = max(0.0, t - 0.72) / 0.28
            r = SACO_R * (1.0 + 0.24 * (1 - t) ** 1.8 + 0.045 * math.sin(math.pi * t) - 0.13 * cuello ** 1.5)
            r *= 1 + 0.09 * n1 + 0.018 * n2
            # pliegues flojos que se juntan bajo la boca, y arrugas diagonales en la panza
            pl = math.sin(th * 6 + 2.6 * n3)
            r -= 0.028 * t ** 2.0 * max(0.0, pl) ** 2
            r += 0.007 * math.sin(th * 4 + t * 6 + 2 * n1) * math.sin(math.pi * t)
            if t < 0.07:                                       # asentado: se aplasta contra el piso
                r *= 0.86 + 2.0 * t
        else:
            t = (s - v_doblez) / (1 - v_doblez)
            a = math.pi * min(1.0, t * 1.15)
            r0 = SACO_R * (1.0 - 0.13) * (1 + 0.09 * n1)
            rr = 0.03 * (1 + 0.4 * n3)
            onda = 1 + 0.45 * math.sin(th * 3 + 2 * n1)
            caida = 0.085 * onda * (1 + 0.3 * n3) * max(0.0, t * 1.15 - 1.0) / 0.15
            r = r0 + rr * (1 - math.cos(a)) + 0.01 * max(0, t - 0.5) + 0.005 * n2
            z = alto + 0.014 + rr * math.sin(a) * 1.15 - caida + 0.01 * n3
            r += 0.012 * max(0.0, math.sin(th * 6 + 2.6 * n3)) * (1 - t)
        return (r * c, r * sn, z)
    vs, caras, _ = rejilla(nu, nv, f, cerrada_u=True)
    uv = []
    for i in range(nu):
        acum = 0.0
        prev = None
        for j in range(nv):
            p = Vector(vs[i * nv + j])
            if prev is not None:
                acum += (p - prev).length
            prev = p
            uv.append((2 * math.pi * SACO_R * i / nu, acum))
    c = len(vs)
    vs.append((0.0, 0.0, 0.002))
    uv.append((0.0, 0.0))
    for i in range(nu):
        caras.append((c, ((i + 1) % nu) * nv, i * nv))
    return malla_np("saco", vs, caras, mat, uv=uv)


def montón_superficie(h, caja, n_max, semilla, dist=None, recorte=None):
    """Granos que cubren la superficie z = h(x, y) (solo la capa de arriba se ve; debajo va un relleno oscuro).
    Muestreo por dardos con distancia mínima ~0,8 granos. caja: (x0, y0, x1, y1). Devuelve [(pos, normal)]."""
    rnd = random.Random(semilla)
    dmin = dist or GRANO * 0.78
    x0, y0, x1, y1 = caja
    celda = dmin / 1.42
    nx, ny = int((x1 - x0) / celda) + 1, int((y1 - y0) / celda) + 1
    rej = {}
    res = []
    intentos = 0
    while len(res) < n_max and intentos < n_max * 40:
        intentos += 1
        x, y = rnd.uniform(x0, x1), rnd.uniform(y0, y1)
        z = h(x, y)
        if z is None or (recorte and not recorte(x, y)):
            continue
        ci, cj = int((x - x0) / celda), int((y - y0) / celda)
        ok = True
        for di in (-2, -1, 0, 1, 2):
            for dj in (-2, -1, 0, 1, 2):
                q = rej.get((ci + di, cj + dj))
                if q and (q.x - x) ** 2 + (q.y - y) ** 2 + 0.3 * (q.z - z) ** 2 < dmin * dmin:
                    ok = False
                    break
            if not ok:
                break
        if not ok:
            continue
        e = 0.002
        gx = ((h(x + e, y) or z) - (h(x - e, y) or z)) / (2 * e)
        gy = ((h(x, y + e) or z) - (h(x, y - e) or z)) / (2 * e)
        p = Vector((x, y, z + GRANO * 0.52 * 0.3))
        rej[(ci, cj)] = p
        res.append((p, Vector((-gx, -gy, 1.0)).normalized()))
    return res


def relleno(nombre, col, h, caja, mat, n=90, hundir=0.004, matriz=None):
    """Malla bajo la capa de granos (para que entre ellos no se vea el piso); solo donde h está definida."""
    x0, y0, x1, y1 = caja
    zs = {}
    vs, idx = [], {}
    for i in range(n):
        for j in range(n):
            x = x0 + (x1 - x0) * i / (n - 1)
            y = y0 + (y1 - y0) * j / (n - 1)
            z = h(x, y)
            if z is not None:
                idx[(i, j)] = len(vs)
                vs.append((x, y, z - hundir))
    caras = []
    for i in range(n - 1):
        for j in range(n - 1):
            q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            if all(k in idx for k in q):
                caras.append(tuple(idx[k] for k in q))
    o = G.objeto(nombre, malla_np(nombre, vs, caras, mat, suave=True), col)
    if matriz is not None:
        o.matrix_world = matriz
    return o


def mat_relleno():
    m, nt, out = G.material_vacio("relleno")
    tc = nd(nt, "ShaderNodeTexCoord")
    v = nd(nt, "ShaderNodeTexVoronoi", Scale=1 / GRANO * 1.2)
    ln(nt, tc.outputs["Object"], v.inputs["Vector"])
    col = mezcla(nt, v.outputs["Distance"], lin("#120a05"), lin("#3a2414"))
    b = nd(nt, "ShaderNodeBsdfPrincipled", Roughness=0.6)
    ln(nt, col, b.inputs["Base Color"])
    ln(nt, b.outputs[0], out.inputs["Surface"])
    return m


def granos_malla(n_var=8):
    mat = mat_grano_tostado()
    out = []
    for k in range(n_var):
        vs, caras, sur, _ = G.forma_grano(GRANO, 100 + k, n_l=12, n_v=16)
        out.append(G.malla(f"grano_{k}", vs, caras, sur, mat))
    return out, mat


def poner_grano(col, mallas, nombre, pos, nrm, rnd, plano=0.8):
    """Un grano: cara plana abajo (o de lado) apoyado en la normal del montón, giro al azar."""
    o = G.objeto(nombre, rnd.choice(mallas), col)
    o.location = pos
    giro = Quaternion((0, 0, 1), rnd.uniform(0, 2 * math.pi))
    # la ranura (−Z local) hacia abajo casi siempre; algunos de lado o boca arriba
    r = rnd.random()
    if r < plano:
        base = Quaternion()
    elif r < plano + 0.12:
        base = Quaternion((1, 0, 0), math.pi / 2 * rnd.choice((-1, 1)))
    else:
        base = Quaternion((1, 0, 0), math.pi)
    inc = Vector((0, 0, 1)).rotation_difference(nrm)
    tam = rnd.uniform(0.9, 1.1)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = inc @ giro @ base @ Quaternion((rnd.uniform(-1, 1), rnd.uniform(-1, 1), 0), rnd.uniform(0, 0.35))
    o.scale = (tam, tam, tam)
    return o


# Disposición (metros, en el piso; el origen del saco en su centro). La cámara mira +Y desde (0, 0, 1,25).
def disposicion(cam):
    """Dónde va todo: el saco en el piso libre de la región d (dos tercios a la derecha, base a fy 0,91: así a 1366x657,
    donde la foto se corta en fy 0,948, el saco se ve entero y solo se corta el derrame)."""
    X, Y = banda_a_px(0.705, 0.91)
    p = rayo_suelo(cam, X, Y)
    return {"saco": Vector((p.x, p.y, 0.0))}


def construir_saco(cam, sin_caida=True):
    col = G.coleccion("saco")
    S = disposicion(cam)["saco"]
    rnd = random.Random(7)
    saco = G.objeto("saco", saco_malla(mat_fique()), col)
    saco.location = S
    saco.rotation_euler = (math.radians(-5), math.radians(-8), math.radians(25))
    saco.scale = (1.0, 0.88, 1.0)
    sol = saco.modifiers.new("grosor", "SOLIDIFY")
    sol.thickness = 0.004
    sol.offset = -1
    bpy.context.view_layer.update()
    Mi = saco.matrix_world.copy()
    R3 = Mi.to_3x3().normalized()
    rx0, ry0, rx1, ry1 = REGION_D
    X0, Y0 = banda_a_px(rx0, ry0)
    X1, _ = banda_a_px(rx1, ry1)
    def dentro(p, m=10):
        X, Y = proyecta(cam, p)
        return X0 + m <= X <= X1 - m and Y >= Y0 + m
    mallas, _ = granos_malla()
    m_rel = mat_relleno()
    # hacia dónde se derrama: delante a la izquierda (mirando desde la cámara)
    dir_w = Vector((-0.82, -0.57, 0.0)).normalized()
    dir_l = (Mi.inverted().to_3x3() @ dir_w)
    th_s = math.atan2(dir_l.y, dir_l.x)
    # 1. la boca: un domo de granos dentro del doblez, más alto y desbordado del lado del derrame
    Rb = SACO_R * 0.8
    def h_boca(x, y):
        r2 = (x * x + y * y) / (Rb * Rb)
        if r2 > 1.0:
            return None
        a = math.atan2(y, x)
        z = SACO_H - 0.004 + 0.034 * (1 - r2) + 0.016 * max(0.0, math.cos(a - th_s)) ** 2 * r2
        return z + 0.004 * noise.noise(Vector((x * 30, y * 30, 3.0)))
    caja_b = (-Rb, -Rb, Rb, Rb)
    for k, (p, nr) in enumerate(montón_superficie(h_boca, caja_b, 900, 11)):
        poner_grano(col, mallas, f"boca_{k}", Mi @ p, R3 @ nr, rnd, plano=0.5)
    relleno("relleno_boca", col, h_boca, caja_b, m_rel, n=60, matriz=Mi)
    # 2. el montón en el piso, recostado contra el saco del lado del derrame, y su lengua hacia fuera
    pared = S + dir_w * SACO_R * 1.08
    lejos = S + dir_w * (SACO_R + 0.2) + Vector((-0.03, 0.04, 0))
    def h_piso(x, y):
        if (x - S.x) ** 2 + (y - S.y) ** 2 < (SACO_R * 1.02) ** 2:
            return None
        def lobulo(c, ra, rb, alto, ang):
            dx, dy = x - c.x, y - c.y
            ca, sa = math.cos(ang), math.sin(ang)
            u, v = dx * ca + dy * sa, -dx * sa + dy * ca
            q = (u / ra) ** 2 + (v / rb) ** 2
            return alto * max(0.0, 1 - q) ** 1.4
        ang = math.atan2(dir_w.y, dir_w.x)
        z = max(lobulo(pared, 0.16, 0.18, 0.10, ang), lobulo(lejos, 0.22, 0.15, 0.04, ang + 0.25))
        if z <= 0.0006:
            return None
        return z + 0.003 * noise.noise(Vector((x * 25, y * 25, 1.0))) * min(1.0, z / 0.01)
    caja_p = (S.x - 0.7, S.y - 0.6, S.x + 0.12, S.y + 0.25)
    for k, (p, nr) in enumerate(montón_superficie(h_piso, caja_p, 4200, 21)):
        poner_grano(col, mallas, f"monton_{k}", p, nr, rnd, plano=0.5)
    relleno("relleno_piso", col, lambda x, y: h_piso(x, y), caja_p, m_rel, n=140, hundir=0.005)
    # 3. sueltos: rodaron lejos del montón, en el piso
    sueltos = 0
    while sueltos < 80:
        a = rnd.uniform(0, 2 * math.pi)
        d = rnd.uniform(0.05, 0.24)
        p = lejos + Vector((math.cos(a) * d * 1.4, math.sin(a) * d, 0))
        if (p.x - S.x) ** 2 + (p.y - S.y) ** 2 < (SACO_R * 1.25) ** 2 or h_piso(p.x, p.y) or not dentro(p):
            continue
        p.z = GRANO * 0.52 * 0.36
        poner_grano(col, mallas, f"suelto_{sueltos}", p, Vector((0, 0, 1)), rnd, plano=0.8)
        sueltos += 1
    # 4. granos atorados en el doblez, del lado del derrame
    for k in range(34):
        a = th_s + rnd.uniform(-0.7, 0.7)
        r = SACO_R * 0.93 + rnd.uniform(0.0, 0.02)
        loc = Vector((r * math.cos(a), r * math.sin(a), SACO_H + 0.026 + rnd.uniform(0, 0.006)))
        poner_grano(col, mallas, f"doblez_{k}", Mi @ loc, R3 @ Vector((math.cos(a) * 0.4, math.sin(a) * 0.4, 1)).normalized(),
                    rnd, plano=0.6)
    # 5. cerezas y hojas de café: a la izquierda del montón y una hoja delante
    m_roja = mat_cereza("cereza_roja", "#6e0a10", "#b81f19")
    # nada a menos de 10 px (del original) de los bordes de la región d: la capa no se corta en la página
    m_pinton = mat_cereza("cereza_pinton", "#a8361a", "#cf7a26")
    m_hoja = mat_hoja()
    m_rama = mat_rama()
    izq = S + dir_w * (SACO_R + 0.27)
    h1 = G.objeto("hoja_1", hoja("hoja_1", 0.16, 0.065, m_hoja, 1, curva=0.45, pliegue=0.3), col)
    h1.location = izq + Vector((-0.10, 0.05, 0.004))
    h1.rotation_euler = (math.radians(-12), math.radians(-10), math.radians(-38))
    h2 = G.objeto("hoja_2", hoja("hoja_2", 0.14, 0.056, m_hoja, 2, curva=0.4, pliegue=0.28), col)
    h2.location = pared + dir_w * 0.10 + Vector((0.05, -0.06, 0.03))
    h2.rotation_euler = (math.radians(28), math.radians(-6), math.radians(200))
    rama = G.objeto("rama", tubo("rama", [(0, 0, 0), (0.03, 0.006, 0.008), (0.06, 0.004, 0.014), (0.09, -0.004, 0.016)],
                                 lambda t: 0.0024 * (1 - 0.4 * t), m_rama), col)
    rama.location = izq + Vector((-0.07, 0.0, 0.006))
    rama.rotation_euler = (0, 0, math.radians(-20))
    for k, (dx, dy, dz) in enumerate([(0.035, 0.013, 0.01), (0.052, -0.009, 0.01), (0.068, 0.011, 0.014), (0.082, -0.006, 0.013)]):
        o = G.objeto(f"racimo_{k}", cereza_malla(f"racimo_{k}", 0.009, m_roja if k != 2 else m_pinton, 10 + k), col)
        o.parent = rama
        o.location = (dx, dy, dz)
        o.rotation_euler = (rnd.uniform(0.3, 1.2), rnd.uniform(-0.4, 0.4), rnd.uniform(0, 6.28))
    for k, (dx, dy) in enumerate([(-0.02, -0.12), (0.05, -0.17), (0.16, -0.08), (-0.12, 0.10), (0.24, -0.20)]):
        if not dentro(izq + Vector((dx, dy, 0)), 12):
            continue
        o = G.objeto(f"cereza_{k}", cereza_malla(f"cereza_{k}", 0.0095, m_roja if k % 3 else m_pinton, k), col)
        o.location = izq + Vector((dx, dy, 0.0086))
        o.rotation_euler = (rnd.uniform(1.2, 1.9), rnd.uniform(-0.4, 0.4), rnd.uniform(0, 6.28))
    # piso receptor de sombras
    me = bpy.data.meshes.new("piso")
    me.from_pydata([(-4, 0.5, 0), (4, 0.5, 0), (4, 12, 0), (-4, 12, 0)], [], [(0, 1, 2, 3)])
    piso = G.objeto("piso", me, col)
    piso.data.materials.append(mat_receptor())
    piso.is_shadow_catcher = True
    cam.data.dof.focus_distance = (S - cam.matrix_world.translation).length - SACO_R
    return {"saco": saco, "S": S, "C": lejos, "pared": pared, "h_piso": h_piso, "col": col, "mallas": mallas, "piso": piso,
            "dir": dir_w, "th_s": th_s}


def luces_salon(col, S):
    """La luz del salón: lámparas del techo cálidas (la principal, alta y algo detrás del saco, hacia la ventana),
    la ventana del fondo (más fría, de contraluz), relleno desde la cámara y el rebote cálido del piso de roble."""
    area("techo", col, S + Vector((0.3, 0.35, 1.8)), S + Vector((0, 0, 0.2)), 2.2, 2.2, 150, kelvin(5400))
    area("techo2", col, S + Vector((-1.2, -0.6, 1.7)), S + Vector((0, 0, 0.2)), 1.2, 1.2, 40, kelvin(5000))
    v = area("ventana", col, S + Vector((0.8, 3.5, 1.3)), S + Vector((0, 0, 0.25)), 3.0, 1.8, 170, kelvin(6000))
    G.sin_sombra(v)
    r = area("relleno", col, Vector((0.0, 0.2, 1.3)), S + Vector((0, 0, 0.2)), 1.5, 1.0, 26, kelvin(5400))
    G.sin_sombra(r)
    mundo(lin("#957559"), 0.55)


def camara_movil(col, S):
    """Encuadre del teléfono: el saco y el montón de cerca (bodegón), un poco desde arriba."""
    c = bpy.data.cameras.new("cam_m")
    c.sensor_fit = "HORIZONTAL"
    c.sensor_width = 36.0
    c.lens = 50.0
    c.dof.use_dof = True
    c.dof.aperture_fstop = 2.8
    o = G.objeto("cam_m", c, col)
    mira = S + Vector((-0.17, -0.1, 0.2))
    pos = mira + Vector((0.20, -1.55, 0.62))
    o.location = pos
    o.rotation_euler = (mira - pos).to_track_quat("-Z", "Y").to_euler()
    c.dof.focus_distance = (mira - pos).length
    return o


def ajustar_region_d(sc):
    x0, y0, x1, y1 = REGION_D
    X0, Y0 = banda_a_px(x0, y0)
    X1, Y1 = banda_a_px(x1, y1)
    sc.render.resolution_x, sc.render.resolution_y = FOTO_W, FOTO_H
    sc.render.use_border = True
    sc.render.use_crop_to_border = True
    sc.render.border_min_x, sc.render.border_max_x = X0 / FOTO_W, X1 / FOTO_W
    sc.render.border_min_y, sc.render.border_max_y = 1 - Y1 / FOTO_H, 1 - Y0 / FOTO_H


# --------------------------------------------------------------------------------------------- la caída
CAIDA_N = 34           # fotogramas (a 12 fps: 2,8 s)
CAIDA = [  # (fotograma de salida, ángulo en el doblez respecto al derrame (rad), destino: (a lo largo, de lado) desde la pared)
    (0, -0.25, (0.07, 0.03)),
    (8, 0.15, (0.045, -0.035)),
    (15, -0.05, (0.10, 0.0)),
]


def granos_caida(cam, info):
    """Tres granos que salen por el doblez del lado del derrame, caen despacio, rebotan y se quedan en el montón.
    Devuelve los objetos (con fotogramas clave)."""
    sc = bpy.context.scene
    col = G.coleccion("caida")
    Mi = info["saco"].matrix_world.copy()
    rnd = random.Random(99)
    dir_w = info["dir"]
    lado = Vector((-dir_w.y, dir_w.x, 0))
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    objs = []
    for k, (f0, da, (dl, dd)) in enumerate(CAIDA):
        o = G.objeto(f"cae_{k}", info["mallas"][k], col)
        o.rotation_mode = "QUATERNION"
        a = info["th_s"] + da
        P0 = Mi @ Vector((SACO_R * 0.97 * math.cos(a), SACO_R * 0.97 * math.sin(a), SACO_H + 0.04))
        borde = Mi @ Vector((SACO_R * 1.12 * math.cos(a), SACO_R * 1.12 * math.sin(a), SACO_H + 0.03))
        P1 = info["pared"] + dir_w * dl + lado * dd
        hit, loc, *_ = sc.ray_cast(dg, P1 + Vector((0, 0, 0.6)), Vector((0, 0, -1)))
        P1.z = (loc.z if hit else 0.0) + GRANO * 0.18
        eje = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-0.3, 0.3))).normalized()
        n_rueda, n_cae = 5, 10
        for f in range(CAIDA_N):
            t = f - f0
            vis = t >= 0
            if t < 0:
                p, giro = P0, 0.0
            elif t < n_rueda:                       # asoma y rueda por encima del doblez (despacio)
                u = t / n_rueda
                p = P0.lerp(borde, u * u)
                giro = u * 1.6
            elif t < n_rueda + n_cae:               # cae: parábola hasta el montón
                u = (t - n_rueda) / n_cae
                p = borde.lerp(P1, u)
                p.z = borde.z + (P1.z - borde.z) * u * u
                giro = 1.6 + u * 6.0
            else:                                   # dos rebotes cortos y queda quieto
                u = t - n_rueda - n_cae
                dz = 0.0
                for a0, a1, hgt in ((0, 4, 0.010), (4, 7, 0.003)):
                    if a0 <= u < a1:
                        w = (u - a0) / (a1 - a0)
                        dz = hgt * 4 * w * (1 - w)
                w = min(1.0, u / 7)
                p = P1 + dir_w * 0.008 * w + Vector((0, 0, dz))
                giro = 7.6 + 1.2 * w
            o.location = p
            o.rotation_quaternion = Quaternion(eje, giro)
            o.hide_render = not vis
            o.keyframe_insert("location", frame=f + 1)
            o.keyframe_insert("rotation_quaternion", frame=f + 1)
            o.keyframe_insert("hide_render", frame=f + 1)
        objs.append((o, [P0, borde, P1]))
    sc.frame_start, sc.frame_end = 1, CAIDA_N
    sc.render.fps = 12
    return objs


# ======================================================================================================== B. ventana
V_ANCHO, V_ALTO = 0.84, 1.14         # vano
MARCO = 0.085                        # ancho del marco (jamba)
CHAMBRANA = 0.06                     # moldura exterior
FONDO = 0.10                         # profundidad del marco
ALF = (V_ANCHO + 2 * (MARCO + CHAMBRANA) + 0.10, 0.055, 0.15)   # alféizar: ancho, grueso, vuelo
POST_G = 0.034                       # grueso del postigo


def mat_madera(nombre, tono=1.0, gastada=0.5, escala=1.0, rot=0.0):
    """Madera natural envejecida: veta (anillos estirados con distorsión), poros, tonos habano/café, desgaste más claro
    y gris en las aristas (pointiness) y en parches, y algo de aceite en la superficie."""
    m, nt, out = G.material_vacio(nombre)
    tc = nd(nt, "ShaderNodeTexCoord")
    mp = nd(nt, "ShaderNodeMapping")
    mp.inputs["Rotation"].default_value = (0, 0, rot)
    mp.inputs["Scale"].default_value = (escala, escala, escala)
    ln(nt, tc.outputs["Object"], mp.inputs["Vector"])
    co = mp.outputs[0]
    # veta: anillos a lo largo de Z local (la pieza se orienta para que su largo vaya en Z)
    est = nd(nt, "ShaderNodeVectorMath", operation="MULTIPLY")
    ln(nt, co, est.inputs[0])
    est.inputs[1].default_value = (9.0, 2.6, 0.35)
    dist = nd(nt, "ShaderNodeTexNoise", Scale=1.6, Detail=5.0, Roughness=0.55)
    ln(nt, est.outputs[0], dist.inputs["Vector"])
    vco = nd(nt, "ShaderNodeVectorMath", operation="ADD")
    ln(nt, est.outputs[0], vco.inputs[0])
    ln(nt, dist.outputs["Color"], vco.inputs[1])
    onda = nd(nt, "ShaderNodeTexWave", wave_type="RINGS", rings_direction="Z", Scale=1.5, Distortion=3.4, Detail=6.0, **{"Detail Roughness": 0.65})
    ln(nt, vco.outputs[0], onda.inputs["Vector"])
    veta = rango(nt, onda.outputs["Fac"], 0.15, 0.85, 0.0, 1.0)
    # poros finos alargados
    est2 = nd(nt, "ShaderNodeVectorMath", operation="MULTIPLY")
    ln(nt, co, est2.inputs[0])
    est2.inputs[1].default_value = (90.0, 90.0, 4.0)
    poro = nd(nt, "ShaderNodeTexNoise", Scale=1.0, Detail=2.0)
    ln(nt, est2.outputs[0], poro.inputs["Vector"])
    poros = rango(nt, poro.outputs["Fac"], 0.58, 0.72, 0.0, 1.0)
    rampa = nd(nt, "ShaderNodeValToRGB")
    el = rampa.color_ramp.elements
    el[0].position, el[0].color = 0.0, lin("#7a4f2c")
    el[1].position, el[1].color = 1.0, lin("#2e1a0c")
    e = el.new(0.4)
    e.color = lin("#5e3a1f")
    ln(nt, veta, rampa.inputs["Fac"])
    col = rampa.outputs["Color"]
    col = mezcla(nt, mate(nt, "MULTIPLY", poros, 0.5), col, lin("#2a170c"))
    # desgaste: parches grandes y aristas más claras y grisáceas (madera al sol y la lluvia)
    pn = nd(nt, "ShaderNodeTexNoise", Scale=3.0, Detail=6.0, Roughness=0.6)
    ln(nt, co, pn.inputs["Vector"])
    geo = nd(nt, "ShaderNodeNewGeometry")
    arista = rango(nt, geo.outputs["Pointiness"], 0.5, 0.56, 0.0, 1.0)
    gasto = mate(nt, "ADD", mate(nt, "MULTIPLY", rango(nt, pn.outputs["Fac"], 0.5, 0.8, 0.0, 1.0), gastada * 0.35),
                 mate(nt, "MULTIPLY", arista, gastada * 0.7), clamp=True)
    col = mezcla(nt, gasto, col, lin("#8c6a4c"))
    # mugre en las juntas y bajo las aristas (oclusión), madera vieja
    ao = nd(nt, "ShaderNodeAmbientOcclusion", Distance=0.03)
    col = mezcla(nt, rango(nt, ao.outputs["AO"], 0.4, 1.0, 0.55, 0.0), col, lin("#1e120a"))
    hsv = nd(nt, "ShaderNodeHueSaturation", Hue=0.515, Saturation=0.9)
    hsv.inputs["Value"].default_value = tono
    ln(nt, col, hsv.inputs["Color"])
    col = hsv.outputs["Color"]
    b = nd(nt, "ShaderNodeBsdfPrincipled")
    ln(nt, col, b.inputs["Base Color"])
    ln(nt, rango(nt, mate(nt, "ADD", gasto, poros), 0.0, 1.5, 0.48, 0.85), b.inputs["Roughness"])
    b.inputs["Coat Weight"].default_value = 0.12
    b.inputs["Coat Roughness"].default_value = 0.35
    alt = mate(nt, "ADD", mate(nt, "MULTIPLY", veta, 0.35), mate(nt, "MULTIPLY", poros, -0.6))
    alt = mate(nt, "ADD", alt, mate(nt, "MULTIPLY", pn.outputs["Fac"], 0.25))
    bump = nd(nt, "ShaderNodeBump", Strength=0.35, Distance=0.0015)
    ln(nt, alt, bump.inputs["Height"])
    ln(nt, bump.outputs["Normal"], b.inputs["Normal"])
    ln(nt, b.outputs[0], out.inputs["Surface"])
    return m


def mat_hierro():
    m, nt, out = G.material_vacio("hierro")
    n = nd(nt, "ShaderNodeTexNoise", Scale=180.0, Detail=6.0)
    tc = nd(nt, "ShaderNodeTexCoord")
    ln(nt, tc.outputs["Object"], n.inputs["Vector"])
    col = mezcla(nt, rango(nt, n.outputs["Fac"], 0.5, 0.7, 0.0, 0.6), lin("#1b1816"), lin("#5a3420"))
    b = nd(nt, "ShaderNodeBsdfPrincipled", Metallic=0.6, Roughness=0.55)
    ln(nt, col, b.inputs["Base Color"])
    bump = nd(nt, "ShaderNodeBump", Strength=0.4, Distance=0.0005)
    ln(nt, n.outputs["Fac"], bump.inputs["Height"])
    ln(nt, bump.outputs["Normal"], b.inputs["Normal"])
    ln(nt, b.outputs[0], out.inputs["Surface"])
    return m


def mat_barro():
    m, nt, out = G.material_vacio("barro")
    tc = nd(nt, "ShaderNodeTexCoord")
    n = nd(nt, "ShaderNodeTexNoise", Scale=40.0, Detail=8.0, Roughness=0.6)
    ln(nt, tc.outputs["Object"], n.inputs["Vector"])
    n2 = nd(nt, "ShaderNodeTexNoise", Scale=6.0, Detail=3.0)
    ln(nt, tc.outputs["Object"], n2.inputs["Vector"])
    col = mezcla(nt, rango(nt, n2.outputs["Fac"], 0.4, 0.65, 0.0, 1.0), lin("#9c4f2c"), lin("#b8693f"))
    col = mezcla(nt, rango(nt, n.outputs["Fac"], 0.55, 0.75, 0.0, 0.5), col, lin("#d9b59a"))   # cal/sales
    b = nd(nt, "ShaderNodeBsdfPrincipled", Roughness=0.85)
    ln(nt, col, b.inputs["Base Color"])
    bump = nd(nt, "ShaderNodeBump", Strength=0.3, Distance=0.001)
    ln(nt, n.outputs["Fac"], bump.inputs["Height"])
    ln(nt, bump.outputs["Normal"], b.inputs["Normal"])
    ln(nt, b.outputs[0], out.inputs["Surface"])
    return m


def mat_tierra():
    m, nt, out = G.material_vacio("tierra")
    tc = nd(nt, "ShaderNodeTexCoord")
    n = nd(nt, "ShaderNodeTexVoronoi", Scale=260.0)
    ln(nt, tc.outputs["Object"], n.inputs["Vector"])
    col = mezcla(nt, n.outputs["Distance"], lin("#20140c"), lin("#3a2617"))
    b = nd(nt, "ShaderNodeBsdfPrincipled", Roughness=0.95)
    ln(nt, col, b.inputs["Base Color"])
    bump = nd(nt, "ShaderNodeBump", Strength=0.8, Distance=0.002)
    ln(nt, n.outputs["Distance"], bump.inputs["Height"])
    ln(nt, bump.outputs["Normal"], b.inputs["Normal"])
    ln(nt, b.outputs[0], out.inputs["Surface"])
    return m


def caja(nombre, col, centro, medidas, mat, bisel=0.003, eje_veta="Z"):
    """Paralelepípedo con bisel (las aristas gastadas). La veta va a lo largo del eje mayor: la malla se arma con su
    largo en Z local y se gira."""
    import bmesh
    sx, sy, sz = medidas
    largo = max(medidas)
    if largo == sx:
        dims, rot = (sz, sy, sx), Euler((0, math.pi / 2, 0))
    elif largo == sy:
        dims, rot = (sx, sz, sy), Euler((math.pi / 2, 0, 0))
    else:
        dims, rot = (sx, sy, sz), Euler((0, 0, 0))
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= dims[0]
        v.co.y *= dims[1]
        v.co.z *= dims[2]
    if bisel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bisel, segments=2, affect="EDGES", profile=0.5)
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    o = G.objeto(nombre, me, col)
    o.location = centro
    o.rotation_euler = rot
    return o


def postigo(col, nombre, mat_front, mat_marco, ancho, alto, frente=True, hierro=None, mano="i"):
    """Un postigo de cuarterones en su sitio (cerrado), con la cara exterior hacia −Y (la cámara). Piezas: dos largueros,
    tres travesaños y dos tableros con su realce; bisagras y pasador de hierro en la cara exterior."""
    g = G.coleccion(nombre, col)
    L_ = 0.075                  # ancho de larguero/travesaño
    piezas = []
    x0 = -ancho / 2
    # largueros
    piezas.append(caja(f"{nombre}_lar_a", g, (x0 + L_ / 2, 0, alto / 2), (L_, POST_G, alto), mat_marco, 0.004))
    piezas.append(caja(f"{nombre}_lar_b", g, (ancho / 2 - L_ / 2, 0, alto / 2), (L_, POST_G, alto), mat_marco, 0.004))
    # travesaños: abajo (más ancho), en medio y arriba
    tv = [(0.105, 0.0), (0.075, 0.42), (0.075, 1.0)]
    zs = []
    for k, (h, t) in enumerate(tv):
        z = h / 2 if t == 0 else (alto - h / 2 if t == 1 else alto * t)
        piezas.append(caja(f"{nombre}_tra_{k}", g, (0, 0, z), (ancho - 2 * L_ + 0.004, POST_G * 0.96, h), mat_marco, 0.004))
        zs.append((z - h / 2, z + h / 2))
    # tableros (rehundidos con un realce central biselado)
    huecos = [(zs[0][1], zs[1][0]), (zs[1][1], zs[2][0])]
    for k, (za, zb) in enumerate(huecos):
        w = ancho - 2 * L_
        h = zb - za
        zc = (za + zb) / 2
        piezas.append(caja(f"{nombre}_tab_{k}", g, (0, 0.006, zc), (w + 0.004, POST_G * 0.45, h + 0.004), mat_front, 0.0))
        piezas.append(caja(f"{nombre}_rea_{k}", g, (0, -0.002, zc), (w - 0.06, POST_G * 0.55, h - 0.06), mat_front, 0.012))
    if hierro and frente:
        # bisagras en ese (pernios) del lado de la bisagra y un pasador en el otro
        xb = x0 if mano == "i" else -x0
        sgn = 1 if mano == "i" else -1
        for zc in (0.16, alto - 0.16):
            piezas.append(caja(f"{nombre}_bis_{zc:.2f}", g, (xb + sgn * 0.09, -POST_G / 2 - 0.002, zc), (0.19, 0.004, 0.028),
                               hierro, 0.0012))
            for dx in (0.03, 0.09, 0.15):
                me = bpy.data.meshes.new("clavo")
                o = caja(f"{nombre}_cl_{zc:.2f}_{dx}", g, (xb + sgn * dx, -POST_G / 2 - 0.0045, zc), (0.008, 0.004, 0.008),
                         hierro, 0.002)
        if mano == "d":
            piezas.append(caja(f"{nombre}_pasador", g, (x0 + 0.06, -POST_G / 2 - 0.004, alto * 0.46), (0.11, 0.008, 0.016),
                               hierro, 0.002))
            piezas.append(caja(f"{nombre}_pomo", g, (x0 + 0.085, -POST_G / 2 - 0.012, alto * 0.46), (0.018, 0.02, 0.018),
                               hierro, 0.006))
    return g


def construir_ventana():
    sc = bpy.context.scene
    col = G.coleccion("ventana")
    m_marco = mat_madera("madera_marco", tono=1.0, gastada=0.55, escala=1.0)
    m_alf = mat_madera("madera_alfeizar", tono=0.95, gastada=0.75, escala=1.1, rot=0.0)
    m_post = mat_madera("madera_postigo", tono=1.06, gastada=0.45, escala=1.3)
    m_post_in = mat_madera("madera_postigo_dentro", tono=0.82, gastada=0.15, escala=1.3)
    hierro = mat_hierro()
    W, H = V_ANCHO, V_ALTO
    M, Ch = MARCO, CHAMBRANA
    # marco: jambas, dintel, y la chambrana (moldura) por fuera, algo más adelante
    marco = G.coleccion("marco", col)
    caja("jamba_i", marco, (-W / 2 - M / 2, FONDO / 2 - 0.02, H / 2), (M, FONDO, H + 0.004), m_marco, 0.004)
    caja("jamba_d", marco, (W / 2 + M / 2, FONDO / 2 - 0.02, H / 2), (M, FONDO, H + 0.004), m_marco, 0.004)
    caja("dintel", marco, (0, FONDO / 2 - 0.02, H + M / 2), (W + 2 * M, FONDO, M), m_marco, 0.004)
    caja("umbral", marco, (0, FONDO / 2 - 0.02, -0.012), (W + 2 * M, FONDO, 0.03), m_marco, 0.004)
    caja("cham_i", marco, (-W / 2 - M - Ch / 2, -0.03, (H + M + Ch) / 2 - 0.02), (Ch, 0.03, H + M + Ch + 0.02), m_marco, 0.006)
    caja("cham_d", marco, (W / 2 + M + Ch / 2, -0.03, (H + M + Ch) / 2 - 0.02), (Ch, 0.03, H + M + Ch + 0.02), m_marco, 0.006)
    caja("cham_s", marco, (0, -0.03, H + M + Ch / 2), (W + 2 * (M + Ch), 0.03, Ch), m_marco, 0.006)
    # cornisa sobre el dintel
    caja("cornisa", marco, (0, -0.045, H + M + Ch + 0.02), (W + 2 * (M + Ch) + 0.06, 0.07, 0.04), m_alf, 0.008)
    # alféizar con su gotero
    aw, ag, av = ALF
    caja("alfeizar", marco, (0, -av / 2 + 0.04, -ag / 2 - 0.025), (aw, av + 0.08, ag), m_alf, 0.008)
    caja("ménsula_i", marco, (-W / 2 - 0.02, -0.05, -0.1), (0.05, 0.06, 0.1), m_alf, 0.008)
    caja("ménsula_d", marco, (W / 2 + 0.02, -0.05, -0.1), (0.05, 0.06, 0.1), m_alf, 0.008)
    # postigos cerrados en el vano (al ras de la cara del marco), cada uno con su mitad
    pw = W / 2 - 0.002
    pi_ = postigo(col, "postigo_i", m_post, m_post, pw, H - 0.004, True, hierro, "i")
    pd_ = postigo(col, "postigo_d", m_post, m_post, pw, H - 0.004, True, hierro, "d")
    for g, x in ((pi_, -W / 4), (pd_, W / 4)):
        for o in g.objects:
            if o.parent is None:
                o.location.x += x
                o.location.z += 0.002
    # la matera y la mata de café (en el alféizar, a la derecha)
    planta = construir_planta(col, Vector((W / 2 - 0.12, -0.085, -0.025)))
    return {"col": col, "marco": marco, "postigos": {"i": pi_, "d": pd_}, "planta": planta,
            "m_post": m_post, "m_post_in": m_post_in}


def construir_planta(col, base):
    g = G.coleccion("planta", col)
    rnd = random.Random(5)
    # matera de barro: perfil de revolución con labio
    perfil = [(0.045, 0.0), (0.05, 0.005), (0.062, 0.09), (0.07, 0.10), (0.07, 0.118), (0.064, 0.12), (0.058, 0.112)]
    nu = 48
    vs, caras = [], []
    for i in range(nu):
        th = 2 * math.pi * i / nu
        for r, z in perfil:
            vs.append((r * math.cos(th), r * math.sin(th), z))
    n = len(perfil)
    for i in range(nu):
        for j in range(n - 1):
            a = i * n + j
            b = ((i + 1) % nu) * n + j
            caras.append((a, b, b + 1, a + 1))
    c = len(vs)
    vs.append((0, 0, 0))
    for i in range(nu):
        caras.append((c, ((i + 1) % nu) * n, i * n))
    pot = G.objeto("matera", malla_np("matera", vs, caras, mat_barro(), suave=True), g)
    pot.location = base
    # tierra
    tv = [(0, 0, 0.104)] + [(0.057 * math.cos(2 * math.pi * i / 24), 0.057 * math.sin(2 * math.pi * i / 24), 0.103)
                            for i in range(24)]
    tc = [(0, i + 1, (i + 1) % 24 + 1) for i in range(24)]
    t = G.objeto("tierra", malla_np("tierra", tv, tc, mat_tierra(), suave=False), g)
    t.location = base
    # la mata: tallo recto con pares de ramas horizontales (cruzadas) que llevan hojas opuestas y cerezas en los nudos
    m_hoja, m_rama = mat_hoja(), mat_rama()
    m_roja = mat_cereza("cereza_planta", "#7d0c12", "#c2241b")
    m_verde = mat_cereza("cereza_verde", "#5f7a2a", "#9aa53a")
    alto = 0.36
    tallo = G.objeto("tallo", tubo("tallo", [(0, 0, 0.1), (0.003, 0, 0.2), (-0.002, 0.002, 0.3), (0, 0, 0.1 + alto)],
                                   lambda u: 0.0045 * (1 - 0.6 * u), m_rama), g)
    tallo.location = base
    k = 0
    for nivel, z in enumerate((0.15, 0.2, 0.25, 0.3, 0.35, 0.40, 0.445)):
        largo_r = 0.15 * (1 - nivel * 0.115)
        for lado in (0, 1):
            ang = nivel * 1.35 + lado * math.pi + rnd.uniform(-0.2, 0.2)
            d = Vector((math.cos(ang), math.sin(ang), 0))
            pts = [Vector((0, 0, z)) + d * largo_r * u + Vector((0, 0, -0.03 * u * u)) for u in (0, 0.33, 0.66, 1.0)]
            r = G.objeto(f"rama_{k}", tubo(f"rama_{k}", pts, 0.0022, m_rama), g)
            r.location = base
            # hojas opuestas en 2-3 nudos de la rama
            for j, u in enumerate((0.35, 0.65, 0.98)):
                if u > 0.9 and nivel > 4:
                    continue
                p = Vector((0, 0, z)) + d * largo_r * u + Vector((0, 0, -0.03 * u * u))
                for s in (-1, 1):
                    hl = 0.085 * (1.0 - 0.1 * nivel) * rnd.uniform(0.85, 1.1)
                    h = G.objeto(f"hoja_p_{k}_{j}_{s}", hoja(f"hoja_p_{k}_{j}_{s}", hl, hl * 0.42, m_hoja,
                                                             k * 10 + j + s, curva=0.4, pliegue=0.22), g)
                    perp = Vector((-d.y, d.x, 0)) * s
                    dirh = (perp * 0.9 + d * 0.45 + Vector((0, 0, -0.25))).normalized()
                    h.location = base + p
                    h.rotation_mode = "QUATERNION"
                    h.rotation_quaternion = Vector((1, 0, 0)).rotation_difference(dirh) @ Quaternion((1, 0, 0), s * 0.5)
                # racimo de cerezas en el nudo
                if 0.3 < u < 0.9 and nivel < 5:
                    for c_ in range(rnd.randint(3, 5)):
                        mat = m_roja if rnd.random() < 0.75 else m_verde
                        o = G.objeto(f"cer_p_{k}_{j}_{c_}", cereza_malla(f"cer_p_{k}_{j}_{c_}", 0.0068, mat, k + c_), g)
                        a2 = rnd.uniform(0, 2 * math.pi)
                        o.location = base + p + Vector((0.008 * math.cos(a2), 0.008 * math.sin(a2), -0.009 - 0.004 * rnd.random()))
                        o.rotation_euler = (rnd.uniform(-0.6, 0.6), rnd.uniform(-0.6, 0.6), rnd.uniform(0, 6.3))
            k += 1
    return g


def luces_dia(col):
    """Luz de mañana en la finca: sol cálido desde arriba a la izquierda, cielo azulado de relleno y rebote del patio."""
    sol = bpy.data.lights.new("sol", "SUN")
    sol.energy = 2.6
    sol.angle = math.radians(3.0)
    sol.color = kelvin(4600)
    o = G.objeto("sol", sol, col)
    o.rotation_euler = (Vector((-0.55, -0.85, 0.95))).to_track_quat("Z", "Y").to_euler()
    area("cielo", col, Vector((0.4, -3.0, 2.2)), Vector((0, 0, 0.5)), 4, 3, 90, kelvin(8000))
    area("patio", col, Vector((0, -2.5, -1.2)), Vector((0, 0, 0.3)), 3, 2, 70, kelvin(3400))
    mundo(lin("#c7d3df"), 0.15)


def camara_ventana(col, ancho_m, alto_m, centro, res_x):
    """Ortográfica de frente, inclinada 6° hacia abajo (se ve la cara de arriba del alféizar)."""
    c = bpy.data.cameras.new("cam_v")
    c.type = "ORTHO"
    c.sensor_fit = "HORIZONTAL"
    c.ortho_scale = ancho_m
    o = G.objeto("cam_v", c, col)
    inc = math.radians(6)
    o.location = Vector(centro) + Vector((0, -5 * math.cos(inc), 5 * math.sin(inc)))
    o.rotation_euler = (math.pi / 2 - inc, 0, 0)
    sc = bpy.context.scene
    sc.render.resolution_x = res_x
    sc.render.resolution_y = int(round(res_x * alto_m / ancho_m))
    sc.camera = o
    return o


# Medidas de las capas de la ventana (metros, en el plano del vano; el origen = centro abajo del vano).
CAPA_MARCO = (-0.66, -0.26, 0.66, 1.33)      # x0, z0, x1, z1: todo el marco con alféizar y la planta
PX_POR_M = 960 / 1.32                         # 960 px de ancho para el marco (30 rem a 2x)


def render_ventana(capa, salida, pct=None, spp=None):
    sc = render_base(spp or 192)
    info = construir_ventana()
    luces_dia(info["col"])
    x0, z0, x1, z1 = CAPA_MARCO
    inc = math.radians(6)
    W = V_ANCHO
    if capa in ("marco", "planta"):
        cam = camara_ventana(info["col"], x1 - x0, (z1 - z0) * math.cos(inc), ((x0 + x1) / 2, 0, (z0 + z1) / 2),
                             int(round((x1 - x0) * PX_POR_M)))
        for g in info["postigos"].values():
            for o in g.objects:
                o.hide_render = True
        if capa == "marco":
            for o in info["planta"].objects:
                o.visible_camera = False                  # su sombra sí cae en el alféizar y la jamba
        else:
            # la matera va delante de todo: el marco no se ve (pero sigue dando sombra sobre la mata)
            for o in info["marco"].all_objects:
                o.visible_camera = False
    else:
        _, lado, cara = capa.split("-")
        pw = W / 2 - 0.002
        g = info["postigos"][lado]
        xc = -W / 4 if lado == "i" else W / 4
        for o in info["marco"].all_objects:
            o.hide_render = True
        for o in info["planta"].objects:
            o.hide_render = True
        otro = info["postigos"]["d" if lado == "i" else "i"]
        for o in otro.objects:
            o.hide_render = True
        if cara == "dorso":
            # el dorso: el postigo girado 180° sobre su eje vertical (lo que se ve cuando está abierto del todo),
            # con la madera interior (menos curtida); los herrajes quedan en la otra cara.
            piv = bpy.data.objects.new(f"piv_{lado}", None)
            info["col"].objects.link(piv)
            piv.location = (xc, 0, 0)
            for o in g.objects:
                if o.parent is None:
                    mw = o.matrix_world.copy()
                    o.parent = piv
                    o.matrix_parent_inverse = piv.matrix_world.inverted()
                if o.data and hasattr(o.data, "materials") and o.data.materials and o.data.materials[0] == info["m_post"]:
                    o.data.materials[0] = info["m_post_in"]
            piv.rotation_euler = (0, 0, math.pi)
        # sin inclinación para los postigos: el CSS los gira en 3D; la imagen es su cara tal cual
        c = bpy.data.cameras.new("cam_p")
        c.type = "ORTHO"
        c.ortho_scale = pw
        cam = G.objeto("cam_p", c, info["col"])
        cam.location = (xc, -5, (V_ALTO) / 2)
        cam.rotation_euler = (math.pi / 2, 0, 0)
        sc.camera = cam
        sc.render.resolution_x = int(round(pw * PX_POR_M))
        sc.render.resolution_y = int(round(V_ALTO * PX_POR_M))
        c.sensor_fit = "HORIZONTAL"
    if pct:
        sc.render.resolution_percentage = pct
    os.makedirs(salida, exist_ok=True)
    sc.render.filepath = os.path.join(salida, f"{capa}.png")
    bpy.ops.render.render(write_still=True)
    print("ventana:", capa, sc.render.resolution_x, sc.render.resolution_y, sc.render.filepath)


# ======================================================================================================== main
def render_saco(enc, salida, pct=None, spp=None, caida=False, guardar=False, prueba_foto=False):
    L.limpiar()
    sc = render_base(spp or 256)
    col = G.coleccion("escena")
    cam = camara_foto(col)
    info = construir_saco(cam)
    luces_salon(col, info["S"])
    if enc == "d":
        sc.camera = cam
        ajustar_region_d(sc)
    else:
        sc.camera = camara_movil(col, info["S"])
        sc.render.resolution_x, sc.render.resolution_y = RES_M
        sc.render.use_border = False
    if prueba_foto:
        sc.render.use_border = False
        sc.render.resolution_x, sc.render.resolution_y = FOTO_W, FOTO_H
    if pct:
        sc.render.resolution_percentage = pct
    os.makedirs(salida, exist_ok=True)
    if caida:
        objs = granos_caida(cam, info)
        # todo lo demás tapa (holdout) y no proyecta sombra (ya está en la capa fija): solo los granos que caen
        for o in info["col"].objects:
            if o.name != "piso":
                o.is_holdout = True
                o.visible_shadow = False
        L.enum(sc.cycles, "device", "CPU")
        sc.cycles.samples = spp or 96
        carpeta = os.path.join(salida, f"caida-{enc}")
        os.makedirs(carpeta, exist_ok=True)
        # caja de la caída en píxeles del render (para recortar la tira de sprites)
        rx, ry = sc.render.resolution_x, sc.render.resolution_y
        pts = []
        for o, ps in objs:
            for f in range(sc.frame_start, sc.frame_end + 1):
                sc.frame_set(f)
                pts.append(o.matrix_world.translation.copy())
        uv = G.proyectar(sc.camera, np.array([list(p) for p in pts]), (rx, ry))
        xs, ys = uv[:, 0] * rx, (1 - uv[:, 1]) * ry
        if sc.render.use_border:
            ox, oy = sc.render.border_min_x * rx, (1 - sc.render.border_max_y) * ry
            xs, ys = xs - ox, ys - oy
        m = 10
        caja = [int(xs.min()) - m, int(ys.min()) - m, int(xs.max()) + m + 1, int(ys.max()) + m + 1]
        with open(os.path.join(carpeta, "caja.json"), "w") as f:
            json.dump({"caja": caja, "n": CAIDA_N, "fps": 12}, f)
        print("caida: caja", caja)
        sc.frame_set(1)
        sc.render.filepath = os.path.join(carpeta, "")
        if guardar:
            bpy.ops.wm.save_as_mainfile(filepath=os.path.join(carpeta, "caida.blend"))
        bpy.ops.render.render(animation=True)
        return
    nombre = f"saco-{enc}" + ("-foto" if prueba_foto else "")
    sc.render.filepath = os.path.join(salida, nombre + ".png")
    if guardar:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(salida, nombre + ".blend"))
    bpy.ops.render.render(write_still=True)
    # datos para la página: región del encuadre d y caja del saco
    datos = {"region_d": REGION_D, "res_m": RES_M, "saco": list(info["S"])}
    with open(os.path.join(salida, "saco.json"), "w") as f:
        json.dump(datos, f, indent=1)
    print("saco:", sc.render.filepath)


def _main(args):
    salida = os.path.abspath(G._arg(args, "--salida", defecto=CRUDO))
    pct = spp = None
    if "--prueba" in args:
        pct, spp = [int(x) for x in G._arg(args, "--prueba", 2)]
    guardar = "--guardar" in args
    if "--saco" in args:
        render_saco(G._arg(args, "--saco"), salida, pct, spp, guardar=guardar)
    elif "--prueba-foto" in args:
        render_saco(G._arg(args, "--prueba-foto"), salida, pct, spp, guardar=guardar, prueba_foto=True)
    elif "--caida" in args:
        render_saco(G._arg(args, "--caida"), salida, pct, spp, caida=True, guardar=guardar)
    elif "--ventana" in args:
        L.limpiar()
        render_ventana(G._arg(args, "--ventana"), os.path.join(salida, "ventana"), pct, spp)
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
