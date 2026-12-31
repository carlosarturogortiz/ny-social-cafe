/**
 * NY WORKCAFE — Brunch privados: "Cotiza tu evento", viaje en metro (2026-12-30)
 * La pide cotiza-pasos.js al acercarse a la sección. El visitante va en un vagón de la Línea B: cada paso del formulario es
 * una estación, que toma el nombre de lo que respondió; un vaso de café por invitado se sienta en las bancas; en la última,
 * NY Workcafe, se abren las puertas y sale a su mesa ya servida (assets/js/mesa.js, que se pide solo al acercarse a ella).
 * Decorativa (aria-hidden): todo está dicho en el formulario, que nunca espera al tren. Oye "cotiza:mesa" y
 * form.dataset.enPaso. Capas: tools/blender/vagon.py; assets/img/viaje/viaje.json dice dónde va cada cosa.
 * Con movimiento reducido: los mismos estados, sin viaje. Si algo falla, queda la mesa de siempre.
 */
(function () {
  'use strict';
  if (window.NYWViaje) return;
  const mesa = document.getElementById('mesa');
  const form = document.getElementById('event-form');
  if (!mesa || !form || !window.NYWCotiza || !NYWCotiza.estado) return;
  const src = (document.currentScript && document.currentScript.src) || '';
  const base = src ? src.replace(/js\/viaje\.js(\?.*)?$/, '') : 'assets/';
  const ancha = window.matchMedia('(min-width: 64rem)');
  const reducido = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ULTIMA = 4;
  const VIAJE = 2100, PUERTAS = 750, SALIDA = 1500, TRAMOS = 3;
  const PAQUETE = { basico: 'Básico', medio: 'Medio', full: 'Full · Mimosa' };
  const NOMBRES = [...form.querySelectorAll('fieldset[data-paso]')].map((f) => f.dataset.paso);
  const nuevo = (etq, clase, html) => { const e = document.createElement(etq); if (clase) e.className = clase; if (html) e.innerHTML = html; return e; };
  const pct = (n) => `${+(n * 100).toFixed(3)}%`;
  const entre = (el, [x0, y0, x1, y1]) => Object.assign(el.style, { left: pct(x0), top: pct(y0), width: pct(x1 - x0), height: pct(y1 - y0) });
  const situar = (el, [x, y, w, h]) => entre(el, [x, y, x + w, y + h]);
  const quieta = (p) => p.catch(() => {});

  const viaje = nuevo('div', 'viaje');
  viaje.setAttribute('aria-hidden', 'true');
  viaje.dataset.viaje = 'cargando';
  let datos, m, v, caja, via, vagon, puerta, led, listoCaja;
  let en = 0;            // la estación donde está (o a la que va) el tren
  let afuera = false;    // ya salió a la mesa
  let turno = 0;         // solo manda la última orden
  let animas = [];

  const pasoActual = () => Math.max(0, (Number(form.dataset.enPaso) || 1) - 1);

  let mesaPedida = null;
  function pedirMesa() {
    if (mesaPedida) return mesaPedida;
    mesaPedida = new Promise((ok) => {
      const mirar = new MutationObserver(ver);
      function ver() { if (/lista|sin-escena/.test(mesa.dataset.mesa || '')) { mirar.disconnect(); ok(mesa.dataset.mesa === 'lista'); } }
      mirar.observe(mesa, { attributes: true, attributeFilter: ['data-mesa'] });
      const sc = nuevo('script');
      sc.src = base + 'js/mesa.js';
      sc.onerror = () => ok(false);
      document.body.appendChild(sc);
      ver();
    });
    return mesaPedida;
  }

  const css = nuevo('link');
  css.rel = 'stylesheet';
  css.href = base + 'css/viaje.css';
  const conCss = new Promise((ok, mal) => { css.onload = ok; css.onerror = mal; });
  document.head.appendChild(css);
  Promise.all([fetch(base + 'img/viaje/viaje.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }), conCss])
    .then(([d]) => {
      datos = d;
      mesa.after(viaje);
      form.addEventListener('cotiza:mesa', (e) => { pintar(e.detail); mover(); });
      ancha.addEventListener('change', () => { armar().catch(rendirse); });
      window.NYWViaje = { estado: () => ({ estacion: en, afuera, moviendo: animas.length > 0 }) };
      return armar();
    })
    .catch(rendirse);

  function rendirse(err) {
    viaje.remove();
    mesa.style.transform = '';
    pedirMesa();
    if (window.console) console.warn('NYWViaje:', err);
  }

  function imagen(archivo, clase) {
    const i = new Image();
    i.alt = '';
    i.decoding = 'async';
    if (clase) i.className = clase;
    i.src = `${base}img/viaje/${v}/${archivo}.webp`;
    return i;
  }

  // Una parada: el andén y sus letreros. La última es la entrada del café, con el hueco por el que se ve la mesa.
  function parada(i) {
    const p = nuevo('div', 'viaje__parada');
    p.dataset.parada = i;
    p.append(imagen(i === ULTIMA ? 'cafe' : 'estacion', 'viaje__fondo'));
    for (const r of m.letreros) { const l = nuevo('div', 'viaje__mosaico', '<span></span>'); entre(l, r); p.append(l); }
    if (i === ULTIMA) { const r = nuevo('div', 'viaje__rotulo', '<span>NY Workcafe</span>'); entre(r, m.rotulo); p.append(r); }
    rotular(p);
    return p;
  }

  async function armar() {
    turno++;
    parar();
    v = ancha.matches ? 'd' : 'm';
    m = datos[v];
    const nueva = nuevo('div', 'viaje__caja');
    nueva.dataset.v = v;
    const tren = nuevo('div', 'viaje__tren');
    via = nuevo('div', 'viaje__via');
    puerta = nuevo('div', 'viaje__puerta');
    entre(puerta, m.puerta);
    // las dos hojas salen de la misma imagen
    const [hx, hy, hw, hh] = m.hojas, [px0, py0, px1, py1] = m.puerta, pw = px1 - px0, ph = py1 - py0;
    for (const lado of [0, 1]) {
      const h = nuevo('div', 'viaje__hoja');
      const i = imagen('puerta');
      Object.assign(i.style, { left: pct(((hx - px0) / pw) * 2 - lado), top: pct((hy - py0) / ph), width: pct((hw / pw) * 2), height: pct(hh / ph) });
      h.append(i);
      puerta.append(h);
    }
    vagon = nuevo('div', 'viaje__vagon');
    const fondo = imagen('vagon', 'viaje__fondo');
    led = nuevo('div', 'viaje__led', '<span></span>');
    entre(led, m.led);
    vagon.append(fondo, led);
    m.avisos.forEach((r, k) => {
      const a = nuevo('div', `viaje__aviso viaje__aviso--${k ? 'fecha' : 'evento'}`, '<small></small><b></b>');
      entre(a, r);
      vagon.append(a);
    });
    // los vasos: los de la fila de atrás primero
    const [vx, vy, vw, vh] = m.vaso, [ox, oy] = m.vaso0;
    m.vasos.map((p, k) => [p, k]).sort((a, b) => a[0][2] - b[0][2]).forEach(([[x, y, e], k]) => {
      const c = nuevo('span', 'viaje__vaso');
      situar(c, [x + (vx - ox) * e, y + (vy - oy) * e, vw * e, vh * e]);
      c.dataset.k = k;
      vagon.append(c);
    });
    tren.append(via, puerta, vagon);
    nueva.append(tren);
    nueva.style.setProperty('--ojo', `${pct(m.eje)} ${pct((m.portal[1] + m.portal[3]) / 2)}`);
    nueva.style.setProperty('--vaso', `url("${base}img/viaje/${v}/vaso.webp")`);
    nueva.style.setProperty('--tunel', `url("${base}img/viaje/${v}/tunel.webp")`);
    en = pasoActual();
    afuera = false;
    via.replaceChildren(parada(en));
    viaje.replaceChildren(nueva);
    caja = nueva;
    listoCaja = false;
    await Promise.all([fondo.decode(), via.querySelector('img').decode(), ...[...puerta.querySelectorAll('img')].map((i) => i.decode())]);
    if (caja !== nueva) return;
    listoCaja = true;
    caja.classList.add('esta');
    viaje.dataset.viaje = 'listo';
    pintar(NYWCotiza.estado());
    imagen('tunel');
    if (en === ULTIMA) llegar(++turno);
    else decir('Estación', NOMBRES[en]);
  }

  /* ── Lo que responde el formulario ───────── */
  function fechaDe(iso) {
    const [a, mes, d] = iso.split('-').map(Number);
    const p = (o) => new Intl.DateTimeFormat('es-CO', { timeZone: 'UTC', ...o }).format(new Date(Date.UTC(a, mes - 1, d))).replace(/\./g, '');
    return `${p({ weekday: 'short' })} ${d} ${p({ month: 'short' })}`;
  }
  function respuesta(i, e = NYWCotiza.estado()) {
    if (i === 0) return e.tipo === 'Otro' ? 'Tu evento' : e.tipo;
    if (i === 1) return e.invitados ? `${e.invitados} ${e.invitados === 1 ? 'invitado' : 'invitados'}` : '';
    if (i === 2) return e.fecha ? fechaDe(e.fecha) : '';
    if (i === 3) return PAQUETE[e.paquete] || '';
    return 'NY Workcafe';
  }
  const poner = (el, txt) => {
    if (el.textContent === txt) return;
    el.textContent = txt;
    el.style.setProperty('--n', Math.max(7, txt.length));
  };
  function rotular(p) {
    const i = Number(p.dataset.parada);
    const txt = respuesta(i) || NOMBRES[i];
    p.querySelectorAll('.viaje__mosaico span').forEach((s) => poner(s, txt));
  }
  function decir(antes, que) { poner(led.firstChild, antes ? `${antes} ${que}` : que); }

  function pintar(e) {
    if (!listoCaja) return;
    via.querySelectorAll('.viaje__parada').forEach(rotular);
    const aviso = (k, etq, txt) => {
      const a = caja.querySelector(`.viaje__aviso--${k}`);
      poner(a.firstChild, etq);
      poner(a.lastChild, txt);
    };
    aviso('evento', respuesta(0, e) ? 'Hoy celebramos' : 'Línea B', respuesta(0, e) || '¿Qué celebramos?');
    aviso('fecha', e.fecha ? 'Los esperamos' : 'Próximo brunch', respuesta(2, e) || '¿Qué día?');
    const todos = [...caja.querySelectorAll('.viaje__vaso')];
    const antes = todos.filter((c) => c.classList.contains('esta')).length;
    todos.forEach((c) => {
      const k = Number(c.dataset.k);
      c.style.transitionDelay = k >= antes && k < e.invitados && !reducido() ? `${(k - antes) * 45}ms` : '0ms';
      c.classList.toggle('esta', k < e.invitados);
    });
    if (!animas.length && !afuera && en < ULTIMA) { const r = respuesta(en, e); if (r) decir('', r); else decir('Estación', NOMBRES[en]); }
  }

  /* ── El tren ─────────────────────────────── */
  function parar() { const as = animas; animas = []; as.forEach((a) => a.cancel()); }
  // Anima y deja el estado final escrito; si llega otra orden, se corta sin dejar rastro.
  async function animar(el, cuadros, opciones) {
    const a = el.animate(cuadros, { fill: 'both', ...opciones });
    animas.push(a);
    await quieta(a.finished);
    animas = animas.filter((x) => x !== a);
  }
  const hojas = () => [...puerta.children];
  const abiertas = (si) => hojas().forEach((h, k) => { h.style.transform = si ? `translateX(${k ? 100 : -100}%)` : ''; });

  function fijar(i) {          // el estado final de una parada, sin animación
    en = i;
    caja.classList.remove('va');
    via.style.transform = '';
    if (!via.querySelector(`[data-parada="${i}"]`) || via.children.length > 1) via.replaceChildren(parada(i));
    via.firstChild.style.left = '';
  }
  function dentro(si) {
    afuera = !si;
    caja.classList.toggle('afuera', !si);
    abiertas(!si);
    mesa.style.transform = si ? (escalaMesa() || {}).css || '' : '';
    if (!animas.length) caja.style.visibility = si ? '' : 'hidden';
  }
  // La mesa vista desde el vagón: del tamaño de la entrada, alrededor del mismo punto por el que se camina.
  function escalaMesa() {
    if (!caja.offsetWidth || !mesa.offsetWidth) return null;
    const [x0, y0, x1, y1] = m.portal, an = caja.offsetWidth, al = caja.offsetHeight;
    const s = Math.max(((y1 - y0) * al) / mesa.offsetHeight, ((x1 - x0) * an) / mesa.offsetWidth) * 1.03;
    const ox = caja.offsetLeft + (caja.dataset.v === 'm' ? -an / 2 : 0) + ((x0 + x1) / 2) * an, oy = ((y0 + y1) / 2) * al;
    // el centro de la mesa (su eje) cae en el centro de la entrada
    const mx = caja.dataset.v === 'm' ? mesa.offsetWidth / 2 : m.eje * an;
    return { s, baja: mesa.offsetHeight / 2 - oy, css: `translate(${(ox - mx * s).toFixed(1)}px, ${(oy - (mesa.offsetHeight / 2) * s).toFixed(1)}px) scale(${s.toFixed(4)})` };
  }

  async function llegar(t) {   // se abren las puertas y se sale a la mesa
    decir('', 'NY Workcafe');
    const hay = await Promise.race([pedirMesa(), new Promise((ok) => setTimeout(() => ok(null), 6000))]);
    if (t !== turno) return;
    if (!hay) { if (hay === null) pedirMesa().then((ok) => { if (ok && t === turno) llegar(t); }); return; }
    const e = escalaMesa();
    if (e) mesa.style.transform = e.css;
    if (reducido() || !e) { dentro(false); return; }
    await Promise.all(hojas().map((h, k) => animar(h, [{ transform: 'none' }, { transform: `translateX(${k ? 100 : -100}%)` }], { duration: PUERTAS, easing: 'cubic-bezier(0.5, 0, 0.2, 1)' })));
    if (t !== turno) return;
    await caminar(t, false);
  }
  async function caminar(t, volver) {
    const tren = caja.firstChild;
    const op = { duration: volver ? 900 : SALIDA, easing: 'cubic-bezier(0.45, 0, 0.25, 1)', direction: volver ? 'reverse' : 'normal' };
    const e = escalaMesa();
    if (!e) { dentro(volver); return; }
    // La entrada y la mesa crecen a la par (misma escala, mismo centro) hasta que la mesa llena el cuadro.
    const K = 1 / e.s, al = `translateY(${e.baja.toFixed(1)}px)`, lleno = 0.62;
    caja.style.visibility = '';
    await Promise.all([
      animar(tren, [{ transform: 'translateY(0) scale(1)', opacity: 1 }, { transform: `${al} scale(${K})`, opacity: 1, offset: lleno }, { transform: `${al} scale(${K * 1.7})`, opacity: 0 }], op),
      animar(mesa, [{ transform: e.css }, { transform: 'translate(0px, 0px) scale(1)', offset: lleno }, { transform: 'translate(0px, 0px) scale(1)' }], op),
    ]);
    if (t !== turno) return;
    dentro(volver);
    parar();
    tren.getAnimations().concat(mesa.getAnimations(), ...hojas().map((h) => h.getAnimations())).forEach((a) => a.cancel());
    caja.style.visibility = volver ? '' : 'hidden';
  }

  async function mover() {
    const a = pasoActual();
    if (!listoCaja || a === en) return;
    const t = ++turno;
    if (a >= 2) pedirMesa();
    const de = en;
    if (afuera) {
      en = a;
      if (reducido()) { parar(); limpiar(); dentro(true); fijar(a); pintar(NYWCotiza.estado()); return; }
      limpiar();
      await caminar(t, true);
      if (t !== turno) return;
    } else limpiar();
    abiertas(false);
    if (reducido()) { fijar(a); pintar(NYWCotiza.estado()); if (a === ULTIMA) llegar(t); return; }
    // [parada de salida][túnel…][parada de llegada], hacia adelante o hacia atrás
    en = a;
    const s = Math.sign(a - de);
    const sale = parada(de), entra = parada(a), tunel = nuevo('div', 'viaje__tunel');
    tunel.style.width = pct(TRAMOS);
    tunel.style.backgroundSize = `${pct(m.tunel / TRAMOS)} 100%`;
    tunel.style.backgroundSize = `calc(${pct(m.tunel)} / ${TRAMOS}) 100%`;
    tunel.style.left = s > 0 ? '100%' : pct(-TRAMOS);
    entra.style.left = pct(s * (TRAMOS + 1));
    via.replaceChildren(sale, tunel, entra);
    caja.classList.add('va');
    decir('Próxima:', a === ULTIMA ? 'NY Workcafe' : NOMBRES[a]);
    await animar(via, [{ transform: 'none' }, { transform: `translateX(${pct(-s * (TRAMOS + 1))})` }], { duration: VIAJE, easing: 'cubic-bezier(0.55, 0, 0.2, 1)' });
    if (t !== turno) return;
    via.replaceChildren(entra);
    entra.style.left = '';
    limpiar();
    caja.classList.remove('va');
    pintar(NYWCotiza.estado());
    if (a === ULTIMA) llegar(t);
  }
  function limpiar() {
    parar();
    caja.classList.remove('va');
    [via, caja.firstChild, mesa, ...hojas()].forEach((el) => el.getAnimations().forEach((x) => { if (!(x instanceof CSSTransition)) x.cancel(); }));
  }
})();
