import { test, expect } from '@playwright/test';
import { readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';

// Home, "Bebidas calientes de 24 oz por $10.000" (section.ritual): la escena de Nueva York "Skyline y metro" (2026-12-17).
// ritual.js (después del load) pide ritual.css y escena-d.svg / escena-m.svg cuando la sección está cerca, y mueve con el
// scroll el dibujo (--D), el parallax y el tren. tools/ritual/escena.mjs genera las escenas.

const TAMANOS = [[1440, 900], [1366, 657], [1024, 768], [820, 1180], [390, 844], [360, 740]];
const listo = (page) => page.evaluate(() => window.NYWMotion && NYWMotion.ready);
const escenaLista = (page) => page.waitForFunction(() => window.NYWRitual && NYWRitual.estado().estado === 'lista', null, { timeout: 10000 });
const ir = (page, y) => page.evaluate((y) => (window.NYWMotion && NYWMotion.lenis ? NYWMotion.lenis.scrollTo(y, { immediate: true, force: true }) : window.scrollTo(0, y)), y);
const alBloque = async (page) => {
  await page.locator('.ritual__xl').evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await escenaLista(page);
  await page.waitForTimeout(1800); // las entradas (data-reveal) terminan
};
const solapa = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

// Las cajas de lo que se lee, en coordenadas de la pantalla: el h2 y la entradilla por líneas (Range), el enlace y el
// letrero por su caja.
const cajasTexto = (page) => page.evaluate(() => {
  const out = [];
  for (const sel of ['#ritual-title', '.ritual__xl .lede']) {
    const e = document.querySelector(sel);
    const b = e.getBoundingClientRect();
    const rg = document.createRange();
    rg.selectNodeContents(e);
    for (const r of rg.getClientRects()) {
      const y0 = Math.max(r.top, b.top), y1 = Math.min(r.bottom, b.bottom);
      if (r.width > 1 && y1 - y0 > 1) out.push({ t: sel, left: r.left, right: r.right, top: y0, bottom: y1 });
    }
  }
  for (const sel of ['.ritual__xl .cta-link', '.ny-letrero']) {
    const r = document.querySelector(sel).getBoundingClientRect();
    out.push({ t: sel, left: r.left, right: r.right, top: r.top, bottom: r.bottom });
  }
  return out;
});

// Píxeles distintos (algún canal > 10) entre dos capturas, dentro de cada caja (relativa al recorte).
const distintos = (page, a, b, cajas, clip) => page.evaluate(async ([a, b, cajas, clip]) => {
  const datos = async (b64) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const cv = document.createElement('canvas');
    cv.width = img.width; cv.height = img.height;
    const x = cv.getContext('2d');
    x.drawImage(img, 0, 0);
    return { d: x.getImageData(0, 0, cv.width, cv.height).data, w: cv.width, h: cv.height, k: img.width / clip.width };
  };
  const A = await datos(a), B = await datos(b);
  return cajas.map((c) => {
    let n = 0;
    const x0 = Math.max(0, Math.floor((c.left - clip.x - 2) * A.k)), x1 = Math.min(A.w, Math.ceil((c.right - clip.x + 2) * A.k));
    const y0 = Math.max(0, Math.floor((c.top - clip.y - 2) * A.k)), y1 = Math.min(A.h, Math.ceil((c.bottom - clip.y + 2) * A.k));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = (y * A.w + x) * 4;
      if (Math.max(Math.abs(A.d[i] - B.d[i]), Math.abs(A.d[i + 1] - B.d[i + 1]), Math.abs(A.d[i + 2] - B.d[i + 2])) > 10) n++;
    }
    return { t: c.t, n };
  });
}, [a, b, cajas, clip]);

test.describe('la escena de Nueva York de la oferta de 24 oz', () => {
  test('el letrero, el texto y la foto de siempre; la escena decorativa con sus cinco capas, detrás', async ({ page }) => {
    const errores = [];
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errores.push(m.text()); });
    page.on('pageerror', (e) => errores.push(e.message));
    await page.goto('/index.html', { waitUntil: 'load' });
    // El letrero de estación "24 oz · Express" con el círculo de la línea C, decorativo (repite el título).
    const letrero = page.locator('.ritual__xl .ny-letrero');
    await expect(letrero).toHaveAttribute('aria-hidden', 'true');
    expect((await letrero.innerText()).replace(/\s+/g, ' ').trim()).toBe('C 24 oz · Express');
    await expect(page.locator('.ny-letrero__linea')).toHaveText('C');
    // Los textos, el enlace y la foto, como estaban.
    await expect(page.locator('#ritual-title')).toHaveText('Bebidas calientes de 24 oz por $10.000');
    await expect(page.locator('.ritual__xl .lede')).toHaveText('Cappuccino, latte, chocolate o Milo, con crema chantilly incluida.');
    await expect(page.locator('.ritual__xl .cta-link')).toHaveAttribute('href', 'bebidas-calientes.html#promo-xl');
    await expect(page.locator('.ritual__xl .split__media img')).toHaveAttribute('alt', 'Bebida caliente de 24 oz frente al letrero NY de metal');
    await alBloque(page);
    const v = page.viewportSize().width >= 1024 ? 'd' : 'm';
    const ny = page.locator('.ritual__xl > .ny');
    await expect(ny).toHaveAttribute('aria-hidden', 'true');
    await expect(ny).toHaveAttribute('data-variante', v);
    expect(await ny.evaluate((e) => getComputedStyle(e).pointerEvents)).toBe('none');
    for (const c of ['fondo', 'ciudad', 'puente', 'via']) await expect(ny.locator(`.ny__capa--${c} > svg`)).toHaveCount(1);
    await expect(ny.locator('.ny__tren > svg')).toHaveCount(1);
    // Detrás de la foto y del texto (z), y la foto lleva el vapor.
    const z = await page.evaluate(() => ['.ny', '.ritual__xl > .split__media', '.ritual__xl > .split__body'].map((s) => +getComputedStyle(document.querySelector(s)).zIndex));
    expect(z[0]).toBeLessThan(z[1]);
    expect(z[0]).toBeLessThan(z[2]);
    await expect(page.locator('.ritual__xl .split__media .ny-vapor')).toHaveAttribute('aria-hidden', 'true');
    // Ni una imagen de contenido ni un control dentro de la escena; no deja la página más ancha.
    expect(await ny.locator('img, a, button, [tabindex]').count()).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
    // la escena se monta sin errores ni avisos en la consola (p. ej., un atributo SVG inválido)
    expect(errores).toEqual([]);
  });

  test('los combos de abajo no cambian (el mismo marcado que main)', () => {
    const html = readFileSync(new URL('../ny-workcafe/index.html', import.meta.url), 'utf8');
    const i = html.indexOf('<h2 data-reveal>Combos');
    const a = html.lastIndexOf('<div class="split" data-reveal-group>', i);
    const b = html.indexOf('</section>', i);
    expect(createHash('sha256').update(html.slice(a, b)).digest('hex')).toBe('348e7eaa33889e3c3c3ba5e93742174536c93896983df23c19cf49177cd3e873');
  });

  test('nada de la escena sobre el h2, la entradilla, el enlace ni el letrero (6 tamaños, tren y parallax en sus extremos)', async ({ page }, info) => {
    test.skip(info.project.name !== 'escritorio' && info.project.name !== 'webkit', 'recorre los tamaños él mismo');
    test.setTimeout(180000);
    for (const [w, h] of TAMANOS) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto('/index.html', { waitUntil: 'load' });
      await listo(page);
      await alBloque(page);
      const cajas = await cajasTexto(page);
      expect(cajas.length).toBeGreaterThanOrEqual(5);
      // un solo recorte que cubre todos los textos (y que cabe en la pantalla)
      const x = Math.max(0, Math.floor(Math.min(...cajas.map((c) => c.left)) - 4)), y = Math.max(0, Math.floor(Math.min(...cajas.map((c) => c.top)) - 4));
      const clip = { x, y, width: Math.min(w, Math.ceil(Math.max(...cajas.map((c) => c.right)) + 4)) - x, height: Math.min(h, Math.ceil(Math.max(...cajas.map((c) => c.bottom)) + 4)) - y };
      const visibles = cajas.filter((c) => c.top >= 0 && c.bottom <= h);
      expect(visibles.length, `${w}x${h}: los textos en pantalla`).toBeGreaterThanOrEqual(4);
      const tapa = await page.addStyleTag({ content: '.ritual__xl .split__body, .ritual__xl .split__body * { color: transparent !important; } .ny-letrero { background: none !important; } .ny-letrero__linea { background: none !important; box-shadow: none !important; }' });
      const oculta = await page.addStyleTag({ content: '.ritual__xl > .ny { visibility: hidden !important; }' });
      await page.waitForTimeout(100);
      const sin = (await page.screenshot({ clip, animations: 'disabled' })).toString('base64');
      await oculta.evaluate((e) => e.remove());
      for (const par of [-1, 1]) {
        for (const u of [0.04, 0.1, 0.16, 0.3, 0.5, 0.7]) {
          await page.evaluate((f) => NYWRitual.forzar(f), { D: 1.2, u, par });
          await page.waitForTimeout(60);
          const con = (await page.screenshot({ clip, animations: 'disabled' })).toString('base64');
          for (const r of await distintos(page, sin, con, visibles, clip)) expect(r.n, `${w}x${h} u=${u} par=${par}: la escena sobre ${r.t}`).toBe(0);
          // y el tren, por su caja, nunca sobre un texto
          const tren = await page.locator('.ny__tren').evaluate((e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; });
          for (const c of cajas) expect(solapa(tren, c), `${w}x${h} u=${u}: el tren sobre ${c.t}`).toBe(false);
        }
      }
      await tapa.evaluate((e) => e.remove());
      await page.evaluate(() => NYWRitual.forzar(null));
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${w}`).toBeLessThanOrEqual(w);
    }
  });

  test('con el scroll se dibuja, y el tren entra por la izquierda, para en el centro, sale por la derecha y vuelve al subir', async ({ page }) => {
    await page.goto('/index.html', { waitUntil: 'load' });
    await listo(page);
    await alBloque(page);
    const vh = page.viewportSize().height, vw = page.viewportSize().width;
    const pie = await page.locator('.ritual__xl').evaluate((e) => e.getBoundingClientRect().bottom + window.scrollY);
    // u = lo que ha subido la vía (el pie del bloque) por la pantalla: 0 al asomar abajo, 1 al salir arriba
    const enU = async (u) => {
      await ir(page, pie - vh * (1 - u));
      await page.waitForTimeout(250);
      return page.evaluate(() => {
        const r = document.querySelector('.ny__tren').getBoundingClientRect();
        return { u: NYWRitual.estado().u, D: NYWRitual.estado().D, left: Math.round(r.left), right: Math.round(r.right) };
      });
    };
    const ida = [];
    for (const u of [-0.3, 0.06, 0.25, 0.55, 0.75, 0.95]) ida.push(await enU(u));
    const vuelta = [];
    for (const u of [0.75, 0.55, 0.25, 0.06, -0.3]) vuelta.push(await enU(u));
    // fuera de la pantalla antes y después; dentro (algo) mientras cruza
    expect(ida[0].right).toBeLessThanOrEqual(0);
    expect(ida[5].left).toBeGreaterThanOrEqual(vw);
    for (const k of [1, 2, 3, 4]) expect(ida[k].right > 0 && ida[k].left < vw, `u=${ida[k].u}`).toBe(true);
    // avanza hacia la derecha al bajar
    for (let k = 1; k < ida.length; k++) expect(ida[k].left, `u=${ida[k].u}`).toBeGreaterThan(ida[k - 1].left);
    // parado en el centro: centrado (± 3 %)
    expect(Math.abs((ida[2].left + ida[2].right) / 2 - vw / 2)).toBeLessThan(vw * 0.03);
    // y al subir, vuelve: las mismas posiciones al revés
    const otra = [ida[4], ida[3], ida[2], ida[1], ida[0]];
    vuelta.forEach((v, k) => expect(Math.abs(v.left - otra[k].left), `vuelta u=${v.u}`).toBeLessThanOrEqual(2));
    // el dibujo: completo con la sección dentro, vacío antes de que asome, y se deshace al volver arriba
    expect(ida[2].D).toBeCloseTo(1.2, 2);
    const bloqueArriba = await page.locator('.ritual__xl .split__media').evaluate((e) => e.getBoundingClientRect().top + window.scrollY);
    await ir(page, bloqueArriba - vh - 50);
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => NYWRitual.estado().D)).toBe(0);
    const trazo = await page.locator('.ny__capa--ciudad path.t').first().evaluate((e) => parseFloat(getComputedStyle(e).strokeDashoffset.replace(/^calc\(/, '')));
    expect(trazo).toBeCloseTo(1, 2);
    // a medio entrar, a medio dibujar
    await ir(page, bloqueArriba - vh * 0.72);
    await page.waitForTimeout(250);
    const d = await page.evaluate(() => NYWRitual.estado().D);
    expect(d).toBeGreaterThan(0.1);
    expect(d).toBeLessThan(1.1);
  });

  test('parallax: lo lejano se queda más atrás que lo cercano', async ({ page }) => {
    await page.goto('/index.html', { waitUntil: 'load' });
    await listo(page);
    await alBloque(page);
    const dy = (par) => page.evaluate((par) => {
      NYWRitual.forzar({ D: 1.2, u: 0.3, par });
      return ['fondo', 'ciudad', 'puente', 'via'].map((c) => new DOMMatrix(getComputedStyle(document.querySelector(`.ny__capa--${c}`)).transform).m42);
    }, par);
    const [a, b] = [await dy(1), await dy(-1)];
    const recorrido = a.map((v, k) => Math.abs(b[k] - v));
    expect(recorrido[0]).toBeGreaterThan(recorrido[1]); // fondo > ciudad
    expect(recorrido[1]).toBeGreaterThan(recorrido[2]); // ciudad > puente
    expect(recorrido[2]).toBeGreaterThan(0);
    expect(recorrido[3]).toBe(0); // la vía va con el bloque
  });

  test('se pide después del load y solo cuando la sección está cerca: un CSS y una escena (la de su variante)', async ({ page }) => {
    const pedidos = [];
    page.on('request', (r) => { if (/ritual|img\/ritual\//.test(r.url())) pedidos.push(r.url().split('/').pop()); });
    await page.goto('/index.html', { waitUntil: 'load' });
    await page.waitForTimeout(1500);
    expect(pedidos).toEqual(['ritual.js']); // arriba del todo: solo el motor, después del load
    await page.locator('[data-section="offer"]').evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await escenaLista(page);
    const v = page.viewportSize().width >= 1024 ? 'd' : 'm';
    expect(pedidos.sort()).toEqual([`escena-${v}.svg`, 'ritual.css', 'ritual.js']);
    const t = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      return { load: nav.loadEventStart, rec: performance.getEntriesByType('resource').filter((e) => /ritual/.test(e.name)).map((e) => e.startTime) };
    });
    for (const s of t.rec) expect(s).toBeGreaterThanOrEqual(t.load);
  });

  test('presupuesto: escenas, motor y CSS ligeros', () => {
    const kb = (p) => statSync(new URL(`../ny-workcafe/assets/${p}`, import.meta.url)).size / 1024;
    expect(kb('img/ritual/escena-d.svg')).toBeLessThanOrEqual(75);
    expect(kb('img/ritual/escena-m.svg')).toBeLessThanOrEqual(40);
    expect(kb('js/ritual.js')).toBeLessThanOrEqual(12);
    expect(kb('css/ritual.css')).toBeLessThanOrEqual(6);
  });

  test('contraste del letrero: el texto y la letra AA, el círculo se distingue del panel', async ({ page }) => {
    await page.goto('/index.html');
    const c = await page.evaluate(() => {
      const rgb = (s) => s.match(/[\d.]+/g).slice(0, 3).map(Number);
      const l = document.querySelector('.ny-letrero'), b = document.querySelector('.ny-letrero__linea'), p = document.querySelector('.ny-letrero__punto');
      return { texto: rgb(getComputedStyle(l).color), panel: rgb(getComputedStyle(document.documentElement).getPropertyValue('--c-carbon').trim().replace(/^#(..)(..)(..)$/, (m, r, g, bb) => `rgb(${parseInt(r, 16)},${parseInt(g, 16)},${parseInt(bb, 16)})`)),
        letra: rgb(getComputedStyle(b).color), circulo: rgb(getComputedStyle(b).backgroundColor), aro: rgb(getComputedStyle(b).boxShadow), punto: rgb(getComputedStyle(p).color) };
    });
    const li = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const L = ([r, g, b]) => 0.2126 * li(r) + 0.7152 * li(g) + 0.0722 * li(b);
    const ratio = (a, b) => (Math.max(L(a), L(b)) + 0.05) / (Math.min(L(a), L(b)) + 0.05);
    expect(ratio(c.texto, c.panel)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(c.punto, c.panel)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(c.letra, c.circulo)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(c.aro, c.panel)).toBeGreaterThanOrEqual(3); // el aro habano marca el círculo sobre el carbón
  });

  test('sin JS: la sección de siempre (foto y texto), sin escena', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto('/index.html');
    await page.locator('.ritual__xl').scrollIntoViewIfNeeded();
    await expect(page.locator('.ny')).toHaveCount(0);
    await expect(page.locator('#ritual-title')).toBeVisible();
    await expect(page.locator('.ritual__xl .split__media img')).toBeVisible();
    // el split de siempre: foto y texto lado a lado, centrados en vertical
    const [f, t] = await page.evaluate(() => ['.ritual__xl > .split__media', '.ritual__xl > .split__body'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { left: r.left, right: r.right, cy: r.top + r.height / 2 }; }));
    expect(f.right).toBeLessThan(t.left);
    expect(Math.abs(f.cy - t.cy)).toBeLessThan(4);
    await ctx.close();
  });
});

test.describe('la escena con movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });
  test('dibujada del todo, quieta, sin vapor y con el tren parado en el centro', async ({ page }) => {
    await page.goto('/index.html', { waitUntil: 'load' });
    await alBloque(page);
    const vw = page.viewportSize().width;
    const foto = async () => page.evaluate(() => {
      const r = document.querySelector('.ny__tren').getBoundingClientRect();
      return {
        tren: [Math.round(r.left), Math.round(r.right)],
        D: NYWRitual.estado().D,
        dash: [...document.querySelectorAll('.ny .t')].slice(0, 40).map((e) => parseFloat(getComputedStyle(e).strokeDashoffset.replace(/^calc\(/, ''))),
        luces: [...document.querySelectorAll('.ny .l')].map((e) => +getComputedStyle(e).opacity),
        capas: ['fondo', 'ciudad', 'puente'].map((c) => getComputedStyle(document.querySelector(`.ny__capa--${c}`)).transform),
        vapor: getComputedStyle(document.querySelector('.ny-vapor')).display,
      };
    });
    const a = await foto();
    expect(a.D).toBeCloseTo(1.2, 2);
    for (const d of a.dash) expect(d).toBeCloseTo(0, 3);
    expect(a.luces.length).toBeGreaterThan(0);
    for (const o of a.luces) expect(o).toBe(1);
    for (const t of a.capas) expect(t === 'none' || /^matrix\(1, 0, 0, 1, 0, 0\)$/.test(t)).toBe(true);
    expect(a.vapor).toBe('none');
    expect(Math.abs((a.tren[0] + a.tren[1]) / 2 - vw / 2)).toBeLessThan(vw * 0.03);
    // al mover la página, nada cambia (salvo la posición de todo con la página)
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(400);
    const b = await foto();
    expect(b.tren).toEqual(a.tren);
    expect(b.capas).toEqual(a.capas);
  });
});
