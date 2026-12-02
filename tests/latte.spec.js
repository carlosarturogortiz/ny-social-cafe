import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';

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
  // El último fotograma de la secuencia: los tres vasos.
  await expect.poll(() => canvas.evaluate((c) => c.dataset.frame === c.dataset.total), { timeout: 5000 }).toBe(true);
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
  await page.route(/\/img\/latte(-seq)?\//, async (route) => {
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
    // El bucle se puede parar y volver a poner (WCAG 2.2.2), y el scroll no deshace la pausa.
    const pausa = page.locator('.latte-pausa');
    await expect(pausa).toBeVisible();
    await expect(pausa).toHaveAccessibleName('Pausar la animación');
    await expect.poll(() => video.evaluate((v) => !v.paused), { timeout: 5000 }).toBe(true);
    await pausa.click();
    await expect(pausa).toHaveAccessibleName('Reproducir la animación');
    expect(await video.evaluate((v) => v.paused)).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 3000));
    await page.waitForTimeout(300);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(500);
    expect(await video.evaluate((v) => v.paused)).toBe(true);
    await pausa.click();
    await expect(pausa).toHaveAccessibleName('Pausar la animación');
    await expect.poll(() => video.evaluate((v) => !v.paused), { timeout: 5000 }).toBe(true);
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

// Fotogramas 16:9 pedidos por la página: los fotogramas clave como imágenes (resource timing, sin contar
// los <link rel=preload>: el emulador de Playwright evalúa su media con la pantalla del descriptor,
// 1920 × 1080, no con el viewport; en un teléfono real la pantalla es el viewport) y cualquier petición a
// la secuencia latte-seq/ (se escucha en la red: una petición cuyo cuerpo no se lee no deja resource timing).
function vigilarFotogramas(page) {
  const seq = [];
  page.on('request', (r) => { if (/\/latte-seq\//.test(r.url())) seq.push(r.url()); });
  return async () => [...seq, ...(await page.evaluate(() => performance.getEntriesByType('resource')
    .filter((e) => /latte\/k\d-(960|1600|1920)\.webp/.test(e.name) && e.initiatorType !== 'link')
    .map((e) => e.name)))];
}

test('móvil: vídeo o póster, sin pin ni canvas', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'se comprueba a 390 px');
  const fotogramas169 = vigilarFotogramas(page);
  await apilado(page);
  expect(await page.locator('.latte-poster img').evaluate((i) => i.currentSrc)).toMatch(/latte\/k1-v-\d+\.webp$/);
  await page.waitForTimeout(1000); // por si la secuencia se pidiera tras ready
  expect(await fotogramas169()).toEqual([]);
});

test.describe('tablet táctil', () => {
  test.use({ hasTouch: true });
  test('tablet táctil: vídeo o póster, sin pin ni canvas', async ({ page }, info) => {
    test.skip(info.project.name !== 'tablet', 'la tablet táctil se emula sobre el proyecto tablet (820 px)');
    const fotogramas169 = vigilarFotogramas(page);
    await apilado(page);
    await page.waitForTimeout(1000); // por si la secuencia se pidiera tras ready
    expect(await fotogramas169()).toEqual([]);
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
    await expect(page.locator('.latte-pausa')).toBeHidden();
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

// Paso 3 en pantallas apaisadas de 1024 a 1440: ni el texto, ni los CTA, ni los precios pisan un vaso
// o un pitillo del último fotograma, y los precios quedan por encima del indicador 01·02·03.
// Cajas medidas a mano sobre k4-1600.webp (fracciones del fotograma 16:9: izquierda, arriba, derecha, abajo).
const VASOS_K4 = {
  'vaso P': [0.164, 0.41, 0.318, 0.79], 'pitillo P': [0.31, 0.235, 0.345, 0.45],
  'vaso M': [0.397, 0.358, 0.57, 0.79], 'pitillo M': [0.556, 0.16, 0.595, 0.37],
  'vaso G': [0.648, 0.31, 0.848, 0.79], 'pitillo G': [0.82, 0.08, 0.868, 0.31],
};
for (const [ancho, alto] of [[1024, 768], [1180, 820], [1280, 800], [1440, 900]]) {
  test(`paso 3 a ${ancho}×${alto}: CTA y precios no pisan los vasos ni el indicador`, async ({ page }, info) => {
    test.skip(!['escritorio', 'webkit'].includes(info.project.name), 'solo la secuencia con ratón');
    await page.setViewportSize({ width: ancho, height: alto });
    await secuenciaLista(page, info);
    // A lo largo del paso 3 (no solo al final): mientras el texto del paso 3 está a la vista, debajo de sus
    // líneas el lienzo solo tiene fondo (ni los vasos que entran por la izquierda ni sus pitillos).
    await page.evaluate(() => new Promise((r) => (document.readyState === 'complete' ? r() : addEventListener('load', r))));
    await expect.poll(() => page.evaluate(() => NYWLatte.estado().descargados === NYWLatte.estado().total), { timeout: 20000 }).toBe(true);
    const pin = await page.evaluate(() => { const t = ScrollTrigger.getAll().find((x) => x.pin); return { a: t.start, b: t.end }; });
    const visto = [];
    for (let s = 0.67; s <= 0.9; s += 0.02) {
      await ir(page, pin.a + (pin.b - pin.a - 4) * s);
      await page.waitForTimeout(700); // scrub (0,5 s) y transiciones del texto
      const m = await page.evaluate(debajoDelTexto, 'li[data-paso="3"] > .paso__texto');
      if (m.visible) visto.push([+s.toFixed(2), m.producto]);
    }
    expect(visto.length).toBeGreaterThan(3); // el texto sí entra antes del final
    expect(visto.filter(([, x]) => x > 0.002)).toEqual([]);
    await ir(page, await finDelPin(page));
    await expect(page.locator('.hook')).toHaveAttribute('data-final', '', { timeout: 5000 });
    // Los precios llegan un poco antes que el último fotograma (los vasos ya en su sitio): se espera a este.
    await expect.poll(() => page.locator('.latte-canvas').evaluate((c) => c.dataset.frame === c.dataset.total), { timeout: 5000 }).toBe(true);
    await expect(page.locator('li[data-paso="3"] > .acciones')).toBeVisible();
    await page.waitForTimeout(1200); // fin de las transiciones del texto y del pin
    const r = await page.evaluate((vasos) => {
      const hook = document.querySelector('.hook');
      const st = document.querySelector('.hook__stage').getBoundingClientRect();
      const v = (n) => parseFloat(hook.style.getPropertyValue(n));
      const m = { x: st.left + v('--marco-x'), y: st.top + v('--marco-y'), w: v('--marco-w'), h: v('--marco-h') };
      const caja = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
      const corta = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
      const cajasVasos = Object.entries(vasos).map(([n, [l, t, rr, b]]) => [n, { l: m.x + l * m.w, t: m.y + t * m.h, r: m.x + rr * m.w, b: m.y + b * m.h }]);
      const li = document.querySelector('li[data-paso="3"]');
      const textos = [['texto', li.querySelector('.paso__texto')], ['CTA', li.querySelector('.acciones')],
        ...[...li.querySelectorAll('.latte-precios li')].map((e) => ['precio ' + e.dataset.talla, e])];
      const choques = [];
      for (const [nt, e] of textos) for (const [nv, c] of cajasVasos) if (corta(caja(e), c)) choques.push(`${nt} × ${nv}`);
      const ind = caja(document.querySelector('.latte-indicador'));
      for (const e of li.querySelectorAll('.latte-precios li')) if (corta(caja(e), ind)) choques.push(`precio ${e.dataset.talla} × indicador`);
      const precios = [...li.querySelectorAll('.latte-precios li')].map(caja);
      return {
        marco: m.w > 0 && m.h > 0,
        choques,
        ctaUnaLinea: li.querySelector('.acciones').getBoundingClientRect().height < 64,
        preciosSobreIndicador: Math.max(...precios.map((p) => p.b)) <= ind.t,
        dentro: precios.every((p) => p.l >= st.left && p.r <= st.right && p.b <= st.bottom),
      };
    }, VASOS_K4);
    expect(r.marco).toBe(true);
    expect(r.choques).toEqual([]);
    expect(r.ctaUnaLinea).toBe(true);
    expect(r.preciosSobreIndicador).toBe(true);
    expect(r.dentro).toBe(true);
  });
}

// Píxeles del lienzo debajo de las líneas de texto de un selector (rects de un Range, 6 px de margen).
// producto: fracción de píxeles que no son fondo (> 40 en algún canal respecto al crema del escenario);
// contraste: la menor razón WCAG entre el color del texto y esos píxeles; visible: opacidad efectiva > 0.
function debajoDelTexto(sel) {
  const el = document.querySelector(sel);
  const c = document.querySelector('.latte-canvas');
  const ctx = c.getContext('2d');
  const cr = c.getBoundingClientRect();
  const k = c.width / cr.width;
  const rgb = (v) => v.match(/[\d.]+/g).slice(0, 3).map(Number);
  const fondo = rgb(getComputedStyle(document.querySelector('.hook__stage')).backgroundColor);
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  let visible = 1;
  for (let e = el; e && e !== document.body; e = e.parentElement) {
    const cs = getComputedStyle(e);
    if (cs.visibility === 'hidden') visible = 0;
    visible *= +cs.opacity;
  }
  const textos = [el, ...el.querySelectorAll('*')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
  let tot = 0, producto = 0, contraste = 99;
  for (const t of textos) {
    const lt = lum(rgb(getComputedStyle(t).color));
    const r = document.createRange();
    r.selectNodeContents(t);
    for (const q of r.getClientRects()) {
      if (q.width < 2) continue;
      const d = ctx.getImageData(Math.round((q.left - cr.left - 6) * k), Math.round((q.top - cr.top - 6) * k), Math.round((q.width + 12) * k), Math.round((q.height + 12) * k)).data;
      for (let i = 0; i < d.length; i += 4) {
        tot++;
        if (Math.max(Math.abs(d[i] - fondo[0]), Math.abs(d[i + 1] - fondo[1]), Math.abs(d[i + 2] - fondo[2])) > 40) producto++;
        const [x, y] = [lt, lum([d[i], d[i + 1], d[i + 2]])].sort((a, b) => b - a);
        contraste = Math.min(contraste, (x + 0.05) / (y + 0.05));
      }
    }
  }
  return { visible: visible > 0.01, producto: tot ? producto / tot : 1, contraste, pixeles: tot };
}

// Granos, hielo y el chorro de café pasan por detrás del texto de los pasos 1 y 2: el velo crema del
// lienzo (solo detrás de la columna de texto) mantiene AA en todo el recorrido de cada paso.
for (const [ancho, alto] of [[1024, 768], [1440, 900]]) {
  test(`pasos 1 y 2 a ${ancho}×${alto}: el texto mantiene AA sobre el lienzo`, async ({ page }, info) => {
    await page.setViewportSize({ width: ancho, height: alto });
    await secuenciaLista(page, info);
    await expect.poll(() => page.evaluate(() => NYWLatte.estado().descargados === NYWLatte.estado().total), { timeout: 20000 }).toBe(true);
    const pin = await page.evaluate(() => { const t = ScrollTrigger.getAll().find((x) => x.pin); return { a: t.start, b: t.end }; });
    const malos = [];
    const puntos = [[1, [0.02, 0.1, 0.16, 0.2, 0.24, 0.28, 0.32]], [2, [0.36, 0.42, 0.5, 0.58, 0.64]]];
    for (const [n, ss] of puntos) {
      for (const s of ss) {
        await ir(page, pin.a + (pin.b - pin.a - 4) * s);
        await page.waitForTimeout(700);
        for (const sel of n === 1 ? ['#hook-title', 'li[data-paso="1"] .lede'] : ['li[data-paso="2"] h2', 'li[data-paso="2"] .lede']) {
          const m = await page.evaluate(debajoDelTexto, sel);
          expect(m.pixeles).toBeGreaterThan(0);
          if (m.contraste < 4.5) malos.push(`${sel} @${s}: ${m.contraste.toFixed(2)}`);
        }
      }
    }
    expect(malos).toEqual([]);
  });
}

// El texto, el número y el indicador 01·02·03 empiezan donde empieza el contenido de .container (el logo).
for (const [ancho, alto] of [[1024, 768], [1280, 800], [1440, 900]]) {
  test(`a ${ancho}×${alto} el texto del hook se alinea con el logo`, async ({ page }, info) => {
    await page.setViewportSize({ width: ancho, height: alto });
    await secuenciaLista(page, info);
    const x = await page.evaluate(() => {
      const l = (s) => Math.round(document.querySelector(s).getBoundingClientRect().left);
      return [l('#hook-title'), l('li[data-paso="1"] .paso__num'), l('li[data-paso="3"] h2'), l('.latte-indicador')];
    });
    const logo = await page.locator('#site-header .site-logo').evaluate((e) => Math.round(e.getBoundingClientRect().left));
    const intro = await page.locator('[data-section="introduce"] .container').evaluate((e) => Math.round(e.getBoundingClientRect().left + parseFloat(getComputedStyle(e).paddingLeft)));
    expect(intro).toBe(logo);
    for (const v of x) expect(Math.abs(v - logo)).toBeLessThanOrEqual(1);
  });
}

test('Tab al empezar el paso 3 llega al CTA y la historia salta a su final', async ({ page, browserName }, info) => {
  await secuenciaLista(page, info);
  const pin = await page.evaluate(() => { const t = ScrollTrigger.getAll().find((x) => x.pin); return { a: t.start, b: t.end }; });
  await ir(page, pin.a + (pin.b - pin.a) * 0.69);
  await expect(page.locator('.latte-canvas')).toHaveAttribute('data-step', '3', { timeout: 5000 });
  await expect(page.locator('.hook')).not.toHaveAttribute('data-final', '');
  const cta = page.locator('li[data-paso="3"] > .acciones a').first();
  // Sin data-final los CTA no se ven y no reciben el puntero…
  expect(await cta.evaluate((a) => +getComputedStyle(a.parentElement).opacity)).toBe(0);
  await page.locator('#cart-nav-btn').evaluate((b) => b.focus({ preventScroll: true }));
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
  // …pero con teclado se llega a ellos, y el foco lleva la historia a su final, con los CTA a la vista.
  await expect(cta).toBeFocused();
  await expect(page.locator('.hook')).toHaveAttribute('data-final', '', { timeout: 5000 });
  await expect.poll(() => cta.evaluate((a) => +getComputedStyle(a.parentElement).opacity), { timeout: 3000 }).toBe(1);
  await expect(cta).toBeInViewport();
  await expect(page.locator('.latte-canvas')).toHaveAttribute('data-step', '3');
});

test('scroll rápido: el lienzo nunca queda en blanco y acaba en el fotograma correcto', async ({ page }, info) => {
  await secuenciaLista(page, info);
  const pin = await page.evaluate(() => { const t = ScrollTrigger.getAll().find((x) => x.pin); return { a: t.start, b: t.end }; });
  // Diez saltos sin pausa (dos fotogramas de pantalla entre uno y otro); en cada uno, el lienzo tiene
  // un fotograma pintado: data-frame puesto y, en la zona del vaso (el tercio central), píxeles que no son
  // el fondo liso (el lienzo vacío es solo el crema del escenario).
  const r = await page.evaluate(async ({ a, b }) => {
    const c = document.querySelector('.latte-canvas');
    const ctx = c.getContext('2d');
    const fondo = getComputedStyle(document.querySelector('.hook__stage')).backgroundColor.match(/\d+/g).map(Number);
    const raf = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const enBlanco = [];
    const fr = [0.92, 0.08, 0.61, 0.33, 0.97, 0.02, 0.5, 0.79, 0.21, 1];
    for (const x of fr) {
      NYWMotion.lenis.scrollTo(a + (b - a - 4) * x, { immediate: true });
      await raf();
      const d = ctx.getImageData(Math.round(c.width / 3), 0, Math.round(c.width / 3), c.height).data;
      let dist = 0;
      for (let i = 0; i < d.length; i += 4 * 7) dist = Math.max(dist, Math.abs(d[i] - fondo[0]), Math.abs(d[i + 1] - fondo[1]), Math.abs(d[i + 2] - fondo[2]));
      if (!c.dataset.frame || dist < 60) enBlanco.push([x, c.dataset.frame, dist]);
    }
    return { enBlanco, maxVuelo: NYWLatte.estado().picoVuelo };
  }, pin);
  expect(r.enBlanco).toEqual([]);
  expect(r.maxVuelo).toBeLessThanOrEqual(6);
  await expect.poll(() => page.locator('.latte-canvas').evaluate((c) => c.dataset.frame === c.dataset.total), { timeout: 10000 }).toBe(true);
  await expect(page.locator('.latte-canvas')).toHaveAttribute('data-step', '3');
});

test('el hook no se mueve del primer pintado a la secuencia (CLS)', async ({ page }, info) => {
  test.skip(!['escritorio', 'webkit', 'movil'].includes(info.project.name), 'escritorio y móvil');
  // Se frena el primer script del body: lo que se ve es el primer pintado (sin header inyectado y sin
  // motion.js). El modo ya está fijado en el <head> y el sitio del header, reservado.
  let soltar;
  const frenado = new Promise((r) => { soltar = r; });
  await page.route(/assets\/js\/icons\.js$/, async (route) => { await frenado; await route.continue(); });
  await page.goto('/index.html', { waitUntil: 'commit' });
  await page.waitForSelector('#hook-title', { state: 'attached' });
  await page.waitForTimeout(500);
  const medir = () => page.evaluate(() => {
    const st = document.querySelector('.hook__stage').getBoundingClientRect();
    return { motion: document.documentElement.dataset.motion, top: Math.round(st.top), alto: Math.round(st.height), h1: Math.round(document.querySelector('#hook-title').getBoundingClientRect().left) };
  });
  const antes = await medir();
  soltar();
  await page.waitForLoadState('load');
  await listo(page);
  await page.waitForTimeout(300);
  const despues = await medir();
  expect(antes.motion).toBe(despues.motion);
  expect(antes).toEqual(despues);
});

// Secuencia final (vídeos del estudio exportados a webp): presupuesto de bytes, fotogramas contiguos y
// los mismos recuentos que index.html declara en segments.
const SITIO = new URL('../ny-workcafe/', import.meta.url);
const bytesDe = (dir) => readdirSync(dir, { withFileTypes: true })
  .reduce((n, e) => n + (e.isDirectory() ? bytesDe(new URL(e.name + '/', dir)) : statSync(new URL(e.name, dir)).size), 0);
const segmentosHome = () => {
  const html = readFileSync(new URL('index.html', SITIO), 'utf8');
  return [...html.matchAll(/base:\s*'assets\/img\/latte-seq\/(s\d)\/f-',\s*count:\s*(\d+),\s*pad:\s*(\d+),\s*ext:\s*'([^']+)'/g)]
    .map(([, dir, count, pad, ext]) => ({ dir, count: Number(count), pad: Number(pad), ext }));
};

test('secuencia: presupuesto de bytes y fotogramas contiguos', async ({}, info) => {
  test.skip(info.project.name !== 'escritorio', 'archivos en disco: basta con un proyecto');
  const seq = new URL('assets/img/latte-seq/', SITIO);
  const segs = segmentosHome();
  expect(segs.map((s) => s.dir)).toEqual(['s1', 's2', 's3']);
  for (const s of segs) {
    const esperados = Array.from({ length: s.count }, (_, i) => 'f-' + String(i + 1).padStart(s.pad, '0') + s.ext);
    expect(readdirSync(new URL(s.dir + '/', seq)).filter((n) => !n.startsWith('.')).sort()).toEqual(esperados);
    expect(s.count).toBeGreaterThanOrEqual(40);
  }
  expect(bytesDe(seq)).toBeLessThanOrEqual(6000000);
  expect(bytesDe(new URL('s1/', seq))).toBeLessThanOrEqual(1500000);
  const mp4 = new URL('assets/video/latte-movil.mp4', SITIO);
  expect(statSync(mp4).size).toBeLessThanOrEqual(2000000);
  expect(existsSync(new URL('assets/video/latte-movil-poster.webp', SITIO))).toBe(true);
  // El vídeo de la home apunta a ese MP4 y a su póster.
  const html = readFileSync(new URL('index.html', SITIO), 'utf8');
  expect(html).toMatch(/<video class="latte-video"[^>]*data-src="assets\/video\/latte-movil\.mp4"/);
  expect(html).toMatch(/<video class="latte-video"[^>]*data-poster="assets\/video\/latte-movil-poster\.webp"/);
});

test('secuencia: cada paso empieza en el primer fotograma de su segmento', async ({ page }, info) => {
  await secuenciaLista(page, info);
  const segs = segmentosHome();
  const inicio = [0, segs[0].count, segs[0].count + segs[1].count];
  const total = inicio[2] + segs[2].count;
  await expect(page.locator('.latte-canvas')).toHaveAttribute('data-total', String(total));
  const pin = await page.evaluate(() => { const t = ScrollTrigger.getAll().find((x) => x.pin); return { a: t.start, b: t.end }; });
  for (const k of [1, 2]) {
    // Justo después del cambio de paso: el fotograma es el primero del segmento k + 1 (base 1).
    await ir(page, pin.a + ((pin.b - pin.a) * k) / 3 + 3);
    await expect(page.locator('.latte-canvas')).toHaveAttribute('data-step', String(k + 1), { timeout: 5000 });
    await expect.poll(async () => Number(await page.locator('.latte-canvas').getAttribute('data-frame')), { timeout: 5000 })
      .toBeGreaterThanOrEqual(inicio[k] + 1);
    expect(Number(await page.locator('.latte-canvas').getAttribute('data-frame'))).toBeLessThanOrEqual(inicio[k] + 3);
  }
});

test('secuencia: solo una ventana de fotogramas decodificados', async ({ page }, info) => {
  await secuenciaLista(page, info);
  const pin = await page.evaluate(() => { const t = ScrollTrigger.getAll().find((x) => x.pin); return { a: t.start, b: t.end }; });
  await page.evaluate(() => new Promise((r) => (document.readyState === 'complete' ? r() : addEventListener('load', r))));
  let max = 0;
  for (let i = 0; i <= 12; i++) {
    await ir(page, pin.a + ((pin.b - pin.a - 4) * i) / 12);
    await page.waitForTimeout(250);
    max = Math.max(max, await page.evaluate(() => NYWLatte.estado().decodificados));
  }
  const { total, ventana } = await page.evaluate(() => NYWLatte.estado());
  expect(max).toBeGreaterThan(0);
  expect(max).toBeLessThanOrEqual(ventana);
  expect(ventana).toBeLessThan(total / 4);
});

// ---- Ola final de arreglos ----

const errores = (page) => {
  const e = [];
  page.on('pageerror', (x) => e.push(x.message));
  page.on('console', (m) => { if (m.type() === 'error') e.push(m.text()); });
  return e;
};
const inertPasos = (page) => page.locator('ol.latte-pasos > li').evaluateAll((l) => l.map((x) => x.inert));

async function estatico(page) {
  await expect(page.locator('.hook')).toHaveClass(/is-estatico/, { timeout: 10000 });
  await expect(page.locator('.hook')).not.toHaveClass(/is-secuencia/);
  await expect(page.locator('.pin-spacer')).toHaveCount(0);
  expect(await inertPasos(page)).toEqual([false, false, false]);
  for (const n of ['1', '2', '3']) {
    const li = page.locator(`li[data-paso="${n}"]`);
    await li.scrollIntoViewIfNeeded();
    await expect(li.locator('h1, h2')).toBeVisible();
    expect(await li.evaluate((x) => getComputedStyle(x).opacity + getComputedStyle(x).visibility)).toBe('1visible');
  }
  for (const t of ['P', 'M', 'G']) {
    await expect(page.locator(`.latte-precios [data-talla="${t}"] .precio`)).toBeVisible();
    await expect(page.locator(`.latte-precios [data-talla="${t}"] .precio`)).toHaveText(precioCO(latte[t]));
  }
}

test('resumen para lectores de pantalla: nombre y precios, sin inert y en el árbol de accesibilidad', async ({ page }) => {
  await page.goto('/index.html');
  await listo(page);
  const resumen = page.locator('[data-latte-resumen]');
  await expect(resumen).toHaveCount(1);
  const texto = ((await resumen.textContent()) || '').replace(/\s+/g, ' ');
  expect(texto).toContain('Latte Frío');
  expect(texto).toContain('suave y sedoso sobre hielo');
  for (const t of ['P', 'M', 'G']) expect(texto).toContain(`${t} ${t === 'G' ? '16 oz ' : ''}${precioCO(latte[t])}`);
  // No está dentro de nada inert (a diferencia de los pasos 2 y 3 en la secuencia) ni oculto a la tecnología asistiva.
  expect(await resumen.evaluate((e) => ({ inert: !!e.closest('[inert]'), oculto: !!e.closest('[aria-hidden="true"], [hidden]') }))).toEqual({ inert: false, oculto: false });
  expect(await page.locator('.hook').ariaSnapshot()).toContain('Latte Frío, suave y sedoso sobre hielo');
  // Y no se ve duplicado.
  expect(await resumen.evaluate((e) => e.getBoundingClientRect().width)).toBeLessThanOrEqual(1);
});

test('sin GSAP el hook queda estático: tres pasos visibles, sin inert, con precios', async ({ page }, info) => {
  test.skip(info.project.name === 'movil', 'en móvil no hay secuencia que falle: los pasos ya se apilan');
  await page.route('**/vendor/gsap.min.js', (r) => r.abort());
  const e = errores(page);
  await page.goto('/index.html');
  await listo(page);
  await estatico(page);
  expect(e.filter((x) => !/gsap|Failed to load resource|net::/i.test(x))).toEqual([]);
});

test('si el primer fotograma no carga, el hook cae a la maqueta estática', async ({ page }, info) => {
  test.skip(!['escritorio', 'webkit'].includes(info.project.name), 'la secuencia es solo de pantallas apaisadas con ratón');
  await page.route('**/latte-seq/s1/f-001.webp', (r) => r.fulfill({ status: 404, body: '' }));
  await page.goto('/index.html');
  await listo(page);
  expect(await conSecuencia(page)).toBe(true);
  await estatico(page);
  await expect(page.locator('.latte-canvas')).toBeHidden();
});

test('girar la pantalla: horizontal → vertical → horizontal rehace el pin sin errores', async ({ page }, info) => {
  test.skip(!['escritorio', 'webkit'].includes(info.project.name), 'la secuencia es solo de pantallas apaisadas con ratón');
  const e = errores(page);
  await page.goto('/index.html');
  await listo(page);
  await expect(page.locator('.pin-spacer')).toHaveCount(1);
  expect(await inertPasos(page)).toEqual([false, true, true]);
  await page.setViewportSize({ width: 900, height: 1300 });
  await expect(page.locator('.pin-spacer')).toHaveCount(0);
  await expect(page.locator('.hook')).not.toHaveClass(/is-secuencia/);
  expect(await inertPasos(page)).toEqual([false, false, false]);
  await expect(page.locator('.latte-canvas')).toBeHidden();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator('.pin-spacer')).toHaveCount(1);
  await expect(page.locator('.hook')).toHaveClass(/is-secuencia/);
  expect(await inertPasos(page)).toEqual([false, true, true]);
  await expect(page.locator('.latte-canvas')).toHaveAttribute('data-frame', '1', { timeout: 10000 });
  expect(e).toEqual([]);
});

// Pantallas táctiles apaisadas: modo mobile (maqueta apilada), el vídeo entero y la pausa al alcance.
for (const [ancho, alto] of [[1180, 820], [1024, 768], [844, 390]]) {
  test.describe(`táctil apaisado ${ancho}×${alto}`, () => {
    test.use({ viewport: { width: ancho, height: alto }, hasTouch: true, isMobile: true });
    test(`hook apilado a ${ancho}×${alto}: pausa pulsable, texto fuera del vídeo y vídeo entero`, async ({ page }, info) => {
      test.skip(info.project.name !== 'escritorio', 'se emula sobre el proyecto escritorio');
      await page.goto('/index.html');
      await listo(page);
      expect(await page.evaluate(() => NYWMotion.mode)).toBe('mobile');
      await expect(page.locator('.hook')).toHaveClass(/has-video/);
      await expect(page.locator('.latte-pausa')).toBeVisible();
      await expect(page.locator('.pin-spacer')).toHaveCount(0);
      const r = await page.evaluate(() => {
        const box = (e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
        const p = document.querySelector('.latte-pausa');
        const c = box(p);
        const el = document.elementFromPoint(c.x + c.w / 2, c.y + c.h / 2);
        const v = document.querySelector('.latte-video');
        const vb = box(v);
        const choca = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        const textos = [...document.querySelectorAll('.hook .paso__texto > *, .hook .acciones, .hook .latte-precios')]
          .map((t) => [t.className || t.tagName, box(t)]).filter(([, b]) => b.w > 0 && b.h > 0);
        const pf = getComputedStyle(v);
        return {
          golpe: el && (el === p || p.contains(el)),
          choques: textos.filter(([, b]) => choca(b, vb)).map(([n]) => n),
          // Vídeo entero: contain (nunca cover) y la caja a la vista.
          ajuste: pf.objectFit,
          visible: vb.y >= 0 && vb.y + vb.h <= innerHeight + vb.h,
          alto: vb.h,
          pausaDentro: c.x >= 0 && c.x + c.w <= innerWidth && c.y >= 0 && c.y + c.h <= innerHeight,
          overflow: document.documentElement.scrollWidth - innerWidth,
        };
      });
      expect(r.golpe).toBe(true);
      expect(r.choques).toEqual([]);
      expect(r.ajuste).toBe('contain');
      expect(r.alto).toBeGreaterThan(200);
      expect(r.pausaDentro).toBe(true);
      expect(r.overflow).toBeLessThanOrEqual(0);
    });
  });
}
