import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PAGINAS, VIEJO, mensajeWhatsApp } from './paginas.js';

const catalogo = JSON.parse(readFileSync(new URL('./fixtures/catalogo.json', import.meta.url), 'utf8'));

test('las 12 páginas cargan sin errores de consola', async ({ page }) => {
  for (const p of PAGINAS) {
    const errores = [];
    const alError = (e) => errores.push(e.message);
    page.on('pageerror', alError);
    await page.goto(`/${p}`);
    page.off('pageerror', alError);
    expect(errores, p).toEqual([]);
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
  await page.evaluate(() => NYWCart.add('Americano (M)', 5500));
  expect(await mensajeWhatsApp(page)).toContain('Americano (M)');
});
