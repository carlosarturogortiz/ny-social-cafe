import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { mensajeWhatsApp } from './paginas.js';

// carta.html (2026-12-14): "Carta" del header ya no despliega un menú, lleva a esta página. Letrero de estación
// "La carta" sobre el Empire State en tono café, "Recomendados de la casa" (carrusel con los .add estándar, los mismos
// datos que su carta) y "Nuestra carta" (las ocho secciones con su línea).

const RECOMENDADOS = [
  ['Parfait', 'brunch.html'],
  ['Brunch Completo', 'brunch.html'],
  ['Frappé de Café', 'bebidas-frias.html'],
  ['Latte Frío', 'bebidas-frias.html'],
  ['Tostadas con Guacamole y Huevo', 'brunch.html'],
  ['Croissant Jamón y Queso', 'panaderia.html'],
  ['Chai Latte', 'bebidas-calientes.html'],
];

const SECCIONES = [
  ['bebidas-calientes.html', 'Bebidas calientes', 'C', 'calientes'],
  ['bebidas-frias.html', 'Bebidas frías', 'F', 'frias'],
  ['bebidas-saludables.html', 'Bebidas saludables', 'S', 'saludables'],
  ['jugos-naturales.html', 'Jugos naturales', 'J', 'jugos'],
  ['sodas-saborizadas.html', 'Sodas saborizadas', 'Z', 'sodas'],
  ['panaderia.html', 'Panadería', 'P', 'panaderia'],
  ['reposteria.html', 'Repostería', 'R', 'reposteria'],
  ['brunch.html', 'Brunch', 'B', 'brunch'],
];

const TAB = (browserName) => (browserName === 'webkit' ? 'Alt+Tab' : 'Tab');

test('estructura, SEO y sitemap', async ({ page, request }) => {
  const resp = await page.goto('/carta.html');
  expect(resp.status()).toBe(200);
  await expect(page).toHaveTitle(/^La carta \| NY Workcafe/);
  const meta = await page.evaluate(() => ({
    desc: document.querySelector('meta[name="description"]')?.content ?? '',
    canonical: document.querySelector('link[rel="canonical"]')?.href,
    ogUrl: document.querySelector('meta[property="og:url"]')?.content,
    ogTitle: document.querySelector('meta[property="og:title"]')?.content,
    jsonld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent)['@type']),
    h1: [...document.querySelectorAll('h1')].map((h) => h.textContent.trim()),
    lang: document.documentElement.lang,
  }));
  expect(meta.desc.length).toBeGreaterThan(80);
  expect(meta.desc.length).toBeLessThanOrEqual(200);
  expect(meta.canonical).toBe('https://nyworkcafe.com/carta.html');
  expect(meta.ogUrl).toBe('https://nyworkcafe.com/carta.html');
  expect(meta.ogTitle).toContain('La carta');
  expect(meta.jsonld).toEqual(['CafeOrCoffeeShop']);
  expect(meta.h1).toEqual(['La carta']);
  expect(meta.lang).toBe('es');
  const xml = await (await request.get('/sitemap.xml')).text();
  expect(xml).toContain('<loc>https://nyworkcafe.com/carta.html</loc>');

  // Letrero de estación: "La carta" en la Didone, Manizales, la foto de Nueva York decorativa y prioritaria. Sin la fila
  // de letras de colores ni la franja multicolor de abajo (el dueño, 2026-12-14).
  const est = page.locator('main > header.estacion.estacion--carta');
  await expect(est).toHaveCount(1);
  await expect(est.locator('.estacion__ciudad')).toHaveText('Manizales');
  await expect(est.locator('.linea-bullet, .estacion__lineas')).toHaveCount(0);
  expect(await est.evaluate((e) => getComputedStyle(e, '::after').content)).toBe('none');
  expect(await est.locator('h1').evaluate((h) => getComputedStyle(h).fontFamily)).toMatch(/^"?Bodoni Moda NYW/);
  const foto = est.locator('.estacion__foto img');
  await expect(foto).toHaveAttribute('alt', '');
  await expect(foto).toHaveAttribute('fetchpriority', 'high');
  expect(await foto.getAttribute('loading')).toBeNull();
  expect(await foto.getAttribute('src')).toMatch(/^assets\/img\/ny\/empire-\d+\.webp$/);
  await expect.poll(() => foto.evaluate((i) => i.complete && i.naturalWidth > 0)).toBe(true);

  // Orden de la página: letrero, recomendados, nuestra carta, cierre con WhatsApp.
  expect(await page.$$eval('main > *', (els) => els.map((e) => e.getAttribute('aria-labelledby')))).toEqual(['carta-title', 'recomendados-title', 'lineas-title', 'cta-title']);
  await expect(page.locator('#recomendados-title')).toHaveText('Recomendados de la casa');
  await expect(page.locator('#recomendados-title + .lede')).toHaveText('Si es tu primera vez, empieza por aquí.');
  await expect(page.locator('#lineas-title')).toHaveText('Nuestra carta');
  await expect(page.locator('main a[href^="https://wa.me/573102017139"]')).toHaveCount(1);
  await expect(page.locator('main [data-open-cart]')).toHaveCount(1);
});

test('recomendados: los 7 del dueño, en su orden, con sello, foto o tarjeta de estación', async ({ page }) => {
  await page.goto('/carta.html');
  const tarjetas = page.locator('#recomendados-lista > li.recomendado');
  await expect(tarjetas).toHaveCount(RECOMENDADOS.length);
  expect(await tarjetas.locator('.recomendado__nombre').allTextContents()).toEqual(RECOMENDADOS.map((r) => r[0]));
  expect(await tarjetas.evaluateAll((ls) => ls.map((l) => l.dataset.pagina))).toEqual(RECOMENDADOS.map((r) => r[1]));
  // La lista vive en un solo sitio: el bloque JSON de la página; lo pintado es exactamente eso.
  const datos = await page.evaluate(() => JSON.parse(document.getElementById('recomendados-datos').textContent));
  expect(datos.map((d) => [d.nombre || d.producto, d.pagina])).toEqual(RECOMENDADOS);
  for (let i = 0; i < RECOMENDADOS.length; i++) {
    const t = tarjetas.nth(i);
    await expect(t.locator('.recomendado__sello'), RECOMENDADOS[i][0]).toHaveText('Recomendado');
    await expect(t.locator('.recomendado__sello use')).toHaveAttribute('href', '#star');
    await expect(t.locator('.add')).toHaveCount(1);
    await expect(t.locator('.add .btn-add')).toHaveAccessibleName(/^Agregar /);
    const img = t.locator('.recomendado__media img');
    if (datos[i].foto) {
      await expect(img).toHaveClass(/recomendado__foto/);
      await expect(img).toHaveAttribute('src', `${datos[i].foto}-640.webp`);
      await expect(img).toHaveAttribute('srcset', [640, 960, 1280, 1920].map((w) => `${datos[i].foto}-${w}.webp ${w}w`).join(', '));
      expect((await img.getAttribute('alt')).length, RECOMENDADOS[i][0]).toBeGreaterThan(10);
      for (const w of [640, 960, 1280, 1920]) expect(() => readFileSync(new URL(`../ny-workcafe/${datos[i].foto}-${w}.webp`, import.meta.url))).not.toThrow();
      await expect.poll(() => img.evaluate((e) => e.complete && e.naturalWidth > 0), { message: RECOMENDADOS[i][0] }).toBe(true);
    } else if (datos[i].img) {
      await expect(img).toHaveAttribute('src', `${datos[i].img}-480.webp`);
      await expect(img).toHaveAttribute('srcset', `${datos[i].img}-480.webp 480w, ${datos[i].img}-800.webp 800w`);
      expect((await img.getAttribute('alt')).length, RECOMENDADOS[i][0]).toBeGreaterThan(10);
      for (const w of [480, 800]) expect(() => readFileSync(new URL(`../ny-workcafe/${datos[i].img}-${w}.webp`, import.meta.url))).not.toThrow();
    } else {
      await expect(img).toHaveCount(0);
      await expect(t.locator('.recomendado__tarjeta .recomendado__tarjeta-nombre')).toHaveText(RECOMENDADOS[i][0]);
    }
  }
  // Brunch Completo no tiene render de la carta: lleva la foto real del local (pedido del dueño, 2026-12-14).
  await expect(tarjetas.nth(1).locator('.recomendado__media--foto img.recomendado__foto')).toHaveCount(1);
  // Perezosas salvo las que se ven al cargar (4 en escritorio, 1 en móvil).
  const ancho = page.viewportSize().width;
  const eager = await tarjetas.locator('img').evaluateAll((is) => is.map((i) => i.getAttribute('loading') !== 'lazy'));
  const visibles = ancho >= 768 ? 4 : 1;
  const conFoto = datos.map((d, i) => [d, i]).filter(([d]) => d.img || d.foto).map(([, i]) => i);
  expect(eager).toEqual(conFoto.map((i) => i < visibles));
});

test('recomendados: mismos .add (data-product, data-sizes/data-price), nombre, descripción y foto que en su carta', async ({ page }) => {
  await page.goto('/carta.html');
  const enCarta = await page.$$eval('#recomendados-lista > li', (ls) => ls.map((l) => {
    const add = l.querySelector('.add');
    const img = l.querySelector('.recomendado__media img');
    return {
      pagina: l.dataset.pagina,
      producto: add.dataset.product,
      sizes: add.dataset.sizes ? JSON.parse(add.dataset.sizes) : null,
      price: add.dataset.price ?? null,
      nombre: l.querySelector('.recomendado__nombre').textContent.trim(),
      desc: l.querySelector('.recomendado__desc')?.textContent.trim() ?? null,
      // La foto real (recomendado__foto) no es la imagen de la fila de la carta: no entra en la comparación.
      img: img && !img.classList.contains('recomendado__foto') ? img.getAttribute('src').replace(/-480\.webp$/, '') : null,
      alt: img && !img.classList.contains('recomendado__foto') ? img.getAttribute('alt') : null,
    };
  }));
  for (const r of enCarta) {
    await page.goto(`/${r.pagina}`);
    const fila = await page.evaluate((producto) => {
      const add = [...document.querySelectorAll('.menu-row .add')].find((a) => a.dataset.product === producto);
      if (!add) return null;
      const row = add.closest('.menu-row');
      return {
        sizes: add.dataset.sizes ? JSON.parse(add.dataset.sizes) : null,
        price: add.dataset.price ?? null,
        nombre: row.querySelector('.menu-row__name').textContent.trim(),
        desc: row.querySelector('.menu-row__desc')?.textContent.trim() ?? null,
        img: row.dataset.img ?? null,
        alt: row.dataset.imgAlt ?? null,
      };
    }, r.producto);
    expect(fila, `${r.producto} está en ${r.pagina}`).not.toBeNull();
    const { pagina, producto, ...propio } = r;
    expect(propio, `${producto} (${pagina})`).toEqual(fila);
  }
});

test('agregar desde un recomendado: misma línea del carrito que en su carta', async ({ page }) => {
  await page.goto('/carta.html');
  await page.evaluate(() => localStorage.removeItem('nyw_cart'));
  await page.reload();
  const latte = page.locator('#recomendados-lista .add[data-product="Latte Frío"]');
  await latte.getByRole('radio', { name: /tamaño M/ }).click();
  await expect(latte.locator('[data-price-out]')).toHaveText('$8.500');
  await latte.locator('.btn-add').click();
  const parfait = page.locator('#recomendados-lista .add[data-product="Parfait"]');
  await parfait.locator('.btn-add').click();
  await expect(page.locator('#cart-badge')).toHaveText('2');
  const carrito = await page.evaluate(() => JSON.parse(localStorage.getItem('nyw_cart')));
  expect(carrito.map((i) => [i.name, i.price, i.qty])).toEqual([['Latte Frío (M)', 8500, 1], ['Parfait', 11000, 1]]);
  const mensaje = await mensajeWhatsApp(page);
  expect(mensaje).toContain('Latte Frío (M)');
  expect(mensaje).toContain('Parfait');
  // Lo mismo agregado desde bebidas-frias.html da la misma línea.
  await page.evaluate(() => localStorage.removeItem('nyw_cart'));
  await page.goto('/bebidas-frias.html');
  const enMenu = page.locator('.menu-row .add[data-product="Latte Frío"]');
  await enMenu.getByRole('radio', { name: /tamaño M/ }).click();
  await enMenu.locator('.btn-add').click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('nyw_cart')).map((i) => [i.name, i.price]))).toEqual([['Latte Frío (M)', 8500]]);
});

test('carrusel: botones, teclado y rueda horizontal', async ({ page }) => {
  await page.goto('/carta.html', { waitUntil: 'load' });
  await page.evaluate(() => window.NYWMotion && NYWMotion.ready);
  const pista = page.locator('#recomendados-lista');
  const [ant, sig] = [page.locator('[data-carrusel="-1"]'), page.locator('[data-carrusel="1"]')];
  await pista.scrollIntoViewIfNeeded();
  const x = () => pista.evaluate((p) => p.scrollLeft);
  const est = () => page.evaluate(() => NYWCarrusel.estado());
  expect((await est()).max, 'hay más tarjetas que ancho').toBeGreaterThan(0);
  await expect(ant).toHaveAttribute('aria-disabled', 'true');
  await expect(sig).toHaveAttribute('aria-disabled', 'false');
  await expect(sig).toHaveAccessibleName('Más recomendados');
  await expect(ant).toHaveAccessibleName('Recomendados anteriores');
  await expect(sig).toHaveAttribute('aria-controls', 'recomendados-lista');

  // Siguiente: avanza una tarjeta (encajada) y el anterior se activa.
  const { paso } = await est();
  await sig.click();
  await expect.poll(x).toBeGreaterThan(paso * 0.9);
  await expect.poll(x).toBeLessThan(paso * 1.1);
  await expect(ant).toHaveAttribute('aria-disabled', 'false');
  await ant.click();
  await expect.poll(x).toBe(0);
  await expect(ant).toHaveAttribute('aria-disabled', 'true');

  // Con el teclado: los botones se activan con Enter; con el foco en la pista, flechas, Inicio y Fin.
  await sig.focus();
  await page.keyboard.press('Enter');
  await expect.poll(x).toBeGreaterThan(paso * 0.9);
  await pista.focus();
  await page.keyboard.press('End');
  await expect.poll(x).toBeGreaterThanOrEqual((await est()).max - 2);
  await expect(sig).toHaveAttribute('aria-disabled', 'true');
  // En el extremo el botón sigue enfocable (aria-disabled, no disabled) y no hace nada.
  await sig.focus();
  await page.keyboard.press('Enter');
  await expect(sig).toBeFocused();
  await pista.focus();
  await page.keyboard.press('Home');
  await expect.poll(x).toBe(0);
  await page.keyboard.press('ArrowRight');
  await expect.poll(x).toBeGreaterThan(paso * 0.9);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(x).toBe(0);

  // Las flechas dentro de un selector de tamaño siguen siendo del selector (no mueven el carrusel).
  // (el foco en una talla deja su tarjeta entera a la vista; luego la flecha cambia la talla y no mueve la pista)
  const radio = page.locator('#recomendados-lista .add[data-product="Frappé de Café"] [role="radio"][aria-checked="true"]');
  await radio.focus();
  const quieta = async () => { let a = await x(); for (;;) { await page.waitForTimeout(250); const b = await x(); if (Math.abs(b - a) < 1) return b; a = b; } };
  const antes = await quieta();
  await expect(radio).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#recomendados-lista .add[data-product="Frappé de Café"] [role="radio"][aria-checked="true"]')).toHaveText('M');
  expect(Math.abs((await quieta()) - antes)).toBeLessThan(2);

  // Rueda/trackpad horizontal sobre la pista (con Lenis en escritorio): se desliza.
  await pista.evaluate((p) => p.scrollTo({ left: 0, behavior: 'instant' }));
  await expect.poll(x).toBe(0);
  const caja = await pista.boundingBox();
  await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
  await page.mouse.wheel(400, 0);
  await expect.poll(x).toBeGreaterThan(50);
});

test('carrusel: con Tab se llega a la última tarjeta y queda a la vista', async ({ page, browserName }) => {
  await page.goto('/carta.html');
  const ultimo = page.locator('#recomendados-lista > li').last().locator('.btn-add');
  // Desde el botón "Agregar" de la penúltima tarjeta, Tab llega al selector de la última y luego a su "Agregar".
  await page.locator('#recomendados-lista > li').nth(-2).locator('.btn-add').focus();
  for (let i = 0; i < 4 && !(await ultimo.evaluate((b) => b === document.activeElement)); i++) await page.keyboard.press(TAB(browserName));
  await expect(ultimo).toBeFocused();
  await expect(ultimo).toBeInViewport({ ratio: 1 });
  const dentro = await ultimo.evaluate((b) => {
    const p = document.getElementById('recomendados-lista').getBoundingClientRect();
    const r = b.getBoundingClientRect();
    return r.left >= p.left - 1 && r.right <= p.right + 1;
  });
  expect(dentro, 'el control enfocado no queda cortado por la pista').toBe(true);
});

test('nuestra carta: ocho secciones con su línea, su foto y su enlace', async ({ page }) => {
  await page.goto('/carta.html');
  const enlaces = page.locator('.lineas__grid a.linea-card');
  await expect(enlaces).toHaveCount(8);
  for (const [i, [href, nombre, letra, linea]] of SECCIONES.entries()) {
    const a = enlaces.nth(i);
    await expect(a).toHaveAttribute('href', href);
    await expect(a).toHaveAccessibleName(nombre);
    await expect(a).toHaveClass(new RegExp(`\\blinea--${linea}\\b`));
    await expect(a.locator('.linea-bullet')).toHaveText(letra);
    await expect(a.locator('.linea-bullet')).toHaveAttribute('aria-hidden', 'true');
    // Los colores de la línea (metro.css): el trazo en el borde, el relleno y la letra en el círculo.
    const [borde, circulo, letra2, metro, fondo, tinta] = await a.evaluate((el) => {
      const b = el.querySelector('.linea-bullet');
      const prueba = document.createElement('i');
      el.append(prueba);
      const color = (v) => { prueba.style.color = v; return getComputedStyle(prueba).color; };
      const cs = getComputedStyle(el);
      const r = [cs.borderTopColor, getComputedStyle(b).backgroundColor, getComputedStyle(b).color,
        color(cs.getPropertyValue('--metro')), color(cs.getPropertyValue('--metro-fondo')), color(cs.getPropertyValue('--metro-letra'))];
      prueba.remove();
      return r;
    });
    expect(borde, href).toBe(metro);
    expect(circulo, href).toBe(fondo);
    expect(letra2, href).toBe(tinta);
    expect(borde, href).not.toBe('rgba(0, 0, 0, 0)');
    const img = a.locator('img');
    await expect(img).toHaveAttribute('loading', 'lazy');
    await expect(img).toHaveAttribute('alt', '');
    // La misma letra que el letrero de esa carta.
    const html = readFileSync(new URL(`../ny-workcafe/${href}`, import.meta.url), 'utf8');
    expect(html, href).toContain(`<main id="main-content" class="linea--${linea}">`);
    expect(html, href).toMatch(new RegExp(`class="estacion__linea" aria-hidden="true">${letra}<`));
  }
  await enlaces.nth(7).click();
  await expect(page).toHaveURL(/\/brunch\.html$/);
});

test('enlaces a la carta: header, pie, CTA de la home y vuelta desde las 8 cartas', async ({ page }, info) => {
  await page.goto('/carta.html');
  await expect(page.locator('#site-header a[href="carta.html"], #mobile-nav a[href="carta.html"]')).toHaveCount(2);
  for (const a of await page.locator('#site-header a[href="carta.html"], #mobile-nav a[href="carta.html"]').all()) await expect(a).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.site-footer a[href="carta.html"]')).toHaveText('Toda la carta');
  await page.goto('/index.html');
  await expect(page.locator('#banner-1 .btn--primary')).toHaveAttribute('href', 'carta.html');
  await expect(page.locator('#carta')).toHaveCount(1); // la sección "La carta" de la home sigue
  for (const [href] of SECCIONES) {
    const html = readFileSync(new URL(`../ny-workcafe/${href}`, import.meta.url), 'utf8');
    expect(html, href).not.toContain('index.html#carta');
    expect(html, href).toMatch(/class="cat-hero__volver link-u" href="carta\.html"/);
  }
  if (info.project.name === 'movil') return;
  await page.goto('/panaderia.html');
  await page.locator('.cat-hero__volver').click();
  await expect(page).toHaveURL(/\/carta\.html$/);
});

test('sin desbordamiento horizontal a 390 y 1440', async ({ page }) => {
  for (const [width, height] of [[390, 844], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/carta.html', { waitUntil: 'load' });
    const r = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, vista: window.innerWidth }));
    expect(r.ancho, `${width}`).toBeLessThanOrEqual(r.vista);
  }
});

// AA: los textos del letrero contra el píxel más claro que queda detrás (textos ocultos, captura de su caja, como en
// home.spec.js); los de las tarjetas contra su fondo (colores planos).
test('contraste AA del letrero sobre la foto y de las tarjetas', async ({ page }) => {
  await page.goto('/carta.html', { waitUntil: 'load' });
  const foto = page.locator('.estacion__foto img');
  await expect.poll(() => foto.evaluate((e) => e.complete && e.naturalWidth > 0)).toBe(true);
  await foto.evaluate((e) => e.decode());
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900); // fin de la entrada (data-reveal)
  for (const sel of ['#carta-title', '.estacion--carta .estacion__ciudad', '.estacion--carta .lede', '.estacion--carta .meta']) {
    const el = page.locator(sel);
    const est = await el.evaluate((e) => { const c = getComputedStyle(e); return { c: c.color.match(/[\d.]+/g).map(Number), px: parseFloat(c.fontSize), peso: +c.fontWeight }; });
    const caja = await el.boundingBox();
    const tapa = await page.addStyleTag({ content: `${sel}, ${sel} * { color: transparent !important; }` });
    const png = (await page.screenshot({ clip: caja, animations: 'disabled' })).toString('base64');
    await tapa.evaluate((e) => e.remove());
    const peor = await page.evaluate(async ([b64, c]) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + b64;
      await img.decode();
      const cv = document.createElement('canvas');
      cv.width = img.width; cv.height = img.height;
      const x = cv.getContext('2d');
      x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, cv.width, cv.height).data;
      const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const L = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      const a = c.length > 3 ? c[3] : 1;
      let m = 99;
      for (let i = 0; i < d.length; i += 4) {
        const fg = [0, 1, 2].map((k) => c[k] * a + d[i + k] * (1 - a));
        const l1 = L(...fg), l2 = L(d[i], d[i + 1], d[i + 2]);
        m = Math.min(m, (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05));
      }
      return m;
    }, [png, est.c]);
    const grande = est.px >= 24 || (est.px >= 18.66 && est.peso >= 700);
    expect(peor, `${sel} (${est.px}px)`).toBeGreaterThanOrEqual(grande ? 3 : 4.5);
  }

  // Tarjetas: color del texto contra el primer fondo opaco de sus antepasados.
  const pares = await page.evaluate(() => {
    const sels = ['.recomendado__sello', '.recomendado__linea', '.recomendado__nombre', '.recomendado__desc', '.recomendado .add__price',
      '.recomendado .btn-add', '.recomendado__kicker', '.recomendado__tarjeta-nombre', '.linea-card__nombre', '#recomendados-title + .lede', '#lineas-title + .lede'];
    const rgba = (s) => s.match(/[\d.]+/g).map(Number);
    const fondo = (el) => {
      for (let e = el; e; e = e.parentElement) {
        const c = rgba(getComputedStyle(e).backgroundColor);
        if ((c[3] ?? 1) > 0.99) return c;
      }
      return [255, 255, 255];
    };
    return sels.flatMap((s) => [...document.querySelectorAll(s)].map((el) => {
      const cs = getComputedStyle(el);
      return { s, c: rgba(cs.color), f: fondo(el), px: parseFloat(cs.fontSize), peso: +cs.fontWeight };
    }));
  });
  expect(pares.length).toBeGreaterThan(20);
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  for (const { s, c, f, px, peso } of pares) {
    const a = c[3] ?? 1;
    const fg = [0, 1, 2].map((k) => c[k] * a + f[k] * (1 - a));
    const [l1, l2] = [L(fg), L(f)];
    const razon = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    const grande = px >= 24 || (px >= 18.66 && peso >= 700);
    expect(razon, `${s} ${c} sobre ${f}`).toBeGreaterThanOrEqual(grande ? 3 : 4.5);
  }
});

test('nuestra carta: las ocho líneas en la paleta de la casa, cada círculo con una combinación propia y letra AA', async ({ page }) => {
  await page.goto('/carta.html');
  const circulos = await page.$$eval('.lineas__grid .linea-bullet', (els) => els.map((b) => {
    const s = getComputedStyle(b);
    return { letra: b.textContent.trim(), fondo: s.backgroundColor, color: s.color, aro: s.boxShadow };
  }));
  expect(circulos).toHaveLength(8);
  // Ninguna se repite: el relleno, la letra y el aro identifican la sección junto con su letra.
  expect(new Set(circulos.map((c) => `${c.fondo}|${c.color}|${c.aro}`)).size).toBe(8);
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = (c) => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); };
  for (const c of circulos) {
    const [a, b] = [L(c.color), L(c.fondo)].sort((x, y) => y - x);
    expect((a + 0.05) / (b + 0.05), c.letra).toBeGreaterThanOrEqual(4.5);
  }
});

// "Cuando pase el cursor, la imagen haga un leve zoom del producto": solo transform, dentro de su caja.
const escala = (img) => img.evaluate((i) => { const t = getComputedStyle(i).transform; return t === 'none' ? 1 : new DOMMatrix(t).a; });

test('recomendados y secciones: la foto se acerca un poco al pasar el cursor, sin mover la tarjeta', async ({ page }, info) => {
  test.skip(info.project.name !== 'escritorio' && info.project.name !== 'webkit', 'hover con ratón: escritorio');
  await page.goto('/carta.html');
  const tarjeta = page.locator('.recomendado').first();
  const img = tarjeta.locator('.recomendado__media img');
  await tarjeta.scrollIntoViewIfNeeded();
  await expect.poll(() => img.evaluate((i) => i.complete && i.naturalWidth > 0)).toBe(true);
  const antes = await tarjeta.boundingBox();
  const media = await tarjeta.locator('.recomendado__media').boundingBox();
  expect(await escala(img)).toBe(1);
  await tarjeta.hover();
  await expect.poll(() => escala(img)).toBeGreaterThanOrEqual(1.05);
  expect(await escala(img)).toBeLessThanOrEqual(1.08);
  expect(await tarjeta.boundingBox()).toEqual(antes);
  expect(await tarjeta.locator('.recomendado__media').boundingBox()).toEqual(media);
  expect(await tarjeta.locator('.recomendado__media').evaluate((m) => getComputedStyle(m).overflow)).toBe('hidden');
  expect(await img.evaluate((i) => getComputedStyle(i).transitionProperty)).toBe('transform');
  // Al salir, vuelve.
  await page.mouse.move(2, 2);
  await expect.poll(() => escala(img)).toBe(1);

  const seccion = page.locator('.lineas__grid a.linea-card').first();
  await seccion.scrollIntoViewIfNeeded();
  await seccion.hover();
  await expect.poll(() => escala(seccion.locator('img'))).toBeGreaterThanOrEqual(1.05);
});

test('táctil: un toque en la foto no la deja acercada (sin hover pegado)', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'solo el proyecto táctil');
  await page.goto('/carta.html');
  expect(await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches)).toBe(false);
  const tarjeta = page.locator('.recomendado').first();
  await tarjeta.scrollIntoViewIfNeeded();
  await tarjeta.locator('.recomendado__media').tap();
  await page.waitForTimeout(700);
  expect(await escala(tarjeta.locator('.recomendado__media img'))).toBe(1);
});

test('recomendados: con el teclado (foco visible dentro de la tarjeta) también se acerca', async ({ page, browserName }) => {
  await page.goto('/carta.html');
  const tarjeta = page.locator('.recomendado').first();
  const img = tarjeta.locator('.recomendado__media img');
  await tarjeta.scrollIntoViewIfNeeded();
  await page.locator('#recomendados-lista').focus();
  await page.keyboard.press(TAB(browserName));
  expect(await tarjeta.evaluate((t) => t.contains(document.activeElement))).toBe(true);
  await expect.poll(() => escala(img)).toBeGreaterThanOrEqual(1.05);
});

test.describe('movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });
  test('la foto no se acerca al pasar el cursor', async ({ page }) => {
    await page.goto('/carta.html');
    const tarjeta = page.locator('.recomendado').first();
    await tarjeta.scrollIntoViewIfNeeded();
    await tarjeta.hover();
    await page.waitForTimeout(700);
    expect(await escala(tarjeta.locator('.recomendado__media img'))).toBe(1);
  });
});
