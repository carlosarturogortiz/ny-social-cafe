import { test, expect } from '@playwright/test';
import { readdirSync, statSync } from 'node:fs';

// "Cotiza tu evento", viaje en metro (2026-12-30): cada paso es una estación de la Línea B y en la última se abren las puertas
// a la mesa servida. El recorrido va de Dumbo a Manhattan cruzando el río junto al puente de Brooklyn (assets/js/viaje.js, capas de tools/blender/vagon.py). Decorativa: todo está también en el formulario.

const PAGINA = '/brunch-privados.html#cotiza';
const DIR = 'ny-workcafe/assets/img/viaje';
const viaje = (page) => page.locator('.viaje');
async function abrir(page) {
  await page.goto(PAGINA, { waitUntil: 'load' });
  await page.locator('#event-form').evaluate((f) => f.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect(viaje(page)).toHaveAttribute('data-viaje', 'listo', { timeout: 15000 });
}
const estado = (page) => page.evaluate(() => NYWViaje.estado());
const llego = (page, i, afuera = false) => expect.poll(() => estado(page), { timeout: 15000 }).toMatchObject({ estacion: i, afuera, moviendo: false });
const sigue = (page) => page.locator('.paso__sigue').click();
const led = (page) => page.locator('.viaje__led span').textContent();
const mosaicos = (page) => page.$$eval('.viaje__mosaico span', (ss) => [...new Set(ss.map((s) => s.textContent))]);
const vasos = (page) => page.locator('.viaje__vaso.esta').count();
const llenar = (page, datos) => page.evaluate((d) => Object.entries(d).forEach(([id, v]) => {
  const e = document.getElementById(id);
  e.value = v;
  e.dispatchEvent(new Event('input', { bubbles: true }));
  e.dispatchEvent(new Event('change', { bubbles: true }));
}), datos);
const TODO = { 'tipo-evento': 'Cumpleaños', invitados: '12', fecha: '2030-03-15' };

test('de estación en estación hasta la mesa servida, y de vuelta', async ({ page }) => {
  test.slow();
  await abrir(page);
  expect(await led(page)).toBe('Dumbo, Brooklyn');
  expect(await mosaicos(page)).toEqual(['Evento']);
  await page.locator('.tipos-op .opcion', { hasText: 'Cumpleaños' }).click();
  // la estación toma el nombre de la respuesta, y un aviso del vagón la guarda
  expect(await mosaicos(page)).toEqual(['Cumpleaños']);
  expect(await page.locator('.viaje__aviso--evento').innerText()).toMatch(/Hoy celebramos\s+Cumpleaños/);
  await sigue(page);
  await expect(page.locator('#invitados')).toBeVisible(); // el formulario no espera al tren
  await llego(page, 1);
  expect(await led(page)).toBe('Puente de Brooklyn');
  await expect(page.locator('.viaje__vigas')).toHaveCount(1);
  await page.fill('#invitados', '12');
  await expect.poll(() => vasos(page)).toBe(12);
  expect(await led(page)).toBe('12 invitados');
  await sigue(page);
  await llego(page, 2);
  await page.fill('#fecha', '2030-03-15');
  expect(await mosaicos(page)).toEqual(['vie 15 mar']);
  await sigue(page);
  await llego(page, 3);
  await page.locator('.opciones--paquete .opcion', { hasText: 'Medio' }).click();
  expect(await led(page)).toBe('Medio');
  await sigue(page);
  await llego(page, 4, true);
  await expect(page.locator('.viaje__caja')).toBeHidden();
  expect(await page.locator('#mesa').evaluate((e) => getComputedStyle(e).transform)).toBe('none');
  await expect(page.locator('#mesa .mesa__puesto.esta')).toHaveCount(12);
  await page.fill('#nombre', 'Ana');
  await expect(page.locator('.mesa__l2')).toHaveText('Ana');
  // de vuelta al vagón, con las puertas cerradas
  await page.locator('.paso__atras').click();
  await llego(page, 3);
  await expect(page.locator('.viaje__caja')).toBeVisible();
  expect(await page.$$eval('.viaje__hoja', (hs) => hs.map((h) => getComputedStyle(h).transform))).toEqual(['none', 'none']);
  expect(await mosaicos(page)).toEqual(['Medio']);
});

test('con afán: varios "Siguiente" y "Atrás" seguidos terminan en la estación correcta', async ({ page }) => {
  test.slow();
  await abrir(page);
  await llenar(page, TODO);
  for (let i = 0; i < 4; i++) { await sigue(page); await page.waitForTimeout(120); }
  await page.locator('.paso__atras').click();
  await page.waitForTimeout(200);
  await sigue(page);
  await llego(page, 4, true);
  await page.locator('.paso__atras').click();
  await page.waitForTimeout(150);
  await page.locator('.paso__atras').click();
  await llego(page, 2);
  await expect(page.locator('.viaje__parada')).toHaveCount(1);
  await expect(page.locator('.viaje__caja')).toBeVisible();
  expect(await page.evaluate(() => [...document.querySelectorAll('.viaje__tren, .viaje__via, .viaje__hoja')].map((e) => getComputedStyle(e).transform))).toEqual(['none', 'none', 'none', 'none']);
});

test('los 25 vasos caben a la vista, y los textos en sus letreros', async ({ page }) => {
  for (const [width, height] of [[375, 667], [390, 844], [1280, 720], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await abrir(page);
    await llenar(page, { ...TODO, 'tipo-evento': 'Reunión de negocios', invitados: '25' });
    await expect(page.locator('.viaje__vaso.esta')).toHaveCount(25);
    await expect(page.locator('.viaje__porta.esta')).toHaveCount(7);
    await llenar(page, { invitados: '9' }); // 4 y 4, y el noveno estrena portavasos
    await expect(page.locator('.viaje__vaso.esta')).toHaveCount(9);
    await expect(page.locator('.viaje__porta.esta')).toHaveCount(3);
    await llenar(page, { invitados: '25' });
    const mal = await page.evaluate(() => {
      const caja = document.querySelector('.viaje').getBoundingClientRect(), f = document.getElementById('event-form').getBoundingClientRect();
      const tope = f.top < caja.bottom - 20 ? f.left : caja.right; // en escritorio la tarjeta va encima
      const r = [];
      document.querySelectorAll('.viaje__vaso').forEach((v) => { const b = v.getBoundingClientRect(); if (b.left + b.width * 0.2 < caja.left || b.right - b.width * 0.35 > tope) r.push(`vaso ${v.dataset.k}`); });
      document.querySelectorAll('.viaje__mosaico, .viaje__led, .viaje__aviso').forEach((c) => {
        const o = c.getBoundingClientRect();
        for (const e of c.children) { const b = e.getBoundingClientRect(); if (b.left < o.left - 1 || b.right > o.right + 1 || b.top < o.top - 1 || b.bottom > o.bottom + 1) r.push(`${c.className}: ${e.textContent}`); }
      });
      const m = document.getElementById('mesa');
      if (document.querySelector('.viaje').offsetHeight !== m.offsetHeight || document.querySelector('.viaje').offsetWidth !== m.offsetWidth) r.push('el viaje no cubre la mesa');
      return r;
    });
    expect(mal, `${width}x${height}`).toEqual([]);
  }
});

test('decorativa, y se pide por partes: el viaje al acercarse, la mesa solo cerca de la última estación', async ({ page }) => {
  const pedidos = [];
  page.on('request', (r) => pedidos.push(new URL(r.url()).pathname));
  const de = (x) => pedidos.filter((p) => x.test(p)).length;
  await page.goto('/brunch-privados.html', { waitUntil: 'load' });
  await page.waitForTimeout(800);
  expect(de(/viaje|mesa/)).toBe(0);
  await abrir(page);
  await expect(viaje(page)).toHaveAttribute('aria-hidden', 'true');
  expect(await page.locator('.viaje :is(a, button, input, [tabindex])').count()).toBe(0);
  expect(de(/mesa/)).toBe(0);
  await llenar(page, TODO);
  await sigue(page);
  await sigue(page);
  await expect.poll(() => de(/js\/mesa\.js/)).toBe(1);
});

test('con movimiento reducido no hay viaje, pero sí las mismas estaciones y la mesa', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await abrir(page);
  await llenar(page, TODO);
  await sigue(page);
  await llego(page, 1);
  expect(await led(page)).toBe('12 invitados');
  await expect(page.locator('.viaje__vigas')).toHaveCount(1);
  for (let i = 0; i < 3; i++) await sigue(page);
  await llego(page, 4, true);
  await expect(page.locator('.viaje__caja')).toBeHidden();
  await page.locator('.paso__atras').click();
  await llego(page, 3);
  await expect(page.locator('.viaje__caja')).toBeVisible();
});

test('si la escena del metro falla, queda la mesa de siempre', async ({ page }) => {
  await page.route('**/viaje.json', (r) => r.abort());
  await page.goto(PAGINA, { waitUntil: 'load' });
  await page.locator('#event-form').evaluate((f) => f.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect(page.locator('#mesa')).toHaveAttribute('data-mesa', 'lista', { timeout: 15000 });
  await expect(viaje(page)).toHaveCount(0);
});

test('en el puente, cada invitado acerca el tren a Manhattan, y al quitarlo se devuelve', async ({ page }) => {
  await abrir(page);
  await llenar(page, { 'tipo-evento': 'Cumpleaños', invitados: '8' });
  await sigue(page);
  await llego(page, 1);
  const x = [];
  for (const n of ['8', '16', '25', '8']) {
    await llenar(page, { invitados: n });
    await llego(page, 1);
    x.push((await estado(page)).puente);
  }
  expect(x[1]).toBeGreaterThan(x[0] + 0.2);
  expect(x[2]).toBeGreaterThan(x[1] + 0.2);
  expect(x[3]).toBeCloseTo(x[0], 2);
  // el panorama siempre llena las ventanas
  for (const n of ['1', '25']) {
    await llenar(page, { invitados: n });
    await llego(page, 1);
    const [p, c] = await page.evaluate(() => ['.viaje__vista img', '.viaje__caja'].map((q) => document.querySelector(q).getBoundingClientRect().toJSON()));
    expect(p.left).toBeLessThanOrEqual(c.left + 1);
    expect(p.right).toBeGreaterThanOrEqual(c.right - 1);
  }
});

test('el paisaje cambia solo dentro del túnel, de ida y de vuelta', async ({ page }) => {
  test.slow();
  await abrir(page);
  await llenar(page, TODO);
  await page.evaluate(() => {
    window.cambios = [];
    new MutationObserver(() => {
      const c = document.querySelector('.viaje__caja').getBoundingClientRect(), t = document.querySelector('.viaje__tunel');
      const b = t && t.getBoundingClientRect();
      cambios.push({ a: document.querySelector('.viaje__vista').dataset.vista, tapado: !!b && b.left <= c.left + 1 && b.right >= c.right - 1 });
    }).observe(document.querySelector('.viaje__vista'), { attributes: true, attributeFilter: ['data-vista'] });
  });
  for (const i of [1, 2, 3]) { await sigue(page); await llego(page, i); }
  for (const i of [2, 1, 0]) { await page.locator('.paso__atras').click(); await llego(page, i); }
  expect(await page.evaluate(() => cambios)).toEqual(['1', '2', '3', '2', '1', '0'].map((a) => ({ a, tapado: true })));
});

test('presupuesto del viaje, con lo común a las dos pantallas: d ≤ 500 KB y m ≤ 420 KB', () => {
  const peso = (dir) => readdirSync(dir, { withFileTypes: true }).filter((f) => f.isFile()).reduce((s, f) => s + statSync(`${dir}/${f.name}`).size, 0);
  for (const [v, max] of [['d', 500], ['m', 420]]) expect((peso(DIR) + peso(`${DIR}/${v}`)) / 1024, v).toBeLessThanOrEqual(max);
});
