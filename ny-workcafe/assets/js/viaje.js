/**
 * NY WORKCAFE — Brunch privados: "Cotiza tu evento", viaje en metro (2026-12-30)
 * La pide cotiza-pasos.js al acercarse a la sección. El visitante va en un vagón de la Línea B, de Brooklyn a su mesa:
 *   0 Evento     Dumbo, al aire libre (foto de la casa por la ventana)
 *   1 Invitados  el puente: el tren cruza el río con el puente de Brooklyn al lado y avanza un poco con cada invitado
 *   2 Fecha      Manhattan, con el Empire State (foto de la casa)
 *   3 Paquete    estación subterránea, con la foto del puente de mural
 *   4 Datos      NY Workcafe: se abren las puertas y sale a su mesa ya servida (assets/js/mesa.js)
 * Los letreros toman el nombre de lo que respondió y un vaso de café por invitado va en los portavasos de las bancas.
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
  const PUENTE = 1;
  const PUERTAS = 750, SALIDA = 1500;
  const TUNEL = 2;                          // cuadros de túnel entre dos lugares: tapa del todo el cambio de vista
  const FUERA = [1, 1, 1, 0, 0];            // al aire libre
  const VISTAS = { 0: ['dumbo', 0.66], 2: ['empire', 0.634] }; // la foto y qué punto de ella (en altos de cuadro) va en las puertas
  const TORRE = 2.007;                      // la primera torre del puente en el panorama
  const SIN_RESPUESTA = ['Dumbo, Brooklyn', 'Puente de Brooklyn', 'Midtown, Manhattan', 'Próxima: NY Workcafe', 'NY Workcafe'];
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
  let datos, m, v, caja, vista, via, vagon, puerta, led, listoCaja;
  let en = 0;            // la estación donde está (o a la que va) el tren
  let afuera = false;    // ya salió a la mesa
  let turno = 0;         // solo manda la última orden
  let animas = [];
  let rueda = 0;         // el cuadro pedido mientras el tren se mueve
  let panX = 0;          // por dónde va el panorama del puente (altos de cuadro)
  const limitar = (n, a, b) => Math.max(a, Math.min(b, n));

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
      window.NYWViaje = { estado: () => ({ estacion: en, afuera, moviendo: rodando || animas.length > 0 || rueda > 0, puente: +panX.toFixed(3) }) };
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
    i.src = ruta(archivo);
    return i;
  }
  // Lo que es igual en las dos pantallas va suelto en img/viaje/; lo que depende del encuadre, en d/ o m/.
  const COMUN = /^(dumbo|empire|mural|aviso-.*|panorama|vigas.*)$/;
  function ruta(archivo) { return `${base}img/viaje/${COMUN.test(archivo) ? '' : `${v}/`}${archivo}.webp`; }
  const prop = () => (v === 'd' ? 16 / 9 : 1);      // ancho del cuadro, en altos

  // Lo lejano de cada lugar (la foto o el panorama del río). Bajo tierra no hay; en la última se ve la mesa.
  function ponerVista(i) {
    if (vista.dataset.vista === String(i)) return;
    vista.dataset.vista = i;
    vista.style.transform = '';
    const [y0, y1] = m.banda, A = prop();
    if (i === PUENTE) {
      const p = imagen('panorama');
      situar(p, [0, y0, m.largo / A, y1 - y0]);
      vista.replaceChildren(p);
    } else if (VISTAS[i]) {
      const p = imagen(VISTAS[i][0]);
      situar(p, [m.eje - VISTAS[i][1] / A, y0, 1.25 / A, y1 - y0]);
      vista.replaceChildren(p);
    } else vista.replaceChildren();
  }
  // Dónde queda el panorama con n invitados: la torre en las puertas; con cada uno, un poco más cerca de Manhattan.
  function panoramaEn(n) { return TORRE + 0.095 - m.eje * prop() + Math.max(0, n - 7) * 0.035; }
  function ponerPanorama(x) {
    panX = limitar(x, 0, m.largo - prop());
    vista.style.transform = `translateX(${pct(-panX / prop())})`;
  }
  // La estructura del puente por el que va el tren: largo en cuadros; reposo = en qué cuadro del tramo se detiene
  // (con un montante justo detrás del marco de las puertas, para que no tape la vista).
  function vigas(largo, reposo) {
    const g = nuevo('div', 'viaje__vigas', '<i></i><i></i>');
    g.dataset.parada = PUENTE;
    const A = prop(), x = `calc(100cqw * ${(reposo + m.eje).toFixed(5)})`;
    Object.assign(g.style, { width: pct(largo), top: pct(m.banda[0]), height: pct(m.banda[1] - m.banda[0]) });
    ['vigas', 'vigas-b'].forEach((n, k) => Object.assign(g.children[k].style, { backgroundImage: `url("${ruta(n)}")`, backgroundSize: `calc(100cqw * ${(m.viga / A).toFixed(5)}) 100%`, backgroundPosition: `${x} 0` }));
    return g;
  }
  const previas = {};
  function traer(i) {      // las imágenes de un lugar, decodificadas antes de llegar
    const k = `${v}${i}`;
    const de = [['dumbo', 'aire'], ['panorama', 'vigas', 'vigas-b'], ['empire', 'aire'], ['estacion', 'mural'], ['cafe']][i];
    if (!previas[k]) {
      const fotos = [...de, 'tunel'].map((n) => imagen(n));   // se guardan para que sigan en memoria al llegar
      previas[k] = { fotos, listas: Promise.all(fotos.map((i) => quieta(i.decode()))) };
    }
    return previas[k].listas;
  }

  // Una parada: el andén y sus letreros. La última es la entrada del café, con el hueco por el que se ve la mesa.
  function parada(i) {
    if (i === PUENTE) { const g = vigas(1 + 2 * holgura(), holgura()); g.style.left = pct(-holgura()); return g; }
    const p = nuevo('div', 'viaje__parada');
    p.dataset.parada = i;
    p.append(imagen(i === ULTIMA ? 'cafe' : FUERA[i] ? 'aire' : 'estacion', 'viaje__fondo'));
    if (i === 3) { const c = imagen('mural', 'viaje__mural'); entre(c, m.mural); p.append(c); }
    for (const r of FUERA[i] ? m.letreros_aire : m.letreros) { const l = nuevo('div', 'viaje__mosaico', '<span></span>'); entre(l, r); p.append(l); }
    if (i === ULTIMA) { const r = nuevo('div', 'viaje__rotulo', '<span>NY Workcafe</span>'); entre(r, m.rotulo); p.append(r); }
    rotular(p);
    return p;
  }
  const holgura = () => Math.ceil((3 * m.viga) / prop()); // vigas de sobra a los lados: con cada invitado pasan hasta tres

  async function armar() {
    turno++;
    parar();
    v = ancha.matches ? 'd' : 'm';
    m = datos[v];
    const nueva = nuevo('div', 'viaje__caja');
    nueva.dataset.v = v;
    const tren = nuevo('div', 'viaje__tren');
    vista = nuevo('div', 'viaje__vista');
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
    vagon.append(fondo, nuevo('div', 'viaje__sol'), nuevo('div', 'viaje__penumbra'), nuevo('div', 'viaje__sombras', '<i></i>'), led);
    vagon.style.setProperty('--tramo', `calc(100cqw * ${((m.viga * 1.5) / prop()).toFixed(5)})`);
    vagon.style.setProperty('--vagon', `url("${ruta('vagon')}")`);
    m.avisos.forEach((r, k) => {
      const a = nuevo('div', `viaje__aviso viaje__aviso--${k ? 'fecha' : 'evento'}`, '<small></small><b></b>');
      entre(a, r);
      a.style.backgroundImage = `url("${ruta(k ? 'aviso-empire' : 'aviso-puente')}")`;
      vagon.append(a);
    });
    // El café del grupo: portavasos de cartón para cuatro, a lado y lado, y un vaso por invitado. Se llenan de atrás hacia
    // adelante, así el nuevo siempre queda delante. Todos salen de una sola lámina.
    const pieza = (clase, p, k) => {
      const c = nuevo('span', clase);
      situar(c, p);
      Object.assign(c.style, { backgroundSize: `${p[4]}% ${p[5]}%`, backgroundPosition: `${p[6]}% ${p[7]}%` });
      c.dataset.k = k;
      vagon.append(c);
    };
    m.vasos.forEach((p, k) => {
      const q = Math.floor(k / 8) * 2 + (k % 2);          // su portavasos
      if (k % 8 < 2) pieza('viaje__porta', m.portas[q], k); // llega con su primer vaso
      pieza('viaje__vaso', p, k);
    });
    tren.append(vista, via, puerta, vagon);
    nueva.append(tren);
    nueva.style.setProperty('--ojo', `${pct(m.eje)} ${pct((m.portal[1] + m.portal[3]) / 2)}`);
    nueva.style.setProperty('--vasos', `url("${ruta('vasos')}")`);
    nueva.style.setProperty('--tunel', `url("${ruta('tunel')}")`);
    en = pasoActual();
    afuera = false;
    caja = nueva;
    fijar(en);
    viaje.replaceChildren(nueva);
    listoCaja = false;
    await Promise.all([fondo.decode(), traer(en), ...[...puerta.querySelectorAll('img')].map((i) => i.decode())]);
    if (caja !== nueva) return;
    listoCaja = true;
    caja.classList.add('esta');
    viaje.dataset.viaje = 'listo';
    pintar(NYWCotiza.estado());
    if (en === ULTIMA) llegar(++turno); else traer(en + 1);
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
    if (i === PUENTE) return;
    const txt = respuesta(i) || NOMBRES[i];
    p.querySelectorAll('.viaje__mosaico span').forEach((s) => poner(s, txt));
  }
  function decir(antes, que) { poner(led.firstChild, antes ? `${antes} ${que}` : que); }

  function pintar(e) {
    if (!listoCaja) return;
    via.querySelectorAll('.viaje__parada').forEach(rotular);
    const aviso = (k, etq, txt) => {
      const a = caja.querySelector(`.viaje__aviso--${k}`);
      a.classList.toggle('es-foto', !txt);
      poner(a.firstChild, etq);
      poner(a.lastChild, txt);
    };
    aviso('evento', respuesta(0, e) ? 'Hoy celebramos' : '', respuesta(0, e));
    aviso('fecha', e.fecha ? 'Los esperamos' : '', respuesta(2, e));
    const todos = [...caja.querySelectorAll('.viaje__vaso')];
    const antes = todos.filter((c) => c.classList.contains('esta')).length;
    todos.forEach((c) => {
      const k = Number(c.dataset.k);
      const espera = k >= antes && k < e.invitados && !reducido() ? 140 + (k - antes) * Math.min(130, 1800 / (e.invitados - antes)) : 0;
      c.style.setProperty('--espera', `${Math.round(espera)}ms`);
      c.classList.toggle('esta', k < e.invitados);
    });
    caja.querySelectorAll('.viaje__porta').forEach((c) => {
      const k = Number(c.dataset.k);
      c.style.setProperty('--espera', k >= antes && k < e.invitados && !reducido() ? `${Math.round((k - antes) * Math.min(130, 1800 / (e.invitados - antes)))}ms` : '0ms');
      c.classList.toggle('esta', k < e.invitados);
    });
    if (!rodando && !afuera && en < ULTIMA) decir('', respuesta(en, e) || SIN_RESPUESTA[en]);
    if (en === PUENTE && !rodando && !afuera) avanzar(e.invitados);
  }

  /* ── El tren ─────────────────────────────── */
  let rodando = false;   // de una parada a otra
  function parar() {
    const as = animas;
    animas = [];
    as.forEach((a) => a.cancel());
    cancelAnimationFrame(rueda);
    rueda = 0;
    rodando = false;
  }
  // Llama a paso(0…1) en cada cuadro; se resuelve al terminar (o nunca llega a 1 si otra orden lo corta).
  function rodar(ms, paso) {
    cancelAnimationFrame(rueda);
    return new Promise((ok) => {
      let t0 = 0;
      const mia = turno;
      const cuadro = (t) => {
        if (mia !== turno) { ok(false); return; }
        t0 = t0 || t;
        const x = Math.min(1, (t - t0) / ms);
        rueda = x < 1 ? requestAnimationFrame(cuadro) : 0;
        paso(x);
        if (x === 1) ok(true);
      };
      rueda = requestAnimationFrame(cuadro);
    });
  }
  // Arranca, va parejo y frena largo, como un tren.
  function marcha(x) {
    const a = 0.24, b = 0.46, V = 1 / (1 - a / 2 - (1 - b) / 2);
    if (x < a) return (V * x * x) / (2 * a);
    if (x < b) return V * (x - a / 2);
    return 1 - (V * (1 - x) * (1 - x)) / (2 * (1 - b));
  }
  // En el puente, cada invitado empuja el tren: pasan unas vigas y Manhattan se acerca.
  function avanzar(n) {
    const de = panX, a = limitar(panoramaEn(n), 0, m.largo - prop());
    if (Math.abs(a - avanzar.meta) < 1e-4) return;
    avanzar.meta = a;
    if (reducido()) { ponerPanorama(a); return; }
    const pasan = Math.sign(a - de) * Math.min(3, Math.max(1, Math.round(Math.abs(a - de) / 0.07))) * (m.viga / prop());
    rodar(1100, (x) => {
      const e = 1 - (1 - x) ** 3;
      ponerPanorama(de + (a - de) * e);
      via.style.transform = x < 1 ? `translateX(${pct(pasan * (1 - e))})` : '';
      via.style.setProperty('--barrido', limitar((1 - x) ** 2 * 1.3 - 0.25, 0, 1).toFixed(3));
      sombras((1 - e) * 1.5, pasan * (1 - e));
    });
  }
  // Las sombras de las vigas recorren el vagón al cruzar el puente; a toda marcha se borran (nada debe parpadear).
  function sombras(fuerza, avance) {
    const s = vagon.querySelector('.viaje__sombras'), tramo = (m.viga * 1.5) / prop();
    s.style.opacity = limitar(fuerza, 0, 1).toFixed(3);
    s.firstChild.style.transform = `translateX(${(((avance % tramo) - tramo) * 100).toFixed(3)}cqw)`;
  }
  function ambiente(sol, tunel) {
    vagon.style.setProperty('--sol', sol.toFixed(3));
    vagon.style.setProperty('--penumbra', tunel.toFixed(3));
  }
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
    via.style.setProperty('--barrido', 0);
    via.replaceChildren(parada(i));
    ponerVista(i);
    if (i === PUENTE) { avanzar.meta = panoramaEn(NYWCotiza.estado().invitados); ponerPanorama(avanzar.meta); }
    ambiente(FUERA[i], 0);
    sombras(0, 0);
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
    en = a;
    rodando = true;
    decir('Próxima:', a === ULTIMA ? 'NY Workcafe' : NOMBRES[a]);
    await Promise.race([traer(a), new Promise((ok) => setTimeout(ok, 900))]);
    if (t !== turno) return;
    // De la parada de salida a la de llegada, con túnel en medio; el puente trae además su tramo de vigas.
    const s = Math.sign(a - de), G = v === 'd' ? 3 : 4;
    const g0 = de === PUENTE ? G : 0, g1 = a === PUENTE ? G : 0, D = g0 + TUNEL + g1 + 1;
    const poner_ = (el, desde, largo) => { el.style.left = pct(s > 0 ? desde : 1 - desde - largo); via.append(el); };
    via.replaceChildren();
    if (g0) poner_(vigas(g0 + 1, s > 0 ? 0 : g0), 0, g0 + 1); else poner_(parada(de), 0, 1);
    const tunel = nuevo('div', 'viaje__tunel');
    tunel.style.width = pct(TUNEL);
    tunel.style.backgroundSize = `calc(${pct(m.tunel)} / ${TUNEL}) 100%`;
    poner_(tunel, g0 + 1, TUNEL);
    if (g1) poner_(vigas(g1 + 1, s > 0 ? g1 : 0), g0 + TUNEL + 1, g1 + 1); else poner_(parada(a), D, 1);
    const x1 = panoramaEn(NYWCotiza.estado().invitados), x0 = vista.dataset.vista === String(PUENTE) ? panX : x1;
    caja.classList.add('va');
    ponerVista(de);
    if (de === PUENTE) ponerPanorama(x0);
    let puente = false;
    await rodar(g1 ? 5000 : g0 ? 3800 : 2400, (x) => {
      const d = D * marcha(x);
      via.style.transform = `translateX(${pct(-s * d)})`;
      const vel = (marcha(Math.min(1, x + 0.01)) - marcha(Math.max(0, x - 0.01))) / 0.02;
      const barrido = limitar(vel * 1.1 - 0.35, 0, 1);
      via.style.setProperty('--barrido', barrido.toFixed(3));
      const llega = d > g0 + (TUNEL + 1) / 2;               // a mitad del túnel, que ya tapa todo, cambia lo de afuera
      if (llega) ponerVista(a);
      if (!llega && de === PUENTE) ponerPanorama(x0 + s * (s > 0 ? 1.2 : 1.4) * Math.min(1, d / (g0 + 1)));
      if (llega && a === PUENTE) ponerPanorama(x1 - s * (s > 0 ? 1.4 : 1.2) * limitar((D - d) / (g1 + 1), 0, 1));
      const sale = limitar(1 - (d - g0), 0, 1), entra = limitar(d - g0 - TUNEL, 0, 1);
      ambiente(FUERA[de] * sale + FUERA[a] * entra, 1 - sale - entra);
      sombras((g0 ? sale : 0) * (1 - barrido) + (g1 ? entra : 0) * (1 - barrido) * limitar(vel * 4, 0, 1), -s * d);
      if (g1 && entra > 0.5 && !puente) { puente = true; decir('', SIN_RESPUESTA[PUENTE]); }
    });
    if (t !== turno) return;
    rodando = false;
    fijar(a);
    if (a === PUENTE) { avanzar.meta = x1; ponerPanorama(x1); }   // si cambió el número en camino, pintar() lo avanza
    limpiar();
    pintar(NYWCotiza.estado());
    if (a === ULTIMA) llegar(t); else traer(a + 1);
  }
  function limpiar() {
    parar();
    caja.classList.remove('va');
    [via, caja.firstChild, mesa, ...hojas()].forEach((el) => el.getAnimations().forEach((x) => { if (!(x instanceof CSSTransition)) x.cancel(); }));
  }
})();
