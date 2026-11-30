# Brief de estilo — NY Workcafe

Fecha: 2026-11-28 · Para las tareas 3 a 11 del rediseño inmersivo.
Valores en `ny-workcafe/assets/css/tokens.css`. El spec (`2026-11-28-rediseno-inmersivo-design.md`)
dice qué se construye; este brief dice cómo se ve y con qué criterio se usan los tokens.

## La idea

El sitio se viste como el local: **pared negra, luz cálida de bombillo, letrero de metal y papel
crema para leer la carta.** Lo oscuro es el ambiente (llegar, mirar, quedarse). Lo claro es la
carta (leer, elegir, pedir). El oro hace de letrero: aparece poco y siempre señala algo.

Premium y editorial quiere decir aquí: pocas cosas por pantalla, bien puestas; titulares de revista,
fotos con una sola luz, nada de adorno que no cumpla una función.

## Qué se toma de cada referencia

Se leyeron `~/.claude/design-md/design-md/{starbucks,airbnb,apple}/DESIGN.md` como datos de
estilo. Se toma el criterio, nunca la marca: ni sus colores, ni sus tipografías, ni sus
componentes firma.

| Referencia | Se toma | Se deja |
|---|---|---|
| Starbucks | Lienzo cálido en vez de blanco puro (aquí ya es de la marca: `--c-lienzo`). Texto nunca negro puro. Ritmo por bandas de color, con un remate oscuro arriba y abajo. El botón que se hunde al pulsar. Un punto de pedido flotante que nunca se pierde (nuestro grupo carrito + WhatsApp). | Su verde y su sistema de verdes, su tipografía, la píldora para todo, las sombras apiladas, el dorado como "premio". |
| Airbnb | Un solo acento usado con escasez. La fotografía carga el peso visual y la tipografía del cuerpo es modesta. Tarjeta con la foto primero y poca información debajo. Líneas de 1 px para separar filas en lugar de cajas. Como mucho una sombra en todo el sistema. | Su rosa, la densidad de marketplace (aquí hay más aire), los íconos ilustrados, los badges y las estrellas. |
| Apple | Secciones a sangre que alternan claro y oscuro: el cambio de superficie es el divisor, sin bordes ni sombras. Densidad baja, una idea por pantalla. Titulares con tracking apenas negativo y leading corto. Cuerpo de 17 px en escritorio. Dos escalones casi iguales de superficie oscura. Fotos a sangre sin radio; radio solo en imágenes dentro de un componente. | Su azul, la tipografía de sistema, el producto renderizado como protagonista, una interfaz tan discreta que esconda el pedido. |

Lo que es solo de NY Workcafe y no viene de ninguna referencia: el carbón de las paredes, el arco
del local como forma, el serif de titular con aire de Nueva York y el oro como metal del letrero.

## Densidad

- **Home y páginas narrativas** (Brunch privados, Nosotros, Blog): baja. Una sección, una idea,
  más o menos una pantalla. Cada sección lleva un titular, uno o dos párrafos cortos y una
  acción como mucho.
- **La carta en la home** (Offer): media. Seis tarjetas de categoría, foto primero, solo el
  nombre encima de la foto.
- **Páginas de carta**: alta pero fácil de recorrer. Lista con líneas finas, no tarjetas: nombre,
  descripción corta, precio y "Agregar" en una fila. Los ~85 productos sin foto se ven igual de
  cuidados que los que tienen foto.
- Nunca tarjetas dentro de tarjetas. Nunca más de un botón relleno por vista.

## Ritmo de espaciado

Base de 4 px. Las mismas relaciones llevan el mismo espacio en las 12 páginas.

| Token | Valor | Uso |
|---|---|---|
| `--s-1` | 4 px | ícono ↔ texto, ajustes finos |
| `--s-2` | 8 px | dentro de controles, entre chips de tamaño |
| `--s-3` | 12 px | filas compactas, etiqueta ↔ campo |
| `--s-4` | 16 px | margen lateral en móvil, párrafo a párrafo |
| `--s-5` | 24 px | relleno de tarjeta, entre tarjetas, titular → texto |
| `--s-6` | 32 px | texto → CTA, columnas del footer |
| `--s-7` | 40 → 56 px | margen lateral en escritorio, titular de sección → contenido |
| `--s-8` | 56 → 96 px | entre bloques de una misma sección (las dos split de Ritual) |
| `--s-9` | 80 → 128 px | relleno vertical de cada sección |

- El espacio antes de un titular es mayor que el de después: el titular pertenece a lo que sigue.
- Dentro de una sección los saltos van de escalón en escalón; entre secciones manda `--s-9` o el
  cambio de superficie, nunca una línea divisoria.
- Contenido hasta unos 1280 px de ancho; texto corrido de 62 caracteres por línea como máximo.

## Color y superficies

| Token | Valor | Rol |
|---|---|---|
| `--c-carbon` | `#1b1a18` | Superficie oscura principal: la pared del local |
| `--c-carbon-2` | `#262421` | Superficie oscura elevada: header con scroll, cajón del carrito, tarjetas sobre carbón |
| `--c-cafe` | `#4b2e2b` | Café de la marca: banda alterna cálida (Private), títulos cálidos sobre lienzo |
| `--c-oro` | `#c5a05a` | Único acento |
| `--c-crema` | `#f4e5d3` | Texto sobre oscuro; superficie clara alterna |
| `--c-lienzo` | `#f7f2ec` | Superficie clara principal: la página de la carta |
| `--c-tinta` | `#1f1b18` | Texto sobre claro, botón primario sobre claro |
| `--c-tinta-suave` | `#6a5d54` | Texto secundario sobre claro, borde de campos |
| `--c-linea` | tinta al 14 % | Separadores sobre lienzo o crema |
| `--c-linea-oscura` | crema al 14 % | Separadores sobre carbón o café |

**De dónde sale el carbón.** Se tomaron muestras de la pared negra en `cafe2.webp` (entre los
arcos y a la derecha del arco grande) y en `cafe6.webp` (alrededor del letrero NY). Las fotos de
celular levantan el negro a un gris: las medianas de los parches van de `#1e1e1a` (pared en
sombra) a `#6d736e` (pared bajo un foco). El tono se repite en todos menos en uno junto a la
ventana, que sale frío: rojo ≈ verde > azul, un negro neutro tirando a cálido. Se conservó esa
proporción (≈ 1 : 0,97 : 0,90) y se bajó la luz hasta un casi negro: `#1b1a18`. `--c-carbon-2` es la misma
pared bajo un bombillo. `--c-tinta` es un pelo más café que el carbón: tinta de espresso sobre papel.

**Reglas del oro.**

- Sobre oscuro: relleno del botón primario (texto tinta, 6,96:1), anillo de foco, subrayado de
  enlaces, flecha del CTA, una palabra del display como máximo por página (oro sobre carbón
  7,08:1, vale incluso para texto pequeño).
- Sobre claro, **nunca como texto ni como borde que haya que ver** (oro sobre lienzo 2,21:1; sobre
  crema 1,99:1). Ahí el botón primario es tinta con texto crema, y la flecha puede ir en oro.
- Si en una pantalla hay más de dos cosas doradas, sobra una.

**Otras reglas.**

- Foco visible: `outline` de 2 px, oro sobre oscuro y tinta sobre claro, separado 3 px.
- Texto secundario sobre claro: `--c-tinta-suave`, solo para meta (descripciones cortas, notas,
  horarios), nunca párrafos largos. Sobre oscuro: crema al 72 % (7,80:1 sobre carbón).
- `--c-linea` y `--c-linea-oscura` son decorativas. Los bordes de campos de formulario, que deben
  llegar a 3:1, usan `--c-tinta-suave` (5,71:1).
- Ni `#000` ni `#fff` puros en ningún lado.
- Sin gradientes de color. El único degradado permitido es el velo de carbón que da legibilidad al
  texto sobre una foto (ver Fotografía).
- Ritmo sugerido de la home: carbón (Hook) → lienzo (Introduce) → carbón (Offer) → lienzo
  (Ritual) → carbón (Space) → café (Private) → carbón (Invite y footer). La página abre y cierra
  en la pared del local.

**Contrastes medidos** (WCAG 2.x). `tests/contraste.spec.js` vigila los doce pares (4,5:1 como mínimo en todos).

| Texto / fondo | Razón | | Texto / fondo | Razón |
|---|---|---|---|---|
| tinta / lienzo | 15,36 | | tinta / crema | 13,84 |
| tinta-suave / lienzo | 5,71 | | tinta-suave / crema | 5,14 |
| crema / carbón | 14,07 | | crema / carbón-2 | 12,53 |
| oro / carbón | 7,08 | | oro / carbón-2 | 6,30 |
| tinta / oro | 6,96 | | crema / café | 9,85 |
| café / lienzo | 10,94 | | oro / café | 4,96 |

## Tipografía: jerarquía en 3 niveles

Instrument Serif (`--f-display`) es condensado, de alto contraste y editorial: tiene la voz de un
titular de revista neoyorquina sin el "lujo romano" de Cinzel. Instrument Sans (`--f-text`) es de
la misma familia y lleva todo lo demás. El serif nunca va en cuerpo ni en interfaz; el sans nunca
va en un display.

| Nivel | Qué | Tipo | Tamaño | Leading / tracking |
|---|---|---|---|---|
| 1 · Display | La frase de la sección principal | Instrument Serif 400 | `--t-7` en la home (48 → 96 px), `--t-6` en el hero de las demás páginas (36 → 64 px) | 0,95–1,05 / −0,01 em |
| 2 · Título | Título de sección y de tarjeta | Instrument Serif 400 | `--t-5` sección (28 → 44 px), `--t-4` tarjeta y categoría (22 → 30 px) | 1,1 / −0,005 em |
| 3 · Texto e interfaz | Entradilla, cuerpo, producto, botones, meta | Instrument Sans | `--t-3` entradilla y nombre de producto, `--t-2` cuerpo y botones, `--t-1` meta y avisos | 1,6 en cuerpo, 1,45 en el resto / 0 |

- Un solo display por página, de 12 palabras como mucho.
- Pesos del sans: 400 en cuerpo, 600 en nombres de producto y botones, 500 en meta.
- Precios con `font-variant-numeric: tabular-nums`, para que las columnas de la carta alineen.
- Mayúscula solo al comienzo de la frase. Sin rótulos en mayúsculas espaciadas sobre los
  titulares: son la firma de una plantilla.
- Itálica del serif: una cita, o una palabra de énfasis en el display, una vez por página como
  máximo.
- Nada por debajo de `--t-1` (14 px). El texto que se lee de corrido va en `--t-2` o más, en
  `--c-tinta` o crema plena.
- La jerarquía la marcan el tamaño y la familia, no el color.

## Fotografía

- **Una sola luz** en todo el sitio: cálida, de bombillo o de ventana suave, con sombras que caen
  hacia el carbón. Misma temperatura y mismo contraste en todas las fotos. Solo corrección de
  color: sin filtros, grano, duotono ni viñeta.
- **Formatos**: producto en 4:5 sobre la mesa negra o la madera oscura del local, producto intacto.
  Local en 3:2 o 16:9 cuando es ancho, 4:5 cuando es vertical (collage, split).
- **Personas**: solo las fotos ya publicadas, solo corrección de color, nunca un modelo generativo.
- **Bordes**: foto a sangre (hero, visual break) sin radio. Foto dentro de un componente (split,
  tarjeta) con `--r-2`. El **arco del local** (`border-radius: var(--r-3) var(--r-3) 0 0`) es el
  marco firma: solo en fotos verticales, una o dos veces por página.
- **Texto sobre foto** solo en el hero, el visual break y las tarjetas de categoría: texto crema
  sobre una zona oscura de la foto o sobre un velo de carbón que va de transparente a ~75 % en el
  tercio inferior. Se mide el contraste contra la parte más clara que quede detrás del texto: 4,5:1
  como mínimo.
- Sin sombras en fotos ni en tarjetas. En hover, la tarjeta de categoría hace un zoom lento de la
  foto (`scale(1.04)`, `--d-3`, `--ease`); la tarjeta no se mueve.
- Sin fotos de stock. La misma foto (ni un recorte de ella) no aparece dos veces en una página.

## Forma

| Token | Valor | Uso |
|---|---|---|
| `--r-1` | 4 px | Campos, chips de tamaño P/M/G, anillo de foco |
| `--r-2` | 8 px | Fotos y tarjetas dentro de una sección |
| `--r-3` | píldora | Botones, grupo flotante, contador del carrito; solo arriba, el arco |

Una sola forma de botón en todo el sitio: la píldora. Sin bordes redondeados en secciones a sangre.

## Movimiento

| Token | Valor | Uso |
|---|---|---|
| `--ease` | `cubic-bezier(.22,1,.36,1)` | Toda transición CSS (salida suave; en GSAP, `power3.out`) |
| `--d-1` | 0,25 s | Hover, botón que se hunde (`scale(.97)`), subrayado, flecha que gira, "+" → "−" |
| `--d-2` | 0,5 s | Cajón del carrito, menú móvil, acordeón, aviso de "agregado" |
| `--d-3` | 0,9 s | Entradas (fade y subida de 24 px), zoom lento de foto |
| `--stagger` | 0,3 s | Titular → subtítulo → imagen → CTA |

- Un solo "momento" por página (spec). El scroll solo mueve el hero de la home y el parallax sutil
  del collage.
- Con `prefers-reduced-motion: reduce`, `tokens.css` lleva las duraciones a casi cero y el
  stagger a 0; `motion.js` además no anima nada.

## Lista de control antes de dar una página por buena

- ¿Una idea por pantalla en las páginas narrativas? ¿Una sola acción rellena por vista?
- ¿El oro aparece dos veces o menos por pantalla, y nunca como texto sobre claro?
- ¿Cero gradientes de color, sombras apiladas, tarjetas dentro de tarjetas o vidrio esmerilado?
- ¿Cero rótulos en mayúsculas espaciadas, emojis o íconos que solo decoran?
- ¿Cero cifras, reseñas o datos inventados, y cero superlativos vacíos?
- ¿Todas las fotos con la misma luz? ¿El arco del local una o dos veces, no en todas las fotos?
- ¿Foco visible con teclado sobre claro y sobre oscuro?
