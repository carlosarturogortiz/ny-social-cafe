# Latte Frío — escena de Blender (K0–K5)

`latte.py` arma desde cero la escena del Latte Frío en el vaso real de NY Workcafe y renderiza
los fotogramas clave de la historia de la home:

| K | Pose |
|---|------|
| 0 | Plano abierto: máquina Nuova Simonelli Appia Life 2 grupos (negra, modelada a mano, sin logos); el vaso G con hielo en la bandeja bajo el grupo izquierdo y dos hilos de espresso cayendo de las boquillas. La máquina vive en su colección `maquina` (con `luces_k0`), oculta en K1–K5 |
| 1 | Vaso G con hielo; **dos** hilos de espresso paralelos (misma separación y material que las boquillas de K0) que entran desde arriba (fuera de cuadro) |
| 2 | Cinta doble café/leche que gira alrededor del vaso y entra en él; hielo y granos flotando |
| 3 | Latte terminado en capas (leche, latte, espresso, espuma fina), hielo asomando |
| 4 | P, M y G alineados (el mismo vaso a 0,78 / 0,885 / 1,0 de escala), sin pitillo |
| 5 | Igual que K4 con un pitillo verde **dentro** de cada vaso (casi vertical, ligera inclinación; el tramo bajo el latte va algo desplazado/aumentado como por refracción). Solo aparece al final |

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
  [ $n != 0 ] && $B -b --python tools/blender/latte.py -- --construir --k $n --solo-vertical   # K0 no tiene vertical
done
$B -b --python tools/blender/latte.py -- --construir --guardar   # guarda latte.blend (pose K1)
```

K0 sale como `k0-ancho.png` (en `latte3/`) (el plano abierto elegido). Exportar a la web (ffmpeg local no trae
libwebp, por eso `png2webp.cjs`), desde la raíz del repo:

```sh
for w in 960 1600 1920; do
  ffmpeg -y -i tools/media/crudo/latte3/k0-ancho.png -vf scale=$w:-1 /tmp/k0-$w.png
  node tools/media/png2webp.cjs /tmp/k0-$w.png ny-workcafe/assets/img/latte/k0-$w.webp 82
done
```

- `--construir` borra la escena y la arma (idempotente). `--guardar` guarda
  `tools/media/crudo/latte/latte.blend` (carpeta ignorada por git).
- `--k 1 2 3 4 5` renderiza `tools/media/crudo/latte3/k1.png … k5.png` (1920×1080; sin `--prueba`; `--salida CARPETA` cambia la carpeta; `latte2/` es la versión anterior y no se toca);
  `--vertical` añade `k1-v.png … k5-v.png` (1080×1920, cámara propia, no un recorte).
- `--solo-vertical` renderiza solo la vertical. **Un render por proceso**: en Blender 5.3 +
  Metal el tercer render seguido en la misma sesión tumbó Blender (`MetalDevice::const_copy_to`),
  así que lo seguro es un `Blender -b ... --k N` por fotograma (y otro con `--solo-vertical`).
- `--k 0` renderiza K0 **abierto** (`k0-ancho.png`, el elegido por el dueño: se lee toda la máquina); `--k 0 --cerrado` da el plano cerrado (`k0-cerrado.png`). K0 no tiene versión vertical: `--vertical`/`--solo-vertical` lo omiten (con aviso).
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

## Hielo realista, dos chorros y pitillos dentro (latte3)

- Hielo: `_forma_hielo()` parte de un cubo, le corta esquinas con planos al azar, redondea y ondula
  (derretido); el material `hielo` (IOR 1,31) lleva escarcha en parches (rugosidad con ruido), relieve
  fino y, dentro, nubes de aire y planos de fractura (volumen dispersor); cada cubo lleva burbujas de
  aire (`hielo_burbuja`, IOR relativo 0,76). Mismo empaquetado que antes.
- El latte (`latte_capas`) deja pasar `LATTE_TRANSPARENCIA` de los rayos de cámara: se entrevé el hielo
  sumergido y el pitillo.
- Pitillo: constantes `PIT_*` (base, boca, refracción bajo el nivel del latte). El hielo deja libre su corredor.
- Dos chorros: `SEP_BOQUILLA` (K0 y K1 comparten `punto_chorro(doble=True)`).
- Render: lanzar cada fotograma en su propio proceso y en primer plano; el material del hielo con volumen
  compila lento en Metal la primera vez (varios minutos por fotograma si el equipo está cargado).

# Bebidas de la carta (`bebidas.py`)

`bebidas.py` renderiza cada bebida de las 5 páginas de bebidas (44) como PNG 1200×1500 (4:5) **con fondo
transparente y sombra** (suelo *shadow catcher*), para el escenario 3D de la carta. Importa `latte.py` sin
modificarlo: mismos materiales (PET, hielo realista con burbujas y fracturas, pitillo, sticker NY, espresso),
mismo vaso G con hielo, mismas luces de producto, lente de 70 mm y la misma altura de cámara en los vasos
(6,5–7°); en tazas la cámara sube a ~31° para que se vea la superficie (arte del café). Sin volúmenes con ruido
en el hielo (los hacían inviables en Metal).

```sh
cd "Sitio web Ny Workcafe"
B=/Applications/Blender.app/Contents/MacOS/Blender
$B -b --python tools/blender/bebidas.py -- --producto "Latte Frío"        # un render (nombre = data-product, o el slug)
$B -b --python tools/blender/bebidas.py -- --muestra                      # imprime los 6 nombres de la muestra
$B -b --python tools/blender/bebidas.py -- --lista                        # base, slug y nombre de las 44 bebidas
# borrador: --prueba PCT SPP  (p. ej. --prueba 40 48); --salida CARPETA; --guardar deja el .blend junto al PNG
```

**Un render por proceso** (Metal tumba Blender en el tercero de una misma sesión): un `Blender -b ...` por bebida.
Salida: `tools/media/crudo/bebidas/<slug>.png` (carpeta ignorada por git).

## `bebidas.json`

Clave = el `data-product` **exacto** de la página (no se repite entre las 5 páginas: los jugos ya llevan
"Jugo Maracuyá en Leche/en Agua", las sodas "Soda …"). No hace falta prefijo de página; `pagina` va dentro.

```json
"Latte Frío": { "slug": "latte-frio", "pagina": "bebidas-frias", "base": "frio",
                "liquido": [{"pos": 0, "color": "#efe2cf"}, ...], "extras": ["pitillo"] }
```

- `base`: `frio` (vaso con hielo, líquido opaco por capas) · `caliente` (taza + plato de cerámica con sticker) ·
  `espresso` (taza pequeña) · `licuado` (vaso sin hielo + chantillí) · `jugo` · `soda` (burbujas) · `saludable` (batido espeso, sin hielo).
- `liquido`: en vasos opacos, paradas de color de abajo (`pos` 0) a arriba (1); con el extra `traslucido`, un solo
  color = el que se ve tras ~8 cm de líquido. En tazas, `liquido[0]` = color del borde y `liquido[-1]` = centro de la superficie.
- `extras` (`clave` o `clave:valor`): `traslucido`, `transparencia:0-1` (cuánto se entrevé del fondo/hielo en líquidos opacos), `turbio:N` (dispersión), `largo:M` (metros de líquido para el color), `espeso`, `sin_hielo`,
  `chantilly`, `xl` (vaso alto de 24 oz de cerámica, sin plato ni asa, con chantilly), `pitillo`, `hierbabuena`, `arte:` (`tulipan`, `corazon`, `mancha`, `crema`, `canela`, `cacao`, `te`, `ninguno`), `nivel:M` (altura del café en la taza, en metros; sustituye al de la taza), `domo:M` (cúpula de espuma sobre el borde, p. ej. Cappuccino `0.007`; también pone la superficie en modo espuma),
  `espuma:#hex`. Los colores salen solo de lo que dice el texto de la carta; no se inventan ingredientes.

Notas: render final 128 muestras (adaptativo + OIDN). El fondo crema `#ecdfcc` de la carta se refracta en el vidrio
(el ciclorama es invisible a cámara y a sombras) y la sombra es un *shadow catcher* con luces propias; al final se resta
un velo de alfa <3,5 % para que no quede un rectángulo tenue. Las tazas llevan el mismo sticker NY. El chantillí del
`licuado` y de la Bebida XL sale del tipo de base/nombre, no del texto de la carta de los demás productos.

## Bebidas de la carta (44) -> WebP

- Fondo de las salidas del estudio: se aplana a #ecdfcc (plano ajustado al borde + fundido radial en píxeles de fondo) para que no se vean bordes de tarjeta.
- Render: un proceso por bebida: `Blender -b --python tools/blender/bebidas.py -- --producto "<data-product o slug>"` (salida en `tools/media/crudo/bebidas/<slug>.png`, 1200x1500 con alfa; 128 spp; unos 50 s por render, ~38 min los 44 seguidos).
- Las imágenes de la vitrina son **opacas sobre crema #ecdfcc**, 4:5, 480 y 800 px, q82: `tools/media/carta-export.sh <carpeta-png> ny-workcafe/assets/img/carta` compone sobre #ecdfcc y exporta ambos anchos con `png2webp.cjs`.
- Bebidas frías (frio/soda/jugo/saludable): Blender puro. Calientes y licuado: pasada "re-fotografiar" del estudio (lote 11 de `tools/media/lotes.json`, `tope_usd` 1.5, fuente = render compuesto sobre #ecdfcc en `crudo/bebidas-fuente/`). Salida del estudio 1856x2304: se escala a 1500 de alto y se recorta a 1200x1500 antes de exportar. Se descartan las salidas que inventan arte/crema, cambian la taza o el logo.
