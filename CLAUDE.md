# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Static HTML/CSS/JS website for **NY Workcafe**, a specialty coffee shop and workspace in Manizales, Colombia. No build tools, no framework — all files open directly in a browser.

The live site lives in `ny-workcafe/`. The other top-level folders (e.g. `bebidas_calientes_ny_workcafe/`, `reposter_a_ny_workcafe/`) are **design prototypes** — `screen.png` + `code.html` pairs used as references before building the real page. Do not edit those; work only inside `ny-workcafe/`.

## Running the Site

Open any HTML file directly in a browser (double-click or `open ny-workcafe/index.html`), or use a local server to avoid relative-path issues:

```bash
cd ny-workcafe && python3 -m http.server 8080
# then visit http://localhost:8080
```

## Architecture

### JS Module Pattern
All JS uses the IIFE revealing-module pattern and runs without a bundler.

- **`assets/js/components.js`** — must load **first**. Exports the `NYW` object with `NYW.header()`, `NYW.footer()`, and `NYW.schemaScript()`. Every page calls these to inject the shared header/footer/nav into `#site-header` and `#site-footer`.
- **`assets/js/cart.js`** — exports `NYWCart`. Loads **after** `components.js`. Auto-inits on DOMContentLoaded: injects cart drawer + FAB button HTML into `<body>`, and reads/writes `localStorage` key `nyw_cart`. Checkout opens WhatsApp at `wa.me/573102017139` with a formatted order message.
- **`assets/js/main.js`** — loads last. Handles mobile nav toggle, dropdown keyboard navigation, scroll-reveal (`.reveal` → `.visible`), menu filter tabs (`[data-filter-btn]` / `[data-category]`), and smooth anchor scroll.

### Script load order in every page
```html
<script src="assets/js/components.js"></script>
<script src="assets/js/cart.js"></script>
<script src="assets/js/main.js"></script>
```

### CSS Design Tokens (`assets/css/styles.css`)
All colors and spacing use CSS variables defined in `:root`:
- `--color-primary: #4b2e2b` (dark brown)
- `--color-gold: #c5a05a`
- `--color-cream: #f4e5d3`
- `--color-bg: #f7f2ec`
- Fonts: `Cinzel` (display/headings), `DM Sans` (body), `Work Sans` (sans utility)
- Icons: Google Material Symbols Outlined (`<span class="material-symbols-outlined">icon_name</span>`)

### Page Structure Pattern
Each HTML page:
1. Loads `styles.css` + Google Fonts in `<head>`
2. Has an inline `<style>` block for page-specific CSS
3. Body contains `<div id="site-header">` and `<div id="site-footer">`
4. A `<script>` block at the bottom renders shared components:
   ```html
   <script>
     document.getElementById('site-header').innerHTML = NYW.header();
     document.getElementById('site-footer').innerHTML = NYW.footer() + NYW.schemaScript();
   </script>
   ```

### Adding "Add to Cart" buttons on product pages
Use `NYWCart.add(name, price)` where `price` is an integer in COP (Colombian pesos, no decimals):
```html
<button onclick="NYWCart.add('Café Americano', 4500)">Agregar al carrito</button>
```

## Active Work

`tasks/todo.md` tracks the shopping cart implementation. The cart JS/CSS/header icon are already built — remaining work is adding "Agregar al carrito" buttons to individual product pages and verifying end-to-end in browser.

`tasks/lessons.md` is the project's post-mortem log — update it after any correction to prevent repeated mistakes.
