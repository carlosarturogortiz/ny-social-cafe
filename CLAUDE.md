# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Static HTML/CSS/JS website for **NY Workcafe**, a specialty coffee shop and workspace in Manizales, Colombia. No build step and no framework: the site is plain files. Redesigned in November 2026 as an immersive site (12 pages on one shared system). Spec: `docs/superpowers/specs/2026-11-28-rediseno-inmersivo-design.md`; verification record: `docs/superpowers/specs/2026-11-28-verificacion.md`.

The live site lives in `ny-workcafe/`. Do not edit the other top-level folders:
- `*_ny_workcafe/` (e.g. `bebidas_calientes_ny_workcafe/`): old design prototypes (`screen.png` + `code.html`).
- `ny-workcafe-respaldo-2026-11-28/`: backup of the site before the redesign. Tests use it as the reference ("sitio viejo") for WhatsApp messages, header links, SEO, etc.
- `superpowers/` at the root and `tools/media/crudo/` (gitignored raw model outputs).

## Running the Site

Use `http-server` (it supports HTTP Range requests, which the hero video needs; `python -m http.server` does not):

```bash
npx http-server ny-workcafe -p 8080 -c-1
# then visit http://localhost:8080  (.claude/launch.json already runs this)
```

## Tests

```bash
npm test                              # = npx playwright test: escritorio (1440), movil (390), tablet (820)
npx playwright test --project webkit  # adds Safari (1440). Not in the default run.
python3 -m unittest tools/media/test_realzar.py   # media pipeline
```

`playwright.config.js` starts both servers itself: the new site on `:8080` and the backup on `:8081`. Suites in `tests/`: `base`, `fundacion` (shared header/footer/cart, SEO, WhatsApp message identical to the old site), `motion`, `contraste` (WCAG contrast), `home`, `carta` (menu template and size picker), `contenido`. In Safari for macOS, Tab does not focus links, so tests that tab through links use Alt+Tab when `browserName === 'webkit'`.

## Architecture

### Script order on every page
```html
<script src="assets/js/components.js"></script>
<script src="assets/js/cart.js"></script>
<script src="assets/js/main.js"></script>
<script src="assets/vendor/gsap.min.js"></script>
<script src="assets/vendor/ScrollTrigger.min.js"></script>
<script src="assets/vendor/lenis.min.js"></script>
<script src="assets/js/motion.js"></script>
<!-- index.html only, after motion.js: -->
<script src="assets/js/hero-sequence.js"></script>
```
Vendor libraries are local (no CDN). If GSAP fails to load, everything must stay visible (tested).

### JS modules (IIFE, no bundler)
- **`components.js`**: exports `NYW` (`NYW.header()`, `NYW.footer()`, `NYW.schemaScript()`); injects the shared header (with the "Saltar al contenido" skip link), footer and JSON-LD into `#header-placeholder` / the footer placeholder. Icons come from the sprite `assets/img/icons.svg` (`<svg class="icon"><use href="assets/img/icons.svg#name">`), not from Material Symbols.
- **`cart.js`**: `NYWCart` (`add(name, price, qty)`, `openDrawer()`, ...). `localStorage` key `nyw_cart`. Checkout opens `wa.me/573102017139` with the order message (same format as the old site; a test compares them).
- **`main.js`**: mobile nav, "Carta" dropdown, filters (`[data-filter-btn]` / `[data-category]`), `initAddControls(root)`, `initFaq()`.
- **`motion.js`**: `NYWMotion = { init(), mode: 'full' | 'mobile' | 'reduced', lenis }`. `full` (>= 768 px): Lenis smooth scroll + reveals + parallax. `mobile` (< 768 px): reveals only, native scroll. `reduced` (`prefers-reduced-motion`): nothing animates. Markup: `[data-reveal]`, `[data-reveal-group] > [data-reveal]`, `[data-parallax="0.05-0.2"]`. Lenis is stopped while the cart drawer or the mobile menu is open. In-page `#anchor` links scroll with Lenis and then move focus to the target.
- **`hero-sequence.js`** (home only): `NYWHero.init({ canvas, base, count, pad, ext })`. `full`: 48 frames `assets/img/hero-seq/f-NNN.webp` drawn on a `<canvas>`, pinned with ScrollTrigger. `mobile`: short looping video (`assets/video/hero-movil.mp4`) with poster. `reduced`: only the poster. The poster is also the LCP element; keep it preloaded in `<head>`.

### Add to cart: markup contract (`initAddControls`, also `NYWCarta.initAddControls`)
```html
<div class="add" data-product="Americano" data-sizes='{"P":4500,"M":5500}'>  <!-- or data-price="4500" -->
  <span class="add__price precio" data-price-out aria-live="polite" aria-atomic="true">$4.500</span>
  ...size chips + "Agregar" button...
</div>
```
`data-sizes` is a JSON map size -> COP price (integer, no decimals); `data-price` is for single-price items. `data-open-drawer` on `.add` opens the cart after adding. `[data-price-out]` is the aria-live region that announces the price when the size changes. Call `initAddControls(root)` on any node you insert dynamically. FAQ: `.faq__item > h3.faq__q > button[aria-expanded][aria-controls] + .faq__a`; answers are hidden only once JS adds `js-faq` to `<html>`.

### CSS
`assets/css/tokens.css` (colors, type scale, spacing, durations), `fonts.css` (local Instrument Serif and Instrument Sans, woff2 with `font-display: swap`), `styles.css` (components and layouts), `assets/vendor/lenis.css`. Key tokens: `--c-oro #c5a05a` (the only accent), `--c-crema #f4e5d3`, `--c-tinta #1f1b18`, `--f-display` (Instrument Serif), `--f-text` (Instrument Sans). Page-specific CSS lives in an inline `<style>` in each page. Do not add `transition: all`; focus uses `:focus-visible`.

### Page structure
Each page: `<head>` with SEO tags + font preloads (the italic serif is preloaded on the home because the h1 uses it; without that, the font swap causes a layout shift) + the three stylesheets; `<div id="header-placeholder">`; `<main id="main-content">`; footer; scripts in the order above. Menu pages (8) share the template: category hero, filter chips, `.add` controls, "Revisa tu pedido y envíalo por WhatsApp". Prices, product names and copy come from the old site; do not invent facts.

## Media pipeline (`tools/media/`)

Image generation and enhancement for the photos in `assets/img/v2/`.
- `python3 tools/media/realzar.py --lote N [--estimate] [--solo nombre]`: runs batch N from `lotes.json`. `--estimate` prints the cost without spending. Total spend is capped at US$15 in `tools/media/gasto.json` (about US$4.41 used); the script refuses to go over. `PROHIBIDAS` in `realzar.py` is a denylist of source photos that show people (`cafe1`, `cafe2`, `cafe3`, `cafe4`, `cafe6`, matched by file name, case-insensitive); the script refuses any batch that contains one. It does not detect people in other photos: check every new source by eye before adding it to `lotes.json`. `gasto.json` stores output paths relative to the repo root.
- Incident note: two runs sent photos with a staff member to a model: batch 3 `cafe3` (nano-banana-pro, output discarded; `cafe3` is now on the denylist and out of `lotes.json`) and batch 7 `loop` (kling, output discarded and deleted). No published image or video contains AI-altered people; `assets/img/v2/cafe3-*.webp` is the color-graded original.
- `exportar.sh` (resize/export to webp at 640/1280/1920), `color.sh` (grading), `png2webp.cjs` (webp fallback through Chromium, because this Mac's ffmpeg has no libwebp).
- Raw outputs go to `tools/media/crudo/` (gitignored). Never edit that folder or call the studio from a task without the owner's go-ahead.

## Conventions

- Brand logo: `assets/img/logo.png` is the original 5380x3930 file (kept for JSON-LD); pages load `assets/img/logo-400.png` (300 px wide) for the header, footer and favicon.
- Every `<img>` has `width`, `height`, `alt` (or `alt=""` if decorative); below-the-fold images use `loading="lazy"`, the LCP image uses `fetchpriority="high"`. Alt text describes only what is visible; it never asserts ingredients or facts the page copy does not give.
- Text is in Spanish (Colombia). Prices use `$10.000` format.

## Active Work

The redesign is complete and verified (see the verification doc). Open items for the owner are listed at the end of `docs/superpowers/specs/2026-11-28-verificacion.md`.

`tasks/lessons.md` is the project's post-mortem log: update it after any correction to prevent repeated mistakes.
