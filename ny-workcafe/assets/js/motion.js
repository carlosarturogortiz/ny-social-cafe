/* NY Workcafe — motor de movimiento.
   Marcado: [data-reveal], [data-reveal-group] > [data-reveal], [data-parallax="0.05–0.2"].
   Modos: full (>= 768 px, Lenis + parallax), mobile (< 768 px, solo reveals), reduced (nada). */
(function () {
  'use strict';

  const root = document.documentElement;
  const NYWMotion = { mode: 'full', lenis: null, init };
  window.NYWMotion = NYWMotion;

  function detectMode() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'reduced';
    if (window.matchMedia('(max-width: 767px)').matches) return 'mobile';
    return 'full';
  }

  // Lee un token de duración ("0.9s" o "900ms") y lo devuelve en segundos.
  function tokenSeconds(name, fallback) {
    const v = getComputedStyle(root).getPropertyValue(name).trim();
    const n = parseFloat(v);
    if (isNaN(n)) return fallback;
    return /ms$/.test(v) ? n / 1000 : n;
  }

  let started = false;

  function init() {
    if (started) return;
    started = true;
    try {
      NYWMotion.mode = detectMode();
      root.dataset.motion = NYWMotion.mode;
      if (NYWMotion.mode === 'reduced') return;
      if (typeof gsap === 'undefined' || typeof ScrollTrigger === 'undefined') return;

      gsap.registerPlugin(ScrollTrigger);
      root.classList.add('js-motion');

      if (NYWMotion.mode === 'full') initLenis();
      initReveals();
      if (NYWMotion.mode === 'full') initParallax();
      window.addEventListener('load', () => ScrollTrigger.refresh());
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
    const grouped = new Set();

    const play = (targets, extra) => gsap.to(targets, Object.assign(
      { opacity: 1, y: 0, duration: dur, ease: 'power3.out', overwrite: true }, extra));

    document.querySelectorAll('[data-reveal-group]').forEach((group) => {
      const kids = [...group.querySelectorAll('[data-reveal]')];
      if (!kids.length) return;
      kids.forEach((k) => grouped.add(k));
      gsap.set(kids, { y: 24 });
      ScrollTrigger.create({
        trigger: group, start: 'top 88%', once: true,
        onEnter: () => play(kids, { stagger }),
      });
    });

    document.querySelectorAll('[data-reveal]').forEach((el) => {
      if (grouped.has(el)) return;
      gsap.set(el, { y: 24 });
      ScrollTrigger.create({
        trigger: el, start: 'top 90%', once: true,
        onEnter: () => play(el),
      });
    });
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
