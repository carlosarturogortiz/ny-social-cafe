# Latte frío con un solo scroll y pitillo al final — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** La animación del hook se reproduce sola (≈ 6 s) al primer gesto de scroll, sin pitillo hasta el final, donde cae un pitillo en cada vaso; luego la página sigue normal.

**Architecture:** Blender re-renderiza K1–K4 sin pitillo y un K5 con pitillos; el estudio genera 4 clips (K1→K2→K3→K4→K5); se exportan dos MP4 acelerados (16:9 escritorio, 8:7 móvil) y sus pósters. En la web, un `<video>` sustituye a la secuencia de fotogramas: `latte-autoplay.js` (`NYWLatte`) detecta el primer gesto, fija la sección mientras dura, sincroniza los pasos 01/02/03 con `currentTime`, permite saltar y volver a ver.

**Tech Stack:** Blender 5.3 + `tools/blender/latte.py` · `tools/media/realzar.py` (kling-3.0, `ultimo`, `tope_usd`) · ffmpeg + `tools/media/png2webp.cjs` · HTML/CSS/JS sin build · Playwright.

**Spec:** `docs/superpowers/specs/2026-12-02-latte-autoplay-design.md` (sobre `2026-11-30-latte-inmersivo-design.md` y `2026-11-28-rediseno-inmersivo-design.md`). `R/` = `/Users/dawood/Downloads/Sitio web Ny Workcafe/`; estudio `E/` = `~/Desktop/Carlos Mac/contenido`.

## Global Constraints

- Hechos: Latte Frío "Suave y sedoso sobre hielo", P $7.500 · M $8.500 · G $10.500, G = 16 oz; h1 exacto "Café estilo <em>Nueva York</em> en el centro de Manizales"; paso 02 "Café y leche, sin prisa." (aprobado).
- Vaso real (PET, sticker NY de `logo.png`), **sin pitillo en K1–K4**; K5 = K4 con un pitillo verde en cada vaso P·M·G. Sin objetos inventados, sin personas.
- Disparo: el primer intento de scroll (rueda, toque/arrastre, flechas/espacio/AvPág/Inicio-Fin) no mueve la página y arranca la animación; la sección queda fija solo mientras dura (≈ 6 s); segundo gesto, Esc o botón "Saltar animación" → final al instante; botón "Ver de nuevo"; no se repite sola al volver arriba.
- Reduced motion, sin JS o si el vídeo falla: estado final estático (K5, tres textos, precios, CTA), sin bloqueo.
- Móvil y tablets táctiles: mismo comportamiento con el MP4 8:7, una vez, sin bucle, sin recortar vasos.
- Gasto: sub-tope **US$ 4** para el nuevo lote; total ≤ US$ 15 (hoy US$ 6,21). `--estimate` antes; máximo 3 intentos por clip.
- Dos puntos de control del dueño: K1–K5 (antes de gastar) y los clips (antes de publicar).
- MP4 ≤ 2,5 MB cada uno, h264, faststart, sin audio; LCP ≤ 2,5 s en el perfil estricto; CLS ≤ 0,1; AA; sin recursos externos; SEO/carrito/WhatsApp de las 12 páginas intactos.
- Commits en la rama `latte-autoplay` con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. El usuario hace scroll muy rápido o con inercia (trackpad): solo un disparo, la página no salta debajo de la animación → test en Tarea 3.
2. El vídeo tarda en cargar cuando llega el gesto: se ve el póster y la animación arranca al estar lista, sin bloquear más de lo que dura (tope de espera) → test en Tarea 3.
3. Teclado: Tab desde el h1 no queda atrapado durante la animación; "Saltar" es alcanzable y funciona → test en Tarea 3.
4. Enlaces con ancla (`#carta`) o volver con el botón Atrás a mitad de página: no se dispara la animación ni se bloquea → test en Tarea 3.
5. Pestaña en segundo plano durante la reproducción: al volver, termina o queda en el final, nunca bloqueada → test en Tarea 3.

---

### Task 1: K1–K5 sin pitillo en Blender

**Files:** Modify `R/tools/blender/latte.py` (parámetro de pitillo por pose; `pose_k(5)`), `R/tools/blender/README.md`. Crudo: `R/tools/media/crudo/latte2/k1.png … k5.png` (1920×1080; verticales solo si hacen falta). Exporta tras aprobación: `ny-workcafe/assets/img/latte/k1-…` y `k5-{960,1600,1920}.webp` (sustituyen a los K1–K4 actuales).

- [ ] **Step 1:** `pose_k(n, pitillo: bool)`; K1–K4 sin pitillo, cámara/luz/materiales idénticos a los aprobados; K5 = K4 + pitillo verde en cada vaso (mismo modelo de pitillo de antes, inclinado como en K4 actual). Render uno por proceso (`--k N`), como dice el README.
- [ ] **Step 2:** Hoja de contacto K1–K5 en el scratchpad `latte2/k-sheet.jpg`. **PUNTO DE CONTROL 1** (el controlador la muestra al dueño).
- [ ] **Step 3:** Tras aprobación, exporta los webp y haz commit "feat(latte): K1–K4 sin pitillo y K5 con pitillos".

### Task 2: Clips del estudio K1→K5

**Files:** Modify `R/tools/media/lotes.json`, `R/tools/media/gasto.json`.

- [ ] **Step 1:** Lote nuevo (dict con `tope_usd: 4.0`), 4 ítems kling-3.0 16:9 5 s pro sin audio con `ultimo`: K1→K2 (`prompt_ref` del aprobado `latte_k1k2`), K2→K3 (`latte_k2k3`), K3→K4 (`latte_k3k4`, el endurecido sin vertido), K4→K5 nuevo: "The three identical clear cups with the round NY Workcafe sticker stay perfectly still and aligned. A green straw drops gently from above into each cup, one after another, small to large. No liquid pours, no new objects, no text changes, no morphing." Añade "No straw in the cups." a los prompts de los clips 1–3 vía `nota` si el formato lo permite (si no, prompts propios `latte2_*`).
- [ ] **Step 2:** `--estimate`; genera uno a uno con `--solo`; revisión de fidelidad con franjas cada 0,5 s: sin pitillo hasta K5, vaso/sticker intactos, sin objetos nuevos, uniones limpias. Máximo 3 intentos por clip.
- [ ] **Step 3:** Copia los clips aprobables a `scratchpad/latte2-clips/clip1..4.mp4` + `latte2-completo.mp4`. **PUNTO DE CONTROL 2**. Commit de lotes.json/gasto.json.

### Task 3: Vídeo que se reproduce solo en el hook

**Files:**
- Create: `ny-workcafe/assets/js/latte-autoplay.js`, `ny-workcafe/assets/video/latte-escritorio.mp4`, `latte-escritorio-poster.webp`, nuevo `latte-movil.mp4` y `latte-movil-poster.webp`
- Modify: `ny-workcafe/index.html` (hook, preloads, script de inicio), `R/tests/latte.spec.js` (reescritura), `R/tests/home.spec.js`, `R/tests/motion.spec.js` si aplica, `R/CLAUDE.md`
- Delete: `ny-workcafe/assets/js/latte-sequence.js`, `ny-workcafe/assets/img/latte-seq/`, `latte/k*-v-*` y los K intermedios que ya no se usen (quedan en git)

**Interfaces:**
- Produces: `NYWLatte.init({ section: HTMLElement, video: HTMLVideoElement, steps: NodeList, marcas: [t02: number, t03: number], duracion: number }): void`; estados en `section.dataset.estado`: `inicio` | `reproduciendo` | `final`; `NYWLatte.saltar()`, `NYWLatte.verDeNuevo()`. Fija la sección con `overflow: hidden` en `html` (o equivalente) solo en `reproduciendo` y nunca más de `duracion + 1 s`.

- [ ] **Step 1: Export de vídeos** — concatena clip1–4, acelera a ≈ 6 s totales (`setpts`, mantén suavidad; 30 fps), 16:9 1600 px y 8:7 con recorte animado que nunca corta vasos (relleno limpio de bordes como el actual). Pósters K1 (inicio) y K5 (final) por formato. Test de presupuesto (≤ 2,5 MB cada MP4).
- [ ] **Step 2: Tests que fallan** en `latte.spec.js`: estado `inicio` con K1 y h1; un `wheel` no cambia `scrollY` y pasa a `reproduciendo`; pasos 02 y 03 se activan por tiempo; al final `final`, precios y CTA visibles, pitillos (póster K5), y el siguiente scroll baja; segundo gesto/Esc/botón "Saltar" → `final`; "Ver de nuevo" reproduce; reduced motion y sin JS → `final` sin bloqueo; vídeo con error/404 → `final` sin bloqueo; móvil/táctil con el MP4 8:7 y mismo flujo; Review Focus 1–5. Mantén los tests de precios, header claro, alineación, contraste AA del texto, resumen para lectores de pantalla y CLS.
- [ ] **Step 3:** Implementa `latte-autoplay.js` y el marcado; borra la secuencia y su código; actualiza preloads (póster K1 por formato, LCP). Run → PASS (default + webkit).
- [ ] **Step 4:** Mide LCP/CLS (`node tools/medicion/lcp.mjs`), anota en `verificacion.md`, actualiza `CLAUDE.md`. Capturas en el scratchpad `latte2-web/` (grabación 1440 del disparo completo, 390, reduced motion). Commit "feat(latte): la historia se reproduce sola al primer scroll".

### Task 4: Verificación final

- [ ] **Step 1:** `npx playwright test`, `--project webkit`, `python3 -m unittest tools/media/test_realzar.py` → PASS.
- [ ] **Step 2:** Revisión con `web-design-guidelines` y las referencias de `design-taste-frontend` sobre el hook; corrige lo que salga.
- [ ] **Step 3:** Capturas para el dueño en `scratchpad/latte2-entrega/`. Commit "docs(latte): verificación del autoplay".

---

## Ampliación: la máquina de espresso al inicio (spec `2026-12-03-latte-maquina-design.md`)

La Tarea 4 (verificación final) se ejecuta después de estas tres.

### Task M1: K0 con la máquina real en Blender
- [ ] Modelar en `tools/blender/latte.py` una Nuova Simonelli Appia Life 2 grupos negra (referencias oficiales de la web del fabricante; solo como guía de forma y proporción): cuerpo negro, paneles y bandeja de acero, botoneras, manómetros, dos portafiltros con boquillas, vaporizadores. Sin logos ni texto de marca.
- [ ] `pose_k(0)`: plano más abierto; el vaso de NY Workcafe con hielo (sin pitillo) bajo un grupo; espresso cayendo de las boquillas al vaso; misma luz y fondo crema; encuadre pensado para que un movimiento de cámara hacia abajo/acercándose llegue a K1.
- [ ] Render `tools/media/crudo/latte2/k0.png` (1920×1080) y hoja `scratchpad/latte2/k0.jpg` junto a K1. **PUNTO DE CONTROL** del dueño. Tras aprobación: export `ny-workcafe/assets/img/latte/k0-{960,1600,1920}.webp` y commit.

### Task M2: clip K0→K1
- [ ] Ítem nuevo en el lote 9 (o lote 10 con `tope_usd: 1.5`): kling-3.0, 16:9, 5 s, pro, sin audio, `fuente` k0, `ultimo` k1; prompt literal: "The camera moves smoothly down and closer, following the espresso stream from the machine's portafilter spouts into the clear cup with ice and the round NY Workcafe sticker, until the machine leaves the frame at the top. The machine, cup and sticker do not change shape. No straw, no new objects, no text changes, no morphing." `--estimate`; máximo 3 intentos; franja cada 0,5 s. **PUNTO DE CONTROL** del dueño. Commit lotes/gasto.

### Task M3: integrar el tramo nuevo
- [ ] Re-exportar `latte-escritorio.mp4` y `latte-movil.mp4` con el clip K0→K1 al inicio (≈ 1 s acelerado; total ≈ 7 s), pósters de inicio = K0 por formato; marcas de tiempo 02/03 y `duracion` actualizadas en `index.html`; preloads con K0; tests de presupuesto y de flujo actualizados; LCP/CLS medidos. Commit.
