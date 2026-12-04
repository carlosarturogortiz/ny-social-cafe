# Home banners con animación continua — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the home's one-gesture autoplay hook with a scroll-scrubbed Blender animation (glass of iced latte, rigid-body ice, pour → swirl → splash → three glasses with straws) that runs behind four horizontal banners.

**Architecture:** One Blender scene renders a frame sequence in two framings (16:9 desktop, 2:3 portrait). The home draws the current frame on a sticky `<canvas>` behind four `section.banner`s; the frame index comes from the scroll position across the banners. An `<img>` of frame 0 under the canvas is the LCP. A new `assets/js/banners.js` (IIFE `NYWBanners`) replaces `latte-autoplay.js`.

**Tech Stack:** Blender 5.3 Cycles + rigid body (Python), ffmpeg, `node tools/media/png2webp.cjs`, static HTML/CSS/JS, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-03-home-banners-scroll-design.md` (approved 2026-12-03). Read `CLAUDE.md` first.

## Global Constraints

- **Owner: it must look very real.** Photographic product-CGI quality (premium beverage ad): physically based glass with real refraction/caustics and condensation droplets, ice with internal bubbles/fractures (latte3 look), liquid with believable viscosity, motion blur on fast motion, soft studio light, depth of field. Anything that reads as CG/plastic is rejected before the owner sees it.
- Only `ny-workcafe/index.html` (and its own assets/CSS/JS) changes on the site; other pages and shared `tokens.css`/`styles.css` do not change visibly. The new cream palette is home-scoped.
- Only the portafilter/group head of the machine is ever visible (close framing), never the whole machine.
- The glass vessel is only for this animation; the menu keeps its approved cups.
- Ice must be rigid-body physics (falls with weight, collides, bounces). Liquid may be simulation or animated meshes/ribbons.
- Frame weight (total over the whole scroll): ≤ 4 MB desktop (~1280×720), ≤ 2.5 MB mobile (~720×1080); first pass (every 4th frame) ≤ 1 MB.
- LCP ≤ 2.5 s and CLS ≤ 0.1, strict profile (`node tools/medicion/lcp.mjs http://localhost:8080/ 5`), mobile and desktop.
- No scroll lock; works with or without Lenis (read `scrollY` in rAF).
- Reduced motion / no JS: no animation; each banner shows a representative still frame.
- Banner texts are real HTML (not in the canvas); stage is `aria-hidden`; AA contrast.
- Prices, product names, cart and WhatsApp messages unchanged; banner 04 uses the standard `.add` controls.
- Do not copy the reference's brand, logo, text or images.
- Blender: one render per process (Metal crashes on the 3rd); ~3 min/frame max on the M3.
- No studio (Atelier) spend in this plan. Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Fast fling from top to bottom and back → frames follow without blank canvas or stale frame at rest (test in Task 3).
2. Frames still loading (throttled network) → nearest loaded frame shown, never a blank canvas (test in Task 3).
3. Resize/rotation between desktop and portrait → the right sequence loads, canvas redraws at the new size (test in Task 3).
4. Arriving with a `#hash` or restored scroll position in the middle of the banners → correct frame on first paint (test in Task 3).
5. Keyboard Tab through banner CTAs and banner 04 `.add` controls → page scrolls to them and the frame matches; focus is never hidden behind the stage (test in Task 3).

---

### Task 1: Blender scene + animatic (owner checkpoint)

**Files:** Create `tools/blender/banners.py`; Modify `tools/blender/README.md`.

**Interfaces:**
- Produces: `banners.py` with `--animatic` (fast low-sample render of the whole sequence, desktop framing, to `tools/media/crudo/banners/animatic/`), `--frame N --encuadre d|m` (one final frame), `--rango A B --encuadre d|m` (loop of single-frame processes), and `TRAMOS = {1: (0, 53), 2: (54, 107), 3: (108, 161), 4: (162, 215)}` (216 frames; builder may change the count but must keep four contiguous ranges and export them).
- Scene: reuse `tools/blender/latte.py` materials/lights/cream backdrop and, from the Nuova Simonelli machine, ONLY the group head + portafilter (maneral) with its two spouts entering from the top of frame (owner: the whole machine must not be visible); new clear thick glass (slightly tapered highball) with condensation droplets, layered iced latte, NY Workcafe logo on the glass; rigid-body irregular ice (approved latte3 ice look); pour stream, coffee/milk swirl with orbiting ice, splash into the glass; three glasses P/M/G (0.78/0.885/1.0) with a green straw dropping inside each.

- [ ] **Step 1:** Build the scene and bake the rigid-body ice; check the bake visually (ice falls, collides, settles naturally).
- [ ] **Step 2:** Render the animatic (low samples, 640×360) and assemble `scratchpad/banners/animatic.mp4` with banner labels 01–04 burned in at the range boundaries.
- [ ] **Step 3:** Commit script + README. **STOP: owner approves the animatic.**

### Task 2: Final renders + WebP sequences (owner checkpoint)

**Files:** Create `ny-workcafe/assets/img/banners/d/f-000.webp…`, `ny-workcafe/assets/img/banners/m/f-000.webp…`, `ny-workcafe/assets/img/banners/manifest.json`, `tools/media/banners-export.sh`.

**Interfaces:**
- Consumes: Task 1 scene.
- Produces: `manifest.json` = `{ "d": { "n": 216, "w": 1280, "h": 720, "bytes": <total> }, "m": { "n": <count>, "w": 720, "h": 1080, "bytes": <total> }, "tramos": { "1": [0,53], … }, "fijos": { "1": <frame>, "2": …, "3": …, "4": … } }` — `fijos` are the still frames for reduced motion / no JS.

- [ ] **Step 1:** Render all desktop and portrait frames (one process per frame, logged).
- [ ] **Step 2:** `tools/media/banners-export.sh <png-dir> <out-dir> <encuadre>` → WebP sequence within the Global weight budgets; write manifest.
- [ ] **Step 3:** Review videos `scratchpad/banners/final-d.mp4` and `final-m.mp4` → **STOP: owner approves** → commit.

### Task 3: Home rebuild with banners (owner checkpoint)

**Files:**
- Create: `ny-workcafe/assets/js/banners.js`, `ny-workcafe/assets/css/home.css`, `tests/banners.spec.js`
- Modify: `ny-workcafe/index.html`, `CLAUDE.md`, `tests/home.spec.js` (only what referenced the old hook)
- Delete: `ny-workcafe/assets/js/latte-autoplay.js`, `ny-workcafe/assets/video/latte-*`, `ny-workcafe/assets/img/latte/k0-*`/`k5-*`, `tests/latte.spec.js` (stay in git)

**Interfaces:**
- Consumes: Task 2 manifest + sequences.
- Produces: `NYWBanners.init({ seccion, canvas, manifest })`; markup `section.banners > .banners__escenario[aria-hidden] (img.banners__lcp + canvas) + section.banner[data-banner="1|2|3|4"]` each with a kicker ("01 · El ritual"…), heading, copy from the spec's table, CTAs; banner 04 holds the Latte Frío `.add` controls (`data-sizes` with today's prices). Frame index = tramo of the banner under the viewport centre, eased with a short hold when its text is centred.

- [ ] **Step 1: Failing tests** (`tests/banners.spec.js`, escritorio/movil/tablet + webkit where relevant): frame 0 img is the LCP candidate (`fetchpriority=high`); scrolling to each banner shows a frame inside its tramo (`window.NYWBanners.frame()`); fling top→bottom→top ends on the right frame; throttled network never leaves the canvas blank; resize desktop↔portrait switches sequence; deep-link/restored scroll paints the right frame; Tab through CTAs and `.add` keeps focus visible and frame in tramo; reduced motion/no JS → no canvas, each banner shows its `fijos` still; `.add` adds Latte Frío P/M/G with today's prices; no request for the old MP4s/posters.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement; remove the old hook files and references (preloads, `--marco-*`, header light-variant logic if it only served the hook).
- [ ] **Step 4:** `npm test`, `--project webkit`, LCP/CLS of the home (mobile + desktop) and total bytes per framing; screenshots per banner at 1440×900 and 390×844.
- [ ] **Step 5:** Commit. **STOP: owner reviews the home in local.**

### Task 4: Verification and docs

**Files:** Modify `docs/superpowers/specs/2026-11-28-verificacion.md`, `CLAUDE.md`, `tools/media/README-latte-video.md` (mark retired).

- [ ] **Step 1:** Full `npm test`, `--project webkit`, `python3 -m unittest tools/media/test_realzar.py` green; LCP/CLS + transferred bytes table for the home.
- [ ] **Step 2:** `web-design-guidelines` review of the home; fix real issues.
- [ ] **Step 3:** Record results and accepted deviations; commit.
