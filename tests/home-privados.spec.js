import { test, expect } from '@playwright/test';
import { readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';

// Home, "Brunch y eventos privados para 8 a 25 personas" (section.private): "De la finca a NY" (2026-12-21). Detrás, una
// vista de Blender (tools/blender/finca_ny.py -> tools/media/finca-ny-export.py -> assets/img/finca-ny/): el Eje Cafetero
// a la izquierda, Nueva York a la derecha y la taza de NY Workcafe en el centro, con el vapor abierto hacia los dos
// mundos. Con movimiento, finca-ny.js (después del load, cuando la sección está cerca) pone tres capas con parallax y
// granos y cerezas que flotan; sin JS o con movimiento reducido, el cuadro quieto (fijo.webp). El texto, el botón y la
// foto real del salón (en el marco de café) son los de siempre, en HTML.

const TAMANOS = [[1440, 900], [1366, 657], [1024, 768], [820, 1180], [390, 844], [360, 740]];
const IMG = new URL('../ny-workcafe/assets/img/finca-ny/', import.meta.url);
const kb = (p) => statSync(new URL(p, IMG)).size / 1024;
const HTML = readFileSync(new URL('../ny-workcafe/index.html', import.meta.url), 'utf8');
const listo = (page) => page.waitForFunction(() => window.NYWMotion && NYWMotion.ready);
const motor = (page) => page.waitForFunction(() => window.NYWFincaNY && NYWFincaNY.estado().listo, null, { timeout: 15000 });
const capas = (page) => page.waitForFunction(() => document.querySelector('.finca-ny').classList.contains('is-capas'), null, { timeout: 15000 });
const variante = async (page) => ((await page.evaluate(() => matchMedia('(min-width: 48rem)').matches)) ? 'd' : 'm');
const alaSeccion = async (page) => {
  await page.locator('#private-title').evaluate((e) => e.closest('section').scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(1800); // las entradas (data-reveal) terminan
};
const solapa = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;

test.describe('De la finca a NY (brunch y eventos privados)', () => {
  test('el texto, el botón y la foto no cambian; la escena es decorativa', async ({ page }) => {
    await page.goto('/index.html');
    const s = page.locator('section[data-section="private"]');
    await expect(s.locator('h2#private-title')).toHaveText('Brunch y eventos privados para 8 a 25 personas');
    await expect(s.locator('.lede')).toHaveText('Cumpleaños, reuniones de trabajo, talleres y lanzamientos en un espacio privado del café, con menú a tu medida. Hay WiFi, proyector, pantalla y sonido.');
    await expect(s.locator('p.meta')).toHaveText('Tres paquetes: Básico, Medio y Full.');
    const btn = s.getByRole('link', { name: 'Solicitar información' });
    await expect(btn).toHaveAttribute('href', 'brunch-privados.html');
    await expect(btn).toHaveClass(/btn--primary/);
    const foto = s.locator('.finca-ny__foto img');
    await expect(foto).toHaveAttribute('alt', 'Grupo reunido en el salón, bajo las plantas colgantes y los arcos');
    await expect(foto).toHaveAttribute('src', 'assets/img/v2/cafe4-1280.webp');
    await expect(s.locator('.finca-ny')).toHaveAttribute('aria-hidden', 'true');
    await expect(s.locator('.finca-ny img')).toHaveAttribute('alt', '');
    // nada de texto en la escena ni marcas
    expect(await s.locator('.finca-ny').innerText()).toBe('');
  });

  test('la oferta de 24 oz y los combos no cambian (marcado y CSS byte a byte iguales a main 06d016f, más la tarjeta compacta de 1024-1365)', () => {
    const sha = (a, b) => createHash('sha256').update(HTML.slice(HTML.indexOf(a), HTML.indexOf(b))).digest('hex');
    expect(sha('<section class="section section--lienzo ritual"', '<!-- 5 · SPACE')).toBe('009335bd10eb3c40dd18f6876996f185a2878c44a80618a749474d1a3e45eea9');
    expect(sha('/* 4 · Ritual', '/* 5 · Space')).toBe('ea3be6e09787dc450888e0b224fa216687c41227c80f97be6024d0162d8c3195');
  });

  test('nada antes del load ni lejos; cerca, solo las capas de su variante (sin el fijo), el atlas y su hoja', async ({ page }) => {
    const pedidos = [];
    page.on('request', (r) => { if (/img\/finca-ny\/|js\/finca-ny\.js|granos-crema|privados-granos\.css/.test(r.url())) pedidos.push({ u: new URL(r.url()).pathname.replace(/^.*assets\//, ''), t: Date.now() }); });
    await page.goto('/index.html', { waitUntil: 'load' });
    await listo(page);
    await page.waitForTimeout(800);
    const tiempos = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      const r = performance.getEntriesByType('resource').filter((e) => /finca-ny|granos-crema|privados-granos/.test(e.name));
      return { load: nav.loadEventStart, antes: r.filter((e) => e.startTime < nav.loadEventStart).map((e) => e.name) };
    });
    expect(tiempos.antes).toEqual([]);
    // arriba del todo, lejos: solo el motor
    expect(pedidos.map((p) => p.u).filter((u) => !/finca-ny\.js/.test(u))).toEqual([]);
    await alaSeccion(page);
    await capas(page);
    await motor(page);
    const v = await variante(page);
    const img = pedidos.map((p) => p.u).filter((u) => /img\/finca-ny\//.test(u)).sort();
    expect(img).toEqual([`img/finca-ny/${v}/fondo.webp`, `img/finca-ny/${v}/medio.webp`, `img/finca-ny/${v}/taza.webp`]);
    expect(pedidos.some((p) => /granos-crema\/granos\.webp/.test(p.u))).toBe(true);
  });

  test('parallax: el fondo se queda atrás, el medio menos, la taza con la página; granos con profundidad', async ({ page }) => {
    const errores = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    await page.goto('/index.html', { waitUntil: 'load' });
    await listo(page);
    await alaSeccion(page);
    await capas(page);
    await motor(page);
    const en = async (p) => { await page.evaluate((p) => NYWFincaNY.forzar(p), p); return page.evaluate(() => NYWFincaNY.estado()); };
    const a = await en(1);
    const b = await en(-1);
    await page.evaluate(() => NYWFincaNY.forzar(null));
    expect(Math.abs(a.desplazamientos.fondo - b.desplazamientos.fondo)).toBeGreaterThan(Math.abs(a.desplazamientos.medio - b.desplazamientos.medio) + 4);
    expect(Math.abs(a.desplazamientos.medio - b.desplazamientos.medio)).toBeGreaterThan(4);
    expect(a.desplazamientos.taza).toBe(0);
    expect(b.desplazamientos.fondo).toBeGreaterThan(a.desplazamientos.fondo); // al bajar, el fondo baja respecto a la página
    expect(a.granos).toBeGreaterThanOrEqual(4);
    expect(errores).toEqual([]);
  });

  test('los granos nunca tapan un texto, el botón, la foto ni la taza; los adornos del marco no se recortan (6 tamaños)', async ({ page }, info) => {
    test.skip(info.project.name !== 'escritorio', 'recorre los tamaños él mismo');
    for (const [w, h] of TAMANOS) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto('/index.html', { waitUntil: 'load' });
      await listo(page);
      await alaSeccion(page);
      await capas(page);
      await motor(page);
      for (const p of [-1, 0, 1]) {
        await page.evaluate((p) => NYWFincaNY.forzar(p), p);
        const r = await page.evaluate(() => {
          const sec = document.querySelector('[data-section="private"]');
          const textos = [];
          for (const el of sec.querySelectorAll('h2, p')) {
            const rg = document.createRange();
            rg.selectNodeContents(el);
            for (const q of rg.getClientRects()) if (q.width > 1) textos.push({ t: el.tagName, left: q.left, right: q.right, top: q.top, bottom: q.bottom });
          }
          for (const el of sec.querySelectorAll('a, .finca-ny__foto')) { const q = el.getBoundingClientRect(); textos.push({ t: el.className, left: q.left, right: q.right, top: q.top, bottom: q.bottom }); }
          const e = document.querySelector('.finca-ny').getBoundingClientRect();
          const v = matchMedia('(min-width: 48rem)').matches ? [38, 52, 62, 90] : [22, 50, 78, 92];
          textos.push({ t: 'taza', left: e.left + e.width * v[0] / 100, right: e.left + e.width * v[2] / 100, top: e.top + e.height * v[1] / 100, bottom: e.top + e.height * v[3] / 100 });
          const granos = [...sec.querySelectorAll('.grano__img')].map((g) => { const q = g.getBoundingClientRect(); return { left: q.left, right: q.right, top: q.top, bottom: q.bottom }; });
          // adornos: ::before (arriba a la derecha) desde el estilo calculado; la ramita de abajo es un span
          const f = sec.querySelector('.finca-ny__foto');
          const fr = f.getBoundingClientRect();
          const cs = getComputedStyle(f, '::before');
          const orn = parseFloat(cs.width);
          const antes = { left: fr.right - parseFloat(cs.right) - orn, right: fr.right - parseFloat(cs.right), top: fr.top + parseFloat(cs.top), bottom: fr.top + parseFloat(cs.top) + orn };
          const rama = sec.querySelector('.finca-ny__rama').getBoundingClientRect();
          const sr = sec.getBoundingClientRect();
          return { textos, granos, antes, rama: { left: rama.left, right: rama.right, top: rama.top, bottom: rama.bottom }, sec: { left: sr.left, right: sr.right, top: sr.top, bottom: sr.bottom }, vw: innerWidth, sw: document.documentElement.scrollWidth };
        });
        for (const g of r.granos) for (const t of r.textos) expect(solapa(g, t), `${w}x${h} p=${p}: un grano sobre ${t.t}`).toBe(false);
        for (const o of [r.antes, r.rama]) {
          expect(o.left, `${w}x${h}: adorno recortado`).toBeGreaterThanOrEqual(r.sec.left - 0.5);
          expect(o.right, `${w}x${h}: adorno recortado`).toBeLessThanOrEqual(r.sec.right + 0.5);
          expect(o.top, `${w}x${h}: adorno recortado`).toBeGreaterThanOrEqual(r.sec.top - 0.5);
          expect(o.bottom, `${w}x${h}: adorno recortado`).toBeLessThanOrEqual(r.sec.bottom + 0.5);
          for (const t of r.textos.filter((t) => t.t === 'H2' || t.t === 'P' || /btn/.test(t.t))) expect(solapa(o, t), `${w}x${h}: adorno sobre texto`).toBe(false);
        }
        expect(r.sw, `${w}x${h}: scroll horizontal`).toBeLessThanOrEqual(r.vw);
      }
    }
  });

  test('contraste AA sobre los píxeles reales: título 3:1 (grande), entradilla y meta 4,5:1; el botón 4,5:1', async ({ page }) => {
    await page.goto('/index.html', { waitUntil: 'load' });
    await listo(page);
    await alaSeccion(page);
    await capas(page);
    await motor(page);
    for (const [sel, min] of [['#private-title', 3], ['.private .lede', 4.5], ['.private p.meta', 4.5]]) {
      const el = page.locator(sel);
      const color = await el.evaluate((e) => getComputedStyle(e).color);
      await el.evaluate((e) => { e.style.color = 'transparent'; });
      const caja = await el.boundingBox();
      const png = (await page.screenshot({ clip: caja, animations: 'disabled' })).toString('base64');
      await el.evaluate((e) => { e.style.color = ''; });
      const razon = await page.evaluate(async ({ b64, color }) => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + b64;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        const x = c.getContext('2d');
        x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, c.width, c.height).data;
        const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
        const L = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
        const ls = [];
        for (let i = 0; i < d.length; i += 4) ls.push(L(d[i], d[i + 1], d[i + 2]));
        ls.sort((a, b) => a - b);
        const fondo = ls[Math.floor(ls.length * 0.02)]; // lo más oscuro detrás (2.º percentil): el texto es oscuro
        const [r, g, b] = color.match(/\d+/g).map(Number);
        const t = L(r, g, b);
        return (Math.max(fondo, t) + 0.05) / (Math.min(fondo, t) + 0.05);
      }, { b64: png, color });
      expect(razon, sel).toBeGreaterThanOrEqual(min);
    }
    const [fg, bg] = await page.locator('.private .btn--primary').evaluate((e) => [getComputedStyle(e).color, getComputedStyle(e).backgroundColor]);
    const L = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const a = L(fg.match(/\d+/g).map(Number)), b = L(bg.match(/\d+/g).map(Number));
    expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toBeGreaterThanOrEqual(4.5);
  });

  test('presupuesto: capas, fijos y motor', () => {
    const capasD = kb('d/fondo.webp') + kb('d/medio.webp') + kb('d/taza.webp');
    const capasM = kb('m/fondo.webp') + kb('m/medio.webp') + kb('m/taza.webp');
    const js = statSync(new URL('../ny-workcafe/assets/js/finca-ny.js', import.meta.url)).size / 1024;
    expect(capasD + js + 95).toBeLessThanOrEqual(700); // + el atlas de los granos (94 KB, compartido con Brunch privados)
    expect(capasM + js + 95).toBeLessThanOrEqual(450);
    expect(kb('d/fijo.webp')).toBeLessThanOrEqual(260);
    expect(kb('m/fijo.webp')).toBeLessThanOrEqual(160);
    expect(js).toBeLessThanOrEqual(16);
  });

  test('sin JS: el cuadro quieto de su variante, el texto y la foto', async ({ browser }, info) => {
    const ctx = await browser.newContext({ ...info.project.use, javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto('/index.html');
    const s = page.locator('section[data-section="private"]');
    await s.scrollIntoViewIfNeeded();
    const fijo = s.locator('.finca-ny__fijo img');
    await expect(fijo).toBeVisible();
    await expect.poll(() => fijo.evaluate((i) => i.complete && i.naturalWidth > 0 && /finca-ny\/[dm]\/fijo\.webp/.test(i.currentSrc)), { timeout: 10000 }).toBe(true);
    await expect(s.locator('#private-title')).toBeVisible();
    await expect(s.getByRole('link', { name: 'Solicitar información' })).toBeVisible();
    await expect(s.locator('.finca-ny__capa')).toHaveCount(0);
    await ctx.close();
  });
});

test.describe('De la finca a NY con movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });
  test('el cuadro quieto; ninguna capa; los granos quietos, sin parallax', async ({ page }) => {
    const pedidos = [];
    page.on('request', (r) => { if (/img\/finca-ny\//.test(r.url())) pedidos.push(new URL(r.url()).pathname); });
    await page.goto('/index.html', { waitUntil: 'load' });
    await page.waitForFunction(() => window.NYWFincaNY);
    await alaSeccion(page);
    await motor(page);
    const fijo = page.locator('.finca-ny__fijo img');
    await expect(fijo).toBeVisible();
    await expect.poll(() => fijo.evaluate((i) => i.complete && i.naturalWidth > 0)).toBe(true);
    expect(pedidos.filter((u) => /fondo|medio|taza/.test(u))).toEqual([]);
    const e = await page.evaluate(() => NYWFincaNY.estado());
    expect(e.reducido).toBe(true);
    expect(e.capas).toBe(0);
    await expect(page.locator('#private-title')).toBeVisible();
  });
});
