/* NY Workcafe — línea de lectura de los artículos del blog (IIFE, sin dependencias).
   Marcado: <div class="lectura" data-lectura></div> pegado bajo el letrero del artículo y <div class="articulo">
   con sus h2. Construye una línea de metro con la letra de la categoría y una estación por h2: cada estación es un
   botón que lleva el foco a su h2; el relleno avanza con el scroll (por tramos, de estación a estación) y la estación
   en curso lleva aria-current="step". Con prefers-reduced-motion no se construye nada (el CSS oculta el contenedor)
   y el artículo se lee como siempre. Usa Lenis si motion.js ya lo cargó; si no, scroll suave nativo. */
(function () {
  'use strict';

  const caja = document.querySelector('[data-lectura]');
  const articulo = document.querySelector('.articulo');
  if (!caja || !articulo) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const h2s = [...articulo.querySelectorAll('h2')];
  if (h2s.length < 2) return;

  const letra = document.querySelector('.estacion__linea');
  const n = h2s.length;
  const limpio = (t) => t.replace(/\s+/g, ' ').trim();

  // ── Construcción ──────────────────────────────
  caja.setAttribute('role', 'navigation');
  caja.setAttribute('aria-label', 'Secciones del artículo (línea de lectura)');
  const fila = document.createElement('div');
  fila.className = 'container lectura__fila';
  if (letra) {
    const ins = document.createElement('span');
    ins.className = 'insignia';
    ins.setAttribute('aria-hidden', 'true');
    ins.textContent = letra.textContent.trim();
    fila.appendChild(ins);
  }
  const ruta = document.createElement('ol');
  ruta.className = 'lectura__ruta';
  const pista = document.createElement('span');
  pista.className = 'lectura__pista';
  pista.setAttribute('aria-hidden', 'true');
  const relleno = document.createElement('span');
  relleno.className = 'lectura__relleno';
  pista.appendChild(relleno);
  ruta.appendChild(pista);
  // Las estaciones se reparten a partes iguales: nunca se pisan en móvil, aunque una sección sea corta.
  const botones = h2s.map((h, i) => {
    const li = document.createElement('li');
    li.style.setProperty('--p', String((i + 1) / (n + 1)));
    const b = document.createElement('button');
    b.type = 'button';
    const nombre = limpio(h.textContent);
    b.setAttribute('aria-label', `Ir a la sección ${i + 1} de ${n}: ${nombre}`);
    b.title = nombre;
    b.addEventListener('click', () => ir(h));
    li.appendChild(b);
    ruta.appendChild(li);
    return b;
  });
  fila.appendChild(ruta);
  caja.appendChild(fila);
  caja.classList.add('is-lista'); // el CSS solo muestra la barra una vez construida

  // ── Posiciones y avance ───────────────────────
  let anclas = [];
  let activa = -2;
  let pendiente = false;
  const MARGEN = 48; // px bajo la línea: el h2 "ya llegó" cuando pasa por aquí

  const cab = document.querySelector('.site-header');
  // Borde inferior de lo que queda fijo arriba (header + esta línea) cuando la línea ya está pegada.
  const tope = () => (cab ? cab.getBoundingClientRect().bottom : 0) + caja.offsetHeight;
  let ref = 0;
  function medir() {
    const y = window.scrollY;
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    ref = tope() + MARGEN; // distancia de la línea de lectura al borde superior de la ventana
    const caja_ = articulo.getBoundingClientRect();
    const fin = Math.min(caja_.bottom + y, maxScroll + ref);
    const tops = h2s.map((h) => h.getBoundingClientRect().top + y);
    // Cada ancla (px de documento) es la posición de su estación; todas caben antes del fin.
    anclas = [caja_.top + y, ...tops.map((t, i) => Math.min(t, fin - (n - i))), fin];
    for (let i = 1; i < anclas.length; i++) anclas[i] = Math.max(anclas[i], anclas[i - 1] + 0.5);
  }

  const POS = [0, ...h2s.map((_, i) => (i + 1) / (n + 1)), 1];
  function pintar() {
    pendiente = false;
    const p = window.scrollY + ref;
    const ult = anclas.length - 1;
    let t = 0;
    let en = -1;
    if (p >= anclas[ult]) { t = 1; en = n - 1; }
    else if (p > anclas[0]) {
      let i = 0;
      while (i < ult - 1 && p >= anclas[i + 1]) i++;
      t = POS[i] + (POS[i + 1] - POS[i]) * ((p - anclas[i]) / (anclas[i + 1] - anclas[i]));
      en = i - 1;
    }
    caja.style.setProperty('--prog', t.toFixed(4));
    if (en === activa) return;
    activa = en;
    botones.forEach((b, i) => {
      b.classList.toggle('is-hecha', i <= en);
      if (i === en) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    });
  }
  const pedir = () => { if (!pendiente) { pendiente = true; requestAnimationFrame(pintar); } };
  const recalcular = () => { medir(); pedir(); };

  // ── Ir a una sección ──────────────────────────
  function ir(h) {
    const destino = h.getBoundingClientRect().top + window.scrollY - tope() - 24;
    const lenis = window.NYWMotion && window.NYWMotion.lenis;
    if (lenis) lenis.scrollTo(destino);
    else window.scrollTo({ top: destino, behavior: 'smooth' });
    // El foco va al h2 sin mover la página (el scroll ya está en marcha).
    if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1');
    h.focus({ preventScroll: true });
  }

  window.addEventListener('scroll', pedir, { passive: true });
  window.addEventListener('resize', recalcular);
  window.addEventListener('load', recalcular);
  if (window.ResizeObserver) new ResizeObserver(recalcular).observe(articulo);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(recalcular);
  recalcular();
})();
