import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { readdirSync } from 'node:fs';
import { PAGINAS, ARTICULOS, NUEVAS, VIEJO } from './paginas.js';

// Brunch privados, Nosotros y Blog: mismo contenido real que el sitio viejo, en el sistema nuevo.

const IMPORTES = /\$\d{1,3}(\.\d{3})+/g;
const textoDe = (page) => page.locator('main').innerText();
const limpio = (s) => s.replace(/\s+/g, ' ').trim();
const waDe = (page) => page.$$eval('main a[href^="https://wa.me/"]', (as) => [...new Set(as.map((a) => a.getAttribute('href')))]);

test('brunch privados sin testimonios ni cifra de eventos', async ({ page }) => {
  await page.goto('/brunch-privados.html');
  const cuerpo = await page.locator('body').innerText();
  for (const t of ['Mariana G.', 'Carlos R.', 'Laura V.', 'Andrés M.', 'Más de 20 eventos', '+20', '4.9', 'Más Solicitado']) {
    expect(cuerpo, t).not.toContain(t);
  }
  await expect(page.locator('#testimonios')).toHaveCount(0);
});

test('mismos paquetes y precios en brunch privados', async ({ page }) => {
  const importes = async (base) => {
    await page.goto(`${base}/brunch-privados.html`);
    return [...new Set((await textoDe(page)).match(IMPORTES) ?? [])].sort();
  };
  const antes = await importes(VIEJO);
  expect(await importes('')).toEqual(antes);

  // Cada paquete conserva nombre, duración y lo que incluye. Desde 2026-12-14 lo común a los tres (snack de bienvenida,
  // WiFi) está en "En todos los paquetes" (#incluye) y la tarjeta lleva "Elegir", que lleva al formulario, en lugar del
  // WhatsApp por paquete: cada cosa del sitio viejo sigue en la tarjeta o en #incluye (mismas palabras).
  await page.goto(`${VIEJO}/brunch-privados.html`);
  const viejos = await page.$$eval('.package-card', (cs) => cs.map((c) => ({
    nombre: c.querySelector('h3').textContent.trim(),
    // El sitio viejo pinta los iconos con ligaduras de Material Symbols: su texto no cuenta.
    incluye: [...c.querySelectorAll('.package-includes li')].map((li) => {
      const copia = li.cloneNode(true);
      copia.querySelectorAll('.material-symbols-outlined').forEach((i) => i.remove());
      return copia.textContent.replace(/\s+/g, ' ').trim();
    }),
  })));
  expect(viejos).toHaveLength(3);
  await page.goto('/brunch-privados.html');
  const paquetes = page.locator('#paquetes [data-paquete]');
  await expect(paquetes).toHaveCount(3);
  const palabras = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
  const comunes = (await page.locator('#incluye .incluye li').allInnerTexts()).map(palabras);
  for (const [i, v] of viejos.entries()) {
    const p = paquetes.nth(i);
    await expect(p.locator('h3')).toHaveText(new RegExp(`^${v.nombre}`));
    const items = (await p.locator('li').allInnerTexts()).map(palabras);
    for (const viejo of v.incluye) {
      const w = palabras(viejo);
      const esta = [...items, ...comunes].some((nuevo) => w.every((x) => nuevo.includes(x)));
      expect(esta, `${v.nombre}: ${viejo}`).toBe(true);
    }
    await expect(p.locator('a[data-elegir]')).toHaveAttribute('href', '#cotiza');
  }
  await expect(page.locator('#paquetes')).toContainText('8 a 25 personas');
});

test('brunch privados: los WhatsApp son los del sitio viejo', async ({ page }) => {
  await page.goto(`${VIEJO}/brunch-privados.html`);
  const antes = new Set(await waDe(page));
  await page.goto('/brunch-privados.html');
  const ahora = await waDe(page);
  expect(ahora.length).toBeGreaterThanOrEqual(4);
  for (const h of ahora) expect(antes.has(h), h).toBe(true);
});

// El formulario pide ahora también el correo (2026-12-14): el mensaje conserva el formato del sitio viejo (mismo saludo, mismas
// líneas con su emoji y en el mismo orden) y añade solo la del correo; mismo número. El texto exacto, en brunch-privados.spec.js.
test('brunch privados: el formulario arma el mensaje con el formato del sitio viejo', async ({ page }) => {
  const capturar = () => page.evaluate(() => { window.__abierta = null; window.open = (u) => { window.__abierta = u; return null; }; });
  await page.goto(`${VIEJO}/brunch-privados.html`);
  await capturar();
  await page.fill('#nombre', 'Ana Prueba');
  await page.fill('#telefono', '310 000 0000');
  await page.selectOption('#tipo-evento', { index: 1 });
  await page.fill('#personas', '12');
  await page.fill('#fecha', '2030-03-15');
  await page.fill('#mensaje', 'Mañana, con proyector');
  await page.locator('#event-form [type="submit"]').click();
  const antes = await page.evaluate(() => window.__abierta);
  expect(antes).toContain('wa.me/573102017139');
  const etiquetas = (u) => new URL(u).searchParams.get('text').split('\n').map((l) => l.split(':')[0]);

  await page.goto('/brunch-privados.html');
  await capturar();
  const seguir = () => page.locator('.paso__sigue').click(); // de a un paso (2026-12-29)
  await page.locator('.tipos-op .opcion', { hasText: 'Cumpleaños' }).click();
  await seguir();
  await page.fill('#invitados', '12');
  await seguir();
  await page.fill('#fecha', '2030-03-15');
  await seguir();
  await seguir();
  await page.fill('#nombre', 'Ana Prueba');
  await page.fill('#correo', 'ana@correo.com');
  await page.fill('#celular', '310 000 0000');
  await page.fill('#comentario', 'Mañana, con proyector');
  await page.locator('#event-form [type="submit"]').click();
  const ahora = await page.evaluate(() => window.__abierta);
  expect(new URL(ahora).origin + new URL(ahora).pathname).toBe(new URL(antes).origin + new URL(antes).pathname);
  expect(etiquetas(ahora).filter((e) => e !== '✉️ Correo')).toEqual(etiquetas(antes));
  expect(etiquetas(ahora)).toContain('✉️ Correo');
});

test('FAQ: + gira a − y aria-expanded', async ({ page }) => {
  await page.goto(`${VIEJO}/brunch-privados.html`);
  const preguntas = await page.$$eval('.faq-question', (bs) => bs.map((b) => {
    const copia = b.cloneNode(true);
    copia.querySelectorAll('.material-symbols-outlined').forEach((i) => i.remove());
    return copia.textContent.replace(/\s+/g, ' ').trim();
  }));
  expect(preguntas).toHaveLength(6);

  await page.goto('/brunch-privados.html');
  const botones = page.locator('#faq button[aria-expanded]');
  expect((await botones.allInnerTexts()).map(limpio)).toEqual(preguntas);

  const primera = botones.first();
  const panel = page.locator(`#${await primera.getAttribute('aria-controls')}`);
  await expect(primera).toHaveAttribute('aria-expanded', 'false');
  await expect(panel).toBeHidden();
  await primera.click();
  await expect(primera).toHaveAttribute('aria-expanded', 'true');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('1 mes de anticipación');
  // El "+" queda como "−": la barra vertical gira hasta quedar horizontal.
  const giro = await primera.locator('.faq__icon').evaluate((e) => getComputedStyle(e, '::after').transform);
  expect(giro).not.toBe('none');

  // Con teclado: Enter cierra, Espacio abre.
  await primera.focus();
  await page.keyboard.press('Enter');
  await expect(primera).toHaveAttribute('aria-expanded', 'false');
  await expect(panel).toBeHidden();
  await page.keyboard.press('Space');
  await expect(primera).toHaveAttribute('aria-expanded', 'true');
  await expect(panel).toBeVisible();
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('FAQ: sin animación de giro', async ({ page }) => {
    await page.goto('/brunch-privados.html');
    const icono = page.locator('#faq .faq__icon').first();
    const duracion = await icono.evaluate((e) => getComputedStyle(e, '::after').transitionDuration);
    expect(parseFloat(duracion)).toBe(0);
  });
});

test('el blog conserva sus artículos', async ({ page }) => {
  await page.goto(`${VIEJO}/blog.html`);
  const titulos = (await page.locator('main h2, main h3').allInnerTexts()).map(limpio)
    .filter((t) => t.length > 25 && !/publicaciones|contenido/i.test(t));
  expect(titulos).toHaveLength(7); // el destacado y seis más

  await page.goto('/blog.html');
  const nuevos = (await page.locator('main article h2, main article h3').allInnerTexts()).map(limpio);
  for (const t of titulos) expect(nuevos, t).toContain(t);
  await expect(page.locator('main article')).toHaveCount(7);
  // Las fechas del sitio viejo (nov. 2024 a abr. 2025) no eran publicaciones reales: los 7 artículos se publicaron en noviembre de 2026.
  expect((await textoDe(page)).match(/Noviembre 2026/g)).toHaveLength(6);
  // Sin enlaces que no llevan a ningún lado.
  await expect(page.locator('main a[href="#"]')).toHaveCount(0);
});

test('nosotros conserva la historia y los datos del local', async ({ page }) => {
  await page.goto('/nosotros.html');
  const texto = limpio(await textoDe(page));
  for (const t of [
    'Somos NY Workcafe',
    'Inspirados en Nueva York',
    'Hechos para Manizales',
    'una taza de café puede inspirar una gran idea',
    'fusiona la esencia vibrante de Nueva York con el corazón de Manizales',
    'Calle 22 # 23-23',
    'Edificio Concha López, Local 102',
    '7:30 am – 6:30 pm',
    '7:30 am – 1:00 pm',
    '310 201 7139',
  ]) expect(texto, t).toContain(t);
  await expect(page.locator('main a[href="https://wa.me/573102017139?text=Hola%2C%20quiero%20agendar%20un%20evento%20en%20NY%20WorkCaf%C3%A9"]')).toHaveCount(1);
  await expect(page.locator('main a[href="tel:+573102017139"]')).toHaveCount(1);
});

test('las tres páginas abren con un solo h1 y usan fotos de v2', async ({ page }) => {
  for (const p of ['brunch-privados.html', 'nosotros.html', 'blog.html']) {
    await page.goto(`/${p}`);
    await expect(page.locator('h1'), p).toHaveCount(1);
    // Las fotos del contenido (con alt); las capas decorativas (alt="", p. ej. la ventana de Brunch privados) no cuentan.
    const fotos = await page.$$eval('main img:not([alt=""])', (is) => is.map((i) => i.getAttribute('src')));
    expect(fotos.length, p).toBeGreaterThan(1);
    for (const f of fotos) expect(f, p).toMatch(/^assets\/img\/v2\//);
    // La misma foto no se repite en una página.
    expect(new Set(fotos).size, p).toBe(fotos.length);
  }
});

for (const archivo of [...PAGINAS, ...NUEVAS]) test(`${archivo}: sin marcado heredado`, async ({ page }) => {
  const resp = await page.goto(`/${archivo}`);
  for (const sel of ['.page-hero', '.section-pad', '.section-header', '.badge', '.btn-gold', '.btn-outline', '.btn-primary', '.menu-table', '.menu-card', '.btn-add-cart-sm', '.reveal']) {
    await expect(page.locator(`main ${sel}`), sel).toHaveCount(0);
  }
  // El HTML escrito no lleva estilos ni manejadores en línea (los estilos que ponen GSAP o main.js no cuentan).
  const fuente = await resp.text();
  const main = fuente.slice(fuente.indexOf('<main'), fuente.indexOf('</main>'));
  expect(main).not.toMatch(/<style|\sstyle=|\sonclick=|var\(--color-/);
  expect(fuente).not.toMatch(/var\(--color-|var\(--shadow-|var\(--radius-|var\(--font-/);
  // Solo la home lleva un bloque <style> propio (su historia en 7 secciones, ya en el sistema nuevo).
  if (archivo !== 'index.html') expect(fuente.slice(0, fuente.indexOf('</head>'))).not.toContain('<style');
});

test('styles.css ya no tiene el puente con el marcado anterior', () => {
  const css = readFileSync(new URL('../ny-workcafe/assets/css/styles.css', import.meta.url), 'utf8');
  expect(css).not.toMatch(/Puente con el marcado|--color-|\.page-hero|\.section-pad|\.btn-gold|\.menu-table|\.price-card|\.btn-add-cart/);
});

test('el grupo flotante no tapa lo último que se lee ni lo que recibe el foco', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'se comprueba a 390 px');
  for (const p of [...PAGINAS, ...NUEVAS]) {
    await page.goto(`/${p}`);
    const tapados = await page.evaluate(() => {
      const g = document.querySelector('.float-group').getBoundingClientRect();
      const pisa = (el) => {
        const r = el.getBoundingClientRect();
        return r.left < g.right && r.right > g.left && r.top < g.bottom && r.bottom > g.top;
      };
      // Lo último del contenido principal y cualquier control que el teclado alcance.
      const ultimos = [...document.querySelectorAll('main a, main button, main p, main h2, main input, main select, main textarea')];
      const fuera = [];
      for (const el of [...ultimos.slice(-4), ...ultimos.filter((e) => e.matches('a, button, input, select, textarea')).slice(0, 40)]) {
        if (!el.getClientRects().length) continue;
        el.scrollIntoView({ block: 'end', behavior: 'instant' });
        if (pisa(el)) fuera.push(el.outerHTML.slice(0, 80));
      }
      return fuera;
    });
    expect(tapados, p).toEqual([]);
  }
});

test('Nosotros: sin tres bandas oscuras seguidas al final (el CTA final es claro)', async ({ page }) => {
  await page.goto('/nosotros.html');
  const fondos = await page.evaluate(() => {
    const oscuro = (el) => {
      const [r, g, b] = getComputedStyle(el).backgroundColor.match(/\d+/g).map(Number);
      return 0.2126 * r + 0.7152 * g + 0.0722 * b < 100;
    };
    return [...document.querySelectorAll('main > section'), document.querySelector('.site-footer')].map(oscuro);
  });
  for (let i = 2; i < fondos.length; i++) expect(fondos.slice(i - 2, i + 1), `bandas ${i - 2}–${i}`).not.toEqual([true, true, true]);
  await expect(page.locator('main > section').last()).toHaveClass(/cta-final--claro/);
});

test('Brunch privados no repite la foto del hero de Nosotros ni una foto dentro de la página', async ({ page }) => {
  const fotos = async (archivo) => {
    await page.goto(`/${archivo}`);
    return page.$$eval('main img', (is) => is.map((i) => i.getAttribute('src').replace(/-\d+\.webp$/, '')));
  };
  const base = (u) => u.replace(/-\d+\.webp$/, '');
  // Brunch privados abre con el letrero de estación y su foto (cafe4); Nosotros, con el letrero y la primera parada.
  await page.goto('/brunch-privados.html');
  await expect(page.locator('.cat-hero')).toHaveCount(0);
  const heroBp = base(await page.locator('header.estacion img[fetchpriority="high"]').getAttribute('src'));
  await page.goto('/brunch.html');
  await expect(page.locator('.cat-hero')).toHaveCount(0);
  await page.goto('/nosotros.html');
  const primeraNos = base(await page.locator('main img').first().getAttribute('src'));
  expect(heroBp).not.toBe(primeraNos);
  // El collage del local tampoco repite el de Nosotros (mismas fotos en el mismo orden).
  const collage = async (archivo) => { await page.goto(`/${archivo}`); return page.$$eval('.galeria img', (is) => is.map((i) => i.getAttribute('src').replace(/-\d+\.webp$/, ''))); };
  const [cBp, cNos] = [await collage('brunch-privados.html'), await collage('nosotros.html')];
  expect(cBp[0]).not.toBe(cNos[0]);
  expect(cBp.filter((f) => cNos.includes(f)).length, `${cBp} / ${cNos}`).toBeLessThanOrEqual(1);
  const bp = await fotos('brunch-privados.html');
  expect(bp.length).toBe(new Set(bp).size);
  await expect(page.locator('.paquete__horas')).toHaveCount(0);
  await expect(page.locator('.paquete__desc')).toHaveCount(3);
});

test('cada srcset lista todas las variantes que existen y ningún sizes es redundante', async ({ page }) => {
  const v2 = readdirSync(new URL('../ny-workcafe/assets/img/v2/', import.meta.url));
  for (const p of [...PAGINAS, ...NUEVAS, ...ARTICULOS.map((a) => a.archivo)]) {
    await page.goto(`/${p}`);
    const imgs = await page.$$eval('img[srcset]', (is) => is.map((i) => ({ srcset: i.getAttribute('srcset'), sizes: i.getAttribute('sizes') ?? '' })));
    for (const { srcset, sizes } of imgs) {
      const m = srcset.match(/assets\/img\/v2\/(.+?)-\d+\.webp/);
      if (!m) continue;
      const nombre = decodeURIComponent(m[1]);
      const existen = v2.filter((f) => f.startsWith(`${nombre}-`) && /^\d+\.webp$/.test(f.slice(nombre.length + 1)))
        .map((f) => Number(f.slice(nombre.length + 1, -5))).sort((a, b) => a - b);
      const listados = [...srcset.matchAll(/ (\d+)w/g)].map((x) => Number(x[1]));
      expect(listados, `${p}: ${nombre}`).toEqual(existen);
      const partes = sizes.split(',').map((x) => x.trim());
      const ultimo = partes.at(-1);
      expect(partes.slice(0, -1).some((x) => x.endsWith(` ${ultimo}`)), `${p}: sizes="${sizes}"`).toBe(false);
    }
    // <source srcset>: cada ancho listado existe en disco (con descriptor w) y lleva sizes; puede ser un subconjunto
    // si es una elección deliberada para móvil (la imagen del LCP; ver docs/superpowers/specs/2026-11-28-verificacion.md, carta vitrina).
    const fuentes = await page.$$eval('source[srcset][media]', (ss) => ss.map((x) => ({ srcset: x.getAttribute('srcset'), sizes: x.getAttribute('sizes') ?? '' })));
    for (const { srcset, sizes } of fuentes) {
      if (!/assets\/img\/v2\//.test(srcset)) continue;
      expect(sizes, `${p}: <source> sin sizes`).not.toBe('');
      for (const item of srcset.split(',').map((x) => x.trim())) {
        const m = item.match(/assets\/img\/v2\/(.+?)-(\d+)\.webp (\d+)w$/);
        expect(m, `${p}: "${item}" sin descriptor w`).toBeTruthy();
        expect(m[2], item).toBe(m[3]);
        expect(v2, item).toContain(`${decodeURIComponent(m[1])}-${m[2]}.webp`);
      }
    }
  }
});

// El CSS de la carta vitrina y de los interiores va en hojas propias: la home y las demás páginas no pagan esos bytes
// (styles.css bloquea el render; con 77 KB la home subió ~0,5 s de LCP).
test('CSS por página: styles.css no crece y la home no carga metro/carta/interiores', () => {
  const css = (n) => readFileSync(new URL(`../ny-workcafe/assets/css/${n}`, import.meta.url), 'utf8');
  const html = (n) => readFileSync(new URL(`../ny-workcafe/${n}`, import.meta.url), 'utf8');
  expect(Buffer.byteLength(css('styles.css'))).toBeLessThanOrEqual(48 * 1024); // main: 45,7 KB
  const hojas = (h) => [...h.matchAll(/<link rel="stylesheet" href="assets\/css\/([\w.-]+)"/g)].map((m) => m[1]);
  const MENUS = ['bebidas-frias', 'bebidas-calientes', 'bebidas-saludables', 'jugos-naturales', 'sodas-saborizadas', 'panaderia', 'reposteria', 'brunch'];
  const INTERIORES = ['brunch-privados', 'nosotros', 'blog', ...ARTICULOS.map((a) => a.archivo.replace('.html', ''))];
  for (const n of MENUS) expect(hojas(html(`${n}.html`)), n).toEqual(expect.arrayContaining(['styles.css', 'metro.css', 'carta.css']));
  for (const n of INTERIORES) expect(hojas(html(`${n}.html`)), n).toEqual(expect.arrayContaining(['styles.css', 'metro.css', 'interiores.css']));
  for (const n of MENUS) expect(hojas(html(`${n}.html`)), n).not.toContain('interiores.css');
  for (const n of INTERIORES) expect(hojas(html(`${n}.html`)), n).not.toContain('carta.css');
  const home = hojas(html('index.html'));
  for (const f of ['metro.css', 'carta.css', 'interiores.css', 'carta-pagina.css']) expect(home, f).not.toContain(f);
  // carta.html: letrero (metro.css) y su hoja propia, ni la vitrina ni los interiores.
  expect(hojas(html('carta.html'))).toEqual(['tokens.css', 'fonts.css', 'styles.css', 'metro.css', 'carta-pagina.css']);
  for (const n of [...MENUS, ...INTERIORES]) expect(hojas(html(`${n}.html`)), n).not.toContain('carta-pagina.css');
});
