"""Del aire a la esquina: mide el movimiento aparente de la bajada (Python puro, sin Blender ni numpy). Dos fuentes:

    python3 tools/blender/ubicacion_flujo.py                 # el trayecto de ubicacion_camino.py (antes de renderizar)
    python3 tools/blender/ubicacion_flujo.py CARPETA         # los f-NNN.json de una secuencia renderizada

Por paso entre fotogramas: el acercamiento (ln de la distancia al café), lo que se corre el café en el cuadro y, en el
trayecto, lo que gira la cámara. Resume: inversiones de sentido (deben ser 0) y pico / mediana (≤ 2).
"""
import glob, json, math, os, statistics as st, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ubicacion_camino as CAM

N = {"d": 32, "m": 28}


def inversiones(xs, tol=0.0005):
    s = [1 if x > 0 else -1 for x in xs if abs(x) > tol]
    return sum(a != b for a, b in zip(s, s[1:]))


def resumen(nombre, filas):
    """filas: (ln distancia, x, y, rumbo en grados o None) del café por fotograma."""
    d = [[(b - a) if a is not None else 0 for a, b in zip(p, q)] for p, q in zip(filas, filas[1:])]
    z = [-x[0] for x in d]
    pan = [math.hypot(x[1], x[2]) for x in d]
    cambio = [abs(b - a) for a, b in zip(z, z[1:])]
    print(f"{nombre}: {len(filas)} fotogramas; acercamiento por paso: mediana {st.median(z):.3f}, pico {max(z):.3f} "
          f"({(math.exp(max(z)) - 1) * 100:.0f} %), pico/mediana {max(z) / st.median(z):.2f}, mayor cambio entre pasos {max(cambio):.3f}")
    print(f"   café en el cuadro: recorre {sum(pan):.3f} para un desplazamiento neto de "
          f"{math.hypot(filas[-1][1] - filas[0][1], filas[-1][2] - filas[0][2]):.3f}, paso mayor {max(pan):.3f}; "
          f"inversiones x {inversiones([x[1] for x in d])}, y {inversiones([x[2] for x in d])}, acercamiento {inversiones(z)}")
    if filas[0][3] is not None:
        print(f"   giro total {sum(abs(x[3]) for x in d):.1f}°, inversiones {inversiones([x[3] for x in d], 0.01)}")


def main(args):
    if args:
        filas = []
        for f in sorted(glob.glob(os.path.join(args[0], "f-*.json"))):
            with open(f) as fh:
                c = json.load(fh)["anclas"]["cafe"]
            filas.append((math.log(c["d"]), c["x"], c["y"], None))
        resumen(args[0], filas)
        return
    for v in ("d", "m"):
        filas = []
        for i in range(N[v]):
            c = CAM.camara(v, i / (N[v] - 1))
            x, y, _ = CAM.proyectar(v, c, CAM.CAFE)
            filas.append((math.log(math.dist(c[0], CAM.CAFE)), x, y, math.degrees(c[1])))
        resumen(v, filas)


main(sys.argv[1:])
