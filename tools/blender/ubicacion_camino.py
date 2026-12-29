"""Del aire a la esquina: el trayecto de la cámara (matemática pura, sin bpy: lo usan ubicacion.py y ubicacion_flujo.py).

Un solo gesto (2026-12-29; el dueño: "que el movimiento no se vea tan brusco, que sea más armónico"). La cámara no
sigue claves de posición: se describe respecto al café con seis números que van de su valor de arriba a su valor final
una sola vez y sin devolverse, todos con el mismo avance:
  - ln D: la distancia al café en escala logarítmica (la velocidad aparente del acercamiento es pareja);
  - az, elev: desde dónde se mira (rumbo y altura sobre el café);
  - u, v: dónde cae el café en el cuadro (deriva hacia su lugar final sin cambiar de sentido);
  - ln lente.
De u, v salen el giro y la inclinación (orientar). El plano final es el aprobado por el dueño, tal cual (FINAL).
El avance (avance): arranca suave, crucero parejo y llegada larga; continuo hasta la segunda derivada.
"""
import math

CAFE = (-14.13, 1.84, 2.0)                       # el ancla "cafe": la puerta del Local 102 (z = 0 en su terreno)
SENSOR = {"d": (36.0, 36.0 * 9 / 16), "m": (24.0 * 9 / 16, 24.0)}   # mm: ancho, alto del cuadro
FINAL = {   # posición, mira, lente: el plano fijo aprobado
    "d": ((-125.0, 100.0, 85.0), (-34.4, 57.7, 58.2), 22.0),
    "m": ((-120.0, 97.0, 90.0), (-36.1, 42.5, 59.4), 17.0),
}
# arriba: distancia al café (m), rumbo desde el café y elevación (grados), sitio del café en el cuadro, lente
INICIO = {
    "d": dict(D=3000.0, az=302.0, elev=17.0, u=0.54, v=0.64, lente=27.0),
    "m": dict(D=3000.0, az=302.0, elev=18.0, u=0.55, v=0.58, lente=21.0),
}
ARRANQUE, LLEGADA = 0.30, 0.50                    # tramos de la bajada en que la velocidad sube y baja


def _s5(x):
    x = min(1.0, max(0.0, x))
    return x * x * x * (x * (6 * x - 15) + 10)


def _i5(x):   # integral de _s5 entre 0 y x
    x = min(1.0, max(0.0, x))
    return x ** 4 * (x * (x - 3) + 2.5)


def avance(t):
    """0..1 -> 0..1: velocidad que sube en ARRANQUE, crucero y baja en LLEGADA (rampas de quinto grado)."""
    t = min(1.0, max(0.0, t))
    a, b = ARRANQUE, LLEGADA
    area = a * 0.5 + (1 - a - b) + b * 0.5
    s = a * _i5(t / a) + max(0.0, min(t, 1 - b) - a)
    if t > 1 - b:
        s += b * (0.5 - _i5((1 - t) / b))
    return s / area


def orientar(enc, pos, lente, u, v):
    """Rumbo e inclinación (radianes; rumbo desde el norte hacia el este) para que el café caiga en (u, v)."""
    W, H = SENSOR[enc]
    rx, ry = (u - 0.5) * W / lente, (0.5 - v) * H / lente
    d = [CAFE[i] - pos[i] for i in range(3)]
    L = math.sqrt(sum(c * c for c in d))
    k = math.sqrt(rx * rx + ry * ry + 1)
    dz = d[2] / L * k                             # componente vertical del rayo sin normalizar
    inc = math.asin(dz / math.hypot(ry, 1.0)) - math.atan2(ry, 1.0)
    ad = math.cos(inc) - ry * math.sin(inc)       # hacia adelante, en horizontal
    return math.atan2(d[0], d[1]) - math.atan2(rx, ad), inc


def proyectar(enc, cam, p):
    """(u, v, profundidad) del punto p con la cámara cam = (pos, rumbo, inclinación, lente)."""
    pos, r, i, f = cam
    W, H = SENSOR[enc]
    d = [p[k] - pos[k] for k in range(3)]
    ad = (math.sin(r) * math.cos(i), math.cos(r) * math.cos(i), math.sin(i))
    de = (math.cos(r), -math.sin(r), 0.0)
    ar = (-math.sin(r) * math.sin(i), -math.cos(r) * math.sin(i), math.cos(i))
    x, y, z = (sum(a * b for a, b in zip(e, d)) for e in (de, ar, ad))
    return 0.5 + f * x / z / W, 0.5 - f * y / z / H, z


def _final(enc):
    pos, mira, f = FINAL[enc]
    m = [mira[i] - pos[i] for i in range(3)]
    r, i = math.atan2(m[0], m[1]), math.atan2(m[2], math.hypot(m[0], m[1]))
    u, v, _ = proyectar(enc, (pos, r, i, f), CAFE)
    c = [pos[k] - CAFE[k] for k in range(3)]
    D = math.sqrt(sum(x * x for x in c))
    return dict(D=D, az=math.degrees(math.atan2(c[0], c[1])) % 360, elev=math.degrees(math.asin(c[2] / D)), u=u, v=v, lente=f)


def camara(enc, t):
    """(pos, rumbo, inclinación, lente) en t (0 arriba, 1 el plano fijo)."""
    A, B, s = INICIO[enc], _final(enc), avance(t)
    m = lambda k: A[k] + (B[k] - A[k]) * s
    ml = lambda k: math.exp(math.log(A[k]) + (math.log(B[k]) - math.log(A[k])) * s)
    D, az, el, f = ml("D"), math.radians(m("az")), math.radians(m("elev")), ml("lente")
    pos = (CAFE[0] + D * math.cos(el) * math.sin(az), CAFE[1] + D * math.cos(el) * math.cos(az), CAFE[2] + D * math.sin(el))
    r, i = orientar(enc, pos, f, m("u"), m("v"))
    return pos, r, i, f
