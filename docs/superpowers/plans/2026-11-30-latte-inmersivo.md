# Latte frío inmersivo — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reemplazar el hero de la home por una historia de scroll en 3 pasos protagonizada por el Latte Frío en el vaso real de NY Workcafe, hecha con fotogramas clave de Blender y líquidos animados por el estudio.

**Architecture:** Blender (vía MCP, con un script reproducible en el repo) renderiza 4 fotogramas clave K1–K4. La web reproduce una lista de segmentos de fotogramas en un `<canvas>` fijado con ScrollTrigger (`latte-sequence.js`), con 3 bloques de texto que se activan por progreso. Primero corre con los 4 fotogramas clave en cross-fade (plan B sin coste); cuando el dueño aprueba los clips del estudio (K1→K2→K3→K4), se cambian los segmentos por las secuencias exportadas. Móvil y tablets táctiles ven un MP4 vertical en bucle; reduced motion, un póster fijo.

**Tech Stack:** Blender 5.3 + MCP (`execute_blender_code`, `look`) · estudio `genmedia.py` (`kling-3.0`, primer/último fotograma) vía `tools/media/realzar.py` · ffmpeg + `tools/media/png2webp.cjs` · HTML/CSS/JS sin build, GSAP/ScrollTrigger cargados por `motion.js` tras `load` · Playwright.

**Spec:** `docs/superpowers/specs/2026-11-30-latte-inmersivo-design.md` (y, como base, `docs/superpowers/specs/2026-11-28-rediseno-inmersivo-design.md`). Raíz `R/` = `/Users/dawood/Downloads/Sitio web Ny Workcafe/`; estudio `E/` = `~/Desktop/Carlos Mac/contenido`.

## Global Constraints

- Producto real: Latte Frío, "Suave y sedoso sobre hielo", P $7.500 · M $8.500 · G $10.500; G = 16 oz; P y M sin onzas.
- Vaso real: PET transparente, sticker redondo NY Workcafe (de `ny-workcafe/assets/img/logo.png`, 5380×3930), pitillo verde (referencia `ny-workcafe/assets/img/cafe5.webp`). Mismo vaso escalado a tres alturas para P/M/G.
- Sin objetos inventados: sin caramelo, sin taza/máquina/portafiltro; el espresso entra desde arriba fuera de cuadro; el vaso no se mueve ni se inclina.
- Fondo crema (`--c-crema #f4e5d3` / `--c-lienzo #f7f2ec`); texto tinta; oro solo acento; h1 sin cambios: "Café estilo <em>Nueva York</em> en el centro de Manizales".
- Gasto del estudio para esta parte ≤ **US$ 6** (y total ≤ US$ 15 en `gasto.json`); `--estimate` antes de cada clip; máximo 3 intentos por clip.
- Dos puntos de control del dueño: K1–K4 (antes de gastar) y los clips (antes de exportar).
- Secuencia web ≤ 6 MB total, segmento 1 ≤ 1,5 MB y el resto después de `load`; MP4 móvil ≤ 2 MB; LCP ≤ 2,5 s en el perfil estricto (390×844, DPR 3, Slow 4G, 4× CPU).
- Nada fuera del sitio, sin build, carta/precios/WhatsApp/SEO de las 12 páginas intactos, AA, reduced motion, commits con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` en `main`.

## Review Focus

1. Los fotogramas aún no cargan (red lenta): el póster de K1 se ve, nunca un canvas vacío → test en Tarea 2.
2. La secuencia final no existe aún (plan B): la sección funciona con 4 fotogramas en cross-fade → test en Tarea 2.
3. Teclado: los textos de pasos inactivos no reciben foco (inert) y "Ver la carta" del paso 03 es alcanzable → test en Tarea 2.
4. Volver a subir con el scroll: los pasos y el fotograma retroceden coherentemente → test en Tarea 2.
5. El header claro sobre la sección crema conserva contraste AA y vuelve a oscuro al salir → test en Tarea 2.

---

### Task 1: Escena de Blender y fotogramas clave K1–K4

**Files:**
- Create: `R/tools/blender/latte.py` (script que construye la escena y renderiza; idempotente), `R/tools/blender/README.md`
- Create (crudo, gitignored): `R/tools/media/crudo/latte/k1.png … k4.png` (1920×1080) y `k1-v.png … k4-v.png` (1080×1920)
- Create: `ny-workcafe/assets/img/latte/k{1..4}-{960,1600,1920}.webp` (solo tras la aprobación del dueño)

**Interfaces:**
- Produces: `latte.py` con funciones `construir_escena()`, `pose_k(n: int)` (1–4) y `renderizar(n: int, vertical: bool, ruta: str)`; rutas de K1–K4 crudas y exportadas que usan las Tareas 2–4.

- [ ] **Step 1:** Con el MCP de Blender (`get_addon_status`, `get_scene_info`), arma la escena en `latte.py` y ejecútala con `execute_blender_code`: fondo crema infinito, luz de estudio suave, cámara fija, vaso PET con el sticker (logo de alta resolución como decal), pitillo verde, cubos de hielo, granos de café. Usa `look` para verla.
- [ ] **Step 2:** Poses: **K1** vaso G con hielo y chorro de espresso entrando desde arriba · **K2** cinta café/leche girando alrededor y dentro del vaso, hielo y granos cerca · **K3** latte terminado en capas · **K4** P, M y G alineados (mismo vaso a tres alturas). Renderiza 16:9 y vertical.
- [ ] **Step 3: Verifica** — compara K1–K4 con `cafe5.webp`: forma del vaso, sticker legible, pitillo verde; ningún objeto fuera de la lista; nada de personas. Arma una hoja de contacto en el scratchpad.
- [ ] **Step 4: PUNTO DE CONTROL 1** — el controlador muestra la hoja al dueño. Ajusta y repite solo lo que pida.
- [ ] **Step 5:** Exporta los aprobados a `assets/img/latte/` (960/1600/1920, webp con `png2webp.cjs`). Commit "feat(latte): escena de Blender y fotogramas clave aprobados" (incluye `latte.py`, README y los webp).

---

### Task 2: Sección `hook` del latte en la web (con plan B)

**Files:**
- Create: `ny-workcafe/assets/js/latte-sequence.js`, `R/tests/latte.spec.js`
- Modify: `ny-workcafe/index.html` (sección `hook` y su `<style>`, script de inicio), `ny-workcafe/assets/css/styles.css` (variante clara del header), `R/tests/home.spec.js` (tests del hero antiguo → nuevo), `R/CLAUDE.md`
- Delete: `ny-workcafe/assets/js/hero-sequence.js`, `ny-workcafe/assets/img/hero-seq/`, `ny-workcafe/assets/img/hero-poster-*.webp`, `ny-workcafe/assets/video/hero-movil*` (quedan en git)

**Interfaces:**
- Consumes: `NYWMotion.mode`, `NYWMotion.ready` (motion.js); fotogramas de Tarea 1.
- Produces: `NYWLatte.init({ canvas: HTMLCanvasElement, segments: Array<{ base: string, count: number, pad: number, ext: string }>, steps: NodeList }): void` — solo en `full`; precarga el primer segmento al inicio y el resto tras `load`; pin de `.hook__stage` con `end: '+=300%'`, `scrub: 0.5`; dibuja con *cover* y cross-fade entre fotogramas adyacentes; `canvas.dataset.frame` (base 1) y `canvas.dataset.step` (1–3); marca el paso activo con `data-activo` y deja `inert` los inactivos; oculta `.latte-poster` cuando el primer fotograma está pintado. Marcado: `section.hook[data-section="hook"] > .hook__stage > .hook__media (picture.latte-poster, canvas.latte-canvas, video.latte-video) + ol.latte-pasos > li[data-paso="1|2|3"]`. Paso 03 contiene los tres precios y los CTA. Plan B: `segments = [{ base: 'assets/img/latte/k', count: 4, pad: 1, ext: '-1600.webp' }]`.

- [ ] **Step 1: Tests que fallan** en `tests/latte.spec.js`:

```js
test('tres pasos en orden con el h1 en el 01', async ({ page }) => { /* li[data-paso] = ['1','2','3']; h1#hook-title dentro del paso 1 */ });
test('el paso 03 muestra los precios reales del Latte Frío', async ({ page }) => {
  // textos $7.500, $8.500, $10.500 y "Suave y sedoso sobre hielo"; iguales a catalogo['bebidas-frias.html'] para 'Latte Frío (P|M|G)'
});
test('el scroll avanza y retrocede fotograma y paso', async ({ page }) => { /* escritorio: frame 1/step 1 → bajar → step 3 → subir → step 1 */ });
test('pasos inactivos inert y "Ver la carta" alcanzable', async ({ page }) => { /* inactivos [inert]; en el paso 3 el CTA recibe foco con Tab */ });
test('póster visible mientras cargan los fotogramas', async ({ page }) => { /* route latte/** con retraso → .latte-poster visible, canvas sin data-frame */ });
test('móvil y tablet táctil: vídeo o póster, sin pin ni canvas', async ({ page }) => { /* movil: canvas oculto, sin .pin-spacer; video.latte-video con poster si existe data-src, si no póster + pasos apilados */ });
test('reduced motion: póster de K3 (latte terminado) y los tres textos visibles', async ({ page }) => {});
test('header claro con contraste AA sobre la sección y oscuro al salir', async ({ page }) => {});
```

  Actualiza `home.spec.js`: quita los tests del hero antiguo (`hero-seq`, `hero-poster`, `hero-video`) y deja los de orden de secciones, contadores, mapa, "centro de Manizales" y teclado apuntando al nuevo marcado. Run → FAIL.
- [ ] **Step 2:** Implementa `latte-sequence.js` (a partir de `hero-sequence.js`: reutiliza `size()`, `paint()`, cross-fade y `settle()`), el marcado y los estilos (fondo crema, titulares grandes, numeración 01/02/03, layout de textos alrededor del objeto a 1440 y debajo en móvil), la variante clara del header mientras la sección está en pantalla, y el inicio en `index.html` con `NYWMotion.ready.then(() => window.NYWLatte && NYWLatte.init({...plan B...}))`. Borra los archivos del hero antiguo.
- [ ] **Step 3:** `npx playwright test` (default) y `--project webkit` → PASS. Capturas 1440/390 en el scratchpad `latte/` y revísalas.
- [ ] **Step 4:** CLAUDE.md: reemplaza la sección del hero por `NYWLatte` y el plan B. Commit "feat(latte): historia del latte en la home con plan B".

---

### Task 3: Clips del estudio K1→K2→K3→K4

**Files:**
- Modify: `R/tools/media/realzar.py`, `R/tools/media/test_realzar.py`, `R/tools/media/lotes.json`, `R/tools/media/gasto.json`

**Interfaces:**
- Consumes: `tools/media/crudo/latte/k{1..4}.png` (Tarea 1).
- Produces: campo opcional `"ultimo": "<ruta>"` por ítem de vídeo en `lotes.json` → `--last-frame <ruta>`; sub-tope opcional por lote `"tope_usd": 6.0` que realzar respeta además del tope global; clips aprobados `tools/media/crudo/lote-<n>/*.mp4`.

- [ ] **Step 1: Tests** (unittest): `test_comando_video_con_ultimo_fotograma` (incluye `--first-frame` y `--last-frame`), `test_tope_del_lote` (rechaza si el gasto del lote + estimado > `tope_usd` sin llamar a la CLI). RED → implementa → GREEN.
- [ ] **Step 2:** Lote nuevo con 3 ítems (`kling-3.0`, 16:9, 5 s, `--mode pro`, sin audio): K1→K2, K2→K3, K3→K4, `tope_usd: 6.0`. Prompt literal: "Same clear plastic cup with the same round NY Workcafe sticker and green straw stays perfectly still in the centre. Espresso falls from above out of frame; coffee and milk swirl smoothly around and inside the cup; ice cubes and a few coffee beans drift slowly. Cream studio background, soft light. No new objects, no text changes, no morphing of the cup or sticker." (paso 2→3: "the swirl settles into the cup in layers"; paso 3→4: "two smaller identical cups slide in beside it, all three aligned").
- [ ] **Step 3:** `--estimate`, luego genera uno a uno; revisión de fidelidad (franjas a 0/2/4/5 s en el scratchpad): vaso y sticker intactos, sin objetos nuevos, sin saltos de luz. Máximo 3 intentos por clip; si un clip no pasa en 3, para y reporta (plan B sigue en la web).
- [ ] **Step 4: PUNTO DE CONTROL 2** — el controlador muestra los clips al dueño.
- [ ] **Step 5:** Commit (lotes.json, gasto.json, realzar.py, tests) "feat(media): clips del latte K1→K4".

---

### Task 4: Exportar la secuencia final y el vídeo móvil

**Files:**
- Create: `ny-workcafe/assets/img/latte-seq/s1/f-001.webp…`, `s2/…`, `s3/…`; `ny-workcafe/assets/video/latte-movil.mp4`, `ny-workcafe/assets/video/latte-movil-poster.webp`; póster `ny-workcafe/assets/img/latte/poster-{960,1600,1920}.webp` (= K1)
- Modify: `ny-workcafe/index.html` (segmentos finales y `data-src` del vídeo), `R/tests/latte.spec.js`, `docs/superpowers/specs/2026-11-28-verificacion.md`

- [ ] **Step 1: Test de presupuesto** en `latte.spec.js`: suma de `latte-seq/**` ≤ 6 000 000 bytes, `s1` ≤ 1 500 000, `latte-movil.mp4` ≤ 2 000 000, fotogramas contiguos por segmento. RED.
- [ ] **Step 2:** ffmpeg → PNG a 1600 px por clip (fps a ajustar al presupuesto) → webp con `png2webp.cjs`; MP4 móvil: concatenar los 3 clips, recorte centrado 9:16, `libx264 -crf ~30 -preset slow -movflags +faststart -an`; pósters.
- [ ] **Step 3:** En `index.html` cambia el plan B por `segments: [{ base:'assets/img/latte-seq/s1/f-', count:N1, pad:3, ext:'.webp' }, … s2, s3]` y pon `data-src` al vídeo. Run toda la suite (default + webkit) → PASS.
- [ ] **Step 4:** Mide LCP/CLS de index con el perfil estricto (scripts de medición del scratchpad del controlador) y anótalo en `verificacion.md`. Commit "feat(latte): secuencia final y vídeo móvil".

---

### Task 5: Verificación final

- [ ] **Step 1:** `npx playwright test`, `--project webkit`, `python3 -m unittest tools/media/test_realzar.py` → todo PASS.
- [ ] **Step 2:** Capturas para el dueño: home a 1440 (con movimiento: paso 1, 2 y 3) y 390 en `scratchpad/latte-final/`; abrir en el navegador del dueño.
- [ ] **Step 3:** Revisión con las referencias de `design-taste-frontend` (fuera de la tabla de excepciones) y de `web-design-guidelines` sobre `index.html`, `latte-sequence.js`, `styles.css`. Corrige lo que salga.
- [ ] **Step 4:** Commit "docs(latte): verificación".
