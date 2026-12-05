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
x4) en dos encuadres, `d` (16:9, 1280×720, el vaso a la derecha: el texto va a la izquierda) y `m` (2:3, 720×1080, el
vaso en los dos tercios de arriba: el texto va abajo). Importa `latte.py` sin tocarlo (hielo latte3, espresso, cintas
de café y leche, pitillo, sticker NY, ciclorama crema y el grupo de la Nuova Simonelli con sus materiales).

| Tramo (`TRAMOS`) | Fotogramas | Animación |
|---|---|---|
| 01 · El ritual | 0–53 | Solo el grupo + portafiltro (maneral) entrando por arriba; dos hilos de espresso que se tuercen un poco al caer; 3 cubos grandes (2,8 cm) caen al café sobre 3 que ya estaban (el que entra en el café salpica gotas de espresso) y 5 cruzan en primer plano, desenfocados, girando tras chocar con deflectores invisibles fuera de cuadro (todo cuerpos rígidos) |
| 02 · Café y leche | 54–107 | El portafiltro sale por arriba y el hilo se corta y cae; una cuerda redonda y viscosa de café y leche marmoleados baja enroscada, con hilos secundarios y gotas que se desprenden; 4 cubos orbitan (cinemáticos) |
| 03 · El espacio | 108–161 | La cuerda cae como un chorro en el hueco del hielo (`punto_impacto`); al caer la cola, sobre la superficie del latte se abre una corona de pared fina con borde translúcido, gotas en los dedos y satélites, y luego sube el chorro de rebote con su gota; al llenarse, el hielo flota y sube 3 cm (`FLOTA`); el vaso se llena de latte (de café oscuro a capas: leche abajo, café arriba); los 4 cubos se sueltan a un lado y caen con física al piso, rebotan y quedan junto al vaso |
| 04 · Latte Frío | 162–215 | La cámara se abre; M y P (0,885 / 0,78) entran deslizando; cae un pitillo verde dentro de P, M y G, rebota y se asienta |

```sh
cd "Sitio web Ny Workcafe"
B=/Applications/Blender.app/Contents/MacOS/Blender
$B -b --python tools/blender/banners.py -- --construir                  # arma la escena, hornea el hielo, guarda el .blend
$B -b --python tools/blender/banners.py -- --frame 0 --encuadre d       # un fotograma final -> crudo/banners/d/f-000.png
$B -b --python tools/blender/banners.py -- --rango 0 215 --encuadre m   # lanza un proceso por fotograma (reanuda)
$B -b --python tools/blender/banners.py -- --animatic                   # (solo escritorio) 640x360, 20 spp, escritorio -> crudo/banners/animatic/
```

- `--construir` hornea la física **una vez** y guarda `tools/media/crudo/banners/cache/banners.blend` (carpeta ignorada
  por git; la caché de cuerpos rígidos va dentro del .blend). Cada render abre ese .blend; lo que cambia por fotograma
  (cámara, chorros, nivel y color del latte, espiral, gotas de la salpicadura, pitillos, M/P) lo arma `poner(f, enc)`.
- `--rango`/`--animatic` saltan los PNG que ya existen (`--forzar` los repite) y anotan tiempos en `tiempos.log`.
- Otras flags: `--calidad final|animatic`, `--prueba PCT SPP`, `--salida CARPETA`.
- Física: escala de tiempo 0,25, 40 subpasos, márgenes de colisión de 0,2–0,4 mm (los 4 cm por defecto de Bullet
  dejan el hielo flotando), el vaso es colisionador de malla pasivo. Los 6 cubos del fondo se pre-asientan antes del
  horneado; M y P copian el hielo asentado de G. El eje del pitillo se elige entre ese hielo (`elegir_pitillo`).
- Vaso: highball de vidrio grueso (IOR 1,52, fondo macizo de 15 mm, borde redondeado), película de vaho en parches,
  ~1.800 gotas de condensación (agua IOR 1,333; menos sobre el logo) y el sticker NY de `latte.py`.
- Luz: principal cálida, tiras de contraluz y un rim alto para los filos del vidrio y el brillo de las gotas; banderas negras
  fuera de cuadro dibujan el filo oscuro del vidrio; *light linking* al producto. Sombra de contacto: oclusión ambiental
  que oscurece la emisión del ciclorama bajo los vasos. Desenfoque de movimiento (obturador 0,5) y profundidad de campo f/4.
- Cada cubo con física es un casco convexo de 48 vértices (oculto) del que cuelga el cubo visible: con la malla completa
  el horneado pasaba de 40 min; así tarda ~35 s.
- Tiempos en el M3: ~20–35 s por fotograma final 1280×720 (160 spp), ~5–8 s por fotograma del animatic (+ ~10 s de
  arranque del proceso). El primer render tras cambiar materiales compila kernels de Metal (4–7 min).
- Sin volúmenes con ruido (en Metal hacían inviables los fotogramas); el líquido son mallas animadas, no simulación.
- Desenfoque de movimiento del líquido: cada malla de líquido (hilos, cuerda, ramales, corona, gotas) tiene topología fija
  y dos claves de forma (t−0,25 y t+0,25) animadas en subfotogramas (`malla_mb`), así Cycles desenfoca la deformación.
- Hielo (`retocar_hielo`): escarcha en aristas por curvatura (pointiness), los planos de fractura de latte.py con un
  material plateado fino (de canto salían como rayas negras) y un núcleo de ~46 burbujas finas por cubo; velo interior
  2,0/m. Techo y banderas negros fuera de cuadro dan el contraste de refracción. 13 cubos pre-asentados + 4 que caen:
  en los vasos terminados varios cubos asoman sobre el latte (`NIVEL_LLENO` 11,2 cm) y tocan la pared.
- Vidrio: fondo macizo de 22 mm; el ciclorama tiene un degradado suave de luz para que la refracción se lea; bajo cada vaso
  una cáustica falsa (elipse con filo de color, `mat_caustica`), clara con el vaso vacío y ámbar con latte; 7 regueros de
  condensación (gota grande con estela). Pitillos como malla por fotograma, desplazados y algo más anchos bajo el nivel
  del latte (refracción). Latte terminado en degradado suave (el café se desangra en la leche).
- Color: café marrón profundo (paletas `PAL_*`, espresso 1.100/m de absorción), luz principal cálida neutra.

# Granos de la intro (`granos.py`)

Capa de granos de café de la sección intro de la home (`data-section="introduce"`): una secuencia con alfa que la página
dibuja en un canvas sobre las 3 fotos reales (`<img>`), guiada por el scroll. Dos transiciones, **104 fotogramas**
(24 fps; física con escala de tiempo 0,30 = cámara lenta x3,3), en dos encuadres que son renders propios (no recortes):

| Tramo | Fotogramas | Animación |
|---|---|---|
| T1 · la foto se vuelve granos (foto 1 → foto 2) | 0–47 | La foto 1 (`cafe6`) proyectada desde la cámara, con el recorte exacto de la página, sobre un mosaico de ~315–370 granos que cubre el marco (retículo hexagonal de óvalos solapados en 3 capas de profundidad + relleno donde un rayo no encuentra grano). Un grano entra desde detrás de la cámara y golpea en (0,60; 0,40) del marco en f 7; una onda (0,05 anchos de marco por fotograma) suelta los granos: saltan hacia la cámara, se voltean (cara tostada con la ranura), chocan entre sí y caen fuera del lienzo. Pared vertical, cámara de frente |
| T2 · el grano portal (foto 2 → foto 3) | 48–103 | Cámara cenital sobre la mesa. Un grano grande (0,36 del ancho del marco) entra girando desde arriba-izquierda, rebota dos veces (restitución 0,24 / 0,22), se mece sobre el lomo y queda al centro con la ranura arriba (t 0–24); se abre por la ranura en dos mitades que ruedan hacia fuera mostrando la carne porosa (t 24–34) y se hunden en el portal (t 33–45); por la abertura se ve la foto 3 (`cafe5`), que crece hasta llenar el marco (t 31–42); de la abertura saltan 18 (d) / 14 (m) granos pequeños que chocan entre sí y vuelven a caer dentro del portal |

```sh
cd "Sitio web Ny Workcafe"
B=/Applications/Blender.app/Contents/MacOS/Blender
$B -b --python tools/blender/granos.py -- --construir                   # arma, hornea la física (~100 s), guarda el .blend y granos.json
$B -b --python tools/blender/granos.py -- --frame 0 --encuadre d        # un fotograma final -> crudo/granos/d/f-000.png
$B -b --python tools/blender/granos.py -- --rango 0 103 --encuadre m    # un proceso por fotograma (reanuda; aborta nombrando el fotograma)
$B -b --python tools/blender/granos.py -- --animatic                    # escritorio, 50 %, 16 spp -> crudo/granos/animatic/
$B -b --python tools/blender/granos.py -- --componer --destino CARPETA  # animatic.mp4 + fijos sobre las fotos reales
$B -b --python tools/blender/granos.py -- --datos                       # recalcula granos.json desde el .blend horneado
```

- **Un render por proceso** (Metal tumba Blender 5.3 en el tercero de una sesión). `--frame` abre
  `tools/media/crudo/granos/cache/granos.blend` y **falla** si la caché de cuerpos rígidos no está horneada
  ("ejecuta primero --construir"). `--rango`/`--animatic` saltan los PNG que ya existen (`--forzar`), anotan tiempos en
  `tiempos.log` y copian `granos.json` junto a los PNG. Otras flags: `--calidad final|animatic`, `--prueba PCT SPP`,
  `--salida CARPETA`.
- Constantes al inicio del archivo: `N1`, `N`, `T1`, `T2`, `TS`, `MARCO = {'d': (3, 2), 'm': (4, 5)}`, `PX_MARCO`
  (marco del render final: d 1200×800, m 800×1000), `MARGEN` (izq, arriba, der, abajo en fracción del ancho del marco:
  0,08 / 0,08 / 0,08 / 0,16 → lienzo d 1392×1088, m 928×1192), `RADIO`, `FOCO` (punto de foco por foto y encuadre),
  `LUCES`, `F_T1`/`F_T2` (diafragma), tiempos de T2 (`T_ABRE`, `T_HUNDE`, `T_LENTE`, `T_SALTAN`).
- **`granos.json`** (en `crudo/granos/` y junto a cada carpeta de PNG): `n`, `fps`, `t1`, `t2`; por encuadre `w`, `h`
  del lienzo y `marco: [x, y, w, h]` en píxeles del lienzo, `margen`, `radio`; por foto el recorte de cada encuadre
  (`object_position` para CSS, `recorte_1920` en px de la versión 1920 y `recorte_rel` en fracción); y
  `portal: {d: [...], m: [...]}`, un objeto por fotograma de T2:
  `{cx, cy, w, h, rot, s, dx, dy}`. Lente de dos arcos: centro `cx` (fracción del ancho del marco) y `cy` (fracción del
  alto), cuerda `w` y grosor `h` en **anchos de marco**, `rot` en grados (horario en pantalla, eje de la cuerda);
  `w = h = 0` = cerrada. La foto 3 va con `transform-origin: 50% 50%; transform: translate(dx·W, dy·H) scale(s)`
  (W, H = ancho y alto del marco). Al final de T2 la lente es un círculo que cubre el marco y `s = 1, dx = dy = 0`.
- Fotos: `ny-workcafe/assets/img/v2/cafe{6,2,5}-1920.webp` convertidas a PNG con ffmpeg en `crudo/granos/fotos/`.
  **Tienen personas: solo se usan en local, nunca se mandan a modelos generativos ni servicios.**
- Color: vista **Standard**. En reposo la cara de cada grano del mosaico es **emisión pura** de la foto (UV proyectada
  desde la cámara en reposo), transparente fuera del marco redondeado, sin desenfoque (f/64 y sin desenfoque de
  movimiento antes del impacto) y **solo visible para la cámara** (`poner()` apaga sus rayos de sombra/difusos/brillo
  hasta que se suelta: con el sombreador no basta, Cycles no evalúa así los rayos de sombra y el receptor se oscurecía
  alrededor del marco). Así el fotograma 0 es la foto 1 de la página. Al soltarse (atributo de objeto `suelta`
  0→1 en 2 fotogramas) la foto queda "impresa" en el lomo (base + 0,5 de emisión) y el resto es grano tostado.
  La textura es el recorte de la página ya escalado (lanczos) al tamaño del marco del render (`fotos/cafe6-d.png`,
  `cafe6-m.png`): un texel por píxel. En reposo: filtro de píxel 0,6 y sin denoiser, y un plano de respaldo con la misma
  foto tapa las rendijas sub-píxel entre óvalos (se apaga al empezar la onda). Medido: f 0 (d, final) contra el recorte
  de la página: PSNR 38,9 dB, alfa 255 en todo el marco y 0 fuera. La impresión se "tuesta" (atributo `tueste`): en
  ~8 fotogramas queda al 35 %.
- Grano (`forma_grano`): óvalo 10,5 mm × 0,74 × 0,52 con lomo abombado, cara plana algo convexa, ranura en S estrecha y
  profunda con el pliegue ancho alrededor, forma irregular por grano (ruido) y ±5 % de tamaño. Material
  (`nodos_tostado`): tueste medio-oscuro con manchas y variación de tono por grano, puntas más tostadas (pointiness),
  cascarilla clara en parches dentro de la ranura, rugosidad 0,36–0,62 y aceite en parches (coat con relieve), arrugas
  a lo largo + poros. El grano portal es el mismo modelo a 0,36 del marco, partido por la ranura (corte relleno con la
  carne porosa, `mat_interior`).
- Física: un casco convexo de baja resolución (oculto) por grano del que cuelga el grano visible; los granos esperan
  cinemáticos y se sueltan animando 1 fotograma de movimiento (Bullet hereda velocidad lineal y angular al pasar a
  dinámico). 24 subpasos, márgenes de 0,2 mm. El grano portal y sus mitades son cinemáticos (animación analítica con
  rebotes y balanceo, `pose_portal`); los granos pequeños salen de debajo del plano (el receptor de sombra los oculta).
- Sombra: suelo/pared *shadow catcher* con película transparente; `limpiar_alfa` resta el velo de alfa <3 % en
  píxeles de sombra pura. Desenfoque de movimiento (obturador 0,3) y profundidad de campo (f/16 en T1 en vuelo, f/11 en T2).
- Tiempos en el M3 (sin el arranque del proceso, ~5–8 s): final d 11–65 s por fotograma (el más cargado, f 18 con ~370
  granos en vuelo), m ~42 s; animatic ~3–7 s (104 fotogramas en ~11 min).
- `--componer` simula la página a 1280×800: fondo `--c-lienzo` #f7f2ec, columna de texto vacía a la izquierda, marco 3:2
  al 62 % del ancho con esquinas redondeadas; debajo la foto que toca, la foto 3 por la lente (`portal`) y el lienzo de
  granos encima a la misma escala. Fijos: `1-t1-inicio`, `2-t1-medio`, `3-t2-medio`, `4-t2-final` (+ `0-foto1-pagina` y
  `5-foto3-pagina` para comparar costuras).
