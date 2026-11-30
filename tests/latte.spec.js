import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Home: la historia del Latte Frío en la sección hook (NYWLatte, latte-sequence.js).
// En pantallas anchas con ratón (modo full) el escenario se fija y el scroll cambia de fotograma y de paso;
// en móvil, tablets táctiles, pantallas en vertical y con reduced motion los tres pasos se apilan.

const catalogo = JSON.parse(readFileSync(new URL('./fixtures/catalogo.json', import.meta.url), 'utf8'));
const precioCO = (n) => '$' + n.toLocaleString('de-DE');
const latte = Object.fromEntries(catalogo['bebidas-frias.html']
  .filter(([n]) => /^Latte Frío \([PMG]\)$/.test(n))
  .map(([n, p]) => [n.match(/\(([PMG])\)/)[1], p]));

const listo = (page) => page.evaluate(() => NYWMotion.ready);
// ¿Esta vista hace la secuencia con scrub? Solo en modo full y con la pantalla apaisada.
const conSecuencia = (page) => page.evaluate(() => NYWMotion.mode === 'full' && !!window.NYWLatte && matchMedia(NYWLatte.ANCHO).matches);
const ir = (page, y) => page.evaluate((v) => (NYWMotion.lenis ? NYWMotion.lenis.scrollTo(v, { immediate: true }) : window.scrollTo(0, v)), y);
// Final del recorrido fijado (un poco antes, para seguir dentro del pin).
const finDelPin = (page) => page.evaluate(() => ScrollTrigger.getAll().find((t) => t.pin).end - 4);

async function secuenciaLista(page, info) {
  test.skip(!['escritorio', 'webkit'].includes(info.project.name), 'la secuencia con scrub es solo para pantallas apaisadas con ratón (1440 × 900); a 390 px y en la tablet vertical los pasos se apilan');
  await page.goto('/index.html');
  await listo(page);
  expect(await conSecuencia(page)).toBe(true);
  await expect(page.locator('.latte-canvas')).toHaveAttribute('data-frame', '1', { timeout: 10000 });
}

test('tres pasos en orden con el h1 en el 01', async ({ page }) => {
  await page.goto('/index.html');
  const hook = page.locator('main > section.hook[data-section="hook"]');
  await expect(hook).toHaveCount(1);
  expect(await hook.locator('.hook__stage > ol.latte-pasos > li').evaluateAll((l) => l.map((x) => x.dataset.paso))).toEqual(['1', '2', '3']);
  await expect(hook.locator('li[data-paso="1"] h1#hook-title')).toHaveCount(1);
  await expect(hook.locator('h1')).toHaveCount(1);
  await expect(page.locator('#hook-title')).toHaveText('Café estilo Nueva York en el centro de Manizales');
  await expect(page.locator('#hook-title em')).toHaveText('Nueva York');
  for (const n of ['2', '3']) await expect(hook.locator(`li[data-paso="${n}"] h2`)).toHaveCount(1);
  // El medio: póster, lienzo y vídeo dentro de .hook__media.
  for (const sel of ['picture.latte-poster', 'canvas.latte-canvas', 'video.latte-video']) {
    await expect(hook.locator(`.hook__stage > .hook__media > ${sel}`)).toHaveCount(1);
  }
});

test('el paso 03 muestra los precios reales del Latte Frío', async ({ page }) => {
  expect(latte).toEqual({ P: 7500, M: 8500, G: 10500 });
  await page.goto('/index.html');
  const paso = page.locator('li[data-paso="3"]');
  const texto = (await paso.textContent()).replace(/\s+/g, ' ');
  expect(texto).toContain('Suave y sedoso sobre hielo');
  for (const t of ['P', 'M', 'G']) {
    await expect(paso.locator(`.latte-precios [data-talla="${t}"] .precio`)).toHaveText(precioCO(latte[t]));
  }
  // Solo G tiene onzas conocidas (16 oz); P y M no llevan onzas.
  await expect(paso.locator('.latte-precios [data-talla="G"]')).toContainText('16 oz');
  for (const t of ['P', 'M']) await expect(paso.locator(`.latte-precios [data-talla="${t}"]`)).not.toContainText('oz');
  // Las acciones del cierre: la carta de la home y WhatsApp con el mensaje de siempre.
  await expect(paso.locator('a[href="#carta"]')).toHaveText(/Ver la carta/);
  await expect(paso.locator('a[href="https://wa.me/573102017139?text=Hola%2C%20quisiera%20hacer%20un%20pedido"]')).toHaveCount(1);
});

test('el scroll avanza y retrocede fotograma y paso', async ({ page }, info) => {
  await secuenciaLista(page, info);
  const canvas = page.locator('.latte-canvas');
  await expect(canvas).toHaveAttribute('data-step', '1');
  await expect(page.locator('li[data-paso="1"]')).toHaveAttribute('data-activo', '');
  await ir(page, await finDelPin(page));
  await expect(canvas).toHaveAttribute('data-step', '3', { timeout: 5000 });
  await expect(canvas).toHaveAttribute('data-frame', '4', { timeout: 5000 });
  await expect(page.locator('li[data-paso="3"]')).toHaveAttribute('data-activo', '');
  await expect(page.locator('li[data-paso="1"]')).not.toHaveAttribute('data-activo', '');
  // Al final se ven los precios, debajo de los tres vasos.
  for (const t of ['P', 'M', 'G']) await expect(page.locator(`.latte-precios [data-talla="${t}"]`)).toBeVisible();
  await ir(page, 0);
  await expect(canvas).toHaveAttribute('data-step', '1', { timeout: 5000 });
  await expect(canvas).toHaveAttribute('data-frame', '1', { timeout: 5000 });
  await expect(page.locator('li[data-paso="1"]')).toHaveAttribute('data-activo', '');
});

test('pasos inactivos inert y "Ver la carta" alcanzable', async ({ page, browserName }, info) => {
  await secuenciaLista(page, info);
  const inert = () => page.locator('ol.latte-pasos > li').evaluateAll((l) => l.map((x) => x.inert));
  expect(await inert()).toEqual([false, true, true]);
  await ir(page, await finDelPin(page));
  await expect.poll(inert, { timeout: 5000 }).toEqual([true, true, false]);
  // Desde el último control del header, Tab salta los pasos inertes y llega al CTA del paso 3.
  await page.locator('#cart-nav-btn').evaluate((b) => b.focus({ preventScroll: true }));
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
  const r = await page.evaluate(() => ({
    texto: (document.activeElement.textContent || '').trim(),
    paso: document.activeElement.closest('li[data-paso]')?.dataset.paso,
  }));
  expect(r).toEqual({ texto: 'Ver la carta', paso: '3' });
  await expect(page.locator(':focus')).toBeInViewport();
});

test('póster visible mientras cargan los fotogramas', async ({ page }) => {
  // En todos los modos: el póster está a la vista desde el primer pintado; el lienzo no pinta nada aún.
  await page.route('**/img/latte/**', async (route) => {
    await new Promise((r) => setTimeout(r, 3000));
    await route.continue().catch(() => {});
  });
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
  await expect(page.locator('.latte-poster')).toBeVisible();
  await expect(page.locator('.latte-canvas')).not.toHaveAttribute('data-frame', /.+/);
});

async function apilado(page) {
  await page.goto('/index.html');
  await listo(page);
  expect(await page.evaluate(() => NYWMotion.mode)).toBe('mobile');
  await expect(page.locator('.latte-canvas')).toBeHidden();
  await expect(page.locator('.pin-spacer')).toHaveCount(0);
  const video = page.locator('video.latte-video');
  if (await video.getAttribute('data-src')) {
    await expect(video).toBeVisible();
    await expect(video).toHaveAttribute('poster', /latte/);
    expect(await video.evaluate((v) => v.loop && v.muted && v.playsInline)).toBe(true);
  } else {
    await expect(video).toBeHidden();
    await expect(page.locator('.latte-poster')).toBeVisible();
  }
  // Los tres pasos se leen uno tras otro, sin inert, cada uno con su imagen vertical.
  for (const n of ['1', '2', '3']) {
    const li = page.locator(`li[data-paso="${n}"]`);
    await li.scrollIntoViewIfNeeded();
    await expect(li).toBeVisible();
    expect(await li.evaluate((x) => x.inert)).toBe(false);
  }
  for (const n of ['2', '3']) {
    const img = page.locator(`li[data-paso="${n}"] .paso__img img`);
    await img.scrollIntoViewIfNeeded();
    await expect(img).toBeVisible();
    await expect.poll(() => img.evaluate((i) => i.complete && i.naturalWidth > 0 && i.currentSrc), { timeout: 5000 }).toMatch(/latte\/k\d-v-\d+\.webp$/);
  }
}

// Fotogramas 16:9 pedidos por la página (imágenes o la secuencia), sin contar los <link rel=preload>:
// el emulador de Playwright evalúa su media con la pantalla del descriptor (1920 × 1080), no con el
// viewport; en un teléfono real la pantalla es el viewport (el LCP se mide aparte, con el perfil estricto).
const fotogramas169 = (page) => page.evaluate(() => performance.getEntriesByType('resource')
  .filter((e) => /latte\/k\d-(960|1600|1920)\.webp/.test(e.name) && e.initiatorType !== 'link')
  .map((e) => e.name));

test('móvil: vídeo o póster, sin pin ni canvas', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'se comprueba a 390 px');
  await apilado(page);
  expect(await page.locator('.latte-poster img').evaluate((i) => i.currentSrc)).toMatch(/latte\/k1-v-\d+\.webp$/);
  expect(await fotogramas169(page)).toEqual([]);
});

test.describe('tablet táctil', () => {
  test.use({ hasTouch: true });
  test('tablet táctil: vídeo o póster, sin pin ni canvas', async ({ page }, info) => {
    test.skip(info.project.name !== 'tablet', 'la tablet táctil se emula sobre el proyecto tablet (820 px)');
    await apilado(page);
    expect(await fotogramas169(page)).toEqual([]);
  });
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('reduced motion: póster de K3 (latte terminado) y los tres textos visibles', async ({ page }) => {
    await page.goto('/index.html');
    await listo(page);
    const img = page.locator('.latte-poster img');
    await expect(img).toBeVisible();
    await expect.poll(() => img.evaluate((i) => i.complete && i.currentSrc)).toMatch(/latte\/k3(-v)?-\d+\.webp$/);
    await expect(page.locator('.latte-canvas')).toBeHidden();
    await expect(page.locator('video.latte-video')).toBeHidden();
    await expect(page.locator('.pin-spacer')).toHaveCount(0);
    for (const n of ['1', '2', '3']) {
      const li = page.locator(`li[data-paso="${n}"]`);
      await li.scrollIntoViewIfNeeded();
      await expect(li.locator('h1, h2')).toBeVisible();
      expect(await li.evaluate((x) => x.inert)).toBe(false);
    }
    // Sin imágenes por paso: solo el póster.
    await expect(page.locator('.paso__img img').first()).toBeHidden();
    for (const t of ['P', 'M', 'G']) await expect(page.locator(`.latte-precios [data-talla="${t}"]`)).toBeVisible();
  });
});

// Razón de contraste WCAG entre dos colores CSS rgb()/rgba() opacos.
const contrasteEnPagina = () => {
  window.__contraste = (a, b) => {
    const lum = (c) => {
      const [r, g, bl] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
      return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    };
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  };
};

test('header claro con contraste AA sobre la sección y oscuro al salir', async ({ page, browserName }) => {
  await page.addInitScript(contrasteEnPagina);
  await page.goto('/index.html');
  await listo(page);
  const header = page.locator('#site-header');
  await expect(header).toHaveClass(/is-claro/);
  const medir = () => page.evaluate(() => {
    const h = document.getElementById('site-header');
    const fondo = getComputedStyle(h).backgroundColor;
    const textos = [...h.querySelectorAll('.nav__link, .icon-btn')].filter((e) => e.getClientRects().length);
    return {
      fondo,
      min: Math.min(...textos.map((e) => __contraste(getComputedStyle(e).color, fondo))),
      oscuro: __contraste(fondo, 'rgb(0, 0, 0)') < 1.5,
    };
  });
  await expect.poll(async () => (await medir()).oscuro).toBe(false);
  const claro = await medir();
  expect(claro.oscuro).toBe(false);
  expect(claro.min).toBeGreaterThanOrEqual(4.5);
  // El fondo del header claro es el mismo crema del hook: no se ve una franja.
  const fondoHook = await page.locator('.hook__stage').evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(claro.fondo).toBe(fondoHook);
  // El anillo de foco se ve sobre el crema (3:1 como mínimo).
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
  const anillo = await page.evaluate(() => {
    const cs = getComputedStyle(document.activeElement);
    return { estilo: cs.outlineStyle, razon: __contraste(cs.outlineColor, getComputedStyle(document.getElementById('site-header')).backgroundColor) };
  });
  expect(anillo.estilo).not.toBe('none');
  expect(anillo.razon).toBeGreaterThanOrEqual(3);
  // Pasado el hook, el header vuelve a la pared oscura.
  const y = await page.evaluate(() => document.querySelector('[data-section="introduce"]').getBoundingClientRect().top + window.scrollY);
  await ir(page, y);
  await expect(header).not.toHaveClass(/is-claro/, { timeout: 5000 });
  // El fondo cambia con una transición de --d-2.
  await expect.poll(async () => (await medir()).oscuro, { timeout: 3000 }).toBe(true);
  const oscuro = await medir();
  expect(oscuro.min).toBeGreaterThanOrEqual(4.5);
  await ir(page, 0);
  await expect(header).toHaveClass(/is-claro/, { timeout: 5000 });
});
