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
  test.skip(info.project.name === 'movil', 'a 390 px no hay scrub: el hero es un vídeo en bucle');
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
  // El header tiene 7 paradas en escritorio (saltar al contenido, logo, Carta, 3 enlaces, carrito):
  // el CTA es la 8.ª. Margen de una: 9 como mucho, y todo lo anterior debe ser del header.
  let encontrado = false;
  const antes = [];
  for (let i = 0; i < 9 && !encontrado; i++) {
    await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
    const r = await page.evaluate(() => ({
      cta: (document.activeElement?.textContent || '').trim() === 'Ver la carta',
      header: document.activeElement?.closest('#site-header') !== null,
    }));
    encontrado = r.cta;
    if (!r.cta) antes.push(r.header);
  }
  expect(encontrado).toBe(true);
  expect(antes.every(Boolean), 'antes del CTA solo hay paradas del header').toBe(true);
  await expect(page.locator(':focus')).toBeInViewport();
});

test('mapa estático enlazado a Google Maps', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page.locator('a[href*="google.com/maps"] img[src*="mapa.webp"]')).toHaveCount(1);
  await expect(page.locator('iframe')).toHaveCount(0);
  // El nombre del enlace es la acción; el crédito de OpenStreetMap se ve, pero fuera del enlace.
  const enlace = page.locator('a.mapa');
  await expect(enlace).toHaveAccessibleName(/^Abrir .+ en Google Maps$/);
  await expect(enlace).not.toContainText('OpenStreetMap');
  await expect(page.locator('.mapa__credito')).toContainText('OpenStreetMap');
  await expect(page.locator('a .mapa__credito')).toHaveCount(0);
});

test('"centro de Manizales" solo en el titular del hero', async ({ page }) => {
  await page.goto('/index.html');
  const titulos = await page.locator('main :is(h1, h2, h3)').allInnerTexts();
  const conCentro = titulos.filter((t) => /centro de Manizales/i.test(t.replace(/\s+/g, ' ')));
  expect(conCentro).toEqual([expect.stringMatching(/^Café estilo Nueva York en el centro de Manizales$/)]);
});

test('pasado el hero, sus enlaces (ya invisibles) no reciben foco', async ({ page, browserName }, info) => {
  test.skip(info.project.name === 'movil', 'el fundido del texto es del scrub (modo full); a 390 px no hay scrub');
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

// Contraste del titular sobre la foto del corte visual: crema contra el píxel más claro que
// queda detrás del texto (se oculta el texto, se captura su caja y se mide). Brief: 4,5:1.
test.describe('corte visual', () => {
  test.use({ reducedMotion: 'reduce' });
  test('el titular del corte visual mide 4,5:1 contra lo más claro de la foto detrás', async ({ page }) => {
    await page.goto('/index.html');
    const h = page.locator('#space-title');
    await h.scrollIntoViewIfNeeded();
    await expect(page.locator('.space .visual-break > img')).toHaveJSProperty('complete', true);
    await page.evaluate(() => document.querySelector('.space .visual-break > img').decode());
    await h.evaluate((e) => { e.style.color = 'transparent'; });
    const png = (await h.screenshot({ animations: 'disabled' })).toString('base64');
    const razon = await page.evaluate(async (b64) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + b64;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const x = c.getContext('2d');
      x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      let max = 0;
      for (let i = 0; i < d.length; i += 4) max = Math.max(max, 0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]));
      const crema = 0.2126 * lin(0xf4) + 0.7152 * lin(0xe5) + 0.0722 * lin(0xd3);
      return (crema + 0.05) / (max + 0.05);
    }, png);
    expect(razon).toBeGreaterThanOrEqual(4.5);
  });
});
