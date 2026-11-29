# Rediseño inmersivo de NY Workcafe — diseño

Fecha: 2026-11-28 · Sitio: `ny-workcafe/` (12 páginas, HTML/CSS/JS estático)

## Intención y porqué

El sitio actual funciona (carta, carrito con checkout por WhatsApp, SEO) pero se ve de
plantilla: hero con tres botones apilados, contadores, grids genéricos, tipografía Cinzel de
"lujo romano". Lo que hace especial al local no llega a la pantalla: **Nueva York en el centro
de Manizales** — paredes negras, arcos con ilustraciones del skyline, plantas colgantes,
letrero NY en metal, gente trabajando con portátil. Las fotos son de celular, con luz y fondos
disparejos (fluorescente, recortes sobre blanco, fondos café), y eso frena cualquier diseño.

El dueño pide un salto visual grande ("1000 %"): una página **inmersiva y dinámica**, aplicando
el método Zera (Story → Structure → Hierarchy → Motion → Interaction), las skills instaladas y
el estudio local (`estudio`, en `~/Desktop/Carlos Mac/contenido`) para generar imágenes y
vídeos.

## Objetivos

1. Una home que cuente una historia de principio a fin, donde cada sección empuja a la
   siguiente y termina en pedir o visitar.
2. Un solo sistema visual (tokens, tipografía, componentes, motion) en las 12 páginas.
3. Movimiento con intención: hero de vídeo controlado por scroll, reveals en stagger, parallax
   sutil, smooth scroll, micro-interacciones idénticas en todo el sitio.
4. Fotografía pareja: fotos reales de producto y del local con luz, fondo y color
   consistentes, sin cambiar el producto ni a las personas.
5. Pedir sigue siendo fácil: carrito + WhatsApp siempre a mano, en todas las páginas.

## No-objetivos

- No se cambian productos, precios, tamaños, número de WhatsApp, dirección, horario ni la
  lógica de `cart.js` (localStorage `nyw_cart`). Los nombres de producto quedan idénticos para
  que el mensaje de WhatsApp salga igual que hoy.
- No se añade backend, pago en línea ni framework/bundler.
- No hay 3D (Three.js): en un café el objeto no es la experiencia; el método lo reserva para
  ese caso.
- No se generan fotos de productos que hoy no tienen foto (unos 85 de ~110). Siguen sin foto,
  con un diseño de fila que no la necesita.
- No se tocan las carpetas de prototipos (`*_ny_workcafe/`), como pide el `CLAUDE.md`.

## Anti-objetivos (fracaso aunque funcione)

- Que se vea como plantilla o "AI slop": gradientes genéricos, tarjetas dentro de tarjetas,
  efectos de shader, copy de relleno, reseñas o cifras inventadas.
- Que una imagen generada muestre un producto distinto del que se sirve (otro vaso, otros
  toppings, otro tamaño), o altere la cara de un cliente real.
- Que sea lento o maree en móvil: LCP > 2,5 s en 4G, scroll-jacking en móvil, CLS > 0,1.
- Perder accesibilidad: foco de teclado, contraste AA, `prefers-reduced-motion`.

## Restricciones

- **Sin build**: el sitio se sigue abriendo sin compilar. GSAP 3.15.1 (+ ScrollTrigger),
  Lenis 1.3.29 y las fuentes se sirven como archivos locales en `assets/vendor/` y
  `assets/fonts/` (sin CDN).
- **Servidor local de vista previa**: `python3 -m http.server` no responde peticiones por
  rangos (Range), y Safari no reproduce MP4 sin ellas. La vista previa pasa a un servidor que
  sí las atiende (`npx serve`); se actualiza `.claude/launch.json` y el `CLAUDE.md`.
- Se mantiene el patrón actual: `components.js` (NYW.header/footer/schema) → `cart.js` →
  `main.js`, y el contenido visible está en el HTML (SEO), no generado por JS.
- Se conservan títulos, meta, datos estructurados, `sitemap.xml` y `robots.txt`.
- `prefers-reduced-motion: reduce` apaga todo el movimiento (sin scrub, sin parallax, sin
  smooth scroll, sin reveals). En móvil (< 768 px) no hay scrub ni smooth scroll: el hero es un
  vídeo corto en bucle con póster.
- Rendimiento: imágenes `webp` con `srcset` (640/1280/1920), `loading="lazy"` salvo el hero;
  secuencia del hero ≤ 3 MB en escritorio, vídeo de móvil ≤ 1,5 MB.
- **Créditos del estudio**: tope US$ 15 (ver Pipeline). Antes de cada lote se corre
  `--dry-run` y se muestra el coste; el dueño aprueba el lote 1 antes de seguir.
- Antes de tocar nada se copia el sitio a `ny-workcafe-respaldo-2026-11-28/` (la carpeta no
  es un repo git).

## Enfoques considerados

### Qué papel tiene lo generado

| | Enfoque | Gana | Pierde |
|---|---|---|---|
| **A (elegido)** | Realzar las fotos reales con el estudio (`--ref` de la foto) + vídeo del hero animado desde una foto real del local | Lo que se ve es lo que se sirve; todo queda parejo; coste moderado | Menos "wow" que escenas inventadas |
| B | Todo generado desde cero con estética NY | Máximo impacto | Productos que no coinciden con la realidad; lo más caro |
| C | Fotos tal cual + un vídeo de hero | Lo más barato | Las fotos disparejas limitan el resultado |

Recomendé A; el dueño delegó la decisión ("aplica lo que aprendiste"), así que va A.

### Cómo se construye

| | Enfoque | Por qué sí / por qué no |
|---|---|---|
| **1 (elegido)** | Evolucionar el sitio estático actual. El método Zera manda en estructura y movimiento; `design-taste-frontend` se usa como **criterio** (copy, tipografía, fotografía, jerarquía, consistencia), no como constructor con su puerta de calidad | Respeta "sin build", conserva carrito y SEO, y da lo "inmersivo y dinámico" que pidió el dueño |
| 2 | Migrar a Vite (como el proyecto de prueba en `Diseñador`) | Añade build y despliegue para un sitio de 12 páginas sin ganancia visible |
| 3 | `image-to-code` (mockup primero y copiarlo) | Choca con una marca que ya existe; aquí no hay mockup del cliente que respetar |
| 4 | `design-taste-frontend` como constructor con su puerta de calidad | Sus reglas para sitios que no son de tecnología prohíben justo lo que pidió el dueño (ver abajo); la puerta fallaría por diseño |

### Reglas de `design-taste-frontend` que este sitio no sigue, y por qué

El dueño pidió una página inmersiva y dinámica con el método Zera. En estos puntos manda el
método y no se abre un build de la skill (`.taste-skill/`), así que su hook no actúa:

| Regla de la skill | Aquí | Motivo |
|---|---|---|
| Sin librería de smooth scroll | Lenis en escritorio | Pilar Motion del método; se apaga en móvil y con reduced-motion |
| Sin GSAP en sitios que no son de tecnología; pin solo con `position: sticky` | GSAP ScrollTrigger con pin + scrub, solo en el hero de la home | Hero de vídeo controlado por scroll (guía bonus del curso) |
| Sin reveals ni parallax | Reveals en stagger y parallax sutil en el collage | Pilar Motion; un "momento" por página como máximo, duraciones cortas |
| Vídeo solo como póster que abre el film | Secuencia con scrub en el hero + bucle corto en Space | Es el núcleo de lo inmersivo |
| Nada fijo salvo header y barra de acción; sin burbujas | Grupo flotante carrito + WhatsApp | Es por donde entran los pedidos; se unifica en un solo grupo |

Lo demás de la skill sí se aplica: copy en voz propia, una sección por pantalla, bordes
iguales, sin tarjetas dentro de tarjetas, fotografía real, tipografía repartida con criterio.

## Dirección visual

- **Brief de estilo** (fase gratuita, sin código): leer `starbucks`, `airbnb` y `apple` de
  `~/.claude/design-md/` y extraer densidad, ritmo de espaciado, tratamiento de fotografía y
  jerarquía. Son referencia de criterio, nunca para copiar su marca.
- **Paleta anclada en la marca y en el local**: negro carbón de las paredes como superficie
  oscura, café `#4b2e2b`, dorado `#c5a05a` como único acento, crema `#f4e5d3` / `#f7f2ec` como
  lienzo claro. Los valores exactos de superficies y hairlines los fija el builder.
- **Tipografía**: el logo no cambia. Los títulos dejan Cinzel por una tipografía editorial con
  carácter neoyorquino (decidido por el dueño); el par exacto lo elige el builder con el
  criterio de `design-taste-frontend`. Se fija antes de construir el hero.
- **Tono de copy**: cercano, directo, en español de Colombia, sin superlativos vacíos. Los
  datos (precios, horarios, dirección, productos) no se inventan ni se cambian.

## Estructura de la home (Story)

1. **Hook** — hero a pantalla completa. Una cámara que entra al local (generada desde una foto
   real del interior sin clientes), que avanza con el scroll mientras la sección está fijada.
   Logo pequeño, una frase, un CTA primario "Ver la carta" y WhatsApp discreto.
2. **Introduce** — collage: una frase sobre el lugar (trabajar, reunirse, café de
   especialidad) rodeada de fotos reales que se solapan un poco (gente trabajando, arcos,
   vitrina, letrero NY), con parallax sutil.
3. **Offer** — la carta: 6 categorías en un grid estático de cards (no slider), foto realzada
   con overlay oscuro, zoom lento en hover, una sola card como componente reutilizable.
4. **Ritual** — oferta 24 oz y combos AM/PM como split sections alternadas 50/50.
5. **Space** — el workcafé: WiFi, enchufes, horario, ambiente. Visual break con vídeo corto en
   bucle del local + split 25/75.
6. **Private** — brunch y eventos privados: split con foto y CTA "Solicitar información".
7. **Invite** — CTA final a ancho completo (visita o pide), dirección, horario y un mapa
   estático que enlaza a Google Maps (sin iframe: pesa y carga rastreadores); footer de
   3 columnas sin callejones sin salida.

```
[ header fijo: logo · Carta ▾ · Brunch privados · Nosotros · Blog · carrito ]
[ HOOK      secuencia pin+scrub · frase · Ver la carta ]
[ INTRODUCE frase al centro, fotos solapadas alrededor ]
[ OFFER     card card card / card card card ]
[ RITUAL    foto | texto   ·   texto | foto ]
[ SPACE     vídeo a ancho completo ]  [ 25 | 75 ]
[ PRIVATE   texto | foto ]
[ INVITE    CTA centrado · dirección · horario · mapa estático ]
[ footer 3 columnas ]                         [ carrito + WhatsApp flotantes ]
```

Lo que se va: la barra de contadores (incluye "1 AÑOS DE EXPERIENCIA" y "+1.000 clientes
felices", cifras sin respaldo) y los tres botones apilados del hero.

## Resto de páginas

- **Plantilla de carta** (8 páginas: bebidas calientes, frías, saludables, jugos, sodas,
  brunch, panadería, repostería): hero corto con la foto realzada de la categoría, filtros
  existentes, lista de productos con un solo componente (con o sin foto), precio y botón
  "Agregar" idéntico en todas. Las bebidas con tamaños P/M/G llevan selector de tamaño junto al
  botón, y el nombre que llega al carrito es el mismo que hoy.
- **Jugos y Sodas** no tienen foto de categoría: su hero es tipográfico hasta que el dueño
  aporte fotos reales.
- **Imágenes externas**: las que hoy se cargan desde servidores de Google (algunos heroes,
  Blog, Nosotros) se sustituyen por fotos locales del sitio.
- **Brunch privados, Nosotros, Blog**: se rehacen con las mismas plantillas de sección
  (split, collage, cards, CTA final). Los cuatro testimonios y "Más de 20 eventos realizados"
  de Brunch privados se quitan: no hay constancia de que sean reales. Si el dueño aporta
  reseñas reales (por ejemplo de Google), vuelven con nombre y fuente.
- **Header y botones flotantes**: hoy hay botón de WhatsApp en el header, FAB del carrito y FAB
  de WhatsApp. Quedan un header mínimo con menú off-canvas en móvil y un solo grupo flotante
  (carrito con contador + WhatsApp).
- **Popup de salida**: se quita `exit-popup.js` de las 12 páginas (decidido por el dueño). El
  archivo queda en el respaldo.

## Motion e interacción

- Lenis para smooth scroll en escritorio, sincronizado con GSAP ScrollTrigger.
- Entrada en stagger: titular → subtítulo → imagen → CTA, 0,25–0,5 s entre elementos, fade +
  rise, easing suave (`power3.out`), nunca agresivo.
- Scrub solo en el hero de la home. Un solo "momento" por página.
- Micro-interacciones idénticas en todo el sitio: subrayado animado en enlaces, flecha que gira
  en los CTA, botón que se hunde al pulsar, "+" que rota a "−" en FAQ, inputs con floating
  label en el formulario de brunch privados, feedback visible al agregar al carrito.

## Pipeline de imágenes y vídeo (estudio local)

Se usa la CLI del estudio, desde `~/Desktop/Carlos Mac/contenido`:
`.venv/bin/python .claude/skills/ai-media-gen/scripts/genmedia.py`, siempre primero con
`--dry-run`.

| Lote | Qué | Modelo | Cantidad | Coste aprox. |
|---|---|---|---|---|
| 1 (prueba) | 3 fotos de producto realzadas, para fijar el estilo | `nano-banana-2`, 2K, `--ref` de la foto real | 3 | < US$ 0,50 |
| 2 | Resto de productos con foto + heroes de categoría | `nano-banana-2`, 2K, `--ref` | ~30 | ~US$ 2–4 |
| 3 | Interior **sin clientes** (`hero-bg`, `cafe3` y planos vacíos) | `nano-banana-pro`, 2K, `--ref` | 2–4 | ~US$ 1 |
| 4 | Vídeo del hero: cámara entrando al local, 16:9 y 9:16, desde una foto sin clientes | `dop` (Higgsfield) o `kling-3.0` con `--first-frame` | 2–4 intentos | ~US$ 3–8 |
| 5 | Visual break: bucle corto del local | mismo que el lote 4 | 1–2 | ~US$ 1–3 |

- **Personas**: ninguna foto con clientes reconocibles pasa por un modelo generativo (cambiaría
  sus caras). Esas fotos se usan tal como ya están publicadas, solo con corrección de color no
  generativa (curvas con ffmpeg) para que combinen con el resto.
- Un único prompt de estilo para todos los productos: mismo producto sin cambios (forma, vaso
  con logo, toppings), luz de ventana suave, superficie de madera oscura o mesa negra del local,
  profundidad de campo corta, formato 4:5.
- Se descarta cualquier resultado que cambie el producto, deforme las letras de las paredes o
  los arcos del skyline.
- Los originales no se borran. Lo generado va a `assets/img/v2/`, y lo final se exporta en
  `webp` con los tamaños de `srcset`.
- El scrub del hero se hace con una **secuencia de fotogramas** `webp` dibujada en un
  `<canvas>` (más suave que mover `currentTime` y no depende del servidor). En móvil, el mismo
  plano en MP4 corto en bucle, con póster.
- **Tope de gasto: US$ 15** en total (decidido por el dueño). **Plan B del vídeo**: si en
  4 intentos ningún vídeo sale fiel al local, el dueño graba con el celular ~10 s entrando al
  local y ese vídeo real se usa para la secuencia del hero; mientras llega, el hero usa una
  foto fija realzada del local.

## Proceso (por capas, nunca todo a la vez)

1. Respaldo del sitio.
2. Brief de estilo con las referencias.
3. Lote 1 de imágenes → el dueño aprueba el estilo → resto de lotes.
4. Home: estructura → motion → interacción → pulido → rendimiento. El hero se perfecciona
   primero y sirve de referencia de estilo para las demás secciones.
5. Plantilla de carta en una página → se replica en las otras 7.
6. Brunch privados, Nosotros, Blog.
7. Verificación.

## Verificación

- Revisión de diseño con los ficheros de referencia de `design-taste-frontend` (copy,
  jerarquía, fotografía, consistencia), salvo las reglas de la tabla de excepciones.
- `web-design-guidelines` sobre el HTML/CSS cambiado (errores en formato `archivo:línea`).
- `playwright-cli` a 1440 y a 390 px: navegación, menú móvil, foco con teclado, agregar al
  carrito (con tamaño) y comprobar que el mensaje de WhatsApp sale igual que hoy (productos,
  cantidades, total).
- `chrome-devtools` (Lighthouse): LCP ≤ 2,5 s y CLS ≤ 0,1 en móvil, accesibilidad ≥ 90.
- Prueba con `prefers-reduced-motion` activado y en Safari.

## Lo que se deja al builder

El copy final (con los datos reales), el par tipográfico exacto, los valores exactos de los
tokens, el micro-layout de cada sección, qué fotos van en el collage y el orden exacto de los
lotes de imágenes dentro de lo descrito arriba.
