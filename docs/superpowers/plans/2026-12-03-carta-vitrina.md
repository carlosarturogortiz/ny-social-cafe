# Carta vitrina 3D + metro NY — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the 8 menu pages into a "vitrina" (sticky 3D product stage driven by scroll) with New York subway signage, and bring Brunch privados, Nosotros and the Blog up to the home's immersive level.

**Architecture:** Drinks are rendered once each in Blender (transparent PNG with shadow, same look as the home latte) and exported to WebP; food uses the owner's real photos re-photographed in the studio on a cream backdrop. A new `assets/js/vitrina.js` (IIFE, `NYWVitrina`) wraps the existing menu list without changing its DOM contract; subway signage is CSS + small SVG. Interior pages reuse `motion.js` reveals/parallax plus a reading-progress "line".

**Tech Stack:** Static HTML/CSS/JS (no build), Blender 5.3 Cycles (Python), Atelier/`tools/media/realzar.py`, Playwright tests, `node tools/media/png2webp.cjs`.

**Spec:** `docs/superpowers/specs/2026-12-03-carta-vitrina-design.md` (approved 2026-12-03). Read `CLAUDE.md` first.

## Global Constraints

- Do not change product names, descriptions, prices, the cart, or the WhatsApp messages (tests compare them with the old site).
- Keep the DOM contract: `.menu-row`, `.add[data-product]`, `data-sizes` / `data-price`, `[data-price-out]`, `[data-filter-btn]` / `[data-category]`.
- Size ratios for P/M/G on stage: 0.78 / 0.885 / 1.0 (G = 1.0). Single-price items never scale.
- Performance per touched page, strict profile (`tools/medicion/`): LCP ≤ 2.5 s mobile and desktop, CLS ≤ 0.1.
- Reduced motion / no JS: list works as today, each row shows its static image; no rotation, no animated line.
- Accessibility: stage is `aria-hidden="true"`; keyboard operable; `:focus-visible`; text contrast AA (tested in `contraste.spec.js` style).
- Subway look is evoked (colored line, circle + letter, station signs), never the MTA logo or its official typeface. Fonts stay Instrument Serif / Instrument Sans.
- Studio spend only after `--estimate` and the owner's go-ahead; total cap US$15 (`tools/media/gasto.json`, now 10.71). Never send a photo with people; check every owner photo by eye.
- Blender: one render per process (Metal crashes on the 3rd render in one process).
- No new vendor libraries; GSAP/ScrollTrigger/Lenis stay loaded only by `motion.js`.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Do not touch `*_ny_workcafe/`, root `superpowers/`, the backup folder.

## Review Focus

1. Filtering a menu while the stage shows a now-hidden product → stage switches to the first visible product, line redraws (test in Task 3).
2. Changing P/M/G on a row that is not the one on stage → stage switches to that row and scales (test in Task 3).
3. Short phones (390×667) with the sticky stage → "Agregar" and P/M/G of the centred row stay fully visible and tappable, not under the stage or the floating WhatsApp group (test in Task 3).
4. A row without image (`data-img` missing) → station card shows, no broken image request (test in Task 3).
5. Fast scroll/flick through 15 rows → no more than one image request per row and no layout shift (CLS test in Task 3).

---

### Task 1: Drink base models in Blender + sample renders (owner checkpoint)

**Files:**
- Create: `tools/blender/bebidas.py`, `tools/blender/bebidas.json`
- Modify: `tools/blender/README.md`

**Interfaces:**
- Produces: `bebidas.json` = `{ "<Product name exactly as data-product>": { "slug": "latte-frio", "base": "frio|caliente|espresso|licuado|jugo|soda|saludable", "liquido": [...layers], "extras": [...] } }` for every drink on the 5 drink pages (≈ 43; names from `grep -o 'data-product="[^"]*"'` in those pages). Renders: `tools/media/crudo/bebidas/<slug>.png`, 1200×1500, transparent background (film transparent) with a shadow catcher, same camera height/lens/lights/sticker/glass/ice as `tools/blender/latte.py` (import its builders where possible).
- CLI: `Blender -b --python tools/blender/bebidas.py -- --producto "<name>"` (one render) and `--muestra` printing the 6 sample names.

- [ ] **Step 1:** Build the 7 base vessels (cold = latte cup with ice; hot = ceramic cup + saucer; espresso = small cup; licuado = cup with dome + whipped cream; jugo; soda with bubbles; saludable) reusing `latte.py` materials.
- [ ] **Step 2:** Fill `bebidas.json` for all drinks (liquid colors/layers from the product description only; never invent ingredients the page copy doesn't give).
- [ ] **Step 3:** Render the 6 samples — Latte Frío, Frappé de Café, Cappuccino (hot), Espresso, a juice (Maracuyá) and a soda (Fresa) — one process each. Build a labelled contact sheet `scratchpad/bebidas/muestra.jpg` and look at it critically (glass/ice/foam must read photographic).
- [ ] **Step 4:** Commit script + json + README. **STOP: owner approves the samples** before rendering the rest.

### Task 2: Render all drinks + export WebP (owner checkpoint)

**Files:**
- Create: `ny-workcafe/assets/img/carta/<slug>-{480,800}.webp` (one pair per drink); `tools/media/carta-export.sh`

**Interfaces:**
- Consumes: Task 1 `bebidas.json`, renders.
- Produces: per drink `assets/img/carta/<slug>-480.webp` and `-800.webp` (4:5, transparent, q82 via `png2webp.cjs`, each ≤ 60 KB at 800). Slug = `bebidas.json[name].slug`.

- [ ] **Step 1:** Render every remaining drink (loop of single-render processes, log times).
- [ ] **Step 2:** `tools/media/carta-export.sh <png-dir> <out-dir>` exports both widths; run it.
- [ ] **Step 3:** Contact sheet of all drinks → **STOP: owner approves** → commit webp + script.

### Task 3: Vitrina engine + pilot page Bebidas frías (owner checkpoint)

**Files:**
- Create: `ny-workcafe/assets/js/vitrina.js`, `tests/vitrina.spec.js`
- Modify: `ny-workcafe/assets/js/main.js` (size-change event), `ny-workcafe/assets/css/styles.css` (`.estacion`, `.vitrina`, `.linea`), `ny-workcafe/bebidas-frias.html`, `tests/carta.spec.js` (hero expectations for this page), `CLAUDE.md`

**Interfaces:**
- Consumes: Task 2 webp.
- Produces:
  - `main.js`: `initAddControls` dispatches `new CustomEvent('nyw:talla', { bubbles: true, detail: { talla: 'P'|'M'|'G'|null } })` on the `.add` when a size chip is chosen.
  - Markup per row: `li.menu-row[data-img="assets/img/carta/<slug>"][data-img-alt="…"]` (no extension/width; the engine appends `-480.webp`/`-800.webp`). Food rows without photo omit `data-img`.
  - Page header: `header.estacion` replaces `section.cat-hero` on menu pages: `.estacion__linea` (circle with letter, `--linea` color), `h1`, `.lede`, `.meta`, "Manizales". Line letters/colors: frías F `#2f7a3d`, calientes C `#8a4b2a`, saludables S `#5f8f3a`, jugos J `#e0892b`, sodas Z `#c23b4a`, panadería P `#b8862f`, repostería R `#a23b6b`, brunch B `#3a5f8f` (builder may tune for AA).
  - `NYWVitrina.init(root = document)`: wraps `.carta__lista` in `.vitrina` with a sticky `.vitrina__escenario[aria-hidden="true"]` (desktop: left column; mobile: top, ≈ 40 vh, strip ≤ 667 px tall), picks the active row = the visible row whose centre is nearest the centre of the list viewport (IntersectionObserver), on hover/focus of a row, and on `nyw:talla`; swaps the stage image with a ~400 ms enter (rotate 8–12°, scale, shadow) under `html[data-motion]:not([data-motion="reduced"])`; scales by talla (0.78/0.885/1); shows a station card (name + line + price) when the row has no `data-img`; draws `.linea` (SVG/CSS) through the visible rows' stations and redraws on filter. First row's image is in the HTML (`fetchpriority="high"`, LCP). In reduced motion / no JS each row shows its own `<img loading="lazy">` instead of the stage.

- [ ] **Step 1: Write failing tests** in `tests/vitrina.spec.js` (escritorio + movil): stage shows the first row on load; scrolling to row 5 puts it on stage; choosing G on a non-active row puts that row on stage with scale 1.0 and M → 0.885; filter "Especialidades frías" → stage shows first visible product and hidden rows have no station; row without `data-img` shows `.vitrina__tarjeta` and no 404 request; reduced motion → no `.vitrina__escenario`, every row has its own img; at 390×667 the centred row's `.btn-add` is fully inside the viewport and not covered by the stage or `.float-group` (elementFromPoint); CLS of a fast scroll ≤ 0.1; each row image requested at most once.
- [ ] **Step 2:** Run `npx playwright test tests/vitrina.spec.js` → FAIL.
- [ ] **Step 3:** Implement `nyw:talla`, `vitrina.js`, CSS, station header and `data-img` on `bebidas-frias.html` (script after `motion.js`).
- [ ] **Step 4:** `npm test` (all projects) and `--project webkit` green; LCP/CLS of `bebidas-frias.html` within budget.
- [ ] **Step 5:** Commit. **STOP: owner reviews the pilot in local** (desktop + phone).

### Task 4: Roll out to the other 4 drink pages

**Files:** Modify `bebidas-calientes.html`, `bebidas-saludables.html`, `jugos-naturales.html`, `sodas-saborizadas.html`, `tests/carta.spec.js`, `tests/vitrina.spec.js` (parametrize over the 5 drink pages).

- [ ] **Step 1:** Extend `vitrina.spec.js` to loop the 5 drink pages (stage + first-row LCP image + every drink row has `data-img` that exists on disk) → FAIL.
- [ ] **Step 2:** Apply station header + `data-img` + script to the 4 pages.
- [ ] **Step 3:** Full suite + webkit green; LCP/CLS for each page within budget. Commit.

### Task 5: Food photos (studio) + food pages (owner checkpoints)

**Files:** Modify `tools/media/lotes.json` (lote 11), `panaderia.html`, `reposteria.html`, `brunch.html`; Create `ny-workcafe/assets/img/carta/<slug>-{480,800}.webp` for food.

**Interfaces:**
- Consumes: owner's phone photos (placed by the controller in `tools/media/fuentes/comida/`), existing food photos in `assets/img/v2/`.
- Produces: one 4:5 photo per food product on a seamless cream backdrop matching `--c-latte` (studio "re-photograph this exact product" prompt, `nano-banana-2`, ≈ US$0.06 each); same webp naming as drinks so the engine needs no change.

- [ ] **Step 1:** Check every source photo by eye (no people/hands/faces); add lote 11 items; `--estimate` → **STOP: owner go-ahead** with the total.
- [ ] **Step 2:** Run lote 11 (max 2 attempts per item), contact sheet → **STOP: owner approves**.
- [ ] **Step 3:** Export webp, add station header + `data-img` to the 3 food pages (products still without photo keep the station card); extend `vitrina.spec.js` to the 8 pages; full suite + webkit + LCP/CLS. Commit.

### Task 6: Brunch privados, Nosotros, Blog + articles (owner checkpoint)

**Files:** Modify `brunch-privados.html`, `nosotros.html`, `blog.html`, the 7 `blog-*.html`, `styles.css`, `motion.js` only if a new data attribute is needed; Create `tests/interiores.spec.js`.

**Interfaces:**
- Station header (`header.estacion`) on all of them (Brunch privados = line B, Nosotros = N, Blog = line per category).
- Brunch privados: event types as stations on a line; the 3 packages enter staggered (`data-reveal-group`); local photos with `data-parallax`. Form script and its WhatsApp text untouched.
- Nosotros: sections as stations of one line ("Inspirados en Nueva York" → "Hechos para Manizales" → "Lo que nos define" → "El local"), photos with slow parallax/zoom.
- Blog: featured post as a "próxima salida" departure board; category chips colored as lines.
- Articles: `.lectura` progress line fixed under the header with one station per `h2` (click jumps to it), filled by scroll; header image with slow zoom. All of it off in reduced motion.

- [ ] **Step 1: Failing tests** in `tests/interiores.spec.js`: each page has `header.estacion` with h1; article progress line has as many stations as `h2`, its fill grows with scroll, clicking a station focuses that `h2`; reduced motion → no progress animation, content all visible; brunch-privados form message unchanged (existing test still passes).
- [ ] **Step 2:** Implement; full suite + webkit; LCP/CLS for `brunch-privados`, `nosotros`, `blog`, one article.
- [ ] **Step 3:** Commit. **STOP: owner reviews in local.**

### Task 7: Verification and docs

**Files:** Modify `docs/superpowers/specs/2026-11-28-verificacion.md` (new section), `CLAUDE.md`.

- [ ] **Step 1:** `npm test`, `--project webkit`, `python3 -m unittest tools/media/test_realzar.py` all green; LCP/CLS table for every touched page (mobile + desktop, median of 3).
- [ ] **Step 2:** Run the `web-design-guidelines` review over the touched pages; fix real issues.
- [ ] **Step 3:** Record results in the verification doc; update CLAUDE.md (vitrina, estacion, `nyw:talla`, `data-img`, Blender bebidas pipeline). Commit.
