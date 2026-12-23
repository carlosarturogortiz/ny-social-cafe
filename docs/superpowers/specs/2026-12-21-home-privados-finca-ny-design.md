# Home · "Brunch y eventos privados": De la finca a NY (diseño aprobado)

Fecha: 2026-12-21 · Rama: `finca-ny` (desde main 06d016f) · Sección: `index.html`,
`section.private[data-section="private"]` (h2 "Brunch y eventos privados para 8 a 25 personas").

## Lo que pidió el dueño

Que toda la sección se sienta "cafetera" y muestre la mezcla de la cultura de Nueva York con el café colombiano.

## Diseño aprobado

- **Escena panorámica 3D en Blender (Cycles, US$0)**, luz dorada de la tarde, a lo ancho de la sección:
  - IZQUIERDA = Manizales / Eje Cafetero: montañas verdes con surcos de cafetos cargados de cerezas rojas, palmas de
    cera, guadua y bruma de montaña.
  - DERECHA = Nueva York: edificios de ladrillo con escaleras de incendio, un tanque de agua en la azotea y el skyline
    detrás.
  - CENTRO: una taza grande de NY Workcafe (la taza aprobada y el sticker NY de `bebidas.py` / `latte.py`) cuyo vapor
    forma una cinta que une los dos mundos.
  - Fotorrealista y premium, nada de plástico ni juguete (lección repetida del dueño). Sin marcas: ni MTA, ni Juan
    Valdez, ni el sello "Café de Colombia".
- **Movimiento**: con el scroll las capas se mueven a distinta velocidad (parallax: fondo / medio / taza, capas con alfa
  renderizadas por separado) y granos y cerezas flotan por la sección, con el patrón de `privados-granos.js` /
  `privados-granos.css` y el atlas de granos (`granos_crema.py`).
- **Contenido igual**: el h2, la entradilla, "Tres paquetes: Básico, Medio y Full." y el botón "Solicitar información"
  (a `brunch-privados.html`) quedan idénticos y en HTML real, legibles con contraste AA.
- **La foto real del salón** (`assets/img/v2/cafe4-*.webp`, tiene personas) se queda, dentro de un marco de café con
  ramitas como la tarjeta de 24 oz (`marco-cafe/ne.webp`, `so.webp` y el CSS del marco de `.ritual__xl`). Nunca se
  manda una foto con personas a un modelo generativo: todo el trabajo es Blender, sin gasto en Atelier/IA.
- **Fondo**: tonos de la marca; crema, donde los granos oscuros resaltan (el dueño se quejó de granos invisibles sobre
  negro).
- **Teléfono**: su propia composición vertical renderizada en Blender (no un recorte). El botón flotante de
  WhatsApp/carrito no tapa lo importante.
- **Rendimiento**: la sección está bajo el pliegue: nada antes del `load`, arranca a ~1,5 pantallas. Movimiento reducido y
  sin JS: un cuadro quieto con todo legible. El LCP/CLS de la home no empeora (`tools/medicion/lcp.mjs` contra main
  servido igual). Peso añadido modesto (≤ ~700 KB escritorio, ≤ ~450 KB teléfono).
- **Las otras secciones de la home** (sobre todo `.ritual__xl` 24 oz y Combos) quedan byte a byte iguales.

## Cómo quedó (implementación)

- Escena: `tools/blender/finca_ny.py` (vista desde el pretil de piedra de una terraza; la taza en el pretil con una
  ramita de café y granos; el vapor en dos arcos que se abren y bajan hacia cada mundo), render con
  `tools/blender/finca-ny-render.sh`, exportación con `tools/media/finca-ny-export.py` → `assets/img/finca-ny/{d,m}/`
  (`fondo`, `medio`, `taza`, `fijo`). d 2400x1000 → 1920x800 (12:5, desde 48 rem); m 1000x1250 → 780x975 (4:5).
- Página: la escena (`.finca-ny`, `aria-hidden`) va al ancho de la pantalla con la proporción del render (reserva su
  alto) y se funde con el crema arriba y abajo; el texto y la foto enmarcada suben sobre el frente del pretil.
  `assets/js/finca-ny.js` (después del `load`, cuando la sección está cerca) pone las capas y los granos.
- Pruebas: `tests/home-privados.spec.js`. Verificación: sección 24 de `2026-11-28-verificacion.md`.
- Vuelta de realismo (2026-12-23, tras la revisión del coordinador): Nueva York con un edificio cercano de ladrillo real
  (ventanas con hueco, dinteles, cortinas, encendidas, aires, mugre, cornisa, escalera de incendios con sombra, tanque),
  bruma solo a lo lejos y más contraste y color, cafetos cercanos con hojas brillantes y cerezas, guadua de culmos
  gruesos con nudos, vapor en hilos que suben y se deshacen de lado (asimétrico) y la ramita sin envés blanco. Detalle en
  `tools/blender/README.md`.
