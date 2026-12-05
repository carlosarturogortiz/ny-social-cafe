# Sección intro con fotos grandes y granos de café — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the home's "Para trabajar, reunirse o tomar un café sin afán" section into a sticky, scroll-scrubbed stage with 3 big real photos and two Blender coffee-bean transitions (photo → beans; portal bean).

**Architecture:** The 3 photos are stacked `<img>`s inside a fixed-ratio frame; a transparent canvas (frame + margin, same scale) draws a Blender WebP-with-alpha sequence of the two transitions on top. A new `assets/js/granos.js` (IIFE `NYWGranos`) maps scroll → phase (photo 1, T1, photo 2, T2, photo 3) → frame, swaps which photo is visible, and applies the portal `clip-path` to photo 3 from per-frame data in the manifest. Two framings (d 3:2, m 4:5), split like the banners.

**Tech Stack:** Blender 5.3 Cycles + rigid body (Python), ffmpeg / `node tools/media/png2webp.cjs` (alpha WebP), static HTML/CSS/JS, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-04-intro-granos-design.md` (approved 2026-12-04). Read `CLAUDE.md` first (the Home banners / banners.js / Home CSS bullets describe the sibling engine and its lessons).

## Global Constraints

- **Owner: innovative, attention-grabbing, very real.** Photographic beans (roasted arabica: crease, oily sheen, varied tone/size), rigid-body collisions, motion blur, soft shadows with alpha; nothing plastic or game-like.
- Only `ny-workcafe/index.html` (its intro section), `assets/css/home.css`, new `assets/js/granos.js` and its assets/tests change on the site; banners, other sections, other pages, `banners.js` and `tests/banners.spec.js` do not change.
- Photos (real, existing files in `assets/img/v2/`, alts kept): 1 `cafe6`, 2 `cafe2`, 3 `cafe5`. Section texts unchanged.
- Transitions: T1 "la foto se vuelve granos" (photo 1 mosaic of ~200–400 beans breaks from an impact point, beans flip, collide, fall; photo 2 revealed below; reverses on scroll up). T2 "grano portal" (big bean enters spinning, bounces, centres, opens along its crease; photo 3 revealed through the opening via `clip-path` from manifest data, grows to fill; small beans collide).
- Framings: `(min-width: 48rem) and (min-aspect-ratio: 1/1)` → d (frame 3:2, text left ≈35 %, frame ≈60–65 % width), otherwise m (frame 4:5 on top ≈60 % height, text below, max height for portrait tablets). Exact complement queries as in the banners.
- T1 first frame must match photo 1 as shown on the page (same crop; emission-dominant photo faces, Standard view transform); tested by pixel comparison.
- Weight (bean layer only, whole scroll): ≤ 2 MB d, ≤ 1.5 MB m; nothing of this section is requested until it is ≈1–1.5 screens away; home LCP/CLS unchanged (LCP ≤ 2.5 s, CLS ≤ 0.1, `node tools/medicion/lcp.mjs http://localhost:8080/ 5`).
- Text stays still (no fades between photos), keeps `data-reveal`; photos lose `data-parallax`; 3-dot indicator `aria-hidden`, not clickable. Beans never cover the text at rest. AA contrast.
- No scroll lock; frame from `scrollY` read in rAF; works with or without Lenis. Reduced motion / no JS: no canvas, no sequence requests, the 3 photos large with the text.
- Lessons from banners.js that apply: frame ready only after `img.decode()`; check the first draw on a cleared canvas painted; measure against the stage (svh), never `innerHeight`; bounded retention window on phones; retry failed frames with backoff; cancel stale requests; nearest loaded frame or the still photo, never a hole.
- Blender: one render per process (Metal crashes on the 3rd); ≤ ~3 min per final frame on the M3. No studio (Atelier) spend; photos with people never go to generative models.
- Owner checkpoints are hard stops: animatic (Task 1), final sequence (Task 2), home in local (Task 3). Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Fling from photo 1 to photo 3 and back → right photo visible and the canvas on the right frame at rest; no frame of T1 left over photo 3 or vice versa (test in Task 3).
2. Throttled network / frames not loaded yet → the still photo of the current phase shows, never a hole or a half-broken photo frozen (test in Task 3).
3. Resize/rotation d↔m mid-transition → other sequence loads, frame and canvas scale match the new frame; the portal mask recomputed (test in Task 3).
4. Arriving with restored scroll / `#hash` in the middle of the section → correct phase, photo and frame on first paint (test in Task 3).
5. Seam T1 frame 0 vs photo 1 `<img>` and last T2 frame vs photo 3 → no visible jump (pixel-diff test in Task 3, threshold in the test).

---

### Task 1: Blender scene + animatic (owner checkpoint)

**Files:** Create `tools/blender/granos.py`; Modify `tools/blender/README.md`.

**Interfaces:**
- Produces `granos.py` with `--construir` (build + bake both transitions into `tools/media/crudo/granos/cache/granos.blend`; hard-fail if the bake is missing), `--animatic` (low samples, d framing, to `tools/media/crudo/granos/animatic/`), `--frame N --encuadre d|m`, `--rango A B --encuadre d|m` (one process per frame; the parent aborts with the frame named if a child fails), `--calidad`, `--salida`. Constants `T1 = (0, N1-1)`, `T2 = (N1, N-1)` (builder picks N1/N, ≈40–60 each), `MARCO = {'d': (3, 2), 'm': (4, 5)}`, canvas = frame + margin (builder fixes the margin and exports it).
- Per-frame portal data for T2 (lens: cx, cy, w, h, rot; photo 3 scale + offset), in frame-relative units, written to a JSON next to the renders.
- Scene: camera orthographic or long-lens facing the frame plane; photo 1 projected (exact page crop per framing, focal point chosen) on the mosaic beans' front faces; bean model (procedural or modelled, approved realism); rigid body with impact wave; portal bean split along its crease; small beans; shadow catcher with film transparent.

- [ ] **Step 1:** Build and bake; check visually (impact, flips, collisions, settling; portal opening).
- [ ] **Step 2:** Animatic of both transitions (d, low samples), composited over the real photos 1/2/3 with the same crop, to `scratchpad/granos/animatic.mp4` + 4 stills (T1 start/mid, T2 mid/end).
- [ ] **Step 3:** Commit script + README. **STOP: owner approves the animatic.**

### Task 2: Final renders + WebP alpha sequences (owner checkpoint)

**Files:** Create `ny-workcafe/assets/img/granos/{d,m}/f-NNN.webp`, `ny-workcafe/assets/img/granos/manifest.json`, `tools/media/granos-export.sh`.

**Interfaces:**
- Consumes Task 1.
- Produces `manifest.json` = `{ "d": { "n", "w", "h", "marco": [x, y, w, h], "bytes" }, "m": { … }, "t1": [a, b], "t2": [a, b], "portal": { "d": [ {cx, cy, w, h, rot, s, dx, dy} per T2 frame ], "m": [ … ] } }` (`marco` = the frame rectangle inside the canvas, in render pixels; portal values relative to the frame).

- [ ] **Step 1:** Render all d and m frames (one process per frame, logged).
- [ ] **Step 2:** `tools/media/granos-export.sh <png-dir> <out-dir> <encuadre>` → alpha WebP within ≤ 2 MB d / ≤ 1.5 MB m (report with samples if quality can't fit); write the manifest.
- [ ] **Step 3:** Review videos composited over the real photos `scratchpad/granos/final-d.mp4`, `final-m.mp4` → **STOP: owner approves** → commit.

### Task 3: Section rebuild with granos.js (owner checkpoint)

**Files:**
- Create: `ny-workcafe/assets/js/granos.js`, `tests/granos.spec.js`
- Modify: `ny-workcafe/index.html` (intro section + its inline CSS, script tag after `banners.js`), `ny-workcafe/assets/css/home.css`, `CLAUDE.md`

**Interfaces:**
- Consumes Task 2's manifest (may start earlier on a stand-in sequence from the animatic, swapped after owner approval, as with the banners).
- Produces `NYWGranos.init({ seccion, canvas, manifest })`, `NYWGranos.estado()` → `{ modo: 'animado'|'fijo', seq: 'd'|'m', fase: 'foto1'|'t1'|'foto2'|'t2'|'foto3', n, objetivo, dibujado, cargados, retenidos, limite, enVuelo, manifestListo }`.
- Markup: `section.intro[data-section="introduce"] > .intro__escenario > (.intro__texto [unchanged texts]) + .intro__marco > (img.intro__foto[data-foto="1|2|3"] ×3 + canvas.intro__granos[aria-hidden]) + .intro__puntos[aria-hidden]`.

- [ ] **Step 1: Failing tests** (`tests/granos.spec.js`, escritorio/movil/tablet + webkit where relevant): no sequence request before the section is near; at rest in each phase the right photo is visible and the others hidden; inside T1/T2 the frame is within the transition range and drawn; fling 1→3→1 ends right; throttled network shows the phase's still photo; resize d↔m switches sequence and keeps the frame aligned with the frame box; restored scroll mid-section paints the right phase; T1 frame 0 vs photo 1 and last T2 frame vs photo 3 pixel-diff below threshold; portal `clip-path` follows the manifest; beans never over the text at rest (text region pixels unchanged by the canvas); reduced motion / no JS → 3 large photos, no canvas, no sequence request; home LCP/CLS unchanged; weight budgets from the real files; Tab to "Leer sobre nosotros" keeps focus visible.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement (markup, CSS in `home.css`, `granos.js`); remove the 4-photo collage CSS that no longer applies.
- [ ] **Step 4:** `npm test`, `--project webkit`, LCP/CLS (mobile + desktop), bytes per framing; screenshots of each phase at 1440×900 and 390×844.
- [ ] **Step 5:** Commit. **STOP: owner reviews the home in local.**

### Task 4: Verification and docs

**Files:** Modify `docs/superpowers/specs/2026-11-28-verificacion.md`, `CLAUDE.md`.

- [ ] **Step 1:** Full `npm test`, `--project webkit` (3 runs, no flakes), `python3 -m unittest tools/media/test_realzar.py`; LCP/CLS + bytes table.
- [ ] **Step 2:** `web-design-guidelines` review of the section; fix real issues.
- [ ] **Step 3:** Record results, rulings and accepted deviations; commit.
