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

K0 sale como `k0-ancho.png` (en `latte3/`) (el plano abierto elegido). Histórico: con este render salían los posters
`k0-*.webp` del antiguo gancho de la home (retirado; ya no existe `ny-workcafe/assets/img/latte/`; la home usa ahora la
secuencia de `tools/blender/banners.py`). Si hiciera falta exportar un fotograma suelto (ffmpeg local no trae
libwebp, por eso `png2webp.cjs`), desde la raíz del repo y con una carpeta de salida propia:

```sh
for w in 960 1600 1920; do
  ffmpeg -y -i tools/media/crudo/latte3/k0-ancho.png -vf scale=$w:-1 /tmp/k0-$w.png
  node tools/media/png2webp.cjs /tmp/k0-$w.png /tmp/k0-$w.webp 82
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

# Banners de la home (`banners.py`)

Animación continua guiada por el scroll detrás de los 4 banners de la home: **216 fotogramas** (24 fps, cámara lenta
x4) en dos encuadres, `d` (16:9, 1280×720) y `m` (2:3, 720×1080; la página usa los pares: 108). **Fondo transparente**
(desde la versión "banners 3D", 2026-12): la página pone el crema `#f1e2d0` y los títulos gigantes (HTML) entre el fondo
y el lienzo, así el vaso, la cuerda y el hielo pasan **por delante** de las letras. Importa `latte.py` sin tocarlo (hielo
latte3, espresso, cintas, pitillo, sticker NY, ciclorama y el grupo de la Nuova Simonelli con sus materiales).

| Tramo (`TRAMOS`) | Fotogramas | Animación |
|---|---|---|
| 01 · El ritual | 0–53 | El grupo + portafiltro arriba (nunca la máquina entera), **solo en parte** (dueño 2026-12-12): más alto y ladeado (`GRUPO_T1`), el borde de arriba corta el maneral; se ven las boquillas, la cesta y el arranque del mango. El vaso G **flota inclinado** (~15° a la izquierda, 6° hacia la cámara) bajo las boquillas con un vaivén leve, y baja un poco mientras caen los dos hilos de espresso dentro; 3 cubos caen al café (el que entra salpica) sobre 3 que ya estaban y 5 cruzan en primer plano por la zona del título (cuerpos rígidos; el vaso es un colisionador **cinemático** que se mueve) |
| 02 · Café y leche | 54–107 | El portafiltro sale por arriba y el hilo se corta y cae; el vaso deriva hacia la zona del título (centro-izquierda en d) y baja; una cuerda de café y leche marmoleados entra desde la izquierda a la altura del título, pasa por detrás del vaso y **se enrosca alrededor** (hélice que lo envuelve, sube por fuera y entra por la boca, `HEL`); 4 cubos orbitan (cinemáticos) |
| 03 · El espacio | 108–161 | La cola de la cuerda se enrosca hacia la boca y cae (corona en `F_IMPACTO`); el vaso se llena de latte en capas (horizontales en el mundo aunque el vaso esté inclinado), se endereza, baja y **se posa** en la mesa imaginaria en `T_C` (148): toca con un canto del fondo, se mece amortiguado (`ASIENTA`) y la **sombra de contacto** crece; el hielo flota y sube; los 4 cubos de la órbita caen a la mesa junto al vaso |
| 04 · Latte Frío | 162–215 | Igual que antes: la cámara se abre; M y P entran deslizando; cae un pitillo verde dentro de P, M y G |

```sh
cd "Sitio web Ny Workcafe"
B=/Applications/Blender.app/Contents/MacOS/Blender
$B -b --python tools/blender/banners.py -- --construir                  # arma la escena, hornea el hielo, guarda el .blend (~25 s)
$B -b --python tools/blender/banners.py -- --frame 0 --encuadre d       # un fotograma final -> crudo/banners/d/f-000.png (RGBA)
$B -b --python tools/blender/banners.py -- --rango 0 215 --encuadre m --paso 2   # un proceso por fotograma (reanuda)
$B -b --python tools/blender/banners.py -- --animatic [--encuadre m]    # 50 %, 20 spp -> crudo/banners/animatic[-m]/ (m: los pares)
node tools/media/banners-animatic.cjs <carpeta-png> d|m <salida>        # animatic sobre una maqueta de la página (ver abajo)
```

- `--construir` hornea la física **una vez** y guarda `tools/media/crudo/banners/cache/banners.blend` (carpeta ignorada
  por git; la caché de cuerpos rígidos va dentro del .blend). `--frame` abre ese .blend y **falla** si la caché no está
  horneada. Lo que cambia por fotograma (cámara, chorros, líquido, cuerda, gotas, pitillos, M/P) lo arma `poner(f, enc)`.
- `--rango`/`--animatic` saltan los PNG que ya existen (`--forzar` los repite) y anotan tiempos en `tiempos.log`; cada
  fotograma se escribe como `f-NNN.tmp.png`, se limpia el velo de alfa y solo entonces pasa a `f-NNN.png`.
- Otras flags: `--calidad final|animatic`, `--prueba PCT SPP`, `--salida CARPETA`, `--paso N`.

## Fondo transparente

- Película transparente + **vidrio transparente** (`film_transparent_glass`, rugosidad hasta `TRANSP_RUGOSIDAD` 0,16): lo
  que se ve a través del vidrio, el hielo y las gotas sale en el alfa (la página y sus letras se ven por el vaso, sin la
  refracción exacta); brillos, reflejos, filos oscuros (banderas negras) y vaho quedan. El latte deja pasar `LATTE_VISTA`
  (0,10) de los rayos de cámara: se entrevé el hielo sumergido (y un poco la página).
- **Espresso del vaso G** (tramos 01–02, `espresso_vaso`): un líquido que solo absorbe sale casi negro con vidrio
  transparente (la luz que lo cruza va al alfa sin su tinte), así que es café opaco con subsuperficie cálida, capas por
  altura (`PAL_INICIO`: más oscuro abajo, crema tostada bajo la superficie, en las coordenadas de `ref_latte_G` con el
  nivel corregido por la inclinación, `nivel_ref`) y deja pasar `ESPRESSO_VISTA` (0,05). El latte de 03 parte de la misma
  paleta: el cambio de material en `F_LLENA` no salta.
- El ciclorama crema existe solo para la luz y los reflejos: invisible a cámara, transmisión y sombras.
- **Mesa imaginaria**: `suelo_receptor` (shadow catcher) en z = 0 (y de −0,60 a 0,48) con tres luces que solo lo ven a él
  (`SOMBRA`: una pequeña arriba para el contacto, una caja grande que aclara la sombra del vaso que flota y una baja
  desde adelante-izquierda, como la principal, que tira la sombra hacia atrás-derecha). `sombra_mesa(f, enc)` escala
  la de contacto y la clave con la altura del fondo del vaso G (`altura_fondo`): de `SOMBRA_VUELO` (d 0,55; **m 0**: la
  sombra del vaso que flota caería bajo la UI pequeña de abajo) a 1 desde `SOMBRA_CERCA`. `SOMBRA_RECEPTOR_VIDRIO`
  (False) haría el receptor visible a través del vidrio: más lento y ya no hace falta. `limpiar_alfa` resta el velo de alfa < 3 % en píxeles de sombra pura. Ya no hay
  cáustica falsa (con alfa solo se puede oscurecer la página, no aclararla).
- **Sombra de contacto** (con la cámara casi a ras de la mesa, la del receptor queda tapada por el fondo del vaso):
  discos planos en la mesa (`SOMBRA_DECAL`, colección `sombra_decal`; solo cámara y transmisión, también se ven a través
  del vidrio) con alfa = opacidad · exp(−(r − radio)/caída), algo corridos hacia atrás-derecha. El de G aparece en los
  últimos 5 cm de la bajada, ancho y tenue, y se aprieta y oscurece al tocar (T_C); M y P lo llevan siempre (entran
  deslizando sobre la mesa); los cubos que caen junto al vaso llevan uno pequeño (`SOMBRA_CUBO`). Se probó un disco
  invisible que solo daba sombra con bloqueadores (*shadow linking*) en las luces del producto: el render tardaba ~3x.
- Salida RGBA 8 bit. Vista Standard (el color del producto no cambia).

## Vuelo del vaso

- `pose_vaso(t)` (matriz de mundo del vaso G; admite fracciones para el desenfoque): claves `VUELO` (centro del fondo,
  altura del punto más bajo sobre la mesa, inclinación lateral, hacia la cámara, giro propio) interpoladas con
  `hermite` (Catmull-Rom: velocidad continua, no se detiene en cada clave) + vaivén de flotación que se apaga antes de
  posarse. Las claves "boca" ponen el centro de la boca bajo las boquillas (`BOCA0`) en el tramo 01. Desde `T_C` el vaso
  se mece sobre el canto del fondo (oscilador amortiguado desde la inclinación y velocidad con que llega) con un bote
  de 0,7 mm; el centro del fondo no se mueve. Después de ~160 queda derecho en el origen: el tramo 04 no cambia.
- La raíz `vaso_G` y el colisionador `rb_vidrio` llevan claves en todos los fotogramas (`animar_vaso`); el hielo del
  fondo se pre-asienta con el vaso quieto en la pose 0.
- Líquido del vaso G: malla en coordenadas del vaso (hija de su raíz) cortada por el plano del líquido
  (`malla_liquido_g`: horizontal en el mundo, con menisco); la normal (`normal_liquido`) sigue la gravedad efectiva (g
  menos la aceleración del vaso, a escala de la cámara lenta, `OLA["escala"]`) con un retardo oscilante amortiguado: el
  café se mece al acelerar, girar o posarse. Las capas del latte usan las coordenadas del vacío `ref_latte_G` (derecho,
  sigue al fondo del vaso).
- Cuerda, corona y salpicaduras se arman en coordenadas del vaso y se llevan al mundo (`_mundo`, `camino`); los hilos de
  espresso caen en vertical desde las boquillas hasta el hielo o la superficie inclinada del café.

## Animatic sobre la maqueta de la página (`tools/media/banners-animatic.cjs`)

Chromium (Playwright del repo) compone cada fotograma con alfa sobre una maqueta: crema, palabra fantasma gigante muy
clara por banner ("Ritual", "Leche", "Espacio"), título Didone en dos colores (café `#2b1a12` + caramelo `#a0622d`; la página usa `#a35a2c`)
detrás del lienzo y UI pequeña delante (abajo a la izquierda en d, abajo en m). Simula un scroll a velocidad constante
con el mapeo de `banners.js` (pausas en el centro de cada banner). Letra: `ny-workcafe/assets/fonts/bodoni-moda-display-600.woff2`
si existe, si no la Didot de macOS. Es una maqueta: las medidas reales son de la página.

```sh
node tools/media/banners-animatic.cjs tools/media/crudo/banners/animatic d /tmp/anim-d [--seg 2.4] [--fps 30]
ffmpeg -framerate 30 -i /tmp/anim-d/v-%04d.png -c:v libx264 -pix_fmt yuv420p -crf 18 animatic.mp4
node tools/media/banners-animatic.cjs <carpeta> d <salida> --cuadros 0,82,134     # revisar fotogramas sueltos
```

## Grupo del tramo 01 (`GRUPO_T1`, `GRUPO_SUELTA`)

El dueño pidió (2026-12-11) que la manopla no se viera completa. En 0–53 `matriz_grupo(t, enc)` sube el grupo `dz` y
lo ladea `inclina` grados alrededor del centro de las boquillas (eje Y del mundo, en el plano de la cámara; > 0 sube el
lado izquierdo, el del maneral): d 8 mm / 16°, m 18 mm / 18°. El maneral sale por el borde de arriba (d: se ve el
cuello cromado y el arranque de la empuñadura; m, con el maneral hacia la cámara `PF_GIRO_M`, el arranque de la
empuñadura en escorzo). Los hilos caen en vertical desde cada boquilla (`boquilla(t, enc, sx)`, analítica: vale para las
claves de desenfoque) y se cortan desde donde estaban. Entre `GRUPO_SUELTA` (46–53), mientras el grupo sube y sale,
la pose vuelve a la de siempre; ya en 53 (la clave de desenfoque de 54) es la anterior, así que **desde 54 todo es
idéntico** (comprobado: f54 d y m con este código y con el anterior difieren lo mismo que dos renders del anterior, ruido
de GPU). Por eso un cambio en el tramo 01 solo pide re-renderizar 0–53.

## Re-renderizar un tramo sin re-exportar toda la secuencia

La secuencia publicada tiene **3 tramos** (162 fotogramas d / 81 m) y `banners.py` sigue definiendo 4: una exportación
completa volvería a traer el banner 04. Para cambiar un tramo, renderizar solo sus fotogramas en otra carpeta y
re-codificar solo esos con `PARCIAL` (mismos ajustes; solo cambia `bytes` del manifiesto):

```sh
B=/Applications/Blender.app/Contents/MacOS/Blender
$B -b --python tools/blender/banners.py -- --rango 0 53 --encuadre d --salida tools/media/crudo/banners/t1/d
$B -b --python tools/blender/banners.py -- --rango 0 52 --encuadre m --paso 2 --salida tools/media/crudo/banners/t1/m
PARCIAL=0-53 bash tools/media/banners-export.sh tools/media/crudo/banners/t1/d ny-workcafe/assets/img/banners/d d 50 1 960
PARCIAL=0-52 bash tools/media/banners-export.sh tools/media/crudo/banners/t1/m ny-workcafe/assets/img/banners/m m 50 2 640
```

Comprobar después la costura (el último fotograma nuevo contra el primero viejo, compuestos sobre el crema) y que el
fotograma 0 siga ≤ 25 KB. `PARCIAL` se comprobó re-codificando fotogramas aprobados: salen idénticos byte a byte.
Así se hizo el 2026-12-12 (tramo 01, `GRUPO_T1`): d 2 379 172 bytes (fotograma 0 15 170), m 897 626 (13 638); costura
53→54 en d 2,534 de diferencia media contra 2,536 antes, 52→54 en m 6,710 / 6,749. Render en el M3 sin otra carga:
mediana 19 s por fotograma en d y 30 s en m.

## Exportar a la página (`tools/media/banners-export.sh`)

WebP con alfa con `cwebp` (libwebp ≥ 1.6, `brew install webp`); reemplaza los fotogramas de
`ny-workcafe/assets/img/banners/{d,m}/` y actualiza `manifest.json` (`d`, `m`: `n, w, h, bytes`; `tramos`, `fijos`,
`tramos_m`, `fijos_m`). Codifica en una carpeta temporal y solo reemplaza si todo salió bien.

```sh
bash tools/media/banners-export.sh tools/media/crudo/banners/d ny-workcafe/assets/img/banners/d d 50 1 960
bash tools/media/banners-export.sh tools/media/crudo/banners/m ny-workcafe/assets/img/banners/m m 50 2 640
```

- Presupuesto (dic. 2026): d 960×540 = 3,80 MB (primera pasada, cada 4º: 0,95 MB; fotograma 0: 15,6 KB; el más
  pesado, del tramo 04: 31 KB); m 640×960, con el encuadre vertical aprobado el 2026-12-11 = 1,46 MB (0,36 MB; 13,4
  KB; el más pesado 25 KB). Límites: ≤ 4 MB d, ≤ 2,5 MB m, primera pasada ≤ 1 MB, f-000 ≤ 25 KB (LCP).
- **Alfa**: el alfa con pérdida de libwebp (`-alpha_q` < 100) cuantiza a pocos niveles por k-medias y la sombra suave
  (y el hielo desenfocado) salía en anillos duros, incluso con `-alpha_q 70`; sin pérdida pesaba el doble. El script
  reduce con alfa premultiplicado, cuantiza el alfa a `NIVELES` fijos (10, más densos abajo) con tramado Bayer 4×4
  solo donde el alfa es un degradado suave (`SUAVE`) y deja que cwebp lo guarde sin pérdida (paleta). Necesita numpy:
  usa el Python que trae Blender (`BLENDER_PY`). RGB: `-q 50 -sns 80 -m 6 -sharp_yuv`.
- `FIJOS` (uno dentro de cada tramo de d; en m se dividen por el paso): si no se da, se conservan los del manifiesto,
  así una exportación de m no deshace los de una de d; sin manifiesto, `30,80,160,212` (el 160: el vaso del banner 03 ya
  posado, para movimiento reducido; antes 134, el vaso aún en el aire). El número de fotogramas y los tramos los lee
  el script de `banners.py` (`N_FOTOGRAMAS`, `TRAMOS`).

## Resto (igual que antes)

- Física: escala de tiempo 0,25, 30 subpasos, márgenes de colisión de 0,2–0,4 mm. Los cubos del fondo se pre-asientan;
  M y P copian el hielo asentado de G. El eje del pitillo se elige entre ese hielo (`elegir_pitillo`). Los cubos del
  primer plano se apagan desde `F_FRENTE_FUERA` (acaban en el piso cerca de la cámara).
- Vaso: highball de vidrio grueso (IOR 1,52, fondo macizo de 22 mm), vaho en parches (`VAHO` 0,012–0,11: sobre las
  letras más oscuras se leía como parches lechosos), ~1.800 gotas de condensación, 7 regueros y el sticker NY.
- Luz: principal cálida, tiras de contraluz, rim alto; banderas negras fuera de cuadro para el filo oscuro del vidrio;
  *light linking* al producto. Desenfoque de movimiento (obturador 0,5) y profundidad de campo f/4 con el foco en el vaso.
- Cada cubo con física es un casco convexo de 48 vértices (oculto) del que cuelga el cubo visible.
- Sin volúmenes con ruido; el líquido son mallas animadas con topología fija y claves de forma t±0,25 (`malla_mb`).
- Tiempos en el M3 (dic. 2026, secuencia final con d y m en paralelo y el equipo cargado): mediana 61 s (d) y 72 s
  (m) por fotograma, 31–140 s, salvo pausas del sistema que coincidieron en ambos procesos (~16 min); d 6,3 h y m 4,4 h
  en total. Un fotograma solo: ~28–60 s; animatic (50 %, 20 spp): ~5–8 s + ~3 s de arranque por proceso; el
  primer render tras cambiar materiales compila kernels de Metal (hasta ~15 min). `--construir`: ~25 s (horneado ~13 s).

# Granos de la intro (`granos.py`)

Capa de granos de café de la sección intro de la home (`data-section="introduce"`): una secuencia con alfa que la página
dibuja en un canvas **a sangre** (el escenario entero bajo el header, mismo `cover` y punto de foco que las `<img>`) sobre
las 3 fotos reales, guiada por el scroll. Dos transiciones, **96 fotogramas** (24 fps; física con escala de tiempo
0,30), en dos encuadres que son renders propios: `d` 16:9 (1280×720) y `m` 2:3 (720×1080), como los banners.

| Tramo | Fotogramas | Animación |
|---|---|---|
| T1 · la foto se vuelve granos (foto 1 → foto 2) | 0–47 | Pared vertical, cámara de frente (105 mm). Un grano entra desde arriba-izquierda, cerca de la cámara (f 0–6: el lienzo solo lleva ese grano y su sombra; debajo la página muestra la `<img>` de la foto 1) y golpea en f 7 (`IMPACTO_UV`, lejos del texto). Desde f 7 el lienzo es el mosaico: la foto 1 proyectada desde la cámara sobre ~550 (d) / ~310 (m) granos con la cara plana (ranura) hacia la cámara, en retículo hexagonal de óvalos solapados en 3 capas. Onda de choque: los cercanos saltan primero y más fuerte, ~10 % salen disparados hacia la cámara (grandes, desenfocados), otros ruedan contra la pared; se voltean, chocan, algunos rebotan en una repisa invisible bajo el borde inferior y salen por la pantalla. Al soltarse el grano ya es cáscara tostada; la impresión de la foto queda solo en el centro de la cara plana (multiplicada por el tostado, con aceite) y se "tuesta" en 2 fotogramas (los que salen hacia la cámara, sin impresión). Lienzo vacío al final |
| T2 · el grano portal (foto 2 → foto 3) | 48–95 | Cámara cenital (50 mm: el bote se lee en perspectiva). Un grano grande (0,28 del ancho en d, 0,40 en m; en m entra más bajo y bota menos) entra rápido girando, golpea en t 5, da un bote alto girando una vuelta sobre su eje largo y uno corto, cabecea y queda con la ranura arriba en `PORTAL_UV` (t ~20); cruje y se abre por la ranura (t 20–28: las mitades ruedan hacia fuera, corte con endospermo denso y la línea de cascarilla del pliegue), saltan escamas de cascarilla (papel fino translúcido) y 20 (d) / 14 (m) granos que chocan entre sí; las mitades se hunden en el portal (t 28–40); por la abertura se ve la foto 3, que crece hasta cubrir la pantalla (t 24–36, suave al entrar y salir). Lienzo vacío al final |

```sh
cd "Sitio web Ny Workcafe"
B=/Applications/Blender.app/Contents/MacOS/Blender
$B -b --python tools/blender/granos.py -- --construir                   # arma, hornea la física (~150 s), guarda el .blend y granos.json
$B -b --python tools/blender/granos.py -- --frame 7 --encuadre d        # un fotograma final -> crudo/granos/d/f-007.png
$B -b --python tools/blender/granos.py -- --rango 0 95 --encuadre m     # un proceso por fotograma (reanuda; aborta nombrando el fotograma)
$B -b --python tools/blender/granos.py -- --animatic [--encuadre m]     # 50 %, 16 spp -> crudo/granos/animatic[-m]/
$B -b --python tools/blender/granos.py -- --componer [--encuadre m] --destino CARPETA   # animatic[-m].mp4 + fijos
$B -b --python tools/blender/granos.py -- --datos                       # recalcula granos.json desde el .blend horneado
```

- **Fallos**: una excepción en el script sale con código 1 (Blender por sí solo sigue y sale con 0; el script la atrapa,
  y `$B -b --python-exit-code 1 --python …` hace lo mismo para lo que pase antes). `--construir` borra primero el
  `granos.blend` y el `granos.json` anteriores: si falla, no queda una escena vieja que `--rango`/`--frame` usarían.
  Cada fotograma se renderiza y limpia (`limpiar_alfa`) como `f-NNN.tmp.png` y solo entonces pasa a `f-NNN.png`, así
  `--rango` no reanuda sobre un PNG sin limpiar.
- **Un render por proceso** (Metal tumba Blender 5.3 en el tercero de una sesión). `--frame` abre
  `tools/media/crudo/granos/cache/granos.blend` y **falla** si la caché de cuerpos rígidos no está horneada
  ("ejecuta primero --construir"). `--rango`/`--animatic` saltan los PNG que ya existen (`--forzar`), anotan tiempos en
  `tiempos.log` y copian `granos.json` junto a los PNG. Otras flags: `--calidad final|animatic`, `--prueba PCT SPP`,
  `--salida CARPETA`.
- Constantes al inicio: `N1`, `N`, `T1`, `T2`, `TS`, `MARCO`, `PX_MARCO`, `FOCO` (punto de foco por foto y encuadre),
  `IMPACTO_UV`, `PORTAL_UV`, `LUCES`, `LENTE`, `EMPUJE`, `F_T1`/`F_T2`, tiempos de T2 (`T_ATERRIZA`, `T_ABRE`, `T_HUNDE`,
  `T_LENTE`, `T_SALTAN`, `TS_P`).
- **`granos.json`** (en `crudo/granos/` y junto a cada carpeta de PNG): `n`, `fps`, `t1`, `t2`, `impacto` (primer
  fotograma opaco de T1); por encuadre `w`, `h` del lienzo; por foto y encuadre el recorte `cover` (`object_position`,
  `recorte_1920`, `recorte_rel`); **`camara`** por encuadre y fotograma `{s, ax, ay}`: la cámara "respira" (se acerca a la
  acción y vuelve; `s = 1` en el primer y último fotograma de cada transición) y el plano de la foto escala `s` alrededor
  del ancla `(ax, ay)` (fracción del escenario): la página aplica lo mismo a las `<img>` bajo el lienzo (foto 2 en T1;
  fotos 2 y 3 en T2); y **`portal`** por encuadre, un objeto por fotograma de T2 `{cx, cy, w, h, rot, s, dx, dy}`: lente de
  dos arcos en coordenadas de pantalla del escenario (ya incluye la cámara): centro `cx`, `cy` (fracción del ancho / alto),
  cuerda `w` y grosor `h` en anchos de escenario, `rot` en grados (horario); la foto 3 va con
  `translate(dx·W, dy·H) scale(s)` alrededor del centro y, encima, la transformación de `camara`.
- Fotos: `ny-workcafe/assets/img/v2/cafe{6,2,5}-1920.webp` → PNG con ffmpeg en `crudo/granos/fotos/` (+ `cafe6-d.png` /
  `cafe6-m.png`: el recorte de la página ya escalado con lanczos al tamaño del render, un texel por píxel).
  **Tienen personas: solo en local, nunca a modelos generativos ni servicios.**
- Costura de T1 (f 7 = foto 1): vista **Standard**, caras del mosaico en **emisión pura** (UV proyectada desde la cámara
  en reposo), filtro de píxel 0,6 y sin denoiser en ese fotograma, f/64 y sin desenfoque de movimiento; un plano de
  respaldo con la misma foto tapa las rendijas sub-píxel y la onda se lo "come" (atributo `radio`) por delante de los
  granos que se sueltan. En reposo los granos solo los ve la cámara (`poner()` apaga sus rayos de
  sombra/difusos/brillo hasta que se sueltan: el sombreador no basta, Cycles no evalúa así los rayos de sombra).
- Grano (`forma_grano`): óvalo 10,5 mm × 0,74 × 0,52, lomo abombado, cara plana algo convexa, ranura en S estrecha y
  profunda con el pliegue alrededor, forma irregular y ±5 % de tamaño. Material (`nodos_tostado`): tueste medio a oscuro
  con manchas y tono por grano, puntas más tostadas, la línea pálida de cascarilla en la ranura, rugosidad 0,36–0,62,
  aceite en parches y distinto por grano (coat con relieve), arrugas a lo largo, poros y grietas finas; el grano portal
  lleva más relieve y grietas. El grano portal lleva menos cascarilla en la ranura y arrugas más cortas (a tamaño grande la banda de la ranura se
  leía como corteza). Corte del grano portal (`mat_interior`, uno por encuadre con el perfil real del corte):
  endospermo marrón medio casi uniforme, mate y de grano muy fino, una franja fina más tostada junto a la cáscara y la
  línea pálida de la cascarilla del pliegue que nace en la ranura y se curva hacia dentro; las mitades giran menos
  (0,95 rad) y se separan más, así se ve poco corte. Cascarilla (`malla_escama`, `mat_cascarilla`): tiras de papel
  finísimo enrolladas, dorado pálido, fibrosas, translúcidas y con borde rasgado (alfa).
- Física: casco convexo de baja resolución (oculto) por grano; los granos esperan cinemáticos y se sueltan animando 1
  fotograma de movimiento (Bullet hereda velocidad lineal y angular). 24 subpasos, márgenes de 0,2 mm. El grano portal y
  sus mitades son cinemáticos (animación analítica de cuerpo rígido, `pose_portal`); granos pequeños, escamas y esquirlas
  salen de la abertura (los que vuelven a caer se hunden bajo el receptor: caen dentro del portal).
- Luz: principal suave arriba-izquierda (brillo especular en el aceite), relleno, rasante y contraluz cálido que separa
  los granos de las fotos oscuras (los contraluces de T1 no proyectan sombra: no rayan el receptor); sombra en el receptor (*shadow catcher*, película transparente) solo sobre el plano
  de la foto; `limpiar_alfa` resta el velo de alfa <3 %. Desenfoque de movimiento (obturador 0,3) y profundidad de
  campo con el foco siguiendo a la cámara (f/9 en T1 en vuelo, f/13 en T2; en T2 el foco sigue al grano portal en el bote).
- `--componer` simula la página a sangre (d 1280×720, m 600×1200): header carbón, foto a sangre con la cámara viva,
  foto 3 por la lente, lienzo de granos, texto crema (bloques) sobre un velo oscuro (izquierda en d, abajo en m), 3
  puntos; costuras: la sección sube desde el crema `#f1e2d0` del banner con un degradado crema → transparente que se va
  con el scroll, y al final un degradado transparente → carbón `#1b1a18` y "La carta" debajo.

# Brunch privados: el saco del letrero y la ventana de la finca (`privados.py`)

`privados.py` (2026-12-15) arma dos escenas para `brunch-privados.html`; reutiliza de `granos.py` el grano tostado
(`forma_grano`, `mat_tostado`) y de `latte.py` los ajustes de render (Cycles en GPU Metal, vista Standard). Todo con
fondo transparente. Un render por proceso (como siempre con Metal); la caída va en CPU en un solo proceso (34 fotogramas
pequeños, ~2 min).

```sh
cd "Sitio web Ny Workcafe"
B=/Applications/Blender.app/Contents/MacOS/Blender
$B -b --python tools/blender/privados.py -- --saco d                  # crudo/privados/saco-d.png  (región de la foto, 423x422)
$B -b --python tools/blender/privados.py -- --saco m                  # crudo/privados/saco-m.png  (480x300)
$B -b --python tools/blender/privados.py -- --caida d --prueba 100 64 # crudo/privados/caida-d/0001..0034.png + caja.json (CPU)
$B -b --python tools/blender/privados.py -- --caida m --prueba 100 64
for c in marco planta postigo-i-frente postigo-i-dorso postigo-d-frente postigo-d-dorso; do
  $B -b --python tools/blender/privados.py -- --ventana $c --prueba 100 96   # crudo/privados/ventana/<capa>.png
done
$B -b --python tools/blender/privados.py -- --prueba-foto d --prueba 50 32  # el saco en el encuadre entero de la foto (control)
tools/media/privados-export.sh                                       # -> ny-workcafe/assets/img/privados/*.webp
```

**El saco (cabecera).** Costal de yute/fique pesado (segunda versión, 2026-12-17, tras la revisión: "parecía una bolsa de
ropa a cuadros rosada"): se asienta y se ensancha abajo, cuello con pliegues flojos y la boca doblada hacia fuera en un
rollo grueso y desigual, vencida. Tejido procedural de tafetán flojo e irregular (hilos de ~7 mm de paso, ondulados, de
grueso desigual por hilo, huecos oscuros), vetas de fibra a lo largo de cada hilo, pelusa (sheen + relieve fino) y
manchas de uso; dorado-tostado a pardo cálido (un Hue/Saturation final lo aleja del naranja/rosado que daba la luz
cálida). Sin cuadros: el color varía a lo largo del hilo, no por bloques. Granos: el de `granos.py` con la rampa más
oscura y cálida (espresso/chocolate) y menos brillo de laca (el gris violáceo venía de los reflejos fríos del entorno y
la ventana, no de la exportación: el PNG y el WebP dan el mismo color, vista Standard, alfa sin premultiplicar); la
mitad con la ranura hacia arriba. Un domo de granos en la boca, un montón generoso recostado contra el saco y su lengua
hacia la cámara, granos sueltos, granos atorados en el doblez, cerezas rojas/pintonas (1,9 cm) y dos hojas de café con
una ramita. Los granos de los montones son solo la capa de arriba (muestreo por dardos sobre una superficie z = h(x, y))
con un relleno oscuro debajo. Luz del salón casi neutra (5000-6000 K: la foto ya está balanceada) y un mundo cálido más
fuerte, que en el *shadow catcher* da la oclusión y la sombra de contacto en el piso. `privados-export.sh` lo desenfoca
0,6 px y le pone grano de luminancia, como la foto. La cámara es la de la foto `cafe4` (vertical 1920x2560): a 1,25 m,
nivelada (−1,1°), focal 1924 px (26 mm equivalentes; cuadra con la altura de las sillas a ~3,2 m), horizonte en Y = 1242:
el saco (40 cm hasta el doblez, base en fy 0,91 para que a 1366x657, donde la foto se corta en fy 0,948, se vea entero)
queda a escala en el piso. `REGION_D` (fracciones de `cafe4-banda`, Y 717-1997 del original): x 0,565-0,785, y 0,67-1 =
el único piso sin personas (entre las sillas del centro y el señor de gris); nada suelto se pone a menos de 10 px de sus
bordes (`dentro()`). La página la coloca en esas mismas fracciones de la foto pintada (cover, 50 % 56 %). Teléfono: la
banda de 18 rem no enseña piso (el texto la tapa), así que `cam_m` (50 mm, desde arriba) hace un bodegón para la esquina
de abajo a la derecha del letrero. Caída: tres granos que asoman por el doblez, ruedan, caen y rebotan dos veces hasta el
montón (`CAIDA`, 34 fotogramas a 12 fps); todo lo demás es holdout sin sombra; `caja.json` = la caja de su recorrido en px
del render (la tira de sprites se recorta a ella; sus porcentajes van en `privados-efectos.css`).

**La ventana (En todos los paquetes).** Vano 0,84 x 1,14 m, marco de 8,5 cm con chambrana, cornisa y alféizar con
ménsulas; postigos de cuarterones (largueros, tres travesaños, dos tableros con realce), bisagras en ese y pasador de
hierro; matera de barro con una mata de café (ramas cruzadas, hojas opuestas, racimos rojos y verdes). Madera natural
envejecida: veta de anillos distorsionados, poros, desgaste claro en aristas y parches, mugre en las juntas (AO), tonos
habano/café. Luz de mañana: sol 4600 K desde arriba a la izquierda, cielo azulado y rebote del patio. Cámara ortográfica
de frente, 6° desde arriba (se ve el alféizar); el vano en el marco (960x1150): x 18,18 %, y 11,95 %, 63,64 % x 71,70 %.
Los postigos se renderizan de frente sin inclinar, cada uno del tamaño de su mitad del vano (304x829); el dorso, girado
180° sobre su eje y con la madera interior (menos curtida). La matera se renderiza sola (el marco invisible a cámara) y se
recorta a su alfa (`privados-export.sh` imprime su caja en fracciones del marco para el CSS).

# El metro de la oferta de 24 oz (`metro.py`, 2026-12-18)

El metro elevado de Nueva York al atardecer detrás de "Bebidas calientes de 24 oz por $10.000" (home, `section.ritual`):
andén al aire libre con la franja amarilla táctil, dos vías (durmientes, rieles con la cara de rodadura pulida, tercer
riel con su tabla), pasarela de baranda naranja, avenida de ladrillo (fachadas con marcos, dinteles, alféizares, aires
acondicionados, cornisas, escaleras de incendio y tanques de agua; bruma 5x para que se queden atrás) y un skyline
genérico con bruma cálida y una aguja tipo Empire State. Sin logos ni marcas (el letrero LED dice "24 oz Express"; ni
MTA ni rutas reales). El tren: 6 carros de acero inoxidable cepillado (anisótropo, chapa ondulada, chorreones, faldón
sucio, parches apagados), puertas y ventanas con huecos de verdad (booleana sobre una carcasa con grosor), interior
iluminado, frente negro con puerta de acero, faros (bloom en el compositor) y marcadores ámbar. Llega desde 250 m y frena
con desaceleración constante hasta `Y_PARADA` (90 % de los fotogramas), con un leve cabeceo que se asienta.

Luz: un cielo físico (`MULTIPLE_SCATTERING`) por un tinte de atardecer por altura y un halo hacia el sol (`grupo_color_cielo`),
el sol a 3,5° casi en la línea de la vía (12° a la derecha del punto de fuga: el costado del tren se enciende rasante y la
ciudad queda a contraluz). La bruma es un grupo de shader en cada material (`bruma`): mezcla con el color del cielo en la
dirección de la vista según la distancia (sin volúmenes: sin ruido, determinista). AgX, contraste medio-alto.

Cámaras: **d** 1600x900, 32 mm, mirando a lo largo de la vía con desplazamiento de lente (`shift_x` −0,06): el punto de
fuga en x ≈ 0,56 (a la izquierda de la tarjeta de texto) y el frente parado en x 0,33–0,50 (entre la foto y la tarjeta).
**m** 720x1560, 25 mm, su propio encuadre en retrato (no un recorte): cielo arriba para el texto, el tren parado en la
franja del medio (techo en el 38 % del render) y la vía y la franja amarilla abajo, bajo la foto.

```sh
B=/Applications/Blender.app/Contents/MacOS/Blender
$B -b --python tools/blender/metro.py -- --foto d-parado          # look-dev (también d-llega, m-parado, m-llega)
$B -b --python tools/blender/metro.py -- --letrero                # el letrero de la entrada (alfa, ortográfico)
sh tools/blender/metro-render.sh d m                              # placas + capas del tren (un proceso por imagen)
$B -b --factory-startup --python tools/media/metro-export.py      # -> ny-workcafe/assets/img/metro/ + manifest.json
```

- **Placa + capa del tren.** La cámara no se mueve: `--placa v` renderiza todo menos el tren (256 muestras, ~28 s) y
  `--tren v --frame N` solo el tren con película transparente y la colección `fondo` en *holdout* (tapa al tren donde va
  delante; 128 muestras, ~6 s). El receptor de sombras NO sirve: también recoge la emisión de la bruma y deja alfa en toda
  la vía (157 KB por fotograma en vez de 4–20). Se pierde la sombra de contacto del tren (el sol va delante: cae debajo y
  detrás) y la luz de los faros sobre los rieles.
- **Exportar** (`metro-export.py`): placa WebP q78; cada capa recortada a su caja de alfa (+2 px) con `cwebp -crop`
  (q80, alfa q85); `fijo.webp` = placa + el último fotograma (movimiento reducido / sin JS); `letrero.webp` a 720 px. El
  manifest guarda por fotograma `[x, y, w, h, sx, sy]` (la caja y un punto opaco para la sonda del primer dibujo).
- **El letrero** (`--letrero`): el panel negro va VACÍO (el texto es HTML); `letrero()` devuelve las fracciones del panel
  en el cuadro (izq 9,78 %, arriba 53,85 %, ancho 86,96 %, alto 39,74 %), que usa `.metro-letrero__panel` en `index.html`.
- Las fotos de referencia del dueño (tren elevado, andén de 57 St, letrero "Subway") fueron solo referencia: no se
  calcaron, no se suben a ningún lado ni están en el sitio.

## Segunda vuelta: "metro real" (2026-12-18, rama `metro-real`)

El dueño: "que el tren que llega sea un poco más realista, como el metro"; "integra bien la foto que había, la de la
mano con el vaso, en la inmersión"; y luego "ponle reflectores a la imagen … que parezca una valla gigante".

- **El tren.** `frente()`: nariz de acero con borde redondeado (anillos del perfil) y cara frontal con los huecos de
  verdad (`cara_frente()`: booleana EXACT); dos paneles negros con laca, parabrisas con goma y vidrio oscuro
  (`parabrisas`), limpiaparabrisas, faros bajo lente con bisel cromado y piloto rojo, marcadores ámbar, puerta de acero
  con ventana, bisagras y manija, letrero LED en su carcasa, placa "2412" (texto de Blender), agarraderas, estribos,
  defensa antitrepadora de cinco nervios, enganche (vástago, cabeza, caja eléctrica), bocinas y mangueras; detrás, la
  cabina oscura (consola con luces, asiento, tabique con la luz tenue del salón). Costados (`detalles_carro`): marcos de
  puerta, juntas de los bolsillos y de los paneles, bandas de roce, filas de remaches (en el shader: `mat_acero`),
  letrero LED lateral, números de carro en placas, mamparas y pasamanos. Techo: nervaduras y dos equipos de aire. Entre
  carros: fuelle de goma, barreras con resorte, cables y barra de acoplamiento. Bogies (`bogie()`): bastidores con perfil,
  cajas de grasa, resortes primarios y secundarios (hélices), ruedas con pestaña, ejes, motores, zapatas y cilindros de
  freno. Acero anisótropo 0,85 con la tangente de la UV (a lo largo en los costados, horizontal en las caras de frente).
- **Desenfoque de movimiento**: `pose_tren` anima la raíz en los cuadros 0-1-2 de la escena con la velocidad de ese
  momento de la frenada (`V0` 17 m/s por `1 - tm`) y un obturador de 1/25 s; Cycles desenfoca en el cuadro 1. Es leve:
  el tren viene casi de frente a la cámara.
- **La valla** (`valla()`, `VALLA`): un edificio de ladrillo pegado al elevado (x −7,85) con su medianera hacia la
  cámara en y = 31; la foto de 24 oz (`extra-ta-1920.webp`, la del sitio, como textura local; recortada a 4:5 quitando
  48 px abajo y 60 arriba: la mano y el vaso enteros) de 8 x 10 m en un marco hondo con bisel, pasarela de rejilla con
  baranda, rodapié y ménsulas, escalera de gato con aros, caja eléctrica con su tubo, y cinco reflectores en brazos
  largos desde la baranda, inclinados hacia arriba (luces spot de 2600 W, 3000 K aprox.). La medianera está a contraluz
  del sol: la valla se lee por sus reflectores (más luz abajo, menos arriba, derrame en el ladrillo), un relleno de área
  invisible a la cámara (el rebote), un volumen tenue delante (`mat_haz`: dispersión con densidad que se apaga a los
  bordes, para los haces en la bruma) y un halo de emisión de volumen en cada reflector (`mat_halo`: las lentes miran a
  la lona; desde la calle se ve su resplandor). La lona lleva bruma 1,2 (las fachadas cercanas, 5) y algo de mugre.
  Las dos cámaras ven la misma valla; el volumen está en `fondo` (holdout en las capas del tren).
- **Cámaras.** **d** sin cambios (la valla en x 0,045–0,28 y y 0,10–0,62 del render; el frente parado en 0,33–0,50).
  **m** nueva: al borde del andén (1,9, 0, 2,4), 27 mm, 15,5° a la izquierda, `shift_y` 0,04: la valla a la izquierda
  (u 0,03–0,43) y el frente del tren parado a la derecha, más grande que antes (u 0,49–0,87); el punto de fuga en
  u 0,94, así el tren llega a la vista desde el fondo. **f** (el frente de cerca) y **v** (la valla de cerca, sin el
  tren) son de look-dev: `--foto f-frente`, `--foto v-valla`.
- `metro-export.py` guarda además `manifest[v].valla` = la caja [x0, y0, x1, y1] del marco de la valla en px del render
  (proyectada con la cámara y `VALLA`): las pruebas comprueban que ningún fotograma del tren la tapa y que se ve entera.

# El marco de café de la tarjeta de 24 oz (`marco_cafe.py`, 2026-12-18)

Los adornos de dos esquinas opuestas de la tarjeta (arriba a la derecha, `ne`; abajo a la izquierda, `so`, la misma
composición girada media vuelta con otra semilla): dos ramitas leñosas que nacen en la esquina (dos pares de hojas cada
una, las de afuera más grandes), un racimo de cerezas ovaladas de varias maduraciones (rojas, carmín, pintona, verde),
granos tostados y cerezas sueltas derramados por los cantos. Piezas y materiales de `granos_crema.py` / `privados.py` /
`granos.py`; cámara cenital ortográfica (0,30 m, 720 px), fondo transparente, sin sombra (la pone la página). La esquina de
la tarjeta cae en el 70 % / 30 % de la imagen (`ESQUINA`).

```sh
$B -b --python tools/blender/marco_cafe.py -- --esquina ne --prueba 100 256
$B -b --python tools/blender/marco_cafe.py -- --esquina so --prueba 100 256
sh tools/media/marco-cafe-export.sh      # -> ny-workcafe/assets/img/marco-cafe/{ne,so}.webp (480 px)
```

# De la finca a NY: "Brunch y eventos privados" de la home (`finca_ny.py`, 2026-12-21)

La vista detrás de la sección de eventos privados (spec `docs/superpowers/specs/2026-12-21-home-privados-finca-ny-design.md`):
desde el pretil de piedra de una terraza, al atardecer. En el pretil, en el centro, la taza de NY Workcafe (la taza de
cerámica `caliente` de `bebidas.py` con el sticker NY de `latte.py`, un latte con corazón) con una ramita de café de
`privados.py` (hojas, cerezas maduras y pintonas) y granos de `granos.py`; el vapor sube y se abre en **dos arcos**, uno
hacia cada mundo, que bajan hasta perderse en la bruma de cada lado (`vapor()`, `VAPOR`: tiras finas con alfa de
hebras, sin volúmenes: determinista). A la izquierda el **Eje Cafetero** (`eje_cafetero()`, `altura()`): la loma A con
los surcos de café en la cara que mira a la cámara (`surcos()`: ~5.900 cafetos instanciados con nodos de geometría desde 5
variantes de `cafeto()`, con racimos de cerezas), una cañada con guaduales (`guadual()`), árboles de sombrío
(`arbol_sombrio()`: racimos de hojas, sin esferas), la loma B con potreros, monte y palmas de cera (`palma_cera()`), bruma
en el collado y el valle (`mat_bruma_niebla`) y la cordillera lejana. A la derecha **Nueva York** (`nueva_york()`):
una manzana de ladrillo (las fachadas, el ladrillo y la bruma de `metro.py`) con escaleras de incendio de barrotes
(`escalera_incendio()`), tanques de agua de duelas con aros, patas y riostras (`tanque_agua()`), una segunda fila más alta
y un skyline genérico (con una aguja art déco genérica) en la bruma. Sin marcas ni letreros.

Luz: el sol bajo (7°) a la izquierda y detrás de la cámara (`MT.SOL_AZ` −132°), dorado; el cielo es un grupo propio
`cielo_color` (`grupo_cielo_propio`, `CIELO`: bruma dorada clara arriba, más ámbar en el horizonte) que reemplaza al de
`metro.py` antes de que este lo arme, así la bruma de cada material usa el mismo color; para la luz el cielo rinde
`CIELO_LUZ` (la cámara lo ve entero). AgX, Medium High Contrast, exposición 0,25 (`FNY_LOOK`/`FNY_EXPO`/`FNY_CIELO` para
pruebas). Relleno de producto (luz enlazada a la colección de la taza).

**Capas para el parallax.** La cámara no se mueve; cada capa es entera (las otras, invisibles para la cámara pero dando
luz, sombra y reflejos), así al desplazarse en la página se ve lo de detrás: `fondo` (cielo, cordillera, skyline; opaca),
`medio` (las lomas, la guadua, las palmas, la bruma, NY; alfa) y `taza` (el pretil, la taza, la ramita, los granos y el
vapor; alfa). Encuadres: **d** 2400x1000 (12:5, 30 mm, la taza a 0,66 m) y **m** 1000x1250 (4:5, 34 mm vertical, su
propia cámara a 0,70 m). Render final: fondo y medio 256 muestras, taza 384 (en el M3: d 35 / 62 / 104 s, m 26 / 36 / ~60 s).

```sh
B=/Applications/Blender.app/Contents/MacOS/Blender
$B -b --python tools/blender/finca_ny.py -- --encuadre d --capa completo --pct 40 --spp 32   # look-dev (todo junto)
$B -b --python tools/blender/finca_ny.py -- --muestra                                       # las plantas sueltas
sh tools/blender/finca-ny-render.sh d m                    # las 6 capas -> tools/media/crudo/finca-ny/{d,m}/
BPY=$(ls /Applications/Blender.app/Contents/Resources/*/python/bin/python3.* | head -1)
"$BPY" -I tools/media/finca-ny-export.py d m               # -> ny-workcafe/assets/img/finca-ny/ (+ cajas.json)
```

`finca-ny-export.py` (numpy + ffmpeg + cwebp): el mismo retoque a las tres capas (saturación 1,16, contraste 1,06), el
fondo y el medio apenas desenfocados (profundidad; en alfa premultiplicado), las capas con alfa recortadas a su caja (+2 px,
sus % van a `CAJAS` en `assets/js/finca-ny.js`) y `fijo.webp` = las tres compuestas (movimiento reducido y sin JS). Deja
el compuesto completo en `crudo/finca-ny/<v>/completo-final.png`. Bytes: ver la sección 24 de la verificación.

## Vuelta de realismo (2026-12-23)

Tras la primera revisión ("Nueva York parece una maqueta", "todo lavado en sepia", "el cafetal turbio", "el vapor
parece una fuente", "envés blanco en la ramita"):

- **Nueva York.** Un edificio de ladrillo **cerca** (frente a 52 m, costado al valle; `edificio_real`): a esa distancia
  se lee el aparejo de `ladrillo_av` de `metro.py` (mortero, relieve, chorreones, hollín). `fachada_real` hace el muro
  con huecos de verdad: mochetas de 30 cm, el vidrio al fondo (refleja el cielo), bastidor de guillotina, dintel y
  alféizar de piedra, cortinas en ~30 %, ~7 % encendidas (cálidas), aires acondicionados y **chorreones de mugre bajo
  cada alféizar** (`mat_mugre`, calcomanía con alfa). `cornisa` con ménsulas y friso; pretil con remate; escalera de
  incendios con barrotes más gruesos alineada a los pisos (sus sombras caen en el ladrillo); el tanque de agua en la
  azotea. La manzana de 150-175 m usa las mismas fachadas, con dos cuerpos retranqueados más altos; la fila de 250 m
  sigue con las de `metro.py`. Skyline: 230 torres con retranqueos, coronas y mástiles (las del centro, detrás del
  vapor, más bajas) y un suelo lejano.
- **Bruma solo lejos.** `grupo_bruma_propio` reemplaza `cielo_bruma` de `metro.py`: nada hasta `BRUMA_D0` (230 m),
  luego escala `BRUMA_D` (2,6 km): el cafetal, el edificio y la manzana nítidos; la loma B apenas; la cordillera y el
  skyline se desvanecen. Los planos de niebla solo desde 300 m. La luz del cielo que llena las sombras es fría
  (`LUZ_CIELO`); la cámara sigue viendo el cielo dorado (contraste de color con el sol). El cielo arriba, menos marrón.
  En la exportación: punto negro, contraste 1,08, saturación 1,1; solo el fondo se desenfoca.
- **Cafetal.** Cinco cafetos al pie de la terraza (`CERCA`, un bancal en `altura()`) cuyas copas asoman sobre el pretil:
  hojas elípticas verde oscuro brillantes (`coat` 0,7) y racimos de cerezas en los nudos; los surcos de la loma A con
  verdes más ricos y tierra roja; menos racimos por rama (la masa roja turbia de lejos). **Guadua**: culmos gruesos
  (r 11 cm) con nudos cada ~40 cm (`mat_guadua`: anillo pálido con borde oscuro y relieve), que se arquean de verdad, y
  follaje más tupido.
- **Vapor.** `trazo_vapor`: hilos que suben del café retorciéndose (ruido de Perlin creciente), se frenan y se van de
  lado; 7 hacia la finca (suben más, llegan más lejos), 6 hacia NY (más bajos, se deshacen sobre la azotea y el tanque),
  5 que solo suben; cada uno se deshace en un punto distinto (`fin` de `mat_vapor`) y con hebras más rotas: nada de
  arcos simétricos. Sobre el cielo claro el vapor tenue desaparecía en el render final: los hilos laterales llevan alfa
  0,6-0,85 y la emisión baja a 0,7 (más claro que el cielo, con el lado sin sol algo gris), y el cielo de arriba es un
  poco más hondo (`CIELO`).
- **Ramita del pretil.** Las mitades curvadas de las hojas salían casi blancas: era el reflejo grande del relleno de
  producto (luz enlazada a la colección `producto`) en una hoja con laca, más el envés verde muy pálido de `privados.py`.
  Ahora la ramita y los granos van fuera de esa colección (solo el sol y el cielo), con `mat_hoja_cerca` (verde de cafeto
  por las dos caras, nervios, brillo satinado) y hojas menos curvadas.

# Del aire a la esquina: "Te esperamos en la Calle 22 # 23-23" de la home (`ubicacion.py`, 2026-12-28)

La bajada detrás de la última sección de la home (spec `docs/superpowers/specs/2026-12-28-home-ubicacion-aire-design.md`):
desde lo alto, al noroeste de Manizales, con la ciudad sobre su cuchilla y el Nevado del Ruiz detrás, la cámara baja
hasta quedar a ~85 m sobre la esquina noroeste de la Plaza de Bolívar, mirando al sureste: la Plaza abajo a la
izquierda (solo en d), la Catedral Basílica, la esquina de la Calle 22 con la Carrera 23 y, 23 m más allá, el pin dorado
de NY Workcafe en el andén frente a la puerta del Concha López, con el Nevado al fondo. (La primera versión terminaba en
el eje de la Calle 22 al sur del café mirando al norte; desde ahí la esquina quedaba justo detrás del pin y los
letreros lo tapaban. Mirando al sureste, la esquina y el pin se separan y la Catedral queda en medio del camino.) La luz pasa de dorada (sol a 7,5°) a la de la puesta
(3,6°) y se encienden vitrinas, ventanas, faroles y los reflectores de la Catedral. Sin modelos de terceros ni IA (US$0).

**Datos reales** (`ubicacion_datos.py`, se corre una vez con el Python de Blender; baja con curl, User-Agent genérico, y
deja todo en `tools/media/crudo/ubicacion/`, gitignored):
- OpenStreetMap por Overpass (© colaboradores de OpenStreetMap, ODbL; el crédito está siempre a la vista en la página):
  ~11.800 huellas de edificios a 1,6 km del café (pisos de OSM cuando los tiene; si no, por el área: el centro histórico
  de 3 a 6 pisos con alguna torre), las calles a 2,2 km (ancho por tipo, adoquín donde OSM dice `sett`), plazas, parques,
  usos del suelo, los ~50.000 centroides de edificios a 9 km (las casas lejanas y sus luces) y las vías a 9 km (filas de
  faroles).
- El relieve: teselas "terrarium" del conjunto abierto de AWS (SRTM) a z9 (100 km: las cordilleras del horizonte), z11
  (34 km: el Nevado), z13 (7 km) y z15 (1,4 km, suavizado: el SRTM trae algo de los edificios). Con curvatura de la
  Tierra y refracción. Cada rejilla se funde con la más gruesa en su borde (sin escalón).
- La puerta: el cruce de los ejes de la Calle 22 y la Carrera 23 en OSM, 23 m por la Calle 22 hacia el sur, sobre la
  fachada oeste del Concha López (way 538813982): **5.0668466, −75.5175604** (el `mapa.webp` y el JSON-LD usan el centro
  de la huella del mismo edificio, 5.0668299, −75.517433). `--distancias` imprime las distancias a pie desde la puerta por
  la red de calles de OSM (la Plaza de Bolívar se cruza a pie): Catedral 41 m (cruzando la Carrera 23), Plaza de Bolívar
  98 m (1 cuadra), Gobernación 176 m (2 cuadras), Palacio de Justicia 46 m.

**La escena** (`ubicacion.py`): terreno de cuatro rejillas con coberturas por vértice (ciudad, monte, cafetal, potrero:
de los usos de OSM y, donde no hay, por pendiente, altura y ruido) y un shader con surcos de café que siguen las curvas
de nivel, potreros por parches, dosel del monte, tierra roja en lo muy empinado, páramo, roca y nieve en el Nevado;
árboles instanciados (geometry nodes, cinco prototipos de un objeto cada uno: las instancias de colección con "Pick
Instance" hacían que Cycles tardara más de 15 minutos en sincronizar); los edificios del centro extruidos con pretil
(fachada procedural sobre UV en metros: paleta por edificio, ladrillo a la vista en algunos, vanos verticales o corridos,
vidrio que refleja el cielo con cortinas, marcos, entrepisos, vitrinas, mugre), tanques negros y cuartos de máquinas en las
azoteas; las casas lejanas como cajas instanciadas alineadas con su calle; calles con andenes, cebras en la esquina,
faroles con luz (los cercanos) y carros; la Catedral modelada aparte (planta en cruz sobre la huella de OSM, naves con
contrafuertes y pináculos, cuatro torres menores, la torre central de ~106 m con linterna y aguja, reflectores); la Plaza
con el Bolívar Cóndor; el pin (`PIN_R` 8,5 m de cabeza, `PIN_HC` 26 m: un marcador más alto que una casa, aplanado de
frente y girado hacia la cámara; disco carbón con el logo en crema y algo de emisión, como el del header: con el disco
crema el logo se lavaba; al llegar, un aro de luz en el piso, un foco cálido encima que deja un charco de luz en la
calle, `PIN_CHARCO`, y un brillo suave delante de la cara, `PIN_CARA`); el poste de la esquina con sus dos letreros verdes a tamaño real (los nombres legibles van en HTML);
cirros altos. Cielo de dispersión múltiple de Blender; bajo el horizonte un color de horizonte cálido hacia el sol.

**La bruma solo lejos** (compositor): por la distancia real (pase Position), nada hasta 1,5 km y luego
1 − e^(−(d − 1,5 km)/25 km), hacia un color de horizonte que cambia con la dirección (cálido hacia el sol). Solo sobre lo
que no es cielo: el pase Environment da la parte de cielo de cada píxel (en las siluetas, parcial; sin esto quedaba una
raya oscura en el horizonte). Luego un balance de color (luces algo cálidas, sombras algo frías) y un bloom suave.

**Cuidado**: `cam.matrix_world` no está al día justo después de mover la cámara; `_main` llama a
`view_layer.update()` antes de armar el compositor y orientar el pin (si no, la bruma se mide desde el origen y el pin
mira de lado).

**El trayecto** (`ubicacion_camino.py`, matemática pura sin bpy; 2026-12-29, el dueño: "que el movimiento no se vea tan
brusco, que sea más armónico"): un solo gesto. La cámara no tiene claves de posición (las de antes la hacían ir a un lado,
al otro y volver, y acercarse un 45 % por fotograma hacia el final); se describe respecto al café con la distancia en
logaritmo, el rumbo, la elevación, el sitio del café en el cuadro y la lente, y todo va de `INICIO` a `FINAL` una vez, sin
devolverse, con el mismo avance (rampas de quinto grado: arranque 30 %, llegada 50 %). La cámara gira ~4° en toda la
bajada: el horizonte y el Nevado quedan quietos y la ciudad se acerca. `FINAL` es el plano aprobado: no se toca. El pin
está desde arriba (allá es un punto) y baja 60 m con la cámara, sin rebote (`caida_pin`); su aro y su charco de luz se
encienden poco a poco. Los fotogramas llevan desenfoque real de cámara (`OBTURADOR` 0,08 del paso, leve; el último, nítido).
Antes de renderizar, medir: `python3 tools/blender/ubicacion_flujo.py` (inversiones de sentido: 0; pico / mediana del
acercamiento ≤ 2) y un animático de todos los fotogramas:
`CRUDO=tools/media/crudo/ubicacion/anim PCT=25 SPP=8 FIJO_SPP=8 caffeinate -i bash tools/blender/ubicacion-render.sh d m`.

Encuadres: **d** 1920x1080 (16:9, 27 → 22 mm) y **m** 1080x1920 (9:16, su propia cámara vertical, 21 → 17 mm
con el ancho del sensor vertical de 24 mm: la Catedral y el pin caben en el ancho). Cada
render escribe al lado un `.json` con la proyección de las anclas de las etiquetas (pin, esquina, catedral, plaza en el
Bolívar Cóndor, gobernación...) y si se ven o las tapa algo (rayo desde la cámara).

```sh
B=/Applications/Blender.app/Contents/MacOS/Blender
BPY=$(ls /Applications/Blender.app/Contents/Resources/*/python/bin/python3.* | head -1)
"$BPY" -I tools/blender/ubicacion_datos.py                       # una vez (datos.json)
$B -b --python tools/blender/ubicacion.py -- --encuadre d --t 1 --pct 50 --spp 32   # look-dev de un punto de la bajada
SPP=64 PCT=75 FIJO_SPP=192 caffeinate -i bash tools/blender/ubicacion-render.sh d m   # 30 + 26 fotogramas (~45 s cada uno en el M3); el fijo existente no se rehace
"$BPY" -I tools/media/ubicacion-export.py d m                      # -> ny-workcafe/assets/img/ubicacion/ (+ manifest.json)
```

`ubicacion-export.py` (ffmpeg + cwebp): los fotogramas a d 960x540 / m 432x768 (WebP q 30/28: se ven pasar en 0,8
pantallas y la ciudad es puro detalle fino; a 1280x720 q 58 la secuencia d pesaba 2,2 MB), el fijo nítido a d 1600x900 /
m 900x1600 (q 66/72; con el final nuevo, más cerca y con más detalle, el fijo d a 1920 q 70 pesaba 206 KB) y el manifest con las anclas por fotograma (y las del fijo, que van al CSS de index.html). La
etiqueta es una píldora encima de la escena: el manifest solo dice si el ancla cae dentro del cuadro (el rayo de
"oculto" queda en el `.json` crudo, pero no se usa: la esquina queda detrás de un edificio y la Catedral se tapa a sí
misma). El manifest lleva también la cámara de cada
fotograma (`cam`: x, y, z, rumbo, inclinación, lente; `sensor`): con ella la página alinea los dos fotogramas vecinos
antes de mezclarlos. Bytes: ver las secciones 26 y 27 de la verificación.

## `mesa.py`: "La mesa se sirve" (Brunch privados, Cotiza tu evento; 2026-12-29)

Un salón neoyorquino al anochecer con una mesa larga de madera. La cámara no se mueve; cada respuesta del formulario pone
una capa con alfa y su sombra (el salón entero es receptor de sombra): 25 puestos, 7 decoraciones (`-lados`, `-centro`),
3 paquetes (`-lejos`, `-cerca`) y la luz de las guirnaldas sobre negro. Todo es de Blender: sin fotos ni modelos
generativos. Encuadres: **d** 16:9 (el eje de la mesa al 34,5 % del ancho; el formulario va a la derecha) y **m** 1:1. El
letrero y la hoja del calendario salen en blanco: su texto lo escribe la página (`--capa manifest` da sus esquinas).

```sh
B=/Applications/Blender.app/Contents/MacOS/Blender
BPY=$(ls /Applications/Blender.app/Contents/Resources/*/python/bin/python3.* | head -1)
$B -b --python tools/blender/mesa.py -- --encuadre m --capa prueba --todo --partes puestos,tipo-cumple,paquete-medio --pct 65 --spp 40 --salida /tmp/mesa.png   # look-dev de una combinación
caffeinate -i sh tools/blender/mesa-render.sh            # todas las capas, d y m (~20 s la capa m, ~40 s la d en el M3)
"$BPY" -I tools/media/mesa-export.py                      # -> ny-workcafe/assets/img/mesa/ (+ mesa.json)
```

`mesa-export.py` recorta cada capa a lo que pinta y separa los puestos con el render `indice` (un color por puesto).

## `vagon.py`: viaje en metro (Brunch privados, Cotiza tu evento; 2026-12-30)
El interior de un vagón de frente a las puertas, el andén, la entrada del café y el túnel, con una sola cámara por encuadre
(d 16:9, m 1:1; el eje de la puerta cae donde el de la mesa de `mesa.py`). Capas y medidas: el encabezado del archivo.
`panorama` (el río con el puente de Brooklyn) y `vigas` van con cámara ortográfica y sirven para los dos encuadres: solo se usa
la de `m`. El export tiñe además las fotos de `tools/media/crudo/ny/` (otra carpeta: `CRUDO_NY=…`).
```
bash tools/blender/vagon-render.sh                 # todo (~5 min en un M3); solo los vasos: "d m" vasos
/Applications/Blender.app/Contents/Resources/5.3/python/bin/python3.13 -I tools/media/viaje-export.py
```
