import { test, expect } from '@playwright/test';
import { ARTICULOS, NUEVO } from './paginas.js';

// Brunch privados, Nosotros, el Blog y sus 7 artículos con el lenguaje del metro de Nueva York:
// letrero de estación (header.estacion), línea de color por página o categoría, tablero de salidas,
// línea de lectura con una estación por h2. Con movimiento reducido todo el contenido se ve y nada se anima.

const LINEAS = {
  'blog-espresso-colombiano.html': { letra: 'C', categoria: 'Café' },
  'blog-cold-brew.html': { letra: 'F', categoria: 'Bebidas frías' },
  'blog-trabajar-desde-un-cafe.html': { letra: 'W', categoria: 'Productividad' },
  'blog-beneficios-del-matcha.html': { letra: 'S', categoria: 'Bienestar' },
  'blog-buen-croissant.html': { letra: 'P', categoria: 'Panadería' },
  'blog-eventos-memorables.html': { letra: 'B', categoria: 'Eventos' },
  'blog-chai-latte.html': { letra: 'H', categoria: 'Cultura cafetera' },
};
const PAGINAS = [
  { archivo: 'brunch-privados.html', letra: 'B' },
  { archivo: 'nosotros.html', letra: 'N' },
  { archivo: 'blog.html', letra: null },
  ...ARTICULOS.map((a) => ({ archivo: a.archivo, letra: LINEAS[a.archivo].letra })),
];
const limpio = (s) => s.replace(/\s+/g, ' ').trim();

// Contraste WCAG entre dos colores "rgb(r, g, b)" calculados.
const luz = (c) => {
  const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((n) => Number(n) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const razon = (a, b) => { const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

async function bajar(page, y) {
  await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
  await page.waitForTimeout(250);
}

for (const { archivo, letra } of PAGINAS) {
  test(`${archivo}: abre con el letrero de estación`, async ({ page }) => {
    await page.goto(`/${archivo}`);
    const cab = page.locator('main header.estacion');
    await expect(cab).toHaveCount(1);
    await expect(cab.locator('h1')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('main .cat-hero')).toHaveCount(0);
    if (letra) await expect(cab.locator('.estacion__linea').first()).toHaveText(letra);
    // Letra legible sobre el círculo de cada línea de la página (AA).
    const pares = await page.$$eval('.estacion__linea, .insignia', (els) => els.map((e) => {
      const s = getComputedStyle(e);
      return [e.textContent.trim(), s.color, s.backgroundColor];
    }));
    expect(pares.length).toBeGreaterThan(0);
    for (const [t, fg, bg] of pares) expect(razon(fg, bg), `${archivo} ${t}`).toBeGreaterThanOrEqual(4.5);
    // Sin desbordamiento horizontal.
    const { ancho, vista } = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, vista: innerWidth }));
    expect(ancho).toBeLessThanOrEqual(vista);
  });
}

test('brunch privados: tipos de evento como estaciones de la línea B y paquetes escalonados', async ({ page }) => {
  await page.goto('/brunch-privados.html');
  await expect(page.locator('main.linea--brunch')).toHaveCount(1);
  await expect(page.locator('.ruta > div')).toHaveCount(6);
  await expect(page.locator('.ruta dt')).toHaveText(['Cumpleaños', 'Reuniones de negocio', 'Talleres y workshops', 'Brunch corporativo', 'Networking', 'Lanzamientos']);
  // Los tres paquetes entran en grupo (escalonados por motion.js).
  const grupo = page.locator('#paquetes ul.paquetes[data-reveal-group] > li[data-reveal]');
  await expect(grupo).toHaveCount(3);
  // Fotos reales del local con parallax.
  expect(await page.locator('.galeria img[data-parallax]').count()).toBeGreaterThanOrEqual(2);
  // Una sola foto de hero con prioridad.
  await expect(page.locator('main img[fetchpriority="high"]')).toHaveCount(1);
});

test('nosotros: cuatro paradas de una línea N, en orden', async ({ page }) => {
  await page.goto('/nosotros.html');
  await expect(page.locator('main.linea--nosotros')).toHaveCount(1);
  const paradas = page.locator('main .parada');
  await expect(paradas).toHaveCount(4);
  const titulos = await paradas.locator('h2').allInnerTexts();
  expect(titulos.map(limpio)).toEqual(['Inspirados en Nueva York', 'Hechos para Manizales', 'Lo que nos define', 'El local']);
  // Cada parada trae su estación sobre la línea.
  await expect(page.locator('main .parada .parada__estacion')).toHaveCount(4);
  const tope = await page.locator('main > section').last().getAttribute('class');
  expect(tope).toContain('cta-final--claro');
});

test('nosotros: la línea termina en la estación terminal "El local" y esta va rellena', async ({ page }) => {
  await page.goto('/nosotros.html');
  const r = await page.evaluate(() => {
    const ult = document.querySelector('.parada--ultima');
    const est = ult.querySelector('.parada__estacion');
    const sec = ult.getBoundingClientRect();
    const e = est.getBoundingClientRect();
    const linea = getComputedStyle(ult, '::before');
    return { esElLocal: ult.querySelector('h2').textContent.trim(), fin: sec.top + parseFloat(linea.top) + parseFloat(linea.height), centro: e.top + e.height / 2, alto: sec.height, relleno: getComputedStyle(est).backgroundColor, metro: getComputedStyle(ult).getPropertyValue('--metro').trim() };
  });
  expect(r.esElLocal).toBe('El local');
  expect(Math.abs(r.fin - r.centro)).toBeLessThanOrEqual(2);
  expect(r.relleno).not.toBe('rgba(0, 0, 0, 0)');
  await expect(page.locator('main .parada--ultima')).toHaveCount(1);
});

test('blog: el destacado es un tablero de "próxima salida" y las categorías son líneas', async ({ page }) => {
  await page.goto('/blog.html');
  const tablero = page.locator('.tablero');
  await expect(tablero).toHaveCount(1);
  await expect(tablero).toContainText('Próxima salida');
  await expect(tablero.locator('.insignia')).toHaveText('C');
  await expect(tablero.locator('h2')).toHaveText('¿Por qué el espresso colombiano es diferente al resto del mundo?');
  await expect(tablero).toContainText('4 min');
  const leer = tablero.locator('a.cta-link');
  await expect(leer).toHaveAttribute('href', 'blog-espresso-colombiano.html');
  // Cada tarjeta lleva su línea (letra + categoría).
  const chips = await page.$$eval('.post .post__meta.linea-chip', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
  expect(chips).toEqual(['F Bebidas frías', 'W Productividad', 'S Bienestar', 'P Panadería', 'B Eventos', 'H Cultura cafetera']);
  // Mapa de líneas del letrero: una por categoría, 7 en total.
  await expect(page.locator('.estacion .lineas-blog li')).toHaveCount(7);
});

test.describe('artículos: línea de lectura', () => {
  for (const { archivo } of ARTICULOS) {
    test(`${archivo}: una estación por h2, relleno con el scroll y clic que lleva el foco al h2`, async ({ page }) => {
      await page.goto(`/${archivo}`);
      const h2s = page.locator('.articulo h2');
      const n = await h2s.count();
      expect(n).toBeGreaterThanOrEqual(5);
      const estaciones = page.locator('.lectura button');
      await expect(estaciones).toHaveCount(n);
      // El hueco de la línea está reservado en el HTML (sin salto al construirse) y queda pegada bajo el header.
      const relleno = page.locator('.lectura__relleno');
      const ancho = () => relleno.evaluate((e) => e.getBoundingClientRect().width);
      expect(await ancho()).toBeLessThan(2);
      const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
      await bajar(page, total * 0.4);
      const a = await ancho();
      expect(a).toBeGreaterThan(4);
      // Pegada bajo el header mientras se lee el artículo.
      const sitio = await page.evaluate(() => {
        const h = document.querySelector('.site-header').getBoundingClientRect();
        const l = document.querySelector('.lectura').getBoundingClientRect();
        return { cab: h.bottom, linea: l.top, alto: l.height };
      });
      expect(Math.abs(sitio.linea - sitio.cab)).toBeLessThanOrEqual(1.5);
      expect(sitio.alto).toBeLessThanOrEqual(48);
      await bajar(page, total * 0.8);
      expect(await ancho()).toBeGreaterThan(a);
      // Clic en la 3.ª estación: el foco va a su h2 y el h2 queda a la vista bajo el header y la línea.
      const i = 2;
      await estaciones.nth(i).click();
      await expect.poll(() => page.evaluate(() => document.activeElement && document.activeElement.tagName + ':' + document.activeElement.textContent.trim())).toBe(
        'H2:' + limpio(await h2s.nth(i).innerText()));
      await expect.poll(async () => (await h2s.nth(i).boundingBox()).y, { timeout: 4000 }).toBeGreaterThan(sitio.cab + sitio.alto - 1);
      await expect(estaciones.nth(i)).toHaveAttribute('aria-current', 'step');
    });
  }

  test('las estaciones se operan con teclado y muestran el foco', async ({ page, browserName }) => {
    await page.goto('/blog-cold-brew.html');
    const primera = page.locator('.lectura button').first();
    await primera.focus();
    // En Safari de macOS Tab no enfoca enlaces ni botones: se usa Alt+Tab.
    await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
    const segunda = page.locator('.lectura button').nth(1);
    await expect(segunda).toBeFocused();
    const foco = await segunda.evaluate((e) => { const s = getComputedStyle(e); return [s.outlineStyle, parseFloat(s.outlineWidth)]; });
    expect(foco[0]).not.toBe('none');
    expect(foco[1]).toBeGreaterThan(0);
    await page.keyboard.press('Enter');
    const h2 = page.locator('.articulo h2').nth(1);
    await expect(h2).toBeFocused();
    // Objetivo táctil de al menos 24 px (WCAG 2.2).
    const caja = await segunda.boundingBox();
    expect(Math.min(caja.width, caja.height)).toBeGreaterThanOrEqual(24);
  });

  test('nombre accesible de cada estación = su h2', async ({ page }) => {
    await page.goto('/blog-buen-croissant.html');
    const h2s = (await page.locator('.articulo h2').allInnerTexts()).map(limpio);
    const nombres = (await page.locator('.lectura button').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label') || b.textContent))).map(limpio);
    nombres.forEach((nombre, i) => expect(nombre).toContain(h2s[i]));
    await expect(page.locator('.lectura')).toHaveAttribute('aria-label', /lectura|secciones/i);
  });
});

test.describe('movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });

  test('artículo: sin línea de lectura animada y todo el contenido visible', async ({ page }) => {
    await page.goto('/blog-cold-brew.html');
    await expect(page.locator('.lectura button')).toHaveCount(0);
    expect(await page.locator('.lectura').evaluate((e) => getComputedStyle(e).display)).toBe('none');
    const ocultos = await page.$$eval('[data-reveal]', (els) => els.filter((e) => +getComputedStyle(e).opacity < 1).length);
    expect(ocultos).toBe(0);
    const anim = await page.locator('.estacion__media img').evaluate((e) => getComputedStyle(e).animationName);
    expect(anim).toBe('none');
    await expect(page.locator('.articulo h2').last()).toBeVisible();
  });

  test('artículo sin JS: la barra de lectura vacía no se muestra', async ({ browser }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto(`${NUEVO}/blog-cold-brew.html`);
    expect(await page.locator('.lectura').evaluate((e) => getComputedStyle(e).display)).toBe('none');
    await ctx.close();
  });

  test('blog: el tablero no anima', async ({ page }) => {
    await page.goto('/blog.html');
    const nombres = await page.$$eval('.tablero *', (els) => [...new Set(els.map((e) => getComputedStyle(e).animationName))]);
    expect(nombres).toEqual(['none']);
    await expect(page.locator('.tablero')).toBeVisible();
    const ocultos = await page.$$eval('[data-reveal]', (els) => els.filter((e) => +getComputedStyle(e).opacity < 1).length);
    expect(ocultos).toBe(0);
  });

  test('nosotros y brunch privados: fotos sin zoom ni parallax', async ({ page }) => {
    for (const p of ['nosotros.html', 'brunch-privados.html']) {
      await page.goto(`/${p}`);
      const anim = await page.$$eval('main img', (is) => [...new Set(is.map((i) => getComputedStyle(i).animationName))]);
      expect(anim, p).toEqual(['none']);
      expect(await page.evaluate(() => document.documentElement.dataset.motion)).toBe('reduced');
    }
  });
});

test('brunch privados: el mensaje de WhatsApp del formulario sigue idéntico (la línea en blanco del borrador se descarta con filter(Boolean))', async ({ page }) => {
  await page.goto('/brunch-privados.html');
  await page.evaluate(() => { window.__abierta = null; window.open = (u) => { window.__abierta = u; return null; }; });
  await page.fill('#nombre', 'Ana');
  await page.fill('#telefono', '310');
  await page.selectOption('#tipo-evento', { index: 1 });
  await page.fill('#personas', '10');
  await page.fill('#fecha', '2027-01-15');
  await page.locator('#event-form [type="submit"]').click();
  const url = await page.evaluate(() => window.__abierta);
  const texto = new URL(url).searchParams.get('text');
  expect(texto).toBe(['Hola NY Workcafe! Me interesa un evento privado:', '👤 Nombre: Ana', '📞 Teléfono: 310', '🎉 Tipo de evento: Cumpleaños', '📦 Paquete de interés: Por definir', '👥 Personas: 10', '📅 Fecha preferida: 2027-01-15'].join('\n'));
});
