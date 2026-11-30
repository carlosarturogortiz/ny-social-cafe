# Latte frío inmersivo — diseño

Fecha: 2026-11-30 · Página: `ny-workcafe/index.html` (sección `hook`) · Referencia del dueño: vídeo "Velvet" (`~/Downloads/SaveClip.App_AQOI…mp4`, 10 s, 720×1280)

## Intención y porqué

El dueño no ve en la home el nivel de inmersión que quiere. Su referencia es una página de café
donde **un solo objeto 3D cuenta una historia continua con el scroll**: un latte helado se
inclina, el café cae y se vuelve una cinta en espiral con leche, hielo y caramelo, cae en un vaso
de marca con salpicadura y termina en tres vasos alineados. El objeto queda fijo en el centro
mientras pasan titulares grandes numerados (01, 02, 03). Fondo crema claro, render tipo CGI,
producto siempre protagonista.

Hoy la inmersión está solo en el hero (la cámara entra al local) y el resto de la home vuelve a
foto + texto. El dueño eligió:

- **A**: una bebida insignia como protagonista de la home, **reemplazando el hero actual**.
- Bebida: **Latte Frío** (carta: "Suave y sedoso sobre hielo", P $7.500 · M $8.500 · G $10.500;
  G = 16 oz).
- Producción: **Blender + estudio** (Blender para el vaso real, el hielo, los granos y los
  fotogramas clave; el estudio para animar los líquidos entre esos fotogramas).

## Objetivos

1. Al abrir la home, el Latte Frío en el vaso real de NY Workcafe ocupa la pantalla y, con el
   scroll, se transforma en 3 pasos sin cortes, con un titular grande por paso.
2. El vaso, el sticker redondo "NY Workcafe" y la bebida son los reales (referencia:
   `assets/img/cafe5.webp` — vaso transparente con sticker redondo y pitillo verde — y
   `assets/img/v2/bebidas-frias-*.webp`).
3. Cierra en la acción: ver la carta / pedir por WhatsApp, con los tres tamaños y precios reales.
4. Rinde: LCP ≤ 2,5 s en móvil (perfil estricto ya usado), sin parpadeos, con reduced motion.

## No-objetivos

- No se cambian el resto de secciones de la home (introduce, offer, ritual, space, private,
  invite), las demás páginas, precios, nombres ni mensajes de WhatsApp.
- No se inventan productos, vasos, logos ni ingredientes: no hay caramelo en la carta del Latte
  Frío, así que no hay cubos de caramelo (en la referencia sí).
- No hay 3D en tiempo real (Three.js/WebGL): el 3D se renderiza en Blender y se reproduce como
  secuencia de fotogramas; la web sigue sin build.

## Anti-objetivos

- Un vaso, sticker o logo distinto del real, o un producto que no se sirve.
- Líquidos que se ven de plástico o "IA" (deformaciones, logo que muta entre clips).
- Que la historia se sienta como tres vídeos pegados (saltos de cámara, de luz o de tamaño).
- Peso que rompa el LCP o que en móvil gaste datos sin necesidad.

## Enfoques considerados (producción)

| | Enfoque | Gana | Pierde |
|---|---|---|---|
| **1 (elegido por el dueño)** | Blender modela vaso, sticker, hielo y granos y renderiza los fotogramas clave; el estudio (Kling 3.0 primer/último fotograma) anima los líquidos entre ellos | Control del vaso y el logo + líquidos creíbles; coste moderado | Hay que cuidar la continuidad entre clips |
| 2 | Solo Blender (simulación de fluidos) | Control total, sin coste de IA | Líquidos realistas exigen mucho ajuste y horas de render; alto riesgo de verse falso |
| 3 | Solo estudio | Rápido y barato | El vaso y el logo cambian entre clips (ya pasó con el croissant) |

## La historia (3 pasos, objeto fijo al centro)

| Paso | Imagen | Titular (copy final del builder, solo hechos) |
|---|---|---|
| 01 | Vaso real vacío con hielo; empieza a caer el espresso | Ej.: "Empieza con hielo." |
| 02 | El espresso se encuentra con la leche y forma una cinta en espiral; hielo y granos de café flotan alrededor | Ej.: "Café y leche, sin prisa." |
| 03 | Todo se asienta en el vaso terminado, en capas; aparecen los tres tamaños P · M · G con $7.500 · $8.500 · $10.500 y el CTA | "Latte Frío. Suave y sedoso sobre hielo." + Ver la carta / Pedir por WhatsApp |

- Fondo crema claro (`--c-crema` / `--c-lienzo`) en toda la sección; texto en tinta; oro solo
  de acento. El header sobre esta sección pasa a su variante clara.
- Titulares grandes en Instrument Serif, numeración 01/02/03 discreta, un CTA al final. El h1
  de la página sigue siendo "Café estilo *Nueva York* en el centro de Manizales" (aprobado), en
  el paso 01.
- El scroll avanza el objeto (pin + scrub); los titulares entran y salen por paso.

## Producción

### Blender (fotogramas clave)

- Escena: fondo crema infinito, luz de estudio suave (una principal y relleno), cámara fija con
  leve dolly entre pasos.
- Vaso PET transparente con el sticker redondo NY Workcafe (de `assets/img/logo-400.png`),
  pitillo verde como en `cafe5`. Hielo en cubos con material de vidrio/hielo; granos de café.
- Renders (Cycles o EEVEE, 1920×1080 y recorte vertical 1080×1920): **K1** vaso con hielo y
  chorro de espresso empezando · **K2** cinta café/leche en espiral con hielo y granos alrededor ·
  **K3** latte terminado en capas · **K4** los tres tamaños P/M/G alineados.
- **Punto de control 1**: el dueño aprueba K1–K4 antes de gastar en vídeo.

### Estudio (líquidos entre fotogramas)

- `kling-3.0` con `--first-frame` / `--last-frame`: clips K1→K2, K2→K3, K3→K4, 5 s c/u, 16:9;
  prompt que fija "mismo vaso, mismo sticker, sin objetos nuevos".
- Revisión de fidelidad como en la Tarea 6 (fotogramas a 0/2/4/5 s): vaso y sticker intactos,
  sin objetos inventados, sin saltos de luz. Máximo 3 intentos por clip.
- Gasto: sub-tope **US$ 6** para esta parte (quedan US$ 10,59 del tope de US$ 15). `--estimate`
  antes de cada clip; guardas de `realzar.py`.
- **Punto de control 2**: el dueño aprueba los clips.

### Exportación

- Secuencia por paso (`assets/img/latte-seq/s1/`, `s2/`, `s3/`), `webp`, ≈ 1600 px; total ≤ 6 MB,
  con el paso 1 primero (≤ 1,5 MB) y el resto después de `load`.
- Póster = primer fotograma de K1 (LCP).
- Móvil y tablets táctiles: los tres clips concatenados en un MP4 vertical (recorte centrado del
  16:9; el vaso está al centro) en bucle, ≤ 2 MB, con póster; los titulares pasan como texto
  normal debajo.
- Reduced motion: póster de K3 (latte terminado) + los tres textos.

## Web

- `index.html`: la sección `hook` se reemplaza por la historia del latte (mismo `data-section`,
  misma posición), con el mismo h1. El hero actual (cámara entrando al local) y su secuencia
  `hero-seq/` salen de la home; los archivos se borran del sitio (quedan en git).
- `hero-sequence.js` se generaliza a varios segmentos (o se crea `latte-sequence.js`) manteniendo
  sus contratos: solo en modo `full`, después de `NYWMotion.ready`, póster hasta el primer
  fotograma, cross-fade entre fotogramas, `inert` del texto que sale de pantalla.
- Pruebas: orden de secciones intacto; los tres pasos con su titular; precios del paso 03
  iguales a la carta (`catalogo.json`); póster mientras cargan los fotogramas; móvil con vídeo;
  reduced motion solo póster + textos; LCP medido con el perfil estricto.

## Restricciones heredadas

Todo lo del spec `2026-11-28-rediseno-inmersivo-design.md` sigue vigente (sin build, sin
recursos externos, carta y WhatsApp intactos, AA, reduced motion, tope de gasto, fotos de
personas nunca a un modelo, commits con trailer). Las reglas de `design-taste-frontend` que este
sitio no sigue siguen siendo las de la tabla de excepciones de ese spec.

## Decisiones tras la revisión del builder

- **Origen del espresso y el vaso en el paso 02** *(decisión de Claude)*: el vaso no se mueve ni
  se inclina; el espresso entra desde arriba, fuera de cuadro (sin dibujar taza, máquina ni
  portafiltro, para no inventar objetos). En el paso 02 la cinta café/leche gira **alrededor y
  dentro** del mismo vaso, con hielo y granos flotando cerca; en el paso 03 se asienta en capas
  dentro de ese vaso.
- **Logo del sticker** *(decisión de Claude)*: se usa `assets/img/logo.png` (5380×3930), no la
  versión de 400 px.
- **Si Kling no lo logra dentro de US$ 6** *(decisión de Claude)*: se para y se pregunta al
  dueño antes de gastar más. Mientras tanto la web queda con un plan B sin coste: los cuatro
  fotogramas de Blender con transición cruzada (cross-fade) entre pasos.
- **Puntos de control** *(proceso)*: los aprueba el dueño en el chat. La web se construye en
  paralelo con fotogramas provisionales (los renders de Blender), para no bloquear la
  integración; los clips reemplazan esos fotogramas al aprobarse.
- **Herramientas**: el estudio y su CLI están en `~/Desktop/Carlos Mac/contenido`; `realzar.py`,
  `lotes.json` y `gasto.json` en `tools/media/`; la revisión de fidelidad sigue el método de la
  Tarea 6 (franjas de fotogramas a 0/2/4/5 s).
- **Tamaños P / M / G** *(dueño)*: es el mismo vaso en tres tamaños. Se modela un solo diseño
  de vaso (mismo sticker, mismo pitillo) escalado a tres alturas. Solo se conoce G = 16 oz; P y
  M se dibujan más bajos en proporción y en la web solo llevan su letra y su precio, sin onzas
  inventadas.

## Lo que se deja al builder

Copy final de los titulares (con hechos reales), encuadre y luz exactos en Blender, número de
fotogramas por paso dentro del presupuesto, la variante clara del header y el detalle del
layout de los textos alrededor del objeto.
