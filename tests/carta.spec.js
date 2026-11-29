import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { VIEJO, mensajeWhatsApp, paresDePagina } from './paginas.js';

const catalogo = JSON.parse(readFileSync(new URL('./fixtures/catalogo.json', import.meta.url), 'utf8'));
const PAGINA = '/bebidas-calientes.html';

test('bebidas calientes ofrece los mismos productos y precios', async ({ page }) => {
  await page.goto(PAGINA);
  expect(await paresDePagina(page)).toEqual(catalogo['bebidas-calientes.html']);
});

test('Americano en M llega al carrito como "Americano (M)" a 5.500', async ({ page }) => {
  await page.goto(`${VIEJO}/index.html`);
  await page.evaluate(() => NYWCart.add('Americano (M)', 5500));
  const antes = await mensajeWhatsApp(page);

  await page.goto(PAGINA);
  const fila = page.locator('.add[data-product="Americano"]');
  await fila.getByRole('radio', { name: /tamaño M/ }).click();
  await expect(fila.locator('[data-price-out]')).toHaveText('$5.500');
  await fila.getByRole('button', { name: /^Agregar Americano/ }).click();
  await expect(page.locator('#cart-badge')).toHaveText('1');
  expect(await mensajeWhatsApp(page)).toBe(antes);
});

test('selector de tamaño con teclado', async ({ page }, info) => {
  await page.goto(PAGINA);
  const fila = page.locator('.add[data-product="Americano"]');
  const grupo = fila.getByRole('radiogroup');
  await expect(grupo).toHaveAccessibleName(/Americano/);
  const p = fila.getByRole('radio', { name: 'Americano, tamaño P, $4.500' });
  const m = fila.getByRole('radio', { name: 'Americano, tamaño M, $5.500' });
  await expect(p).toHaveAttribute('aria-checked', 'true');
  await expect(m).toHaveAttribute('aria-checked', 'false');
  await p.focus();
  await page.keyboard.press('ArrowRight');
  await expect(m).toBeFocused();
  await expect(m).toHaveAttribute('aria-checked', 'true');
  await expect(p).toHaveAttribute('aria-checked', 'false');
  await expect(fila.locator('[data-price-out]')).toHaveText('$5.500');
  // Tab sale del grupo directo al botón: solo la talla elegida está en el orden de tabulación.
  // Safari, por defecto, solo llega a los botones con Opción+Tab.
  await page.keyboard.press(info.project.name === 'webkit' ? 'Alt+Tab' : 'Tab');
  await expect(fila.getByRole('button', { name: /^Agregar Americano/ })).toBeFocused();
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => NYWCart.getItems().map((i) => [i.name, i.price]))).toEqual([['Americano (M)', 5500]]);
  // ArrowLeft desde la primera vuelve a la última, y el foco se ve.
  await m.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(p).toBeFocused();
  const anillo = await p.evaluate((e) => getComputedStyle(e).outlineStyle);
  expect(anillo).not.toBe('none');
});

test('Bebida XL abre el carrito', async ({ page }) => {
  await page.goto(PAGINA);
  const xl = page.locator('#promo-xl .add');
  await expect(xl).toHaveAttribute('data-product', 'Bebida XL 24oz (Cappuccino/Latte/Choco/Milo)');
  await xl.getByRole('button', { name: /^Agregar/ }).click();
  await expect(page.locator('#cart-drawer')).toHaveAttribute('aria-hidden', 'false');
  expect(await page.evaluate(() => NYWCart.getItems().map((i) => [i.name, i.price]))).toEqual([
    ['Bebida XL 24oz (Cappuccino/Latte/Choco/Milo)', 10000],
  ]);
});

test('un producto de un solo precio se agrega sin abrir el carrito', async ({ page }) => {
  await page.goto(PAGINA);
  await page.locator('.add[data-product="Espresso"]').getByRole('button', { name: 'Agregar Espresso, $4.500' }).click();
  await expect(page.locator('#cart-badge')).toHaveText('1');
  await expect(page.locator('#cart-drawer')).toHaveAttribute('aria-hidden', 'true');
});

test('los filtros muestran una sola categoría y vuelven a todas', async ({ page }) => {
  await page.goto(PAGINA);
  const filtros = page.locator('[data-filter-group]');
  const grupos = page.locator('.menu-group[data-category]');
  const total = await grupos.count();
  expect(total).toBeGreaterThan(2);
  await filtros.getByRole('button', { name: 'Especialidades' }).click();
  await expect(filtros.getByRole('button', { name: 'Especialidades' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.menu-group[data-category]:visible')).toHaveCount(1);
  await expect(page.locator('.menu-group[data-category]:visible')).toContainText('Chai Latte');
  await filtros.getByRole('button', { name: 'Todas' }).click();
  await expect(page.locator('.menu-group[data-category]:visible')).toHaveCount(total);
});

test('sin marcado heredado ni tablas que recorten', async ({ page }) => {
  const resp = await page.goto(PAGINA);
  for (const sel of ['.menu-table', '.menu-card', '.page-hero', '.btn-add-cart-sm', '.badge', '.section-pad']) {
    await expect(page.locator(`main ${sel}`), sel).toHaveCount(0);
  }
  // El HTML escrito no lleva estilos ni manejadores en línea (los estilos que ponen GSAP o main.js no cuentan).
  const fuente = await resp.text();
  const main = fuente.slice(fuente.indexOf('<main'), fuente.indexOf('</main>'));
  expect(main).not.toMatch(/\sstyle=|\sonclick=|var\(--color-/);
  // Cada botón Agregar cabe entero en la vista horizontal.
  const vista = page.viewportSize().width;
  const bordes = await page.$$eval('.btn-add', (bs) => bs.map((b) => b.getBoundingClientRect()).map((r) => [r.left, r.right]));
  expect(bordes.length).toBe(await page.locator('.add').count());
  for (const [izq, der] of bordes) {
    expect(izq).toBeGreaterThanOrEqual(0);
    expect(der).toBeLessThanOrEqual(vista);
  }
});

test('el enlace de la home a la oferta de 24 oz llega a su fila', async ({ page }) => {
  await page.goto(`${PAGINA}#promo-xl`);
  await expect(page.locator('#promo-xl')).toBeInViewport();
});

test('el precio de cada control es una región polite que cambia con la talla', async ({ page }) => {
  await page.goto(PAGINA);
  const salidas = page.locator('[data-price-out]');
  expect(await salidas.count()).toBe(await page.locator('.add').count());
  for (const s of await salidas.all()) {
    await expect(s).toHaveAttribute('aria-live', 'polite');
    await expect(s).toHaveAttribute('aria-atomic', 'true');
  }
  const fila = page.locator('.add[data-product="Chai Latte"]');
  const precio = fila.locator('[data-price-out]');
  await expect(precio).toHaveText('$10.500');
  await fila.getByRole('radio', { name: /tamaño M/ }).click();
  await expect(precio).toHaveText('$11.500');
  await fila.getByRole('radio', { name: /tamaño P/ }).click();
  await expect(precio).toHaveText('$10.500');
});

test('una fila con datos rotos se salta y las demás funcionan', async ({ page }) => {
  await page.goto(PAGINA);
  const avisos = [];
  page.on('console', (m) => m.type() === 'warning' && avisos.push(m.text()));
  await page.evaluate(() => {
    const root = document.createElement('div');
    root.id = 'prueba-rota';
    const boton = '<button class="btn-add" type="button">Agregar</button>';
    root.innerHTML = `
      <ul class="menu-list">
        <li><div class="add" data-product="Rota" data-sizes='{"P":4500,'>${boton}</div></li>
        <li><div class="add" data-product="Sin precio" data-price="">${boton}</div></li>
        <li><div class="add" data-product="Prueba" data-sizes='{"P":1000,"M":2000,"G":3000}'>${boton}</div></li>
      </ul>`;
    document.querySelector('main').appendChild(root);
    NYWCarta.initAddControls(root);
  });
  expect(avisos.some((t) => t.includes('Rota'))).toBe(true);
  expect(avisos.some((t) => t.includes('Sin precio'))).toBe(true);
  const rota = page.locator('#prueba-rota .add[data-product="Rota"]');
  await expect(rota.getByRole('radio')).toHaveCount(0);
  const buena = page.locator('#prueba-rota .add[data-product="Prueba"]');
  await expect(buena.getByRole('radio')).toHaveCount(3);
  await buena.getByRole('radio', { name: 'Prueba, tamaño G, $3.000' }).click();
  await expect(buena.locator('[data-price-out]')).toHaveText('$3.000');
  await expect(buena.locator('[data-price-out]')).toHaveAttribute('aria-live', 'polite');
  await buena.getByRole('button', { name: /^Agregar Prueba \(G\)/ }).click();
  expect(await page.evaluate(() => NYWCart.getItems().map((i) => [i.name, i.price]))).toEqual([['Prueba (G)', 3000]]);
});
