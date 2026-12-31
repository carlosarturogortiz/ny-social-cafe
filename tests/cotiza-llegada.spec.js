import { test, expect } from '@playwright/test';

// Quien llega al formulario antes que sus pasos (baja rápido, recarga o entra por #cotiza) no lo ve saltar: el hueco de la
// escena y del primer paso está reservado desde la primera pintura (.con-pasos, privados.css). Si algo falla, el completo.
const PAGINA = '/brunch-privados.html';
const ANCHOS = [[390, 844], [820, 1180], [1024, 768], [1280, 720]];
const PIEZAS = ['.cotiza__escena', '#mesa', '#event-form', '[data-paso="Evento"]', '[data-paso="Evento"] legend', '.paso__nav', '.cotiza__pie', '#como-funciona'];

// cotiza-pasos.js espera hasta que la prueba lo suelte: el orden no depende de lo rápida que esté la máquina.
async function retener(page, archivo = '**/cotiza-pasos.js') {
  let soltar;
  const espera = new Promise((ok) => { soltar = ok; });
  await page.route(archivo, async (r) => { await espera; await r.continue().catch(() => {}); });
  return () => soltar();
}
const centrar = (page) => page.locator('#event-form').evaluate((f) => f.scrollIntoView({ block: 'center', behavior: 'instant' }));
const cuadros = (page) => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 50)))));
const medidas = (page) => page.evaluate((ss) => Object.fromEntries(ss.map((s) => {
  const e = document.querySelector(s);
  // Sin el desplazamiento de entrada de [data-reveal] (transform): solo la maqueta.
  let y = 0;
  for (let n = e; n; n = n.offsetParent) y += n.offsetTop;
  return [s, Math.round(y - window.scrollY)];
})), PIEZAS);
const completo = async (page) => {
  await expect(page.locator('#cotiza')).not.toHaveClass(/con-pasos|is-pasos/);
  for (const s of ['#tipo-evento', '#invitados', '#fecha', '#nombre', '#correo', '#celular', '#event-form [type="submit"]']) await expect(page.locator(s)).toBeVisible();
  await expect(page.locator('#mesa')).toBeHidden();
};

for (const [width, height] of ANCHOS) {
  test(`llegar antes que los pasos no mueve nada: ${width}x${height}`, async ({ page, browserName }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => {
      window.__cls = 0;
      if (!PerformanceObserver.supportedEntryTypes.includes('layout-shift')) return;
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    });
    const soltar = await retener(page);
    await page.goto(PAGINA, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await centrar(page);
    await cuadros(page);
    // Lo que espera es el primer paso, a la vista y con su pregunta; no un cuadro vacío.
    await expect(page.locator('#cotiza')).not.toHaveClass(/is-pasos/);
    await expect(page.locator('#tipo-evento')).toBeVisible();
    const otrosPasos = await page.locator('#celular').isVisible();
    const antes = await medidas(page);
    soltar();
    await expect(page.locator('#event-form')).toHaveAttribute('data-en-paso', '1');
    await cuadros(page);
    const despues = await medidas(page);
    for (const s of PIEZAS) expect(Math.abs(despues[s] - antes[s]), `${s}: ${antes[s]} → ${despues[s]}`).toBeLessThanOrEqual(2);
    expect(otrosPasos, 'el formulario completo, delante de quien espera los pasos').toBe(false);
    if (browserName === 'chromium') expect(await page.evaluate(() => window.__cls)).toBeLessThan(0.02);
  });
}

for (const archivo of ['cotiza.js', 'cotiza-pasos.js', 'cotiza-pasos.css']) {
  test(`si no llega ${archivo}, queda el formulario completo`, async ({ page }) => {
    await page.route(`**/${archivo}`, (r) => r.abort());
    await page.goto(PAGINA, { waitUntil: 'load' });
    await completo(page);
  });
}

test('si cotiza.js llega dañado, queda el formulario completo', async ({ page }) => {
  await page.route('**/cotiza.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'throw new Error("dañado");' }));
  await page.goto(PAGINA, { waitUntil: 'load' });
  await completo(page);
});

test('si los pasos tardan demasiado sale el completo, y ya no se le cambia a quien lo está llenando', async ({ page }) => {
  const soltar = await retener(page);
  await page.goto(PAGINA, { waitUntil: 'load' });
  await centrar(page);
  await expect(page.locator('#celular')).toBeVisible({ timeout: 9000 });
  await completo(page);
  await page.selectOption('#tipo-evento', 'Networking');
  await page.fill('#invitados', '15');
  const llega = page.waitForResponse('**/cotiza-pasos.css');
  soltar();
  await llega;
  await page.waitForTimeout(300);
  await completo(page);
  await expect(page.locator('#invitados')).toBeFocused();
  await expect(page.locator('#invitados')).toHaveValue('15');
});

test('"Elegir" antes de que lleguen los pasos lleva a su paso cuando llegan', async ({ page }) => {
  const soltar = await retener(page);
  await page.goto(PAGINA, { waitUntil: 'load' });
  await page.locator('#paquetes a[data-elegir="medio"]').focus();
  await page.keyboard.press('Enter');
  soltar();
  await expect(page.locator('#event-form')).toHaveAttribute('data-en-paso', '4');
  await expect(page.locator('input[name="paquete"][value="medio"]')).toBeFocused();
});
