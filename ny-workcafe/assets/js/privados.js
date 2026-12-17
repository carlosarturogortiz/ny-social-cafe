/**
 * NY WORKCAFE — Brunch privados: efectos inmersivos (2026-12-15, el dueño: "que las fotos tengan alguna interacción con el
 * café" y paquetes "seleccionables, inmersivos y que tengan respuesta al cursor").
 * Lo pide cotiza.js después del load, y nunca con movimiento reducido. Primero añade assets/css/privados-efectos.css y
 * espera a que cargue; sin él no hace nada. Solo transform, opacity y máscara: nada mueve el layout (CLS 0).
 *  1. Vertido: cada foto [data-vierte] que aún no se ve se oculta (.vierte) y, al entrar en pantalla, una ola de café
 *     la revela de abajo arriba (.is-vertiendo, 1,5 s) y queda sin máscara (.is-vertido). Una vez por foto; las que ya
 *     están a la vista (o por encima) al arrancar se quedan como están.
 *  2. Granos: granos del render de Blender (assets/img/granos-sueltos, 4 ángulos) alrededor del collage "Nuestro
 *     espacio", a varias profundidades (tamaño, desenfoque, velocidad de parallax distinta) y, con ratón, se apartan del
 *     cursor y vuelven con un muelle. Como mucho 4 en pantallas anchas y 2 en estrechas. Un grano cuyo recorrido posible
 *     (parallax + empuje, ambos acotados) tocara un texto no se pone: nunca tapa texto.
 *  5. El saco (2026-12-15, el dueño: "los granos de café, sean más representativos, estéticos y tengan mucho más que ver
 *     con la imagen"): en el letrero, un costal de fique de Blender (tools/blender/privados.py) en el piso del salón,
 *     con la cámara y la luz de la foto, derramando granos, con cerezas y hojas (assets/img/privados/saco-d|m.webp).
 *     Escritorio: dentro de .privados__foto, en el trozo de piso sin personas (fracciones de la foto, con el mismo
 *     object-position que la <img> y su zoom lento sincronizado). Teléfono (la banda no enseña piso): en la esquina de
 *     abajo a la derecha del letrero, junto a los botones. Aparece al decodificarse, unos granos ruedan del saco al
 *     montón (tira de fotogramas caida-d|m.webp) y, con ratón, la capa se mueve ≤ 3 px con el cursor. Si su caja (más
 *     el parallax) tocara un texto, se achica (teléfono) o no se pone.
 *  6. La ventana de la finca (#incluye, [data-ventana]): los postigos se abren con el scroll (--abre 0 → 1: cerrados
 *     cuando la ventana asoma, abiertos del todo cuando su centro llega al centro de la pantalla; reversible). Sin este
 *     script (movimiento reducido, sin JS) la ventana queda abierta (privados.css).
 *  7. "En todos los paquetes": cambia cada icono del sprite por uno en línea cuyas partes se animan (privados-efectos.css:
 *     el chorro y el gesto de cada uno al pasar el cursor; las tazas son de privados-capas.js). En pantallas táctiles
 *     (sin hover) cada característica se sirve una vez al entrar en pantalla (.is-servido, escalonado, 1,9 s).
 *  3. Vapor: tres volutas tenues sobre la foto del letrero.
 *  4. Paquetes, solo con puntero fino: la tarjeta se inclina hacia el cursor (≤ 7°), se levanta con su sombra y un brillo
 *     de oro sigue al cursor (rAF; transform y opacity).
 * NYWPrivados.estado() → { listo, granos, vertidos, esperando, vapor, inclinacion, saco: null | { enc, ancho, listo, cae,
 * oculto }, ventana: null | abre (0..1), servidos } (diagnóstico y pruebas).
 */
(function () {
  'use strict';
  if (window.NYWPrivados) return;

  const mq = (q) => window.matchMedia(q).matches;
  const estado = { listo: false, granos: 0, vertidos: 0, esperando: 0, vapor: false, inclinacion: false, saco: null, ventana: null, servidos: 0 };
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
      granos();
      saco();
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

  /* ── 2. Granos ─────────────────────────────── */
  // Los cuatro sprites (assets/img/granos-sueltos/grano-1…4.webp, 200 px de ancho) y su alto.
  const SPRITES = [155, 154, 163, 139];
  // Candidatos por caja y por formato, en orden de preferencia; se ponen los primeros que no puedan tocar un texto.
  // x, y: esquina superior izquierda en fracción de la caja de referencia; t: ancho en rem; v: velocidad de parallax
  // (> 0, más rápido que la página: cerca; < 0, más lento: lejos); s: sprite; g: giro; lejos: desenfocado; atras: detrás de
  // las fotos del collage.
  const CANDIDATOS = {
    collage: {
      ancho: [
        { x: 0.27, y: 0.22, t: 5, v: 0.1, s: 0, g: -24 },
        { x: 0.05, y: 0.08, t: 3, v: 0.05, s: 2, g: 22 },
        { x: 0.43, y: 0.03, t: 2.4, v: -0.04, s: 3, g: 60, lejos: 1, atras: 1 },
        { x: 0.95, y: 0.55, t: 2.8, v: 0.07, s: 1, g: -60, atras: 1 },
        { x: 0.86, y: 0.9, t: 2.3, v: -0.03, s: 3, g: 30, lejos: 1 },
      ],
      estrecho: [
        { x: 0.8, y: 0.87, t: 3.4, v: 0.06, s: 0, g: -20 },
        { x: -0.03, y: 0.44, t: 2.3, v: 0.04, s: 2, g: 40, lejos: 1 },
        { x: 0.55, y: 0.46, t: 2.2, v: -0.03, s: 3, g: 70, lejos: 1, atras: 1 },
      ],
    },
  };
  const MAX = { ancho: 4, estrecho: 2 }; // solo el collage (la cabecera lleva el saco de Blender, saco())
  const PARALLAX = 64; // px: tope del desplazamiento de parallax
  const RADIO = 170; // px: alcance del cursor
  const TEXTO = 'h1, h2, h3, p, li, a, label, .btn, .estacion__linea';

  let grupos = [];
  const raton = { x: 0, y: 0, activo: false };

  function granos() {
    const gal = document.querySelector('.galeria--espejo');
    const crear = () => {
      grupos.forEach((g) => g.capas.forEach((c) => c.remove()));
      grupos = [];
      const formato = mq('(max-width: 47.99rem)') ? 'estrecho' : 'ancho';
      if (gal) grupos.push(grupo('collage', gal, gal, gal.closest('section') || gal, MAX[formato], formato));
      estado.granos = grupos.reduce((n, g) => n + g.granos.length, 0);
      grupos.forEach((g) => io.observe(g.ref));
      requestAnimationFrame(() => grupos.forEach((g) => g.capas.forEach((c) => c.classList.add('is-visible'))));
      cuadro();
    };
    const io = new IntersectionObserver((entradas) => {
      for (const e of entradas) {
        const g = grupos.find((x) => x.ref === e.target);
        if (g) g.visible = e.isIntersecting;
      }
      if (grupos.some((g) => g.visible)) arrancar();
    }, { rootMargin: '20% 0px' });
    crear();
    let reloj = 0;
    let ancho = window.innerWidth;
    window.addEventListener('resize', () => {
      clearTimeout(reloj);
      reloj = setTimeout(() => { if (window.innerWidth !== ancho) { ancho = window.innerWidth; io.disconnect(); crear(); } }, 200);
    });
    window.addEventListener('scroll', arrancar, { passive: true });
    if (fino) {
      window.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch') return;
        raton.x = e.clientX; raton.y = e.clientY; raton.activo = true;
        arrancar();
      }, { passive: true });
      document.addEventListener('pointerleave', () => { raton.activo = false; });
      window.addEventListener('blur', () => { raton.activo = false; });
    }
  }

  // Un grupo: la caja de referencia (las fracciones x, y), la caja donde van las capas, y la raíz de sus textos.
  function grupo(nombre, ref, caja, raiz, max, formato) {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const capa = (extra) => {
      const c = document.createElement('div');
      c.className = `granos granos--${nombre}${extra ? ' ' + extra : ''}`;
      c.setAttribute('aria-hidden', 'true');
      return c;
    };
    const frente = capa('granos--frente');
    const atras = nombre === 'collage' ? capa('granos--atras') : null;
    caja.appendChild(frente);
    if (atras) caja.prepend(atras);
    const rr = ref.getBoundingClientRect();
    const cr = frente.getBoundingClientRect();
    const textos = [...raiz.querySelectorAll(TEXTO)]
      .filter((el) => !el.closest('.granos') && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden')
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width && r.height);
    const elegidos = [];
    for (const c of CANDIDATOS[nombre][formato]) {
      if (elegidos.length >= max) break;
      const w = c.t * rem;
      const h = (w * SPRITES[c.s]) / 200;
      // Posición de reposo en la capa, dentro de la caja de referencia y de la capa.
      const left = clamp(rr.left - cr.left + c.x * rr.width, 0, cr.width - w);
      const top = clamp(rr.top - cr.top + c.y * rr.height, 0, cr.height - h);
      const empuje = fino ? Math.min(60, w * 0.9) : 0;
      // Todo el recorrido posible: empuje en cualquier dirección y parallax arriba/abajo (ambos acotados), y 8 px de aire.
      const zona = {
        left: cr.left + left - empuje - 8,
        right: cr.left + left + w + empuje + 8,
        top: cr.top + top - empuje - PARALLAX - 8,
        bottom: cr.top + top + h + empuje + PARALLAX + 8,
      };
      if (textos.some((r) => r.left < zona.right && r.right > zona.left && r.top < zona.bottom && r.bottom > zona.top)) continue;
      const el = document.createElement('span');
      el.className = `grano${c.lejos ? ' grano--lejos' : ''}`;
      el.style.setProperty('--g', `${c.t}rem`);
      el.style.setProperty('--giro', `${c.g}deg`);
      el.style.setProperty('--flota', `${6 + (elegidos.length % 3) * 1.5}s`);
      el.style.setProperty('--retraso', `${-elegidos.length * 1.7}s`);
      // El sprite va de fondo (privados-efectos.css, .grano--s1…s4): es decoración, no una imagen del contenido.
      el.classList.add(`grano--s${c.s + 1}`);
      el.appendChild(document.createElement('span'));
      (c.atras && atras ? atras : frente).appendChild(el);
      elegidos.push({ el, left, top, w, h, v: c.v, empuje, px: 0, py: 0, vx: 0, vy: 0, dy: 0 });
    }
    return { nombre, ref, capas: atras ? [frente, atras] : [frente], frente, granos: elegidos, visible: true };
  }

  // Un cuadro: parallax según la posición de la caja en la pantalla y muelle hacia el empuje del cursor.
  function cuadro() {
    const vh = window.innerHeight;
    let moviendo = false;
    for (const g of grupos) {
      if (!g.visible || !g.granos.length) continue;
      const rr = g.ref.getBoundingClientRect();
      const cr = g.frente.getBoundingClientRect();
      const off = rr.top + rr.height / 2 - vh / 2;
      for (const b of g.granos) {
        b.dy = clamp(off * b.v, -PARALLAX, PARALLAX);
        let tx = 0;
        let ty = 0;
        if (raton.activo && b.empuje) {
          const cx = cr.left + b.left + b.w / 2;
          const cy = cr.top + b.top + b.dy + b.h / 2;
          const dx = cx - raton.x;
          const dy = cy - raton.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d < RADIO) {
            const f = (1 - d / RADIO) * b.empuje;
            tx = (dx / d) * f;
            ty = (dy / d) * f;
          }
        }
        b.vx = (b.vx + (tx - b.px) * 0.09) * 0.8;
        b.vy = (b.vy + (ty - b.py) * 0.09) * 0.8;
        b.px += b.vx;
        b.py += b.vy;
        const m = Math.hypot(b.px, b.py);
        if (m > b.empuje && m > 0) { b.px *= b.empuje / m; b.py *= b.empuje / m; }
        if (Math.abs(b.vx) + Math.abs(b.vy) > 0.02 || Math.abs(tx - b.px) + Math.abs(ty - b.py) > 0.2) moviendo = true;
        b.el.style.transform = `translate3d(${(b.left + b.px).toFixed(1)}px, ${(b.top + b.dy + b.py).toFixed(1)}px, 0)`;
      }
    }
    return moviendo;
  }
  let raf = 0;
  let quietos = 0;
  function arrancar() {
    quietos = 0;
    if (!raf) raf = requestAnimationFrame(bucle);
  }
  function bucle() {
    raf = 0;
    const mueve = cuadro();
    // Sigue mientras algo se mueve; si nada se mueve durante unos cuadros, para hasta el próximo scroll o movimiento.
    quietos = mueve ? 0 : quietos + 1;
    if (grupos.some((g) => g.visible) && quietos < 10) raf = requestAnimationFrame(bucle);
  }


  /* ── 5. El saco del letrero ─────────────────── */
  // caja: la tira de la caída dentro del render (fracciones); n: fotogramas; anchos (teléfono): rem a probar.
  const SACO = {
    d: { fijo: 'saco-d.webp', caida: 'caida-d.webp' },
    m: { fijo: 'saco-m.webp', caida: 'caida-m.webp', anchos: [9.5, 8.5, 7.5, 6.5] },
  };
  const SACO_PARALLAX = 3; // px
  function saco() {
    const cab = document.querySelector('.estacion--privados');
    const foto = cab && cab.querySelector('.privados__foto');
    if (!foto) return;
    const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    let capa = null;
    let mueve = null;
    const textos = () => [...cab.querySelectorAll(TEXTO)]
      .filter((el) => el.getClientRects().length)
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width && r.height);
    const toca = (r, ts) => {
      const m = SACO_PARALLAX + 4;
      return ts.some((t) => t.left < r.right + m && t.right > r.left - m && t.top < r.bottom + m && t.bottom > r.top - m);
    };
    const crear = () => {
      if (capa) capa.remove();
      capa = null;
      mueve = null;
      const enc = mq('(max-width: 47.99rem)') ? 'm' : 'd';
      const D = SACO[enc];
      const c = document.createElement('div');
      c.className = `saco saco--${enc}`;
      c.setAttribute('aria-hidden', 'true');
      c.innerHTML = '<span class="saco__caja"><span class="saco__mueve"><span class="saco__fijo"></span><span class="saco__caida"></span></span></span>';
      (enc === 'd' ? foto : cab).appendChild(c);
      const caja = c.firstChild;
      const ts = textos();
      let ok = true;
      if (enc === 'm') {
        ok = false;
        for (const w of D.anchos) {
          c.style.setProperty('--saco-w', `${w}rem`);
          if (!toca(caja.getBoundingClientRect(), ts)) { ok = true; break; }
        }
      } else {
        // El zoom lento de la foto, en el mismo punto que el de la <img> (la capa llega después del load).
        const img = foto.querySelector('img');
        const ai = img && img.getAnimations ? img.getAnimations()[0] : null;
        const ac = c.getAnimations ? c.getAnimations()[0] : null;
        if (ai && ac && ai.startTime !== null) ac.startTime = ai.startTime;
        const r = caja.getBoundingClientRect();
        ok = r.width > 0 && !toca(r, ts);
      }
      estado.saco = { enc, ancho: Math.round(caja.getBoundingClientRect().width), listo: false, cae: false, oculto: !ok };
      if (!ok) { c.remove(); return; }
      capa = c;
      mueve = caja.firstChild;
      const pide = (f) => {
        const i = new Image();
        i.src = `${base}img/privados/${f}`;
        return i.decode ? i.decode().catch(() => {}) : new Promise((res) => { i.onload = i.onerror = res; });
      };
      Promise.all([pide(D.fijo), pide(D.caida)]).then(() => {
        if (capa !== c) return;
        c.classList.add('is-listo');
        estado.saco.listo = true;
        // Los granos ruedan cuando el saco ya se ve (tras su fundido).
        setTimeout(() => { if (capa === c) { c.classList.add('is-cae'); estado.saco.cae = true; } }, 700);
      });
    };
    crear();
    let reloj = 0;
    let ancho = window.innerWidth;
    window.addEventListener('resize', () => {
      clearTimeout(reloj);
      reloj = setTimeout(() => { if (window.innerWidth !== ancho) { ancho = window.innerWidth; crear(); } }, 200);
    });
    if (!fino) return;
    // Con ratón: la capa sigue al cursor muy poco (≤ 3 px), con un poco de inercia.
    const s = { x: 0, y: 0, tx: 0, ty: 0, raf: 0 };
    const paso = () => {
      s.raf = 0;
      s.x += (s.tx - s.x) * 0.08;
      s.y += (s.ty - s.y) * 0.08;
      if (mueve) mueve.style.transform = `translate3d(${s.x.toFixed(2)}px, ${s.y.toFixed(2)}px, 0)`;
      if (Math.abs(s.tx - s.x) + Math.abs(s.ty - s.y) > 0.02) s.raf = requestAnimationFrame(paso);
    };
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || !mueve) return;
      s.tx = clamp((e.clientX / window.innerWidth - 0.5) * 2, -1, 1) * SACO_PARALLAX;
      s.ty = clamp((e.clientY / window.innerHeight - 0.5) * 2, -1, 1) * SACO_PARALLAX * 0.6;
      if (!s.raf) s.raf = requestAnimationFrame(paso);
    }, { passive: true });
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
