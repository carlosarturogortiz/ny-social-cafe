/**
 * NY WORKCAFE — la home, "Bebidas calientes de 24 oz por $10.000" (section.ritual): la escena de Nueva York (2026-12-17,
 * el dueño eligió "Skyline y metro"). Lo pide un script en línea de index.html después del load; aquí:
 *  1. Cuando la sección está a ~1,5 pantallas, pide assets/css/ritual.css y la escena de su variante
 *     (assets/img/ritual/escena-d.svg desde 64 rem, escena-m.svg por debajo; tools/ritual/escena.mjs las genera) y
 *     reparte sus capas (fondo, ciudad, puente, vía, tren) en div.ny > div.ny__capa, cada una con su propia capa de
 *     composición. Nada de esto se pide antes (ni compite con el LCP de los banners).
 *  2. Con la sección en pantalla, en cada rAF (con o sin Lenis): el dibujo (--D, de 0 a 1,2, según lo que ha entrado la
 *     foto; ritual.css lo traduce a stroke-dashoffset por trazo), el parallax (lo lejano se queda atrás: el fondo más que la
 *     ciudad y esta más que el puente) y el tren, que entra por la izquierda cuando asoma la vía, se detiene en el centro,
 *     sale por la derecha y vuelve al subir.
 *  3. Movimiento reducido: la escena entera dibujada, sin parallax y con el tren parado en el centro.
 * NYWRitual.estado() y NYWRitual.forzar({ D, u, par }) son para las pruebas (tests/home.spec.js).
 */
(function () {
  'use strict';
  if (window.NYWRitual) return;
  const raiz = document.documentElement;
  const sec = document.querySelector('[data-section="ritual"]');
  const bloque = sec && sec.querySelector('.ritual__xl');
  const foto = bloque && bloque.querySelector('.split__media');
  const script = document.currentScript;
  const base = script && script.src ? script.src.replace(/js\/ritual\.js(\?.*)?$/, '') : 'assets/';
  const mqD = window.matchMedia('(min-width: 64rem)');
  const mqR = window.matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const DMAX = 1.2; // el último trazo (las ventanas encendidas) termina en 1,2
  // Parallax en px de la variante d (en m, a la escala de la foto): cuánto se queda atrás cada capa.
  const PAR = { fondo: 26, ciudad: 15, puente: 6 };

  const est = { variante: null, estado: 'lejos', pedidos: [], fallos: 0, D: 0, u: -1, x: 0, par: 0, visible: false, forzado: null };
  let ny = null;
  let capas = {};
  let tren = null;
  let css = null;
  let raf = 0;
  let ultimo = { D: -1, x: NaN, par: NaN };

  window.NYWRitual = {
    estado: () => Object.assign({}, est, { reducido: mqR.matches, capas: Object.keys(capas) }),
    forzar(f) { est.forzado = f || null; pintar(true); },
  };
  if (!bloque || !foto) return;

  const variante = () => (mqD.matches ? 'd' : 'm');

  function pedirCss() {
    if (css) return css;
    css = new Promise((ok, mal) => {
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = base + 'css/ritual.css';
      l.onload = ok;
      l.onerror = () => { css = null; l.remove(); mal(new Error('ritual.css')); };
      document.head.appendChild(l);
    });
    est.pedidos.push('ritual.css');
    return css;
  }

  function cargar() {
    const v = variante();
    if (est.variante === v && (est.estado === 'cargando' || est.estado === 'lista')) return;
    est.variante = v;
    est.estado = 'cargando';
    const archivo = 'escena-' + v + '.svg';
    est.pedidos.push(archivo);
    Promise.all([pedirCss(), fetch(base + 'img/ritual/' + archivo).then((r) => { if (!r.ok) throw new Error(archivo + ' ' + r.status); return r.text(); })])
      .then(([, txt]) => { if (est.variante === v) montar(txt, v); })
      .catch((err) => {
        if (est.variante !== v) return;
        est.estado = 'error';
        est.fallos++;
        if (window.console) console.warn('NYWRitual:', err);
        if (est.fallos < 4) setTimeout(cargar, 1500 * est.fallos * est.fallos);
      });
  }

  function montar(txt, v) {
    const svg = new DOMParser().parseFromString(txt, 'image/svg+xml').documentElement;
    if (!svg || svg.nodeName !== 'svg') throw new Error('escena sin svg');
    const nuevo = document.createElement('div');
    nuevo.className = 'ny';
    nuevo.dataset.variante = v;
    nuevo.setAttribute('aria-hidden', 'true');
    const estilo = svg.querySelector(':scope > style');
    if (estilo) nuevo.appendChild(document.importNode(estilo, true));
    const nuevas = {};
    for (const s of svg.querySelectorAll(':scope > svg[data-capa]')) {
      const capa = s.getAttribute('data-capa');
      const div = document.createElement('div');
      div.className = capa === 'tren' ? 'ny__tren' : 'ny__capa ny__capa--' + capa;
      div.appendChild(document.importNode(s, true));
      nuevo.appendChild(div);
      nuevas[capa] = div;
    }
    if (ny) ny.remove();
    ny = nuevo;
    // el vapor que sube del vaso (solo con movimiento; ritual.css)
    if (!foto.querySelector('.ny-vapor')) {
      foto.insertAdjacentHTML('beforeend', '<span class="ny-vapor" aria-hidden="true"><svg viewBox="0 0 100 160">'
        + '<path d="M50 160c-14-22 12-40 0-62s10-38 2-62"/><path d="M36 160c-10-18 10-32 0-50s8-30 2-48"/><path d="M64 160c-12-20 12-34 2-54s8-30 0-50"/></svg></span>');
    }
    capas = nuevas;
    tren = capas.tren || null;
    bloque.insertBefore(ny, bloque.firstChild);
    bloque.classList.add('tiene-ny');
    est.estado = 'lista';
    ultimo = { D: -1, x: NaN, par: NaN };
    pintar(true);
  }

  // u: el avance de la vía (el pie del bloque) por la pantalla: 0 cuando asoma abajo, 1 cuando sale arriba.
  // El tren: entra frenando (u 0 → 0,16), espera en el centro avanzando apenas (→ 0,4), sale acelerando (→ 0,86).
  const T = [0.16, 0.4, 0.86];
  function xTren(u, vw, L) {
    const c = (vw - L) / 2;
    const lento = Math.min(28, vw * 0.02);
    if (u <= 0) return -L - 40;
    if (u < T[0]) { const t = u / T[0]; return -L - 40 + (c + L + 40) * (1 - (1 - t) * (1 - t)); }
    if (u < T[1]) return c + ((u - T[0]) / (T[1] - T[0])) * lento;
    if (u < T[2]) { const t = (u - T[1]) / (T[2] - T[1]); return c + lento + (vw + 40 - c - lento) * t * t; }
    return vw + 40;
  }

  function pintar(forzar) {
    if (!ny) return;
    const vh = window.innerHeight;
    const vw = raiz.clientWidth;
    const rb = bloque.getBoundingClientRect();
    const rf = foto.getBoundingClientRect();
    const escala = est.variante === 'm' ? rf.width / 280 : 1;
    let D, u, par;
    if (mqR.matches) { D = DMAX; u = 0.3; par = 0; } else {
      // el dibujo: desde que asoma la foto hasta que ha entrado del todo (y un poco más)
      const a = (vh - rf.top) / (vh + rf.height);
      D = clamp((a - 0.04) / 0.42, 0, 1) * DMAX;
      u = (vh - rb.bottom) / vh;
      par = clamp((rb.top + rb.height / 2 - vh / 2) / vh, -1, 1);
    }
    const f = est.forzado;
    if (f) { if (f.D != null) D = f.D; if (f.u != null) u = f.u; if (f.par != null) par = f.par; }
    est.D = D; est.u = u; est.par = par;
    if (forzar || Math.abs(D - ultimo.D) > 0.002 || (D !== ultimo.D && (D === 0 || D === DMAX))) {
      ny.style.setProperty('--D', D.toFixed(4));
      ultimo.D = D;
    }
    if (forzar || Math.abs(par - ultimo.par) > 0.001) {
      for (const k in PAR) if (capas[k]) capas[k].style.transform = `translate3d(0, ${(-par * PAR[k] * escala).toFixed(2)}px, 0)`;
      ultimo.par = par;
    }
    if (tren) {
      const L = tren.offsetWidth;
      const x = Math.round(xTren(u, vw, L) - rb.left);
      est.x = x + rb.left;
      if (forzar || x !== ultimo.x) { tren.style.transform = `translate3d(${x}px, 0, 0)`; ultimo.x = x; }
    }
  }

  function enPantalla(v) {
    est.visible = v;
    sec.classList.toggle('ny-en-pantalla', v);
  }

  function bucle() {
    raf = 0;
    if (!est.visible || mqR.matches) return;
    pintar(false);
    raf = requestAnimationFrame(bucle);
  }
  function arrancar() { if (!raf && est.visible && !mqR.matches) raf = requestAnimationFrame(bucle); }

  // Cerca: pedir. En pantalla: el bucle.
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) cargar(); }, { rootMargin: '150% 0px 150% 0px' }).observe(bloque);
    new IntersectionObserver((es) => {
      enPantalla(es.some((e) => e.isIntersecting));
      if (est.visible) { pintar(true); arrancar(); }
    }, { rootMargin: '10% 0px 10% 0px' }).observe(bloque);
  } else { cargar(); enPantalla(true); arrancar(); }

  const alCambiar = () => {
    if (est.estado !== 'lejos' && est.variante !== variante()) cargar();
    pintar(true);
    arrancar();
  };
  window.addEventListener('resize', alCambiar);
  if (mqD.addEventListener) { mqD.addEventListener('change', alCambiar); mqR.addEventListener('change', alCambiar); }
  // la fuente o algo de arriba cambia el alto: el tren y el dibujo se recalculan solos en el siguiente rAF
})();
