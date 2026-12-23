import { test, expect } from '@playwright/test';
import { readFileSync, existsSync } from 'node:fs';

// Home: los tres banners sobre la animación del Latte Frío que avanza con el scroll (NYWBanners, banners.js).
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
// Captura de la caja de un elemento SIN desplazar la página (locator.screenshot la desplaza si cree que hace falta, y con
// el escenario sticky y Lenis eso cambiaba qué foto y qué fotograma quedaban detrás: se medía otro momento).
const captura = async (page, loc) => { const b = await loc.boundingBox(); return page.screenshot({ clip: b, animations: 'disabled' }); };
// La caja del texto de una línea de título: a lo ancho, de la primera a la última letra de sus renglones (en escritorio
// la caja de bloque de la línea ocupa todo el ancho del título, y su velo acaba poco después del renglón más largo); a lo
// alto, la caja de la línea (la de los renglones de texto es la de la fuente, más alta que line-height 0,9).
const cajaTexto = (loc) => loc.evaluate((l) => {
  const rg = document.createRange();
  rg.selectNodeContents(l);
  const rs = [...rg.getClientRects()].filter((q) => q.width > 0), bx = l.getBoundingClientRect();
  const x = Math.min(...rs.map((q) => q.left));
  return { x, y: bx.top, width: Math.max(...rs.map((q) => q.right)) - x, height: bx.height };
});

async function manifest(page) {
  const url = (await estado(page)).manifest;
  const M = await (await page.request.get(url)).json();
  return { url, M, base: url.slice(0, url.lastIndexOf('/') + 1) };
}

// Pone el scroll a la fracción u (0-1) del tramo del banner k (su zona: del borde de arriba al de abajo; con el scroll
// corto los banners se solapan y la frontera es la mitad del solape, NYWBanners.estado().zonas), sin esperar a nada.
const irA = (page, k, u = 0.5) => page.evaluate(([k, u]) => {
  const [a, z] = NYWBanners.estado().zonas[k - 1];
  const y = a + u * (z - a);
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

// Los píxeles del canvas: ¿hay algo pintado (alfa > 0)? La secuencia tiene fondo transparente: el vaso puede no caer
// en una malla gruesa, así que se mira el lienzo entero (cada 4 píxeles).
const lienzoPintado = (page) => page.evaluate(() => {
  const c = document.querySelector('.banners__lienzo');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < d.length; i += 16) if (d[i] > 0) return true;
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
  // Las fotos de Nueva York de fondo (se piden tras load): las pruebas de contraste miden con ellas pintadas.
  await expect.poll(async () => (await estado(page)).fotos.every(Boolean), { timeout: 15000, message: 'fotos de fondo cargadas' }).toBe(true);
}
// En reposo, la foto de ese banner ya entera (terminó su fundido de entrada): el contraste se mide con ella.
const fotoEntera = (page, k) => expect.poll(async () => JSON.stringify((await estado(page)).fotosPintadas.map(([i, a]) => [i, a])), { message: `foto del banner ${k}` }).toBe(JSON.stringify([[k - 1, 1]]));

/* ---------- Estructura y datos ---------- */

test('tres banners en orden sobre un escenario aria-hidden (el 04 de los tres Latte Frío se retiró)', async ({ page }) => {
  await page.goto('/index.html');
  expect(await page.$$eval('main > section[data-section]', (s) => s.map((x) => x.dataset.section)))
    .toEqual(['banners', 'introduce', 'offer', 'ritual', 'space', 'private', 'invite']);
  const sec = page.locator('main > section.banners');
  await expect(sec.locator(':scope > .banners__escenario')).toHaveAttribute('aria-hidden', 'true');
  await expect(sec.locator('.banners__escenario > picture > img.banners__lcp')).toHaveCount(1);
  await expect(sec.locator('.banners__escenario > canvas')).toHaveCount(1);
  expect(await sec.locator(':scope > section.banner').evaluateAll((l) => l.map((x) => x.dataset.banner))).toEqual(['1', '2', '3']);
  // Kicker numerado, titular y texto reales en HTML (nada de texto en el canvas).
  const kickers = await sec.locator('.banner__kicker').allTextContents();
  expect(kickers.map((t) => t.replace(/\s+/g, ' ').trim())).toEqual(['01 · El ritual', '02 · Café con leche', '03 · El espacio']);
  await expect(sec.locator('h1')).toHaveCount(1);
  await expect(sec.locator('.banner[data-banner="1"] h1')).toHaveText('Café estilo Nueva York en el centro de Manizales');
  await expect(sec.locator('.banner[data-banner="2"] h2')).toHaveText('Café con leche, sin prisa.');
  await expect(sec.locator('.banner[data-banner="3"] h2')).toHaveText('Trabaja, reúnete, quédate.');
  // El banner 04 (tres vasos de Latte Frío con pitillo, título LATTE FRÍO, palabra HIELO y su .add P/M/G) ya no está.
  await expect(page.locator('#banner-4, .banner[data-banner="4"]')).toHaveCount(0);
  await expect(sec.locator('.add, .size-picker, .btn-add')).toHaveCount(0);
  await expect(sec.getByRole('heading', { name: 'Latte Frío', exact: true })).toHaveCount(0);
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
  // Y es el elemento que el navegador mide como LCP (Chromium: webkit no expone la API), también después de que llega
  // y se pinta la foto de fondo del banner 01 (en un canvas: una <img> a pantalla completa le ganaba).
  if (browserName === 'chromium') expect(await page.evaluate(() => window.__lcpEl)).toContain('banners__lcp');
  await expect.poll(async () => (await estado(page)).fotosPintadas.some(([i, a]) => i === 0 && a === 1), { timeout: 15000 }).toBe(true);
  await page.waitForTimeout(300);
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
  expect(Object.keys(M.tramos)).toEqual(['1', '2', '3']);
  for (const k of [1, 2, 3]) {
    await irA(page, k);
    await expect.poll(async () => enTramo((await estado(page)).frame, M.tramos[k]), { message: `banner ${k}` }).toBe(true);
    // Y el canvas llega a ese fotograma (la secuencia entera carga en local).
    await expect.poll(async () => { const s = await estado(page); return s.dibujado === s.objetivo; }, { timeout: 10000 }).toBe(true);
    expect(await lienzoPintado(page)).toBe(true);
  }
  // El 01 arranca quieto en el fotograma 0 y el 03 termina quieto en el último (el vaso posado) al soltarse el escenario.
  await irA(page, 3, 1);
  expect((await estado(page)).frame).toBe(M.tramos[3][1]);
  expect(M.tramos[3][1]).toBe(M.d.n - 1);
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
  // La memoria queda acotada al límite calculado de la secuencia activa (suelta adelante + suelta atrás + 1 + protegidos), nunca todos los fotogramas.
  const mem = await estado(page);
  expect(mem.n).toBeGreaterThan(60); // 162 en d, 81 en m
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
    // O hay un fotograma dibujado (con píxeles) o se ve la imagen LCP bajo el canvas transparente. En una sola lectura:
    // entre dos evaluate el canvas podía pintar y esconder la imagen LCP (falso "en blanco" con la máquina cargada).
    const [s, visible] = await page.evaluate(() => {
      const s = NYWBanners.estado();
      const e = document.querySelector('img.banners__lcp');
      const hayLcp = e.complete && e.naturalWidth > 0 && getComputedStyle(e).visibility === 'visible';
      if (s.dibujado < 0) return [s, hayLcp];
      const c = document.querySelector('.banners__lienzo');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      for (let i = 3; i < d.length; i += 16) if (d[i] > 0) return [s, true];
      return [s, false];
    });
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

test('Tab por los CTA: foco visible, a la vista, por encima del escenario y fotograma en su tramo', async ({ page, browserName }) => {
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
  // Banner 1: Ver la carta, WhatsApp; 2: nada; 3: dos enlaces.
  expect(paradas.length).toBeGreaterThanOrEqual(4);
  for (const p of paradas) {
    expect(p.visible, `${p.nombre}: foco visible`).toBe(true);
    expect(p.aLaVista, `${p.nombre}: a la vista y bajo el header`).toBe(true);
    expect(p.libre, `${p.nombre}: nada lo tapa (el escenario va detrás)`).toBe(true);
    expect(Math.abs(p.k - p.kCentro), `${p.nombre}: el banner del foco y el del centro`).toBeLessThanOrEqual(1);
    expect(enTramo(p.frame, M.tramos[p.kCentro]), `${p.nombre}: fotograma ${p.frame} en el tramo ${p.kCentro}`).toBe(true);
  }
  // Se recorrieron los CTA de los banners 1 y 3.
  expect(new Set(paradas.map((p) => p.k))).toEqual(new Set([1, 3]));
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
    for (const k of [1, 2, 3]) {
      const img = page.locator(`.banner[data-banner="${k}"] .banner__fijo img`);
      await img.scrollIntoViewIfNeeded();
      await expect(img).toBeVisible();
      await expect.poll(() => img.evaluate((e) => e.complete && e.naturalWidth > 0)).toBe(true);
      expect(await img.evaluate((e) => e.currentSrc)).toBe(`${base}${seq}/f-${pad3(enSeq(M, seq, M.fijos[k]))}.webp`);
    }
    // Los fijos caen dentro de su tramo.
    for (const k of [1, 2, 3]) expect(enTramo(M.fijos[k], M.tramos[k]), `fijo ${k}`).toBe(true);
    // Solo se pidieron los tres fijos de este encuadre (nada de la secuencia ni del fotograma 0 del escenario).
    const permitidos = new Set([1, 2, 3].map((k) => new URL(`${base}${seq}/f-${pad3(enSeq(M, seq, M.fijos[k]))}.webp`).pathname));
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
    for (const k of [1, 2, 3]) {
      const img = page.locator(`.banner[data-banner="${k}"] .banner__fijo img`);
      await expect(img).toBeVisible();
      expect(await img.getAttribute('src')).toMatch(new RegExp(`/d/f-${pad3(M.fijos[k])}\\.webp$`));
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate((e) => e.complete && e.naturalWidth > 0)).toBe(true);
    }
    const permitidos = new Set([1, 2, 3].map((k) => new URL(`${base}d/f-${pad3(M.fijos[k])}.webp`).pathname));
    expect(frames.filter((p) => !permitidos.has(p))).toEqual([]);
  });
});

/* ---------- El banner 04 se retiró (dueño, 2026-12-11) ---------- */

// "elimina por favor la parte en la que aparecen los tres lattes y les cae el pitillo": sin banner 04 ni sus
// fotogramas (162-215 en d), la animación termina con el vaso posado al final del tramo 3. El Latte Frío sigue en la
// carta de bebidas frías con sus precios de hoy.
test('sin banner 04: la secuencia acaba en el tramo 3 y el Latte Frío sigue en la carta con P, M y G', async ({ page }, info) => {
  test.skip(info.project.name !== 'escritorio', 'archivos y una página de la carta: una vez');
  const base = new URL('../ny-workcafe/assets/img/banners/', import.meta.url);
  const M = JSON.parse(readFileSync(new URL('manifest.json', base), 'utf8'));
  expect(Object.keys(M.tramos)).toEqual(['1', '2', '3']);
  expect(Object.keys(M.fijos)).toEqual(['1', '2', '3']);
  for (const seq of ['d', 'm']) {
    expect(existsSync(new URL(`${seq}/f-${pad3(M[seq].n - 1)}.webp`, base)), `${seq}: el último fotograma`).toBe(true);
    expect(existsSync(new URL(`${seq}/f-${pad3(M[seq].n)}.webp`, base)), `${seq}: nada después del último`).toBe(false);
  }
  expect(M.tramos[3][1]).toBe(M.d.n - 1);
  await page.goto('/bebidas-frias.html');
  const enCarta = await page.locator('.add[data-product="Latte Frío"]').evaluate((e) => JSON.parse(e.dataset.sizes));
  expect(enCarta).toEqual(latte);
  expect(latte).toEqual({ P: 7500, M: 8500, G: 10500 });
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
  for (const k of [1, 2, 3]) { await irA(page, k); await page.waitForTimeout(150); }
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

// Contraste AA del texto pequeño de cada banner (delante del escenario) contra lo más oscuro que queda detrás
// (fotograma + velo + la foto de Nueva York de fondo): se oculta el texto, se captura la caja del elemento y se mide. Los títulos van detrás de la
// animación y se miden aparte (texto grande, 3:1 donde la animación no los tapa).
test('texto de los banners con contraste AA (4,5:1) sobre el fotograma y el velo', async ({ page }) => {
  await abrir(page);
  const SEL = ['.banner__kicker', '.lede', '.banner__datos li', '.banner__wa', '.acciones .link-u'];
  const lum = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = ([r, g, b]) => 0.2126 * lum(r) + 0.7152 * lum(g) + 0.0722 * lum(b);
  let medidos = 0;
  for (const k of [1, 2, 3]) {
    await irReposo(page, k); // el reposo (el del 03 ya no es su centro: tras él se posa el vaso)
    await expect.poll(async () => { const s = await estado(page); return s.dibujado === s.objetivo; }, { timeout: 10000 }).toBe(true);
    await page.waitForTimeout(500); // fin de la entrada CSS del banner 01
    await fotoEntera(page, k); // detrás, la foto de Nueva York del banner
    const banner = page.locator(`.banner[data-banner="${k}"]`);
    // Color real de cada texto, antes de ocultarlo.
    const items = await banner.evaluate((b, sels) => sels.flatMap((s) => [...b.querySelectorAll(s)].map((e, i) => {
      const c = getComputedStyle(e).color.match(/\d+(\.\d+)?/g).map(Number);
      return { s, i, c: c.slice(0, 3) };
    })), SEL);
    const estilo = await page.addStyleTag({ content: '.banner *, .banner *::after { color: transparent !important; text-decoration-color: transparent !important; } .banner svg { visibility: hidden !important; } .banner .link-u::after { display: none !important; } .banner .btn { border-color: transparent !important; background: transparent !important; } .banner__datos li::before { display: none !important; }' });
    for (const it of items) {
      const png = (await captura(page, banner.locator(it.s).nth(it.i))).toString('base64');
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
  expect(medidos).toBeGreaterThanOrEqual(11); // sin los 3 títulos, que se miden en su propia prueba
  // El texto del botón principal sobre su fondo café (estático; tras la transición de color al quitar el estilo de prueba).
  await page.waitForTimeout(500);
  const [fg, bg] = await page.locator('.banner .btn--primary').first().evaluate((e) => { const s = getComputedStyle(e); return [s.color, s.backgroundColor].map((c) => c.match(/\d+/g).slice(0, 3).map(Number)); });
  expect((L(fg) + 0.05) / (L(bg) + 0.05)).toBeGreaterThanOrEqual(4.5);
});

/* ---------- El límite tras el banner 03: el escenario sticky no invade la sección siguiente ---------- */

// Con la intro a la vista justo tras .banners, el escenario ya no se solapa con la intro y su título se ve y recibe el hit-test.
for (const conGsap of [true, false]) {
  test(`el escenario termina con el banner 03 y no tapa la intro (${conGsap ? 'con' : 'sin'} GSAP)`, async ({ page }) => {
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
  for (const k of [1, 2, 3]) {
    await irReposo(page, k);
    const o = await page.evaluate((k) => +getComputedStyle(document.querySelector(`#banner-${k} .banner__texto`)).opacity, k);
    expect(o, `banner ${k} en reposo`).toBeGreaterThanOrEqual(0.99);
  }
});

test('vertical: con el foco en un texto y bajando o subiendo, nunca dos textos visibles y el del foco entero', async ({ page }, info) => {
  test.skip(info.project.name === 'escritorio' || info.project.name === 'webkit', 'solo en vertical');
  await abrir(page);
  await irA(page, 3, 0.5);
  await page.locator('#banner-3 .acciones a:last-child').focus();
  const r = await page.evaluate(async () => {
    const fin = document.querySelector('.banners').getBoundingClientRect().bottom + scrollY - innerHeight;
    const t3 = document.querySelector('#banner-3 .banner__texto');
    let maxVis = 0, foco3 = 1;
    for (let y = fin; y >= 0; y -= 16) {
      window.scrollTo(0, y);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      maxVis = Math.max(maxVis, [...document.querySelectorAll('.banner__texto')].filter((t) => +getComputedStyle(t).opacity > 0.05).length);
      const b = t3.getBoundingClientRect();
      if (b.top >= 0 && b.bottom <= innerHeight) foco3 = Math.min(foco3, +getComputedStyle(t3).opacity); // a la vista: entero
    }
    return { maxVis, foco3 };
  });
  expect(r.maxVis).toBeLessThanOrEqual(1);
  expect(r.foco3, 'el texto con el foco, cuando está a la vista').toBeGreaterThanOrEqual(0.99);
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

/* ---------- Banners 3D: títulos gigantes detrás de la animación y menos recorrido ---------- */
// Spec docs/superpowers/specs/2026-12-06-banners-3d-design.md. Capas, de atrás adelante: crema, foto de Nueva York con
// el velo del título, título Didone (texto real), escenario (secuencia con fondo transparente) y texto pequeño delante.
// Las palabras gigantes de fondo (RITUAL, LECHE, ESPACIO) se retiraron a pedido del dueño (2026-12-12).

const irY = (page, y) => page.evaluate((y) => (window.NYWMotion && NYWMotion.lenis ? NYWMotion.lenis.scrollTo(y, { immediate: true, force: true }) : window.scrollTo(0, y)), y);
const dosRaf = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
async function irReposo(page, k) {
  const R = (await estado(page)).reposos;
  await irY(page, R[k - 1]);
  await dosRaf(page);
  return R;
}
const corta = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;

test('textos de los títulos y nombres accesibles; la segunda parte en caramelo y sin palabras gigantes de fondo', async ({ page }) => {
  await page.goto('/index.html');
  const nombres = ['Café estilo Nueva York en el centro de Manizales', 'Café con leche, sin prisa.', 'Trabaja, reúnete, quédate.'];
  for (const [i, n] of nombres.entries()) {
    const h = page.getByRole('heading', { level: i === 0 ? 1 : 2, name: n, exact: true });
    await expect(h, n).toHaveCount(1);
    await expect(h).toHaveClass(/banner__titulo/);
    // Dos colores: la primera parte café oscuro y la segunda caramelo.
    const [c1, c2] = await h.evaluate((e) => [getComputedStyle(e.querySelector('.banner__l')).color, getComputedStyle(e.querySelector('.banner__acento')).color]);
    expect(c1).toBe('rgb(43, 26, 18)');
    expect(c2).toBe('rgb(163, 90, 44)');
  }
  // Sin las palabras gigantes de fondo (dueño, 2026-12-12: "En todos los banners quita la letra blanca grande del
  // fondo"): ni el <svg> de contornos ni nada más grande que el título dentro de los banners.
  await expect(page.locator('.banner__fondo, .banners svg:not(.icon):not(.icon *)')).toHaveCount(0);
  const grandes = await page.$$eval('.banners *', (es) => es.filter((e) => !e.closest('.banner__titulo') && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) > 40).map((e) => e.className));
  expect(grandes, 'texto grande fuera de los títulos').toEqual([]);
  // El banner se sigue nombrando por su título.
  await expect(page.getByRole('region', { name: 'Café con leche, sin prisa.', exact: true })).toHaveCount(1);
});

test('las capas: foto < título < escenario < texto pequeño, en un solo contexto de apilamiento', async ({ page }) => {
  await abrir(page);
  for (const k of [1, 2, 3]) {
    await irReposo(page, k);
    await expect.poll(async () => { const s = await estado(page); return s.dibujado === s.objetivo; }, { timeout: 10000 }).toBe(true);
    const r = await page.evaluate((k) => {
      const sec = document.querySelector('.banners');
      const b = document.querySelector(`#banner-${k}`);
      const titulo = b.querySelector('.banner__titulo'), texto = b.querySelector('.banner__texto'), fotos = document.querySelector('.banners__fotos');
      const esc = document.querySelector('.banners__escenario');
      const z = (e) => getComputedStyle(e).zIndex;
      // Ningún elemento entre la capa y .banners crea su propio contexto (si no, el título no podría ir bajo el escenario).
      const crea = (e) => { const c = getComputedStyle(e); return c.zIndex !== 'auto' || c.opacity !== '1' || c.transform !== 'none' || c.filter !== 'none' || c.isolation === 'isolate' || /sticky|fixed/.test(c.position) || c.willChange !== 'auto' || c.contain !== 'none'; };
      const contextos = [titulo, texto].flatMap((e) => { const l = []; for (let p = e.parentElement; p && p !== sec; p = p.parentElement) if (crea(p)) l.push(p.className); return l; });
      // En el centro de la primera línea del título, de arriba abajo: el escenario (canvas) va antes que el título.
      const l = titulo.querySelector('.banner__l').getBoundingClientRect();
      const pila = document.elementsFromPoint(l.left + l.width / 2, l.top + l.height / 2);
      const iEsc = pila.findIndex((e) => esc.contains(e));
      const iTit = pila.findIndex((e) => titulo.contains(e));
      // El texto pequeño queda delante de todo.
      const kr = b.querySelector('.banner__kicker').getBoundingClientRect();
      const arriba = document.elementFromPoint(kr.left + 4, kr.top + kr.height / 2);
      return {
        aislado: getComputedStyle(sec).isolation, contextos,
        z: [z(fotos), z(titulo.querySelector('.banner__l')), z(esc), z(texto)].map(Number),
        h1Contexto: crea(titulo),
        iEsc, iTit, kicker: !!arriba && texto.contains(arriba),
      };
    }, k);
    expect(r.aislado, `banner ${k}`).toBe('isolate');
    expect(r.contextos, `banner ${k}: contextos intermedios`).toEqual([]);
    expect(r.h1Contexto, `banner ${k}: el h1 no crea contexto (cada línea va bajo el escenario)`).toBe(false);
    expect(r.z[0], `banner ${k} z foto < título`).toBeLessThan(r.z[1]);
    expect(r.z[1], `banner ${k} z título < escenario`).toBeLessThan(r.z[2]);
    expect(r.z[2], `banner ${k} z escenario < texto`).toBeLessThan(r.z[3]);
    expect(r.iEsc, `banner ${k}: el escenario en la pila`).toBeGreaterThanOrEqual(0);
    expect(r.iTit, `banner ${k}: el título en la pila`).toBeGreaterThan(r.iEsc);
    expect(r.kicker, `banner ${k}: el kicker delante del escenario`).toBe(true);
  }
});

test('la Didone solo en los títulos, precargada en la home y sin pedirse en las demás páginas', async ({ page }) => {
  const pedidas = [];
  page.on('request', (r) => { if (/bodoni/.test(r.url())) pedidas.push(r.url()); });
  await page.goto('/index.html');
  await listo(page);
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('600 64px "Bodoni Moda NYW"'))).toBe(true);
  await expect(page.locator('head link[rel="preload"][as="font"][href$="bodoni-moda-display-600.woff2"][crossorigin]')).toHaveCount(1);
  const r = await page.evaluate(() => {
    const usa = (e) => /Bodoni Moda NYW/.test(getComputedStyle(e).fontFamily);
    const titulos = [...document.querySelectorAll('.banner__titulo')];
    // Elementos con texto propio que usan la Didone fuera de los títulos (un <svg> la hereda sin usarla: sin texto).
    const fuera = [...document.querySelectorAll('body *')].filter((e) => usa(e) && !titulos.some((t) => t.contains(e)) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
    return { titulos: titulos.map(usa), fuera: fuera.map((e) => e.tagName + '.' + e.className) };
  });
  expect(r.titulos).toEqual([true, true, true]);
  expect(r.fuera).toEqual([]);
  expect(pedidas.length).toBe(1);
  // Otra página con fonts.css (en una pestaña nueva: WebKit avisa tarde de peticiones de la página anterior): la
  // @font-face no se usa, así que no se descarga.
  const otra = await page.context().newPage();
  const enOtra = [];
  otra.on('request', (r) => { if (/bodoni/.test(r.url())) enOtra.push(r.url()); });
  await otra.goto('/bebidas-frias.html');
  await otra.evaluate(() => document.fonts.ready);
  await otra.waitForTimeout(300);
  expect(enOtra).toEqual([]);
});

// También en un escritorio bajo y en un celular apaisado (revisión final M-2; en el apaisado nada se funde: S.fundible).
for (const vp of [null, { width: 1280, height: 640 }, { width: 844, height: 390 }, { width: 360, height: 740 }]) {
  test(`títulos en reposo: tinta 4,5:1 y caramelo 3:1 (texto grande) sobre la foto y su velo, y la animación no tapa más de la mitad${vp ? ` (${vp.width}×${vp.height})` : ''}`, async ({ page }, info) => {
    if (vp) test.skip(info.project.name !== (vp.height < 480 || vp.width < vp.height ? 'movil' : 'escritorio'), 'un tamaño más, en un solo proyecto');
    if (vp) await page.setViewportSize(vp);
    await abrir(page);
    await page.waitForFunction(() => [...document.querySelectorAll('.banner__entra')].every((e) => e.getAnimations().every((x) => x.playState === 'finished'))); // fin de la entrada CSS del banner 01
    const lum = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const L = ([r, g, b]) => 0.2126 * lum(r) + 0.7152 * lum(g) + 0.0722 * lum(b);
    let medidos = 0, tildesMedidas = 0;
    for (const k of [1, 2, 3]) {
      await irReposo(page, k);
      await expect.poll(async () => { const s = await estado(page); return s.dibujado === s.objetivo; }, { timeout: 10000 }).toBe(true);
      await page.waitForTimeout(600); // fin de la entrada CSS del banner 01
      await fotoEntera(page, k); // el contraste se mide con la foto de Nueva York detrás
      const lineas = page.locator(`#banner-${k} .banner__titulo :is(.banner__l, .banner__sub)`);
      const n = await lineas.count();
      // Opaco en reposo (no es una columna quieta: los demás títulos se funden lejos de su reposo, ver abajo).
      expect(Math.min(...await page.locator(`#banner-${k} .banner__titulo > *`).evaluateAll((l) => l.map((e) => +getComputedStyle(e).opacity))), `banner ${k} opacidad`).toBeGreaterThanOrEqual(0.99);
      // Cuánto de cada línea tapa la animación (alfa del canvas en una malla sobre la caja de la línea).
      const tapado = await lineas.evaluateAll((ls) => {
        const c = document.querySelector('.banners__lienzo');
        const cr = c.getBoundingClientRect();
        const x = c.getContext('2d');
        return ls.map((l) => {
          // La extensión del texto (los renglones, a lo ancho) con el alto de la caja de la línea: en escritorio la caja
          // de bloque ocupa todo el ancho del título, también donde no hay letras.
          const rg = document.createRange();
          rg.selectNodeContents(l);
          const rs = [...rg.getClientRects()].filter((q) => q.width > 0), bx = l.getBoundingClientRect();
          const izq = Math.min(...rs.map((q) => q.left)), r = { left: izq, top: bx.top, width: Math.max(...rs.map((q) => q.right)) - izq, height: bx.height };
          let t = 0, n = 0;
          for (let i = 0; i < 24; i++) for (let j = 0; j < 6; j++) {
            const px = r.left + ((i + 0.5) / 24) * r.width, py = r.top + ((j + 0.5) / 6) * r.height;
            if (px < cr.left || px >= cr.right || py < cr.top || py >= cr.bottom) continue;
            n++;
            // "Tapado": más de ~40 % opaco (el vaso, el líquido, el hielo); un brillo o una sombra suave no esconde la letra.
            if (x.getImageData(Math.floor(((px - cr.left) / cr.width) * c.width), Math.floor(((py - cr.top) / cr.height) * c.height), 1, 1).data[3] > 100) t++;
          }
          return n ? t / n : 0;
        });
      });
      // Las líneas gigantes pueden quedar tapadas hasta la mitad; la coletilla del h1 ("en el centro de Manizales", más
      // pequeña) casi nada (revisión M-1).
      // Una línea DELANTE del escenario (z ≥ 3: la coletilla en vertical, con su velo) no se tapa: se mide su contraste
      // con el escenario visible.
      const esSub = await lineas.evaluateAll((ls) => ls.map((l) => l.classList.contains('banner__sub')));
      const delante = await lineas.evaluateAll((ls) => ls.map((l) => +getComputedStyle(l).zIndex >= 3));
      for (const [i, t] of tapado.entries()) if (!delante[i]) expect(t, `banner ${k} línea ${i}: fracción tapada por la animación`).toBeLessThanOrEqual(esSub[i] ? 0.15 : 0.5);
      // Contraste de lo que no tapa la animación: sin el escenario y con el texto transparente, lo que queda detrás es
      // la foto de Nueva York (canvas .banners__ciudad), el velo y el crema.
      const items = await lineas.evaluateAll((ls) => ls.map((e) => { const c = getComputedStyle(e); return { c: c.color.match(/\d+/g).slice(0, 3).map(Number), px: parseFloat(c.fontSize), peso: +c.fontWeight, acento: e.classList.contains('banner__acento') }; }));
      const ocultar = '.banner__titulo, .banner__titulo * { color: transparent !important; } .banner__texto { visibility: hidden !important; }';
      for (const pasada of [true, false]) { // primero las líneas delante del escenario (con él visible), luego las de detrás (sin él)
      const estilo = await page.addStyleTag({ content: (pasada ? '' : '.banners__escenario { visibility: hidden !important; } ') + ocultar });
      for (let i = 0; i < n; i++) {
        if (delante[i] !== pasada) continue;
        const png = (await page.screenshot({ clip: await cajaTexto(lineas.nth(i)), animations: 'disabled' })).toString('base64');
        const extremos = await page.evaluate(async (b64) => {
          const img = new Image();
          img.src = 'data:image/png;base64,' + b64;
          await img.decode();
          const c = document.createElement('canvas');
          c.width = img.width; c.height = img.height;
          const x = c.getContext('2d');
          x.drawImage(img, 0, 0);
          const d = x.getImageData(0, 0, c.width, c.height).data;
          const lum = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
          let lo = 1, hi = 0;
          for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * lum(d[i]) + 0.7152 * lum(d[i + 1]) + 0.0722 * lum(d[i + 2]); lo = Math.min(lo, l); hi = Math.max(hi, l); }
          return [lo, hi];
        }, png);
        const lt = L(items[i].c);
        const peor = Math.min(...extremos.map((lb) => (Math.max(lb, lt) + 0.05) / (Math.min(lb, lt) + 0.05)));
        const grande = items[i].px >= 24 || (items[i].px >= 18.66 && items[i].peso >= 700);
        // Las líneas de tinta, por encima del mínimo: 4,5:1 también siendo texto grande (dueño, 2026-12-12: "que todo se
        // lea mejor"); la caramelo, 3:1 (texto grande).
        const tinta = !items[i].acento;
        expect(peor, `banner ${k} línea ${i} (${items[i].px}px)`).toBeGreaterThanOrEqual(grande && !tinta ? 3 : 4.5);
        medidos++;
        // Las tildes (É de CAFÉ, QUÉDATE, Ú de REÚNETE) asoman sobre la caja de la línea (line-height 0,9): la franja
        // de cada letra acentuada desde lo alto de su tilde (la tinta real, measureText) hasta lo alto de la mayúscula
        // (E), con su ancho, también tiene AA de texto grande (revisión final M-1).
        const tildes = await lineas.nth(i).evaluate((e) => {
          const out = [];
          const cs = getComputedStyle(e);
          const em = parseFloat(cs.fontSize);
          const cx = document.createElement('canvas').getContext('2d');
          cx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
          const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
          for (let t = w.nextNode(); t; t = w.nextNode()) {
            for (let j = 0; j < t.data.length; j++) {
              if (!/[ÁÉÍÓÚáéíóú]/.test(t.data[j])) continue;
              const r = document.createRange();
              r.setStart(t, j); r.setEnd(t, j + 1);
              const b = r.getBoundingClientRect();
              const m = cx.measureText(cs.textTransform === 'uppercase' ? t.data[j].toUpperCase() : t.data[j]); // el DOM dice «Café»
              const tope = b.top + m.fontBoundingBoxAscent - m.actualBoundingBoxAscent; // lo alto de la tilde
              const cap = b.top + m.fontBoundingBoxAscent - cx.measureText('E').actualBoundingBoxAscent;
              if (cap - tope > 0.05 * em) out.push({ x: b.left, y: tope, width: b.width, height: cap - tope, letra: t.data[j] });
            }
          }
          return out;
        });
        for (const { letra, ...caja } of tildes) {
          const png2 = (await page.screenshot({ clip: caja, animations: 'disabled' })).toString('base64');
          const ext2 = await page.evaluate(async (b64) => {
            const img = new Image();
            img.src = 'data:image/png;base64,' + b64;
            await img.decode();
            const c = document.createElement('canvas');
            c.width = img.width; c.height = img.height;
            const x = c.getContext('2d');
            x.drawImage(img, 0, 0);
            const d = x.getImageData(0, 0, c.width, c.height).data;
            const lum = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
            let lo = 1, hi = 0;
            for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * lum(d[i]) + 0.7152 * lum(d[i + 1]) + 0.0722 * lum(d[i + 2]); lo = Math.min(lo, l); hi = Math.max(hi, l); }
            return [lo, hi];
          }, png2);
          const peorT = Math.min(...ext2.map((lb) => (Math.max(lb, lt) + 0.05) / (Math.min(lb, lt) + 0.05)));
          expect(peorT, `banner ${k} línea ${i}: tilde de la ${letra}`).toBeGreaterThanOrEqual(3);
          tildesMedidas++;
        }
      }
      await estilo.evaluate((e) => e.remove());
      }
    }
    expect(medidos).toBeGreaterThanOrEqual(7);
    expect(tildesMedidas, 'tildes medidas (CAFÉ ×2, REÚNETE, QUÉDATE)').toBeGreaterThanOrEqual(4);
  });
}

// Revisión final M-2: el velo de cada título se vuelve a medir cuando llega la Didone (document.fonts.ready). Simula un
// Android (sin Georgia ni Times: el respaldo no está ajustado a la Didone y en vertical cambia de renglones): los
// respaldos locales pasan a Courier sin size-adjust y la Didone llega 2,5 s tarde. El velo con la Didone ya puesta debe
// ser el de una medición nueva (un resize), no el que se midió con el respaldo.
test('el velo de los títulos se vuelve a medir cuando llega la fuente de los títulos', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'en vertical (los títulos cambian de renglones con otro respaldo)');
  await page.route('**/assets/css/fonts.css', async (route) => {
    const r = await route.fetch();
    let css = await r.text();
    css = css.replace(/(font-family: 'Bodoni NYW (?:Georgia|Times)';[\s\S]*?)src:[^;]+;\s*size-adjust:[^;]+;\s*ascent-override:[^;]+;\s*descent-override:[^;]+;/g,
      "$1src: local('Courier New Bold'), local('CourierNewPS-BoldMT'), local('Courier New');");
    expect(css).toContain('Courier New');
    await route.fulfill({ response: r, body: css });
  });
  await page.route('**/bodoni-moda-display-600.woff2', async (route) => { await new Promise((r) => setTimeout(r, 2500)); await route.continue(); });
  await page.goto('/index.html', { waitUntil: 'domcontentloaded' }); // el load espera a la fuente precargada
  await expect.poll(async () => (await estado(page)).manifestListo).toBe(true);
  const velos = () => page.$$eval('.banner__titulo', (hs) => hs.map((h) => h.style.getPropertyValue('--bn-velo')));
  expect(await page.evaluate(() => document.fonts.check('600 60px "Bodoni Moda NYW"')), 'la Didone aún no llegó').toBe(false);
  const conRespaldo = await velos();
  await page.waitForFunction(() => document.fonts.check('600 60px "Bodoni Moda NYW"'));
  await page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));
  const conDidone = await velos();
  await page.evaluate(() => { dispatchEvent(new Event('resize')); });
  const nuevo = await velos();
  expect(nuevo, 'el escenario simulado cambia el velo (si no, la prueba no prueba nada)').not.toEqual(conRespaldo);
  expect(conDidone, 'velo medido de nuevo con la Didone').toEqual(nuevo);
});

/* ---------- Títulos que se leen (dueño, 2026-12-12) ---------- */
// "Quita … la letra blanca grande … la idea es que se pueda leer bien Café Estilo New York, y la siguiente café con
// leche, sin prisa … intenta que todo se lea mejor y sea claro". En el reposo de cada banner la animación (vaso,
// chorros, portafiltro, hielo: alfa del canvas > 100) no pasa por la primera palabra de ningún título ni por
// "SIN PRISA." del 02; en vertical (celulares y tablets), por ninguna palabra de los títulos 01 y 02.
const tapadoPorPalabra = (page, k) => page.evaluate((k) => {
  const c = document.querySelector('.banners__lienzo'), cr = c.getBoundingClientRect(), x = c.getContext('2d');
  const tapa = (r) => {
    let t = 0, n = 0;
    for (let i = 0; i < 24; i++) for (let j = 0; j < 6; j++) {
      const px = r.left + ((i + 0.5) / 24) * r.width, py = r.top + ((j + 0.5) / 6) * r.height;
      if (px < cr.left || px >= cr.right || py < cr.top || py >= cr.bottom) continue;
      n++;
      if (x.getImageData(Math.floor(((px - cr.left) / cr.width) * c.width), Math.floor(((py - cr.top) / cr.height) * c.height), 1, 1).data[3] > 100) t++;
    }
    return n ? t / n : 0;
  };
  return [...document.querySelectorAll(`#banner-${k} .banner__titulo > .banner__l`)].map((l) => {
    const bx = l.getBoundingClientRect(), lh = parseFloat(getComputedStyle(l).fontSize) * 0.9, palabras = [];
    const w = document.createTreeWalker(l, NodeFilter.SHOW_TEXT);
    for (let t = w.nextNode(); t; t = w.nextNode()) {
      const re = /\S+/g;
      let m;
      while ((m = re.exec(t.data))) {
        const rg = document.createRange();
        rg.setStart(t, m.index); rg.setEnd(t, m.index + m[0].length);
        const r = rg.getBoundingClientRect();
        // A lo alto, el renglón de la palabra (line-height 0,9), no la caja de la fuente.
        const fila = Math.floor((r.top + r.height / 2 - bx.top) / lh);
        palabras.push({ p: m[0], t: tapa({ left: r.left, width: r.width, top: bx.top + fila * lh, height: lh }) });
      }
    }
    return { acento: l.classList.contains('banner__acento'), palabras };
  });
}, k);
const lectura = { escritorio: [null, { width: 1366, height: 657 }], movil: [null, { width: 360, height: 740 }], tablet: [null], webkit: [null] };
test('en reposo la animación no tapa la primera palabra de ningún título ni "SIN PRISA."; en vertical, ninguna de los títulos 01 y 02', async ({ page }, info) => {
  test.setTimeout(60000);
  for (const vp of lectura[info.project.name] || [null]) {
    if (vp) await page.setViewportSize(vp);
    await abrir(page);
    const tag = `${page.viewportSize().width}×${page.viewportSize().height}`;
    const m = secuenciaDe(page.viewportSize()) === 'm';
    for (const k of [1, 2, 3]) {
      await irReposo(page, k);
      await expect.poll(async () => { const s = await estado(page); return s.dibujado === s.objetivo; }, { timeout: 10000 }).toBe(true);
      await dosRaf(page);
      const lineas = await tapadoPorPalabra(page, k);
      const primera = lineas[0].palabras[0];
      expect(primera.t, `${tag} banner ${k}: primera palabra (${primera.p})`).toBeLessThanOrEqual(0.02);
      if (k === 2) for (const { p, t } of lineas.find((l) => l.acento).palabras) expect(t, `${tag} banner 2: ${p}`).toBeLessThanOrEqual(0.1);
      if (m && k < 3) for (const l of lineas) for (const { p, t } of l.palabras) expect(t, `${tag} banner ${k}: ${p}`).toBeLessThanOrEqual(0.05);
    }
  }
});

// En 16:9 el vaso del tramo 2 cruzaba la segunda línea del 02: alrededor de su reposo el canvas del escenario va a la
// derecha (DESPLAZA_02 de su ancho), entero en la pausa y de vuelta a 0 en los reposos 01 (el LCP) y 03 (el vaso posado).
test('el escenario va a la derecha solo alrededor del reposo del 02 (en 16:9) y vuelve a su sitio en los reposos 01 y 03', async ({ page }) => {
  await abrir(page);
  const d = secuenciaDe(page.viewportSize()) === 'd';
  const des = async () => {
    const s = await estado(page);
    const tr = await page.evaluate(() => { const c = document.querySelector('.banners__lienzo'); return [c.style.transform, document.querySelector('.banners__escenario').clientWidth]; });
    return { dx: s.desplazamiento, tr: tr[0], ancho: tr[1] };
  };
  const R = await irReposo(page, 1);
  expect((await des()).dx, 'reposo 01').toBe(0);
  await irY(page, (R[0] + R[1]) / 2);
  await dosRaf(page);
  const medio = await des();
  await irReposo(page, 2);
  const r2 = await des();
  await irReposo(page, 3);
  expect((await des()).dx, 'reposo 03').toBe(0);
  if (d) {
    expect(r2.dx / r2.ancho, 'reposo 02: un cuarto del ancho').toBeGreaterThan(0.2);
    expect(r2.tr).toBe(`translate3d(${r2.dx}px, 0px, 0px)`);
    expect(medio.dx, 'a medio camino, a medias').toBeGreaterThan(0);
    expect(medio.dx).toBeLessThan(r2.dx);
  } else {
    expect([r2.dx, r2.tr, medio.dx], 'en vertical no se mueve').toEqual([0, '', 0]);
  }
});

// El velo es un bloque casi uniforme detrás de todo el título (antes, 0,5 detrás de las líneas de tinta y 0,9 detrás de
// la caramelo, a todo el ancho: franjas, y la foto competía con las letras): ≥ 0,83 detrás de cada línea de tinta,
// ≥ 0,93 detrás de la caramelo, y acaba poco después del renglón más largo (la foto se ve entera a su derecha).
test('el velo de cada título es un bloque casi uniforme del ancho del texto', async ({ page }) => {
  await abrir(page);
  for (const k of [1, 2, 3]) {
    await irReposo(page, k);
    const r = await page.evaluate((k) => {
      const h = document.querySelector(`#banner-${k} .banner__titulo`);
      const em = parseFloat(getComputedStyle(h).fontSize), arriba = 0.8 * em; // el inset de arriba del ::before
      const paradas = [...h.style.getPropertyValue('--bn-velo').matchAll(/\/ ([\d.]+)\) ([\d.]+)px/g)].map((m) => [+m[2], +m[1]]);
      const lineas = [...h.children].filter((l) => getComputedStyle(l).position !== 'absolute').map((l) => {
        const a = l.offsetTop + arriba, z = a + l.offsetHeight;
        const dentro = paradas.filter(([y]) => y >= a + 1 && y <= z - 1).map(([, v]) => v);
        return { acento: l.classList.contains('banner__acento'), min: dentro.length ? Math.min(...dentro) : 0 };
      });
      let der = 0;
      const x0 = h.getBoundingClientRect().left;
      for (const l of h.children) {
        if (getComputedStyle(l).position === 'absolute') continue;
        const rg = document.createRange(); rg.selectNodeContents(l);
        for (const q of rg.getClientRects()) der = Math.max(der, q.right - x0);
      }
      const antes = getComputedStyle(h, '::before');
      return { lineas, der, em, ancho: parseFloat(antes.width), izq: parseFloat(antes.left) };
    }, k);
    for (const [i, l] of r.lineas.entries()) expect(l.min, `banner ${k} línea ${i}`).toBeGreaterThanOrEqual(l.acento ? 0.93 : 0.83);
    // Velo entero hasta el renglón más largo (+0,35 em) y luego el fundido de 1 em: nunca todo el ancho del h1.
    const fin = r.izq + r.ancho; // el borde derecho del ::before, desde el h1
    expect(fin, `banner ${k}: el velo cubre el renglón más largo`).toBeGreaterThanOrEqual(r.der + 1.2 * r.em);
    expect(fin, `banner ${k}: y acaba poco después`).toBeLessThanOrEqual(r.der + 1.5 * r.em);
  }
});

test('en reposo solo se ve el título de ese banner; lejos de su reposo los demás títulos y textos se funden', async ({ page }) => {
  await abrir(page);
  await page.waitForFunction(() => [...document.querySelectorAll('.banner__entra')].every((e) => e.getAnimations().every((x) => x.playState === 'finished'))); // fin de la entrada CSS del banner 01
  for (const k of [1, 2, 3]) {
    await irReposo(page, k);
    const r = await page.evaluate(() => [...document.querySelectorAll('.banner')].map((b) => {
      const vis = (e) => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight ? +getComputedStyle(e).opacity : 0; };
      return { t: vis(b.querySelector('.banner__titulo .banner__l')), x: vis(b.querySelector('.banner__texto')) };
    }));
    r.forEach((o, i) => {
      if (i === k - 1) { expect(o.t, `reposo ${k}: su título`).toBeGreaterThanOrEqual(0.99); expect(o.x, `reposo ${k}: su texto`).toBeGreaterThanOrEqual(0.99); }
      else { expect(o.t, `reposo ${k}: título ${i + 1}`).toBeLessThanOrEqual(0.25); expect(o.x, `reposo ${k}: texto ${i + 1}`).toBeLessThanOrEqual(0.05); }
    });
  }
});

test('el título va algo más lento que el scroll', async ({ page }) => {
  await abrir(page);
  const R = await irReposo(page, 2);
  const medir = () => page.evaluate(() => ['.banner__titulo .banner__l', '.banner__texto'].map((s) => document.querySelector(`#banner-2 ${s}`).getBoundingClientRect().top));
  const a = await medir();
  await irY(page, R[1] + 120);
  await dosRaf(page);
  const b = await medir();
  const [dT, dX] = a.map((v, i) => v - b[i]); // cuánto subió cada capa con 120 px de scroll
  expect(dX).toBeCloseTo(120, 0); // el texto pequeño va con el scroll
  expect(dT).toBeLessThan(dX - 5);
  expect(dT).toBeGreaterThan(dX * 0.7);
});

// Scroll corto (2026-12-23, el dueño: "que todos los efectos de inmersión de la página principal necesiten menos
// scroll", la mitad): los reposos a ~0,4 escenarios (antes 0,85 y 0,7, y 1 al principio) y el sticky entero ~0,96
// escenarios de scroll (antes 1,9).
test('recorrido corto: ~0,4 escenarios entre reposos, el sticky la mitad que antes, y cada tramo alcanzable con su pausa', async ({ page }) => {
  test.setTimeout(90000); // ~140 pasos de scroll: en WebKit con la máquina cargada pasaba de 30 s
  await abrir(page);
  const { M } = await manifest(page);
  const { R, esc, alto } = await page.evaluate(() => ({ R: NYWBanners.estado().reposos, esc: document.querySelector('.banners__escenario').clientHeight, alto: document.querySelector('.banners').offsetHeight }));
  const pasos = R.slice(1).map((r, i) => (r - R[i]) / esc);
  for (const p of pasos) { expect(p, `pasos ${pasos.map((x) => x.toFixed(2))}`).toBeGreaterThan(0.3); expect(p).toBeLessThan(0.5); }
  expect(R.length).toBe(3);
  expect((R[2] - R[0]) / esc).toBeLessThanOrEqual(0.85);
  // La sección: el escenario + ~0,96 de recorrido (antes 2,9 escenarios: 1,9 de recorrido); ni más de 1,05 ni tan
  // corto que los reposos se pisen.
  expect(alto / esc - 1, 'recorrido del sticky en escenarios').toBeGreaterThan(0.85);
  expect(alto / esc - 1).toBeLessThanOrEqual(1.05);
  // En cada reposo el fotograma está en su tramo; el 01 en el 0; el 03 a mitad de su tramo (el vaso aún no se posó: el
  // título se lee, dueño 2026-12-11) y el último fotograma (vaso posado) justo cuando se suelta el escenario; entre el
  // 01 y la suelta pasa por todos.
  const fr = [];
  for (const r of R) { await irY(page, r); fr.push((await estado(page)).frame); }
  expect(fr[0]).toBe(0);
  expect(fr[2]).toBeLessThanOrEqual(M.tramos[3][1] - 15);
  const suelta = await page.evaluate(() => { const e = document.querySelector('.banners__escenario'); return document.querySelector('.banners').getBoundingClientRect().bottom + scrollY - parseFloat(getComputedStyle(e).top) - e.clientHeight; });
  expect(suelta - R[2], 'el vaso se posa en un tramo de scroll tras el reposo del 03').toBeGreaterThan(0.15 * esc);
  await irY(page, suelta); expect((await estado(page)).frame).toBe(M.tramos[3][1]);
  await irY(page, suelta - 0.1 * esc); expect((await estado(page)).frame).toBeLessThan(M.tramos[3][1]);
  for (const k of [2, 3]) expect(enTramo(fr[k - 1], M.tramos[k]), `reposo ${k}: ${fr[k - 1]}`).toBe(true);
  const vistos = new Set();
  for (let y = 0; y <= suelta; y += 6) { await irY(page, y); vistos.add((await estado(page)).frame); }
  const faltan = [];
  for (let f = 0; f <= M.tramos[3][1]; f++) if (![...vistos].some((v) => Math.abs(v - f) <= 3)) faltan.push(f);
  expect(faltan, 'fotogramas sin alcanzar (a 6 px por paso)').toEqual([]);
  // Pausa en el reposo del 02 (y del 03, quieto en el último): el fotograma casi no se mueve 20 px arriba y abajo.
  for (const k of [2, 3]) {
    await irY(page, R[k - 1] - 20); const f0 = (await estado(page)).frame;
    await irY(page, R[k - 1] + 20); const f1 = (await estado(page)).frame;
    expect(Math.abs(f1 - f0), `pausa ${k}`).toBeLessThanOrEqual(3);
  }
});

// Escritorios bajos (revisión final I-2): portátiles con la barra del navegador, donde el banner 01 crecía más que el
// escenario y sus CTA quedaban en el borde o debajo.
const escritoriosBajos = [{ width: 1366, height: 657 }, { width: 1280, height: 640 }, { width: 1024, height: 600 }];
for (const vp of [null, { width: 375, height: 667 }, ...escritoriosBajos]) {
  test(`sin solapes: título, texto pequeño y grupo flotante en cada reposo${vp ? ` (${vp.width}×${vp.height})` : ''}`, async ({ page }, info) => {
    const deEscritorio = !!vp && vp.width > vp.height;
    test.skip(!!vp && !deEscritorio && info.project.name !== 'movil', 'el celular bajo, solo en el proyecto móvil');
    test.skip(deEscritorio && info.project.name !== 'escritorio' && info.project.name !== 'webkit', 'escritorio bajo: en los proyectos de escritorio');
    if (vp) await page.setViewportSize(vp);
    await abrir(page);
    // Terminada la entrada CSS del banner 01 (sube 1,5rem desde abajo, con retraso escalonado).
    await page.waitForFunction(() => [...document.querySelectorAll('.banner__entra')].every((e) => e.getAnimations().every((x) => x.playState === 'finished')));
    for (const k of [1, 2, 3]) {
      await irReposo(page, k);
      await page.waitForTimeout(200);
      const r = await page.evaluate((k) => {
        const b = document.querySelector(`#banner-${k}`);
        const caja = (e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; };
        const tit = [...b.querySelectorAll('.banner__titulo :is(.banner__l, .banner__sub)')].flatMap((l) => [...l.getClientRects()].map((x) => ({ left: x.left, right: x.right, top: x.top, bottom: x.bottom })));
        const ui = [...b.querySelector('.banner__texto').children].map(caja);
        const fg = document.querySelector('.float-group');
        const hdr = document.getElementById('site-header').getBoundingClientRect().bottom;
        return { tit, ui, fg: fg ? caja(fg) : null, hdr, vh: innerHeight };
      }, k);
      for (const t of r.tit) for (const u of r.ui) expect(corta(t, u), `banner ${k}: título y texto pequeño se cortan`).toBe(false);
      if (r.fg) {
        for (const u of r.ui) expect(corta(u, r.fg), `banner ${k}: texto pequeño bajo el grupo flotante`).toBe(false);
        for (const t of r.tit) expect(corta(t, r.fg), `banner ${k}: título bajo el grupo flotante`).toBe(false);
      }
      // Todo el texto pequeño a la vista en reposo (bajo el header y dentro de la pantalla).
      for (const u of r.ui) { expect(u.top, `banner ${k}`).toBeGreaterThanOrEqual(r.hdr - 1); expect(u.bottom, `banner ${k}`).toBeLessThanOrEqual(r.vh + 1); }
    }
  });
}

test('escritorios bajos: los CTA del banner 01 se ven enteros al cargar y en su reposo, y el h1 empieza bajo el header', async ({ page }, info) => {
  test.skip(info.project.name !== 'escritorio' && info.project.name !== 'webkit', 'tamaños de escritorio');
  for (const vp of escritoriosBajos) {
    await page.setViewportSize(vp);
    await abrir(page);
    await page.waitForFunction(() => [...document.querySelectorAll('.banner__entra')].every((e) => e.getAnimations().every((x) => x.playState === 'finished')));
    const medir = () => page.evaluate(() => {
      const caja = (e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; };
      const fg = document.querySelector('.float-group');
      return {
        ctas: [...document.querySelectorAll('#banner-1 .acciones a')].map(caja),
        h1: caja(document.querySelector('#banner-1 h1')),
        hdr: document.getElementById('site-header').getBoundingClientRect().bottom,
        fg: fg ? caja(fg) : null,
        op: +getComputedStyle(document.querySelector('#banner-1 .banner__texto')).opacity,
        vh: innerHeight,
      };
    });
    const tag = `${vp.width}×${vp.height}`;
    for (const [donde, y] of [['al cargar', 0], ['en reposo', (await estado(page)).reposos[0]]]) {
      await irY(page, y);
      await dosRaf(page);
      const r = await medir();
      expect(r.op, `${tag} ${donde}: texto del 01 visible`).toBeGreaterThanOrEqual(0.99);
      expect(r.ctas.length).toBe(2);
      for (const c of r.ctas) {
        expect(c.bottom, `${tag} ${donde}: CTA dentro de la pantalla`).toBeLessThanOrEqual(r.vh - 8);
        expect(c.top, `${tag} ${donde}: CTA bajo el header`).toBeGreaterThanOrEqual(r.hdr);
        if (r.fg) expect(corta(c, r.fg), `${tag} ${donde}: CTA bajo el grupo flotante`).toBe(false);
      }
      expect(r.h1.top, `${tag} ${donde}: h1 bajo el header`).toBeGreaterThanOrEqual(r.hdr - 1);
    }
  }
});

test('la secuencia y sus imágenes del HTML (precargas, LCP, fijos) salen de la misma carpeta que el manifest', async ({ page }) => {
  await abrir(page);
  const { base } = await manifest(page);
  // Las imágenes de la secuencia: precargas, el <picture> del escenario y los fijos (las fotos de fondo, .banner__foto,
  // son otra carpeta: assets/img/ny/).
  const urls = await page.evaluate(() => [
    ...[...document.querySelectorAll('head link[rel="preload"][as="image"]')].map((l) => l.href),
    ...[...document.querySelectorAll(':is(.banners__escenario, .banner__fijo) source[srcset]:not([srcset^="data:"])')].map((s) => new URL(s.getAttribute('srcset'), document.baseURI).href),
    ...[...document.querySelectorAll(':is(.banners__escenario, .banner__fijo) img')].map((i) => new URL(i.getAttribute('src'), document.baseURI).href),
  ]);
  expect(urls.length).toBeGreaterThanOrEqual(2 + 1 + 3 + 1 + 3);
  for (const u of urls) expect(u.startsWith(base), u).toBe(true);
});

test('con la fuente de los títulos tardía no hay salto de diseño (CLS < 0,1) y el título se ve con la de reserva', async ({ page }) => {
  await page.route(/bodoni-moda-display-600\.woff2$/, async (r) => { await new Promise((x) => setTimeout(x, 1500)); await r.continue().catch(() => {}); });
  await page.addInitScript(() => {
    window.__cls = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  });
  await page.goto('/index.html');
  await page.waitForTimeout(400);
  expect(await page.locator('h1').evaluate((e) => e.getBoundingClientRect().height)).toBeGreaterThan(100); // ya pintado, con la de reserva
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => document.fonts.check('600 64px "Bodoni Moda NYW"'))).toBe(true);
  expect(await page.evaluate(() => window.__cls)).toBeLessThan(0.1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

// Revisión final I-1: Georgia sin ajustar medía un 10-14 % más que la Didone (cortaba líneas a 1440×900 y cambiaba
// renglones en vertical: CLS 0,149 a 1024×1366 con reduced motion). Con la reserva ajustada (fonts.css) y los renglones
// en cajas de --bn-em-m em (home.css), los tres títulos miden lo mismo con las dos fuentes: mismos renglones, mismo
// alto, ninguna línea más ancha que en la Didone ni fuera de la pantalla, en todos los banners (también los de abajo,
// por si se baja antes de que llegue la fuente).
const tamanosFuente = [[1440, 900], [1366, 657], [1024, 600], [1024, 1366], [1080, 1920], [820, 1180], [390, 844], [360, 740], [844, 390]];
test('con la fuente tardía, en escritorio, escritorio bajo, tablet y celular (con y sin reduced motion): mismos renglones y alto, ninguna línea más ancha que con la Didone, CLS ≈ 0', async ({ browser, browserName }, info) => {
  test.skip(info.project.name !== 'escritorio' && info.project.name !== 'webkit', 'recorre sus propios tamaños: una vez por motor');
  test.setTimeout(150000);
  const medir = (p) => p.evaluate(() => [...document.querySelectorAll('.banner__titulo')].map((t) => ({
    alto: t.getBoundingClientRect().height,
    lineas: [...t.querySelectorAll('.banner__l')].map((l) => {
      const rg = document.createRange();
      rg.selectNodeContents(l);
      const rs = [...rg.getClientRects()].filter((r) => r.width > 0);
      return { ancho: Math.max(...rs.map((r) => r.right)) - Math.min(...rs.map((r) => r.left)), derecha: Math.max(...rs.map((r) => r.right)), renglones: new Set(rs.map((r) => Math.round(r.top))).size };
    }),
  })));
  for (const [w, h] of tamanosFuente) for (const reducedMotion of ['no-preference', 'reduce']) {
    const vertical = w < h;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion, hasTouch: vertical, isMobile: vertical && w < 600 && browserName === 'chromium', baseURL: info.project.use.baseURL });
    const p = await ctx.newPage();
    const tag = `${w}×${h} ${reducedMotion}`;
    let soltar;
    const llega = new Promise((r) => { soltar = r; });
    await p.route(/bodoni-moda-display-600\.woff2$/, async (r) => { await llega; await r.continue().catch(() => {}); });
    await p.addInitScript(() => {
      window.__cls = 0;
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    });
    await p.goto('/index.html', { waitUntil: 'domcontentloaded' });
    await p.waitForTimeout(500);
    const didoneLista = () => p.evaluate(() => [...document.fonts].some((f) => /Bodoni Moda NYW/.test(f.family) && f.status === 'loaded')); // fonts.check() da true antes de tiempo en WebKit
    expect(await didoneLista(), `${tag}: aún con la de reserva`).toBe(false);
    const reserva = await medir(p);
    const anchoVista = await p.evaluate(() => innerWidth);
    soltar();
    await expect.poll(didoneLista).toBe(true);
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(500);
    const didone = await medir(p);
    didone.forEach((t, i) => {
      expect(Math.abs(reserva[i].alto - t.alto), `${tag} banner ${i + 1}: alto del título`).toBeLessThanOrEqual(1);
      t.lineas.forEach((l, j) => {
        const r = reserva[i].lineas[j];
        expect(r.renglones, `${tag} banner ${i + 1} línea ${j}: renglones`).toBe(l.renglones);
        expect(r.ancho, `${tag} banner ${i + 1} línea ${j}: más ancha con la de reserva`).toBeLessThanOrEqual(l.ancho + 1);
        expect(r.derecha, `${tag} banner ${i + 1} línea ${j}: cortada con la de reserva`).toBeLessThanOrEqual(anchoVista);
      });
    });
    expect(await p.evaluate(() => window.__cls), `${tag}: CLS`).toBeLessThanOrEqual(0.01);
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${tag}: scroll horizontal`).toBe(true);
    await ctx.close();
  }
});

test.describe('reduced motion: títulos grandes', () => {
  test.use({ reducedMotion: 'reduce' });
  test('títulos grandes en la Didone sobre el crema, sin palabras de fondo ni estilos de movimiento', async ({ page }) => {
    await page.goto('/index.html');
    await listo(page);
    await expect(page.locator('.banner__fondo')).toHaveCount(0);
    for (const k of [1, 2, 3]) {
      const t = page.locator(`#banner-${k} .banner__titulo`);
      await t.scrollIntoViewIfNeeded();
      const r = await t.evaluate((e) => ({ px: parseFloat(getComputedStyle(e).fontSize), f: getComputedStyle(e).fontFamily, op: e.style.opacity, tr: e.style.transform }));
      expect(r.px, `banner ${k}`).toBeGreaterThanOrEqual(40);
      expect(r.f).toMatch(/Bodoni Moda NYW/);
      expect([r.op, r.tr]).toEqual(['', '']);
    }
  });
});

// Revisión de Task 3 (I-1): el foco que deja un clic de ratón (antes en "Agregar" del banner 04, retirado) no debe
// forzar el texto de su banner ni esconder los demás; solo el foco del teclado (:focus-visible) lo hace. Ahora con un
// clic en "Conoce el local" del 03 (la navegación se cancela) y la vuelta al reposo del 01.
test('tras un clic de ratón en un enlace del banner 03, al volver al reposo del 01 su texto se ve y se puede pulsar', async ({ page, browserName }, info) => {
  test.skip(info.project.name === 'tablet', 'en 1440×900 (escritorio, webkit) y 390×844 (móvil)');
  await abrir(page);
  await irReposo(page, 3);
  await page.waitForTimeout(300);
  const enlace = page.locator('#banner-3 .acciones a:last-child');
  await enlace.evaluate((a) => a.addEventListener('click', (e) => e.preventDefault(), { once: true }));
  await enlace.click();
  // Safari no enfoca un enlace al pulsarlo (ahí el fallo no se daba): en WebKit solo se comprueba el resultado.
  if (browserName !== 'webkit') expect(await page.evaluate(() => document.activeElement.matches('#banner-3 .acciones a:last-child'))).toBe(true);
  expect(await page.evaluate(() => document.activeElement.matches(':focus-visible')), 'foco de ratón').toBe(false); // (una tecla lo volvería :focus-visible)
  const R = (await estado(page)).reposos;
  await irY(page, R[0]);
  await dosRaf(page);
  await page.waitForTimeout(100);
  const r = await page.evaluate(() => {
    const t = document.querySelector('#banner-1 .banner__texto');
    const a = t.querySelector('.btn--primary');
    const b = a.getBoundingClientRect();
    const arriba = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    return { o: +getComputedStyle(t).opacity, oculto: t.classList.contains('is-oculto'), libre: !!arriba && a.contains(arriba) };
  });
  expect(r.o, 'opacidad del texto del banner 01').toBeGreaterThanOrEqual(0.99);
  expect(r.oculto).toBe(false);
  expect(r.libre, '"Ver la carta" recibe el clic').toBe(true);
});

// Revisión de Task 3 (I-2): el fotograma 0 es la imagen LCP y con alfa pesa más; el de la secuencia que se publica
// (assets/img/banners/, no el sustituto local) no puede pasar de 25 KB (con 64 KB el LCP de escritorio llegaba a 2,43 s).
test('LCP: el fotograma 0 publicado (assets/img/banners/{d,m}/f-000.webp) pesa ≤ 25 KB', async ({}, info) => {
  test.skip(info.project.name !== 'escritorio', 'archivos, una vez');
  const base = new URL('../ny-workcafe/assets/img/banners/', import.meta.url);
  expect(existsSync(new URL('manifest.json', base)), 'manifest de assets/img/banners/').toBe(true);
  for (const seq of ['d', 'm']) {
    const bytes = readFileSync(new URL(`${seq}/f-000.webp`, base)).length;
    expect(bytes, `${seq}/f-000.webp (secuencia final con alfa de Task 2)`).toBeLessThanOrEqual(25_000);
  }
});

// Revisión de Task 3 (M-2, M-4): en todo el recorrido, un texto pequeño que ya se ve (opacidad ≥ 0,5) no pasa bajo el
// grupo flotante de WhatsApp y carrito, y nada da scroll horizontal.
test('en todo el recorrido: el texto que se ve no pasa bajo el grupo flotante y nada sale de la pantalla', async ({ page }) => {
  test.setTimeout(90000);
  await abrir(page);
  const r = await page.evaluate(async () => {
    const R = NYWBanners.estado().reposos;
    const fg = document.querySelector('.float-group').getBoundingClientRect();
    const corta = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
    const malos = [];
    let fuera = 0;
    for (let y = 0; y <= R[R.length - 1]; y += 16) {
      window.scrollTo(0, y);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      document.querySelectorAll('.banner__texto').forEach((t, i) => {
        if (+getComputedStyle(t).opacity < 0.5) return;
        // Lo que se pinta: los renglones de texto (no la caja de bloque, que ocupa todo el ancho) y los controles.
        const cajas = [...t.querySelectorAll('a, button')].map((c) => c.getBoundingClientRect());
        for (const p of t.querySelectorAll('p, li')) { const rg = document.createRange(); rg.selectNodeContents(p); cajas.push(...rg.getClientRects()); }
        if (cajas.some((c) => corta(c, fg))) malos.push(`y ${y} banner ${i + 1}`);
      });
      if (document.documentElement.scrollWidth > innerWidth + 1) fuera++;
    }
    return { malos, fuera };
  });
  expect(r.malos).toEqual([]);
  expect(r.fuera, 'posiciones con scroll horizontal').toBe(0);
});

// La secuencia final con fondo transparente (aprobada por el dueño) está en assets/img/banners/; nada apunta al sustituto
// local con el crema quitado (assets/img/banners-alfa/, retirado).
test('la página usa la secuencia final (assets/img/banners/) y nada apunta al sustituto', async ({ page }) => {
  const html = readFileSync(new URL('../ny-workcafe/index.html', import.meta.url), 'utf8');
  expect(html).not.toContain('banners-alfa');
  expect(existsSync(new URL('../ny-workcafe/assets/img/banners/manifest.json', import.meta.url))).toBe(true);
  await abrir(page);
  expect((await estado(page)).manifest).toMatch(/\/assets\/img\/banners\/manifest\.json$/);
});

// El vaso no pasa por detrás del texto pequeño de los banners 02 y 03 en su reposo (spec: "en una esquina que el vaso no
// cruza"), en 16:9 y en 2:3 (el encuadre vertical se reencuadró para esto; aprobado por el dueño el 2026-12-11).
test('en reposo el vaso no pasa por detrás del texto pequeño de los banners 02 y 03', async ({ page }) => {
  await abrir(page);
  for (const k of [2, 3]) {
    await irReposo(page, k);
    await expect.poll(async () => { const s = await estado(page); return s.dibujado === s.objetivo; }, { timeout: 10000 }).toBe(true);
    const peor = await page.evaluate((k) => {
      const c = document.querySelector('.banners__lienzo'), cr = c.getBoundingClientRect(), x = c.getContext('2d');
      let m = 0;
      for (const e of document.querySelectorAll(`#banner-${k} .banner__texto :is(p, li, a, button)`)) {
        const r = e.getBoundingClientRect();
        let t = 0, n = 0;
        for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) {
          const px = r.left + ((i + 0.5) / 16) * r.width, py = r.top + ((j + 0.5) / 4) * r.height;
          if (px < cr.left || px >= cr.right || py < cr.top || py >= cr.bottom) continue;
          n++;
          if (x.getImageData(Math.floor(((px - cr.left) / cr.width) * c.width), Math.floor(((py - cr.top) / cr.height) * c.height), 1, 1).data[3] > 100) t++;
        }
        if (n) m = Math.max(m, t / n);
      }
      return m;
    }, k);
    expect(peor, `banner ${k}: fracción del texto pequeño con el vaso detrás`).toBeLessThanOrEqual(0.05);
  }
});

/* ---------- Fotos de Nueva York detrás de los banners (dueño, 2026-12-11) ---------- */
// "Donde se vea una idea muy clara que es un café newyorkino": 01 la pasarela del puente de Brooklyn, 02 el puente desde
// abajo, 03 Dumbo con el puente de Manhattan, en tonos crema/café suaves (tools/media/ny-fondos.sh). Con movimiento se
// pintan en un canvas sticky detrás de todo (.banners__ciudad) tras load, con fundido y zoom lento; sin movimiento, cada
// banner muestra su foto quieta (picture.banner__foto).

const FOTOS = ['brooklyn-pasarela', 'brooklyn-bajo', 'dumbo'];

test('fotos de fondo: un canvas aria-hidden detrás de los títulos, la foto de cada banner pedida tras load y del tamaño justo', async ({ page }) => {
  const pedidas = [];
  let cargada = false;
  page.on('load', () => { cargada = true; });
  page.on('request', (r) => { if (/\/assets\/img\/ny\//.test(r.url())) pedidas.push({ url: r.url(), antes: !cargada }); });
  await abrir(page);
  const capa = page.locator('.banners > .banners__fotos');
  await expect(capa).toHaveAttribute('aria-hidden', 'true');
  await expect(capa.locator('canvas.banners__ciudad')).toHaveCount(1);
  // Detrás de los títulos (z 1) en el contexto aislado de .banners, sin recibir clics; sticky como el escenario.
  const r = await page.evaluate(() => {
    const c = document.querySelector('.banners__fotos'), v = document.querySelector('.banners__ciudad'), e = document.querySelector('.banners__escenario');
    return { z: +getComputedStyle(c).zIndex, pe: getComputedStyle(c).pointerEvents, pos: getComputedStyle(v).position, top: getComputedStyle(v).top, alto: v.clientHeight, escTop: getComputedStyle(e).top, escAlto: e.clientHeight };
  });
  expect(r.z).toBeLessThan(0);
  expect(r.pe).toBe('none');
  expect([r.pos, r.top, r.alto]).toEqual(['sticky', r.escTop, r.escAlto]);
  // Nada de assets/img/ny/ antes de load (no compite con el fotograma 0); una foto por banner, la del encuadre que toca.
  expect(pedidas.filter((p) => p.antes)).toEqual([]);
  const s = await estado(page);
  const seq = secuenciaDe(page.viewportSize());
  s.fotos.forEach((u, i) => expect(u, `banner ${i + 1}`).toMatch(new RegExp(`/assets/img/ny/${FOTOS[i]}-${seq === 'm' ? 'm-' : ''}\\d+\\.webp$`)));
  // Del tamaño justo: cubre el canvas (con el zoom, 15 % de margen) o es el mayor que hay; y los <picture> quietos no se piden.
  const dims = await page.evaluate(() => { const c = document.querySelector('.banners__ciudad'); return { w: c.width, h: c.height }; });
  for (const [i, u] of s.fotos.entries()) {
    const pic = page.locator(`#banner-${i + 1} .banner__foto`);
    const lista = await pic.evaluate((p, m) => {
      const el = m ? p.querySelector('source[srcset]:not([srcset^="data:"])') : p.querySelector('img');
      return { ar: +el.getAttribute('width') / +el.getAttribute('height'), w: el.getAttribute('srcset').split(',').map((x) => parseInt(x.trim().split(/\s+/)[1], 10)) };
    }, seq === 'm');
    const ancho = +u.match(/-(\d+)\.webp$/)[1];
    const hace = Math.max(dims.w, dims.h * lista.ar) * 1.06 * 0.85;
    expect(ancho >= hace || ancho === Math.max(...lista.w), `banner ${i + 1}: ${ancho} px para ${Math.round(hace)}`).toBe(true);
    const menores = lista.w.filter((w) => w < ancho);
    if (menores.length) expect(Math.max(...menores), `banner ${i + 1}: uno menor ya bastaba`).toBeLessThan(hace);
  }
  await page.waitForTimeout(300);
  expect(new Set(pedidas.map((p) => p.url)), 'solo las tres fotos del canvas (los <picture> quietos no se piden)').toEqual(new Set(s.fotos));
});

test('fotos de fondo: en cada reposo solo la de ese banner, entera; entre dos reposos se funden; zoom lento con el scroll', async ({ page }) => {
  await abrir(page);
  const R = (await estado(page)).reposos;
  for (const k of [1, 2, 3]) { await irReposo(page, k); await fotoEntera(page, k); }
  // A mitad de camino entre el 01 y el 02: las dos, la segunda a medio fundir.
  await irY(page, (R[0] + R[1]) / 2);
  await dosRaf(page);
  const medio = (await estado(page)).fotosPintadas;
  expect(medio.map((c) => c[0])).toEqual([0, 1]);
  expect(medio[1][1]).toBeGreaterThan(0.2);
  expect(medio[1][1]).toBeLessThan(0.8);
  // Zoom: crece con el scroll, sutil (≤ 6 %).
  await irY(page, R[1] - 40); await dosRaf(page);
  const z0 = (await estado(page)).fotosPintadas.find((c) => c[0] === 1)[2];
  await irY(page, R[1] + 40); await dosRaf(page);
  const z1 = (await estado(page)).fotosPintadas.find((c) => c[0] === 1)[2];
  expect(z1).toBeGreaterThan(z0);
  expect(Math.max(z0, z1)).toBeLessThanOrEqual(1.06);
  // El canvas tiene la foto pintada en el centro (alfa) y se funde en el crema abajo (la costura con la intro).
  const px = await page.evaluate(() => {
    const c = document.querySelector('.banners__ciudad'), x = c.getContext('2d');
    const a = (u, v) => x.getImageData(Math.floor(c.width * u), Math.floor(c.height * v), 1, 1).data;
    return { centro: a(0.5, 0.5)[3], abajo: [...a(0.5, 0.999)] };
  });
  expect(px.centro).toBe(255);
  const [r0, g0, b0] = px.abajo;
  expect(Math.abs(r0 - 0xf1) + Math.abs(g0 - 0xe2) + Math.abs(b0 - 0xd0)).toBeLessThanOrEqual(6);
});

test.describe('fotos de fondo con reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('cada banner muestra su foto quieta (sin canvas, sin zoom ni fundido), detrás del título', async ({ page }) => {
    await page.goto('/index.html');
    await listo(page);
    await expect(page.locator('.banners__fotos')).toBeHidden();
    // Sin movimiento la foto del 01 es el LCP: sin lazy y con prioridad alta (perezosa llegaba a 2,65 s con el perfil
    // estricto); las demás, perezosas.
    await expect(page.locator('#banner-1 .banner__foto img')).toHaveAttribute('fetchpriority', 'high');
    expect(await page.locator('#banner-1 .banner__foto img').getAttribute('loading')).toBeNull();
    for (const k of [2, 3]) await expect(page.locator(`#banner-${k} .banner__foto img`)).toHaveAttribute('loading', 'lazy');
    const seq = secuenciaDe(page.viewportSize());
    for (const k of [1, 2, 3]) {
      const img = page.locator(`#banner-${k} .banner__foto img`);
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate((e) => e.complete && e.naturalWidth > 0)).toBe(true);
      const r = await img.evaluate((e) => {
        const b = e.closest('.banner').getBoundingClientRect(), f = e.getBoundingClientRect();
        return { src: e.currentSrc, alt: e.getAttribute('alt'), tr: getComputedStyle(e).transform, anim: e.getAnimations().length, cubre: f.top <= b.top + 1 && f.bottom >= b.bottom - 1 && f.left <= b.left && f.right >= b.right, z: +getComputedStyle(e.parentElement).zIndex };
      });
      expect(r.src, `banner ${k}`).toMatch(new RegExp(`/assets/img/ny/${FOTOS[k - 1]}-${seq === 'm' ? 'm-' : ''}\\d+\\.webp$`));
      expect(r.alt).toBe('');
      expect([r.tr, r.anim]).toEqual(['none', 0]);
      expect(r.cubre, `banner ${k}: la foto cubre el banner`).toBe(true);
      expect(r.z).toBeLessThan(0);
    }
    // AA sobre la foto quieta (sepia, con negros): la línea caramelo 3:1 (texto grande), las de tinta y el texto pequeño
    // 4,5:1 contra lo más oscuro que queda detrás con su velo (el texto, transparente), en la extensión del texto.
    const lum = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const L = ([r, g, b]) => 0.2126 * lum(r) + 0.7152 * lum(g) + 0.0722 * lum(b);
    let medidos = 0;
    for (const k of [1, 2, 3]) {
      const els = page.locator(`#banner-${k} :is(.banner__l, .banner__sub, .banner__kicker, .lede, .banner__datos li, .acciones .link-u)`);
      for (let i = 0; i < await els.count(); i++) {
        const el = els.nth(i);
        await el.evaluate((e) => e.scrollIntoView({ block: 'center' }));
        await page.waitForTimeout(100);
        const it = await el.evaluate((e) => { const c = getComputedStyle(e); return { c: c.color.match(/\d+/g).slice(0, 3).map(Number), px: parseFloat(c.fontSize), peso: +c.fontWeight, n: e.className }; });
        const tapa = await page.addStyleTag({ content: '.banner *, .banner *::after { color: transparent !important; text-decoration-color: transparent !important; } .banner svg { visibility: hidden !important; } .banner .link-u::after { display: none !important; } .banner__datos li::before { display: none !important; } .banner__fijo { visibility: hidden !important; }' });
        const png = (await page.screenshot({ clip: await cajaTexto(el), animations: 'disabled' })).toString('base64');
        await tapa.evaluate((e) => e.remove());
        const lo = await page.evaluate(async (b64) => {
          const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
          const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
          const x = c.getContext('2d'); x.drawImage(img, 0, 0);
          const d = x.getImageData(0, 0, c.width, c.height).data;
          const lum = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
          let m = 1;
          for (let i = 0; i < d.length; i += 4) m = Math.min(m, 0.2126 * lum(d[i]) + 0.7152 * lum(d[i + 1]) + 0.0722 * lum(d[i + 2]));
          return m;
        }, png);
        const grande = it.px >= 24 || (it.px >= 18.66 && it.peso >= 700);
        // Solo la línea caramelo a 3:1 (texto grande); las de tinta, 4,5:1 aunque sean grandes.
        expect((lo + 0.05) / (L(it.c) + 0.05), `banner ${k} ${it.n} (${it.px}px)`).toBeGreaterThanOrEqual(grande && /banner__acento/.test(it.n) ? 3 : 4.5);
        medidos++;
      }
    }
    expect(medidos).toBeGreaterThanOrEqual(15);
  });
});

// Los archivos: cada srcset lista todos los anchos que hay en disco y Dumbo nunca pasa de su ancho nativo (937 px).
test('fotos de Nueva York: srcset con todos los anchos del disco, Dumbo sin agrandar, todas en uso', async ({}, info) => {
  test.skip(info.project.name !== 'escritorio', 'archivos, una vez');
  const { readdirSync } = await import('node:fs');
  const html = readFileSync(new URL('../ny-workcafe/index.html', import.meta.url), 'utf8');
  const enDisco = readdirSync(new URL('../ny-workcafe/assets/img/ny/', import.meta.url)).filter((f) => f.endsWith('.webp'));
  for (const f of enDisco) expect(html, `${f} se usa en la home`).toContain(`assets/img/ny/${f}`);
  const familias = new Set(enDisco.map((f) => f.replace(/-\d+\.webp$/, '')));
  for (const fam of familias) {
    const anchos = enDisco.filter((f) => f.replace(/-\d+\.webp$/, '') === fam).map((f) => +f.match(/-(\d+)\.webp$/)[1]).sort((a, b) => a - b);
    for (const m of html.matchAll(/srcset="([^"]+)"/g)) {
      const items = m[1].split(',').map((x) => x.trim()).filter((x) => x.includes(`assets/img/ny/${fam}-`) && new RegExp(`/${fam}-\\d+\\.webp`).test(x));
      if (!items.length) continue;
      expect(items.map((x) => +x.match(/-(\d+)\.webp\s+(\d+)w/)[2]).sort((a, b) => a - b), `${fam}: srcset`).toEqual(anchos);
      for (const x of items) { const [, a, w] = x.match(/-(\d+)\.webp\s+(\d+)w/); expect(a, x).toBe(w); }
    }
  }
  const dumbo = enDisco.filter((f) => f.startsWith('dumbo-') && !f.startsWith('dumbo-m-')).map((f) => +f.match(/-(\d+)\.webp$/)[1]);
  expect(Math.max(...dumbo)).toBeLessThanOrEqual(937);
});
