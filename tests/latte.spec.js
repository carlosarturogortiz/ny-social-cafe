import { test, expect } from '@playwright/test';
import { readFileSync, existsSync, statSync } from 'node:fs';

// Home: la historia del Latte Frío en la sección hook (NYWLatte, latte-autoplay.js).
// Un vídeo de ~7 s que arranca solo con el primer gesto de scroll: estados inicio → reproduciendo → final
// (section.dataset.estado). Escritorio y webkit usan latte-escritorio.mp4; móvil y tablets, latte-movil.mp4.

const catalogo = JSON.parse(readFileSync(new URL('./fixtures/catalogo.json', import.meta.url), 'utf8'));
const precioCO = (n) => '$' + n.toLocaleString('de-DE');
const latte = Object.fromEntries(catalogo['bebidas-frias.html']
  .filter(([n]) => /^Latte Frío \([PMG]\)$/.test(n))
  .map(([n, p]) => [n.match(/\(([PMG])\)/)[1], p]));

const ESCRITORIO = ['escritorio', 'webkit'];
const DURACION = 7.1; // la de index.html
const hook = (page) => page.locator('main > section.hook[data-section="hook"]');
const estado = (page) => page.evaluate(() => document.querySelector('.hook').dataset.estado);
const listo = (page) => page.evaluate(() => NYWMotion.ready);
const ir = (page, y) => page.evaluate((v) => (window.NYWMotion && NYWMotion.lenis ? NYWMotion.lenis.scrollTo(v, { immediate: true, force: true }) : window.scrollTo(0, v)), y);
const tab = (page, browserName) => page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
const inertPasos = (page) => page.locator('ol.latte-pasos > li').evaluateAll((l) => l.map((x) => x.inert));
const bloqueada = (page) => page.evaluate(() => document.documentElement.classList.contains('latte-bloqueo'));
const rueda = async (page, dy = 120) => {
  const { width, height } = page.viewportSize();
  await page.mouse.move(width / 2, height / 2);
  await page.mouse.wheel(0, dy);
};

// Cuenta los 'play' del vídeo (un solo disparo por gesto).
const contarPlay = (page) => page.addInitScript(() => {
  window.__plays = 0;
  document.addEventListener('DOMContentLoaded', () => document.querySelector('.latte-video').addEventListener('play', () => { window.__plays++; }));
});

async function enInicio(page, url = '/index.html') {
  await page.goto(url);
  await expect(hook(page)).toHaveAttribute('data-estado', 'inicio');
}

const errores = (page) => {
  const e = [];
  page.on('pageerror', (x) => e.push(x.message));
  page.on('console', (m) => { if (m.type() === 'error') e.push(m.text()); });
  return e;
};

/* ---------- Estructura y datos ---------- */

test('tres pasos en orden con el h1 en el 01', async ({ page }) => {
  await page.goto('/index.html');
  await expect(hook(page)).toHaveCount(1);
  expect(await hook(page).locator('.hook__stage > ol.latte-pasos > li').evaluateAll((l) => l.map((x) => x.dataset.paso))).toEqual(['1', '2', '3']);
  await expect(hook(page).locator('li[data-paso="1"] h1#hook-title')).toHaveCount(1);
  await expect(hook(page).locator('h1')).toHaveCount(1);
  await expect(page.locator('#hook-title')).toHaveText('Café estilo Nueva York en el centro de Manizales');
  await expect(page.locator('#hook-title em')).toHaveText('Nueva York');
  for (const n of ['2', '3']) await expect(hook(page).locator(`li[data-paso="${n}"] h2`)).toHaveCount(1);
  // El medio: póster K0, vídeo y K5 dentro de .hook__media; ya no hay lienzo ni secuencia.
  for (const sel of ['picture.latte-poster', 'video.latte-video', 'picture.latte-final']) {
    await expect(hook(page).locator(`.hook__stage > .hook__media > ${sel}`)).toHaveCount(1);
  }
  await expect(page.locator('canvas')).toHaveCount(0);
  // "Saltar animación" / "Ver de nuevo" es lo primero del hook en el orden del DOM.
  expect(await hook(page).locator('.hook__stage').evaluate((s) => s.firstElementChild.className)).toBe('latte-ctl');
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

test('presupuesto: MP4 ≤ 2,5 MB, pósters y sin restos de la secuencia', async ({}, info) => {
  test.skip(info.project.name !== 'escritorio', 'archivos en disco: basta con un proyecto');
  const SITIO = new URL('../ny-workcafe/', import.meta.url);
  for (const f of ['latte-escritorio.mp4', 'latte-movil.mp4']) {
    expect(statSync(new URL('assets/video/' + f, SITIO)).size, f).toBeLessThanOrEqual(2500000);
  }
  for (const f of ['latte-movil-poster.webp', 'latte-movil-final.webp']) expect(existsSync(new URL('assets/video/' + f, SITIO)), f).toBe(true);
  for (const n of [960, 1600, 1920]) for (const k of [0, 5]) expect(existsSync(new URL(`assets/img/latte/k${k}-${n}.webp`, SITIO))).toBe(true);
  // Fuera: la secuencia, su script y las imágenes verticales (todavía con pitillo en todos los fotogramas).
  expect(existsSync(new URL('assets/img/latte-seq/', SITIO))).toBe(false);
  expect(existsSync(new URL('assets/js/latte-sequence.js', SITIO))).toBe(false);
  expect(existsSync(new URL('assets/img/latte/k1-v-720.webp', SITIO))).toBe(false);
  const html = readFileSync(new URL('index.html', SITIO), 'utf8');
  // El póster de inicio (y su preload, el LCP) es K0 en escritorio y el primer fotograma del vídeo móvil en 8:7; K1 ya no se pide.
  expect(html).toMatch(/imagesrcset="assets\/img\/latte\/k0-960\.webp 960w/);
  expect(html).toMatch(/<img src="assets\/img\/latte\/k0-1600\.webp"/);
  expect(html).toMatch(/<link rel="preload" as="image" href="assets\/video\/latte-movil-poster\.webp"/);
  expect(html).not.toMatch(/latte\/k1-/);
  expect(html).toMatch(/data-src-escritorio="assets\/video\/latte-escritorio\.mp4"/);
  expect(html).toMatch(/data-src-movil="assets\/video\/latte-movil\.mp4"/);
  expect(html).toMatch(/<script src="assets\/js\/latte-autoplay\.js">/);
  expect(html).not.toMatch(/latte-sequence|latte-seq/);
});

/* ---------- Inicio y disparo (escritorio) ---------- */

test.describe('el primer gesto arranca el vídeo', () => {
  test.beforeEach(({}, info) => { test.skip(!ESCRITORIO.includes(info.project.name), 'escritorio y Safari; móvil y tablet táctil más abajo'); });

  test('inicio: K0 (la máquina) con el h1, sin bloqueo ni botón, y el vídeo ya pedido', async ({ page }) => {
    await contarPlay(page);
    await enInicio(page);
    await listo(page);
    await expect(page.locator('.latte-poster img')).toBeVisible();
    await expect.poll(() => page.locator('.latte-poster img').evaluate((i) => i.complete && i.currentSrc)).toMatch(/latte\/k0-\d+\.webp$/);
    await expect(page.locator('#hook-title')).toBeVisible();
    await expect(page.locator('li[data-paso="1"]')).toHaveAttribute('data-activo', '');
    expect(await inertPasos(page)).toEqual([false, true, true]);
    await expect(page.locator('.latte-ctl')).toBeHidden();
    // El vídeo es invisible hasta que suena (el póster es lo que se ve), la página no está bloqueada y no se reproduce nada solo.
    expect(await page.locator('.latte-video').evaluate((v) => +getComputedStyle(v).opacity)).toBe(0);
    expect(await bloqueada(page)).toBe(false);
    await page.waitForTimeout(1500);
    expect(await estado(page)).toBe('inicio');
    expect(await page.evaluate(() => window.__plays)).toBe(0);
    // Precios y CTA del cierre todavía no (ni se ven ni se enfocan).
    for (const t of ['P', 'M', 'G']) await expect(page.locator(`.latte-precios [data-talla="${t}"]`)).toBeHidden();
    await expect(page.locator('li[data-paso="3"] .acciones a').first()).toBeHidden();
  });

  test('un wheel no mueve la página y arranca el vídeo (reproduciendo, bloqueada)', async ({ page }) => {
    await contarPlay(page);
    await enInicio(page);
    await rueda(page);
    await expect(hook(page)).toHaveAttribute('data-estado', 'reproduciendo');
    expect(await page.evaluate(() => scrollY)).toBe(0);
    expect(await bloqueada(page)).toBe(true);
    await expect.poll(() => page.locator('.latte-video').evaluate((v) => !v.paused && v.currentTime > 0.05), { timeout: 5000 }).toBe(true);
    expect(await page.locator('.latte-video').evaluate((v) => +getComputedStyle(v).opacity)).toBe(1);
    await expect(page.getByRole('button', { name: 'Saltar animación' })).toBeVisible();
    expect(await page.evaluate(() => scrollY)).toBe(0);
    expect(await page.evaluate(() => window.__plays)).toBe(1);
    // Con Lenis (escritorio) también se para mientras dura.
    expect(await page.evaluate(() => document.documentElement.classList.contains('lenis-stopped') || !window.NYWMotion.lenis)).toBe(true);
  });

  test('los pasos 02 y 03 se activan por el tiempo del vídeo', async ({ page }) => {
    await enInicio(page);
    await rueda(page);
    const v = () => page.evaluate(() => ({ t: document.querySelector('.latte-video').currentTime, paso: document.querySelector('.hook').dataset.paso }));
    await expect.poll(async () => (await v()).paso, { timeout: 5000 }).toBe('2');
    let m = await v();
    expect(m.t).toBeGreaterThanOrEqual(1.9);
    expect(m.t).toBeLessThan(4.8);
    expect(await inertPasos(page)).toEqual([true, false, true]);
    await expect(page.locator('li[data-paso="2"] h2')).toBeVisible();
    await expect(page.locator('li[data-paso="1"]')).not.toHaveAttribute('data-activo', '');
    await expect.poll(async () => (await v()).paso, { timeout: 6000 }).toBe('3');
    m = await v();
    expect(m.t).toBeGreaterThanOrEqual(4.7);
    expect(await inertPasos(page)).toEqual([true, true, false]);
    await expect(page.locator('li[data-paso="3"] h2')).toBeVisible();
    // Mientras suena, precios y CTA todavía esperan al final.
    await expect(page.locator('li[data-paso="3"] .acciones')).toBeHidden();
  });

  test('al terminar: final con K5, precios y CTA, la página libre y el siguiente scroll baja', async ({ page }) => {
    const peticiones = [];
    page.on('request', (r) => peticiones.push(new URL(r.url()).origin));
    await enInicio(page);
    await rueda(page);
    await expect(hook(page)).toHaveAttribute('data-estado', 'final', { timeout: (DURACION + 3) * 1000 });
    expect(await bloqueada(page)).toBe(false);
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await expect.poll(() => page.locator('.latte-final img').evaluate((i) => i.complete && i.currentSrc)).toMatch(/latte\/k5-\d+\.webp$/);
    await expect.poll(() => page.locator('.latte-final').evaluate((f) => +getComputedStyle(f).opacity), { timeout: 3000 }).toBe(1);
    for (const t of ['P', 'M', 'G']) await expect(page.locator(`.latte-precios [data-talla="${t}"] .precio`)).toBeVisible();
    await expect(page.locator('li[data-paso="3"] .acciones a').first()).toBeVisible();
    await expect(page.locator('li[data-paso="3"] .acciones a').first()).toHaveText(/Ver la carta/);
    expect(await page.locator('.latte-video').evaluate((v) => v.paused)).toBe(true);
    // "Ver de nuevo" sustituye a "Saltar animación"; el siguiente scroll baja de verdad.
    await expect(page.getByRole('button', { name: 'Ver de nuevo' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Saltar animación' })).toHaveCount(0);
    await rueda(page, 600);
    await expect.poll(() => page.evaluate(() => scrollY), { timeout: 5000 }).toBeGreaterThan(50);
    expect(await estado(page)).toBe('final');
    // Todo local: ni una petición a otro origen.
    expect(peticiones.filter((o) => o !== new URL(page.url()).origin)).toEqual([]);
  });

  test('segundo gesto, Esc o "Saltar animación" llevan al final al instante', async ({ page }) => {
    for (const via of ['rueda', 'esc', 'boton']) {
      await enInicio(page);
      await rueda(page);
      await expect(hook(page)).toHaveAttribute('data-estado', 'reproduciendo');
      await page.waitForTimeout(400); // la inercia del primero ya pasó: lo que venga es otro gesto
      if (via === 'rueda') await page.mouse.wheel(0, 120);
      if (via === 'esc') await page.keyboard.press('Escape');
      if (via === 'boton') await page.getByRole('button', { name: 'Saltar animación' }).click();
      await expect(hook(page), via).toHaveAttribute('data-estado', 'final', { timeout: 1500 });
      expect(await bloqueada(page), via).toBe(false);
      expect(await page.evaluate(() => scrollY), via).toBe(0);
      expect(await page.evaluate(() => document.querySelector('.latte-video').currentTime), via).toBeLessThan(2);
      await expect(page.locator('li[data-paso="3"] .acciones a').first(), via).toBeVisible();
      for (const t of ['P', 'M', 'G']) await expect(page.locator(`.latte-precios [data-talla="${t}"]`), via).toBeVisible();
    }
  });

  test('"Ver de nuevo" reproduce otra vez; volver arriba no la repite sola', async ({ page }) => {
    await contarPlay(page);
    await enInicio(page);
    await rueda(page);
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: 'Saltar animación' }).click();
    await expect(hook(page)).toHaveAttribute('data-estado', 'final');
    // Bajar y volver a subir no la repite (ni con una rueda más arriba del todo).
    await ir(page, 1200);
    await page.waitForTimeout(300);
    await ir(page, 0);
    await page.waitForTimeout(600);
    await rueda(page);
    await page.waitForTimeout(600);
    expect(await estado(page)).toBe('final');
    expect(await page.evaluate(() => window.__plays)).toBe(1);
    // Solo el botón la repite: vuelve arriba, bloquea y suena desde el principio.
    await ir(page, 900);
    await page.getByRole('button', { name: 'Ver de nuevo' }).evaluate((b) => b.click());
    await expect(hook(page)).toHaveAttribute('data-estado', 'reproduciendo');
    expect(await bloqueada(page)).toBe(true);
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await expect.poll(() => page.locator('.latte-video').evaluate((v) => !v.paused && v.currentTime > 0.05 && v.currentTime < 2), { timeout: 5000 }).toBe(true);
    expect(await page.evaluate(() => window.__plays)).toBe(2);
    await expect(page.locator('li[data-paso="1"]')).toHaveAttribute('data-activo', '');
    await expect(page.locator('.latte-final')).toHaveCSS('opacity', '0');
    await expect(hook(page)).toHaveAttribute('data-estado', 'final', { timeout: (DURACION + 3) * 1000 });
    expect(await bloqueada(page)).toBe(false);
  });

  test('no dispara hacia arriba, con un cajón abierto ni con una tecla en un campo o botón', async ({ page, browserName }) => {
    await enInicio(page);
    await rueda(page, -120);
    await page.waitForTimeout(300);
    expect(await estado(page)).toBe('inicio');
    // Con el carrito abierto, la rueda es del cajón.
    await page.evaluate(() => NYWCart.openDrawer());
    await rueda(page);
    await page.waitForTimeout(300);
    expect(await estado(page)).toBe('inicio');
    await page.evaluate(() => NYWCart.closeDrawer());
    // Espacio con el foco en un botón lo pulsa: no arranca nada.
    await page.locator('#cart-nav-btn').evaluate((b) => b.focus({ preventScroll: true }));
    await page.keyboard.press('Space');
    await page.waitForTimeout(300);
    expect(await estado(page)).toBe('inicio');
    await page.evaluate(() => NYWCart.closeDrawer());
    await page.evaluate(() => document.activeElement.blur());
    expect(browserName).toBeTruthy();
    await page.keyboard.press('ArrowDown');
    await expect(hook(page)).toHaveAttribute('data-estado', 'reproduciendo');
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });
});

/* ---------- Review Focus 1–5 ---------- */

test.describe('revisión: inercia, vídeo lento, teclado, hash o posición restaurada, pestaña oculta', () => {
  test.beforeEach(({}, info) => { test.skip(!ESCRITORIO.includes(info.project.name), 'escritorio y Safari'); });

  test('inercia o fling: un solo disparo y scrollY no cambia mientras suena', async ({ page }) => {
    await contarPlay(page);
    await enInicio(page);
    await page.mouse.move(700, 450);
    // Una cola de rueda como la de un trackpad: 80 eventos seguidos (sin pausas largas: bajo carga una espera real de 16 ms ya parte la cola) con deltas que decaen.
    const ys = [];
    for (let i = 0; i < 80; i++) {
      await page.mouse.wheel(0, Math.max(2, 90 * Math.exp(-i / 18)));
      if (i % 10 === 0) ys.push(await page.evaluate(() => scrollY));
    }
    expect(ys.every((y) => y === 0)).toBe(true);
    // La cola entera es un gesto: arrancó una vez, no saltó al final y la página sigue en 0.
    expect(await estado(page)).toBe('reproduciendo');
    expect(await page.evaluate(() => window.__plays)).toBe(1);
    expect(await page.evaluate(() => scrollY)).toBe(0);
    // Tras un silencio, un gesto nuevo sí salta.
    await page.waitForTimeout(350);
    await page.mouse.wheel(0, 120);
    await expect(hook(page)).toHaveAttribute('data-estado', 'final', { timeout: 1500 });
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });

  test('vídeo lento: se ve el póster, arranca al llegar y el bloqueo no pasa de duración + 1 s', async ({ page }) => {
    // El MP4 tarda 3 s en responder.
    await page.route('**/latte-escritorio.mp4', async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue().catch(() => {}); });
    await page.goto('/index.html');
    await expect(hook(page)).toHaveAttribute('data-estado', 'inicio');
    await page.evaluate(() => document.readyState === 'complete' || new Promise((r) => addEventListener('load', r)));
    await rueda(page);
    await expect(hook(page)).toHaveAttribute('data-estado', 'reproduciendo');
    const t0 = Date.now(); // desde que pasa a reproduciendo
    expect(await bloqueada(page)).toBe(true);
    // Mientras llega: el póster K0 a la vista y el vídeo sin pintar.
    await page.waitForTimeout(600);
    expect(await page.locator('.latte-video').evaluate((v) => ({ op: +getComputedStyle(v).opacity, t: v.currentTime }))).toEqual({ op: 0, t: 0 });
    await expect(page.locator('.latte-poster img')).toBeVisible();
    // Cuando llega, suena desde el principio.
    await expect.poll(() => page.locator('.latte-video').evaluate((v) => !v.paused && v.currentTime > 0), { timeout: 7000 }).toBe(true);
    await expect(hook(page)).toHaveAttribute('data-estado', 'final', { timeout: (DURACION + 3) * 1000 });
    expect(Date.now() - t0).toBeLessThanOrEqual((DURACION + 1) * 1000 + 900);
    expect(await bloqueada(page)).toBe(false);
  });

  test('iOS / ahorro de datos: el vídeo solo carga tras play(), que se llama dentro del gesto, sin esperar canplay', async ({ page }) => {
    // El MP4 no se entrega hasta que la página llama a play() (como Safari iOS con el vídeo sin cargar).
    let soltar; const llamado = new Promise((r) => { soltar = r; });
    await page.exposeFunction('__playLlamado', () => soltar());
    await page.addInitScript(() => {
      const orig = HTMLMediaElement.prototype.play;
      window.__playInfo = null;
      HTMLMediaElement.prototype.play = function () {
        if (!window.__playInfo) window.__playInfo = { ready: this.readyState, gesto: !!window.__enGesto };
        window.__playLlamado();
        return orig.apply(this, arguments);
      };
      for (const ev of ['wheel']) addEventListener(ev, () => { window.__enGesto = true; queueMicrotask(() => {}); setTimeout(() => { window.__enGesto = false; }, 0); }, true);
    });
    await page.route('**/latte-escritorio.mp4', async (route) => { await llamado; await route.continue().catch(() => {}); });
    await page.goto('/index.html');
    await expect(hook(page)).toHaveAttribute('data-estado', 'inicio');
    await page.evaluate(() => document.readyState === 'complete' || new Promise((r) => addEventListener('load', r)));
    await rueda(page);
    await expect(hook(page)).toHaveAttribute('data-estado', 'reproduciendo');
    // play() llamado ya con el vídeo sin datos (readyState < 3) y dentro del manejador del gesto.
    await expect.poll(() => page.evaluate(() => window.__playInfo), { timeout: 1500 }).not.toBeNull();
    const info = await page.evaluate(() => window.__playInfo);
    expect(info.ready).toBeLessThan(3);
    expect(info.gesto).toBe(true);
    // Y entonces sí carga y suena desde el principio, sin agotar el tope.
    await expect.poll(() => page.locator('.latte-video').evaluate((v) => !v.paused && v.currentTime > 0.3), { timeout: 5000 }).toBe(true);
    expect(await estado(page)).toBe('reproduciendo');
    await expect(hook(page)).toHaveAttribute('data-estado', 'final', { timeout: (DURACION + 3) * 1000 });
  });

  test('el foco de teclado no cae al body cuando el paso 1 pasa a inert', async ({ page }) => {
    await enInicio(page);
    await page.evaluate(() => NYWMotion.ready);
    await page.locator('li[data-paso="1"] a.btn').focus();
    await rueda(page);
    await expect(hook(page)).toHaveAttribute('data-estado', 'reproduciendo');
    await page.waitForFunction(() => document.querySelector('.latte-video').currentTime > 2.3 || document.querySelector('.hook').dataset.estado === 'final', null, { timeout: 8000 });
    const foco = await page.evaluate(() => ({ body: document.activeElement === document.body, inerte: !!document.activeElement.closest('[inert]') }));
    expect(foco).toEqual({ body: false, inerte: false });
  });

  test('vídeo que no llega nunca: a los duración + 1 s pasa a final y libera', async ({ page }) => {
    await page.route('**/latte-escritorio.mp4', async (route) => { await new Promise((r) => setTimeout(r, 15000)); await route.abort().catch(() => {}); });
    await page.goto('/index.html');
    await expect(hook(page)).toHaveAttribute('data-estado', 'inicio');
    await page.evaluate(() => document.readyState === 'complete' || new Promise((r) => addEventListener('load', r)));
    await rueda(page);
    const t0 = Date.now();
    await expect(hook(page)).toHaveAttribute('data-estado', 'reproduciendo');
    await expect(hook(page)).toHaveAttribute('data-estado', 'final', { timeout: (DURACION + 3) * 1000 });
    const dt = Date.now() - t0;
    expect(dt).toBeGreaterThanOrEqual((DURACION + 1) * 1000 - 300);
    expect(dt).toBeLessThanOrEqual((DURACION + 1) * 1000 + 900);
    expect(await bloqueada(page)).toBe(false);
    await expect(page.locator('li[data-paso="3"] .acciones a').first()).toBeVisible();
  });

  test('teclado: Tab no se atrapa y "Saltar animación" es alcanzable y funciona', async ({ page, browserName }) => {
    await enInicio(page);
    await listo(page);
    // Desde el último control del header, la primera parada del hook es "Saltar animación"… cuando suena.
    await page.locator('#cart-nav-btn').evaluate((b) => b.focus({ preventScroll: true }));
    await page.evaluate(() => NYWLatte.estado());
    await rueda(page);
    await expect(hook(page)).toHaveAttribute('data-estado', 'reproduciendo');
    await page.locator('#cart-nav-btn').evaluate((b) => b.focus({ preventScroll: true }));
    await tab(page, browserName);
    await expect(page.getByRole('button', { name: 'Saltar animación' })).toBeFocused();
    // Enter lo activa: final, y el foco se queda en el mismo botón (ahora "Ver de nuevo"), no se pierde.
    await page.keyboard.press('Enter');
    await expect(hook(page)).toHaveAttribute('data-estado', 'final');
    await expect(page.getByRole('button', { name: 'Ver de nuevo' })).toBeFocused();
    expect(await bloqueada(page)).toBe(false);
    // Tab sigue de largo: primero los CTA del cierre y luego el resto de la página.
    await tab(page, browserName);
    await expect(page.locator('li[data-paso="3"] .acciones a').first()).toBeFocused();
  });

  test('teclado: Tab durante la reproducción no atrapa; salir del hook libera la página', async ({ page, browserName }) => {
    await enInicio(page);
    await page.keyboard.press('Space');
    await expect(hook(page)).toHaveAttribute('data-estado', 'reproduciendo');
    expect(await page.evaluate(() => scrollY)).toBe(0);
    // Varias paradas seguidas: el foco avanza siempre a otro elemento (nunca queda en el mismo) y no hay error.
    const vistos = new Set();
    for (let i = 0; i < 12; i++) {
      await tab(page, browserName);
      vistos.add(await page.evaluate(() => document.activeElement.outerHTML.slice(0, 80)));
    }
    expect(vistos.size).toBeGreaterThan(4);
    // Y la página no se quedó bloqueada: o ya liberó (el foco salió del hook y la página se movió), o expira sola.
    await expect(hook(page)).toHaveAttribute('data-estado', 'final', { timeout: (DURACION + 3) * 1000 });
    expect(await bloqueada(page)).toBe(false);
  });

  test('con un # en la dirección no se dispara: directo al final, sin bloqueo', async ({ page }) => {
    await contarPlay(page);
    await page.goto('/index.html#carta');
    await expect(hook(page)).toHaveAttribute('data-estado', 'final');
    expect(await bloqueada(page)).toBe(false);
    await ir(page, 0);
    await page.waitForTimeout(300);
    await rueda(page);
    await page.waitForTimeout(500);
    expect(await estado(page)).toBe('final');
    expect(await page.evaluate(() => window.__plays)).toBe(0);
    // Un hash que no existe tampoco la dispara.
    await page.goto('/index.html#no-existe');
    await expect(hook(page)).toHaveAttribute('data-estado', 'final');
  });

  test('con la posición de scroll restaurada no se dispara', async ({ page }) => {
    await contarPlay(page);
    await enInicio(page);
    await page.evaluate(() => window.scrollTo(0, 1400)); // quien cambia la posición ya no es la historia
    await expect(hook(page)).toHaveAttribute('data-estado', 'final');
    await page.waitForTimeout(600); // el navegador guarda la posición un instante después de moverla
    await page.reload();
    await expect(hook(page)).toHaveAttribute('data-estado', 'final');
    expect(await bloqueada(page)).toBe(false);
    await ir(page, 0);
    await page.waitForTimeout(300);
    await rueda(page);
    await page.waitForTimeout(500);
    expect(await estado(page)).toBe('final');
    expect(await page.evaluate(() => window.__plays)).toBe(0);
  });

  test('si la pestaña se oculta mientras suena, pasa a final', async ({ page }) => {
    await enInicio(page);
    await rueda(page);
    await expect(hook(page)).toHaveAttribute('data-estado', 'reproduciendo');
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(hook(page)).toHaveAttribute('data-estado', 'final', { timeout: 1000 });
    expect(await bloqueada(page)).toBe(false);
  });

  test('un vídeo que falla (404) deja el final sin bloqueo y sin "Ver de nuevo"', async ({ page }) => {
    await page.route('**/latte-escritorio.mp4', (r) => r.fulfill({ status: 404, body: '' }));
    await page.goto('/index.html');
    await expect(hook(page)).toHaveAttribute('data-estado', 'final', { timeout: 8000 });
    expect(await bloqueada(page)).toBe(false);
    await rueda(page, 600);
    await expect.poll(() => page.evaluate(() => scrollY), { timeout: 5000 }).toBeGreaterThan(50);
    await ir(page, 0);
    await expect(page.locator('.latte-final')).toHaveCSS('opacity', '1');
    for (const t of ['P', 'M', 'G']) await expect(page.locator(`.latte-precios [data-talla="${t}"]`)).toBeVisible();
    await expect(page.locator('.latte-ctl')).toBeHidden();
  });
});

/* ---------- Reduced motion y sin JS ---------- */

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('reduced motion: final estático sin bloqueo ni vídeo (K5, tres textos, precios)', async ({ page }) => {
    const pedidos = [];
    page.on('request', (r) => pedidos.push(r.url()));
    await page.goto('/index.html');
    await listo(page);
    await expect(hook(page)).toHaveAttribute('data-estado', 'final');
    // Se ve K5 (el póster también lo es con reduced motion, pero la maqueta estática muestra la imagen del final).
    const img = page.locator('.latte-final img');
    await expect(img).toBeVisible();
    await expect.poll(() => img.evaluate((i) => i.complete && i.currentSrc)).toMatch(/(latte\/k5-\d+|latte-movil-final)\.webp$/);
    await expect(page.locator('.latte-poster')).toBeHidden();
    await expect(page.locator('video.latte-video')).toBeHidden();
    await expect(page.locator('.latte-ctl')).toBeHidden();
    expect(await bloqueada(page)).toBe(false);
    for (const n of ['1', '2', '3']) {
      const li = page.locator(`li[data-paso="${n}"]`);
      await li.scrollIntoViewIfNeeded();
      await expect(li.locator('h1, h2')).toBeVisible();
      expect(await li.evaluate((x) => x.inert)).toBe(false);
    }
    for (const t of ['P', 'M', 'G']) await expect(page.locator(`.latte-precios [data-talla="${t}"]`)).toBeVisible();
    await expect(page.locator('li[data-paso="3"] .acciones a').first()).toBeVisible();
    // Un wheel arriba del todo no hace nada y no se pide ningún vídeo.
    await page.evaluate(() => window.scrollTo(0, 0));
    await rueda(page);
    await page.waitForTimeout(500);
    expect(await estado(page)).toBe('final');
    expect(pedidos.filter((u) => /\.mp4$/.test(u))).toEqual([]);
  });
});

test.describe('sin JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('sin JS: el final estático (K5, tres textos apilados, precios y CTA)', async ({ page }) => {
    await page.goto('/index.html');
    await expect(page.locator('.latte-final img')).toBeVisible();
    await expect.poll(() => page.locator('.latte-final img').evaluate((i) => i.complete && i.naturalWidth > 0 && i.currentSrc)).toMatch(/(latte\/k5-\d+|latte-movil-final)\.webp$/);
    await expect(page.locator('.latte-poster')).toBeHidden();
    await expect(page.locator('video.latte-video')).toBeHidden();
    await expect(page.locator('.latte-ctl')).toBeHidden();
    for (const n of ['1', '2', '3']) await expect(page.locator(`li[data-paso="${n}"]`).locator('h1, h2')).toBeVisible();
    for (const t of ['P', 'M', 'G']) await expect(page.locator(`.latte-precios [data-talla="${t}"] .precio`)).toBeVisible();
    await expect(page.locator('li[data-paso="3"] .acciones a').first()).toBeVisible();
    expect(await inertPasos(page)).toEqual([false, false, false]);
  });
});

/* ---------- Móvil y tablets táctiles: el mismo flujo con latte-movil.mp4 ---------- */

// Un dedo que sube desde (x, y0) hasta y1 con CDP (eventos táctiles reales).
async function dedo(cdp, y0, y1, { x = 200, pasos = 8, soltar = true } = {}) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
  for (let i = 1; i <= pasos; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + ((y1 - y0) * i) / pasos }] });
  }
  if (soltar) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function flujoTactil(page, info) {
  const mp4 = [];
  page.on('request', (r) => { if (/\.mp4$/.test(r.url())) mp4.push(r.url().split('/').pop()); });
  const cdp = await page.context().newCDPSession(page);
  await enInicio(page);
  await listo(page);
  expect(await page.evaluate(() => NYWMotion.mode)).toBe('mobile');
  await expect.poll(() => page.locator('.latte-video').evaluate((v) => v.readyState >= 3), { timeout: 8000 }).toBe(true);
  await expect(page.locator('.latte-poster img')).toBeVisible();
  await expect.poll(() => page.locator('.latte-poster img').evaluate((i) => i.complete && i.currentSrc)).toMatch(/latte-movil-poster\.webp$/);
  // Solo el MP4 8:7 (nunca el de escritorio).
  expect([...new Set(mp4)]).toEqual(['latte-movil.mp4']);
  // Un dedo que sube arranca el vídeo y no mueve la página (con una pausa antes del umbral no pasa nada: <10 px).
  await dedo(cdp, 600, 596);
  expect(await estado(page)).toBe('inicio');
  await dedo(cdp, 600, 420, { soltar: false });
  await expect(hook(page)).toHaveAttribute('data-estado', 'reproduciendo');
  expect(await page.evaluate(() => scrollY)).toBe(0);
  expect(await bloqueada(page)).toBe(true);
  await expect(page.getByRole('button', { name: 'Saltar animación' })).toBeVisible();
  await expect.poll(() => page.locator('.latte-video').evaluate((v) => !v.paused && v.currentTime > 0.05), { timeout: 5000 }).toBe(true);
  // Sin bucle y sin botón de pausa (la reproducción dura ≤ 7,1 s y la inicia la persona).
  expect(await page.locator('.latte-video').evaluate((v) => v.loop)).toBe(false);
  await expect(page.locator('.latte-pausa')).toHaveCount(0);
  // Un dedo que sigue arrastrando (el mismo gesto) no salta; otro gesto, sí.
  for (let y = 410; y >= 300; y -= 22) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y }] });
  expect(await estado(page)).toBe('reproduciendo');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(() => page.locator('.latte-video').evaluate((v) => v.currentTime), { timeout: 4000 }).toBeGreaterThan(1.5);
  await dedo(cdp, 600, 400);
  await expect(hook(page)).toHaveAttribute('data-estado', 'final', { timeout: 1500 });
  expect(await bloqueada(page)).toBe(false);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  for (const t of ['P', 'M', 'G']) await expect(page.locator(`.latte-precios [data-talla="${t}"]`)).toBeVisible();
  await expect(page.locator('li[data-paso="3"] .acciones a').first()).toBeVisible();
  await expect.poll(() => page.locator('.latte-final img').evaluate((i) => i.complete && i.currentSrc)).toMatch(/latte-movil-final\.webp$/);
  // El siguiente dedo ya desplaza la página.
  await dedo(cdp, 700, 300);
  await expect.poll(() => page.evaluate(() => scrollY), { timeout: 4000 }).toBeGreaterThan(50);
  expect([...new Set(mp4)]).toEqual(['latte-movil.mp4']);
}

test('móvil (390): dedo arriba arranca latte-movil.mp4, un segundo gesto salta y la página sigue', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'se comprueba a 390 px');
  await flujoTactil(page, info);
});

test.describe('tablet táctil', () => {
  test.use({ hasTouch: true });
  test('tablet táctil: el mismo flujo con el MP4 8:7', async ({ page }, info) => {
    test.skip(info.project.name !== 'tablet', 'la tablet táctil se emula sobre el proyecto tablet (820 px)');
    await flujoTactil(page, info);
  });
});

test('móvil: también arranca con la rueda y con el final nada de pausa; el escritorio no baja su MP4', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'se comprueba a 390 px');
  const mp4 = [];
  page.on('request', (r) => { if (/\.mp4$/.test(r.url())) mp4.push(r.url().split('/').pop()); });
  await enInicio(page);
  await rueda(page);
  await expect(hook(page)).toHaveAttribute('data-estado', 'reproduciendo');
  await expect(hook(page)).toHaveAttribute('data-estado', 'final', { timeout: (DURACION + 3) * 1000 });
  expect([...new Set(mp4)]).toEqual(['latte-movil.mp4']);
});

test('escritorio: pide latte-escritorio.mp4 y nunca el vídeo móvil', async ({ page }, info) => {
  test.skip(!ESCRITORIO.includes(info.project.name), 'escritorio y Safari');
  const mp4 = [];
  page.on('request', (r) => { if (/\.mp4$/.test(r.url())) mp4.push(r.url().split('/').pop()); });
  await enInicio(page);
  await rueda(page);
  await expect(hook(page)).toHaveAttribute('data-estado', 'final', { timeout: (DURACION + 3) * 1000 });
  expect([...new Set(mp4)]).toEqual(['latte-escritorio.mp4']); // Safari parte el vídeo en varias peticiones de rango
});

test('pantalla en vertical con ratón (tablet 820 × 1180): el vídeo 8:7 y los pasos bajo el medio, de uno en uno', async ({ page }, info) => {
  test.skip(info.project.name !== 'tablet', 'tablet sin táctil: modo full pero en vertical');
  const mp4 = [];
  page.on('request', (r) => { if (/\.mp4$/.test(r.url())) mp4.push(r.url().split('/').pop()); });
  await enInicio(page);
  await rueda(page);
  await expect(hook(page)).toHaveAttribute('data-estado', 'reproduciendo');
  await expect(hook(page)).toHaveAttribute('data-paso', '2', { timeout: 5000 });
  const r = await page.evaluate(() => {
    const m = document.querySelector('.hook__media').getBoundingClientRect();
    const p = document.querySelector('li[data-paso="2"]').getBoundingClientRect();
    return { mediaAbajo: Math.round(m.bottom), pasoArriba: Math.round(p.top) };
  });
  expect(r.pasoArriba).toBeGreaterThanOrEqual(r.mediaAbajo - 1); // el texto no va sobre el vídeo
  await expect(hook(page)).toHaveAttribute('data-estado', 'final', { timeout: (DURACION + 3) * 1000 });
  expect([...new Set(mp4)]).toEqual(['latte-movil.mp4']);
  for (const t of ['P', 'M', 'G']) await expect(page.locator(`.latte-precios [data-talla="${t}"]`)).toBeVisible();
});

// Pantallas táctiles apaisadas: maqueta de móvil, el medio entero (contain) y "Saltar" al alcance.
for (const [ancho, alto] of [[1180, 820], [1024, 768], [844, 390]]) {
  test.describe(`táctil apaisado ${ancho}×${alto}`, () => {
    test.use({ viewport: { width: ancho, height: alto }, hasTouch: true, isMobile: true });
    test(`hook a ${ancho}×${alto}: botón pulsable, texto fuera del vídeo y vídeo entero`, async ({ page }, info) => {
      test.skip(info.project.name !== 'escritorio', 'se emula sobre el proyecto escritorio');
      await enInicio(page);
      await listo(page);
      expect(await page.evaluate(() => NYWMotion.mode)).toBe('mobile');
      await rueda(page);
      await expect(hook(page)).toHaveAttribute('data-estado', 'reproduciendo');
      const ctl = page.getByRole('button', { name: 'Saltar animación' });
      await expect(ctl).toBeVisible();
      const r = await page.evaluate(() => {
        const box = (e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
        const p = document.querySelector('.latte-ctl');
        const c = box(p);
        const el = document.elementFromPoint(c.x + c.w / 2, c.y + c.h / 2);
        const v = document.querySelector('.latte-video');
        const vb = box(v);
        const choca = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        const textos = [...document.querySelectorAll('.hook .paso[data-activo] .paso__texto > *')]
          .map((t) => [t.className || t.tagName, box(t)]).filter(([, b]) => b.w > 0 && b.h > 0);
        return {
          golpe: el && (el === p || p.contains(el)),
          choques: textos.filter(([, b]) => choca(b, vb)).map(([n]) => n),
          ajuste: getComputedStyle(v).objectFit,
          alto: vb.h,
          dentro: c.x >= 0 && c.x + c.w <= innerWidth && c.y >= 0 && c.y + c.h <= innerHeight,
          overflow: document.documentElement.scrollWidth - innerWidth,
        };
      });
      expect(r.golpe).toBe(true);
      expect(r.choques).toEqual([]);
      expect(r.ajuste).toBe('contain');
      expect(r.alto).toBeGreaterThan(200);
      expect(r.dentro).toBe(true);
      expect(r.overflow).toBeLessThanOrEqual(0);
      await ctl.click();
      await expect(hook(page)).toHaveAttribute('data-estado', 'final');
    });
  });
}

/* ---------- Teléfonos bajos (375 × 667): el final cabe sin hacer scroll ---------- */

test.describe('teléfono bajo 375×667', () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });
  test('final: título, precios y los dos CTA dentro de la pantalla; el botón no tapa texto ni vasos', async ({ page }, info) => {
    test.skip(info.project.name !== 'movil', 'se emula sobre el proyecto movil');
    await enInicio(page);
    await rueda(page);
    await expect(hook(page)).toHaveAttribute('data-estado', 'reproduciendo');
    // El botón comparte fila con el número del paso: no pisa las líneas del paso activo (en cada paso).
    const choca = () => page.evaluate(() => {
      const c = document.querySelector('.latte-ctl').getBoundingClientRect();
      const li = document.querySelector('.paso[data-activo]');
      const out = [];
      for (const e of li.querySelectorAll('.paso__texto *')) {
        if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
        const r = document.createRange();
        r.selectNodeContents(e);
        for (const q of r.getClientRects()) if (q.width > 1 && q.left < c.right && q.right > c.left && q.top < c.bottom && q.bottom > c.top) out.push(e.tagName);
      }
      const m = document.querySelector('.hook__media').getBoundingClientRect();
      return { texto: out, sobreElVideo: c.top < m.bottom - 1 };
    });
    for (const p of ['1', '2', '3']) {
      await expect(hook(page)).toHaveAttribute('data-paso', p, { timeout: 6000 });
      expect(await choca(), 'paso ' + p).toEqual({ texto: [], sobreElVideo: false });
    }
    await expect(hook(page)).toHaveAttribute('data-estado', 'final', { timeout: (DURACION + 3) * 1000 });
    await expect(page.locator('li[data-paso="3"] .acciones')).toBeVisible();
    await page.waitForTimeout(800);
    const r = await page.evaluate(() => {
      const caja = (e) => { const b = e.getBoundingClientRect(); return { t: b.top, b: b.bottom, l: b.left, r: b.right }; };
      const li = document.querySelector('li[data-paso="3"]');
      return {
        ih: innerHeight, iw: innerWidth, scrollY,
        cajas: Object.fromEntries([['titulo', 'h2'], ['precios', '.latte-precios'], ...[...li.querySelectorAll('.acciones a')].map((a, i) => ['cta' + i, a])]
          .map(([n, s]) => [n, caja(typeof s === 'string' ? li.querySelector(s) : s)])),
        n: li.querySelectorAll('.acciones a').length,
        ctl: caja(document.querySelector('.latte-ctl')),
      };
    });
    expect(r.scrollY).toBe(0);
    expect(r.n).toBe(2);
    for (const [n, c] of Object.entries(r.cajas)) {
      expect(c.t, n).toBeGreaterThanOrEqual(0);
      expect(c.b, n).toBeLessThanOrEqual(r.ih);
      expect(c.r, n).toBeLessThanOrEqual(r.iw);
    }
  });
});

/* ---------- Cambio de formato ---------- */

test('girar la pantalla mientras suena: salta al final y el vídeo cambia de formato', async ({ page }, info) => {
  test.skip(!ESCRITORIO.includes(info.project.name), 'escritorio y Safari');
  const e = errores(page);
  await enInicio(page);
  await expect.poll(() => page.locator('.latte-video').evaluate((v) => v.currentSrc)).toMatch(/latte-escritorio\.mp4$/);
  await rueda(page);
  await expect(hook(page)).toHaveAttribute('data-estado', 'reproduciendo');
  await page.setViewportSize({ width: 900, height: 1300 });
  await expect(hook(page)).toHaveAttribute('data-estado', 'final');
  await expect.poll(() => page.locator('.latte-video').evaluate((v) => v.currentSrc)).toMatch(/latte-movil\.mp4$/);
  expect(await bloqueada(page)).toBe(false);
  for (const t of ['P', 'M', 'G']) await expect(page.locator(`.latte-precios [data-talla="${t}"]`)).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(() => page.locator('.latte-video').evaluate((v) => v.currentSrc)).toMatch(/latte-escritorio\.mp4$/);
  expect(e.filter((x) => !/Failed to load resource|net::/i.test(x))).toEqual([]);
});

/* ---------- Contraste, alineación y maqueta (escritorio) ---------- */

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
  await tab(page, browserName);
  await tab(page, browserName);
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

// Final en pantallas apaisadas de 1024 a 1440: ni el texto, ni los CTA, ni los precios pisan un vaso o un
// pitillo de K5, y los precios quedan por encima del indicador 01·02·03.
// Cajas medidas a mano sobre k5-1600.webp (fracciones del fotograma 16:9: izquierda, arriba, derecha, abajo).
const VASOS_K5 = {
  'vaso P': [0.164, 0.41, 0.318, 0.79], 'pitillo P': [0.31, 0.235, 0.345, 0.45],
  'vaso M': [0.397, 0.358, 0.57, 0.79], 'pitillo M': [0.556, 0.16, 0.595, 0.37],
  'vaso G': [0.648, 0.31, 0.848, 0.79], 'pitillo G': [0.82, 0.08, 0.868, 0.31],
};
for (const [ancho, alto] of [[1024, 768], [1180, 820], [1280, 800], [1440, 900]]) {
  test(`final a ${ancho}×${alto}: CTA y precios no pisan los vasos ni el indicador`, async ({ page }, info) => {
    test.skip(!ESCRITORIO.includes(info.project.name), 'solo la maqueta con ratón');
    await page.setViewportSize({ width: ancho, height: alto });
    await enInicio(page);
    await listo(page);
    await page.evaluate(() => NYWLatte.saltar());
    await expect(hook(page)).toHaveAttribute('data-estado', 'final');
    await expect(page.locator('li[data-paso="3"] > .acciones')).toBeVisible();
    await expect(page.locator('.latte-final')).toHaveCSS('opacity', '1', { timeout: 3000 });
    await page.waitForTimeout(800); // fin de las transiciones del texto
    const r = await page.evaluate((vasos) => {
      const h = document.querySelector('.hook');
      const st = document.querySelector('.hook__stage').getBoundingClientRect();
      const v = (n) => parseFloat(h.style.getPropertyValue(n));
      const m = { x: st.left + v('--marco-x'), y: st.top + v('--marco-y'), w: v('--marco-w'), h: v('--marco-h') };
      const caja = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
      const corta = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
      const cajasVasos = Object.entries(vasos).map(([n, [l, t, rr, b]]) => [n, { l: m.x + l * m.w, t: m.y + t * m.h, r: m.x + rr * m.w, b: m.y + b * m.h }]);
      const li = document.querySelector('li[data-paso="3"]');
      // Las líneas de texto reales (no la caja del bloque, más ancha que sus frases).
      const lineas = (el) => {
        const out = [];
        for (const e of [el, ...el.querySelectorAll('*')].filter((x) => [...x.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))) {
          const r = document.createRange();
          r.selectNodeContents(e);
          for (const q of r.getClientRects()) if (q.width > 1) out.push({ l: q.left, t: q.top, r: q.right, b: q.bottom });
        }
        return out;
      };
      const textos = [...lineas(li.querySelector('.paso__texto')).map((c) => ['texto', c]), ['CTA', caja(li.querySelector('.acciones'))],
        ['botón', caja(document.querySelector('.latte-ctl'))],
        ...[...li.querySelectorAll('.latte-precios li')].map((e) => ['precio ' + e.dataset.talla, caja(e)])];
      const choques = [];
      for (const [nt, c0] of textos) for (const [nv, c] of cajasVasos) if (corta(c0, c)) choques.push(`${nt} × ${nv}`);
      const ind = caja(document.querySelector('.latte-indicador'));
      for (const e of li.querySelectorAll('.latte-precios li')) if (corta(caja(e), ind)) choques.push(`precio ${e.dataset.talla} × indicador`);
      const precios = [...li.querySelectorAll('.latte-precios li')].map(caja);
      const cta = caja(li.querySelector('.acciones'));
      return {
        marco: m.w > 0 && m.h > 0,
        choques,
        ctaDentro: cta.l >= st.left && cta.r <= st.right && cta.b <= st.bottom,
        preciosSobreIndicador: Math.max(...precios.map((p) => p.b)) <= ind.t,
        dentro: precios.every((p) => p.l >= st.left && p.r <= st.right && p.b <= st.bottom),
      };
    }, VASOS_K5);
    expect(r.marco).toBe(true);
    expect(r.choques).toEqual([]);
    expect(r.ctaDentro).toBe(true);
    expect(r.preciosSobreIndicador).toBe(true);
    expect(r.dentro).toBe(true);
  });
}

// El texto, el número y el indicador 01·02·03 empiezan donde empieza el contenido de .container (el logo).
for (const [ancho, alto] of [[1024, 768], [1280, 800], [1440, 900]]) {
  test(`a ${ancho}×${alto} el texto del hook se alinea con el logo`, async ({ page }, info) => {
    test.skip(!ESCRITORIO.includes(info.project.name), 'solo la maqueta con ratón');
    await page.setViewportSize({ width: ancho, height: alto });
    await enInicio(page);
    await listo(page);
    const x = await page.evaluate(() => {
      const l = (s) => Math.round(document.querySelector(s).getBoundingClientRect().left);
      return [l('#hook-title'), l('li[data-paso="1"] .paso__num'), l('li[data-paso="3"] h2'), l('.latte-indicador')];
    });
    const logo = await page.locator('#site-header .site-logo').evaluate((e) => Math.round(e.getBoundingClientRect().left));
    const intro = await page.locator('[data-section="introduce"] .container').evaluate((e) => Math.round(e.getBoundingClientRect().left + parseFloat(getComputedStyle(e).paddingLeft)));
    expect(intro).toBe(logo);
    for (const v of x) expect(Math.abs(v - logo)).toBeLessThanOrEqual(1);
    // El botón se alinea con el borde derecho del contenedor (el carrito del header).
    await page.evaluate(() => NYWLatte.verDeNuevo());
    await expect(hook(page)).toHaveAttribute('data-estado', 'reproduciendo');
    const dcha = await page.evaluate(() => ({
      btn: Math.round(document.querySelector('.latte-ctl').getBoundingClientRect().right),
      cont: Math.round(document.querySelector('[data-section="introduce"] .container').getBoundingClientRect().right - parseFloat(getComputedStyle(document.querySelector('[data-section="introduce"] .container')).paddingRight)),
    }));
    expect(Math.abs(dcha.btn - dcha.cont)).toBeLessThanOrEqual(1);
  });
}

// Texto sobre el vídeo: con el vídeo parado en cada instante muestreado, el texto (ocultado) deja ver lo que
// hay debajo, velo incluido; de ahí salen la razón de contraste del texto (AA) y cuánto "producto" hay debajo.
async function muestrear(page, tiempos, selectores) {
  await page.addStyleTag({ content: '.hook *, .hook *::before, .hook *::after { transition: none !important; animation: none !important; }' });
  const colores = await page.evaluate((sels) => Object.fromEntries(sels.map((s) => [s, getComputedStyle(document.querySelector(s)).color])), selectores);
  const fondo = await page.locator('.hook__stage').evaluate((e) => getComputedStyle(e).backgroundColor);
  await page.addStyleTag({ content: '.hook .paso__texto *, .hook .hook__wa, .hook .hook__wa * { color: transparent !important; }' });
  const salida = [];
  for (const t of tiempos) {
    await page.evaluate(async (t) => {
      const v = document.querySelector('.latte-video');
      v.pause();
      await new Promise((r) => { v.addEventListener('seeked', r, { once: true }); v.currentTime = t; });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }, t);
    for (const sel of selectores) {
      const info = await page.evaluate((sel) => {
        const el = document.querySelector(sel);
        let visible = 1;
        for (let e = el; e && e !== document.body; e = e.parentElement) {
          const cs = getComputedStyle(e);
          if (cs.visibility === 'hidden') visible = 0;
          visible *= +cs.opacity;
        }
        const textos = [el, ...el.querySelectorAll('*')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
        const rects = [];
        for (const t of textos) {
          const r = document.createRange();
          r.selectNodeContents(t);
          for (const q of r.getClientRects()) if (q.width >= 2) rects.push({ l: q.left - 6, t: q.top - 6, w: q.width + 12, h: q.height + 12 });
        }
        return { visible: visible > 0.99, rects };
      }, sel);
      if (!info.visible || !info.rects.length) { salida.push({ t, sel, visible: false }); continue; }
      const x0 = Math.floor(Math.min(...info.rects.map((r) => r.l))), y0 = Math.floor(Math.min(...info.rects.map((r) => r.t)));
      const x1 = Math.ceil(Math.max(...info.rects.map((r) => r.l + r.w))), y1 = Math.ceil(Math.max(...info.rects.map((r) => r.t + r.h)));
      const clip = { x: Math.max(0, x0), y: Math.max(0, y0), width: x1 - Math.max(0, x0), height: y1 - Math.max(0, y0) };
      const png = await page.screenshot({ clip });
      const m = await page.evaluate(async ({ b64, rects, clip, color, fondo }) => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + b64;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const k = img.naturalWidth / clip.width;
        const rgb = (v) => v.match(/[\d.]+/g).slice(0, 3).map(Number);
        const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
        const lt = lum(rgb(color)), bg = rgb(fondo);
        let tot = 0, producto = 0, contraste = 99;
        for (const q of rects) {
          const x = Math.max(0, Math.round((q.l - clip.x) * k)), y = Math.max(0, Math.round((q.t - clip.y) * k));
          const w = Math.min(c.width - x, Math.round(q.w * k)), h = Math.min(c.height - y, Math.round(q.h * k));
          if (w <= 0 || h <= 0) continue;
          const d = ctx.getImageData(x, y, w, h).data;
          for (let i = 0; i < d.length; i += 4) {
            tot++;
            if (Math.max(Math.abs(d[i] - bg[0]), Math.abs(d[i + 1] - bg[1]), Math.abs(d[i + 2] - bg[2])) > 40) producto++;
            const [a, b] = [lt, lum([d[i], d[i + 1], d[i + 2]])].sort((p, q2) => q2 - p);
            contraste = Math.min(contraste, (a + 0.05) / (b + 0.05));
          }
        }
        return { producto: tot ? producto / tot : 1, contraste, pixeles: tot };
      }, { b64: png.toString('base64'), rects: info.rects, clip, color: colores[sel], fondo });
      salida.push({ t, sel, visible: true, ...m });
    }
  }
  return salida;
}

for (const [ancho, alto] of [[1024, 768], [1440, 900]]) {
  test(`pasos 1 y 2 a ${ancho}×${alto}: el texto mantiene AA sobre el vídeo`, async ({ page }, info) => {
    test.skip(!ESCRITORIO.includes(info.project.name) || (info.project.name === 'webkit' && ancho !== 1440), 'maqueta con ratón');
    await page.setViewportSize({ width: ancho, height: alto });
    await enInicio(page);
    await expect.poll(() => page.locator('.latte-video').evaluate((v) => v.readyState >= 3), { timeout: 8000 }).toBe(true);
    await rueda(page);
    await expect(hook(page)).toHaveAttribute('data-estado', 'reproduciendo');
    const sels = ['#hook-title', 'li[data-paso="1"] .lede', 'li[data-paso="1"] .hook__wa', 'li[data-paso="2"] h2', 'li[data-paso="2"] .lede'];
    const m = await muestrear(page, [0.05, 0.6, 1.2, 1.8, 2.4, 2.7, 3.1, 3.5, 3.9, 4.2], sels);
    const medidos = m.filter((x) => x.visible);
    expect(medidos.length).toBeGreaterThanOrEqual(12); // el paso 1 en 4 instantes y el 2 en 5, con sus dos textos
    const malos = medidos.filter((x) => x.contraste < 4.5).map((x) => `${x.sel} @${x.t}: ${x.contraste.toFixed(2)}`);
    expect(malos).toEqual([]);
  });
}

test('paso 3 sobre el vídeo: debajo del texto solo hay fondo, del 3.º al último fotograma', async ({ page }, info) => {
  test.skip(!ESCRITORIO.includes(info.project.name), 'maqueta con ratón');
  await enInicio(page);
  await expect.poll(() => page.locator('.latte-video').evaluate((v) => v.readyState >= 3), { timeout: 8000 }).toBe(true);
  await rueda(page);
  await expect(hook(page)).toHaveAttribute('data-estado', 'reproduciendo');
  const sels = ['li[data-paso="3"] h2', 'li[data-paso="3"] .lede'];
  const m = (await muestrear(page, [4.85, 5.0, 5.2, 5.4, 5.6, 6.0, 6.4, 6.8, 7.1], sels)).filter((x) => x.visible);
  expect(m.length).toBeGreaterThanOrEqual(12);
  expect(m.filter((x) => x.producto > 0.002).map((x) => `${x.sel} @${x.t}: ${x.producto.toFixed(4)}`)).toEqual([]);
  expect(m.filter((x) => x.contraste < 4.5).map((x) => `${x.sel} @${x.t}: ${x.contraste.toFixed(2)}`)).toEqual([]);
});

/* ---------- Resumen para lectores de pantalla y CLS ---------- */

test('resumen para lectores de pantalla: nombre y precios, sin inert y en el árbol de accesibilidad', async ({ page }) => {
  await page.goto('/index.html');
  await listo(page);
  const resumen = page.locator('[data-latte-resumen]');
  await expect(resumen).toHaveCount(1);
  const texto = ((await resumen.textContent()) || '').replace(/\s+/g, ' ');
  expect(texto).toContain('Latte Frío');
  expect(texto).toContain('suave y sedoso sobre hielo');
  for (const t of ['P', 'M', 'G']) expect(texto).toContain(`${t} ${t === 'G' ? '16 oz ' : ''}${precioCO(latte[t])}`);
  // No está dentro de nada inert (a diferencia de los pasos 2 y 3 al inicio) ni oculto a la tecnología asistiva.
  expect(await resumen.evaluate((e) => ({ inert: !!e.closest('[inert]'), oculto: !!e.closest('[aria-hidden="true"], [hidden]') }))).toEqual({ inert: false, oculto: false });
  expect(await page.locator('.hook').ariaSnapshot()).toContain('Latte Frío, suave y sedoso sobre hielo');
  // Y no se ve duplicado.
  expect(await resumen.evaluate((e) => e.getBoundingClientRect().width)).toBeLessThanOrEqual(1);
});

test('el hook no se mueve del primer pintado al estado inicio (CLS)', async ({ page }, info) => {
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
  await expect(hook(page)).toHaveAttribute('data-estado', 'inicio');
  await page.waitForTimeout(300);
  const despues = await medir();
  expect(antes.motion).toBe(despues.motion);
  expect(antes).toEqual(despues);
});

test('el disparo no mueve el layout (CLS del hook al bloquear y al soltar)', async ({ page }, info) => {
  test.skip(!ESCRITORIO.includes(info.project.name), 'escritorio y Safari');
  await enInicio(page);
  const medir = () => page.evaluate(() => {
    const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; };
    return { vw: document.documentElement.clientWidth, h1: r('#hook-title'), media: r('.hook__media'), logo: r('#site-header .site-logo') };
  });
  const antes = await medir();
  await rueda(page);
  await expect(hook(page)).toHaveAttribute('data-estado', 'reproduciendo');
  expect(await bloqueada(page)).toBe(true);
  const durante = await medir();
  expect(durante.vw).toBe(antes.vw);   // sin que la barra de scroll aparezca o desaparezca
  expect(durante.media).toEqual(antes.media);
  expect(durante.logo).toEqual(antes.logo);
  await page.getByRole('button', { name: 'Saltar animación' }).click();
  await expect(hook(page)).toHaveAttribute('data-estado', 'final');
  const despues = await medir();
  expect(despues.vw).toBe(antes.vw);
  expect(despues.media).toEqual(antes.media);
});
