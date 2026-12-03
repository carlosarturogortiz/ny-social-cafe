"""Latte Frío NY Workcafe — escena de Blender y fotogramas clave K0–K5 (K0 = la máquina de espresso).

Uso (dentro de Blender, p. ej. con execute_blender_code o la consola de Python):

    P = ".../tools/blender/latte.py"
    ns = {"__file__": P, "__name__": "latte"}
    exec(compile(open(P).read(), P, "exec"), ns)
    ns["construir_escena"]()          # borra la escena y la arma desde cero (idempotente)
    ns["pose_k"](2)                   # deja la escena en el fotograma clave K2
    ns["renderizar"](2, False, ".../k2.png")

O en segundo plano (un render por proceso; ver README):
    Blender -b --python latte.py -- --construir --k N [--vertical | --solo-vertical]
Flags: --construir, --guardar, --k N..., --vertical, --solo-vertical, --cerrado, --prueba PCT SPP CARPETA.
--k 0 renderiza K0 abierto (k0-ancho.png, el elegido); --cerrado da el plano cerrado (k0-cerrado.png).
K0 no tiene versión vertical (--vertical/--solo-vertical lo omiten).
Unidades en metros. El vaso G (16 oz) mide 13,2 cm.
"""
import bpy, bmesh, math, os, random, sys, time
from mathutils import noise
from mathutils import Vector, Matrix, Euler
import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, "..", ".."))
LOGO = os.path.join(RAIZ, "ny-workcafe", "assets", "img", "logo.png")
CRUDO = os.path.join(RAIZ, "tools", "media", "crudo", "latte")
CRUDO2 = os.path.join(RAIZ, "tools", "media", "crudo", "latte2")   # versión aprobada anterior (no tocar)
CRUDO3 = os.path.join(RAIZ, "tools", "media", "crudo", "latte3")   # salida por defecto: hielo realista, 2 chorros, pitillos dentro

# --- medidas del vaso G (metros) -------------------------------------------------
ALTO = 0.132            # borde superior del vaso
R_TOP = 0.0488          # radio exterior en el borde
Z_PASO, R_PASO = 0.0115, 0.0345   # escalón de la base (pared recta desde aquí)
ESCALAS = {"G": 1.0, "M": 0.885, "P": 0.78}
POS_K4 = {"P": -0.13, "M": -0.008, "G": 0.124}   # P, M, G de izquierda a derecha
CREMA = "#f4e5d3"
ESPRESSO_ABS, ESPRESSO_DENS = (0.5, 0.2, 0.06, 1.0), 700.0
VETA = 0.09
ICE_VELO = 14.0       # densidad del velo lechoso dentro del hielo (1/m)
PIT_EMISION = 0.9       # emisión del tramo sumergido del pitillo
PIT_VENTANA = 0.80      # transparencia máxima de la ventana del latte sobre el pitillo sumergido
LATTE_TRANSPARENCIA = 0.22   # fracción de rayos de cámara que atraviesan el latte (se entrevé lo sumergido)
NIVEL_LLENO = 0.109   # latte terminado (el hielo de arriba asoma)
K0_ANCHO = True        # K0 abierto (elegido por el dueño): se lee toda la silueta; --cerrado = plano cerrado
K0_MIRA_X = 0.075      # centro horizontal del plano K0 (el vaso queda centro-izquierda)
LUZ = {"principal": 7.0, "relleno": 2.6, "tira": 1.6, "cenital": 0.25}


def radio(z):
    """Radio exterior de la pared cónica a la altura z (vaso G)."""
    t = (z - Z_PASO) / (ALTO - Z_PASO)
    return R_PASO + (R_TOP - R_PASO) * t


# --- utilidades ---------------------------------------------------------------------
def lin(hexa):
    h = hexa.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c) + (1.0,)


def nodo(mat, tipo):
    return next(n for n in mat.node_tree.nodes if n.type == tipo)


def material(nombre):
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    return m, m.node_tree, nodo(m, "BSDF_PRINCIPLED")


def ajustar(bsdf, **kw):
    nombres = {"color": "Base Color", "rough": "Roughness", "ior": "IOR",
               "trans": "Transmission Weight", "sss": "Subsurface Weight",
               "sss_radio": "Subsurface Radius", "sss_escala": "Subsurface Scale",
               "coat": "Coat Weight", "coat_rough": "Coat Roughness", "spec": "Specular IOR Level",
               "alpha": "Alpha"}
    for k, v in kw.items():
        bsdf.inputs[nombres[k]].default_value = v


def enum(obj, prop, *preferidos):
    """Asigna el primer identificador válido de una lista (sin hardcodear a ciegas)."""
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


def objeto(nombre, datos, col, padre=None):
    o = bpy.data.objects.new(nombre, datos)
    col.objects.link(o)
    if padre:
        o.parent = padre
    return o


def suavizar(me, nitidas=()):
    for p in me.polygons:
        p.use_smooth = True


def torno(nombre, perfil, segs=128, tapa=True):
    """Malla de revolución alrededor de Z a partir de [(r, z), ...]. r=0 -> polo."""
    bm = bmesh.new()
    anillos = []
    for r, z in perfil:
        if r <= 1e-7:
            anillos.append([bm.verts.new((0, 0, z))])
        else:
            anillos.append([bm.verts.new((r * math.cos(2 * math.pi * i / segs),
                                          r * math.sin(2 * math.pi * i / segs), z))
                            for i in range(segs)])
    for a, b in zip(anillos, anillos[1:]):
        if len(a) == 1 and len(b) == 1:
            continue
        for i in range(segs):
            j = (i + 1) % segs
            if len(a) == 1:
                bm.faces.new((a[0], b[i], b[j]))
            elif len(b) == 1:
                bm.faces.new((a[i], a[j], b[0]))
            else:
                bm.faces.new((a[i], a[j], b[j], b[i]))
    if tapa and len(anillos[-1]) > 1:
        bm.faces.new(anillos[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for p in bm.faces:
        p.smooth = True
    # aristas vivas donde el ángulo es fuerte (tapa del líquido)
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(40):
            e.smooth = False
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    return me


# --- materiales ---------------------------------------------------------------------------
def sombra_suave(m, b, paso):
    """Para rayos de sombra el material deja pasar 'paso' de la luz (vidrio/hielo sin
    cáusticas): así el líquido dentro del vaso recibe luz y las sombras quedan suaves."""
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
    nt.links.new(b.outputs[0], mix.inputs[1])
    nt.links.new(tr.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])


def materiales():
    M = {}
    # Fondo: albedo bajo + emisión crema. Así el tono final es estable (≈ #f4e5d3) y las
    # luces solo añaden sombras suaves de contacto (el rebote crema-crema saturaba todo).
    m, nt, b = material("fondo_crema")
    ajustar(b, color=(0.3, 0.29, 0.28, 1), rough=0.9, spec=0.2)
    b.inputs["Emission Color"].default_value = lin(CREMA)
    b.inputs["Emission Strength"].default_value = 0.85
    M["fondo"] = m

    m, nt, b = material("pet")
    ajustar(b, color=(1, 1, 1, 1), rough=0.03, ior=1.50, trans=1.0)
    sombra_suave(m, b, 0.92)
    M["pet"] = m

    m, nt, b = material("hielo")
    ajustar(b, color=(0.97, 0.985, 1.0, 1), rough=0.05, ior=1.31, trans=1.0)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    oi = nt.nodes.new("ShaderNodeObjectInfo")
    # coordenadas propias de cada cubo: el mismo ruido no se repite entre cubos
    off = nt.nodes.new("ShaderNodeVectorMath")
    off.operation = "SCALE"
    off.inputs["Scale"].default_value = 37.0
    nt.links.new(oi.outputs["Random"], off.inputs[0])
    coord = nt.nodes.new("ShaderNodeVectorMath")
    coord.operation = "ADD"
    nt.links.new(tc.outputs["Object"], coord.inputs[0])
    nt.links.new(off.outputs[0], coord.inputs[1])

    def ruido(esc, det=4.0, dist=0.0):
        r = nt.nodes.new("ShaderNodeTexNoise")
        r.inputs["Scale"].default_value = esc
        r.inputs["Detail"].default_value = det
        r.inputs["Distortion"].default_value = dist
        nt.links.new(coord.outputs[0], r.inputs["Vector"])
        return r

    def rampa(entrada, a_, b_, va=0.0, vb=1.0):
        mr = nt.nodes.new("ShaderNodeMapRange")
        mr.inputs["From Min"].default_value, mr.inputs["From Max"].default_value = a_, b_
        mr.inputs["To Min"].default_value, mr.inputs["To Max"].default_value = va, vb
        mr.clamp = True
        nt.links.new(entrada, mr.inputs["Value"])
        return mr
    # escarcha: parches mate/esmerilados sobre una superficie por lo demás lisa
    fr = ruido(210.0, 5.0, 0.3)
    rg = rampa(fr.outputs["Fac"], 0.46, 0.66, 0.03, 0.22)
    nt.links.new(rg.outputs["Result"], b.inputs["Roughness"])
    # relieve: ondulación suave de derretido + grano fino
    r1 = ruido(60.0, 3.0, 0.2)
    r2 = ruido(300.0, 5.0)
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.10
    bump.inputs["Distance"].default_value = 0.0005
    sumb = nt.nodes.new("ShaderNodeMath")
    sumb.operation = "MULTIPLY_ADD"
    sumb.inputs[1].default_value = 0.35
    nt.links.new(r1.outputs["Fac"], sumb.inputs[0])
    nt.links.new(r2.outputs["Fac"], sumb.inputs[2])
    nt.links.new(sumb.outputs[0], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    sombra_suave(m, b, 0.8)
    # interior: velo lechoso homogéneo (barato; el volumen con ruido procedural hacía los fotogramas
    # K1/K5 inviables en Metal). Las grietas y burbujas son geometría (ver hacer_hielo).
    out = nodo(m, "OUTPUT_MATERIAL")
    vol = nt.nodes.new("ShaderNodeVolumeScatter")
    vol.inputs["Color"].default_value = (0.96, 0.98, 1.0, 1)
    vol.inputs["Density"].default_value = ICE_VELO
    vol.inputs["Anisotropy"].default_value = 0.35
    nt.links.new(vol.outputs[0], out.inputs["Volume"])
    M["hielo"] = m

    # burbujas de aire dentro del hielo (IOR relativo 1/1,31 ~ 0,76)
    m = bpy.data.materials.new("hielo_burbuja")
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type != "OUTPUT_MATERIAL":
            nt.nodes.remove(n)
    out = nodo(m, "OUTPUT_MATERIAL")
    gl = nt.nodes.new("ShaderNodeBsdfGlass")
    gl.inputs["IOR"].default_value = 0.76
    gl.inputs["Roughness"].default_value = 0.02
    lp = nt.nodes.new("ShaderNodeLightPath")
    mix = nt.nodes.new("ShaderNodeMixShader")
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    nt.links.new(lp.outputs["Is Shadow Ray"], mix.inputs["Fac"])
    nt.links.new(gl.outputs[0], mix.inputs[1])
    nt.links.new(tr.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])
    M["burbuja"] = m

    def liquido(nombre, paradas, sss=0.25, tope=ALTO, veta=None, vetas=(70.0, 70.0, 16.0)):
        veta = VETA if veta is None else veta
        m, nt, b = material(nombre)
        ajustar(b, rough=0.12, sss=sss, sss_escala=0.004, ior=1.36,
                sss_radio=(1.0, 0.55, 0.3))
        tc = nt.nodes.new("ShaderNodeTexCoord")
        sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        mr = nt.nodes.new("ShaderNodeMapRange")
        mr.inputs["From Min"].default_value = 0.0
        mr.inputs["From Max"].default_value = tope
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        cr = ramp.color_ramp
        enum(cr, "interpolation", "EASE", "LINEAR")
        while len(cr.elements) > 1:
            cr.elements.remove(cr.elements[-1])
        cr.elements[0].position, cr.elements[0].color = paradas[0]
        for pos, col in paradas[1:]:
            e = cr.elements.new(pos)
            e.color = col
        # vetas: ruido estirado en Z para que el café baje en hilos dentro de la leche
        esc = nt.nodes.new("ShaderNodeVectorMath")
        esc.operation = "MULTIPLY"
        esc.inputs[1].default_value = vetas
        ru = nt.nodes.new("ShaderNodeTexNoise")
        ru.inputs["Scale"].default_value = 1.0
        ru.inputs["Detail"].default_value = 5.0
        ru.inputs["Distortion"].default_value = 0.8
        amp = nt.nodes.new("ShaderNodeMapRange")
        amp.inputs["To Min"].default_value = -veta
        amp.inputs["To Max"].default_value = veta
        mix = nt.nodes.new("ShaderNodeMath")
        mix.operation = "ADD"
        nt.links.new(tc.outputs["Object"], sep.inputs[0])
        nt.links.new(tc.outputs["Object"], esc.inputs[0])
        nt.links.new(esc.outputs[0], ru.inputs["Vector"])
        nt.links.new(sep.outputs["Z"], mr.inputs["Value"])
        nt.links.new(ru.outputs["Fac"], amp.inputs["Value"])
        nt.links.new(amp.outputs["Result"], mix.inputs[0])
        nt.links.new(mr.outputs["Result"], mix.inputs[1])
        nt.links.new(mix.outputs[0], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], b.inputs["Base Color"])
        return m

    ESP, CAFE, LATTE, LECHE, ESPUMA = (lin("#4a210c"), lin("#8a4a20"), lin("#bf8a55"),
                                       lin("#efe2cf"), lin("#f6efe4"))
    # K3/K4: leche abajo, latte al medio, espresso arriba, espuma fina en la superficie
    # K3/K4 (aprobado con ajuste): café más cálido y paso café→leche suave, sin línea de espuma
    E3, C3, L3, T3 = lin("#6e3616"), lin("#a25e2a"), lin("#c8925c"), lin("#e3c6a2")
    M["latte"] = liquido("latte_capas", [(0.0, LECHE), (0.26, LECHE), (0.40, T3), (0.54, L3),
                                         (0.70, C3), (0.86, E3), (1.0, C3)], tope=NIVEL_LLENO,
                         veta=0.05, vetas=(38.0, 38.0, 9.0))
    # el latte deja entrever (rayos de cámara) el hielo sumergido y el pitillo, como la leche real
    nt = M["latte"].node_tree
    out = nodo(M["latte"], "OUTPUT_MATERIAL")
    bs = nodo(M["latte"], "BSDF_PRINCIPLED")
    lp = nt.nodes.new("ShaderNodeLightPath")
    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = LATTE_TRANSPARENCIA
    mx = nt.nodes.new("ShaderNodeMixShader")
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    # visión directa: rayo de cámara o rayo transmitido (la cámara ve el latte a través de la pared de PET)
    vis = nt.nodes.new("ShaderNodeMath")
    vis.operation = "ADD"
    vis.use_clamp = True
    nt.links.new(lp.outputs["Is Camera Ray"], vis.inputs[0])
    nt.links.new(lp.outputs["Is Transmission Ray"], vis.inputs[1])
    nt.links.new(vis.outputs[0], mul.inputs[0])
    # ventana alrededor del pitillo (solo con pitillo): la pared frontal del latte se aclara a lo largo
    # del eje del pitillo para que se vea el tramo sumergido a través de la leche
    p0, d = eje_pitillo()
    desp, aum = PIT_REFRACCION
    tcv = nt.nodes.new("ShaderNodeTexCoord")
    sp = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tcv.outputs["Object"], sp.inputs[0])

    def mat_(op, a_, b_=None, c_=None):
        n = nt.nodes.new("ShaderNodeMath")
        n.operation = op
        for i, v in enumerate((a_, b_, c_)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                nt.links.new(v, n.inputs[i])
        return n.outputs[0]
    ax = mat_("MULTIPLY_ADD", mat_("SUBTRACT", sp.outputs["Z"], p0.z), d.x / d.z, p0.x + desp)
    ay = mat_("MULTIPLY_ADD", mat_("SUBTRACT", sp.outputs["Z"], p0.z), d.y / d.z, p0.y - 0.004)
    lateral = mat_("ABSOLUTE", mat_("SUBTRACT", sp.outputs["X"], ax))
    banda = mat_("SUBTRACT", 1.0, mat_("DIVIDE", mat_("SUBTRACT", lateral, PIT_R * aum * 0.50), PIT_R * 0.40))
    banda = mat_("MINIMUM", mat_("MAXIMUM", banda, 0.0), 1.0)
    frente = mat_("LESS_THAN", sp.outputs["Y"], ay)
    pit = nt.nodes.new("ShaderNodeValue")
    pit.name = pit.label = "pit_on"
    pit.outputs[0].default_value = 0.0
    ventana = mat_("MULTIPLY", mat_("MULTIPLY", banda, frente), mat_("MULTIPLY", pit.outputs[0], PIT_VENTANA))
    total = mat_("MAXIMUM", mul.outputs[0], mat_("MULTIPLY", ventana, mat_("MINIMUM", mat_("ADD", vis.outputs[0], lp.outputs["Is Shadow Ray"]), 1.0)))
    nt.links.new(total, mx.inputs["Fac"])
    nt.links.new(bs.outputs[0], mx.inputs[1])
    nt.links.new(tr.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], out.inputs["Surface"])
    # K2: mezcla a media altura (leche abajo, café cayendo encima)
    M["mezcla"] = liquido("latte_mezcla", [(0.0, LECHE), (0.18, LECHE), (0.33, LATTE),
                                           (0.45, CAFE), (1.0, CAFE)])
    # espresso: líquido transmisivo con absorción ámbar (bordes rojizos, centro oscuro)
    m, nt, b = material("espresso")
    ajustar(b, color=lin("#e0a070"), rough=0.03, ior=1.34, trans=1.0)
    out = nodo(m, "OUTPUT_MATERIAL")
    ab = nt.nodes.new("ShaderNodeVolumeAbsorption")
    ab.inputs["Color"].default_value = ESPRESSO_ABS
    ab.inputs["Density"].default_value = ESPRESSO_DENS
    nt.links.new(ab.outputs[0], out.inputs["Volume"])
    sombra_suave(m, b, 0.5)
    M["espresso"] = m
    # café de la cinta: opaco y brillante (el espresso transmisivo sale negro en una lámina)
    m, nt, b = material("cinta_cafe")
    ajustar(b, color=lin("#6a3315"), rough=0.08, sss=0.3, sss_escala=0.003, sss_radio=(1.0, 0.45, 0.2),
            ior=1.36, coat=0.3, coat_rough=0.04)
    M["cinta_cafe"] = m
    m, nt, b = material("leche")
    ajustar(b, color=LECHE, rough=0.09, sss=0.8, sss_escala=0.004, sss_radio=(1.0, 0.8, 0.6),
            ior=1.35, coat=0.15, coat_rough=0.05)
    M["leche"] = m

    m, nt, b = material("grano")
    ajustar(b, rough=0.32, coat=0.35, coat_rough=0.18, spec=0.6)
    ru = nt.nodes.new("ShaderNodeTexNoise")
    ru.inputs["Scale"].default_value = 900.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = lin("#3b1c0c")
    ramp.color_ramp.elements[1].color = lin("#6e3a1c")
    nt.links.new(ru.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], b.inputs["Base Color"])
    M["grano"] = m

    # pitillo verde con anillos oscuros (como en cafe5)
    m, nt, b = material("pitillo")
    ajustar(b, rough=0.45, spec=0.4)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    onda = nt.nodes.new("ShaderNodeMath")
    onda.operation = "FRACT"
    esc = nt.nodes.new("ShaderNodeMath")
    esc.operation = "MULTIPLY"
    esc.inputs[1].default_value = 1 / 0.028   # un anillo cada 2,8 cm
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    enum(cr, "interpolation", "EASE")
    cr.elements[0].position, cr.elements[0].color = 0.0, lin("#3f5410")
    cr.elements[1].position, cr.elements[1].color = 0.06, lin("#86a31c")
    e = cr.elements.new(0.94); e.color = lin("#94b024")
    e = cr.elements.new(1.0); e.color = lin("#3f5410")
    nt.links.new(tc.outputs["Object"], sep.inputs[0])
    nt.links.new(sep.outputs["Z"], esc.inputs[0])
    nt.links.new(esc.outputs[0], onda.inputs[0])
    nt.links.new(onda.outputs[0], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], b.inputs["Base Color"])
    M["pitillo"] = m
    # tramo sumergido: el latte opaco le tapa la luz directa, así que lleva algo de emisión propia
    m2 = m.copy()
    m2.name = "pitillo_sumergido"
    nt2 = m2.node_tree
    b2 = nodo(m2, "BSDF_PRINCIPLED")
    rp = next(n for n in nt2.nodes if n.type == "VALTORGB")
    nt2.links.new(rp.outputs["Color"], b2.inputs["Emission Color"])
    b2.inputs["Emission Strength"].default_value = PIT_EMISION
    M["pitillo_sub"] = m2

    m, nt, b = material("sticker")
    ajustar(b, rough=0.38, spec=0.45)
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = textura_sticker()
    tex.interpolation = "Cubic"
    nt.links.new(tex.outputs["Color"], b.inputs["Base Color"])
    nt.links.new(tex.outputs["Alpha"], b.inputs["Alpha"])
    M["sticker"] = m
    return M


def textura_sticker():
    """Sticker troquelado: logo real sobre papel blanco, con el borde siguiendo los adornos."""
    ruta = os.path.join(CRUDO, "sticker.png")
    logo = bpy.data.images.load(LOGO, check_existing=True)
    W, H = 2200, int(2200 * logo.size[1] / logo.size[0])
    logo.scale(W, H)
    px = np.empty(W * H * 4, dtype=np.float32)
    logo.pixels.foreach_get(px)
    px = px.reshape(H, W, 4)
    pad = 60
    img = np.zeros((H + 2 * pad, W + 2 * pad, 4), np.float32)
    img[pad:pad + H, pad:pad + W] = px
    h, w = img.shape[:2]
    a = img[..., 3]
    yy, xx = np.mgrid[0:h, 0:w]
    cx, cy = w * 0.5, h * 0.497
    rx, ry = W * 0.36, H * 0.487
    elipse = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 <= 1.0
    m = (a > 0.25) | elipse
    for _ in range(16):              # dilatar el troquel ~16 px
        n = m.copy()
        n[1:] |= m[:-1]; n[:-1] |= m[1:]; n[:, 1:] |= m[:, :-1]; n[:, :-1] |= m[:, 1:]
        m = n
    f = m.astype(np.float32)
    for _ in range(2):               # antialias del borde
        g = f.copy()
        g[1:-1, 1:-1] = (f[:-2, 1:-1] + f[2:, 1:-1] + f[1:-1, :-2] + f[1:-1, 2:] + 4 * f[1:-1, 1:-1]) / 8
        f = g
    papel = np.array([0xf7 / 255, 0xf4 / 255, 0xee / 255], np.float32)   # valores sRGB, como el logo
    out = np.empty_like(img)
    out[..., :3] = img[..., :3] * a[..., None] + papel * (1 - a[..., None])
    out[..., 3] = f
    im = bpy.data.images.get("sticker_tex") or bpy.data.images.new("sticker_tex", w, h, alpha=True)
    if tuple(im.size) != (w, h):
        im.scale(w, h)
    im.pixels.foreach_set(out.ravel())
    os.makedirs(CRUDO, exist_ok=True)
    im.filepath_raw = ruta
    im.file_format = "PNG"
    im.save()
    im.pack()
    bpy.data.images.remove(logo)
    return im


# --- objetos -----------------------------------------------------------------------------------
def fondo(col, M):
    """Ciclorama crema: piso + curva + pared."""
    bm = bmesh.new()
    perfil = []
    for i in range(0, 12):
        perfil.append((-3.0 + i * 0.3, 0.0))
    rc, y0 = 0.6, 0.5
    for i in range(1, 24):
        a = (i / 24) * (math.pi / 2)
        perfil.append((y0 + rc * math.sin(a), rc * (1 - math.cos(a))))
    for i in range(0, 8):
        perfil.append((y0 + rc, rc + i * 0.3))
    filas = []
    for x in (-3.0, 3.0):
        filas.append([bm.verts.new((x, y, z)) for y, z in perfil])
    for i in range(len(perfil) - 1):
        bm.faces.new((filas[0][i], filas[1][i], filas[1][i + 1], filas[0][i + 1]))
    for f in bm.faces:
        f.smooth = True
    me = bpy.data.meshes.new("fondo")
    bm.to_mesh(me)
    bm.free()
    o = objeto("fondo", me, col)
    me.materials.append(M["fondo"])
    return o


def _forma_hielo(rnd, lado, semilla):
    """Cubo de hielo irregular y algo derretido: caras cortadas por planos al azar, aristas
    muy redondeadas y desiguales, superficie ondulada. Cabe en el mismo hueco que el cubo
    perfecto (el empaquetado del vaso no cambia)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    f = rnd.uniform(0.88, 1.03)
    ex = [lado * f * rnd.uniform(0.90, 1.05) for _ in range(3)]
    bmesh.ops.scale(bm, vec=ex, verts=bm.verts)
    h = max(ex) * 0.5
    for _ in range(rnd.randint(3, 5)):          # esquinas rotas / caras de fractura
        nrm = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized()
        d = h * rnd.uniform(0.86, 1.30)
        bmesh.ops.bisect_plane(bm, geom=list(bm.verts) + list(bm.edges) + list(bm.faces),
                               plane_co=nrm * d, plane_no=nrm, clear_outer=True)
        borde = [e for e in bm.edges if len(e.link_faces) < 2]
        if borde:
            bmesh.ops.holes_fill(bm, edges=borde, sides=64)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=lado * rnd.uniform(0.12, 0.20), segments=3,
                    affect="EDGES", profile=0.5, clamp_overlap=True)
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=2, use_grid_fill=True)
    for _ in range(2):   # derretido: redondea esquinas
        bmesh.ops.smooth_vert(bm, verts=list(bm.verts), factor=0.55,
                              use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()
    o1 = Vector((semilla * 1.7, semilla * 0.31, semilla * 2.3))
    for v in bm.verts:
        p = v.co / lado
        n1 = noise.noise(p * 2.2 + o1)                 # ondulación grande
        n2 = noise.noise(p * 7.0 + o1 * 1.3)           # picado fino
        v.co += v.normal * lado * (0.030 * n1 + 0.0045 * n2)
    bm.normal_update()
    for fc in bm.faces:
        fc.smooth = True
    return bm


def hacer_hielo(nombre, lado, col, M, semilla, padre=None, col_nucleo=None):
    rnd = random.Random(semilla)
    bm = _forma_hielo(rnd, lado, semilla)
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(M["hielo"])
    o = objeto(nombre, me, col, padre)
    # burbujas de aire (un solo objeto hijo por cubo)
    bm = bmesh.new()
    for _ in range(rnd.randint(5, 10)):
        r = lado * rnd.uniform(0.018, 0.05)
        c = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))) * lado * 0.22
        e = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r)
        vs = e["verts"]
        sc = Vector((rnd.uniform(0.8, 1.6), rnd.uniform(0.7, 1.1), rnd.uniform(0.7, 1.1)))
        for v in vs:
            v.co = Vector((v.co.x * sc.x, v.co.y * sc.y, v.co.z * sc.z)) + c
    for _ in range(rnd.randint(1, 3)):       # planos de fractura internos (lámina de aire muy fina)
        e = bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=1.0, radius2=1.0, depth=0.00022)
        r0 = lado * rnd.uniform(0.16, 0.34)
        rot = Euler((rnd.uniform(0, 3.14), rnd.uniform(0, 3.14), rnd.uniform(0, 3.14))).to_matrix()
        c = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))) * lado * 0.18
        for v in e["verts"]:
            ang = math.atan2(v.co.y, v.co.x)
            rr = r0 * (0.7 + 0.3 * math.sin(ang * 3 + rnd.random() * 0.0 + semilla) + 0.1 * math.cos(ang * 5))
            v.co = rot @ Vector((v.co.x * rr, v.co.y * rr, v.co.z)) + c
    for fc in bm.faces:
        fc.smooth = True
    me2 = bpy.data.meshes.new(nombre + "_burb")
    bm.to_mesh(me2)
    bm.free()
    me2.materials.append(M["burbuja"])
    objeto(nombre + "_burb", me2, col_nucleo or col, o)
    return o


def hacer_grano(nombre, col, M, semilla, padre=None):
    rnd = random.Random(semilla)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=24, radius=1.0)
    for v in bm.verts:
        x, y, z = v.co
        if z < 0:
            z *= 0.45                                   # cara plana
            surco = math.exp(-((y - 0.12 * math.sin(x * 2.6)) / 0.11) ** 2)
            z += 0.32 * surco * min(1.0, -v.co.z * 3)  # surco central
        v.co = Vector((x * 0.0082, y * 0.0060, (z + 0.1) * 0.0044))
    for f in bm.faces:
        f.smooth = True
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(M["grano"])
    s = rnd.uniform(0.93, 1.07)
    o = objeto(nombre, me, col, padre)
    o.scale = (s, s * rnd.uniform(0.95, 1.05), s)
    return o


def pared_vaso(nombre):
    perfil = [(0.0, 0.0028), (0.0255, 0.0028), (0.0282, 0.0012), (0.0296, 0.0),
              (0.0312, 0.0004), (0.0322, 0.0030), (0.0330, 0.0085), (0.0338, 0.0102),
              (R_PASO, Z_PASO)]
    n = 40
    for i in range(1, n + 1):
        z = Z_PASO + (ALTO - Z_PASO) * i / n
        perfil.append((radio(z), z))
    return torno(nombre, perfil, segs=160, tapa=False)


def hacer_vaso(clave, col, M):
    s = ESCALAS[clave]
    raiz = objeto("vaso_" + clave, None, col)
    raiz.empty_display_size = 0.05
    raiz.scale = (s, s, s)
    pared = objeto("pared_" + clave, pared_vaso("pared_" + clave), col, raiz)
    pared.data.materials.append(M["pet"])
    sol = pared.modifiers.new("grosor", "SOLIDIFY")
    sol.thickness = 0.00055
    sol.offset = 0.0
    # labio enrollado del borde
    labio_me = torno("labio_" + clave, [(R_TOP - 0.0006, ALTO + 0.0002), (R_TOP + 0.0002, ALTO + 0.0011),
                                        (R_TOP + 0.0011, ALTO + 0.0010), (R_TOP + 0.0014, ALTO + 0.0000),
                                        (R_TOP + 0.0006, ALTO - 0.0006), (R_TOP - 0.0002, ALTO - 0.0002)],
                     segs=160, tapa=False)
    labio = objeto("labio_" + clave, labio_me, col, raiz)
    labio.data.materials.append(M["pet"])
    # sticker
    st = objeto("sticker_" + clave, malla_sticker("sticker_" + clave), col, raiz)
    st.data.materials.append(M["sticker"])
    # pitillo
    hacer_pitillo("pitillo_" + clave, col, M, raiz)
    # hielo dentro del vaso (mismo en todas las poses)
    colh = coleccion("hielo_" + clave, col)
    for i, (p, r) in enumerate(empacar_hielo(semilla={"G": 7, "M": 11, "P": 5}[clave])):
        h = hacer_hielo(f"hielo_{clave}_{i}", 0.0215, colh, M, semilla=100 + i, padre=raiz, col_nucleo=col)
        h.location = p
        h.rotation_euler = r
    return raiz


def malla_sticker(nombre):
    im = bpy.data.images["sticker_tex"]
    ancho = 0.056
    alto = ancho * im.size[1] / im.size[0]
    zc = 0.060
    U, V = 96, 72
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    vs = []
    for j in range(V + 1):
        fila = []
        for i in range(U + 1):
            u, v = i / U, j / V
            z = zc + (v - 0.5) * alto
            r = radio(z) + 0.00045
            phi = -math.pi / 2 + (u - 0.5) * ancho / r
            fila.append((bm.verts.new((r * math.cos(phi), r * math.sin(phi), z)), (u, v)))
        vs.append(fila)
    for j in range(V):
        for i in range(U):
            q = (vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i])
            f = bm.faces.new([a for a, _ in q])
            f.smooth = True
            for loop, (_, c) in zip(f.loops, q):
                loop[uv].uv = c
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    return me


# Pitillo dentro del vaso (coordenadas del vaso G; M y P lo heredan escalado): sube casi vertical,
# con una ligera inclinación hacia la derecha y el fondo, y sale por la boca sin tocar el borde.
PIT_BASE = Vector((0.0, -0.012, 0.006))
PIT_BOCA = Vector((0.030, 0.004))      # (x, y) por donde cruza el plano del borde
PIT_LARGO = 0.205
PIT_R = 0.0034
PIT_REFRACCION = (0.0013, 1.10)         # desplazamiento lateral (m) y aumento bajo el nivel del latte


def eje_pitillo():
    d = Vector((PIT_BOCA.x - PIT_BASE.x, PIT_BOCA.y - PIT_BASE.y, ALTO - PIT_BASE.z)).normalized()
    return PIT_BASE.copy(), d


def hacer_pitillo(nombre, col, M, padre):
    """Tubo verde: el tramo bajo el nivel del latte va algo desplazado y más ancho, como se ve
    un pitillo a través de la pared y del líquido."""
    p0, d = eje_pitillo()
    rot = Vector((0, 0, 1)).rotation_difference(d)
    t_liq = (NIVEL_LLENO - PIT_BASE.z) / d.z
    desp, aum = PIT_REFRACCION
    loc = rot.inverted() @ Vector((desp, 0.0, 0.0))
    loc.z = 0.0
    bm = bmesh.new()
    segs = 48
    for (t0, t1, k, off) in ((0.0, t_liq, aum, loc), (t_liq, PIT_LARGO, 1.0, Vector((0, 0, 0)))):
        anillos = []
        nrings = max(2, int((t1 - t0) / 0.01))
        for i in range(nrings + 1):
            t = t0 + (t1 - t0) * i / nrings
            anillos.append([bm.verts.new(Vector((PIT_R * k * math.cos(2 * math.pi * j / segs),
                                                  PIT_R * k * math.sin(2 * math.pi * j / segs), t)) + off)
                            for j in range(segs)])
        for a_, b_ in zip(anillos, anillos[1:]):
            for j in range(segs):
                fc = bm.faces.new((a_[j], a_[(j + 1) % segs], b_[(j + 1) % segs], b_[j]))
                fc.material_index = 1 if k != 1.0 else 0
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = True
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    o = objeto(nombre, me, col, padre)
    sol = o.modifiers.new("grosor", "SOLIDIFY")
    sol.thickness = 0.0004
    me.materials.append(M["pitillo"])
    me.materials.append(M["pitillo_sub"])
    o.location = p0
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = rot
    return o


def empacar_hielo(semilla, lado=0.0215, ztope=0.12):
    """Cubos dentro del vaso G sin choques, cerca de la pared (sin tocar el líquido contra el
    PET) y la capa de arriba asomando sobre el latte; deja libre el pitillo."""
    rnd = random.Random(semilla)
    p0, d = eje_pitillo()
    h = lado * 0.53
    esquinas = [Vector((sx * h, sy * h, sz * h)) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]

    def cabe(p, rot):
        for c in esquinas:
            q = p + rot @ c
            if q.z < 0.004 or math.hypot(q.x, q.y) > radio(max(q.z, Z_PASO)) - 0.0016:
                return False
        return True

    puestos = []
    z = 0.017
    while z < ztope:
        for _ in range(500):
            ang = rnd.uniform(0, 2 * math.pi)
            # una cara mirando a la pared (inclinada como el cono) + un poco de desorden
            e = (Euler((0, -math.atan((R_TOP - R_PASO) / (ALTO - Z_PASO)), 0)).to_matrix() @
                 Euler((rnd.uniform(-0.12, 0.12), rnd.uniform(-0.12, 0.12), rnd.uniform(-0.25, 0.25))).to_matrix())
            e = (Euler((0, 0, ang)).to_matrix() @ e).to_euler()
            rot = e.to_matrix()
            zz = z + rnd.uniform(-0.002, 0.003)
            lo, hi = 0.0, 0.05            # radio máximo que cabe a este ángulo
            for _ in range(18):
                mid = (lo + hi) / 2
                if cabe(Vector((mid * math.cos(ang), mid * math.sin(ang), zz)), rot):
                    lo = mid
                else:
                    hi = mid
            if lo <= 0:
                continue
            rr = lo * (1.0 if rnd.random() < 0.8 else rnd.uniform(0, 0.6))
            p = Vector((rr * math.cos(ang), rr * math.sin(ang), zz))
            t = (p - p0).dot(d)
            if (p - (p0 + d * t)).length < h * 1.2 + 0.0045:
                continue
            if all((p - q).length > lado * 1.12 for q, _ in puestos):
                puestos.append((p, tuple(e)))
        z += lado * 0.93
    return puestos


def punto_chorro(doble=False):
    """Busca dentro de la boca del vaso G el punto (x, y) donde el chorro baja más hondo
    entre el hielo; devuelve ((x, y), z donde toca el primer cubo o el fondo).
    doble=True: busca el centro (x, y) para DOS hilos separados SEP_BOQUILLA a cada lado en x
    (K0 y K1); la z devuelta es la suma de las alturas donde tocan (menor = más hondo)."""
    cubos = [o for o in bpy.data.collections["hielo_G"].objects]
    p0, d = eje_pitillo()
    mejor = None
    for i in range(-10, 11):
        for j in range(-10, 11):
            x, y = i * 0.002, j * 0.002
            if math.hypot(x, y) > 0.022:
                continue
            q = Vector((x, y, 0.1))
            t = (q - p0).dot(d)
            if (q - (p0 + d * t)).length < 0.012:
                continue
            if doble:
                if math.hypot(abs(x) + SEP_BOQUILLA, y) > 0.030:
                    continue
                ztope = 0.0
                ok = True
                for sx in (-1, 1):
                    qq = Vector((x + sx * SEP_BOQUILLA, y, 0.1))
                    tt = (qq - p0).dot(d)
                    if (qq - (p0 + d * tt)).length < 0.012:
                        ok = False
                    ztope += _ztope_en(x + sx * SEP_BOQUILLA, y)
                if not ok:
                    continue
            else:
                ztope = 0.016
                for c in cubos:
                    loc = c.matrix_local.inverted() @ Vector((x, y, c.location.z))
                    if abs(loc.x) < 0.0125 and abs(loc.y) < 0.0125:
                        ztope = max(ztope, c.location.z + 0.0115)
            if mejor is None or ztope < mejor[1] - 1e-4 or (abs(ztope - mejor[1]) < 1e-4 and x < mejor[0][0]):
                mejor = ((x, y), ztope)
    return mejor


def liquido(nombre, nivel, mat, col, raiz, clave):
    """Volumen interior del vaso hasta 'nivel' (z, escala G), con huecos donde está el hielo."""
    g = 0.0003
    perfil = [(0.0, 0.0035), (0.0252 - g, 0.0035), (0.0300 - g, 0.0018), (0.0316 - g, 0.0035),
              (0.0326 - g, 0.0085), (0.0334 - g, 0.0102)]
    n = 30
    for i in range(0, n + 1):
        z = Z_PASO + (nivel - Z_PASO) * i / n
        perfil.append((radio(z) - 0.0009, z))
    perfil.append((0.0, nivel))
    me = torno(nombre, perfil, segs=160, tapa=False)
    o = objeto(nombre, me, col, raiz)
    me.materials.append(mat)
    # huecos del hielo (solver MANIFOLD: el EXACT tumbó Blender 5.3 dos veces)
    b = o.modifiers.new("hielo", "BOOLEAN")
    enum(b, "operation", "DIFFERENCE")
    enum(b, "operand_type", "COLLECTION")
    b.collection = bpy.data.collections["hielo_" + clave]
    enum(b, "solver", "MANIFOLD", "FLOAT")
    return o


def curva(nombre, puntos, radios, col, mat, perfil=None, profundidad=0.0, inclinaciones=None):
    cu = bpy.data.curves.new(nombre, "CURVE")
    cu.dimensions = "3D"
    sp = cu.splines.new("POLY")
    sp.points.add(len(puntos) - 1)
    for i, p in enumerate(puntos):
        sp.points[i].co = (p[0], p[1], p[2], 1.0)
        sp.points[i].radius = radios[i]
        if inclinaciones:
            sp.points[i].tilt = inclinaciones[i]
    sp.use_smooth = True
    if perfil is not None:
        enum(cu, "bevel_mode", "OBJECT")
        cu.bevel_object = perfil
        cu.use_fill_caps = True
    else:
        cu.bevel_depth = profundidad
        cu.bevel_resolution = 8
        cu.use_fill_caps = True
    enum(cu, "twist_mode", "MINIMUM")
    o = objeto(nombre, cu, col)
    cu.materials.append(mat)
    return o


def perfil_cinta(nombre, ancho, grosor, col):
    """Sección de la cinta: lente redondeada (más ancha que gruesa)."""
    cu = bpy.data.curves.new(nombre, "CURVE")
    cu.dimensions = "2D"
    sp = cu.splines.new("POLY")
    n = 48
    sp.points.add(n - 1)
    for i in range(n):
        a = 2 * math.pi * i / n
        x = math.cos(a) * ancho / 2
        y = math.sin(a) * grosor / 2 * (1 - 0.35 * math.cos(a) ** 2)
        sp.points[i].co = (x, y, 0, 1)
    sp.use_cyclic_u = True
    o = objeto(nombre, cu, col)
    o.hide_render = True
    o.hide_viewport = True
    return o


# --- máquina de espresso (K0) -----------------------------------------------------------------
# Nuova Simonelli Appia Life, 2 grupos, negra. Proporciones de las fichas oficiales/de tienda
# (≈ 784 ancho × 545 fondo × 498 alto mm). Sin logos ni textos. Coordenadas locales: x a lo
# ancho (centro de la máquina), y hacia atrás (el frente mira a -y), z = 0 en la rejilla de la
# bandeja (donde apoya el vaso). El eje de cada grupo está en y = 0.
MAQ_ANCHO, MAQ_GRUPO_X = 0.392, 0.115        # semiancho y separación del eje de cada grupo
MAQ_BANDA_Y, MAQ_COL_Y = -0.012, -0.045      # frente de la banda superior y de las columnas
MAQ_ESPEJO_X, MAQ_ESPEJO_Z0, MAQ_ESPEJO_Z1 = 0.332, 0.02, 0.325
MAQ_Z_SUELO = -0.11                          # el piso queda 11 cm bajo la rejilla en K0
SEP_BOQUILLA = 0.0105                       # cada boquilla a este lado del centro del portafiltro (2 hilos)
MAQ_Z_BOQUILLA = 0.153                       # punta de las boquillas del portafiltro


def materiales_maquina():
    M = {}

    def met(nombre, color, rough, metal=1.0, **kw):
        m, nt, b = material(nombre)
        ajustar(b, color=color, rough=rough, **kw)
        b.inputs["Metallic"].default_value = metal
        return m, nt, b

    m, nt, b = material("maq_negro")                 # carrocería negra satinada
    ajustar(b, color=(0.010, 0.010, 0.011, 1), rough=0.40, spec=0.22, coat=0.15, coat_rough=0.10)
    M["negro"] = m
    m, nt, b = material("maq_negro_brillo")          # columnas y banda: negro lacado
    ajustar(b, color=(0.006, 0.006, 0.007, 1), rough=0.12, spec=0.5, coat=0.6, coat_rough=0.05)
    M["negro_brillo"] = m
    m, nt, b = met("maq_espejo", (0.30, 0.30, 0.31, 1), 0.20)   # acero pulido espejo
    M["espejo"] = m
    m, nt, b = material("maq_vidrio_negro")          # carátulas de botonera
    ajustar(b, color=(0.004, 0.004, 0.005, 1), rough=0.06, coat=1.0, coat_rough=0.03)
    M["vidrio"] = m
    m, nt, b = material("maq_goma")                  # mangos, perillas, botones
    ajustar(b, color=(0.02, 0.02, 0.022, 1), rough=0.45, spec=0.4)
    M["goma"] = m
    m, nt, b = met("maq_acero", (0.64, 0.645, 0.65, 1), 0.34)   # acero cepillado
    ruido = nt.nodes.new("ShaderNodeTexNoise")
    ruido.inputs["Scale"].default_value = 900.0
    ruido.inputs["Detail"].default_value = 2.0
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1.0, 0.04, 1.0)   # estiras el ruido: vetas horizontales
    tc = nt.nodes.new("ShaderNodeTexCoord")
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], ruido.inputs["Vector"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.12
    bump.inputs["Distance"].default_value = 0.0002
    nt.links.new(ruido.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    M["acero"] = m
    m, nt, b = met("maq_cromo", (0.88, 0.88, 0.89, 1), 0.07)    # cromo pulido
    M["cromo"] = m
    m, nt, b = met("maq_reja", (0.30, 0.30, 0.31, 1), 0.38)     # barras de la rejilla
    M["reja"] = m
    m, nt, b = material("maq_fondo_bandeja")
    ajustar(b, color=(0.015, 0.015, 0.016, 1), rough=0.6)
    M["bandeja"] = m
    m, nt, b = material("maq_esfera")                # esfera de manómetro
    ajustar(b, color=(0.82, 0.82, 0.80, 1), rough=0.35)
    M["esfera"] = m
    m, nt, b = material("maq_led")                   # puntos luminosos de la botonera
    ajustar(b, color=(0.7, 0.85, 1.0, 1), rough=0.3)
    b.inputs["Emission Color"].default_value = (0.65, 0.82, 1.0, 1)
    b.inputs["Emission Strength"].default_value = 6.0
    M["led"] = m
    m, nt, b = material("maq_aguja")
    ajustar(b, color=(0.01, 0.01, 0.01, 1), rough=0.5)
    M["aguja"] = m
    return M


def _caja(nombre, dim, centro, mat, col, padre, bisel=0.004, seg=3):
    """Caja con aristas biseladas (normales endurecidas: caras planas limpias)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= dim[0]
        v.co.y *= dim[1]
        v.co.z *= dim[2]
    for f in bm.faces:
        f.smooth = True
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    o = objeto(nombre, me, col, padre)
    o.location = centro
    me.materials.append(mat)
    if bisel > 0:
        b = o.modifiers.new("bisel", "BEVEL")
        b.width = min(bisel, min(dim) * 0.45)
        b.segments = seg
        b.harden_normals = True
    return o


def _torno_obj(nombre, perfil, mat, col, padre, loc=(0, 0, 0), rot=(0, 0, 0), segs=64):
    o = objeto(nombre, torno(nombre, perfil, segs=segs), col, padre)
    o.data.materials.append(mat)
    o.location, o.rotation_euler = loc, rot
    return o


def _tubo(nombre, pts, radio_, mat, col, padre):
    o = curva(nombre, pts, [1.0] * len(pts), col, mat, profundidad=radio_)
    o.parent = padre
    return o


def hacer_grupo(lado, M, col, raiz):
    """Cabezal de grupo + portafiltro (mango negro, cesta cromada, boquilla doble)."""
    s = -1 if lado == "izq" else 1
    gx = s * MAQ_GRUPO_X
    eje = objeto("grupo_" + lado, None, col, raiz)
    eje.location = (gx, 0.0, 0.0)
    # cabezal: brida de acero, junta negra y ducha
    _torno_obj("cabezal_" + lado, [(0.0, 0.262), (0.040, 0.262), (0.0445, 0.2575), (0.0445, 0.226),
                                   (0.0405, 0.2185), (0.0405, 0.2145), (0.0, 0.2145)],
               M["acero"], col, eje, segs=96)
    _torno_obj("junta_" + lado, [(0.0, 0.2145), (0.0385, 0.2145), (0.0385, 0.2075), (0.0, 0.2075)],
               M["goma"], col, eje, segs=96)
    _torno_obj("collar_" + lado, [(0.0, 0.272), (0.0475, 0.272), (0.0475, 0.262), (0.0, 0.262)],
               M["cromo"], col, eje, segs=96)
    # cuello: sube del cabezal a la banda superior y se hunde en el espejo
    _torno_obj("cuello_vert_" + lado, [(0.0, 0.272), (0.034, 0.272), (0.034, 0.335), (0.0, 0.335)],
               M["cromo"], col, eje, segs=64)
    _torno_obj("cuello_atras_" + lado, [(0.0, 0.0), (0.030, 0.0), (0.030, 0.16), (0.0, 0.16)],
               M["cromo"], col, eje, loc=(0.0, 0.0, 0.2415), rot=(math.radians(-90), 0, 0), segs=48)
    # portafiltro (gira alrededor del eje: mango hacia delante, abierto hacia afuera)
    pf = objeto("portafiltro_" + lado, None, col, eje)
    pf.rotation_euler = (0, 0, math.radians(-s * 20))
    _torno_obj("cesta_" + lado, [(0.0, 0.1705), (0.0215, 0.1705), (0.0345, 0.1775), (0.0372, 0.1845),
                                 (0.0372, 0.2015), (0.0392, 0.2035), (0.0392, 0.2075), (0.0, 0.2075)],
               M["cromo"], col, pf, segs=96)
    _torno_obj("anillo_" + lado, [(0.0372, 0.1925), (0.0382, 0.1925), (0.0382, 0.1985), (0.0372, 0.1985)],
               M["negro"], col, pf, segs=96)
    for i, sx in enumerate((-1, 1)):
        _torno_obj(f"pico_{lado}_{i}", [(0.0, MAQ_Z_BOQUILLA), (0.0030, MAQ_Z_BOQUILLA), (0.0046, MAQ_Z_BOQUILLA + 0.003),
                                        (0.0060, 0.1715), (0.0, 0.1715)],
                   M["cromo"], col, pf, loc=(sx * 0.0105, 0.0, 0.0), segs=24)
    h = objeto("mango_" + lado, None, col, pf)
    h.location = (0.0, -0.036, 0.1905)
    h.rotation_euler = (math.radians(90 - 4), 0, 0)      # +z local -> -y (frente)
    _torno_obj("cuello_" + lado, [(0.0, 0.0), (0.0105, 0.0), (0.0095, 0.050), (0.0, 0.050)],
               M["cromo"], col, h, segs=32)
    _torno_obj("empunadura_" + lado, [(0.0, 0.046), (0.0100, 0.046), (0.0150, 0.056), (0.0158, 0.090),
                                      (0.0148, 0.150), (0.0120, 0.172), (0.0070, 0.180), (0.0, 0.182)],
               M["goma"], col, h, segs=48)
    return eje


def hacer_botonera(x, ancho, nbot, M, col, raiz, nombre):
    """Barra de botonera en la banda negra superior: carátula de vidrio y botones con luz."""
    zc, yf = 0.357, MAQ_BANDA_Y
    _caja("caratula_" + nombre, (ancho, 0.006, 0.036), (x, yf - 0.003, zc), M["vidrio"], col, raiz, bisel=0.003)
    paso = min(0.0215, (ancho - 0.02) / max(nbot - 1, 1))
    for k in range(nbot):
        bx = x + (k - (nbot - 1) / 2) * paso
        _torno_obj(f"boton_{nombre}_{k}", [(0.0, 0.0), (0.0072, 0.0), (0.0072, 0.0016), (0.0060, 0.0024), (0.0, 0.0024)],
                   M["goma"], col, raiz, loc=(bx, yf - 0.0062, zc - 0.002), rot=(math.radians(90), 0, 0), segs=24)
        _torno_obj(f"led_{nombre}_{k}", [(0.0, 0.0), (0.0042, 0.0), (0.0042, 0.0009), (0.0, 0.0009)],
                   M["led"], col, raiz, loc=(bx, yf - 0.0090, zc - 0.002), rot=(math.radians(90), 0, 0), segs=16)


def hacer_manometro(x, z, M, col, raiz):
    """Manómetro redondo sobre el espejo (abajo a la izquierda), orientado según la curva."""
    y = _y_espejo(x, z) + 0.004
    pend = (_y_espejo(x + 0.005, z) - _y_espejo(x - 0.005, z)) / 0.01
    phi = math.atan(pend)
    rot = (math.radians(90), 0, phi)
    p0 = Vector((x, y, z))
    d = Vector((math.sin(phi), -math.cos(phi), 0.0))      # hacia donde mira el manómetro
    _torno_obj("manometro_base", [(0.0, 0.0), (0.0300, 0.0), (0.0300, 0.0120), (0.0, 0.0120)],
               M["negro_brillo"], col, raiz, loc=p0, rot=rot, segs=64)
    _torno_obj("manometro_aro", [(0.0300, 0.0120), (0.0300, 0.0190), (0.0272, 0.0205), (0.0245, 0.0190),
                                 (0.0245, 0.0150), (0.0300, 0.0120)],
               M["cromo"], col, raiz, loc=p0, rot=rot, segs=64)
    _torno_obj("manometro_esfera", [(0.0, 0.0137), (0.0250, 0.0137), (0.0250, 0.0148), (0.0, 0.0148)],
               M["esfera"], col, raiz, loc=p0, rot=rot, segs=64)
    _caja("manometro_aguja", (0.0018, 0.0008, 0.020), p0 + d * 0.0156 + Vector((0.0, 0.0, 0.006)),
          M["aguja"], col, raiz, bisel=0).rotation_euler = (0, math.radians(35), phi)


def hacer_vaporizador(lado, M, col, raiz):
    """Lanza de vapor que sale de la columna lateral negra."""
    s = -1 if lado == "izq" else 1
    x = s * (MAQ_ANCHO - 0.030)
    yf = MAQ_COL_Y
    _torno_obj("perilla_" + lado, [(0.0, 0.0), (0.0165, 0.0), (0.0165, 0.004), (0.0140, 0.016), (0.0115, 0.022),
                                   (0.0, 0.022)],
               M["goma"], col, raiz, loc=(x, yf - 0.002, 0.255), rot=(math.radians(90), 0, 0), segs=48)
    _torno_obj("rosca_" + lado, [(0.0, 0.0), (0.0205, 0.0), (0.0205, 0.0045), (0.0, 0.0045)],
               M["cromo"], col, raiz, loc=(x, yf, 0.255), rot=(math.radians(90), 0, 0), segs=48)
    pts = [(x, yf - 0.004, 0.205), (x, yf - 0.018, 0.200), (x - s * 0.002, yf - 0.034, 0.158),
           (x - s * 0.006, yf - 0.060, 0.098), (x - s * 0.008, yf - 0.082, 0.058), (x - s * 0.008, yf - 0.092, 0.036)]
    _tubo("lanza_" + lado, pts, 0.0048, M["cromo"], col, raiz)
    pts2 = [(x, yf - 0.022, 0.186), (x - s * 0.002, yf - 0.034, 0.158), (x - s * 0.004, yf - 0.052, 0.116)]
    _tubo("lanza_manga_" + lado, pts2, 0.0085, M["goma"], col, raiz)


def _y_espejo(x, z):
    """Profundidad (y) del espejo cóncavo en (x, z): más al fondo en el centro, más adelante en los extremos."""
    u = max(-1.0, min(1.0, x / MAQ_ESPEJO_X))
    v = max(0.0, min(1.0, (z - MAQ_ESPEJO_Z0) / (MAQ_ESPEJO_Z1 - MAQ_ESPEJO_Z0)))
    return 0.115 - 0.095 * u * u - 0.035 * (1 - v) ** 3


def hacer_espejo(mat, col, raiz):
    """Superficie central de acero pulido espejo, cóncava, que abraza los dos grupos."""
    bm = bmesh.new()
    nu, nv = 96, 28
    filas = []
    for j in range(nv + 1):
        z = MAQ_ESPEJO_Z0 + (MAQ_ESPEJO_Z1 - MAQ_ESPEJO_Z0) * j / nv
        filas.append([bm.verts.new((MAQ_ESPEJO_X * (2 * i / nu - 1), _y_espejo(MAQ_ESPEJO_X * (2 * i / nu - 1), z), z))
                      for i in range(nu + 1)])
    for j in range(nv):
        for i in range(nu):
            bm.faces.new((filas[j][i], filas[j][i + 1], filas[j + 1][i + 1], filas[j + 1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.normal_flip() if f.normal.y > 0 else None
        f.smooth = True
    me = bpy.data.meshes.new("espejo")
    bm.to_mesh(me)
    bm.free()
    o = objeto("espejo", me, col, raiz)
    me.materials.append(mat)
    return o


def hacer_maquina(col):
    """Construye la máquina (oculta): raíz 'maquina' con todo colgando de ella. Silueta de la
    Appia Life negra: columnas laterales negras, banda superior con tres botoneras, frente central
    de acero espejo, manómetro abajo a la izquierda, base negra redondeada con bandeja de rejilla."""
    M = materiales_maquina()
    raiz = objeto("maquina", None, col)
    raiz.empty_display_size = 0.1
    A, prof = MAQ_ANCHO, 0.50
    zt = 0.39
    # cuerpo trasero (detrás del espejo) y base redondeada
    _caja("cuerpo", (2 * A - 0.10, prof - 0.118, zt + 0.03), ( 0, (0.118 + prof) / 2, (zt - 0.03) / 2), M["negro"], col, raiz, bisel=0.01)
    _caja("base", (2 * A, prof + 0.195, 0.078), (0, (prof - 0.195) / 2, -0.066), M["negro"], col, raiz, bisel=0.03, seg=8)
    for sx in (-1, 1):
        for sy in (-0.12, 0.42):
            _torno_obj(f"pie_{sx}_{sy}", [(0.0, MAQ_Z_SUELO), (0.020, MAQ_Z_SUELO), (0.020, MAQ_Z_SUELO + 0.012),
                                          (0.0, MAQ_Z_SUELO + 0.012)], M["goma"], col, raiz, loc=(sx * 0.33, sy, 0))
    # columnas laterales: negras, brillantes, redondeadas (cápsula alta)
    for s in (-1, 1):
        c = _caja(f"columna_{s}", (0.060, prof + 0.045, zt + 0.03), (s * (A - 0.030), (prof - 0.045) / 2, (zt - 0.03) / 2),
                  M["negro_brillo"], col, raiz, bisel=0.026, seg=8)
    # banda negra superior de lado a lado
    _caja("banda", (2 * A - 0.09, prof + MAQ_BANDA_Y, 0.068), (0, (prof + MAQ_BANDA_Y) / 2 - 0.0, zt - 0.034 + 0.0), M["negro_brillo"], col, raiz, bisel=0.012, seg=5)
    # tres botoneras (una sobre cada grupo y una pequeña al costado izquierdo)
    hacer_botonera(-MAQ_GRUPO_X, 0.150, 6, M, col, raiz, "izq")
    hacer_botonera(MAQ_GRUPO_X, 0.150, 6, M, col, raiz, "der")
    hacer_botonera(-0.255, 0.052, 2, M, col, raiz, "lado")
    # espejo + manómetro + agua caliente
    hacer_espejo(M["espejo"], col, raiz)
    hacer_manometro(-0.250, 0.075, M, col, raiz)
    xa = -0.250
    ya = _y_espejo(xa, 0.2)
    _torno_obj("agua_base", [(0.0, 0.0), (0.011, 0.0), (0.011, 0.006), (0.0, 0.006)], M["cromo"], col, raiz,
               loc=(xa, ya - 0.004, 0.205), rot=(math.radians(90), 0, 0), segs=32)
    _tubo("agua_caliente", [(xa, ya - 0.008, 0.205), (xa, ya - 0.030, 0.205), (xa, ya - 0.048, 0.190),
                            (xa, ya - 0.054, 0.166), (xa, ya - 0.054, 0.146)], 0.0050, M["cromo"], col, raiz)
    for nombre, x in (("izq", -MAQ_GRUPO_X), ("der", MAQ_GRUPO_X)):
        hacer_grupo(nombre, M, col, raiz)
    for lado in ("izq", "der"):
        hacer_vaporizador(lado, M, col, raiz)
    # bandeja de goteo: casco de acero entre columnas, fondo oscuro y rejilla de barras
    xb = MAQ_ESPEJO_X
    yb0, yb1 = -0.175, 0.090
    _caja("bandeja_casco", (2 * xb, yb1 - yb0, 0.028), (0, (yb0 + yb1) / 2, -0.018), M["acero"], col, raiz, bisel=0.004)
    _caja("bandeja_fondo", (2 * xb - 0.03, yb1 - yb0 - 0.02, 0.002), (0, (yb0 + yb1) / 2, -0.0105), M["bandeja"], col, raiz, bisel=0)
    for nombre, dim, c in (("bandeja_borde_f", (2 * xb, 0.010, 0.014), (0, yb0 + 0.005, -0.005)),
                           ("bandeja_borde_l", (0.010, yb1 - yb0, 0.014), (-xb + 0.005, (yb0 + yb1) / 2, -0.005)),
                           ("bandeja_borde_r", (0.010, yb1 - yb0, 0.014), (xb - 0.005, (yb0 + yb1) / 2, -0.005))):
        _caja(nombre, dim, c, M["acero"], col, raiz, bisel=0.002)
    bm = bmesh.new()
    paso, ancho = 0.0105, 0.0062
    n = int((2 * xb - 0.03) / paso)
    for i in range(n):
        x = -xb + 0.015 + i * paso + paso / 2
        y0, y1 = yb0 + 0.012, yb1 - 0.002
        z0, z1 = -0.0075, 0.0
        vs = [bm.verts.new((x + sx * ancho / 2, y, z)) for y in (y0, y1) for z in (z0, z1) for sx in (-1, 1)]
        for q in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
            bm.faces.new([vs[k] for k in q])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("rejilla")
    bm.to_mesh(me)
    bm.free()
    rej = objeto("rejilla", me, col, raiz)
    me.materials.append(M["reja"])
    return raiz


def luces_k0(col, maq):
    """Cajas de luz solo para la máquina (enlazadas a su colección): dan degradados a la
    carrocería negra y brillo al acero sin tocar la luz del vaso."""
    def area(nombre, pos, mira, w, h, energia, color=(1.0, 0.98, 0.95)):
        l = bpy.data.lights.new(nombre, "AREA")
        enum(l, "shape", "RECTANGLE")
        l.size, l.size_y = w, h
        l.energy = energia
        l.color = color
        o = objeto(nombre, l, col)
        o.location = pos
        o.rotation_euler = (Vector(mira) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
        o.light_linking.receiver_collection = maq
        return o
    # pantalla crema grande detrás de la cámara: solo se ve en el reflejo del acero espejo
    bm = bmesh.new()
    for (x, z) in ((-1.6, -0.2), (1.8, -0.2), (1.8, 1.3), (-1.6, 1.3)):
        bm.verts.new((x, -2.2, z))
    bm.faces.new(list(bm.verts))
    me = bpy.data.meshes.new("k0_pantalla")
    bm.to_mesh(me)
    bm.free()
    pan = objeto("k0_pantalla", me, col)
    m, nt, b = material("k0_pantalla")
    ajustar(b, color=(0, 0, 0, 1))
    b.inputs["Emission Color"].default_value = lin(CREMA)
    b.inputs["Emission Strength"].default_value = 0.45
    me.materials.append(m)
    area("k0_caja_frontal", (-0.35, -1.4, 0.85), (0.18, 0.0, 0.15), 1.6, 0.9, 40.0)
    area("k0_caja_derecha", (1.2, -0.9, 0.35), (0.18, 0.0, 0.15), 0.35, 1.1, 25.0)
    area("k0_filo_superior", (0.18, 0.3, 1.0), (0.18, 0.0, 0.2), 1.3, 0.35, 20.0)


def _ztope_en(x, y):
    """Altura donde el chorro toca el primer cubo de hielo (o el fondo) en (x, y) del vaso G."""
    z = 0.016
    for c in bpy.data.collections["hielo_G"].objects:
        loc = c.matrix_local.inverted() @ Vector((x, y, c.location.z))
        if abs(loc.x) < 0.0125 and abs(loc.y) < 0.0125:
            z = max(z, c.location.z + 0.0115)
    return z


# --- escena -----------------------------------------------------------------------------------
def limpiar():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for c in list(bpy.data.collections):
        bpy.data.collections.remove(c)
    for bloque in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.lights,
                   bpy.data.cameras, bpy.data.images, bpy.data.worlds):
        for d in list(bloque):
            bloque.remove(d)


def luces(col, producto):
    """Luces de producto (enlazadas solo al vaso y lo que flota) + cenital suave para las
    sombras de contacto en el fondo. El fondo se ilumina sobre todo por su emisión."""
    def area(nombre, pos, mira, w, h, energia, color=(1, 0.97, 0.93), solo_producto=True):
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
    blanco = (1.0, 0.99, 0.97)
    area("luz_principal", (-0.8, -0.62, 0.42), (0, 0, 0.08), 0.9, 0.9, LUZ["principal"], blanco)
    area("luz_relleno", (0.95, -0.55, 0.35), (0, 0, 0.07), 1.2, 1.0, LUZ["relleno"], blanco)
    # tiras traseras: filos brillantes en el PET y el hielo
    area("tira_izq", (-0.42, 0.42, 0.22), (0, 0, 0.08), 0.06, 0.6, LUZ["tira"], blanco)
    area("tira_der", (0.42, 0.42, 0.22), (0, 0, 0.08), 0.06, 0.6, LUZ["tira"], blanco)
    area("luz_cenital", (0.0, -0.05, 0.9), (0, 0, 0.0), 0.8, 0.8, LUZ["cenital"], blanco,
         solo_producto=False)


def camara(col):
    c = bpy.data.cameras.new("camara")
    c.lens = 70
    c.sensor_width = 36
    c.dof.use_dof = True
    c.dof.aperture_fstop = 7.0
    o = objeto("camara", c, col)
    bpy.context.scene.camera = o
    encuadrar(1)
    return o


def encuadrar(n, vertical=False):
    o = bpy.data.objects["camara"]
    c = o.data
    if n == 0:
        # K0: plano abierto con la máquina; la cámara baja y se acerca hasta el encuadre de K1
        dist, alto_mira, lens, mx = (1.42, 0.135, 50, 0.085) if K0_ANCHO else (1.02, 0.145, 70, K0_MIRA_X)
        mira = Vector((mx, 0, alto_mira))
        elev = math.radians(9.0)
        o.location = mira + Vector((0, -math.cos(elev), math.sin(elev))) * dist
        o.rotation_euler = (mira - o.location).to_track_quat("-Z", "Y").to_euler()
        c.lens = lens
        c.dof.focus_distance = (Vector((0, 0, 0.12)) - o.location).length
        return
    if vertical:
        dist, alto_mira, lens = (0.86, 0.118, 70) if n < 4 else (1.45, 0.10, 70)
    else:
        dist, alto_mira, lens = (0.78, 0.090, 70) if n < 4 else (0.98, 0.080, 70)
    mira = Vector((0, 0, alto_mira))
    elev = math.radians(6.5)
    o.location = mira + Vector((0, -math.cos(elev), math.sin(elev))) * dist
    o.rotation_euler = (mira - o.location).to_track_quat("-Z", "Y").to_euler()
    c.lens = lens
    c.dof.focus_distance = (Vector((0, -0.04, 0.07)) - o.location).length


def render_ajustes():
    sc = bpy.context.scene
    try:
        sc.render.engine = "CYCLES"
    except TypeError as e:
        print(e)
    cy = sc.cycles
    enum(cy, "device", "GPU")
    cy.samples = 160
    cy.use_adaptive_sampling = True
    cy.adaptive_threshold = 0.015
    cy.use_denoising = True
    enum(cy, "denoiser", "OPENIMAGEDENOISE")
    cy.max_bounces = 24
    cy.transmission_bounces = 24
    cy.transparent_max_bounces = 16
    cy.glossy_bounces = 8
    cy.diffuse_bounces = 4
    cy.volume_bounces = 2
    # cáusticas activas: sin ellas la luz del fondo no atraviesa el PET y el latte se ve gris
    cy.caustics_reflective = True
    cy.caustics_refractive = True
    cy.blur_glossy = 0.5
    sc.render.resolution_x, sc.render.resolution_y = 1920, 1080
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = False
    enum(sc.render.image_settings, "file_format", "PNG")
    enum(sc.render.image_settings, "color_mode", "RGB")
    enum(sc.render.image_settings, "color_depth", "8")
    # Standard: el crema sale tal cual (AgX lo desaturaba hacia gris)
    enum(sc.view_settings, "view_transform", "Standard")
    enum(sc.view_settings, "look", "None")
    sc.view_settings.exposure = 0.0
    w = bpy.data.worlds.new("mundo")
    w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (0.8, 0.78, 0.75, 1)
    bg.inputs["Strength"].default_value = 0.06
    sc.world = w


def construir_escena():
    limpiar()
    render_ajustes()
    raiz = coleccion("LATTE")
    est = coleccion("estudio", raiz)
    M = materiales()
    fondo(est, M)
    luces(est, coleccion("producto", raiz))
    camara(est)
    prod = bpy.data.collections["producto"]
    vasos = coleccion("vasos", prod)
    for clave in ("G", "M", "P"):
        hacer_vaso(clave, vasos, M)
    coleccion("POSE", prod)
    hacer_maquina(coleccion("maquina", raiz))
    luces_k0(coleccion("luces_k0", raiz), bpy.data.collections["maquina"])
    pose_k(1)
    return "ok"


def _mostrar_vaso(clave, si, x=0.0):
    raiz = bpy.data.objects["vaso_" + clave]
    raiz.location.x = x
    for o in [raiz] + list(raiz.children_recursive):
        o.hide_render = not si
        o.hide_viewport = not si


def _limpiar_pose():
    col = bpy.data.collections["POSE"]
    for o in list(col.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for bloque in (bpy.data.meshes, bpy.data.curves):
        for d in list(bloque):
            if d.users == 0:
                bloque.remove(d)
    return col


def _flotantes(col, M, hielos, granos):
    for i, (p, r) in enumerate(hielos):
        h = hacer_hielo(f"hielo_suelto_{i}", 0.0215, col, M, semilla=300 + i)
        h.location, h.rotation_euler = p, r
    for i, (p, r) in enumerate(granos):
        g = hacer_grano(f"grano_{i}", col, M, semilla=500 + i)
        g.location, g.rotation_euler = p, r


def _suave(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def camino_cinta(t, destino=None):
    """Centro de la cinta: baja desde arriba (fuera de cuadro), da ~1,4 vueltas alrededor del
    vaso sobre el borde y entra por la boca hasta el hueco entre el hielo."""
    vueltas = 1.75
    a = math.radians(215) + 2 * math.pi * vueltas * t
    R = 0.09 - 0.068 * _suave((t - 0.68) / 0.2) - 0.05 * _suave(-t / 0.35)
    z = 0.235 + 0.55 * max(0.0, -t) - 0.083 * min(t / 0.7, 1.0) - 0.006 * _suave((t - 0.7) / 0.18)
    p = Vector((R * math.cos(a), R * math.sin(a), z))
    if destino is not None:   # tramo final: baja hasta el hueco entre el hielo
        k = _suave((t - 0.84) / 0.16)
        p = p.lerp(Vector((destino[0][0], destino[0][1], destino[1] + 0.003)), k)
    return p


def cinta_doble(col, M, N=560):
    """Dos cintas (café y leche) lado a lado que se tuercen entre sí a lo largo del camino."""
    destino = punto_chorro()
    t0 = -0.35                     # tramo de entrada: sube y sale de cuadro (también en vertical)
    tt = [t0 + (1 - t0) * i / N for i in range(N + 1)]
    cs = [camino_cinta(t, destino) for t in tt]
    ts = [(cs[min(i + 1, N)] - cs[max(i - 1, 0)]).normalized() for i in range(N + 1)]
    # marco por transporte paralelo
    n0 = Vector((0, 0, 1)).cross(ts[0]).normalized()
    ns_ = [n0]
    for i in range(1, N + 1):
        n = ns_[-1] - ts[i] * ns_[-1].dot(ts[i])
        ns_.append(n.normalized())
    giros = 3.0
    seg = 28
    for lado, nombre, mat in ((1, "cinta_cafe", M["cinta_cafe"]), (-1, "cinta_leche", M["leche"])):
        bm = bmesh.new()
        anillos = []
        for i in range(N + 1):
            t = tt[i]
            T, Nn = ts[i], ns_[i]
            B = T.cross(Nn)
            phi = 2 * math.pi * giros * t + 0.4
            u = Nn * math.cos(phi) + B * math.sin(phi)      # dirección del ancho
            v = T.cross(u)                                   # dirección del grosor
            ancho = 0.0118 * (1 - 0.5 * _suave((t - 0.78) / 0.22)) * (1 + 0.12 * math.sin(t * 17 + lado))
            grosor = 0.0026 * (1 - 0.3 * _suave((t - 0.78) / 0.22))
            centro = cs[i] + u * lado * (ancho * 0.5 + 0.0004)
            anillo = []
            for k in range(seg):
                a = 2 * math.pi * k / seg
                x = math.cos(a) * ancho / 2
                y = math.sin(a) * grosor / 2 * (1 - 0.3 * math.cos(a) ** 2)
                anillo.append(bm.verts.new(centro + u * x + v * y))
            anillos.append(anillo)
        for a_, b_ in zip(anillos, anillos[1:]):
            for k in range(seg):
                bm.faces.new((a_[k], a_[(k + 1) % seg], b_[(k + 1) % seg], b_[k]))
        bm.faces.new(anillos[0][::-1])
        bm.faces.new(anillos[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        for f in bm.faces:
            f.smooth = True
        me = bpy.data.meshes.new(nombre)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(mat)
        objeto(nombre, me, col)


def _modo_maquina(si):
    """La máquina, sus luces y el piso bajo la bandeja solo existen en K0."""
    for nombre in ("maquina", "luces_k0"):
        c = bpy.data.collections[nombre]
        c.hide_render = c.hide_viewport = not si
    bpy.data.objects["fondo"].location.z = MAQ_Z_SUELO if si else 0.0


def _chorros_k0(col, M):
    """Dos hilos de espresso que bajan de las boquillas del portafiltro izquierdo al hielo."""
    maq = bpy.data.objects["maquina"]
    pf = bpy.data.objects["portafiltro_izq"]
    bpy.context.view_layer.update()
    for i, sx in enumerate((-1, 1)):
        p = pf.matrix_world @ Vector((sx * SEP_BOQUILLA, 0.0, 0.0))
        zfin = _ztope_en(p.x, p.y)
        pts, rad = [], []
        N = 40
        for k in range(N + 1):
            t = k / N
            pts.append((p.x + 0.0006 * math.sin(t * 6 + i) * (1 - t), p.y + 0.0005 * math.cos(t * 5 + i) * (1 - t),
                        MAQ_Z_BOQUILLA + 0.0005 + (zfin - MAQ_Z_BOQUILLA) * t))
            rad.append(1.0 - 0.35 * t ** 0.7)
        curva(f"chorro_k0_{i}", pts, rad, col, M["espresso"], profundidad=0.0030)


def _mostrar_pitillos(si):
    for clave in ("G", "M", "P"):
        o = bpy.data.objects["pitillo_" + clave]
        o.hide_render = o.hide_viewport = not si


def pose_k(n, pitillo=None):
    """Deja la escena en el fotograma clave n (0-5). K0 = la máquina con el espresso cayendo al vaso. K5 = K4 con pitillo en cada vaso.
    pitillo=None: solo en K5 (K1-K4 sin pitillo); True/False lo fuerza."""
    if pitillo is None:
        pitillo = n == 5
    M = {m.name: m for m in bpy.data.materials}
    M = {"hielo": M["hielo"], "burbuja": M["hielo_burbuja"], "grano": M["grano"],
         "latte": M["latte_capas"], "mezcla": M["latte_mezcla"], "espresso": M["espresso"],
         "leche": M["leche"], "cinta_cafe": M["cinta_cafe"]}
    col = _limpiar_pose()
    encuadrar(n)
    _modo_maquina(n == 0)
    k4 = n >= 4
    for clave in ("M", "P"):
        _mostrar_vaso(clave, k4, POS_K4[clave])
    _mostrar_vaso("G", True, POS_K4["G"] if k4 else 0.0)
    _mostrar_pitillos(pitillo)
    bpy.data.materials["latte_capas"].node_tree.nodes["pit_on"].outputs[0].default_value = 1.0 if pitillo else 0.0
    G = bpy.data.objects["vaso_G"]

    # granos en el piso (K3, K4): continuidad con los que flotan en K2
    piso = [((-0.085, -0.055, 0.0), (0.0, 0.0, 0.6)), ((-0.062, -0.085, 0.0), (math.pi, 0, 2.1)),
            ((0.078, -0.07, 0.0), (0.0, 0.0, -0.9)), ((0.098, -0.035, 0.0), (math.pi, 0, 0.3))]

    if n == 0:
        liquido("cafe_fondo", 0.014, M["espresso"], col, G, "G")
        (x0, y0), _ = punto_chorro(doble=True)
        bpy.data.objects["maquina"].location = (x0 + MAQ_GRUPO_X, y0, 0.0)
        _chorros_k0(col, M)
    elif n == 1:
        liquido("cafe_fondo", 0.014, M["espresso"], col, G, "G")
        # dos hilos de espresso que entran desde arriba (fuera de cuadro): misma separación y
        # material que los de las boquillas en K0
        (x0, y0), _ = punto_chorro(doble=True)
        for i, sx in enumerate((-1, 1)):
            x, y = x0 + sx * SEP_BOQUILLA, y0
            zfin = _ztope_en(x, y)
            pts, rad = [], []
            N = 60
            for k in range(N + 1):
                t = k / N
                pts.append((x + 0.0006 * math.sin(t * 6 + i) * (1 - t), y + 0.0005 * math.cos(t * 5 + i) * (1 - t),
                            0.34 + (zfin - 0.34) * t))
                rad.append(1.0 - 0.35 * t ** 0.7)
            curva(f"chorro_espresso_{i}", pts, rad, col, M["espresso"], profundidad=0.0030)
    elif n == 2:
        liquido("cafe_mezcla", 0.064, M["mezcla"], col, G, "G")
        cinta_doble(col, M)
        hielos = [((-0.142, 0.03, 0.172), (0.4, 0.7, 0.2)), ((0.138, -0.01, 0.205), (1.1, 0.2, 0.8)),
                  ((0.155, 0.06, 0.055), (0.3, 1.2, 0.4)), ((-0.128, -0.06, 0.05), (0.9, 0.5, 1.4)),
                  ((-0.075, 0.09, 0.225), (0.2, 0.3, 1.0))]
        granos = [((-0.118, -0.05, 0.118), (0.6, 1.3, 0.2)), ((0.112, -0.07, 0.125), (2.1, 0.4, 1.0)),
                  ((-0.165, 0.0, 0.098), (1.2, 2.2, 0.4)), ((0.168, 0.02, 0.15), (0.3, 0.8, 2.4)),
                  ((0.09, 0.05, 0.245), (1.7, 0.1, 0.6)), ((-0.1, 0.03, 0.235), (0.9, 1.9, 0.2)),
                  ((0.13, -0.09, 0.03), (2.5, 0.6, 1.1))]
        _flotantes(col, M, hielos, granos)
    else:
        claves = ("G",) if n == 3 else ("G", "M", "P")
        for clave in claves:
            liquido("latte_" + clave, NIVEL_LLENO, M["latte"], col, bpy.data.objects["vaso_" + clave], clave)
        granos = piso if n == 3 else [((-0.205, -0.06, 0.0), (0, 0, 0.6)), ((-0.19, -0.095, 0.0), (math.pi, 0, 2.1)),
                                      ((0.188, -0.08, 0.0), (0, 0, -0.9)), ((0.205, -0.045, 0.0), (math.pi, 0, 0.3))]
        _flotantes(col, M, [], granos)
    # apoyar granos del piso
    for o in col.objects:
        if o.name.startswith("grano") and abs(o.location.z) < 1e-6:
            o.location.z = 0.0
    bpy.context.view_layer.update()
    return f"K{n}"


def renderizar(n, vertical, ruta):
    sc = bpy.context.scene
    pose_k(n)
    encuadrar(n, vertical)
    sc.render.resolution_x, sc.render.resolution_y = (1080, 1920) if vertical else (1920, 1080)
    sc.render.filepath = ruta
    t = time.time()
    bpy.ops.render.render(write_still=True)
    dt = time.time() - t
    sc.render.resolution_x, sc.render.resolution_y = 1920, 1080
    encuadrar(n)
    print(f"K{n}{'-v' if vertical else ''}: {dt:.1f} s -> {ruta}")
    return dt


def activar_gpu():
    """En segundo plano (-b) las preferencias de dispositivo pueden venir vacías."""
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


if __name__ == "__main__" and "--" in sys.argv:
    # Blender -b --python latte.py -- [--construir] [--guardar] [--k 1 2 3 4 5] [--vertical | --solo-vertical]
    #                                  [--prueba PCT SPP CARPETA]
    args = sys.argv[sys.argv.index("--") + 1:]
    activar_gpu()
    if "--construir" in args:
        construir_escena()
    if "--guardar" in args:
        os.makedirs(CRUDO, exist_ok=True)
        pose_k(1)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(CRUDO, "latte.blend"))
    ks = []
    if "--k" in args:
        for a in args[args.index("--k") + 1:]:
            if not a.isdigit():
                break
            ks.append(int(a))
    destino, pct, spp = CRUDO3, 100, None
    if "--salida" in args:
        destino = os.path.abspath(args[args.index("--salida") + 1])
    if "--prueba" in args:
        j = args.index("--prueba")
        pct, spp, destino = int(args[j + 1]), int(args[j + 2]), args[j + 3]
    os.makedirs(destino, exist_ok=True)
    sc = bpy.context.scene
    sc.render.resolution_percentage = pct
    if spp:
        sc.cycles.samples = spp
    if "--cerrado" in args:
        K0_ANCHO = False
    for k in ks:
        nombre0 = "k0-ancho" if K0_ANCHO else "k0-cerrado"
        if "--solo-vertical" not in args:
            renderizar(k, False, os.path.join(destino, f"{nombre0 if k == 0 else f'k{k}'}.png"))
        if "--vertical" in args or "--solo-vertical" in args:
            if k == 0:
                print("K0: no tiene versión vertical; se omite")
            else:
                renderizar(k, True, os.path.join(destino, f"k{k}-v.png"))
