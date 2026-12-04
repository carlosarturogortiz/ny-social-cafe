import { test, expect } from '@playwright/test';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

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
    // La tarjeta no hereda el encuadre de la pieza: cabe en el escenario con margen a la derecha y no está dentro de la pieza.
    expect(await tarjeta.evaluate((t) => !!t.closest('.vitrina__pieza'))).toBe(false);
    const geo = await page.evaluate(() => {
      const e = document.querySelector('.vitrina__escenario').getBoundingClientRect();
      const t = document.querySelector('.vitrina__tarjeta').getBoundingClientRect();
      return { derecha: e.right - t.right, izquierda: t.left - e.left, arriba: t.top - e.top, abajo: e.bottom - t.bottom, ancho: t.width / e.width };
    });
    expect(geo.derecha).toBeGreaterThanOrEqual(12);
    expect(geo.izquierda).toBeGreaterThanOrEqual(0);
    expect(geo.arriba).toBeGreaterThanOrEqual(0);
    expect(geo.abajo).toBeGreaterThanOrEqual(0);
    expect(geo.ancho).toBeLessThanOrEqual(0.96); // en móvil la tarjeta ocupa la franja entera (el rótulo se oculta)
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

// ── Las 5 cartas de bebidas ─────────────────────────────────────────────────────────────────────
const bebidas = JSON.parse(readFileSync(new URL('../tools/blender/bebidas.json', import.meta.url), 'utf8'));
const decodificar = (t) => t.replace(/&amp;/g, '&');
const RAIZ = fileURLToPath(new URL('../ny-workcafe/', import.meta.url));
const CARTAS = [
  { archivo: 'bebidas-frias.html', letra: 'F', clase: 'linea--frias', filas: 14 },
  { archivo: 'bebidas-calientes.html', letra: 'C', clase: 'linea--calientes', filas: 16 },
  { archivo: 'bebidas-saludables.html', letra: 'S', clase: 'linea--saludables', filas: 5 },
  { archivo: 'jugos-naturales.html', letra: 'J', clase: 'linea--jugos', filas: 6 },
  { archivo: 'sodas-saborizadas.html', letra: 'Z', clase: 'linea--sodas', filas: 3 },
];

for (const c of CARTAS) {
  test.describe(`bebidas: ${c.archivo}`, () => {
    test('letrero de estación, escenario con la primera fila y cada fila con su data-img (que existe en disco)', async ({ page }) => {
      const pedidos = [];
      page.on('response', (r) => { if (r.status() >= 400) pedidos.push(r.url()); });
      await page.goto(`/${c.archivo}`);
      await expect(page.locator('main')).toHaveClass(new RegExp(c.clase));
      await expect(page.locator('header.estacion .estacion__linea')).toHaveText(c.letra);
      await expect(page.locator('.cat-hero')).toHaveCount(0);
      const datos = await page.$$eval('.menu-row', (fs) => fs.map((f) => ({ producto: f.querySelector('.add').dataset.product, img: f.dataset.img, alt: f.dataset.imgAlt, propia: f.querySelector('img.menu-row__img') && f.querySelector('img.menu-row__img').getAttribute('src') })));
      expect(datos.length).toBe(c.filas);
      for (const d of datos) {
        const info = bebidas[decodificar(d.producto)];
        expect(info, `${d.producto} no está en bebidas.json`).toBeTruthy();
        expect(d.img, d.producto).toBe(`assets/img/carta/${info.slug}`);
        for (const w of [480, 800]) expect(existsSync(`${RAIZ}${d.img}-${w}.webp`), `${d.img}-${w}.webp`).toBe(true);
        expect(d.alt.length, d.producto).toBeGreaterThan(20);
        expect(d.propia, d.producto).toBe(`${d.img}-480.webp`);
      }
      const esc = page.locator('.vitrina__escenario');
      await expect(esc).toHaveAttribute('aria-hidden', 'true');
      await expect(esc).toHaveAttribute('data-producto', datos[0].producto.replace(/&amp;/g, '&'));
      await expect(page.locator('.vitrina__escenario img[fetchpriority="high"]')).toHaveCount(1);
      await expect(page.locator('.vitrina__escenario .vitrina__img').last()).toHaveAttribute('src', new RegExp(`${datos[0].img}-800\\.webp$`));
      await expect(page.locator('.vitrina__rotulo .linea-bullet')).toHaveText(c.letra);
      expect(await esc.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(236, 223, 204)');
      expect(pedidos).toEqual([]);
    });

    test('la última fila se pone en escena al llegar a ella y la estación de cada fila visible existe', async ({ page }) => {
      await page.goto(`/${c.archivo}`);
      const n = c.filas - 1;
      if (n >= 2) {
        await centrar(page, n);
        const ultimo = await page.locator('.menu-row').nth(n).locator('.add').getAttribute('data-product');
        await expect(page.locator('.vitrina__escenario')).toHaveAttribute('data-producto', decodificar(ultimo));
      }
      expect(await page.locator('.vitrina__estacion:visible').count()).toBe(c.filas);
    });

    test('sin movimiento: sin escenario y sin pedir su imagen; cada fila con la suya', async ({ browser }) => {
      const ctx = await browser.newContext({ reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      const pedidos = [];
      page.on('request', (r) => pedidos.push(r.url()));
      await page.goto(`/${c.archivo}`);
      await page.waitForLoadState('networkidle');
      await expect(page.locator('.vitrina__escenario')).toHaveCount(0);
      const primera = await page.locator('.menu-row').first().getAttribute('data-img');
      expect(pedidos.filter((u) => u.includes(`${primera}-800.webp`)), 'la imagen del escenario no debe pedirse').toEqual([]);
      await expect(page.locator('.menu-row').first().locator('img.menu-row__img')).toBeVisible();
      await ctx.close();
    });

    test('sin JavaScript: el escenario no se ve ni se pide su imagen', async ({ browser }) => {
      const ctx = await browser.newContext({ javaScriptEnabled: false });
      const page = await ctx.newPage();
      const pedidos = [];
      page.on('request', (r) => pedidos.push(r.url()));
      await page.goto(`/${c.archivo}`);
      await page.waitForLoadState('networkidle');
      const primera = await page.locator('.menu-row').first().getAttribute('data-img');
      expect(pedidos.filter((u) => u.includes(`${primera}-800.webp`))).toEqual([]);
      await expect(page.locator('.vitrina__escenario')).toBeHidden();
      await expect(page.locator('.menu-row').first().locator('img.menu-row__img')).toBeVisible();
      await ctx.close();
    });
  });
}

test('filtrar cambia entre grupos de la misma altura: el escenario pasa al primer producto del grupo (Jugos)', async ({ page }) => {
  await page.goto('/jugos-naturales.html');
  const esc = page.locator('.vitrina__escenario');
  const filtros = page.locator('[data-filter-group]');
  await filtros.getByRole('button', { name: 'Mora' }).click();
  await expect(esc).toHaveAttribute('data-producto', 'Jugo Mora en Leche');
  await expect(page.locator('.vitrina__escenario .vitrina__img').last()).toHaveAttribute('src', /jugo-mora-en-leche-/);
  expect(await page.locator('.vitrina__estacion:visible').count()).toBe(2);
  // Mora y Guanábana ocupan la misma altura: el observador de tamaño no se entera, el clic sí.
  await filtros.getByRole('button', { name: 'Guanábana' }).click();
  await expect(esc).toHaveAttribute('data-producto', 'Jugo Guanábana en Leche');
  await filtros.getByRole('button', { name: 'Maracuyá' }).click();
  await expect(esc).toHaveAttribute('data-producto', 'Jugo Maracuyá en Leche');
  await filtros.getByRole('button', { name: 'Todas' }).click();
  await expect(esc).toHaveAttribute('data-producto', 'Jugo Maracuyá en Leche');
  expect(await page.locator('.vitrina__estacion:visible').count()).toBe(6);
  // El rótulo dice la fruta (la fila solo dice "En leche").
  await expect(page.locator('.vitrina__rotulo .vitrina__nombre')).toHaveText('Maracuyá en leche');
});

// ── Las 3 cartas de comida: fotos de estudio donde las hay, tarjeta de estación donde no ────────────
const comida = JSON.parse(readFileSync(new URL('../tools/media/comida.json', import.meta.url), 'utf8'));
const COMIDAS = [
  { archivo: 'panaderia.html', letra: 'P', clase: 'linea--panaderia', filas: 17, primera: 'Dedo Queso y Bocadillo', precio: '$5.000' },
  { archivo: 'reposteria.html', letra: 'R', clase: 'linea--reposteria', filas: 11, primera: 'Torta RedVelvet', precio: '$8.000' },
  { archivo: 'brunch.html', letra: 'B', clase: 'linea--brunch', filas: 9, primera: 'Brunch Completo', precio: '$23.500' },
];

for (const c of COMIDAS) {
  test.describe(`comida: ${c.archivo}`, () => {
    test('letrero de estación; data-img solo en las filas con foto de estudio (y existe en disco); las demás, sin imagen', async ({ page }) => {
      const malas = [];
      page.on('response', (r) => { if (r.status() >= 400) malas.push(r.url()); });
      await page.goto(`/${c.archivo}`);
      await expect(page.locator('main')).toHaveClass(new RegExp(c.clase));
      await expect(page.locator('header.estacion .estacion__linea')).toHaveText(c.letra);
      await expect(page.locator('.cat-hero')).toHaveCount(0);
      const datos = await page.$$eval('.menu-row', (fs) => fs.map((f) => ({ producto: f.querySelector('.add').dataset.product, img: f.dataset.img, alt: f.dataset.imgAlt, propia: f.querySelector('img.menu-row__img') && f.querySelector('img.menu-row__img').getAttribute('src') })));
      expect(datos.length).toBe(c.filas);
      for (const d of datos) {
        const info = comida[decodificar(d.producto)];
        expect(info, `${d.producto} no está en comida.json`).toBeTruthy();
        if (info.estado === 'estudio') {
          expect(d.img, d.producto).toBe(`assets/img/carta/${info.slug}`);
          for (const w of [480, 800]) expect(existsSync(`${RAIZ}${d.img}-${w}.webp`), `${d.img}-${w}.webp`).toBe(true);
          expect(d.alt.length, d.producto).toBeGreaterThan(20);
          expect(d.propia, d.producto).toBe(`${d.img}-480.webp`);
        } else {
          expect(d.img, `${d.producto} no tiene foto de estudio`).toBeUndefined();
          expect(d.propia, d.producto).toBeNull();
        }
      }
      expect(malas).toEqual([]);
    });

    test('la tarjeta de estación de la primera fila ya está en el HTML, dice línea, grupo, nombre y precio, y cabe en el escenario', async ({ page }) => {
      // Sin el motor: lo que se ve al cargar ya es la tarjeta (nada que parpadee ni mueva el diseño).
      await page.route('**/assets/js/vitrina.js', (r) => r.abort());
      await page.goto(`/${c.archivo}`);
      const estatica = await page.locator('.vitrina__escenario .vitrina__tarjeta').innerText();
      await page.unroute('**/assets/js/vitrina.js');
      await page.goto(`/${c.archivo}`);
      const esc = page.locator('.vitrina__escenario');
      await expect(esc).toHaveAttribute('data-producto', c.primera);
      const tarjeta = page.locator('.vitrina__tarjeta');
      await expect(tarjeta).toHaveCount(1);
      await expect(tarjeta).toBeVisible();
      await expect(tarjeta.locator('.linea-bullet')).toHaveText(c.letra);
      await expect(tarjeta).toContainText(c.primera);
      await expect(tarjeta).toContainText(c.precio);
      expect(await tarjeta.innerText()).toBe(estatica); // el motor la adopta sin cambiarla
      await expect(page.locator('.vitrina__escenario .vitrina__img')).toHaveCount(0);
      await expect(page.locator('.vitrina__escenario .vitrina__rotulo')).toBeHidden(); // la tarjeta ya dice línea y nombre
      const geo = await page.evaluate(() => {
        const e = document.querySelector('.vitrina__escenario').getBoundingClientRect();
        const t = document.querySelector('.vitrina__tarjeta').getBoundingClientRect();
        return { derecha: e.right - t.right, izquierda: t.left - e.left, arriba: t.top - e.top, abajo: e.bottom - t.bottom, ancho: t.width / e.width, dentro: !!document.querySelector('.vitrina__tarjeta').closest('.vitrina__pieza') };
      });
      expect(geo.dentro).toBe(false);
      for (const lado of ['derecha', 'izquierda', 'arriba', 'abajo']) expect(geo[lado], lado).toBeGreaterThanOrEqual(8);
      expect(geo.ancho).toBeLessThanOrEqual(0.96);
    });

    test('móvil bajo (390×667): la tarjeta, aun con descripción larga, cabe entera en la franja', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 667 });
      await page.goto(`/${c.archivo}`);
      const geo = await page.evaluate(() => {
        const e = document.querySelector('.vitrina__escenario').getBoundingClientRect();
        const t = document.querySelector('.vitrina__tarjeta').getBoundingClientRect();
        return { arriba: t.top - e.top, abajo: e.bottom - t.bottom };
      });
      expect(geo.arriba).toBeGreaterThanOrEqual(0);
      expect(geo.abajo).toBeGreaterThanOrEqual(0);
    });

    test('al bajar, una fila con foto pone su imagen en el escenario y una sin foto, su tarjeta (ninguna imagen se pide dos veces)', async ({ page }) => {
      const pedidos = [];
      page.on('request', (r) => { if (/\/assets\/img\/carta\//.test(r.url())) pedidos.push(r.url()); });
      await page.goto(`/${c.archivo}`);
      const filas = await page.$$eval('.menu-row', (fs) => fs.map((f) => ({ producto: f.querySelector('.add').dataset.product, img: f.dataset.img || null })));
      const conFoto = filas.findIndex((f, i) => i >= 2 && f.img); // desde la tercera: la primera y la segunda no se pueden centrar arriba del todo
      if (conFoto >= 0) {
        await centrar(page, conFoto);
        await expect(escenario(page)).toHaveAttribute('data-producto', decodificar(filas[conFoto].producto));
        await expect(imagenActual(page)).toHaveAttribute('src', new RegExp(`${filas[conFoto].img}-800\\.webp$`));
        await expect(page.locator('.vitrina__tarjeta')).toHaveCount(0);
      }
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await expect(escenario(page)).toHaveAttribute('data-producto', c.primera);
      await expect(page.locator('.vitrina__tarjeta')).toHaveCount(1);
      await centrar(page, filas.length - 1);
      await expect(escenario(page)).toHaveAttribute('data-producto', decodificar(filas[filas.length - 1].producto));
      expect(await page.locator('.vitrina__estacion:visible').count()).toBe(c.filas);
      const cuenta = {};
      for (const u of pedidos) cuenta[u] = (cuenta[u] || 0) + 1;
      expect(Object.values(cuenta).filter((n) => n > 1), JSON.stringify(cuenta)).toEqual([]);
    });

    test('sin movimiento y sin JavaScript: sin escenario; cada fila con foto, la suya', async ({ browser }) => {
      for (const opciones of [{ reducedMotion: 'reduce' }, { javaScriptEnabled: false }]) {
        const ctx = await browser.newContext(opciones);
        const page = await ctx.newPage();
        await page.goto(`/${c.archivo}`);
        await page.waitForLoadState('networkidle');
        if (opciones.reducedMotion) await expect(page.locator('.vitrina__escenario')).toHaveCount(0);
        else await expect(page.locator('.vitrina__escenario')).toBeHidden();
        for (const fila of (await page.locator('.menu-row[data-img]').all()).slice(0, 2)) {
          await fila.scrollIntoViewIfNeeded();
          await expect(fila.locator('img.menu-row__img')).toBeVisible();
        }
        await ctx.close();
      }
    });
  });
}

// ── Encuadre propio de una pieza (data-encuadre) ────────────────────────────────────────────────
test('data-encuadre: el escenario estático ya trae el encuadre y el rótulo de la primera fila (sin salto al cargar) y cada fila lo cambia', async ({ page }) => {
  const aj = () => page.locator('.vitrina__pieza').evaluate((el) => getComputedStyle(el).getPropertyValue('--ajuste').trim());
  const escalaDibujada = () => page.locator('.vitrina__pieza').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
  // 1) Solo el HTML (sin el motor): la primera fila de Calientes (Bebida de 24 oz, data-encuadre 0,8) ya está encuadrada y rotulada.
  await page.route('**/assets/js/vitrina.js', (r) => r.abort());
  await page.goto('/bebidas-calientes.html');
  expect(await aj()).toBe('0.8');
  const rotuloEstatico = await page.locator('.vitrina__rotulo .vitrina__nombre').innerText();
  await page.unroute('**/assets/js/vitrina.js');
  // 2) Con el motor: la misma fila sigue con 0,8 y el mismo rótulo; otra fila sin data-encuadre vuelve a 1 (la pieza se dibuja más grande).
  await page.goto('/bebidas-calientes.html');
  await expect(escenario(page)).toHaveAttribute('data-producto', /Bebida XL 24oz/);
  expect(await aj()).toBe('0.8');
  expect(await page.locator('.vitrina__rotulo .vitrina__nombre').innerText()).toBe(rotuloEstatico);
  const conEncuadre = await escalaDibujada();
  await centrar(page, 1);
  await expect(escenario(page)).toHaveAttribute('data-producto', 'Espresso');
  await expect.poll(aj).toBe('1');
  await expect.poll(escalaDibujada).toBeGreaterThan(conEncuadre * 1.2);
  // 3) Las páginas de comida: el encuadre de la fila llega a la pieza.
  await page.goto('/panaderia.html');
  const i = await page.$$eval('.menu-row', (fs) => fs.findIndex((f) => f.dataset.encuadre));
  expect(i).toBeGreaterThan(-1);
  await centrar(page, i);
  await expect.poll(aj).toBe(await page.locator('.menu-row').nth(i).getAttribute('data-encuadre'));
});

// ── Letrero de estación en tablet: el título no pisa el texto ───────────────────────────────────
test('tablet (820 px): en el letrero de estación el título (h1) termina antes de que empiece el texto, sin desbordar la página', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  for (const archivo of ['sodas-saborizadas.html', 'bebidas-saludables.html', 'brunch.html', 'reposteria.html', 'panaderia.html']) {
    await page.goto(`/${archivo}`);
    const g = await page.evaluate(() => {
      const h1 = document.querySelector('.estacion h1').getBoundingClientRect();
      const lede = document.querySelector('.estacion .lede').getBoundingClientRect();
      return { h1: h1.right, lede: lede.left, ancho: document.documentElement.scrollWidth };
    });
    expect(g.h1, archivo).toBeLessThanOrEqual(g.lede);
    expect(g.ancho, archivo).toBeLessThanOrEqual(820);
  }
});

// ── Sin salto al cargar: lo que pinta el HTML estático es lo que deja el motor ──────────────────
for (const pagina of ['bebidas-calientes', 'bebidas-frias', 'bebidas-saludables', 'jugos-naturales', 'sodas-saborizadas', 'brunch', 'reposteria', 'panaderia']) {
  test(`${pagina}: la pieza y el rótulo de talla del primer pintado no cambian al arrancar el motor`, async ({ page }) => {
    const medir = () => page.evaluate(() => ({
      transform: getComputedStyle(document.querySelector('.vitrina__pieza')).transform,
      talla: document.querySelector('.vitrina__talla').textContent,
    }));
    await page.route('**/assets/js/vitrina.js', (r) => r.abort());
    await page.goto(`/${pagina}.html`);
    await page.waitForTimeout(700); // que termine cualquier transición
    const estatico = await medir();
    await page.unroute('**/assets/js/vitrina.js');
    await page.goto(`/${pagina}.html`);
    await expect(escenario(page)).toHaveAttribute('data-talla', /^[PMG]?$/);
    // Sin esperar: la transición de 0,55 s no puede haber cambiado nada si el valor no cambia.
    const antes = await medir();
    await page.waitForTimeout(900);
    const despues = await medir();
    expect(antes.transform, 'transform en el primer instante').toBe(estatico.transform);
    expect(despues.transform, 'transform tras iniciar').toBe(estatico.transform);
    expect(despues.talla, 'rótulo de talla').toBe(estatico.talla);
  });
}
