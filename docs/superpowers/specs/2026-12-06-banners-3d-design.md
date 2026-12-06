# Home: títulos gigantes detrás de la animación, vaso flotante y menos scroll — diseño

Fecha: 2026-12-06 · Página: `ny-workcafe/index.html` (los banners y la intro de la home) · Sigue a:
`2026-12-03-home-banners-scroll-design.md` y `2026-12-04-intro-granos-design.md`.

## Qué pide el dueño y por qué

Tras ver la home en local, el dueño pidió (palabras suyas):

- Que "Café estilo Nueva York en el centro de Manizales", "Café y leche, sin prisa." y "Trabaja, reúnete, quédate."
  **interactúen con la inmersión del vaso y los chorros, que no se vea la letra estática al lado**. Entre "texto que se
  vierte" (A) y "texto detrás del vaso" (B) eligió B: **detrás de la animación, mucho más grande y llamativa, que
  parezca animación 3D por delante del texto**.
- **Menos scroll**: "debo hacer mucho scroll para ver la animación de los granos de café en las siguientes secciones".
- **Un vaso con más estilo**: "un poco diagonal y que parezca flotando, que baje con la animación de los chorros y ya
  cuando llegue al final tenga la sensación de que se posa en una mesa y queda derecho, pero la mesa es imaginaria".

## Metas

- Títulos tipográficos gigantes (ocupan casi todo el ancho) **detrás** del vaso, los chorros, los hielos y la espiral:
  la animación 3D pasa por delante de las letras (las tapa, las cruza), como en un anuncio.
- El vaso entra inclinado (≈ 12–18°) y flotando (leve vaivén), baja acompañando los chorros a lo largo de los banners
  01–03 y al final **se posa** derecho: un pequeño asentamiento y una sombra de contacto que aparece sobre el crema (la
  mesa no se ve).
- Recorrido más corto hasta los granos de la intro.

## No metas

- No cambian textos, precios, el banner 04 (P/M/G y "Agregar"), carrito ni WhatsApp.
- No cambian las transiciones de granos de la intro (solo su largo de scroll).

## Anti-metas

- Texto que no se pueda leer (AA) o que solo exista dentro de la imagen.
- Que la home cargue más lento (LCP ≤ 2,5 s, CLS ≤ 0,1, perfil estricto) o que el peso de la secuencia se dispare.
- Un vaso que se vea de plástico o que "patine" al posarse.

## Enfoques

| | Enfoque | Gana | Pierde |
|---|---|---|---|
| A | Texto que se vierte (letras al ritmo de los chorros, al lado) | Liviano | El dueño lo descartó: sigue al lado |
| **B (elegido por el dueño)** | Títulos gigantes detrás de la animación | Lo más llamativo, se siente 3D | Requiere re-render y secuencia con transparencia |

**Cómo se construye B (decisión de Claude):** los títulos siguen siendo **texto HTML real** (Google, accesibilidad, se
pueden cambiar sin renderizar), puestos **entre** el fondo crema y el canvas; la secuencia de Blender se vuelve a
renderizar **con fondo transparente** (vidrio, líquido, hielo, sombras con alfa), así la animación tapa las letras de
verdad. El vidrio transparente deja ver las letras detrás (sin la refracción exacta, que solo sería posible metiendo el
texto en el render; se descarta por SEO/accesibilidad/edición).

## Lo que muestra la referencia (revisada de nuevo el 2026-12-06)

En el video de referencia ("The floating latte"): el vaso entra **inclinado y flotando** con hielos cayendo; los
títulos son serif grandes y gruesos a la izquierda ("SMOOTH BY NATURE.", "MADE TO MELT.", "YOUR CRAVING. YOUR WAY.") y
**el chorro y la espiral de café con leche y los hielos pasan por encima de las letras** (las tapan en parte) mientras
la página baja; al final el vaso **se asienta** con una salpicadura. La animación no se queda en su mitad: cruza la
zona del texto. Eso es lo que se replica (sin copiar nombre, logo, textos ni imágenes).

## Segunda referencia del dueño (2026-12-06): letra y efecto del vaso

El dueño compartió un segundo video (también de @enkywebstudio, sitio "Made to move you") para **el tipo de letra y el
efecto del vaso**. Lo que muestra:

- **Letra**: serif de alto contraste tipo Didone (trazos finos y gruesos, remates finos), grande, en mayúsculas para
  los titulares ("MADE TO / MOVE YOU.") con **la segunda línea en un color caramelo/terracota** y la primera en café
  oscuro; frases en minúscula con la misma serif ("Every pour has a story."); **palabras gigantes de fondo en un tono
  muy claro** (casi marca de agua) detrás de todo, que dan profundidad; números de sección en la misma serif ("2.", "3.").
- **Vaso**: un vaso de vidrio claro **flotando e inclinado**, con **una cinta de café enroscada alrededor del vaso**
  (una hélice que lo envuelve y entra en él); el vaso **pasa por delante de los titulares** mientras la página baja (las
  letras se ven a través del vidrio); luego se llena (salpicadura de leche, capas de latte) y **se posa** sobre una
  superficie con el café cayendo desde arriba.

Se adapta a NY Workcafe (sin copiar nombre, logo, textos ni imágenes): la serif Didone libre más parecida, servida
desde el sitio como las demás fuentes (`fonts.css`, woff2 con subconjunto latino, `font-display: swap`, precargada solo
en la home si el h1 la usa para no mover el layout), con alcance solo en los títulos de los banners; la cinta de café
alrededor del vaso en el tramo 02 en lugar de la espiral suelta; el portafiltro del tramo 01 se mantiene (pedido
anterior del dueño).

## Diseño

- **Tipografía**: los h1/h2 de los banners 01–03 en la serif Didone, mayúsculas, muy grandes (bastante más que hoy:
  ≈ 9–13 vw en escritorio, ocupando buena parte de la pantalla; en celular ≈ 14–18 vw), primera parte en café oscuro y
  la segunda en caramelo (p. ej. "CAFÉ ESTILO / NUEVA YORK" con "Nueva York" en caramelo), detrás del canvas; detrás de
  ellos una palabra gigante de fondo muy clara por banner (p. ej. "Ritual", "Leche", "Espacio") que se mueve más lento
  con el scroll (profundidad). La composición de Blender mueve el vaso, los chorros, la espiral y los hielos
  **por encima de la zona de los títulos** (no solo en la mitad derecha), como en la referencia. El kicker ("01 · El ritual") y los CTA/párrafos quedan delante, pequeños y legibles, en una esquina que el
  vaso no cruza (abajo a la izquierda en escritorio; abajo en celular). Las letras gigantes se mueven poco con el scroll
  (parallax leve) y entran/salen con un fundido/desplazamiento al cambiar de banner; nunca una columna quieta al lado.
- **Contraste**: el título gigante es texto grande (≥ 3:1) sobre el crema; donde lo tapa la animación no cuenta (es
  decorativo en ese punto, el texto completo se lee al pasar). El párrafo y los CTA mantienen 4,5:1.
- **Vaso**: re-render de `tools/blender/banners.py`: entra inclinado y flotando en el banner 01 bajo el portafiltro (los
  dos chorros caen dentro aun inclinado), baja durante 02 con la cinta de café y leche enroscada alrededor del vaso
  (hélice que lo envuelve y entra en él, hielos girando) y 03 (salpicadura) y al final del 03 se posa derecho
  con un pequeño rebote amortiguado y la sombra de contacto que crece; el banner 04 (tres vasos P/M/G) sigue como hoy,
  también con fondo transparente. Encuadres d 16:9 y m 2:3, mismo número de fotogramas o menos.
- **Menos scroll**: cada banner pasa de ≈ 100 svh a ≈ 70 svh de recorrido, y la intro de ≈ 4–5 pantallas a ≈ 3; el
  escenario sigue sticky y sin bloquear el scroll. Lo afina el constructor para que cada momento se alcance a ver.
- **Carga y peso**: misma lógica que hoy (`banners.js` intacto salvo lo necesario para el nuevo orden de capas); la
  secuencia con alfa debe quedar ≤ 4 MB escritorio y ≤ 2,5 MB celular (el fondo transparente comprime bien, a medir);
  el LCP pasa a ser probablemente el h1 gigante (texto) o el fotograma 0: debe seguir ≤ 2,5 s.
- **Sin movimiento / sin JS**: títulos grandes y el fotograma fijo de cada banner, sin animación.

## Puntos de control del dueño

1. Animatic del nuevo vaso con los títulos detrás (escritorio y celular).
2. Secuencia final (videos).
3. Home en local.

## Queda al constructor

Tamaños exactos de letra por pantalla, ángulo y curva del vaso, largo exacto de cada tramo de scroll, número de
fotogramas, compresión del alfa — dentro de los límites de arriba.
