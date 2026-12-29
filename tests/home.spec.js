import { test, expect } from '@playwright/test';

// Home: la historia en 7 secciones. La sección de banners (la animación del Latte Frío con el scroll) se prueba en banners.spec.js.

test('secciones en el orden de la historia', async ({ page }) => {
  await page.goto('/index.html');
  expect(await page.$$eval('main > section[data-section]', (s) => s.map((x) => x.dataset.section)))
    .toEqual(['banners', 'introduce', 'offer', 'ritual', 'space', 'private', 'invite']);
});

test('sin contadores ni cifras sin respaldo', async ({ page }) => {
  await page.goto('/index.html');
  const texto = (await page.locator('body').innerText()).toUpperCase();
  expect(texto).not.toContain('AÑOS DE EXPERIENCIA');
  expect(texto).not.toContain('CLIENTES FELICES');
});

test('CTA alcanzable con teclado', async ({ page, browserName }) => {
  await page.goto('/index.html');
  // El header tiene 7 paradas en escritorio (saltar al contenido, logo, Carta, 3 enlaces, carrito):
  // el CTA del banner 01 es la 8.ª. Margen de una: 9 como mucho, y todo lo anterior debe ser del header.
  let encontrado = false;
  const antes = [];
  for (let i = 0; i < 9 && !encontrado; i++) {
    await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
    const r = await page.evaluate(() => ({
      cta: (document.activeElement?.textContent || '').trim() === 'Ver la carta' && !!document.activeElement.closest('.banner[data-banner="1"]'),
      header: document.activeElement?.closest('#site-header') !== null,
    }));
    encontrado = r.cta;
    if (!r.cta) antes.push(r.header);
  }
  expect(encontrado).toBe(true);
  expect(antes.every(Boolean), 'antes del CTA solo hay paradas del header').toBe(true);
  await expect(page.locator(':focus')).toBeInViewport();
});

// El mapa plano (mapa.webp) lo reemplazó la escena "Del aire a la esquina" (2026-12-28, tests/home-ubicacion.spec.js):
// su botón abre Google Maps y el crédito de OpenStreetMap sigue a la vista.
test('la ubicación enlazada a Google Maps, sin iframe', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page.locator('section[data-section="invite"] a[href*="google.com/maps"]')).toHaveCount(2);
  await expect(page.locator('iframe')).toHaveCount(0);
  // El nombre del enlace es la acción; el crédito de OpenStreetMap se ve, pero fuera del enlace.
  const enlace = page.locator('a.ubicacion__mapa');
  await expect(enlace).toHaveAccessibleName(/^Abrir .+ en Google Maps$/);
  await expect(enlace).not.toContainText('OpenStreetMap');
  await expect(page.locator('.mapa__credito')).toContainText('OpenStreetMap');
  await expect(page.locator('a .mapa__credito')).toHaveCount(0);
});

test('"centro de Manizales" solo en el h1 del banner 01', async ({ page }) => {
  await page.goto('/index.html');
  // textContent: los títulos de los banners van en mayúsculas por CSS (innerText las devolvería así).
  const titulos = await page.locator('main :is(h1, h2, h3)').evaluateAll((l) => l.map((e) => e.textContent));
  const conCentro = titulos.filter((t) => /centro de Manizales/i.test(t.replace(/\s+/g, ' ')));
  expect(conCentro).toEqual([expect.stringMatching(/^Café estilo Nueva York en el centro de Manizales$/)]);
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

// Foto de Nueva York de fondo en La carta (el Empire State; el cierre tenía la pasarela del puente de Brooklyn de noche
// hasta que llegó la escena de la ubicación, 2026-12-28), tonos café oscuros con velos de carbón: cada texto contra el píxel más claro que queda detrás (se ocultan los
// textos, se captura la caja y se mide; con color semitransparente, mezclado con ese píxel). Texto grande 3:1, el resto
// 4,5:1. Decorativas (alt vacío), perezosas y sin pedirse al cargar la página.
test('foto de fondo de La carta: decorativa, perezosa y con el texto en AA delante', async ({ page }) => {
  const pedidas = [];
  page.on('request', (r) => { if (/\/assets\/img\/ny\/(empire|brooklyn-pasarela-noche)-/.test(r.url())) pedidas.push(r.url()); });
  await page.goto('/index.html');
  await page.waitForLoadState('load');
  expect(pedidas, 'nada se pide arriba del todo').toEqual([]);
  const casos = [
    ['.offer__foto', ['#carta-title', '#carta .section__head .lede']],
  ];
  for (const [capa, textos] of casos) {
    const img = page.locator(`${capa} > img`);
    await expect(img).toHaveAttribute('alt', '');
    await expect(img).toHaveAttribute('loading', 'lazy');
    await page.locator(textos[0]).scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await expect.poll(() => img.evaluate((e) => e.complete && e.naturalWidth > 0), { timeout: 10000 }).toBe(true);
    await img.evaluate((e) => e.decode());
    const z = await page.locator(capa).evaluate((e) => +getComputedStyle(e).zIndex);
    expect(z).toBeLessThan(0);
    for (const sel of textos) {
      const els = page.locator(sel);
      for (let i = 0; i < await els.count(); i++) {
        const el = els.nth(i);
        await el.scrollIntoViewIfNeeded();
        await page.waitForTimeout(700); // fin de la entrada (data-reveal)
        const est = await el.evaluate((e) => { const c = getComputedStyle(e); return { c: c.color.match(/[\d.]+/g).map(Number), px: parseFloat(c.fontSize), peso: +c.fontWeight }; });
        const tapa = await page.addStyleTag({ content: `${sel}, ${sel} * { color: transparent !important; border-color: transparent !important; text-decoration-color: transparent !important; } ${sel} svg { visibility: hidden !important; }` });
        const png = (await el.screenshot({ animations: 'disabled' })).toString('base64');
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
        expect(peor, `${sel}[${i}] (${est.px}px)`).toBeGreaterThanOrEqual(grande ? 3 : 4.5);
      }
    }
  }
});
