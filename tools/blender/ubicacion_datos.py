"""Del aire a la esquina (home, "Te esperamos en la Calle 22 # 23-23"): los datos reales de la escena de ubicacion.py.

Baja (una vez; queda en caché en tools/media/crudo/ubicacion/osm/, gitignored) y prepara:
  - OpenStreetMap por la API de Overpass (© colaboradores de OpenStreetMap, ODbL): las huellas de los edificios, las
    calles, plazas, parques y usos del suelo alrededor del café, y los centroides de los edificios de toda la ciudad
    (las luces de los barrios);
  - el relieve: teselas "terrarium" del conjunto abierto de AWS (elevation-tiles-prod; en Colombia, SRTM ~30 m) a cuatro
    niveles: z9 (las cordilleras hasta 100 km, el horizonte), z11 (la región hasta el Nevado del Ruiz), z13 (la ciudad y
    sus lomas) y z15 (el centro);
y escribe tools/media/crudo/ubicacion/datos.json en metros locales (x al este, y al norte, z arriba; el origen en la
puerta del café, al nivel del terreno) con las distancias a pie a las referencias, calculadas sobre la red de calles de OSM.

Se corre con un Python con numpy (el de Blender) y ffmpeg (para leer los PNG); User-Agent genérico, sin datos personales:

    BPY=$(ls /Applications/Blender.app/Contents/Resources/*/python/bin/python3.* | head -1)
    "$BPY" -I tools/blender/ubicacion_datos.py            # baja lo que falte y rehace datos.json
    "$BPY" -I tools/blender/ubicacion_datos.py --distancias   # solo imprime las distancias
"""
import heapq, json, math, os, subprocess, sys, time
import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, "..", ".."))
CRUDO = os.path.join(RAIZ, "tools", "media", "crudo", "ubicacion")
OSM = os.path.join(CRUDO, "osm")
UA = "blender-scene-builder/1.0"
OVERPASS = "https://overpass-api.de/api/interpreter"
TESELA = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"

# La puerta del café: Calle 22 # 23-23 = sobre la Calle 22, a 23 m de la esquina con la Carrera 23, en la fachada oeste
# del Edificio Concha López (way 538813982). Se calcula en preparar() desde la geometría de OSM; esto es el centro de
# la huella del edificio (el mismo punto de mapa.webp y del JSON-LD: 5.0668299, -75.517433), para las consultas.
CENTRO = (5.0668299, -75.517433)
NEVADO = (4.8924, -75.3226)  # Nevado del Ruiz (cumbre), solo para encuadrar
M_LAT = 110579.0             # m por grado de latitud a 5° N (WGS84)
M_LON = 111321.0 * math.cos(math.radians(CENTRO[0]))

# Referencias que se nombran en la escena (ids de OSM) y su nombre en la página.
REFERENCIAS = {
    "catedral": ("way", 955166433, "Catedral Basílica"),
    "plaza": ("relation", 12856878, "Plaza de Bolívar"),
    "gobernacion": ("relation", 366122, "Gobernación de Caldas"),
    "palacio_justicia": ("name", "Palacio de Justicia", "Palacio de Justicia"),
    "alcaldia": ("way", 953180208, "Alcaldía de Manizales"),
    "inmaculada": ("way", 955151686, "Iglesia de la Inmaculada"),
    "parque_caldas": ("way", 45495422, "Parque Caldas"),
    "bolivar_condor": ("node", 582285061, "Bolívar Cóndor"),
}

CONSULTA_CENTRO = """[out:json][timeout:180];
(
  way(around:1600,{lat},{lon})["building"];
  relation(around:1600,{lat},{lon})["building"];
  way(around:2200,{lat},{lon})["highway"];
  way(around:1600,{lat},{lon})["leisure"~"park|garden|pitch"];
  way(around:1600,{lat},{lon})["place"="square"];
  relation(around:1600,{lat},{lon})["place"="square"];
  way(around:1600,{lat},{lon})["landuse"];
  way(around:1600,{lat},{lon})["natural"];
  node(around:1600,{lat},{lon})["highway"="street_lamp"];
  node(around:1600,{lat},{lon})["natural"="tree"];
  way(around:1600,{lat},{lon})["amenity"="courthouse"];
);
out body geom;"""

CONSULTA_CIUDAD = """[out:json][timeout:240];
(
  way(around:9000,{lat},{lon})["building"];
);
out center;"""

CONSULTA_VIAS = """[out:json][timeout:240];
(
  way(around:9000,{lat},{lon})["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street)$"];
);
out geom;"""

CONSULTA_SUELO = """[out:json][timeout:240];
(
  way(around:9000,{lat},{lon})["landuse"~"^(forest|meadow|farmland|grass|residential|orchard|farmyard)$"];
  way(around:9000,{lat},{lon})["natural"~"^(wood|scrub|grassland|water)$"];
  way(around:9000,{lat},{lon})["waterway"~"^(river|stream)$"];
);
out geom;"""


def xy(lat, lon):
    return ((lon - CENTRO[1]) * M_LON, (lat - CENTRO[0]) * M_LAT)


def bajar(url, ruta, datos=None):
    if os.path.exists(ruta) and os.path.getsize(ruta) > 0:
        return ruta
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    # curl (el Python de Blender no trae los certificados raíz del sistema)
    for k in range(4):
        cmd = ["curl", "-sS", "-f", "-m", "300", "-A", UA, "-o", ruta + ".tmp"]
        if datos:
            cmd += ["--data-urlencode", "data@-"]
        r = subprocess.run(cmd + [url], input=(datos or "").encode(), capture_output=True)
        if r.returncode == 0 and os.path.getsize(ruta + ".tmp") > 0:
            os.replace(ruta + ".tmp", ruta)
            print("bajado", os.path.relpath(ruta, RAIZ), os.path.getsize(ruta) // 1024, "KB")
            time.sleep(1.0)
            return ruta
        print("reintento", url[:60], r.stderr.decode()[:200])  # Overpass ocupado: esperar y reintentar
        time.sleep(10 * (k + 1))
    raise RuntimeError("no se pudo bajar " + url)


def overpass(nombre, plantilla):
    ruta = os.path.join(OSM, nombre + ".json")
    bajar(OVERPASS, ruta, plantilla.format(lat=CENTRO[0], lon=CENTRO[1]))
    with open(ruta) as f:
        return json.load(f)["elements"]


# ------------------------------------------------------------------------------------------------------- relieve
def tesela_xy(lat, lon, z):
    n = 2 ** z
    x = (np.asarray(lon, float) + 180) / 360 * n
    la = np.radians(np.asarray(lat, float))
    y = (1 - np.arcsinh(np.tan(la)) / np.pi) / 2 * n
    return x, y


def leer_png(ruta):
    w, h = map(int, subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                                    "stream=width,height", "-of", "csv=p=0", ruta],
                                   capture_output=True, text=True, check=True).stdout.strip().split(","))
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", ruta, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                         capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.uint8).reshape(h, w, 3).astype(np.float64)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


def relieve(z, radio_m, paso_m):
    """Rejilla regular en metros locales (centro = CENTRO), de lado 2*radio_m, muestreada de las teselas z."""
    la0 = CENTRO[0] - radio_m / M_LAT
    la1 = CENTRO[0] + radio_m / M_LAT
    lo0 = CENTRO[1] - radio_m / M_LON
    lo1 = CENTRO[1] + radio_m / M_LON
    x0, y1 = tesela_xy(la0, lo0, z)
    x1, y0 = tesela_xy(la1, lo1, z)
    tx = range(int(float(x0)), int(float(x1)) + 1)
    ty = range(int(float(y0)), int(float(y1)) + 1)
    mosaico = np.zeros((len(ty) * 256, len(tx) * 256))
    for j, Y in enumerate(ty):
        for i, X in enumerate(tx):
            ruta = os.path.join(OSM, "dem", f"{z}-{X}-{Y}.png")
            bajar(TESELA.format(z=z, x=X, y=Y), ruta)
            mosaico[j * 256:(j + 1) * 256, i * 256:(i + 1) * 256] = leer_png(ruta)
    n = int(round(2 * radio_m / paso_m)) + 1
    us = np.linspace(-radio_m, radio_m, n)
    X, Yg = np.meshgrid(us, us)  # filas = y (de sur a norte), columnas = x
    lat = CENTRO[0] + Yg / M_LAT
    lon = CENTRO[1] + X / M_LON
    px, py = tesela_xy(lat, lon, z)
    px = (px - tx[0]) * 256 - 0.5
    py = (py - ty[0]) * 256 - 0.5
    # bilineal
    i0 = np.clip(np.floor(px).astype(int), 0, mosaico.shape[1] - 2)
    j0 = np.clip(np.floor(py).astype(int), 0, mosaico.shape[0] - 2)
    fx = np.clip(px - i0, 0, 1)
    fy = np.clip(py - j0, 0, 1)
    a = mosaico[j0, i0] * (1 - fx) + mosaico[j0, i0 + 1] * fx
    b = mosaico[j0 + 1, i0] * (1 - fx) + mosaico[j0 + 1, i0 + 1] * fx
    h = a * (1 - fy) + b * fy
    # curvatura de la Tierra con refracción (k = 0,13): a 29 km (el Nevado) baja ~57 m
    d2 = X ** 2 + Yg ** 2
    h -= d2 / (2 * 6371000.0) * (1 - 0.13)
    return {"radio": radio_m, "paso": paso_m, "n": n, "h": np.round(h, 2).tolist()}


# ------------------------------------------------------------------------------------------------ OSM a metros
def anillo(geom):
    return [list(map(lambda v: round(v, 2), xy(p["lat"], p["lon"]))) for p in geom]


def anillos_relacion(e):
    out = []
    for m in e.get("members", []):
        if m.get("role") in ("outer", "") and m.get("geometry"):
            out.append(anillo(m["geometry"]))
    return unir_anillos(out)


def unir_anillos(trozos):
    """Une los tramos de una multipolígono en anillos cerrados."""
    trozos = [t[:] for t in trozos if len(t) >= 2]
    anillos = []
    while trozos:
        a = trozos.pop(0)
        cambio = True
        while a[0] != a[-1] and cambio:
            cambio = False
            for i, t in enumerate(trozos):
                if t[0] == a[-1]:
                    a += t[1:]
                elif t[-1] == a[-1]:
                    a += t[::-1][1:]
                elif t[-1] == a[0]:
                    a = t[:-1] + a
                elif t[0] == a[0]:
                    a = t[::-1][:-1] + a
                else:
                    continue
                trozos.pop(i)
                cambio = True
                break
        if len(a) >= 4:
            anillos.append(a)
    return anillos


def niveles(t):
    for k in ("building:levels", "levels"):
        v = t.get(k)
        if v:
            try:
                return float(v.split(";")[0].replace(",", "."))
            except ValueError:
                pass
    return None


def altura(t):
    v = t.get("height")
    if v:
        try:
            return float(v.split()[0].replace(",", "."))
        except ValueError:
            pass
    return None


def preparar_centro(elementos):
    edificios, calles, areas, faroles, arboles = [], [], [], [], []
    for e in elementos:
        t = e.get("tags", {})
        if "building" in t and e["type"] in ("way", "relation"):
            rs = [anillo(e["geometry"])] if e["type"] == "way" else anillos_relacion(e)
            for r in rs:
                if len(r) >= 4:
                    edificios.append({"id": e["id"], "t": e["type"][0], "p": r, "niv": niveles(t), "alto": altura(t),
                                      "tipo": t.get("building"), "nombre": t.get("name"),
                                      "historico": "historic" in t, "culto": t.get("amenity") == "place_of_worship"})
        elif "highway" in t and e["type"] == "way" and e.get("geometry"):
            calles.append({"id": e["id"], "p": anillo(e["geometry"]), "tipo": t["highway"], "nombre": t.get("name"),
                           "carriles": t.get("lanes"), "superficie": t.get("surface"), "acera": t.get("footway"),
                           "una_via": t.get("oneway") == "yes", "ancho": t.get("width")})
        elif e["type"] == "way" and e.get("geometry") and any(k in t for k in ("leisure", "place", "landuse", "natural", "amenity")):
            areas.append({"id": e["id"], "p": anillo(e["geometry"]),
                          "tipo": t.get("leisure") or t.get("place") or t.get("landuse") or t.get("natural") or t.get("amenity"),
                          "nombre": t.get("name")})
        elif e["type"] == "relation" and t.get("place") == "square":
            for r in anillos_relacion(e):
                areas.append({"id": e["id"], "p": r, "tipo": "square", "nombre": t.get("name")})
        elif e["type"] == "node" and t.get("highway") == "street_lamp":
            faroles.append([round(v, 2) for v in xy(e["lat"], e["lon"])])
        elif e["type"] == "node" and t.get("natural") == "tree":
            arboles.append([round(v, 2) for v in xy(e["lat"], e["lon"])])
    return edificios, calles, areas, faroles, arboles


# -------------------------------------------------------------------------------- la puerta y las distancias
def puerta(calles, edificios):
    """La esquina Calle 22 × Carrera 23 (cruce de sus ejes en OSM) y la puerta: 23 m por la Calle 22 hacia la Carrera
    24, sobre la fachada oeste del Concha López."""
    def ejes(nombre_pref):
        return [c for c in calles if (c["nombre"] or "").startswith(nombre_pref) and c["tipo"] not in ("footway",)]
    c22 = [p for c in ejes("Calle 22") for p in segs(c["p"])]
    k23 = [p for c in ejes("Carrera 23") for p in segs(c["p"])]
    esquina = None
    for a, b in c22:
        for c, d in k23:
            q = cruce(a, b, c, d)
            if q and math.hypot(*q) < 120:
                esquina = q
    # la Calle 22 hacia el sur desde la esquina (el tramo que pasa junto al Concha López)
    mejor = None
    for a, b in c22:
        for p, q in ((a, b), (b, a)):
            if math.hypot(p[0] - esquina[0], p[1] - esquina[1]) < 0.5 and q[1] < p[1]:
                mejor = (p, q)
    p, q = mejor
    L = math.hypot(q[0] - p[0], q[1] - p[1])
    u = ((q[0] - p[0]) / L, (q[1] - p[1]) / L)
    eje = (esquina[0] + u[0] * 23.0, esquina[1] + u[1] * 23.0)
    concha = next(e for e in edificios if e["id"] == 538813982)
    # la fachada del edificio más cercana al punto del eje (hacia el este)
    best = None
    for a, b in segs(concha["p"]):
        pr = proyectar(eje, a, b)
        d = math.hypot(pr[0] - eje[0], pr[1] - eje[1])
        if best is None or d < best[0]:
            best = (d, pr)
    return esquina, eje, best[1], u


def segs(p):
    return list(zip(p[:-1], p[1:]))


def cruce(a, b, c, d):
    r = (b[0] - a[0], b[1] - a[1])
    s = (d[0] - c[0], d[1] - c[1])
    den = r[0] * s[1] - r[1] * s[0]
    if abs(den) < 1e-9:
        return None
    t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den
    v = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den
    if -1e-6 <= t <= 1 + 1e-6 and -1e-6 <= v <= 1 + 1e-6:
        return (a[0] + t * r[0], a[1] + t * r[1])
    return None


def proyectar(p, a, b):
    ax, ay = b[0] - a[0], b[1] - a[1]
    L2 = ax * ax + ay * ay
    t = 0 if L2 == 0 else max(0, min(1, ((p[0] - a[0]) * ax + (p[1] - a[1]) * ay) / L2))
    return (a[0] + t * ax, a[1] + t * ay)


def dentro(p, poli):
    c = False
    for (x1, y1), (x2, y2) in segs(poli):
        if (y1 > p[1]) != (y2 > p[1]) and p[0] < x1 + (p[1] - y1) * (x2 - x1) / (y2 - y1):
            c = not c
    return c


def cerca_de(p, poli, d):
    return dentro(p, poli) or min(math.hypot(*(lambda q: (q[0] - p[0], q[1] - p[1]))(proyectar(p, a, b)))
                                  for a, b in segs(poli)) <= d


def grafo(calles, plazas=()):
    """Red peatonal: todas las vías de OSM menos las de solo carros rápidos; nodos = vértices compartidos. Las plazas
    peatonales (la de Bolívar) se cruzan en línea recta entre los nodos de su borde."""
    G = {}
    def k(p):
        return (round(p[0], 1), round(p[1], 1))
    for c in calles:
        if c["tipo"] in ("motorway", "motorway_link", "construction", "proposed"):
            continue
        for a, b in segs(c["p"]):
            d = math.hypot(b[0] - a[0], b[1] - a[1])
            G.setdefault(k(a), []).append((k(b), d))
            G.setdefault(k(b), []).append((k(a), d))
    for poli in plazas:
        borde = [q for q in G if cerca_de(q, poli, 4.0)]
        for i, a in enumerate(borde):
            for b in borde[i + 1:]:
                d = math.hypot(b[0] - a[0], b[1] - a[1])
                G[a].append((b, d))
                G[b].append((a, d))
    return G


def dijkstra(G, fuente):
    dist = {fuente: 0.0}
    cola = [(0.0, fuente)]
    while cola:
        d, u = heapq.heappop(cola)
        if d > dist.get(u, 1e18):
            continue
        for v, w in G.get(u, ()):
            nd = d + w
            if nd < dist.get(v, 1e18):
                dist[v] = nd
                heapq.heappush(cola, (nd, v))
    return dist


def nodo_cercano(G, p, max_d=60.0):
    best = None
    for q in G:
        d = math.hypot(q[0] - p[0], q[1] - p[1])
        if best is None or d < best[0]:
            best = (d, q)
    return best[1] if best and best[0] <= max_d else None


def cuadras_entre(calles, a, b):
    """Cuántas calles/carreras con nombre cruza la línea recta a→b (los ejes de la cuadrícula): las cuadras."""
    cruzadas = set()
    for c in calles:
        n = c["nombre"] or ""
        if not (n.startswith("Calle ") or n.startswith("Carrera ")) or c["tipo"] in ("footway", "steps", "path"):
            continue
        base = " ".join(n.split()[:2])
        for p, q in segs(c["p"]):
            if cruce(a, b, p, q):
                cruzadas.add(base)
    return sorted(cruzadas)


def referencias(elementos, calles, puerta_p, areas=()):
    G = grafo(calles, [a["p"] for a in areas if a["tipo"] in ("square", "pedestrian")])
    fuente = nodo_cercano(G, puerta_p)
    dist = dijkstra(G, fuente)
    d0 = math.hypot(fuente[0] - puerta_p[0], fuente[1] - puerta_p[1])
    aristas = [(u, v) for u in G for v, _ in G[u] if u < v]
    out = {}
    for clave, (tipo, ident, nombre) in REFERENCIAS.items():
        e = None
        for x in elementos:
            if tipo == "name":
                if x.get("tags", {}).get("name") == ident and x["type"] == "way":
                    e = x
                    break
            elif x["type"] == tipo and x["id"] == ident:
                e = x
                break
        if e is None:
            print("sin", clave)
            continue
        if e["type"] == "node":
            anillos = [[list(xy(e["lat"], e["lon"]))]]
        elif e["type"] == "way":
            anillos = [anillo(e["geometry"])]
        else:
            anillos = anillos_relacion(e)
        pts = [p for r in anillos for p in r]
        cx = sum(p[0] for p in pts) / len(pts)
        cy = sum(p[1] for p in pts) / len(pts)
        # a pie: por la red hasta el punto de una vía más cercano a algún punto del borde (la entrada más próxima)
        mejor = None
        for a, b in aristas:
            if a not in dist and b not in dist:
                continue
            for p in pts:
                q = proyectar(p, a, b)
                dd = math.hypot(q[0] - p[0], q[1] - p[1])
                if dd > 25:
                    continue
                tot = d0 + dd + min(dist.get(a, 1e18) + math.hypot(q[0] - a[0], q[1] - a[1]),
                                    dist.get(b, 1e18) + math.hypot(q[0] - b[0], q[1] - b[1]))
                if mejor is None or tot < mejor:
                    mejor = tot
        recta = min(math.hypot(p[0] - puerta_p[0], p[1] - puerta_p[1]) for p in pts)
        cuadras = cuadras_entre(calles, puerta_p, (cx, cy))
        out[clave] = {"nombre": nombre, "centro": [round(cx, 1), round(cy, 1)], "borde_recta_m": round(recta),
                      "a_pie_m": round(mejor) if mejor else None, "calles_cruzadas": cuadras, "anillos": anillos}
    return out


def main(args):
    os.makedirs(OSM, exist_ok=True)
    centro = overpass("centro", CONSULTA_CENTRO)
    # q1 tiene las referencias con nombre (Palacio de Justicia, etc.): reutilizar el centro y pedir solo lo que falte
    edificios, calles, areas, faroles, arboles = preparar_centro(centro)
    esquina, eje, puerta_p, u = puerta(calles, edificios)
    refs = referencias(centro, calles, puerta_p, areas)
    print("esquina Calle 22 × Carrera 23 (m):", [round(v, 1) for v in esquina])
    print("puerta del café (m):", [round(v, 1) for v in puerta_p],
          "lat/lon:", round(CENTRO[0] + puerta_p[1] / M_LAT, 7), round(CENTRO[1] + puerta_p[0] / M_LON, 7))
    for k, r in refs.items():
        print(f"  {r['nombre']}: a pie {r['a_pie_m']} m, borde en línea recta {r['borde_recta_m']} m, cruza {r['calles_cruzadas']}")
    if "--distancias" in args:
        return
    ciudad = overpass("ciudad", CONSULTA_CIUDAD)
    vias = overpass("vias", CONSULTA_VIAS)
    suelo = overpass("suelo", CONSULTA_SUELO)
    luces = []
    for e in ciudad:
        c = e.get("center")
        if c:
            x, y = xy(c["lat"], c["lon"])
            luces.append([round(x, 1), round(y, 1)])
    vias_m = [{"p": [[round(v, 1) for v in xy(p["lat"], p["lon"])] for p in e["geometry"]], "tipo": e["tags"]["highway"]}
              for e in vias if e.get("geometry")]
    suelo_m = [{"p": [[round(v, 1) for v in xy(p["lat"], p["lon"])] for p in e["geometry"]],
                "tipo": e["tags"].get("landuse") or e["tags"].get("natural") or e["tags"].get("waterway")}
               for e in suelo if e.get("geometry")]
    nx, ny = xy(*NEVADO)
    datos = {
        "fuente": "© colaboradores de OpenStreetMap (ODbL), Overpass API; relieve: AWS Terrain Tiles (SRTM)",
        "bajado": time.strftime("%Y-%m-%d"),
        "centro_latlon": CENTRO,
        "m_por_grado": [M_LON, M_LAT],
        "esquina": [round(v, 2) for v in esquina],
        "puerta": [round(v, 2) for v in puerta_p],
        "calle22_dir": [round(v, 4) for v in u],
        "nevado": [round(nx), round(ny)],
        "edificios": edificios, "calles": calles, "areas": areas, "faroles": faroles, "arboles": arboles,
        "referencias": refs, "luces_ciudad": luces, "vias_ciudad": vias_m, "suelo_ciudad": suelo_m,
        "dem_lejos": relieve(9, 100000.0, 800.0),
        "dem_region": relieve(11, 34000.0, 160.0),
        "dem_ciudad": relieve(13, 7000.0, 25.0),
        "dem_centro": relieve(15, 1400.0, 5.0),
    }
    with open(os.path.join(CRUDO, "datos.json"), "w") as f:
        json.dump(datos, f, separators=(",", ":"))
    print("datos.json:", os.path.getsize(os.path.join(CRUDO, "datos.json")) // 1024, "KB;", len(edificios), "edificios,",
          len(luces), "luces,", len(vias_m), "vías")


if __name__ == "__main__":
    main(sys.argv[1:])
