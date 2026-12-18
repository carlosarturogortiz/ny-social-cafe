import { test, expect } from '@playwright/test';
import { readFileSync, statSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

// Home, "Bebidas calientes de 24 oz por $10.000" (section.ritual): el metro elevado de Nueva York al atardecer
// (2026-12-18, render de Blender: tools/blender/metro.py -> tools/media/metro-export.py -> assets/img/metro/).
// ritual.js (después del load) pide, cuando el bloque está cerca, el manifest, la placa de su variante (d desde 64 rem,
// m por debajo) y las capas del tren (alfa, recortadas), y hace llegar el tren con el scroll. Sin JS o con movimiento
// reducido: el tren parado (fijo.webp) en un <picture>.

const TAMANOS = [[1440, 900], [1366, 657], [1024, 768], [820, 1180], [390, 844], [360, 740]];
const IMG = new URL('../ny-workcafe/assets/img/metro/', import.meta.url);
const MAN = JSON.parse(readFileSync(new URL('manifest.json', IMG), 'utf8'));
const kb = (p) => statSync(new URL(p, IMG)).size / 1024;
const listo = (page) => page.waitForFunction(() => window.NYWMotion && NYWMotion.ready);
const ir = (page, y) => page.evaluate((y) => (window.NYWMotion && NYWMotion.lenis ? NYWMotion.lenis.scrollTo(y, { immediate: true, force: true }) : window.scrollTo(0, y)), y);
const secuencia = (page) => page.waitForFunction(() => window.NYWRitual && NYWRitual.estado().placa && NYWRitual.estado().pintado, null, { timeout: 15000 });
const variante = async (page) => ((await page.evaluate(() => matchMedia('(min-width: 64rem)').matches)) ? 'd' : 'm');
const alBloque = async (page) => {
  await page.locator('.ritual__xl').evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(1800); // las entradas (data-reveal) terminan
};
const solapa = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
const TEXTOS = ['#ritual-title', '.ritual__xl .lede', '.ritual__xl .cta-link', '.metro-letrero__nombre', '.metro-letrero__linea'];

// Las cajas de lo que se lee: el h2 y la entradilla por líneas (Range), el enlace, el nombre y la línea del letrero.
const cajasTexto = (page) => page.evaluate((sels) => {
  const out = [];
  for (const sel of sels) {
    const rg = document.createRange();
    rg.selectNodeContents(document.querySelector(sel));
    for (const r of rg.getClientRects()) if (r.width > 1 && r.height > 1) out.push({ t: sel, left: r.left, right: r.right, top: r.top, bottom: r.bottom });
  }
  return out;
}, TEXTOS);

// Contraste sobre los píxeles reales: el fondo de cada caja se mide con el texto transparente (captura) y se compara con
// el color del texto; cuenta el píxel de fondo del percentil 2 más desfavorable (sin el ruido del suavizado).
const medirContraste = async (page) => {
  const cajas = (await cajasTexto(page)).filter((c) => c.top >= 0 && c.bottom <= page.viewportSize().height);
  const colores = await page.evaluate((sels) => Object.fromEntries(sels.map((s) => [s, getComputedStyle(document.querySelector(s)).color])), TEXTOS);
  const estilo = await page.addStyleTag({ content: '.ritual__xl .split__body, .ritual__xl .split__body * { color: transparent !important; text-decoration-color: transparent !important; } .ritual__xl .split__body svg, .metro-letrero__c { visibility: hidden !important; }' });
  await page.waitForTimeout(100);
  const png = await page.screenshot();
  await estilo.evaluate((s) => s.remove());
  return page.evaluate(async ([b64, cajas, colores]) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const cv = document.createElement('canvas');
    cv.width = img.width; cv.height = img.height;
    const x = cv.getContext('2d');
    x.drawImage(img, 0, 0);
    const k = img.width / innerWidth;
    const d = x.getImageData(0, 0, cv.width, cv.height).data;
    const li = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const L = (r, g, b) => 0.2126 * li(r) + 0.7152 * li(g) + 0.0722 * li(b);
    return cajas.map((c) => {
      const lum = [];
      for (let y = Math.floor(c.top * k); y < Math.ceil(c.bottom * k); y++) {
        for (let xx = Math.floor(c.left * k); xx < Math.ceil(c.right * k); xx++) {
          const i = (y * cv.width + xx) * 4;
          lum.push(L(d[i], d[i + 1], d[i + 2]));
        }
      }
      lum.sort((a, b) => a - b);
      const ts = colores[c.t].match(/[\d.]+/g).map(Number);
      const lt = L(ts[0], ts[1], ts[2]);
      const peor = lt < 0.18 ? lum[Math.floor(lum.length * 0.02)] : lum[Math.floor(lum.length * 0.98)];
      return { t: c.t, ratio: (Math.max(lt, peor) + 0.05) / (Math.min(lt, peor) + 0.05) };
    });
  }, [png.toString('base64'), cajas, colores]);
};

test.describe('el metro de la oferta de 24 oz', () => {
  test('el letrero, el texto y la foto de siempre; la escena decorativa detrás; sin errores', async ({ page }) => {
    const errores = [];
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errores.push(m.text()); });
    page.on('pageerror', (e) => errores.push(e.message));
    await page.goto('/index.html', { waitUntil: 'load' });
    await expect(page.locator('.ritual__xl .metro-letrero')).toHaveAttribute('aria-hidden', 'true');
    await expect(page.locator('.metro-letrero__nombre')).toHaveText('Subway');
    expect((await page.locator('.metro-letrero__linea').textContent()).replace(/\s+/g, ' ').trim()).toBe('C24 oz · Express');
    await expect(page.locator('.metro-letrero__c')).toHaveText('C');
    // sin marcas del metro real: ni logo, ni "Transit", ni el nombre de la red
    expect(await page.locator('section.ritual').innerText()).not.toMatch(/MTA|Transit|New York City/i);
    await expect(page.locator('#ritual-title')).toHaveText('Bebidas calientes de 24 oz por $10.000');
    await expect(page.locator('.ritual__xl .lede')).toHaveText('Cappuccino, latte, chocolate o Milo, con crema chantilly incluida.');
    await expect(page.locator('.ritual__xl .cta-link')).toHaveAttribute('href', 'bebidas-calientes.html#promo-xl');
    const foto = page.locator('.ritual__xl .split__media img');
    await expect(foto).toHaveAttribute('alt', 'Bebida caliente de 24 oz frente al letrero NY de metal');
    await expect(foto).toHaveAttribute('src', 'assets/img/v2/extra-ta-1280.webp');
    // la escena: decorativa, detrás del texto y de la foto
    await expect(page.locator('.ritual__xl > .metro')).toHaveAttribute('aria-hidden', 'true');
    const z = await page.evaluate(() => ['.metro', '.ritual__xl > .split__body', '.ritual__xl > .split__media'].map((s) => +getComputedStyle(document.querySelector(s)).zIndex));
    expect(z[0]).toBeLessThan(z[1]);
    expect(z[0]).toBeLessThan(z[2]);
    await expect(page.locator('.ny, .ny-letrero, .ny-vapor')).toHaveCount(0); // la escena SVG de antes
    await listo(page);
    await alBloque(page);
    await secuencia(page);
    expect(errores).toEqual([]);
  });

  test('los combos de abajo no cambian (el mismo marcado que main)', () => {
    const html = readFileSync(new URL('../ny-workcafe/index.html', import.meta.url), 'utf8');
    const i = html.indexOf('<h2 data-reveal>Combos');
    const a = html.lastIndexOf('<div class="split" data-reveal-group>', i);
    const b = html.indexOf('</section>', i);
    expect(createHash('sha256').update(html.slice(a, b)).digest('hex')).toBe('348e7eaa33889e3c3c3ba5e93742174536c93896983df23c19cf49177cd3e873');
  });

  test('nada tapa el h2, la entradilla, el enlace ni el letrero; la foto no toca el texto (6 tamaños, tren en tres puntos)', async ({ page }, info) => {
    test.skip(info.project.name !== 'escritorio', 'recorre los tamaños él solo');
    test.setTimeout(180000);
    for (const [w, h] of TAMANOS) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto('/index.html', { waitUntil: 'load' });
      await listo(page);
      await alBloque(page);
      await secuencia(page);
      for (const p of [0, 0.5, 1]) {
        await page.evaluate((p) => NYWRitual.forzar(p), p);
        await page.waitForTimeout(400);
        const r = await page.evaluate(() => {
          const res = [];
          for (const sel of ['#ritual-title', '.ritual__xl .lede', '.ritual__xl .cta-link', '.metro-letrero']) {
            const e = document.querySelector(sel);
            const rg = document.createRange();
            rg.selectNodeContents(e);
            const rects = sel === '.metro-letrero' ? [e.getBoundingClientRect()] : [...rg.getClientRects()];
            for (const b of rects) {
              if (b.width < 2 || b.height < 2) continue;
              for (const [fx, fy] of [[0.5, 0.5], [0.1, 0.3], [0.9, 0.3], [0.1, 0.7], [0.9, 0.7]]) {
                const x = b.left + b.width * fx, y = b.top + b.height * fy;
                if (y < 0 || y > innerHeight) continue;
                const el = document.elementFromPoint(x, y);
                // tapado = algo de la sección encima (la escena, la foto, la tarjeta); la cabecera fija y el grupo flotante
                // del sitio no cuentan (no son de esta sección)
                const sec = document.querySelector('section.ritual');
                res.push({ sel, ok: !!el && (e === el || e.contains(el) || !sec.contains(el)) });
              }
            }
          }
          const f = document.querySelector('.ritual__xl > .split__media').getBoundingClientRect();
          return { res, foto: { left: f.left, right: f.right, top: f.top, bottom: f.bottom }, ancho: document.documentElement.scrollWidth, vw: innerWidth };
        });
        for (const x of r.res) expect(x.ok, `${w}x${h} p=${p}: ${x.sel} tapado`).toBe(true);
        for (const t of await cajasTexto(page)) expect(solapa(t, r.foto), `${w}x${h}: la foto toca ${t.t}`).toBe(false);
        expect(r.ancho, `${w}x${h}: scroll horizontal`).toBeLessThanOrEqual(r.vw);
      }
    }
  });

  test('escritorio: el tren llega a la vista (nunca bajo la tarjeta) y, parado, no toca la foto', async ({ page }, info) => {
    test.skip(info.project.name !== 'escritorio', 'escritorio');
    for (const [w, h] of [[1440, 900], [1366, 657]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto('/index.html', { waitUntil: 'load' });
      await listo(page);
      await alBloque(page);
      await secuencia(page);
      const r = await page.evaluate((f) => {
        const e = document.querySelector('.metro__escena').getBoundingClientRect();
        const k = e.width / 1600;
        const card = document.querySelector('.ritual__xl > .split__body').getBoundingClientRect();
        const foto = document.querySelector('.ritual__xl > .split__media').getBoundingClientRect();
        return { cajas: f.map((c) => ({ left: e.left + c[6] * k, right: e.left + (c[6] + c[8]) * k, top: e.top + c[7] * k })),
          card: { left: card.left, bottom: card.bottom }, foto: { right: foto.right } };
      }, MAN.d.f);
      // la caja del tren (sin su sombra) no entra en la tarjeta (más de 2 px) en ningún fotograma
      for (const [i, c] of r.cajas.entries()) {
        expect(c.right > r.card.left + 2 && c.top < r.card.bottom - 2, `${w}x${h} fotograma ${i}: bajo la tarjeta`).toBe(false);
      }
      expect(r.cajas.at(-1).left, `${w}x${h}: el frente parado toca la foto`).toBeGreaterThanOrEqual(r.foto.right - 2);
    }
  });

  test('contraste AA sobre los píxeles reales: título, entradilla, enlace y el letrero', async ({ page }, info) => {
    test.skip(info.project.name === 'tablet', 'escritorio y móvil cubren las dos variantes');
    test.setTimeout(90000);
    await page.goto('/index.html', { waitUntil: 'load' });
    await listo(page);
    await alBloque(page);
    await secuencia(page);
    for (const p of [0, 1]) {
      await page.evaluate((p) => NYWRitual.forzar(p), p);
      await page.waitForTimeout(400);
      const res = await medirContraste(page);
      expect(res.length).toBeGreaterThan(3);
      for (const c of res) expect(c.ratio, `p=${p} ${c.t}`).toBeGreaterThanOrEqual(c.t === '#ritual-title' ? 3 : 4.5);
    }
  });

  test('con el scroll el tren llega y frena (0 al asomar, el último al centro) y retrocede al subir', async ({ page }) => {
    test.setTimeout(60000);
    await page.goto('/index.html', { waitUntil: 'load' });
    await listo(page);
    const geo = await page.evaluate(() => {
      const r = document.querySelector('.metro__escena').getBoundingClientRect();
      return { top: r.top + scrollY, h: r.height, vh: document.documentElement.clientHeight };
    });
    const v = await variante(page);
    const f = MAN[v].f.at(-1), H = MAN[v].h;
    const banda = { top: geo.top + geo.h * f[7] / H, h: geo.h * f[9] / H };
    // la franja del tren parado justo bajo el borde de abajo: fotograma 0
    await ir(page, banda.top - geo.vh + 2);
    await secuencia(page);
    await expect.poll(() => page.evaluate(() => NYWRitual.estado().objetivo)).toBe(0);
    // a medio camino: un fotograma intermedio
    await ir(page, banda.top + banda.h / 2 - geo.vh * 0.8);
    await page.waitForTimeout(300);
    const medio = await page.evaluate(() => NYWRitual.estado());
    expect(medio.objetivo).toBeGreaterThan(0);
    expect(medio.objetivo).toBeLessThan(medio.n - 1);
    // el centro de la franja por encima del 62 %: parado, el último fotograma dibujado
    await ir(page, banda.top + banda.h / 2 - geo.vh * 0.45);
    await page.waitForFunction(() => { const e = NYWRitual.estado(); return e.objetivo === e.n - 1 && e.dibujado === e.n - 1; }, null, { timeout: 10000 });
    // de vuelta arriba: retrocede
    await ir(page, banda.top + banda.h / 2 - geo.vh * 0.8);
    await page.waitForFunction((m) => { const e = NYWRitual.estado(); return e.objetivo === m && e.dibujado === m; }, medio.objetivo, { timeout: 10000 });
    await ir(page, banda.top - geo.vh - 40);
    await page.waitForFunction(() => { const e = NYWRitual.estado(); return e.objetivo === 0 && e.dibujado === 0; }, null, { timeout: 10000 });
  });

  test('nada antes del load ni lejos; cerca, su variante: manifest, placa y primero una capa de cada 4', async ({ page }) => {
    test.setTimeout(60000);
    const pedidos = [];
    page.on('request', (r) => { if (/img\/metro\/|js\/ritual\.js/.test(r.url())) pedidos.push(new URL(r.url()).pathname.replace(/^.*assets\//, '')); });
    await page.goto('/index.html', { waitUntil: 'load' });
    await listo(page);
    await page.waitForTimeout(1500);
    // arriba del todo: solo el motor (después del load); nada de la escena ni del letrero
    expect(pedidos.filter((p) => /img\/metro\//.test(p))).toEqual([]);
    const t = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      return { load: nav.loadEventStart, js: performance.getEntriesByType('resource').filter((e) => /ritual\.js/.test(e.name)).map((e) => e.startTime) };
    });
    expect(t.js.length).toBe(1);
    expect(t.js[0]).toBeGreaterThanOrEqual(t.load);
    await alBloque(page);
    await secuencia(page);
    await page.waitForTimeout(1500);
    const v = await variante(page);
    const otra = v === 'd' ? 'm' : 'd';
    expect(pedidos).toContain('img/metro/manifest.json');
    expect(pedidos).toContain(`img/metro/${v}/placa.webp`);
    expect(pedidos.filter((p) => p.startsWith(`img/metro/${otra}/`))).toEqual([]);
    expect(pedidos.filter((p) => /fijo\.webp/.test(p))).toEqual([]); // con movimiento, el fijo no se pide
    const capas = pedidos.filter((p) => p.startsWith(`img/metro/${v}/f-`)).map((p) => +p.match(/f-(\d+)/)[1]);
    const n = MAN[v].n;
    const claves = Math.ceil(n / 4) + ((n - 1) % 4 ? 1 : 0);
    expect(capas.slice(0, claves).every((i) => i % 4 === 0 || i === n - 1), capas.join(',')).toBe(true);
  });

  test('ventana: no se retienen todas las capas, y una que falla se reintenta', async ({ page }) => {
    test.setTimeout(60000);
    let fallo = 0;
    await page.route(/img\/metro\/[dm]\/f-033\.webp/, (r) => (fallo++ < 1 ? r.abort() : r.continue()));
    await page.goto('/index.html', { waitUntil: 'load' });
    await listo(page);
    await alBloque(page);
    await secuencia(page);
    const n = MAN[await variante(page)].n;
    await page.evaluate((p) => NYWRitual.forzar(p), 33 / (n - 1));
    await page.waitForFunction(() => NYWRitual.estado().cargados.includes(33) && NYWRitual.estado().fallos >= 1, null, { timeout: 12000 });
    expect(fallo).toBeGreaterThanOrEqual(2);
    for (const p of [0, 1, 0.5]) {
      await page.evaluate((p) => NYWRitual.forzar(p), p);
      await page.waitForTimeout(700);
    }
    const e = await page.evaluate(() => NYWRitual.estado());
    expect(e.retenidos).toBeLessThan(n);
    expect(e.retenidos).toBeLessThanOrEqual(Math.ceil(n / 4) + 1 + 2 * 22 + 1);
  });

  test('presupuesto: secuencias, primera pasada, fijos, letrero y motor; lo viejo ya no está', () => {
    for (const [v, max] of [['d', 2.5 * 1024], ['m', 1.5 * 1024]]) {
      const M = MAN[v];
      let total = kb(`${v}/placa.webp`), primera = total;
      for (let i = 0; i < M.n; i++) {
        const c = kb(`${v}/f-${String(i).padStart(3, '0')}.webp`);
        total += c;
        if (i % 4 === 0 || i === M.n - 1) primera += c;
        const f = M.f[i];
        expect(f[0] >= 0 && f[1] >= 0 && f[0] + f[2] <= M.w && f[1] + f[3] <= M.h, `${v} ${i}: caja`).toBe(true);
        expect(f[4] >= f[0] && f[4] < f[0] + f[2] && f[5] >= f[1] && f[5] < f[1] + f[3], `${v} ${i}: sonda`).toBe(true);
        expect(f[6] >= f[0] && f[7] >= f[1] && f[6] + f[8] <= f[0] + f[2] && f[7] + f[9] <= f[1] + f[3], `${v} ${i}: caja del tren`).toBe(true);
      }
      expect(existsSync(new URL(`${v}/f-${String(M.n).padStart(3, '0')}.webp`, IMG))).toBe(false); // nada sobra
      expect(total, `${v} total`).toBeLessThanOrEqual(max);
      expect(primera, `${v} primera pasada`).toBeLessThanOrEqual(600);
      expect(kb(`${v}/fijo.webp`)).toBeLessThanOrEqual(120);
    }
    expect([MAN.d.n, MAN.m.n]).toEqual([72, 48]);
    expect(kb('letrero.webp')).toBeLessThanOrEqual(40);
    expect(statSync(new URL('../ny-workcafe/assets/js/ritual.js', import.meta.url)).size / 1024).toBeLessThanOrEqual(12);
    for (const p of ['../ny-workcafe/assets/img/ritual/escena-d.svg', '../ny-workcafe/assets/css/ritual.css', '../tools/ritual/escena.mjs'])
      expect(existsSync(new URL(p, import.meta.url)), p).toBe(false);
  });

  test('sin JS: el tren parado (el fijo de su variante), el texto y la foto, sin lienzo', async ({ browser }) => {
    for (const [w, h, v] of [[1440, 900, 'd'], [390, 844, 'm']]) {
      const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: w, height: h } });
      const page = await ctx.newPage();
      await page.goto('/index.html');
      await page.locator('.ritual__xl').evaluate((e) => e.scrollIntoView({ block: 'center' }));
      const img = page.locator('.metro__fijo img');
      await expect.poll(() => img.evaluate((i) => (i.complete && i.naturalWidth > 1 ? i.currentSrc : ''))).toContain(`metro/${v}/fijo.webp`);
      await expect(page.locator('.metro__lienzo')).toHaveCount(0);
      await expect(page.locator('#ritual-title')).toBeVisible();
      await expect(page.locator('.ritual__xl .split__media img')).toBeVisible();
      await ctx.close();
    }
  });
});

test.describe('el metro con movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });
  test('una sola imagen quieta: el tren parado; nada de la secuencia', async ({ page }) => {
    const pedidos = [];
    page.on('request', (r) => { if (/img\/metro\//.test(r.url())) pedidos.push(r.url()); });
    await page.goto('/index.html', { waitUntil: 'load' });
    await page.waitForFunction(() => window.NYWRitual);
    expect((await page.evaluate(() => NYWRitual.estado())).estado).toBe('reducido');
    await page.locator('.ritual__xl').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    const v = await variante(page);
    const img = page.locator('.metro__fijo img');
    await expect.poll(() => img.evaluate((i) => (i.complete && i.naturalWidth > 1 ? i.currentSrc : ''))).toContain(`metro/${v}/fijo.webp`);
    await page.waitForTimeout(800);
    expect(pedidos.filter((u) => /manifest|placa|\/f-\d+/.test(u))).toEqual([]);
    await expect(page.locator('.metro__lienzo')).toHaveCount(0);
  });
});
