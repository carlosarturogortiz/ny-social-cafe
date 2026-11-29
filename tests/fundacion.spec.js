import { test, expect } from '@playwright/test';
import { PAGINAS, NUEVO, VIEJO, mensajeWhatsApp } from './paginas.js';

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
  for (const p of PAGINAS) {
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
  for (const p of PAGINAS) {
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
  for (const p of PAGINAS) {
    await page.goto(`/${p}`);
    await expect(page.locator('.float-group'), p).toHaveCount(1);
    await expect(page.locator('#cart-fab'), p).toHaveCount(1);
    await expect(page.locator('.float-group #cart-fab'), p).toHaveCount(1);
    await expect(page.locator('.float-group a[href^="https://wa.me/573102017139"]'), p).toHaveCount(1);
    await expect(page.locator('.whatsapp-float'), p).toHaveCount(0);
    await expect(page.locator('.float-group'), p).toBeVisible();
  }
});

test('sin Material Symbols y cada <use> existe en el sprite', async ({ page }) => {
  const sprite = await page.request.get('/assets/img/icons.svg');
  expect(sprite.status(), 'icons.svg').toBe(200);
  const simbolos = new Set([...(await sprite.text()).matchAll(/<symbol[^>]*\sid="([^"]+)"/g)].map((m) => m[1]));
  expect(simbolos.size, 'símbolos en icons.svg').toBeGreaterThan(0);

  for (const p of PAGINAS) {
    await page.goto(`/${p}`);
    // Con un producto en el carrito el cajón pinta también sus botones de cantidad.
    await page.evaluate(() => NYWCart.add('Espresso', 4500));
    await expect(page.locator('.material-symbols-outlined'), p).toHaveCount(0);
    const usos = await page.$$eval('use', (els) => els.map((e) => e.getAttribute('href') ?? e.getAttribute('xlink:href')));
    expect(usos.length, `${p}: iconos`).toBeGreaterThan(0);
    for (const u of usos) {
      expect(u, p).toMatch(/^assets\/img\/icons\.svg#/);
      expect(simbolos.has(u.split('#')[1]), `${p}: ${u}`).toBe(true);
    }
  }
});

test('sin desbordamiento horizontal', async ({ page }) => {
  for (const p of PAGINAS) {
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

test('el header enlaza las mismas páginas que el sitio viejo', async ({ page }) => {
  const enlaces = async (base) => {
    await page.goto(`${base}/index.html`);
    const hrefs = await page.$$eval('#header-placeholder a[href$=".html"]', (as) => as.map((a) => a.getAttribute('href')));
    return [...new Set(hrefs)].sort();
  };
  const antes = await enlaces(VIEJO);
  expect(antes.length).toBeGreaterThan(10);
  expect(await enlaces(NUEVO)).toEqual(antes);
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
  for (const p of PAGINAS) {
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
