/**
 * NY WORKCAFE — home, "Brunch y eventos privados": De la finca a NY (2026-12-21).
 * Una vista de Blender (tools/blender/finca_ny.py, US$0): el Eje Cafetero a la izquierda, Nueva York a la derecha y en
 * el centro la taza de NY Workcafe, cuyo vapor se abre en dos arcos, uno hacia cada mundo. Tres capas (fondo, medio,
 * taza; tools/media/finca-ny-export.py) que se desplazan a distinta velocidad con el scroll, y granos y cerezas (el
 * atlas de Brunch privados, assets/img/granos-crema/granos.webp, con privados-granos.css) que flotan por la sección.
 *
 * Lo añade un script de index.html después del load. Nada se pide hasta que la sección está a ~1,5 pantallas
 * (IntersectionObserver): entonces la hoja de los granos, el atlas y las capas de su variante (d desde 48 rem, m antes).
 * Movimiento reducido: no se piden capas (el <picture> pone el cuadro quieto, perezoso) y los granos quedan quietos.
 * Sin JS: el cuadro quieto. Si una capa no carga, .sin-capas vuelve a mostrar el cuadro quieto.
 * Los granos nunca van sobre un texto (líneas de h2/p, caja del botón), la foto (tiene personas) ni la taza: una pieza
 * cuyo recorrido posible (parallax, flotación) los toque no se pone.
 * NYWFincaNY.estado() → { listo, reducido, variante, capas, granos, p, desplazamientos };
 * NYWFincaNY.forzar(p | null) fija el parallax (−1..1) para las pruebas.
 */
(function () {
  'use strict';
  if (window.NYWFincaNY) return;
  const sec = document.querySelector('[data-section="private"]');
  const escena = sec && sec.querySelector('.finca-ny');
  if (!sec || !escena) return;
  const mq = (q) => window.matchMedia(q).matches;
  const reducido = mq('(prefers-reduced-motion: reduce)');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mezcla = (a, b, t) => a + (b - a) * t;
  const script = document.currentScript;
  const base = script && script.src ? script.src.replace(/js\/finca-ny\.js(\?.*)?$/, '') : 'assets/';

  // Cajas de las capas recortadas, en % del cuadro (tools/media/finca-ny-export.py → crudo/finca-ny/cajas.json).
  const CAJAS = {
    d: { medio: [0, 6.75, 100, 93.25], taza: [0, 2.75, 100, 97.25] },
    m: { medio: [0, 22.256, 100, 77.744], taza: [0, 18.462, 100, 81.538] },
  };
  // Parallax: desplazamiento vertical (fracción del alto de la escena) en p = ±1. El fondo se queda atrás (más lento que
  // la página), el medio menos y la taza va con la página.
  const PAR = { fondo: 0.07, medio: 0.032, taza: 0 };
  // La taza en el cuadro (% x0, y0, x1, y1, con el vapor de encima): ningún grano encima.
  const TAZA = { d: [38, 52, 62, 90], m: [22, 50, 78, 92] };

  // El atlas (el mismo de Brunch privados: tools/media/granos-crema-export.sh).
  const ATLAS = [1312, 984];
  const SPRITES = [[4, 4, 320, 261], [332, 4, 320, 285], [660, 4, 289, 320], [988, 4, 320, 190], [4, 332, 254, 320], [332, 332, 262, 320],
    [660, 332, 320, 282], [988, 332, 320, 231], [4, 660, 312, 320], [332, 660, 320, 263], [660, 660, 320, 193], [988, 660, 130, 320]];
  /* Piezas: s sprite, t ancho (rem), z profundidad (0 lejos, 1 cerca), g giro (°), x/y en fracciones de la sección
     (x del ancho de la pantalla, y de la caja: e = la escena, c = el contenido debajo). Las que no caben se saltan. */
  const PIEZAS = {
    ancho: [
      { s: 0, t: 2.2, z: 0.15, g: -20, a: 'e', x: 0.07, y: 0.22 },
      { s: 8, t: 2.6, z: 0.35, g: 18, a: 'e', x: 0.31, y: 0.12 },
      { s: 4, t: 1.8, z: 0.08, g: 40, a: 'e', x: 0.66, y: 0.09 },
      { s: 10, t: 4.4, z: 0.55, g: -24, a: 'e', x: 0.9, y: 0.2 },
      { s: 6, t: 3.0, z: 0.45, g: 120, a: 'e', x: 0.95, y: 0.52 },
      { s: 9, t: 3.4, z: 0.6, g: -12, a: 'c', x: 0.05, y: 0.18 },
      { s: 1, t: 5.2, z: 0.95, g: 28, a: 'c', x: 0.03, y: 0.78 },
      { s: 2, t: 2.0, z: 0.12, g: 64, a: 'c', x: 0.5, y: 0.92 },
      { s: 7, t: 3.2, z: 0.5, g: -150, a: 'c', x: 0.44, y: 0.62 },
      { s: 3, t: 2.4, z: 0.3, g: 70, a: 'c', x: 0.97, y: 0.9 },
      { s: 11, t: 3.6, z: 0.4, g: -30, a: 'e', x: 0.18, y: 0.08 },
    ],
    estrecho: [
      { s: 0, t: 1.9, z: 0.15, g: -20, a: 'e', x: 0.1, y: 0.16 },
      { s: 8, t: 2.2, z: 0.4, g: 18, a: 'e', x: 0.86, y: 0.12 },
      { s: 4, t: 1.6, z: 0.08, g: 40, a: 'e', x: 0.5, y: 0.06 },
      { s: 10, t: 3.2, z: 0.6, g: -24, a: 'e', x: 0.93, y: 0.34 },
      { s: 6, t: 2.4, z: 0.45, g: 120, a: 'c', x: 0.9, y: 0.55 },
      { s: 9, t: 2.8, z: 0.6, g: -12, a: 'c', x: 0.06, y: 0.58 },
      { s: 1, t: 3.6, z: 0.95, g: 28, a: 'c', x: 0.08, y: 0.96 },
      { s: 7, t: 2.4, z: 0.5, g: -150, a: 'c', x: 0.9, y: 0.97 },
    ],
  };

  const estado = { listo: false, reducido, variante: null, capas: 0, granos: 0, p: 0, desplazamientos: {} };
  let forzado = null;
  window.NYWFincaNY = {
    estado: () => JSON.parse(JSON.stringify(estado)),
    forzar(p) { forzado = p === null || p === undefined ? null : p; sec.classList.toggle('is-forzado', forzado !== null); pintar(); },
  };

  const variante = () => (mq('(min-width: 48rem)') ? 'd' : 'm');
  let capas = {};
  let granos = [];
  let capaGranos = null;

  /* ── Las capas ───────────────────────────────── */
  function ponerCapas() {
    const v = variante();
    if (estado.variante === v) return;
    estado.variante = v;
    escena.classList.remove('is-capas');
    Object.values(capas).forEach((c) => c.remove());
    capas = {};
    estado.capas = 0;
    const esperas = [];
    for (const n of ['fondo', 'medio', 'taza']) {
      const caja = document.createElement('div');
      caja.className = `finca-ny__capa finca-ny__capa--${n}`;
      const img = new Image();
      img.alt = '';
      img.decoding = 'async';
      if (n !== 'fondo') {
        const [x, y, w, h] = CAJAS[v][n];
        Object.assign(img.style, { position: 'absolute', left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` });
      }
      img.src = `${base}img/finca-ny/${v}/${n}.webp`;
      caja.appendChild(img);
      escena.appendChild(caja);
      capas[n] = caja;
      esperas.push((img.decode ? img.decode() : new Promise((r, e) => { img.onload = r; img.onerror = e; })).then(() => { estado.capas += 1; }));
    }
    Promise.all(esperas).then(() => {
      if (estado.variante !== v) return;
      escena.classList.add('is-capas');
      pintar();
    }, () => escena.classList.add('sin-capas'));
  }

  /* ── Los granos ─────────────────────────────── */
  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const plano = (r) => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
  const toca = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  // Lo que mueve un [data-reveal] al entrar (GSAP): se descuenta, para medir dónde quedará.
  function sinEntrada(el, r) {
    const rev = el.closest('[data-reveal]');
    const t = rev && getComputedStyle(rev).transform;
    if (!t || t === 'none') return r;
    const m = new DOMMatrix(t);
    return { left: r.left - m.e, right: r.right - m.e, top: r.top - m.f, bottom: r.bottom - m.f };
  }
  function prohibidas(o) {
    const out = [];
    const rel = (r) => ({ left: r.left - o.left, right: r.right - o.left, top: r.top - o.top, bottom: r.bottom - o.top });
    for (const el of sec.querySelectorAll('h2, p')) {
      const rg = document.createRange();
      rg.selectNodeContents(el);
      for (const r of rg.getClientRects()) if (r.width > 1 && r.height > 1) out.push(rel(plano(r)), rel(sinEntrada(el, plano(r))));
    }
    // las dos: donde está ahora y donde quedará al terminar su entrada
    for (const el of sec.querySelectorAll('a, .finca-ny__foto')) { const r = plano(el.getBoundingClientRect()); out.push(rel(r), rel(sinEntrada(el, r))); }
    // la foto: con sus ramitas (el marco entero + lo que asoman)
    const e = escena.getBoundingClientRect();
    const [x0, y0, x1, y1] = TAZA[variante()];
    out.push(rel({ left: e.left + (x0 / 100) * e.width, right: e.left + (x1 / 100) * e.width, top: e.top + (y0 / 100) * e.height, bottom: e.top + (y1 / 100) * e.height }));
    return out;
  }

  function ponerGranos() {
    if (capaGranos) capaGranos.remove();
    granos = [];
    const o = sec.getBoundingClientRect();
    const e = escena.getBoundingClientRect();
    const cont = sec.querySelector('.finca-ny__grid').getBoundingClientRect();
    const R = rem();
    const prot = prohibidas(o);
    const formato = mq('(min-width: 48rem)') ? 'ancho' : 'estrecho';
    capaGranos = document.createElement('div');
    capaGranos.className = 'granos granos--finca';
    capaGranos.setAttribute('aria-hidden', 'true');
    const vh = window.innerHeight;
    for (const c of PIEZAS[formato]) {
      const [sx, sy, sw, sh] = SPRITES[c.s];
      const w = c.t * R, h = (w * sh) / sw;
      const cx = c.x * o.width;
      const caja = c.a === 'e' ? e : { top: cont.top, height: Math.max(cont.height, 1) };
      const cy = caja.top - o.top + c.y * caja.height;
      const par = reducido ? 0 : mezcla(16, 70, c.z) * (formato === 'estrecho' ? 0.6 : 1);
      const flo = reducido ? 0 : mezcla(2, 5, c.z);
      const gr = (c.g * Math.PI) / 180;
      const bw = Math.abs(w * Math.cos(gr)) + Math.abs(h * Math.sin(gr));
      const bh = Math.abs(w * Math.sin(gr)) + Math.abs(h * Math.cos(gr));
      const m = 10 + flo;
      const zona = { left: cx - bw / 2 - m, right: cx + bw / 2 + m, top: cy - bh / 2 - par - m, bottom: cy + bh / 2 + par + m };
      if (prot.some((p) => toca(zona, p))) continue;
      if (zona.left < -bw * 0.4 || zona.right > o.width + bw * 0.4) continue;
      const el = document.createElement('span');
      el.className = `grano${c.z >= 0.85 ? ' grano--cerca' : c.z >= 0.65 ? ' grano--medio' : c.z <= 0.15 ? ' grano--lejos' : ''}`;
      const st = el.style;
      st.width = `${w.toFixed(1)}px`;
      st.height = `${h.toFixed(1)}px`;
      st.setProperty('--g', `${c.g}deg`);
      st.setProperty('--flo', `${flo.toFixed(1)}px`);
      st.setProperty('--dur', `${(6.5 + ((granos.length * 1.37) % 3)).toFixed(2)}s`);
      st.setProperty('--fase', `${(-granos.length * 1.9).toFixed(2)}s`);
      st.setProperty('--sx', `${(mezcla(0.04, 0.16, c.z) * w).toFixed(1)}px`);
      st.setProperty('--sy', `${(mezcla(0.14, 0.5, c.z) * h).toFixed(1)}px`);
      st.setProperty('--sw', `${(mezcla(0.8, 1.05, c.z) * Math.max(bw, w * 0.9)).toFixed(1)}px`);
      st.setProperty('--sh', `${(mezcla(0.4, 0.55, c.z) * bh).toFixed(1)}px`);
      st.setProperty('--so', mezcla(0.32, 0.12, c.z).toFixed(2));
      el.innerHTML = '<span class="grano__sombra"></span><span class="grano__vuelo"><span class="grano__img"></span></span>';
      const img = el.lastChild.firstChild.style;
      img.backgroundSize = `${((ATLAS[0] / sw) * 100).toFixed(3)}% ${((ATLAS[1] / sh) * 100).toFixed(3)}%`;
      img.backgroundPosition = `${((sx / (ATLAS[0] - sw)) * 100).toFixed(3)}% ${((sy / (ATLAS[1] - sh)) * 100).toFixed(3)}%`;
      capaGranos.appendChild(el);
      granos.push({ el, x: cx - w / 2, y: cy - h / 2, par, zona });
    }
    sec.appendChild(capaGranos);
    estado.granos = granos.length;
    if (location.search.includes('granos=zonas')) {
      for (const [r, col] of [...prot.map((r) => [r, 'blue']), ...granos.map((g) => [g.zona, 'green'])]) {
        const d = document.createElement('i');
        d.style.cssText = `position:absolute;left:${r.left}px;top:${r.top}px;width:${r.right - r.left}px;height:${r.bottom - r.top}px;outline:1px solid ${col};`;
        capaGranos.appendChild(d);
      }
    }
    void vh;
  }

  /* ── Movimiento ─────────────────────────────── */
  function pintar() {
    const vh = window.innerHeight;
    const r = sec.getBoundingClientRect();
    let p = reducido ? 0 : clamp((r.top + r.height / 2 - vh / 2) / vh, -1, 1);
    if (forzado !== null) p = forzado;
    estado.p = +p.toFixed(4);
    const H = escena.getBoundingClientRect().height;
    for (const [n, c] of Object.entries(capas)) {
      const d = reducido ? 0 : -p * PAR[n] * H;
      estado.desplazamientos[n] = +d.toFixed(1);
      c.style.transform = d ? `translate3d(0, ${d.toFixed(1)}px, 0)` : '';
    }
    for (const g of granos) g.el.style.transform = `translate3d(${g.x.toFixed(1)}px, ${(g.y + p * g.par).toFixed(1)}px, 0)`;
  }
  let raf = 0;
  let visible = false;
  const pedir = () => { if (!raf && (visible || forzado !== null)) raf = requestAnimationFrame(() => { raf = 0; pintar(); }); };

  let arrancado = false;
  function arrancar() {
    if (arrancado) return;
    arrancado = true;
    if (!reducido) ponerCapas();
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = `${base}css/privados-granos.css`;
    css.onload = () => {
      const atlas = new Image();
      atlas.src = `${base}img/granos-crema/granos.webp`;
      (atlas.decode ? atlas.decode() : new Promise((r) => { atlas.onload = r; })).then(() => {
        const armar = () => { try { ponerGranos(); } catch (err) { if (window.console) console.warn('NYWFincaNY:', err); } pintar(); };
        armar();
        estado.listo = true;
        // las entradas del texto (data-reveal) y las fuentes pueden mover el contenido: se rearma si cambia de sitio
        const firma = () => { const b = sec.querySelector('.btn').getBoundingClientRect(), o = sec.getBoundingClientRect(); return `${Math.round(b.left - o.left)},${Math.round(b.top - o.top)},${Math.round(o.height)}`; };
        let ultima = firma();
        const revisar = () => { const f = firma(); if (f !== ultima) { ultima = f; armar(); } };
        setTimeout(revisar, 1200);
        setTimeout(revisar, 2600);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(revisar);
        if ('ResizeObserver' in window) new ResizeObserver(revisar).observe(sec.querySelector('.finca-ny__grid'));
      }, () => { estado.listo = true; });
    };
    document.head.appendChild(css);
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver((ent) => { if (ent.some((x) => x.isIntersecting)) arrancar(); }, { rootMargin: '150% 0px' }).observe(sec);
    new IntersectionObserver((ent) => { visible = ent.some((x) => x.isIntersecting); pedir(); }, { rootMargin: '10% 0px' }).observe(sec);
  } else {
    arrancar();
    visible = true;
  }
  if (!reducido) window.addEventListener('scroll', pedir, { passive: true });
  let reloj = 0;
  let ancho = window.innerWidth;
  window.addEventListener('resize', () => {
    clearTimeout(reloj);
    reloj = setTimeout(() => {
      if (!arrancado || window.innerWidth === ancho) return;
      ancho = window.innerWidth;
      if (!reducido) ponerCapas();
      if (capaGranos) ponerGranos();
      pintar();
    }, 200);
  });
})();
