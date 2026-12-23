import { test, expect } from '@playwright/test';
import { existsSync } from 'node:fs';

// Home, sección intro ("Para trabajar, reunirse o tomar un café sin afán"): tres fotos a sangre en un escenario sticky
// y dos transiciones con granos de café (NYWGranos, granos.js). El manifest se lee de la propia página
// (NYWGranos.estado().manifest; hoy assets/img/granos/manifest.json, la secuencia final aprobada por el dueño).

const pad3 = (i) => String(i).padStart(3, '0');
const secuenciaDe = ({ width, height }) => (width >= 768 && width / height >= 1 ? 'd' : 'm');
const listo = (page) => page.evaluate(() => NYWMotion.ready);
const estado = (page) => page.evaluate(() => NYWGranos.estado());
const tab = (page, browserName) => page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
const esGranos = (u) => /\/granos[^/]*\/(manifest\.json|[dm]\/f-\d+\.webp)/.test(u);
const esFotograma = (u) => /\/granos[^/]*\/[dm]\/f-\d+\.webp/.test(u);
const esFoto = (u) => /\/v2\/cafe[625]-\d+\.webp/.test(u); // las tres fotos de la intro
const dos = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

const FOTOS = {
  1: { archivo: 'cafe6', alt: 'Clientes trabajando con portátil bajo el letrero NY en metal' },
  2: { archivo: 'cafe2', alt: 'Arcos de la pared negra con murales de letreros de Nueva York y plantas colgantes' },
  3: { archivo: 'cafe5', alt: 'Bebida fría con el logo de NY Workcafe sobre una mesa negra' },
};

async function manifest(page) {
  const url = (await estado(page)).manifest;
  const M = await (await page.request.get(url)).json();
  return { url, M, base: url.slice(0, url.lastIndexOf('/') + 1) };
}

// Lleva el escenario a una posición del recorrido. `pos` en pantallas de los tramos de granos.js (0 = empieza el
// sticky; la suma de los tramos = se suelta); negativo o mayor que la suma: pantallas antes o después.
const irPos = (page, pos) => page.evaluate((pos) => {
  const sec = document.querySelector('.intro');
  const esc = sec.querySelector('.intro__escenario');
  const top = sec.getBoundingClientRect().top + scrollY;
  const D = sec.offsetHeight - esc.offsetHeight;
  const stTop = parseFloat(getComputedStyle(esc).top);
  const T = NYWGranos.estado().tramos;
  const total = T.reduce((a, b) => a + b, 0);
  let y;
  if (pos < 0) y = top - stTop + pos * esc.offsetHeight;
  else if (pos > total) y = top - stTop + D + (pos - total) * esc.offsetHeight;
  else y = top - stTop + (D * pos) / total;
  if (window.NYWMotion && NYWMotion.lenis) NYWMotion.lenis.scrollTo(y, { immediate: true, force: true });
  else window.scrollTo(0, y);
  return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); // el rAF de granos.js ya corrió
}, pos);

// Posición de una fase: foto1/foto2/foto3 en el centro de su pausa; t1/t2 a la fracción u de la transición.
async function posDe(page, fase, u = 0.5) {
  const T = (await estado(page)).tramos;
  const k = ['foto1', 't1', 'foto2', 't2', 'foto3'].indexOf(fase);
  return T.slice(0, k).reduce((a, b) => a + b, 0) + u * T[k];
}
async function irA(page, fase, u = 0.5) {
  await irPos(page, await posDe(page, fase, u));
  await expect.poll(async () => (await estado(page)).fase, { message: `fase ${fase} ${u}` }).toBe(fase);
}
// La u de la transición en la que cae el fotograma f.
const uDe = (M, f) => (f <= M.t1[1] ? (f - M.t1[0]) / (M.t1[1] - M.t1[0]) : (f - M.t2[0]) / (M.t2[1] - M.t2[0]));
const irAFotograma = (page, M, f) => irA(page, f <= M.t1[1] ? 't1' : 't2', Math.min(0.996, Math.max(0.004, uDe(M, f))));

async function abrir(page, url = '/index.html') {
  await page.goto(url);
  await listo(page);
  await irA(page, 'foto1', 0.1);
  await expect.poll(async () => (await estado(page)).manifestListo, { timeout: 10000 }).toBe(true);
}

const llego = (page, timeout = 10000) => expect.poll(async () => { const s = await estado(page); return s.dibujado === s.objetivo; }, { timeout }).toBe(true);

const lienzoPintado = (page) => page.evaluate(() => {
  const c = document.querySelector('.intro__granos');
  const x = c.getContext('2d');
  const d = x.getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < d.length; i += 4 * 7) if (d[i] > 0) return true;
  return false;
});

const errores = (page) => {
  const e = [];
  page.on('pageerror', (x) => e.push(x.message));
  page.on('console', (m) => { if (m.type() === 'error') e.push(m.text()); });
  return e;
};

// Qué foto se ve de verdad (visibility) y si está cargada.
const fotosVistas = (page) => page.evaluate(() => [...document.querySelectorAll('.intro__foto')]
  .filter((f) => getComputedStyle(f).visibility === 'visible').map((f) => ({ n: +f.dataset.foto, lista: f.complete && f.naturalWidth > 0 })));

// Diferencia entre dos capturas PNG (b64) del mismo tamaño: media absoluta (0-255) y fracción de píxeles con más de
// `umbral` de diferencia en algún canal.
async function diferencia(page, a, b, umbral = 48) {
  return page.evaluate(async ([a, b, umbral]) => {
    const px = async (b64) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + b64;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const x = c.getContext('2d');
      x.drawImage(img, 0, 0);
      return x.getImageData(0, 0, c.width, c.height).data;
    };
    const [p, q] = [await px(a), await px(b)];
    let s = 0, n = 0, malos = 0;
    for (let i = 0; i < p.length; i += 4) {
      let m = 0;
      for (let k = 0; k < 3; k++) { const d = Math.abs(p[i + k] - q[i + k]); s += d; m = Math.max(m, d); }
      if (m > umbral) malos++;
      n++;
    }
    return { media: s / (3 * n), malos: malos / n };
  }, [a, b, umbral]);
}

// Captura de la caja de un elemento tal como está en pantalla (locator.screenshot desplazaría la página para "mostrarlo",
// y dentro del escenario sticky eso cambia la fase).
async function capturaCaja(loc) {
  const r = await loc.evaluate((e) => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, width: b.width, height: b.height }; });
  const vp = loc.page().viewportSize();
  const x = Math.max(0, Math.floor(r.x)), y = Math.max(0, Math.floor(r.y));
  const clip = { x, y, width: Math.min(vp.width, Math.ceil(r.x + r.width)) - x, height: Math.min(vp.height, Math.ceil(r.y + r.height)) - y };
  return (await loc.page().screenshot({ clip, animations: 'disabled' })).toString('base64');
}

// El archivo que eligió cada foto contra su ancho real en pantalla (sizes fiel a la maqueta): el más chico de los
// candidatos (los del <source> que aplica, o los de la <img>) que cubre el ancho por el DPR (con 5 % de holgura).
async function comprobarAnchos(page, contexto) {
  const r = await page.locator('.intro__foto').evaluateAll((l) => l.map((f) => {
    const fuente = [...f.parentElement.querySelectorAll('source')].find((x) => matchMedia(x.media).matches);
    const cand = [...(fuente || f).getAttribute('srcset').matchAll(/ (\d+)w/g)].map((m) => +m[1]);
    // object-fit: cover: la foto pintada mide lo que la caja o más (la 2 es 4:3 en cajas 2:3 o 4:5).
    const r = f.getBoundingClientRect();
    const ancho = Math.max(r.width, (r.height * f.naturalWidth) / f.naturalHeight);
    return { n: +f.dataset.foto, ancho, dpr: devicePixelRatio, cand, elegido: +(f.currentSrc.match(/-(\d+)\.webp$/) || [0, 0])[1] };
  }));
  for (const f of r) {
    const ideal = f.cand.find((w) => w >= f.ancho * f.dpr * 0.95) || Math.max(...f.cand);
    expect(f.elegido, `${contexto}, foto ${f.n}: ${Math.round(f.ancho)} px × ${f.dpr}`).toBe(ideal);
  }
}

/* ---------- Estructura ---------- */

test('estructura: escenario con el texto de siempre, tres fotos reales con su alt, canvas y puntos aria-hidden', async ({ page }) => {
  await page.goto('/index.html');
  expect(await page.$$eval('main > section[data-section]', (s) => s.map((x) => x.dataset.section)))
    .toEqual(['banners', 'introduce', 'offer', 'ritual', 'space', 'private', 'invite']);
  const sec = page.locator('section.intro[data-section="introduce"]');
  await expect(sec.locator(':scope > .intro__escenario > .intro__texto')).toHaveCount(1);
  await expect(sec.locator('#intro-title')).toHaveText('Para trabajar, reunirse o tomar un café sin afán');
  await expect(sec.locator('.intro__texto .lede')).toHaveText('Paredes negras, arcos con murales de letreros de calles de Nueva York, plantas colgantes y un letrero NY en metal. Hay WiFi y mesas para llegar con el portátil.');
  await expect(sec.locator('.intro__texto a[href="nosotros.html"]')).toHaveText(/Leer sobre nosotros/);
  // data-lejos desde el HTML (la puerta de carga de las fotos; granos.js lo quita al acercarse).
  const html = await (await page.request.get('/index.html')).text();
  expect(html).toMatch(/<section class="intro" data-section="introduce" data-lejos /);
  for (const [n, f] of Object.entries(FOTOS)) {
    const img = sec.locator(`.intro__escenario > .intro__marco > picture.intro__cuadro > img.intro__foto[data-foto="${n}"]`);
    await expect(img).toHaveAttribute('alt', f.alt);
    expect(await img.getAttribute('src')).toContain(`assets/img/v2/${f.archivo}-`);
    await expect(img).toHaveAttribute('loading', 'lazy');
    expect(await img.getAttribute('data-parallax')).toBeNull();
    // En teléfonos una fuente de hasta 1280 px.
    const fuente = sec.locator(`picture.intro__cuadro:has(> img[data-foto="${n}"]) > source`);
    await expect(fuente).toHaveCount(1);
    expect(await fuente.getAttribute('media')).toContain('(max-width: 47.99rem)');
    expect(await fuente.getAttribute('srcset')).toBe(`assets/img/v2/${f.archivo}-640.webp 640w, assets/img/v2/${f.archivo}-1280.webp 1280w`);
  }
  await expect(sec.locator('.intro__marco > canvas.intro__granos')).toHaveAttribute('aria-hidden', 'true');
  // El borde de luz del portal: bajo el canvas (justo antes), sin contenido.
  await expect(sec.locator('.intro__marco > .intro__borde + canvas.intro__granos')).toHaveCount(1);
  await expect(sec.locator('.intro__borde')).toHaveAttribute('aria-hidden', 'true');
  await expect(sec.locator('.intro__borde')).toBeEmpty();
  await expect(sec.locator('.intro__puntos')).toHaveAttribute('aria-hidden', 'true');
  await expect(sec.locator('.intro__puntos > span')).toHaveCount(3);
  await expect(sec.locator('.intro__puntos a, .intro__puntos button')).toHaveCount(0);
  // cafe3 ya no sale en la home, y el collage viejo se fue.
  await expect(page.locator('img[src*="cafe3"], img[srcset*="cafe3"]')).toHaveCount(0);
  await expect(page.locator('.intro__ph, .intro__grid')).toHaveCount(0);
  // El motor se carga tras banners.js.
  const scripts = await page.$$eval('script[src]', (l) => l.map((s) => s.getAttribute('src')));
  expect(scripts.indexOf('assets/js/granos.js')).toBe(scripts.indexOf('assets/js/banners.js') + 1);
});

test('una sola secuencia por tamaño (la regla de los banners) y los puntos de foco de las fotos son los del manifest', async ({ page }) => {
  await abrir(page);
  const { M } = await manifest(page);
  for (const [w, h] of [[1440, 900], [1280, 720], [768, 768], [768, 769], [1000, 999], [820, 1180], [390, 844], [767, 600]]) { // (más bajo que 36,5rem no hay escenario: pruebas de pantalla baja)
    await page.setViewportSize({ width: w, height: h });
    const seq = secuenciaDe({ width: w, height: h });
    await expect.poll(async () => (await estado(page)).seq, { message: `${w}x${h}` }).toBe(seq);
    // La caja del render (16:9 o 2:3) cubre el escenario, centrada.
    const g = await page.evaluate(() => {
      const e = document.querySelector('.intro__escenario').getBoundingClientRect();
      const m = document.querySelector('.intro__marco').getBoundingClientRect();
      const pos = [...document.querySelectorAll('.intro__foto')].map((f) => getComputedStyle(f).objectPosition);
      const css = [...document.querySelectorAll('.intro__foto')].map((f) => { const v = f.style.objectPosition; f.style.objectPosition = ''; const c = getComputedStyle(f).objectPosition; f.style.objectPosition = v; return c; });
      return { e: [e.left, e.top, e.width, e.height], m: [m.left, m.top, m.width, m.height], pos, css };
    });
    const [ex, ey, ew, eh] = g.e, [mx, my, mw, mh] = g.m;
    expect(Math.abs(mw / mh - (seq === 'd' ? 16 / 9 : 2 / 3)), `${w}x${h} proporción`).toBeLessThan(0.01);
    expect(mx, `${w}x${h}`).toBeLessThanOrEqual(ex + 0.5);
    expect(my).toBeLessThanOrEqual(ey + 0.5);
    expect(mx + mw).toBeGreaterThanOrEqual(ex + ew - 0.5);
    expect(my + mh).toBeGreaterThanOrEqual(ey + eh - 0.5);
    expect(Math.abs(mw - ew) < 1 || Math.abs(mh - eh) < 1, `${w}x${h}: cover (un lado justo)`).toBe(true);
    expect(Math.abs(mx + mw / 2 - (ex + ew / 2))).toBeLessThan(1);
    // object-position: el del manifest, y el CSS ya trae el mismo (sin salto cuando llega el manifest).
    const norm = (v) => v.split(' ').map((x) => parseFloat(x)).join(' ');
    for (const k of [1, 2, 3]) {
      expect(norm(g.pos[k - 1]), `${w}x${h} foto ${k}`).toBe(norm(M.fotos[seq][k]));
      expect(norm(g.css[k - 1]), `${w}x${h} foto ${k} en home.css`).toBe(norm(M.fotos[seq][k]));
    }
  }
});

test('nada de la secuencia (ni el manifest) se pide hasta que la sección está a ~0,9 pantallas (con el primer scroll)', async ({ page }) => {
  const pedidos = [];
  page.on('request', (r) => { if (esGranos(r.url())) pedidos.push([r.url(), Date.now()]); });
  await page.goto('/index.html');
  await listo(page);
  await page.waitForLoadState('load');
  await page.waitForTimeout(800);
  expect(pedidos).toEqual([]);
  expect((await estado(page)).cerca).toBe(false);
  // Scroll corto (2026-12-23): arriba del todo la sección queda a ~0,95 pantallas bajo el borde de abajo y CERCA es 0,9:
  // con unos px de scroll todavía nada; a 0,7 pantallas ya se pide el manifest y luego los fotogramas. (irPos(-k): el
  // escenario empieza k pantallas bajo el header; la pantalla mide ~1 escenario: el borde de abajo, a k - 1.)
  await irPos(page, -3); // arriba del todo
  await page.waitForTimeout(400);
  expect(pedidos).toEqual([]);
  await irPos(page, -1.95);
  await page.waitForTimeout(400);
  expect(pedidos).toEqual([]);
  await irPos(page, -1.7);
  await expect.poll(() => pedidos.some(([u]) => u.endsWith('manifest.json'))).toBe(true);
  await expect.poll(() => pedidos.some(([u]) => esFotograma(u)), { timeout: 8000 }).toBe(true);
});

// Chromium pide las <img loading="lazy"> a 1250-2700 px del borde según el tipo de red (ECT), y la intro empieza a
// ~2400 px: sin la puerta data-lejos las tres fotos se pedían al cargar la página (en 3G, +1,1 MB y `load` ~7 s después).
test('las fotos de la intro no se piden al cargar la página; sí al acercarse, y están listas antes de la foto 2 y la 3', async ({ page }) => {
  const fotos = [];
  page.on('request', (r) => { if (esFoto(r.url())) fotos.push(r.url()); });
  await page.goto('/index.html');
  await listo(page);
  await page.waitForLoadState('load');
  await page.waitForTimeout(800);
  expect(fotos, 'ninguna foto de la intro al cargar').toEqual([]);
  expect((await estado(page)).lejos).toBe(true);
  expect(await page.locator('.intro__foto').evaluateAll((l) => l.map((f) => getComputedStyle(f).display))).toEqual(['none', 'none', 'none']);
  await irPos(page, -3);
  await page.waitForTimeout(300);
  expect(fotos).toEqual([]);
  // A ~0,9 pantallas (CERCA; no a la distancia perezosa del navegador): primero la foto 1, luego la 2 y la 3.
  await irPos(page, -1.2);
  await expect.poll(() => fotos.length).toBe(3);
  expect(fotos[0], 'la foto 1 primero').toContain(`/${FOTOS[1].archivo}-`);
  expect((await estado(page)).lejos).toBe(false);
  for (const n of [1, 2, 3]) expect(fotos.some((u) => u.includes(`/${FOTOS[n].archivo}-`)), FOTOS[n].archivo).toBe(true);
  await expect.poll(() => page.locator('.intro__foto').evaluateAll((l) => l.every((f) => f.complete && f.naturalWidth > 0)), { message: 'las tres cargadas antes de llegar' }).toBe(true);
  await irA(page, 'foto2');
  await expect.poll(() => fotosVistas(page)).toEqual([{ n: 2, lista: true }]);
  await comprobarAnchos(page, 'con movimiento');
});

test('red lenta: la foto 2 y la 3 no se piden hasta que llega la foto 1 (que va con prioridad alta)', async ({ page }) => {
  const orden = [];
  page.on('request', (r) => { if (esFoto(r.url())) orden.push(['pide', r.url()]); });
  page.on('requestfinished', (r) => { if (esFoto(r.url())) orden.push(['llega', r.url()]); });
  await page.route((u) => esFoto(u.href) && u.href.includes(`/${FOTOS[1].archivo}-`), async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue().catch(() => {});
  });
  await page.goto('/index.html');
  await listo(page);
  await irPos(page, -1.2);
  await expect.poll(() => orden.filter(([t]) => t === 'pide').length, { timeout: 10000 }).toBe(3);
  const i1 = orden.findIndex(([t, u]) => t === 'llega' && u.includes(`/${FOTOS[1].archivo}-`));
  const i2 = orden.findIndex(([t, u]) => t === 'pide' && u.includes(`/${FOTOS[2].archivo}-`));
  const i3 = orden.findIndex(([t, u]) => t === 'pide' && u.includes(`/${FOTOS[3].archivo}-`));
  expect(i1, 'llegó la foto 1').toBeGreaterThanOrEqual(0);
  expect(i2, 'la foto 2 después de la 1').toBeGreaterThan(i1);
  expect(i3, 'la foto 3 después de la 1').toBeGreaterThan(i1);
  expect(await page.locator('.intro__foto[data-foto="1"]').evaluate((f) => f.fetchPriority)).toBe('high');
});

test('con red 3G (Fast 3G por CDP, ECT 3g) tampoco se piden las fotos al cargar', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'la distancia de carga perezosa según la red es de Chromium; la emulación de red es CDP');
  test.setTimeout(90000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 562.5, downloadThroughput: 180 * 1024, uploadThroughput: 84 * 1024, connectionType: 'cellular3g' });
  const fotos = [];
  page.on('request', (r) => { if (esFoto(r.url()) || esGranos(r.url())) fotos.push(r.url()); });
  await page.goto('/index.html', { waitUntil: 'load', timeout: 60000 });
  expect(await page.evaluate(() => navigator.connection && navigator.connection.effectiveType), 'la red emulada es 3G para Chromium').toBe('3g');
  await page.waitForTimeout(1500);
  expect(fotos, 'nada de la intro con la red 3G').toEqual([]);
  // Cerca de la sección se piden (con la red todavía lenta).
  await listo(page);
  await irPos(page, -1.2);
  await expect.poll(() => fotos.filter(esFoto).length, { timeout: 10000 }).toBe(3);
});

test('si granos.js no carga, o su init falla, las fotos no se quedan escondidas', async ({ context }) => {
  for (const caso of ['no carga', 'falla']) {
    const page = await context.newPage();
    await page.route(/\/assets\/js\/granos\.js$/, (r) => (caso === 'no carga' ? r.abort() : r.fulfill({ contentType: 'text/javascript', body: 'window.NYWGranos = { init() { throw new Error("prueba"); } };' })));
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.goto('/index.html');
    await page.waitForLoadState('load');
    expect(await page.locator('.intro').evaluate((s) => s.hasAttribute('data-lejos')), caso).toBe(false);
    expect(await page.locator('.intro__foto[data-foto="1"]').evaluate((f) => getComputedStyle(f).display), caso).not.toBe('none');
    if (caso === 'falla') await expect.poll(() => errs, { message: 'el fallo del motor sigue en la consola' }).toContain('prueba');
    await page.close();
  }
});

/* ---------- Fases ---------- */

test('en reposo en cada foto se ve esa foto, sin granos; dentro de T1/T2 el fotograma está en su tramo y se dibuja', async ({ page }) => {
  const e = errores(page);
  await abrir(page);
  const { M } = await manifest(page);
  for (const [fase, n] of [['foto1', 1], ['foto2', 2], ['foto3', 3]]) {
    await irA(page, fase);
    await dos(page);
    const s = await estado(page);
    expect(s.fase).toBe(fase);
    expect([s.objetivo, s.dibujado], fase).toEqual([-1, -1]);
    await expect.poll(() => fotosVistas(page), { message: fase }).toEqual([{ n, lista: true }]);
    expect(await lienzoPintado(page), `${fase}: canvas vacío`).toBe(false);
    expect(await page.$$eval('.intro__puntos > span', (l) => l.map((p) => p.classList.contains('is-activo')))).toEqual([1, 2, 3].map((k) => k === n));
  }
  for (const [fase, r] of [['t1', M.t1], ['t2', M.t2]]) {
    for (const u of [0.25, 0.5, 0.75]) {
      await irA(page, fase, u);
      await llego(page);
      const s = await estado(page);
      expect(s.fase).toBe(fase);
      expect(s.objetivo >= r[0] && s.objetivo <= r[1], `${fase} ${u}: ${s.objetivo}`).toBe(true);
      expect(Math.abs(s.objetivo - (r[0] + u * (r[1] - r[0])))).toBeLessThanOrEqual(1);
      expect(await lienzoPintado(page), `${fase} ${u}`).toBe(true);
      // Debajo: en T1 la foto 2 desde el impacto (antes, la 1); en T2 la foto 2 y, con la lente abierta, la 3.
      const vistas = (await fotosVistas(page)).map((f) => f.n);
      if (fase === 't1') expect(vistas).toEqual([s.dibujado < M.impacto ? 1 : 2]);
      else expect(vistas[0]).toBe(2);
    }
  }
  expect(e).toEqual([]);
});

test('en las fotos quietas tras una transición no queda nada del canvas: oculto, vacío y sin cambiar un píxel', async ({ page }) => {
  await abrir(page);
  const { M } = await manifest(page);
  // Del final de T1 a la foto 2 y del final de T2 (en m su último fotograma deja un residuo de alfa) a la foto 3.
  for (const [f, fase] of [[M.t1[1], 'foto2'], [M.t2[1], 'foto3']]) {
    await irAFotograma(page, M, f);
    await expect.poll(async () => (await estado(page)).dibujado, { timeout: 10000 }).toBe(f);
    expect(await page.locator('.intro__granos').evaluate((c) => getComputedStyle(c).visibility)).toBe('visible');
    await irA(page, fase, 0.5);
    await dos(page);
    const r = await page.locator('.intro__granos').evaluate((c) => ({ vis: getComputedStyle(c).visibility, fase: c.closest('.intro').dataset.fase }));
    expect(r, fase).toEqual({ vis: 'hidden', fase });
    expect(await lienzoPintado(page), `${fase}: canvas vacío`).toBe(false);
    const con = await capturaEscenario(page);
    await page.addStyleTag({ content: '.intro__granos { display: none !important; }' }).then((x) => x.evaluate((e) => { e.id = 'sin-lienzo2'; }));
    const sin = await capturaEscenario(page);
    await page.evaluate(() => document.getElementById('sin-lienzo2').remove());
    expect((await diferencia(page, con, sin, 0)).malos, `${fase}: ni un píxel del canvas`).toBe(0);
  }
});

test('el texto y el velo quedan quietos y por encima: los granos no tocan el texto en reposo', async ({ page }) => {
  await abrir(page);
  const caja = () => page.locator('.intro__texto').evaluate((t) => { const r = t.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width)]; });
  await irA(page, 'foto1');
  const ref = await caja();
  for (const [fase, u] of [['t1', 0.4], ['foto2', 0.5], ['t2', 0.6], ['foto3', 0.5]]) {
    await irA(page, fase, u);
    await dos(page);
    expect(await caja(), `${fase}: el texto no se mueve`).toEqual(ref);
    // Nada tapa el enlace (ni el canvas ni el velo): el hit-test da el enlace.
    const libre = await page.evaluate(() => {
      const a = document.querySelector('.intro__texto a');
      const r = a.getBoundingClientRect();
      const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!t && (t === a || a.contains(t));
    });
    expect(libre, fase).toBe(true);
  }
  // En reposo, los píxeles bajo el texto son los mismos con o sin canvas (con la entrada del texto ya terminada).
  await expect.poll(() => page.locator('.intro [data-reveal]').evaluateAll((l) => l.every((e) => getComputedStyle(e).opacity === '1' && getComputedStyle(e).transform === 'none' || /matrix\(1, 0, 0, 1, 0, 0\)/.test(getComputedStyle(e).transform)))).toBe(true);
  for (const fase of ['foto1', 'foto2', 'foto3']) {
    await irA(page, fase);
    await dos(page);
    const zona = page.locator('.intro__texto');
    const con = await capturaCaja(zona);
    await page.addStyleTag({ content: '.intro__granos { visibility: hidden !important; }' }).then((s) => s.evaluate((x) => { x.id = 'sin-lienzo'; }));
    const sin = await capturaCaja(zona);
    await page.evaluate(() => document.getElementById('sin-lienzo').remove());
    const d = await diferencia(page, con, sin, 2);
    expect(d.malos, `${fase}: el canvas no cambia la zona del texto`).toBe(0);
  }
});

test('un fling de la foto 1 a la 3 y de vuelta termina bien: foto correcta, sin fotograma colgado, memoria acotada', async ({ page }) => {
  const e = errores(page);
  await abrir(page);
  const { M } = await manifest(page);
  await page.evaluate(async () => {
    const sec = document.querySelector('.intro');
    const esc = sec.querySelector('.intro__escenario');
    const top = sec.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(esc).top);
    const D = sec.offsetHeight - esc.offsetHeight;
    const ir = (y) => (window.NYWMotion && NYWMotion.lenis ? NYWMotion.lenis.scrollTo(y, { immediate: true, force: true }) : window.scrollTo(0, y));
    const paso = () => new Promise((r) => requestAnimationFrame(r));
    for (let i = 0; i <= 20; i++) { ir(top + (D * i) / 20); await paso(); }
    for (let i = 20; i >= 0; i--) { ir(top + (D * i) / 20); await paso(); }
  });
  // De vuelta en la foto 1: la foto 1, canvas vacío, ningún fotograma de T1/T2 encima.
  await expect.poll(async () => { const s = await estado(page); return [s.fase, s.dibujado]; }).toEqual(['foto1', -1]);
  await expect.poll(() => fotosVistas(page)).toEqual([{ n: 1, lista: true }]);
  expect(await lienzoPintado(page)).toBe(false);
  // Y otra vez abajo, a la foto 3: la foto 3 sola.
  await irA(page, 'foto3');
  await expect.poll(async () => { const s = await estado(page); return [s.fase, s.dibujado]; }).toEqual(['foto3', -1]);
  await expect.poll(() => fotosVistas(page)).toEqual([{ n: 3, lista: true }]);
  expect(await lienzoPintado(page)).toBe(false);
  // A mitad de T1 tras todo eso: llega su fotograma.
  await irA(page, 't1', 0.5);
  await llego(page);
  expect(Math.abs((await estado(page)).dibujado - (M.t1[0] + 0.5 * (M.t1[1] - M.t1[0])))).toBeLessThanOrEqual(1);
  // Memoria: nunca todos los fotogramas a la vez.
  await expect.poll(async () => (await estado(page)).enVuelo, { timeout: 8000 }).toBe(0);
  const s = await estado(page);
  expect(s.limite).toBeLessThan(s.n);
  expect(s.maxRetenidos).toBeLessThanOrEqual(s.limite);
  expect(s.retenidos).toBeLessThanOrEqual(s.limite);
  expect(e).toEqual([]);
});

test('con la red lenta se ve la foto quieta de la fase (o un fotograma de esa transición): nunca un hueco', async ({ page }) => {
  await page.route((u) => esFotograma(u.href), async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue().catch(() => {});
  });
  await abrir(page);
  const { M } = await manifest(page);
  for (const [fase, u] of [['t1', 0.6], ['t2', 0.7]]) {
    await irA(page, fase, u);
    const r = fase === 't1' ? M.t1 : M.t2;
    const vistos = [];
    for (let i = 0; i < 14; i++) {
      const s = await estado(page);
      const fotos = await fotosVistas(page);
      // Siempre una foto cargada visible debajo; si hay fotograma, es de esta transición y está pintado.
      const ok = fotos.length >= 1 && fotos.every((f) => f.lista) && (s.dibujado < 0 || (s.dibujado >= r[0] && s.dibujado <= r[1]));
      vistos.push(ok);
      if (s.dibujado >= 0 && s.dibujado === s.objetivo) break;
      await page.waitForTimeout(250);
    }
    expect(vistos.every(Boolean), `${fase}: ${vistos}`).toBe(true);
    await llego(page, 15000);
    expect(await lienzoPintado(page)).toBe(true);
  }
});

test('una foto que todavía no cargó no se muestra: se queda la anterior y la nueva entra al llegar', async ({ page }) => {
  // La foto 2 y la 3 llegan 2,5 s tarde (red lenta para las fotos, no para los fotogramas).
  await page.route((u) => /\/v2\/cafe[25]-\d+\.webp/.test(u.href), async (route) => {
    await new Promise((r) => setTimeout(r, 2500));
    await route.continue().catch(() => {});
  });
  await page.goto('/index.html');
  await listo(page);
  await irPos(page, -0.2);
  await expect.poll(() => fotosVistas(page)).toEqual([{ n: 1, lista: true }]);
  await irA(page, 'foto2');
  const vistas = [];
  for (let i = 0; i < 30; i++) {
    const f = await fotosVistas(page);
    vistas.push(f);
    if (f.length === 1 && f[0].n === 2) break;
    await page.waitForTimeout(150);
  }
  expect(vistas.every((f) => f.length >= 1 && f.every((x) => x.lista)), JSON.stringify(vistas)).toBe(true);
  expect(vistas[0], 'mientras la foto 2 no llega, la 1').toEqual([{ n: 1, lista: true }]);
  await expect.poll(() => fotosVistas(page), { timeout: 8000 }).toEqual([{ n: 2, lista: true }]);
});

test('girar o redimensionar d ↔ m a mitad de T2: otra secuencia, el lienzo y la lente se rehacen con la caja nueva', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await abrir(page);
  const { M } = await manifest(page);
  await irA(page, 't2', 0.6); // la lente a medio abrir (con máscara)
  await llego(page);
  expect((await estado(page)).seq).toBe('d');
  const antes = await mascaraDe(page);
  expect(antes).not.toBe('');
  for (const [vp, seq] of [[{ width: 480, height: 900 }, 'm'], [{ width: 1280, height: 720 }, 'd']]) {
    await page.setViewportSize(vp);
    await expect.poll(async () => (await estado(page)).seq).toBe(seq);
    await irA(page, 't2', 0.6);
    await expect.poll(async () => { const s = await estado(page); return s.fase === 't2' && s.dibujado >= 0 && s.dibujado === s.objetivo; }, { timeout: 10000 }).toBe(true);
    const c = await page.locator('.intro__granos').evaluate((c) => ({ w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight }));
    expect([c.w, c.h]).toEqual([M[seq].w, M[seq].h]);
    expect(Math.abs(c.w / c.h - c.cw / c.ch)).toBeLessThan(0.01);
    expect(await lienzoPintado(page)).toBe(true);
    await comprobarLente(page, M, seq);
  }
  expect(await mascaraDe(page)).toBe(antes); // misma caja, misma lente
});

test('llegar con el scroll restaurado a mitad de la sección pinta la fase correcta', async ({ page }) => {
  await abrir(page);
  const { M } = await manifest(page);
  await irA(page, 't2', 0.5);
  await llego(page);
  await page.waitForTimeout(300);
  await page.reload();
  await listo(page);
  await expect.poll(() => page.evaluate(() => scrollY), { message: 'WebKit restaura el scroll un poco después de load' }).toBeGreaterThan(0);
  await expect.poll(async () => { const s = await estado(page); return s.fase === 't2' && s.dibujado >= M.t2[0] && Math.abs(s.dibujado - s.objetivo) <= 4; }, { timeout: 10000 }).toBe(true);
  expect(await lienzoPintado(page)).toBe(true);
  expect((await fotosVistas(page))[0]).toEqual({ n: 2, lista: true });
});

test('si algo encima de la sección cambia de alto (sin cambiar la ventana), la geometría se vuelve a medir', async ({ page }) => {
  await abrir(page);
  // 400 px más arriba de la intro: su `top` cambia, pero ni ella ni su caja cambian de tamaño.
  await page.evaluate(() => { const d = document.createElement('div'); d.id = 'empuje'; d.style.height = '400px'; document.querySelector('.intro').before(d); });
  await dos(page);
  for (const [fase, u] of [['foto2', 0.5], ['t1', 0.5], ['foto3', 0.5]]) {
    await irA(page, fase, u); // irA espera que estado().fase sea la de la posición real
    if (fase === 't1') await llego(page);
  }
});

/* ---------- Costuras y lente ---------- */

// Captura del escenario (sin el texto, el velo ni los puntos: lo que se compara es foto contra render).
async function capturaEscenario(page) {
  await page.addStyleTag({ content: '.intro__texto, .intro__puntos { visibility: hidden !important; } .intro__escenario::after { display: none !important; } .float-group { visibility: hidden !important; }' })
    .then((s) => s.evaluate((x) => { x.id = 'solo-escena'; }));
  await dos(page);
  const png = await capturaCaja(page.locator('.intro__escenario'));
  await page.evaluate(() => document.getElementById('solo-escena').remove());
  return png;
}

test('costuras: el primer fotograma de T1 y el del impacto casan con la foto 1, y el último de T2 con la foto 3', async ({ page }) => {
  await abrir(page);
  const { M } = await manifest(page);
  await irA(page, 'foto1', 0.99);
  await expect.poll(() => fotosVistas(page)).toEqual([{ n: 1, lista: true }]);
  const foto1 = await capturaEscenario(page);
  for (const f of [M.t1[0], M.impacto]) {
    await irAFotograma(page, M, f);
    await expect.poll(async () => { const s = await estado(page); return s.dibujado === f; }, { timeout: 10000 }).toBe(true);
    const d = await diferencia(page, foto1, await capturaEscenario(page));
    // Secuencia final (2026-12-05, medido): el 0 es idéntico; el del impacto, media 4,1-5,3 y < 1 % de píxeles muy
    // distintos (el grano que golpea y su sombra) en los cuatro proyectos. Margen: media ≤ 7, < 2 %.
    expect(d.media, `fotograma ${f}: diferencia media`).toBeLessThanOrEqual(f === M.t1[0] ? 0.5 : 7);
    expect(d.malos, `fotograma ${f}: píxeles muy distintos`).toBeLessThan(f === M.t1[0] ? 0.0005 : 0.02);
  }
  // La foto 3 justo al terminar T2: desde la intro de 3 pantallas (2026-12-06) la costura de abajo (carbón; 0,32
  // escenarios con el scroll corto, pausa de 0,36) ya cubre parte del escenario a mitad de la pausa y la captura no
  // sería la foto sola.
  await irA(page, 'foto3', 0.1);
  await expect.poll(() => fotosVistas(page)).toEqual([{ n: 3, lista: true }]);
  const foto3 = await capturaEscenario(page);
  await irAFotograma(page, M, M.t2[1]);
  await expect.poll(async () => (await estado(page)).dibujado, { timeout: 10000 }).toBe(M.t2[1]);
  const d = await diferencia(page, foto3, await capturaEscenario(page));
  // Medido: media ≤ 0,24 y ningún píxel muy distinto (en m el último fotograma deja un residuo de alfa ≤ 32).
  expect(d.media, 'último de T2 contra la foto 3').toBeLessThanOrEqual(0.6);
  expect(d.malos).toBeLessThan(0.0005);
});

// La máscara de la foto 3 (mask-image: un SVG de lentes concéntricas en sus coordenadas propias, -webkit- en Safari).
const mascaraDe = (page) => page.locator('.intro__foto[data-foto="3"]').evaluate((f) => f.style.maskImage || f.style.webkitMaskImage || '');
// Las lentes del SVG de la máscara: [{ x0, y0, R, x1, y1, a }] de fuera hacia dentro (a = fill-opacity).
function lentesDe(mascara) {
  const svg = decodeURIComponent(mascara.replace(/^url\("?data:image\/svg\+xml,/, '').replace(/"?\)$/, ''));
  return [...svg.matchAll(/<path[^>]*fill-opacity="([\d.]+)"[^>]*d="([^"]+)"/g)].map((m) => {
    const n = m[2].match(/-?\d+(\.\d+)?/g).map(Number);
    return { a: +m[1], x0: n[0], y0: n[1], R: n[2], x1: n[7], y1: n[8] };
  });
}

// ¿La lente del manifest cubre las cuatro esquinas de una caja W x H? (Como cubre() de granos.js.)
function lenteCubre(L, W, H, m = 0) {
  const w2 = (L.w * W) / 2, sg = (Math.min(L.h, L.w) * W) / 2, R = (w2 * w2 + sg * sg) / (2 * sg), rot = (L.rot * Math.PI) / 180;
  const d = R - sg, nx = -Math.sin(rot) * d, ny = Math.cos(rot) * d;
  return [[0, 0], [W, 0], [0, H], [W, H]].every(([x, y]) => [1, -1].every((k) => Math.hypot(x - (L.cx * W + k * nx), y - (L.cy * H + k * ny)) <= R - m));
}

// La lente de la foto 3 (la capa del medio de su máscara, en sus coordenadas, + su transform) llevada a px de la caja
// debe ser la del manifest: centro, cuerda, giro y radio de los arcos; las demás capas, la misma lente desplazada unos
// px hacia fuera y hacia dentro (el borde suave). Sin máscara, la lente cubre toda la caja.
async function comprobarLente(page, M, seq) {
  const s = await estado(page);
  const i = s.dibujado - M.t2[0];
  const L = M.portal[seq][i];
  const g = await page.locator('.intro__foto[data-foto="3"]').evaluate((f) => ({
    mascara: f.style.maskImage || f.style.webkitMaskImage || '', t: getComputedStyle(f).transform, vista: getComputedStyle(f).visibility,
    W: f.closest('.intro__marco').offsetWidth, H: f.closest('.intro__marco').offsetHeight,
  }));
  if (!(L.w > 0 && L.h > 0)) { expect(g.vista).toBe('hidden'); return false; }
  expect(g.vista).toBe('visible');
  const m = g.t.match(/-?\d+(\.\d+)?(e-?\d+)?/g).map(Number); // matrix(a, b, c, d, e, f)
  const K = m[0], tx = m[4], ty = m[5];
  // La foto 3: escala s del portal por la de la cámara, y la escala extra de la profundidad (1 cuando ya llenó).
  const cam = M.camara[seq][s.dibujado];
  const E = s.portal.cerca;
  expect(E).toBeGreaterThanOrEqual(1);
  expect(E).toBeLessThanOrEqual(1.12);
  expect(Math.abs(K - E * L.s * cam.s)).toBeLessThan(0.002);
  const { W, H } = g;
  if (!g.mascara) {
    expect(s.portal.mascara).toBe(false);
    expect(lenteCubre(L, W, H, 1), `fotograma ${s.dibujado}: sin máscara la lente cubre la caja`).toBe(true);
    return true;
  }
  const capas = lentesDe(g.mascara);
  expect(capas.length).toBeGreaterThanOrEqual(5);
  expect(capas.length % 2).toBe(1);
  const medio = capas[(capas.length - 1) / 2];
  const P = (x, y) => [tx + K * x, ty + K * y];
  const [a0, b0] = P(medio.x0, medio.y0), [a1, b1] = P(medio.x1, medio.y1);
  const cx = L.cx * W, cy = L.cy * H, w2 = (L.w * W) / 2, rot = (L.rot * Math.PI) / 180;
  const tol = 1.5;
  expect(Math.abs((a0 + a1) / 2 - cx), 'centro x').toBeLessThan(tol);
  expect(Math.abs((b0 + b1) / 2 - cy), 'centro y').toBeLessThan(tol);
  expect(Math.abs(Math.hypot(a1 - a0, b1 - b0) / 2 - w2), 'media cuerda').toBeLessThan(tol);
  expect(Math.abs(Math.atan2(b1 - b0, a1 - a0) - rot), 'giro').toBeLessThan(0.01);
  const sg = (Math.min(L.h, L.w) * W) / 2;
  expect(Math.abs(medio.R * K - (w2 * w2 + sg * sg) / (2 * sg)), 'radio').toBeLessThan(tol);
  // Borde suave: las capas van de R + p a R - p (p = estado().portal.pluma px de pantalla, entre 1 y 8), con el alfa
  // acumulado en rampa (la de dentro opaca).
  const p = s.portal.pluma;
  expect(p).toBeGreaterThanOrEqual(1);
  expect(p).toBeLessThanOrEqual(8);
  expect(Math.abs((capas[0].R - medio.R) * K - p), 'difuminado hacia fuera').toBeLessThan(0.05);
  expect(Math.abs((medio.R - capas[capas.length - 1].R) * K - p), 'difuminado hacia dentro').toBeLessThan(0.05);
  expect(capas[capas.length - 1].a).toBe(1);
  expect(capas.every((c) => c.a > 0 && c.a <= 1)).toBe(true);
  return true;
}

test('la lente del portal (máscara de la foto 3) sigue al manifest en cada fotograma de T2', async ({ page }) => {
  await abrir(page);
  const { M } = await manifest(page);
  const seq = (await estado(page)).seq;
  let abiertas = 0, conMascara = 0;
  for (let f = M.t2[0]; f <= M.t2[1]; f += 2) {
    await irAFotograma(page, M, f);
    await expect.poll(async () => (await estado(page)).dibujado, { timeout: 10000 }).toBe(f);
    if (await comprobarLente(page, M, seq)) abiertas++;
    if (await mascaraDe(page)) conMascara++;
  }
  expect(abiertas).toBeGreaterThan(5);
  expect(conMascara).toBeGreaterThan(3);
});

// La máscara pintada: a lo largo de la normal de la lente, el alfa pasa de opaco a transparente en una rampa de unos px
// (varios valores intermedios), no de golpe; la mitad, en la lente del manifest.
test('el borde de la abertura es suave: la máscara pasa de opaca a transparente en unos px, centrada en la lente', async ({ page }) => {
  await abrir(page);
  const { M } = await manifest(page);
  const s0 = await estado(page);
  let medidos = 0;
  for (const u of [0.25, 0.5, 0.8]) { // del tramo de la abertura (a → b): ranura, a medias, casi llena
    const f = M.t2[0] + Math.round(s0.abre.a + u * (s0.abre.b - s0.abre.a));
    await irAFotograma(page, M, f);
    await expect.poll(async () => (await estado(page)).dibujado, { timeout: 10000 }).toBe(f);
    const mascara = await mascaraDe(page);
    expect(mascara, `fotograma ${f}`).not.toBe('');
    const r = await page.locator('.intro__foto[data-foto="3"]').evaluate(async (f, capas) => {
      const W = f.offsetWidth, H = f.offsetHeight, K = new DOMMatrix(getComputedStyle(f).transform).a;
      const url = (f.style.maskImage || f.style.webkitMaskImage).replace(/^url\("?/, '').replace(/"?\)$/, '');
      const img = new Image();
      img.src = url;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0, W, H);
      // La capa del medio (la lente): centro de la cuerda, normal y sagita; se muestrea en px de pantalla (÷ K).
      const L = capas[(capas.length - 1) / 2];
      const mx = (L.x0 + L.x1) / 2, my = (L.y0 + L.y1) / 2, hx = (L.x1 - L.x0) / 2, hy = (L.y1 - L.y0) / 2;
      const w2 = Math.hypot(hx, hy), sg = L.R - Math.sqrt(L.R * L.R - w2 * w2);
      const nx = -hy / w2, ny = hx / w2;
      const alfa = (d, k) => { // a d px de pantalla del borde, hacia fuera (+) o dentro (-), por la normal (lado k = ±1)
        const t = k * (sg + d / K), px = Math.round(mx + nx * t), py = Math.round(my + ny * t);
        if (px < 0 || py < 0 || px >= W || py >= H) return null;
        return x.getImageData(px, py, 1, 1).data[3];
      };
      const v = [];
      for (let d = -14; d <= 14; d += 1) v.push([d, alfa(d, 1), alfa(d, -1)]);
      return v;
    }, lentesDe(mascara));
    // Cada lado (+n, -n) que cae dentro de la caja: de dentro a fuera, opaco → transparente, con rampa.
    for (const lado of [1, 2]) {
      const v = r.map((x) => [x[0], x[lado]]).filter((x) => x[1] !== null);
      if (v.length < 29) continue;
      const lejos = v.filter(([d]) => Math.abs(d) >= 12);
      expect(lejos.filter(([d]) => d < 0).every(([, a]) => a >= 250), 'dentro opaco').toBe(true);
      expect(lejos.filter(([d]) => d > 0).every(([, a]) => a <= 5), 'fuera transparente').toBe(true);
      const medio = v.filter(([, a]) => a > 20 && a < 235);
      expect(medio.length, `fotograma ${f}: valores intermedios en el borde`).toBeGreaterThanOrEqual(2);
      const borde = v.find(([d]) => d === 0)[1];
      expect(borde, 'en la lente, alrededor de la mitad').toBeGreaterThan(70);
      expect(borde).toBeLessThan(185);
      medidos++;
    }
  }
  expect(medidos).toBeGreaterThanOrEqual(2);
});

// La foto 3 sale "de dentro del grano": al abrirse, más cerca, más oscura y algo desenfocada, con un borde de luz; todo
// se va con una curva suave (lento, acelera, se posa) y no queda nada cuando la lente llena la caja ni en la foto 3.
test('profundidad del portal: escala, brillo, desenfoque y borde de luz con curva suave, y nada queda en la foto 3', async ({ page }) => {
  await abrir(page);
  const { M } = await manifest(page);
  const s0 = await estado(page);
  const { a, b } = s0.abre;
  expect(b - a).toBeGreaterThanOrEqual(6);
  const r = [];
  for (let k = a; k <= b; k++) {
    const f = M.t2[0] + k;
    await irAFotograma(page, M, f);
    await expect.poll(async () => (await estado(page)).dibujado, { timeout: 10000 }).toBe(f);
    const s = await estado(page);
    const dom = await page.evaluate(() => {
      const f = document.querySelector('.intro__foto[data-foto="3"]'), bo = document.querySelector('.intro__borde');
      return { filtro: f.style.filter, borde: +getComputedStyle(bo).opacity, fondo: bo.style.backgroundImage, vis: getComputedStyle(bo).display };
    });
    r.push({ k, ...s.portal, ...dom });
  }
  const [ini, fin] = [r[0], r[r.length - 1]];
  // Al abrirse: más cerca (escala extra 1,08-1,12), más oscura (brillo ~0,75), algo desenfocada (≤ 3 px) y con luz.
  expect(ini.q).toBeGreaterThan(0.95);
  expect(ini.cerca).toBeGreaterThanOrEqual(1.08);
  expect(ini.cerca).toBeLessThanOrEqual(1.12);
  expect(ini.brillo).toBeGreaterThanOrEqual(0.7);
  expect(ini.brillo).toBeLessThanOrEqual(0.8);
  expect(ini.blur).toBeGreaterThan(1.5);
  expect(ini.blur).toBeLessThanOrEqual(3);
  expect(ini.filtro).toMatch(/brightness\(0\.7\d*\) blur\([\d.]+px\)/);
  const r1 = r[1];
  expect(r1.borde).toBeGreaterThan(0.3);
  expect(r1.vis).toBe('block');
  expect(r1.fondo).toMatch(/^url\(/);
  // Con curva suave: q baja siempre, despacio al principio y al final y más rápido en el medio.
  const dq = r.slice(1).map((x, i) => r[i].q - x.q);
  expect(dq.every((d) => d >= 0)).toBe(true);
  const mitad = Math.max(...dq.slice(Math.floor(dq.length / 3), Math.ceil((2 * dq.length) / 3)));
  expect(dq[0]).toBeLessThan(mitad / 2);
  expect(dq[dq.length - 1]).toBeLessThan(mitad / 2);
  // Cuando la lente cubre la caja: escala, brillo y desenfoque neutros, sin filtro ni borde de luz.
  expect([fin.q, fin.cerca, fin.brillo, fin.blur, fin.borde]).toEqual([0, 1, 1, 0, 0]);
  expect(fin.filtro).toBe('');
  expect(fin.fondo).toBe('');
  // El último fotograma de T2 y la foto 3 en reposo: la foto sin máscara, filtro ni transform; el borde fuera.
  for (const ir of [() => irAFotograma(page, M, M.t2[1]), () => irA(page, 'foto3', 0.5)]) {
    await ir();
    await expect.poll(async () => { const s = await estado(page); return s.fase === 'foto3' ? s.dibujado : s.dibujado === M.t2[1]; }, { timeout: 10000 }).toBeTruthy();
    const s = await estado(page);
    const dom = await page.evaluate(() => {
      const f = document.querySelector('.intro__foto[data-foto="3"]'), bo = document.querySelector('.intro__borde'), cs = getComputedStyle(f);
      return {
        mascara: f.style.maskImage || f.style.webkitMaskImage || '', filtro: cs.filter,
        mascaraCalc: cs.maskImage || cs.webkitMaskImage || 'none', borde: getComputedStyle(bo).display === 'none' || +getComputedStyle(bo).opacity === 0,
        fondo: bo.style.backgroundImage, transform: cs.transform, capa: f.style.willChange,
      };
    });
    expect(dom.mascara, s.fase).toBe('');
    expect(dom.mascaraCalc, s.fase).toBe('none');
    expect(dom.filtro, s.fase).toBe('none');
    expect(dom.borde, s.fase).toBe(true);
    expect(dom.fondo, s.fase).toBe('');
    expect(dom.capa, s.fase).toBe(''); // la capa propia (will-change) solo mientras hay filtro
    if (s.fase === 'foto3') {
      expect(dom.transform).toBe('none');
      expect(s.portal).toBeNull();
    } else expect(s.portal.q).toBe(0);
  }
});

/* ---------- Contraste y foco ---------- */

test('texto de la intro con contraste AA (4,5:1) contra lo más claro detrás, en las tres fotos', async ({ page }) => {
  await abrir(page);
  const SEL = ['h2', '.lede', '.cta-link'];
  const lum = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = ([r, g, b]) => 0.2126 * lum(r) + 0.7152 * lum(g) + 0.0722 * lum(b);
  for (const fase of ['foto1', 'foto2', 'foto3']) {
    await irA(page, fase);
    await expect.poll(async () => (await fotosVistas(page)).every((f) => f.lista)).toBe(true);
    await page.waitForTimeout(400);
    const texto = page.locator('.intro__texto');
    const items = await texto.evaluate((t, sels) => sels.map((s) => ({ s, c: getComputedStyle(t.querySelector(s)).color.match(/\d+(\.\d+)?/g).map(Number).slice(0, 3) })), SEL);
    const estilo = await page.addStyleTag({ content: '.intro__texto *, .intro__texto *::after { color: transparent !important; text-decoration-color: transparent !important; } .intro__texto svg { visibility: hidden !important; } .intro .link-u::after { display: none !important; }' });
    for (const it of items) {
      const png = await capturaCaja(texto.locator(it.s));
      const max = await page.evaluate(async (b64) => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + b64;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        const x = c.getContext('2d');
        x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, c.width, c.height).data;
        const lum = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
        let m = 0;
        for (let i = 0; i < d.length; i += 4) m = Math.max(m, 0.2126 * lum(d[i]) + 0.7152 * lum(d[i + 1]) + 0.0722 * lum(d[i + 2]));
        return m;
      }, png);
      expect((L(it.c) + 0.05) / (max + 0.05), `${fase} ${it.s}`).toBeGreaterThanOrEqual(4.5);
    }
    await estilo.evaluate((e) => e.remove());
  }
});

// Contraste efectivo (el píxel más claro del texto tal como se pinta, con lo que lo tiña, contra el más claro detrás)
// en las posiciones de las costuras, donde los degradados crema y carbón cruzan el texto. Un bloque velado (fundido
// fuera por granos.js) no cuenta; los visibles: AA, 3:1 el h2 (texto grande) y 4,5:1 el resto.
async function luzMax(page, clip) {
  const b64 = (await page.screenshot({ clip, animations: 'disabled' })).toString('base64');
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    const lum = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    let m = 0;
    for (let i = 0; i < d.length; i += 4) m = Math.max(m, 0.2126 * lum(d[i]) + 0.7152 * lum(d[i + 1]) + 0.0722 * lum(d[i + 2]));
    return m;
  }, b64);
}

test('en las costuras (crema al entrar, carbón al salir) el texto visible sigue en AA, y el que la costura cubre se vela', async ({ page }) => {
  test.setTimeout(90000);
  await abrir(page);
  const total = (await estado(page)).tramos.reduce((a, b) => a + b, 0);
  const vp = page.viewportSize();
  const medidos = { h2: 0, '.lede': 0, '.cta-link': 0 };
  let velados = 0;
  await page.addStyleTag({ content: '.float-group { visibility: hidden !important; }' }); // no es parte de la sección
  for (const pos of [-0.6, -0.3, -0.1, 0, 0.05, 0.2, total - 0.3, total - 0.15, total, total + 0.15, total + 0.3, total + 0.6]) {
    await irPos(page, pos);
    // La entrada data-reveal terminada y el fundido de los velados también.
    await expect.poll(() => page.locator('.intro [data-reveal]').evaluateAll((l) => l.every((e) => { const c = getComputedStyle(e); return c.opacity === '1' && (c.transform === 'none' || c.transform === 'matrix(1, 0, 0, 1, 0, 0)'); }))).toBe(true);
    await page.waitForTimeout(350);
    velados += (await estado(page)).velados;
    const items = await page.evaluate(() => {
      const hdr = document.getElementById('site-header').getBoundingClientRect().bottom;
      return ['h2', '.lede', '.cta-link'].map((s) => {
        const e = document.querySelector('.intro__texto ' + s);
        const r = e.getBoundingClientRect();
        const c = getComputedStyle(e);
        return { s, visible: c.visibility === 'visible' && c.filter === 'none', entero: r.top >= hdr && r.bottom <= innerHeight, x: r.left, y0: r.top, y1: r.bottom, w: r.width };
      });
    });
    const clips = items.filter((it) => it.visible && it.entero).map((it) => ({
      s: it.s, clip: { x: Math.max(0, Math.floor(it.x)), y: Math.floor(it.y0), width: Math.min(Math.ceil(it.w), vp.width - Math.max(0, Math.floor(it.x))), height: Math.floor(it.y1 - it.y0) },
    }));
    const texto = [];
    for (const c of clips) texto.push(await luzMax(page, c.clip));
    const estilo = await page.addStyleTag({ content: '.intro__texto *, .intro__texto *::after { color: transparent !important; text-decoration-color: transparent !important; } .intro__texto svg { visibility: hidden !important; } .intro .link-u::after { display: none !important; }' });
    for (let i = 0; i < clips.length; i++) {
      const fondo = await luzMax(page, clips[i].clip);
      const razon = (texto[i] + 0.05) / (fondo + 0.05);
      expect(razon, `pos ${pos.toFixed(2)} ${clips[i].s}`).toBeGreaterThanOrEqual(clips[i].s === 'h2' ? 3 : 4.5);
      medidos[clips[i].s]++;
    }
    await estilo.evaluate((e) => e.remove());
  }
  for (const s in medidos) expect(medidos[s], `${s} medido en las costuras`).toBeGreaterThanOrEqual(3);
  // La costura de abajo vela un bloque al soltarse si llega a él con alfa > 0,06 en su borde (alfa (1 - h/C)^1,5 a h px
  // del pie): en vertical el texto va abajo y siempre; en escritorio, con la costura de 0,32 escenarios del scroll corto
  // (antes 0,42), el enlace queda por encima y nada se vela (ni hace falta: el texto se va entero con el escenario).
  const alcanza = await page.evaluate(() => {
    const sec = document.querySelector('.intro'), e = sec.querySelector('.intro__escenario');
    const C = parseFloat(getComputedStyle(sec, '::after').height);
    const pie = Math.max(...[...sec.querySelectorAll('.intro__texto > *')].map((x) => x.getBoundingClientRect().bottom - e.getBoundingClientRect().top));
    return e.offsetHeight - pie < C * (1 - Math.pow(0.06, 2 / 3));
  });
  if (alcanza) expect(velados, 'la costura de abajo vela algún bloque al soltarse').toBeGreaterThan(0);
});

test('Tab llega a "Leer sobre nosotros" con el foco visible, a la vista y sin nada encima', async ({ page, browserName }) => {
  await abrir(page);
  await irA(page, 'foto1', 0.2);
  await dos(page);
  // Desde el último foco de los banners: el siguiente es el enlace de la intro.
  await page.locator('#banner-3 .acciones a:last-child').focus();
  await tab(page, browserName);
  await expect(page.locator('.intro__texto a')).toBeFocused();
  // La entrada del texto (data-reveal) termina; el foco ya es visible durante ella.
  await expect.poll(() => page.locator('.intro__texto a').evaluate((a) => +getComputedStyle(a).opacity)).toBe(1);
  const r = await page.evaluate(() => {
    const a = document.activeElement;
    const rect = a.getBoundingClientRect();
    const header = document.getElementById('site-header').getBoundingClientRect().bottom;
    const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    const s = getComputedStyle(a);
    return {
      visible: a.matches(':focus-visible'),
      contorno: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2,
      aLaVista: rect.top >= header - 1 && rect.bottom <= innerHeight + 1,
      libre: !!top && (top === a || a.contains(top)),
      opacidad: +getComputedStyle(a).opacity,
    };
  });
  expect(r).toEqual({ visible: true, contorno: true, aLaVista: true, libre: true, opacidad: 1 });

  // Hacia atrás desde la carta (Mayús+Tab): el navegador deja el enlace bajo la costura carbón y granos.js lo despeja.
  await page.locator('#carta a, #carta button').first().focus();
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Shift+Tab' : 'Shift+Tab');
  await expect(page.locator('.intro__texto a')).toBeFocused();
  await expect.poll(() => page.evaluate(() => {
    const a = document.activeElement;
    const rect = a.getBoundingClientRect();
    const header = document.getElementById('site-header').getBoundingClientRect().bottom;
    const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    const c = getComputedStyle(a);
    return a.matches(':focus-visible') && c.visibility === 'visible' && c.filter === 'none' && !a.classList.contains('is-velado')
      && rect.top >= header - 1 && rect.bottom <= innerHeight + 1 && !!top && (top === a || a.contains(top));
  }), { message: 'el enlace con el foco, visible y despejado' }).toBe(true);
});

/* ---------- Carga ---------- */

test('un fotograma que falla se vuelve a pedir más tarde (y al volver la red) y termina dibujado', async ({ page }) => {
  await abrir(page);
  const { M } = await manifest(page);
  const seq = (await estado(page)).seq;
  const f = Math.round(M.t1[0] + 0.6 * (M.t1[1] - M.t1[0]));
  await page.close();
  const ctx = page.context();
  const p2 = await ctx.newPage();
  let intentos = 0;
  await p2.route((u) => u.pathname.endsWith(`/${seq}/f-${pad3(f)}.webp`), (route) => (++intentos <= 3 ? route.abort() : route.continue()));
  await p2.goto('/index.html');
  await listo(p2);
  await irA(p2, 't1', 0.6);
  await expect.poll(() => intentos, { timeout: 12000, message: 'tercer intento tras la espera creciente (1,5 s y 6 s)' }).toBeGreaterThanOrEqual(3);
  await p2.evaluate(() => dispatchEvent(new Event('online')));
  await expect.poll(async () => { const s = await estado(p2); return s.dibujado === f; }, { timeout: 8000 }).toBe(true);
});

test('tras un salto largo se cancelan las peticiones que quedaron fuera de la ventana', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'WebKit no emite requestfailed al abortar una petición retenida por route');
  const soltar = [], falladas = [];
  await abrir(page);
  const { M } = await manifest(page);
  await page.route((u) => esFotograma(u.href), (r) => { soltar.push(r); });
  page.on('requestfailed', (r) => { if (esFotograma(r.url())) falladas.push(r.url()); });
  await page.evaluate(() => { performance.clearResourceTimings(); });
  // Fotogramas aún no cargados del final de T2 quedan en vuelo; luego salto al principio de T1.
  await irA(page, 't2', 0.95);
  await expect.poll(async () => (await estado(page)).enVuelo).toBeGreaterThan(0);
  await irA(page, 't1', 0.02);
  await expect.poll(() => falladas.filter((u) => +u.match(/f-(\d+)/)[1] >= M.t2[0] + 10).length, { message: 'las de T2 lejos del objetivo se abortan' }).toBeGreaterThan(0);
  const s = await estado(page);
  expect(s.enVuelo).toBeLessThanOrEqual(6);
  for (const r of soltar) await r.abort().catch(() => {});
});

test('si el primer dibujo sobre el lienzo limpio no pinta (Safari), no se da por dibujado y se reintenta', async ({ page }) => {
  await page.addInitScript(() => {
    const orig = CanvasRenderingContext2D.prototype.drawImage;
    let saltar = 2;
    CanvasRenderingContext2D.prototype.drawImage = function (...a) {
      if (this.canvas.classList && this.canvas.classList.contains('intro__granos') && saltar > 0) { saltar--; return; }
      return orig.apply(this, a);
    };
  });
  await abrir(page);
  await irA(page, 't1', 0.4);
  await llego(page);
  expect(await lienzoPintado(page), 'lo que figura como dibujado está de verdad en el lienzo').toBe(true);
});

test('la sonda del primer dibujo tiene tope: si nunca pinta, tras unos rAF se da por dibujado (y queda contado)', async ({ page }) => {
  await page.addInitScript(() => {
    const orig = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (...a) {
      if (this.canvas.classList && this.canvas.classList.contains('intro__granos')) return; // nunca pinta
      return orig.apply(this, a);
    };
  });
  await abrir(page);
  const { M } = await manifest(page);
  // Con la ventana del principio de T1 ya cargada, directo a un fotograma opaco del mosaico: el primer dibujo sobre el
  // lienzo limpio es uno con sonda.
  await expect.poll(async () => { const s = await estado(page); return s.enVuelo === 0 && s.cargados >= 10; }, { timeout: 10000 }).toBe(true);
  await irAFotograma(page, M, M.impacto + 2);
  await llego(page);
  const s = await estado(page);
  expect(s.dibujado).toBe(M.impacto + 2);
  expect(s.sondasRendidas).toBeGreaterThanOrEqual(1);
});

test('si el manifest falla se reintenta con espera creciente y al volver la red; mientras, las fotos quietas', async ({ page }) => {
  let pedidos = 0;
  await page.route(/\/granos\/manifest\.json$/, (r) => (++pedidos <= 2 ? r.abort() : r.continue()));
  await page.goto('/index.html');
  await listo(page);
  await irA(page, 't1', 0.5);
  await expect.poll(async () => (await estado(page)).modo).toBe('sin-manifest');
  expect((await fotosVistas(page)).length).toBe(1); // la foto quieta de esa mitad de T1
  await expect.poll(() => pedidos, { timeout: 5000, message: 'segundo intento tras 1,5 s' }).toBe(2);
  await page.waitForTimeout(200);
  expect((await estado(page)).manifestListo).toBe(false);
  await page.evaluate(() => dispatchEvent(new Event('online'))); // sin esperar los 6 s
  await expect.poll(async () => (await estado(page)).manifestListo, { timeout: 3000 }).toBe(true);
  expect((await estado(page)).modo).toBe('animado');
  await llego(page);
  expect(await lienzoPintado(page)).toBe(true);
});

test('peso de la capa de granos dentro del presupuesto: ≤ 2 MB escritorio, ≤ 1,5 MB móvil (los archivos reales)', async ({ page }, info) => {
  test.skip(info.project.name !== 'escritorio', 'se mide una sola vez: los archivos son los mismos en todos los proyectos');
  await abrir(page);
  const { M, base } = await manifest(page);
  expect(M.t1[0]).toBe(0);
  expect(M.t2[0]).toBe(M.t1[1] + 1);
  expect(M.impacto).toBeGreaterThanOrEqual(M.t1[0]);
  expect(M.impacto).toBeLessThan(M.t1[1]);
  for (const [seq, tope] of [['d', 2_000_000], ['m', 1_500_000]]) {
    expect(M[seq].n, seq).toBe(M.t2[1] + 1);
    expect(M.camara[seq]).toHaveLength(M[seq].n);
    expect(M.portal[seq]).toHaveLength(M.t2[1] - M.t2[0] + 1);
    expect(Object.keys(M.fotos[seq]).sort()).toEqual(['1', '2', '3']);
    let total = 0;
    for (let i = 0; i < M[seq].n; i++) {
      const r = await page.request.get(`${base}${seq}/f-${pad3(i)}.webp`);
      expect(r.ok(), `${seq} ${i}`).toBe(true);
      total += (await r.body()).length;
    }
    expect(total, `total ${seq}`).toBeLessThanOrEqual(tope);
    expect(total, `bytes del manifest ${seq}`).toBe(M[seq].bytes);
  }
});

test('CLS bajo 0,1 al recorrer la intro, sin scroll horizontal, y el LCP sigue siendo el fotograma 0 de los banners', async ({ page, browserName }) => {
  await page.addInitScript(() => {
    window.__cls = 0;
    window.__lcpEl = '';
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcpEl = e.element ? (e.element.className || e.element.tagName) : ''; }).observe({ type: 'largest-contentful-paint', buffered: true }); } catch (e) { /* webkit */ }
  });
  await page.goto('/index.html');
  await listo(page);
  if (browserName === 'chromium') await expect.poll(() => page.evaluate(() => window.__lcpEl)).toContain('banners__lcp');
  for (const [f, u] of [['foto1', 0.5], ['t1', 0.5], ['foto2', 0.5], ['t2', 0.5], ['foto3', 0.5]]) { await irA(page, f, u); await page.waitForTimeout(150); }
  await irPos(page, 6);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__cls)).toBeLessThan(0.1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('el escenario se suelta con la foto 3 y "La carta" sigue debajo, sin solaparse', async ({ page }) => {
  await abrir(page);
  await irPos(page, (await estado(page)).tramos.reduce((a, b) => a + b, 0) + 0.5);
  await dos(page);
  const r = await page.evaluate(() => {
    const esc = document.querySelector('.intro__escenario').getBoundingClientRect();
    const sec = document.querySelector('.intro').getBoundingClientRect();
    const carta = document.querySelector('#carta').getBoundingClientRect();
    return { esc: esc.bottom, sec: sec.bottom, carta: carta.top, fondo: getComputedStyle(document.querySelector('#carta')).backgroundColor };
  });
  expect(r.esc).toBeLessThanOrEqual(r.sec + 1);
  expect(r.esc).toBeLessThanOrEqual(r.carta + 1);
  // Las costuras: la sección termina en el carbón de la carta.
  expect(r.fondo).toBe('rgb(27, 26, 24)');
});

/* ---------- Pantallas bajas ---------- */

// Por debajo de 36,5rem de alto (móvil apaisado, zoom alto en un portátil) el escenario (mín. 32rem) y el header no
// caben y el texto quedaba fuera de la pantalla todo el recorrido: maqueta estática, como con reduced motion.
const textoLegible = (page, sel) => page.evaluate((sel) => {
  const e = document.querySelector('.intro__texto ' + sel);
  const r = e.getBoundingClientRect();
  const hdr = document.getElementById('site-header').getBoundingClientRect().bottom;
  const c = getComputedStyle(e);
  const top = document.elementFromPoint(r.left + Math.min(r.width / 2, 40), r.top + r.height / 2);
  return { entero: r.top >= hdr - 1 && r.bottom <= innerHeight + 1, visible: c.visibility === 'visible' && c.filter === 'none' && +c.opacity === 1, libre: !!top && (top === e || e.contains(top)) };
}, sel);

for (const vp of [{ width: 844, height: 390 }, { width: 667, height: 375 }, { width: 720, height: 450 }]) {
  test(`pantalla baja ${vp.width}x${vp.height}: sin escenario ni canvas, el texto y el enlace se leen y se enfocan`, async ({ page, browserName }) => {
    const pedidos = [];
    page.on('request', (r) => { if (esGranos(r.url())) pedidos.push(r.url()); });
    await page.setViewportSize(vp);
    await page.goto('/index.html');
    await listo(page);
    await page.waitForLoadState('load');
    expect((await estado(page)).bajo).toBe(true);
    expect(await page.locator('.intro__escenario').evaluate((e) => getComputedStyle(e).position)).not.toBe('sticky');
    await expect(page.locator('.intro__granos')).toBeHidden();
    await expect(page.locator('.intro__puntos')).toBeHidden();
    // Las fotos tampoco se piden al cargar (la puerta sigue; la maqueta estática les reserva el sitio).
    expect((await estado(page)).lejos).toBe(true);
    const altoAntes = await page.locator('.intro').evaluate((s) => s.offsetHeight);
    // (irPos mide en escenarios; aquí no hay escenario) el borde de abajo de la pantalla a 2 pantallas: aún nada; a 0,8
    // (CERCA es 0,9 desde el scroll corto, antes 1,5), ya.
    const aPantallas = (k) => page.evaluate((k) => window.scrollTo(0, document.querySelector('.intro').getBoundingClientRect().top + scrollY - innerHeight * (1 + k)), k);
    await aPantallas(2);
    await page.waitForTimeout(300);
    expect((await estado(page)).lejos).toBe(true);
    await aPantallas(0.8);
    await expect.poll(async () => (await estado(page)).lejos).toBe(false);
    expect(await page.locator('.intro').evaluate((s) => s.offsetHeight), 'el alto no cambia al mostrar las fotos').toBe(altoAntes);
    // El texto y el enlace, enteros en pantalla, visibles y sin nada encima.
    for (const sel of ['h2', '.lede', '.cta-link']) {
      await page.locator('.intro__texto ' + sel).evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(150);
      await expect.poll(() => textoLegible(page, sel), { message: sel }).toEqual({ entero: true, visible: true, libre: true });
    }
    // Con el teclado: desde el último foco de los banners, el enlace de la intro, a la vista.
    await page.locator('#banner-3 .acciones a:last-child').focus();
    await tab(page, browserName);
    await expect(page.locator('.intro__texto a')).toBeFocused();
    await expect.poll(() => page.evaluate(() => {
      const a = document.activeElement;
      const r = a.getBoundingClientRect();
      const hdr = document.getElementById('site-header').getBoundingClientRect().bottom;
      return a.matches(':focus-visible') && r.top >= hdr - 1 && r.bottom <= innerHeight + 1 && getComputedStyle(a).visibility === 'visible';
    })).toBe(true);
    // Recorrida entera: ni la secuencia ni el manifest, y ningún bloque velado.
    await page.evaluate(() => window.scrollTo(0, document.querySelector('#carta').getBoundingClientRect().top + scrollY));
    await page.waitForTimeout(400);
    expect(pedidos).toEqual([]);
    expect(await page.locator('.intro .is-velado').count()).toBe(0);
    for (const n of [1, 2, 3]) {
      const img = page.locator(`.intro__foto[data-foto="${n}"]`);
      await img.scrollIntoViewIfNeeded();
      await expect(img).toBeVisible();
      await expect.poll(() => img.evaluate((e) => e.complete && e.naturalWidth > 0)).toBe(true);
    }
    await comprobarAnchos(page, `pantalla baja ${vp.width}x${vp.height}`);
  });
}

test('girar de alto a bajo y de vuelta: el escenario se suelta y se rehace (lienzo, fotos y velos)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await abrir(page);
  await irA(page, 't2', 0.6);
  await llego(page);
  expect(await mascaraDe(page)).not.toBe('');
  expect(await page.locator('.intro__foto[data-foto="3"]').evaluate((f) => f.style.filter)).not.toBe('');
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(async () => (await estado(page)).bajo).toBe(true);
  await dos(page);
  const r = await page.evaluate(() => ({
    pos: getComputedStyle(document.querySelector('.intro__escenario')).position,
    estilos: [...document.querySelectorAll('.intro__foto')].map((f) => f.style.transform + f.style.filter + (f.style.maskImage || f.style.webkitMaskImage || '')),
    borde: document.querySelector('.intro__borde').style.backgroundImage + document.querySelector('.intro__borde').style.opacity,
    velados: document.querySelectorAll('.intro .is-velado').length,
    fase: document.querySelector('.intro').dataset.fase || '',
  }));
  expect(r).toEqual({ pos: 'static', estilos: ['', '', ''], borde: '', velados: 0, fase: '' });
  const s = await estado(page);
  expect([s.dibujado, s.enVuelo, s.retenidos]).toEqual([-1, 0, 0]);
  expect(await lienzoPintado(page)).toBe(false);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(async () => (await estado(page)).bajo).toBe(false);
  await irA(page, 't1', 0.5);
  await llego(page);
  expect(await lienzoPintado(page)).toBe(true);
});

/* ---------- Sin movimiento ---------- */

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('sin escenario ni canvas: el texto y las tres fotos grandes, y no se pide la secuencia', async ({ page }) => {
    const pedidos = [], fotos = [];
    page.on('request', (r) => { if (esGranos(r.url())) pedidos.push(r.url()); if (esFoto(r.url())) fotos.push(r.url()); });
    await page.goto('/index.html');
    await listo(page);
    await page.waitForLoadState('load');
    await page.waitForTimeout(800);
    expect(fotos, 'tampoco con reduced motion se piden las fotos al cargar').toEqual([]);
    expect((await estado(page)).modo).toBe('fijo');
    await page.locator('#intro-title').scrollIntoViewIfNeeded(); // al acercarse se sueltan (IntersectionObserver)
    await expect.poll(() => fotos.length).toBe(3);
    await expect(page.locator('.intro__granos')).toBeHidden();
    await expect(page.locator('.intro__puntos')).toBeHidden();
    expect(await page.locator('.intro__escenario').evaluate((e) => getComputedStyle(e).position)).not.toBe('sticky');
    const ancho = page.viewportSize().width;
    for (const n of [1, 2, 3]) {
      const img = page.locator(`.intro__foto[data-foto="${n}"]`);
      await img.scrollIntoViewIfNeeded();
      await expect(img).toBeVisible();
      await expect.poll(() => img.evaluate((e) => e.complete && e.naturalWidth > 0)).toBe(true);
      const w = await img.evaluate((e) => e.getBoundingClientRect().width);
      expect(w, `foto ${n} grande`).toBeGreaterThanOrEqual(Math.min(ancho * 0.4, 380));
    }
    await comprobarAnchos(page, 'reduced motion');
    await expect(page.locator('#intro-title')).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(400);
    expect(pedidos).toEqual([]);
  });
});

test.describe('sin JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('el texto y las tres fotos, sin canvas ni peticiones de la secuencia', async ({ page }, info) => {
    test.skip(info.project.name !== 'escritorio', 'la maqueta sin JS es la misma en todos los proyectos');
    const pedidos = [];
    page.on('request', (r) => { if (esGranos(r.url())) pedidos.push(r.url()); });
    await page.goto('/index.html');
    await expect(page.locator('.intro__granos')).toBeHidden();
    for (const n of [1, 2, 3]) {
      const img = page.locator(`.intro__foto[data-foto="${n}"]`);
      await img.scrollIntoViewIfNeeded();
      await expect(img).toBeVisible();
      await expect.poll(() => img.evaluate((e) => e.complete && e.naturalWidth > 0)).toBe(true);
    }
    expect(pedidos).toEqual([]);
    await comprobarAnchos(page, 'sin JS');
  });
});

test('la página usa la secuencia final (assets/img/granos/) y nada apunta al borrador del animatic', async ({ page }) => {
  const { readFileSync } = await import('node:fs');
  const html = readFileSync(new URL('../ny-workcafe/index.html', import.meta.url), 'utf8');
  expect(html).not.toContain('granos-borrador');
  expect(existsSync(new URL('../ny-workcafe/assets/img/granos/manifest.json', import.meta.url))).toBe(true);
  await page.goto('/index.html');
  await expect.poll(() => page.evaluate(() => window.NYWGranos && NYWGranos.estado().manifest)).toMatch(/\/assets\/img\/granos\/manifest\.json$/);
});

// Banners 3D (spec 2026-12-06): "debo hacer mucho scroll para ver la animación de los granos": la intro pasó de 4,3 a
// 3 pantallas. Intro natural (2026-12-11): "que pasen un poco más despacio": 4,15 pantallas. Scroll corto (2026-12-23,
// el dueño: "que todos los efectos de inmersión de la página principal necesiten menos scroll"): la mitad, ~2,1
// pantallas, y sigue mostrando cada fase en orden.
test('recorrido de la intro de ~2 pantallas (la mitad de 4,15), con las cinco fases alcanzables en orden', async ({ page }) => {
  test.setTimeout(90000); // ~220 posiciones: en WebKit con la máquina cargada pasaba de 30 s
  await abrir(page);
  const { T, D, esc, vh, alto, costura } = await page.evaluate(() => {
    const sec = document.querySelector('.intro');
    const e = sec.querySelector('.intro__escenario');
    return { T: NYWGranos.estado().tramos, D: sec.offsetHeight - e.offsetHeight, esc: e.offsetHeight, vh: innerHeight, alto: sec.offsetHeight, costura: parseFloat(getComputedStyle(sec, '::after').height) };
  });
  const total = T.reduce((a, b) => a + b, 0);
  expect(total).toBeGreaterThanOrEqual(1.9);
  expect(total).toBeLessThanOrEqual(2.2);
  expect(alto / esc, 'la sección mide 1 + la suma de los tramos, en escenarios (home.css)').toBeCloseTo(1 + total, 2);
  expect(D / esc).toBeCloseTo(total, 1); // el recorrido real del sticky = la suma de los tramos, en escenarios
  expect(D / vh).toBeLessThanOrEqual(2.2);
  // Las transiciones siguen siendo lo más largo (~0,55 pantallas, ~9 px de scroll por fotograma) y la foto 2 se ve.
  for (const t of [T[1], T[3]]) { expect(t).toBeGreaterThanOrEqual(0.5); expect(t).toBeLessThanOrEqual(0.7); }
  expect(T[2]).toBeGreaterThanOrEqual(0.25);
  expect(Math.min(T[1], T[3])).toBeGreaterThan(Math.max(T[0], T[2], T[4]));
  // Las pausas de arriba y abajo cubren las costuras: T1 empieza con la de arriba ya fuera del escenario y T2 termina
  // (y la foto 3 al 10 % de su pausa, la prueba de las costuras) antes de que entre la de abajo.
  expect(T[0] * esc).toBeGreaterThanOrEqual(costura);
  expect(T[4] * 0.9 * esc).toBeGreaterThanOrEqual(costura);
  // Bajando de a poco se pasa por las cinco fases en orden, y dentro de T1 y T2 por casi todos los fotogramas.
  const { M } = await manifest(page);
  const fases = [], vistos = new Set();
  for (let pos = -0.05; pos <= total + 0.05; pos += 0.01) { // ~220 posiciones (cada 0,01: con transiciones de 0,55 pantallas, cada 0,02 se saltaba la mitad de los fotogramas de la muestra)
    await irPos(page, pos);
    const s = await estado(page);
    if (fases[fases.length - 1] !== s.fase) fases.push(s.fase);
    if (s.objetivo >= 0) vistos.add(s.objetivo);
  }
  expect(fases).toEqual(['foto1', 't1', 'foto2', 't2', 'foto3']);
  for (const [a, b] of [M.t1, M.t2]) {
    const n = [...vistos].filter((f) => f >= a && f <= b).length;
    expect(n / (b - a + 1)).toBeGreaterThan(0.6);
  }
});
