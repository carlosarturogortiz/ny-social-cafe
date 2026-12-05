import { test, expect } from '@playwright/test';
import { readFileSync, existsSync } from 'node:fs';

// Home: los cuatro banners sobre la animación del Latte Frío que avanza con el scroll (NYWBanners, banners.js).
// El manifest se lee de la propia página (NYWBanners.estado().manifest): estas pruebas valen igual con la secuencia
// de borrador (assets/img/banners-borrador/) que con la final (assets/img/banners/).

const catalogo = JSON.parse(readFileSync(new URL('./fixtures/catalogo.json', import.meta.url), 'utf8'));
const latte = Object.fromEntries(catalogo['bebidas-frias.html']
  .filter(([n]) => /^Latte Frío \([PMG]\)$/.test(n))
  .map(([n, p]) => [n.match(/\(([PMG])\)/)[1], p]));

const pad3 = (i) => String(i).padStart(3, '0');
// Índice de archivo en la secuencia `seq` para un fotograma de referencia (d), igual que aSeq() de banners.js.
const enSeq = (M, seq, f) => (seq === 'd' || M[seq].n === M.d.n ? f : Math.round((f * (M[seq].n - 1)) / (M.d.n - 1)));
// Secuencia que corresponde a un viewport: la misma regla que los <picture> del HTML y banners.js.
const secuenciaDe = ({ width, height }) => (width >= 768 && width / height >= 1 ? 'd' : 'm');
const listo = (page) => page.evaluate(() => NYWMotion.ready);
const estado = (page) => page.evaluate(() => NYWBanners.estado());
const tab = (page, browserName) => page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
const enTramo = (f, [a, b]) => f >= a && f <= b;

async function manifest(page) {
  const url = (await estado(page)).manifest;
  const M = await (await page.request.get(url)).json();
  return { url, M, base: url.slice(0, url.lastIndexOf('/') + 1) };
}

// Pone el centro del escenario a la fracción u (0-1) del banner k, sin esperar a nada.
const irA = (page, k, u = 0.5) => page.evaluate(([k, u]) => {
  const b = document.querySelector(`#banner-${k}`).getBoundingClientRect();
  const esc = document.querySelector('.banners__escenario');
  const y = b.top + scrollY + u * b.height - parseFloat(getComputedStyle(esc).top) - esc.clientHeight / 2;
  if (window.NYWMotion && NYWMotion.lenis) NYWMotion.lenis.scrollTo(y, { immediate: true, force: true });
  else window.scrollTo(0, y);
}, [k, u]);

const irArriba = (page) => page.evaluate(() => (window.NYWMotion && NYWMotion.lenis ? NYWMotion.lenis.scrollTo(0, { immediate: true, force: true }) : window.scrollTo(0, 0)));

// Exactamente una secuencia aplica en cualquier tamaño: las queries del HTML/CSS son complementos exactos y banners.js elige igual.
test('una sola secuencia por tamaño y proporción (sin franja entre d y m), igual en HTML, CSS y JS', async ({ page }) => {
  await abrir(page);
  const medidas = [[767, 1000], [768, 767], [768, 768], [768, 769], [800, 800], [1000, 1000.5], [1000, 999.5], [1000, 999], [1000, 1001], [1280, 720], [390, 844], [767.9, 400], [1440, 1439.9]];
  for (const [w, h] of medidas) {
    await page.setViewportSize({ width: Math.round(w), height: Math.round(h) });
    const r = await page.evaluate(() => {
      const ancho = matchMedia('(min-width: 48rem) and (min-aspect-ratio: 1/1)').matches;
      const compl = matchMedia('not all and (min-width: 48rem) and (min-aspect-ratio: 1/1)').matches;
      const src = [...document.querySelectorAll('.banner__fijo source[srcset*="/m/"]')].map((s) => matchMedia(s.media).matches);
      return { ancho, compl, src };
    });
    expect(r.ancho !== r.compl, `${w}x${h}`).toBe(true);
    for (const m of r.src) expect(m === r.compl, `${w}x${h} source`).toBe(true);
    await expect.poll(async () => (await estado(page)).seq, { message: `${w}x${h} JS` }).toBe(r.compl ? 'm' : 'd');
  }
});

// Los píxeles del canvas: ¿hay algo pintado (alfa > 0) en una malla de puntos?
const lienzoPintado = (page) => page.evaluate(() => {
  const c = document.querySelector('.banners__lienzo');
  const x = c.getContext('2d');
  for (let i = 1; i < 6; i++) for (let j = 1; j < 6; j++) if (x.getImageData(Math.floor((c.width * i) / 6), Math.floor((c.height * j) / 6), 1, 1).data[3] > 0) return true;
  return false;
});

const errores = (page) => {
  const e = [];
  page.on('pageerror', (x) => e.push(x.message));
  page.on('console', (m) => { if (m.type() === 'error') e.push(m.text()); });
  return e;
};

async function abrir(page, url = '/index.html') {
  await page.goto(url);
  await listo(page);
  await expect.poll(async () => (await estado(page)).manifestListo).toBe(true);
}

/* ---------- Estructura y datos ---------- */

test('cuatro banners en orden sobre un escenario aria-hidden', async ({ page }) => {
  await page.goto('/index.html');
  expect(await page.$$eval('main > section[data-section]', (s) => s.map((x) => x.dataset.section)))
    .toEqual(['banners', 'introduce', 'offer', 'ritual', 'space', 'private', 'invite']);
  const sec = page.locator('main > section.banners');
  await expect(sec.locator(':scope > .banners__escenario')).toHaveAttribute('aria-hidden', 'true');
  await expect(sec.locator('.banners__escenario > picture > img.banners__lcp')).toHaveCount(1);
  await expect(sec.locator('.banners__escenario > canvas')).toHaveCount(1);
  expect(await sec.locator(':scope > section.banner').evaluateAll((l) => l.map((x) => x.dataset.banner))).toEqual(['1', '2', '3', '4']);
  // Kicker numerado, titular y texto reales en HTML (nada de texto en el canvas).
  const kickers = await sec.locator('.banner__kicker').allTextContents();
  expect(kickers.map((t) => t.replace(/\s+/g, ' ').trim())).toEqual(['01 · El ritual', '02 · Café y leche', '03 · El espacio', '04 · Latte Frío']);
  await expect(sec.locator('h1')).toHaveCount(1);
  await expect(sec.locator('.banner[data-banner="1"] h1')).toHaveText('Café estilo Nueva York en el centro de Manizales');
  await expect(sec.locator('.banner[data-banner="2"] h2')).toHaveText('Café y leche, sin prisa.');
  await expect(sec.locator('.banner[data-banner="3"] h2')).toHaveText('Trabaja, reúnete, quédate.');
  await expect(sec.locator('.banner[data-banner="4"] h2')).toHaveText('Latte Frío');
  const b3 = (await sec.locator('.banner[data-banner="3"]').innerText()).toLowerCase();
  for (const dato of ['wifi', 'brunch', '7:30']) expect(b3).toContain(dato);
  // Títulos en mayúsculas grandes y botones café oscuro redondeados.
  expect(await sec.locator('h1').evaluate((e) => getComputedStyle(e).textTransform)).toBe('uppercase');
  const btn = await sec.locator('.banner[data-banner="1"] .btn--primary').evaluate((e) => { const s = getComputedStyle(e); return [s.backgroundColor, parseFloat(s.borderTopLeftRadius) > 20]; });
  expect(btn).toEqual(['rgb(59, 36, 24)', true]);
  // Ni los estilos ni las hojas de otras familias.
  await expect(page.locator('link[rel="stylesheet"][href$="home.css"]')).toHaveCount(1);
  await expect(page.locator('link[href$="metro.css"], link[href$="carta.css"], link[href$="interiores.css"]')).toHaveCount(0);
});

test('el fotograma 0 es la imagen LCP: fetchpriority alto, en el encuadre que toca y precargada', async ({ page, browserName }) => {
  await page.addInitScript(() => {
    window.__lcpEl = '';
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcpEl = e.element ? (e.element.className || e.element.tagName) : ''; }).observe({ type: 'largest-contentful-paint', buffered: true });
  });
  await page.goto('/index.html');
  await listo(page);
  const { base } = await manifest(page);
  const seq = secuenciaDe(page.viewportSize());
  const img = page.locator('img.banners__lcp');
  await expect(img).toHaveAttribute('fetchpriority', 'high');
  expect(await img.getAttribute('loading')).toBeNull();
  await expect.poll(() => img.evaluate((e) => e.complete && e.naturalWidth > 0)).toBe(true);
  expect(await img.evaluate((e) => e.currentSrc)).toBe(`${base}${seq}/f-000.webp`);
  // El mismo fotograma, precargado (uno por encuadre, con su media).
  const preloads = await page.locator('head link[rel="preload"][as="image"]').evaluateAll((l) => l.map((x) => [x.getAttribute('href'), x.getAttribute('fetchpriority')]));
  for (const s of ['d', 'm']) expect(preloads.map((p) => new URL(p[0], page.url()).href)).toContain(`${base}${s}/f-000.webp`);
  expect(preloads.every((p) => p[1] === 'high')).toBe(true);
  // Y es el elemento que el navegador mide como LCP (Chromium: webkit no expone la API).
  if (browserName === 'chromium') expect(await page.evaluate(() => window.__lcpEl)).toContain('banners__lcp');
});

test('no hay peticiones al vídeo ni a los pósters del hook retirado', async ({ page }) => {
  const pedidos = [];
  page.on('request', (r) => pedidos.push(r.url()));
  await page.goto('/index.html');
  await listo(page);
  await page.waitForTimeout(500);
  expect(pedidos.filter((u) => /\.mp4(\?|$)|latte-(escritorio|movil)|\/latte\/k\d|latte-autoplay/.test(u))).toEqual([]);
  await expect(page.locator('video')).toHaveCount(0);
  for (const f of ['assets/js/latte-autoplay.js', 'assets/video/latte-escritorio.mp4', 'assets/video/latte-movil.mp4', 'assets/img/latte/k0-1600.webp', 'assets/img/latte/k5-1600.webp']) {
    expect(existsSync(new URL(`../ny-workcafe/${f}`, import.meta.url)), f).toBe(false);
  }
});

/* ---------- El fotograma sigue al scroll ---------- */

test('en reposo sobre cada banner el fotograma está dentro de su tramo, y se dibuja', async ({ page }) => {
  const e = errores(page);
  await abrir(page);
  const { M } = await manifest(page);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  expect((await estado(page)).frame).toBe(0); // arriba: el fotograma 0 (el de la imagen LCP)
  for (const k of [1, 2, 3, 4]) {
    await irA(page, k);
    await expect.poll(async () => enTramo((await estado(page)).frame, M.tramos[k]), { message: `banner ${k}` }).toBe(true);
    // Y el canvas llega a ese fotograma (la secuencia entera carga en local).
    await expect.poll(async () => { const s = await estado(page); return s.dibujado === s.objetivo; }, { timeout: 10000 }).toBe(true);
    expect(await lienzoPintado(page)).toBe(true);
  }
  // El 01 arranca quieto en el fotograma 0 y el 04 termina quieto en el último.
  await irA(page, 4, 0.75);
  expect((await estado(page)).frame).toBe(M.tramos[4][1]);
  expect(e).toEqual([]);
});

test('pausa corta con el texto centrado: el fotograma casi no se mueve en el centro del banner', async ({ page }) => {
  await abrir(page);
  const f = async (k, u) => { await irA(page, k, u); return (await estado(page)).frame; };
  const centro = Math.abs((await f(2, 0.55)) - (await f(2, 0.45)));
  const fuera = Math.abs((await f(2, 0.9)) - (await f(2, 0.8)));
  expect(centro).toBeLessThan(fuera);
  expect(centro).toBeLessThanOrEqual(6);
  // Los tramos son contiguos: el último fotograma de un banner y el primero del siguiente.
  const { M } = await manifest(page);
  expect(M.tramos[2][0]).toBe(M.tramos[1][1] + 1);
  expect(M.tramos[3][0]).toBe(M.tramos[2][1] + 1);
  expect(M.tramos[4][0]).toBe(M.tramos[3][1] + 1);
});

test('un fling de arriba a abajo y de vuelta termina en el fotograma correcto, sin errores', async ({ page }) => {
  const e = errores(page);
  await abrir(page);
  const { M } = await manifest(page);
  // Muchos saltos de scroll seguidos, sin esperar a los fotogramas.
  await page.evaluate(async () => {
    const sec = document.querySelector('.banners');
    const fin = sec.getBoundingClientRect().bottom + scrollY - innerHeight;
    const ir = (y) => (window.NYWMotion && NYWMotion.lenis ? NYWMotion.lenis.scrollTo(y, { immediate: true, force: true }) : window.scrollTo(0, y));
    const paso = () => new Promise((r) => requestAnimationFrame(r));
    for (let i = 0; i <= 24; i++) { ir((fin * i) / 24); await paso(); }
    for (let i = 24; i >= 0; i--) { ir((fin * i) / 24); await paso(); }
  });
  // La ventana se llena (nada en vuelo y al menos un cuarto del límite retenido: la ventana es proporcional en cada secuencia).
  await expect.poll(async () => { const s = await estado(page); return s.enVuelo === 0 && s.retenidos >= (s.limite - 1) / 4; }, { timeout: 12000 }).toBe(true);
  // La memoria queda acotada al límite calculado de la secuencia activa (2 * suelta + 1 + protegidos), nunca todos los fotogramas.
  const mem = await estado(page);
  expect(mem.n).toBeGreaterThan(100);
  expect(mem.cargados).toBeGreaterThan(0);
  expect(mem.maxRetenidos).toBeGreaterThan(0);
  expect(mem.limite).toBeLessThan(mem.n * 0.7);
  expect(mem.maxRetenidos).toBeLessThanOrEqual(mem.limite);
  expect(mem.retenidos).toBeLessThanOrEqual(mem.limite);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await expect.poll(async () => { const s = await estado(page); return [s.frame, s.dibujado]; }, { timeout: 8000 }).toEqual([0, 0]);
  // Y hacia abajo otra vez: queda en el banner 3.
  await irA(page, 3);
  await expect.poll(async () => { const s = await estado(page); return enTramo(s.frame, M.tramos[3]) && s.dibujado === s.objetivo; }, { timeout: 8000 }).toBe(true);
  expect(e).toEqual([]);
});

test('con la red lenta nunca queda el escenario en blanco: imagen LCP o el fotograma más cercano', async ({ page }) => {
  await page.route(/\/(d|m)\/f-(?!000)\d{3}\.webp/, async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue().catch(() => {});
  });
  await page.goto('/index.html');
  await listo(page);
  await expect.poll(async () => (await estado(page)).manifestListo).toBe(true);
  const { M } = await manifest(page);
  await irA(page, 3);
  const vistos = [];
  for (let i = 0; i < 12; i++) {
    const s = await estado(page);
    const hayLcp = await page.locator('img.banners__lcp').evaluate((e) => e.complete && e.naturalWidth > 0 && getComputedStyle(e).visibility === 'visible');
    // O hay un fotograma dibujado (con píxeles) o se ve la imagen LCP bajo el canvas transparente.
    const visible = s.dibujado >= 0 ? await lienzoPintado(page) : hayLcp;
    vistos.push(visible);
    if (s.dibujado === s.objetivo) break;
    await page.waitForTimeout(250);
  }
  expect(vistos.every(Boolean)).toBe(true);
  expect(enTramo((await estado(page)).frame, M.tramos[3])).toBe(true);
  // Cuando llega el fotograma pedido, se dibuja ese.
  await expect.poll(async () => { const s = await estado(page); return s.dibujado === s.objetivo; }, { timeout: 10000 }).toBe(true);
});

test('girar o redimensionar entre escritorio y vertical cambia la secuencia y redibuja el canvas', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await abrir(page);
  const { base } = await manifest(page);
  expect((await estado(page)).seq).toBe('d');
  await expect(page.locator('img.banners__lcp')).toHaveJSProperty('currentSrc', `${base}d/f-000.webp`);
  await irA(page, 2);
  await expect.poll(async () => { const s = await estado(page); return s.dibujado === s.objetivo && s.dibujado > 0; }).toBe(true);

  await page.setViewportSize({ width: 480, height: 900 });
  await expect.poll(async () => (await estado(page)).seq).toBe('m');
  await expect(page.locator('img.banners__lcp')).toHaveJSProperty('currentSrc', `${base}m/f-000.webp`);
  await expect.poll(async () => { const s = await estado(page); return s.dibujado === s.objetivo && s.dibujado > 0; }, { timeout: 10000 }).toBe(true);
  // El canvas tiene el tamaño del escenario nuevo y hay algo pintado.
  const medidas = await page.locator('.banners__lienzo').evaluate((c) => ({ w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight }));
  expect(medidas.w).toBeGreaterThanOrEqual(medidas.cw);
  expect(Math.abs(medidas.w / medidas.h - medidas.cw / medidas.ch)).toBeLessThan(0.02);
  expect(await lienzoPintado(page)).toBe(true);

  await page.setViewportSize({ width: 1280, height: 720 });
  await expect.poll(async () => (await estado(page)).seq).toBe('d');
  await expect(page.locator('img.banners__lcp')).toHaveJSProperty('currentSrc', `${base}d/f-000.webp`);
  await expect.poll(async () => { const s = await estado(page); return s.dibujado === s.objetivo && s.dibujado > 0; }, { timeout: 10000 }).toBe(true);
  // Los fotogramas pedidos son todos de la secuencia vigente tras volver.
  expect(await lienzoPintado(page)).toBe(true);
});

test('llegar con #hash o con el scroll restaurado a mitad de los banners pinta el fotograma correcto', async ({ page }) => {
  await page.goto('/index.html#banner-3');
  await listo(page);
  await expect.poll(async () => (await estado(page)).manifestListo).toBe(true);
  const { M } = await manifest(page);
  await expect.poll(() => page.evaluate(() => scrollY), { message: "WebKit aplica el #hash y la restauración del scroll un poco después de load" }).toBeGreaterThan(0);
  await expect.poll(async () => { const s = await estado(page); return enTramo(s.frame, M.tramos[3]) && s.dibujado >= 0 && Math.abs(s.dibujado - s.objetivo) <= 8; }, { timeout: 10000 }).toBe(true);
  expect(await lienzoPintado(page)).toBe(true);

  // Scroll restaurado por el navegador al recargar.
  await page.goto('/index.html');
  await listo(page);
  await irA(page, 2);
  await page.waitForTimeout(300);
  await page.reload();
  await listo(page);
  await expect.poll(async () => (await estado(page)).manifestListo).toBe(true);
  await expect.poll(() => page.evaluate(() => scrollY), { message: "WebKit aplica el #hash y la restauración del scroll un poco después de load" }).toBeGreaterThan(0);
  await expect.poll(async () => { const s = await estado(page); return enTramo(s.frame, M.tramos[2]) && s.dibujado >= 0 && Math.abs(s.dibujado - s.objetivo) <= 8; }, { timeout: 10000 }).toBe(true);
});

test('Tab por los CTA y los controles .add: foco visible, a la vista, por encima del escenario y fotograma en su tramo', async ({ page, browserName }) => {
  await abrir(page);
  const { M } = await manifest(page);
  const paradas = [];
  for (let i = 0; i < 45; i++) {
    await tab(page, browserName);
    const r = await page.evaluate(() => {
      const a = document.activeElement;
      const sec = document.querySelector('.banners');
      if (!a || a === document.body) return { fuera: false, vacio: true };
      const pos = sec.compareDocumentPosition(a);
      const dentro = sec.contains(a);
      if (!dentro && pos & Node.DOCUMENT_POSITION_FOLLOWING) return { fuera: true };
      if (!dentro) return { fuera: false, antes: true };
      const rect = a.getBoundingClientRect();
      const header = document.getElementById('site-header').getBoundingClientRect().bottom;
      const topEl = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      const bs = [...document.querySelectorAll('.banner')];
      const esc = document.querySelector('.banners__escenario');
      const centro = parseFloat(getComputedStyle(esc).top) + esc.clientHeight / 2; // y del centro del escenario en el viewport
      const kCentro = bs.findIndex((b) => { const r2 = b.getBoundingClientRect(); return centro >= r2.top && centro < r2.bottom; }) + 1;
      return {
        dentro: true,
        nombre: (a.textContent || a.getAttribute('aria-label') || a.tagName).trim().slice(0, 30),
        visible: a.matches(':focus-visible'),
        aLaVista: rect.top >= header - 1 && rect.bottom <= innerHeight + 1,
        libre: !!topEl && (topEl === a || a.contains(topEl)),
        k: bs.findIndex((b) => b.contains(a)) + 1,
        kCentro,
        frame: NYWBanners.frame(),
      };
    });
    if (r.fuera) break;
    if (r.dentro) paradas.push(r);
  }
  // Banner 1: Ver la carta, WhatsApp; 2: nada; 3: dos enlaces; 4: grupo de tallas, Agregar y el enlace.
  expect(paradas.length).toBeGreaterThanOrEqual(7);
  for (const p of paradas) {
    expect(p.visible, `${p.nombre}: foco visible`).toBe(true);
    expect(p.aLaVista, `${p.nombre}: a la vista y bajo el header`).toBe(true);
    expect(p.libre, `${p.nombre}: nada lo tapa (el escenario va detrás)`).toBe(true);
    expect(Math.abs(p.k - p.kCentro), `${p.nombre}: el banner del foco y el del centro`).toBeLessThanOrEqual(1);
    expect(enTramo(p.frame, M.tramos[p.kCentro]), `${p.nombre}: fotograma ${p.frame} en el tramo ${p.kCentro}`).toBe(true);
  }
  // Se recorrieron los cuatro .add/CTA de los banners 1, 3 y 4.
  expect(new Set(paradas.map((p) => p.k))).toEqual(new Set([1, 3, 4]));
});

test('tras un salto largo el canvas se acerca al objetivo sin saltar a un fotograma lejano, y se piden ya los nuevos', async ({ page }) => {
  const pedidos = [];
  page.on('request', (r) => { const m = r.url().match(/\/(?:d|m)\/f-(\d{3})\.webp/); if (m) pedidos.push([Date.now(), +m[1]]); });
  await page.route(/\/(d|m)\/f-(?!000)\d{3}\.webp/, async (route) => {
    await new Promise((r) => setTimeout(r, 700));
    await route.continue().catch(() => {});
  });
  await abrir(page);
  const { M } = await manifest(page);
  // Esperar a que lleguen los protegidos (0, fijos, último) y a que el canvas esté en el banner 3.
  await irA(page, 3, 0.2);
  await expect.poll(async () => { const s = await estado(page); return s.dibujado === s.objetivo; }, { timeout: 15000 }).toBe(true);
  // Con el POOL lleno de peticiones lentas de esa ventana, salto lejos (banner 2): las viejas se cancelan y la del objetivo se pide ya.
  await expect.poll(async () => (await estado(page)).enVuelo, { timeout: 8000 }).toBeGreaterThanOrEqual(1);
  const antes = Date.now();
  await page.evaluate(() => {
    window.__dist = [];
    const o = NYWBanners.estado;
    const muestrear = () => { const s = o(); window.__dist.push([s.dibujado, s.objetivo]); window.__raf = requestAnimationFrame(muestrear); };
    muestrear();
  });
  await irA(page, 2, 0.3);
  const objetivo = (await estado(page)).frame;
  expect(enTramo(objetivo, M.tramos[2])).toBe(true);
  const archivo = enSeq(M, (await estado(page)).seq, objetivo); // los tramos van en fotogramas de d; m puede tener menos
  await expect.poll(() => pedidos.some(([t, f]) => t >= antes && f === archivo), { timeout: 600, message: 'el fotograma objetivo se pide enseguida' }).toBe(true);
  await expect.poll(async () => { const s = await estado(page); return s.dibujado === s.objetivo; }, { timeout: 15000 }).toBe(true);
  const dist = await page.evaluate(() => { cancelAnimationFrame(window.__raf); return window.__dist; });
  const fin = dist.filter(([d, o]) => d >= 0 && o === objetivo).map(([d, o]) => Math.abs(d - o));
  for (let i = 1; i < fin.length; i++) expect(fin[i], `muestra ${i}`).toBeLessThanOrEqual(fin[i - 1]); // nunca se aleja del objetivo
});

/* ---------- Sin movimiento ---------- */

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('sin escenario ni canvas: cada banner muestra su fotograma fijo y no se pide la secuencia', async ({ page }, info) => {
    const frames = [];
    page.on('request', (r) => { if (/\/(d|m)\/f-\d{3}\.webp/.test(r.url())) frames.push(new URL(r.url()).pathname); });
    await page.goto('/index.html');
    await listo(page);
    const { M, base } = await manifest(page);
    const seq = secuenciaDe(page.viewportSize());
    await expect(page.locator('.banners__escenario')).toBeHidden();
    await expect(page.locator('.banners__lienzo')).toBeHidden();
    expect((await estado(page)).modo).toBe('fijos');
    for (const k of [1, 2, 3, 4]) {
      const img = page.locator(`.banner[data-banner="${k}"] .banner__fijo img`);
      await img.scrollIntoViewIfNeeded();
      await expect(img).toBeVisible();
      await expect.poll(() => img.evaluate((e) => e.complete && e.naturalWidth > 0)).toBe(true);
      expect(await img.evaluate((e) => e.currentSrc)).toBe(`${base}${seq}/f-${pad3(enSeq(M, seq, M.fijos[k]))}.webp`);
    }
    // Los fijos caen dentro de su tramo.
    for (const k of [1, 2, 3, 4]) expect(enTramo(M.fijos[k], M.tramos[k]), `fijo ${k}`).toBe(true);
    // Solo se pidieron los cuatro fijos de este encuadre (nada de la secuencia ni del fotograma 0 del escenario).
    const permitidos = new Set([1, 2, 3, 4].map((k) => new URL(`${base}${seq}/f-${pad3(enSeq(M, seq, M.fijos[k]))}.webp`).pathname));
    // El emulador móvil de Playwright deja que el escáner de precarga evalúe el <picture> del primer fijo con la
    // pantalla de escritorio: su versión 16:9 (solo el fijo 01, nunca la secuencia) puede aparecer ahí.
    if (info.project.name === 'movil') permitidos.add(new URL(`${base}d/f-${pad3(M.fijos[1])}.webp`).pathname);
    expect(frames.filter((p) => !permitidos.has(p))).toEqual([]);
    // El header sigue claro sobre los banners (crema).
    await expect(page.locator('#site-header')).toHaveClass(/is-claro/);
  });
});

test.describe('sin JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('cada banner muestra su fotograma fijo y no hay escenario', async ({ page }, info) => {
    test.skip(info.project.name !== 'escritorio', 'la maqueta sin JS es la misma en todos los proyectos');
    const frames = [];
    page.on('request', (r) => { if (/\/(d|m)\/f-\d{3}\.webp/.test(r.url())) frames.push(new URL(r.url()).pathname); });
    await page.goto('/index.html');
    const href = await page.locator('head link[rel="preload"][as="image"]').first().getAttribute('href');
    const base = new URL(href, page.url()).href.replace(/[dm]\/f-000\.webp$/, '');
    const M = await (await page.request.get(base + 'manifest.json')).json();
    await expect(page.locator('.banners__escenario')).toBeHidden();
    for (const k of [1, 2, 3, 4]) {
      const img = page.locator(`.banner[data-banner="${k}"] .banner__fijo img`);
      await expect(img).toBeVisible();
      expect(await img.getAttribute('src')).toMatch(new RegExp(`/d/f-${pad3(M.fijos[k])}\\.webp$`));
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate((e) => e.complete && e.naturalWidth > 0)).toBe(true);
    }
    const permitidos = new Set([1, 2, 3, 4].map((k) => new URL(`${base}d/f-${pad3(M.fijos[k])}.webp`).pathname));
    expect(frames.filter((p) => !permitidos.has(p))).toEqual([]);
  });
});

/* ---------- Banner 04: los controles de la carta ---------- */

test('banner 04: Latte Frío con los mismos datos que la carta, y .add agrega P, M y G con los precios de hoy', async ({ page }) => {
  await page.goto('/bebidas-frias.html');
  const enCarta = await page.locator('.add[data-product="Latte Frío"]').evaluate((e) => ({ producto: e.dataset.product, tallas: e.dataset.sizes }));
  await page.goto('/index.html');
  await listo(page);
  const fila = page.locator('.banner[data-banner="4"] .add');
  await expect(fila).toHaveCount(1);
  expect(await fila.evaluate((e) => ({ producto: e.dataset.product, tallas: e.dataset.sizes }))).toEqual(enCarta);
  expect(JSON.parse(enCarta.tallas)).toEqual(latte);
  expect(latte).toEqual({ P: 7500, M: 8500, G: 10500 });
  await expect(fila.getByRole('radio')).toHaveCount(3);
  for (const talla of ['P', 'M', 'G']) {
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await listo(page);
    const f = page.locator('.banner[data-banner="4"] .add');
    await f.scrollIntoViewIfNeeded();
    await f.getByRole('radio', { name: new RegExp(`tamaño ${talla},`) }).click();
    await expect(f.locator('[data-price-out]')).toHaveText('$' + latte[talla].toLocaleString('de-DE'));
    await f.getByRole('button', { name: /^Agregar/ }).click();
    await expect(page.locator('#cart-badge')).toHaveText('1');
    expect(await page.evaluate(() => NYWCart.getItems().map((i) => [i.name, i.price]))).toEqual([[`Latte Frío (${talla})`, latte[talla]]]);
  }
});

/* ---------- Header, CLS, peso y contraste ---------- */

test('el header es claro mientras los banners están bajo él y vuelve a oscuro después', async ({ page }) => {
  await abrir(page);
  const header = page.locator('#site-header');
  await expect(header).toHaveClass(/is-claro/);
  await irA(page, 3);
  await expect.poll(() => header.evaluate((h) => h.classList.contains('is-claro'))).toBe(true);
  await page.evaluate(() => { const y = document.querySelector('#carta').getBoundingClientRect().top + scrollY; (window.NYWMotion && NYWMotion.lenis ? NYWMotion.lenis.scrollTo(y, { immediate: true, force: true }) : scrollTo(0, y)); });
  await expect.poll(() => header.evaluate((h) => h.classList.contains('is-claro'))).toBe(false);
  await irArriba(page);
  await expect.poll(() => header.evaluate((h) => h.classList.contains('is-claro'))).toBe(true);
});

test('CLS bajo 0,1 al cargar y recorrer los banners, y sin scroll horizontal', async ({ page }) => {
  await page.addInitScript(() => {
    window.__cls = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  });
  await abrir(page);
  for (const k of [1, 2, 3, 4]) { await irA(page, k); await page.waitForTimeout(150); }
  await irArriba(page);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__cls)).toBeLessThan(0.1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('peso de la secuencia dentro del presupuesto: ≤ 4 MB escritorio, ≤ 2,5 MB móvil, primera pasada ≤ 1 MB', async ({ page }, info) => {
  test.skip(info.project.name !== 'escritorio', 'se mide una sola vez: los archivos son los mismos en todos los proyectos');
  test.setTimeout(120000);
  await page.goto('/index.html');
  await listo(page);
  const { M, base } = await manifest(page);
  for (const [seq, tope] of [['d', 4_000_000], ['m', 2_500_000]]) {
    let total = 0, primera = 0;
    for (let i = 0; i < M[seq].n; i++) {
      const r = await page.request.get(`${base}${seq}/f-${pad3(i)}.webp`);
      expect(r.ok(), `${seq} ${i}`).toBe(true);
      const bytes = (await r.body()).length;
      total += bytes;
      if (i % 4 === 0 || i === M[seq].n - 1) primera += bytes;
    }
    expect(total, `total ${seq}`).toBeLessThanOrEqual(tope);
    expect(primera, `primera pasada ${seq}`).toBeLessThanOrEqual(1_000_000);
  }
});

// Contraste AA del texto de cada banner contra lo más oscuro que queda detrás (fotograma + velo): se oculta el
// texto, se captura la caja del elemento y se mide.
test('texto de los banners con contraste AA (4,5:1) sobre el fotograma y el velo', async ({ page }) => {
  await abrir(page);
  const SEL = ['.banner__kicker', 'h1', 'h2', '.lede', '.banner__datos li', '.banner__wa', '.add__price', '.size-picker__opt', '.btn-add', '.acciones .link-u'];
  const lum = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = ([r, g, b]) => 0.2126 * lum(r) + 0.7152 * lum(g) + 0.0722 * lum(b);
  let medidos = 0;
  for (const k of [1, 2, 3, 4]) {
    await irA(page, k);
    await expect.poll(async () => { const s = await estado(page); return s.dibujado === s.objetivo; }, { timeout: 10000 }).toBe(true);
    await page.waitForTimeout(500); // fin de la entrada CSS del banner 01
    const banner = page.locator(`.banner[data-banner="${k}"]`);
    // Color real de cada texto, antes de ocultarlo.
    const items = await banner.evaluate((b, sels) => sels.flatMap((s) => [...b.querySelectorAll(s)].map((e, i) => {
      const c = getComputedStyle(e).color.match(/\d+(\.\d+)?/g).map(Number);
      return { s, i, c: c.slice(0, 3) };
    })), SEL);
    const estilo = await page.addStyleTag({ content: '.banner *, .banner *::after { color: transparent !important; text-decoration-color: transparent !important; } .banner svg { visibility: hidden !important; } .banner .link-u::after { display: none !important; } .banner .btn-add, .banner .size-picker__opt, .banner .btn { border-color: transparent !important; background: transparent !important; } .banner__datos li::before { display: none !important; }' });
    for (const it of items) {
      const png = (await banner.locator(it.s).nth(it.i).screenshot({ animations: 'disabled' })).toString('base64');
      const min = await page.evaluate(async (b64) => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + b64;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        const x = c.getContext('2d');
        x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, c.width, c.height).data;
        const lum = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
        let m = 1;
        for (let i = 0; i < d.length; i += 4) m = Math.min(m, 0.2126 * lum(d[i]) + 0.7152 * lum(d[i + 1]) + 0.0722 * lum(d[i + 2]));
        return m;
      }, png);
      const razon = (min + 0.05) / (L(it.c) + 0.05);
      expect(razon, `banner ${k} ${it.s}[${it.i}]`).toBeGreaterThanOrEqual(4.5);
      medidos++;
    }
    await estilo.evaluate((e) => e.remove());
  }
  expect(medidos).toBeGreaterThanOrEqual(20);
  // El texto del botón principal sobre su fondo café (estático; tras la transición de color al quitar el estilo de prueba).
  await page.waitForTimeout(500);
  const [fg, bg] = await page.locator('.banner .btn--primary').first().evaluate((e) => { const s = getComputedStyle(e); return [s.color, s.backgroundColor].map((c) => c.match(/\d+/g).slice(0, 3).map(Number)); });
  expect((L(fg) + 0.05) / (L(bg) + 0.05)).toBeGreaterThanOrEqual(4.5);
});

/* ---------- El límite tras el banner 04: el escenario sticky no invade la sección siguiente ---------- */

// Con la intro a la vista justo tras .banners, el escenario ya no se solapa con la intro y su título se ve y recibe el hit-test.
for (const conGsap of [true, false]) {
  test(`el escenario termina con el banner 04 y no tapa la intro (${conGsap ? 'con' : 'sin'} GSAP)`, async ({ page }) => {
    if (!conGsap) await page.route('**/vendor/gsap.min.js', (r) => r.abort());
    await page.goto('/index.html');
    await listo(page);
    await expect.poll(async () => (await estado(page)).manifestListo).toBe(true);
    if (!conGsap) await expect(page.locator('html')).not.toHaveClass(/js-motion/);
    await expect(page.locator('.banners__escenario')).toBeVisible();
    for (const frac of [0.75, 0.45]) { // el título de la intro abajo y a mitad de pantalla (el final de .banners queda justo encima)
      await page.evaluate((f) => {
        const y = document.getElementById('intro-title').getBoundingClientRect().top + scrollY - innerHeight * f;
        if (window.NYWMotion && NYWMotion.lenis) NYWMotion.lenis.scrollTo(y, { immediate: true, force: true });
        else window.scrollTo(0, y);
      }, frac);
      await page.waitForTimeout(150);
      const r = await page.evaluate(() => {
        const sec = document.querySelector('.banners').getBoundingClientRect();
        const esc = document.querySelector('.banners__escenario').getBoundingClientRect();
        const intro = document.querySelector('.intro').getBoundingClientRect();
        const h = document.getElementById('intro-title');
        const hr = h.getBoundingClientRect();
        const top = document.elementFromPoint(hr.left + hr.width / 2, hr.top + hr.height / 2);
        return {
          escBottom: esc.bottom, secBottom: sec.bottom, introTop: intro.top,
          tituloEnVista: hr.top >= 0 && hr.bottom <= innerHeight,
          opacidad: getComputedStyle(h).opacity,
          libre: !!top && (top === h || h.contains(top)),
          tapa: top ? top.className.toString() : null,
        };
      });
      expect(r.escBottom, `frac ${frac}: el escenario no pasa del final de .banners`).toBeLessThanOrEqual(r.secBottom + 1);
      expect(r.escBottom, `frac ${frac}: el escenario no se solapa con la intro`).toBeLessThanOrEqual(r.introTop + 1);
      expect(r.tituloEnVista, `frac ${frac}: el título de la intro está a la vista`).toBe(true);
      expect(r.libre, `frac ${frac}: nada tapa el título (tapa: ${r.tapa})`).toBe(true);
      if (!conGsap) expect(r.opacidad).toBe('1');
    }
  });
}

/* ---------- Peticiones de fotogramas: antes de load y al cambiar de secuencia ---------- */

const esFotograma = (u) => /\/banners[^/]*\/[dm]\/f-\d+\.webp/.test(u) && !/\/f-000\.webp/.test(u);

test('antes de load no se amontonan peticiones de fotogramas al hacer scroll', async ({ page }) => {
  const soltar = [];
  const frames = [];
  page.on('request', (r) => { if (esFotograma(r.url())) frames.push(r.url()); });
  // Una imagen de la página que no llega mantiene `load` pendiente; los fotogramas tampoco llegan (quedan en vuelo).
  await page.route(/\/assets\/img\/(?!banners)[^?]*\.(webp|jpg|png)$/, (r) => { soltar.push(r); });
  await page.route((u) => esFotograma(u.href), (r) => { soltar.push(r); });
  await page.goto('/index.html', { waitUntil: 'commit' });
  await page.waitForFunction(() => window.NYWBanners && NYWBanners.estado().manifestListo);
  expect(await page.evaluate(() => document.readyState)).not.toBe('complete');
  let maxVuelo = 0;
  for (let i = 0; i < 40; i++) {
    await page.evaluate((i) => window.scrollTo(0, i * 150), i);
    await page.waitForTimeout(25);
    maxVuelo = Math.max(maxVuelo, (await estado(page)).enVuelo);
  }
  expect(await page.evaluate(() => document.readyState)).not.toBe('complete');
  expect(maxVuelo).toBeGreaterThan(0);
  expect(maxVuelo, 'peticiones de fotogramas en vuelo antes de load').toBeLessThanOrEqual(2);
  expect(frames.length).toBeGreaterThan(0);
  for (const r of soltar) await r.abort().catch(() => {});
});

test('al cambiar de secuencia se cancelan las peticiones en vuelo de la anterior', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebKit no emite requestfailed al abortar una petición retenida por route');
  await page.setViewportSize({ width: 1280, height: 720 });
  const soltar = [];
  const pedidas = [], falladas = [];
  await page.route((u) => esFotograma(u.href), (r) => { soltar.push(r); });
  page.on('request', (r) => { if (esFotograma(r.url()) && r.url().includes('/d/')) pedidas.push(r.url()); });
  page.on('requestfailed', (r) => { if (esFotograma(r.url()) && r.url().includes('/d/')) falladas.push(r.url()); });
  await abrir(page);
  await irA(page, 2);
  await expect.poll(async () => (await estado(page)).enVuelo).toBeGreaterThan(0);
  const antes = pedidas.length;
  expect(antes).toBeGreaterThan(0);
  await page.setViewportSize({ width: 480, height: 900 });
  await expect.poll(async () => (await estado(page)).seq).toBe('m');
  await expect.poll(() => falladas.length, { message: 'las de d se abortan al pasar a m' }).toBeGreaterThanOrEqual(antes - 1);
  for (const r of soltar) await r.abort().catch(() => {});
});

/* ---------- Vertical: el texto no tapa la acción ---------- */

// En vertical la acción del fotograma m va en la mitad de arriba: el texto de cada banner va sticky abajo y se funde
// al entrar y salir. En todo el recorrido: nunca dos textos visibles a la vez, y el visible no sube sobre la acción.
for (const vp of [null, { width: 375, height: 667 }]) {
  test(`vertical${vp ? ` ${vp.width}×${vp.height}` : ''}: un solo texto visible a la vez y nunca sobre la mitad de arriba del escenario`, async ({ page }, info) => {
    test.skip(info.project.name === 'escritorio' || info.project.name === 'webkit', 'solo en vertical');
    if (vp) await page.setViewportSize(vp);
    await abrir(page);
    const r = await page.evaluate(async () => {
      const esc = document.querySelector('.banners__escenario');
      const fin = document.querySelector('.banners').getBoundingClientRect().bottom + scrollY - innerHeight;
      let maxVis = 0, minTop = 9;
      for (let y = 0; y < fin; y += 16) {
        window.scrollTo(0, y);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const e = esc.getBoundingClientRect();
        const ts = [...document.querySelectorAll('.banner__texto')].filter((t) => +getComputedStyle(t).opacity > 0.05);
        maxVis = Math.max(maxVis, ts.length);
        for (const t of ts) if (+getComputedStyle(t).opacity >= 0.5) minTop = Math.min(minTop, (t.getBoundingClientRect().top - e.top) / e.height);
      }
      return { maxVis, minTop };
    });
    expect(r.maxVis, 'textos visibles a la vez').toBeLessThanOrEqual(1);
    expect(r.minTop, 'borde de arriba del texto visible (fracción del escenario)').toBeGreaterThanOrEqual(vp ? 0.25 : 0.3);
  });
}

test('un fotograma que falla varias veces se vuelve a pedir más tarde (y al volver la red) y termina dibujado', async ({ page, browser }) => {
  // 1) Qué fotograma es el objetivo en el centro del banner 2 (en esta página, que luego se descarta).
  await abrir(page);
  await irA(page, 2, 0.5);
  await expect.poll(async () => { const s = await estado(page); return s.objetivo > 0 && s.dibujado === s.objetivo; }, { timeout: 8000 }).toBe(true);
  const { objetivo, seq } = await estado(page);
  const archivo = `/${seq}/f-${pad3(objetivo)}.webp`;
  // 2) Sesión limpia (sin caché) con el mismo tamaño: ese fotograma falla las 3 primeras veces. Sin el reintento con
  //    espera creciente, tras dos fallos no se volvía a pedir en toda la visita.
  const ctx = await browser.newContext({ viewport: page.viewportSize(), baseURL: test.info().project.use.baseURL });
  const p2 = await ctx.newPage();
  let intentos = 0;
  await p2.route((u) => u.pathname.endsWith(archivo), (route) => (++intentos <= 3 ? route.abort() : route.continue()));
  await abrir(p2);
  await irA(p2, 2, 0.5);
  await expect.poll(() => intentos, { timeout: 12000, message: 'tercer intento tras la espera creciente (1,5 s y 6 s)' }).toBeGreaterThanOrEqual(3);
  await p2.evaluate(() => dispatchEvent(new Event('online'))); // vuelve la red: se pide ya, sin esperar los 24 s
  await expect.poll(async () => { const s = await estado(p2); return s.objetivo === objetivo && s.dibujado === objetivo; }, { timeout: 8000 }).toBe(true);
  expect(intentos).toBeGreaterThanOrEqual(4);
  await ctx.close();
});

test('vertical: con la barra del navegador escondida (innerHeight mayor que el escenario) el texto en reposo se ve entero', async ({ page }, info) => {
  test.skip(info.project.name === 'escritorio' || info.project.name === 'webkit', 'solo en vertical');
  // Chromium no esconde la barra: se emula con un escenario de 100svh más bajo que la ventana (375×775, escenario 602 px).
  await page.setViewportSize({ width: 375, height: 775 });
  await abrir(page);
  await page.addStyleTag({ content: '.banners { --esc-h: 602px !important; }' });
  await page.evaluate(() => dispatchEvent(new Event('resize')));
  for (const k of [1, 2, 3, 4]) {
    await irA(page, k, 0.5);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const o = await page.evaluate((k) => +getComputedStyle(document.querySelector(`#banner-${k} .banner__texto`)).opacity, k);
    expect(o, `banner ${k} en reposo`).toBeGreaterThanOrEqual(0.99);
  }
});

test('vertical: con el foco en un texto y bajando o subiendo, nunca dos textos visibles y el del foco entero', async ({ page }, info) => {
  test.skip(info.project.name === 'escritorio' || info.project.name === 'webkit', 'solo en vertical');
  await abrir(page);
  await irA(page, 4, 0.5);
  await page.locator('#banner-4 .btn-add').focus();
  const r = await page.evaluate(async () => {
    const fin = document.querySelector('.banners').getBoundingClientRect().bottom + scrollY - innerHeight;
    const t4 = document.querySelector('#banner-4 .banner__texto');
    let maxVis = 0, foco4 = 1;
    for (let y = fin; y >= 0; y -= 16) {
      window.scrollTo(0, y);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      maxVis = Math.max(maxVis, [...document.querySelectorAll('.banner__texto')].filter((t) => +getComputedStyle(t).opacity > 0.05).length);
      const b = t4.getBoundingClientRect();
      if (b.top >= 0 && b.bottom <= innerHeight) foco4 = Math.min(foco4, +getComputedStyle(t4).opacity); // a la vista: entero
    }
    return { maxVis, foco4 };
  });
  expect(r.maxVis).toBeLessThanOrEqual(1);
  expect(r.foco4, 'el texto con el foco, cuando está a la vista').toBeGreaterThanOrEqual(0.99);
});

test('si el primer dibujo sobre el lienzo limpio no pinta (Safari al arrancar), no se da por dibujado y se reintenta', async ({ page }) => {
  // Simula lo que hace WebKit a veces con el fotograma 0 en los primeros instantes: drawImage no pinta nada.
  await page.addInitScript(() => {
    const orig = CanvasRenderingContext2D.prototype.drawImage;
    let saltar = 2;
    CanvasRenderingContext2D.prototype.drawImage = function (...a) {
      if (this.canvas.classList.contains('banners__lienzo') && saltar > 0) { saltar--; return; }
      return orig.apply(this, a);
    };
  });
  await abrir(page);
  await expect.poll(async () => { const s = await estado(page); return s.dibujado === s.objetivo; }, { timeout: 8000 }).toBe(true);
  expect(await lienzoPintado(page), 'lo que figura como dibujado está de verdad en el lienzo').toBe(true);
  await irA(page, 2);
  await expect.poll(async () => { const s = await estado(page); return s.dibujado === s.objetivo; }, { timeout: 8000 }).toBe(true);
  expect(await lienzoPintado(page)).toBe(true);
});
