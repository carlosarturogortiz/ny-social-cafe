import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { ARTICULOS } from './paginas.js';

// Los 7 artículos del blog: carga limpia, un h1, fuentes, SEO propio, nada externo y enlaces "Leer" desde blog.html.

const catalogo = JSON.parse(readFileSync(new URL('./fixtures/catalogo.json', import.meta.url), 'utf8'));
const PRECIOS_CARTA = new Set(Object.values(catalogo).flat().map(([, precio]) => precio));
const limpio = (s) => s.replace(/\s+/g, ' ').trim();
const propio = (u) => {
  const url = new URL(u);
  return !['http:', 'https:'].includes(url.protocol) || url.hostname === '127.0.0.1';
};

test('hay 7 artículos', () => {
  expect(ARTICULOS).toHaveLength(7);
});

for (const { archivo, titulo } of ARTICULOS) {
  test(`${archivo}: carga sin errores y sin pedir nada fuera del sitio`, async ({ page }) => {
    const problemas = [];
    const fuera = [];
    page.on('pageerror', (e) => problemas.push(`pageerror: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && problemas.push(`console.error: ${m.text()}`));
    page.on('requestfailed', (r) => problemas.push(`requestfailed: ${r.url()}`));
    page.on('response', (r) => r.status() >= 400 && problemas.push(`HTTP ${r.status()}: ${r.url()}`));
    page.on('request', (r) => !propio(r.url()) && fuera.push(r.url()));
    const resp = await page.goto(`/${archivo}`, { waitUntil: 'load' });
    expect(resp?.status()).toBeLessThan(400);
    // Baja hasta el final para que lo diferido también se pida.
    await page.evaluate(async () => {
      for (let y = 0; y < document.documentElement.scrollHeight; y += window.innerHeight / 2) {
        window.scrollTo({ top: y, behavior: 'instant' });
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      }
    });
    await page.waitForLoadState('networkidle');
    expect(problemas).toEqual([]);
    expect(fuera).toEqual([]);
  });

  test(`${archivo}: estructura del artículo`, async ({ page }) => {
    await page.goto(`/${archivo}`);
    await expect(page.locator('h1')).toHaveCount(1);
    expect(limpio(await page.locator('h1').innerText())).toBe(titulo);
    await expect(page.locator('main article')).toHaveCount(1);
    await expect(page.locator('main article h1')).toHaveCount(1);
    await expect(page.locator('#main-content')).toHaveCount(1);
    await expect(page.locator('main time[datetime]')).toHaveCount(1);
    await expect(page.locator('main')).toContainText('min de lectura');
    await expect(page.locator('main a[href="blog.html"]').first()).toBeVisible();
    // Sin saltos de nivel: los subtítulos del texto son h2.
    expect(await page.locator('main article h3, main article h4').count()).toBe(0);
    expect(await page.locator('.articulo > h2').count()).toBeGreaterThanOrEqual(2);
    // La foto del hero es local y de v2.
    const fotos = await page.$$eval('main img', (is) => is.map((i) => i.getAttribute('src')));
    expect(fotos).toHaveLength(1);
    expect(fotos[0]).toMatch(/^assets\/img\/v2\//);
  });

  test(`${archivo}: fuentes con enlaces https absolutos`, async ({ page }) => {
    await page.goto(`/${archivo}`);
    const fuentes = page.locator('.fuentes');
    await expect(fuentes.locator('h2')).toHaveText('Fuentes');
    const enlaces = await fuentes.locator('li a').evaluateAll((as) => as.map((a) => ({ href: a.getAttribute('href'), rel: a.getAttribute('rel') ?? '' })));
    expect(enlaces.length).toBeGreaterThanOrEqual(2);
    for (const { href, rel } of enlaces) {
      expect(href).toMatch(/^https:\/\//);
      expect(() => new URL(href)).not.toThrow();
      expect(rel).toContain('noopener');
    }
    await expect(fuentes).toContainText('Consultado en noviembre de 2026');
    // Fuera de la lista de fuentes, los enlaces del texto son internos.
    const externos = await page.$$eval('.articulo a[href^="http"]', (as) => as.filter((a) => !a.closest('.fuentes')).map((a) => a.href));
    expect(externos).toEqual([]);
  });

  test(`${archivo}: enlaces internos existen y los precios son de la carta`, async ({ page, request }) => {
    await page.goto(`/${archivo}`);
    const internos = await page.$$eval('.articulo a[href$=".html"]:not([href^="http"])', (as) => [...new Set(as.map((a) => a.getAttribute('href')))]);
    expect(internos.length).toBeGreaterThan(0);
    for (const h of internos) expect((await request.get(`/${h}`)).status(), h).toBe(200);
    const texto = await page.locator('.articulo').innerText();
    for (const p of texto.match(/\$\d{1,3}(\.\d{3})+/g) ?? []) {
      expect(PRECIOS_CARTA.has(Number(p.replace(/\D/g, ''))), p).toBe(true);
    }
  });

  test(`${archivo}: sin desbordamiento ni marcado heredado`, async ({ page, request }) => {
    await page.goto(`/${archivo}`, { waitUntil: 'load' });
    const { ancho, vista } = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, vista: window.innerWidth }));
    expect(ancho).toBeLessThanOrEqual(vista);
    for (const sel of ['.page-hero', '.section-pad', '.section-header', '.badge', '.btn-gold', '.reveal']) {
      await expect(page.locator(`main ${sel}`), sel).toHaveCount(0);
    }
    const fuente = await (await request.get(`/${archivo}`)).text();
    expect(fuente).not.toMatch(/<style|\sstyle=|\sonclick=|var\(--color-/);
  });
}

test('cada artículo tiene title, descripción, canonical y JSON-LD propios', async ({ page }) => {
  const vistos = { titulo: new Set(), descripcion: new Set(), canonical: new Set() };
  for (const { archivo, titulo } of ARTICULOS) {
    await page.goto(`/${archivo}`);
    const seo = await page.evaluate(() => ({
      titulo: document.title,
      descripcion: document.querySelector('meta[name="description"]')?.content ?? '',
      canonical: document.querySelector('link[rel="canonical"]')?.href ?? '',
      articulo: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent)).find((j) => j['@type'] === 'Article'),
    }));
    expect(seo.titulo.length, archivo).toBeGreaterThan(10);
    expect(seo.descripcion.length, archivo).toBeGreaterThan(50);
    expect(seo.canonical, archivo).toBe(`https://nyworkcafe.com/${archivo}`);
    expect(seo.articulo, archivo).toBeTruthy();
    expect(seo.articulo.headline).toBe(titulo);
    expect(seo.articulo.author.name).toBe('NY Workcafe');
    expect(seo.articulo.datePublished).toBe('2026-11-29');
    expect(await page.locator('main time').getAttribute('datetime')).toBe('2026-11-29');
    expect(seo.articulo.image).toMatch(/^https:\/\/nyworkcafe\.com\/assets\/img\/v2\//);
    for (const k of ['titulo', 'descripcion', 'canonical']) {
      expect(vistos[k].has(seo[k]), `${archivo}: ${k} repetido`).toBe(false);
      vistos[k].add(seo[k]);
    }
  }
});

test('cada "Leer" de blog.html lleva a un artículo que existe', async ({ page, request }) => {
  await page.goto('/blog.html');
  const leer = await page.$$eval('main a.cta-link', (as) => as
    .filter((a) => a.textContent.trim().startsWith('Leer'))
    .map((a) => ({ href: a.getAttribute('href'), titulo: a.closest('article').querySelector('h2, h3').textContent.trim() })));
  expect(leer).toHaveLength(7);
  expect(new Set(leer.map((l) => l.href)).size).toBe(7);
  for (const { href, titulo } of leer) {
    const art = ARTICULOS.find((a) => a.archivo === href);
    expect(art, href).toBeTruthy();
    expect(art.titulo).toBe(titulo);
    expect((await request.get(`/${href}`)).status(), href).toBe(200);
  }
  // La fecha y el tiempo de lectura de cada tarjeta coinciden con los del artículo.
  const tarjetas = await page.$$eval('.post', (ps) => ps.map((p) => ({
    href: p.querySelector('a.cta-link').getAttribute('href'),
    meta: [...p.querySelectorAll('.post__meta')].pop().textContent.trim(),
  })));
  for (const { href, meta } of tarjetas) {
    await page.goto(`/${href}`);
    const enArticulo = await page.locator('.estacion__texto .meta').last().innerText();
    expect(enArticulo.replace(/\s+/g, ' '), href).toContain(meta.replace(/\s+/g, ' '));
  }
});

test('el sitemap incluye los 7 artículos', async ({ request }) => {
  const xml = await (await request.get('/sitemap.xml')).text();
  for (const { archivo } of ARTICULOS) expect(xml).toContain(`<loc>https://nyworkcafe.com/${archivo}</loc>`);
});
