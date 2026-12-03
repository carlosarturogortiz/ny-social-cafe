import { test, expect } from '@playwright/test';
import { PAGINAS } from './paginas.js';

const motion = (page) => page.locator('html').getAttribute('data-motion');
const listo = (page) => page.evaluate(() => NYWMotion.ready);
const TACTIL = '(hover: none) and (pointer: coarse)';

async function sinErrores(page, fn) {
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await fn();
  expect(errores).toEqual([]);
}

test('escritorio y tablet con ratón: modo full con Lenis', async ({ page }, info) => {
  test.skip(info.project.name === 'movil', 'a 390 px el modo es mobile: sin Lenis ni parallax');
  await page.goto('/index.html');
  // El proyecto tablet no emula pantalla táctil: puntero fino, así que va en full.
  expect(await page.evaluate((q) => matchMedia(q).matches, TACTIL)).toBe(false);
  await listo(page);
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'full');
  await expect(page.locator('html')).toHaveClass(/js-motion/);
  await expect(page.locator('html')).toHaveClass(/lenis/);
  expect(await page.evaluate(() => NYWMotion.lenis !== null && NYWMotion.mode)).toBe('full');
});

test('móvil: sin Lenis ni parallax', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'el modo mobile se da por debajo de 768 px; los demás proyectos van en full');
  await page.goto('/index.html');
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'mobile');
  await expect(page.locator('html')).not.toHaveClass(/lenis/);
  expect(await page.evaluate(() => NYWMotion.lenis)).toBeNull();
  expect(await page.locator('[data-parallax]').count()).toBeGreaterThanOrEqual(1);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(300);
  for (const el of await page.locator('[data-parallax]').all()) {
    expect(await el.evaluate((e) => getComputedStyle(e).transform)).toBe('none');
  }
});

test('escritorio: el parallax mueve la imagen', async ({ page }, info) => {
  test.skip(info.project.name === 'movil', 'a 390 px el modo es mobile: sin Lenis ni parallax');
  await page.goto('/index.html');
  await listo(page);
  expect(await page.locator('[data-parallax]').count()).toBeGreaterThanOrEqual(1);
  const img = page.locator('[data-parallax]').first();
  await img.scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  expect(await img.evaluate((e) => getComputedStyle(e).transform)).not.toBe('none');
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('todo visible al cargar y sin descargar GSAP ni Lenis', async ({ page }) => {
    const vendor = [];
    page.on('request', (r) => { if (r.url().includes('/vendor/') && r.url().endsWith('.js')) vendor.push(r.url()); });
    await page.goto('/index.html');
    await listo(page);
    await page.waitForTimeout(300);
    expect(vendor).toEqual([]);
    expect(await motion(page)).toBe('reduced');
    await expect(page.locator('html')).not.toHaveClass(/js-motion/);
    await expect(page.locator('html')).not.toHaveClass(/lenis/);
    const els = await page.locator('[data-reveal]').all();
    expect(els.length).toBeGreaterThanOrEqual(1);
    for (const el of els) expect(await el.evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
  });
});

test('al bajar hasta el final, todos los reveals terminan visibles', async ({ page }) => {
  await page.goto('/index.html');
  await listo(page);
  expect(await page.locator('[data-reveal]').count()).toBeGreaterThanOrEqual(1);
  const alto = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= alto; y += 400) {
    await page.evaluate((v) => (window.NYWMotion && NYWMotion.lenis ? NYWMotion.lenis.scrollTo(v, { immediate: true }) : window.scrollTo(0, v)), y);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(1800);
  const ocultos = await page.evaluate(() =>
    [...document.querySelectorAll('[data-reveal]')].filter((e) => getComputedStyle(e).opacity !== '1').length);
  expect(ocultos).toBe(0);
});

test('si GSAP no carga, todo se ve', async ({ page }) => {
  await page.route('**/vendor/gsap.min.js', (r) => r.abort());
  await sinErrores(page, async () => {
    await page.goto('/index.html');
    await listo(page);
    await page.waitForTimeout(300);
  });
  await expect(page.locator('html')).not.toHaveClass(/js-motion/);
  // La entrada CSS del hook (no depende de GSAP) termina sola.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState === 'finished'));
  const els = await page.locator('[data-reveal]').all();
  expect(els.length).toBeGreaterThanOrEqual(1);
  for (const el of els) expect(await el.evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
});

test('el carrito detiene Lenis mientras está abierto', async ({ page }, info) => {
  test.skip(info.project.name === 'movil', 'a 390 px el modo es mobile: sin Lenis ni parallax');
  await page.goto('/index.html');
  await listo(page);
  await page.evaluate(() => NYWCart.openDrawer());
  await expect(page.locator('html')).toHaveClass(/lenis-stopped/);
  await page.evaluate(() => NYWCart.closeDrawer());
  await expect(page.locator('html')).not.toHaveClass(/lenis-stopped/);
});

test('ninguna página conserva .reveal y todas cargan motion.js sin errores', async ({ page }) => {
  for (const p of PAGINAS) {
    await sinErrores(page, async () => {
      await page.goto('/' + p);
      await page.waitForTimeout(150);
    });
    expect(await page.locator('.reveal').count(), p).toBe(0);
    expect(await page.locator('[data-reveal]').count(), p).toBeGreaterThanOrEqual(1);
    expect(await motion(page), p).not.toBeNull();
  }
});

test('móvil: sin smooth scroll nativo', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'el modo mobile se da por debajo de 768 px; los demás proyectos van en full');
  await page.goto('/index.html');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe('auto');
});

test.describe('tablet táctil', () => {
  test.use({ hasTouch: true });
  test('pantalla táctil sin hover: modo mobile (vídeo 8:7, sin Lenis ni imágenes 16:9)', async ({ page }, info) => {
    test.skip(info.project.name !== 'tablet', 'la tablet táctil se emula sobre el proyecto tablet (820 px)');
    const pedidos = [];
    page.on('request', (r) => pedidos.push(r.url()));
    await page.goto('/index.html');
    expect(await page.evaluate((q) => matchMedia(q).matches, TACTIL)).toBe(true);
    await listo(page);
    expect(await motion(page)).toBe('mobile');
    expect(await page.evaluate(() => NYWMotion.lenis)).toBeNull();
    await expect(page.locator('canvas')).toHaveCount(0);
    // El hook lleva los dos vídeos como data-src (el de escritorio y el móvil); en una tablet táctil se carga el móvil.
    await expect(page.locator('video.latte-video')).toHaveAttribute('data-src-movil', /latte-movil\.mp4$/);
    await expect.poll(() => page.locator('video.latte-video').evaluate((v) => v.currentSrc)).toMatch(/latte-movil\.mp4$/);
    // Sin el 16:9: ni el vídeo de escritorio ni imágenes 16:9 pedidas por la página (los <link rel=preload> se
    // excluyen: el emulador evalúa su media con la pantalla del descriptor, no con el viewport).
    expect(pedidos.filter((u) => u.includes('latte-escritorio.mp4'))).toEqual([]);
    expect(await page.evaluate(() => performance.getEntriesByType('resource')
      .filter((e) => /latte\/k\d-(960|1600|1920)\.webp/.test(e.name) && e.initiatorType !== 'link').length)).toBe(0);
    expect(pedidos.filter((u) => u.includes('lenis.min.js'))).toEqual([]);
  });
});

test('GSAP se pide solo después del evento load', async ({ page }, info) => {
  for (const p of ['index.html', 'bebidas-calientes.html', 'brunch-privados.html']) {
    await page.goto('/' + p);
    await listo(page);
    const r = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      const v = performance.getEntriesByType('resource').filter((e) => e.name.includes('/vendor/') && e.name.endsWith('.js'));
      return { load: nav.loadEventStart, vendor: v.map((e) => [e.name.split('/').pop(), e.startTime]) };
    });
    const nombres = r.vendor.map((v) => v[0]).sort();
    expect(nombres, p).toEqual(info.project.name === 'movil'
      ? ['ScrollTrigger.min.js', 'gsap.min.js']
      : ['ScrollTrigger.min.js', 'gsap.min.js', 'lenis.min.js']);
    for (const [n, t] of r.vendor) expect(t, `${p} ${n}`).toBeGreaterThanOrEqual(r.load);
    await expect(page.locator('html')).toHaveClass(/js-motion/);
  }
});

test('el h1 no parpadea: su opacidad nunca baja tras el primer pintado', async ({ page }) => {
  await page.addInitScript(() => {
    window.__op = [];
    const t = () => {
      const h = document.querySelector('h1');
      if (h) window.__op.push(+getComputedStyle(h).opacity);
      requestAnimationFrame(t);
    };
    requestAnimationFrame(t);
  });
  for (const p of ['index.html', 'bebidas-calientes.html', 'brunch-privados.html', 'nosotros.html']) {
    await page.goto('/' + p);
    await listo(page);
    await page.waitForTimeout(1500);
    const op = await page.evaluate(() => window.__op);
    expect(op.length, p).toBeGreaterThan(5);
    let max = 0, caida = 0;
    for (const o of op) { max = Math.max(max, o); caida = Math.max(caida, max - o); }
    expect(caida, p).toBeLessThan(0.01);
    expect(op[op.length - 1], p).toBe(1);
  }
});
