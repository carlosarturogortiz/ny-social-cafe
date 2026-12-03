import { test, expect } from '@playwright/test';

// Vitrina de Bebidas frías (la página piloto): escenario fijo con el producto de la fila activa,
// línea de metro con una estación por fila visible y letrero de estación en la cabecera.
const PAGINA = '/bebidas-frias.html';
const ESCALA = { P: 0.78, M: 0.885, G: 1 };

const nombres = ['Shaken Espresso', 'Café con Leche Frío', 'Cappuccino Frío', 'Mocaccino Frío', 'Latte Frío',
  'Americano Frío', 'Macchiato Frío', 'Frappé de Café'];
const slugs = ['shaken-espresso', 'cafe-con-leche-frio', 'cappuccino-frio', 'mocaccino-frio', 'latte-frio',
  'americano-frio', 'macchiato-frio', 'frappe-de-cafe'];

// Pone el centro de la fila i en el centro del área de lista (bajo el escenario en móvil, bajo el header en escritorio).
async function centrar(page, i) {
  await page.evaluate((n) => {
    const fila = document.querySelectorAll('.menu-row')[n];
    const esc = document.querySelector('.vitrina__escenario');
    const e = esc.getBoundingClientRect();
    const cab = document.querySelector('.site-header').getBoundingClientRect().bottom;
    const tope = e.width > innerWidth * 0.9 ? cab + e.height : cab; // móvil: el escenario ya fijo bajo el header
    const f = fila.getBoundingClientRect();
    window.scrollBy({ top: f.top + f.height / 2 - (tope + innerHeight) / 2, behavior: 'instant' });
  }, i);
  await page.waitForTimeout(250);
}

const escenario = (page) => page.locator('.vitrina__escenario');
const imagenActual = (page) => page.locator('.vitrina__escenario .vitrina__img').last();
// La escala de la talla = la escala dibujada entre el encuadre (--zoom, que no depende de la talla).
const escala = (page) => page.locator('.vitrina__pieza').evaluate((el) => {
  const s = getComputedStyle(el);
  return new DOMMatrix(s.transform).a / (parseFloat(s.getPropertyValue('--zoom')) || 1);
});

test.describe('vitrina', () => {
  test('el escenario muestra la primera fila al cargar', async ({ page }) => {
    await page.goto(PAGINA);
    await expect(escenario(page)).toHaveAttribute('aria-hidden', 'true');
    await expect(escenario(page)).toHaveAttribute('data-producto', nombres[0]);
    await expect(imagenActual(page)).toHaveAttribute('src', new RegExp(`${slugs[0]}-(480|800)\\.webp$`));
    await expect(page.locator('.vitrina__escenario img[fetchpriority="high"]')).toHaveCount(1);
    expect(await escenario(page).evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(236, 223, 204)'); // #ecdfcc
  });

  test('al bajar hasta la fila 5 el escenario muestra esa fila', async ({ page }) => {
    await page.goto(PAGINA);
    await centrar(page, 4);
    await expect(escenario(page)).toHaveAttribute('data-producto', nombres[4]);
    await expect(imagenActual(page)).toHaveAttribute('src', new RegExp(`${slugs[4]}-`));
    await centrar(page, 2);
    await expect(escenario(page)).toHaveAttribute('data-producto', nombres[2]);
  });

  test('elegir G en una fila que no es la del escenario la pone en escena y la escala a 1,0 (M a 0,885)', async ({ page }) => {
    await page.goto(PAGINA);
    await expect(escenario(page)).toHaveAttribute('data-producto', nombres[0]);
    // Un producto de un solo precio no cambia de tamaño.
    expect(await escala(page)).toBeCloseTo(1, 2);
    const fila = page.locator('.menu-row').nth(7);
    const evento = page.evaluate(() => new Promise((ok) => document.addEventListener('nyw:talla', (e) => ok({ talla: e.detail.talla, burbuja: e.bubbles, add: e.target.matches('.add') }), { once: true })));
    await fila.getByRole('radio', { name: /tamaño G/ }).click();
    expect(await evento).toEqual({ talla: 'G', burbuja: true, add: true });
    await expect(escenario(page)).toHaveAttribute('data-producto', nombres[7]);
    await expect(escenario(page)).toHaveAttribute('data-talla', 'G');
    await expect.poll(() => escala(page)).toBeCloseTo(ESCALA.G, 2);
    await fila.getByRole('radio', { name: /tamaño M/ }).click();
    await expect(escenario(page)).toHaveAttribute('data-talla', 'M');
    await expect.poll(() => escala(page)).toBeCloseTo(ESCALA.M, 2);
    await fila.getByRole('radio', { name: /tamaño P/ }).click();
    await expect.poll(() => escala(page)).toBeCloseTo(ESCALA.P, 2);
  });

  test('filtrar: el escenario cambia al primer producto visible y las filas ocultas no tienen estación', async ({ page }) => {
    await page.goto(PAGINA);
    await centrar(page, 4);
    await expect(escenario(page)).toHaveAttribute('data-producto', nombres[4]);
    const total = await page.locator('.vitrina__estacion:visible').count();
    expect(total).toBe(await page.locator('.menu-row:visible').count());
    await page.locator('[data-filter-group]').getByRole('button', { name: 'Especialidades frías' }).click();
    await expect(escenario(page)).toHaveAttribute('data-producto', 'Té Matcha Frío');
    await expect(imagenActual(page)).toHaveAttribute('src', /te-matcha-frio-/);
    expect(await page.locator('.vitrina__estacion:visible').count()).toBe(6);
    expect(await page.locator('.menu-row:visible').count()).toBe(6);
    // La línea cubre solo las estaciones visibles: cabe en la altura de la lista visible.
    const { linea, lista } = await page.evaluate(() => ({
      linea: document.querySelector('.linea').getBoundingClientRect().height,
      lista: document.querySelector('.carta__lista').getBoundingClientRect().height,
    }));
    expect(linea).toBeGreaterThan(0);
    expect(linea).toBeLessThan(lista);
    await page.locator('[data-filter-group]').getByRole('button', { name: 'Todas' }).click();
    await expect(escenario(page)).toHaveAttribute('data-producto', nombres[0]);
    expect(await page.locator('.vitrina__estacion:visible').count()).toBe(total);
  });

  test('una fila sin data-img muestra la tarjeta de estación y no pide ninguna imagen', async ({ page }) => {
    // Ninguna fila de esta página carece de imagen: se quita a Cappuccino Frío (atributo e <img>) antes de que corra el script.
    await page.route(`**${PAGINA}`, async (route) => {
      const res = await route.fetch();
      let html = await res.text();
      html = html.replace(/<li class="menu-row menu-row--foto" data-img="[^"]*cappuccino-frio"[^>]*>/, '<li class="menu-row">')
        .replace(/<img class="menu-row__img"[^>]*cappuccino-frio-[^>]*>/, '');
      await route.fulfill({ response: res, body: html });
    });
    const pedidos = [];
    page.on('request', (r) => pedidos.push(r.url()));
    const malas = [];
    page.on('response', (r) => { if (r.status() >= 400) malas.push(r.url()); });
    await page.goto(PAGINA);
    await centrar(page, 2);
    await expect(escenario(page)).toHaveAttribute('data-producto', nombres[2]);
    const tarjeta = page.locator('.vitrina__tarjeta');
    await expect(tarjeta).toBeVisible();
    await expect(tarjeta).toContainText('Cappuccino Frío');
    await expect(tarjeta).toContainText('$8.500');
    await expect(tarjeta.locator('.linea-bullet')).toHaveText('F');
    await centrar(page, 5);
    await expect(escenario(page)).toHaveAttribute('data-producto', nombres[5]);
    await expect(tarjeta).toHaveCount(0);
    expect(pedidos.filter((u) => /cappuccino-frio-/.test(u))).toEqual([]);
    expect(malas).toEqual([]);
  });

  test('cada imagen de fila se pide como mucho una vez, aunque se recorra la lista a toda velocidad', async ({ page }) => {
    const pedidos = [];
    page.on('request', (r) => { if (/\/assets\/img\/carta\//.test(r.url())) pedidos.push(r.url()); });
    await page.goto(PAGINA);
    for (const sentido of [1, -1, 1]) {
      await page.evaluate(async (s) => {
        const max = document.documentElement.scrollHeight - innerHeight;
        for (let i = 0; i <= 15; i++) {
          window.scrollTo({ top: s > 0 ? (max * i) / 15 : max - (max * i) / 15, behavior: 'instant' });
          await new Promise((r) => requestAnimationFrame(r));
        }
      }, sentido);
    }
    await page.waitForTimeout(600);
    const cuenta = {};
    for (const u of pedidos) cuenta[u] = (cuenta[u] || 0) + 1;
    expect(Object.values(cuenta).filter((n) => n > 1), JSON.stringify(cuenta)).toEqual([]);
  });

  test('un barrido rápido de la lista no mueve el diseño (CLS ≤ 0,1)', async ({ page }) => {
    await page.addInitScript(() => {
      window.__cls = 0;
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto(PAGINA);
    await page.waitForLoadState('load');
    await page.evaluate(async () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      for (let i = 0; i <= 40; i++) {
        window.scrollTo({ top: (max * i) / 40, behavior: 'instant' });
        await new Promise((r) => requestAnimationFrame(r));
      }
    });
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => window.__cls)).toBeLessThanOrEqual(0.1);
  });

  test('en un móvil bajo (390×667) Agregar y P/M/G de la fila centrada quedan a la vista, sin escenario ni grupo flotante encima', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 667 });
    await page.goto(PAGINA);
    const alto = (await escenario(page).boundingBox()).height;
    expect(alto).toBeLessThanOrEqual(667 * 0.45);
    for (const i of [1, 3, 5, 7, 9, 11, 13]) {
      await centrar(page, i);
      const fila = page.locator('.menu-row').nth(i);
      for (const control of [fila.locator('.btn-add'), ...(await fila.locator('.size-picker__opt').all())]) {
        const caja = await control.boundingBox();
        expect(caja.y, `fila ${i}`).toBeGreaterThanOrEqual(0);
        expect(caja.y + caja.height, `fila ${i}`).toBeLessThanOrEqual(667);
        const encima = await control.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return [[0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85], [0.5, 0.5]].every(([fx, fy]) => {
            const t = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy);
            return t && (el === t || el.contains(t));
          });
        });
        expect(encima, `fila ${i}: algo cubre el control`).toBe(true);
      }
    }
  });

  test('foco por teclado en una fila la pone en escena y el foco no queda bajo el escenario', async ({ page }, info) => {
    await page.goto(PAGINA);
    const boton = page.locator('.menu-row').nth(9).locator('.btn-add');
    await boton.focus();
    await expect(escenario(page)).toHaveAttribute('data-producto', 'Té Matcha Latte Frío');
    const bajoEscenario = await boton.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !(t && (el === t || el.contains(t)));
    });
    expect(bajoEscenario).toBe(false);
  });

  test('letrero de estación: línea F, título, Manizales y letra legible (AA)', async ({ page }) => {
    await page.goto(PAGINA);
    const est = page.locator('header.estacion');
    await expect(est.locator('h1')).toHaveText('Bebidas frías');
    await expect(est.locator('.estacion__linea')).toContainText('F');
    await expect(est).toContainText('Manizales');
    await expect(page.locator('.cat-hero')).toHaveCount(0);
    const ratio = await est.locator('.estacion__linea').evaluate((el) => {
      const lum = (rgb) => {
        const [r, g, b] = rgb.match(/[\d.]+/g).slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const s = getComputedStyle(el);
      const [a, b] = [lum(s.color), lum(s.backgroundColor)].sort((x, y) => y - x);
      return (a + 0.05) / (b + 0.05);
    });
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });
});

test.describe('movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });

  test('sin escenario: cada fila lleva su propia imagen', async ({ page }) => {
    await page.goto(PAGINA);
    await expect(page.locator('.vitrina__escenario')).toHaveCount(0);
    await expect(page.locator('.vitrina__estacion')).toHaveCount(0);
    const filas = page.locator('.menu-row');
    expect(await filas.count()).toBe(14);
    for (const fila of await filas.all()) {
      const img = fila.locator('img.menu-row__img');
      await expect(img).toHaveCount(1);
      await expect(img).toHaveAttribute('loading', 'lazy');
      await expect(img).toHaveAttribute('alt', /.+/);
    }
    await filas.nth(13).scrollIntoViewIfNeeded();
    await expect(filas.nth(13).locator('img.menu-row__img')).toBeVisible();
    await expect.poll(() => filas.nth(13).locator('img.menu-row__img').evaluate((i) => i.complete && i.naturalWidth > 0)).toBe(true);
  });
});
