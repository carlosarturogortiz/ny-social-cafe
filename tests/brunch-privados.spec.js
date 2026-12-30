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

// El formulario va de a un paso (2026-12-29): ir a un paso con sus propios botones.
const enPaso = (page) => page.locator('#event-form').evaluate((f) => Number(f.dataset.enPaso));
async function irPaso(page, n) {
  for (let i = 0; i < 8 && (await enPaso(page)) !== n; i++) await page.locator((await enPaso(page)) > n ? '.paso__atras' : '.paso__sigue').click();
  expect(await enPaso(page)).toBe(n);
}
const seguir = (page) => page.locator('.paso__sigue').click();
// Un campo de un paso que no está a la vista, como si se hubiera escrito.
const poner = (page, sel, v) => page.locator(sel).evaluate((e, x) => { e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); }, v);
const opcionTipo = (page, t) => page.locator('.tipos-op').getByRole('radio', { name: t, exact: true });

async function llenar(page, datos = {}) {
  const d = { tipo: 'Brunch corporativo', fecha: FECHA, invitados: '12', paquete: 'full', nombre: 'Ana Prueba', correo: 'ana@correo.com', celular: '310 000 0000', comentario: 'Mañana, con proyector', ...datos };
  await irPaso(page, 1);
  await page.locator('.tipos-op .opcion', { hasText: d.tipo }).click();
  await irPaso(page, 2);
  await page.fill('#invitados', d.invitados);
  await irPaso(page, 3);
  await page.fill('#fecha', d.fecha);
  await irPaso(page, 4);
  // La opción (input transparente sobre su etiqueta) se marca como lo haría un clic, con su evento change.
  await page.locator(`input[name="paquete"][value="${d.paquete}"]`).evaluate((r) => { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); });
  await irPaso(page, 5);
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
  // Los cinco pasos, en orden; solo el primero a la vista.
  expect(await page.$$eval('#event-form fieldset', (fs) => fs.map((f) => [f.dataset.paso, !f.hidden]))).toEqual([['Evento', true], ['Invitados', false], ['Fecha', false], ['Paquete', false], ['Datos', false]]);
  const opciones = await page.$$eval('#tipo-evento option', (os) => os.map((o) => o.value));
  expect(opciones).toEqual(['', 'Cumpleaños', 'Reunión de negocios', 'Taller o workshop', 'Brunch corporativo', 'Networking', 'Lanzamiento', 'Otro']);
  // Paquete: los tres y "Aún no sé" (marcado de entrada), agrupados en un fieldset con su leyenda.
  const grupo = page.locator('fieldset[data-paso="Paquete"]');
  await expect(grupo.locator('legend')).toContainText('Paquete');
  await expect(grupo.locator('input[type="radio"]')).toHaveCount(4);
  await expect(page.locator('input[name="paquete"][value=""]')).toBeChecked();
  for (const v of ['basico', 'medio', 'full']) await expect(page.locator(`input[name="paquete"][value="${v}"]`)).not.toBeChecked();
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
    await expect(page.locator('#tipo-evento')).toHaveValue(valor);
    const select = opcionTipo(page, valor);
    await expect(select).toBeChecked();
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
  test('vacío: cada paso pide lo suyo con su mensaje, junto al campo, y no deja seguir', async ({ page }) => {
    await page.goto(URL_PAGINA);
    await espiarWhatsApp(page);
    const falla = async (id, msg) => {
      await expect(page.locator(`#${id}`), id).toHaveAttribute('aria-invalid', 'true');
      await expect(page.locator(`#${id}-error`), id).toHaveText(msg);
      await expect(page.locator(`#${id}-error`), id).toBeVisible();
    };
    const re = (msg) => new RegExp(msg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    await seguir(page);
    await falla('tipo-evento', 'Elige el tipo de evento.');
    await expect(page.locator('.tipos-op')).toHaveAccessibleDescription(/Elige el tipo de evento/);
    await expect(page.locator('.tipos-op input').first()).toBeFocused();
    expect(await enPaso(page)).toBe(1);
    await page.locator('.tipos-op .opcion', { hasText: 'Cumpleaños' }).click();
    await expect(page.locator('#tipo-evento-error')).toBeHidden(); // al corregir, su error se va
    await seguir(page);
    for (const [id, msg, valor] of [['invitados', 'Escribe cuántos invitados vienen.', '12'], ['fecha', 'Elige la fecha del evento.', FECHA]]) {
      await seguir(page);
      await falla(id, msg);
      await expect(page.locator(`#${id}`)).toHaveAccessibleDescription(re(msg));
      await expect(page.locator(`#${id}`)).toBeFocused();
      await page.fill(`#${id}`, valor);
      await seguir(page);
    }
    expect(await enPaso(page)).toBe(4); // el paquete es opcional ("Aún no sé")
    await seguir(page);
    await enviar(page);
    for (const [id, msg] of [['nombre', 'Escribe tu nombre.'], ['correo', 'Escribe tu correo.'], ['celular', 'Escribe tu celular.']]) {
      await falla(id, msg);
      await expect(page.locator(`#${id}`)).toHaveAccessibleDescription(re(msg));
    }
    await expect(page.locator('#comentario')).not.toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#nombre')).toBeFocused();
    await expect(page.locator('#form-estado')).toHaveText('Revisa los 3 campos marcados.');
    expect(await abiertas(page)).toEqual([]);
    await page.fill('#nombre', 'Ana');
    await expect(page.locator('#nombre')).not.toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#nombre-error')).toBeHidden();
  });

  test('al enviar con un paso anterior dañado, vuelve a ese paso y a ese campo', async ({ page }) => {
    await page.goto(URL_PAGINA);
    await espiarWhatsApp(page);
    await llenar(page);
    await poner(page, '#invitados', '40');
    await enviar(page);
    expect(await enPaso(page)).toBe(2);
    await expect(page.locator('#invitados')).toBeFocused();
    await expect(page.locator('#invitados-error')).toHaveText('Los paquetes son para grupos de 8 a 25 personas.');
    expect(await abiertas(page)).toEqual([]);
  });

  test('invitados entre 8 y 25; − y + y la regla escriben el mismo número', async ({ page }) => {
    await page.goto(URL_PAGINA);
    await page.locator('.tipos-op .opcion', { hasText: 'Networking' }).click();
    await seguir(page);
    for (const n of ['7', '26', '0', '12.5']) {
      await page.fill('#invitados', n);
      await seguir(page);
      await expect(page.locator('#invitados'), n).toHaveAttribute('aria-invalid', 'true');
      await expect(page.locator('#invitados-error'), n).toHaveText('Los paquetes son para grupos de 8 a 25 personas.');
      await expect(page.locator('#invitados'), n).toBeFocused();
      expect(await enPaso(page), n).toBe(2);
    }
    for (const n of ['8', '25']) {
      await page.fill('#invitados', n);
      await seguir(page);
      expect(await enPaso(page), n).toBe(3);
      await page.locator('.paso__atras').click();
    }
    const mas = page.getByRole('button', { name: 'Un invitado más' });
    const menos = page.getByRole('button', { name: 'Un invitado menos' });
    await mas.click();
    await expect(page.locator('#invitados')).toHaveValue('25'); // no pasa del cupo
    await menos.click();
    await expect(page.locator('#invitados')).toHaveValue('24');
    await expect(page.locator('.regla')).toHaveValue('24');
    await poner(page, '.regla', '10');
    await expect(page.locator('#invitados')).toHaveValue('10');
    await page.fill('#invitados', '');
    await mas.click();
    await expect(page.locator('#invitados')).toHaveValue('8'); // desde vacío, el mínimo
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
    await llenar(page);
    await irPaso(page, 3);
    await page.fill('#fecha', ayer);
    await seguir(page);
    await expect(page.locator('#fecha')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#fecha-error')).toHaveText('La fecha no puede ser anterior a hoy.');
    expect(await abiertas(page)).toEqual([]);
    await page.fill('#fecha', hoy);
    await irPaso(page, 5);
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
  await poner(page, '#invitados', '12');
  await expect(page.locator('#estimado')).toHaveText('Paquete Medio: precio por persona por confirmar. Te lo enviamos con la propuesta.');
});

test('con precios (fixture): "$X por persona" en cada tarjeta y total de referencia = precio × invitados', async ({ page }) => {
  await conPrecios(page, { basico: 38000, medio: 52000, full: 65000 });
  await page.goto(URL_PAGINA);
  await expect(page.locator('#paquetes [data-precio-out]')).toHaveText(['$38.000 por persona', '$52.000 por persona', '$65.000 por persona']);
  await expect(page.locator('#estimado')).toHaveText('Elige un paquete para ver su precio de referencia.');
  await pulsar(page.locator('#paquetes a[data-elegir=\"medio\"]'));
  await expect(page.locator('#estimado')).toHaveText('Paquete Medio: $52.000 por persona. Escribe cuántos invitados vienen para ver el total.');
  await poner(page, '#invitados', '12');
  await expect(page.locator('#estimado')).toHaveText('Paquete Medio: $52.000 por persona × 12 invitados = $624.000. Es una referencia: el valor final va en la propuesta.');
  // Fuera de 8-25 no hay total.
  await poner(page, '#invitados', '30');
  await expect(page.locator('#estimado')).not.toContainText('=');
  // Cambiar de paquete con el teclado recalcula.
  await poner(page, '#invitados', '20');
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
  await poner(page, '#invitados', '10');
  await expect(page.locator('#estimado')).toHaveText('Paquete Básico: precio por persona por confirmar. Te lo enviamos con la propuesta.');
});

// AA: los textos del letrero contra el píxel más claro detrás (textos ocultos, captura de su caja, como en
// carta-pagina.spec.js); el resto contra el primer fondo opaco de sus antepasados.
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const L = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);

// Desde 2026-12-17 el letrero y "Nuestro espacio" van sobre crema/latte con granos flotando: cada texto se mide contra
// el píxel de peor contraste de su caja, con los granos (y sus sombras) ya asentados.
test('contraste AA: el letrero y "Nuestro espacio" sobre crema, con los granos', async ({ page }) => {
  await page.goto(URL_PAGINA, { waitUntil: 'load' });
  const foto = page.locator('.privados__foto img');
  await expect.poll(() => foto.evaluate((e) => e.complete && e.naturalWidth > 0)).toBe(true);
  await foto.evaluate((e) => e.decode());
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => window.NYWGranosCrema && NYWGranosCrema.estado().listo, null, { timeout: 10000 });
  await page.waitForTimeout(2600); // fin de la entrada (data-reveal) y los granos asentados
  const SELS = ['#bp-title', '.estacion--privados .estacion__ciudad', '.estacion--privados .lede', '.privados__datos', '.estacion--privados .acciones .btn', '.estacion--privados .acciones .cta-link',
    '#local-title', '.espacio .section__head .lede', '.espacio .section__head .cta-link'];
  for (const sel of SELS) {
    const el = page.locator(sel);
    if (sel.startsWith('#local') || sel.startsWith('.espacio')) {
      await el.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(1200);
    }
    const est = await el.evaluate((e) => { const c = getComputedStyle(e); return { c: c.color.match(/[\d.]+/g).map(Number), px: parseFloat(c.fontSize), peso: +c.fontWeight }; });
    // Los bloques de texto (h1, p) por líneas: su caja llega al ancho de la columna y ahí, fuera del texto, puede pasar
    // un grano; lo que se lee son las líneas. Los demás, por su caja.
    const cajas = await el.evaluate((e) => {
      const caja = (r) => ({ x: r.x, y: r.y, width: r.width, height: r.height });
      if (e.tagName === 'UL') return [...e.children].map((li) => caja(li.getBoundingClientRect())); // cada dato, no la lista entera
      if (!/^(H1|H2|P)$/.test(e.tagName)) return [caja(e.getBoundingClientRect())];
      const rg = document.createRange();
      rg.selectNodeContents(e);
      // cada línea, recortada a la caja del elemento (el área de la fuente es más alta que la línea y tocaría el rótulo)
      const b = e.getBoundingClientRect();
      return [...rg.getClientRects()].map((r) => {
        const y0 = Math.max(r.top, b.top), y1 = Math.min(r.bottom, b.bottom);
        return { x: r.x, y: y0, width: r.width, height: y1 - y0 };
      }).filter((r) => r.width > 1 && r.height > 1);
    });
    const tapa = await page.addStyleTag({ content: `${sel}, ${sel} * { color: transparent !important; }` });
    const pngs = [];
    for (const caja of cajas) pngs.push((await page.screenshot({ clip: caja, animations: 'disabled' })).toString('base64'));
    await tapa.evaluate((e) => e.remove());
    for (const png of pngs) {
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
  }
});

test('contraste AA: tipos, paquetes, formulario (con errores, opción elegida y estimado)', async ({ page }) => {
  await conPrecios(page, { basico: 38000, medio: 52000, full: 65000 });
  await page.goto(URL_PAGINA);
  await espiarWhatsApp(page);
  await llenar(page, { paquete: '' });
  await page.fill('#correo', 'x');
  await page.fill('#nombre', '');
  await enviar(page); // muestra los errores y el estado
  // Todos los pasos a la vista a la vez, para medirlos en una pasada.
  await page.addStyleTag({ content: '.is-pasos .form__grupo[hidden], .is-pasos .estimado[hidden], .is-pasos .paso__nav [hidden] { display: block !important; }' });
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
  await expect(opcionTipo(page, 'Reunión de negocios')).toBeFocused();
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
  for (const sel of ['#tipos a.evento', '.opcion span', '#paquetes a[data-elegir]', '.paso__sigue', '.progreso button', '.contador button']) {
    const alto = await page.locator(sel).first().evaluate((e) => { const f = e.closest('fieldset'); const h = f && f.hidden; if (h) f.hidden = false; const a = e.getBoundingClientRect().height; if (h) f.hidden = true; return a; });
    expect(alto, sel).toBeGreaterThanOrEqual(44);
  }
});

test('sin desbordamiento horizontal a 390 y 1440 (también con errores y precios)', async ({ page }) => {
  await conPrecios(page, { basico: 138000, medio: 152000, full: 165000 });
  for (const [width, height] of [[390, 844], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    await espiarWhatsApp(page);
    await seguir(page);
    await pulsar(page.locator('#paquetes a[data-elegir=\"full\"]'));
    await poner(page, '#invitados', '25');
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
    const visto = await page.evaluate(() => { const r = document.querySelector('.tipos-op input:checked').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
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
    await llenar(page, { paquete: '' });
    await irPaso(page, 4);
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
    await expect(page.locator('input[name="paquete"][value="medio"]')).toBeChecked();
    await page.keyboard.press('Enter');
    await expect(medio).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('input[name="paquete"][value=""]')).toBeChecked();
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
  test('llegan después del load: privados.js y su CSS; nada de terceros', async ({ page }) => {
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    await efectosListos(page);
    const r = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      const rec = performance.getEntriesByType('resource').filter((e) => /privados\.js|privados-efectos\.css/.test(e.name));
      return { load: nav.loadEventStart, rec: rec.map((e) => [e.name.split('/').pop(), e.startTime]), terceros: performance.getEntriesByType('resource').filter((e) => !e.name.startsWith(location.origin)).length };
    });
    expect(r.rec.map((x) => x[0]).sort()).toEqual(['privados-efectos.css', 'privados.js']);
    for (const [n, t] of r.rec) expect(t, n).toBeGreaterThanOrEqual(r.load);
    expect(r.terceros).toBe(0);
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
  test('sin inclinación; tocar la tarjeta la elige', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'isMobile no se emula en Safari de escritorio');
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    await efectosListos(page);
    expect((await page.evaluate(() => NYWPrivados.estado())).inclinacion).toBe(false);
    await expect(page.locator('.paquete__brillo')).toHaveCount(0);
    const t = tarjeta(page, 'full');
    await t.scrollIntoViewIfNeeded();
    await expect.poll(() => t.evaluate((e) => +getComputedStyle(e).opacity)).toBe(1);
    const d = await t.locator('.paquete__desc').boundingBox();
    await page.touchscreen.tap(d.x + d.width / 2, d.y + d.height / 2);
    await expect(pulsada(page, 'full')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('input[name="paquete"][value="full"]')).toBeChecked();
    expect(await t.locator('.paquete__tarjeta').evaluate((e) => e.style.transform)).toBe('');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});

test.describe('inmersivo con movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });
  test('sin efectos (ni se piden): fotos a la vista, sin vapor; la tarjeta elegida aparece llena, quieta', async ({ page }) => {
    const pedidos = [];
    page.on('request', (r) => pedidos.push(r.url()));
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    await page.waitForTimeout(800);
    expect(pedidos.filter((u) => /privados\.js|privados-efectos\.css|granos-sueltos|img\/privados\/(saco|caida)-/.test(u))).toEqual([]);
    await expect(page.locator('.vapor, .vierte, .paquete__brillo, .saco')).toHaveCount(0); // los granos del crema sí, quietos (abajo)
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

// ── Saco → granos sobre crema (2026-12-17) ──
// El dueño: "quita el saco de la imagen … deja los granos de café con inmersión … sobre el fondo", con el letrero y
// "Nuestro espacio" en crema. assets/js/privados-granos.js (lo pide cotiza.js después del load, también con movimiento
// reducido) pone granos, cerezas y hojas de un atlas de Blender. Personas de la foto del letrero, en fracciones de
// cafe4-banda (x0, y0, x1, y1), medidas sobre la foto: ningún grano de delante va encima de ellas (ni de un texto).
const PERSONAS = [
  [0, 0.4, 0.245, 1], // la señora de rosado
  [0.235, 0.41, 0.48, 0.86], // rizos y blusa estampada, con sus sillas y zapatos
  [0.44, 0.38, 0.56, 0.78], // la de gafas y el ruedo de su vestido
  [0.52, 0.36, 1, 0.665], // las mesas del fondo, contra la ventana (pies incluidos)
  [0.79, 0.5, 1, 1], // el señor de gris
];
const FLOTA = 5; // px: la flotación más amplia de un grano (privados-granos.js); la prueba la suma arriba y abajo
const granosListos = (page) => page.waitForFunction(() => window.NYWGranosCrema && NYWGranosCrema.estado().listo, null, { timeout: 10000 });
const TAMANOS = [[1440, 900], [1366, 657], [1024, 768], [820, 1180], [390, 844], [360, 740]];
// Lo que se mide de una escena (raíz = el letrero o "Nuestro espacio"), en coordenadas de la pantalla:
//  - textos: h1-h3 y p por líneas (Range); li, a, label, .btn y el círculo de la línea por su caja;
//  - personas: las de la foto del letrero (cover + object-position + el zoom que lleve, recortadas al marco) o la foto
//    con personas del collage (.galeria__c);
//  - granos: la caja de cada sprite (girado), con su capa (delante o detrás de las fotos).
const granosYProtegido = (page, [sel, personas]) => page.evaluate(([sel, P]) => {
  const raiz = document.querySelector(sel);
  const plano = (r) => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
  const textos = [];
  for (const el of raiz.querySelectorAll('h1, h2, h3, p')) {
    if (el.closest('.granos') || !el.getClientRects().length) continue;
    const rg = document.createRange();
    rg.selectNodeContents(el);
    for (const r of rg.getClientRects()) if (r.width > 1 && r.height > 1) textos.push({ t: el.textContent.trim().slice(0, 30), ...plano(r) });
  }
  for (const el of raiz.querySelectorAll('li, a, label, .btn, .estacion__linea')) {
    if (el.closest('.granos') || !el.getClientRects().length) continue;
    textos.push({ t: el.textContent.trim().slice(0, 30), ...plano(el.getBoundingClientRect()) });
  }
  const personas = [];
  const foto = raiz.querySelector('.privados__foto');
  if (foto) {
    const img = foto.querySelector('img');
    const marco = foto.getBoundingClientRect();
    const b = img.getBoundingClientRect(); // con el zoom lento que lleve en este momento
    const k = Math.max(b.width / img.naturalWidth, b.height / img.naturalHeight);
    const W = img.naturalWidth * k, H = img.naturalHeight * k;
    const [px, py] = getComputedStyle(img).objectPosition.split(' ').map((v) => parseFloat(v) / 100);
    const L = b.left + (b.width - W) * px, T = b.top + (b.height - H) * py;
    // cafe4-banda = Y 717-1997 del original; el teléfono carga cafe4-banda-m = Y 489-2109.
    const m = /banda-m/.test(img.currentSrc) ? (f) => (717 + f * 1280 - 489) / 1620 : (f) => f;
    P.forEach(([a, c, e, f], n) => {
      const r = { left: Math.max(marco.left, L + a * W), right: Math.min(marco.right, L + e * W), top: Math.max(marco.top, T + m(c) * H), bottom: Math.min(marco.bottom, T + m(f) * H) };
      if (r.right > r.left && r.bottom > r.top) personas.push({ t: `persona ${n + 1}`, ...r });
    });
  }
  const conGente = raiz.querySelector('.galeria__c');
  if (conGente) personas.push({ t: 'la foto con personas del collage', ...plano(conGente.getBoundingClientRect()) });
  const granos = [...raiz.querySelectorAll('.grano')].map((g) => ({ delante: !!g.closest('.granos--frente'), ...plano(g.querySelector('.grano__img').getBoundingClientRect()) }));
  return { textos, personas, granos };
}, [sel, personas]);
const conFlota = (g) => ({ left: g.left - 3, right: g.right + 3, top: g.top - FLOTA - 3, bottom: g.bottom + FLOTA + 3 });

test.describe('granos sobre crema', () => {
  test('el letrero y "Nuestro espacio" sobre crema y latte, la foto en su marco sin fundido, sin el saco', async ({ page }) => {
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    const cab = await page.locator('.estacion--privados').evaluate((e) => { const s = getComputedStyle(e); return { fondo: s.backgroundColor, img: s.backgroundImage, color: s.color }; });
    expect(cab.fondo).toBe('rgb(244, 229, 211)'); // --c-crema
    expect(cab.img).toMatch(/radial-gradient\(.*rgb\(244, 229, 211\).*rgb\(236, 223, 204\)/); // crema → latte
    const esp = page.locator('section:has(#local-title)');
    await expect(esp).not.toHaveClass(/section--carbon/);
    const fe = await esp.evaluate((e) => { const s = getComputedStyle(e); return { fondo: s.backgroundColor, img: s.backgroundImage }; });
    expect(fe.fondo).toBe('rgb(236, 223, 204)'); // --c-latte
    expect(fe.img).toMatch(/rgba?\(244, 229, 211/); // la luz crema detrás del collage
    const foto = await page.locator('.privados__foto').evaluate((e) => { const s = getComputedStyle(e); return { mask: s.maskImage || s.webkitMaskImage, radio: parseFloat(s.borderTopLeftRadius), sombra: s.boxShadow, overflow: s.overflow }; });
    expect(foto.mask).toBe('none');
    expect(foto.radio).toBeGreaterThan(10);
    expect(foto.sombra).not.toBe('none');
    expect(foto.overflow).toBe('hidden');
    await granosListos(page);
    await expect(page.locator('.saco, .saco__caja, .saco__caida')).toHaveCount(0);
    expect(await page.evaluate(() => performance.getEntriesByType('resource').filter((e) => /img\/privados\/(saco|caida)-|granos-sueltos/.test(e.name)).length)).toBe(0);
  });

  test('nunca sobre un texto ni sobre las personas, en los extremos del parallax, del cursor y de la entrada (6 tamaños)', async ({ page }, info) => {
    test.skip(info.project.name !== 'escritorio' && info.project.name !== 'webkit', 'recorre los tamaños él mismo');
    test.setTimeout(120000);
    for (const [w, h] of TAMANOS) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(URL_PAGINA, { waitUntil: 'load' });
      await granosListos(page);
      const est = await page.evaluate(() => NYWGranosCrema.estado());
      expect(est.cab, `${w}x${h}: granos en el letrero`).toBeGreaterThanOrEqual(w < 768 ? 4 : 6);
      expect(est.espacio, `${w}x${h}: granos en Nuestro espacio`).toBeGreaterThanOrEqual(w < 768 ? 4 : 8);
      for (const [esc, sel] of [['cab', '.estacion--privados'], ['espacio', 'section:has(#local-title)']]) {
        if (esc === 'cab') await page.evaluate(() => window.scrollTo(0, 0));
        else await page.locator(sel).evaluate((e) => e.scrollIntoView({ block: 'center' }));
        await page.waitForTimeout(1600); // las entradas de los textos (data-reveal) terminan
        const [p0, p1] = est.rangos[esc];
        const cursores = w >= 1024 ? [[-1, -1], [1, 1], [-1, 1], [1, -1]] : [[0, 0]];
        const casos = [...[p0, p1].flatMap((p) => cursores.map(([cx, cy]) => ({ p, cx, cy }))), { p: p0, cx: 0, cy: 0, entrada: true }, { p: p1, cx: 0, cy: 0, entrada: true }];
        for (const f of casos) {
          await page.evaluate((f) => NYWGranosCrema.forzar(f), f);
          const { textos, personas, granos } = await granosYProtegido(page, [sel, PERSONAS]);
          expect(granos.length).toBe(est[esc]);
          const momento = `${w}x${h} ${esc} p=${f.p} cursor=${f.cx},${f.cy}${f.entrada ? ' entrada' : ''}`;
          for (const g of granos) {
            const z = conFlota(g);
            for (const t of textos) expect(solapa(z, t), `${momento}: un grano sobre "${t.t}"`).toBe(false);
            if (g.delante) for (const p of personas) expect(solapa(z, p), `${momento}: un grano sobre ${p.t}`).toBe(false);
          }
        }
        await page.evaluate(() => NYWGranosCrema.forzar(null));
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${w}`).toBeLessThanOrEqual(w);
    }
  });

  test('llegan después del load (atlas ≤ 150 KB, una sola imagen) y nunca son el LCP', async ({ page, browserName }) => {
    await page.addInitScript(() => {
      window.__lcp = [];
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp.push(e.element ? e.element.tagName + '.' + (e.element.className || '') + (e.url || '') : e.url); }).observe({ type: 'largest-contentful-paint', buffered: true });
    });
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    await granosListos(page);
    const r = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      return { load: nav.loadEventStart, rec: performance.getEntriesByType('resource').filter((e) => /privados-granos\.(js|css)|granos-crema\//.test(e.name)).map((e) => [e.name.split('/').pop(), e.startTime]) };
    });
    expect(r.rec.map((x) => x[0]).sort()).toEqual(['granos.webp', 'privados-granos.css', 'privados-granos.js']);
    for (const [n, t] of r.rec) expect(t, n).toBeGreaterThanOrEqual(r.load);
    // Un solo atlas para todos los tamaños: ≤ 150 KB.
    const dir = new URL('../ny-workcafe/assets/img/granos-crema/', import.meta.url);
    expect(readdirSync(dir)).toEqual(['granos.webp']);
    expect(statSync(new URL('granos.webp', dir)).size / 1024).toBeLessThanOrEqual(150);
    await expect(page.locator('.granos img')).toHaveCount(0); // de fondo: no son imágenes del contenido
    if (browserName === 'webkit') return; // Safari no expone largest-contentful-paint aquí
    const lcp = await page.evaluate(() => window.__lcp);
    expect(lcp.join(' ')).not.toMatch(/grano/);
    expect(lcp[lcp.length - 1]).toMatch(/cafe4-banda/);
  });

  test('decorativos, se asientan desde la foto y, con scroll, los cercanos van más deprisa que los lejanos', async ({ page }) => {
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    await granosListos(page);
    for (const c of await page.locator('.granos').all()) {
      await expect(c).toHaveAttribute('aria-hidden', 'true');
      expect(await c.evaluate((e) => getComputedStyle(e).pointerEvents)).toBe('none');
    }
    // Se asientan: la entrada termina con cada grano en su sitio, opaco.
    await expect.poll(() => page.locator('.granos--cab .grano__vuelo').evaluateAll((vs) => vs.every((v) => getComputedStyle(v).transform === 'none' && +getComputedStyle(v).opacity === 1)), { timeout: 6000 }).toBe(true);
    // Flotan despacio.
    expect(await page.locator('.grano__img').first().evaluate((e) => getComputedStyle(e).animationName)).toBe('grano-flota');
    // Parallax: en "Nuestro espacio", al bajar la página el más cercano sube respecto a la sección y el más lejano baja.
    const sec = page.locator('section:has(#local-title)');
    const relativos = () => sec.evaluate((s) => {
      const r = s.getBoundingClientRect();
      const gs = [...s.querySelectorAll('.grano')];
      const pick = (sel) => s.querySelector(sel);
      const cerca = pick('.grano--cerca') || gs[gs.length - 1];
      const lejos = pick('.grano--lejos') || gs[0];
      return [cerca, lejos].map((g) => g.getBoundingClientRect().top - r.top);
    });
    await sec.evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.6));
    await page.waitForTimeout(400);
    const a = await relativos();
    await page.evaluate(() => window.scrollBy(0, window.innerHeight * 0.5));
    await page.waitForTimeout(400);
    const b = await relativos();
    expect(b[0]).toBeLessThan(a[0] - 4); // cerca: sube
    expect(b[1]).toBeGreaterThan(a[1] + 1); // lejos: baja
  });

  test('con ratón responden al cursor (los cercanos más) y vuelven; sin ratón, no', async ({ page }, info) => {
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    await granosListos(page);
    await page.waitForTimeout(2600);
    // El grano más cercano y el más lejano del letrero (--z: su profundidad, 0 lejos … 1 cerca).
    const pos = () => page.evaluate(() => {
      const gs = [...document.querySelectorAll('.granos--cab .grano')].sort((a, b) => parseFloat(b.style.getPropertyValue('--z')) - parseFloat(a.style.getPropertyValue('--z')));
      return [gs[0], gs[gs.length - 1]].map((g) => { const m = new DOMMatrix(getComputedStyle(g).transform); return [m.e, m.f]; });
    });
    const vp = page.viewportSize();
    await page.mouse.move(vp.width / 2, vp.height / 2, { steps: 2 });
    await page.waitForTimeout(1500);
    const c0 = await pos();
    await page.mouse.move(2, vp.height / 2, { steps: 4 });
    await page.waitForTimeout(1500);
    const c1 = await pos();
    const dc = c1[0][0] - c0[0][0], dl = c1[1][0] - c0[1][0];
    if (info.project.use.hasTouch) {
      expect(Math.abs(dc) + Math.abs(dl)).toBeLessThan(0.5);
      return;
    }
    expect(dc).toBeGreaterThan(4); // el cursor a la izquierda: van a la derecha
    expect(dl).toBeGreaterThan(0.5);
    expect(dc).toBeGreaterThan(dl * 1.5); // el cercano se mueve más
    await page.mouse.move(vp.width / 2, vp.height / 2, { steps: 4 });
    await expect.poll(async () => { const c = await pos(); return Math.abs(c[0][0] - c0[0][0]); }, { timeout: 5000 }).toBeLessThan(1);
  });
});

test.describe('granos con movimiento reducido', () => {
  test.use({ reducedMotion: 'reduce' });
  test('la misma composición, quieta: sin entrada, sin flotación, sin parallax ni cursor', async ({ page }) => {
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    await granosListos(page);
    const est = await page.evaluate(() => NYWGranosCrema.estado());
    expect(est.reducido).toBe(true);
    expect(est.cab).toBeGreaterThan(0);
    expect(est.espacio).toBeGreaterThan(0);
    const foto = () => page.locator('.grano').evaluateAll((gs) => gs.map((g) => {
      const v = g.querySelector('.grano__vuelo'), i = g.querySelector('.grano__img');
      return [g.style.transform, getComputedStyle(v).transform, +getComputedStyle(v).opacity, getComputedStyle(i).animationName, parseFloat(getComputedStyle(v).transitionDuration)];
    }));
    const a = await foto();
    for (const [, vuelo, op, anim, dur] of a) expect([vuelo, op, anim, dur]).toEqual(['none', 1, 'none', 0]);
    await page.mouse.move(10, 10);
    await page.evaluate(() => window.scrollTo(0, document.querySelector('#local-title').getBoundingClientRect().top + window.scrollY - 200));
    await page.waitForTimeout(500);
    expect(await foto()).toEqual(a);
  });
});

// ── Ventana y características (2026-12-15) ──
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

  test('abierta del todo, sin desbordar la página a 360, 390, 820, 1024 y 1440', async ({ page }, info) => {
    test.skip(info.project.name !== 'escritorio', 'recorre los tamaños él mismo');
    for (const [w, h] of [[360, 740], [390, 844], [820, 1180], [1024, 768], [1440, 900]]) {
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

// Más grande (2026-12-17): antes el marco medía 84 % de 30 rem (403 px a 1440); ahora ~30 % más en escritorio, apilada y
// grande en tablet; en el teléfono, lo más que cabe con los postigos abiertos dentro de la pantalla (77,5vw). La foto sigue en el vano y la lista cabe sin partir sus filas.
test('la ventana, más grande: escritorio +25-35 %, tablet y teléfono lo que cabe; la foto en el vano y la lista entera', async ({ page }, info) => {
  test.skip(info.project.name !== 'escritorio' && info.project.name !== 'webkit', 'recorre los tamaños él mismo');
  // [ancho, alto, ancho mínimo del marco, ancho máximo del marco] (antes: 403 a 1440 y 1366, 355 a 1024, 275 a 820, 301 a 390, 277 a 360)
  for (const [w, h, min, max] of [[1440, 900, 504, 545], [1366, 657, 504, 545], [1024, 768, 410, 545], [820, 1180, 440, 520], [390, 844, 298, 310], [360, 740, 275, 285]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(URL_PAGINA, { waitUntil: 'load' });
    await capasListas(page);
    await page.locator('[data-ventana]').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const caja = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { l: b.left, t: b.top, w: b.width, h: b.height, r: b.right, b: b.bottom }; };
      const lis = [...document.querySelectorAll('#incluye .incluye li')].map((li) => { const t = li.querySelector('.incluye__txt') || li; const rg = document.createRange(); rg.selectNodeContents(t); return [...rg.getClientRects()].filter((x) => x.width > 1).map((x) => Math.round(x.top)); });
      return { marco: caja('.ventana__marco'), foto: caja('.ventana__foto'), lista: caja('#incluye .incluye'), titulo: caja('#incluye-title'), lineas: lis.map((ts) => new Set(ts).size) };
    });
    const m = r.marco;
    expect(m.w, `${w}: ancho del marco`).toBeGreaterThanOrEqual(min);
    expect(m.w, `${w}`).toBeLessThanOrEqual(max);
    expect(m.r, `${w}: dentro de la pantalla`).toBeLessThanOrEqual(w);
    expect(m.l).toBeGreaterThanOrEqual(0);
    // la foto en el vano: x 18,18 %, y 11,95 %, 63,64 % x 71,70 % del marco
    expect(Math.abs((r.foto.l - m.l) / m.w - 0.1818)).toBeLessThan(0.004);
    expect(Math.abs((r.foto.t - m.t) / m.h - 0.1195)).toBeLessThan(0.004);
    expect(Math.abs(r.foto.w / m.w - 0.6364)).toBeLessThan(0.004);
    expect(Math.abs(r.foto.h / m.h - 0.717)).toBeLessThan(0.004);
    // cada característica en una sola línea, y la ventana sin pisar la lista ni el título
    for (const n of r.lineas) expect(n, `${w}: una característica partida en dos líneas`).toBe(1);
    const solapa = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
    expect(solapa(m, r.lista), `${w}`).toBe(false);
    expect(solapa(m, r.titulo), `${w}`).toBe(false);
  }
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
