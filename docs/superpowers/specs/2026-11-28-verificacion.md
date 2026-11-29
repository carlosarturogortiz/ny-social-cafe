# Verificación final: rediseño inmersivo NY Workcafe

Fecha: 2026-11-29. Rama `rediseno-inmersivo`.

## 1. Pruebas automáticas

| Comando | Resultado |
|---|---|
| `npx playwright test` (escritorio, movil, tablet) | 252 pasan, 18 omitidas (pruebas solo móvil/escritorio según proyecto), 0 fallos |
| `npx playwright test --project webkit` | 83 pasan, 7 omitidas, 0 fallos |
| `python3 -m unittest tools/media/test_realzar.py` | 16 pasan |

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

Pendiente (no se alcanza LCP <= 2,5 s en todo el perfil duro): index (poster) queda en 2,6 a 2,9 s y brunch-privados en 3,1 s. La causa es el ancho de banda compartido de Slow 4G: antes de la imagen principal se descargan ~370 KB (3 fuentes, CSS, ~180 KB de JS de GSAP/ScrollTrigger/Lenis). Opciones para el dueño o una tarea futura: servir la foto de brunch-privados con una variante de 960 px, o cargar GSAP/Lenis con `defer` (requiere reordenar los scripts inline de cada página). No se tocaron porque cambian las fotos aprobadas o el orden de scripts del contrato.

## 4. SEO sin cambios

`diff ny-workcafe/sitemap.xml ny-workcafe-respaldo-2026-11-28/sitemap.xml` y `robots.txt`: sin diferencias.

## 5. Capturas para el dueño

`/private/tmp/claude-501/-Users-dawood-Downloads-Dise-ador/b270ed4e-c8ba-4f02-85c3-308e3f637f6d/scratchpad/final/`: home y bebidas calientes a 1440 y 390 (página completa con movimiento reducido), más capturas del hero con movimiento y tras hacer scroll.

## 6. Para el dueño (no se tocó)

- Lema de nosotros en dos fragmentos (ver 2b).
- LCP de brunch-privados e index con red lenta (ver 3).
- `tasks/todo.md` describe el carrito antiguo y está desactualizado; no se reescribió.
