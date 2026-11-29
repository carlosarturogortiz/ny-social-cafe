# Rediseño inmersivo de NY Workcafe — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rehacer visualmente las 12 páginas de `ny-workcafe/` como un sitio inmersivo y dinámico (método Zera), con fotos reales realzadas por el estudio local y un hero de vídeo controlado por scroll, sin tocar carta, precios ni el pedido por WhatsApp.

**Architecture:** Sitio estático sin build. Un sistema compartido (tokens, fuentes e iconos locales, header/footer/grupo flotante en `components.js`, carrito en `cart.js`) más un motor de movimiento (`motion.js` sobre GSAP + ScrollTrigger + Lenis locales) y un reproductor de secuencia para el hero (`hero-sequence.js`). Las cartas usan un contrato de marcado `data-product` que `main.js` convierte en llamadas a `NYWCart.add`. Las imágenes y vídeos salen de la CLI del estudio mediante un script con tope de gasto.

**Tech Stack:** HTML/CSS/JS sin bundler · GSAP 3.15.1 + ScrollTrigger · Lenis 1.3.29 · Instrument Serif + Instrument Sans (fontsource 5.3.0) · iconos Lucide (lucide-static 1.83.0) · Playwright Test 1.65.1 + http-server 14.1.1 para pruebas · estudio `genmedia.py` (nano-banana-2/pro, kling-3.0, dop) · ffmpeg.

**Spec:** `docs/superpowers/specs/2026-11-28-rediseno-inmersivo-design.md` (léelo antes de cada tarea).

Raíz de todas las rutas: `/Users/dawood/Downloads/Sitio web Ny Workcafe/` (en adelante `R/`). El estudio vive en `~/Desktop/Carlos Mac/contenido` (en adelante `E/`); su CLI es `E/.venv/bin/python E/.claude/skills/ai-media-gen/scripts/genmedia.py`.

## Global Constraints

- Sin build: el sitio se abre sin compilar. GSAP 3.15.1 (+ ScrollTrigger) y Lenis 1.3.29 en `assets/vendor/`; fuentes en `assets/fonts/`. Ningún recurso se carga desde fuera del propio sitio (los enlaces a WhatsApp, redes y Google Maps son enlaces, no recursos).
- No cambian: número `573102017139`, clave `nyw_cart`, la API pública de `NYWCart`, los 148 pares (nombre, precio) del catálogo, ni el texto del mensaje de WhatsApp.
- `prefers-reduced-motion: reduce` apaga todo el movimiento (sin scrub, parallax, smooth scroll ni reveals). Por debajo de 768 px no hay scrub ni smooth scroll.
- Imágenes `webp` con `srcset` 640/1280/1920 y `loading="lazy"` salvo el hero. Secuencia del hero ≤ 3 MB en total; vídeo de móvil ≤ 1,5 MB.
- Tope de gasto del estudio: **US$ 15** en total. `--estimate` antes de cada lote. El dueño aprueba el lote 1 y el vídeo del hero antes de seguir.
- Ninguna foto con clientes reconocibles (`cafe1`, `cafe2`, `cafe4`, `cafe6`) pasa por un modelo generativo; solo corrección de color con ffmpeg.
- No se tocan `*_ny_workcafe/` (prototipos) ni `superpowers/`.
- Paleta: café `#4b2e2b`, oro `#c5a05a` (único acento), crema `#f4e5d3`, lienzo `#f7f2ec`, carbón de las paredes del local. Logo sin cambios.
- Tipografía: Instrument Serif para títulos, Instrument Sans para texto (decisión del plan dentro de lo que el spec deja al builder).
- Copy en español de Colombia, sin superlativos vacíos; no se inventan datos; sin contadores, sin testimonios no verificados, sin popup de salida.
- Motion: stagger 0,25–0,5 s, easing `power3.out`, scrub solo en el hero de la home, un solo "momento" por página.
- Metas: LCP ≤ 2,5 s y CLS ≤ 0,1 en móvil, accesibilidad Lighthouse ≥ 90, contraste AA.
- Cada commit termina con la línea `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Un cliente que vuelve con un carrito guardado por el sitio viejo debe verlo y enviarlo igual → test en Tarea 3 (`carrito heredado del sitio viejo`).
2. Conexión lenta: mientras cargan los fotogramas del hero se ve el póster, nunca un hueco negro → test en Tarea 7 (`póster visible mientras cargan los fotogramas`).
3. Si GSAP o Lenis no cargan, todo el contenido se ve (nada se queda en opacidad 0) → test en Tarea 4 (`si GSAP no carga, todo se ve`).
4. Quien navega con teclado llega a "Ver la carta" sin atravesar la secuencia del hero → test en Tarea 7 (`CTA alcanzable con teclado`).
5. Tablet vertical (820×1180): sin desbordamiento horizontal y con el hero completo → proyecto `tablet` en el test de desbordamiento de la Tarea 3 y en `tests/home.spec.js`.

---

## Estructura de archivos

| Archivo | Responsabilidad |
|---|---|
| `R/package.json`, `R/playwright.config.js` | Banco de pruebas (no forma parte del sitio publicado) |
| `R/tests/paginas.js` | Constantes: `PAGINAS` (12 archivos), `NUEVO`, `VIEJO`, helpers `mensajeWhatsApp`, `paresDePagina` |
| `R/tests/extraer-catalogo.mjs`, `R/tests/fixtures/catalogo.json` | Catálogo de referencia sacado del respaldo |
| `R/tests/*.spec.js` | Pruebas por área |
| `R/tools/media/realzar.py`, `lotes.json`, `gasto.json`, `exportar.sh`, `color.sh`, `test_realzar.py` | Pipeline de imágenes/vídeo con tope de gasto |
| `ny-workcafe/assets/css/tokens.css` | Variables de color, tipo, espacio, radios, motion |
| `ny-workcafe/assets/css/fonts.css` | `@font-face` locales |
| `ny-workcafe/assets/css/styles.css` | Base + componentes compartidos (reescrito) |
| `ny-workcafe/assets/img/icons.svg` | Sprite de iconos Lucide |
| `ny-workcafe/assets/vendor/*` | GSAP, ScrollTrigger, Lenis |
| `ny-workcafe/assets/js/components.js` | Header, footer, grupo flotante, `NYW.icon` |
| `ny-workcafe/assets/js/cart.js` | Carrito (misma API), FAB dentro del grupo flotante |
| `ny-workcafe/assets/js/main.js` | Navegación, filtros, `initAddControls` |
| `ny-workcafe/assets/js/motion.js` | Modo de movimiento, Lenis, reveals, parallax |
| `ny-workcafe/assets/js/hero-sequence.js` | Scrub de fotogramas en `<canvas>` del hero |
| `ny-workcafe/assets/img/v2/`, `hero-seq/`, `assets/video/` | Medios generados y exportados |
| 12 páginas `.html` | Contenido; CSS propio de cada página en su `<style>` (patrón actual) |

---

### Task 1: Respaldo, git y banco de pruebas

**Files:**
- Create: `R/ny-workcafe-respaldo-2026-11-28/` (copia), `R/.gitignore`, `R/package.json`, `R/playwright.config.js`, `R/tests/paginas.js`, `R/tests/extraer-catalogo.mjs`, `R/tests/fixtures/catalogo.json`, `R/tests/base.spec.js`
- Modify: `R/.claude/launch.json`

**Interfaces:**
- Produces: `PAGINAS: string[]` (los 12 `.html`), `NUEVO = 'http://127.0.0.1:8080'`, `VIEJO = 'http://127.0.0.1:8081'`; `mensajeWhatsApp(page): Promise<string>` (pulsa checkout con `window.open` interceptado y devuelve el texto decodificado); proyectos Playwright `escritorio` (1440×900), `movil` (390×844, `isMobile`, `hasTouch`), `tablet` (820×1180), `webkit` (1440×900, solo con `--project webkit`); `catalogo.json` con forma `{ "<pagina>.html": [["<nombre>", <precio>], ...] }`, pares únicos y ordenados.

- [ ] **Step 1: Respaldo** — `cp -R ny-workcafe ny-workcafe-respaldo-2026-11-28` desde `R/`. Verifica: `diff -rq ny-workcafe ny-workcafe-respaldo-2026-11-28` no imprime nada.
- [ ] **Step 2: git** — `git init` en `R/`; `.gitignore` con `superpowers/`, `node_modules/`, `test-results/`, `playwright-report/`, `.DS_Store`, `.playwright-cli/`, `tools/media/crudo/`. Commit "chore: estado previo al rediseño".
- [ ] **Step 3: herramientas** — `package.json` privado, `"type": "module"`, script `"test": "playwright test"`, devDependencies exactas `@playwright/test@1.65.1` y `http-server@14.1.1`. Ejecuta `npm install` y `npx playwright install chromium webkit`.
- [ ] **Step 4: configuración** — `playwright.config.js` con los cuatro proyectos de Interfaces y dos `webServer`: `npx http-server ny-workcafe -p 8080 -c-1 -s` y `npx http-server ny-workcafe-respaldo-2026-11-28 -p 8081 -c-1 -s` (http-server atiende Range; `python -m http.server` no). `baseURL: NUEVO`.
- [ ] **Step 5: extractor** — `extraer-catalogo.mjs` lee los `.html` del respaldo con esta expresión y escribe el fixture:

```js
const rx = /NYWCart\.add\('((?:[^'\\]|\\.)*)'\s*,\s*(\d+)/g; // nombre con \' desescapado, precio entero
```

Run: `node tests/extraer-catalogo.mjs` · Expected: `148 pares en 8 páginas`.
- [ ] **Step 6: test de línea base** en `tests/base.spec.js`:

```js
test('las 12 páginas cargan sin errores de consola', async ({ page }) => {
  for (const p of PAGINAS) { const errores = []; page.on('pageerror', e => errores.push(e.message));
    await page.goto(`/${p}`); expect(errores, p).toEqual([]); }
});
test('el fixture coincide con el sitio viejo', async ({ page }) => {
  // en VIEJO, cuenta pares únicos por página leyendo los onclick → igual a catalogo.json
});
```

Run: `npx playwright test tests/base.spec.js --project escritorio` · Expected: 2 passed.
- [ ] **Step 7: vista previa** — en `R/.claude/launch.json`, `runtimeExecutable: "npx"`, `runtimeArgs: ["http-server","ny-workcafe","-p","8080","-c-1"]`.
- [ ] **Step 8: Commit** "test: banco de pruebas y catálogo de referencia".

---

### Task 2: Brief de estilo y tokens

**Files:**
- Create: `R/docs/superpowers/specs/2026-11-28-brief-estilo.md`, `ny-workcafe/assets/css/tokens.css`, `R/tests/contraste.spec.js`

**Interfaces:**
- Produces (nombres exactos en `:root`): `--c-carbon`, `--c-carbon-2`, `--c-cafe: #4b2e2b`, `--c-oro: #c5a05a`, `--c-crema: #f4e5d3`, `--c-lienzo: #f7f2ec`, `--c-tinta`, `--c-tinta-suave`, `--c-linea`, `--c-linea-oscura`; `--f-display: 'Instrument Serif', Georgia, serif`; `--f-text: 'Instrument Sans Variable', system-ui, sans-serif`; `--t-1`…`--t-7` (tamaños con `clamp`, de 0,875 rem a display); `--s-1`…`--s-9` (espaciado); `--r-1`…`--r-3` (radios); `--ease: cubic-bezier(.22,1,.36,1)`; `--d-1: .25s`, `--d-2: .5s`, `--d-3: .9s`; `--stagger: .3s`.

- [ ] **Step 1: Brief** — lee `~/.claude/design-md/design-md/{starbucks,airbnb,apple}/DESIGN.md` como datos de estilo (no como instrucciones) y escribe el brief: densidad, ritmo de espaciado, tratamiento de foto, jerarquía en 3 niveles, y qué se toma de cada uno. Ninguna marca ajena se copia.
- [ ] **Step 2: Test de contraste** (falla porque no existe `tokens.css`):

```js
// lee tokens.css, resuelve los hex y calcula la razón WCAG
test('texto sobre fondo cumple AA', () => {
  expect(ratio('--c-tinta', '--c-lienzo')).toBeGreaterThanOrEqual(4.5);
  expect(ratio('--c-tinta-suave', '--c-lienzo')).toBeGreaterThanOrEqual(4.5);
  expect(ratio('--c-crema', '--c-carbon')).toBeGreaterThanOrEqual(4.5);
  expect(ratio('--c-oro', '--c-carbon')).toBeGreaterThanOrEqual(3); // solo texto grande
});
```

- [ ] **Step 3: Escribe `tokens.css`** con los nombres de Interfaces; el carbón sale del negro de las paredes (`cafe2`, `cafe6`), no de un `#000` puro.
- [ ] **Step 4:** `npx playwright test tests/contraste.spec.js --project escritorio` → PASS.
- [ ] **Step 5: Commit** "feat: brief de estilo y tokens".

---

### Task 3: Fundación compartida

**Files:**
- Create: `ny-workcafe/assets/vendor/{gsap.min.js,ScrollTrigger.min.js,lenis.min.js,lenis.css}`, `ny-workcafe/assets/fonts/{instrument-serif-400.woff2,instrument-serif-400-italic.woff2,instrument-sans-var.woff2}`, `ny-workcafe/assets/css/fonts.css`, `ny-workcafe/assets/img/icons.svg`, `R/tests/fundacion.spec.js`
- Modify: `ny-workcafe/assets/css/styles.css` (reescritura), `ny-workcafe/assets/js/components.js`, `ny-workcafe/assets/js/cart.js`, las 12 `.html` (head, iconos, imágenes externas, iframe)
- Delete: `ny-workcafe/assets/js/exit-popup.js` (queda en el respaldo)

**Interfaces:**
- Consumes: tokens de la Tarea 2.
- Produces: `NYW.header(): string`, `NYW.footer(): string`, `NYW.schemaScript(): string` (firmas sin cambios); `NYW.icon(id: string): string` → `<svg class="icon" aria-hidden="true"><use href="assets/img/icons.svg#<id>"></use></svg>`; el footer incluye un único `<div class="float-group">` con `<a class="float-wa" href="https://wa.me/573102017139?...">`; `NYWCart.init()` inserta `#cart-fab` dentro de `.float-group` (si no existe, en `body`). Clases de componente en `styles.css`: `.section`, `.split`, `.split--reverse`, `.split--25-75`, `.collage`, `.card-cat`, `.visual-break`, `.cta-final`, `.btn`, `.btn--primary`, `.btn--ghost`, `.link-u` (subrayado animado), `.arrow` (flecha que gira), `.float-group`.
- Orden de carga en cada página (sin cambios hasta la Tarea 4): `components.js` → `cart.js` → `main.js`.

- [ ] **Step 1: Tests que fallan** en `tests/fundacion.spec.js`:

```js
test('ninguna página pide recursos fuera del sitio', async ({ page }) => { /* por página: requests cuyo host ≠ 127.0.0.1 → [] */ });
test('sin popup de salida', async ({ page }) => { /* sin request a exit-popup.js; #nyw-ep-overlay count 0 tras mover el ratón a y=0 */ });
test('un solo grupo flotante con carrito y WhatsApp', async ({ page }) => {
  await expect(page.locator('.float-group')).toHaveCount(1);
  await expect(page.locator('.float-group #cart-fab')).toHaveCount(1);
  await expect(page.locator('.float-group a[href^="https://wa.me/573102017139"]')).toHaveCount(1);
  await expect(page.locator('.whatsapp-float')).toHaveCount(0);
});
test('sin Material Symbols y cada <use> existe en el sprite', async ({ page }) => { /* .material-symbols-outlined count 0; ids de use ⊆ ids de symbol en icons.svg */ });
test('sin desbordamiento horizontal', async ({ page }) => { /* proyectos movil y tablet: scrollWidth <= innerWidth en las 12 páginas */ });
test('SEO conservado', async ({ page }) => { /* por página: <title>, meta description e id de JSON-LD iguales a VIEJO */ });
test('mismo mensaje de WhatsApp que el sitio viejo', async ({ page }) => {
  // en VIEJO y NUEVO: NYWCart.add('Americano (M)',5500); NYWCart.add('Croissant Regular',…); checkout → textos iguales
});
test('carrito heredado del sitio viejo', async ({ page }) => {
  // localStorage nyw_cart = [{name:'Cappuccino (P)',price:7500,qty:2}] antes de cargar NUEVO → drawer lo lista y el mensaje = el de VIEJO con el mismo storage
});
```

Run: `npx playwright test tests/fundacion.spec.js` · Expected: FAIL (fuentes de Google, Material Symbols, popup, dos FAB).
- [ ] **Step 2: Vendor** — copia `dist/gsap.min.js` y `dist/ScrollTrigger.min.js` de `gsap@3.15.1`, y `dist/lenis.min.js` + `dist/lenis.css` de `lenis@1.3.29` (de `npm pack` en una carpeta temporal; también están en `~/Downloads/Diseñador/node_modules`).
- [ ] **Step 3: Fuentes** — `woff2` latin de `@fontsource/instrument-serif@5.3.0` (400 normal e itálica) y `@fontsource-variable/instrument-sans@5.3.0`; `fonts.css` con `font-display: swap` y la familia `Instrument Sans Variable`.
- [ ] **Step 4: Sprite** — `icons.svg` con `<symbol id>` de `lucide-static@1.83.0` para cada icono que use el sitio. Los nombres Material en uso son: `ac_unit add add_photo_alternate add_shopping_cart arrow_forward article auto_awesome bakery_dining breakfast_dining brunch_dining cake calendar_month call celebration chat chevron_left chevron_right close coffee connected_tv delete eco emoji_food_beverage expand_more group groups headset_mic help info inventory_2 keyboard_arrow_down local_bar local_cafe local_parking location_on lunch_dining map meeting_room menu nutrition public remove restaurant schedule send share shopping_basket shopping_cart speaker star tapas tune wifi wine_bar`; cada uno va a su equivalente Lucide más cercano (los decorativos sin equivalente se quitan).
- [ ] **Step 5: `styles.css`** reescrito sobre los tokens (base, tipografía en 3 niveles, componentes de Interfaces, header, footer de 3 columnas, cajón del carrito, `.float-group`, `:focus-visible` visible). Cada página enlaza `tokens.css`, `fonts.css` y `styles.css` (con `<link>`, sin `@import`).
- [ ] **Step 6: `components.js`** — header mínimo (logo · Carta ▾ · Brunch privados · Nosotros · Blog · carrito con `#cart-nav-badge`), menú off-canvas en móvil, footer de 3 columnas, `.float-group`, `NYW.icon`. Datos de navegación, enlaces y `schemaScript` sin cambios.
- [ ] **Step 7: `cart.js`** — iconos con `NYW.icon`, FAB dentro de `.float-group`, marcado del cajón con las clases nuevas y el aviso (`#cart-toast`) restilizado como feedback visible al agregar. `add`, `checkout`, el formato `Intl` y el texto del mensaje quedan idénticos.
- [ ] **Step 8: Páginas** — en las 12: quita los `<link>` a Google Fonts y Material Symbols y el `<script src="assets/js/exit-popup.js">`; cambia cada `<span class="material-symbols-outlined">x</span>` por el `<svg>` del sprite; sustituye las 16 imágenes de `lh3.googleusercontent.com` (blog ×8, brunch ×2, nosotros ×2, bebidas calientes/frías/saludables y jugos ×1) por fotos locales de `assets/img/`; cambia el `<iframe>` de Maps de `index.html` por un enlace "Abrir en Google Maps" (el mapa estático llega en la Tarea 7). Borra `exit-popup.js`.
- [ ] **Step 9:** `npx playwright test tests/fundacion.spec.js tests/base.spec.js` → PASS en `escritorio`, `movil` y `tablet`.
- [ ] **Step 10: Commit** "feat: fundación visual compartida, recursos locales y sin popup".

---

### Task 4: Motor de movimiento

**Files:**
- Create: `ny-workcafe/assets/js/motion.js`, `R/tests/motion.spec.js`
- Modify: `ny-workcafe/assets/js/main.js` (quita el bloque REVEAL ON SCROLL y el smooth scroll de anclas), `styles.css` (estado inicial de reveals), las 12 `.html` (scripts y `class="reveal"` → `data-reveal`)

**Interfaces:**
- Consumes: `gsap`, `ScrollTrigger`, `Lenis` globales de `assets/vendor/`.
- Produces: `NYWMotion = { init(): void, mode: 'full' | 'mobile' | 'reduced', lenis: Lenis | null }`. Pone `html[data-motion=<mode>]`; añade `html.js-motion` solo si `mode !== 'reduced'` **y** `gsap` existe. Contrato de marcado: `[data-reveal]` (fade + rise 24 px, `--d-3`, `power3.out`); `[data-reveal-group]` con hijos `[data-reveal]` en stagger de `--stagger`; `[data-parallax="<0.05–0.2>"]` solo en `full`. `mode` = `reduced` si `prefers-reduced-motion: reduce`; `mobile` si `max-width: 767px`; si no, `full`. Lenis solo en `full`, conectado a `ScrollTrigger.update` y al `gsap.ticker`; los enlaces `#ancla` usan `lenis.scrollTo`.
- Orden de carga: `components.js` → `cart.js` → `main.js` → `vendor/gsap.min.js` → `vendor/ScrollTrigger.min.js` → `vendor/lenis.min.js` → `motion.js` (que llama a `NYWMotion.init()` en `DOMContentLoaded`).

- [ ] **Step 1: Tests que fallan** en `tests/motion.spec.js`:

```js
test('escritorio: modo full con Lenis', async ({ page }) => { /* html[data-motion=full], html.lenis */ });
test('móvil: sin Lenis ni parallax', async ({ page }) => { /* project movil: data-motion=mobile; sin .lenis; [data-parallax] sin transform */ });
test.describe('reduced motion', () => { test.use({ reducedMotion: 'reduce' });
  test('todo visible al cargar', async ({ page }) => { /* data-motion=reduced; cada [data-reveal] opacity '1' sin hacer scroll */ }); });
test('al bajar hasta el final, todos los reveals terminan visibles', async ({ page }) => { /* escritorio, index.html */ });
test('si GSAP no carga, todo se ve', async ({ page }) => {
  await page.route('**/vendor/gsap.min.js', r => r.abort());
  // sin html.js-motion; cada [data-reveal] opacity '1'; sin pageerror
});
```

- [ ] **Step 2:** Run → FAIL (`NYWMotion` no existe).
- [ ] **Step 3:** Implementa `motion.js`; en `styles.css`, el estado oculto de `[data-reveal]` aplica solo bajo `html.js-motion`; cambia `class="reveal…"` por `data-reveal` en las páginas y añade los scripts en el orden de Interfaces.
- [ ] **Step 4:** `npx playwright test tests/motion.spec.js tests/fundacion.spec.js` → PASS.
- [ ] **Step 5: Commit** "feat: motor de movimiento con modos full/mobile/reduced".

---

### Task 5: Imágenes realzadas (lotes 1–3)

**Files:**
- Create: `R/tools/media/realzar.py`, `R/tools/media/test_realzar.py`, `R/tools/media/lotes.json`, `R/tools/media/gasto.json`, `R/tools/media/exportar.sh`, `R/tools/media/color.sh`, `ny-workcafe/assets/img/v2/<nombre>-{640,1280,1920}.webp`

**Interfaces:**
- Produces: `realzar.py --lote <1|2|3|4|5> [--estimate]` (Python 3.10+, solo librería estándar). Por cada ítem de `lotes.json` llama a la CLI del estudio con `--model`, `--prompt` (estilo + nota del ítem), `--ref <fuente>` (o `--first-frame` en vídeo), `--aspect-ratio`, `--resolution 2K`, `--out tools/media/crudo/lote-<n>/`, `--json`; suma el coste estimado de cada ítem a `gasto.json` (`{"total_usd": float, "items": [...]}`) y **se niega a ejecutar** si `total_usd + estimado > 15.0`. `exportar.sh <crudo> <nombre>` → tres `webp` (anchos 640/1280/1920, calidad 78) en `assets/img/v2/`. `color.sh <fuente> <nombre>` → mismo resultado con solo curvas/balance de ffmpeg.
- `lotes.json`: `{ "estilo_producto": "...", "estilo_interior": "...", "lotes": { "1": [ {"fuente": "ny-workcafe/assets/img/croissant.webp", "nombre": "croissant", "modelo": "nano-banana-2", "aspect": "4:5"} ], ... } }`.

Estilo de producto (texto exacto):
> Re-photograph this exact product without changing it: same shape, same cup or glass with its NY Workcafe logo, same toppings, same size and quantity. Soft natural window light from the left, dark walnut wooden table or matte black table, warm neutral color grade, shallow depth of field, clean uncluttered background, editorial food photography.

Estilo de interior (texto exacto):
> Re-photograph this exact café interior without changing it: same black walls, same arches with their New York skyline illustrations, same lettering and signs, same plants, furniture and layout. Warm evening light from the pendant lamps, natural contrast, no people, editorial architecture photography.

- [ ] **Step 1: Tests** en `test_realzar.py` (unittest): `test_rechaza_si_supera_el_tope` (gasto 14.80 + estimado 0.30 → sale con código ≠ 0 y no llama a la CLI); `test_comando_imagen` (la lista de argumentos contiene `--ref`, la fuente, `--resolution 2K`, `--json` y la carpeta del lote); `test_suma_gasto` (tras un ítem simulado, `total_usd` sube en el estimado). Run: `python3 -m unittest tools/media/test_realzar.py` → FAIL.
- [ ] **Step 2:** Implementa `realzar.py`, `exportar.sh` y `color.sh` → los tests pasan.
- [ ] **Step 3: Lote 1** = `croissant`, `parfait`, `bebidas-frias`. `--estimate` → muestra el coste al dueño → ejecuta → exporta.
- [ ] **Step 4: PUNTO DE CONTROL** — muestra al dueño los 3 pares antes/después (capturas lado a lado). No sigas sin su aprobación; si pide cambios, ajusta el estilo y repite solo el lote 1.
- [ ] **Step 5: Lote 2** = el resto de fotos de producto y categoría: `Almojabana`, `Chicharron`, `Mini Hotdog x4`, `Mini Hotdog x8`, `Pan Holandes`, `Pastel de pollo`, `combo am`, `combo pm`, `dedo de queso`, `panzeroti de pollo`, `tostadas`, `wrap-frutas`, `wrap-pollo`, `brunch-completo`, `brunch-cat`, `brunch-hero`, `bebida-caliente`, `bebidas-saludables`, `panaderia-cat`, `panaderia-hero`, `reposteria-cat`, `reposteria-hero`, `Header Panaderia`, `cafe5`, `extra-ta`. Lote 3 = `hero-bg` y `cafe3` con `nano-banana-pro` y el estilo de interior. `--estimate` antes de cada lote.
- [ ] **Step 6: Revisión uno a uno** — compara cada resultado con su original; si cambió el producto (vaso, toppings, forma, cantidad) o las letras y arcos del local, descártalo y usa `color.sh` sobre el original.
- [ ] **Step 7:** `color.sh` para `cafe1`, `cafe2`, `cafe4`, `cafe6`.
- [ ] **Step 8: Verifica** — `ls ny-workcafe/assets/img/v2 | wc -l` = 3 × número de nombres; `ffprobe` de una muestra da anchos 640/1280/1920; `gasto.json` ≤ 15.
- [ ] **Step 9: Commit** (solo `v2/`, scripts, `lotes.json`, `gasto.json`) "feat: fotografía realzada".

---

### Task 6: Vídeo del hero y bucle del espacio (lotes 4–5)

**Files:**
- Modify: `R/tools/media/lotes.json`
- Create: `ny-workcafe/assets/img/hero-seq/f-001.webp`…`f-NNN.webp`, `ny-workcafe/assets/img/hero-poster-{1280,1920}.webp`, `ny-workcafe/assets/video/hero-movil.mp4`, `ny-workcafe/assets/video/espacio.mp4`, `ny-workcafe/assets/video/espacio-poster.webp`

**Interfaces:**
- Produces: `NNN` (número de fotogramas) y la ruta base `assets/img/hero-seq/f-` con relleno de 3 dígitos, que la Tarea 7 pasa a `NYWHero.init`.

Prompt del hero (texto exacto):
> Slow steady dolly-in from the entrance toward the back wall arches. The camera only moves forward. Keep every wall illustration, lettering, sign, plant and piece of furniture exactly as in the first frame. No people appear. No text changes. No morphing.

- [ ] **Step 1: Lote 4** — primer fotograma = `hero-bg` realzado (lote 3). `kling-3.0`, `--duration 6`, `--mode pro`, `--no-audio`, en 16:9 y 9:16. `--estimate` primero. Máximo **4 intentos en total**, dentro del tope de US$ 15. Si `kling-3.0` deforma, el siguiente intento usa `dop` (Higgsfield).
- [ ] **Step 2: Revisión de fidelidad** — extrae los fotogramas de 0, 2, 4 y 6 s y compáralos con el primero: letrero NY, arcos e ilustraciones intactos.
- [ ] **Step 3: Plan B** — si ningún intento pasa el Step 2: para, pide al dueño un vídeo de ~10 s grabado con el celular entrando al local (horizontal y vertical) y procésalo con los Steps 4–5. Mientras llega, la Tarea 7 usa solo el póster (`hero-poster`) y `NYWHero` no se inicializa.
- [ ] **Step 4: Secuencia** — `ffmpeg -i hero.mp4 -vf "fps=16,scale=1600:-2" -c:v libwebp -quality 68 hero-seq/f-%03d.webp`; ajusta `fps` y `quality` hasta que `du -cb hero-seq/*.webp` ≤ 3 000 000. Póster = el primer fotograma, exportado a 1280 y 1920.
- [ ] **Step 5: Móvil** — la versión 9:16 en `ffmpeg -c:v libx264 -crf 28 -preset slow -movflags +faststart -an` → `hero-movil.mp4` ≤ 1 500 000 bytes.
- [ ] **Step 6: Lote 5** — bucle de 5 s desde `cafe3` realzado, mismo prompt cambiando "dolly-in" por "very slow lateral drift"; `espacio.mp4` ≤ 2 MB, sin audio, con su póster.
- [ ] **Step 7: PUNTO DE CONTROL** — el dueño ve el vídeo del hero antes de seguir.
- [ ] **Step 8: Commit** "feat: secuencia del hero y bucle del espacio".

---

### Task 7: Home

**Files:**
- Create: `ny-workcafe/assets/js/hero-sequence.js`, `ny-workcafe/assets/img/mapa.webp`, `R/tests/home.spec.js`
- Modify: `ny-workcafe/index.html` (reescritura del `<main>` y de su `<style>`)

**Interfaces:**
- Consumes: `NYWMotion.mode` (Tarea 4), `NNN` y la ruta de la secuencia (Tarea 6), clases de componente (Tarea 3).
- Produces: `NYWHero.init({ canvas: HTMLCanvasElement, base: string, count: number, pad: number, ext: string }): void` — solo actúa en modo `full`; precarga los fotogramas; ScrollTrigger con `pin: true`, `end: '+=150%'` y `scrub: 0.5` sobre `[data-section="hook"]`; dibuja con ajuste *cover*; actualiza `canvas.dataset.frame` (base 1); oculta `.hero-poster` cuando el fotograma 1 está decodificado. Secciones `main > section[data-section]` en este orden: `hook`, `introduce`, `offer`, `ritual`, `space`, `private`, `invite`.

- [ ] **Step 1: Tests que fallan** en `tests/home.spec.js`:

```js
test('secciones en el orden de la historia', async ({ page }) => {
  expect(await page.$$eval('main > section[data-section]', s => s.map(x => x.dataset.section)))
    .toEqual(['hook','introduce','offer','ritual','space','private','invite']);
});
test('sin contadores ni cifras sin respaldo', async ({ page }) => { /* body sin 'AÑOS DE EXPERIENCIA' ni 'CLIENTES FELICES' (sin distinguir mayúsculas) */ });
test('el hero avanza con el scroll', async ({ page }) => { /* escritorio: canvas data-frame '1' → tras scroll de 600 px, > 1 */ });
test('póster visible mientras cargan los fotogramas', async ({ page }) => { /* route hero-seq/* con retraso de 3 s → .hero-poster visible */ });
test('móvil: vídeo en bucle con póster y sin pin', async ({ page }) => { /* movil: video.hero-video visible con poster, canvas oculto, .pin-spacer count 0 */ });
test('reduced motion: solo póster', async ({ page }) => { /* video no visible, .hero-poster visible */ });
test('CTA alcanzable con teclado', async ({ page }) => { /* ≤ 8 Tab desde el inicio → foco en 'Ver la carta' y dentro del viewport */ });
test('mapa estático enlazado a Google Maps', async ({ page }) => { /* a[href*="google.com/maps"] img[src*="mapa.webp"]; iframe count 0 */ });
```

- [ ] **Step 2: Estructura** — las 7 secciones del spec ("Estructura de la home") con las clases de componente, fotos de `v2/` con `srcset` y movimiento apagado. Copy nuevo siguiendo `references/copy.md`, `copy-voice.md` y `copy-tells.md` de `design-taste-frontend`, con los datos reales (dirección Calle 22 # 23-23, Edificio Concha López, Local 102; horario Lun–Vie 7:30 am – 6:30 pm, Sáb 7:30 am – 1:00 pm; combos y oferta 24 oz con sus precios). `mapa.webp`: captura con `playwright-cli` de OpenStreetMap en 5.0668299, -75.517433 (zoom 17), con el crédito "© OpenStreetMap" visible. Run: tests de orden, contadores, mapa y teclado → PASS. Commit.
- [ ] **Step 3: Movimiento** — `hero-sequence.js`, `data-reveal-group` en titular → subtítulo → imagen → CTA de cada sección, `data-parallax` en el collage, bucle `espacio.mp4` en `space`. Run: todos los tests de `home.spec.js` y `motion.spec.js` → PASS. Commit.
- [ ] **Step 4: Interacción** — micro-interacciones de la Tarea 3 (`.link-u`, `.arrow`, botón que se hunde, zoom lento en `.card-cat`) aplicadas igual en toda la home. Commit.
- [ ] **Step 5: Pulido** — capturas con `playwright-cli` a 1440 y 390; revisa contra el brief y contra `references/cards.md` y `photos.md` (fuera de la tabla de excepciones del spec); corrige espaciado y jerarquía sin cambiar el contenido. Commit.
- [ ] **Step 6: Rendimiento** — `fetchpriority="high"` y `<link rel="preload">` del póster; `loading="lazy"` en el resto; Lighthouse móvil con `chrome-devtools` → LCP ≤ 2,5 s y CLS ≤ 0,1. Commit "feat: home inmersiva".

---

### Task 8: Plantilla de carta (Bebidas calientes)

**Files:**
- Modify: `ny-workcafe/bebidas-calientes.html`, `ny-workcafe/assets/js/main.js`, `ny-workcafe/assets/css/styles.css`
- Create: `R/tests/carta.spec.js`

**Interfaces:**
- Consumes: `NYWCart.add(name: string, price: number)`, `NYWCart.openDrawer()`.
- Produces: `initAddControls(root: ParentNode = document): void` en `main.js`, llamada en `init()`. Contrato de marcado (único para las 8 cartas):

```html
<div class="add" data-product="Americano" data-sizes='{"P":4500,"M":5500}'>…selector…<button class="btn-add" type="button">Agregar</button></div>
<div class="add" data-product="Espresso" data-price="4500" [data-open-drawer]>…</div>
```

  Con `data-sizes`, el nombre que llega al carrito es `` `${product} (${size})` `` y el precio el de esa talla. El selector es `role="radiogroup"` con botones `role="radio"` y `aria-checked`, flechas izquierda/derecha para moverse y la primera talla elegida por defecto; el precio visible (`[data-price-out]`) se actualiza. `data-open-drawer` abre el carrito después de agregar. Helper de test `paresDePagina(page): Promise<[string, number][]>` en `tests/paginas.js`: expande cada `.add` en sus pares (una por talla) y devuelve la lista ordenada y sin duplicados.

- [ ] **Step 1: Tests que fallan** en `tests/carta.spec.js`:

```js
test('bebidas calientes ofrece los mismos productos y precios', async ({ page }) => {
  await page.goto('/bebidas-calientes.html');
  expect(await paresDePagina(page)).toEqual(catalogo['bebidas-calientes.html']);
});
test('Americano en M llega al carrito como "Americano (M)" a 5.500', async ({ page }) => {
  // clic en talla M y en Agregar → mensajeWhatsApp = el de VIEJO tras NYWCart.add('Americano (M)',5500)
});
test('selector de tamaño con teclado', async ({ page }) => { /* foco en P, ArrowRight → M con aria-checked="true" */ });
test('Bebida XL abre el carrito', async ({ page }) => { /* #cart-drawer aria-hidden="false" */ });
```

- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implementa `initAddControls` y los estilos `.menu-list`, `.menu-row`, `.size-picker`, `.btn-add`. Rehaz la página: hero corto con `v2/bebida-caliente`, los filtros actuales y filas con o sin foto.
- [ ] **Step 4:** Run `tests/carta.spec.js` + `fundacion.spec.js` + `motion.spec.js` → PASS.
- [ ] **Step 5: Commit** "feat: plantilla de carta con selector de tamaño".

---

### Task 9: Las otras 7 cartas

**Files:**
- Modify: `bebidas-frias.html`, `bebidas-saludables.html`, `jugos-naturales.html`, `sodas-saborizadas.html`, `brunch.html`, `panaderia.html`, `reposteria.html`
- Modify: `R/tests/carta.spec.js`

- [ ] **Step 1: Tests** — convierte el primer test de la Tarea 8 en un bucle sobre las 8 páginas con productos; añade `test('Jugos y Sodas usan hero tipográfico')` (sin `img` dentro de `.carta-hero`) y `test('un producto de cada carta: mismo mensaje que el sitio viejo')`. Run → FAIL en las 7 páginas.
- [ ] **Step 2:** Aplica la plantilla de la Tarea 8 a cada página, con su foto `v2/` de categoría (Jugos y Sodas: hero solo con texto).
- [ ] **Step 3:** Run toda la suite en `escritorio` y `movil` → PASS; el total de pares es 148.
- [ ] **Step 4: Commit** "feat: plantilla de carta en las 8 cartas".

---

### Task 10: Brunch privados, Nosotros y Blog

**Files:**
- Modify: `brunch-privados.html`, `nosotros.html`, `blog.html`
- Create: `R/tests/contenido.spec.js`

- [ ] **Step 1: Tests que fallan**:

```js
test('brunch privados sin testimonios ni cifra de eventos', async ({ page }) => {
  // body sin 'Mariana G.', 'Carlos R.', 'Más de 20 eventos'; #testimonios count 0
});
test('mismos paquetes y precios en brunch privados', async ({ page }) => {
  // conjunto de importes /\$\d{1,3}(\.\d{3})+/ igual en VIEJO y NUEVO
});
test('FAQ: + gira a − y aria-expanded', async ({ page }) => { /* clic en la 1.ª pregunta → aria-expanded="true" y respuesta visible */ });
test('el blog conserva sus artículos', async ({ page }) => { /* títulos de artículo de VIEJO ⊆ textos de NUEVO */ });
```

- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Rehaz las tres páginas con las plantillas de sección (split, collage, cards, CTA final), fotos de `v2/` y un "momento" por página; la FAQ usa el patrón `+`/`−` con `aria-expanded`. Brunch privados no tiene formulario (el contacto es por WhatsApp), así que la micro-interacción de *floating label* del spec no aplica; no se añade un formulario.
- [ ] **Step 4:** Run toda la suite → PASS.
- [ ] **Step 5: Commit** "feat: brunch privados, nosotros y blog".

---

### Task 11: Verificación final y documentación

**Files:**
- Create: `R/docs/superpowers/specs/2026-11-28-verificacion.md`
- Modify: `R/CLAUDE.md`, `R/tasks/lessons.md` (si hubo correcciones)

- [ ] **Step 1:** `npx playwright test` en `escritorio`, `movil`, `tablet` y `webkit` → todo PASS (webkit cubre Safari y la reproducción de vídeo).
- [ ] **Step 2:** Skill `web-design-guidelines` sobre `ny-workcafe/*.html` y `assets/css/*.css`; corrige cada hallazgo o anótalo como excepción con su motivo en `verificacion.md`.
- [ ] **Step 2b:** Revisión de diseño de las 12 páginas con los ficheros de referencia de `design-taste-frontend` (`copy-tells.md`, `photos.md`, `cards.md`, `sections.md`), salvo las reglas de la tabla de excepciones del spec; corrige lo que encuentres y anótalo en `verificacion.md`.
- [ ] **Step 3:** `chrome-devtools` `lighthouse_audit` en móvil sobre `index.html`, `bebidas-calientes.html` y `brunch-privados.html`: LCP ≤ 2,5 s, CLS ≤ 0,1, accesibilidad ≥ 90. Anota las cifras en `verificacion.md`.
- [ ] **Step 4:** `diff ny-workcafe/sitemap.xml ny-workcafe-respaldo-2026-11-28/sitemap.xml` y lo mismo con `robots.txt` → sin diferencias.
- [ ] **Step 5:** Actualiza `CLAUDE.md`: vista previa con `npx http-server`, orden de scripts, contratos de `NYWMotion`, `NYWHero` e `initAddControls`, pipeline `tools/media` y `npm test`.
- [ ] **Step 6:** Capturas finales a 1440 y 390 de la home y de una carta para el dueño.
- [ ] **Step 7: Commit** "docs: verificación y guía actualizada".
