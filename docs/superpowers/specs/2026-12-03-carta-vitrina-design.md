# Carta y páginas interiores: vitrina 3D con señalización de metro de Nueva York — diseño

Fecha: 2026-12-03 · Páginas: las 8 de la carta (`bebidas-calientes`, `bebidas-frias`, `bebidas-saludables`,
`jugos-naturales`, `sodas-saborizadas`, `panaderia`, `reposteria`, `brunch`), `brunch-privados`, `nosotros`,
`blog` y los 7 artículos del blog · Sigue a: `2026-12-02-latte-autoplay-design.md` (la home no cambia).

## Por qué

El dueño: las demás páginas "se ven muy básicas en comparación con la animación del inicio". Quiere que
**se sienta la vibra de un café de Nueva York, inmersivo, algo diferente e innovador**. Hoy todas comparten
la misma plantilla (bloque oscuro con título + foto, y debajo listas planas); no hay movimiento, profundidad
ni un momento que sorprenda.

## Metas

- Cada página interior tiene **un momento inmersivo** al nivel de la home, en el mismo lenguaje visual
  (render de Blender sobre crema, el vaso con sticker NY, luz suave).
- **Sello de Nueva York**: señalización tipo metro — cada categoría es una "línea" con color y círculo con
  letra, letreros de estación/calle en títulos, una línea que se dibuja al bajar.
- La carta sigue siendo **rápida para pedir**: elegir P/M/G, "Agregar" y enviar por WhatsApp igual que hoy,
  siempre a la mano.

## No metas

- No se cambian textos, precios, productos, carrito ni el flujo de WhatsApp (salvo lo visual).
- No se toca la home ni su animación.
- No se inventan fotos de comida con IA: solo se re-fotografían en el estudio las fotos reales que envía el dueño (≈ US$ 1,20 de los US$ 4,29 restantes del tope de US$ 15).

## Anti-metas (sería un fracaso aunque "funcione")

- Que pedir sea más lento o confuso que hoy, sobre todo en celular.
- Que algo se vea falso o "de plástico" (lección del primer hielo).
- Que la carta pese tanto que cargue lento en celular (LCP > 2,5 s en el perfil estricto actual) o se mueva el layout (CLS > 0,1).
- Copiar marcas registradas: se evoca el metro (círculos con letra, colores de línea, letreros de estación)
  sin reproducir el logo ni la tipografía oficial de la MTA.

## Enfoques considerados

| | Enfoque | Gana | Pierde |
|---|---|---|---|
| **1 (elegido — decisión de Claude, el dueño delegó el cómo)** | Un render de Blender por bebida (calidad Cycles) + movimiento en la página (entrada con giro suave, profundidad, cambio de tamaño P/M/G) | Fotográfico, ligero, US$ 0 | No es un giro 360° real |
| 2 | Giro 360° pre-renderizado (~24 fotogramas por producto) | Muy impactante | >1.000 imágenes; carga lenta en celular |
| 3 | 3D en tiempo real (Three.js) | Interactivo | Vidrio/hielo menos realistas; lento en celulares modestos |

Dirección visual elegida por el dueño entre tres maquetas (A metro, B vitrina 3D, C neón nocturno):
**B con toques de A**. Producto: **bebidas en 3D (Blender) y comida con las fotos reales** (elegido por el dueño).

## Diseño

### Carta (8 páginas) — "la vitrina"

- **Escenario**: en escritorio, columna izquierda fija con el escenario (fondo crema, sombra, el producto
  activo grande); columna derecha con la lista. Al bajar por la lista, el producto que pasa por el centro
  de la pantalla **entra al escenario** (giro suave de ~8–12°, escala, sombra que se asienta; ~400 ms).
  Al pasar el cursor o enfocar una fila, también se muestra ese producto.
- **P/M/G**: al cambiar la talla, el vaso del escenario cambia de tamaño (mismo render escalado con la
  proporción real P/M/G de la home) y el precio se actualiza como hoy.
- **Metro**: cada página es una "línea" (color + círculo con letra, p. ej. bebidas frías = línea F verde,
  calientes = C café, saludables = S…), la lista se presenta como estaciones unidas por la línea, que se
  dibuja a medida que bajas; el filtro de subcategorías actual se convierte en "transbordos".
  Cabecera de cada página = letrero de estación (nombre + línea + "Manizales").
- **Celular**: el escenario va arriba, fijo y compacto (≈ 40 % de la altura), y la lista corre debajo; el
  producto del escenario es el de la fila que cruza el centro. Botones P/M/G y "Agregar" con el mismo
  tamaño táctil de hoy. Si la pantalla es muy baja (≤ 667 px), el escenario se reduce a una franja.
- **Imágenes**:
  - **Bebidas (≈ 43)**: render de Blender por bebida a partir de pocos modelos base (vaso frío del latte,
    taza caliente, vaso de jugo, vaso de soda), cambiando líquido, capas, espuma, toppings y color. Mismo
    fondo/luz que la home. Exportadas en WebP con tamaños responsive.
  - **Comida**: las fotos reales existentes, recortadas sobre crema (fondo quitado) con la misma sombra, para
    que se integren al escenario. **Productos sin foto** (decisión de Claude): el escenario muestra la
    "tarjeta de estación" tipográfica del producto (nombre grande, línea, precio), nunca una foto inventada.
- **Reduced motion / sin JS**: la lista funciona como hoy, con la imagen fija del producto junto a cada fila;
  sin giros ni línea animada.

### Brunch privados

Cabecera como letrero de estación ("Brunch privados · Línea B"); las fotos reales del local con movimiento
lento (parallax/zoom suave al bajar); los tipos de evento como estaciones de una línea; los tres paquetes como
tarjetas que entran escalonadas. CTA a WhatsApp igual que hoy.

### Nosotros

Recorrido "de estación en estación" por la historia (Inspirados en Nueva York → Hechos para Manizales → Lo que
nos define → El local), con las fotos reales del local en movimiento lento y letreros de calle como títulos.

### Blog y artículos

Portada del blog con el artículo destacado como "próxima salida" en un tablero tipo andén; categorías como
líneas de color. En los artículos: barra de progreso de lectura como una línea de metro con estaciones
(secciones del artículo) y la imagen de cabecera con movimiento suave.

### Común

- Mismos tokens de color/tipografía del sitio + paleta de colores de línea (contraste AA para texto).
- Animación con lo que ya usa el sitio (GSAP/ScrollTrigger y Lenis si ya están cargados; si no, CSS +
  IntersectionObserver) — a decisión del constructor, sin librerías nuevas de peso.
- Rendimiento: imágenes con `loading="lazy"` salvo la del escenario inicial; presupuesto LCP ≤ 2,5 s y
  CLS ≤ 0,1 en el perfil estricto, en celular y escritorio, en cada página tocada.
- Accesibilidad: foco visible, todo operable con teclado, las animaciones son decorativas (`aria-hidden` en el
  escenario; la fila conserva nombre, descripción y precio).

## Producción y puntos de control del dueño

1. **Blender**: modelos base de bebida + renders de una muestra (≈ 6 bebidas de distintas familias) →
   **aprobación del dueño** → resto de las bebidas → **aprobación** (hoja de contacto).
2. **Una página piloto completa** (Bebidas frías) en local → **aprobación del dueño** del look y del uso en
   celular → luego las otras 7 páginas de la carta.
3. Brunch privados, Nosotros y Blog → **aprobación** en local.
4. Verificación (pruebas Playwright existentes + nuevas, LCP/CLS) y propuesta de integrar a main.

## Decisiones de Claude tras la revisión del constructor

- **Cabecera de la carta**: el bloque oscuro con foto grande se reemplaza por un **letrero de estación compacto**
  (nombre de la página, línea, "Manizales") y debajo arranca la vitrina. El elemento LCP pasa a ser la imagen del
  primer producto en el escenario (`fetchpriority="high"`, sin lazy); las fotos de cabecera actuales dejan de usarse
  en la carta.
- **Contrato del DOM**: se mantienen `.menu-row`, `.add[data-product]`, `data-sizes` y todo lo que usa el carrito;
  las pruebas existentes solo cambian donde cambia la cabecera. La vitrina se añade alrededor de la lista.
- **Modelos base de bebida** (Blender): vaso frío (el del latte), taza caliente, tacita de espresso, vaso de licuado
  (frappé/milkshake, con domo y crema), vaso de jugo, vaso de soda y vaso de bebida saludable. Las bebidas de una
  sola talla no cambian de tamaño; las de P/M/G usan la proporción 0,78 / 0,885 / 1,0 de la home, también en caliente.
- **Celular**: el escenario queda fijo debajo del header; el "centro" es el centro del área de lista visible bajo el
  escenario. P/M/G y "Agregar" viven en cada fila de la lista (no en el escenario), así que siguen a la mano aunque en
  ≤ 667 px el escenario sea una franja. Lenis sigue como hoy (desactivado en táctil).
- **Filtros ("transbordos")**: siguen siendo un grupo de botones; al filtrar, la línea se redibuja solo con las
  estaciones visibles y el escenario muestra el primer producto visible.
- **Fotos de comida sobre crema**: en vez de recortar el fondo, todas las fotos de comida (las existentes y las que envía
  el dueño) se re-fotografían en el estudio sobre un fondo crema liso igual al del escenario (≈ US$ 0,06 c/u, ≈ US$ 2,10
  para ~35 productos, dentro del tope). Así no hay bordes de recorte.
- **Fotos de comida (respaldo)**: si el recorte del fondo se ve mal (platos, manos, utensilios), se usa la foto real sin recortar
  dentro de un marco redondeado con la misma sombra.
- **Comida sin foto (decisión del dueño)**: el dueño envía fotos con el celular de los ~19 productos que faltan
  (las 11 de repostería, sándwiches Jamón y Queso y Hawaiano, Dedo Queso y Bocadillo, MiniHotDogs x2, Pastel
  Hawaiano, Rollo de Queso, Croissant de Chocolate, Tartaleta de Melocotón, y Panzeroti Hawaiano si la foto actual
  es de otro panzeroti). Se re-fotografían en el estudio (Atelier, "re-photograph this exact product", ≈ US$ 0,06
  c/u, ≈ US$ 1,20 en total, dentro del tope) — solo fotos del producto, nunca con personas. Mientras llegan, esas
  filas usan la tarjeta de estación; la vitrina de bebidas no depende de ellas.
- **Blog**: los 7 artículos tienen secciones `h2` (5–8) y una imagen de cabecera; las "estaciones" de la barra de
  lectura son esos `h2`.

## Queda al constructor

Colores y letras exactas de cada línea, curvas y tiempos de animación, cómo se recortan las fotos de comida
(herramienta), estructura de archivos JS/CSS, y el detalle de los modelos base de Blender (manteniendo el vaso y
sticker de la home).
