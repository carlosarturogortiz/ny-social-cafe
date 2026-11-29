import { test, expect } from '@playwright/test';
import { PAGINAS } from './paginas.js';

const motion = (page) => page.locator('html').getAttribute('data-motion');

async function sinErrores(page, fn) {
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await fn();
  expect(errores).toEqual([]);
}

test('escritorio y tablet: modo full con Lenis', async ({ page }, info) => {
  test.skip(info.project.name === 'movil');
  await page.goto('/index.html');
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'full');
  await expect(page.locator('html')).toHaveClass(/js-motion/);
  await expect(page.locator('html')).toHaveClass(/lenis/);
  expect(await page.evaluate(() => NYWMotion.lenis !== null && NYWMotion.mode)).toBe('full');
});

test('móvil: sin Lenis ni parallax', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil');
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
  test.skip(info.project.name === 'movil');
  await page.goto('/index.html');
  expect(await page.locator('[data-parallax]').count()).toBeGreaterThanOrEqual(1);
  const img = page.locator('[data-parallax]').first();
  await img.scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  expect(await img.evaluate((e) => getComputedStyle(e).transform)).not.toBe('none');
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('todo visible al cargar', async ({ page }) => {
    await page.goto('/index.html');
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
    await page.waitForTimeout(300);
  });
  await expect(page.locator('html')).not.toHaveClass(/js-motion/);
  const els = await page.locator('[data-reveal]').all();
  expect(els.length).toBeGreaterThanOrEqual(1);
  for (const el of els) expect(await el.evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
});

test('el carrito detiene Lenis mientras está abierto', async ({ page }, info) => {
  test.skip(info.project.name === 'movil');
  await page.goto('/index.html');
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
  test.skip(info.project.name !== 'movil');
  await page.goto('/index.html');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe('auto');
});
