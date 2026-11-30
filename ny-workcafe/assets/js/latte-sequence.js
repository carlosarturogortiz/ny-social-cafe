/* NY Workcafe: la historia del Latte Frío en la sección hook de la home.
   NYWLatte.init({ canvas, segments, steps })
   - segments: [{ base, count, pad, ext }] → fotogramas base + NNN + ext, en orden, en un solo recorrido.
     Plan B (fotogramas de Blender): [{ base: 'assets/img/latte/k', count: 4, pad: 1, ext: '-1600.webp' }].
   - full, con la pantalla apaisada (NYWLatte.ANCHO): fija .hook__stage con ScrollTrigger (end '+=300%',
     scrub 0.5) y dibuja en el <canvas> con ajuste cover; entre dos fotogramas funde el siguiente encima,
     así cuatro fotogramas ya se ven como un movimiento continuo. El paso 1, 2 o 3 activo lleva
     data-activo; los otros quedan inert. canvas.dataset.frame (base 1) y canvas.dataset.step (1–3).
     El póster (.latte-poster) se oculta cuando el primer fotograma ya está pintado.
   - mobile: sin pin ni lienzo; si el vídeo tiene data-src, lo reproduce en bucle (muted, inline);
     si no, queda el póster y los pasos apilados con su imagen.
   - reduced, o full con la pantalla en vertical: no hace nada (póster y pasos apilados, solo CSS).
   Además, mientras el hook está debajo del header, el header usa su variante clara (.is-claro).
   Va después de motion.js; la home lo llama con NYWMotion.ready.then(...). */
(function () {
  'use strict';

  // Igual que las media queries del <style> de la home y del <picture> del póster.
  const ANCHO = '(min-width: 48rem) and (min-aspect-ratio: 1/1)';
  const NYWLatte = { init, ANCHO };
  window.NYWLatte = NYWLatte;

  headerClaro();

  function init(opts) {
    const canvas = opts && opts.canvas;
    if (!canvas) return;
    const hook = canvas.closest('[data-section="hook"]');
    if (!hook) return;
    const steps = [...(opts.steps || hook.querySelectorAll('.latte-pasos > li'))];
    const mode = window.NYWMotion ? window.NYWMotion.mode : 'reduced';

    if (mode === 'mobile') return startVideo(hook);
    if (mode !== 'full') return;
    if (typeof gsap === 'undefined' || typeof ScrollTrigger === 'undefined') {
      // Sin GSAP no hay pin: los tres pasos se apilan y todo queda a la vista.
      hook.classList.add('is-estatico');
      return;
    }

    // El pin mueve .hook__stage dentro de un pin-spacer, y mover un elemento en el DOM reinicia sus
    // animaciones CSS: la entrada del paso 1 volvería a empezar desde 0 (parpadeo del h1). Se espera a
    // que termine y se quita antes de fijar.
    settle(hook.querySelectorAll('.paso__entra')).then(() => {
      const mm = gsap.matchMedia();
      mm.add(ANCHO, () => {
        try {
          return startSequence(hook, canvas, steps, opts.segments || []);
        } catch (err) {
          hook.classList.remove('is-ready');
          hook.classList.add('is-estatico');
          if (window.console) console.warn('NYWLatte:', err);
          return undefined;
        }
      });
    });
  }

  function settle(els) {
    const anims = [];
    els.forEach((el) => { if (el.getAnimations) anims.push(...el.getAnimations()); });
    const done = Promise.all(anims.map((a) => a.finished.catch(() => {})));
    const tope = new Promise((r) => setTimeout(r, 2500));
    return Promise.race([done, tope]).then(() => els.forEach((el) => { el.style.animation = 'none'; }));
  }

  /* ---- Header claro sobre el hook (todos los modos) ---- */
  function headerClaro() {
    const hook = document.querySelector('[data-section="hook"]');
    const header = document.getElementById('site-header');
    if (!hook || !header) return;
    let pendiente = false;
    const update = () => {
      pendiente = false;
      const claro = hook.getBoundingClientRect().bottom > header.offsetHeight;
      if (header.classList.contains('is-claro') !== claro) header.classList.toggle('is-claro', claro);
    };
    const pedir = () => { if (!pendiente) { pendiente = true; requestAnimationFrame(update); } };
    window.addEventListener('scroll', pedir, { passive: true });
    window.addEventListener('resize', pedir);
    update();
  }

  /* ---- Móvil: vídeo en bucle, cuando exista ---- */
  function startVideo(hook) {
    const video = hook.querySelector('.latte-video');
    if (!video || !video.dataset.src) return;
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.src = video.dataset.src;
    hook.classList.add('has-video');
    const play = () => { const p = video.play(); if (p && p.catch) p.catch(() => {}); };
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => (e.isIntersecting ? play() : video.pause())).observe(hook);
    } else {
      play();
    }
  }

  /* ---- Escritorio: secuencia fijada con scrub ---- */
  function startSequence(hook, canvas, steps, segments) {
    const urls = [];
    const primeros = segments.length ? segments[0].count : 0; // el primer segmento se pide enseguida
    segments.forEach((s) => {
      for (let i = 1; i <= s.count; i++) urls.push(s.base + String(i).padStart(s.pad, '0') + s.ext);
    });
    const count = urls.length;
    if (!count) throw new Error('sin fotogramas');
    const frames = new Array(count).fill(null); // Image decodificada o null
    const ctx = canvas.getContext('2d');
    const state = { p: 0 };
    const indicador = hook.querySelector('.latte-indicador');
    let f = 0;
    let drawn = -1;
    let drawnMix = -1;
    let paso = 0;
    let vivo = true;

    // Recorrido: cada paso empieza en su fotograma clave nítido y, cerca de su final, funde al
    // siguiente (la imagen cambia justo antes que el texto). El paso 3 llega al último fotograma al
    // 88 % y lo sostiene hasta el final del pin (los tres vasos con sus precios).
    const LLEGADA = 0.88;
    const frameDe = (p) => {
      const t = Math.min(1, Math.max(0, p));
      const base = t < 2 / 3 ? t * 3 : 2 + Math.min(1, (t - 2 / 3) / (LLEGADA - 2 / 3));
      return Math.min(count - 1, (base / 3) * (count - 1));
    };
    const pasoDe = (p) => (p < 1 / 3 ? 1 : p < 2 / 3 ? 2 : 3);
    // Fundido entre dos fotogramas: nítido la mayor parte del tramo y suave (smoothstep) al cambiar.
    const fundido = (t) => { const x = Math.min(1, Math.max(0, (t - 0.5) / 0.42)); return x * x * (3 - 2 * x); };

    function size() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = canvas.clientWidth, ch = canvas.clientHeight;
      const w = Math.round(cw * dpr);
      const h = Math.round(ch * dpr);
      if (w && h && (canvas.width !== w || canvas.height !== h)) {
        canvas.width = w;
        canvas.height = h;
        drawn = -1;
      }
      // Tamaño del fotograma dibujado (cover, 16:9 o el de la imagen cargada), en px CSS: con él los
      // precios se colocan debajo de cada vaso, sea cual sea la proporción de la pantalla.
      const ref = frames.find(Boolean);
      const ar = ref ? ref.naturalWidth / ref.naturalHeight : 16 / 9;
      const s = Math.max(cw / ar, ch);
      hook.style.setProperty('--marco-w', (s * ar).toFixed(1) + 'px');
      hook.style.setProperty('--marco-h', s.toFixed(1) + 'px');
    }

    // Ajuste cover, centrado.
    function paint(img, alpha) {
      const cw = canvas.width, ch = canvas.height;
      const s = Math.max(cw / img.naturalWidth, ch / img.naturalHeight);
      const w = img.naturalWidth * s, h = img.naturalHeight * s;
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
    }

    // El fotograma cargado más cercano por debajo de i.
    function loadedAtOrBelow(i) {
      for (let k = i; k >= 0; k--) if (frames[k]) return k;
      return -1;
    }

    function render() {
      const base = Math.min(count - 1, Math.floor(f));
      const t = f - base;
      const a = loadedAtOrBelow(base);
      if (a < 0) return;
      const next = base + 1 < count && frames[base + 1] && a === base ? base + 1 : -1;
      // En pasos de 2,5 % para no redibujar de más.
      const mix = next > 0 ? Math.round(fundido(t) * 40) / 40 : 0;
      if (a === drawn && mix === drawnMix) return;
      paint(frames[a], 1);
      if (mix > 0) paint(frames[next], mix);
      ctx.globalAlpha = 1;
      drawn = a;
      drawnMix = mix;
      canvas.dataset.frame = String((mix >= 0.5 ? next : a) + 1);
    }

    function activar(n) {
      if (n === paso) return;
      paso = n;
      steps.forEach((li, i) => {
        const on = i === n - 1;
        li.toggleAttribute('data-activo', on);
        // Lo que no está en pantalla sale del orden de tabulación y del árbol accesible.
        if (li.inert === on) li.inert = !on;
      });
      canvas.dataset.step = String(n);
      hook.dataset.paso = String(n);
    }

    function update() {
      f = frameDe(state.p);
      activar(pasoDe(state.p));
      // Los precios aparecen a mitad del último fundido, cuando los tres vasos ya se ven.
      hook.toggleAttribute('data-final', f >= count - 1.25);
      if (indicador) {
        for (let i = 0; i < 3; i++) {
          const v = Math.min(1, Math.max(0, state.p * 3 - i));
          indicador.style.setProperty('--a' + (i + 1), v.toFixed(3));
        }
      }
      render();
    }

    function load(i, priority) {
      return new Promise((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        if (priority) img.fetchPriority = priority;
        img.src = urls[i];
        const done = () => { frames[i] = img; resolve(true); };
        (img.decode ? img.decode() : new Promise((r, j) => { img.onload = r; img.onerror = j; }))
          .then(done, () => resolve(false));
      });
    }

    // Del 2 en adelante: primero el resto del primer segmento, después los demás (tras load).
    function loadFrom(desde, hasta, priority) {
      let next = desde;
      const worker = () => {
        if (!vivo || next >= hasta) return Promise.resolve();
        const i = next++;
        return load(i, priority).then(() => { if (vivo && Math.floor(f) >= i - 1) render(); return worker(); });
      };
      const ws = [];
      for (let k = 0; k < 4; k++) ws.push(worker());
      return Promise.all(ws);
    }

    const header = document.querySelector('.site-header');
    const start = () => 'top ' + (header ? header.offsetHeight : 0);

    const tween = gsap.to(state, {
      p: 1,
      ease: 'none',
      onUpdate: update,
      scrollTrigger: {
        trigger: hook,
        start,
        end: '+=300%',
        pin: hook.querySelector('.hook__stage') || true,
        scrub: 0.5,
        invalidateOnRefresh: true,
        onRefresh: () => { size(); drawn = -1; render(); },
      },
    });

    hook.classList.add('is-secuencia');
    steps.forEach((li) => { li.inert = false; });
    paso = 0;
    activar(1);
    size();

    let resizePendiente = false;
    const onResize = () => {
      if (resizePendiente) return;
      resizePendiente = true;
      requestAnimationFrame(() => { resizePendiente = false; size(); render(); });
    };
    window.addEventListener('resize', onResize);

    load(0, 'high').then((ok) => {
      if (!ok || !vivo) return;
      size();
      update();
      // Doble rAF: el fotograma ya está en pantalla cuando empieza el fundido del póster.
      requestAnimationFrame(() => requestAnimationFrame(() => { if (vivo) hook.classList.add('is-ready'); }));
      loadFrom(1, primeros, 'auto').then(() => {
        const resto = () => loadFrom(primeros, count, 'low');
        if (document.readyState === 'complete') resto();
        else window.addEventListener('load', resto, { once: true });
      });
    });

    // Si la pantalla deja de ser apaisada, gsap.matchMedia deshace el pin y esto devuelve los pasos
    // al estado apilado.
    return () => {
      vivo = false;
      window.removeEventListener('resize', onResize);
      tween.kill();
      hook.classList.remove('is-secuencia', 'is-ready');
      hook.removeAttribute('data-final');
      delete hook.dataset.paso;
      delete canvas.dataset.frame;
      delete canvas.dataset.step;
      steps.forEach((li) => { li.inert = false; li.toggleAttribute('data-activo', li === steps[0]); });
    };
  }
})();
