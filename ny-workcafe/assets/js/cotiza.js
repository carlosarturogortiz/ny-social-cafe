/**
 * NY WORKCAFE — Brunch privados: "Cotiza tu evento"
 * Solo en brunch-privados.html, después de motion.js.
 *  - Precios: lee el bloque JSON #precios-paquetes (el ÚNICO lugar de los precios; null = "por confirmar") y pinta
 *    cada tarjeta ("$45.000 por persona") y el estimado de referencia del formulario (precio × invitados).
 *  - Tipos de evento (a.evento[data-tipo]) y "Elegir" (a[data-elegir]): marcan el tipo o el paquete en el formulario,
 *    llevan el formulario a la vista y le dan el foco a ese control. Sin JS son enlaces a #cotiza.
 *  - Tarjetas de paquete seleccionables (botón aria-pressed que cubre cada tarjeta; se llena de café con leche), siempre
 *    en sincronía con las opciones "Paquete" del formulario, en los dos sentidos.
 *  - "La mesa se sirve" (2026-12-29): el formulario va de a un paso (Evento, Invitados, Fecha, Paquete, Datos) con los
 *    mismos campos de siempre; "Siguiente" revisa solo ese paso. Cada cambio avisa a la mesa (evento "cotiza:mesa" con
 *    NYWCotiza.estado()); la escena es de assets/js/mesa.js, decorativa, y se pide al acercarse.
 *  - Después del load pide assets/js/privados-capas.js (la ventana de la finca y las tazas de las características),
 *    assets/js/privados-granos.js (los granos sobre el crema; quietos con movimiento reducido) y
 *    (nunca con movimiento reducido) assets/js/privados.js, los efectos inmersivos.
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
  const escena = form.closest('.cotiza__escena');
  const pasos = [...form.querySelectorAll('fieldset[data-paso]')];
  let paso = 0;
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

  /* ── Llevar el formulario a la vista y enfocar un control ─── */
  // Que se vean la mesa y el paso entero (hasta sus botones). Si no caben por poco, se recorta la mesa por arriba; si el paso
  // es mucho más alto (los datos, en el celular), la mesa arriba y se sigue bajando.
  function llevar(siempre) {
    const cab = document.querySelector('.site-header');
    const alto = (cab ? cab.getBoundingClientRect().height : 72) + 8;
    const er = escena.getBoundingClientRect();
    const fin = form.querySelector('.paso__nav').getBoundingClientRect().bottom;
    const sobra = fin - er.top - (window.innerHeight - alto - 12);
    const mesaAlto = document.getElementById('mesa').getBoundingClientRect().height;
    const recorte = sobra > 0 && er.width < 1000 && sobra < mesaAlto * 0.6 ? sobra : 0;
    const mueve = er.top + recorte - alto;
    if (!siempre && Math.abs(mueve) < 24) return; // ya está a la vista
    const y = Math.max(0, mueve + window.scrollY);
    const lenis = window.NYWMotion && NYWMotion.lenis;
    if (lenis) lenis.scrollTo(y, { immediate: reducido() });
    else window.scrollTo({ top: y, behavior: reducido() ? 'instant' : 'smooth' });
  }
  function irA(control) {
    mostrarPasoDe(control);
    const c = enfocable(control);
    llevar(true);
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
      avisar();
      irA(campos.tipo);
    } else if (elegir) {
      e.preventDefault();
      const radio = radios.find((r) => r.value === elegir.dataset.elegir);
      if (!radio) return;
      radio.checked = true;
      pintarEstimado();
      sincronizar();
      avisar();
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
    avisar();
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
    if (paso < pasos.length - 1) { siguiente(); return; } // Enter en un campo = Siguiente
    const malos = validar(validables);
    if (malos.length) {
      estado.textContent = malos.length === 1 ? 'Revisa el campo marcado.' : `Revisa los ${malos.length} campos marcados.`;
      irA(malos[0]);
      return;
    }
    const url = `${WA}?text=${encodeURIComponent(mensaje())}`;
    window.open(url, '_blank', 'noopener');
    llevar(false); // al volver de WhatsApp, la mesa servida
    estado.textContent = 'Listo: abrimos WhatsApp en otra pestaña con tu mensaje. Revísalo y envíalo desde allí.';
  });

  /* ── De a un paso ────────────────────────── */
  // Se arma al leer la página (el HTML trae los cinco grupos seguidos, para cuando no hay JS). Todos los campos siguen en
  // el formulario; los de otros pasos solo están ocultos.
  const NOMBRES = pasos.map((f) => f.dataset.paso);
  const vistos = new Set([0]);
  const ESPECIE = { basico: 'Bebida pequeña, pan holandés y vaso de fruta', medio: 'Bebida mediana, parfait y tostadas', full: 'Mimosa, wrap de pollo, bebida mediana y parfait', '': 'Lo definimos juntos' };
  const nuevo = (etq, clase, html) => { const e = document.createElement(etq); if (clase) e.className = clase; if (html) e.innerHTML = html; return e; };

  document.getElementById('cotiza').classList.add('is-pasos');
  document.getElementById('mesa').hidden = false;
  document.querySelector('.cotiza__ilustra').hidden = false;

  const progreso = nuevo('ol', 'progreso');
  progreso.setAttribute('role', 'list');
  progreso.setAttribute('aria-label', 'Pasos de la cotización');
  const botones = NOMBRES.map((n, i) => {
    const li = nuevo('li');
    const b = nuevo('button', '', `<span class="sr-only">Paso ${i + 1}: </span>${n}`);
    b.type = 'button';
    b.addEventListener('click', () => ir(i));
    li.append(b);
    progreso.append(li);
    return b;
  });
  form.prepend(progreso);
  pasos.forEach((f, i) => {
    const l = f.querySelector('legend');
    l.tabIndex = -1;
    l.prepend(nuevo('span', 'sr-only', `Paso ${i + 1} de ${pasos.length}. `));
  });
  pasos[pasos.length - 1].querySelector('legend').after(form.querySelector('.form__ayuda'));

  // Paso 1: el tipo, en opciones de un toque. Escriben en el <select> de siempre, que queda oculto.
  const tiposOp = nuevo('div', 'opciones tipos-op');
  tiposOp.setAttribute('role', 'radiogroup');
  tiposOp.setAttribute('aria-label', 'Tipo de evento');
  tiposOp.setAttribute('aria-required', 'true');
  tiposOp.setAttribute('aria-describedby', 'tipo-evento-error');
  const radiosTipo = [...campos.tipo.options].filter((o) => o.value).map((o) => {
    const l = nuevo('label', 'opcion', '<input type="radio" name="tipo-op"><span></span>');
    l.lastChild.textContent = o.value;
    const r = l.firstChild;
    r.value = o.value;
    r.addEventListener('change', () => { campos.tipo.value = r.value; campos.tipo.dispatchEvent(new Event('change', { bubbles: true })); });
    tiposOp.append(l);
    return r;
  });
  campos.tipo.closest('.campo').querySelector('.campo__error').before(tiposOp);
  campos.tipo.hidden = true;
  form.querySelector('label[for="tipo-evento"]').hidden = true;

  // Paso 2: − y + a los lados del número, y una regla (la misma cifra; para el lector de pantalla basta el número).
  const contador = nuevo('div', 'contador');
  campos.invitados.before(contador);
  const mover = (d, txt, nombre) => {
    const b = nuevo('button', '', `<span aria-hidden="true">${txt}</span><span class="sr-only">${nombre}</span>`);
    b.type = 'button';
    b.addEventListener('click', () => {
      const n = Number(campos.invitados.value) || 0;
      ponerInvitados(n ? Math.min(25, Math.max(8, n + d)) : 8);
    });
    return b;
  };
  contador.append(mover(-1, '−', 'Un invitado menos'), campos.invitados, mover(1, '+', 'Un invitado más'));
  const regla = nuevo('input', 'regla');
  Object.assign(regla, { type: 'range', min: 8, max: 25, step: 1, tabIndex: -1 });
  regla.value = 8;
  regla.setAttribute('aria-hidden', 'true');
  regla.addEventListener('input', () => ponerInvitados(regla.value));
  contador.after(regla);
  function ponerInvitados(n) {
    campos.invitados.value = n;
    campos.invitados.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // Paso 4: qué trae cada paquete, en una línea.
  radios[0].closest('.opciones').classList.add('opciones--paquete');
  radios.forEach((r) => { const t = nuevo('small'); t.textContent = ESPECIE[r.value]; r.nextElementSibling.append(t); });

  const nav = form.querySelector('.paso__nav');
  const enviar = nav.querySelector('[type="submit"]');
  const atras = nuevo('button', 'btn btn--ghost paso__atras', 'Atrás');
  const sigue = nuevo('button', 'btn btn--primary paso__sigue', 'Siguiente');
  atras.type = sigue.type = 'button';
  atras.addEventListener('click', () => ir(paso - 1));
  sigue.addEventListener('click', siguiente);
  nav.prepend(atras, sigue);

  // El grupo flotante (WhatsApp y carrito) se aparta mientras los botones del paso están en pantalla: quedaba encima.
  const flota = document.querySelector('.float-group');
  if (flota) new IntersectionObserver((es) => flota.classList.toggle('se-aparta', es[es.length - 1].isIntersecting)).observe(nav);

  const camposDe = (i) => validables.filter((el) => pasos[i].contains(el));
  const listo = (i) => camposDe(i).every((el) => !mensajeDe(el)) && (i !== 3 || vistos.has(3));

  function pintarPaso() {
    pasos.forEach((f, i) => { f.hidden = i !== paso; });
    atras.hidden = paso === 0;
    sigue.hidden = paso === pasos.length - 1;
    enviar.hidden = !sigue.hidden;
    form.querySelector('.estimado').hidden = paso !== 3;
    form.dataset.enPaso = paso + 1;
    pintarProgreso();
  }
  function pintarProgreso() {
    botones.forEach((b, i) => {
      b.disabled = !vistos.has(i);
      b.parentNode.classList.toggle('is-hecho', vistos.has(i) && listo(i));
      if (i === paso) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
    });
  }
  function poner(i) { paso = i; vistos.add(i); estado.textContent = ''; pintarPaso(); avisar(); }
  function ir(i) {
    poner(i);
    const l = pasos[i].querySelector('legend');
    l.focus({ preventScroll: true }); // el lector de pantalla dice "Paso 2 de 5…"; en el celular no abre el teclado
    llevar(false);
  }
  function siguiente() {
    const malos = validar(camposDe(paso));
    if (malos.length) { enfocable(malos[0]).focus(); return; }
    // Quien entró por "Elegir" (paso 4) vuelve por lo que dejó atrás.
    const falta = pasos.findIndex((f, i) => i < paso && !listo(i));
    ir(falta >= 0 ? falta : paso + 1);
  }
  function mostrarPasoDe(control) {
    const i = pasos.findIndex((f) => f.contains(control));
    if (i >= 0 && i !== paso) poner(i);
  }
  function enfocable(control) {
    return control === campos.tipo ? radiosTipo.find((r) => r.checked) || radiosTipo[0] : control;
  }

  /* ── Lo que la mesa necesita saber ───────── */
  function estadoMesa() {
    const n = Number(campos.invitados.value);
    return {
      tipo: campos.tipo.value,
      invitados: Number.isInteger(n) && n > 0 ? Math.min(25, n) : 0,
      fecha: campos.fecha.value && !mensajeDe(campos.fecha) ? campos.fecha.value : '',
      paquete: paqueteElegido(),
      nombre: campos.nombre.value.trim(),
      completo: validables.every((el) => !mensajeDe(el)),
    };
  }
  function avisar() {
    radiosTipo.forEach((r) => { r.checked = r.value === campos.tipo.value; });
    const mal = campos.tipo.hasAttribute('aria-invalid');
    if (mal) tiposOp.setAttribute('aria-invalid', 'true'); else tiposOp.removeAttribute('aria-invalid');
    if (invitadosValidos()) regla.value = campos.invitados.value;
    pintarProgreso();
    form.dispatchEvent(new CustomEvent('cotiza:mesa', { detail: estadoMesa() }));
  }
  form.addEventListener('input', avisar);
  form.addEventListener('change', avisar);

  pintarEstimado();
  sincronizar();
  pintarPaso();
  avisar(); // el navegador puede traer campos ya llenos (volver atrás)
  window.NYWCotiza = { mensaje, precios, calcular, elegirPaquete, estado: estadoMesa };

  // La escena: después del load y cuando la sección está a menos de una pantalla.
  const pedirMesa = () => {
    const ver = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      ver.disconnect();
      const sc = document.createElement('script');
      sc.src = guion ? guion.replace(/cotiza\.js(\?.*)?$/, 'mesa.js') : 'assets/js/mesa.js';
      document.body.appendChild(sc);
    }, { rootMargin: '100% 0px' });
    ver.observe(escena);
  };

  /* ── Después del load, también con movimiento reducido: assets/js/privados-capas.js (la ventana de la finca y las
     tazas de "En todos los paquetes", con su CSS) y assets/js/privados-granos.js (los granos sobre el crema del letrero
     y de "Nuestro espacio"; quietos con movimiento reducido). Fuera del HTML y del CSS iniciales: con las capas de la ventana como
     imágenes perezosas (Chromium las pedía durante la carga) y su CSS en el que bloquea el render, el LCP de
     escritorio (la foto del letrero) empeoraba ~0,2 s. ── */
  const guion = (document.currentScript && document.currentScript.src) || '';
  const capas = () => {
    for (const f of ['privados-capas.js', 'privados-granos.js']) {
      const sc = document.createElement('script');
      sc.src = guion ? guion.replace(/cotiza\.js(\?.*)?$/, f) : `assets/js/${f}`;
      document.body.appendChild(sc);
    }
  };
  const alCargar = () => { capas(); pedirMesa(); };
  if (document.readyState === 'complete') alCargar();
  else window.addEventListener('load', alCargar, { once: true });

  /* ── Los efectos inmersivos (assets/js/privados.js: vertido de las fotos, la ventana con el scroll, vapor,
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
