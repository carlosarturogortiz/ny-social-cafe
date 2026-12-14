import { test, expect } from '@playwright/test';
import { PAGINAS, ARTICULOS, NUEVAS, NUEVO, VIEJO, mensajeWhatsApp } from './paginas.js';

const propio = (u) => {
  const url = new URL(u);
  return !['http:', 'https:'].includes(url.protocol) || url.hostname === '127.0.0.1';
};

// Baja hasta el final en pasos, para que lo diferido (loading="lazy") también se pida.
async function recorrerHastaElFinal(page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += window.innerHeight / 2) {
      window.scrollTo({ top: y, behavior: 'instant' });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
  });
  await page.waitForLoadState('networkidle');
}

test('ninguna página pide recursos fuera del sitio', async ({ page }) => {
  for (const p of [...PAGINAS, ...NUEVAS]) {
    const fuera = [];
    const alPedir = (r) => !propio(r.url()) && fuera.push(r.url());
    page.on('request', alPedir);
    await page.goto(`/${p}`, { waitUntil: 'load' });
    await page.waitForLoadState('networkidle');
    await recorrerHastaElFinal(page);
    page.off('request', alPedir);
    expect(fuera, p).toEqual([]);
  }
});

test('sin popup de salida', async ({ page }) => {
  for (const p of [...PAGINAS, ...NUEVAS]) {
    const pedidos = [];
    const alPedir = (r) => pedidos.push(r.url());
    page.on('request', alPedir);
    await page.goto(`/${p}`, { waitUntil: 'load' });
    await page.mouse.move(400, 300);
    await page.mouse.move(400, 0);
    page.off('request', alPedir);
    expect(pedidos.filter((u) => u.includes('exit-popup')), p).toEqual([]);
    await expect(page.locator('#nyw-ep-overlay'), p).toHaveCount(0);
  }
});

test('un solo grupo flotante con carrito y WhatsApp', async ({ page }) => {
  for (const p of [...PAGINAS, ...NUEVAS]) {
    await page.goto(`/${p}`);
    await expect(page.locator('.float-group'), p).toHaveCount(1);
    await expect(page.locator('#cart-fab'), p).toHaveCount(1);
    await expect(page.locator('.float-group #cart-fab'), p).toHaveCount(1);
    await expect(page.locator('.float-group a[href^="https://wa.me/573102017139"]'), p).toHaveCount(1);
    await expect(page.locator('.whatsapp-float'), p).toHaveCount(0);
    await expect(page.locator('.float-group'), p).toBeVisible();
  }
});

// Símbolos de un sprite; los comentarios se quitan antes (el de icons.svg trae un <symbol id="<id>"> de ejemplo).
const simbolosDe = (texto) =>
  new Set([...texto.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<symbol[^>]*\sid="([^"]+)"/g)].map((m) => m[1]));

test('icons.js lleva los mismos símbolos que icons.svg', async ({ page }) => {
  const svg = await page.request.get('/assets/img/icons.svg');
  const js = await page.request.get('/assets/js/icons.js');
  expect(svg.status(), 'icons.svg').toBe(200);
  expect(js.status(), 'icons.js').toBe(200);
  const deSvg = simbolosDe(await svg.text());
  expect(deSvg.size).toBeGreaterThan(0);
  expect(deSvg.has('<id>'), 'el ejemplo del comentario no cuenta').toBe(false);
  // En icons.js el sprite va dentro de una cadena JSON (comillas escapadas).
  const textoJs = (await js.text()).replace(/\\"/g, '"');
  expect([...simbolosDe(textoJs)].sort(), 'si falla: node tools/icons-js.mjs').toEqual([...deSvg].sort());
  // Y el dibujo de cada símbolo es el mismo (espacios aparte).
  const bloques = (t) => (t.replace(/<!--[\s\S]*?-->/g, '').match(/<symbol[\s\S]*?<\/symbol>/g) ?? []).map((b) => b.replace(/\s+/g, ' ').replace(/> </g, '><'));
  expect(bloques(textoJs), 'si falla: node tools/icons-js.mjs').toEqual(bloques(await (await page.request.get('/assets/img/icons.svg')).text()));
});

test('sin Material Symbols y cada <use> apunta a un símbolo de la página', async ({ page }) => {
  for (const p of [...PAGINAS, ...NUEVAS, ...ARTICULOS.map((a) => a.archivo)]) {
    await page.goto(`/${p}`);
    // Con un producto en el carrito el cajón pinta también sus botones de cantidad.
    await page.evaluate(() => NYWCart.add('Espresso', 4500));
    await expect(page.locator('.material-symbols-outlined'), p).toHaveCount(0);
    await expect(page.locator('#nyw-sprite'), p).toHaveCount(1);
    const usos = await page.$$eval('use', (els) =>
      els.map((e) => {
        const href = e.getAttribute('href') ?? e.getAttribute('xlink:href');
        const destino = href.startsWith('#') ? document.querySelectorAll(href) : [];
        return { href, n: destino.length, simbolo: destino[0]?.tagName === 'symbol' && destino[0].closest('#nyw-sprite') !== null };
      }));
    expect(usos.length, `${p}: iconos`).toBeGreaterThan(0);
    for (const u of usos) {
      expect(u.href, p).toMatch(/^#[\w-]+$/);
      expect(u, `${p}: ${u.href}`).toEqual({ href: u.href, n: 1, simbolo: true });
    }
    // El icono se pinta: el <use> del botón flotante del carrito (#cart-fab) tiene caja.
    const caja = await page.locator('#cart-fab svg.icon use').evaluate((u) => { const b = u.getBBox(); return b.width * b.height; });
    expect(caja, `${p}: icono pintado`).toBeGreaterThan(0);
  }
});

test('sin desbordamiento horizontal', async ({ page }) => {
  for (const p of [...PAGINAS, ...NUEVAS]) {
    await page.goto(`/${p}`, { waitUntil: 'load' });
    const { ancho, vista } = await page.evaluate(() => ({
      ancho: document.documentElement.scrollWidth,
      vista: window.innerWidth,
    }));
    expect(ancho, p).toBeLessThanOrEqual(vista);
  }
});

test('SEO conservado', async ({ page, context }) => {
  const viejo = await context.newPage();
  const seo = (pg) =>
    pg.evaluate(() => ({
      titulo: document.title,
      descripcion: document.querySelector('meta[name="description"]')?.getAttribute('content') ?? null,
      jsonld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent),
    }));
  for (const p of PAGINAS) {
    await page.goto(`${NUEVO}/${p}`);
    await viejo.goto(`${VIEJO}/${p}`);
    const antes = await seo(viejo);
    expect(antes.jsonld.length, `${p}: JSON-LD en el sitio viejo`).toBeGreaterThan(0);
    expect(await seo(page), p).toEqual(antes);
  }
});

test('mismo mensaje de WhatsApp que el sitio viejo', async ({ page }) => {
  const pedir = async (base) => {
    await page.goto(`${base}/index.html`);
    await page.evaluate(() => {
      NYWCart.add('Americano (M)', 5500);
      NYWCart.add('Croissant Jamón y Queso', 5000);
      NYWCart.add('Croissant Jamón y Queso', 5000);
    });
    return mensajeWhatsApp(page);
  };
  const antes = await pedir(VIEJO);
  expect(antes).toContain('2x Croissant Jamón y Queso');
  expect(await pedir(NUEVO)).toBe(antes);
});

test('carrito heredado del sitio viejo', async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('sembrado')) {
      localStorage.setItem('nyw_cart', JSON.stringify([{ name: 'Cappuccino (P)', price: 7500, qty: 2 }]));
      sessionStorage.setItem('sembrado', '1');
    }
  });
  await page.goto(`${VIEJO}/index.html`);
  const antes = await mensajeWhatsApp(page);

  await page.goto(`${NUEVO}/index.html`);
  await expect(page.locator('#cart-badge')).toHaveText('2');
  await page.locator('#cart-fab').click();
  const cajon = page.locator('#cart-drawer');
  await expect(cajon).toHaveAttribute('aria-hidden', 'false');
  await expect(cajon).toBeVisible();
  await expect(cajon).toContainText('Cappuccino (P)');
  await expect(cajon.locator('.cart-qty')).toHaveText('2');
  expect(await mensajeWhatsApp(page)).toBe(antes);
});

test('al agregar se ve el aviso y suben los contadores', async ({ page }) => {
  await page.goto('/bebidas-calientes.html');
  // El aviso es una región role="status" que siempre está en el árbol de accesibilidad:
  // vacía y transparente en reposo, opaca y con texto al agregar.
  const aviso = page.locator('#cart-toast');
  await expect(aviso).toBeEmpty();
  await expect(aviso).toHaveCSS('opacity', '0');
  await page.evaluate(() => NYWCart.add('Espresso', 4500));
  await expect(aviso).toContainText('Espresso');
  await expect(aviso).toHaveCSS('opacity', '1');
  await expect(aviso).toBeInViewport();
  await expect(page.locator('#cart-badge')).toHaveText('1');
  await expect(page.locator('#cart-nav-badge')).toHaveText('1');
});

test('el cajón del carrito se cierra con Escape y devuelve el foco', async ({ page }) => {
  await page.goto('/index.html');
  const fab = page.locator('#cart-fab');
  await fab.focus();
  await page.keyboard.press('Enter');
  const cajon = page.locator('#cart-drawer');
  await expect(cajon).toBeVisible();
  await expect(page.locator('#cart-close')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(cajon).toHaveAttribute('aria-hidden', 'true');
  await expect(cajon).toBeHidden();
  await expect(fab).toBeFocused();
});

// Desde 2026-12-14 las 8 cartas cuelgan de carta.html (un clic más), no del header: el header más carta.html
// siguen llevando a todas las páginas que enlazaba el header del sitio viejo, y a ninguna otra salvo carta.html.
test('el header (con carta.html) enlaza las mismas páginas que el sitio viejo', async ({ page }) => {
  const enlaces = async (url, sel) => {
    await page.goto(url);
    return page.$$eval(sel, (as) => as.map((a) => a.getAttribute('href')));
  };
  const antes = [...new Set(await enlaces(`${VIEJO}/index.html`, '#header-placeholder a[href$=".html"]'))].sort();
  expect(antes.length).toBeGreaterThan(10);
  const header = new Set(await enlaces(`${NUEVO}/index.html`, '#header-placeholder a[href$=".html"]'));
  expect(header.has('carta.html')).toBe(true);
  const desdeCarta = await enlaces(`${NUEVO}/carta.html`, 'main a[href$=".html"]');
  const ahora = [...new Set([...header, ...desdeCarta])].filter((h) => h !== 'carta.html').sort();
  expect(ahora).toEqual(antes);
});

test('menú móvil: abre, Escape lo cierra y el foco vuelve al botón', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'el menú desplegable lateral es de móvil');
  await page.goto('/index.html');
  const boton = page.locator('#nav-toggle');
  const menu = page.locator('#mobile-nav');
  await expect(menu).toBeHidden();
  await boton.click();
  await expect(boton).toHaveAttribute('aria-expanded', 'true');
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Brunch privados' })).toBeVisible();
  expect(await page.evaluate(() => document.getElementById('mobile-nav').contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(boton).toHaveAttribute('aria-expanded', 'false');
  await expect(boton).toBeFocused();
});

test('el foco con teclado se ve', async ({ page, browserName }) => {
  await page.goto('/index.html');
  // Safari de macOS no enfoca enlaces con Tab (hace falta Option+Tab).
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
  const anillo = await page.evaluate(() => {
    const cs = getComputedStyle(document.activeElement);
    return { estilo: cs.outlineStyle, grosor: parseFloat(cs.outlineWidth), dentro: document.activeElement.closest('header') !== null };
  });
  expect(anillo.dentro).toBe(true);
  expect(anillo.estilo).not.toBe('none');
  expect(anillo.grosor).toBeGreaterThanOrEqual(2);

  // Tras el enlace para saltar, el siguiente enlace del header también muestra el anillo.
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
  const siguiente = await page.evaluate(() => {
    const el = document.activeElement, cs = getComputedStyle(el);
    return { enHeader: el.closest('header') !== null, salto: el.classList.contains('skip-link'), estilo: cs.outlineStyle, grosor: parseFloat(cs.outlineWidth) };
  });
  expect(siguiente.enHeader).toBe(true);
  expect(siguiente.salto).toBe(false);
  expect(siguiente.estilo).not.toBe('none');
  expect(siguiente.grosor).toBeGreaterThanOrEqual(2);
});

test('el sitio publicado no incluye carpetas de herramientas (.taste-skill)', async () => {
  const fs = await import('node:fs');
  expect(fs.existsSync(new URL('../ny-workcafe/.taste-skill', import.meta.url))).toBe(false);
});

test('las fuentes locales cargan', async ({ page }) => {
  await page.goto('/index.html');
  const familias = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/["']/g, '')))];
  });
  expect(familias).toEqual(expect.arrayContaining(['Instrument Serif', 'Instrument Sans Variable']));
});

test('el grupo flotante no tapa el pie de página al final', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'se comprueba a 390 px');
  for (const p of [...PAGINAS, ...NUEVAS]) {
    await page.goto(`/${p}`);
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    const tapados = await page.evaluate(() => {
      const g = document.querySelector('.float-group').getBoundingClientRect();
      return [...document.querySelectorAll('.site-footer a, .site-footer p, .site-footer li, .site-footer h2, .site-footer h3')]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && r.left < g.right && r.right > g.left && r.top < g.bottom && r.bottom > g.top;
        })
        .map((el) => el.textContent.trim());
    });
    expect(tapados, p).toEqual([]);
  }
});

// ── Diálogos modales: el resto de la página es inerte y Tab no sale ──
const TAB = (browserName) => (browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
const SHIFT_TAB = (browserName) => (browserName === 'webkit' ? 'Alt+Shift+Tab' : 'Shift+Tab');
const fondo = (page) =>
  page.evaluate(() => ['#site-header', '#main-content', '.site-footer', '.float-group'].map((s) => document.querySelector(s).inert));

test('cajón del carrito: el resto de la página es inerte y Tab no sale del cajón', async ({ page, browserName }) => {
  await page.goto('/bebidas-calientes.html');
  await page.evaluate(() => { NYWCart.add('Espresso', 4500); NYWCart.add('Latte (M)', 8500); });
  expect(await fondo(page)).toEqual([false, false, false, false]);
  await page.locator('#cart-fab').click();
  await expect(page.locator('#cart-close')).toBeFocused();
  expect(await fondo(page)).toEqual([true, true, true, true]);
  // Un control del fondo no se puede enfocar mientras el cajón está abierto.
  expect(await page.evaluate(() => { document.querySelector('main .btn-add').focus(); return document.activeElement.closest('#cart-drawer') !== null || document.activeElement === document.body; })).toBe(true);
  await page.locator('#cart-close').focus();
  const dentro = () => page.evaluate(() => document.getElementById('cart-drawer').contains(document.activeElement));
  const n = await page.locator('#cart-drawer').locator('button, a[href]').count();
  for (let i = 0; i < n + 2; i++) {
    await page.keyboard.press(TAB(browserName));
    expect(await dentro(), `Tab ${i + 1}`).toBe(true);
  }
  for (let i = 0; i < n + 2; i++) {
    await page.keyboard.press(SHIFT_TAB(browserName));
    expect(await dentro(), `Shift+Tab ${i + 1}`).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('#cart-drawer')).toBeHidden();
  expect(await fondo(page)).toEqual([false, false, false, false]);
  await expect(page.locator('#cart-fab')).toBeFocused();
});

test('el botón del carrito del header abre el cajón (sin onclick en línea)', async ({ page }, info) => {
  test.skip(info.project.name === 'movil', 'en móvil el header muestra el menú');
  await page.goto('/index.html');
  const btn = page.locator('#cart-nav-btn');
  expect(await btn.getAttribute('onclick')).toBeNull();
  await btn.click();
  await expect(page.locator('#cart-drawer')).toHaveAttribute('aria-hidden', 'false');
  await expect(page.locator('#cart-close')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(btn).toBeFocused();
});

test('menú móvil: el resto de la página es inerte y Tab no sale del panel', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'el menú lateral es de móvil');
  await page.goto('/index.html');
  await page.locator('#nav-toggle').click();
  await expect(page.locator('#mobile-nav')).toBeVisible();
  expect(await fondo(page)).toEqual([true, true, true, true]);
  const dentro = () => page.evaluate(() => document.getElementById('mobile-nav').contains(document.activeElement));
  expect(await dentro()).toBe(true);
  const n = await page.locator('#mobile-nav').locator('a[href], button').count();
  for (let i = 0; i < n + 2; i++) {
    await page.keyboard.press('Tab');
    expect(await dentro(), `Tab ${i + 1}`).toBe(true);
  }
  for (let i = 0; i < n + 2; i++) {
    await page.keyboard.press('Shift+Tab');
    expect(await dentro(), `Shift+Tab ${i + 1}`).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('#mobile-nav')).toBeHidden();
  expect(await fondo(page)).toEqual([false, false, false, false]);
  await expect(page.locator('#nav-toggle')).toBeFocused();
});

// ── "Carta" del header: un enlace a carta.html (desde 2026-12-14 ya no hay desplegable) ──
const CARTAS = ['bebidas-calientes.html', 'bebidas-frias.html', 'bebidas-saludables.html', 'jugos-naturales.html', 'sodas-saborizadas.html', 'panaderia.html', 'reposteria.html', 'brunch.html'];

test.describe('"Carta" del header', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name === 'movil', 'en móvil la carta está en el menú lateral'));

  test('es un enlace a carta.html, sin desplegable, alcanzable con el teclado', async ({ page, browserName }) => {
    await page.goto('/index.html');
    await expect(page.locator('#nav-carta-btn, #nav-carta, .nav__panel, #site-header button[aria-expanded][aria-controls="nav-carta"]')).toHaveCount(0);
    const enlace = page.locator('#site-header .nav').getByRole('link', { name: 'Carta', exact: true });
    await expect(enlace).toHaveAttribute('href', 'carta.html');
    // El header no enlaza las 8 cartas una a una: están en carta.html.
    for (const c of CARTAS) await expect(page.locator(`#site-header a[href="${c}"]`), c).toHaveCount(0);
    // Saltar al contenido, logo y "Carta": tercera parada del teclado. Enter lleva a la carta.
    for (let i = 0; i < 3; i++) await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
    await expect(enlace).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/carta\.html$/);
    await expect(page.locator('#site-header a[href="carta.html"]')).toHaveAttribute('aria-current', 'page');
  });

  test('se ve activo y dice "sección actual" en las 8 cartas, no en las demás páginas', async ({ page }) => {
    for (const c of CARTAS) {
      await page.goto(`/${c}`);
      const enlace = page.locator('#site-header a[href="carta.html"]');
      await expect(enlace, c).toHaveAccessibleName('Carta (sección actual)');
      await expect(enlace, c).toHaveClass(/is-current/);
      await expect(enlace, c).not.toHaveAttribute('aria-current', /.*/);
      // Dorado, como el enlace de la página actual.
      await expect(enlace, c).toHaveCSS('color', 'rgb(197, 160, 90)');
    }
    await page.goto('/nosotros.html');
    const enlace = page.locator('#site-header a[href="carta.html"]');
    await expect(enlace).toHaveAccessibleName('Carta');
    await expect(enlace).not.toHaveClass(/is-current/);
  });
});

test('menú móvil: "Carta" es un enlace a carta.html, sin sublista', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'el menú lateral es de móvil');
  await page.goto('/brunch.html');
  await page.locator('#nav-toggle').click();
  const menu = page.locator('#mobile-nav');
  await expect(menu).toBeVisible();
  for (const c of CARTAS) await expect(menu.locator(`a[href="${c}"]`), c).toHaveCount(0);
  await expect(menu.locator('.mobile-nav__label, .mobile-nav__carta, .mobile-nav__sublink')).toHaveCount(0);
  const enlace = menu.getByRole('link', { name: 'Carta (sección actual)' });
  await expect(enlace).toHaveAttribute('href', 'carta.html');
  await enlace.click();
  await expect(page).toHaveURL(/\/carta\.html$/);
  await page.locator('#nav-toggle').click();
  await expect(page.locator('#mobile-nav a[href="carta.html"]')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#mobile-nav a[href="carta.html"]')).toHaveAccessibleName('Carta');
});

test('con el teclado a media página, el grupo flotante no tapa el control enfocado', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'se comprueba a 390 px');
  for (const p of [...PAGINAS, ...NUEVAS]) {
    await page.goto(`/${p}`);
    // A media página, sin scrollIntoView: se enfoca (sin desplazar) el primer control desde ahí hacia abajo y se avanza con Tab;
    // el navegador desplaza la página por su cuenta (con scroll-padding-bottom).
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight / 2, behavior: 'instant' }));
    await page.waitForTimeout(100);
    const empezo = await page.evaluate(() => {
      const el = [...document.querySelectorAll('main a[href], main button, main input, main select, main textarea')]
        .find((e) => { const r = e.getBoundingClientRect(); return r.height > 0 && r.top >= 0; });
      el?.focus({ preventScroll: true });
      return !!el;
    });
    expect(empezo, `${p}: ningún control desde la mitad de la página hacia abajo`).toBe(true);
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      const r = await page.evaluate(() => {
        const a = document.activeElement;
        if (!a || !a.closest('main')) return null;
        const g = document.querySelector('.float-group').getBoundingClientRect();
        const e = a.getBoundingClientRect();
        const pisa = e.left < g.right && e.right > g.left && e.top < g.bottom && e.bottom > g.top;
        return pisa ? a.outerHTML.slice(0, 80) : '';
      });
      if (r === null) break;
      expect(r, `${p}, Tab ${i + 1}`).toBe('');
    }
  }
});
