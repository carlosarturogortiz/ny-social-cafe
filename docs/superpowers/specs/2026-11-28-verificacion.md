# Verificación final: rediseño inmersivo NY Workcafe

Fecha: 2026-11-29. Rama `rediseno-inmersivo`.

## 1. Pruebas automáticas

| Comando | Resultado |
|---|---|
| `npx playwright test` (escritorio, movil, tablet) | 252 pasan, 18 omitidas (ver los motivos por proyecto abajo), 0 fallos |
| `npx playwright test --project webkit` | 83 pasan, 7 omitidas, 0 fallos |
| `python3 -m unittest tools/media/test_realzar.py` | 16 pasan |
| Tras la revisión final (2026-11-29): `npx playwright test` | 263 pasan, 22 omitidas, 0 fallos |
| Tras la revisión final: `npx playwright test --project webkit` | 87 pasan, 8 omitidas, 0 fallos |
| Tras la revisión final: `python3 -m unittest tools/media/test_realzar.py` | 22 pasan |
| Tras el pulido final (2026-11-30): `npx playwright test` | 474 pasan, 36 omitidas, 0 fallos |
| Tras el pulido final: `npx playwright test --project webkit` | 159 pasan, 11 omitidas, 0 fallos |
| Tras el pulido final: `python3 -m unittest tools/media/test_realzar.py` | 27 pasan |
| Historia del latte, verificación final (2026-11-30): `npx playwright test` | 499 pasan, 68 omitidas, 0 fallos |
| Historia del latte, verificación final: `npx playwright test --project webkit` | 176 pasan, 13 omitidas, 0 fallos |
| Historia del latte, verificación final: `python3 -m unittest tools/media/test_realzar.py` | 29 pasan |

Pruebas omitidas (2026-11-30), por motivo y proyecto. Cada omisión es una prueba que no aplica a ese tamaño o modo, no un fallo escondido:

| Motivo (texto de `test.skip`) | Proyectos donde se omite |
|---|---|
| Carta sin filtros (Bebidas saludables y Sodas no tienen chips): "los filtros siguen el orden de la lista" | escritorio 2, movil 2, tablet 2, webkit 2 |
| "se comprueba a 390 px": grupo flotante (3 pruebas) y vídeo móvil del hero | escritorio 4, tablet 4, webkit 4 |
| Menú lateral solo en móvil (2 pruebas) | escritorio 2, tablet 2, webkit 2 |
| "a 390 px el modo es mobile": Lenis, parallax, Lenis parado con el carrito | movil 3 |
| "el modo mobile se da por debajo de 768 px": pruebas del modo mobile | escritorio 2, tablet 2, webkit 2 |
| "la tablet táctil se emula sobre el proyecto tablet" | escritorio 1, movil 1, webkit 1 |
| Menú "Carta" del header (4 pruebas) y botón del carrito del header: en móvil están en el menú lateral | movil 5 |
| Hero: scrub, póster de la secuencia, fundido del texto (a 390 px el hero es un vídeo) | movil 3 |
| Hero tipográfico en dos columnas (en móvil va en una) | movil 1 |

El registro del pulido está en `2026-11-30-pulido-final.md`.

En la primera pasada de webkit fallaban 2 pruebas de foco por teclado (`fundacion: el foco con teclado se ve`, `home: CTA alcanzable con teclado`): Safari de macOS no enfoca enlaces con Tab. Se corrigieron las pruebas (Alt+Tab en webkit); el sitio no tenía el fallo.

## 2. web-design-guidelines (HTML/CSS/JS de `ny-workcafe/`)

Corregido:
- Sin enlace para saltar al contenido: añadido "Saltar al contenido" (primer elemento del header, visible al enfocar) en las 12 páginas.
- Respuestas de FAQ ocultas sin JS: ahora solo se ocultan si JS añade `js-faq` a `<html>`.
- Anclas `#` de motion.js: ahora mueven el foco al destino, ignoran clics con modificador, botón no principal y `target` distinto de `_self`.
- Sin `<meta name="theme-color">`: añadido (`#f7f2ec`).
- Sin `touch-action: manipulation`: añadido a `a, button, summary`.
- `logo.png` (5380x3930, 513 KB) cargado en header, footer y favicon a 66-99 px: se usa `assets/img/logo-400.png` (300 px, 55 KB). El original se conserva para el JSON-LD.

Sin hallazgos (cumple): `transition: all` (0), `outline: none` sin sustituto (solo `:focus:not(:focus-visible)`), `user-scalable` (0), imágenes sin `width`/`height` (0), imágenes sin `alt` (0), iconos decorativos con `aria-hidden`, regiones `aria-live` en precios, `prefers-reduced-motion` en tokens y estilos, `overscroll-behavior: contain` en cajón y menú, `env(safe-area-inset-*)`, `text-wrap: balance/pretty`, `tabular-nums` en precios, formulario de brunch con `label`, `autocomplete`, `type` e `inputmode`.

Excepciones aceptadas (con motivo):
- Hay un `onclick` en línea en el botón del carrito del header (`components.js`): es un `<button>`, no navegación; funciona y se prueba.
- El movimiento autoplay del hero móvil (vídeo en bucle) se detiene con `prefers-reduced-motion` (solo póster) y está en la tabla de excepciones del spec.
- Títulos en mayúscula inicial de frase (español), no Title Case: es la norma del idioma.
- Mensajes de error de formulario: el formulario usa validación nativa del navegador; no se añadió validación propia.

### 2a. Revisión de la historia del latte (2026-11-30): `index.html`, `latte-sequence.js`, `styles.css`

Corregido:
- El vídeo en bucle del hook en móvil (15 s) no se podía parar (WCAG 2.2.2; también `design-taste-frontend`: "loop over 5 s with no pause button"): botón `.latte-pausa` (Pausar / Reproducir la animación, iconos Lucide `pause`/`play` añadidos al sprite); el scroll no deshace la pausa.
- `theme-color` de la home `#f7f2ec` → `#ecdfcc` (`--c-latte`, el fondo de arriba de la home).
- CTA del paso 3 invisibles e inalcanzables con teclado hasta `data-final`: ahora son tabulables desde el inicio del paso 3 y el foco lleva la historia a su final.
- Contraste del h1 y del texto del paso 2 con granos, hielo y chorro detrás (mínimo 1:1 en algunos píxeles): velo crema difuminado en el lienzo detrás de la columna de texto; AA en todo el recorrido (test por píxeles).

Sin hallazgos: `transition: all`, `outline: none` sin sustituto, imágenes sin `width`/`height`/`alt`, `aria-hidden` en lienzo, vídeo e iconos, sin lecturas de layout por fotograma (`getBoundingClientRect` solo al medir en `size()`), `prefers-reduced-motion` (sin vídeo ni secuencia), `tabular-nums` en precios e indicador.

Excepciones (con motivo): scroll fijado con Lenis y vídeo en bucle (tabla de excepciones del spec); títulos en mayúscula de frase (español); precios escritos en el HTML (`$7.500`), no con `Intl.NumberFormat` (son contenido fijo, comparado con la carta en los tests); sin `translate="no"` en la marca (convención de todo el sitio, fuera del alcance).

## 2b. design-taste-frontend (copy, fotos, tarjetas, secciones)

- `copy-lint.mjs` sobre las 12 páginas: 0 FAIL, 0 WARN. Un INFO: el encabezado de nosotros "Inspirados en Nueva York. Hechos para Manizales." es de dos fragmentos; se deja porque es el lema de la marca (decisión del dueño si quiere cambiarlo).
- Textos corregidos por lo que dicen del producto: bebidas-frías ya no sugiere que todas las tallas son de 16 oz ("G = Grande (16 oz)", como el sitio viejo); `alt` del wrap de frutas ya no afirma salsa de chocolate; `alt` de la fila XL de bebidas calientes es neutro ("Vaso de 24 oz frente al letrero NY").
- El revisor `consistency.mjs` completo no se ejecutó: es lento y marca como fallos justo las excepciones del spec (hero fijado, vídeo, grupo flotante fijo).

## 3. Lighthouse y métricas en móvil (390x844, Slow 4G, CPU 4x)

`lighthouse_audit` (chrome-devtools, móvil, navegación) no incluye la categoría Rendimiento en esta herramienta, así que LCP y CLS se midieron con trazas y `PerformanceObserver` (DPR 3, Slow 4G, CPU 4x), el perfil más duro posible. Servidor de desarrollo sin compresión ("sin gzip") y con compresión gzip (como en un alojamiento real).

| Página | Accesibilidad | Buenas prácticas | SEO | LCP (sin gzip) | LCP (gzip) | CLS |
|---|---|---|---|---|---|---|
| index | 100 | 100 | 100 | 2,6 a 2,7 s | 2,9 s (poster del vídeo, ruido de ±0,3 s) | 0,003 |
| bebidas-calientes | 100 | 100 | 100 | no medido | 2,1 s | 0,003 |
| brunch-privados | 100 | 100 | 100 | 3,6 s (antes de ajustar el logo) | 3,1 s | 0,003 |

Cambios por rendimiento:
- Logo de 513 KB a 55 KB (compartía ancho de banda con la imagen LCP).
- Precarga de la fuente itálica en la home: CLS de 0,08 (en el límite) a 0,003.

### 3b. Revisión final (2026-11-29): GSAP/Lenis después del `load`

Cambios: los tres `<script>` de `assets/vendor/` salen de las 12 páginas; `motion.js` fija el modo al instante y pide GSAP, ScrollTrigger y (solo en full) Lenis después del evento `load`; en reduced no pide nada. Logo del header y footer en WebP (55 KB a 22 KB). Variante `-960.webp` en los heroes de las cartas y de brunch privados (con DPR 3 el navegador sigue eligiendo la de 1280; la de 960 ayuda en móviles de DPR 2).

Medición: script de Playwright con CDP (`Network.emulateNetworkConditions` latencia 150 ms, 1,44 Mbit/s; `Emulation.setCPUThrottlingRate` 4; 390x844, DPR 3, caché desactivada), 3 cargas por página, mediana. "gzip" = servidor con compresión gzip; "sin gzip" = `http-server`. Los números absolutos difieren de la tabla de arriba (otra sesión, otra carga de la máquina); lo que cuenta es la comparación en la misma sesión.

| Página | LCP antes (gzip) | LCP después (gzip) | LCP antes (sin gzip) | LCP después (sin gzip) | Caída de opacidad del h1 antes / después |
|---|---|---|---|---|---|
| index | 0,76 s (712/764/2248 ms, ruidoso) | 0,88 s (h1) | 2,45 s (póster) | 2,13 s (póster) | 1 / 0 |
| brunch-privados | 2,08 s | 1,62 s | 2,88 s | 2,05 s | 1 / 0 |
| bebidas-calientes | 1,42 s | 1,30 s | 1,55 s | 1,44 s | 1 / 0 |

Con este perfil las tres páginas quedan por debajo de 2,5 s también sin gzip. En el index con gzip el último candidato LCP es el h1 (el póster, muy comprimido, no cuenta para Chrome en esa carga); antes salía el vídeo o el póster según la carga, de ahí el ruido.

Parpadeo: antes, todos los `[data-reveal]` del primer pantallazo se pintaban visibles, motion.js los ocultaba al poner `js-motion` y luego volvían a aparecer (la opacidad del h1 bajaba de 1 a 0). Ahora lo que ya está en pantalla cuando arranca motion.js no se oculta (`.is-shown`) y la entrada del hero de la home es CSS desde el primer pintado. Prueba: `motion.spec` "el h1 no parpadea".

### 3d. Home con la secuencia final del latte (2026-11-30)

Cambio: el plan B (4 fotogramas clave fundidos) se reemplaza por los tres clips aprobados del estudio: `assets/img/latte-seq/s1` (60 fotogramas, 12 fps), `s2` (120, 24 fps), `s3` (61, 12 fps), webp 1600×900 calidad 78; 5 375 132 bytes en total, `s1` 1 324 110. Móvil y tabletas táctiles: `assets/video/latte-movil.mp4` (1024×896, h264, 15 s, 1 239 848 bytes, faststart, sin audio). El vídeo y la secuencia solo se piden después del `load`.

Medición: `tools/medicion/lcp.mjs` (Playwright + CDP, latencia 150 ms, 1,44 Mbit/s, CPU 4×, caché desactivada; perfil exacto en `tools/medicion/README.md`), 3 cargas, mediana; espera tras el `load` para que el CLS incluya el arranque del vídeo o de la secuencia (las cifras de abajo se midieron esperando 5 s; el script espera 6 s).

| Perfil | LCP (sin gzip) | LCP (gzip) | CLS | Elemento LCP |
|---|---|---|---|---|
| Móvil 390×844, DPR 3 | 1,16 s | 1,16 s | 0,003 | póster `k1-v-1080.webp` |
| Escritorio 1440×900 (referencia) | no medido | 2,99 s | 0,11 (igual antes del cambio: 0,108) | póster `k1-1600.webp` |

En escritorio el CLS de 0,11 ya estaba con el plan B (mismo perfil, misma sesión): viene del pin del hook, no de la secuencia.

Verificación final (2026-11-30, mismo perfil; `FUENTES=1 node tools/medicion/lcp.mjs` lista los elementos de cada desplazamiento). Las fuentes del 0,11 no eran el pin (llega tras el `load` y lo que mueve queda fuera de pantalla) sino el primer pintado: el header se inyecta al final del body (el hook bajaba 73 px) y `data-motion` lo ponía `motion.js`, también al final (el hook cambiaba de la maqueta apilada a la fijada). Arreglo: el modo se fija con un script en línea en el `<head>` (misma regla que `motion.js`) y el sitio del header queda reservado (`#header-placeholder:empty`). Test: con `icons.js` frenado, el escenario y el h1 están en el mismo sitio en el primer pintado y tras la secuencia.

| Perfil (gzip) | LCP (mediana de 3) | CLS (máx. de 3) | Elemento LCP |
|---|---|---|---|
| Móvil 390×844, DPR 3 | 1,14 s (antes 1,16 s) | 0,003 (antes 0,003) | póster `k1-v-1080.webp` |
| Escritorio 1440×900 | 3,03 s (antes 2,99 s) | 0,019 (antes 0,11) | póster `k1-1600.webp` |

El resto del CLS de escritorio (≤ 0,019) es el cambio de fuente del texto del paso 1.

## 3c. Desviaciones del spec aceptadas

- Formulario de brunch privados: etiquetas normales encima de cada campo, sin floating labels.
- Sección del espacio (home): foto fija, sin vídeo en bucle.
- Orden de entrada en los bloques "split": título → texto → CTA → imagen (el spec decía titular → subtítulo → imagen → CTA).
- Vídeo móvil del latte en 8:7 (1024×896), no 9:16: es la proporción del hueco del hook en móvil y tableta (390×343, 820×708). Su encuadre se abre en el clip 3 para que los tres vasos queden enteros; arriba y abajo se completa con el fondo limpio del último fotograma, fundido 40 px.
- Sin `assets/img/latte/poster-{960,1600,1920}.webp`: serían copias exactas de `k1-*.webp` (K1 es el primer fotograma de la secuencia), que siguen siendo el póster y el LCP.
- Tablets y cualquier pantalla táctil sin hover (`(hover: none) and (pointer: coarse)`) usan el modo mobile: vídeo en bucle en el hero en vez de decodificar 48 fotogramas, sin Lenis ni parallax. El modo full queda para >= 768 px con puntero fino.

## 4. SEO sin cambios

`diff ny-workcafe/sitemap.xml ny-workcafe-respaldo-2026-11-28/sitemap.xml` y `robots.txt`: sin diferencias.

## 5. Capturas para el dueño

`/private/tmp/claude-501/-Users-dawood-Downloads-Dise-ador/b270ed4e-c8ba-4f02-85c3-308e3f637f6d/scratchpad/final/`: home y bebidas calientes a 1440 y 390 (página completa con movimiento reducido), más capturas del hero con movimiento y tras hacer scroll.

Historia del latte (2026-11-30): `/private/tmp/claude-501/-Users-dawood-Downloads-Dise-ador/b270ed4e-c8ba-4f02-85c3-308e3f637f6d/scratchpad/latte-entrega/`: `1440-scroll.webm` (scroll completo, 19 s), `1440-paso1/2/3.png`, `390-hook.png`, `390-hook-tres-vasos.png`, `390-video.webm`, `1440-reduced.png`, `390-reduced.png`.

## 6. Para el dueño (no se tocó)

- Lema de nosotros en dos fragmentos (ver 2b).
- `tasks/todo.md` describe el carrito antiguo y está desactualizado; no se reescribió.

## 7. Ola final de arreglos (2026-12-02)

Revisión final de la rama `latte-inmersivo`. Cambios:

1. **Pantallas táctiles apaisadas** (iPad 1180×820, 1024×768, móvil girado 844×390): estaban en modo `mobile` pero recibían la maqueta de escritorio (texto sobre el vídeo ampliado con `cover`, pausa bajo el grupo de WhatsApp y carrito). El bloque apaisado del `<style>` de `index.html` ahora excluye `(hover: none) and (pointer: coarse)`; esas pantallas siguen la maqueta apilada de móvil, con el medio en `object-fit: contain` (el vídeo 8:7 y el póster 16:9 se ven enteros sobre el mismo crema, `--media-h: min(88vw, 72svh)`) y los pasos con su imagen 16:9. El botón de pausa pasa de abajo a arriba a la derecha del medio, fuera del alcance del grupo fijo. Limitación: los bordes del vídeo se distinguen apenas del crema de la página.
2. **Tecnología asistiva**: los pasos 2 y 3 quedan `inert` en la secuencia, así que el nombre y los precios del Latte Frío no llegaban a Tab ni a lectores. Un resumen `.sr-only` (`[data-latte-resumen]`) dentro del hook, sin `inert`: "Latte Frío, suave y sedoso sobre hielo: P $7.500, M $8.500, G 16 oz $10.500."
3. **Primer fotograma sin cargar**: si `f-001.webp` falla, `latte-sequence.js` deshace el pin (`ScrollTrigger.kill(true)`), ejecuta el desmontaje habitual y añade `is-estatico` (pasos apilados, todo visible, precios), como en el `catch`. Antes quedaba el póster fijado con la secuencia a medias.
4. **`headerClaro`** ya no lee layout en cada fotograma de scroll (`getBoundingClientRect` y `offsetHeight`): un `IntersectionObserver` con `rootMargin` negativo igual a la altura del header decide `.is-claro`; solo se recrea al cambiar el tamaño.
5. **Docs**: `CLAUDE.md` en presente (el vídeo móvil necesita Range); las mediciones de §3d son reproducibles con `tools/medicion/lcp.mjs` y su `README.md` (perfil exacto); desaparecen las referencias a `cls.mjs` (su función, las fuentes del CLS, es `FUENTES=1`).

Pruebas nuevas (`tests/latte.spec.js`, `tests/motion.spec.js`):

- Táctil apaisado a 1180×820, 1024×768 y 844×390 (`hasTouch`, `isMobile`): modo `mobile`, sin pin; el centro de la pausa es el botón (`elementFromPoint`); ningún texto del hook cruza la caja del vídeo; `object-fit: contain`; sin desbordamiento horizontal. Fallan con el CSS anterior.
- Resumen para lectores de pantalla: existe, con nombre y precios del catálogo, fuera de `inert` y de `aria-hidden`, en el árbol de accesibilidad (`ariaSnapshot`) y sin ocupar sitio visible.
- Sin GSAP (ruta abortada): `is-estatico`, tres pasos visibles y sin `inert`, precios visibles.
- Primer fotograma en 404: mismo resultado estático.
- Giro horizontal → vertical → horizontal: el pin se quita y se rehace, los pasos quedan sin `inert` en vertical y vuelven a `[false, true, true]`, sin errores de consola.
- `motion.spec` (tablet táctil): comprueba específicamente el vídeo móvil (`data-src`, visible, `has-video`), no "vídeo o póster".

Capturas del hook táctil apaisado: `/private/tmp/claude-501/-Users-dawood-Downloads-Dise-ador/b270ed4e-c8ba-4f02-85c3-308e3f637f6d/scratchpad/latte-fix/`.

## 8. El latte se reproduce solo (2026-12-02, rama `latte-autoplay`)

Cambio: la secuencia de 241 fotogramas con scrub se sustituye por un vídeo de 6,03 s (30 fps) que arranca con el primer gesto de scroll (`latte-autoplay.js`, estados `inicio | reproduciendo | final`). `latte-escritorio.mp4` 1600×900, 1 935 647 bytes; `latte-movil.mp4` 1024×896 (8:7, recorte animado), 774 471 bytes; pósters K1/K5 por formato. Se borran `latte-sequence.js`, `assets/img/latte-seq/`, `k*-v-*` y K2-K4.

| Medición (`node tools/medicion/lcp.mjs`, perfil estricto, 3 cargas) | LCP mediana | CLS máx. | Elemento LCP |
|---|---|---|---|
| Móvil (iPhone 13, 390×844) | 1,63 s | 0 | `latte-movil-poster.webp` |
| Escritorio 1440×900 | 1,68 s | 0 | `k1-1600.webp` |

Cada formato pide solo su MP4 (móvil: `latte-movil.mp4`; escritorio: `latte-escritorio.mp4`). Pruebas: `tests/latte.spec.js` reescrito (disparo, inercia, vídeo lento, teclado, hash o posición restaurada, pestaña oculta, reduced motion, sin JS, 404, táctil). Capturas: `/private/tmp/claude-501/-Users-dawood-Downloads-Dise-ador/b270ed4e-c8ba-4f02-85c3-308e3f637f6d/scratchpad/latte2-web/`.

### 8b. Tramo de la máquina al inicio (2026-12-03, tarea M3)

Se antepone el clip K0→K1 (máquina de espresso → vaso, 1,1 s acelerado) a los dos vídeos: 214 fotogramas, 7,13 s, `marcas` [2,5; 4,3], `duracion` 7,1. `latte-escritorio.mp4` 2,08 MB (crf 19), `latte-movil.mp4` 1,68 MB (crf 18; recorte 8:7 de 1500 px sobre la máquina que se cierra a 1234 px al llegar al vaso). El póster de inicio pasa a K0 (móvil: primer fotograma del vídeo, `latte-movil-poster.webp`).

| Medición (`node tools/medicion/lcp.mjs`, perfil estricto, 3 cargas) | LCP mediana | CLS máx. | Elemento LCP |
|---|---|---|---|
| Móvil (iPhone 13, 390×844) | 1,70 s | 0 | `latte-movil-poster.webp` |
| Escritorio 1440×900 | 1,99 s | 0 | `k0-1600.webp` |

K0 pesa más que K1 (escritorio +0,3 s). Hallazgo: con el vídeo móvil más pesado, Chrome pasó a contar el `<video>` (invisible, precargado) como LCP a los 4,5 s porque `--media-h` (`min(88vw, 42svh)`) daba una altura fraccionaria y el vídeo medía 73 px² más que el póster (que se ajusta al píxel); `.hook__media` ahora usa `round(down, var(--media-h), 1px)` (con `@supports`) y el LCP vuelve al póster.

### 8c. Verificación final del autoplay (2026-12-03, tarea 4)

Pruebas: `npx playwright test` 522 pasan (108 omitidas por proyecto), `--project webkit` 190 pasan (20 omitidas), `python3 -m unittest tools/media/test_realzar.py` 29 OK. Tras el único cambio de CSS se repitió `tests/latte.spec.js` en ambos: 58 y 35 pasan.

| Medición (`node tools/medicion/lcp.mjs`, perfil estricto, 3 cargas) | LCP mediana | CLS máx. | Elemento LCP |
|---|---|---|---|
| Móvil (iPhone 13, 390×844) | 1,69 s | 0 | `latte-movil-poster.webp` |
| Escritorio 1440×900 | 1,97 s | 0 | `k0-1600.webp` |

Revisión con `web-design-guidelines` y `design-taste-frontend` sobre el hook y `latte-autoplay.js`. Corregido: el indicador 01 02 03 pasaba ~0,5 s sobre la base oscura de la máquina; ahora lleva un halo crema (`text-shadow`) para seguir legible. Sin hallazgos en foco (`:focus-visible` global, sin `outline: none`), transiciones (propiedades listadas, ninguna `transition: all`), `prefers-reduced-motion` (estado final estático, sin vídeo), imágenes (width/height, LCP con `fetchpriority="high"` y K5 diferida), ni teclado (Esc, Espacio, flechas, Tab no queda atrapado).

Excepciones justificadas (la tabla de excepciones del spec prevalece):
- Autoplay de más de 5 s con otro contenido: el vídeo dura 7,1 s, pero va con el botón "Saltar animación" (primer elemento del hook al tabular), Esc, y un segundo gesto lo salta; con reduced motion no corre.
- El gesto de scroll secuestrado (rueda, dedo, teclas) para arrancar: solo en el primer scroll con la página arriba, con tope duro de duración + 1 s; los gestos de arrastre tienen alternativa de teclado y botón.
- `<video>` con `aria-hidden` y sin subtítulos: es decorativo y mudo; el nombre y los precios los lleva el resumen `sr-only`.
- `overscroll-behavior: none` y `touch-action: none` solo mientras dura el bloqueo (`html.latte-bloqueo`).

Capturas: `/private/tmp/claude-501/-Users-dawood-Downloads-Dise-ador/b270ed4e-c8ba-4f02-85c3-308e3f637f6d/scratchpad/latte2-entrega/` (1440.webm, 390.webm, capturas fijas y reduced-motion.png).

### 8d. Lote 10: clips y keyframes latte3 (2026-12-03)

Sustituidos `latte-escritorio.mp4` (2 133 318 B), `latte-movil.mp4` (1 680 654 B), ambos h264, faststart, sin audio, 214 fotogramas / 7,13 s (mismo calendario y aceleraciones), `latte-movil-poster.webp`, `latte-movil-final.webp` y `k0-*`/`k5-*.webp` (calidad 82). Los `k1-*.webp` no se referencian y no se tocaron. Con el nuevo clip la leche entra a ~1,8 s y los tres vasos quedan alineados a ~4,9 s, así que `marcas` pasa de [2.5, 4.3] a [2.0, 4.8] (`duracion` 7.1 igual) y los umbrales de `tests/latte.spec.js` se ajustan.

Pruebas: `npx playwright test` 522 pasan (108 omitidas), `--project webkit` 190 pasan (20 omitidas), `unittest` 29 OK.

| Medición (`node tools/medicion/lcp.mjs`, perfil estricto, 3 cargas) | LCP mediana | CLS máx. | Elemento LCP |
|---|---|---|---|
| Móvil (iPhone 13, 390×844) | 1,69 s | 0 | `latte-movil-poster.webp` |
| Escritorio 1440×900 | 1,93 s | 0 | `k0-1600.webp` |

## 9. Carta vitrina (2026-12-03, rama `carta-vitrina`)

Spec `2026-12-03-carta-vitrina-design.md`, plan `docs/superpowers/plans/2026-12-03-carta-vitrina.md`. Cubre las 8 cartas (vitrina + línea de metro + letrero de estación), Brunch privados, Nosotros, Blog y los 7 artículos.

Pruebas: `npm test` 809 pasan (112 omitidas por proyecto), `--project webkit` 287 pasan (20 omitidas), `python3 -m unittest tools/media/test_realzar.py` 29 OK.

Medición (`node tools/medicion/lcp.mjs`, perfil estricto, mediana de 3 cargas; CLS = máximo):

| Página | LCP móvil | CLS móvil | LCP escritorio | CLS escritorio | Elemento LCP (móvil / escritorio) |
|---|---|---|---|---|---|
| Home (sin cambios) | 1,65 s | 0 | 1,95 s | 0 | `latte-movil-poster.webp` / `k0-1600.webp` |
| Bebidas frías | 1,41 s | 0 | 1,40 s | 0,006 | `shaken-espresso-800.webp` |
| Bebidas calientes | 1,40 s | 0 | 1,43 s | 0,009 | `bebida-xl-24oz-800.webp` |
| Bebidas saludables | 1,34 s | 0 | 1,45 s | 0,006 | `anti-inflamatorio-800.webp` |
| Jugos naturales | 1,34 s | 0 | 1,32 s | 0,004 | `jugo-maracuya-en-leche-800.webp` |
| Sodas saborizadas | 1,32 s | 0 | 1,42 s | 0,023 | `soda-frutos-verdes-800.webp` |
| Panadería | 1,40 s | 0 | 1,38 s | 0 | texto (tarjeta de estación / h1) |
| Repostería | 1,41 s | 0 | 1,38 s | 0 | texto (tarjeta de estación / h1) |
| Brunch | 1,36 s | 0 | 1,40 s | 0 | texto (tarjeta / h1) |
| Brunch privados | 2,08 s | 0 | 2,37 s | 0 | `cafe4-640.webp` |
| Nosotros | 1,84 s | 0 | 1,91 s | 0 | `cafe2-640.webp` |
| Blog | 1,58 s | 0 | 1,39 s | 0 | `bebida-caliente-1280.webp` / `-640.webp` |
| Artículo (cold brew) | 1,92 s | 0 | 1,49 s | 0,016 | `bebidas-frias-1280.webp` / `-640.webp` |

Todas dentro del presupuesto (LCP <= 2,5 s, CLS <= 0,1); la peor es Brunch privados en escritorio (2,37 s). La Home, que no se toca, vuelve a 1,68 / 1,94 s (en `main`: 1,69 / 1,94 s).

Corrección de rumbo: una primera medición dio la Home en 2,22 / 2,34 s y se atribuyó, mal, a deriva de la máquina. La causa real: `assets/css/styles.css` bloquea el render en todas las páginas y esta rama lo había hecho crecer de 45,7 KB a 77,6 KB con el CSS de la vitrina y los interiores, que la Home pagaba sin usarlo. Solución: ese CSS sale a hojas propias, cargadas solo donde se usa: `metro.css` (2,9 KB: letrero de estación y colores de línea) y `carta.css` (13 KB) en las 8 cartas, o `metro.css` e `interiores.css` (16 KB) en Brunch privados, Nosotros, Blog y los 7 artículos. `styles.css` queda en 45,7 KB y la Home no carga ninguna. Una prueba (`contenido.spec.js`) limita `styles.css` a 48 KB, comprueba qué hojas carga cada familia de páginas y que la Home no carga ninguna de las nuevas. Las cartas bajan de ~1,6 a ~1,4 s; Brunch privados y Nosotros no mejoran porque su LCP es la foto, no el CSS. Pruebas tras la corrección: `npm test` 758 pasan, `--project webkit` 270 pasan.

Revisión con `web-design-guidelines` sobre las páginas tocadas, `vitrina.js` y `lectura.js`: sin `transition: all`, sin `outline: none` sin sustituto (`:focus:not(:focus-visible)` y el foco programático del h2 de un artículo), imágenes con `width`/`height`/`alt`, `scroll-margin-top` en h2 y filas (cuentan la barra de lectura y el escenario fijo), `theme-color`, `touch-action: manipulation`, formulario con `autocomplete`/`type`/etiquetas. Corregido al cerrar: la barra `.lectura` se veía como franja vacía sin JS o con menos de 2 h2 (ahora solo se muestra con la clase `is-lista` que pone `lectura.js`, con prueba); `.zoom-lento img` (cubre la `<picture>` de la primera foto de Nosotros); textos alternativos de las 14 filas con foto de estudio reescritos para describir solo lo que muestran las fotos nuevas; CSS muerto `.pasos--linea li:last-child::before`; comentarios del LCP de 640 px en Brunch privados y Nosotros. Parfait revisado en escenario a 1440 y 390: sin recortes, no lleva `data-encuadre`.

Desviaciones aceptadas:
- **Fuente de 640 px en el LCP móvil** (Brunch privados, Nosotros): `<source media="(max-width: 47.99rem)">` sirve `-640.webp` aunque en pantallas de 390 px a DPR 3 pediría más; es una decisión de presupuesto de LCP (2,0 s y 1,8 s), no un descuido. Por eso el test de `srcset` de `contenido.spec.js` la admite.
- **21 filas de comida sin foto** esperan fotos del dueño y muestran la tarjeta de estación (solo `data-img`, `data-img-alt` y el `<img>` más los webp cuando lleguen).
- **Lote 11 del estudio** (re-fotografiar bebidas calientes y licuados) se generó con `genmedia` antes de la instrucción del dueño de usar Atelier; la regla desde ahora es la de CLAUDE.md (Atelier, nunca `genmedia.py` directo).
- **Efectos ligados al scroll** (zoom lento, línea que se dibuja) solo donde existe `animation-timeline`; sin soporte quedan estáticos, y con `prefers-reduced-motion` no corren.
- Aceptados de las revisiones por tarea: tiempos de la animación de giro, `prefers-reduced-motion` de la línea de lectura leído solo al cargar, adopción del escenario solo para la primera fila y el marcado de intentos en `gasto.json`.

Ronda final de arreglos (2026-12-03): la primera fila con tallas (Saludables, Jugos, Sodas) ya trae en el HTML `data-talla="P"`, la escala de P (`--escala: 0.78` en `carta.css`) y el rótulo "Talla P", así que el vaso ya pintado no se encoge al arrancar `vitrina.js` (probado en las 8 páginas); el CLS de Sodas (0,023, solo escritorio) no venía del rótulo sino de `main.js` al montar los selectores de talla (`carta__lista` sube 11 px a los 80 ms) y queda como estaba. Líneas de Jugos (`#c77a26`) y Panadería (`#b4832e`) oscurecidas a 3:1 sobre el lienzo (WCAG 1.4.11; la letra sigue en AA) y comprobadas en `contraste.spec.js`. CSS muerto de `.cat-hero` fuera de `styles.css`.

## 10. Home con banners y scroll (2026-12-04, rama `home-banners`)

Spec `docs/superpowers/specs/2026-12-03-home-banners-scroll-design.md`, plan `docs/superpowers/plans/2026-12-03-home-banners.md`. Cuatro banners sobre una secuencia de Blender (Latte Frío) que avanza con el scroll; sustituyen al gancho de vídeo (sección 8, retirado).

### 10a. Pruebas automáticas

| Comando | Resultado |
|---|---|
| `NYW_NUEVO=http://127.0.0.1:8095 NYW_VIEJO=http://127.0.0.1:8096 npx playwright test` (escritorio, móvil, tablet) | 802 pasan, 35 omitidas (tras la revisión final y sus arreglos: 814 pasan, 35 omitidas) |
| `... npx playwright test --project webkit` | 267 pasan, 12 omitidas |
| `python3 -m unittest tools/media/test_realzar.py` | 29 OK |

### 10b. LCP, CLS y bytes de la home (`tools/medicion/lcp.mjs`, 5 cargas, perfil estricto)

| Marco | LCP mediana | CLS máx. | Elemento LCP | Bytes al cargar (reposo 2,5 s) | Scroll completo | Primer paso (1 de cada 4) |
|---|---|---|---|---|---|---|
| Móvil (m, 108 fotogramas 720x1080) | 1,56 s | 0 | `m/f-000.webp` | 315.520 B (18 fotogramas) | 2.040.556 B (108) | 507.488 B |
| Escritorio (d, 216 fotogramas 1280x720) | 1,56 s | 0 | `d/f-000.webp` | 497.988 B (30 fotogramas) | 3.812.868 B (216) | 947.020 B |

Presupuestos (probados sobre los archivos reales): d <= 4 MB, m <= 2,5 MB, primer paso <= 1 MB. "Scroll completo" = bytes transferidos recorriendo todo el scroll de los banners (sin caché); la ventana de carga pide cada fotograma una sola vez porque el caché HTTP conserva lo soltado.

### 10c. Revisión (estilo `web-design-guidelines`) de la home

Sin `transition: all`, sin `outline: none`; `lang="es"`; un solo `h1` (banner 01) y `h2` en el resto, orden correcto; el escenario es `aria-hidden` y cada fijo lleva `alt` descriptivo; el texto de cada banner supera AA (4,5:1) medido contra el píxel más oscuro del fondo (prueba en `banners.spec.js`); el foco no queda bajo el header sticky (`scroll-padding-top`); reduced motion y sin JS muestran los cuatro fijos y no piden la secuencia.

**La revisión por tarea no vio un fallo que sí había; lo encontró la revisión final de toda la rama.** C1 (crítico, corregido): el escenario sticky llevaba `margin-bottom: -var(--esc-h)`, así que su caja de margen medía 0 y seguía pegado una pantalla completa más allá del banner 04, tapando la sección siguiente (la intro): con GSAP dibujaba el título sobre los vasos sin contraste AA, y sin GSAP lo ocultaba por completo. Arreglo: el margen negativo pasa al primer banner (`.banners__escenario + .banner { margin-top: calc(-1 * var(--esc-h)) }`), el escenario se suelta justo cuando su borde inferior llega al final del banner 04 (el fotograma ya está en el último) y la altura del flujo no cambia. Verificado en Chromium y WebKit a 1440x900 y 390x844, con y sin GSAP. I1 (importante, hecho): dos pruebas nuevas en `banners.spec.js` (con y sin GSAP, los tres proyectos y WebKit) miden que el escenario no se solapa con la intro y que su título está a la vista y recibe el hit-test (`elementFromPoint`); fallan con el CSS antiguo y pasan con el arreglo.

### 10d. Hallazgos diferidos de las revisiones por tarea

1. `tools/blender/banners.py` `rango()`: **arreglado**. Si un fotograma falla tras los 3 intentos, el proceso termina con código distinto de 0 y un mensaje que nombra el fotograma y el rango (sin renderizar nada para probarlo; `for/else`).
2. Comentarios y docs del gancho retirado: **arreglados** (`styles.css`, `tokens.css`, `tests/motion.spec.js`, `tools/blender/README.md`, cabeceras de `latte-video.sh` y `latte-video-movil.py`; `tools/media/README-latte-video.md` marcado RETIRADO). `assets/img/banners-borrador/` borrado del disco; nada del sitio lo referencia (solo el `.gitignore` y el comentario de una prueba).
3. Franja de proporción: **arreglada**. `min-aspect-ratio: 1/1` y `max-aspect-ratio: 999/1000` dejaban sin secuencia las proporciones entre 0,999 y 1; además `47.99rem` dejaba otra franja de ancho. Ahora la query ancha es `(min-width: 48rem) and (min-aspect-ratio: 1/1)` y la otra su complemento exacto: `not all and (...)` en los `<picture>` y en `home.css`, `(not ((min-width: 48rem) and (min-aspect-ratio: 1/1)))` en el preload. `banners.js` usa la query ancha y m es todo lo demás. Prueba nueva en `banners.spec.js` (13 tamaños, HTML = JS).
4. `scripting` en los preloads: **aceptado**. Safari < 17 no conoce la característica, la query es falsa y no hace preload; la imagen LCP sigue en el HTML y la descubre el escáner. Solo cuesta algo de LCP en esos Safari; quitarla haría que reduced motion / sin JS descargara un fotograma que no usa.
5. Reduced motion leído una vez al iniciar: **aceptado**. Es la misma regla que `motion.js`, la línea de lectura y las demás páginas (`data-motion` se fija antes del primer pintado); cambiar la preferencia con la página abierta se aplica al recargar.
6. Prueba de memoria: **ajustada**. Espera a que la ventana esté llena (sin peticiones en vuelo y retenidos >= un cuarto del límite) y comprueba `maxRetenidos` y `retenidos` <= `estado().limite` (calculado por secuencia: 2·suelta + 1 + protegidos) y `limite` < 70 % de n.

7. Menores de la revisión final. **Arreglados**: M1 (antes de `load` solo se pide un fotograma si hay menos de 2 en vuelo; prueba nueva), M2 (`cambiarSeq()` cancela las peticiones en vuelo de la secuencia anterior; prueba nueva, solo Chromium porque WebKit no emite `requestfailed` al abortar una petición retenida), M5 (comentarios y README con las cifras reales), M6 (`theme-color` de la home `#f1e2d0`), M8 (código muerto de la prueba AA). **Diferidos**: M3 (arreglado después, ver 10f), M4 (decodificación en el hilo principal al primer dibujo: sin medir en móviles de gama media; opción `decode()`/`createImageBitmap` si aparece tirón), M7 (móvil apaisado muy bajo, 844x390: funciona, el texto y los botones se leen y se alcanzan; se acepta porque el escenario mínimo de 32rem es una decisión de diseño y es un uso raro en una home de café).

### 10e. Dictámenes y desviaciones aceptadas

- **Carga progresiva sustituida** por fotogramas protegidos (el 0 y los `fijos`) más una ventana de ±24 fotogramas de referencia, el más cercano primero; fuera de ±32 se sueltan. Mantiene la memoria acotada (~55-70 imágenes en d) y evita descargar toda la secuencia antes de que el usuario llegue.
- **La secuencia m tiene 108 fotogramas** (la mitad de d): `banners.js` convierte los fotogramas de referencia (d) con `aSeq()` y la ventana es proporcional por secuencia (`S.ventana`/`S.suelta`). El manifest lleva además `tramos_m`/`fijos_m` redundantes (los escribe el script de exportación; no se usan).
- **Fuera de rango del primer pase**: el presupuesto de 1 MB del primer paso mide los archivos; el cargador real pide una ventana, no un paso completo.
- Tests de lectura de Safari: Tab no enfoca enlaces en WebKit de macOS (Alt+Tab en las pruebas), igual que en el resto del sitio.

### 10f. Ajustes tras integrar (2026-12-04, rama `home-ajustes`)

- **Vertical: el texto ya no tapa la acción.** Revisando la home en WebKit con emulación de iPhone (no hay Xcode para el simulador), el texto de cada banner, al subir con su banner, quedaba sobre la mitad de arriba del escenario (donde el fotograma m tiene los chorros, el hielo y el vaso) mientras abajo solo se veía piso crema. Ahora, en vertical, `.banner__texto` es `position: sticky; bottom: 0` (se queda en la mitad de abajo mientras pasa su banner) y `banners.js` (`fundir()`, con la geometría en caché) lo funde al salir y funde el siguiente al entrar, uno después del otro (el 01 no entra con fundido; el 04 se va con el escenario). La referencia de los fundidos es el borde de abajo del escenario (100svh), no `innerHeight`: con la barra del navegador escondida (iOS/Android) `innerHeight` crece y el texto quedaba a 0,23 de opacidad en reposo (lo encontró la revisión; prueba que lo emula con un escenario de 602 px en una ventana de 775). Con el foco del teclado en un texto cuyo banner está sobre el escenario, ese texto se ve entero y los demás no (se aplica en `focusin`, sin esperar al rAF; antes un `:focus-within` lo dejaba opaco al alejarse y se veían dos textos); oculto no recibe clics. En pantallas de menos de 30rem de alto (móvil apaisado) el texto no va sticky ni se funde: un texto más alto que la pantalla no se podría leer entero. En celulares bajos (≤ 760 px de alto) el texto es más compacto. Prueba nueva en `movil`/`tablet` y a 375×667: nunca dos textos visibles a la vez, y el visible nunca sube por encima del 30 % del escenario (25 % a 375×667); falla con el CSS/JS anterior (4 textos visibles a la vez).
- **M3 arreglado:** un fotograma que falla se vuelve a pedir con espera creciente (1,5 s, 6 s, 24 s y luego cada 30 s, solo si sigue en la ventana) y enseguida al volver la red (`online`, que cancela las esperas pendientes y reinicia la cuenta). Prueba nueva (falla 3 veces y termina dibujado); falla con el JS anterior.
- **Prueba inestable en WebKit** ("llegar con #hash o con el scroll restaurado…", 4 de 15 en main): WebKit aplica el `#hash` y la restauración del scroll un poco después de `load`; la prueba ahora espera (`expect.poll`) en vez de leer `scrollY` una sola vez. 30 de 30.
- **Pruebas inestables en WebKit resueltas (causa real, no de la prueba).** "Con la red lenta nunca queda el escenario en blanco" y "En reposo sobre cada banner…" fallaban 2-3 de cada 40 con carga en paralelo (igual en el main anterior). Con registro dentro de `dibujar()`: WebKit, en los primeros ~100 ms, a veces no pinta nada al dibujar el fotograma 0 (cargado, 1280 px, parámetros correctos; píxel central con alfa 0 justo después de `drawImage`), y el fotograma quedaba marcado como dibujado. Visualmente no se notaba (bajo el lienzo transparente está la imagen LCP, el mismo fotograma), pero el estado mentía. Arreglo: sobre un lienzo recién limpio se comprueba un píxel tras dibujar y, si no pintó, no se da por dibujado y se reintenta en el siguiente rAF. Además los fotogramas se dan por cargados tras `img.decode()` (la decodificación sale del momento de dibujar; M4) y sin `decoding=async`. Prueba nueva que simula el fallo (los dos primeros `drawImage` no pintan); falla con el JS anterior. Resultado: 660 ejecuciones de la suite de banners en WebKit con 4 trabajadores sin fallos (antes 1-2 por cada 132) y 120/120 de las dos pruebas.
- Resultado: 825 pasadas (Chromium: escritorio, móvil, tablet), WebKit 271, LCP 1,57 / 1,58 s y CLS 0 (móvil / escritorio). Pendiente: confirmar en un iPhone/Android real con la barra del navegador escondida y mostrada (en Chromium solo se emula).

## 11. Intro de la home con granos de café (2026-12-05, rama `intro-granos`)

Spec `docs/superpowers/specs/2026-12-04-intro-granos-design.md` (con la revisión a sangre del 2026-12-05), plan `docs/superpowers/plans/2026-12-04-intro-granos.md`. La sección "Para trabajar, reunirse o tomar un café sin afán" pasa de un collage de 4 fotos (cafe6, cafe2, cafe3, cafe5) a un escenario sticky a sangre con tres fotos reales y una capa de granos de café de Blender (`granos.js`, secuencias `assets/img/granos/{d,m}/`).

### 11a. Pruebas automáticas (servidor de la rama en `:8097`)

| Comando | Resultado |
|---|---|
| `NYW_NUEVO=http://127.0.0.1:8097 npx playwright test` (escritorio, móvil, tablet), 3 ejecuciones | 902 pasan, 43 omitidas, 0 fallos, 0 inestables (3 de 3) |
| `... npx playwright test --project webkit`, 3 ejecuciones | 295 pasan, 20 omitidas, 0 fallos, 0 inestables (3 de 3) |
| `python3 -m unittest tools/media/test_realzar.py` | 29 OK |
| `tests/granos.spec.js` (nueva) | 26 pruebas; las 21 de comportamiento fallan sobre `main` (35 tras §11h) |

(En la ronda de la tarea 3 hubo un fallo único de `base.spec` en nosotros.html, una petición abortada al navegar; pasó 27 de 27 al repetirlo y no se repitió en estas 6 ejecuciones completas.)

### 11b. LCP, CLS y bytes de la home (`tools/medicion/lcp.mjs`, 5 cargas, perfil estricto; rama y `main` en la misma sesión)

| Marco | LCP rama | LCP `main` | CLS máx. (rama / main) | Elemento LCP |
|---|---|---|---|---|
| Móvil | 1,64 s | 1,58 s | 0 / 0 | `m/f-000.webp` (banner 01) |
| Escritorio | 1,64 s | 1,58 s | 0 / 0 | `d/f-000.webp` (banner 01) |

| Marco | Capa de granos (completa) | Fotos de la intro (3, 1920 px) | Home al cargar, reposo 2,5 s, red rápida (rama / main) | Home con todo el scroll (rama / main) |
|---|---|---|---|---|
| Móvil (390x844, DPR 3) | 1.450.410 B (96 fotogramas 540x810) | 1.126.237 B (tras §11h: 584.342 B, las de 1280 px) | 1.866.404 / 933.808 B (tras §11h: 749.238 B) | 5.965.496 / 3.567.446 B |
| Escritorio (1440x900) | 1.990.760 B (96 fotogramas 960x540) | 1.126.237 B | 2.074.786 / 1.025.782 B (tras §11h: 957.620 B) | 7.483.208 / 4.544.808 B |

Los granos no se piden hasta que la sección está a ~1,5 pantallas (0 B al cargar; probado en `granos.spec.js`). Presupuestos probados sobre los archivos reales: d <= 2 MB, m <= 1,5 MB. Mediciones con `http-server` sin gzip. ~~Las fotos de la intro sí aparecen en los bytes "al cargar" con red rápida~~: la revisión final de rama (C1) mostró que Chromium pide las `<img loading="lazy">` a una distancia que depende del tipo de red efectivo (ECT): ~2700 px sin limitar, ~1250 px con un perfil tipo 4G (el de `lcp.mjs`, por eso esa medida no lo veía) y ~2500 px en Fast 3G; la intro empieza a ~2400 px del borde, así que las tres fotos de 1920 px se pedían al cargar, también en 3G. Arreglado en §11h (puerta `data-lejos`); la tabla de §11h compara Fast 3G.

### 11c. Revisión (estilo `web-design-guidelines`) de la intro

Sin hallazgos que arreglar; no hubo commits de código en esta tarea. Comprobado: un solo `h2` con `aria-labelledby` en la sección y el `h1` sigue siendo el del banner 01; las tres `<img>` con `alt` descriptivo y el canvas y los puntos `aria-hidden`; sin JS o con reduced motion se ven el texto y las tres fotos grandes sin pedir la secuencia; las transiciones son solo `filter`/`opacity`/`visibility` (sin `transition: all`) y no hay `outline: none`; el foco del teclado llega a "Leer sobre nosotros" visible, a la vista y sin nada encima (`granos.spec.js`); el texto cumple AA (4,5:1) contra el píxel más claro detrás, en las tres fotos y en las costuras (pruebas); sin scroll horizontal a 375x667, 390x844, 768x1024, 1024x768 y 1440x900, con movimiento y con reduced motion (medido en las cuatro posiciones de la sección); en 375x667 el texto queda sobre el degradado, encima de los puntos y sin chocar con el grupo flotante.

### 11d. Decisiones del dueño

- Tres fotos del local (cafe6, cafe2, cafe5), no cuatro ni una.
- Las fotos van a sangre, a todo el ancho de la página, con bordes armónicos y sin cajas ni desfases visibles (2026-12-05, tras el animatic de la ronda 1). Costuras: crema de los banners arriba, carbón de "La carta" abajo, texto crema sobre un velo oscuro.
- Dos transiciones: T1 la foto 1 se vuelve granos y cae sobre la foto 2; T2 un grano portal se abre y deja ver la foto 3.
- Aprobados en el orden: animatic ronda 2 y plan de peso (960x540 / 540x810, ~2,1 / 1,4 MB), la secuencia final y la home en local.

### 11e. Dictámenes (de `.superpowers/sdd/2026-12-04-intro-granos/progress.md`)

- Ruling: `banners.js` y `banners.spec.js` no se tocan; los cambios de `home.css` van acotados a selectores `.intro` (coste si fallaba: regresiones de banners, que su suite detecta).
- Ruling: la tarea 3 arranca sobre un sustituto del animatic (`granos-borrador`, ignorado por git) en cuanto se aprueba la tarea 1, y se cambia por la secuencia final después (coste: el cambio, que se hizo en `fbb28de`).
- Ruling: paradas duras del dueño tras T1, T2 y T3.
- Ruling: sin revisión de código separada de la tarea 1; la revisión final cubre `granos.py` (coste: que los problemas salgan tarde).
- Ruling: la tarea 3 se despachó en paralelo con la 2, con el manifest fijado en ambos encargos y archivos disjuntos (coste: un cambio y rehacer la integración).
- Ruling: menores de la revisión de la tarea 3 tras aprobar la tarea 2: contraste del texto en las costuras, tope de reintentos de la sonda, reintento del manifest, URL del cambio y umbral de costura más estricto, parámetro muerto; los bytes de las fotos en móvil se aceptan (coste: ~1 MB de fotos de más, perezosas).

### 11f. Desviaciones aceptadas

- **LCP +~0,06 s sobre `main`** (1,64 frente a 1,58 s, la misma sesión): el CSS de `home.css` creció de 8,3 a 16,3 KB y es render-blocking. El elemento LCP no cambia.
- **Costura del impacto de T1 más suave en pantallas grandes** (SSIM/PSNR 33,0 dB a 960 px, 29,3 dB a 1440; m 32,7 / 29,2): consecuencia del render aprobado de 960 px que se escala.
- **Bytes de fotos mayores en móvil**: ~~`sizes` de 120vw/200vw a DPR 3 elige los 1920 px (1,13 MB para las tres)~~ corregido en la ola de arreglos (§11h, abajo): en teléfonos un `<source>` de 640/1280 px (584 KB las tres a DPR 3), pedidas solo al acercarse.
- **En móvil, el texto y el enlace se funden antes que el `h2` en la costura de carbón** (el bloque se vela por piezas para no bajar de AA).
- Residuo del último fotograma de T2 en m (alfa máx. 32): el canvas se oculta con `data-fase` en las fotos quietas, así que no se ve.

### 11g. Pendiente / diferido

- Probar en un iPhone/Android real (barra del navegador escondida y visible; solo se emula en Chromium y WebKit).
- El interior del portal de T2 todavía se lee algo como capas (nota del controlador en la tarea 1); aceptado por el dueño al aprobar la secuencia final.
- `granos.py` solo tuvo la revisión final de rama; sin revisión propia de la tarea 1.

### 11h. Ola de arreglos de la revisión final (2026-12-05)

Revisión final de rama en `.superpowers/sdd/2026-12-04-intro-granos/final-review.md`; informe de la ola en `fix-wave-report.md` de la misma carpeta.

- **C1, las fotos al cargar la página**: `data-lejos` en `section.intro` (en el HTML: Chromium decide la carga perezosa antes de DOMContentLoaded) y, con movimiento, `.intro[data-lejos] .intro__foto { display: none }` (una perezosa escondida no se pide). `granos.js` lo quita a ~1,5 pantallas y las pide ya (`loading = 'eager'`); el init de `index.html` lo quita si `granos.js` no carga o falla. Sin JS no hay `data-motion` y la puerta no aplica. Teléfonos: `<picture>` con `<source>` de 640/1280 px; los `sizes` describen el ancho pintado en cada maqueta (con `object-fit: cover`, la foto 2 se pinta más ancha que su caja) y una prueba compara el archivo elegido con ese ancho por el DPR.
- **I1, pantallas bajas**: con menos de 36,5rem de alto (escenario mín. 32rem + header de 4,5rem: por debajo, el texto quedaba fuera de la pantalla todo el recorrido; el revisor midió 0 de 156 posiciones legibles a 844x390) la intro usa la maqueta estática (como reduced motion: sin escenario, canvas ni secuencia; solo la puerta de las fotos). `granos.js` usa la misma query (`ALTO`) y suelta o rehace el escenario al girar. Probado a 844x390, 667x375 y 720x450 (texto entero, visible, sin nada encima, el enlace con el foco a la vista) y el giro alto → bajo → alto.
- **Menores**: la costura crema empieza 2rem antes del borde (de transparente a crema): el salto contra el último fotograma del banner 04 baja de 55 a 5 niveles (suma RGB, 1440x900) y de 48 a 4 (390x844); una foto que aún no cargó no se muestra (se queda la anterior); la geometría se vuelve a medir con las fuentes, en `load` y si cambia el alto del documento (`ResizeObserver` en `body`); `granos.py` sale con código 1 ante una excepción (probado en Blender 5.3), `--construir` borra antes el `.blend`/`granos.json` y el PNG solo queda tras `limpiar_alfa` (`f-NNN.tmp.png` → `os.replace`); `granos-export.sh` codifica en una carpeta temporal y solo reemplaza la secuencia y el manifest al final, y el filtro de saltos protege `t1[0]` y el impacto (probado con 10 PNG sintéticos; el script viejo daba `KeyError`).

| Fast 3G (563 ms, 180 KB/s, ECT `3g`) + CPU 4x, 5 cargas, medianas | LCP | `load` | bytes hasta `load` | fotos de la intro al cargar |
|---|---|---|---|---|
| Móvil 390x844 DPR 3, `main` | 2,41 s | 3,17 s | 284.199 B | 0 |
| Móvil, rama antes de §11h (2269c8a, 3 cargas) | 2,40 s | 9,44 s | 1.443.803 B | 3 (1920 px, a ~2,0 s) |
| Móvil, rama | 2,39 s | 3,33 s | 325.657 B | 0 |
| Escritorio 1440x900, `main` | 2,41 s | 3,17 s | 283.997 B | 0 |
| Escritorio, rama antes de §11h (3 cargas) | 2,42 s | 9,44 s | 1.443.601 B | 3 |
| Escritorio, rama | 2,38 s | 3,31 s | 325.455 B | 0 |

(Script de medición en el scratchpad de la sesión: CDP `Network.emulateNetworkConditions` con `connectionType: 'cellular3g'`, caché desactivada; el LCP es el fotograma 0 de los banners en todas las cargas. Con este script el LCP de `main` sale en ~2,4 s, no en 1,4-1,6 s como en la medida del revisor: no se comparan entre sí, solo rama contra `main` en la misma sesión.) Los +41 KB hasta `load` frente a `main` son `granos.js` (diferido) y el `home.css` más grande; `load` +0,15 s. Perfil estricto de `lcp.mjs` (5 cargas): rama 1,60 s móvil / 1,61 s escritorio, `main` 1,57 / 1,59 s, CLS 0.

Pruebas tras la ola: `NYW_NUEVO=http://127.0.0.1:8097 npx playwright test` 929 pasan, 43 omitidas, 0 fallos; `--project webkit` 303 pasan, 21 omitidas; `granos.spec.js` ×3 sin inestables (Chromium 303/12, WebKit 93/12); `banners.spec.js` 79/8, sin cambios en ese archivo ni en `banners.js`.

### 11i. La foto 1 primero y reduced motion sin fotos al cargar (2026-12-06, rama `intro-foto1`)

- Pendiente de la re-revisión: en Fast 3G las tres fotos se pedían a la vez al acercarse (1,13 MB en escritorio) y quien
  bajaba rápido veía el escenario oscuro unos segundos. Ahora, llegando desde arriba, `granos.js` pide primero la foto 1
  (`fetchpriority = high`) y suelta la 2 y la 3 (`low`) cuando llega (o a los 6 s); `data-espera` las esconde mientras
  (una `<img>` escondida no se pide). Si la página abre ya dentro de la sección (#hash, scroll restaurado), las tres a la
  vez. Prueba nueva (foto 1 retrasada 1,5 s: la 2 y la 3 se piden después de que llega la 1).
- Reduced motion: `data-lejos` ahora también esconde las fotos y `granos.js` las suelta con un `IntersectionObserver`
  (margen 150 %), así tampoco se piden al cargar la home. La prueba de reduced motion comprueba que no hay peticiones de
  fotos al cargar y sí al acercarse. Sin JS sigue la carga perezosa normal.
- Las dos pruebas nuevas fallan con el JS/CSS anterior. Resultado: 932 pasadas (Chromium), WebKit 304 (2 corridas), LCP
  1,62 / 1,61 s, CLS 0.

## 12. Banners 3D: títulos gigantes detrás de la animación, vaso flotante y menos scroll (2026-12-11, rama `banners-3d`)

Spec `docs/superpowers/specs/2026-12-06-banners-3d-design.md`, plan `docs/superpowers/plans/2026-12-06-banners-3d.md`; registro de la ejecución en `.superpowers/sdd/2026-12-06-banners-3d/` (`progress.md`, `final-review.md`, `fix-wave-report.md`). Los títulos de los cuatro banners pasan a ser tipografía Didone gigante (Bodoni Moda NYW) detrás de una secuencia nueva de Blender con fondo transparente (el vaso entra inclinado y flotando, baja con los chorros y se posa), con una palabra de fondo muy clara por banner (RITUAL, LECHE, ESPACIO, HIELO, contornos SVG) y unos 70 svh de scroll entre reposos (antes 100); la intro de granos pasa de 4,3 a 3 pantallas.

### 12a. Pruebas automáticas (servidor de la rama en `:8098`)

| Comando | Resultado |
|---|---|
| `NYW_NUEVO=http://127.0.0.1:8098 npx playwright test` (escritorio, móvil, tablet) | 988 pasan, 62 omitidas, 0 fallos (antes de la ola de arreglos: 981 / 48) |
| `... npx playwright test --project webkit` | 325 pasan, 25 omitidas, 0 fallos (antes: 320 / 23) |
| `... npx playwright test tests/banners.spec.js --project webkit`, 3 ejecuciones | 42 pasan, 11 omitidas, 0 fallos, 0 inestables (3 de 3) |

Pruebas nuevas de la ola de arreglos (las de la fuente y las de escritorios bajos fallan con el CSS anterior; comprobado): la fuente de los títulos tardía en 9 tamaños (1440×900, 1366×657, 1024×600, 1024×1366, 1080×1920, 820×1180, 390×844, 360×740, 844×390) con y sin reduced motion, en Chromium y WebKit (mismos renglones y alto, ninguna línea más ancha que con la Didone ni fuera de la pantalla, CLS ≤ 0,01); "sin solapes" y "los CTA del banner 01 enteros al cargar y en reposo, el h1 bajo el header" a 1366×657, 1280×640 y 1024×600; además, la cobertura y el AA de los títulos en reposo también a 1280×640 y 844×390 (cobertura nueva, no un fallo arreglado).

### 12b. LCP, CLS y bytes (`tools/medicion/lcp.mjs`, 5 cargas, perfil estricto; rama y `main` en la misma sesión)

| Marco | LCP rama | LCP `main` | CLS máx. (rama / main) | Elemento LCP |
|---|---|---|---|---|
| Móvil (390x844) | 1,62 s | 1,62 s | 0,003 / 0 | `m/f-000.webp` (banner 01) |
| Escritorio (1440x900) | 1,63 s | 1,60 s | 0 / 0 | `d/f-000.webp` (banner 01) |

(Medianas de 5 cargas. El 0,003 de móvil es el grupo flotante de WhatsApp/carrito, ya en la rama antes de la ola: 0,003 en la revisión final; no viene de los títulos. La revisión final midió 1,59 s móvil / 1,62 s escritorio tras el reencuadre m.)

CLS con la Didone retrasada (1,5 s en el script de la revisión; en la prueba, hasta que se suelta tras medir), Chromium, con movimiento / reduced motion:

| Tamaño | Antes (revisión final) | Después |
|---|---|---|
| 1440×900 | 0 / — (líneas 3 y 5 cortadas por el borde) | 0 / 0 |
| 1366×657, 1280×640, 1024×600 | — | 0 / 0 |
| 1024×1366 | 0,039 / **0,149** | 0 / 0 |
| 1080×1920 | — / 0,054 | 0 / 0 |
| 820×1180, 390×844, 360×740, 375×667, 844×390 | — (a 390 y 360 "SIN PRISA." partía distinto) | 0 / 0 |

| Secuencia (fondo transparente, WebP con alfa) | Total | Primera pasada (cada 4º) | Fotograma 0 (LCP) | El más pesado | Fijos |
|---|---|---|---|---|---|
| d, 216 fotogramas 960x540 | 3.802.498 B | 945.368 B | 15.642 B | 31.182 B | 30, 80, 160, 212 |
| m, 108 fotogramas 640x960 (reencuadre del 2026-12-11) | 1.455.494 B | 360.528 B | 13.398 B | 25.356 B | 15, 40, 80, 106 |

Presupuestos probados sobre los archivos reales: d ≤ 4 MB, m ≤ 2,5 MB, primera pasada ≤ 1 MB, fotograma 0 ≤ 25 KB. La fuente de los títulos pesa 15 KB (woff2, latín) y solo la pide la home, con `fetchpriority="low"` (con prioridad normal el LCP de escritorio subía 0,14 s).

### 12c. Revisión (estilo `web-design-guidelines`) de los banners

- Los títulos siguen siendo texto real con el mismo nombre accesible (`h1` en el banner 01, `h2` en los demás; probado); las palabras de fondo y el escenario son `aria-hidden`; cada fijo de reduced motion / sin JS lleva `alt` (el del 03 se reescribió para el vaso posado).
- Capas en un solo contexto de apilamiento (palabra de fondo < título < escenario < texto pequeño; probado con z-index, `elementsFromPoint` y sin contextos intermedios).
- AA: texto pequeño 4,5:1 contra el píxel más oscuro detrás en cada reposo; líneas de título 3:1 (texto grande) contra el crema y la palabra de fondo, y la animación tapa como mucho la mitad de cada línea (también a 1280×640 y 844×390).
- Foco: solo `:focus-visible` fuerza el texto de su banner (un clic de ratón ya no lo deja visible al volver); el foco se ve entero también en WebKit, que desplaza tras el `focusin`.
- Sin scroll horizontal (las palabras de fondo se recortan en su caja, `overflow: hidden`, por Safari < 16), sin `transition: all` ni `outline: none`.
- Fuente: la reserva de la Didone es local y ajustada a sus medidas (`size-adjust`, `ascent/descent-override`): no hay salto de diseño al llegar la fuente en ningún tamaño probado; solo cambia el dibujo de las letras (ver 12f).

### 12d. Decisiones del dueño

- Títulos detrás de la animación (opción B, "que parezca animación 3D por delante del texto"), mucho más grandes; vaso inclinado y flotando que se posa; menos scroll hasta los granos (2026-12-06, spec aprobado con la segunda referencia).
- Animatic aprobado e instalación de `cwebp` (libwebp 1.6.0, Homebrew) para el alfa con pérdida controlada (2026-12-10, punto de control 1).
- Secuencia final aprobada (2026-12-10, punto de control 2).
- Reencuadre vertical (m): el dueño eligió volver a renderizar m para que el portafiltro no tapara el h1 y el vaso no pasara detrás del texto pequeño; aprobado el 2026-12-11 (punto de control 2b). Con él la prueba que marcaba ese fallo como conocido pasa y se quitó la marca.
- La página en local: el dueño la vio en capturas de d y m, incluidos los reposos del banner 04 con su título gigante "LATTE / FRÍO" y la palabra HIELO (más allá del spec; ver 12g); el punto de control 3 se dio por cumplido con la aprobación del reencuadre.

### 12e. Dictámenes (de `.superpowers/sdd/2026-12-06-banners-3d/progress.md`)

- Ruling: las tareas 1 (Blender) y 3 (sitio) en paralelo, la 3 sobre un sustituto con el crema quitado de los fotogramas de entonces (`banners-alfa/`, ignorado por git) — coste si fallaba: rehacer el cambio por la secuencia final (se hizo en `517f628`; una prueba exige que nada apunte ya al sustituto).
- Ruling: `banners.js` solo cambia en el orden de capas, los largos de tramo y el movimiento de los títulos; sus pruebas siguen pasando o se adaptan con motivo — coste: regresiones, que detecta `banners.spec.js`.
- Ruling: paradas duras del dueño tras T1, T2 y T3.
- Ruling: el dueño ya vio la página real en local por capturas de d y m (el punto de control 3 queda cumplido con la aprobación del reencuadre m); la tarea 4 (verificación y documentos) pasa a la ola final de arreglos — coste: una pasada más de documentos.

### 12f. Desviaciones aceptadas

- **Resolución más baja** para caber en el presupuesto con alfa: d 960 de ancho (antes 1280) y m 640 (antes 720); en un teléfono de DPR 3 m se escala ~1,8×, algo más blando.
- **Sombra de contacto falsa controlada** (discos sobre una mesa invisible, sin bloqueadores de luz: el render tardaba ~3×).
- **Las letras vistas a través del vaso no se refractan** (aceptado en el spec: el vaso es una capa sobre el texto HTML).
- **El fijo del banner 03 pasa de 134 a 160** (d; m 67 → 80): con reduced motion el vaso se ve ya posado, no a 2 cm de la mesa.
- **La entradilla del banner 01 en escritorios bajos (≤ 46rem) baja a `--t-2` y los títulos a 19svh** para que el banner 01 quepa en un escenario con sus CTA a la vista.
- **`scripting` en los preloads** (Safari < 17 no hace el preload) y **reduced motion leído al iniciar**: como en §10.
- **Safari < 17** no aplica `size-adjust`: ahí la reserva sigue siendo Georgia sin ajustar (más ancha) hasta que llega la Didone. Android no tiene Georgia ni Times New Roman: usa su serif del sistema sin ajustar (no medido).

### 12g. Pendiente para el dueño

1. **El h1 a 13vw en celulares bajos** (≤ 47,5rem de alto, p. ej. 360×740): mide ~47 px frente a los ~58 px de los otros títulos (el spec pedía 14-18vw), y la cabeza del grupo tapa ~26 % de "CAFÉ ESTILO" en el reposo 1 (se lee "ES…LO"). Captura de la revisión: `chromium-motion-m360-0.png`.
2. **Cambio de Georgia a Bodoni**: con el perfil estricto la Didone llega ~0,55 s después del primer pintado; durante ese tiempo el h1 se ve en la reserva. Ya no hay salto de diseño (misma caja y mismos renglones), pero sí cambia el dibujo de las letras. Precargarla con prioridad normal costaba +0,14 s de LCP en escritorio.
3. **La pausa de la foto 2 de la intro: 0,3 pantallas** (`granos.js`; la prueba exige ≥ 0,25). Confirmar que se sigue leyendo.
4. **El banner 04 con título gigante "LATTE / FRÍO" y la palabra HIELO** va más allá del spec (que no cambiaba el banner 04); es coherente con los otros tres y el dueño aprobó la página con capturas que lo incluyen. Que quede explícito.
5. **Riesgo en Safari de un escenario en blanco si un fotograma posterior no pinta**: cada dibujo limpia el lienzo y solo el primero sobre un lienzo limpio se comprueba con la sonda. Bajo (se dibuja tras `decode()`); `banners.spec.js` en WebKit pasó 3 de 3 (ver 12a).
6. Probar en un iPhone/Android real (barra del navegador escondida y visible; Android con su serif de reserva).

## 13. Fotos de Nueva York de fondo y fuera el banner 04 (2026-12-11, rama `fondos-ny`)

Pedido del dueño: "quiero que utilices tres imágenes … que las integres a la página web, como de fondo. Donde se vea una idea muy clara que es un Café newyorkino, elimina por favor la parte en la que aparecen los tres lattes y les cae el pitillo" y "quiero que uses estas imágenes detrás de los banners y en otras partes de las páginas". Diseño aprobado el 2026-12-11: una foto por banner (01 pasarela del puente de Brooklyn, 02 el puente desde abajo, 03 Dumbo con el puente de Manhattan) en tonos crema/café suaves, fundido entre fotos y zoom lento; el Empire State detrás de "La carta" y la pasarela de noche en el cierre; fuera el banner 04 (tres vasos de Latte Frío con pitillo, LATTE FRÍO, HIELO y su `.add`). Detalle técnico en `CLAUDE.md` (**Home NY photos**).

### 13a. Pruebas automáticas (servidor de la rama en `:8097`)

| Comando | Resultado |
|---|---|
| `NYW_NUEVO=http://127.0.0.1:8097 npx playwright test` (escritorio, móvil, tablet) | 1001 pasan, 66 omitidas; 4 fallos ajenos: `fundacion` "SEO conservado", `base` "el fixture…", `contenido` "el blog conserva…" (agotan los 30 s cargando `blog.html` del sitio viejo en `:8081`, que pide imágenes externas de `lh3.googleusercontent.com`; el sitio viejo no cambia en esta rama). Repetidas con 3 workers: 147 pasan, 3 fallan por lo mismo |
| `... npx playwright test --project webkit` | 330 pasan, 27 omitidas, 0 fallos |
| Tras el último cambio (foto del 01 sin lazy en reduced motion): `banners`, `home`, `motion` (3 proyectos) / `banners`, `home` en WebKit | 188 pasan, 40 omitidas / 51 pasan, 13 omitidas, 0 fallos |
| `python3 -m unittest tools/media/test_realzar.py` | 29 pasan |

Pruebas nuevas o reforzadas: el contraste de las líneas de título (3:1) y del texto pequeño (4,5:1) se mide ahora con la foto de cada banner pintada y entera; la foto se pide tras `load`, una por banner, del tamaño justo y sin pedir los `<picture>` quietos; en cada reposo solo la de ese banner, fundido entre dos reposos, zoom ≤ 6 % que crece con el scroll y el borde de abajo fundido en el crema; con reduced motion cada banner muestra su foto quieta (sin canvas, zoom ni fundido) y la del 01 es prioritaria; los `srcset` listan todos los anchos del disco y Dumbo no pasa de 937 px; el LCP sigue siendo el fotograma 0 después de pintarse la foto; La carta y el cierre: imagen decorativa y perezosa (nada se pide arriba del todo) y cada texto delante (h2, entradilla, botón fantasma, `dt`) contra el píxel más claro detrás. Las de cuatro banners pasan a tres con el mismo propósito (el clic de ratón en "Agregar" del 04 se cambió por uno en "Conoce el local" del 03, con la navegación cancelada).

### 13b. LCP, CLS y bytes (`tools/medicion/lcp.mjs`, 5 cargas, perfil estricto; rama y `main` en la misma sesión)

| Marco | LCP rama | LCP `main` | CLS máx. (rama / main) | Elemento LCP |
|---|---|---|---|---|
| Móvil (390x844) | 1,65 s | 1,63 s | 0,003 / 0,003 | `m/f-000.webp` |
| Escritorio (1440x900) | 1,68 s | 1,64 s | 0 / 0 | `d/f-000.webp` |
| Móvil, reduced motion (3 cargas) | 1,69 s | 1,61 s | 0,003 / 0,003 | la foto del 01 (`brooklyn-pasarela-m-1024.webp`; en main el fijo `m/f-015.webp`) |
| Escritorio, reduced motion (3 cargas) | 1,66 s | 1,62 s | 0 / 0 | la foto del 01 (`brooklyn-pasarela-1600.webp`; en main `d/f-030.webp`) |

Con reduced motion la foto del 01 perezosa era el LCP a 2,65-2,68 s: pasó a `fetchpriority="high"` sin lazy. Con movimiento las fotos van en un canvas (no es candidato a LCP) y se piden tras `load`.

Bytes: la secuencia baja de 3.802.498 a 2.397.222 B (d, 162 fotogramas) y de 1.455.494 a 895.508 B (m, 81). Las fotos (`assets/img/ny/`, 18 WebP, 544.138 B en disco) que pide cada pantalla: escritorio 1440x900 DPR 1, unos 153 KB (banners 1600/1600/937: 49 KB; Empire 1600: 51 KB; cierre 1600: 53 KB); móvil DPR 3, unos 232 KB (recortes 2:3 de 1024 y Dumbo 450: 48 KB; Empire y cierre de 2400: 88 + 96 KB, perezosas). HTML +3,4 KB (+0,4 KB con gzip), `banners.js` +10 KB (+3,2 KB con gzip), `home.css` +1,7 KB.

### 13c. Revisión

- Las fotos son decorativas: canvas `aria-hidden` (con movimiento) o `<img alt="">` (sin movimiento, La carta, cierre); los títulos siguen siendo texto real y los nombres accesibles no cambian.
- AA medido con la foto detrás en cada reposo, en los tres proyectos y WebKit (títulos 3:1, texto pequeño 4,5:1) y en La carta y el cierre (4,5:1, 3:1 los títulos grandes). La sombra de las fotos claras (#ddc9b4, luminancia ≥ 0,57 tras WebP) es lo que deja el caramelo a 3:1: cambiar el tono en `tools/media/ny-fondos.sh` obliga a volver a pasar las pruebas.
- Sin movimiento nada se anima (foto quieta); con movimiento el zoom solo avanza con el scroll (nada se mueve solo).
- Dumbo (937×677, con personas pequeñas al fondo) se usa tal cual, sin pasar por ningún servicio generativo ni agrandarse, con más suavizado y un velo crema del 18 %.

### 13d. Pendiente para el dueño

1. Ver la home en local: el tono y la intensidad de las fotos (suaves a propósito por el contraste del caramelo), el fundido y el zoom, y las palabras de fondo como letras de vidrio esmerilado sobre la foto.
2. En el reposo del 03 el vaso ya posado (último fotograma) tapa parte de "REÚNETE," (dentro del límite probado: ≤ 50 % de cada línea).
3. `tools/blender/banners.py` sigue con los cuatro tramos: una nueva exportación traería de vuelta los fotogramas del 04 (recortar a d 0-161 / m 0-80).
4. Los cuatro fallos del sitio viejo (`blog.html` en `:8081`) son de red, no de esta rama.

### 13e. Segunda vuelta: fotos más visibles y el 03 con el título legible (2026-12-11)

El dueño vio las capturas y respondió "Sí, más visibles": Nueva York casi no se leía. Cambios:

- Fotos de los banners en sepia con negros de verdad (`#4e3b2e` → `#f6ecdf`, gamma 0,85, WebP q 62; lo más oscuro tras el WebP ~`#3c2d21`). La legibilidad pasa a velos crema LOCALES: detrás del título, un degradado por líneas que dibuja `banners.js` (0,9 detrás de la línea caramelo, 0,5 detrás de las de tinta, fundidos fuera de las cajas, que se funde y desplaza con las líneas) y el velo 0,86 del texto pequeño (ahora también sin movimiento); fuera de ellos, la foto entera. Palabras de fondo: solo el contorno fino (rellenas ensuciaban la foto). El fundido de abajo del canvas es crema entero en su último 30 % (en vertical asomaba la foto oscura bajo el 02).
- Banner 03: reposa a mitad de su tramo (~134 d / 67 m, el vaso aún en el aire) y el vaso se posa en los 0,35 escenarios siguientes (relleno `--bn-aterriza` / `ATERRIZA`); el escenario se suelta en el último fotograma. En vertical su título va a 13vw: el vaso del tramo 3 queda arriba a la derecha en todos sus fotogramas y así no tapa las palabras.
- Pruebas: el AA de títulos y texto pequeño se mide en el reposo de cada banner capturando la caja con un recorte de pantalla (`locator.screenshot` desplazaba la página con Lenis y medía otro momento; con las fotos claras no se notaba); también sobre las fotos quietas con reduced motion (≥ 15 textos por proyecto); cobertura de los títulos también a 360×740; el 03 reposa antes del último fotograma, lo alcanza al soltarse y el vaso se posa en ≥ 0,25 escenarios.

| Comando | Resultado |
|---|---|
| `NYW_NUEVO=http://127.0.0.1:8097 npx playwright test` | 1006 pasan, 68 omitidas, 0 fallos |
| `... --project webkit` | 330 pasan, 28 omitidas, 0 fallos |
| Tras el último cambio (`sizes` de la foto quieta del 01): `banners` y `home` | 162 pasan, 33 omitidas, 0 fallos |

| Marco (perfil estricto) | LCP rama | LCP `main` | CLS (rama / main) | Elemento LCP (rama) |
|---|---|---|---|---|
| Móvil, 5 cargas | 1,67 s | 1,63 s | 0,003 / 0,003 | `m/f-000.webp` |
| Escritorio, 5 cargas | 1,67 s | 1,64 s | 0 / 0 | `d/f-000.webp` |
| Móvil, reduced motion, 3 cargas | 2,06 s | 1,61 s | 0,003 / 0,003 | `brooklyn-pasarela-m-640.webp` |
| Escritorio, reduced motion, 3 cargas | 1,80 s | 1,62 s | 0 / 0 | `brooklyn-pasarela-960.webp` |

Con reduced motion la foto quieta del 01 (el LCP) pide un archivo menor a propósito (`sizes="50vw"`): con los de 1024/1600 (70-80 KB) era 3,10 / 2,83 s.

Bytes: las fotos de los banners que pide cada pantalla pasan de ~49 KB a ~165 KB (escritorio 1440, 1600/1600/937) y de ~48 KB a ~166 KB (móvil DPR ≥ 2, recortes de 1024 y Dumbo 450); `assets/img/ny/` mide 1.027.052 B en disco. Con La carta y el cierre: ~268 KB escritorio, ~350 KB móvil DPR 3 (lo de abajo, perezoso).

## 14. Banners legibles: fuera las palabras de fondo, "Café con leche" y títulos claros (2026-12-12, rama `banners-legibles`)

Pedido del dueño: "Quita, en los efectos iniciales, la letra blanca grande que hay delante de las imágenes de New York, la idea es que se pueda leer bien Café Estilo New York, y la siguiente café y leche sin prisa y aprovecho para corregir el texto, es Cafeche con leche sin prisa. En todos los banners quita la letra blanca grande del fondo, e intenta que todo se lea mejor y sea claro". Sin renders ni gasto. Detalle en `CLAUDE.md` (**Home banners**, **Home NY photos**, **Home CSS**).

- Fuera las palabras gigantes de fondo (RITUAL, LECHE, ESPACIO: `svg.banner__fondo`, su CSS, su fundido en `banners.js`, sus pruebas y `tools/media/banners-palabras.py`).
- Banner 02: "Café con leche, sin prisa." (h2, mismas dos partes) y kicker "02 · Café con leche"; `--bn-em` 9; en vertical CAFÉ CON / LECHE, / SIN PRISA. El `alt` del fijo ("Un chorro de café y leche…") describe la imagen y no se tocó.
- Velo de los títulos: un bloque casi uniforme (0,84 tinta / 0,94 caramelo; antes 0,5 / 0,9 por línea a todo el ancho) que acaba 0,35 em después del renglón más largo, con fundidos que ya no se cortan en un borde duro.
- La animación en reposo: en 16:9 el escenario va a la derecha 0,24 de su ancho alrededor del reposo del 02 (0 en los reposos 01 y 03); en vertical el título del 02 sube 0,12 escenarios, el h1 de los celulares bajos va en cuatro renglones a 13vw y las tablets (≥ 2:3) a 12vw (el 03 a 11vw).

Contraste en reposo (lo más oscuro detrás, escenario oculto; tinta / caramelo):

| Tamaño | 01 CAFÉ ESTILO / NUEVA YORK | 02 CAFÉ CON LECHE, / SIN PRISA. | 03 TRABAJA, REÚNETE, / QUÉDATE. |
|---|---|---|---|
| 1440×900 | 10,0 / 3,67 | 10,0 / 3,67 | 10,5 / 3,74 |
| 1366×657 | 10,1 / 3,67 | 10,0 / 3,68 | 10,5 / 3,75 |
| 390×844 | 10,4 / 3,71 | 10,2 / 3,71 | 10,7 / 3,82 |
| 360×740 | 10,4 / 3,71 | 10,2 / 3,71 | 10,7 / 3,82 |

Antes: tinta 5,1-6,7, caramelo 3,44-3,64. Primera palabra de cada título tapada por la animación: 0 % en los cuatro tamaños; "SIN PRISA." 37 % → 3 % (1440×900), 32 % → 1 % (1366×657), 19-28 % → 0 % (390×844, 360×740); "ESTILO" a 360×740 35 % → 0 %.

| Comando | Resultado |
|---|---|
| `NYW_NUEVO=http://127.0.0.1:8097 npx playwright test` | 1016 pasan, 70 omitidas, 0 fallos |
| `... --project webkit` | 333 pasan, 29 omitidas, 0 fallos |
| `node tools/medicion/lcp.mjs`, 5 cargas (rama `:8097` / `main` `:8080`) | móvil 1,68 / 1,67 s, CLS 0,003 / 0,003; escritorio 1,66 / 1,69 s, CLS 0 / 0; LCP `f-000.webp` |

Pendiente para el dueño: ver el desplazamiento del vaso a la derecha alrededor del 02 en escritorio (el vaso ya no cruza "SIN PRISA."; roza la parte baja de "LECHE,", ~24 % a 1440×900) y el velo más denso (la foto se ve menos detrás de los títulos y entera fuera de ellos).

## 15. Página "La carta" y "Carta" sin desplegable (2026-12-14, rama `pagina-carta`)

Pedido del dueño: "cuando tocas en el botón carta, no se despliegue un menú, sino que pueda entrar a la página llamada carta y tenga unas secciones de platos recomendados y estrellas y después botones con las secciones que tenemos del menú" (la carta de otro restaurante solo como guía de estructura: "guarda nuestro estilo y diseño newyorkino"). Sin renders ni gasto. Detalle en `CLAUDE.md` (**La carta**).

- "Carta" del header y del menú móvil es un enlace a `carta.html` (`aria-current` allí; en las 8 cartas, dorado con "(sección actual)"). Fuera el desplegable (JS de `main.js`, CSS de `styles.css`: 43,2 → 41,5 KB) y la sublista del menú móvil. El pie suma "Toda la carta"; la vuelta "La carta" de las 8 cartas, su "Ver toda la carta" y el "Ver la carta" del banner 01 llevan a `carta.html` (la sección "La carta" de la home sigue).
- `carta.html`: letrero de estación "La carta" (Bodoni Moda, las 8 líneas, Manizales) sobre el Empire State en tono café; "Recomendados de la casa" / "Si es tu primera vez, empieza por aquí." en un carrusel (scroll-snap, botones, teclado; los `.add` estándar con los mismos datos que su carta, la lista en un único bloque JSON de la página): Parfait, Brunch Completo (tarjeta de estación: sin foto), Frappé de Café, Latte Frío, Tostadas con Guacamole y Huevo, Croissant Jamón y Queso (el que tiene foto de estudio; el de chocolate no) y Chai Latte; "Nuestra carta" con las 8 secciones (línea, letra y foto); cierre con el pedido por WhatsApp.

| Comando | Resultado |
|---|---|
| `NYW_NUEVO=http://127.0.0.1:8097 npx playwright test` | 1046 pasan, 70 omitidas, 0 fallos |
| `... --project webkit` | 342 pasan, 30 omitidas, 0 fallos |
| `node tools/medicion/lcp.mjs http://127.0.0.1:8097/carta.html 5` | móvil 1,42 s, CLS 0 (LCP `empire-960.webp`); escritorio 1,92 s, CLS 0 (LCP `empire-1600.webp`) |

Pendiente para el dueño: revisar la selección y el orden de los recomendados (se cambian en el bloque `recomendados-datos` de `carta.html`), la foto de Brunch Completo cuando la haya y las fotos de las tarjetas de Jugos y Sodas (renders del estudio; las otras seis son las fotos de categoría de la home).

Actualización 2026-12-14: a pedido del dueño, la tarjeta de Brunch Completo usa la foto real del local (`assets/img/v2/brunch-completo-640/960.webp`, campo `foto` del bloque de datos) en vez de la tarjeta de estación.

## 16. Las líneas en los colores de la casa y zoom en los recomendados (2026-12-14, rama `carta-marca`)

Pedido del dueño: quitar la fila de letras de colores bajo "La carta" y la franja de colores; usar "café, negro, habano, blanco"; leve zoom del producto al pasar el cursor por los recomendados; cambiar los colores de las iniciales de cada categoría.

- `carta.html`: el letrero conserva el Empire State en café, "LA CARTA", Manizales, la entradilla y el horario; sin la fila de 8 círculos ni la franja multicolor (probado).
- `metro.css`: las 13 líneas (8 cartas + café, bienestar, productividad, cultura, nosotros) con la paleta de la casa en tokens (`--c-cafe-oscuro`, `--c-cafe-medio`, `--c-habano`, `--c-habano-hondo`, `--c-blanco`, carbón, crema y el oro, poco); cada línea fija trazo, relleno, letra y aro. La franja del blog pasa a habano. `contraste.spec.js` exige trazo >= 3:1 sobre lienzo y crema, letra >= 4,5:1 sobre el círculo y círculo (relleno o aro) >= 3:1 sobre lienzo y carbón, y que no quede ninguno de los colores de antes.
- Zoom: la imagen del recomendado y la foto de cada sección a 1,06 en 0,5 s (solo `transform`, caja con `overflow: hidden`); hover solo con puntero fino, también con foco visible de teclado, nada con movimiento reducido ni pegado en táctil (probado).

| Comando | Resultado |
|---|---|
| `NYW_NUEVO=http://127.0.0.1:8097 npx playwright test` | 1075 pasan, 74 omitidas, 0 fallos |
| `... --project webkit` | 352 pasan, 31 omitidas, 0 fallos |
| `lcp.mjs .../carta.html 5` (rama / `main`, misma sesión) | móvil 1,49 / 1,41 s, CLS 0 / 0; escritorio 1,82 / 1,90 s, CLS 0 / 0,001 |
| `lcp.mjs .../bebidas-frias.html 5` (rama / `main`) | móvil 1,33 / 1,33 s, CLS 0 / 0; escritorio 1,33 / 1,33 s, CLS 0,006 / 0,006 |

## 17. Brunch privados: tipos de evento, paquetes con "Elegir" y "Cotiza tu evento" (2026-12-14, rama `brunch-privados-cotiza`)

Pedido del dueño: que la sección sea como la de eventos de un restaurante de ejemplo (solo guía de estructura: chips de tipo de evento, "En todos los paquetes", tarjetas con precio por persona y "Elegir", formulario "Cotiza tu evento" con estimado y envío por WhatsApp), con nuestros colores, un formulario para tomar los datos de los clientes y tres paquetes, uno con mimosa; los precios los dará después. Sin textos ni imágenes del ejemplo, sin estudio ni gasto. Detalle en `CLAUDE.md` (Brunch privados).

- Letrero de estación "Línea B · Manizales" / "Brunch privados" sobre la foto real de un evento en el salón (`cafe4`; en escritorio un recorte apaisado nuevo, `cafe4-banda-960/1600.webp`, hecho con `cwebp` de la foto existente). Instrument Serif, como los demás interiores (Bodoni solo en la home y la carta).
- Seis tipos de evento (textos de siempre) que dejan el tipo elegido en el formulario y llevan allí el foco; "En todos los paquetes" (espacio privado, WiFi, proyector y pantalla, audio, snack de bienvenida, 8 a 25 personas); Básico / Medio / Full · Mimosa ("El favorito") con "Elegir"; los precios en un solo bloque JSON (`#precios-paquetes`, hoy vacío: "Precio por persona: por confirmar"; con precio, "$X por persona" y total de referencia precio × invitados, probado con fixtures).
- Formulario: tipo (con "Otro"), fecha (no pasada), invitados 8-25, paquete (o "Aún no sé"), nombre, correo, celular, comentario opcional; errores en español junto a cada campo (`aria-invalid`, `aria-describedby`, foco al primero). El mensaje conserva el formato del sitio viejo y añade el correo; mismo número. Sin JS: validación del navegador y WhatsApp con un saludo, sin datos personales en la URL. No guarda nada ni usa servicios de terceros (probado).
- Se conservan Cómo funciona, el collage, las 6 preguntas (la de paquetes, al día) y se añade un cierre. Ejemplo de mensaje: `Hola NY Workcafe! Me interesa un evento privado:` / `👤 Nombre: Laura Gómez` / `📞 Teléfono: 310 555 1234` / `✉️ Correo: laura@correo.com` / `🎉 Tipo de evento: Cumpleaños` / `📦 Paquete de interés: Paquete Full · Mimosa` / `👥 Personas: 14` / `📅 Fecha preferida: sábado, 20 de febrero de 2027` / `📝 Detalles: …`.

| Comando | Resultado |
|---|---|
| `NYW_NUEVO=http://127.0.0.1:8097 npx playwright test` | 1165 pasan, 74 omitidas, 0 fallos |
| `... --project webkit` | 382 pasan, 31 omitidas, 0 fallos |
| `lcp.mjs .../brunch-privados.html 5` (rama / `main`, misma sesión) | móvil 2,17 / 2,05 s, CLS 0 / 0 (`cafe4-640`); escritorio 2,44 / 2,39 s, CLS 0 / 0 (rama `cafe4-banda-960`, `main` `cafe4-640`) |

Pendiente para el dueño: los precios por persona de los tres paquetes (en `#precios-paquetes` de `brunch-privados.html`, enteros en pesos, p. ej. `45000`).


## 18. Brunch privados inmersivo: fotos con café y paquetes seleccionables (2026-12-15, rama `privados-inmersivo`)

Pedido del dueño: "que toda la página de brunch … tenga los mismos lineamientos inmersivos …, que las fotos tengan alguna interacción con el café", y que los tres paquetes sean "seleccionables, inmersivos y que tengan respuesta al cursor". Diseño aprobado el 2026-12-15. Sin estudio ni gasto: los granos salen de los fotogramas ya renderizados de la intro (`tools/media/granos-sueltos.sh`). Detalle en `CLAUDE.md` (Brunch privados, "Immersive pass").

- Paquetes: cada tarjeta es un botón `aria-pressed` (nombrado por su h3) que la cubre; elegida, sube un café con leche con su ola, el texto pasa a tinta (AA medido con el fondo que se ve) y aparece "✓ Elegido". Siempre en sincronía con las opciones Paquete del formulario (en los dos sentidos; "Aún no sé" las vacía; "Elegir" sigue llevando al formulario). Con ratón, inclinación hacia el cursor ≤ 7°, brillo de oro y sombra al levantarse; en táctil, solo tocar para elegir.
- Fotos: las cuatro del café (En todos los paquetes y el collage) se revelan con una ola de café al entrar, una vez; granos del render a varias profundidades con parallax y que se apartan del cursor con muelle (≤ 8 en escritorio, ≤ 4 en móvil, nunca sobre un texto); vapor tenue sobre la foto del letrero; zoom leve al pasar el cursor, como la carta. Todo llega después del `load` (`privados.js` + `privados-efectos.css`); con movimiento reducido no se pide nada y la tarjeta elegida aparece llena, quieta.
- LCP: recorte móvil `cafe4-banda-m-640` (56 KB en vez de los 109 KB de la vertical) y la foto del letrero precargada antes que las fuentes.

| Comando | Resultado |
|---|---|
| `NYW_NUEVO=http://127.0.0.1:8097 npx playwright test` | 1199 pasan, 76 omitidas, 0 fallos |
| `... --project webkit` | 393 pasan, 32 omitidas, 0 fallos |
| `lcp.mjs .../brunch-privados.html 5` (rama / `main`, misma sesión) | móvil 1,67 / 2,18 s, CLS 0 / 0; escritorio 2,32 / 2,44 s, CLS 0,001 / 0 (el 0,001 es el cambio de fuente: la imagen va antes que las fuentes) |

Bytes: antes del LCP +10,5 KB sin comprimir (HTML +2,0, `privados.css` +4,2, `cotiza.js` +4,3) y −52,6 KB de foto en móvil; después del `load` +34 KB (`privados.js` 15,9, `privados-efectos.css` 7,8, cuatro granos 10,5).


## 19. Brunch privados: el saco del letrero, la ventana de la finca y las características (2026-12-15, rama `privados-finca`)

Pedidos del dueño: los granos del letrero "más representativos, estéticos y que tengan mucho más que ver con la imagen";
en "En todos los paquetes", "una ventana de una finca cafetera que se abre y da paso a la imagen de nuestro café" (madera
natural); y que las características de "Elijas el paquete que elijas…" "tengan algún cambio al pasar el cursor". Diseño
aprobado el 2026-12-15. Sin estudio ni gasto: todo sale de Blender (`tools/blender/privados.py`).

- Letrero: los granos flotantes (varios sobre personas) se van; en su lugar un costal de fique de Blender derramando
  granos, con cerezas rojas y hojas de café, con la cámara de la foto (1,25 m, 26 mm equivalentes, horizonte medido), la
  luz del salón y sombras de contacto suaves, en el único trozo de piso sin personas (escritorio) o en la esquina del
  letrero junto a los botones (teléfono, donde la banda no enseña piso). Llega después del `load`, se funde, tres granos
  ruedan del saco al montón (34 fotogramas) y con ratón se mueve ≤ 3 px. Medido sobre sus píxeles opacos: nunca sobre
  las personas (rectángulos medidos en la foto) ni sobre un texto a 1440x900, 1366x657, 1024x768, 820x1180, 390x844 y
  360x740. Los granos del collage "Nuestro espacio" se quedan (flotan en los huecos oscuros, no tapan a nadie).
- Ventana: marco de madera envejecida con alféizar, dos postigos de cuarterones con bisagras de hierro y una matera con
  una mata de café; los postigos se abren con el scroll (CSS 3D, 0 → 150°: cerrados cuando la ventana asoma, abiertos
  cuando su centro llega al centro; reversible) y por el vano se ve la foto `cafe6`. Con movimiento reducido o sin JS,
  abierta. En WebKit sin composición acelerada (Playwright) el 3D se aplana: la cara visible la elige la clase
  `.is-dentro`, no `backface-visibility`.
- Características: icono en línea que se llena de café con su chorro y hace su gesto, subrayado de oro y texto corrido
  (solo puntero fino); sin tab stops (no son controles); en táctil se sirven una vez al entrar en pantalla; con
  movimiento reducido solo cambia el color.

| Comando | Resultado |
|---|---|
| `NYW_NUEVO=http://127.0.0.1:8097 npx playwright test` | 1216 pasan, 83 omitidas, 0 fallos |
| `... --project webkit` | 399 pasan, 34 omitidas, 0 fallos |
| `lcp.mjs .../brunch-privados.html 5`, rama (127.0.0.1:8097) / `main` servido igual (127.0.0.1:8094), misma sesión, dos rondas | móvil 1,66 y 1,65 s / 1,67 y 1,65 s, CLS 0 / 0; escritorio 2,33 y 2,32 s / 2,32 y 2,32 s, CLS ≤ 0,001 / ≤ 0,001 |
| ídem contra `http://localhost:8080` | móvil 1,66 / 1,65 s; escritorio 2,32 / 2,24 s (el mismo `main` en 127.0.0.1 da 2,32: la diferencia es del origen, no del código) |

LCP: una primera versión empeoraba el escritorio ~0,2 s. Tres causas, medidas por separado: las capas de la ventana como
`<img loading="lazy">` (Chromium las pedía durante la carga: la sección está a menos de ~2500 px), su CSS en el que bloquea
el render, y ~4 KB más de HTML (las capas y los iconos en línea), con los que Chromium (respuestas `no-store` y caché
desactivada en `lcp.mjs`) pedía dos veces `tokens.css`, `fonts.css` y `styles.css` (+48 KB durante la foto). Por eso el
HTML se queda casi como estaba (+0,2 KB) y la ventana y las tazas las pone `privados-capas.js` después del `load`.

Bytes: antes del LCP +2,5 KB sin comprimir (HTML +0,2, `privados.css` +1,3, `cotiza.js` +1,0). Después del `load`: el saco
48 KB en escritorio (`saco-d` 31 + `caida-d` 17) o 41 KB en el teléfono (23 + 18), la ventana 66 KB (marco 21, matera 14,
cuatro caras de postigo 30), código +26,5 KB (`privados.js` +9,4, `privados-efectos.css` +6,8, `privados-capas.css` 7,0,
`privados-capas.js` 3,3). Imágenes nuevas en el repo: 155 KB.

**Segunda pasada del saco (2026-12-17, revisión: "parece una bolsa de ropa a cuadros rosada"; granos gris violáceo).**
Costal de yute pesado con la boca doblada y floja, tejido irregular con fibras y pelusa, dorado-tostado a pardo; granos
espresso con la ranura visible y algo de brillo; luz casi neutra con un ambiente cálido más fuerte (sombra de contacto y
oclusión en el piso), desenfoque de 0,6 px y grano en la exportación. Más grande (40 cm hasta el doblez) y más atrás
(base en fy 0,91: a 1366x657 se ve entero), derrame más generoso, cerezas de 1,9 cm. Comprobado el color: el PNG y el WebP
dan los mismos píxeles (vista Standard, alfa sin premultiplicar); el tinte venía de los materiales y de los reflejos fríos.
La tira de la caída limpia el ruido de alfa 1-3 del shadow catcher (de 50 a 12 KB). Capa: escritorio 47,5 KB (`saco-d` 35,4
+ `caida-d` 12,2), teléfono 29,2 KB. `brunch-privados.spec.js`: 105 pasan, 9 omitidas (+ WebKit 35 / 3); LCP igual
(rama 1,67 / 2,32 s, `main` en 127.0.0.1 1,67 / 2,31 s).

## 20. Brunch privados sobre crema: sin el saco, granos inmersivos en el letrero y en "Nuestro espacio" (2026-12-17, rama `privados-crema`)

Pedido del dueño: "En el banner principal de Brunch privados, quita el saco de la imagen. Deja los granos de café con
inmersión, pero que el diseño sea más atractivo, y ponlos sobre el fondo. Ahora mismo el fondo es negro y, como los granos
son oscuros, no se ven: cambia el fondo a uno de nuestros tonos que los haga resaltar. Haz lo mismo en 'Nuestro espacio':
más granos, y cambia el fondo igual." Eligió el **crema**. Sin estudio ni gasto: los sprites salen de Blender
(`tools/blender/granos_crema.py`); ninguna foto con personas fue a un modelo.

- Letrero: fondo crema con un fundido cálido a latte en los bordes; h1 café oscuro, rótulo habano hondo (el habano da
  4,36:1 sobre crema), texto café, datos café oscuro con iconos habano, el círculo de la B café oscuro con letra crema,
  franja café oscuro; "Ver los paquetes" sigue de oro (tinta, sombra cálida; al pasar, café oscuro y crema), "Cotiza tu
  evento" en café. La barra del sitio no cambia. La foto (el LCP, mismos archivos, precargas y `sizes`) ya no se funde en
  negro: arco a la derecha desde 64 rem (como los arcos del local), tarjeta redondeada encima del texto en tableta y
  teléfono, con una sombra suave.
- "Nuestro espacio": de carbón a latte (entre "Cómo funciona", crema, y las preguntas, lienzo), con una luz crema detrás
  del collage; título tinta, texto y enlace café. Las fotos se siguen revelando con el café (vertido).
- Granos (`privados-granos.js` + `privados-granos.css`, después del `load`; con movimiento reducido la misma composición,
  quieta; sin JS, nada): un atlas de 8 granos tostados (ranura, tres cuartos, espalda, canto), una cereza, un par, una hoja
  y una ramita. Escritorio: una corriente que sale de detrás del hombro izquierdo del arco (la ramita con cerezas ahí, una
  hoja en el derecho), baja por el hueco entre el texto y la foto y acaba en granos grandes desenfocados recortados por
  los bordes; tableta y teléfono: una cascada desde la esquina de la tarjeta, junto a las líneas cortas, y granos sobre
  las esquinas de arriba de la foto (sin personas ahí). "Nuestro espacio": un racimo en el hueco grande junto a la foto
  ancha, granos junto al título, otros asomando detrás de las fotos, una hoja y granos junto a la foto con personas,
  nunca encima. Profundidad: tamaño, desenfoque de los cercanos, sombra de contacto (corta y oscura en los lejanos,
  larga y clara en los cercanos), parallax de scroll (cercanos más rápido que la página, lejanos más despacio), cursor
  (solo puntero fino, los cercanos más), flotación lenta; al llegar se asientan saliendo de la foto.
- Fuera: el saco y su caída (`saco()`, su CSS, `saco-*`/`caida-*`), los granos oscuros del collage (`granos()` de
  `privados.js`, `granos-sueltos/` y su script). `privados.py` sigue construyendo el saco; `privados-export.sh` solo lo
  exporta con `SACO=1`.
- Nada más dependía de que esas secciones fueran oscuras: `--c-linea-oscura` y los colores de iconos de la página son de
  "En todos los paquetes" (café) y del formulario (carbón), que no cambian; el contexto claro se devuelve en
  `.estacion--privados` (styles.css pone `.estacion` en el oscuro).
- `sizes` de la foto: se probó `(min-width: 64rem) 42vw, 92vw` (más fiel al marco), pero con condiciones de medio el
  emulador móvil de Playwright (Desktop Chrome + isMobile) pedía y cancelaba `cafe4-banda-960` (`base.spec.js` fallaba);
  queda `62vw`, que elige los mismos archivos que antes.

| Comando | Resultado |
|---|---|
| `NYW_NUEVO=http://127.0.0.1:8097 npx playwright test` | 1250 pasan, 82 omitidas, 0 fallos |
| `NYW_WEBKIT=1 ... --project webkit` | 410 pasan, 34 omitidas, 0 fallos |
| `lcp.mjs .../brunch-privados.html 5`, rama (127.0.0.1:8097) / `main` 0f912b0 servido igual (127.0.0.1:8093), misma sesión, dos rondas | móvil 1,69 y 1,68 s / 1,67 y 1,66 s, CLS 0 / 0; escritorio 2,36 y 2,34 s / 2,34 y 2,34 s, CLS ≤ 0,001 / ≤ 0,001; LCP = la foto en los dos (`cafe4-banda-m-640` / `cafe4-banda-960`) |

Bytes: antes del LCP +3,7 KB sin comprimir (`privados.css` +3,2, HTML +0,3, `cotiza.js` +0,2). Después del `load`: el atlas
94 KB (uno para todos los tamaños), `privados-granos.js` 25,7 KB (8,7 gzip) y `privados-granos.css` 3,6 KB; se van el saco
(47,5 KB en escritorio / 29,2 en el teléfono), los granos oscuros (10,5 KB), `privados.js` −13,7 KB y `privados-efectos.css`
−4,4 KB. Imágenes en el repo: +94 KB, −87 KB.

Pruebas nuevas (`brunch-privados.spec.js`): crema y latte aplicados, la foto en su marco sin fundido y nada del saco; AA de
cada texto del letrero y de "Nuestro espacio" en sus píxeles reales, por líneas, con los granos asentados; los granos
nunca sobre un texto ni (los de delante) sobre las personas a 1440x900, 1366x657, 1024x768, 820x1180, 390x844 y 360x740,
con `NYWGranosCrema.forzar()` en los dos extremos del parallax de cada escena por las cuatro esquinas del cursor y en la
posición de entrada (más 5 px de flotación); llegan después del `load` (un atlas ≤ 150 KB) y nunca son el LCP; se
asientan; con scroll el cercano sube y el lejano baja; con ratón responden al cursor (el cercano más) y vuelven, en táctil
no; con movimiento reducido, la misma composición quieta. `contraste.spec.js` lee de `privados.css` el color de cada texto
del letrero y del espacio y lo mide sobre crema y latte, más el botón y su hover, el círculo de la B, la franja y los
iconos. Granos puestos: letrero 15 (1440x900), 9 (1366x657 y 1024x768), 8 (820x1180), 7 (390 y 360); espacio 17, 16, 11,
8, 6, 6.

Entregables (vídeo 1440x900 de ~22 s y capturas a 1440, 1366, 390 y 360 con acercamientos de los granos) en el
scratchpad de la sesión, fuera del repo.

## 21. La oferta de 24 oz con Nueva York ("Skyline y metro") y la ventana de la finca más grande (2026-12-17, rama `home-skyline`)

Pedidos del dueño: la sección "Bebidas calientes de 24 oz por $10.000" de la home "se siente muy plana": que sea inmersiva,
con elementos representativos de Nueva York, "como hicimos con los granos de café"; de tres conceptos eligió **"Skyline y
metro"**. Y en Brunch privados, la ventana de la finca de "En todos los paquetes", "un poco más grande". Sin estudio ni
gasto: la escena es SVG generado (`tools/ritual/escena.mjs`); ninguna foto fue a un modelo.

- **La escena** (detrás de la foto en arco, en los tonos de la casa sobre el lienzo): de lejos a cerca, una silueta plana
  casi del color del lienzo; el skyline en línea fina habano con relleno crema (el Empire State entre la foto y el texto,
  una corona escalonada a lo Chrysler y torres asomando sobre el arco, depósitos de agua en los techos bajos, ventanas
  que se encienden al final); el puente colgante (torres de piedra con dos arcos ojivales, cables, tirantes en abanico,
  péndolas, tablero de celosía, el río en rayas); la vía elevada; y el tren (cuatro vagones en escritorio, tres en
  retrato): caja café, filete de oro, ventanas encendidas con halo, faro y el círculo de la línea C. Se dibuja con el
  scroll (stroke-dash, de la foto hacia fuera; los rellenos llegan al cerrarse cada contorno) y se deshace al subir;
  parallax por capas (lo lejano se queda más atrás); el tren entra por la izquierda cuando asoma la vía, frena y espera
  en el centro, sale por la derecha, y al subir vuelve. Vapor suave del vaso, solo con la sección en pantalla.
- **El letrero** "24 oz · Express" (como `.estacion`; la home no carga `metro.css`): panel de carbón con el filete claro,
  círculo de la línea C (Bebidas calientes), el punto de oro. Decorativo (`aria-hidden`), repite el título.
- **Acomodo** (en el `<style>` de la home, bajo `html[data-motion]`: desde el primer pintado, sin CLS; sin JS, el split de
  siempre): escritorio, la foto abajo a la izquierda sobre la banda de la vía y el texto arriba a la derecha, por encima
  de 21 rem donde pasan el puente y la ciudad baja; retrato y tablet, el texto arriba y la foto (64vw, máx. 25 rem) debajo,
  flanqueada por las dos torres del puente, con el skyline asomando sobre el arco y el tren al pie.
- **Carga**: `ritual.js` llega después del `load`; la escena (una variante: `escena-d.svg` desde 64 rem, `escena-m.svg`
  por debajo) y `ritual.css`, cuando la sección está a 1,5 pantallas. Movimiento reducido: todo dibujado, quieto, el tren
  parado en el centro, sin vapor.
- **Combos**, debajo: el mismo marcado que `main` (prueba con sha256).
- **La ventana**: escritorio, columna `1,12fr | 1fr` y marco al 92 % de 36 rem: 530 px a 1440 y 1366 (antes 403, +32 %),
  425 a 1024 (antes 355, +20 %; ahí la lista pasa a una columna para que ninguna fila se parta); tablet, apilada y centrada:
  471 px a 820 (antes 275, +71 %); teléfono, 77,5vw: 304 a 390 y 279 a 360 (antes 301 y 277): los postigos abiertos
  sobresalen ~14 % del marco por lado, así que ya estaba en el máximo que no los saca de la pantalla. Siguen la apertura
  con el scroll, la foto en el vano y los hovers; `sizes` de la foto ajustado.

Bytes: antes del LCP, la home +3,6 KB de HTML (+1,0 KB gzip: el letrero y el CSS del acomodo); Brunch privados +0 KB de
HTML y `privados.css` +1,2 KB (+0,4 gzip). Después del `load`, solo cerca de la sección: `escena-d.svg` 68 KB (17,5 gzip)
o `escena-m.svg` 34 KB (9,3 gzip), `ritual.js` 8,8 KB (3,7), `ritual.css` 3,8 KB (1,7).

| Comando | Resultado |
|---|---|
| `NYW_NUEVO=http://127.0.0.1:8097 npx playwright test` | 1279 pasan, 86 omitidas, 0 fallos |
| `NYW_WEBKIT=1 ... --project webkit` | 421 pasan, 34 omitidas, 0 fallos |
| `lcp.mjs http://127.0.0.1:8097/ 5`, rama / `main` c9b7845 servido igual en `127.0.0.1:8093`, misma sesión, dos rondas | móvil 1,60 y 1,60 s / 1,60 y 1,60 s, CLS 0,003 / 0,003; escritorio 1,62 y 1,62 s / 1,60 y 1,60 s, CLS 0 / 0; LCP = `f-000.webp` (el fotograma 0 de los banners) en las 40 cargas |
| `lcp.mjs .../brunch-privados.html 5`, rama / `main`, una ronda | móvil 1,68 / 1,65 s, CLS 0 / 0; escritorio 2,34 / 2,32 s, CLS 0,001 / 0,001; LCP = la foto del letrero en las dos |

Pruebas nuevas: `tests/ritual.spec.js` (en los tres proyectos y WebKit; ver CLAUDE.md) y en `brunch-privados.spec.js` "la
ventana, más grande" (anchos del marco por tamaño, la foto en el vano, cada característica en una línea, sin solaparse
con la lista ni el título) y el "abierta del todo, sin desbordar" ampliado a 820 y 1024.

## 22. La oferta de 24 oz: el metro elevado de Nueva York, fotorrealista (2026-12-18, rama `home-metro`)

Pedido del dueño: que la inmersión del metro de Nueva York en "Bebidas calientes de 24 oz por $10.000" "se vea REAL";
compartió tres fotos de referencia (un tren elevado al atardecer, el andén de 57 St, el letrero "Subway" de una
entrada). Eligió recrearlo en 3D (Blender 5.3, Cycles, Metal). Las fotos fueron solo referencia: no se calcaron, no se
subieron a ningún lado, no están en el sitio; sin estudio ni gasto. Reemplaza la escena SVG de la sección 21 (su
generador, sus SVG y `ritual.css` se borraron; quedan en git).

- **Look-dev** (punto de control, aprobado por el dueño: "Aprobado"): fijos del tren llegando y parado (escritorio),
  parado (móvil) y el letrero de cerca, compuestos a mano en la sección a 1440 y 390. Con la aprobación, cuatro ajustes:
  el punto de fuga a x ≈ 0,56 con desplazamiento de lente (el tren llega a la vista, nunca bajo la tarjeta) y la foto a
  22 rem; las fachadas cercanas con marcos, dinteles, alféizares, aires acondicionados, cornisas con dentículos,
  aparejo de ladrillo con hollín y chorreones, y 5 veces más bruma; el tren con uso (chorreones, faldón y bajos sucios,
  frente menos limpio, acero apagado entre brillos); y la comprobación de los bordes placa + capa sobre una placa real.
- **La escena** (`tools/blender/metro.py`, README): andén elevado al aire libre (franja amarilla táctil, bancas
  naranjas, faroles), dos vías (durmientes, rieles, tercer riel con su tabla, semáforos), pasarela de baranda naranja,
  avenida de ladrillo con tanques de agua y escaleras de incendio, skyline genérico con bruma cálida y una aguja tipo
  Empire State; sol a 3,5° casi en la línea de la vía (el costado de acero se enciende rasante). El tren: 6 carros de acero
  inoxidable cepillado, puertas y ventanas con hueco, interior iluminado, frente negro con faros y el letrero LED ámbar
  "24 oz Express"; ni MTA, ni "New York City Transit", ni rutas reales. Su sombra (larga, hacia la cámara) es una malla
  proyectada según el sol dentro de la capa del tren.
- **Secuencia**: placa (todo menos el tren; la cámara no se mueve) + capas del tren con alfa recortadas a su caja.
  Escritorio 72 fotogramas 1600x900, móvil 48 fotogramas 720x1560 (su propia cámara en retrato). Render: placa ~28 s,
  capa ~6 s (128 muestras), un proceso por imagen. Bytes: d 1217 KB (primera pasada 368 KB), m 698 KB (226 KB); fijos
  52 / 38 KB; letrero 11 KB; `ritual.js` 10,2 KB.
- **Bordes placa + capa**: compuestos con ffmpeg sobre la placa real (frente, ruedas sobre los rieles, canto del andén
  delante de los bogies): sin halos ni huecos. El receptor de sombras de Cycles se descartó (recoge la bruma y la luz
  indirecta: 106–215 KB por fotograma; lecciones).
- **El letrero de la entrada**: render ortográfico (fundición verde con friso de rombos y puntas, farol de globo verde y
  blanco, panel negro vacío) y encima, en HTML, "Subway" y el círculo de la línea C con "24 oz · Express"; decorativo.
  Contraste medido sobre los píxeles del panel (texto transparente, percentil 2 del fondo): "Subway" 15,2:1 y la
  línea "24 oz · Express" 15,4:1; el título, la entradilla y el enlace sobre la tarjeta / el velo, 11,8–14,3:1.
- **Acomodo**: escritorio, la escena a todo el ancho (16:9, `min-height: 56.25vw`), la foto abajo a la izquierda y el
  texto en una tarjeta crema arriba a la derecha; el tren entre las dos. Retrato y tablet: el texto arriba sobre un velo
  crema, el tren parado debajo y la foto al pie. Sin JS y con movimiento reducido: el mismo acomodo con el tren parado.
- **Motor** (`ritual.js`, las reglas de `banners.js`): después del `load`, a 1,5 pantallas; primero una capa de cada 4,
  luego el resto en una ventana; decodificar antes de dibujar; sonda del primer dibujo; svh; reintentos; con o sin Lenis;
  al subir, retrocede.
- **Pruebas** (`tests/ritual.spec.js`, reemplazada): ver CLAUDE.md. Suites (la rama en :8097): Chromium (escritorio, móvil, tablet) 1279 pasan, 89 omitidas, 0 fallan; WebKit 420
  pasan, 36 omitidas, 0 fallan.
- **LCP / CLS** (`node tools/medicion/lcp.mjs <url> 5`, 127.0.0.1, la rama en :8097 y `main` en :8094, misma sesión):

  | | `main` LCP | rama LCP | `main` CLS | rama CLS |
  |---|---|---|---|---|
  | móvil (390, DPR 3) | 1,60 s | 1,62 s | 0,003 | 0,003 |
  | escritorio (1440) | 1,62 s | 1,63 s | 0 | 0 |

  Mismo elemento LCP (el fotograma 0 de los banners) y los mismos fotogramas pedidos; la diferencia (+0,01–0,02 s) está
  dentro de la variación entre corridas. Nada del metro se pide antes del `load` (probado).
- **Entregables**: video de 20 s a 1440x900 (el tren llega y frena con el scroll y retrocede al subir) y capturas a
  1440, 1366, 390 y 360 en `scratchpad/home-metro/`.

## 23. El metro real: tren más realista, la foto de 24 oz como valla gigante y la tarjeta con marco de café (2026-12-18, rama `metro-real`)

Pedidos del dueño: "que el tren que llega sea un poco más realista, como el metro"; "integra bien la foto que había, la
de la mano con el vaso, en la inmersión; no se ve bien"; "el cuadro blanco con la información de la bebida debería tener
un marco con diseño cafetero"; y, en la segunda vuelta, "ponle reflectores a la imagen que integraste en la pared del
edificio, que parezca una valla gigante". Sin estudio ni gasto; la foto de 24 oz solo como textura local de Blender
(nunca a un modelo ni a un servicio); las fotos de referencia del dueño, solo referencia.

- **Look-dev** (punto de control; el dueño: "continua"): fijos del tren llegando y parado (escritorio), parado (móvil),
  el frente de cerca y la tarjeta con su marco a 1440 y 390. Con la aprobación: la valla más clara (más luz, menos
  bruma, sobre todo en el móvil), los adornos nunca recortados, la valla entera a 1024, el tren más grande en el móvil,
  adornos más de café (menos hojas, más granos y cerezas de varias maduraciones, tallos leñosos); y la valla gigante con
  reflectores.
- **El tren** (`metro.py`: `frente`, `cara_frente`, `detalles_carro`, `bogie`, `mat_acero`): nariz de acero con borde
  redondeado y cara con huecos de verdad; paneles negros con parabrisas, gomas y limpiaparabrisas; faros con lente y
  bisel, pilotos y marcadores; puerta de acero con ventana; letrero LED; placa 2412; defensa estriada, enganche,
  bocinas; cabina oscura detrás del vidrio. Costados con marcos de puerta, juntas, remaches, bandas de roce, letrero
  lateral y números; techo con nervaduras y aire acondicionado; fuelles y barreras entre carros; bogies con resortes,
  zapatas, cilindros y motores. Acero anisótropo; desenfoque de movimiento leve (la velocidad de la frenada, 1/25 s).
  Ni MTA ni rutas reales.
- **La valla** (`valla`): la foto en una medianera de ladrillo junto al elevado, 8 x 10 m (4:5: la mano y el vaso
  enteros), marco hondo con bisel, pasarela con baranda y ménsulas, escalera de gato, caja eléctrica, cinco reflectores
  en brazos largos con su resplandor, derrame en el ladrillo y haces tenues en la bruma. Nunca la tapa el tren (probado
  con la caja de su marco en el manifest, en todos los fotogramas de las dos variantes) ni la tarjeta.
- **El marco de café** (`marco_cafe.py`, CSS): filete habano, marco café oscuro, franja crema y filete de oro; ramitas,
  cerezas y granos en dos esquinas (render de Blender) y una taza dorada arriba al centro. Probado: los píxeles opacos de
  los adornos no tocan ningún texto y nada se recorta, en 6 tamaños.
- **La foto en arco de HTML ya no está**: la escena es `role="img"` con la descripción de siempre ("Bebida caliente de
  24 oz frente al letrero NY de metal, …"). Ningún LCP ni prueba depende de ella.
- **Acomodo**: escritorio, la escena siempre al ancho (sin recorte a los lados; si la tarjeta alarga el bloque,
  1024-1279, arriba se funde en el cielo): la valla entera y el punto de fuga a la izquierda de la tarjeta en todos los
  anchos. Móvil: cámara nueva al borde del andén (27 mm): la valla a la izquierda y el frente del tren parado a la
  derecha, más grande que antes; el punto de fuga dentro del cuadro (el tren se ve llegar desde el fondo).
- **Render**: placa d ~59 s, m ~40 s (256 muestras); capa del tren ~6-7 s (128). Los volúmenes de la valla (haces y
  halos) se ocultan en las capas del tren: el holdout no los recorta y dejaban ~100 KB de ruido de alfa por capa
  (primer intento: d 8,3 MB); sin ellos, lo de abajo.
- **Bytes**: d 72 capas + placa = 1176 KB (primera pasada 363 KB; presupuesto 2,5 MB / 600 KB); m 48 + placa = 723 KB
  (239 KB; presupuesto 1,5 MB); fijos d 62 KB / m 45 KB; esquinas del marco 21 + 20 KB; `ritual.js` sin cambios.
- **Pruebas** (`tests/ritual.spec.js`, actualizada: la escena descrita como `role="img"`, sin la foto en arco; los adornos
  sin tocar texto ni recortarse en 6 tamaños; la valla entera, sin la tarjeta encima y nunca tapada por el tren, en las
  dos variantes, con `manifest[v].valla`; el tren nunca bajo la tarjeta a 1440, 1366 y 1024). Suites (la rama en
  :8097): Chromium (escritorio, móvil, tablet) 1280 pasan, 91 omitidas, 0 fallan; WebKit 420 pasan, 37 omitidas, 0
  fallan.
- **LCP / CLS** (`node tools/medicion/lcp.mjs <url> 5`, 127.0.0.1, la rama en :8097 y `main` (exportado con `git
  archive`) en :8094, misma sesión):

  | | `main` LCP | rama LCP | `main` CLS | rama CLS |
  |---|---|---|---|---|
  | móvil (390, DPR 3) | 1,60 s | 1,56 s | 0,003 | 0,003 |
  | escritorio (1440) | 1,62 s | 1,58 s | 0 | 0 |

  Mismo elemento LCP (el fotograma 0 de los banners) y los mismos fotogramas pedidos; nada del metro antes del `load`.
- **Entregables** (`scratchpad/metro-real/`): `metro-1440.mp4` (22 s a 1440x900: llega, frena, retrocede al subir),
  capturas a 1440, 1366, 1024, 390 y 360 (parado y llegando; el bloque entero en móvil), `valla-detalle.jpg` y
  `frente-detalle.jpg`, y los fijos del look-dev en `lookdev/`.

## 24. Brunch y eventos privados: "De la finca a NY" (2026-12-21, rama `finca-ny`)

Diseño aprobado: `docs/superpowers/specs/2026-12-21-home-privados-finca-ny-design.md`. Todo en Blender (Cycles, Metal),
sin Atelier ni modelos generativos (US$0); la foto `cafe4` (con personas) solo se usa en la página, como siempre.

- **Escena** (`tools/blender/finca_ny.py`, README): desde el pretil de una terraza al atardecer; la taza de NY Workcafe
  (taza y sticker de `bebidas.py`/`latte.py`) con una ramita de café y granos; el vapor se abre en dos arcos hacia los
  dos mundos. Izquierda: la loma con ~5.900 cafetos en surcos (cerezas rojas y pintonas), guaduales, sombrío, la loma
  alta con palmas de cera, bruma y la cordillera. Derecha: ladrillo, escaleras de incendio, tanques de agua, el skyline
  en la bruma. Sin marcas. Look-dev revisado en fijos (`crudo/finca-ny/ld/`): se corrigieron cafetos ralos (ahora
  cónicos y tupidos), árboles de sombrío de esferas (ahora racimos de hojas), guadua de cañas sueltas, cielo gris (grupo
  de cielo propio, dorado) y un vapor que no se leía sobre el cielo claro (arcos que bajan sobre las lomas y el ladrillo).
- **Capas** (`tools/blender/finca-ny-render.sh` + `tools/media/finca-ny-export.py`): `fondo` (opaca), `medio` y `taza`
  (alfa, recortadas), `fijo` (compuesto). d 1920x800 (12:5, desde 48 rem), m 780x975 (4:5, cámara propia).

| Archivo (KB) | fondo | medio | taza | capas | fijo |
|---|---|---|---|---|---|
| d | 9,8 | 156,2 | 223,6 | 389,6 | 97,6 |
| m | 3,6 | 45,8 | 106,0 | 155,4 | 28,3 |

  (Cifras tras la vuelta de realismo de abajo; la primera versión pesaba d 319 / m 144 KB de capas.) Con el motor
  (`finca-ny.js`, 14,5 KB sin minificar), el atlas de granos (91,9 KB, el mismo de Brunch privados, en caché si ya se
  visitó esa página) y `privados-granos.css` (3,5 KB): **d ≈ 500 KB, m ≈ 265 KB** añadidos, todo después del `load` y
  solo cerca de la sección (presupuesto pedido: ≤ ~700 / ≤ ~450 KB). Con movimiento reducido o sin JS: solo el fijo
  (98 / 28 KB, perezoso).
- **LCP/CLS** (`node tools/medicion/lcp.mjs <url> 5`, perfil estricto; main 06d016f en 127.0.0.1:8080, la rama en
  127.0.0.1:8097, mismo `http-server`): main móvil 1,59 s / CLS 0,003, escritorio 1,59 s / CLS 0; rama móvil 1,58 s /
  CLS 0,003, escritorio 1,60 s / CLS 0. Mismo elemento LCP (`f-000.webp`) y los mismos fotogramas pedidos.
- **Pruebas**: `tests/home-privados.spec.js` (ver CLAUDE.md). Resultados de las suites completas: abajo.
  - `NYW_NUEVO=http://127.0.0.1:8097 npx playwright test` (escritorio, móvil, tablet): 1302 passed, 93 skipped, 3 failed:
    `fundacion.spec.js` "SEO conservado" (móvil, tablet) y "sin Material Symbols…" (tablet), por tiempo (30 s). Solo,
    "Material Symbols" pasa; "SEO conservado" se queda cargando el sitio viejo en :8081 (sus Google Fonts externas no
    responden desde este equipo) y falla igual **contra main** en :8080 (3 de 3 con `--repeat-each 3`): es la red, no la rama.
  - `NYW_WEBKIT=1 NYW_NUEVO=http://127.0.0.1:8097 npx playwright test --project webkit`: 428 passed, 38 skipped, 0 failed.
- **Para el dueño**: de cerca, las fachadas de Nueva York todavía se leen algo de maqueta (muros planos, ventanas
  regulares) y la loma cafetera es más suave que una foto; a tamaño de página (1440 px) la escena se lee bien. Las
  hojas de la ramita del pretil enseñan el envés claro (curvadas). Entregables en el scratchpad (`finca-ny/`):
  capturas a 1440, 1024, 390 y 360, `escena-detalle.jpg` y `finca-ny-1440.mp4` (≈18 s, baja y sube).
- **Vuelta de realismo (2026-12-23)**, tras la revisión ("NY parece una maqueta", "todo lavado en sepia", "el cafetal
  turbio", "el vapor parece una fuente", "envés blanco"): edificio de ladrillo cercano con fachadas de verdad, bruma solo
  pasados 230 m y luz de cielo fría en las sombras, cafetos cercanos sobre el pretil, guadua con nudos, vapor en hilos
  asimétricos, hojas de la ramita oscuras (detalle en `tools/blender/README.md`). Bytes: la tabla de arriba.
  LCP/CLS de nuevo (mismo perfil): main móvil 1,58 s / CLS 0,003, escritorio 1,59 s / CLS 0; rama móvil 1,59 s /
  CLS 0,003, escritorio 1,60 s / CLS 0; mismo elemento LCP. Suites: Chromium (escritorio, móvil, tablet) **1305 passed,
  93 skipped, 0 failed** (esta vez "SEO conservado" pasó: depende de la red hacia las fuentes externas del sitio viejo,
  falla igual en main cuando no responden); WebKit **428 passed, 38 skipped, 0 failed**; `home-privados.spec.js` 25/25.

## 25. Scroll corto en la home: los efectos de inmersión con la mitad de scroll (2026-12-23, rama `scroll-corto`)

Pedido del dueño: "que todos los efectos de inmersión de la página principal necesiten menos scroll para ejecutarse,
que sea muy amigable al usuario y no pierda la dinámica cuando esté navegando"; eligió **la mitad de scroll por
efecto**. Solo tiempos en CSS/JS (ningún render nuevo).

- **Banners** (`home.css`, `banners.js`): el 02 y el 03 suben sobre el banner anterior (`--bn-solapa-2` 0,43 y
  `--bn-solapa-3` 0,34 escenarios, solo con movimiento y desde 30rem de alto), el aterrizaje del vaso pasa de 0,35 a
  0,18 escenarios (`--bn-aterriza` = `ATERRIZA`). Cada banner conserva su alto, así en su reposo se ve igual que antes;
  la frontera entre dos tramos es la mitad del solape (`zonas()`), los títulos se funden antes (`TITULO` [0,1, 0,2],
  antes [0,22, 0,46]), la pausa del reposo es ±0,05 banner (antes 0,1) y el texto del 03 entra en [−0,05, −0,01] (con
  [−0,08, −0,01] pisaba un momento el grupo flotante en 390x844, también en main). Mientras banners.js no toma las capas
  (`.is-capas`), el título y el texto del 02 y del 03 (que ahora quedan bajo la primera pantalla) no se ven
  (`bn-espera`, 4 s como mucho).
- **Intro granos** (`granos.js`, `home.css`): `TRAMOS` `[0,34, 0,55, 0,3, 0,55, 0,36]` = 2,1 pantallas (antes 4,15), la
  sección mide 3,1 escenarios (antes 5,15); las costuras pasan de 0,42 a 0,32 escenarios para que T1 empiece con la de
  arriba fuera del escenario y T2 termine antes de la de abajo (la prueba de las costuras compara esos fotogramas con las
  fotos quietas). `CERCA` 0,9 pantallas (antes 1,5): con la sección más arriba, 1,5 la pedía al cargar; 0,9 la pide con
  el primer scroll (~40 px). En escritorio la costura de abajo ya no llega al enlace: nada se vela al soltarse (la
  prueba lo exige solo si la costura alcanza el texto).
- **Metro** (`ritual.js`): fotograma 0 con el centro de la franja del tren en el borde de abajo, el último al 72 %
  (`PARA`; antes, del borde de la franja asomando al centro en el 62 %).
- **Carga**: la animación pasa el doble de rápido por px, así que la ventana de fotogramas mira el doble de lejos hacia
  donde va el scroll: banners 48 adelante / 8 atrás (antes ±24; retenidos ≤ 56 + 16 + 1 + protegidos), granos 28 / 6
  (antes ±14; `limite` 48 de 96). En los banners, si falta el fotograma exacto se dibuja uno de atrás (no se adelanta al
  fijo del banner siguiente y vuelve). Tras el `load`, sin scroll, la home pide 27 fotogramas de banners en móvil (antes
  16, ~+120 KB) y 52 en escritorio (antes 29, ~+350 KB).
- Sin cambios: reduced motion, sin JS, pantallas bajas; los revelados de `motion.js` (88-90 % de la pantalla) y la
  finca (parallax al pasar, sin fijar el scroll).

| Scroll por efecto | 1440x900 main | 1440x900 rama | 390x844 main | 390x844 rama |
|---|---|---|---|---|
| Banners (escenario fijo) | 1573 px (1,75 pant.) | 795 px (0,88) | 1482 px (1,76) | 749 px (0,89) |
| Intro granos (escenario fijo) | 3436 px (3,82) | 1739 px (1,93) | 3237 px (3,84) | 1638 px (1,94) |
| Metro (del fotograma 0 al tren parado) | 508 px (0,56) | 252 px (0,28) | 420 px (0,50) | 236 px (0,28) |
| Alto de la home | 14239 px (15,8 pant.) | 11763 px (13,1) | 14201 px (16,8) | 11869 px (14,1) |

- **LCP/CLS** (`node tools/medicion/lcp.mjs <url> 5`, perfil estricto; main c340071 en 127.0.0.1:8080, la rama en
  127.0.0.1:8097): main móvil 1,60 s / CLS 0,003, escritorio 1,61 s / CLS 0; rama móvil 1,62 s / CLS 0,003,
  escritorio 1,64 s / CLS 0. Mismo elemento LCP (`f-000.webp`).
- **Fotogramas a tiempo** (bajando a ritmo constante, `objetivo` contra `dibujado` en cada rAF): en local, a 500 y
  700 px/s, banners ≤ 2 fotogramas de retraso y granos y metro 0. Con la red limitada por CDP a 10 Mbit/s y 60 ms, en
  frío: granos y metro siguen a tiempo; los banners se retrasan más que en main al bajar rápido (la secuencia d, 2,4 MB,
  se recorre en la mitad de scroll): a 250 px/s, 71 muestras con > 6 fotogramas de retraso en escritorio (main 20) y 9
  en móvil (main 0). El vaso se queda atrás un momento, nunca un hueco ni un salto adelante.
- **Pruebas** actualizadas: los recorridos (`banners` ~0,4 escenarios entre reposos y sticky 0,85-1,05; `granos` total
  1,9-2,2, sección = 1 + total escenarios, pausas que cubren las costuras; `ritual` el tren para entre el 76 % y el
  70 %), la puerta de carga de la intro (`CERCA`), `irA` de los banners por zonas (`estado().zonas`).
  - `NYW_NUEVO=http://127.0.0.1:8097 npx playwright test` (escritorio, móvil, tablet): **1305 passed, 93 skipped,
    0 failed**.
  - `NYW_WEBKIT=1 NYW_NUEVO=http://127.0.0.1:8097 npx playwright test --project webkit`: **428 passed, 38 skipped, 0 failed**.
- Entregables en el scratchpad (`scroll-corto/`): `antes-despues.md`, `home-390.mp4` y `home-1440.mp4` (de arriba
  abajo a 500 px/s), capturas de cada reposo y la comparación de reposos main/rama.

## 26. "Te esperamos en la Calle 22 # 23-23": del aire a la esquina (2026-12-28, rama `ubicacion-aire`)

Diseño aprobado: `docs/superpowers/specs/2026-12-28-home-ubicacion-aire-design.md`. Pedido del dueño: la ubicación
inmersiva, con el mismo esquema de las otras escenas, porque "puede ayudar de guía para que los clientes conozcan nuestra
ubicación". Todo en Blender (Cycles, Metal), sin Atelier ni modelos generativos (US$0).

- **Datos y coordenadas** (`tools/blender/ubicacion_datos.py`): OpenStreetMap por Overpass (User-Agent genérico, sin
  datos personales; © colaboradores de OpenStreetMap, ODbL, crédito siempre visible bajo la escena) y relieve SRTM
  (teselas terrarium abiertas de AWS). La puerta: el cruce de los ejes de la Calle 22 y la Carrera 23 en OSM, 23 m por
  la Calle 22 hacia el sur, sobre la fachada oeste del Edificio Concha López (way 538813982): **5.0668466,
  −75.5175604**. Comprobación: `mapa.webp` y el JSON-LD usan 5.0668299, −75.517433, el centro de la huella del mismo
  edificio (unos 14 m al este de la puerta, dentro del edificio); Nominatim ("Edificio Concha López Manizales") devuelve
  esa misma huella, way 538813982 "Edificio Concha Lopez, Calle 22 Cauca", 8 pisos en OSM, centro 5.0668280,
  −75.5174242, y su borde oeste, −75.5175608, es la longitud de la puerta. El pin queda en la calzada de la Calle 22 frente a la puerta (5,4 m al oeste, para que se vea desde la calle).
- **Referencias** (distancia a pie desde la puerta por la red de calles de OSM, `--distancias`; la Plaza se cruza a
  pie): Catedral Basílica **41 m** (cruzando la Carrera 23; en línea recta 31 m) → "40 m"; Plaza de Bolívar **98 m**
  (cruzando la Carrera 23 y la 22) → "1 cuadra"; Gobernación de Caldas 176 m (2 cuadras) y Palacio de Justicia 46 m
  (cruzando la Calle 22) se calcularon pero no se rotulan (la Gobernación se amontonaba con la Plaza y el Palacio real es
  una torre que el volumen genérico no reconoce). En la escena, en HTML: los letreros verdes "Carrera 23" / "Calle 22"
  (estilo Nueva York, sin logos) en la esquina, "Catedral Basílica · 40 m", "Plaza de Bolívar · 1 cuadra" y
  "NY Workcafe · Local 102" sobre el pin.
- **Escena** (`tools/blender/ubicacion.py`, README): ~11.800 edificios de OSM con fachadas procedurales, calles con
  andenes y adoquín donde OSM dice `sett`, faroles, carros, árboles, la Catedral modelada sobre su huella (torre central
  de ~106 m), la Plaza con el Bolívar Cóndor, casas y luces lejanas a 9 km, las cordilleras a 100 km y el Nevado del
  Ruiz; bruma solo pasados 1,5 km. La cámara baja de 1.250 m sobre el noroeste (sol a 7,5°, dorado) hasta ~85 m sobre
  la esquina noroeste de la Plaza de Bolívar, mirando al sureste (sol a 3,6°, se encienden vitrinas, ventanas, faroles
  y los reflectores de la Catedral): la Plaza, la Catedral, la esquina y, 23 m más allá, el pin (ronda de pulido, abajo).
  d 1920x1080 (18 fotogramas, 64 spp, ~60 s cada uno en el M3) y m 1080x1920 (14 fotogramas, cámara propia vertical);
  fijos a 192 spp.
- **Bytes** (`tools/media/ubicacion-export.py`): fotogramas d 960x540 q 34, m 432x768 q 40 (se ven pasar; a 1280x720
  q 58 la secuencia d pesaba 2,2 MB); fijos d 1600x900 q 66, m 900x1600 q 72. (Primera versión, antes de la ronda de
  pulido: d 1146,4 KB, m 574,7 KB; el final nuevo, más cerca, tiene más detalle.)

| KB | fotogramas | fijo | manifest | ubicacion.js | total |
|---|---|---|---|---|---|
| d | 997,0 (18) | 153,1 | 9,0 | 10,7 | **1169,9** |
| m | 512,8 (14) | 126,4 | 9,0 | 10,7 | **658,9** |

  Presupuesto pedido: d ≤ ~1,2 MB, m ≤ ~700 KB. Todo después del `load` y solo a 1,5 pantallas de la escena (antes,
  ninguna petición: probado). Con movimiento reducido o sin JS: solo el fijo (153,1 / 126,4 KB, perezoso).
- **Scroll**: la bajada ocupa **0,8 pantallas** (el borde de arriba de la escena del 90 % al 10 % de la pantalla; 720 px
  en 1440x900, 675 px en 390x844), sin fijar el scroll. Con la cámara suavizada, los últimos fotogramas casi no se
  mueven: la llegada se lee hacia p ≈ 0,75. La sección crece porque la escena es más grande que el mapa: 1111 → 1574 px
  en 1440x900, 1056 → 1559 px en 390x844 (home 11763 → 12226 y 11869 → 12372 px).
- **LCP/CLS** (`node tools/medicion/lcp.mjs <url> 5`, perfil estricto; main cb78c6e en 127.0.0.1:8080, la rama en
  127.0.0.1:8097): main móvil 1,62 s / CLS 0,003, escritorio 1,64 s / CLS 0; rama móvil 1,64 s / CLS 0,003, escritorio
  1,66 s / CLS 0. Mismo elemento LCP (`f-000.webp` de la intro) y los mismos fotogramas pedidos (27 / 52).
- **Pruebas**: `tests/home-ubicacion.spec.js` (contenido y enlaces de Google Maps y WhatsApp sin cambios, crédito OSM
  visible fuera del enlace, las demás secciones byte a byte iguales a main, AA, carga perezosa, 0,8 pantallas sin fijar
  y retroceso, etiquetas ≥ 12 px dentro de la escena y sin pisarse, presupuesto, movimiento reducido, sin JS, pantalla
  baja); `tests/home.spec.js` (el mapa: dos enlaces a Google Maps, ningún iframe). `banners.spec.js` exige que la home
  use cada archivo de `assets/img/ny/`: se quitaron los `brooklyn-pasarela-noche-*` (y su línea de `ny-fondos.sh`).
  - `NYW_NUEVO=http://127.0.0.1:8097 npx playwright test` (escritorio, móvil, tablet): **1335 passed, 93 skipped, 0 failed** (la primera vuelta, 1334 + 1 failed: el `banners.spec.js` de los archivos de `assets/img/ny/`, antes de quitar la pasarela de noche).
  - `NYW_WEBKIT=1 NYW_NUEVO=http://127.0.0.1:8097 npx playwright test --project webkit`: **438 passed, 38 skipped, 0 failed**.
- **Ronda de pulido (2026-12-28/29)**, tras la revisión ("el grupo flotante tapa 'Abrir el mapa' en el móvil", "el pin
  es pequeño y los letreros verdes lo tapan", "las etiquetas de escritorio son muy pequeñas"):
  - **Final nuevo**: desde el eje de la Calle 22 la esquina quedaba justo detrás del pin (misma calle, 23 m). La bajada
    termina ahora a ~85 m sobre la esquina noroeste de la Plaza de Bolívar mirando al sureste (d 22 mm, m 17 mm con el
    sensor vertical de 24 mm): la Plaza (solo d), la Catedral, la esquina y el pin separados, el Nevado al fondo. Se
    probaron antes, en fijos a baja resolución, finales desde el oeste (la torre del Edificio Atlas, 23 pisos, tapaba
    la calle) y desde más alto (sin cielo). Re-render completo (18 + 14 fotogramas y los dos fijos).
  - **Pin**: cabeza de 8,5 m a 26 m (un marcador más alto que una casa), logo en crema sobre carbón (con el disco
    crema se lavaba), aro de luz en el piso y un foco cálido que deja un charco en la calle; en el andén frente a la
    puerta. La etiqueta "NY Workcafe · Local 102" (carbón, borde y palo dorados) apunta a su cabeza; los letreros
    "Carrera 23" / "Calle 22" van a la izquierda del poste de la esquina (andén del Edificio Sanz) y no tocan el pin
    (prueba: la franja del pin queda libre).
  - **Etiquetas a escala**: `container-type: inline-size` en la escena y tamaños en `cqi` con `clamp`: 13 px en el
    móvil, ~17 px (los letreros ~18) en la escena de 1440 (prueba: ≥ 15 px con escena ≥ 1300 px). En la bajada, si una
    píldora se saldría por un lado, `ubicacion.js` la corre (el palito y el punto siguen en el ancla).
  - **Grupo flotante**: el enlace es ahora "Ver en Google Maps"; en el móvil el renglón va a la izquierda, en columna,
    con el ancho del grupo flotante libre a la derecha (prueba a 360, 390 y 430 px: enlace y crédito siempre a su
    izquierda); desde 48 rem, centrado con ese margen a los dos lados.
  - LCP/CLS de nuevo (mismo perfil; main en :8080, la rama en :8097): main móvil 1,62 s / CLS 0,003, escritorio
    1,63 s / CLS 0; rama móvil 1,66 s / CLS 0,003, escritorio 1,67 s / CLS 0. Mismo elemento LCP (`f-000.webp`) y los
    mismos fotogramas pedidos (27 / 52): la escena no carga nada antes del `load`.
  - Suites (tras el último cambio): `NYW_NUEVO=http://127.0.0.1:8097 npx playwright test` **1336 passed, 95 skipped,
    0 failed**; `NYW_WEBKIT=1 … --project webkit` **438 passed, 39 skipped, 0 failed**. Las pruebas nuevas: grupo
    flotante a 360/390/430, franja del pin libre, ≥ 15 px a 1440 y ninguna píldora fuera de la escena en la bajada.
- **Para el dueño**: de lejos la escena se lee como una foto aérea (relieve real, el Nevado, la ciudad sobre la
  cuchilla); de cerca, los edificios del centro siguen siendo volúmenes con fachadas genéricas (alturas estimadas cuando
  OSM no las trae, ningún edificio real reconocible salvo la Catedral, que es una aproximación) y el Concha López es un
  volumen genérico (no hay foto de la fachada). El pin es un marcador simbólico (más alto que el edificio), no una
  escultura en la calle. Entregables en el scratchpad (`ubicacion-aire/`): `seccion-1440.png` y `seccion-390.png` (a la
  izquierda, a un 30 % de la bajada; a la derecha, el final), `seccion-completa-1440.png` y `seccion-completa-390.png`
  (la sección entera al final: título, botones, escena, enlace y crédito, horario, teléfono y dirección),
  `escena-final-1440.jpg` y `escena-final-390.jpg` (los fijos a resolución completa) y `ubicacion-1440.mp4` /
  `ubicacion-390.mp4` (bajando a ritmo constante).

## 27. "Te esperamos en la Calle 22 # 23-23": un movimiento más armónico (2026-12-29, rama `ubicacion-suave`)

El dueño: "quiero que el movimiento no se vea tan brusco, que sea más armónico". Misma escena, mismo plano final (el
aprobado, sin volver a renderizarlo: la proyección de las anclas coincide exacta) y mismas 0,8 pantallas de scroll.

- **Qué lo hacía brusco**, medido en los `.json` de la secuencia anterior (`tools/blender/ubicacion_flujo.py CARPETA`): el
  café iba a un lado del cuadro, al otro y volvía; la cámara se acercaba a tirones; con 18/14 fotogramas el fundido
  mostraba dos imágenes corridas; y la imagen seguía al scroll sin suavizado (un tirón del dedo o un paso de la rueda =
  un salto).

| por paso entre fotogramas | d antes | d ahora | m antes | m ahora |
|---|---|---|---|---|
| fotogramas | 18 | 30 | 14 | 26 |
| el café cambia de sentido en x / y | 2 / 3 | **0 / 0** | 2 / 4 | **0 / 0** |
| camino del café en el cuadro / desplazamiento neto | 0,81 / 0,33 | **0,20 / 0,20** | 1,35 / 0,41 | **0,17 / 0,17** |
| paso mayor del café (fracción del cuadro) | 0,127 | **0,011** | 0,314 | **0,011** |
| acercamiento, pico | 74 % | **18 %** | 94 % | **22 %** |
| acercamiento, pico / mediana | 3,11 | **1,38** | 2,69 | **1,46** |
| giro total de la cámara | (iba y volvía) | 3,8° | (iba y volvía) | 2,9° |

- **El trayecto** (`tools/blender/ubicacion_camino.py`): un solo gesto respecto al café (distancia en logaritmo, rumbo,
  elevación, sitio del café en el cuadro, lente) con un solo avance de rampas suaves. Antes del render final se vio un
  animático de todos los fotogramas (hoja de contactos y diferencias entre vecinos: suben y bajan una sola vez).
- **Entre fotogramas** (`ubicacion.js`, WebGL): los dos vecinos se llevan a la cámara intermedia antes de mezclarlos. Medido
  en el animático contra el fotograma real del medio (saltándose uno): error medio 22-28 niveles con el fundido simple,
  8-12 alineando (el ruido del animático incluido). Sin WebGL, el fundido simple.
- **La reproducción**: lo que se ve persigue al scroll con una constante de 0,13 s; a los 140 ms sin scroll sigue en el mismo
  sentido hasta el fotograma entero más cercano (menos de uno; en la revisión, una pausa entre dos dejaba un fantasma en la
  torre de la Catedral) y el rAF se detiene; al subir, igual. El fijo nítido entra entre p 0,9 y 0,98 (la cámara ya casi no se mueve: 0,7 % de acercamiento).
  Las etiquetas, entre 0,64 y 0,9. El pin baja con la cámara, sin rebote.
- **Bytes** (fotogramas d 960x540 q 30, m 432x768 q 28; los fijos, byte a byte los de antes):

| KB | fotogramas | fijo | manifest | ubicacion.js | total | presupuesto |
|---|---|---|---|---|---|---|
| d | 1371,3 (30) | 153,1 | 17,9 | 17,8 | **1560,1** | 1600 |
| m | 682,1 (26) | 126,4 | 17,9 | 17,8 | **844,2** | 900 |

- **LCP/CLS** (`node tools/medicion/lcp.mjs <url> 5`; main 24fb638 en :8080, la rama en :8097): main móvil 1,71 s / CLS
  0,003, escritorio 1,71 s / CLS 0; rama móvil 1,65 s / CLS 0,003, escritorio 1,68 s / CLS 0. Mismo elemento LCP
  (`f-000.webp` de la intro) y los mismos fotogramas pedidos (27 / 52): la escena no carga nada antes del `load`.
- **Pruebas** nuevas en `tests/home-ubicacion.spec.js`: el manifest (sin cambios de sentido, pico / mediana ≤ 2, giro
  total < 10°, el último fotograma en el plano fijo) y la reproducción (persigue sin pasarse, llega antes de 0,7 s, se
  asienta exacto, el rAF se detiene, igual al subir). `npx playwright test` contra :8097: **1342 passed, 95 skipped,
  0 failed**; `NYW_WEBKIT=1 … --project webkit`: **440 passed, 39 skipped, 0 failed**.
- **Límite conocido**: probado en Chromium y WebKit de escritorio emulando teléfonos, no en un teléfono real.

## 28. La oferta de 24 oz sin franja vacía en pantallas medianas (2026-12-29, rama `franja-metro`)

De 1024 a ~1350 px de ancho la tarjeta era más alta que la escena (56,25vw) y arriba quedaba una franja vacía con el
edificio cortado. Ahora, de 64rem a 85.36rem, la tarjeta va más compacta (letrero, título, relleno y adornos) y la escena
llena el bloque sin recortarse. Desde 1366 px y por debajo de 1024 no cambia nada.

| ancho | sobraba arriba | ahora |
|---|---|---|
| 1024 | 138 px | 0 |
| 1100 | 100 px | 0 |
| 1180 | 63 px | 0 |
| 1279 | 40 px | 0 |

Prueba nueva en `tests/ritual.spec.js` (la escena llena el bloque de 1024 a 1440); 1180x820 entra en la prueba de textos y
adornos.

## 29. "Cotiza tu evento": la mesa se sirve (2026-12-30, rama `mesa-cotiza`)

El formulario va de a un paso (Evento, Invitados, Fecha, Paquete, Datos) y una mesa de brunch con Nueva York en la ventana
se sirve con cada respuesta. Diseño: `2026-12-29-cotiza-mesa-design.md`. Los campos, los mensajes de error, el estimado y
el texto de WhatsApp no cambian.

- **Peso** (si alguien viera las 7 decoraciones y los 3 paquetes): 496 KB en computador y 378 KB en celular (tope: 1,3 MB y
  700 KB). Al llegar solo se piden el salón (70 / 48 KB) y `mesa.json`; lo demás, al elegirlo.
- **Velocidad** (`lcp.mjs`, 5 cargas, frente a main): celular 1,64 s (main 1,62-1,66); escritorio 2,38 s (main 2,33-2,35);
  CLS máx. 0,003. La primera versión daba 2,44 s en escritorio: por eso los pasos viven en `cotiza-pasos.js/.css`, que
  `cotiza.js` pide después del load (o de una vez si se llega a `#cotiza`). Hasta entonces, el formulario completo funciona;
  quien ya escribía sigue en su campo.
- **Cabe junto**: la mesa y el paso con sus botones, en una pantalla a 390x844, 820x1180, 1024x768, 1280x720 y 1440x900. A
  375x667 la mesa se recorta por arriba; en el último paso del celular (los datos) la mesa queda arriba y se baja.
- **Accesible**: la escena es `aria-hidden`; el foco va al título del paso ("Paso 2 de 5"); teclado completo; con movimiento
  reducido, los mismos estados sin animación; sin JavaScript, el formulario entero de siempre.
- **Cambios frente a la idea que se aprobó**: el nombre va en un letrero colgante, no en una tarjeta sobre la mesa (en el
  celular no se leía). Nota nueva bajo el formulario: la mesa es una ilustración; la decoración y el menú se acuerdan.
- **Pruebas**: `tests/cotiza-mesa.spec.js` (nuevas); adaptadas al paso a paso `brunch-privados.spec.js` y `contenido.spec.js`.

## 30. "Cotiza tu evento": viaje en metro (prueba, 2026-12-30, rama `metro-cotiza`)

- **Peso propio**: 161 KB en computador y 102 KB en celular (tope 450 / 280). La mesa solo se pide desde el paso 3.
- **Velocidad** (`lcp.mjs`, 5 cargas): celular 1,66 s (main 1,65); escritorio 2,36 s (main 2,36); CLS máx. 0,001.
- **La vuelta**: 5 de 5 veces en cada pantalla deja la estación a la vista y las puertas cerradas. Una captura suelta salió sin
  la estación antes de limitar `will-change` al tren en marcha; no se repitió.
- **Encontrado por las pruebas**: el último vaso quedaba cortado en el celular; ahora van en tres filas.

### 30.1 Más Nueva York: Dumbo, el puente de Brooklyn y Midtown (mismo día)

- **Peso propio**: 480 KB en computador y 401 KB en celular (con la lámina de vasos, 25 KB) (tope 500 / 420), por partes: cada lugar se pide una parada antes.
- **Velocidad** (`lcp.mjs`, 5 cargas): celular 1,69 s (main 1,66); escritorio 2,38 s (main 2,38); CLS máx. 0,001.
- **Fluidez** (celular simulado, procesador 4 veces más lento): cruce del puente a 16,7 ms por cuadro (mediana), 20,2 el peor; 25 vasos de una vez: 16,7 y 18,9.
- **El paisaje nunca cambia a la vista**: una prueba comprueba en cada cambio, de ida y de vuelta, que el túnel tapa la caja.
- **Corregido**: cada vaso traía un recorte cuadrado de sombra (se veía un recuadro en la banca); ahora la sombra es la huella del portavasos.
- **Pendiente, también en main**: quien baja al formulario antes de que cargue `cotiza-pasos.js` ve un salto (CLS 0,405 a 820 px:
  el formulario completo se vuelve de a un paso). `cotiza-mesa.spec.js:139` lo detecta solo cuando el equipo va cargado.

## 31. "Cotiza tu evento": sin salto para quien ya está en el formulario (2026-12-30, rama `cotiza-sin-salto`)

- **Causa**: el espacio de la escena y del primer paso solo existía al llegar `cotiza-pasos.css`, después del load; hasta entonces
  se veía el formulario completo, con otra altura.
- **Arreglo**: ese espacio está reservado desde la primera pintura (`#cotiza.con-pasos`, `privados.css`). Mientras llegan los pasos
  se ve la primera pregunta con su lista. Los pasos se piden antes del load solo si la sección está a menos de una pantalla.
- **Salto (CLS)**, en el formulario justo al `load`, antes → ahora: 390 px 0,853 → 0,003; 820 px 0,406 → 0,001; 1024 px
  0,713 → 0,001; 1280 px 0,553 → 0,001. Recargando ahí: 0,41-0,84 → 0,003 o menos. Entrando por `#cotiza`: 0,25-0,29 → 0,001 o menos.
- **Velocidad** (`lcp.mjs`, 5 cargas, dos rondas alternadas): celular 1,72 y 1,66 s (main 1,71 y 1,66); escritorio 2,36 y 2,35 s
  (main 2,38 y 2,38). Versión final frente a main ya con el metro: 1,70 y 2,38 s en las dos.
- **Si algo falla** (sin JavaScript, `cotiza.js` no llega o llega dañado, los pasos o su CSS no llegan, o tardan más de 5 s): el
  formulario completo. Si los pasos llegan después, no se le cambian a quien ya lo tiene delante.
- **Cambia a la vista**: el primer paso mide hasta 20 px más en celular y tableta (cabe cualquier opción de dos renglones).
- **Pruebas**: `tests/cotiza-llegada.spec.js` retiene los pasos hasta estar en el formulario, así no depende de la carga del equipo;
  compara la posición de cada pieza antes y después (también en Safari) y el CLS (Chromium).
- **Prueba intermitente, ajena a este cambio**: "vacío: cada paso pide lo suyo" fallaba a veces con el equipo cargado (el clic en
  "Siguiente" caía mientras la página aún se deslizaba; en main pasa igual). `seguir()` espera ahora a que se quede quieta.

## 32. "Nuestro espacio": Entrar al café (prueba, 2026-12-30, rama `entrar-cafe`)

- **Pruebas**: Chromium 1451 pasan (97 omitidas); Safari (WebKit) 476 pasan (40 omitidas). Nueva: `tests/recorrido.spec.js`.
- **Velocidad** (`lcp.mjs`, 5 cargas): celular 1,68 s (main 1,70); escritorio 2,38 s (main 2,34); CLS máx. 0,001.
- **Fluidez** (celular simulado, procesador 4 veces más lento, bajando toda la sección en 6 s): 16,7 ms por cuadro (mediana), 16,8 el
  peor. Al preparar las tomas, antes de llegar, hay tareas de 65 a 165 ms. Falta verlo en un celular real.
- **Peso propio**: 712 KB en horizontal y 598 KB en vertical, que se piden al acercarse a la sección.
- **Contraste**: cada frase ≥ 3:1 (texto grande) y el párrafo final ≥ 4,5:1, medidos sobre cada toma (percentil 98 de luz).
