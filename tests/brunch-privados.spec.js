import { test, expect } from '@playwright/test';
import { readdirSync, statSync } from 'node:fs';
import { NUEVO } from './paginas.js';

// Brunch privados (2026-12-14): letrero de estación sobre la foto, tipos de evento que preseleccionan el formulario,
// "En todos los paquetes", tres paquetes con "Elegir" y precio por persona (bloque JSON #precios-paquetes, vacío hasta
// que el dueño dé los precios) y "Cotiza tu evento", que valida y arma el mensaje de WhatsApp (assets/js/cotiza.js).

const URL_PAGINA = '/brunch-privados.html';
const WA = 'https://wa.me/573102017139';

// Sirve la página con otro bloque de precios (fixture): así se prueban los dos estados sin tocar el HTML.
async function conPrecios(page, precios) {
  await page.route('**/brunch-privados.html', async (route) => {
    const r = await route.fetch();
    const html = await r.text();
    const nuevo = html.replace(/(<script type="application\/json" id="precios-paquetes">)[\s\S]*?(<\/script>)/, `$1${JSON.stringify(precios)}$2`);
    if (nuevo === html) throw new Error('no se encontró el bloque #precios-paquetes');
    await route.fulfill({ response: r, body: nuevo });
  });
}

// window.open interceptado: guarda [url, destino] de cada llamada.
const espiarWhatsApp = (page) => page.evaluate(() => {
  window.__abiertas = [];
  window.open = (u, t) => { window.__abiertas.push([u, t]); return null; };
});
const abiertas = (page) => page.evaluate(() => window.__abiertas);

// Una fecha futura fija (no depende del día en que corra la prueba) y su forma larga en el mensaje.
const FECHA = '2030-03-15';
const FECHA_LARGA = 'viernes, 15 de marzo de 2030';

async function llenar(page, datos = {}) {
  const d = { tipo: 'Brunch corporativo', fecha: FECHA, invitados: '12', paquete: 'full', nombre: 'Ana Prueba', correo: 'ana@correo.com', celular: '310 000 0000', comentario: 'Mañana, con proyector', ...datos };
  await page.selectOption('#tipo-evento', d.tipo);
  await page.fill('#fecha', d.fecha);
  await page.fill('#invitados', d.invitados);
  // La opción (input transparente sobre su etiqueta) se marca como lo haría un clic, con su evento change.
  await page.locator(`input[name="paquete"][value="${d.paquete}"]`).evaluate((r) => { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.fill('#nombre', d.nombre);
  await page.fill('#correo', d.correo);
  await page.fill('#celular', d.celular);
  await page.fill('#comentario', d.comentario);
}
const enviar = (page) => page.locator('#event-form [type="submit"]').click();
// Clic en un tipo o en "Elegir" cuando su entrada (data-reveal, GSAP) ya terminó: a media animación el clic podía caer
// fuera del enlace en movimiento (visto en WebKit).
async function pulsar(loc) {
  await loc.scrollIntoViewIfNeeded();
  await expect.poll(() => loc.evaluate((e) => {
    const r = e.closest('[data-reveal]') || e;
    const s = getComputedStyle(r);
    return +s.opacity === 1 && (s.transform === 'none' || s.transform === 'matrix(1, 0, 0, 1, 0, 0)');
  }), { timeout: 5000 }).toBe(true);
  await loc.click();
}
const textoDe = (url) => new URL(url).searchParams.get('text');

test('estructura: letrero de la línea B, tipos, "En todos los paquetes", paquetes, formulario, pasos y FAQ', async ({ page }) => {
  await page.goto(URL_PAGINA);
  await expect(page.locator('main.linea--brunch')).toHaveCount(1);
  const cab = page.locator('main > header.estacion.estacion--privados');
  await expect(cab.locator('h1')).toHaveText('Brunch privados');
  await expect(cab.locator('.estacion__linea')).toHaveText('B');
  await expect(cab.locator('.estacion__ciudad')).toHaveText(/Línea B\s*·\s*Manizales/);
  // La foto real del salón es la imagen del LCP (la única con prioridad alta).
  await expect(cab.locator('img[fetchpriority="high"]')).toHaveAttribute('src', /assets\/img\/v2\/cafe4-/);
  await expect(page.locator('main img[fetchpriority="high"]')).toHaveCount(1);

  // Orden de las secciones.
  const ids = await page.$$eval('main > section[id]', (ss) => ss.map((s) => s.id));
  expect(ids).toEqual(['tipos', 'incluye', 'paquetes', 'cotiza', 'como-funciona', 'faq']);
  await expect(page.locator('main > section').last()).toHaveClass(/cta-final/);

  // Seis tipos de evento, con los textos de siempre.
  await expect(page.locator('#tipos .evento__nombre')).toHaveText(['Cumpleaños', 'Reuniones de negocio', 'Talleres y workshops', 'Brunch corporativo', 'Networking', 'Lanzamientos']);
  await expect(page.locator('#tipos .evento__desc').first()).toHaveText('Un brunch privado con tu gente para celebrar tu día.');
  for (const a of await page.locator('#tipos a.evento').all()) await expect(a).toHaveAttribute('href', '#cotiza');

  // En todos los paquetes.
  await expect(page.locator('#incluye h2')).toHaveText('En todos los paquetes');
  await expect(page.locator('#incluye .incluye li')).toHaveText(['Espacio privado', 'WiFi de alta velocidad', 'Proyector y pantalla', 'Sistema de audio', 'Snack de bienvenida', 'Grupos de 8 a 25 personas']);

  // Tres paquetes, el Full · Mimosa marcado como "El favorito" (solo él).
  const paquetes = page.locator('#paquetes [data-paquete]');
  await expect(paquetes).toHaveCount(3);
  await expect(paquetes.locator('h3')).toHaveText(['Paquete Básico', 'Paquete Medio', 'Paquete Full · Mimosa']);
  await expect(paquetes.nth(0).locator('ul li')).toHaveText(['Reserva del espacio por 3 horas', 'Bebida pequeña', 'Pan holandés', 'Vaso de fruta']);
  await expect(paquetes.nth(1).locator('ul li')).toHaveText(['Reserva del espacio por 4 horas', 'Bebida mediana', 'Parfait', 'Tostadas a elegir: huevos, tomate o peperoni']);
  await expect(paquetes.nth(2).locator('ul li')).toHaveText(['Reserva del espacio por 4 horas', 'Mimosa de bienvenida', 'Wrap de pollo', 'Bebida mediana', 'Parfait']);
  await expect(page.locator('#paquetes .paquete__favorito')).toHaveCount(1);
  await expect(paquetes.nth(2).locator('.paquete__favorito')).toHaveText('El favorito');
  for (const [i, k] of ['basico', 'medio', 'full'].entries()) {
    const elegir = paquetes.nth(i).locator('a[data-elegir]');
    await expect(elegir).toHaveAttribute('data-elegir', k);
    await expect(elegir).toHaveAttribute('href', '#cotiza');
    await expect(elegir).toHaveAccessibleName(/^Elegir el Paquete /);
  }

  // El formulario: un <form> de verdad, cada campo con su etiqueta.
  const form = page.locator('form#event-form');
  await expect(form).toHaveCount(1);
  await expect(page.locator('#cotiza h2')).toHaveText('Cotiza tu evento');
  for (const [etiqueta, id] of [['Tipo de evento', 'tipo-evento'], ['Fecha', 'fecha'], ['Invitados', 'invitados'], ['Nombre', 'nombre'], ['Correo', 'correo'], ['Celular', 'celular'], ['Comentario', 'comentario']]) {
    await expect(page.locator('#event-form').getByLabel(etiqueta, { exact: false }).first(), etiqueta).toHaveAttribute('id', id);
  }
  for (const id of ['tipo-evento', 'fecha', 'invitados', 'nombre', 'correo', 'celular']) await expect(page.locator(`#${id}`), id).toHaveAttribute('required', '');
  await expect(page.locator('#comentario')).not.toHaveAttribute('required', '');
  await expect(page.locator('#invitados')).toHaveAttribute('min', '8');
  await expect(page.locator('#invitados')).toHaveAttribute('max', '25');
  await expect(page.locator('#correo')).toHaveAttribute('type', 'email');
  await expect(page.locator('#celular')).toHaveAttribute('type', 'tel');
  const opciones = await page.$$eval('#tipo-evento option', (os) => os.map((o) => o.value));
  expect(opciones).toEqual(['', 'Cumpleaños', 'Reunión de negocios', 'Taller o workshop', 'Brunch corporativo', 'Networking', 'Lanzamiento', 'Otro']);
  // Paquete: los tres y "Aún no sé" (marcado de entrada), agrupados en un fieldset con su leyenda.
  await expect(page.getByRole('group', { name: 'Paquete' }).getByRole('radio')).toHaveCount(4);
  await expect(page.getByRole('radio', { name: 'Aún no sé' })).toBeChecked();
  for (const n of ['Básico', 'Medio', 'Full · Mimosa']) await expect(page.getByRole('radio', { name: n })).not.toBeChecked();
  // Cada tipo de evento de la lista tiene su opción en el formulario.
  const tipos = await page.$$eval('#tipos a[data-tipo]', (as) => as.map((a) => a.dataset.tipo));
  for (const t of tipos) expect(opciones, t).toContain(t);

  // Cómo funciona (4 pasos) y las 6 preguntas, con la respuesta de paquetes al día.
  await expect(page.locator('#como-funciona .pasos li')).toHaveCount(4);
  await expect(page.locator('#faq .faq__item')).toHaveCount(6);
  await expect(page.locator('#faq-3')).toContainText('Full · Mimosa');
  await expect(page.locator('#faq-3')).toContainText('tostadas a elegir: huevos, tomate o peperoni');
  await expect(page.locator('#faq-3')).toContainText('proyector y pantalla, sistema de audio y snack de bienvenida');
});

test('un tipo de evento deja ese tipo elegido en el formulario y lleva el foco allí', async ({ page }) => {
  await page.goto(URL_PAGINA);
  for (const [chip, valor] of [['Networking', 'Networking'], ['Talleres y workshops', 'Taller o workshop']]) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await pulsar(page.locator('#tipos a.evento', { hasText: chip }));
    const select = page.locator('#tipo-evento');
    await expect(select).toHaveValue(valor);
    await expect(select).toBeFocused();
    await expect(select).toBeInViewport();
    // Queda debajo del header fijo, no tapado por él.
    await expect.poll(async () => {
      const cab = await page.locator('.site-header').boundingBox();
      const s = await select.boundingBox();
      return s.y >= cab.y + cab.height - 1;
    }, { timeout: 4000 }).toBe(true);
    await expect(page).not.toHaveURL(/#cotiza/); // con JS no salta al ancla
  }
});

test('"Elegir" marca el paquete en el formulario y lleva el foco a esa opción', async ({ page }) => {
  await page.goto(URL_PAGINA);
  for (const [k, nombre] of [['medio', 'Medio'], ['full', 'Full · Mimosa'], ['basico', 'Básico']]) {
    await pulsar(page.locator(`#paquetes a[data-elegir="${k}"]`));
    const radio = page.getByRole('radio', { name: nombre });
    await expect(radio).toBeChecked();
    await expect(radio).toBeFocused();
    await expect(page.locator(`input[name="paquete"][value="${k}"]`).locator('xpath=..')).toBeInViewport();
  }
  // El estimado sigue al paquete elegido (sin precios: por confirmar).
  await expect(page.locator('#estimado')).toHaveText('Paquete Básico: precio por persona por confirmar. Te lo enviamos con la propuesta.');
});

test.describe('validación', () => {
  test('vacío: no abre WhatsApp, marca los seis obligatorios con su mensaje y lleva el foco al primero', async ({ page }) => {
    await page.goto(URL_PAGINA);
    await espiarWhatsApp(page);
    await enviar(page);
    expect(await abiertas(page)).toEqual([]);
    const errores = {
      'tipo-evento': 'Elige el tipo de evento.',
      fecha: 'Elige la fecha del evento.',
      invitados: 'Escribe cuántos invitados vienen.',
      nombre: 'Escribe tu nombre.',
      correo: 'Escribe tu correo.',
      celular: 'Escribe tu celular.',
    };
    for (const [id, msg] of Object.entries(errores)) {
      const campo = page.locator(`#${id}`);
      await expect(campo, id).toHaveAttribute('aria-invalid', 'true');
      await expect(page.locator(`#${id}-error`), id).toHaveText(msg);
      await expect(page.locator(`#${id}-error`), id).toBeVisible();
      // El mensaje forma parte de la descripción accesible del campo.
      await expect(campo, id).toHaveAccessibleDescription(new RegExp(msg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    }
    await expect(page.locator('#comentario')).not.toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#tipo-evento')).toBeFocused();
    await expect(page.locator('#form-estado')).toHaveText('Revisa los 6 campos marcados.');
    // Al corregir un campo, su error se va.
    await page.fill('#nombre', 'Ana');
    await expect(page.locator('#nombre')).not.toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#nombre-error')).toBeHidden();
  });

  test('invitados entre 8 y 25', async ({ page }) => {
    await page.goto(URL_PAGINA);
    await espiarWhatsApp(page);
    for (const [n, ok] of [['7', false], ['26', false], ['0', false], ['12.5', false], ['8', true], ['25', true]]) {
      await llenar(page, { invitados: n });
      await enviar(page);
      if (ok) {
        await expect(page.locator('#invitados'), n).not.toHaveAttribute('aria-invalid', 'true');
      } else {
        await expect(page.locator('#invitados'), n).toHaveAttribute('aria-invalid', 'true');
        await expect(page.locator('#invitados-error'), n).toHaveText('Los paquetes son para grupos de 8 a 25 personas.');
        await expect(page.locator('#invitados'), n).toBeFocused();
      }
    }
    expect((await abiertas(page)).length).toBe(2);
  });

  test('la fecha no puede ser anterior a hoy', async ({ page }) => {
    await page.goto(URL_PAGINA);
    await espiarWhatsApp(page);
    const [hoy, ayer] = await page.evaluate(() => {
      const f = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const d = new Date();
      const a = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
      return [f(d), f(a)];
    });
    await expect(page.locator('#fecha')).toHaveAttribute('min', hoy);
    await llenar(page, { fecha: ayer });
    await enviar(page);
    await expect(page.locator('#fecha')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#fecha-error')).toHaveText('La fecha no puede ser anterior a hoy.');
    expect(await abiertas(page)).toEqual([]);
    await page.fill('#fecha', hoy);
    await enviar(page);
    await expect(page.locator('#fecha')).not.toHaveAttribute('aria-invalid', 'true');
    expect((await abiertas(page)).length).toBe(1);
  });

  test('correo y celular con forma válida', async ({ page }) => {
    await page.goto(URL_PAGINA);
    await espiarWhatsApp(page);
    await llenar(page, { correo: 'ana@correo', celular: 'abc' });
    await enviar(page);
    await expect(page.locator('#correo-error')).toHaveText('Revisa el correo: debe verse como nombre@correo.com.');
    await expect(page.locator('#celular-error')).toHaveText('Revisa el celular: escribe solo números (al menos 7).');
    await expect(page.locator('#form-estado')).toHaveText('Revisa los 2 campos marcados.');
    await page.fill('#celular', '12345');
    await expect(page.locator('#celular')).toHaveAttribute('aria-invalid', 'true');
    await page.fill('#correo', 'ana@correo.com');
    await page.fill('#celular', '+57 (310) 000-0000');
    await enviar(page);
    expect((await abiertas(page)).length).toBe(1);
  });
});

test('el mensaje de WhatsApp lleva cada dato tal cual, al número de la casa y en otra pestaña', async ({ page }) => {
  await page.goto(URL_PAGINA);
  await espiarWhatsApp(page);
  await llenar(page);
  await enviar(page);
  const [[url, destino]] = await abiertas(page);
  expect(url.startsWith(`${WA}?text=`)).toBe(true);
  expect(destino).toBe('_blank');
  expect(textoDe(url)).toBe([
    'Hola NY Workcafe! Me interesa un evento privado:',
    '👤 Nombre: Ana Prueba',
    '📞 Teléfono: 310 000 0000',
    '✉️ Correo: ana@correo.com',
    '🎉 Tipo de evento: Brunch corporativo',
    '📦 Paquete de interés: Paquete Full · Mimosa',
    '👥 Personas: 12',
    `📅 Fecha preferida: ${FECHA_LARGA}`,
    '📝 Detalles: Mañana, con proyector',
  ].join('\n'));
  await expect(page.locator('#form-estado')).toContainText('abrimos WhatsApp');

  // "Aún no sé" y sin comentario: "Por definir" y sin línea de detalles.
  await espiarWhatsApp(page);
  await llenar(page, { paquete: '', comentario: '', tipo: 'Otro', nombre: '  Luis  ' });
  await enviar(page);
  const texto = textoDe((await abiertas(page))[0][0]);
  expect(texto).toContain('📦 Paquete de interés: Por definir');
  expect(texto).toContain('🎉 Tipo de evento: Otro');
  expect(texto).toContain('👤 Nombre: Luis\n');
  expect(texto).not.toContain('📝');
  expect(texto).not.toContain('💰');
});

test('sin precios: cada paquete dice "por confirmar" y no aparece ningún importe', async ({ page }) => {
  await page.goto(URL_PAGINA);
  const datos = JSON.parse(await page.locator('#precios-paquetes').textContent());
  expect(datos).toEqual({ basico: null, medio: null, full: null });
  await expect(page.locator('#paquetes [data-precio-out]')).toHaveText(Array(3).fill('Precio por persona: por confirmar'));
  expect(await page.locator('main').innerText()).not.toMatch(/\$\s?\d/);
  await expect(page.locator('#estimado')).toHaveText('Los precios por persona están por confirmar: te los enviamos con la propuesta.');
  await pulsar(page.locator('#paquetes a[data-elegir=\"medio\"]'));
  await page.fill('#invitados', '12');
  await expect(page.locator('#estimado')).toHaveText('Paquete Medio: precio por persona por confirmar. Te lo enviamos con la propuesta.');
});

test('con precios (fixture): "$X por persona" en cada tarjeta y total de referencia = precio × invitados', async ({ page }) => {
  await conPrecios(page, { basico: 38000, medio: 52000, full: 65000 });
  await page.goto(URL_PAGINA);
  await expect(page.locator('#paquetes [data-precio-out]')).toHaveText(['$38.000 por persona', '$52.000 por persona', '$65.000 por persona']);
  await expect(page.locator('#estimado')).toHaveText('Elige un paquete para ver su precio de referencia.');
  await pulsar(page.locator('#paquetes a[data-elegir=\"medio\"]'));
  await expect(page.locator('#estimado')).toHaveText('Paquete Medio: $52.000 por persona. Escribe cuántos invitados vienen para ver el total.');
  await page.fill('#invitados', '12');
  await expect(page.locator('#estimado')).toHaveText('Paquete Medio: $52.000 por persona × 12 invitados = $624.000. Es una referencia: el valor final va en la propuesta.');
  // Fuera de 8-25 no hay total.
  await page.fill('#invitados', '30');
  await expect(page.locator('#estimado')).not.toContainText('=');
  // Cambiar de paquete con el teclado recalcula.
  await page.fill('#invitados', '20');
  await page.getByRole('radio', { name: 'Medio' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Full · Mimosa' })).toBeChecked();
  await expect(page.locator('#estimado')).toContainText('$65.000 por persona × 20 invitados = $1.300.000');
  // El mensaje lleva la referencia.
  await espiarWhatsApp(page);
  await llenar(page, { paquete: 'medio', invitados: '12' });
  await enviar(page);
  const texto = textoDe((await abiertas(page))[0][0]);
  expect(texto).toContain('📦 Paquete de interés: Paquete Medio\n👥 Personas: 12\n');
  expect(texto).toContain('💰 Referencia: $52.000 por persona × 12 = $624.000\n📝 Detalles: Mañana, con proyector');
});

test('con un solo precio (fixture): los demás siguen "por confirmar"', async ({ page }) => {
  await conPrecios(page, { basico: null, medio: '', full: 70000 });
  await page.goto(URL_PAGINA);
  await expect(page.locator('#paquetes [data-precio-out]')).toHaveText(['Precio por persona: por confirmar', 'Precio por persona: por confirmar', '$70.000 por persona']);
  await pulsar(page.locator('#paquetes a[data-elegir=\"basico\"]'));
  await page.fill('#invitados', '10');
  await expect(page.locator('#estimado')).toHaveText('Paquete Básico: precio por persona por confirmar. Te lo enviamos con la propuesta.');
});

// AA: los textos del letrero contra el píxel más claro detrás (textos ocultos, captura de su caja, como en
// carta-pagina.spec.js); el resto contra el primer fondo opaco de sus antepasados.
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const L = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);

test('contraste AA: el letrero sobre la foto', async ({ page }) => {
  await page.goto(URL_PAGINA, { waitUntil: 'load' });
  const foto = page.locator('.privados__foto img');
  await expect.poll(() => foto.evaluate((e) => e.complete && e.naturalWidth > 0)).toBe(true);
  await foto.evaluate((e) => e.decode());
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900); // fin de la entrada (data-reveal)
  for (const sel of ['#bp-title', '.estacion--privados .estacion__ciudad', '.estacion--privados .lede', '.privados__datos', '.estacion--privados .acciones .cta-link']) {
    const el = page.locator(sel);
    const est = await el.evaluate((e) => { const c = getComputedStyle(e); return { c: c.color.match(/[\d.]+/g).map(Number), px: parseFloat(c.fontSize), peso: +c.fontWeight }; });
    const caja = await el.boundingBox();
    const tapa = await page.addStyleTag({ content: `${sel}, ${sel} * { color: transparent !important; }` });
    const png = (await page.screenshot({ clip: caja, animations: 'disabled' })).toString('base64');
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
      const li = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const Lu = (r, g, b) => 0.2126 * li(r) + 0.7152 * li(g) + 0.0722 * li(b);
      const a = c.length > 3 ? c[3] : 1;
      let m = 99;
      for (let i = 0; i < d.length; i += 4) {
        const fg = [0, 1, 2].map((k) => c[k] * a + d[i + k] * (1 - a));
        const l1 = Lu(...fg), l2 = Lu(d[i], d[i + 1], d[i + 2]);
        m = Math.min(m, (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05));
      }
      return m;
    }, [png, est.c]);
    const grande = est.px >= 24 || (est.px >= 18.66 && est.peso >= 700);
    expect(peor, `${sel} (${est.px}px)`).toBeGreaterThanOrEqual(grande ? 3 : 4.5);
  }
});

test('contraste AA: tipos, paquetes, formulario (con errores, opción elegida y estimado)', async ({ page }) => {
  await conPrecios(page, { basico: 38000, medio: 52000, full: 65000 });
  await page.goto(URL_PAGINA);
  await espiarWhatsApp(page);
  await page.fill('#correo', 'x');
  await enviar(page); // muestra los errores y el estado
  await pulsar(page.locator('#paquetes a[data-elegir=\"full\"]'));
  // La tarjeta elegida se llena de café con leche: se mide con el llenado terminado (a medias, el texto ya es tinta).
  await expect(page.locator('[data-paquete="full"]')).toHaveClass(/is-lleno/);
  const pares = await page.evaluate(() => {
    const sels = ['.evento__nombre', '.evento__desc', '#tipos .lede', '.incluye li', '#incluye .lede', '.paquete h3', '.paquete__desc', '.paquete li', '.paquete__precio',
      '.paquete__precio .precio', '.paquete__favorito', '.paquete .btn', '.paquetes__nota', '.paquetes__nota a', '.cotiza__notas li', '.cotiza .lede', '.form__ayuda',
      '.form__grupo legend', '.campo label', '.campo__ayuda', '.campo__opcional', '.campo__error', '.campo input', '.campo select', '.campo textarea', '.opcion span',
      '.estimado__etq', '.estimado__valor', '.form__estado', '.cotiza__form .btn'];
    const rgba = (s) => s.match(/[\d.]+/g).map(Number);
    const fondo = (el) => {
      for (let e = el; e; e = e.parentElement) {
        const c = rgba(getComputedStyle(e).backgroundColor);
        if ((c[3] ?? 1) > 0.99) return c;
      }
      return [255, 255, 255];
    };
    return sels.flatMap((s) => [...document.querySelectorAll(s)].filter((el) => el.getClientRects().length).map((el) => {
      const cs = getComputedStyle(el);
      return { s, c: rgba(cs.color), f: fondo(el), px: parseFloat(cs.fontSize), peso: +cs.fontWeight };
    }));
  });
  expect(pares.length).toBeGreaterThan(60);
  for (const { s, c, f, px, peso } of pares) {
    const a = c[3] ?? 1;
    const fg = [0, 1, 2].map((k) => c[k] * a + f[k] * (1 - a));
    const [l1, l2] = [L(fg), L(f)];
    const razon = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    const grande = px >= 24 || (px >= 18.66 && peso >= 700);
    expect(razon, `${s} ${c} sobre ${f}`).toBeGreaterThanOrEqual(grande ? 3 : 4.5);
  }
  // Borde de los controles y de las opciones sin elegir: >= 3:1 sobre el carbón (WCAG 1.4.11).
  const bordes = await page.$$eval('.campo input, .opcion:not(:has(:checked)) span', (els) => els.map((e) => getComputedStyle(e).borderTopColor));
  const carbon = [27, 26, 24];
  for (const b of bordes) {
    const c = b.match(/[\d.]+/g).map(Number);
    const a = c[3] ?? 1;
    const fg = [0, 1, 2].map((k) => c[k] * a + carbon[k] * (1 - a));
    const razon = (Math.max(L(fg), L(carbon)) + 0.05) / (Math.min(L(fg), L(carbon)) + 0.05);
    expect(razon, b).toBeGreaterThanOrEqual(3);
  }
});

test('teclado: los tipos y las opciones muestran el foco y se operan sin ratón', async ({ page, browserName }) => {
  await page.goto(URL_PAGINA);
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  await page.locator('#tipos a.evento').first().focus();
  await page.keyboard.press(tab);
  const segundo = page.locator('#tipos a.evento').nth(1);
  await expect(segundo).toBeFocused();
  const anillo = await segundo.evaluate((e) => { const s = getComputedStyle(e); return [s.outlineStyle, parseFloat(s.outlineWidth)]; });
  expect(anillo[0]).not.toBe('none');
  expect(anillo[1]).toBeGreaterThan(0);
  await page.keyboard.press('Enter');
  await expect(page.locator('#tipo-evento')).toBeFocused();
  await expect(page.locator('#tipo-evento')).toHaveValue('Reunión de negocios');

  // "Elegir" con Enter; luego las flechas cambian de opción y el anillo se ve en la opción enfocada.
  await page.locator('#paquetes a[data-elegir="basico"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('radio', { name: 'Básico' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Medio' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Medio' })).toBeFocused();
  const span = page.locator('input[name="paquete"][value="medio"] + span');
  const foco = await span.evaluate((e) => { const s = getComputedStyle(e); return [s.outlineStyle, parseFloat(s.outlineWidth)]; });
  expect(foco[0]).not.toBe('none');
  expect(foco[1]).toBeGreaterThan(0);
  // Objetivos táctiles de al menos 44 px de alto (tipos, opciones, botones).
  for (const sel of ['#tipos a.evento', '.opcion span', '#paquetes a[data-elegir]', '#event-form [type="submit"]']) {
    const alto = await page.locator(sel).first().evaluate((e) => e.getBoundingClientRect().height);
    expect(alto, sel).toBeGreaterThanOrEqual(44);
  }
});

test('sin desbordamiento horizontal a 390 y 1440 (también con errores y precios)', async ({ page }) => {
  await conPrecios(page, { basico: 138000, medio: 152000, full: 165000 });
  for (const [width, height] of [[390, 844], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    await espiarWhatsApp(page);
    await page.fill('#correo', 'x');
    await enviar(page);
    await pulsar(page.locator('#paquetes a[data-elegir=\"full\"]'));
    await page.fill('#invitados', '25');
    const r = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, vista: window.innerWidth }));
    expect(r.ancho, `${width}`).toBeLessThanOrEqual(r.vista);
  }
});

test('no guarda nada ni habla con otros servicios al cotizar', async ({ page }) => {
  const fuera = [];
  page.on('request', (r) => { if (!r.url().startsWith(new URL(NUEVO).origin) && !r.url().startsWith('data:')) fuera.push(r.url()); });
  await page.goto(URL_PAGINA);
  const antes = await page.evaluate(() => ({ local: Object.keys(localStorage), sesion: Object.keys(sessionStorage), cookies: document.cookie }));
  await espiarWhatsApp(page);
  await llenar(page);
  await enviar(page);
  expect((await abiertas(page)).length).toBe(1);
  const despues = await page.evaluate(() => ({ local: Object.keys(localStorage), sesion: Object.keys(sessionStorage), cookies: document.cookie }));
  expect(despues).toEqual(antes);
  expect(fuera).toEqual([]);
});

test('sin JS: el formulario valida con el navegador y abre WhatsApp con un saludo, sin datos en la URL', async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto(`${NUEVO}${URL_PAGINA}`);
  const form = page.locator('#event-form');
  await expect(form).toHaveAttribute('action', WA);
  await expect(form).toHaveAttribute('method', 'get');
  await expect(form).toHaveAttribute('target', '_blank');
  // Solo viajan el saludo y la opción de paquete: ningún campo personal lleva name.
  const nombres = await page.$$eval('#event-form [name]', (els) => [...new Set(els.map((e) => e.name))]);
  expect(nombres.sort()).toEqual(['paquete', 'text']);
  await expect(page.locator('#event-form input[name="text"]')).toHaveValue('Hola NY Workcafe! Me interesa un evento privado.');
  // Validación nativa: vacío no pasa; completo, sí.
  expect(await form.evaluate((f) => f.checkValidity())).toBe(false);
  await page.selectOption('#tipo-evento', 'Cumpleaños');
  await page.fill('#fecha', FECHA);
  await page.fill('#invitados', '30');
  await page.fill('#nombre', 'Ana');
  await page.fill('#correo', 'ana@correo.com');
  await page.fill('#celular', '3100000000');
  expect(await form.evaluate((f) => f.checkValidity())).toBe(false); // 30 invitados
  await page.fill('#invitados', '10');
  expect(await form.evaluate((f) => f.checkValidity())).toBe(true);
  // El aviso va en un <noscript> dentro del formulario (Playwright sin JS no siempre lo pinta: se mira el marcado).
  expect(await page.locator('#event-form noscript').evaluate((n) => n.textContent)).toContain('Sin JavaScript, el botón abre WhatsApp');
  // Las tarjetas y los tipos siguen llevando al formulario.
  await expect(page.locator('#paquetes [data-precio-out]').first()).toHaveText('Precio por persona: por confirmar');
  await ctx.close();
});

test.describe('movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });
  test('sin zoom de la foto, todo visible y el salto al formulario es inmediato', async ({ page }) => {
    await page.goto(URL_PAGINA);
    expect(await page.evaluate(() => document.documentElement.dataset.motion)).toBe('reduced');
    expect(await page.locator('.privados__foto img').evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
    const ocultos = await page.$$eval('[data-reveal]', (els) => els.filter((e) => +getComputedStyle(e).opacity < 1).length);
    expect(ocultos).toBe(0);
    await pulsar(page.locator('#tipos a.evento', { hasText: 'Cumpleaños' }));
    // Sin animación: el control ya está a la vista en el mismo instante.
    const visto = await page.evaluate(() => { const r = document.getElementById('tipo-evento').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
    expect(visto).toBe(true);
    await expect(page.locator('#tipo-evento')).toHaveValue('Cumpleaños');
    const transiciones = await page.$$eval('.evento, .opcion span', (els) => [...new Set(els.map((e) => parseFloat(getComputedStyle(e).transitionDuration)))]);
    for (const t of transiciones) expect(t).toBeLessThan(0.01);
  });
});

// ── Inmersivo (2026-12-15): paquetes seleccionables que se llenan de café con leche (cotiza.js) y los efectos de
// assets/js/privados.js (vertido de las fotos, granos, vapor, inclinación), que llegan después del load. ──
const efectosListos = (page) => page.waitForFunction(() => window.NYWPrivados && NYWPrivados.estado().listo, null, { timeout: 10000 });
const tarjeta = (page, k) => page.locator(`#paquetes [data-paquete="${k}"]`);
const pulsada = (page, k) => tarjeta(page, k).locator('.paquete__sel');
// Clic en la tarjeta, sobre su descripción (no en "Elegir"), cuando su entrada ya terminó.
async function elegirTarjeta(page, k) {
  const t = tarjeta(page, k);
  await t.scrollIntoViewIfNeeded();
  await expect.poll(() => t.evaluate((e) => +getComputedStyle(e).opacity === 1 && ['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(getComputedStyle(e).transform)), { timeout: 5000 }).toBe(true);
  // Un clic real en ese punto (el botón que cubre la tarjeta lo recibe; Playwright no deja "clicar" el texto tapado).
  const d = await t.locator('.paquete__desc').boundingBox();
  await page.mouse.click(d.x + d.width / 2, d.y + d.height / 2);
}
async function estadoTarjetas(page) {
  return page.evaluate(() => ({
    radio: (document.querySelector('input[name="paquete"]:checked') || {}).value,
    pulsadas: [...document.querySelectorAll('#paquetes .paquete__sel')].map((b) => b.getAttribute('aria-pressed')),
    elegidas: [...document.querySelectorAll('#paquetes [data-paquete].is-elegido')].map((li) => li.dataset.paquete),
  }));
}
// Suma de los layout-shift (sin entrada reciente) desde que carga la página.
const vigilarCLS = (page) => page.addInitScript(() => {
  window.__cls = 0;
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
});
const solapa = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
// Rectángulos de los granos y de los textos de su caja (letrero y sección del collage), en coordenadas de la pantalla.
const granosYTextos = (page) => page.evaluate(() => {
  const rect = (e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; };
  const cajas = [document.querySelector('.estacion--privados'), document.querySelector('.galeria--espejo').closest('section')];
  const textos = cajas.flatMap((c) => [...c.querySelectorAll('h1, h2, h3, p, li, a, label, .btn, .estacion__linea')])
    .filter((e) => !e.closest('.granos') && e.getClientRects().length).map((e) => ({ t: e.textContent.trim().slice(0, 30), ...rect(e) }));
  const granos = [...document.querySelectorAll('.grano > span')].map((g) => rect(g));
  return { textos, granos };
});

test.describe('paquetes seleccionables', () => {
  test('tarjeta ↔ formulario en los dos sentidos; otra tarjeta vacía la anterior y "Aún no sé" las vacía todas', async ({ page }) => {
    await page.goto(URL_PAGINA);
    // Cada tarjeta es un botón con estado, nombrado por su título; "Elegir" sigue siendo el enlace al formulario.
    for (const [k, nombre] of [['basico', 'Paquete Básico'], ['medio', 'Paquete Medio'], ['full', 'Paquete Full · Mimosa']]) {
      await expect(pulsada(page, k)).toHaveAttribute('aria-pressed', 'false');
      await expect(pulsada(page, k)).toHaveAccessibleName(nombre);
      await expect(tarjeta(page, k).getByRole('button', { name: nombre, pressed: false })).toHaveCount(1);
    }
    expect(await estadoTarjetas(page)).toEqual({ radio: '', pulsadas: ['false', 'false', 'false'], elegidas: [] });

    // Tarjeta → formulario.
    await elegirTarjeta(page, 'medio');
    expect(await estadoTarjetas(page)).toEqual({ radio: 'medio', pulsadas: ['false', 'true', 'false'], elegidas: ['medio'] });
    await expect(tarjeta(page, 'medio').locator('.paquete__estado')).toHaveText('✓ Elegido');
    await expect(page.locator('#estimado')).toHaveText('Paquete Medio: precio por persona por confirmar. Te lo enviamos con la propuesta.');
    await expect(page).not.toHaveURL(/#cotiza/); // elegir la tarjeta no salta al formulario
    await elegirTarjeta(page, 'full');
    expect(await estadoTarjetas(page)).toEqual({ radio: 'full', pulsadas: ['false', 'false', 'true'], elegidas: ['full'] });
    await expect(tarjeta(page, 'medio')).not.toHaveClass(/is-lleno|is-tinto/);
    // La misma tarjeta otra vez: se vacía y el formulario vuelve a "Aún no sé".
    await elegirTarjeta(page, 'full');
    expect(await estadoTarjetas(page)).toEqual({ radio: '', pulsadas: ['false', 'false', 'false'], elegidas: [] });

    // Formulario → tarjeta (clic en la opción, como el usuario).
    await page.locator('label.opcion', { hasText: 'Básico' }).click();
    expect(await estadoTarjetas(page)).toEqual({ radio: 'basico', pulsadas: ['true', 'false', 'false'], elegidas: ['basico'] });
    await page.getByRole('radio', { name: 'Básico' }).focus();
    await page.keyboard.press('ArrowRight');
    expect(await estadoTarjetas(page)).toEqual({ radio: 'medio', pulsadas: ['false', 'true', 'false'], elegidas: ['medio'] });
    await page.locator('label.opcion', { hasText: 'Aún no sé' }).click();
    expect(await estadoTarjetas(page)).toEqual({ radio: '', pulsadas: ['false', 'false', 'false'], elegidas: [] });

    // "Elegir" también deja la tarjeta elegida (y lleva al formulario).
    await pulsar(page.locator('#paquetes a[data-elegir="basico"]'));
    await expect(page.getByRole('radio', { name: 'Básico' })).toBeFocused();
    expect(await estadoTarjetas(page)).toEqual({ radio: 'basico', pulsadas: ['true', 'false', 'false'], elegidas: ['basico'] });
    // El mensaje de WhatsApp lleva el paquete de la tarjeta.
    await espiarWhatsApp(page);
    await llenar(page, { paquete: 'basico' });
    await enviar(page);
    expect(textoDe((await abiertas(page))[0][0])).toContain('📦 Paquete de interés: Paquete Básico');
  });

  test('teclado: Tab llega a la tarjeta, se ve el foco, Espacio y Enter la eligen y la sueltan', async ({ page, browserName }) => {
    await page.goto(URL_PAGINA);
    // Desde el "Elegir" de la primera tarjeta, Tab lleva al control de la segunda (el primero de su tarjeta).
    // (Safari de macOS solo tabula por campos de texto si no se usa Opción: Alt+Tab, como en las otras pruebas.)
    const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
    await page.locator('#paquetes a[data-elegir="basico"]').focus();
    await page.keyboard.press(tab);
    const medio = pulsada(page, 'medio');
    await expect(medio).toBeFocused();
    const anillo = await medio.evaluate((e) => { const s = getComputedStyle(e); return { v: e.matches(':focus-visible'), estilo: s.outlineStyle, ancho: parseFloat(s.outlineWidth), color: s.outlineColor }; });
    expect(anillo.v).toBe(true);
    expect(anillo.estilo).not.toBe('none');
    expect(anillo.ancho).toBeGreaterThanOrEqual(2);
    await page.keyboard.press('Space');
    await expect(medio).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('radio', { name: 'Medio' })).toBeChecked();
    await page.keyboard.press('Enter');
    await expect(medio).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('radio', { name: 'Aún no sé' })).toBeChecked();
    // Tab sigue a "Elegir" de esa tarjeta (por encima del botón que cubre la tarjeta).
    await page.keyboard.press(tab);
    await expect(page.locator('#paquetes a[data-elegir="medio"]')).toBeFocused();
    // El botón cubre la tarjeta entera (con su franja) y "Elegir" queda por encima de él.
    const [caja, boton] = await Promise.all([tarjeta(page, 'medio').locator('.paquete__tarjeta').boundingBox(), medio.boundingBox()]);
    expect(boton.width).toBeGreaterThanOrEqual(caja.width - 1);
    expect(boton.height).toBeGreaterThanOrEqual(caja.height - 1);
    const arriba = await page.locator('#paquetes a[data-elegir="medio"]').evaluate((a) => {
      const r = a.getBoundingClientRect();
      return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest('a') === a;
    });
    expect(arriba).toBe(true);
  });

  test('lleno: café con leche de fondo, "✓ Elegido" y todos los textos de la tarjeta en AA', async ({ page }) => {
    await conPrecios(page, { basico: 38000, medio: 52000, full: 65000 });
    await page.goto(URL_PAGINA);
    for (const k of ['basico', 'medio', 'full']) {
      await elegirTarjeta(page, k);
      await expect(tarjeta(page, k)).toHaveClass(/is-lleno/);
      await page.mouse.move(2, 2); // sin el brillo del cursor encima
      // El líquido arriba del todo (WebKit, con la página cargada, puede tardar algo más que --d-llenar).
      await expect.poll(() => tarjeta(page, k).locator('.paquete__liquido').evaluate((l) => Math.abs(new DOMMatrix(getComputedStyle(l).transform).m42)), { timeout: 5000 }).toBeLessThan(1);
      await page.waitForTimeout(400);
      const r = await tarjeta(page, k).evaluate((li) => {
        const rgba = (s) => s.match(/[\d.]+/g).map(Number);
        const fondo = (el) => { for (let e = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if ((c[3] ?? 1) > 0.99) return c; } return [255, 255, 255]; };
        const liquido = li.querySelector('.paquete__liquido');
        return {
          tarjeta: getComputedStyle(li.querySelector('.paquete__tarjeta')).backgroundColor,
          liquido: getComputedStyle(liquido).backgroundColor,
          subido: new DOMMatrix(getComputedStyle(liquido).transform).m42,
          pares: [...li.querySelectorAll('h3, .paquete__desc, li, .paquete__precio, .paquete__precio .precio, .btn, .paquete__favorito, .paquete__estado')]
            .map((el) => { const cs = getComputedStyle(el); return { s: el.className || el.tagName, c: rgba(cs.color), f: fondo(el), px: parseFloat(cs.fontSize), peso: +cs.fontWeight }; }),
        };
      });
      expect(r.tarjeta, k).toBe(r.liquido); // lo que se mide es lo que se ve
      expect(Math.abs(r.subido), k).toBeLessThan(1);
      expect(r.pares.length, k).toBeGreaterThan(6);
      for (const { s, c, f, px, peso } of r.pares) {
        const a = c[3] ?? 1;
        const fg = [0, 1, 2].map((i) => c[i] * a + f[i] * (1 - a));
        const razon = (Math.max(L(fg), L(f)) + 0.05) / (Math.min(L(fg), L(f)) + 0.05);
        const grande = px >= 24 || (px >= 18.66 && peso >= 700);
        expect(razon, `${k}: ${s} ${c} sobre ${f}`).toBeGreaterThanOrEqual(grande ? 3 : 4.5);
      }
      await expect(tarjeta(page, k).locator('.paquete__estado')).toBeVisible();
    }
  });
});

test.describe('efectos inmersivos', () => {
  test('llegan después del load: privados.js, su CSS y los granos; nada de terceros', async ({ page }) => {
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    await efectosListos(page);
    const r = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      const rec = performance.getEntriesByType('resource').filter((e) => /privados\.js|privados-efectos\.css|granos-sueltos\/|img\/privados\/(saco|caida)-/.test(e.name));
      return { load: nav.loadEventStart, rec: rec.map((e) => [e.name.split('/').pop(), e.startTime, e.transferSize || e.encodedBodySize]) };
    });
    const nombres = r.rec.map((x) => x[0]);
    expect(nombres).toContain('privados.js');
    expect(nombres).toContain('privados-efectos.css');
    expect(nombres.some((n) => /^grano-\d\.webp$/.test(n))).toBe(true);
    expect(nombres.some((n) => /^saco-[dm]\.webp$/.test(n))).toBe(true);
    for (const [n, t] of r.rec) expect(t, n).toBeGreaterThanOrEqual(r.load);
    // Los granos pesan poco: ≤ 15 KB cada uno.
    for (const f of readdirSync(new URL('../ny-workcafe/assets/img/granos-sueltos/', import.meta.url))) {
      expect(statSync(new URL(`../ny-workcafe/assets/img/granos-sueltos/${f}`, import.meta.url)).size, f).toBeLessThanOrEqual(15 * 1024);
    }
  });

  test('granos: decorativos (aria-hidden, sin eventos), pocos y nunca sobre un texto, también al hacer scroll y con el cursor', async ({ page }, info) => {
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    await efectosListos(page);
    const estrecho = page.viewportSize().width < 768;
    const n = await page.locator('.grano').count();
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThanOrEqual(estrecho ? 2 : 4); // solo en el collage: la cabecera lleva el saco
    await expect(page.locator('.estacion--privados .grano')).toHaveCount(0);
    for (const c of await page.locator('.granos').all()) {
      await expect(c).toHaveAttribute('aria-hidden', 'true');
      expect(await c.evaluate((e) => getComputedStyle(e).pointerEvents)).toBe('none');
    }
    await expect(page.locator('.granos img')).toHaveCount(0); // de fondo: no son imágenes del contenido
    const fino = !info.project.use.hasTouch;
    const revisar = async (momento) => {
      const { textos, granos } = await granosYTextos(page);
      expect(granos.length).toBe(n);
      for (const g of granos) for (const t of textos) expect(solapa(g, t), `${momento}: un grano sobre "${t.t}"`).toBe(false);
    };
    await revisar('al cargar');
    // El cursor pasa por encima de cada grano del letrero (los empuja) y la página baja hasta el collage.
    const pasarPorGranos = async () => {
      if (!fino) return;
      for (const g of await page.locator('.grano').all()) {
        const b = await g.boundingBox();
        if (!b || b.y < 0 || b.y > page.viewportSize().height) continue;
        await page.mouse.move(b.x + b.width * 0.3, b.y + b.height * 0.3, { steps: 4 });
        await page.waitForTimeout(250);
        await revisar('con el cursor encima');
      }
    };
    await pasarPorGranos();
    for (const y of [150, 400]) {
      await page.evaluate((v) => window.scrollTo(0, v), y);
      await page.waitForTimeout(300);
      await revisar(`scroll ${y}`);
    }
    await page.locator('.galeria--espejo').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(500);
    await revisar('en el collage');
    await pasarPorGranos();
    await page.locator('.galeria--espejo').evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(400);
    await revisar('el collage arriba');
    // Y la página no se ensancha.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  });

  test('con ratón un grano se aparta del cursor y vuelve a su sitio', async ({ page }, info) => {
    test.skip(!!info.project.use.hasTouch, 'sin ratón no hay empuje');
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    await efectosListos(page);
    const g = page.locator('.granos--collage.granos--frente .grano').first();
    const centro = async () => { const b = await g.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    await g.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(900);
    const [x0, y0] = await centro();
    await page.mouse.move(x0 - 30, y0 - 10, { steps: 3 });
    await page.waitForTimeout(700);
    const [x1, y1] = await centro();
    expect(Math.hypot(x1 - x0, y1 - y0)).toBeGreaterThan(12);
    expect(x1).toBeGreaterThan(x0); // se aleja del cursor (que está a su izquierda)
    await page.mouse.move(5, page.viewportSize().height - 5, { steps: 3 });
    await expect.poll(async () => { const [x, y] = await centro(); return Math.hypot(x - x0, y - y0); }, { timeout: 4000 }).toBeLessThan(2);
  });

  test('vertido: cada foto del café se revela una sola vez y queda entera, sin máscara ni corrimientos', async ({ page }) => {
    await vigilarCLS(page);
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    await efectosListos(page);
    const fotos = page.locator('[data-vierte]');
    await expect(fotos).toHaveCount(3); // las del collage (la de "En todos los paquetes" es ahora la ventana)
    expect((await page.evaluate(() => NYWPrivados.estado())).esperando).toBe(3);
    // Antes de entrar: ocultas por la máscara (la ola por debajo), sin data-reveal.
    await expect(page.locator('[data-vierte][data-reveal]')).toHaveCount(0);
    await expect(page.locator('.vierte')).toHaveCount(3);
    let n = 0;
    for (const f of await fotos.all()) {
      await f.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await expect(f).toHaveClass(/is-vertido/, { timeout: 4000 });
      n++;
      expect(await f.evaluate((e) => e.classList.contains('vierte'))).toBe(false);
      const img = await f.locator('img').evaluate((i) => { const s = getComputedStyle(i); return { mask: s.maskImage || s.webkitMaskImage, op: +s.opacity }; });
      expect(img.mask).toBe('none');
      expect(img.op).toBe(1);
      expect(await f.evaluate((e) => getComputedStyle(e, '::after').content)).toBe('none');
    }
    expect(n).toBe(3);
    // Una sola vez: al volver arriba y bajar otra vez no se oculta de nuevo.
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    for (const f of await fotos.all()) await f.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(300);
    await expect(page.locator('.vierte, .is-vertiendo')).toHaveCount(0);
    expect(await page.evaluate(() => NYWPrivados.estado())).toMatchObject({ vertidos: 3, esperando: 0 });
    // Elegir una tarjeta tampoco mueve nada.
    await elegirTarjeta(page, 'full');
    await expect(tarjeta(page, 'full')).toHaveClass(/is-lleno/);
    expect(await page.evaluate(() => window.__cls)).toBeLessThan(0.01);
  });

  test('una foto ya vista (por encima) al arrancar no se oculta', async ({ page }) => {
    // Abre en las preguntas: las fotos del collage quedan por encima (ya vistas) al arrancar los efectos.
    await page.goto(`${URL_PAGINA}#faq`, { waitUntil: 'load' });
    const f = page.locator('.galeria--espejo [data-vierte]').first();
    await efectosListos(page);
    await expect(f).not.toHaveClass(/vierte(?!-)/);
    expect(await f.locator('img').evaluate((i) => getComputedStyle(i).maskImage || getComputedStyle(i).webkitMaskImage)).toBe('none');
  });

  test('vapor sobre la foto del letrero: decorativo y sin eventos', async ({ page }) => {
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    await efectosListos(page);
    const v = page.locator('.privados__foto .vapor');
    await expect(v).toHaveCount(1);
    await expect(v).toHaveAttribute('aria-hidden', 'true');
    expect(await v.evaluate((e) => [getComputedStyle(e).pointerEvents, getComputedStyle(e.firstElementChild).animationName])).toEqual(['none', 'vapor-sube']);
    // La foto del letrero sigue siendo el LCP y nunca se enmascara con el vertido.
    await expect(page.locator('.privados__foto [data-vierte], .privados__foto.vierte')).toHaveCount(0);
  });

  test('con ratón la tarjeta se inclina hacia el cursor (≤ 7°), se levanta y vuelve al salir', async ({ page }, info) => {
    test.skip(!!info.project.use.hasTouch, 'táctil: sin inclinación');
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    await efectosListos(page);
    const li = tarjeta(page, 'medio');
    // La tarjeta con su borde de arriba a 140 px (bajo el header fijo).
    await li.scrollIntoViewIfNeeded();
    await expect.poll(() => li.evaluate((e) => +getComputedStyle(e).opacity === 1 && ['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(getComputedStyle(e).transform)), { timeout: 5000 }).toBe(true);
    await expect.poll(async () => {
      await li.evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 140));
      return li.evaluate((e) => Math.abs(e.getBoundingClientRect().top - 140) < 4);
    }, { timeout: 5000 }).toBe(true);
    const b = await li.boundingBox();
    await page.mouse.move(b.x + b.width * 0.95, b.y + 30, { steps: 5 });
    await page.waitForTimeout(800);
    const t = await li.evaluate((e) => {
      const tr = e.querySelector('.paquete__tarjeta').style.transform;
      const g = (n) => parseFloat((tr.match(new RegExp(`${n}\\((-?[\\d.]+)deg\\)`)) || [0, 0])[1]);
      return { tr, rx: g('rotateX'), ry: g('rotateY'), clase: e.classList.contains('is-inclinado'), brillo: +getComputedStyle(e.querySelector('.paquete__brillo')).opacity };
    });
    expect(t.clase).toBe(true);
    expect(t.ry).toBeGreaterThan(3); // hacia la derecha, donde está el cursor
    expect(t.rx).toBeGreaterThan(3); // y hacia arriba
    expect(Math.max(Math.abs(t.rx), Math.abs(t.ry))).toBeLessThanOrEqual(7);
    expect(t.tr).toContain('translateY(-');
    expect(t.brillo).toBeGreaterThan(0.5);
    await page.mouse.move(b.x - 40, b.y - 40, { steps: 3 });
    await expect.poll(() => li.locator('.paquete__tarjeta').evaluate((e) => e.style.transform), { timeout: 4000 }).toBe('');
  });
});

test.describe('táctil', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('sin inclinación ni empuje; tocar la tarjeta la elige', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'isMobile no se emula en Safari de escritorio');
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    await efectosListos(page);
    expect((await page.evaluate(() => NYWPrivados.estado())).inclinacion).toBe(false);
    await expect(page.locator('.paquete__brillo')).toHaveCount(0);
    expect(await page.locator('.grano').count()).toBeLessThanOrEqual(2);
    const t = tarjeta(page, 'full');
    await t.scrollIntoViewIfNeeded();
    await expect.poll(() => t.evaluate((e) => +getComputedStyle(e).opacity)).toBe(1);
    const d = await t.locator('.paquete__desc').boundingBox();
    await page.touchscreen.tap(d.x + d.width / 2, d.y + d.height / 2);
    await expect(pulsada(page, 'full')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('radio', { name: 'Full · Mimosa' })).toBeChecked();
    expect(await t.locator('.paquete__tarjeta').evaluate((e) => e.style.transform)).toBe('');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});

test.describe('inmersivo con movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });
  test('sin efectos (ni se piden): fotos a la vista, sin granos ni vapor; la tarjeta elegida aparece llena, quieta', async ({ page }) => {
    const pedidos = [];
    page.on('request', (r) => pedidos.push(r.url()));
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    await page.waitForTimeout(800);
    expect(pedidos.filter((u) => /privados\.js|privados-efectos\.css|granos-sueltos|img\/privados\/(saco|caida)-/.test(u))).toEqual([]);
    await expect(page.locator('.granos, .grano, .vapor, .vierte, .paquete__brillo, .saco')).toHaveCount(0);
    for (const f of await page.locator('[data-vierte]').all()) {
      await f.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      expect(await f.locator('img').evaluate((i) => [+getComputedStyle(i).opacity, getComputedStyle(i).maskImage || getComputedStyle(i).webkitMaskImage])).toEqual([1, 'none']);
    }
    const t = tarjeta(page, 'medio');
    await t.scrollIntoViewIfNeeded();
    const b = await t.boundingBox();
    await page.mouse.move(b.x + b.width * 0.9, b.y + 20);
    const d = await t.locator('.paquete__desc').boundingBox();
    await page.mouse.click(d.x + d.width / 2, d.y + d.height / 2);
    // Lleno en el acto, sin transición ni ola en movimiento, y sin inclinación.
    await expect(t).toHaveClass(/is-lleno/, { timeout: 100 });
    const r = await t.evaluate((li) => {
      const l = li.querySelector('.paquete__liquido');
      return { y: new DOMMatrix(getComputedStyle(l).transform).m42, dur: parseFloat(getComputedStyle(l).transitionDuration), ola: getComputedStyle(li.querySelector('.paquete__ola')).animationName, tr: li.querySelector('.paquete__tarjeta').style.transform };
    });
    expect(r).toEqual({ y: 0, dur: 0, ola: 'none', tr: '' });
  });
});

// ── Saco, ventana y características (2026-12-15) ──
// El saco del letrero (privados.js, saco()): render de Blender en el piso de la foto (escritorio) o en la esquina del
// letrero (teléfono). Personas de la foto del letrero, en fracciones de cafe4-banda (x0, y0, x1, y1), medidas sobre la
// foto: el saco nunca va encima de ellas (ni de un texto), con el parallax del cursor (≤ 3 px) incluido.
const PERSONAS = [
  [0, 0.4, 0.245, 1], // la señora de rosado
  [0.235, 0.41, 0.48, 0.86], // rizos y blusa estampada, con sus sillas y zapatos
  [0.44, 0.38, 0.56, 0.78], // la de gafas y el ruedo de su vestido
  [0.52, 0.36, 1, 0.665], // las mesas del fondo, contra la ventana (pies incluidos)
  [0.79, 0.5, 1, 1], // el señor de gris
];
const PARALLAX_SACO = 3;
// Caja opaca del saco (alfa > 24 en su imagen, sin las sombras suaves) y lo protegido, en coordenadas de la pantalla.
const sacoYProtegido = (page, personas) => page.evaluate(async (P) => {
  const caja = document.querySelector('.saco__caja');
  const saco = caja.closest('.saco');
  const url = getComputedStyle(caja.querySelector('.saco__fijo')).backgroundImage.slice(5, -2);
  const img = new Image();
  img.src = url;
  await img.decode();
  const cv = document.createElement('canvas');
  cv.width = img.naturalWidth; cv.height = img.naturalHeight;
  const x = cv.getContext('2d');
  x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, cv.width, cv.height).data;
  let x0 = cv.width, y0 = cv.height, x1 = 0, y1 = 0;
  for (let j = 0; j < cv.height; j++) for (let i = 0; i < cv.width; i++) if (d[(j * cv.width + i) * 4 + 3] > 24) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j); }
  const r = caja.getBoundingClientRect();
  const sx = r.width / cv.width, sy = r.height / cv.height;
  const opaco = { left: r.left + x0 * sx, right: r.left + (x1 + 1) * sx, top: r.top + y0 * sy, bottom: r.top + (y1 + 1) * sy };
  const rect = (e) => { const b = e.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom }; };
  const cab = document.querySelector('.estacion--privados');
  const textos = [...cab.querySelectorAll('h1, h2, h3, p, li, a, label, .btn, .estacion__linea')].filter((e) => e.getClientRects().length).map((e) => ({ t: e.textContent.trim().slice(0, 30), ...rect(e) }));
  const foto = document.querySelector('.privados__foto img');
  const protegidos = [];
  if (saco.classList.contains('saco--d')) {
    // La foto pintada: object-fit cover con su object-position, sobre la caja (ya escalada por el zoom lento).
    const b = foto.getBoundingClientRect();
    const k = Math.max(b.width / 1600, b.height / 1067);
    const W = 1600 * k, H = 1067 * k;
    const [px, py] = getComputedStyle(foto).objectPosition.split(' ').map((v) => parseFloat(v) / 100);
    const L = b.left + (b.width - W) * px, T = b.top + (b.height - H) * py;
    P.forEach(([a, c, e, f], n) => protegidos.push({ t: `persona ${n + 1}`, left: L + a * W, right: L + e * W, top: T + c * H, bottom: T + f * H }));
  } else {
    protegidos.push({ t: 'la foto del letrero', ...rect(document.querySelector('.privados__foto')) });
  }
  return { opaco, textos, protegidos, enc: saco.classList.contains('saco--d') ? 'd' : 'm' };
}, personas);
const amplia = (r, m) => ({ left: r.left - m, right: r.right + m, top: r.top - m, bottom: r.bottom + m });

test.describe('el saco del letrero', () => {
  test('nunca sobre las personas de la foto ni sobre un texto (1440x900, 1366x657, 1024x768, 820x1180, 390x844, 360x740)', async ({ page }, info) => {
    test.skip(info.project.name !== 'escritorio' && info.project.name !== 'webkit', 'recorre los tamaños él mismo');
    for (const [w, h] of [[1440, 900], [1366, 657], [1024, 768], [820, 1180], [390, 844], [360, 740]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(URL_PAGINA, { waitUntil: 'load' });
      await efectosListos(page);
      const est = (await page.evaluate(() => NYWPrivados.estado())).saco;
      expect(est, `${w}x${h}`).not.toBeNull();
      if (est.oculto) continue; // no cabía sin tocar un texto: no se pone (vale)
      await expect(page.locator('.saco')).toHaveAttribute('aria-hidden', 'true');
      expect(await page.locator('.saco').evaluate((e) => getComputedStyle(e).pointerEvents)).toBe('none');
      for (const momento of ['al aparecer', 'tras la caída']) {
        if (momento === 'tras la caída') await page.waitForTimeout(3600);
        const { opaco, textos, protegidos, enc } = await sacoYProtegido(page, PERSONAS);
        expect(enc).toBe(w < 768 ? 'm' : 'd');
        const zona = amplia(opaco, PARALLAX_SACO);
        for (const t of textos) expect(solapa(zona, t), `${w}x${h} ${momento}: el saco sobre "${t.t}"`).toBe(false);
        for (const p of protegidos) expect(solapa(zona, p), `${w}x${h} ${momento}: el saco sobre ${p.t}`).toBe(false);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${w}`).toBeLessThanOrEqual(w);
    }
  });

  test('llega después del load, pesa poco (≤ 150 KB por formato) y el LCP sigue siendo la foto', async ({ page, browserName }) => {
    await page.addInitScript(() => {
      window.__lcp = [];
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp.push(e.element ? e.element.tagName + '.' + (e.element.className || '') + (e.url || '') : e.url); }).observe({ type: 'largest-contentful-paint', buffered: true });
    });
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    await efectosListos(page);
    await expect.poll(() => page.evaluate(() => NYWPrivados.estado().saco && NYWPrivados.estado().saco.listo)).toBe(true);
    const r = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      return { load: nav.loadEventStart, rec: performance.getEntriesByType('resource').filter((e) => /img\/privados\/(saco|caida)-/.test(e.name)).map((e) => [e.name.split('/').pop(), e.startTime]) };
    });
    expect(r.rec.length).toBeGreaterThanOrEqual(2);
    for (const [n, t] of r.rec) expect(t, n).toBeGreaterThanOrEqual(r.load);
    // Solo el formato de esta pantalla.
    const enc = page.viewportSize().width < 768 ? 'm' : 'd';
    expect(r.rec.every(([n]) => n.endsWith(`-${enc}.webp`))).toBe(true);
    const dir = new URL('../ny-workcafe/assets/img/privados/', import.meta.url);
    for (const e of ['d', 'm']) {
      const kb = (statSync(new URL(`saco-${e}.webp`, dir)).size + statSync(new URL(`caida-${e}.webp`, dir)).size) / 1024;
      expect(kb, `saco + caída (${e})`).toBeLessThanOrEqual(150);
    }
    if (browserName === 'webkit') return; // Safari no expone largest-contentful-paint aquí
    // El saco nunca es el LCP; en escritorio sigue siendo la foto del letrero (en el teléfono, como antes, el lede).
    const lcp = await page.evaluate(() => window.__lcp);
    expect(lcp.join(' ')).not.toMatch(/saco|caida/);
    if (enc === 'd') expect(lcp[lcp.length - 1]).toMatch(/cafe4-banda/);
  });

  test('aparece, unos granos caen al montón (la tira llega a su último fotograma) y con ratón se mueve ≤ 3 px', async ({ page }, info) => {
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    await efectosListos(page);
    await expect.poll(() => page.evaluate(() => NYWPrivados.estado().saco.cae), { timeout: 6000 }).toBe(true);
    const caida = page.locator('.saco__caida');
    expect(await caida.evaluate((e) => getComputedStyle(e).animationName)).toBe('saco-cae');
    await expect.poll(() => caida.evaluate((e) => getComputedStyle(e).backgroundPosition), { timeout: 6000 }).toMatch(/^100% /);
    expect(+(await page.locator('.saco__fijo').evaluate((e) => getComputedStyle(e).opacity))).toBe(1);
    if (info.project.use.hasTouch) return;
    // En escritorio el zoom lento va en el mismo punto que el de la foto.
    if (page.viewportSize().width >= 768) {
      const [a, b] = await page.evaluate(() => [document.querySelector('.privados__foto img'), document.querySelector('.saco--d')].map((e) => new DOMMatrix(getComputedStyle(e).transform).a));
      expect(Math.abs(a - b)).toBeLessThan(0.002);
    }
    const mueve = page.locator('.saco__mueve');
    const vp = page.viewportSize();
    for (const [x, y] of [[1, 1], [vp.width - 2, vp.height - 2], [1, vp.height - 2]]) {
      await page.mouse.move(x, y, { steps: 4 });
      await page.waitForTimeout(1200);
      const m = await mueve.evaluate((e) => { const t = new DOMMatrix(getComputedStyle(e).transform); return [t.e, t.f]; });
      expect(Math.abs(m[0])).toBeGreaterThan(1);
      expect(Math.max(Math.abs(m[0]), Math.abs(m[1]))).toBeLessThanOrEqual(PARALLAX_SACO + 0.01);
    }
  });
});

// La ventana de la finca (#incluye): cerrada cuando asoma, abierta cuando su centro llega al centro de la pantalla.
// cotiza.js añade privados-capas.css después del load y, cuando carga, las capas de la ventana.
const capasListas = (page) => page.waitForFunction(() => document.documentElement.dataset.capas === 'listas', null, { timeout: 10000 });
const anguloPostigo = (page, k) => page.locator(`.ventana__postigo--${k} .ventana__hoja`).evaluate((e) => {
  const m = new DOMMatrix(getComputedStyle(e).transform);
  return Math.round((Math.atan2(-m.m13, m.m11) * 180) / Math.PI);
});
test.describe('la ventana de la finca', () => {
  test('con scroll: cerrada al asomar, abierta en el centro, y al revés al volver; la foto se ve por el vano', async ({ page }) => {
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    await efectosListos(page);
    await capasListas(page);
    const fig = page.locator('[data-ventana]');
    const a = (k) => fig.evaluate((e, k) => {
      const r = e.getBoundingClientRect();
      window.scrollTo(0, window.scrollY + r.top - (k === 'asoma' ? innerHeight * 0.95 : innerHeight / 2 - r.height / 2));
    }, k);
    const abre = () => page.evaluate(() => NYWPrivados.estado().ventana);
    await a('asoma');
    await expect.poll(abre).toBe(0);
    await expect(fig).toHaveClass(/is-dentro/);
    expect(Math.abs(await anguloPostigo(page, 'i'))).toBeLessThan(1);
    expect(Math.abs(await anguloPostigo(page, 'd'))).toBeLessThan(1);
    // Cerrada: en el centro del vano está el postigo (la foto queda tapada; z por encima de la foto).
    const z = await page.evaluate(() => [...document.querySelectorAll('.ventana__foto, .ventana__postigo')].map((e) => +getComputedStyle(e).zIndex));
    expect(z[1]).toBeGreaterThan(z[0]);
    await a('centro');
    await expect.poll(abre).toBe(1);
    await expect(fig).not.toHaveClass(/is-dentro/);
    expect(Math.abs(await anguloPostigo(page, 'i'))).toBeGreaterThan(120);
    expect(Math.abs(await anguloPostigo(page, 'd'))).toBeGreaterThan(120);
    // Abierta: por el vano se ve la foto del café, cargada, y nada la tapa en su centro.
    const foto = page.locator('.ventana__foto');
    await expect.poll(() => foto.evaluate((i) => i.complete && i.naturalWidth > 0)).toBe(true);
    const enCentro = await foto.evaluate((i) => { const r = i.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height * 0.4); return e === i; });
    expect(enCentro).toBe(true);
    await expect(foto).toHaveAttribute('alt', 'Clientes trabajando con portátil bajo el letrero NY en metal');
    // A medio camino, a medio abrir; y al volver arriba se cierra otra vez.
    await fig.evaluate((e) => { const r = e.getBoundingClientRect(); window.scrollTo(0, window.scrollY + r.top - innerHeight * 0.72); });
    await expect.poll(async () => { const v = await abre(); return v > 0.05 && v < 0.95; }).toBe(true);
    await a('asoma');
    await expect.poll(abre).toBe(0);
    // Las capas llegan después del load (no le quitan ancho de banda a la foto del letrero), son decorativas (alt vacío)
    // y no dejan la página más ancha.
    const capas = await page.evaluate(() => {
      const load = performance.getEntriesByType('navigation')[0].loadEventStart;
      return { load, rec: performance.getEntriesByType('resource').filter((e) => /img\/privados\/(ventana|postigo)-|privados-capas\.css/.test(e.name)).map((e) => e.startTime) };
    });
    expect(capas.rec.length).toBe(7);
    for (const t of capas.rec) expect(t).toBeGreaterThanOrEqual(capas.load);
    expect(await page.$$eval('.ventana__marco img:not(.ventana__foto)', (els) => els.every((e) => e.getAttribute('alt') === ''))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  });

  test('abierta del todo, sin desbordar la página a 360, 390 y 1440', async ({ page }, info) => {
    test.skip(info.project.name !== 'escritorio', 'recorre los tamaños él mismo');
    for (const [w, h] of [[360, 740], [390, 844], [1440, 900]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(URL_PAGINA, { waitUntil: 'load' });
      await efectosListos(page);
      await capasListas(page);
      await page.locator('[data-ventana]').evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await expect.poll(() => page.evaluate(() => NYWPrivados.estado().ventana)).toBe(1);
      const r = await page.evaluate(() => ({ ancho: document.documentElement.scrollWidth, postigos: [...document.querySelectorAll('.ventana__hoja')].map((e) => { const b = e.getBoundingClientRect(); return [b.left, b.right]; }) }));
      expect(r.ancho, `${w}`).toBeLessThanOrEqual(w);
      for (const [l, rr] of r.postigos) { expect(l, `${w}`).toBeGreaterThanOrEqual(0); expect(rr, `${w}`).toBeLessThanOrEqual(w); }
    }
  });
});

// "En todos los paquetes": al pasar el cursor, el icono se llena de café y hace su gesto, la fila se subraya de oro y el
// texto se corre. No son controles: no entran en el orden del Tab.
const estadoCaracteristica = (li) => li.evaluate((e) => {
  const cafe = getComputedStyle(e.querySelector('.incluye__cafe'), '::before');
  return {
    cafe: new DOMMatrix(cafe.transform === 'none' ? undefined : cafe.transform).m42,
    cafeOpacidad: +cafe.opacity,
    raya: new DOMMatrix(getComputedStyle(e, '::after').transform === 'none' ? undefined : getComputedStyle(e, '::after').transform).a,
    rayaColor: getComputedStyle(e, '::after').backgroundColor,
    texto: new DOMMatrix(getComputedStyle(e.querySelector('.incluye__txt')).transform === 'none' ? undefined : getComputedStyle(e.querySelector('.incluye__txt')).transform).e,
    gestos: [...e.querySelectorAll('[class*="ico__"], .incluye__chorro')].map((g) => getComputedStyle(g).animationName).filter((n) => n !== 'none'),
  };
});
test.describe('características de los paquetes', () => {
  test('al pasar el cursor: se llena de café, hace su gesto, subrayado de oro y texto corrido; sin tab stops', async ({ page }, info) => {
    test.skip(!!info.project.use.hasTouch, 'sin cursor');
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    await efectosListos(page); // el chorro y los gestos están en privados-efectos.css
    await capasListas(page); // el hover, en privados-capas.css
    const items = page.locator('#incluye .incluye li');
    await expect(items).toHaveCount(6);
    await items.first().evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(900);
    const gestos = { 0: 'ico-puerta', 1: 'ico-ola', 2: 'ico-play', 3: 'ico-son', 4: 'ico-miga', 5: 'ico-saluda' };
    for (let i = 0; i < 6; i++) {
      const li = items.nth(i);
      const antes = await estadoCaracteristica(li);
      expect(antes.raya).toBeLessThan(0.01);
      expect(antes.cafe).toBeGreaterThan(10);
      const b = await li.boundingBox();
      await page.mouse.move(b.x + b.width * 0.6, b.y + b.height / 2);
      await page.waitForTimeout(450);
      const durante = await estadoCaracteristica(li);
      expect(durante.gestos, `fila ${i + 1}`).toContain(gestos[i]);
      expect(durante.gestos).toContain('chorro-cae');
      await page.waitForTimeout(700);
      const lleno = await estadoCaracteristica(li);
      expect(Math.abs(lleno.cafe), `fila ${i + 1}: lleno de café`).toBeLessThan(0.5);
      expect(lleno.raya).toBeCloseTo(1, 2);
      expect(lleno.rayaColor).toBe('rgb(197, 160, 90)');
      expect(lleno.texto).toBeGreaterThan(3);
      await page.mouse.move(2, 2);
      await expect.poll(async () => (await estadoCaracteristica(li)).raya).toBeLessThan(0.01);
    }
    // No son enlaces ni controles: ni tabindex ni foco.
    expect(await page.$$eval('#incluye .incluye li, #incluye .incluye li *', (els) => els.filter((e) => e.tabIndex >= 0 || e.hasAttribute('tabindex')).length)).toBe(0);
  });

  test('táctil: cada característica se sirve una vez al entrar en pantalla', async ({ page }, info) => {
    test.skip(!info.project.use.hasTouch, 'solo pantallas táctiles');
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    await efectosListos(page);
    await page.locator('#incluye .incluye').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await expect.poll(() => page.evaluate(() => NYWPrivados.estado().servidos), { timeout: 5000 }).toBe(6);
    await expect.poll(() => page.locator('#incluye .incluye li.is-servido').count(), { timeout: 5000 }).toBe(0);
  });
});

test.describe('ventana y características con movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });
  test('la ventana ya abierta y, al pasar el cursor, solo cambia el color', async ({ page }, info) => {
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    await capasListas(page);
    const fig = page.locator('[data-ventana]');
    await fig.evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => !!window.NYWPrivados && NYWPrivados.estado().listo)).toBe(false);
    await expect(fig).not.toHaveClass(/is-dentro/);
    expect(Math.abs(await anguloPostigo(page, 'i'))).toBe(150);
    expect(Math.abs(await anguloPostigo(page, 'd'))).toBe(150);
    const foto = page.locator('.ventana__foto');
    await foto.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await expect.poll(() => foto.evaluate((i) => i.complete && i.naturalWidth > 0)).toBe(true);
    // Con movimiento reducido también llegan las capas (marco, matera, postigos).
    await expect.poll(() => page.$$eval('.ventana__marco img', (is) => is.every((i) => i.complete && i.naturalWidth > 0))).toBe(true);
    expect(await foto.evaluate((i) => { const r = i.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height * 0.4) === i; })).toBe(true);
    if (info.project.use.hasTouch) return;
    const li = page.locator('#incluye .incluye li').nth(1);
    await li.scrollIntoViewIfNeeded();
    const b = await li.boundingBox();
    await page.mouse.move(b.x + b.width * 0.6, b.y + b.height / 2);
    await page.waitForTimeout(150);
    const e = await estadoCaracteristica(li);
    expect(e.cafeOpacidad).toBe(1); // el círculo ya es café
    expect(e.cafe).toBe(0); // sin subir
    expect(e.rayaColor).toBe('rgb(197, 160, 90)');
    expect(e.raya).toBe(1); // sin crecer
    expect(e.texto).toBe(0); // sin correrse
    expect(e.gestos).toEqual([]);
  });
});
