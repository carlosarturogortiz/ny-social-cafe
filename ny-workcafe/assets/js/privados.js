/**
 * NY WORKCAFE — Brunch privados: efectos inmersivos (2026-12-15, el dueño: "que las fotos tengan alguna interacción con el
 * café" y paquetes "seleccionables, inmersivos y que tengan respuesta al cursor").
 * Lo pide cotiza.js después del load, y nunca con movimiento reducido. Primero añade assets/css/privados-efectos.css y
 * espera a que cargue; sin él no hace nada. Solo transform, opacity y máscara: nada mueve el layout (CLS 0).
 *  1. Vertido: cada foto [data-vierte] que aún no se ve se oculta (.vierte) y, al entrar en pantalla, una ola de café
 *     la revela de abajo arriba (.is-vertiendo, 1,5 s) y queda sin máscara (.is-vertido). Una vez por foto; las que ya
 *     están a la vista (o por encima) al arrancar se quedan como están.
 *  2. (Los granos y el saco del letrero salieron de aquí el 2026-12-17: los granos sobre crema del letrero y de
 *     "Nuestro espacio" son de privados-granos.js, que se carga también con movimiento reducido.)
 *  6. La ventana de la finca (#incluye, [data-ventana]): los postigos se abren con el scroll (--abre 0 → 1: cerrados
 *     cuando la ventana asoma, abiertos del todo cuando su centro llega al centro de la pantalla; reversible). Sin este
 *     script (movimiento reducido, sin JS) la ventana queda abierta (privados.css).
 *  7. "En todos los paquetes": cambia cada icono del sprite por uno en línea cuyas partes se animan (privados-efectos.css:
 *     el chorro y el gesto de cada uno al pasar el cursor; las tazas son de privados-capas.js). En pantallas táctiles
 *     (sin hover) cada característica se sirve una vez al entrar en pantalla (.is-servido, escalonado, 1,9 s).
 *  3. Vapor: tres volutas tenues sobre la foto del letrero.
 *  4. Paquetes, solo con puntero fino: la tarjeta se inclina hacia el cursor (≤ 7°), se levanta con su sombra y un brillo
 *     de oro sigue al cursor (rAF; transform y opacity).
 * NYWPrivados.estado() → { listo, vertidos, esperando, vapor, inclinacion, ventana: null | abre (0..1), servidos }
 * (diagnóstico y pruebas).
 */
(function () {
  'use strict';
  if (window.NYWPrivados) return;

  const mq = (q) => window.matchMedia(q).matches;
  const estado = { listo: false, vertidos: 0, esperando: 0, vapor: false, inclinacion: false, ventana: null, servidos: 0 };
  window.NYWPrivados = { estado: () => ({ ...estado }) };
  if (mq('(prefers-reduced-motion: reduce)')) return;

  const script = document.currentScript;
  const base = script && script.src ? script.src.replace(/js\/privados\.js(\?.*)?$/, '') : 'assets/';
  const fino = mq('(hover: hover) and (pointer: fine)');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = base + 'css/privados-efectos.css';
  css.onload = () => {
    try {
      vertido();
      vapor();
      ventana();
      iconos();
      servir();
      if (fino) inclinar();
      estado.listo = true;
    } catch (err) {
      // Ante cualquier fallo, que las fotos queden a la vista.
      document.querySelectorAll('.vierte').forEach((f) => f.classList.remove('vierte', 'is-vertiendo'));
      const v = document.querySelector('[data-ventana]');
      if (v) v.style.removeProperty('--abre');
      if (window.console) console.warn('NYWPrivados:', err);
    }
  };
  document.head.appendChild(css);

  /* ── 1. Vertido ─────────────────────────────── */
  function vertido() {
    if (!('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver((entradas) => {
      for (const e of entradas) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        verter(e.target);
      }
    }, { rootMargin: '0px 0px -12% 0px' });
    for (const f of document.querySelectorAll('[data-vierte]')) {
      if (f.getBoundingClientRect().top < window.innerHeight) continue; // ya a la vista o por encima
      f.classList.add('vierte');
      estado.esperando++;
      io.observe(f);
    }
  }
  function verter(f) {
    let hecho = false;
    const fin = () => {
      if (hecho) return;
      hecho = true;
      f.classList.remove('vierte', 'is-vertiendo');
      f.classList.add('is-vertido');
      estado.vertidos++;
      estado.esperando--;
    };
    const img = f.querySelector('img');
    if (img) img.addEventListener('animationend', (ev) => { if (ev.animationName === 'vierte-mascara') fin(); });
    setTimeout(fin, 2400); // por si animationend no llega (pestaña en segundo plano)
    f.classList.add('is-vertiendo');
  }

  /* ── 3. Vapor ──────────────────────────────── */
  function vapor() {
    const foto = document.querySelector('.privados__foto');
    if (!foto) return;
    const v = document.createElement('div');
    v.className = 'vapor';
    v.setAttribute('aria-hidden', 'true');
    v.innerHTML = '<span></span><span></span><span></span>';
    foto.appendChild(v);
    estado.vapor = true;
  }

  /* ── 6. La ventana de la finca ──────────────── */
  const VENTANA_GRADOS = 150; // abierta del todo (los postigos pasan de 90° y quedan por delante del marco)
  function ventana() {
    const fig = document.querySelector('[data-ventana]');
    if (!fig) return;
    let raf = 0;
    const medir = () => {
      raf = 0;
      const r = fig.getBoundingClientRect();
      const vh = window.innerHeight;
      const ini = vh * 0.9; // su borde de arriba asoma: cerrada
      const fin = vh / 2 - r.height / 2; // su centro en el centro de la pantalla: abierta
      const p = clamp((ini - r.top) / Math.max(1, ini - fin), 0, 1);
      const e = p * p * (3 - 2 * p);
      fig.style.setProperty('--abre', e.toFixed(4));
      fig.classList.toggle('is-dentro', e * VENTANA_GRADOS < 90);
      estado.ventana = +e.toFixed(4);
    };
    const pedir = () => { if (!raf) raf = requestAnimationFrame(medir); };
    window.addEventListener('scroll', pedir, { passive: true });
    window.addEventListener('resize', pedir);
    fig.classList.add('is-viva');
    medir();
  }


  /* ── 7a. Los iconos de "En todos los paquetes", en línea (para animar sus partes .ico__*) ──
     Los mismos trazos que el sprite (assets/img/icons.svg), con clases en las partes que se mueven. */
  const ICONOS = {
    'door-open': '<path d="M10 21H2"/><path d="M10 3H7a2 2 0 00-2 2v16"/><path d="M22 21h-3"/><g class="ico__hoja"><path d="M19 21V5a2 2 0 00-1.675-1.974l-6.163-1.013A1 1 0 0010 3v18a1 1 0 001.124.992z"/><path d="M14 12h.01"/></g>',
    'wifi': '<path d="M12 20h.01"/><path class="ico__ola ico__ola--1" d="M8.5 16.429a5 5 0 0 1 7 0"/><path class="ico__ola ico__ola--2" d="M5 12.859a10 10 0 0 1 14 0"/><path class="ico__ola ico__ola--3" d="M2 8.82a15 15 0 0 1 20 0"/>',
    'tv': '<path d="m17 2-5 5-5-5"/><rect class="ico__luz" width="20" height="15" x="2" y="7" rx="2"/><path class="ico__haz" d="M10 11.5v6l5-3z"/>',
    'speaker': '<rect width="16" height="20" x="4" y="2" rx="2"/><path d="M12 6h.01"/><circle class="ico__cono" cx="12" cy="14" r="4"/><path d="M12 14h.01"/><path class="ico__son ico__son--1" d="M22 11a4 4 0 0 1 0 6"/><path class="ico__son ico__son--2" d="M2 11a4 4 0 0 0 0 6"/>',
    'cookie': '<g class="ico__galleta"><path d="M11 17h.01"/><path d="M11.496 2c.324-.016.558.292.529.615a4 4 0 004.235 4.368.713.713 0 01.758.757 4 4 0 004.366 4.237c.323-.03.63.204.614.527a10 10 0 01-2.915 6.566A1 1 0 114.93 4.918 10 10 0 0111.496 2"/><path d="M12 12h.01"/><path d="M16 16h.01"/><path d="M7 14h.01"/><path d="M9 8h.01"/></g><path class="ico__miga ico__miga--1" d="M16 3h.01"/><path class="ico__miga ico__miga--2" d="M21 4h.01"/><path class="ico__miga ico__miga--3" d="M21 8h.01"/>',
    'users': '<g class="ico__uno"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></g><g class="ico__otro"><path d="M16 3.128a4 4 0 0 1 0 7.744"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/></g>',
  };
  function iconos() {
    for (const u of document.querySelectorAll('#incluye .incluye li svg.icon > use')) {
      const id = (u.getAttribute('href') || '').replace('#', '');
      if (ICONOS[id]) u.parentNode.innerHTML = ICONOS[id];
    }
  }

  /* ── 7. "En todos los paquetes" sin hover ───── */
  function servir() {
    if (mq('(hover: hover) and (pointer: fine)') || !('IntersectionObserver' in window)) return;
    const items = [...document.querySelectorAll('#incluye .incluye li')];
    const io = new IntersectionObserver((entradas) => {
      for (const e of entradas) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        const k = items.indexOf(e.target);
        setTimeout(() => {
          e.target.classList.add('is-servido');
          estado.servidos++;
          setTimeout(() => e.target.classList.remove('is-servido'), 1900);
        }, 140 * (k % 2) + 60 * k);
      }
    }, { rootMargin: '0px 0px -15% 0px', threshold: 0.6 });
    items.forEach((li) => io.observe(li));
  }

  /* ── 4. Paquetes: inclinación hacia el cursor ─────── */
  function inclinar() {
    const MAX_GRADOS = 7;
    for (const li of document.querySelectorAll('#paquetes .paquete')) {
      const t = li.querySelector('.paquete__tarjeta');
      if (!t) continue;
      const brillo = document.createElement('span');
      brillo.className = 'paquete__brillo';
      brillo.setAttribute('aria-hidden', 'true');
      brillo.innerHTML = '<span></span>';
      t.appendChild(brillo);
      const luz = brillo.firstChild;
      const s = { rx: 0, ry: 0, alto: 0, trx: 0, try: 0, talto: 0, gx: 0, gy: 0, tgx: 0, tgy: 0, raf: 0, dentro: false };
      const paso = () => {
        s.raf = 0;
        const k = 0.14;
        s.rx += (s.trx - s.rx) * k;
        s.ry += (s.try - s.ry) * k;
        s.alto += (s.talto - s.alto) * k;
        s.gx += (s.tgx - s.gx) * 0.2;
        s.gy += (s.tgy - s.gy) * 0.2;
        const quieto = Math.abs(s.trx - s.rx) + Math.abs(s.try - s.ry) + Math.abs(s.talto - s.alto) < 0.01;
        if (quieto && !s.dentro) {
          t.style.transform = '';
          t.style.willChange = '';
          return;
        }
        t.style.transform = `perspective(62.5rem) translateY(${(-6 * s.alto).toFixed(2)}px) rotateX(${s.rx.toFixed(2)}deg) rotateY(${s.ry.toFixed(2)}deg)`;
        luz.style.transform = `translate(${s.gx.toFixed(1)}px, ${s.gy.toFixed(1)}px)`;
        if (!quieto || Math.abs(s.tgx - s.gx) + Math.abs(s.tgy - s.gy) > 0.5) s.raf = requestAnimationFrame(paso);
      };
      const pedir = () => { if (!s.raf) s.raf = requestAnimationFrame(paso); };
      li.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch') return;
        const r = li.getBoundingClientRect();
        const px = clamp((e.clientX - r.left) / r.width, 0, 1);
        const py = clamp((e.clientY - r.top) / r.height, 0, 1);
        if (!s.dentro) {
          s.dentro = true;
          li.classList.add('is-inclinado');
          t.style.willChange = 'transform';
          s.gx = s.tgx = px * r.width;
          s.gy = s.tgy = py * r.height;
        }
        s.try = (px - 0.5) * 2 * MAX_GRADOS;
        s.trx = -(py - 0.5) * 2 * MAX_GRADOS;
        s.talto = 1;
        s.tgx = px * r.width;
        s.tgy = py * r.height;
        pedir();
      });
      li.addEventListener('pointerleave', () => {
        s.dentro = false;
        li.classList.remove('is-inclinado');
        s.trx = s.try = s.talto = 0;
        pedir();
      });
    }
    estado.inclinacion = true;
  }
})();
