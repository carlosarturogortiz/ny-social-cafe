import { test, expect } from '@playwright/test';
import { readdirSync, readFileSync, statSync } from 'node:fs';

// "La mesa se sirve" (2026-12-29): Cotiza tu evento va de a un paso y una mesa de brunch se sirve con cada respuesta
// (assets/js/mesa.js, capas de tools/blender/mesa.py). La escena es decorativa: todo está también en el formulario.

const PAGINA = '/brunch-privados.html';
// Aquí se prueba la mesa sola: sin el viaje en metro (viaje.js no llega), que es también el plan B. Con él: cotiza-viaje.spec.js.
test.beforeEach(({ page }) => page.route('**/js/viaje.js', (r) => r.abort()));
const DIR = 'ny-workcafe/assets/img/mesa';
const lista = (page) => expect(page.locator('#mesa')).toHaveAttribute('data-mesa', 'lista', { timeout: 15000 });
async function abrir(page) {
  await page.goto(PAGINA, { waitUntil: 'load' });
  await page.locator('#cotiza-title').scrollIntoViewIfNeeded();
  await page.locator('#event-form').evaluate((f) => f.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await lista(page);
}
const seguir = (page) => page.locator('.paso__sigue').click();
const cosas = (page) => page.$$eval('#mesa .mesa__cosa.esta', (is) => is.map((i) => i.src.split('/').pop().replace('.webp', '')).sort());
const puestos = (page) => page.locator('#mesa .mesa__puesto.esta').count();
const letrero = (page) => page.$$eval('.mesa__letrero span', (ss) => ss.map((s) => s.textContent));

test('cada respuesta llega a la mesa: decoración, puestos, calendario, comida, letrero y luces', async ({ page }) => {
  await abrir(page);
  expect(await cosas(page)).toEqual([]);
  expect(await puestos(page)).toBe(0);
  expect(await letrero(page)).toEqual(['NY Workcafe', 'Tu mesa', 'Brunch privado']);

  await page.locator('.tipos-op .opcion', { hasText: 'Cumpleaños' }).click();
  await expect.poll(() => cosas(page)).toEqual(['tipo-cumple-centro', 'tipo-cumple-lados']);
  // Cambiar de idea cambia la decoración entera.
  await page.locator('.tipos-op .opcion', { hasText: 'Networking' }).click();
  await expect.poll(() => cosas(page)).toEqual(['tipo-networking-centro', 'tipo-networking-lados']);
  await seguir(page);

  await page.fill('#invitados', '12');
  await expect.poll(() => puestos(page)).toBe(12);
  await page.getByRole('button', { name: 'Un invitado menos' }).click();
  await expect.poll(() => puestos(page)).toBe(11);
  // Se llenan de adelante hacia atrás.
  expect(await page.$$eval('.mesa__puesto.esta', (es) => es.map((e) => +e.dataset.k).sort((a, b) => a - b))).toEqual([...Array(11).keys()]);
  await seguir(page);

  await page.fill('#fecha', '2030-03-15');
  expect(await page.$$eval('.mesa__calendario span', (ss) => ss.map((s) => s.textContent))).toEqual(['mar', '15', 'viernes']);
  await seguir(page);

  await page.locator('.opciones--paquete .opcion', { hasText: 'Medio' }).click();
  await expect.poll(() => cosas(page)).toEqual(['paquete-medio-cerca', 'paquete-medio-lejos', 'tipo-networking-centro', 'tipo-networking-lados']);
  await seguir(page);

  await expect(page.locator('.mesa__caja')).not.toHaveClass(/esta-listo/);
  await page.fill('#nombre', 'Ana');
  expect(await letrero(page)).toEqual(['Reservado para', 'Ana', 'Networking · 11 personas · vie 15 mar']);
  await page.fill('#correo', 'ana@correo.com');
  await page.fill('#celular', '3100000000');
  await expect(page.locator('.mesa__caja')).toHaveClass(/esta-listo/);
  await expect.poll(() => page.locator('.mesa__luces').evaluate((e) => +getComputedStyle(e).opacity)).toBe(1);
  // Lo que se daña, las apaga.
  await page.fill('#correo', 'ana');
  await expect(page.locator('.mesa__caja')).not.toHaveClass(/esta-listo/);
});

test('el nombre es texto, nunca HTML, y cabe en el letrero aunque sea largo', async ({ page }) => {
  await abrir(page);
  for (const n of ['<img src=x onerror=alert(1)>', 'María Fernanda de los Ángeles Restrepo Echeverri']) {
    await page.locator('#nombre').evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, n);
    expect(await page.locator('.mesa__letrero img').count()).toBe(0);
    const [t, c] = await page.evaluate(() => ['.mesa__l2', '.mesa__letrero'].map((s) => document.querySelector(s).getBoundingClientRect().width));
    expect(t, n).toBeLessThanOrEqual(c);
  }
});

test('la escena es decorativa y nada de ella se pide antes de acercarse', async ({ page }) => {
  const pedidos = [];
  page.on('request', (r) => { if (/mesa/.test(new URL(r.url()).pathname)) pedidos.push(r.url()); });
  await page.goto(PAGINA, { waitUntil: 'load' });
  await page.waitForTimeout(800);
  expect(pedidos).toEqual([]);
  await expect(page.locator('#mesa')).toHaveAttribute('aria-hidden', 'true');
  await abrir(page);
  expect(await page.locator('#mesa :is(a, button, input, [tabindex])').count()).toBe(0);
  // Solo el salón: cada decoración y cada paquete, cuando se eligen.
  expect(pedidos.filter((u) => u.endsWith('.webp')).map((u) => u.split('/').pop()).filter((n) => n !== 'base.webp')).toEqual([]);
});

test('pasos: "Paso 2 de 5", la barra lleva a lo ya visto, Enter sigue y Atrás conserva lo escrito', async ({ page }) => {
  await abrir(page);
  await page.locator('.tipos-op .opcion', { hasText: 'Lanzamiento' }).click();
  await seguir(page);
  const leyenda = page.locator('fieldset[data-paso="Invitados"] legend');
  await expect(leyenda).toBeFocused();
  await expect(leyenda).toContainText('Paso 2 de 5');
  const barra = page.locator('.progreso button');
  await expect(barra.nth(1)).toHaveAttribute('aria-current', 'step');
  await expect(barra.nth(2)).toBeDisabled();
  await page.fill('#invitados', '9');
  await page.locator('#invitados').press('Enter');
  await expect(page.locator('#event-form')).toHaveAttribute('data-en-paso', '3');
  await barra.nth(0).click();
  await expect(page.locator('.tipos-op').getByRole('radio', { name: 'Lanzamiento' })).toBeChecked();
  await expect(page.locator('#invitados')).toHaveValue('9');
});

test('quien entra por "Elegir" vuelve por los pasos que dejó atrás', async ({ page }) => {
  await page.goto(PAGINA, { waitUntil: 'load' });
  await expect(page.locator('#cotiza')).toHaveClass(/is-pasos/);
  await page.locator('#paquetes a[data-elegir="full"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#event-form')).toHaveAttribute('data-en-paso', '4');
  await seguir(page);
  await expect(page.locator('#event-form')).toHaveAttribute('data-en-paso', '1');
  await expect(page.locator('input[name="paquete"][value="full"]')).toBeChecked();
});

test('antes de los pasos está el formulario completo, y quien ya escribía sigue en su campo', async ({ page }) => {
  let soltar;
  const espera = new Promise((ok) => { soltar = ok; });
  await page.route('**/cotiza-pasos.js', async (r) => { await espera; await r.continue(); });
  await page.goto(PAGINA, { waitUntil: 'load' });
  await expect(page.locator('#cotiza')).not.toHaveClass(/is-pasos/);
  await expect(page.locator('#tipo-evento')).toBeVisible();
  await expect(page.locator('#celular')).toBeVisible();
  await page.selectOption('#tipo-evento', 'Networking');
  await page.fill('#invitados', '15');
  soltar();
  await expect(page.locator('#event-form')).toHaveAttribute('data-en-paso', '2');
  await expect(page.locator('#invitados')).toBeFocused();
  await expect(page.locator('#invitados')).toHaveValue('15');
  await expect(page.locator('.tipos-op input[value="Networking"]')).toBeChecked();
});

test('quien llega directo a #cotiza lo encuentra de a un paso', async ({ page }) => {
  await page.goto(`${PAGINA}#cotiza`, { waitUntil: 'load' });
  await expect(page.locator('#cotiza')).toHaveClass(/is-pasos/);
  await lista(page);
});

test('la mesa y el paso caben juntos, sin saltos ni desbordes', async ({ page }) => {
  await page.addInitScript(() => {
    window.__cls = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  }).catch(() => {});
  for (const [width, height] of [[390, 844], [820, 1180], [1024, 768], [1280, 720], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await abrir(page);
    await page.locator('.tipos-op .opcion', { hasText: 'Otro' }).click();
    await seguir(page);
    await expect.poll(() => page.evaluate(() => {
      const [m, n, c] = ['#mesa', '.paso__nav', '.site-header'].map((s) => document.querySelector(s).getBoundingClientRect());
      return m.top >= c.bottom - 30 && n.bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth;
    }), { message: `${width}x${height}`, timeout: 6000 }).toBe(true);
    // Los botones flotantes no tapan "Siguiente".
    await expect(page.locator('.float-group')).toBeHidden();
    expect(await page.evaluate(() => window.__cls || 0), `${width}`).toBeLessThan(0.02);
    // En el último paso, el botón de enviar y los campos no se salen de la tarjeta.
    const fuera = await page.evaluate(() => {
      const f = document.getElementById('event-form');
      const [datos, enviar] = [f.querySelector('[data-paso="Datos"]'), f.querySelector('[type="submit"]')];
      const antes = [...f.querySelectorAll('fieldset, .paso__nav .btn')].map((e) => [e, e.hidden]);
      f.querySelectorAll('fieldset').forEach((e) => { e.hidden = e !== datos; });
      f.querySelector('.paso__sigue').hidden = true;
      enviar.hidden = false;
      const s = getComputedStyle(f);
      const max = f.getBoundingClientRect().right - parseFloat(s.paddingRight) + 1;
      const r = [...f.querySelectorAll('.btn, input, textarea')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > max).map((e) => e.id || e.textContent.trim());
      antes.forEach(([e, h]) => { e.hidden = h; });
      return r;
    });
    expect(fuera, `${width}`).toEqual([]);
  }
});

test.describe('movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });
  test('los mismos estados, sin animación', async ({ page }) => {
    await abrir(page);
    await page.locator('.tipos-op .opcion', { hasText: 'Cumpleaños' }).click();
    await seguir(page);
    await page.fill('#invitados', '25');
    await expect.poll(() => puestos(page)).toBe(25);
    await expect.poll(() => cosas(page)).toEqual(['tipo-cumple-centro', 'tipo-cumple-lados']);
    const t = await page.$$eval('.mesa__cosa, .mesa__puesto', (es) => Math.max(...es.map((e) => parseFloat(getComputedStyle(e).transitionDuration))));
    expect(t).toBeLessThan(0.01);
  });
});

test('presupuesto: ≤ 1,3 MB en computador y ≤ 700 KB en celular si se vieran todas las opciones', async () => {
  for (const [v, max] of [['d', 1300], ['m', 700]]) {
    const kb = readdirSync(`${DIR}/${v}`).reduce((s, f) => s + statSync(`${DIR}/${v}/${f}`).size, 0) / 1024;
    expect(kb, v).toBeLessThan(max);
  }
  const m = JSON.parse(readFileSync(`${DIR}/mesa.json`, 'utf8'));
  for (const v of ['d', 'm']) {
    expect(m[v].puestos.lista).toHaveLength(25);
    for (const n of Object.keys(m[v].capas)) expect(statSync(`${DIR}/${v}/${n}.webp`).size, n).toBeGreaterThan(0);
  }
});
