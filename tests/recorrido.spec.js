import { test, expect } from '@playwright/test';
import { readdirSync, readFileSync, statSync } from 'node:fs';

// Brunch privados, "Nuestro espacio": Entrar al café (2026-12-30). Cinco fotos reales del local, una frase por toma, una
// cámara que avanza con el scroll (assets/js/recorrido.js). Sin JS, con movimiento reducido o si algo falla: las fotos.
const PAGINA = '/brunch-privados.html';
const FRASES = ['Nueva York queda en la Calle 22.', 'Aquí Broadway huele a café colombiano.', 'La ciudad que nunca duerme empezó por un café.', 'Tu oficina, pero con mejor café.', 'El afán se queda afuera.', 'Por unas horas, todo esto es tuyo.'];
const estado = (page) => page.evaluate(() => NYWRecorrido.estado());
// f: 0 la escena recién fija bajo la cabecera, 1 el final.
const bajarA = (page, f) => page.evaluate((f) => {
  const s = document.getElementById('espacio'), e = s.querySelector('.recorrido');
  const y = s.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(e).top) || 0) + (s.offsetHeight - e.offsetHeight) * f;
  if (window.NYWMotion && NYWMotion.lenis) NYWMotion.lenis.scrollTo(y, { immediate: true }); else window.scrollTo({ top: y, behavior: 'instant' });
}, f);
const lista = async (page) => {
  await page.goto(PAGINA, { waitUntil: 'load' });
  await page.waitForFunction(() => window.NYWRecorrido);
  await bajarA(page, 0);
  await page.waitForFunction(() => !['lejos', 'cargando'].includes(NYWRecorrido.estado().estado), null, { timeout: 25000 });
  return (await estado(page)).estado === 'viva';
};
const activa = (page) => page.locator('.toma.is-activa .toma__frase');

test('el HTML: seis frases en orden, cinco fotos con su descripción y la invitación a visitar', async ({ page }) => {
  await page.goto(PAGINA);
  const t = page.locator('#espacio .toma__frase');
  expect((await t.allTextContents()).map((x) => x.replace(/\s+/g, ' '))).toEqual(FRASES);
  await expect(page.locator('#espacio h2')).toHaveText('Nuestro espacio');
  for (const img of await page.locator('#espacio .toma img').all()) {
    expect((await img.getAttribute('alt')).length).toBeGreaterThan(20);
    await expect(img).toHaveAttribute('loading', 'lazy');
  }
  await expect(page.locator('#espacio a')).toHaveAttribute('href', /wa\.me\/573102017139\?text=Hola%2C\+quisiera\+visitar/);
});

test('el peso: hasta 750 KB en horizontal y 620 KB en vertical, y las medidas del HTML son las de las fotos', async () => {
  const dir = new URL('../ny-workcafe/assets/img/recorrido/', import.meta.url);
  const man = JSON.parse(readFileSync(new URL('manifest.json', dir), 'utf8'));
  const html = readFileSync(new URL('../ny-workcafe/brunch-privados.html', import.meta.url), 'utf8');
  for (const [v, tope] of [['d', 750], ['m', 620]]) {
    const fs = readdirSync(new URL(`${v}/`, dir));
    expect(fs).toHaveLength(15);
    expect(fs.reduce((s, f) => s + statSync(new URL(`${v}/${f}`, dir)).size, 0) / 1024, v).toBeLessThanOrEqual(tope);
    man[v].forEach((m, k) => {
      const etiqueta = html.match(new RegExp(`<(?:img|source)[^>]*recorrido/${v}/${k + 1}\\.webp[^>]*>`))[0];
      expect(etiqueta).toContain(`width="${m.w}" height="${m.h}"`);
    });
  }
});

test('con el scroll pasan las seis tomas con su frase, de ida y de vuelta, sin mover la página (CLS)', async ({ page, browserName }) => {
  await page.addInitScript(() => {
    window.__cls = 0;
    if (PerformanceObserver.supportedEntryTypes.includes('layout-shift')) new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  });
  await lista(page);
  for (const k of [0, 1, 2, 3, 4, 5, 4, 2, 0]) {
    await bajarA(page, (k + 0.5) / 6);
    await expect(activa(page)).toHaveCount(1);
    await expect.poll(async () => (await activa(page).textContent()).replace(/\s+/g, ' ')).toBe(FRASES[k]);
    await expect.poll(() => activa(page).evaluate((e) => +getComputedStyle(e).opacity)).toBe(1);
    // la frase entera dentro de la escena, sin tocar el título ni el botón flotante
    const r = await page.evaluate(() => {
      const c = (e) => { const x = e.getBoundingClientRect(); return { l: x.left, r: x.right, t: x.top, b: x.bottom }; };
      const rg = document.createRange(); rg.selectNodeContents(document.querySelector('.toma.is-activa .toma__frase'));
      return { f: c(rg), h: c(document.getElementById('local-title')), e: c(document.querySelector('.recorrido')), g: c(document.querySelector('.float-group')) };
    });
    expect(r.f.t, FRASES[k]).toBeGreaterThan(r.h.b - 6);
    expect(r.f.b).toBeLessThanOrEqual(r.e.b);
    expect(r.f.r).toBeLessThanOrEqual(r.e.r);
    expect(r.f.r <= r.g.l || r.f.b <= r.g.t + 6, `${FRASES[k]}: sobre el botón flotante`).toBe(true);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  if (browserName === 'chromium') expect(await page.evaluate(() => window.__cls)).toBeLessThan(0.02);
});

test('la cámara avanza dentro de la toma, y quieta no gasta cuadros', async ({ page }) => {
  test.skip(!(await lista(page)), 'sin WebGL en este equipo');
  const toma = async (s) => { await page.evaluate((s) => NYWRecorrido.forzar(s), s); await expect.poll(async () => (await estado(page)).s).toBe(s); await page.waitForTimeout(700); return (await page.locator('.recorrido').screenshot()).toString('base64'); };
  const a = await toma(0.3), b = await toma(0.75), c = await toma(0.3);
  expect(b).not.toBe(a);
  expect(c.length).toBeGreaterThan(20000); // hay imagen
  await page.evaluate(() => NYWRecorrido.forzar(null));
  await page.mouse.move(2, 2);
  await expect.poll(async () => (await estado(page)).quieto, { timeout: 6000 }).toBe(true);
  const cuadros = await page.evaluate(async () => { const o = window.requestAnimationFrame; let n = 0; window.requestAnimationFrame = (f) => { if (/progreso|cuadro/.test(f.name)) n++; return o(f); }; await new Promise((ok) => setTimeout(ok, 400)); window.requestAnimationFrame = o; return n; });
  expect(cuadros).toBe(0);
});

test('las luces: el salón entra apagado y se enciende', async ({ page }) => {
  test.skip(!(await lista(page)), 'sin WebGL en este equipo');
  const brillo = async (s) => {
    await page.evaluate((s) => NYWRecorrido.forzar(s), s);
    await page.waitForTimeout(700);
    const png = (await page.locator('.recorrido').screenshot()).toString('base64');
    return page.evaluate(async (b) => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); x.drawImage(i, 0, 0, 32, 32); const d = x.getImageData(0, 0, 32, 32).data; let t = 0; for (let k = 0; k < d.length; k += 4) t += d[k] + d[k + 1] + d[k + 2]; return t / 3072; }, png);
  };
  const apagado = await brillo(-0.7), encendido = await brillo(0.4);
  expect(encendido).toBeGreaterThan(apagado * 1.4);
});

test('contraste AA de cada frase y del texto final sobre su toma', async ({ page }) => {
  await lista(page);
  for (let k = 0; k < 6; k++) {
    await bajarA(page, k === 5 ? 1 : (k + 0.5) / 6);
    await expect.poll(async () => (await estado(page)).toma).toBe(k);
    await expect.poll(async () => (await estado(page)).quieto).toBe(true);
    await page.waitForTimeout(1100);
    for (const sel of k === 5 ? ['.toma__frase', '.lede'] : ['.toma__frase']) {
      const el = page.locator(`.toma.is-activa ${sel}`);
      const lineas = await el.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return [...r.getClientRects()].map((x) => ({ x: x.x, y: x.y, width: x.width, height: x.height })); });
      const tapa = await page.addStyleTag({ content: '.toma * { color: transparent !important; }' });
      for (const clip of lineas) {
        const png = (await page.screenshot({ clip })).toString('base64');
        // la luz media de los trozos más claros detrás de cada línea (percentil 98: un bombillo suelto no decide)
        const r = await page.evaluate(async (b) => {
          const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode();
          const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0);
          const li = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
          const d = x.getImageData(0, 0, c.width, c.height).data, L = [];
          for (let k = 0; k < d.length; k += 4) L.push(0.2126 * li(d[k]) + 0.7152 * li(d[k + 1]) + 0.0722 * li(d[k + 2]));
          L.sort((a, b) => a - b);
          return (0.2126 * li(244) + 0.7152 * li(229) + 0.0722 * li(211) + 0.05) / (L[Math.floor(L.length * 0.98)] + 0.05);
        }, png);
        expect(r, `toma ${k + 1} ${sel}`).toBeGreaterThanOrEqual(sel === '.lede' ? 4.5 : 3);
      }
      await tapa.evaluate((e) => e.remove());
    }
  }
});

test('con teclado, el enlace del final trae su toma a la vista', async ({ page }) => {
  await lista(page);
  await page.locator('#espacio a').evaluate((a) => a.focus({ preventScroll: true }));
  await expect.poll(async () => (await estado(page)).toma).toBe(5);
  await expect(page.locator('#espacio a')).toBeInViewport();
});

test.describe('si algo falta', () => {
  test('sin WebGL: las fotos se turnan con el scroll y las frases también', async ({ page }) => {
    await page.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g.call(this, t, ...a); }; });
    await lista(page);
    expect((await estado(page)).estado).toBe('sin-webgl');
    await expect(page.locator('.recorrido__lienzo')).toHaveCount(0);
    for (const k of [0, 2, 5]) {
      await bajarA(page, (k + 0.5) / 6);
      await expect.poll(async () => (await estado(page)).toma).toBe(k);
      await expect.poll(() => page.locator('.toma picture').evaluateAll((ps) => ps.map((p) => +getComputedStyle(p).opacity))).toEqual([0, 1, 2, 3, 4].map((i) => +(i === (k === 5 ? 0 : k))));
    }
  });

  test('si el guion no llega, la lista de fotos con su frase', async ({ page }) => {
    await page.route('**/recorrido.js', (r) => r.abort());
    await page.goto(PAGINA, { waitUntil: 'load' });
    await expect(page.locator('#espacio')).not.toHaveClass(/con-recorrido/);
    for (const f of await page.locator('#espacio .toma__frase').all()) expect(await f.evaluate((e) => +getComputedStyle(e).opacity)).toBe(1);
  });

  test('si faltan los relieves, quedan las fotos', async ({ page }) => {
    await page.route('**/recorrido/manifest.json', (r) => r.abort());
    await lista(page);
    expect((await estado(page)).estado).toBe('sin-fotos');
    await expect(page.locator('.toma').first().locator('picture')).toBeVisible();
  });
});

test.describe('con movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });
  test('cinco fotos quietas con su frase; no se pide el guion ni los relieves', async ({ page }) => {
    const pedidos = [];
    page.on('request', (r) => pedidos.push(r.url()));
    await page.goto(PAGINA, { waitUntil: 'load' });
    await expect(page.locator('#espacio')).not.toHaveClass(/con-recorrido/);
    await page.locator('#espacio .toma--final').scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    expect(pedidos.filter((u) => /recorrido\.js|-prof|-fondo|manifest/.test(u) && /recorrido/.test(u))).toEqual([]);
    for (const li of await page.locator('#espacio .toma:not(.toma--final)').all()) {
      const d = await li.evaluate((e) => { const a = e.querySelector('img').getBoundingClientRect(), b = e.querySelector('p').getBoundingClientRect(); return [b.top - a.top, a.bottom - b.bottom]; });
      expect(Math.min(...d)).toBeGreaterThanOrEqual(-1); // la frase, dentro de su foto
    }
  });
});
