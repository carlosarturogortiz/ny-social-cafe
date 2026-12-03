# Latte Frío — escena de Blender (K0–K5)

`latte.py` arma desde cero la escena del Latte Frío en el vaso real de NY Workcafe y renderiza
los fotogramas clave de la historia de la home:

| K | Pose |
|---|------|
| 0 | Plano abierto: máquina Nuova Simonelli Appia Life 2 grupos (negra, modelada a mano, sin logos); el vaso G con hielo en la bandeja bajo el grupo izquierdo y dos hilos de espresso cayendo de las boquillas. La máquina vive en su colección `maquina` (con `luces_k0`), oculta en K1–K5 |
| 1 | Vaso G con hielo; chorro de espresso que entra desde arriba (fuera de cuadro) |
| 2 | Cinta doble café/leche que gira alrededor del vaso y entra en él; hielo y granos flotando |
| 3 | Latte terminado en capas (leche, latte, espresso, espuma fina), hielo asomando |
| 4 | P, M y G alineados (el mismo vaso a 0,78 / 0,885 / 1,0 de escala), sin pitillo |
| 5 | Igual que K4 con un pitillo verde en cada vaso (el pitillo solo aparece al final) |

Probado con Blender 5.3 (Cycles en GPU Metal). El sticker sale de
`ny-workcafe/assets/img/logo.png`; el script genera el troquel en
`tools/media/crudo/latte/sticker.png` y lo empaca en el .blend.

## Volver a renderizar (recomendado: en segundo plano)

Un render por proceso (varios seguidos en la misma sesión tumban Blender 5.3 con Metal):

```sh
cd "Sitio web Ny Workcafe"
B=/Applications/Blender.app/Contents/MacOS/Blender
for n in 0 1 2 3 4 5; do
  $B -b --python tools/blender/latte.py -- --construir --k $n
  $B -b --python tools/blender/latte.py -- --construir --k $n --solo-vertical
done
$B -b --python tools/blender/latte.py -- --construir --guardar   # guarda latte.blend (pose K1)
```

- `--construir` borra la escena y la arma (idempotente). `--guardar` guarda
  `tools/media/crudo/latte/latte.blend` (carpeta ignorada por git).
- `--k 1 2 3 4 5` renderiza `tools/media/crudo/latte2/k1.png … k5.png` (1920×1080; sin `--prueba`);
  `--vertical` añade `k1-v.png … k5-v.png` (1080×1920, cámara propia, no un recorte).
- `--solo-vertical` renderiza solo la vertical. **Un render por proceso**: en Blender 5.3 +
  Metal el tercer render seguido en la misma sesión tumbó Blender (`MetalDevice::const_copy_to`),
  así que lo seguro es un `Blender -b ... --k N` por fotograma (y otro con `--solo-vertical`).
- `--k 0 --ancho` renderiza la variante abierta de K0 (`k0-ancho.png`, se lee toda la máquina); `--k 0` es el plano cerrado.
- `--prueba PCT SPP CARPETA` para pruebas rápidas (p. ej. `--prueba 50 64 /tmp/latte`).

## Desde el Blender abierto (MCP / consola de Python)

```python
P = "/ruta/a/Sitio web Ny Workcafe/tools/blender/latte.py"
ns = {"__file__": P, "__name__": "latte"}
exec(compile(open(P).read(), P, "exec"), ns)
ns["construir_escena"]()
ns["pose_k"](2)            # K1-K4 sin pitillo, K5 con pitillo
# ns["pose_k"](n, pitillo=True/False) fuerza el pitillo en cualquier pose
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
- Pitillo: `pose_k(n, pitillo=None)` lo muestra solo en K5 (por defecto); K1–K4 lo ocultan.
- Cámara y luz iguales en K1–K3; K4 y K5 hacen un dolly hacia atrás para que quepan los tres vasos.
- Constantes al inicio del archivo: medidas del vaso, `ESCALAS`, `POS_K4`, `CREMA`, `LUZ`,
  `NIVEL_LLENO`, `VETA`.
