import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { VIEJO, mensajeWhatsApp, paresDePagina } from './paginas.js';

const catalogo = JSON.parse(readFileSync(new URL('./fixtures/catalogo.json', import.meta.url), 'utf8'));
const PAGINA = '/bebidas-calientes.html';

const CARTAS = Object.keys(catalogo);

for (const archivo of CARTAS) {
  test(`${archivo}: mismos productos y precios que el catálogo`, async ({ page }) => {
    await page.goto(`/${archivo}`);
    expect(await paresDePagina(page)).toEqual(catalogo[archivo]);
  });
}

test('el sitio ofrece 148 pares producto-precio en las 8 cartas', async ({ page }) => {
  let total = 0;
  for (const archivo of CARTAS) {
    await page.goto(`/${archivo}`);
    total += (await paresDePagina(page)).length;
  }
  expect(CARTAS.length).toBe(8);
  expect(total).toBe(148);
});

test('Jugos y Sodas usan hero tipográfico', async ({ page }) => {
  for (const archivo of ['jugos-naturales.html', 'sodas-saborizadas.html']) {
    await page.goto(`/${archivo}`);
    await expect(page.locator('.cat-hero'), archivo).toHaveClass(/cat-hero--texto/);
    await expect(page.locator('.cat-hero img'), archivo).toHaveCount(0);
  }
  // Bebidas frías (la vitrina piloto) abre con un letrero de estación en vez del hero con foto.
  await page.goto('/bebidas-frias.html');
  await expect(page.locator('header.estacion')).toHaveCount(1);
  await expect(page.locator('.cat-hero')).toHaveCount(0);
  // Las demás cartas con foto de categoría sí llevan imagen en el hero.
  for (const archivo of CARTAS.filter((a) => !/jugos|sodas|bebidas-frias/.test(a))) {
    await page.goto(`/${archivo}`);
    await expect(page.locator('.cat-hero img'), archivo).toHaveCount(1);
  }
});

// [página, producto del .add, talla (o null), precio, nombre que llega al carrito]
const UNO_DE_CADA = [
  ['bebidas-frias.html', 'Latte Frío', 'G', 10500, 'Latte Frío (G)'],
  ['bebidas-saludables.html', 'Detox & Energizante', 'M', 11000, 'Detox & Energizante (M)'],
  ['jugos-naturales.html', 'Jugo Mora en Leche', 'G', 10000, 'Jugo Mora en Leche (G)'],
  ['sodas-saborizadas.html', 'Soda Frutos Verdes', 'P', 8000, 'Soda Frutos Verdes (P)'],
  ['brunch.html', 'Combo AM - Cappuccino + Croissant', null, 10500, 'Combo AM - Cappuccino + Croissant'],
  ['panaderia.html', 'Pan Holandés', null, 7000, 'Pan Holandés'],
  ['reposteria.html', 'Torta de Chocolate', null, 8500, 'Torta de Chocolate'],
];

test('un producto de cada carta: mismo mensaje que el sitio viejo', async ({ page }) => {
  for (const [archivo, producto, talla, precio, nombre] of UNO_DE_CADA) {
    // Carrito vacío en cada origen: el estado vive en localStorage.
    await page.goto(`${VIEJO}/index.html`);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.evaluate(([n, p]) => NYWCart.add(n, p), [nombre, precio]);
    const antes = await mensajeWhatsApp(page);

    await page.goto(`/${archivo}`);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    const fila = page.locator(`.add[data-product="${producto}"]`);
    if (talla) await fila.getByRole('radio', { name: new RegExp(`tamaño ${talla},`) }).click();
    await fila.getByRole('button', { name: /^Agregar/ }).click();
    await expect(page.locator('#cart-badge'), archivo).toHaveText('1');
    expect(await page.evaluate(() => NYWCart.getItems().map((i) => [i.name, i.price])), archivo).toEqual([[nombre, precio]]);
    expect(await mensajeWhatsApp(page), archivo).toBe(antes);
  }
});

test('un selector de tres tallas (P/M/G) cabe en la fila sin desbordar', async ({ page }) => {
  await page.goto('/bebidas-frias.html');
  const fila = page.locator('.add[data-product="Cappuccino Frío"]');
  await expect(fila.getByRole('radio')).toHaveCount(3);
  const vista = page.viewportSize().width;
  const caja = await fila.evaluate((e) => { const r = e.getBoundingClientRect(); return [r.left, r.right]; });
  expect(caja[0]).toBeGreaterThanOrEqual(0);
  expect(caja[1]).toBeLessThanOrEqual(vista);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vista);
});

test('los chips de talla sin elegir contrastan 3:1 con el fondo (WCAG 1.4.11)', async ({ page }) => {
  await page.goto('/bebidas-frias.html');
  const [borde, fondo] = await page.evaluate(() => {
    const chip = document.querySelector('.size-picker__opt[aria-checked="false"]');
    return [getComputedStyle(chip).borderTopColor, getComputedStyle(document.querySelector('.carta')).backgroundColor];
  });
  const num = (c) => c.match(/[\d.]+/g).map(Number);
  const f = num(fondo).slice(0, 3);
  const [r, g, bl, alfa = 1] = num(borde);
  // El borde puede ser translúcido: se compone sobre el fondo.
  const mezcla = [r, g, bl].map((v, i) => v * alfa + f[i] * (1 - alfa));
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const [a, b] = [lum(mezcla), lum(f)].sort((x, y) => y - x);
  expect((a + 0.05) / (b + 0.05)).toBeGreaterThanOrEqual(3);
});

test('los filtros no ocupan más de una fila en móvil y no desbordan la página', async ({ page }) => {
  for (const archivo of ['bebidas-calientes.html', 'brunch.html', 'jugos-naturales.html']) {
    await page.goto(`/${archivo}`);
    const vista = page.viewportSize().width;
    if (vista >= 1024) continue;
    const filas = await page.$$eval('.filtros .filtro', (bs) => new Set(bs.map((b) => Math.round(b.getBoundingClientRect().top))).size);
    expect(filas, archivo).toBe(1);
    // La fila de chips se desplaza por dentro: no ensancha la columna de la carta (el contenido conserva su margen).
    const lista = await page.locator('.carta__lista').evaluate((e) => { const r = e.getBoundingClientRect(); return [r.left, r.right]; });
    expect(lista[0], archivo).toBeGreaterThanOrEqual(8);
    expect(lista[1], archivo).toBeLessThanOrEqual(vista - 8);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), archivo).toBeLessThanOrEqual(vista);
    // El foco de un chip se ve entero aunque la fila se desplace.
    await page.locator('.filtros .filtro').first().focus();
    expect(await page.locator('.filtros .filtro').first().evaluate((e) => getComputedStyle(e).outlineStyle)).not.toBe('none');
  }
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

for (const archivo of CARTAS) test(`${archivo}: sin marcado heredado ni tablas que recorten`, async ({ page }) => {
  const resp = await page.goto(`/${archivo}`);
  for (const sel of ['.menu-table', '.menu-card', '.page-hero', '.btn-add-cart-sm', '.badge', '.section-pad']) {
    await expect(page.locator(`main ${sel}`), sel).toHaveCount(0);
  }
  // El HTML escrito no lleva estilos ni manejadores en línea (los estilos que ponen GSAP o main.js no cuentan).
  const fuente = await resp.text();
  const main = fuente.slice(fuente.indexOf('<main'), fuente.indexOf('</main>'));
  expect(main).not.toMatch(/\sstyle=|\sonclick=|var\(--color-/);
  expect(fuente.slice(0, fuente.indexOf('</head>'))).not.toContain('<style');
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

  // Todas las listas de la página (las de antes y la nueva) reservan el selector más largo: 3 tallas.
  const tallas = () => page.$$eval('.menu-list', (ls) => [...new Set(ls.map((l) => l.style.getPropertyValue('--tallas')))]);
  expect(await tallas()).toEqual(['3']);
  // Otra llamada sobre el mismo nodo no vuelve a avisar de las filas rotas, y una sobre un nodo
  // con un solo precio no rebaja el ancho reservado.
  await page.waitForTimeout(100);
  const antes = avisos.length;
  await page.evaluate(() => {
    NYWCarta.initAddControls(document.getElementById('prueba-rota'));
    const r = document.createElement('div');
    r.innerHTML = '<ul class="menu-list"><li><div class="add" data-product="Uno" data-price="1000"><button class="btn-add" type="button">Agregar</button></div></li></ul>';
    document.querySelector('main').appendChild(r);
    NYWCarta.initAddControls(r);
  });
  await page.waitForTimeout(100);
  expect(avisos.length).toBe(antes);
  expect(await tallas()).toEqual(['3']);
});

for (const archivo of CARTAS) test(`${archivo}: los filtros siguen el orden de la lista`, async ({ page }) => {
  await page.goto(`/${archivo}`);
  const chips = await page.$$eval('[data-filter-btn]', (bs) => bs.map((b) => b.dataset.filterBtn).filter((f) => f !== 'all'));
  test.skip(chips.length === 0, 'carta sin filtros');
  const lista = await page.$$eval('.carta__lista [data-category]', (gs) => [...new Set(gs.map((g) => g.dataset.category.split(/\s+/)[0]))]);
  expect(chips).toEqual(lista);
});

test('Brunch Completo aparece también con el filtro de combos, sin repetir su fila', async ({ page }) => {
  await page.goto('/brunch.html');
  await page.locator('[data-filter-group]').getByRole('button', { name: 'Combos del día' }).click();
  const visibles = page.locator('.carta__lista .menu-row:visible .menu-row__name');
  await expect(visibles).toContainText(['Brunch Completo', 'Combo AM', 'Combo PM']);
  await page.locator('[data-filter-group]').getByRole('button', { name: 'A la carta' }).click();
  await expect(page.locator('.carta__lista .menu-row:visible .menu-row__name', { hasText: 'Brunch Completo' })).toHaveCount(0);
  await expect(page.locator('.add[data-product="Brunch Completo"]')).toHaveCount(1);
});

test('la leyenda de tallas no parte ninguna talla en dos líneas', async ({ page }) => {
  for (const archivo of CARTAS) {
    await page.goto(`/${archivo}`);
    for (const li of await page.locator('.leyenda li').all()) {
      expect(await li.evaluate((e) => e.getClientRects().length), `${archivo}: ${await li.innerText()}`).toBe(1);
      const alto = await li.evaluate((e) => e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight));
      expect(alto, `${archivo}: ${await li.innerText()}`).toBeLessThan(1.5);
    }
    expect(await page.locator('.carta__aside').innerText(), archivo).not.toMatch(/·\s*$/m);
  }
});

test('hero tipográfico en dos columnas en pantallas anchas', async ({ page }, info) => {
  test.skip(info.project.name === 'movil', 'en móvil el texto va en una columna');
  for (const archivo of ['jugos-naturales.html', 'sodas-saborizadas.html']) {
    await page.goto(`/${archivo}`);
    const h1 = await page.locator('.cat-hero h1').boundingBox();
    const lede = await page.locator('.cat-hero .lede').boundingBox();
    expect(lede.x, archivo).toBeGreaterThan(h1.x + h1.width);
  }
});

test('hechos de las cartas: tamaños de las sodas y nada de "por unidad" que el sitio viejo no dijera', async ({ page, request }) => {
  await page.goto('/sodas-saborizadas.html');
  const texto = await page.locator('main').innerText();
  for (const oz of ['12 oz', '16 oz', '20 oz']) expect(texto, oz).toContain(oz);
  for (const archivo of CARTAS) {
    await page.goto(`/${archivo}`);
    const nuevo = (await page.locator('main').innerText()).toLowerCase();
    const viejo = (await (await request.get(`${VIEJO}/${archivo}`)).text()).toLowerCase();
    if (!viejo.includes('por unidad')) expect(nuevo, archivo).not.toContain('por unidad');
  }
});
