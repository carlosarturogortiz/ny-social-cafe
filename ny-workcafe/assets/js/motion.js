/* NY Workcafe — motor de movimiento.
   Marcado: [data-reveal], [data-reveal-group] > [data-reveal], [data-parallax="0.05–0.2"].
   Modos (html[data-motion], se fija en cuanto corre este script):
   - full: >= 768 px con puntero fino (ratón). GSAP + ScrollTrigger + Lenis, reveals y parallax.
   - mobile: < 768 px, o pantalla táctil sin hover ((hover: none) and (pointer: coarse), tablets).
     GSAP + ScrollTrigger para los reveals; sin Lenis ni parallax, scroll nativo.
   - reduced: prefers-reduced-motion. No se descarga ninguna librería y nada se anima.
   Las librerías (assets/vendor) no van en el HTML: se piden después del evento load para no
   competir con la imagen LCP. NYWMotion.ready es una promesa que se resuelve cuando el modo ya
   está activo (en reduced, enseguida; en los otros, tras cargar GSAP o si su carga falla).
   Lo que ya está en pantalla al arrancar no se oculta nunca (sin parpadeo). */
(function () {
  'use strict';

  const root = document.documentElement;
  const script = document.currentScript;
  const vendorBase = script && script.src ? script.src.replace(/js\/motion\.js(\?.*)?$/, 'vendor/') : 'assets/vendor/';
  let resolveReady;
  const NYWMotion = {
    mode: detectMode(),
    lenis: null,
    init,
    ready: new Promise((r) => { resolveReady = r; }),
  };
  window.NYWMotion = NYWMotion;
  root.dataset.motion = NYWMotion.mode;

  function detectMode() {
    const mq = (q) => window.matchMedia(q).matches;
    if (mq('(prefers-reduced-motion: reduce)')) return 'reduced';
    if (mq('(max-width: 767px)') || mq('(hover: none) and (pointer: coarse)')) return 'mobile';
    return 'full';
  }

  // Lee un token de duración ("0.9s" o "900ms") y lo devuelve en segundos.
  function tokenSeconds(name, fallback) {
    const v = getComputedStyle(root).getPropertyValue(name).trim();
    const n = parseFloat(v);
    if (isNaN(n)) return fallback;
    return /ms$/.test(v) ? n / 1000 : n;
  }

  // Añade los scripts en orden (async=false: se descargan en paralelo y se ejecutan en orden)
  // y llama a done cuando todos terminaron, hayan cargado o no.
  function loadVendor(files, done) {
    let pending = files.length;
    files.forEach((f) => {
      const s = document.createElement('script');
      s.src = vendorBase + f;
      s.async = false;
      s.onload = s.onerror = () => { if (--pending === 0) done(); };
      document.body.appendChild(s);
    });
  }

  let started = false;

  function init() {
    if (started) return;
    started = true;
    if (NYWMotion.mode === 'reduced') return resolveReady();
    const files = ['gsap.min.js', 'ScrollTrigger.min.js'];
    if (NYWMotion.mode === 'full') files.push('lenis.min.js');
    const go = () => loadVendor(files, () => { start(); resolveReady(); });
    if (document.readyState === 'complete') go();
    else window.addEventListener('load', go, { once: true });
  }

  function start() {
    try {
      if (typeof gsap === 'undefined' || typeof ScrollTrigger === 'undefined') return;
      gsap.registerPlugin(ScrollTrigger);
      if (NYWMotion.mode === 'full') initLenis();
      initReveals();
      if (NYWMotion.mode === 'full') initParallax();
    } catch (err) {
      // Ante cualquier fallo, que el contenido quede visible.
      root.classList.remove('js-motion');
      if (window.console) console.warn('NYWMotion:', err);
    }
  }

  function initLenis() {
    if (typeof Lenis === 'undefined') return;
    const lenis = new Lenis({ autoRaf: false });
    NYWMotion.lenis = lenis;
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);

    // Anclas internas con Lenis.
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a || a.getAttribute('href').length < 2) return;
      if (a.target && a.target !== '_self') return;
      const target = document.getElementById(a.getAttribute('href').slice(1));
      if (!target) return;
      e.preventDefault();
      lenis.scrollTo(target);
      // Lenis no mueve el foco: se lleva al destino para teclado y lectores de pantalla.
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    });

    // Carrito y menú móvil tienen su propio scroll: Lenis se detiene mientras están abiertos.
    const overlays = () => ['cart-drawer', 'mobile-nav'].map((id) => document.getElementById(id));
    let stopped = false;
    const sync = () => {
      const open = overlays().some((el) => el && el.classList.contains('is-open'));
      if (open === stopped) return;
      stopped = open;
      open ? lenis.stop() : lenis.start();
    };
    new MutationObserver(sync).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
    sync();
  }

  function initReveals() {
    const dur = tokenSeconds('--d-3', 0.9);
    const stagger = tokenSeconds('--stagger', 0.3);
    const vh = window.innerHeight;

    // Lo que ya está en pantalla (o por encima) se queda como está: .is-shown lo excluye de la
    // regla que oculta y no se anima. Se marca antes de poner html.js-motion, en la misma tarea.
    const pending = new Set();
    document.querySelectorAll('[data-reveal]').forEach((el) => {
      if (el.getBoundingClientRect().top < vh) el.classList.add('is-shown');
      else pending.add(el);
    });
    root.classList.add('js-motion');

    const play = (targets, extra) => gsap.to(targets, Object.assign({
      opacity: 1, y: 0, duration: dur, ease: 'power3.out', overwrite: true,
      onComplete: () => [].concat(targets).forEach((t) => t.classList.add('is-shown')),
    }, extra));
    const single = (el) => {
      gsap.set(el, { y: 24 });
      ScrollTrigger.create({ trigger: el, start: 'top 90%', once: true, onEnter: () => play(el) });
    };

    const grouped = new Set();
    document.querySelectorAll('[data-reveal-group]').forEach((group) => {
      const kids = [...group.querySelectorAll('[data-reveal]')].filter((k) => pending.has(k));
      kids.forEach((k) => grouped.add(k));
      if (!kids.length) return;
      // Grupo ya empezado en pantalla: cada pieza pendiente entra por su cuenta.
      if (group.getBoundingClientRect().top < vh * 0.88) return kids.forEach(single);
      gsap.set(kids, { y: 24 });
      ScrollTrigger.create({
        trigger: group, start: 'top 88%', once: true,
        onEnter: () => play(kids, { stagger }),
      });
    });

    pending.forEach((el) => { if (!grouped.has(el)) single(el); });
  }

  function initParallax() {
    document.querySelectorAll('[data-parallax]').forEach((el) => {
      const speed = Math.min(0.2, Math.max(0.05, parseFloat(el.dataset.parallax) || 0.1));
      gsap.fromTo(el, { y: speed * 100 }, {
        y: -speed * 100, ease: 'none',
        scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true },
      });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
