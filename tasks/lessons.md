# NY Workcafe — Lessons Learned

> Updated after every user correction. These rules prevent repeated mistakes.

---

## Format

Each lesson follows this structure:

```
### [Short title of the mistake]
- **What happened**: Brief description of the error
- **Root cause**: Why it happened
- **Rule**: The rule to follow going forward
```

---

## Lessons

### Fuente en cursiva sin precarga produce un salto de maquetación
- **What happened**: En la home, el h1 lleva una `<em>` en Instrument Serif itálica; solo se precargaban las fuentes normales y el cambio de fuente movía `.hook__body` (CLS 0,08).
- **Root cause**: La itálica llegaba tarde y su cambio de métricas recolocaba el título.
- **Rule**: Precarga cada archivo de fuente que se use en el primer pantallazo (incluida la itálica). Probar tipos de reserva con `size-adjust` empeoró el CLS (0,36); medir antes de dejarlos.

### Imágenes de marca sin redimensionar en el header
- **What happened**: `logo.png` (5380x3930, 513 KB) se cargaba en cada página para pintarlo a 66 px y competía con la imagen LCP.
- **Rule**: Usa derivados dimensionados (`logo-400.png`, 300 px) en header, footer y favicon; deja el original solo para JSON-LD.

### Safari de macOS no enfoca enlaces con Tab
- **What happened**: Dos tests de foco por teclado fallaban solo en webkit.
- **Rule**: En tests de webkit usar `Alt+Tab` para recorrer enlaces; no es un fallo del sitio.

### Un clic de ratón y un Enter llegan al mismo listener de click
- **What happened**: El menú "Carta" se fijaba con un clic tras abrirse al pasar el ratón, pero el primer Enter del teclado también entraba por ahí y se tragaba.
- **Rule**: Distingue teclado de ratón con `event.detail === 0` (clic sintético de Enter/Espacio). No escribas en un comentario un comportamiento ("fijar") que el código no tenga.

### Safari no enfoca un botón al hacer clic
- **What happened**: Al cerrar el cajón o el menú tras abrirlos con el ratón en webkit, el foco no volvía al botón (`document.activeElement` era el body).
- **Rule**: Pasa el control que abre el diálogo (`NYWCart.openDrawer(boton)`) y escucha Escape en el documento, no solo dentro del menú.

### `aria-modal` sin `inert` no aísla la página
- **Rule**: Si un diálogo declara `aria-modal="true"`, pon `inert` al resto (NYW.fondoInerte) mientras está abierto y quítalo antes de devolver el foco.

### `<use>` a un SVG externo no pinta con file://
- **Rule**: El sprite vive en la página (icons.js, generado desde icons.svg con `node tools/icons-js.mjs`); los iconos usan `href="#id"`.

### Una foto de fondo a pantalla completa gana el LCP
- **What happened**: Las fotos de Nueva York detrás de los banners: como `<img>` o background a pantalla completa, más grandes que el fotograma 0, pasaban a ser el LCP en cuanto llegaban. Con movimiento se pintan en un canvas (no es candidato), pero con reduced motion la foto quieta del banner 01, perezosa, fue el LCP a 2,65 s (perfil estricto); solo se vio midiendo también con reduced motion.
- **Rule**: Una imagen nueva en la primera pantalla se mide con `lcp.mjs` con y sin reduced motion. Si es decorativa y grande: canvas tras `load` con movimiento; si sin movimiento es la mayor de la pantalla, sin lazy y con `fetchpriority="high"`.

### Un `sizes` con condiciones de medio hizo que el emulador móvil pidiera la foto de escritorio
- **What happened**: En Brunch privados (2026-12-17) el `sizes` de la foto del letrero pasó de `62vw` a `(min-width: 64rem) 42vw, 92vw` (más fiel al nuevo marco). Con Playwright "Desktop Chrome + isMobile" a 390 px, el escáner de precarga pedía `cafe4-banda-960` y luego lo cancelaba (`base.spec.js` falla con `ERR_ABORTED`); con `62vw` (el `<img>` y la precarga) no lo pide. En un teléfono real no se vio, pero la prueba es la regla.
- **Rule**: En una `<picture>` con `<source media>` y su precarga, no cambies el `sizes` a uno con condiciones sin correr `base.spec.js` en `movil`; si el archivo elegido no cambia, deja el `sizes` simple.

### La caja de un bloque de texto no es el texto
- **What happened**: La prueba de AA del letrero medía la caja del `h1` y del `ul` de datos (todo el ancho de la columna); un grano que pasaba a la derecha, lejos de las letras, la hacía fallar. Y las cajas de línea de un `Range` son más altas que la línea (el área de la fuente) y tocaban el rótulo de encima.
- **Rule**: El contraste de un texto se mide en sus líneas (`Range.getClientRects()` recortadas a la caja del elemento) o en cada `li`; lo decorativo se coloca con las mismas cajas de línea.

### Lo que se monta tarde no lo vigila la prueba de la consola al cargar
- **What happened**: La escena de la oferta de 24 oz (SVG generado) traía un `<rect>` con ancho negativo (la última ventana del primer vagón, comida por la cabina). `base.spec.js` mira la consola solo al cargar, cuando la escena aún no se ha pedido; lo cazaron por casualidad las pruebas de la intro, que bajan por la home y recogen los errores.
- **Rule**: Lo que llega después del `load` o al acercarse (escenas, capas) lleva su propia comprobación de consola en su prueba; y un generador de SVG valida lo que escribe (`xmllint` y sin dimensiones negativas).

### El receptor de sombras de Cycles no sirve para una capa con alfa sobre una placa
- **What happened**: Para el metro de la home (2026-12-18) la capa del tren (película transparente) se probó con la escena como receptor de sombras: además de la sombra del tren recogía la emisión de la bruma (un grupo de shader en cada material), la luz indirecta y las sombras de las barandas y bancos que ya estaban en la placa, y dejaba alfa en toda la vía y el andén (106–215 KB por fotograma en vez de 4–35). `Object.is_holdout` por objeto tampoco tuvo efecto en Blender 5.3; el *holdout* de la colección (`layer_collection.holdout`) sí.
- **Rule**: Capa sobre placa = el resto en *holdout* de colección; la sombra del objeto que se mueve va como malla propia (su volumen proyectado según el sol, negro semitransparente, núcleo + penumbra) dentro de la capa. Compón placa + capa con ffmpeg y míralo antes de renderizar la secuencia.

### Una maqueta inyectada pierde contra las reglas con más especificidad
- **What happened**: La primera maqueta del metro (CSS inyectado con Playwright) salió con la tarjeta tapando el tren: las reglas de la página bajo `html[data-motion] .ritual__xl` ganaban a las inyectadas sin ese prefijo.
- **Rule**: En una maqueta inyectada, usa la misma especificidad que las reglas que reemplazas (o quítalas), y mide la geometría antes de juzgar la composición.
