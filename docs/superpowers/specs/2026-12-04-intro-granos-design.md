# Home: sección "Para trabajar, reunirse o tomar un café sin afán" con fotos grandes y granos de café — diseño

Fecha: 2026-12-04 · Página: `ny-workcafe/index.html` (solo la home, la sección `intro`, `data-section="introduce"`) ·
Sigue a: `2026-12-03-home-banners-scroll-design.md` (los banners de arriba no cambian).

## Qué pide el dueño y por qué

El dueño quiere que esta sección (hoy un collage de 4 fotos pequeñas junto al texto) tenga **fotos más grandes** y un
**efecto inmersivo que vaya rotando las fotos con granos de café interactuando entre sí**, con la misma sensación de los
banners de arriba. Compartió un video de referencia (contenido de IA de @enkywebstudio, sitio de café "Bounce Theory":
un grano grande rebota sobre un cojín crema y estalla en muchos granos que chocan y giran; luego caen a un molino). Pidió
que **la integración con los granos sea innovadora y llame la atención**, y **solo 3 fotos para no aumentar mucho el
peso**.

Decisiones del dueño en la conversación:
- Las fotos **cambian al bajar** (la sección se queda fija y el scroll guía la animación, hacia adelante y hacia atrás),
  no un carrusel automático ni tarjetas 3D en vivo.
- **Granos de Blender sobre las fotos reales** (las fotos siguen siendo `<img>` nítidas en la página; los granos son una
  capa encima), no todo dentro de Blender ni 3D en tiempo real.
- **3 fotos → 2 transiciones**, y **cada transición es distinta**:
  1. **"La foto se vuelve granos"** (foto 1 → foto 2): cae un grano que golpea la foto; desde ese punto la foto se
     rompe en cientos de granos que llevan cada uno su pedazo de la foto, se voltean mostrando su lado tostado, chocan
     entre sí y caen; debajo aparece la foto 2. Al subir, los granos vuelven a armar la foto.
  2. **"El grano portal"** (foto 2 → foto 3): un grano grande entra girando, rebota y se queda al centro; se abre por su
     ranura como una puerta y por la abertura aparece la foto 3, que crece hasta llenar el marco; mientras, saltan granos
     pequeños que chocan entre sí.

## Metas

- Fotos del local **grandes** (dominan la pantalla) y nítidas en reposo.
- Dos transiciones con granos **fotográficos** (física real de cuerpos rígidos: chocan entre sí, rebotan, sombras,
  desenfoque de movimiento), que sorprendan y se sientan de anuncio.
- Mismo lenguaje que los banners: escenario sticky guiado por el scroll, sin bloqueo del scroll.

## No metas

- No cambian los banners, las demás secciones de la home ni las otras páginas.
- No cambian los textos de la sección (título, párrafo y "Leer sobre nosotros").
- Sin gasto en el estudio (Atelier): las fotos tienen personas y no se envían a modelos generativos.

## Anti-metas

- Granos de plástico o de videojuego.
- Que la home cargue más lento (el LCP de la home no puede empeorar; LCP ≤ 2,5 s y CLS ≤ 0,1 en el perfil estricto).
- Fotos degradadas en reposo (comprimidas dentro de la animación).
- Scroll "secuestrado" o que no se pueda seguir bajando a la carta.

## Enfoques (considerados en la conversación)

| | Enfoque | Gana | Pierde |
|---|---|---|---|
| **A (elegido por el dueño)** | Fotos reales en HTML + capa de granos renderizada en Blender (secuencia con transparencia) guiada por el scroll | Fotos nítidas, menos peso, cambiar una foto no obliga a re-renderizar | Los granos van delante de la foto (salvo en la transición 1, donde la foto va "dentro" de los granos durante la transición) |
| B | Todo dentro de Blender (fotos como paneles 3D, cámara entre ellos) | Lo más inmersivo | Fotos menos nítidas, casi el doble de peso, re-render por cada cambio de foto |
| C | Granos 3D en tiempo real (navegador) | Interactivo, liviano | Se ven de videojuego |

## Diseño

### Fotos (decisión de Claude, el dueño puede cambiarlas)

1. `cafe6` — mesas con portátil bajo el letrero NY en metal (trabajar).
2. `cafe2` — los arcos de la pared negra con murales de letreros de Nueva York y plantas colgantes (el lugar).
3. `cafe5` — bebida fría con el logo de NY Workcafe sobre una mesa negra (el café).

Se usan los archivos existentes de `assets/img/v2/` (640/1280/1920). `cafe3` deja de mostrarse en la home.

### Recorrido (scroll)

La sección se vuelve un escenario sticky de una pantalla; el recorrido total es ≈ 4–5 pantallas de scroll:
foto 1 quieta (con el texto) → transición 1 → foto 2 quieta → transición 2 → foto 3 quieta → la sección se suelta y
sigue "La carta". El fotograma depende de la posición real del scroll (leída en rAF), con tramos y pausas en las fotos
quietas, igual que los banners. Funciona con o sin Lenis; al subir todo va hacia atrás (los granos rearman la foto 1).

### Composición (revisada por el dueño el 2026-12-05 tras ver el animatic)

El dueño: **las imágenes de todo el ancho de la página, con bordes armoniosos con el diseño, que parezcan parte de la
página, sin que se vean bordes ni falta de diseño o de sincronía.** Por eso no hay marco ni esquinas:

- **A sangre**: el escenario sticky ocupa toda la pantalla bajo el header (como los banners, `100svh − header`) y cada
  foto la cubre entera (`object-fit: cover` con un punto de foco por foto y encuadre). Los granos usan toda la pantalla
  y salen por los bordes de la pantalla, no de un marco.
- **Costuras con la página**: la sección nace del crema de los banners (`#f1e2d0`) y termina en el carbón de "La carta"
  (`--c-carbon`). Al inicio de la sección, un degradado crema → transparente que sube con el scroll (no es sticky) hace
  que la foto 1 "salga" del crema del banner 04; al final, un degradado transparente → carbón hace que la foto 3 se
  funda con la carta. En reposo dentro de la sección no hay ningún velo de borde.
- **Texto sobre la foto**: en escritorio a la izquierda sobre un velo oscuro suave (degradado desde el borde izquierdo,
  sin caja), texto crema; en celular abajo sobre un degradado oscuro desde el borde inferior. Contraste AA medido contra
  el píxel más claro detrás. El texto queda quieto todo el recorrido; los granos pasan por detrás del velo o lo cruzan
  sin dejar granos quietos encima del texto.
- **Indicador**: 3 puntos crema sobre la foto, abajo, `aria-hidden`.
- **Encuadres**: escritorio 16:9 (como los banners) y celular 2:3 vertical, con la misma regla de división; la foto y el
  canvas cubren el escenario con el mismo `cover` y el mismo punto de foco, así los píxeles del render y los de la `<img>`
  coinciden en cualquier tamaño. El recorte de la foto en Blender (transición 1) es exactamente el de la página.

### Transición 1 — "la foto se vuelve granos"

En Blender: la foto 1 se proyecta (desde la cámara, con el mismo recorte del marco) sobre un mosaico de ≈ 200–400 granos
que cubren el marco; un grano entra y golpea; desde el punto de impacto se activa una onda de cuerpos rígidos: los granos
se voltean (cara tostada), chocan entre sí y caen fuera del marco o se apilan abajo. La secuencia lleva canal alfa; la
foto 2 real (`<img>`) está debajo y se descubre. En la primera imagen de la transición, el mosaico debe coincidir con la
foto 1 de la página (sin salto visible al pasar de la `<img>` al canvas).

### Transición 2 — "el grano portal"

Un grano grande entra girando, rebota y se queda al centro del marco; se abre por su ranura en dos mitades; por la
abertura se ve la foto 3 real, que crece hasta llenar el marco; saltan granos pequeños que chocan entre sí. La foto 3 se
descubre con una máscara en la página (p. ej. `clip-path`) cuya forma por fotograma sale de Blender (la abertura
proyectada a pantalla, exportada en el manifest), para que la abertura del grano y la foto coincidan.

### Granos

Grano de café arábica tostado realista: forma ovalada con la ranura central, superficie con brillo aceitoso y rugosidad
variable, variación de tono y tamaño entre granos; física de cuerpos rígidos (masa, rebote, fricción); desenfoque de
movimiento; sombras suaves sobre la foto/fondo (shadow catcher con alfa). Calidad "muy real" como los banners: nada de
plástico.

### Carga y peso

- Presupuesto de la capa de granos (las dos transiciones, todo el recorrido): **≤ 2 MB escritorio y ≤ 1,5 MB celular**.
- Nada de esta sección se descarga hasta que la sección se acerca (≈ 1–1,5 pantallas antes); el LCP de la home (el
  fotograma 0 de los banners) no cambia.
- Mientras falta un fotograma: se dibuja el más cercano ya cargado o, si no hay ninguno, se ve la foto quieta que toca
  (nunca un hueco). Lecciones de los banners que valen aquí: dar por cargado tras `decode()`, comprobar que el primer
  dibujo sobre un lienzo limpio pintó, medir contra el escenario (svh) y no contra `innerHeight`, ventana de memoria
  acotada en móviles, reintento de fotogramas fallidos.

### Sin movimiento / sin JS

Con reduced motion o sin JS: sin escenario ni granos; las 3 fotos grandes en la página (apiladas o en una cuadrícula
amplia) con el texto, sin descargar la secuencia.

### Accesibilidad

Las fotos son `<img>` con su `alt` actual; la capa de granos es un `<canvas aria-hidden>`; el texto y el enlace son HTML
reales con foco visible; contraste AA del texto (no queda bajo los granos en reposo).

### Producción (Blender, US$ 0)

Una escena nueva en `tools/blender/` (reutilizando luces/cámara/criterios de `banners.py`): grano modelado, mosaico con
la foto proyectada (transición 1), grano portal (transición 2), granos pequeños; render por encuadre (escritorio y
celular), un proceso por fotograma (Metal), exportación WebP con alfa y un manifest (fotogramas, tramos, fijos y la
máscara de la abertura por fotograma).

### Puntos de control del dueño

1. **Animatic** (render rápido de las dos transiciones, escritorio) antes de los renders finales.
2. **Secuencia final** (video de revisión sobre las fotos reales) antes de integrarla.
3. **Home en local** (escritorio y celular) antes de integrar a main.

## Decisiones de Claude tras la revisión del constructor

- **Encuadres** (actualizado 2026-12-05, a sangre): dos, con la misma regla que los banners: `(min-width: 48rem) and
  (min-aspect-ratio: 1/1)` → escritorio 16:9, todo lo demás → celular 2:3. Foto y canvas cubren el escenario entero con
  el mismo `cover` y punto de foco. Cada encuadre es un render propio (no un recorte del otro).
- **Transición 1 y la foto 1**: durante la transición el canvas va encima de la foto. Su primer fotograma reproduce la
  foto 1 con el mismo recorte (las caras de los granos llevan la foto con emisión dominante y la transformación de color
  "Standard", para que el color coincida con la `<img>`); los fotogramas son opacos donde hay granos y transparentes
  donde ya cayeron, y debajo está la foto 2 real. Una prueba compara el primer fotograma con la foto de la página (sin
  salto visible).
- **Presupuesto**: cuenta solo la capa de granos (las fotos siguen como hoy, con su `srcset`; el marco más grande puede
  pedir la de 1920 en escritorio). Es un objetivo firme: si no cabe con buena calidad, se reporta con muestras antes de
  integrar (como con los banners). Orientativo: ≈ 40–60 fotogramas por transición y encuadre.
- **Máscara del portal**: la abertura del grano se exporta por fotograma como una forma de lente (dos arcos: centro,
  ancho, alto, giro) y la escala/posición de la foto 3, todo en el manifest; la página la aplica con `clip-path`. Sin
  imágenes de máscara.
- **Texto**: queda quieto sobre la foto durante todo el recorrido (izquierda en escritorio, abajo en celular, sobre su
  velo oscuro), sin fundidos entre fotos; conserva su entrada (`data-reveal`). Las fotos pierden el `data-parallax`. El
  indicador de 3 puntos es solo visual (`aria-hidden`), no se puede pulsar.
- **Peso a sangre**: la transición 1 a pantalla completa es la parte más pesada (fotogramas casi opacos con la foto en
  los granos). Antes del impacto la página muestra la `<img>` y el canvas empieza en el impacto; si aun así no cabe en
  2 MB / 1,5 MB con buena calidad, se reporta con muestras al dueño antes de integrar.
- **Motor**: un archivo nuevo `assets/js/granos.js` que aplica las lecciones de `banners.js`; `banners.js` y sus pruebas
  no cambian (si se extrae algo común, sus pruebas deben pasar sin tocarlas).
- **Render**: un render por encuadre de cada transición, un proceso por fotograma; tiempo de render local aceptable
  (del orden de horas, como los banners). Granos del mosaico: los que permitan ≤ ~3 min por fotograma final en el M3.
- **Puntos de control**: cada uno es una parada (no se sigue sin la aprobación del dueño).

## Queda al constructor

Número de fotogramas por transición, proporción exacta de los marcos y puntos de foco, número de granos del mosaico,
técnica del alfa/sombras, forma de exportar la máscara del portal, si se generaliza el motor de `banners.js` o se crea
uno nuevo (`granos.js`), y la maqueta exacta sin movimiento — dentro de los presupuestos de arriba.

## Revisión 2026-12-11: más despacio y un portal más natural (aprobada por el dueño)

El dueño: "que el efecto de los granos de café en las imágenes … pasen un poco más despacio, la inmersión se vea más
natural y real cuando la imagen sale del grano de café".

- **Más despacio**: las dos transiciones con ~60 % más de scroll (tramos `[0.5, 1.3, 0.4, 1.35, 0.6]`, eran
  `[0.5, 0.8, 0.3, 0.8, 0.6]`); la sección pasa de ~3 a ~4,15 pantallas de recorrido; lo de antes de la sección no cambia.
- **Portal natural (T2)**: la abertura es una máscara de borde suave (lentes concéntricas en un SVG, la del medio es la
  del manifest; unos px de difuminado a cada lado) en vez de un `clip-path` duro; mientras se abre, la foto 3 sale de
  dentro del grano: algo más cerca (escala extra 1,10), más oscura (brillo 0,75) y un poco desenfocada (2,5 px), con un
  borde de luz cálida que sigue la lente; todo con una curva suave (lento, acelera, se posa) que termina cuando la lente
  cubre la caja: desde ahí, y en el reposo de la foto 3, nada de esto queda (la costura con la foto 3 sigue exacta).
- Sin cambios: reduced motion, sin JS, pantallas bajas, la carga y las lecciones de los banners.
