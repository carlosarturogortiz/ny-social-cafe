/**
 * NY WORKCAFE — Brunch privados: "La mesa se sirve" (2026-12-29)
 * La pide cotiza.js después del load y al acercarse a "Cotiza tu evento". Pinta en #mesa (aria-hidden: todo lo que muestra
 * ya está dicho en el formulario) lo que responde el formulario (evento "cotiza:mesa", NYWCotiza.estado()):
 *   tipo -> la decoración, invitados -> los puestos, fecha -> el calendario, paquete -> la comida, nombre -> el letrero,
 *   todo completo -> se encienden las guirnaldas.
 * Las capas son renders de tools/blender/mesa.py; assets/img/mesa/mesa.json dice dónde va cada una (fracciones del cuadro).
 * Cada decoración y cada paquete se descargan solo cuando se eligen. Con movimiento reducido: lo mismo, sin animación.
 */
(function () {
  'use strict';
  if (window.NYWMesa) return;
  window.NYWMesa = true;
  const mesa = document.getElementById('mesa');
  const form = document.getElementById('event-form');
  if (!mesa || !form || !window.NYWCotiza) return;
  const src = (document.currentScript && document.currentScript.src) || '';
  const base = src ? src.replace(/js\/mesa\.js(\?.*)?$/, '') : 'assets/';
  const ancha = window.matchMedia('(min-width: 64rem)');
  const reducido = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const CLAVE = { 'Cumpleaños': 'cumple', 'Reunión de negocios': 'negocios', 'Taller o workshop': 'taller', 'Brunch corporativo': 'corporativo', Networking: 'networking', Lanzamiento: 'lanzamiento', Otro: 'otro' };
  // De atrás hacia adelante.
  const HUECOS = ['lados', 'puestos', 'lejos', 'centro', 'cerca'];
  let datos = null;
  let caja = null;
  let v = '';
  const puesto = {}; // qué capa hay en cada hueco

  const nuevo = (etq, clase) => { const e = document.createElement(etq); if (clase) e.className = clase; return e; };
  const pct = (n) => `${+(n * 100).toFixed(3)}%`;
  const situar = (el, [x, y, w, h]) => Object.assign(el.style, { left: pct(x), top: pct(y), width: pct(w), height: pct(h) });
  const dos = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));

  const css = nuevo('link');
  css.rel = 'stylesheet';
  css.href = base + 'css/mesa.css';
  const conCss = new Promise((ok, mal) => { css.onload = ok; css.onerror = mal; });
  document.head.appendChild(css);

  Promise.all([fetch(base + 'img/mesa/mesa.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }), conCss])
    .then(([d]) => {
      datos = d;
      armar();
      ancha.addEventListener('change', armar);
      form.addEventListener('cotiza:mesa', (e) => pintar(e.detail));
    })
    .catch((err) => { mesa.dataset.mesa = 'sin-escena'; if (window.console) console.warn('NYWMesa:', err); });

  function imagen(archivo) {
    const i = new Image();
    i.alt = '';
    i.decoding = 'async';
    i.src = `${base}img/mesa/${v}/${archivo}.webp`;
    return i;
  }

  function armar() {
    v = ancha.matches ? 'd' : 'm';
    const m = datos[v];
    for (const k of Object.keys(puesto)) delete puesto[k];
    caja = nuevo('div', 'mesa__caja');
    caja.dataset.v = v;
    const fondo = imagen('base');
    fondo.className = 'mesa__fondo';
    caja.append(fondo);
    for (const h of HUECOS) { const g = nuevo('div'); g.dataset.hueco = h; caja.append(g); }
    // Los puestos: el más lejano primero, así el de adelante tapa al de atrás.
    const [aw, ah] = m.puestos.atlas;
    const g = caja.querySelector('[data-hueco="puestos"]');
    m.puestos.lista.map((p, k) => [p, k]).reverse().forEach(([p, k]) => {
      const e = nuevo('span', 'mesa__puesto');
      const [x, y, w, h] = p.de;
      situar(e, p.en);
      e.style.backgroundSize = `${pct(aw / w)} ${pct(ah / h)}`;
      e.style.backgroundPosition = `${pct(x / (aw - w || 1))} ${pct(y / (ah - h || 1))}`;
      e.dataset.k = k;
      g.append(e);
    });
    const [[x0, y0], [x1, y1]] = [m.letrero.slice(0, 2), m.letrero.slice(2)];
    const let_ = nuevo('div', 'mesa__letrero');
    situar(let_, [x0, y0, x1 - x0, y1 - y0]);
    let_.innerHTML = '<div><span class="mesa__l1"></span><span class="mesa__l2"></span><span class="mesa__l3"></span></div>';
    const q = m.calendario;
    const cal = nuevo('div', 'mesa__calendario');
    situar(cal, [q[3][0], q[0][1], q[2][0] - q[3][0], q[2][1] - q[0][1]]);
    cal.innerHTML = '<div><span class="mesa__mes"></span><span class="mesa__dia"></span><span class="mesa__sem"></span></div>';
    caja.append(let_, cal);
    mesa.replaceChildren(caja);
    mesa.dataset.mesa = 'cargando';
    const mia = caja;
    (fondo.decode ? fondo.decode() : Promise.resolve()).catch(() => {}).then(() => {
      if (mia !== caja) return;
      caja.classList.add('esta');
      mesa.dataset.mesa = 'lista';
      pintar(NYWCotiza.estado());
    });
  }

  // Cambia la capa de un hueco: la nueva espera a estar decodificada; la vieja se va cuando la nueva llega.
  function cambiar(hueco, archivo) {
    if (puesto[hueco] === archivo) return;
    puesto[hueco] = archivo;
    const g = caja.querySelector(`[data-hueco="${hueco}"]`);
    const viejas = [...g.children];
    const quitar = () => viejas.forEach((e) => {
      e.classList.remove('esta');
      if (reducido()) e.remove(); else setTimeout(() => e.remove(), 450);
    });
    const en = archivo && datos[v].capas[archivo];
    if (!en) { quitar(); return; }
    const i = imagen(archivo);
    i.className = `mesa__cosa mesa__cosa--${hueco}`;
    situar(i, en);
    g.append(i);
    i.decode().then(dos).then(() => {
      if (puesto[hueco] !== archivo || !i.isConnected) { i.remove(); return; }
      quitar();
      i.classList.add('esta');
    }).catch(() => { i.remove(); if (puesto[hueco] === archivo) { puesto[hueco] = ''; quitar(); } });
  }

  let atlas = null;
  function puestos(n) {
    const todos = [...caja.querySelectorAll('.mesa__puesto')];
    if (n && (!atlas || atlas.v !== v)) {
      const i = imagen('puestos');
      atlas = { v, ok: i.decode().catch(() => {}).then(() => { todos.forEach((e) => { e.style.backgroundImage = `url("${i.src}")`; }); }).then(dos) };
    }
    const poner = () => {
      const antes = todos.filter((e) => e.classList.contains('esta')).length;
      todos.forEach((e) => {
        const k = Number(e.dataset.k);
        e.style.transitionDelay = k >= antes && k < n && !reducido() ? `${(k - antes) * 45}ms` : '0ms';
        e.classList.toggle('esta', k < n);
      });
    };
    puestos.n = n;
    if (!n || !atlas) { poner(); return; }
    const mia = caja;
    atlas.ok.then(() => { if (mia === caja && puestos.n === n) poner(); });
  }

  function escribir(el, txt) {
    if (el.textContent === txt) return;
    const vacio = !el.textContent;
    el.textContent = txt;
    if (reducido() || vacio) return;
    el.classList.remove('cambia');
    void el.offsetWidth;
    el.classList.add('cambia');
  }

  function fechaDe(iso) {
    const [a, m, d] = iso.split('-').map(Number);
    const f = new Date(Date.UTC(a, m - 1, d));
    const p = (o) => new Intl.DateTimeFormat('es-CO', { timeZone: 'UTC', ...o }).format(f).replace(/\./g, '');
    return { dia: String(d), mes: p({ month: 'short' }), sem: p({ weekday: 'long' }), corta: `${p({ weekday: 'short' })} ${d} ${p({ month: 'short' })}` };
  }

  function pintar(e) {
    if (!caja || !caja.classList.contains('esta')) return;
    const t = CLAVE[e.tipo] || '';
    cambiar('lados', t && `tipo-${t}-lados`);
    cambiar('centro', t && `tipo-${t}-centro`);
    cambiar('lejos', e.paquete && `paquete-${e.paquete}-lejos`);
    cambiar('cerca', e.paquete && `paquete-${e.paquete}-cerca`);
    puestos(e.invitados);

    const f = e.fecha ? fechaDe(e.fecha) : null;
    const $ = (c) => caja.querySelector(c);
    const tipo = e.tipo === 'Otro' ? 'Tu evento' : e.tipo;
    const resumen = [e.nombre && tipo, e.invitados && `${e.invitados} ${e.invitados === 1 ? 'persona' : 'personas'}`, f && f.corta].filter(Boolean).join(' · ');
    const grande = e.nombre || tipo || 'Tu mesa';
    $('.mesa__l2').style.setProperty('--n', Math.min(40, grande.length));
    $('.mesa__l3').style.setProperty('--n', resumen.length || 14);
    escribir($('.mesa__l1'), e.nombre ? 'Reservado para' : 'NY Workcafe');
    escribir($('.mesa__l2'), grande.length > 40 ? `${grande.slice(0, 39)}…` : grande);
    escribir($('.mesa__l3'), resumen || 'Brunch privado');
    escribir($('.mesa__mes'), f ? f.mes : 'fecha');
    escribir($('.mesa__dia'), f ? f.dia : '?');
    escribir($('.mesa__sem'), f ? f.sem : 'por elegir');

    if (e.completo && !caja.querySelector('.mesa__luces')) {
      const l = imagen('luces');
      l.className = 'mesa__fondo mesa__luces';
      caja.querySelector('.mesa__fondo').after(l);
      l.decode().catch(() => {}).then(dos).then(() => caja.classList.toggle('esta-listo', NYWCotiza.estado().completo));
    } else caja.classList.toggle('esta-listo', e.completo);
  }
})();
