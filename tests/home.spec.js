import { test, expect } from '@playwright/test';

// Home: la historia en 7 secciones y el hero que avanza con el scroll.

test('secciones en el orden de la historia', async ({ page }) => {
  await page.goto('/index.html');
  expect(await page.$$eval('main > section[data-section]', (s) => s.map((x) => x.dataset.section)))
    .toEqual(['hook', 'introduce', 'offer', 'ritual', 'space', 'private', 'invite']);
});

test('sin contadores ni cifras sin respaldo', async ({ page }) => {
  await page.goto('/index.html');
  const texto = (await page.locator('body').innerText()).toUpperCase();
  expect(texto).not.toContain('AÑOS DE EXPERIENCIA');
  expect(texto).not.toContain('CLIENTES FELICES');
});

test('el hero avanza con el scroll', async ({ page }, info) => {
  test.skip(info.project.name !== 'escritorio', 'el scrub es de escritorio');
  await page.goto('/index.html');
  const canvas = page.locator('[data-section="hook"] canvas');
  await expect(canvas).toHaveAttribute('data-frame', '1', { timeout: 10000 });
  await page.mouse.move(700, 450);
  await page.mouse.wheel(0, 600);
  await expect.poll(async () => Number(await canvas.getAttribute('data-frame')), { timeout: 5000 }).toBeGreaterThan(1);
});

test('póster visible mientras cargan los fotogramas', async ({ page }, info) => {
  test.skip(info.project.name === 'movil', 'en móvil no hay secuencia');
  await page.route('**/hero-seq/**', async (route) => {
    await new Promise((r) => setTimeout(r, 3000));
    await route.continue().catch(() => {});
  });
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
  await expect(page.locator('.hero-poster')).toBeVisible();
  await expect(page.locator('[data-section="hook"] canvas')).not.toHaveAttribute('data-frame', /.+/);
});

test('móvil: vídeo en bucle con póster y sin pin', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'se comprueba a 390 px');
  await page.goto('/index.html');
  const video = page.locator('video.hero-video');
  await expect(video).toBeVisible();
  await expect(video).toHaveAttribute('poster', /hero-movil-poster\.webp/);
  expect(await video.evaluate((v) => v.loop && v.muted)).toBe(true);
  await expect(page.locator('[data-section="hook"] canvas')).toBeHidden();
  await expect(page.locator('.pin-spacer')).toHaveCount(0);
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('reduced motion: solo póster', async ({ page }) => {
    await page.goto('/index.html');
    await expect(page.locator('video.hero-video')).toBeHidden();
    await expect(page.locator('[data-section="hook"] canvas')).toBeHidden();
    await expect(page.locator('.hero-poster')).toBeVisible();
    await expect(page.locator('.pin-spacer')).toHaveCount(0);
  });
});

test('CTA alcanzable con teclado', async ({ page, browserName }) => {
  await page.goto('/index.html');
  let encontrado = false;
  for (let i = 0; i < 8 && !encontrado; i++) {
    await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
    encontrado = await page.evaluate(() => (document.activeElement?.textContent || '').trim() === 'Ver la carta');
  }
  expect(encontrado).toBe(true);
  await expect(page.locator(':focus')).toBeInViewport();
});

test('mapa estático enlazado a Google Maps', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page.locator('a[href*="google.com/maps"] img[src*="mapa.webp"]')).toHaveCount(1);
  await expect(page.locator('iframe')).toHaveCount(0);
});

test('pasado el hero, sus enlaces (ya invisibles) no reciben foco', async ({ page, browserName }, info) => {
  test.skip(info.project.name !== 'escritorio' && info.project.name !== 'webkit', 'el fundido del texto es del scrub de escritorio');
  await page.goto('/index.html');
  await page.evaluate(() => NYWMotion.ready);
  await expect(page.locator('[data-section="hook"] canvas')).toHaveAttribute('data-frame', /\d+/, { timeout: 10000 });
  await page.evaluate(() => {
    const y = document.querySelector('[data-section="introduce"]').getBoundingClientRect().top + window.scrollY;
    NYWMotion.lenis ? NYWMotion.lenis.scrollTo(y, { immediate: true }) : window.scrollTo(0, y);
  });
  await expect.poll(() => page.evaluate(() => document.querySelector('.hook__body').inert), { timeout: 5000 }).toBe(true);
  await page.locator('.intro a.cta-link').evaluate((a) => a.focus({ preventScroll: true }));
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Shift+Tab' : 'Shift+Tab');
  const r = await page.evaluate(() => {
    const a = document.activeElement;
    let o = 1;
    for (let e = a; e && e.nodeType === 1; e = e.parentElement) o *= +getComputedStyle(e).opacity;
    return { enHero: !!a.closest('.hook__body'), opacidad: o };
  });
  expect(r.enHero).toBe(false);
  expect(r.opacidad).toBeGreaterThan(0.5);
  // De vuelta arriba, el texto del hero vuelve a ser accesible.
  await page.evaluate(() => (NYWMotion.lenis ? NYWMotion.lenis.scrollTo(0, { immediate: true }) : window.scrollTo(0, 0)));
  await expect.poll(() => page.evaluate(() => document.querySelector('.hook__body').inert), { timeout: 5000 }).toBe(false);
});
