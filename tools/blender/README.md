# Latte Frío — escena de Blender (K1–K4)

`latte.py` arma desde cero la escena del Latte Frío en el vaso real de NY Workcafe y renderiza
los fotogramas clave de la historia de la home:

| K | Pose |
|---|------|
| 1 | Vaso G con hielo; chorro de espresso que entra desde arriba (fuera de cuadro) |
| 2 | Cinta doble café/leche que gira alrededor del vaso y entra en él; hielo y granos flotando |
| 3 | Latte terminado en capas (leche, latte, espresso, espuma fina), hielo asomando |
| 4 | P, M y G alineados (el mismo vaso a 0,78 / 0,885 / 1,0 de escala) |

Probado con Blender 5.3 (Cycles en GPU Metal). El sticker sale de
`ny-workcafe/assets/img/logo.png`; el script genera el troquel en
`tools/media/crudo/latte/sticker.png` y lo empaca en el .blend.

## Volver a renderizar (recomendado: en segundo plano)

Un render por proceso (varios seguidos en la misma sesión tumban Blender 5.3 con Metal):

```sh
cd "Sitio web Ny Workcafe"
B=/Applications/Blender.app/Contents/MacOS/Blender
for n in 1 2 3 4; do
  $B -b --python tools/blender/latte.py -- --construir --k $n
  $B -b --python tools/blender/latte.py -- --construir --k $n --solo-vertical
done
$B -b --python tools/blender/latte.py -- --construir --guardar   # guarda latte.blend (pose K1)
```

- `--construir` borra la escena y la arma (idempotente). `--guardar` guarda
  `tools/media/crudo/latte/latte.blend` (carpeta ignorada por git).
- `--k 1 2 3 4` renderiza `tools/media/crudo/latte/k1.png … k4.png` (1920×1080);
  `--vertical` añade `k1-v.png … k4-v.png` (1080×1920, cámara propia, no un recorte).
- `--solo-vertical` renderiza solo la vertical. **Un render por proceso**: en Blender 5.3 +
  Metal el tercer render seguido en la misma sesión tumbó Blender (`MetalDevice::const_copy_to`),
  así que lo seguro es un `Blender -b ... --k N` por fotograma (y otro con `--solo-vertical`).
- `--prueba PCT SPP CARPETA` para pruebas rápidas (p. ej. `--prueba 50 64 /tmp/latte`).

## Desde el Blender abierto (MCP / consola de Python)

```python
P = "/ruta/a/Sitio web Ny Workcafe/tools/blender/latte.py"
ns = {"__file__": P, "__name__": "latte"}
exec(compile(open(P).read(), P, "exec"), ns)
ns["construir_escena"]()
ns["pose_k"](2)
ns["renderizar"](2, False, "/tmp/k2.png")
```

Ojo: en Blender 5.3 el booleano EXACT (hielo dentro del líquido) tumbó Blender dos veces; el
script usa el solver MANIFOLD. Para renders largos es más seguro el modo `-b`: si algo falla no
se cae la sesión abierta.

## Ajustes que importan

- Color: vista **Standard** (AgX desaturaba el crema). El fondo es un ciclorama de albedo bajo
  con emisión `#f4e5d3`, así el crema final sale estable (~#f4e5d3) y las luces solo añaden
  sombra de contacto.
- Luces de producto (principal, relleno y dos tiras traseras) con *light linking* a la colección
  `producto`; la cenital ilumina todo y da la sombra de contacto.
- PET y hielo dejan pasar los rayos de sombra (`sombra_suave`) y las cáusticas están activas;
  sin eso el latte se ve gris detrás del vaso.
- Cámara y luz iguales en K1–K3; K4 hace un dolly hacia atrás para que quepan los tres vasos.
- Constantes al inicio del archivo: medidas del vaso, `ESCALAS`, `POS_K4`, `CREMA`, `LUZ`,
  `NIVEL_LLENO`, `VETA`.
