import { test, expect } from '@playwright/test';
import { readFileSync, statSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

// Home, "Te esperamos en la Calle 22 # 23-23" (section.invite): "Del aire a la esquina" (2026-12-28). Una bajada de
// Blender (tools/blender/ubicacion.py -> tools/media/ubicacion-export.py -> assets/img/ubicacion/) desde lo alto de
// Manizales al atardecer hasta la Calle 22 frente al café, con las calles y edificios de OpenStreetMap; encima, en HTML,
// los letreros de la esquina, las referencias con su distancia a pie y el café. Con movimiento, ubicacion.js (después del
// load y cerca) la recorre con el scroll en 0,8 pantallas; sin JS, con movimiento reducido o pantallas bajas, el fijo.

const IMG = new URL('../ny-workcafe/assets/img/ubicacion/', import.meta.url);
const HTML = readFileSync(new URL('../ny-workcafe/index.html', import.meta.url), 'utf8');
const MAPS = 'https://www.google.com/maps/search/?api=1&query=NY+Workcafe+Manizales';
const WA = 'https://wa.me/573102017139?text=Hola%2C%20quisiera%20hacer%20un%20pedido';
const listo = (page) => page.waitForFunction(() => window.NYWMotion && NYWMotion.ready);
const variante = async (page) => ((await page.evaluate(() => matchMedia('(min-width: 48rem)').matches)) ? 'd' : 'm');
const est = (page) => page.evaluate(() => (window.NYWUbicacion ? NYWUbicacion.estado() : null));
const pintado = (page) => page.waitForFunction(() => window.NYWUbicacion && NYWUbicacion.estado().pintado, null, { timeout: 20000 });
const cargados = (page) => page.waitForFunction(() => {
  const e = window.NYWUbicacion && NYWUbicacion.estado();
  return e && e.n > 0 && e.cargados.length === e.n && e.fijo;
}, null, { timeout: 30000 });
// la imagen alcanzó al scroll (el suavizado se asentó)
const quieto = async (page) => {
  await page.waitForTimeout(80);
  await page.waitForFunction(() => NYWUbicacion.estado().quieto, null, { timeout: 10000 });
};
// pone el borde de arriba de la escena en la fracción f de la pantalla (0 arriba, 1 abajo)
const escenaEn = (page, f) => page.evaluate((f) => {
  const e = document.querySelector('.ubicacion__escena');
  const y = e.getBoundingClientRect().top + scrollY - f * innerHeight;
  // con Lenis (escritorio, movimiento completo) el scroll pasa por él; si no, volvería a su objetivo
  if (window.NYWMotion && NYWMotion.lenis) NYWMotion.lenis.scrollTo(y, { immediate: true, force: true });
  else window.scrollTo(0, y);
}, f);
const lum = (c) => {
  const l = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * l(c[0]) + 0.7152 * l(c[1]) + 0.0722 * l(c[2]);
};
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const rgb = (s) => s.match(/[\d.]+/g).map(Number);
const solapa = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;

test.describe('Del aire a la esquina (la ubicación)', () => {
  test('el contenido de siempre en HTML: título, entradilla, WhatsApp, Cómo llegar, horario, teléfono y dirección', async ({ page }) => {
    await page.goto('/index.html');
    const s = page.locator('section[data-section="invite"]');
    await expect(s.locator('h2#invite-title')).toHaveText('Te esperamos en la Calle 22 # 23-23');
    await expect(s.locator('.lede')).toHaveText('Edificio Concha López, Local 102. Ven a quedarte un rato o haz tu pedido por WhatsApp.');
    const wa = s.getByRole('link', { name: 'Pedir por WhatsApp' });
    await expect(wa).toHaveAttribute('href', WA);
    await expect(wa).toHaveClass(/btn--primary/);
    const llegar = s.getByRole('link', { name: 'Cómo llegar' });
    await expect(llegar).toHaveAttribute('href', MAPS);
    await expect(llegar).toHaveClass(/btn/);
    await expect(llegar).toHaveAttribute('target', '_blank');
    const dl = s.locator('dl.invite__datos');
    await expect(dl.locator('dt')).toHaveText(['Horario', 'Teléfono y WhatsApp', 'Dirección']);
    await expect(dl.locator('dd').nth(0)).toHaveText('Lunes a viernes: 7:30 am – 6:30 pmSábados: 7:30 am – 1:00 pm');
    await expect(dl.locator('a[href="tel:+573102017139"]')).toHaveText('310 201 7139');
    await expect(dl.locator('dd').nth(2)).toHaveText('Calle 22 # 23-23Edificio Concha López, Local 102');
    // el mapa: la escena con su botón a Google Maps (sin iframe) y el crédito de OSM visible, fuera del enlace
    await expect(page.locator('iframe')).toHaveCount(0);
    const mapa = s.locator('a.ubicacion__mapa');
    await expect(mapa).toHaveAttribute('href', MAPS);
    await expect(mapa).toHaveAccessibleName(/^Ver en Google Maps$/);
    await expect(mapa).not.toContainText('OpenStreetMap');
    await expect(s.locator('.mapa__credito')).toContainText('© colaboradores de OpenStreetMap');
    await expect(s.locator('a .mapa__credito')).toHaveCount(0);
    // la escena es una imagen con nombre (la guía en palabras) y sus etiquetas son decorativas
    const esc = s.locator('.ubicacion__escena');
    await expect(esc).toHaveAttribute('role', 'img');
    await expect(esc).toHaveAttribute('aria-label', /Calle 22.*Carrera 23.*Catedral Basílica.*Plaza de Bolívar/);
    await expect(s.locator('.ubicacion__etiquetas')).toHaveAttribute('aria-hidden', 'true');
    await expect(s.locator('.ubicacion__fijo img')).toHaveAttribute('alt', '');
    await expect(s.locator('.letrero-calle')).toHaveText(['Carrera 23', 'Calle 22']);
    await expect(s.locator('.ubicacion__ref[data-ancla="catedral"]')).toContainText('Catedral Basílica');
    await expect(s.locator('.ubicacion__ref[data-ancla="plaza"]')).toContainText('Plaza de Bolívar');
    await expect(s.locator('.ubicacion__cafe')).toContainText('NY Workcafe');
    // sin logos oficiales ni texto de MTA/NYC
    expect(await s.innerText()).not.toMatch(/MTA|NYC DOT|Transit/);
  });

  test('las otras secciones de la home no cambian (marcado, CSS y scripts byte a byte iguales a main cb78c6e, más la tarjeta compacta de 24 oz en 1024-1365)', () => {
    const sha = (h, a, b) => createHash('sha256').update(h.slice(h.indexOf(a), h.indexOf(b))).digest('hex');
    expect(sha(HTML, '<!DOCTYPE', '<style>')).toBe('18e934eb6434d00a53b8788d2ecc0314120439e93098d0b39c11582c4692c400');
    // el CSS hasta el de esta sección (sin las reglas de la foto de Brooklyn que tenía el cierre)
    expect(sha(HTML, '<style>', '    /* 7 · Invite')).toBe('836df1dfda193b470821f51d7d195b29c2dc9d18034214e327ea1f925dd5f495');
    expect(sha(HTML, '<main id="main-content">', '<!-- 7 · INVITE')).toBe('bffc329026e6c91f1a29bbdac96b314fd950a4a3ddec750653bb69372fd399bc');
    expect(sha(HTML, '<div id="footer-placeholder">', '<script>\n    // Del aire')).toBe('faa5d2d8c1138deef3470cbe38295160d109d85789b3539206022fd0c6dd6818');
    expect(sha(HTML, '<!-- defer: la intro', '</html>')).toBe('bbd62f823490f68290fedd8d50b8088be921ba59b13dba10777aabe4e4e99beb');
  });

  test('contraste AA: textos sobre el carbón, etiquetas y letreros sobre su propio fondo', async ({ page }) => {
    await page.goto('/index.html');
    await page.locator('.ubicacion').scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
    const casos = await page.evaluate(() => {
      const bgDe = (e) => {
        for (let x = e; x; x = x.parentElement) {
          const b = getComputedStyle(x).backgroundColor;
          const m = b.match(/[\d.]+/g);
          if (m && (m.length < 4 || +m[3] > 0.9)) return b;
        }
        return 'rgb(27, 26, 24)';
      };
      const sel = ['#invite-title', '.invite .lede', '.invite .acciones .btn--ghost', '.invite .acciones .btn--primary',
        '.invite__datos dt', '.invite__datos dd', '.ubicacion__mapa', '.mapa__credito', '.ubicacion__ref > span',
        '.ubicacion__ref small', '.ubicacion__cafe > span', '.letrero-calle'];
      const out = [];
      for (const s of sel) for (const e of document.querySelectorAll(s)) {
        const c = getComputedStyle(e);
        out.push({ s, c: c.color, b: bgDe(e), px: parseFloat(c.fontSize), peso: +c.fontWeight });
      }
      return out;
    });
    expect(casos.length).toBeGreaterThan(14);
    for (const k of casos) {
      const c = rgb(k.c);
      const b = rgb(k.b);
      const a = c.length > 3 ? c[3] : 1;
      const fg = [0, 1, 2].map((i) => c[i] * a + b[i] * (1 - a));
      const grande = k.px >= 24 || (k.px >= 18.66 && k.peso >= 700);
      expect(contraste(fg, b), `${k.s} (${k.c} sobre ${k.b})`).toBeGreaterThanOrEqual(grande ? 3 : 4.5);
    }
  });

  test('nada antes del load ni lejos; cerca, el manifest, los fotogramas de su variante y el fijo', async ({ page }) => {
    const pedidos = [];
    page.on('request', (r) => { if (/img\/ubicacion\/|js\/ubicacion\.js/.test(r.url())) pedidos.push(new URL(r.url()).pathname.replace(/^.*assets\//, '')); });
    await page.goto('/index.html', { waitUntil: 'load' });
    await listo(page);
    await page.waitForTimeout(800);
    const antes = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      return performance.getEntriesByType('resource').filter((e) => /ubicacion/.test(e.name) && e.startTime < nav.loadEventStart).map((e) => e.name);
    });
    expect(antes).toEqual([]);
    expect(pedidos.filter((u) => !/js\/ubicacion\.js/.test(u))).toEqual([]);
    expect((await est(page)).estado).toBe('lejos');
    await page.locator('section[data-section="private"]').scrollIntoViewIfNeeded();
    await escenaEn(page, 1.2);
    await pintado(page);
    await cargados(page);
    const v = await variante(page);
    const e = await est(page);
    const img = pedidos.filter((u) => /img\/ubicacion\//.test(u));
    expect(img).toContain('img/ubicacion/manifest.json');
    expect(img.filter((u) => /\.webp$/.test(u)).every((u) => u.startsWith(`img/ubicacion/${v}/`))).toBe(true);
    expect(new Set(img.filter((u) => /f-\d+\.webp$/.test(u))).size).toBe(e.n);
    expect(img).toContain(`img/ubicacion/${v}/fijo.webp`);
  });

  test('la bajada sigue el scroll en 0,8 pantallas (sin fijar), retrocede al subir y termina en el fijo nítido', async ({ page }) => {
    const errores = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
    await page.goto('/index.html', { waitUntil: 'load' });
    await listo(page);
    await escenaEn(page, 1.3);
    await pintado(page);
    await cargados(page);
    const h = await page.evaluate(() => innerHeight);
    // no hay escenario fijo: la escena se mueve con la página
    const y0 = await page.evaluate(() => document.querySelector('.ubicacion__escena').getBoundingClientRect().top);
    await page.mouse.wheel(0, 200);
    await page.waitForTimeout(400);
    const y1 = await page.evaluate(() => document.querySelector('.ubicacion__escena').getBoundingClientRect().top);
    expect(y0 - y1).toBeGreaterThan(150);
    const p = async (f) => { await escenaEn(page, f); await quieto(page); return (await est(page)).p; };
    expect(await p(0.92)).toBe(0);
    const medio = await p(0.5);
    expect(medio).toBeGreaterThan(0.4);
    expect(medio).toBeLessThan(0.6);
    expect(await p(0.1)).toBeGreaterThan(0.995);
    // recorrido: empieza cuando el borde de arriba pasa el 90 % de la pantalla y termina en el 10 %: 0,8 pantallas
    const ida = [];
    for (const f of [0.9, 0.88, 0.7, 0.5, 0.3, 0.15, 0.1]) ida.push(await p(f));
    expect(ida).toEqual([...ida].sort((a, b) => a - b));
    expect(ida[0]).toBeLessThan(0.005);
    expect(ida[1]).toBeGreaterThan(0);
    expect(ida[5]).toBeLessThan(1);
    expect(ida[6]).toBeGreaterThan(0.995); // (svh medido con la sonda puede diferir de innerHeight en 1 px)
    expect(h).toBeGreaterThan(0);
    await page.waitForFunction(() => document.querySelector('.ubicacion').classList.contains('is-final'));
    await expect(page.locator('.ubicacion__fijo')).toBeVisible();
    const vuelta = await p(0.6);
    expect(vuelta).toBeLessThan(0.5);
    await expect(page.locator('.ubicacion')).not.toHaveClass(/is-final/);
    expect(errores).toEqual([]);
  });

  test('las etiquetas: dentro de la escena, legibles (≥ 12 px) y sin pisarse al final; ocultas al principio', async ({ page }) => {
    await page.goto('/index.html', { waitUntil: 'load' });
    await listo(page);
    await escenaEn(page, 1.3);
    await pintado(page);
    await cargados(page);
    await escenaEn(page, 0.88);
    await page.waitForTimeout(300);
    const op0 = await page.locator('.ubicacion__et').evaluateAll((l) => l.map((e) => +getComputedStyle(e).opacity));
    expect(Math.max(...op0)).toBe(0);
    // en la bajada (las etiquetas ya visibles) ninguna píldora se sale de la escena
    for (const f of [0.3, 0.22, 0.16, 0.12]) {
      await escenaEn(page, f);
      await quieto(page);
      const fuera = await page.evaluate(() => {
        const esc = document.querySelector('.ubicacion__escena').getBoundingClientRect();
        return [...document.querySelectorAll('.ubicacion__et')].filter((e) => e.offsetParent !== null && +getComputedStyle(e).opacity > 0.5)
          .flatMap((e) => [...e.children].map((c) => [e.dataset.ancla, c.getBoundingClientRect()]))
          .filter(([, r]) => r.left < esc.left - 1 || r.right > esc.right + 1).map(([k]) => k);
      });
      expect(fuera, `bajada en ${f}`).toEqual([]);
    }
    await escenaEn(page, 0.05);
    await page.waitForTimeout(700);
    const cajas = await page.evaluate(() => {
      const esc = document.querySelector('.ubicacion__escena').getBoundingClientRect();
      return { esc: { left: esc.left, top: esc.top, right: esc.right, bottom: esc.bottom },
        et: [...document.querySelectorAll('.ubicacion__et')].filter((e) => e.offsetParent !== null && +getComputedStyle(e).opacity > 0.5).map((e) => {
          const hijos = [...e.children].map((c) => c.getBoundingClientRect());
          return { k: e.dataset.ancla, px: Math.min(...[...e.children].map((c) => parseFloat(getComputedStyle(c).fontSize))),
            cajas: hijos.map((r) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom })) };
        }) };
    });
    const visibles = cajas.et.map((e) => e.k).sort();
    expect(visibles).toEqual(expect.arrayContaining(['catedral', 'esquina', 'pin']));
    // en una escena ancha de escritorio (1440: ~1400 px) las etiquetas crecen con ella: ≥ 15 px
    const minimo = cajas.esc.right - cajas.esc.left >= 1300 ? 15 : 12;
    for (const e of cajas.et) {
      expect(e.px, e.k).toBeGreaterThanOrEqual(minimo);
      for (const c of e.cajas) {
        expect(c.left, e.k).toBeGreaterThanOrEqual(cajas.esc.left - 1);
        expect(c.right, e.k).toBeLessThanOrEqual(cajas.esc.right + 1);
        expect(c.top, e.k).toBeGreaterThanOrEqual(cajas.esc.top - 1);
        expect(c.bottom, e.k).toBeLessThanOrEqual(cajas.esc.bottom + 1);
      }
    }
    for (let i = 0; i < cajas.et.length; i++) {
      for (let j = i + 1; j < cajas.et.length; j++) {
        for (const a of cajas.et[i].cajas) for (const b of cajas.et[j].cajas) expect(solapa(a, b), `${cajas.et[i].k} / ${cajas.et[j].k}`).toBe(false);
      }
    }
    // los letreros de la esquina no tapan el pin: la franja del pin, de su cabeza (ancla "pin") a la puerta (ancla
    // "cafe"), con medio ancho de cabeza a cada lado, queda libre
    const pin = await page.evaluate(async () => {
      const v = matchMedia('(min-width: 48rem)').matches ? 'd' : 'm';
      const a = (await (await fetch('assets/img/ubicacion/manifest.json')).json())[v].anclas_fijo;
      const r = document.querySelector('.ubicacion__escena').getBoundingClientRect();
      const ancho = r.width * (v === 'd' ? 0.035 : 0.06);
      return { left: r.left + a.pin[0] * r.width - ancho, right: r.left + a.pin[0] * r.width + ancho,
        top: r.top + a.pin[1] * r.height, bottom: r.top + a.cafe[1] * r.height };
    });
    for (const e of cajas.et.filter((x) => x.k !== 'pin')) for (const c of e.cajas) expect(solapa(c, pin), `${e.k} sobre el pin`).toBe(false);
  });

  test('en el teléfono, el enlace a Google Maps y el crédito nunca quedan bajo el grupo flotante (360, 390, 430)', async ({ page }, info) => {
    test.skip(info.project.name !== 'movil', 'anchos de teléfono');
    for (const [w, h] of [[360, 740], [390, 844], [430, 932]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto('/index.html', { waitUntil: 'load' });
      await listo(page);
      for (const f of [0.1, 0.0]) {   // al terminar la bajada y un poco más abajo
        await escenaEn(page, f);
        await page.waitForTimeout(250);
        const r = await page.evaluate(() => {
          const b = (s) => { const x = document.querySelector(s).getBoundingClientRect(); return { left: x.left, top: x.top, right: x.right, bottom: x.bottom }; };
          return { g: b('.float-group'), a: b('.ubicacion__mapa'), c: b('.mapa__credito') };
        });
        expect(solapa(r.a, r.g), `${w}x${h} (${f}): enlace`).toBe(false);
        expect(solapa(r.c, r.g), `${w}x${h} (${f}): crédito`).toBe(false);
        // y en cualquier scroll: a la izquierda del grupo
        expect(r.a.right, `${w}: enlace`).toBeLessThanOrEqual(r.g.left - 4);
        expect(r.c.right, `${w}: crédito`).toBeLessThanOrEqual(r.g.left - 4);
      }
    }
  });

  test('un solo gesto: la cámara no se devuelve y el acercamiento es parejo (pico / mediana ≤ 2)', () => {
    const man = JSON.parse(readFileSync(new URL('manifest.json', IMG), 'utf8'));
    for (const v of ['d', 'm']) {
      const { cam, anclas, anclas_fijo: fin, n } = man[v];
      expect(cam.length, v).toBe(n);
      const pasos = (l) => l.slice(1).map((x, i) => x - l[i]);
      const mediana = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
      // el café deriva hacia su sitio final sin cambiar de sentido (antes: x 0,28 → 0,11 → 0,95 → 0,67)
      for (const e of [0, 1]) {
        const d = pasos(anclas.map((a) => a.cafe[e]));
        const s = Math.sign(fin.cafe[e] - anclas[0].cafe[e]);
        expect(Math.min(...d.map((x) => x * s)), `${v}: café, eje ${e}`).toBeGreaterThanOrEqual(-0.0005);
        expect(Math.max(...d.map(Math.abs)), `${v}: café, eje ${e}`).toBeLessThan(0.02);
      }
      // el acercamiento: ln(distancia al café), siempre hacia él y a velocidad pareja
      const [cx, cy, cz] = [-14.13, 1.84, 2];
      const z = pasos(cam.map((c) => -Math.log(Math.hypot(c[0] - cx, c[1] - cy, c[2] - cz))));
      expect(Math.min(...z), `${v}: se aleja`).toBeGreaterThanOrEqual(-1e-4);
      expect(Math.max(...z) / mediana(z), `${v}: pico / mediana`).toBeLessThanOrEqual(2);
      expect(Math.max(...pasos(z).map(Math.abs)), `${v}: cambio de velocidad entre pasos`).toBeLessThan(0.05);
      // y casi no gira: el horizonte y el Nevado quedan quietos
      const giro = pasos(cam.map((c) => c[3] * 180 / Math.PI));
      expect(giro.reduce((a, b) => a + Math.abs(b), 0), `${v}: giro total`).toBeLessThan(10);
      // termina en el plano fijo aprobado
      for (const k of Object.keys(fin)) for (const e of [0, 1]) expect(anclas[n - 1][k][e], `${v}: ${k}`).toBeCloseTo(fin[k][e], 3);
    }
  });

  test('lo que se ve persigue al scroll sin saltos, se posa en un fotograma entero sin retroceder y el rAF se detiene', async ({ page }) => {
    await page.goto('/index.html', { waitUntil: 'load' });
    await listo(page);
    await escenaEn(page, 1.1);
    await pintado(page);
    await cargados(page);
    await quieto(page);
    for (const [de, a] of [[0.6, 0.35], [0.35, 0.6]]) {   // un tirón de un cuarto de pantalla, y de vuelta
      await escenaEn(page, de);
      await quieto(page);
      const muestras = await page.evaluate(async (dy) => {
        const L = window.NYWMotion && window.NYWMotion.lenis;
        const y = scrollY + dy * innerHeight;
        if (L) L.scrollTo(y, { immediate: true, force: true }); else scrollTo({ top: y, behavior: 'instant' });
        const m = [];
        const t0 = performance.now();
        // El tiempo de la animación, no el del reloj: el motor cuenta como mucho 0,1 s por cuadro para no saltar tras un
        // tirón del equipo (con la batería casi agotada, esta prueba fallaba 1 de cada 3 veces por eso).
        let antes = t0, animado = 0;
        while (performance.now() - t0 < 3000) {
          await new Promise(requestAnimationFrame);
          const e = NYWUbicacion.estado(), ahora = performance.now();
          animado += Math.min(100, ahora - antes);
          antes = ahora;
          m.push([animado, e.p, e.destino, e.meta, e.n]);
          if (e.quieto && m.length > 5) break;
        }
        return m;
      }, de - a);
      const sentido = Math.sign(a < de ? 1 : -1);
      const ps = muestras.map((m) => m[1]);
      const meta = muestras[muestras.length - 1][2];
      expect(ps[ps.length - 1]).toBe(meta);
      // en reposo, un fotograma entero (nunca la mezcla de dos), a menos de uno de donde quedó el scroll
      const [, , , scroll, n] = muestras[muestras.length - 1];
      expect(Math.abs(meta * (n - 1) - Math.round(meta * (n - 1)))).toBeLessThan(1e-6);
      expect(Math.abs(meta - scroll) * (n - 1)).toBeLessThan(1);
      // hacia la meta y sin pasarse
      for (let i = 1; i < ps.length; i++) {
        expect((ps[i] - ps[i - 1]) * sentido).toBeGreaterThanOrEqual(-1e-9);
        expect((meta - ps[i]) * sentido).toBeGreaterThanOrEqual(-1e-9);
      }
      expect(Math.abs(ps[1] - meta), 'el primer cuadro no salta a la meta').toBeGreaterThan(0.05);
      // a 0,7 s (unas 5 constantes de tiempo) ya llegó: va pegado al dedo
      const medio = muestras.find((m) => m[0] > 700) || muestras[muestras.length - 1];
      expect(Math.abs(medio[1] - meta)).toBeLessThan(0.02);
    }
    // a pasitos (rueda lenta, con pausas): siempre hacia adelante
    const pasos = await page.evaluate(async () => {
      const L = window.NYWMotion && window.NYWMotion.lenis, m = [];
      for (let k = 0; k < 8; k++) {
        const y = scrollY + 11;
        if (L) L.scrollTo(y, { immediate: true, force: true }); else scrollTo({ top: y, behavior: 'instant' });
        const t0 = performance.now();
        while (performance.now() - t0 < 260) { await new Promise(requestAnimationFrame); m.push(NYWUbicacion.estado().p); }
      }
      return m;
    });
    const n = (await est(page)).n;
    // (hasta 0,15 de fotograma puede volver al posarse: no se nota)
    for (let i = 1; i < pasos.length; i++) expect(pasos[i] - pasos[i - 1]).toBeGreaterThanOrEqual(-0.16 / (n - 1));
    expect(pasos[pasos.length - 1]).toBeGreaterThan(pasos[0]);
    await quieto(page);
    await page.waitForTimeout(200);
    expect(await page.evaluate(async () => {
      const real = window.requestAnimationFrame; let n = 0;
      window.requestAnimationFrame = (f) => { if (/progreso\(\)/.test(String(f))) n++; return real(f); };
      await new Promise((r) => setTimeout(r, 300));
      window.requestAnimationFrame = real;
      return n;
    })).toBe(0);
  });

  test('presupuesto: d ≤ 1,6 MB y m ≤ 900 KB para todo el efecto (fotogramas, fijo, manifest y motor)', () => {
    const js = statSync(new URL('../ny-workcafe/assets/js/ubicacion.js', import.meta.url)).size;
    const man = statSync(new URL('manifest.json', IMG)).size;
    for (const [v, max] of [['d', 1600], ['m', 900]]) {
      const dir = new URL(`${v}/`, IMG);
      const total = readdirSync(dir).filter((f) => f.endsWith('.webp')).reduce((s, f) => s + statSync(new URL(f, dir)).size, 0);
      expect((total + js + man) / 1024, v).toBeLessThanOrEqual(max);
    }
  });
});

test.describe('Del aire a la esquina: movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });
  test('el fijo de la esquina con las etiquetas; ni fotogramas ni lienzo', async ({ page }) => {
    const pedidos = [];
    page.on('request', (r) => { if (/img\/ubicacion\//.test(r.url())) pedidos.push(new URL(r.url()).pathname); });
    await page.goto('/index.html', { waitUntil: 'load' });
    await page.waitForFunction(() => window.NYWUbicacion);
    expect((await est(page)).estado).toBe('reducido');
    await page.locator('.ubicacion').scrollIntoViewIfNeeded();
    const img = page.locator('.ubicacion__fijo img');
    await expect.poll(() => img.evaluate((e) => e.complete && e.naturalWidth > 0), { timeout: 10000 }).toBe(true);
    await expect(img).toBeVisible();
    await expect(page.locator('.ubicacion__lienzo')).toHaveCount(0);
    expect(pedidos.filter((u) => /f-\d+\.webp|manifest/.test(u))).toEqual([]);
    for (const k of ['catedral', 'esquina', 'pin']) {
      const e = page.locator(`.ubicacion__et[data-ancla="${k}"]`);
      await expect(e).toBeVisible();
      expect(+(await e.evaluate((x) => getComputedStyle(x).opacity))).toBe(1);
    }
  });
});

test.describe('Del aire a la esquina: sin JS', () => {
  test.use({ javaScriptEnabled: false });
  test('el fijo y las etiquetas, sin lienzo', async ({ page }) => {
    await page.goto('/index.html');
    await page.locator('.ubicacion').scrollIntoViewIfNeeded();
    const img = page.locator('.ubicacion__fijo img');
    await expect.poll(() => img.evaluate((e) => e.complete && e.naturalWidth > 0), { timeout: 10000 }).toBe(true);
    await expect(img).toBeVisible();
    await expect(page.locator('.ubicacion__lienzo')).toHaveCount(0);
    await expect(page.locator('.ubicacion__et[data-ancla="esquina"]')).toBeVisible();
    await expect(page.locator('.mapa__credito')).toBeVisible();
  });
});

test.describe('Del aire a la esquina: pantalla baja', () => {
  test.use({ viewport: { width: 1280, height: 420 } });
  test('con menos de 30 rem de alto, el fijo', async ({ page }) => {
    await page.goto('/index.html', { waitUntil: 'load' });
    await page.waitForFunction(() => window.NYWUbicacion);
    expect((await est(page)).estado).toBe('bajo');
    await page.locator('.ubicacion').scrollIntoViewIfNeeded();
    await expect(page.locator('.ubicacion__fijo img')).toBeVisible();
  });
});
