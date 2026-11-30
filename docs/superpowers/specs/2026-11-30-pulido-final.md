# Pulido final: corrección de lo encontrado en las revisiones

Fecha: 2026-11-30. Rama `main` (desde `ca9b056`). Encargo del dueño: "Corrige todos los errores que has mostrado y revisa que todo esté en orden."

No se cambió ningún dato, precio, nombre de producto, número o mensaje de WhatsApp, foto o vídeo aprobado, ni el SEO de las 12 páginas originales. Las decisiones aceptadas (scrub solo en escritorio con puntero fino, tablets táctiles en modo mobile, vendor tras `load`, foto fija en "space", formulario con etiquetas normales, orden de revelado, fotos y vídeo aprobados, encuadre 9:16, sin testimonios ni contadores, fechas del blog) siguen igual.

## Código y accesibilidad

**1. Menú "Carta" (`main.js`, `initCartaMenu`).** Antes, tras abrirse al pasar el ratón, el primer Enter se trataba como "fijar" y no hacía nada; el comentario prometía un fijado que no existía. Ahora: el clic de teclado (`event.detail === 0`, Enter o Espacio) siempre abre y cierra; un clic de ratón sobre el menú abierto al pasar lo fija de verdad (`fijado`: deja de cerrarse al sacar el ratón) hasta otro clic en el botón, un clic fuera, Escape o que el foco salga. Escape se escucha en el documento (Safari no enfoca un botón al hacer clic, así que el foco puede no estar dentro); el foco vuelve al botón solo si estaba dentro. Pruebas nuevas en `fundacion.spec.js` (describe "menú Carta del header"): Enter tras hover cierra y reabre; clic tras hover fija, no se cierra al salir, sí con clic fuera y con Escape; sin fijar se cierra al salir; un segundo clic sobre el fijado lo cierra.

**2. Sección actual en el botón Carta.** `markCurrentPage` añade al botón un `<span class="sr-only"> (sección actual)</span>` cuando la página es una de las cartas (el enlace del panel ya lleva `aria-current="page"`). Prueba: nombre accesible "Carta (sección actual)" en `bebidas-calientes.html` y "Carta" en `nosotros.html`.

**3. Fondo inerte en los diálogos.** `NYW.fondoInerte(on)` (en `components.js`) pone o quita `inert` en `#site-header`, `#main-content`, `.site-footer` y `.float-group`. Lo llaman `cart.js` al abrir y cerrar el cajón y `main.js` al abrir y cerrar el menú móvil (se quita antes de devolver el foco). Además `openDrawer(origen)` recuerda el control que abrió el cajón (botón flotante, botón del header, "Agregar" con `data-open-drawer`, "Ver mi pedido"): en Safari un botón no se enfoca al hacer clic y el foco no sabía a dónde volver. Pruebas: cajón (todas las vistas y webkit) y menú móvil (390): fondo inerte al abrir y restaurado al cerrar, Tab y Shift+Tab no salen del diálogo, un control del fondo no se puede enfocar, el foco vuelve al botón.

**4. `hero-sequence.js`.** El `resize` ahora agenda un solo `size(); render();` por fotograma con `requestAnimationFrame`. Mismo comportamiento (la prueba del scrub sigue verde y ahora corre también en tablet y webkit).

**5. Mapa de la home.** El crédito "© colaboradores de OpenStreetMap" sale del `<a>` (`<small class="mapa__credito">` dentro de `.mapa-marco`, con `pointer-events: none` y la esquina redondeada). El `alt` de la imagen, que es el nombre del enlace, queda "Abrir el mapa de NY Workcafe, en la Calle 22 con Carrera 23, en Google Maps". Prueba: `toHaveAccessibleName(/^Abrir .+ en Google Maps$/)`, el enlace no contiene "OpenStreetMap" y el crédito se ve fuera de él.

**6. `initAddControls`.** El ancho reservado (`--tallas`) se calcula sobre todos los selectores del documento y se aplica a todas las `.menu-list`, así una llamada posterior con un nodo nuevo no deja listas con anchos distintos ni lo rebaja. Las filas con datos rotos se marcan (`data-add-error`) y no vuelven a avisar. La prueba "una fila con datos rotos" ahora comprueba también `--tallas` = 3 en todas las listas, que una segunda llamada no repite avisos y que un nodo de un solo precio no rebaja el ancho.

**7. Botón del carrito del header.** Sin `onclick` en línea; `cart.js` le pone el listener (`openDrawer`). Prueba: `onclick` nulo, el clic abre el cajón, Escape devuelve el foco al botón.

**8. Herramientas de medios.**
- `exportar.sh`: la salida de `ffmpeg -encoders` se guarda en una variable antes del `grep -q` (con `pipefail`, el `grep -q` cortaba la tubería y ffmpeg moría por SIGPIPE).
- `realzar.py`: un `"prompt"` vacío (o solo espacios, o no texto) es `ValueError`; `procesar_lote` valida todos los prompts antes de llamar a la CLI y rechaza el lote (también con `--estimate`).
- `lotes.json`: el prompt duplicado del vídeo del hero vive una vez en `"prompts": {"hero_video": …}` y los dos ítems del lote 6 usan `"prompt_ref": "hero_video"`. `prompt_de` lo resuelve; un `prompt_ref` desconocido o vacío también es error.
- Pruebas nuevas en `test_realzar.py`: la `nota` se añade al estilo (producto e interior) y llega al comando; prompt vacío es error; un lote con prompt vacío no llama a la CLI; prompt compartido; todos los ítems de `lotes.json` resuelven y los dos vídeos comparten el prompt.
- `CLAUDE.md` explica que `png2webp.cjs` hace `require('playwright')`, que Node resuelve subiendo hasta el `node_modules` de la raíz del repo (hay que hacer `npm install` en la raíz).

**9. Pruebas.**
- `tests/paginas.js`: `mensajeWhatsApp` ya no aplica `decodeURIComponent` sobre `searchParams.get` (que ya decodifica). La prueba "mensajeWhatsApp devuelve el pedido decodificado" comprueba la primera línea, `• 2x Americano (M) — $ 5.500 c/u`, el total `*Total estimado: $ 12.000*` y un producto con "%" (que la doble decodificación rompía).
- `NUEVO`/`VIEJO` se definen solo en `tests/paginas.js`; `playwright.config.js` los importa. `reuseExistingServer: !process.env.CI`: con la vista previa abierta en :8080 las pruebas la reutilizan.
- `contraste.spec.js`: recorre los 12 pares de la tabla "Contrastes medidos" del brief (incluidos tinta-suave/crema, crema/carbón-2, oro/carbón-2, oro/café), todos a 4,5:1, y comprueba que la razón calculada coincide con la del brief (±0,02). Se quitó el "solo texto grande" de oro/carbón (mide 7,08). El brief y el comentario de `tokens.css` dicen ahora que se vigilan los doce.
- Prueba del sprite: los comentarios se quitan antes de buscar `<symbol id>` (el ejemplo `<symbol id="<id>">` del comentario ya no cuenta).
- Grupo flotante a media página (390): además de la prueba con `scrollIntoView`, una nueva baja a la mitad de cada página, enfoca el primer control visible y avanza 12 veces con Tab (el navegador desplaza por su cuenta, con `scroll-padding-bottom`); el control enfocado nunca queda bajo el grupo.
- Home, "CTA alcanzable con teclado": el header tiene 7 paradas en escritorio (salto, logo, Carta, 3 enlaces, carrito), el CTA es la 8.ª: el enlace para saltar dejaba el límite de 8 justo. Se sube a 9 y se exige que todas las paradas anteriores sean del header.
- `verificacion.md`: el motivo vago de las omitidas se cambió por una tabla de motivos por proyecto. Se pusieron motivos a los `test.skip` de `motion.spec.js` que no tenían, y dos pruebas que se omitían sin necesidad ahora corren en más proyectos ("el hero avanza con el scroll" en tablet y webkit; "pasado el hero, sus enlaces no reciben foco" en tablet).

**10. Iconos con file://.** Se eligió meter el sprite en la página: `assets/js/icons.js` (cargado antes que `components.js` en las 19 páginas) inserta los 50 `<symbol>` al principio del `<body>` (`#nyw-sprite`, oculto, `aria-hidden`), y todos los iconos usan `<use href="#id">` (HTML, `NYW.icon`, el cambio "+"→check de main.js). `icons.js` lo genera `node tools/icons-js.mjs` desde `assets/img/icons.svg`, que sigue siendo la fuente con la licencia de Lucide. Se comprobó que ningún id de símbolo choca con un id de las páginas. Verificado con file:// en Chromium y WebKit (24 de 27 `<use>` con caja; los 3 restantes están en el cajón y el menú cerrados). Pruebas por http: `icons.js` e `icons.svg` tienen los mismos símbolos con el mismo dibujo; en las 12 páginas y los 7 artículos hay un `#nyw-sprite`, cada `<use>` apunta a un único `<symbol>` del sprite y el icono del carrito se pinta (`getBBox` > 0). `CLAUDE.md` explica el sprite y que file:// no es la forma soportada de ver el sitio (el vídeo necesita Range).

## Contenido y maquetación

**11. "centro de Manizales".** Se queda solo en el h1. "space": "Un workcafé para llegar con el portátil" (el portátil y las mesas ya están en la página). "invite": "Te esperamos en la Calle 22 # 23-23". Prueba: entre los h1–h3 de `main`, solo el h1 lo contiene.

**12. Home a 1440.** Collage de la introducción: las fotos ocupan los dos tercios exteriores (4 columnas cada lado, tres al 82 %) en lugar de 3, con `sizes` de 30vw. Split de 24 oz (`.ritual__xl`): la foto en arco a su ancho de 30 rem en su columna y el texto en el resto, con el titular en `--t-6` (y "24 oz" sin partir), así la columna de texto ya no queda corta junto a un hueco. Revisado a 1440 y 390.

**13. Corte visual "space".** Un velo radial más denso solo abajo a la izquierda, detrás del titular, sobre el velo de siempre. Contraste del crema contra el píxel más claro detrás del texto: antes 2,63 (1440), 4,45 (820), 5,34 (390); ahora 5,64, 7,84 y 6,00. Prueba nueva en `home.spec.js` que oculta el texto, captura su caja y mide (≥ 4,5).

**14. srcset.** Cada `srcset` de una foto de `assets/img/v2/` lista todas las variantes que existen (se añadieron 50 entradas `-1920`; `-960` ya estaba donde existe). `sizes="(min-width: 48rem) 45vw, 45vw"` pasó a `45vw` en Nosotros y Brunch privados. Se auditó el `sizes` contra el ancho pintado de cada imagen a 1440, 820 y 390: ninguna se sale del ±10 %/−40 %. Prueba: variantes listadas = variantes en disco, y ningún `sizes` repite su valor por defecto.

**15. Cartas.** Bebidas calientes: "24 oz" se dice en el título del grupo, el nombre del producto y la nota del hero; "con crema chantilly" solo en la descripción; fuera el "Pequeño o mediano" repetido en cada grupo (la leyenda P/M lo dice una vez; igual en Bebidas frías, saludables y Sodas) y la nota "Brunch completo: precio por persona" del aside de Brunch (la descripción ya dice "Por persona"). En la home, el lede del 24 oz no repite "en vaso de 24 oz". Chip "En 24 oz" movido al primer lugar, como la lista. Sangría de `.carta__lista` y de las filas corregida en las 8 cartas (solo espacios). Prueba: en cada carta con filtros, el orden de los chips es el de los grupos.

**16. Brunch Completo con Combos.** El grupo "Brunch completo" lleva `data-category="completo combos"` y el filtro acepta varias categorías. Con "Combos del día" se ven Brunch Completo, Combo AM y Combo PM; con "A la carta", no. El par de carrito no se duplica (una sola fila `.add`; el catálogo de 148 pares sigue igual). Prueba nueva.

**17. Jugos.** La leyenda es una lista (`ul.leyenda`, una talla por `li` que no se parte, sin "·"): en el aside de escritorio va en columna y en móvil en fila. Hero tipográfico (Jugos y Sodas) a partir de 48 rem: titular grande a la izquierda y, tras una línea fina, entradilla y nota a la derecha alineadas con su base; menos alto vacío arriba. Pruebas: ningún `li` de la leyenda ocupa dos líneas y no hay "·" colgando; la entradilla está a la derecha del h1 en pantallas anchas.

**18. Panadería y Repostería.** Fuera las líneas en blanco sueltas del aside.

**19. Nosotros.** El CTA final usa `.cta-final--claro` (crema, variables del contexto claro): la secuencia es crema → carbón (El local) → crema (Información) → pie. El collage cierra en una línea: la foto vertical baja hasta la base de la tercera (`align-self: end`), sin hueco debajo. Prueba: nunca tres bandas oscuras seguidas al final.

**20. Brunch privados.** Hero con `cafe4` (el grupo reunido en el salón, foto publicada con solo corrección de color; encaja con "eventos"), distinto del hero de Brunch (`brunch-hero`) y del de Nosotros (`hero-bg`). Por eso la foto en arco de "Lo que hay en el espacio" pasa a `cafe6` (también solo corrección de color). El collage "Nuestro espacio" ya no repite el de Nosotros "El local" (`cafe1`, `cafe4`, `cafe2`): va en espejo (`.galeria--espejo`: la foto ancha a la derecha, la vertical a la izquierda) y lleva `hero-bg` primero (el salón vacío y listo para un evento; es el interior re-fotografiado con IA en el lote 3, nano-banana-pro, sin personas, permitido por el spec), `cafe5` (bebida fría con el logo, sin personas; la versión publicada es la foto original con solo corrección de color: en el lote 2 se probó con nano-banana-2 y el resultado se descartó; ya se publica en la home) y `cafe1` (solo corrección de color: `cafe1`, `cafe4` y `cafe6` están en `PROHIBIDAS` y nunca pasaron por un modelo). Ninguna foto se repite en la página. `.paquete__horas` pasa a `.paquete__desc`. `sizes` redundante corregido. Prueba: el hero no es la foto de Brunch ni la de Nosotros, el collage no empieza por la misma foto que el de Nosotros y comparte con él como mucho una, ninguna foto se repite en la página, no queda `.paquete__horas`.

Corrección del registro (2026-11-30, tras la revisión): una primera versión de este punto ponía `hero-bg` como hero y lo describía como "foto publicada con solo corrección de color". Era falso: `hero-bg` es el interior vacío re-fotografiado con IA (lote 3, nano-banana-pro, sin personas). Además coincidía con el hero de Nosotros y el collage repetía el de Nosotros; se cambió como se describe arriba.

**21.** Desbordamiento a 390 y 820, contraste AA y pruebas de hechos: verdes (ver abajo).

## Capturas revisadas

`/private/tmp/claude-501/-Users-dawood-Downloads-Dise-ador/b270ed4e-c8ba-4f02-85c3-308e3f637f6d/scratchpad/pulido/` (1440 y 390, página completa, movimiento reducido): index, bebidas-calientes, jugos-naturales, brunch-privados, nosotros. Revisadas una a una; además se capturaron por separado la introducción, el split de 24 oz, el corte visual, el hero de Jugos y Sodas (1440 y 820), el aside de Jugos y el collage de Nosotros.

## Comandos y resultados

```
npx playwright test
  474 passed, 36 skipped, 0 failed (1,5 min)
npx playwright test --project webkit
  159 passed, 11 skipped, 0 failed (56 s)
python3 -m unittest tools/media/test_realzar.py
  Ran 27 tests ... OK
```

En la primera pasada de webkit fallaron 3 pruebas nuevas: Safari no enfoca un botón al hacer clic, así que el foco no volvía al botón del carrito al cerrar el cajón y Escape (escuchado solo dentro del menú) no cerraba el menú Carta fijado. Se corrigió el sitio (`openDrawer(origen)` y Escape en el documento), no las pruebas.

Motivos de las omitidas por proyecto: tabla en `2026-11-28-verificacion.md`.

Tras la revisión (I1, I2 y menores): la prueba del grupo flotante a media página falla si no hay ningún control desde la mitad de la página hacia abajo (antes lo saltaba en silencio) y el comentario de la prueba del sprite nombra `#cart-fab`. Nueva pasada: `npx playwright test` 474 pasan, 36 omitidas, 0 fallos; `--project webkit` 159 pasan, 11 omitidas, 0 fallos. Capturas nuevas de brunch-privados y nosotros (1440 y 390) en la misma carpeta.

## Pendiente

Nada de la lista quedó sin hacer.
