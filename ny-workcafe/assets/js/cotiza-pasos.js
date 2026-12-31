/**
 * NY WORKCAFE — Brunch privados: "Cotiza tu evento" de a un paso (2026-12-29)
 * La pide cotiza.js después del load (antes, si alguien ya está cerca) y añade assets/css/cotiza-pasos.css; cuando el CSS
 * está, pasa el formulario a cinco pasos: Evento, Invitados, Fecha, Paquete, Datos. Todos los campos siguen en el
 * formulario con sus mismos id (los de otros pasos solo se ocultan) y las validaciones son las de cotiza.js; "Siguiente"
 * revisa solo ese paso. Cada cambio avisa a la mesa (evento "cotiza:mesa" con NYWCotiza.estado()); la escena es de
 * assets/js/mesa.js, decorativa, y se pide al acercarse. Si algo de esto no carga, queda el formulario completo.
 */
(function () {
  'use strict';
  if (!window.NYWCotiza || !NYWCotiza.conPasos || document.querySelector('.is-pasos')) return;
  const guion = (document.currentScript && document.currentScript.src) || '';
  const base = guion ? guion.replace(/js\/cotiza-pasos\.js(\?.*)?$/, '') : 'assets/';
  const estilo = document.createElement('link');
  estilo.rel = 'stylesheet';
  estilo.href = base + 'css/cotiza-pasos.css';
  estilo.onload = () => NYWCotiza.conPasos(armar);
  estilo.onerror = NYWCotiza.completo;
  document.head.appendChild(estilo);

  function armar({ form, campos, radios, validables, estado, reducido, mensajeDe, validar, invitadosValidos, paqueteElegido, irA }) {
    const escena = form.closest('.cotiza__escena');
    const pasos = [...form.querySelectorAll('fieldset[data-paso]')];
    let paso = 0;
    const activo = form.contains(document.activeElement) ? document.activeElement : null; // quien ya estaba en el formulario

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

    /* ── De a un paso ────────────────────────── */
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

    // El grupo flotante (WhatsApp y carrito) se aparta mientras el formulario ocupa la parte baja de la pantalla: tapaba
    // opciones y botones.
    const flota = document.querySelector('.float-group');
    if (flota) new IntersectionObserver((es) => flota.classList.toggle('se-aparta', es[es.length - 1].isIntersecting), { rootMargin: '-75% 0px 0px 0px' }).observe(form);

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

    // La escena: después del load y cuando la sección está a menos de una pantalla.
    const pedirMesa = () => {
      const ver = new IntersectionObserver((es) => {
        if (!es.some((e) => e.isIntersecting)) return;
        ver.disconnect();
        const sc = document.createElement('script');
        sc.src = base + 'js/viaje.js'; // el viaje en metro; él pide la mesa (mesa.js) para la última estación
        sc.onerror = () => { const o = document.createElement('script'); o.src = base + 'js/mesa.js'; document.body.appendChild(o); };
        document.body.appendChild(sc);
      }, { rootMargin: '100% 0px' });
      ver.observe(escena);
    };

    pintarPaso();
    pedirMesa();
    NYWCotiza.estado = estadoMesa;
    // Alguien ya estaba llenando el formulario: sigue en el mismo campo, en su paso.
    if (activo) requestAnimationFrame(() => irA(pasos.some((f) => f.contains(activo)) ? activo : campos.tipo));
    return {
      llevar: () => llevar(true),
      mostrar: mostrarPasoDe,
      enfocable,
      avisar,
      sigue: () => { if (paso === pasos.length - 1) return false; siguiente(); return true; },
      enviado: () => llevar(false), // al volver de WhatsApp, la mesa servida
    };
  }
})();
