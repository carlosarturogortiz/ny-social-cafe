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
    const fondo = getComputedStyle(hook.querySelector('.hook__stage') || hook).backgroundColor;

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

    // Cajas de los vasos y pitillos en el último fotograma (K4), en fracciones del fotograma 16:9:
    // [izquierda, arriba, derecha, abajo]. Con ellas se calcula cuánto se aleja la cámara al final
    // para que ni el texto ni los CTA del paso 3 pisen el producto, y dónde van los precios.
    const VASOS = [
      [0.164, 0.41, 0.318, 0.79], [0.31, 0.235, 0.345, 0.45], // P y su pitillo
      [0.397, 0.358, 0.57, 0.79], [0.556, 0.16, 0.595, 0.37], // M
      [0.648, 0.31, 0.848, 0.79], [0.82, 0.08, 0.868, 0.31], // G
    ];
    const PRECIOS_V = 0.81; // los precios empiezan justo debajo de los vasos
    const HOLGURA = 24;
    let caja = { cw: 0, ch: 0, W: 0, H: 0, z: 1, yPrecios: 0 };
    let marcoPuesto = '';

    // Encuadre del fotograma (px CSS) para un avance q (0–1) del último fundido: con q = 0, cover
    // centrado; con q = 1, reducido a z y colocado para que los precios queden sobre el indicador.
    function encuadre(q) {
      const { cw, ch, W, H, z, yPrecios } = caja;
      const k = 1 + (z - 1) * q;
      const w = W * k, h = H * k;
      const yc = (ch - H) / 2;
      const yf = yPrecios - PRECIOS_V * h;
      return { x: (cw - w) / 2, y: yc + (yf - yc) * q, w, h };
    }

    function chocan(r, m) {
      return VASOS.some(([l, t, rr, b]) => {
        const v = { l: m.x + l * m.w, t: m.y + t * m.h, r: m.x + rr * m.w, b: m.y + b * m.h };
        return v.l < r.r && v.r > r.l && v.t < r.b && v.b > r.t;
      });
    }

    function size() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = canvas.clientWidth, ch = canvas.clientHeight;
      const w = Math.round(cw * dpr);
      const h = Math.round(ch * dpr);
      if (w && h && (canvas.width !== w || canvas.height !== h)) {
        canvas.width = w;
        canvas.height = h;
      }
      drawn = -1;
      const ref = frames.find(Boolean);
      const ar = ref ? ref.naturalWidth / ref.naturalHeight : 16 / 9;
      const s = Math.max(cw / ar, ch);
      caja = { cw, ch, W: s * ar, H: s, z: 1, yPrecios: ch };
      // Medidas del paso 3 relativas al escenario (el li ocupa todo el escenario; su transform no cuenta).
      const li = steps[2];
      const base = li && li.getBoundingClientRect();
      const rel = (el) => { const r = el.getBoundingClientRect(); return { l: r.left - base.left, t: r.top - base.top, r: r.right - base.left, b: r.bottom - base.top }; };
      if (li) {
        const precio = li.querySelector('.latte-precios li');
        const alto = precio ? precio.offsetHeight : 56;
        const ind = indicador && indicador.offsetHeight ? rel(indicador).t : ch;
        caja.yPrecios = ind - HOLGURA / 2 - alto;
        const partes = [li.querySelector('.paso__texto'), li.querySelector('.acciones')].filter(Boolean).map(rel);
        if (partes.length) {
          const t = {
            l: Math.min(...partes.map((x) => x.l)) - HOLGURA, t: Math.min(...partes.map((x) => x.t)) - HOLGURA,
            r: Math.max(...partes.map((x) => x.r)) + HOLGURA, b: Math.max(...partes.map((x) => x.b)) + HOLGURA,
          };
          // El mayor z (hasta 1) con el que los vasos no tocan el texto; como mucho se aleja al 60 %.
          for (let z = 1; z >= 0.6; z -= 0.01) {
            caja.z = z;
            if (!chocan(t, encuadre(1))) break;
          }
        }
      }
    }

    function marco(m) {
      const v = [m.x, m.y, m.w, m.h].map((n) => n.toFixed(1) + 'px').join(' ');
      if (v === marcoPuesto) return;
      marcoPuesto = v;
      hook.style.setProperty('--marco-x', m.x.toFixed(1) + 'px');
      hook.style.setProperty('--marco-y', m.y.toFixed(1) + 'px');
      hook.style.setProperty('--marco-w', m.w.toFixed(1) + 'px');
      hook.style.setProperty('--marco-h', m.h.toFixed(1) + 'px');
    }

    // Dibuja el fotograma en el encuadre m (px CSS), escalado a los px del lienzo. Si el encuadre no
    // cubre el lienzo (la cámara alejada), estira el borde del propio fotograma hasta los lados: el
    // fondo de los renders no es plano (tiene un degradado suave) y así no se ve el rectángulo.
    function paint(img, alpha, m) {
      const k = canvas.width / (caja.cw || 1);
      const x = m.x * k, y = m.y * k, w = m.w * k, h = m.h * k;
      const W = canvas.width, H = canvas.height;
      const iw = img.naturalWidth, ih = img.naturalHeight;
      const e = 2; // muestra a 2 px del borde (evita el filo de la compresión)
      ctx.globalAlpha = alpha;
      if (x > 0) {
        ctx.drawImage(img, e, 0, 1, ih, 0, y, x + 1, h);
        ctx.drawImage(img, iw - e - 1, 0, 1, ih, x + w - 1, y, W - x - w + 1, h);
      }
      if (y > 0) {
        ctx.drawImage(img, 0, e, iw, 1, x, 0, w, y + 1);
        if (x > 0) {
          ctx.drawImage(img, e, e, 1, 1, 0, 0, x + 1, y + 1);
          ctx.drawImage(img, iw - e - 1, e, 1, 1, x + w - 1, 0, W - x - w + 1, y + 1);
        }
      }
      if (y + h < H) {
        ctx.drawImage(img, 0, ih - e - 1, iw, 1, x, y + h - 1, w, H - y - h + 1);
        if (x > 0) {
          ctx.drawImage(img, e, ih - e - 1, 1, 1, 0, y + h - 1, x + 1, H - y - h + 1);
          ctx.drawImage(img, iw - e - 1, ih - e - 1, 1, 1, x + w - 1, y + h - 1, W - x - w + 1, H - y - h + 1);
        }
      }
      ctx.drawImage(img, x, y, w, h);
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
      // La cámara se aleja durante el último fundido (K3 → K4) y se queda así.
      const q = a >= count - 1 ? 1 : a === count - 2 ? mix : 0;
      const m = encuadre(q);
      // Fuera del fotograma (al alejarse) se ve el mismo crema de la sección.
      ctx.globalAlpha = 1;
      ctx.fillStyle = fondo;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      paint(frames[a], 1, m);
      if (mix > 0) paint(frames[next], mix, m);
      ctx.globalAlpha = 1;
      marco(m);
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

    // Con las fuentes ya cargadas cambia el ancho del texto: se vuelve a medir.
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (vivo) { size(); render(); } });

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
