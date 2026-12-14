import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PAGINAS, NUEVAS, VIEJO, mensajeWhatsApp } from './paginas.js';

const catalogo = JSON.parse(readFileSync(new URL('./fixtures/catalogo.json', import.meta.url), 'utf8'));

test('las 12 páginas (y las nuevas) cargan sin errores de consola ni de red', async ({ page }) => {
  expect(PAGINAS).toHaveLength(12);
  for (const p of [...PAGINAS, ...NUEVAS]) {
    const problemas = [];
    const propio = (u) => new URL(u).hostname === '127.0.0.1';
    const alError = (e) => problemas.push(`pageerror: ${e.message}`);
    // Solo se toleran fallos de hosts externos (imágenes de terceros que el navegador bloquea); lo propio siempre falla.
    const alConsola = (m) => {
      const url = m.location().url;
      if (m.type() === 'error' && (!url || propio(url))) problemas.push(`console.error: ${m.text()}`);
    };
    // El emulador móvil de Playwright (Desktop Chrome + isMobile) deja que el escáner de precarga pida el fotograma 16:9 de
    // la home antes de aplicar el viewport y luego lo cancela: no es un fallo (un iPhone real o emulado pide solo el 2:3).
    const abortadoPorEmulador = (r) => /\/banners[^/]*\/d\/f-\d+\.webp$/.test(r.url()) && r.failure()?.errorText === 'net::ERR_ABORTED';
    // carta.html: si el 800 de un render ya está en la caché de memoria (la vitrina de su carta lo pidió antes), Chromium
    // lo intenta reutilizar; con http-server -c-1 (no-store) no puede, lo cancela y pide el 480 que toca. Se tolera solo si
    // al final una imagen de la página muestra el otro candidato del mismo render.
    const cancelados = [];
    const candidatoCancelado = (r) => /\/assets\/img\/carta\/[\w-]+-800\.webp$/.test(r.url()) && r.failure()?.errorText === 'net::ERR_ABORTED' && cancelados.push(r.url());
    const alFallo = (r) => propio(r.url()) && !abortadoPorEmulador(r) && !candidatoCancelado(r) && problemas.push(`requestfailed: ${r.url()} ${r.failure()?.errorText ?? ''}`);
    const alResponder = (r) => propio(r.url()) && r.status() >= 400 && problemas.push(`HTTP ${r.status()}: ${r.url()}`);
    page.on('pageerror', alError);
    page.on('console', alConsola);
    page.on('requestfailed', alFallo);
    page.on('response', alResponder);
    const resp = await page.goto(`/${p}`, { waitUntil: 'load' });
    await page.waitForLoadState('networkidle');
    page.off('pageerror', alError);
    page.off('console', alConsola);
    page.off('requestfailed', alFallo);
    page.off('response', alResponder);
    expect(resp?.status(), `${p}: estado de la navegación`).toBeLessThan(400);
    const mostradas = await page.$$eval('img', (is) => is.map((i) => i.currentSrc));
    for (const u of cancelados) expect(mostradas, `${p}: ${u} cancelado sin otro candidato`).toContain(u.replace(/-800\.webp$/, '-480.webp'));
    expect(problemas, p).toEqual([]);
  }
});

test('el fixture coincide con el sitio viejo', async ({ page }) => {
  const rx = /NYWCart\.add\('((?:[^'\\]|\\.)*)'\s*,\s*(\d+)/;
  const real = {};
  for (const p of PAGINAS) {
    await page.goto(`${VIEJO}/${p}`);
    const onclicks = await page.$$eval('[onclick*="NYWCart.add"]', (els) => els.map((e) => e.getAttribute('onclick')));
    const vistos = new Map();
    for (const oc of onclicks) {
      const m = oc.match(rx);
      if (!m) continue;
      const nombre = m[1].replace(/\\(.)/g, '$1');
      vistos.set(`${nombre}\u0000${m[2]}`, [nombre, Number(m[2])]);
    }
    if (vistos.size) {
      real[p] = [...vistos.values()].sort((a, b) => a[0].localeCompare(b[0], 'es') || a[1] - b[1]);
    }
  }
  expect(real).toEqual(catalogo);
});

test('mensajeWhatsApp devuelve el pedido decodificado', async ({ page }) => {
  await page.goto(`${VIEJO}/index.html`);
  await page.evaluate(() => {
    NYWCart.add('Americano (M)', 5500);
    NYWCart.add('Americano (M)', 5500);
    NYWCart.add('Prueba 100%', 1000); // un "%" no sobrevive a una doble decodificación
  });
  const msg = await mensajeWhatsApp(page);
  const lineas = msg.split('\n');
  expect(lineas[0]).toBe('Hola, quiero hacer el siguiente pedido en NY Workcafe:');
  expect(lineas).toContainEqual(expect.stringMatching(/^• 2x Americano \(M\) — \$\s?5\.500 c\/u$/));
  expect(lineas).toContainEqual(expect.stringMatching(/^• 1x Prueba 100% — \$\s?1\.000 c\/u$/));
  expect(lineas).toContainEqual(expect.stringMatching(/^\*Total estimado: \$\s?12\.000\*$/));
  expect(msg).not.toMatch(/%[0-9A-F]{2}/i);
});
