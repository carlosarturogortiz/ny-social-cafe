/**
 * NY WORKCAFE — Brunch privados: "Cotiza tu evento"
 * Solo en brunch-privados.html, después de motion.js.
 *  - Precios: lee el bloque JSON #precios-paquetes (el ÚNICO lugar de los precios; null = "por confirmar") y pinta
 *    cada tarjeta ("$45.000 por persona") y el estimado de referencia del formulario (precio × invitados).
 *  - Tipos de evento (a.evento[data-tipo]) y "Elegir" (a[data-elegir]): marcan el tipo o el paquete en el formulario,
 *    llevan el formulario a la vista y le dan el foco a ese control. Sin JS son enlaces a #cotiza.
 *  - Tarjetas de paquete seleccionables (botón aria-pressed que cubre cada tarjeta; se llena de café con leche), siempre
 *    en sincronía con las opciones "Paquete" del formulario, en los dos sentidos.
 *  - "La mesa se sirve" (2026-12-29): después del load (o antes, si alguien ya se acerca), assets/js/cotiza-pasos.js pone el
 *    formulario de a un paso, con estos mismos campos y validaciones. Su hueco está reservado (.con-pasos, privados.css).
 *  - Después del load pide assets/js/privados-capas.js (la ventana de la finca y las tazas de las características),
 *    assets/js/privados-granos.js (los granos sobre el crema; quietos con movimiento reducido) y,
 *    nunca con movimiento reducido, assets/js/recorrido.js ("Nuestro espacio") y assets/js/privados.js (los demás efectos).
 *  - Envío: valida (mensajes propios, accesibles), arma el mensaje con el formato de siempre y abre WhatsApp en otra
 *    pestaña (el número de la casa, NYW.wa). No guarda nada ni habla con ningún servicio.
 * Sin JS el formulario valida con el navegador y su action abre WhatsApp con un saludo (ver el comentario del HTML).
 */
(function () {
  'use strict';

  const form = document.getElementById('event-form');
  if (!form) return;

  const WA = (typeof NYW !== 'undefined' && NYW.wa) || 'https://wa.me/573102017139';
  const $ = (id) => document.getElementById(id);
  const campos = {
    tipo: $('tipo-evento'), fecha: $('fecha'), invitados: $('invitados'),
    nombre: $('nombre'), correo: $('correo'), celular: $('celular'), comentario: $('comentario'),
  };
  const radios = [...form.querySelectorAll('input[name="paquete"]')];
  const estimado = $('estimado');
  const estado = $('form-estado');
  const guion = (document.currentScript && document.currentScript.src) || '';
  const reducido = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const PAQUETES = { basico: 'Paquete Básico', medio: 'Paquete Medio', full: 'Paquete Full · Mimosa' };

  /* ── Precios ─────────────────────────────── */
  const precios = (() => {
    try {
      const datos = JSON.parse(($('precios-paquetes') || {}).textContent || '{}');
      const limpio = {};
      for (const k of Object.keys(PAQUETES)) {
        const n = Number(datos[k]);
        limpio[k] = datos[k] != null && datos[k] !== '' && Number.isFinite(n) && n > 0 ? Math.round(n) : null;
      }
      return limpio;
    } catch (e) {
      return { basico: null, medio: null, full: null };
    }
  })();
  const pesos = (n) => '$' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  document.querySelectorAll('[data-paquete]').forEach((tarjeta) => {
    const precio = precios[tarjeta.dataset.paquete];
    const salida = tarjeta.querySelector('[data-precio-out]');
    if (!salida) return;
    if (precio) {
      salida.innerHTML = `<strong class="precio">${pesos(precio)}</strong> por persona`;
      salida.classList.add('tiene-precio');
    } else {
      salida.textContent = 'Precio por persona: por confirmar';
    }
  });

  const paqueteElegido = () => (radios.find((r) => r.checked) || {}).value || '';
  const invitadosValidos = () => {
    const v = campos.invitados.value;
    const n = Number(v);
    return v !== '' && Number.isInteger(n) && n >= 8 && n <= 25 ? n : null;
  };

  // El estimado de referencia: { texto, total } (total null si no hay precio o invitados válidos).
  function calcular() {
    const p = paqueteElegido();
    const hay = Object.values(precios).some(Boolean);
    if (!p) {
      return { texto: hay ? 'Elige un paquete para ver su precio de referencia.' : 'Los precios por persona están por confirmar: te los enviamos con la propuesta.', total: null };
    }
    const precio = precios[p];
    if (!precio) return { texto: `${PAQUETES[p]}: precio por persona por confirmar. Te lo enviamos con la propuesta.`, total: null };
    const n = invitadosValidos();
    if (!n) return { texto: `${PAQUETES[p]}: ${pesos(precio)} por persona. Escribe cuántos invitados vienen para ver el total.`, total: null, precio };
    const total = precio * n;
    return { texto: `${PAQUETES[p]}: ${pesos(precio)} por persona × ${n} invitados = ${pesos(total)}. Es una referencia: el valor final va en la propuesta.`, total, precio, n };
  }
  function pintarEstimado() {
    const t = calcular().texto;
    if (estimado.textContent !== t) estimado.textContent = t;
  }

  /* ── Los pasos (cotiza-pasos.js) ─────────── */
  const seccion = $('cotiza');
  let pedidos = false, listos = false, pendiente = null, reloj = 0;
  function pedirPasos() {
    if (pedidos) return;
    pedidos = true;
    const sc = document.createElement('script');
    sc.src = guion ? guion.replace(/cotiza\.js(\?.*)?$/, 'cotiza-pasos.js') : 'assets/js/cotiza-pasos.js';
    sc.onerror = completo;
    reloj = setTimeout(completo, 5000);
    document.body.appendChild(sc);
  }
  // Sin los pasos (un archivo falla o tarda demasiado), el formulario completo.
  function completo() {
    clearTimeout(reloj);
    if (listos) return;
    seccion.classList.remove('con-pasos');
    irPendiente();
  }
  function irPendiente() {
    const c = pendiente;
    pendiente = null;
    if (c) irA(c);
  }

  /* ── Llevar el formulario a la vista y enfocar un control ─── */
  // El formulario arriba; si así el control quedara fuera de la pantalla, su grupo. (Con los pasos, cotiza-pasos.js.)
  let vista = {
    llevar(control) {
      const cab = document.querySelector('.site-header');
      const alto = (cab ? cab.getBoundingClientRect().height : 72) + 16;
      const cabe = control.getBoundingClientRect().bottom - form.getBoundingClientRect().top <= window.innerHeight - alto - 24;
      const y = Math.max(0, (cabe ? form : control.closest('fieldset') || control).getBoundingClientRect().top + window.scrollY - alto);
      const lenis = window.NYWMotion && NYWMotion.lenis;
      if (lenis) lenis.scrollTo(y, { immediate: reducido() });
      else window.scrollTo({ top: y, behavior: reducido() ? 'instant' : 'smooth' });
    },
    mostrar() {}, enfocable: (control) => control, avisar() {}, sigue: () => false, enviado() {},
  };
  function irA(control) {
    // Los pasos aún no llegan y el control puede estar en uno oculto: a la escena, y al llegar, a su paso.
    if (!listos && seccion.classList.contains('con-pasos')) {
      pendiente = control;
      pedirPasos();
      vista.llevar(form);
      return;
    }
    vista.mostrar(control);
    const c = vista.enfocable(control);
    vista.llevar(c);
    c.focus({ preventScroll: true });
  }

  // Un campo que recibe el foco ya "a la vista" (p. ej. el comentario al pie de la pantalla en móvil) puede quedar bajo el
  // grupo flotante de WhatsApp y carrito: el navegador no desplaza porque lo cree visible. Se sube lo justo.
  function despejar(el) {
    const g = document.querySelector('.float-group');
    if (!g || !g.getClientRects().length) return;
    const gr = g.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (r.left < gr.right && r.right > gr.left && r.top < gr.bottom && r.bottom > gr.top) {
      const y = window.scrollY + (r.bottom - gr.top) + 16;
      const lenis = window.NYWMotion && NYWMotion.lenis;
      if (lenis) lenis.scrollTo(y, { immediate: true });
      else window.scrollTo({ top: y, behavior: 'instant' });
    }
  }
  // Modalidad de entrada para el anillo de las opciones (ver privados.css: Safari y las flechas).
  document.addEventListener('keydown', (e) => { if (!e.metaKey && !e.ctrlKey) form.dataset.teclado = ''; }, true);
  document.addEventListener('pointerdown', () => { delete form.dataset.teclado; }, true);
  form.addEventListener('focusin', (e) => { despejar(e.target); requestAnimationFrame(() => despejar(e.target)); });

  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const chip = e.target.closest && e.target.closest('a[data-tipo]');
    const elegir = e.target.closest && e.target.closest('a[data-elegir]');
    if (chip) {
      e.preventDefault();
      const tipo = chip.dataset.tipo;
      if ([...campos.tipo.options].some((o) => o.value === tipo)) campos.tipo.value = tipo;
      limpiarError(campos.tipo);
      vista.avisar();
      irA(campos.tipo);
    } else if (elegir) {
      e.preventDefault();
      const radio = radios.find((r) => r.value === elegir.dataset.elegir);
      if (!radio) return;
      radio.checked = true;
      pintarEstimado();
      sincronizar();
      vista.avisar();
      irA(radio);
    }
  });

  /* ── Validación ──────────────────────────── */
  // Con JS los mensajes son propios (en español, junto a cada campo); sin JS valida el navegador.
  form.noValidate = true;
  const hoy = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  campos.fecha.min = hoy();

  function mensajeDe(el) {
    const v = el.value.trim();
    switch (el) {
      case campos.tipo: return v ? '' : 'Elige el tipo de evento.';
      case campos.fecha:
        if (!v || el.validity.badInput) return 'Elige la fecha del evento.';
        return v < hoy() ? 'La fecha no puede ser anterior a hoy.' : '';
      case campos.invitados:
        if (!v && !el.validity.badInput) return 'Escribe cuántos invitados vienen.';
        return invitadosValidos() ? '' : 'Los paquetes son para grupos de 8 a 25 personas.';
      case campos.nombre: return v ? '' : 'Escribe tu nombre.';
      case campos.correo:
        if (!v) return 'Escribe tu correo.';
        return el.validity.typeMismatch || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? 'Revisa el correo: debe verse como nombre@correo.com.' : '';
      case campos.celular: {
        if (!v) return 'Escribe tu celular.';
        const digitos = v.replace(/\D/g, '').length;
        return /^[\d\s()+.-]+$/.test(v) && digitos >= 7 && digitos <= 15 ? '' : 'Revisa el celular: escribe solo números (al menos 7).';
      }
      default: return '';
    }
  }
  const validables = [campos.tipo, campos.invitados, campos.fecha, campos.nombre, campos.correo, campos.celular];
  function mostrarError(el, msg) {
    const p = $(`${el.id}-error`);
    el.setCustomValidity(msg);
    if (msg) el.setAttribute('aria-invalid', 'true');
    else el.removeAttribute('aria-invalid');
    if (p && p.textContent !== msg) p.textContent = msg;
  }
  function limpiarError(el) { if (el.hasAttribute('aria-invalid')) mostrarError(el, mensajeDe(el)); }
  const intentados = new Set(); // los campos que ya pasaron por un "Siguiente" o un envío
  function validar(lista) {
    const malos = [];
    for (const el of lista) {
      intentados.add(el);
      const msg = mensajeDe(el);
      mostrarError(el, msg);
      if (msg) malos.push(el);
    }
    return malos;
  }
  validables.forEach((el) => {
    // Tras el primer intento, cada campo se revisa al cambiar; antes, solo se borra un error ya corregido.
    el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => (intentados.has(el) ? mostrarError(el, mensajeDe(el)) : limpiarError(el)));
    el.addEventListener('blur', () => { if (intentados.has(el) || el.value) mostrarError(el, mensajeDe(el)); });
  });
  campos.invitados.addEventListener('input', pintarEstimado);
  radios.forEach((r) => r.addEventListener('change', () => { pintarEstimado(); sincronizar(); }));

  /* ── Tarjetas de paquete seleccionables ──────
     Cada tarjeta recibe un botón (aria-pressed, nombrado por su h3) que la cubre entera: elegirla marca esa opción del
     formulario; pulsarla otra vez, o "Aún no sé" en el formulario, la vacía. Siempre en sincronía con las opciones,
     en los dos sentidos. La elegida se llena de café con leche (privados.css): .is-elegido sube el líquido, .is-tinto
     (a mitad) cambia el texto a tinta y .is-lleno (al final) deja el fondo café con leche. Sin JS no hay botón: "Elegir"
     sigue llevando al formulario. */
  const tarjetas = [...document.querySelectorAll('#paquetes [data-paquete]')].filter((li) => li.querySelector('.paquete__tarjeta'));
  const relojes = new Map();
  tarjetas.forEach((li) => {
    const k = li.dataset.paquete;
    const t = li.querySelector('.paquete__tarjeta');
    const h3 = t.querySelector('h3');
    if (h3 && !h3.id) h3.id = `paquete-${k}-titulo`;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'paquete__sel';
    b.setAttribute('aria-pressed', 'false');
    if (h3) b.setAttribute('aria-labelledby', h3.id);
    b.addEventListener('click', () => elegirPaquete(b.getAttribute('aria-pressed') === 'true' ? '' : k));
    const vaso = document.createElement('span');
    vaso.className = 'paquete__vaso';
    vaso.setAttribute('aria-hidden', 'true');
    vaso.innerHTML = '<span class="paquete__liquido"><span class="paquete__ola"></span></span>';
    t.prepend(vaso);
    t.prepend(b); // el primero de la tarjeta en el orden del tabulador, antes de "Elegir"
    const media = t.querySelector('.paquete__media') || t;
    const sello = document.createElement('span');
    sello.className = 'paquete__estado';
    sello.setAttribute('aria-hidden', 'true'); // el estado lo dice aria-pressed
    sello.textContent = '✓ Elegido';
    media.appendChild(sello);
  });
  // Duración del llenado (--d-llenar en privados.css); casi cero con movimiento reducido.
  const llenado = (li) => {
    if (reducido()) return 0;
    const v = getComputedStyle(li).getPropertyValue('--d-llenar').trim();
    const n = parseFloat(v);
    return Number.isFinite(n) ? (/ms$/.test(v) ? n : n * 1000) : 1200;
  };
  function sincronizar() {
    const v = paqueteElegido();
    tarjetas.forEach((li) => {
      const on = li.dataset.paquete === v;
      const b = li.querySelector('.paquete__sel');
      if (b) b.setAttribute('aria-pressed', String(on));
      if (on === li.classList.contains('is-elegido')) return;
      clearTimeout(relojes.get(li));
      if (!on) { li.classList.remove('is-elegido', 'is-tinto', 'is-lleno'); return; }
      li.classList.add('is-elegido');
      const d = llenado(li);
      if (!d) { li.classList.add('is-tinto', 'is-lleno'); return; }
      // Texto a tinta a mitad del llenado; fondo café con leche cuando el líquido termina de subir (transitionend, o un
      // margen si no llega: WebKit puede ir más lento con la página cargada).
      relojes.set(li, setTimeout(() => {
        li.classList.add('is-tinto');
        const liq = li.querySelector('.paquete__liquido');
        const fin = () => { if (li.classList.contains('is-elegido')) li.classList.add('is-lleno'); };
        if (liq) liq.addEventListener('transitionend', (e) => { if (e.target === liq && e.propertyName === 'transform') fin(); }, { once: true });
        relojes.set(li, setTimeout(fin, d * 0.55 + 600));
      }, d * 0.45));
    });
  }
  function elegirPaquete(k) {
    const radio = radios.find((r) => r.value === k) || radios.find((r) => r.value === '');
    if (!radio) return;
    radio.checked = true;
    pintarEstimado();
    sincronizar();
    vista.avisar();
  }

  /* ── Mensaje de WhatsApp ─────────────────── */
  // Mismo formato que el formulario de siempre (saludo, una línea por dato con su emoji); sin línea en blanco.
  function fechaLarga(iso) {
    const [a, m, d] = iso.split('-').map(Number);
    try {
      return new Intl.DateTimeFormat('es-CO', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(Date.UTC(a, m - 1, d)));
    } catch (e) { return iso; }
  }
  function mensaje() {
    const p = paqueteElegido();
    const c = calcular();
    const comentario = campos.comentario.value.trim();
    return [
      'Hola NY Workcafe! Me interesa un evento privado:',
      `👤 Nombre: ${campos.nombre.value.trim()}`,
      `📞 Teléfono: ${campos.celular.value.trim()}`,
      `✉️ Correo: ${campos.correo.value.trim()}`,
      `🎉 Tipo de evento: ${campos.tipo.value}`,
      `📦 Paquete de interés: ${p ? PAQUETES[p] : 'Por definir'}`,
      `👥 Personas: ${campos.invitados.value.trim()}`,
      `📅 Fecha preferida: ${fechaLarga(campos.fecha.value)}`,
      c.total ? `💰 Referencia: ${pesos(c.precio)} por persona × ${c.n} = ${pesos(c.total)}` : '',
      comentario ? `📝 Detalles: ${comentario}` : '',
    ].filter(Boolean).join('\n');
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (vista.sigue()) return; // de a un paso: Enter en un campo = Siguiente
    const malos = validar(validables);
    if (malos.length) {
      estado.textContent = malos.length === 1 ? 'Revisa el campo marcado.' : `Revisa los ${malos.length} campos marcados.`;
      irA(malos[0]);
      return;
    }
    const url = `${WA}?text=${encodeURIComponent(mensaje())}`;
    window.open(url, '_blank', 'noopener');
    vista.enviado();
    estado.textContent = 'Listo: abrimos WhatsApp en otra pestaña con tu mensaje. Revísalo y envíalo desde allí.';
  });

  pintarEstimado();
  sincronizar();
  window.NYWCotiza = { mensaje, precios, calcular, elegirPaquete, completo };
  // Lo que usa cotiza-pasos.js; responde con su propia "vista" (de a un paso).
  NYWCotiza.conPasos = (armar) => {
    clearTimeout(reloj);
    // Llegan tarde, con el completo ya puesto: a quien lo tiene delante no se le cambia.
    if (!seccion.classList.contains('con-pasos') && form.getBoundingClientRect().top < window.innerHeight) return;
    listos = true;
    seccion.classList.add('con-pasos');
    vista = armar({ form, campos, radios, validables, estado, reducido, mensajeDe, validar, invitadosValidos, paqueteElegido, irA });
    vista.avisar();
    irPendiente();
  };

  /* ── "La mesa se sirve": el formulario de a un paso (cotiza-pasos.js), después del load: su peso le costaba ~0,1 s a la
     foto del letrero. Quien ya está cerca (entra por #cotiza, recarga ahí o baja rápido) los recibe de una vez. ── */
  new IntersectionObserver((es, ver) => {
    if (!es.some((e) => e.isIntersecting)) return;
    ver.disconnect();
    pedirPasos();
  }, { rootMargin: '100% 0px' }).observe(seccion);

  /* ── Después del load, también con movimiento reducido: assets/js/privados-capas.js (la ventana de la finca y las
     tazas de "En todos los paquetes", con su CSS) y assets/js/privados-granos.js (los granos sobre el crema del letrero;
     quietos con movimiento reducido). Fuera del HTML y del CSS iniciales: con las capas de la ventana como
     imágenes perezosas (Chromium las pedía durante la carga) y su CSS en el que bloquea el render, el LCP de
     escritorio (la foto del letrero) empeoraba ~0,2 s. ── */
  const capas = () => {
    for (const f of ['privados-capas.js', 'privados-granos.js']) {
      const sc = document.createElement('script');
      sc.src = guion ? guion.replace(/cotiza\.js(\?.*)?$/, f) : `assets/js/${f}`;
      document.body.appendChild(sc);
    }
    // "Nuestro espacio" (assets/js/recorrido.js): la cámara por el local. Si no llega, la lista de fotos con su frase.
    const espacio = $('espacio');
    if (!espacio || !espacio.classList.contains('con-recorrido')) return;
    const rec = document.createElement('script');
    rec.src = guion ? guion.replace(/cotiza\.js(\?.*)?$/, 'recorrido.js') : 'assets/js/recorrido.js';
    rec.onerror = () => espacio.classList.remove('con-recorrido');
    document.body.appendChild(rec);
  };
  const alCargar = () => { capas(); pedirPasos(); };
  if (document.readyState === 'complete') alCargar();
  else window.addEventListener('load', alCargar, { once: true });

  /* ── Los efectos inmersivos (assets/js/privados.js: la ventana con el scroll, vapor,
     inclinación de las tarjetas) se piden después del load, para no competir con la foto del LCP, y
     nunca con movimiento reducido. ── */
  if (!reducido()) {
    const base = (document.currentScript && document.currentScript.src) || '';
    const pedir = () => {
      const sc = document.createElement('script');
      sc.src = base ? base.replace(/cotiza\.js(\?.*)?$/, 'privados.js') : 'assets/js/privados.js';
      document.body.appendChild(sc);
    };
    if (document.readyState === 'complete') pedir();
    else window.addEventListener('load', pedir, { once: true });
  }
})();
