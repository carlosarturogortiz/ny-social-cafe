/* NY Workcafe: hero de la home.
   NYWHero.init({ canvas, base, count, pad, ext })
   - full (escritorio, tablet): secuencia de fotogramas en <canvas>, fijada con ScrollTrigger
     (pin, end '+=150%', scrub 0.5). Entre dos fotogramas funde el siguiente encima para que
     48 imágenes se vean continuas. El póster se oculta cuando el fotograma 1 está dibujado.
   - mobile: sin pin ni scrub; arranca el vídeo corto en bucle (con póster) y lo pausa fuera de vista.
   - reduced: no hace nada; queda el póster.
   Va después de motion.js; la home lo llama con NYWMotion.ready.then(...), cuando el modo ya está
   activo y, en full, GSAP ya cargó. */
(function () {
  'use strict';

  const NYWHero = { init };
  window.NYWHero = NYWHero;

  function init(opts) {
    const canvas = opts && opts.canvas;
    if (!canvas) return;
    const hook = canvas.closest('[data-section="hook"]');
    if (!hook) return;
    const mode = window.NYWMotion ? window.NYWMotion.mode : 'reduced';

    if (mode === 'mobile') return startVideo(hook);
    if (mode !== 'full' || typeof gsap === 'undefined' || typeof ScrollTrigger === 'undefined') return;

    // El pin de ScrollTrigger mueve .hook__stage dentro de un pin-spacer, y mover un elemento en
    // el DOM reinicia sus animaciones CSS: la entrada del texto volvería a empezar desde 0
    // (parpadeo). Se espera a que termine y se quita antes de fijar el hero.
    settle(hook.querySelectorAll('.hook__body > [data-reveal]')).then(() => {
      try {
        startSequence(hook, canvas, opts);
      } catch (err) {
        // Si algo falla, el póster sigue a la vista.
        hook.classList.remove('is-ready');
        if (window.console) console.warn('NYWHero:', err);
      }
    });
  }

  function settle(els) {
    const anims = [];
    els.forEach((el) => { if (el.getAnimations) anims.push(...el.getAnimations()); });
    const done = Promise.all(anims.map((a) => a.finished.catch(() => {})));
    const tope = new Promise((r) => setTimeout(r, 2500));
    return Promise.race([done, tope]).then(() => els.forEach((el) => { el.style.animation = 'none'; }));
  }

  /* ---- Móvil: vídeo en bucle ---- */
  function startVideo(hook) {
    const video = hook.querySelector('.hero-video');
    if (!video || !video.dataset.src) return;
    video.src = video.dataset.src;
    video.muted = true;
    const play = () => { const p = video.play(); if (p && p.catch) p.catch(() => {}); };
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => (e.isIntersecting ? play() : video.pause())).observe(hook);
    } else {
      play();
    }
  }

  /* ---- Escritorio: secuencia con scrub ---- */
  function startSequence(hook, canvas, opts) {
    const count = opts.count;
    const url = (i) => opts.base + String(i + 1).padStart(opts.pad, '0') + opts.ext;
    const frames = new Array(count).fill(null); // Image decodificada o null
    const ctx = canvas.getContext('2d');
    const state = { f: 0 };
    let drawn = -1;
    let drawnMix = -1;

    function size() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(canvas.clientWidth * dpr);
      const h = Math.round(canvas.clientHeight * dpr);
      if (w && h && (canvas.width !== w || canvas.height !== h)) {
        canvas.width = w;
        canvas.height = h;
        drawn = -1;
      }
    }

    // Ajuste cover, centrado.
    function paint(img, alpha) {
      const cw = canvas.width, ch = canvas.height;
      const s = Math.max(cw / img.naturalWidth, ch / img.naturalHeight);
      const w = img.naturalWidth * s, h = img.naturalHeight * s;
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
    }

    // El fotograma cargado más cercano por debajo de i (nunca falla: el 0 está cargado).
    function loadedAtOrBelow(i) {
      for (let k = i; k >= 0; k--) if (frames[k]) return k;
      return -1;
    }

    function render() {
      const base = Math.min(count - 1, Math.floor(state.f));
      const t = state.f - base;
      const a = loadedAtOrBelow(base);
      if (a < 0) return;
      const next = base + 1 < count && frames[base + 1] && a === base ? base + 1 : -1;
      const mix = next > 0 ? Math.round(t * 20) / 20 : 0; // fundido en pasos de 5 %
      if (a === drawn && mix === drawnMix) return;
      paint(frames[a], 1);
      if (mix > 0) paint(frames[next], mix);
      ctx.globalAlpha = 1;
      drawn = a;
      drawnMix = mix;
      canvas.dataset.frame = String((mix >= 0.5 ? next : a) + 1);
    }

    function load(i, priority) {
      return new Promise((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        if (priority) img.fetchPriority = priority;
        img.src = url(i);
        const done = () => { frames[i] = img; resolve(true); };
        (img.decode ? img.decode() : new Promise((r, j) => { img.onload = r; img.onerror = j; }))
          .then(done, () => resolve(false));
      });
    }

    function loadRest() {
      let next = 1;
      const worker = () => {
        if (next >= count) return Promise.resolve();
        const i = next++;
        return load(i, 'low').then(() => { if (Math.floor(state.f) >= i - 1) render(); return worker(); });
      };
      for (let k = 0; k < 6; k++) worker();
    }

    const header = document.querySelector('.site-header');
    const start = () => 'top ' + (header ? header.offsetHeight : 0);
    const body = hook.querySelector('.hook__body');

    // Pin + scrub: el scroll mueve la cámara dentro del local.
    gsap.to(state, {
      f: count - 1,
      ease: 'none',
      onUpdate: render,
      scrollTrigger: {
        trigger: hook,
        start,
        end: '+=150%',
        pin: hook.querySelector('.hook__stage') || true,
        scrub: 0.5,
        invalidateOnRefresh: true,
        onRefresh: () => { size(); render(); },
      },
    });

    // El texto cede el paso a la imagen durante el primer tercio del recorrido. Cuando ya casi
    // no se ve queda inert: sus enlaces salen del orden de tabulación y del árbol accesible.
    if (body) {
      gsap.to(body, {
        opacity: 0,
        y: -32,
        ease: 'none',
        onUpdate() { const off = this.progress() > 0.95; if (body.inert !== off) body.inert = off; },
        scrollTrigger: { trigger: hook, start, end: '+=55%', scrub: 0.5, invalidateOnRefresh: true },
      });
    }

    size();
    // Un resize dispara muchos eventos seguidos: se redimensiona y pinta una vez por fotograma.
    let resizePendiente = false;
    window.addEventListener('resize', () => {
      if (resizePendiente) return;
      resizePendiente = true;
      requestAnimationFrame(() => { resizePendiente = false; size(); render(); });
    });

    load(0, 'high').then((ok) => {
      if (!ok) return;
      size();
      render();
      // Doble rAF: el fotograma ya está en pantalla cuando empieza el fundido del póster.
      requestAnimationFrame(() => requestAnimationFrame(() => hook.classList.add('is-ready')));
      if (document.readyState === 'complete') loadRest();
      else window.addEventListener('load', loadRest, { once: true });
    });
  }
})();
