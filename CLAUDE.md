# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Static HTML/CSS/JS website for **NY Workcafe**, a specialty coffee shop and workspace in Manizales, Colombia. No build step and no framework: the site is plain files. Redesigned in November 2026 as an immersive site (12 pages on one shared system). Spec: `docs/superpowers/specs/2026-11-28-rediseno-inmersivo-design.md`; verification record: `docs/superpowers/specs/2026-11-28-verificacion.md`.

The live site lives in `ny-workcafe/`. Do not edit the other top-level folders:
- `*_ny_workcafe/` (e.g. `bebidas_calientes_ny_workcafe/`): old design prototypes (`screen.png` + `code.html`).
- `ny-workcafe-respaldo-2026-11-28/`: backup of the site before the redesign. Tests use it as the reference ("sitio viejo") for WhatsApp messages, header links, SEO, etc.
- `superpowers/` at the root and `tools/media/crudo/` (gitignored raw model outputs).

## Running the Site

Use `http-server` (it supports HTTP Range requests, which the home's mobile latte video needs; `python -m http.server` does not):

```bash
npx http-server ny-workcafe -p 8080 -c-1
# then visit http://localhost:8080  (.claude/launch.json already runs this)
```

Opening a page by double-click (`file://`) shows the layout and the icons (the sprite is inlined by `assets/js/icons.js`), but it is not the supported way to look at the site: the home's video needs HTTP Range requests and the tests only run over http. Use the server above.

## Tests

```bash
npm test                              # = npx playwright test: escritorio (1440), movil (390), tablet (820)
npx playwright test --project webkit  # adds Safari (1440). Not in the default run.
python3 -m unittest tools/media/test_realzar.py   # media pipeline
node tools/medicion/lcp.mjs                       # LCP/CLS of the home with the strict profile (tools/medicion/README.md)
```

`playwright.config.js` starts both servers itself: the new site on `:8080` and the backup on `:8081` (outside CI it reuses one that is already running, e.g. the preview; the origins `NUEVO`/`VIEJO` are defined once in `tests/paginas.js`). Suites in `tests/`: `base`, `fundacion` (shared header/footer/cart, SEO, WhatsApp message identical to the old site), `motion`, `contraste` (WCAG contrast), `home`, `latte` (the home hook), `carta` (menu template and size picker), `contenido`. In Safari for macOS, Tab does not focus links, so tests that tab through links use Alt+Tab when `browserName === 'webkit'`.

## Architecture

### Script order on every page
```html
<script src="assets/js/icons.js"></script>   <!-- inlines the icon sprite; before components.js -->
<script src="assets/js/components.js"></script>
<script>/* inline: inject header, footer, JSON-LD (NYW.*) */</script>
<script src="assets/js/cart.js"></script>
<script src="assets/js/main.js"></script>
<script src="assets/js/motion.js"></script>
<!-- index.html only, after motion.js: -->
<script src="assets/js/latte-sequence.js"></script>
<script>/* inline latte init, see below */</script>
<!-- brunch-privados.html only: inline form script, see below -->
```
GSAP, ScrollTrigger and Lenis are NOT in the HTML. They are local files in `assets/vendor/` (no CDN) that `motion.js` appends itself after the window `load` event, so they never compete with the LCP image (Slow 4G budget). Do not add vendor `<script>` tags back to the pages. If GSAP fails to load, everything must stay visible (tested).

- **Home latte init** (inline, last script of `index.html`): `NYWMotion.ready.then(() => window.NYWLatte && NYWLatte.init({ canvas, segments, steps }))`. It waits for `ready` because the full-mode sequence needs GSAP. The segments are the three approved studio clips exported to webp at 1600 px: `assets/img/latte-seq/s1/f-001…060.webp` (K1→K2, 12 fps), `s2/f-001…120` (K2→K3, 24 fps), `s3/f-001…061` (K3→K4, 12 fps); segment k is step k. Budgets (tested in `latte.spec.js`): all of `latte-seq/` ≤ 6,000,000 bytes, `s1` ≤ 1,500,000, `assets/video/latte-movil.mp4` ≤ 2,000,000. The Blender keyframes K1–K4 (`assets/img/latte/k{1..4}-{960,1600,1920}.webp`, 16:9, and `k{1..4}-v-{720,1080}.webp`, 9:16) are still the posters and the stacked steps' images (K1 = first frame of the sequence). The step-1 text entrance is a CSS `@keyframes` (`.paso__entra`, inline `<style>` of the home, only under `prefers-reduced-motion: no-preference`) that starts at first paint; `latte-sequence.js` waits for it to end and removes it before pinning, because the ScrollTrigger pin moves the node and that would restart the CSS animation (h1 flicker, tested).
- **Brunch privados form** (inline, last script of `brunch-privados.html`): on submit of `#event-form` it builds the WhatsApp message from the fields (name, phone, event type, package or "Por definir", people, date, optional details) and opens `wa.me/573102017139`. The text is the old site's, character for character (a test compares it); do not reword it. The form keeps plain labels (no floating labels, an accepted deviation from the spec).

### JS modules (IIFE, no bundler)
- **`icons.js`**: GENERATED from the sprite `assets/img/icons.svg` (the editable source, with the Lucide license) by `node tools/icons-js.mjs`; never edit it by hand. It inserts the `<symbol>`s at the top of `<body>` (`#nyw-sprite`), so icons are `<svg class="icon" aria-hidden="true"><use href="#name"></use></svg>` (in-page ids). An external `<use href="assets/img/icons.svg#…">` does not render under `file://`, which is why the sprite is inlined. A test fails if `icons.js` and `icons.svg` differ. Icons never come from Material Symbols.
- **`components.js`**: exports `NYW` (`NYW.header()`, `NYW.footer()`, `NYW.schemaScript()`, `NYW.icon(id)`, `NYW.fondoInerte(on)`); injects the shared header (with the "Saltar al contenido" skip link), footer and JSON-LD into `#header-placeholder` / the footer placeholder. `fondoInerte(true)` sets `inert` on `#site-header`, `#main-content`, `.site-footer` and `.float-group` while a modal dialog (cart drawer or mobile menu, both `aria-modal="true"`) is open; the dialogs live outside those nodes.
- **`cart.js`**: `NYWCart` (`add(name, price, qty)`, `openDrawer(origen?)`, ...). Pass the opening control to `openDrawer` (Safari does not focus a clicked button, and focus returns there on close). The header cart button gets its listener here (no inline `onclick`). `localStorage` key `nyw_cart`. Checkout opens `wa.me/573102017139` with the order message (same format as the old site; a test compares them).
- **`main.js`**: mobile nav, "Carta" dropdown, filters (`[data-filter-btn]` / `[data-category]`; `data-category` may hold several space-separated categories, e.g. Brunch Completo is `"completo combos"`; chips go in the same order as the groups in the list, tested), `initAddControls(root)`, `initFaq()`. "Carta": hover opens and leaving closes; a mouse click on a hover-opened menu pins it (stays open until a click on the button, a click outside, Escape or focus leaving); a keyboard Enter/Space always toggles. On a menu page the button gets a visually hidden "(sección actual)".
- **`motion.js`**: `NYWMotion = { init(), mode: 'full' | 'mobile' | 'reduced', lenis, ready }`. The mode is set on `html[data-motion]` as soon as the script runs (the home also sets it from an inline `<head>` script with the same rule, and reserves the header's height in `#header-placeholder:empty`, so the hook does not shift after first paint: CLS). `full` (>= 768 px with a fine pointer): Lenis smooth scroll + reveals + parallax; loads gsap, ScrollTrigger and lenis after `load`. `mobile` (< 768 px, or any touch screen without hover, `(hover: none) and (pointer: coarse)`, so touch tablets too): reveals only, native scroll; loads gsap and ScrollTrigger only (the reveals use them), never Lenis. `reduced` (`prefers-reduced-motion`): nothing animates and no vendor file is downloaded. `NYWMotion.ready` is a Promise that resolves once the mode is active (immediately in reduced; after the vendor scripts load, or fail, otherwise). `html.js-motion` is added only once GSAP is present. Reveals never hide what is already on screen when motion starts: those elements get `.is-shown` and keep their place (no visible-hidden-visible flash; tested by sampling the h1 opacity). Markup: `[data-reveal]`, `[data-reveal-group] > [data-reveal]`, `[data-parallax="0.05-0.2"]`. Lenis is stopped while the cart drawer or the mobile menu is open. In-page `#anchor` links scroll with Lenis and then move focus to the target.
- **`latte-sequence.js`** (home only): `NYWLatte.init({ canvas, segments, steps })` and `NYWLatte.ANCHO` (`(min-width: 48rem) and (min-aspect-ratio: 1/1)`, the same query the home CSS and the poster `<picture>` use). Markup: `section.hook[data-section="hook"] > .hook__stage > .hook__media (picture.latte-poster, canvas.latte-canvas, video.latte-video) + ol.latte-pasos > li[data-paso="1|2|3"]`; the h1 is in step 1, step 3 holds the Latte Frío prices (`.latte-precios [data-talla]`, same as the menu) and the CTAs. `full` + landscape: pins `.hook__stage` (`end: '+=300%'`, `scrub: 0.5`, via `gsap.matchMedia(ANCHO)`), draws the frames with cover and a linear cross-fade between neighbouring frames, sets `canvas.dataset.frame` (1-based) / `dataset.total` / `dataset.step`, `data-activo` on the active step and `inert` on the others, `data-final` on the hook at 90 % of segment 3 (the three cups in place; prices under each cup, placed with `--marco-w/h`; the camera pull-back eases over the first 55 % of segment 3). Memory: frames are fetched once and kept compressed (Blob); only ±8 frames around the current one are decoded (ImageBitmap, closed when they leave the window; `NYWLatte.estado()`); the last frame (fetched right after frame 1), decoded small, is the clean plate whose edges fill the canvas when the camera pulls back. The poster is hidden once frame 1 is painted. The step-3 text enters only at 45 % of segment 3 (`data-texto3`: the cups entering from the left have crossed its column, tested by sampling canvas pixels under the text); steps 1 and 2 get a soft cream scrim drawn on the canvas behind their text column (AA over the beans/ice, tested); when the camera pulls back, the frame edges blend into the clean plate (no hard cut). The step-3 CTAs are transparent but tabbable before `data-final`; focusing one scrolls the story to its end. At most 6 frame decodes run at once (`EN_VUELO`; fast-fling test). Text, `01·02·03` indicator and `.container` share the same left edge (`max(var(--gutter), 50% - 40rem)`). If GSAP is missing it adds `.is-estatico` (stacked layout). `mobile`: no pin or canvas; plays `video.latte-video` (muted, loop, inline, with the `.latte-pausa` pause/play button, WCAG 2.2.2) from `data-src` (`assets/video/latte-movil.mp4`, 8:7 with an animated crop that widens in clip 3 so all three cups fit; its `data-poster` is its first frame), otherwise the vertical poster and the three steps stacked, each with its vertical keyframe. Portrait screens in `full` (e.g. a tablet with a mouse) also get the stacked layout. `reduced`: K3 poster + the three texts, no step images. The poster is the LCP element: one `<link rel="preload">` per media (K1 16:9 / K1 vertical / K3 for reduced) in `<head>`. It also keeps the header's light variant (`.site-header.is-claro`, added at injection in `index.html`) while the hook is under the header.

### Add to cart: markup contract (`initAddControls`, also `NYWCarta.initAddControls`)
```html
<div class="add" data-product="Americano" data-sizes='{"P":4500,"M":5500}'>  <!-- or data-price="4500" -->
  <span class="add__price precio" data-price-out aria-live="polite" aria-atomic="true">$4.500</span>
  ...size chips + "Agregar" button...
</div>
```
`data-sizes` is a JSON map size -> COP price (integer, no decimals); `data-price` is for single-price items. `data-open-drawer` on `.add` opens the cart after adding. `[data-price-out]` is the aria-live region that announces the price when the size changes. Call `initAddControls(root)` on any node you insert dynamically. FAQ: `.faq__item > h3.faq__q > button[aria-expanded][aria-controls] + .faq__a`; answers are hidden only once JS adds `js-faq` to `<html>`.

### CSS
`assets/css/tokens.css` (colors, type scale, spacing, durations), `fonts.css` (local Instrument Serif and Instrument Sans, woff2 with `font-display: swap`), `styles.css` (components and layouts; `.cta-final--claro` is the crema variant of the closing band, for pages where the section before it is already dark; `.leyenda` is the P/M/G size legend of the menus), `assets/vendor/lenis.css`. Key tokens: `--c-oro #c5a05a` (the only accent), `--c-crema #f4e5d3`, `--c-latte #ecdfcc` (background of the latte renders: the home hook and the header's light variant `.site-header.is-claro` over it), `--c-tinta #1f1b18`, `--f-display` (Instrument Serif), `--f-text` (Instrument Sans). Page-specific CSS lives in an inline `<style>` in each page. Do not add `transition: all`; focus uses `:focus-visible`.

### Page structure
Each page: `<head>` with SEO tags + font preloads (the italic serif is preloaded on the home because the h1 uses it; without that, the font swap causes a layout shift) + the three stylesheets; `<div id="header-placeholder">`; `<main id="main-content">`; footer; scripts in the order above. Blog articles (7, `blog-<slug>.html`, flat next to the other pages so asset paths stay relative) use `.cat-hero--articulo` + `.articulo` and end with a "Fuentes" list (the only external links); they are listed in `ARTICULOS` in `tests/paginas.js` (not in `PAGINAS`, which stays the 12 pages compared with the old site) and tested in `tests/blog.spec.js`. Menu pages (8) share the template: category hero, filter chips, `.add` controls, "Revisa tu pedido y envíalo por WhatsApp". Prices, product names and copy come from the old site; do not invent facts.

## Media pipeline (`tools/media/`)

Image generation and enhancement for the photos in `assets/img/v2/`.
- `python3 tools/media/realzar.py --lote N [--estimate] [--solo nombre]`: runs batch N from `lotes.json`. `--estimate` prints the cost without spending. Total spend is capped at US$15 in `tools/media/gasto.json` (about US$4.41 used); the script refuses to go over. `PROHIBIDAS` in `realzar.py` is a denylist of source photos that show people (`cafe1`, `cafe2`, `cafe3`, `cafe4`, `cafe6`, matched by file name, case-insensitive); the script refuses any batch that contains one. It does not detect people in other photos: check every new source by eye before adding it to `lotes.json`. `gasto.json` stores output paths relative to the repo root.
- Incident note: two runs sent photos with a staff member to a model: batch 3 `cafe3` (nano-banana-pro, output discarded; `cafe3` is now on the denylist and out of `lotes.json`) and batch 7 `loop` (kling, output discarded and deleted). No published image or video contains AI-altered people; `assets/img/v2/cafe3-*.webp` is the color-graded original.
- `exportar.sh` (resize/export to webp at 640/1280/1920; hero photos also have a `-960.webp` made from the approved `-1920.webp` with ffmpeg + `png2webp.cjs`), `color.sh` (grading), `png2webp.cjs` (webp fallback through Chromium, because this Mac's ffmpeg has no libwebp). `png2webp.cjs` does `require('playwright')`, which Node resolves by walking up from `tools/media/` to the repo root's `node_modules`: run `npm install` at the repo root first (there is no `package.json` in `tools/media/`).
- `lotes.json`: an item's prompt is the style (`estilo_producto` / `estilo_interior`) plus its `nota`, or a literal `"prompt"` (video), or `"prompt_ref"` naming a shared entry in the top-level `"prompts"` (the hero video prompt, used by both aspect ratios). An empty `"prompt"` or an unknown/empty `prompt_ref` rejects the batch before any CLI call.
- Raw outputs go to `tools/media/crudo/` (gitignored). Never edit that folder or call the studio from a task without the owner's go-ahead.

## Conventions

- Brand logo: `assets/img/logo.png` is the original 5380x3930 file (kept for JSON-LD); pages load `assets/img/logo-400.webp` (300 px wide, 22 KB) in the header and footer; `logo-400.png` stays as the favicon.
- Every `srcset` of a photo in `assets/img/v2/` lists every width that exists on disk (640/960/1280/1920), with a `sizes` that matches the rendered width (tested).
- Every `<img>` has `width`, `height`, `alt` (or `alt=""` if decorative); below-the-fold images use `loading="lazy"`, the LCP image uses `fetchpriority="high"`. Alt text describes only what is visible; it never asserts ingredients or facts the page copy does not give.
- Text is in Spanish (Colombia). Prices use `$10.000` format.

## Active Work

The redesign is complete and verified (see the verification doc). Open items for the owner are listed at the end of `docs/superpowers/specs/2026-11-28-verificacion.md`.

`tasks/lessons.md` is the project's post-mortem log: update it after any correction to prevent repeated mistakes.
