/* NY Workcafe: la historia del Latte Frío en la sección hook de la home.
   NYWLatte.init({ canvas, segments, steps })
   - segments: [{ base, count, pad, ext }] → fotogramas base + NNN + ext, en orden, en un solo recorrido.
     Con tres segmentos, el segmento k es el paso k (cada uno con su propio número de fotogramas): el
     paso k empieza en el primer fotograma del segmento k y termina en el primero del siguiente.
     Con otro número de segmentos (p. ej. el plan B de 4 fotogramas) el recorrido se parte en tercios.
   - full, con la pantalla apaisada (NYWLatte.ANCHO): fija .hook__stage con ScrollTrigger (end '+=300%',
     scrub 0.5) y dibuja en el <canvas> con ajuste cover; entre dos fotogramas vecinos funde el siguiente
     encima en proporción lineal a la posición (sin mesetas: con 60–120 fotogramas por paso el movimiento
     es continuo). El paso 1, 2 o 3 activo lleva data-activo; los otros quedan inert.
     canvas.dataset.frame (base 1), canvas.dataset.total y canvas.dataset.step (1–3).
     El póster (.latte-poster) se oculta cuando el primer fotograma ya está pintado.
   - Orden de carga: el fotograma 1, el último (la placa) y el resto del segmento 1; tras load, los demás.
   - Memoria: los fotogramas se descargan una vez y se guardan comprimidos (Blob, ~22 kB cada uno); solo
     se decodifican (ImageBitmap, ~5,8 MB cada uno a 1600 × 900) los que están a ±VENTANA de la posición
     actual, y los que se alejan se cierran. NYWLatte.estado() da { decodificados, ventana, total, descargados, enVuelo, picoVuelo }; como mucho
     EN_VUELO (6) decodificaciones a la vez.
   - mobile: sin pin ni lienzo; si el vídeo tiene data-src, lo reproduce en bucle (muted, inline) con
     data-poster como póster y muestra .latte-pausa (pausar / reproducir); si no, queda el póster y los pasos apilados con su imagen.
   - reduced, o full con la pantalla en vertical: no hace nada (póster y pasos apilados, solo CSS).
   Además, mientras el hook está debajo del header, el header usa su variante clara (.is-claro).
   Va después de motion.js; la home lo llama con NYWMotion.ready.then(...). */
(function () {
  'use strict';

  // Igual que las media queries del <style> de la home y del <picture> del póster.
  const ANCHO = '(min-width: 48rem) and (min-aspect-ratio: 1/1)';
  let estado = () => ({ decodificados: 0, ventana: 0, total: 0 });
  const NYWLatte = { init, ANCHO, estado: () => estado() };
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

  // Blob → imagen decodificada: ImageBitmap (se libera con close()), o <img> si no se puede.
  function decodeBlob(blob) {
    const conImg = () => new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.src = url;
      (img.decode ? img.decode() : new Promise((r, j) => { img.onload = r; img.onerror = j; }))
        .then(() => { URL.revokeObjectURL(url); resolve(img); }, (e) => { URL.revokeObjectURL(url); reject(e); });
    });
    return window.createImageBitmap ? createImageBitmap(blob).catch(conImg) : conImg();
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
    // Sin lecturas de layout por fotograma: un IntersectionObserver avisa cuando la parte del hook que
    // queda bajo el header (la franja de su altura, recortada de la ventana) deja de verse.
    let obs = null;
    const poner = (claro) => { if (header.classList.contains('is-claro') !== claro) header.classList.toggle('is-claro', claro); };
    const observar = () => {
      if (obs) obs.disconnect();
      obs = new IntersectionObserver((es) => poner(es[es.length - 1].isIntersecting), {
        rootMargin: '-' + header.offsetHeight + 'px 0px 0px 0px',
      });
      obs.observe(hook);
    };
    let pendiente = false;
    window.addEventListener('resize', () => {
      if (pendiente) return;
      pendiente = true;
      requestAnimationFrame(() => { pendiente = false; observar(); });
    });
    observar();
  }

  /* ---- Móvil: vídeo en bucle, cuando exista ---- */
  function startVideo(hook) {
    const video = hook.querySelector('.latte-video');
    if (!video || !video.dataset.src) return;
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    if (video.dataset.poster) video.poster = video.dataset.poster;
    video.src = video.dataset.src;
    hook.classList.add('has-video');
    let pausado = false; // pausa pedida por la persona: el scroll no la deshace
    let visible = true;
    const play = () => { if (pausado || !visible) return; const p = video.play(); if (p && p.catch) p.catch(() => {}); };
    // Botón de pausa (WCAG 2.2.2: el bucle dura más de 5 s junto a otro contenido).
    const boton = hook.querySelector('.latte-pausa');
    if (boton) {
      boton.hidden = false;
      boton.addEventListener('click', () => {
        pausado = !pausado;
        if (pausado) video.pause(); else play();
        boton.setAttribute('aria-label', pausado ? 'Reproducir la animación' : 'Pausar la animación');
        const uso = boton.querySelector('use');
        if (uso) uso.setAttribute('href', pausado ? '#play' : '#pause');
      });
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) play(); else video.pause(); }).observe(hook);
    } else {
      play();
    }
  }

  /* ---- Escritorio: secuencia fijada con scrub ---- */
  function startSequence(hook, canvas, steps, segments) {
    const urls = [];
    const inicios = []; // índice del primer fotograma de cada segmento
    segments.forEach((s) => {
      inicios.push(urls.length);
      for (let i = 1; i <= s.count; i++) urls.push(s.base + String(i).padStart(s.pad, '0') + s.ext);
    });
    const count = urls.length;
    if (!count) throw new Error('sin fotogramas');
    const primeros = segments[0].count; // el primer segmento se pide enseguida; el resto, tras load
    // Tramo de cada paso en el recorrido de fotogramas [desde, hasta]: el segmento k, hasta el primer
    // fotograma del siguiente (el último, hasta el último fotograma). Sin tres segmentos, tercios.
    const tramos = segments.length === 3
      ? [[inicios[0], inicios[1]], [inicios[1], inicios[2]], [inicios[2], count - 1]]
      : [0, 1, 2].map((k) => [(k * (count - 1)) / 3, ((k + 1) * (count - 1)) / 3]);
    const blobs = new Array(count).fill(null); // fotogramas descargados (comprimidos)
    const bitmaps = new Map(); // índice → imagen decodificada (solo la ventana)
    const pendientes = new Set(); // decodificaciones en curso (como mucho EN_VUELO)
    let picoVuelo = 0;
    const pedidos = new Set(); // fotogramas ya pedidos a la red
    let placa = null; // el último fotograma, en pequeño: de él salen los bordes al alejar la cámara
    const VENTANA = 8; // se decodifican los fotogramas a ±VENTANA del actual
    const HOLGURA_V = 3; // y se cierran los que pasan de ±(VENTANA + HOLGURA_V)
    const EN_VUELO = 6; // como mucho, tantas decodificaciones a la vez (un scroll rápido no las dispara todas)
    const ctx = canvas.getContext('2d');
    const state = { p: 0 };
    const indicador = hook.querySelector('.latte-indicador');
    let f = 0;
    let centro = -1;
    let dibujado = '';
    let paso = 0;
    let vivo = true;
    const fondo = getComputedStyle(hook.querySelector('.hook__stage') || hook).backgroundColor;
    canvas.dataset.total = String(count);
    estado = () => ({ decodificados: bitmaps.size, ventana: 2 * (VENTANA + HOLGURA_V) + 1, total: count, descargados: blobs.filter(Boolean).length, enVuelo: pendientes.size, picoVuelo });

    // Recorrido: el paso k recorre su segmento de principio a fin (la imagen y el texto cambian juntos en
    // el fotograma clave que comparten dos segmentos). El paso 3 llega a su último fotograma (los tres
    // vasos) al LLEGADA de su tramo y lo sostiene hasta el final del pin, ya con los precios.
    const LLEGADA = 0.7;
    const ALEJA = 0.55; // avance del segmento 3 en el que la cámara ya terminó de alejarse
    const FINAL = 0.9; // avance del segmento 3 desde el que se ven los precios (los vasos ya en su sitio)
    // Avance del segmento 3 desde el que entra el texto del paso 3: antes, los vasos que llegan por la
    // izquierda (y sus pitillos) cruzan la columna del texto (medido a 1024–1440: hasta ~0,40).
    const TEXTO3 = 0.45;
    const frameDe = (p) => {
      const t = Math.min(1, Math.max(0, p));
      const k = Math.min(2, Math.floor(t * 3));
      const u = t * 3 - k;
      const [a, b] = tramos[k];
      return a + (k === 2 ? Math.min(1, u / LLEGADA) : u) * (b - a);
    };
    const pasoDe = (p) => (p < 1 / 3 ? 1 : p < 2 / 3 ? 2 : 3);
    // Avance (0–1) dentro del tramo del paso 3: guía el alejamiento de la cámara y los precios.
    const avance3 = (x) => {
      const [a, b] = tramos[2];
      return b > a ? Math.min(1, Math.max(0, (x - a) / (b - a))) : (x >= b ? 1 : 0);
    };
    const suave = (x) => x * x * (3 - 2 * x);
    const ancho = (img) => img.naturalWidth || img.width;
    const alto = (img) => img.naturalHeight || img.height;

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

    // Encuadre del fotograma (px CSS) para un avance q (0–1) del alejamiento del paso 3: con q = 0, cover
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
      dibujado = '';
      const ref = bitmaps.values().next().value;
      const ar = ref ? ancho(ref) / alto(ref) : 16 / 9;
      const s = Math.max(cw / ar, ch);
      caja = { cw, ch, W: s * ar, H: s, z: 1, yPrecios: ch };
      velos = [0, 1].map((k) => cajaVelo(steps[k]));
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

    // Velo de los pasos 1 y 2: un crema muy suave solo detrás de la columna de texto (sin caja visible:
    // es la sombra difuminada de un rectángulo), para que los granos, el hielo y el chorro que pasan por
    // detrás no bajen el contraste del texto. Se pinta una vez por tamaño en un lienzo aparte.
    let velos = [null, null];
    const DIFUSO = 40; // px CSS de difuminado (y de margen alrededor del texto)
    function cajaVelo(li) {
      if (!li) return null;
      // Relativo al li (que ocupa todo el escenario, como el lienzo): así no cuenta el desplazamiento
      // de su transición de entrada.
      const cr = li.getBoundingClientRect();
      const rs = [li.querySelector('.paso__texto'), li.querySelector(':scope > .acciones')].filter(Boolean).flatMap((el) => {
        const r = document.createRange();
        r.selectNodeContents(el);
        return [...r.getClientRects()].filter((q) => q.width > 1);
      });
      if (!rs.length) return null;
      const l = Math.min(...rs.map((q) => q.left)) - cr.left, t = Math.min(...rs.map((q) => q.top)) - cr.top;
      const r = Math.max(...rs.map((q) => q.right)) - cr.left, b = Math.max(...rs.map((q) => q.bottom)) - cr.top;
      const k = canvas.width / (caja.cw || 1);
      const pad = DIFUSO * k;
      const lienzo = document.createElement('canvas');
      lienzo.width = canvas.width;
      lienzo.height = canvas.height;
      const c = lienzo.getContext('2d');
      // El rectángulo se dibuja fuera del lienzo y solo cae dentro su sombra (shadowBlur funciona en
      // todos los navegadores; ctx.filter no).
      const lejos = lienzo.width + 4 * pad;
      c.shadowColor = fondo;
      c.shadowBlur = pad;
      c.shadowOffsetX = lejos;
      c.fillStyle = fondo;
      c.fillRect(l * k - pad - lejos, t * k - pad, (r - l) * k + 2 * pad, (b - t) * k + 2 * pad);
      return lienzo;
    }
    const VELO = 0.9; // opacidad del velo en el centro

    // Bordes del fotograma al alejarse la cámara: en vez de un corte recto (un vaso que entra por la
    // izquierda quedaría cortado en seco), el fotograma se funde con la placa en una franja de hasta
    // PLUMA px (nunca más ancha que el hueco, para que al empezar a alejarse no aparezca de golpe).
    const PLUMA = 96;
    const tiras = {};
    function tira(lado, w, h) {
      const t = tiras[lado] || (tiras[lado] = document.createElement('canvas'));
      if (t.width !== w || t.height !== h) { t.width = w; t.height = h; }
      return t;
    }
    function pluma(x, y, w, h, kk) {
      if (!placa) return;
      const W = canvas.width, H = canvas.height;
      const iw = ancho(placa), ih = alto(placa);
      const lados = [
        ['izq', x, Math.min(PLUMA * kk, 1.5 * x, w / 4)],
        ['der', W - x - w, Math.min(PLUMA * kk, 1.5 * (W - x - w), w / 4)],
        ['arr', y, Math.min(PLUMA * kk, 1.5 * y, h / 4)],
        ['aba', H - y - h, Math.min(PLUMA * kk, 1.5 * (H - y - h), h / 4)],
      ];
      for (const [lado, hueco, F0] of lados) {
        const F = Math.round(F0);
        if (hueco <= 0 || F < 2) continue;
        const vert = lado === 'izq' || lado === 'der';
        const tw = vert ? F : Math.max(1, Math.round(w)), th = vert ? Math.max(1, Math.round(h)) : F;
        const t = tira(lado, tw, th);
        const c = t.getContext('2d');
        c.globalCompositeOperation = 'source-over';
        c.clearRect(0, 0, tw, th);
        // La columna (o fila) del borde de la placa, estirada a lo ancho de la franja.
        if (lado === 'izq') c.drawImage(placa, 0, 0, 1, ih, 0, 0, tw, th);
        if (lado === 'der') c.drawImage(placa, iw - 1, 0, 1, ih, 0, 0, tw, th);
        if (lado === 'arr') c.drawImage(placa, 0, 0, iw, 1, 0, 0, tw, th);
        if (lado === 'aba') c.drawImage(placa, 0, ih - 1, iw, 1, 0, 0, tw, th);
        const g = vert ? c.createLinearGradient(0, 0, tw, 0) : c.createLinearGradient(0, 0, 0, th);
        const fuera = lado === 'izq' || lado === 'arr' ? 0 : 1; // el extremo pegado al borde del fotograma
        g.addColorStop(fuera, 'rgba(0,0,0,1)');
        g.addColorStop(1 - fuera, 'rgba(0,0,0,0)');
        c.globalCompositeOperation = 'destination-in';
        c.fillStyle = g;
        c.fillRect(0, 0, tw, th);
        const dx = lado === 'izq' ? x : lado === 'der' ? x + w - tw : x;
        const dy = lado === 'arr' ? y : lado === 'aba' ? y + h - th : y;
        ctx.drawImage(t, dx, dy);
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
    // cubre el lienzo (la cámara alejada), estira hasta los lados el borde de la placa: el fondo de los
    // renders no es plano (tiene un degradado suave) y así no se ve el rectángulo. La placa es el último
    // fotograma en pequeño (sus bordes son solo fondo); el borde del fotograma actual no sirve, porque
    // en el clip 3 los vasos entran por la izquierda y se estirarían en franjas.
    function paint(img, alpha, m) {
      const k = canvas.width / (caja.cw || 1);
      const x = m.x * k, y = m.y * k, w = m.w * k, h = m.h * k;
      const W = canvas.width, H = canvas.height;
      const fuente = img;
      img = placa || img;
      const iw = ancho(img), ih = alto(img);
      // Muestra a 2 px del borde del fotograma (evita el filo de la compresión); la placa es diminuta y
      // ya promediada: su borde no tiene ruido (sin franjas al estirarlo).
      const e = placa ? 0 : 2;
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
      ctx.drawImage(fuente, x, y, w, h);
    }

    // El fotograma decodificado más cercano a x (mientras se decodifica el que toca).
    function cercano(x) {
      let mejor = -1;
      bitmaps.forEach((_, i) => { if (mejor < 0 || Math.abs(i - x) < Math.abs(mejor - x)) mejor = i; });
      return mejor;
    }

    function render() {
      const base = Math.min(count - 1, Math.floor(f));
      const t = f - base;
      let a = bitmaps.has(base) ? base : -1;
      let b = a >= 0 && t > 0 && bitmaps.has(base + 1) ? base + 1 : -1;
      if (a < 0 && t > 0 && bitmaps.has(base + 1)) a = base + 1;
      if (a < 0) a = cercano(f);
      if (a < 0) return;
      // Fundido lineal entre los dos vecinos, en pasos de 1/32 para no redibujar de más.
      const mix = b > 0 ? Math.round(t * 32) / 32 : 0;
      if (mix === 0) b = -1;
      // La cámara se aleja durante el tramo del paso 3 (suave) y se queda así. Va por delante del clip
      // (completa al ALEJA del tramo): los vasos que entran por la izquierda ya llegan más abajo y más
      // pequeños, lejos del título del paso 3.
      const q = Math.round(suave(Math.min(1, avance3(f) / ALEJA)) * 200) / 200;
      // Velo de cada paso: entero mientras su texto está a la vista y fuera en el 2 % de scroll siguiente.
      const v = [1, 2].map((n) => Math.round(Math.min(1, Math.max(0, Math.min(n / 3 + 0.02 - state.p, state.p - (n - 1) / 3 + 0.02) / 0.02)) * 20) / 20);
      const clave = a + '|' + b + '|' + mix + '|' + q + '|' + v + '|' + canvas.width + 'x' + canvas.height;
      if (clave === dibujado) return;
      const m = encuadre(q);
      // Fuera del fotograma (al alejarse) se ve el mismo crema de la sección.
      ctx.globalAlpha = 1;
      ctx.fillStyle = fondo;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      paint(bitmaps.get(a), 1, m);
      if (b > 0) paint(bitmaps.get(b), mix, m);
      ctx.globalAlpha = 1;
      const kk = canvas.width / (caja.cw || 1);
      pluma(m.x * kk, m.y * kk, m.w * kk, m.h * kk, kk);
      v.forEach((x, i) => {
        if (x > 0 && velos[i]) { ctx.globalAlpha = x * VELO; ctx.drawImage(velos[i], 0, 0); }
      });
      ctx.globalAlpha = 1;
      marco(m);
      dibujado = clave;
      canvas.dataset.frame = String((b > 0 && mix >= 0.5 ? b : a) + 1);
    }

    function cerrar(img) { if (img && img.close) img.close(); }

    function decodificar(i) {
      if (i < 0 || i >= count || !blobs[i] || bitmaps.has(i) || pendientes.has(i)) return;
      if (pendientes.size >= EN_VUELO) return; // al terminar una, ventana() pide la siguiente más cercana
      pendientes.add(i);
      picoVuelo = Math.max(picoVuelo, pendientes.size);
      const fin = () => { pendientes.delete(i); if (vivo) ventana(true); };
      decodeBlob(blobs[i]).then((img) => {
        if (!vivo || Math.abs(i - f) > VENTANA + HOLGURA_V) { cerrar(img); fin(); return; }
        bitmaps.set(i, img);
        if (Math.abs(i - f) < 2 || bitmaps.size === 1) render();
        fin();
      }, fin);
    }

    // Decodifica la ventana alrededor de f (primero lo más cercano) y cierra lo que quedó lejos.
    function ventana(forzar) {
      const c = Math.round(f);
      if (c === centro && !forzar) return;
      centro = c;
      bitmaps.forEach((img, i) => {
        if (Math.abs(i - f) > VENTANA + HOLGURA_V) { cerrar(img); bitmaps.delete(i); }
      });
      for (let d = 0; d <= VENTANA; d++) {
        for (const i of [c + d, c - d]) {
          if (i < 0 || i >= count) continue;
          // Si el scroll salta a fotogramas que aún no se descargaron, se piden ya, antes que el resto.
          if (!blobs[i] && !pedidos.has(i) && pedidos.has(0)) load(i, 'high');
          decodificar(i);
        }
      }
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
      // Los precios aparecen al final del segmento 3, cuando los tres vasos ya están en su sitio.
      hook.toggleAttribute('data-final', avance3(f) >= FINAL);
      // El texto del paso 3 entra cuando los vasos ya cruzaron su columna.
      hook.toggleAttribute('data-texto3', avance3(f) >= TEXTO3);
      if (indicador) {
        for (let i = 0; i < 3; i++) {
          const v = Math.min(1, Math.max(0, state.p * 3 - i));
          indicador.style.setProperty('--a' + (i + 1), v.toFixed(3));
        }
      }
      ventana(false);
      render();
    }

    // Descarga un fotograma y guarda sus bytes; si cae en la ventana, lo decodifica.
    function load(i, priority) {
      if (pedidos.has(i)) return Promise.resolve(!!blobs[i]);
      pedidos.add(i);
      const opts = priority ? { priority } : {};
      return fetch(urls[i], opts)
        .then((r) => (r.ok ? r.blob() : null))
        .then((blob) => {
          if (!blob || !vivo) { pedidos.delete(i); return false; }
          blobs[i] = blob;
          if (i === count - 1 && !placa) {
            const chica = window.createImageBitmap
              ? createImageBitmap(blob, { resizeWidth: 64, resizeHeight: 36, resizeQuality: 'high' }).catch(() => decodeBlob(blob))
              : decodeBlob(blob);
            chica.then((img) => { if (vivo) { placa = img; dibujado = ''; render(); } else cerrar(img); }, () => {});
          }
          if (Math.abs(i - f) <= VENTANA) decodificar(i);
          return true;
        }, () => { pedidos.delete(i); return false; });
    }

    // Del 2 en adelante: primero el resto del primer segmento, después los demás (tras load).
    function loadFrom(desde, hasta, priority) {
      let next = desde;
      const worker = () => {
        while (next < hasta && pedidos.has(next)) next++;
        if (!vivo || next >= hasta) return Promise.resolve();
        const i = next++;
        return load(i, priority).then(worker);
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
        onRefresh: () => { size(); dibujado = ''; render(); },
      },
    });

    hook.classList.add('is-secuencia');
    steps.forEach((li) => { li.inert = false; });
    paso = 0;
    activar(1);
    size();

    // Con teclado: los CTA del paso 3 son tabulables desde que empieza el paso (sin data-final están
    // transparentes y sin puntero, no ocultos). Al recibir el foco, la historia avanza hasta su final
    // (los tres vasos y los precios) y los CTA aparecen.
    const st = tween.scrollTrigger;
    const alFoco = (e) => {
      if (!vivo || !steps[2] || !steps[2].contains(e.target) || hook.hasAttribute('data-final')) return;
      const y = st.end - 2;
      const lenis = window.NYWMotion && window.NYWMotion.lenis;
      if (lenis) lenis.scrollTo(y, { duration: 0.8 });
      else window.scrollTo(0, y);
    };
    hook.addEventListener('focusin', alFoco);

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
      if (!vivo) return;
      if (!ok) {
        // El primer fotograma no llegó (y load() no lo reintenta): sin secuencia, igual que si fallara
        // GSAP: se deshace el pin y los tres pasos quedan apilados y a la vista.
        if (tween.scrollTrigger) tween.scrollTrigger.kill(true);
        desmontar();
        hook.classList.add('is-estatico');
        if (window.console) console.warn('NYWLatte: no se pudo cargar el primer fotograma');
        return;
      }
      update();
      // El póster se va cuando el primer fotograma ya se pintó (su decodificación es asíncrona); doble
      // rAF: el fotograma ya está en pantalla cuando empieza el fundido del póster.
      const listo = () => {
        if (!vivo) return;
        if (!canvas.dataset.frame) { if (pendientes.size || bitmaps.size) requestAnimationFrame(listo); return; }
        size();
        render();
        requestAnimationFrame(() => requestAnimationFrame(() => { if (vivo) hook.classList.add('is-ready'); }));
      };
      listo();
      // Enseguida el último fotograma: la placa de los bordes ya existe si se baja rápido al paso 3.
      load(count - 1, 'auto');
      loadFrom(1, primeros, 'auto').then(() => {
        const resto = () => loadFrom(primeros, count, 'low');
        if (document.readyState === 'complete') resto();
        else window.addEventListener('load', resto, { once: true });
      });
    });

    // Si la pantalla deja de ser apaisada, gsap.matchMedia deshace el pin y esto devuelve los pasos
    // al estado apilado.
    function desmontar() {
      vivo = false;
      bitmaps.forEach(cerrar);
      bitmaps.clear();
      cerrar(placa);
      placa = null;
      estado = () => ({ decodificados: 0, ventana: 0, total: 0 });
      window.removeEventListener('resize', onResize);
      hook.removeEventListener('focusin', alFoco);
      tween.kill();
      hook.classList.remove('is-secuencia', 'is-ready');
      hook.removeAttribute('data-final');
      hook.removeAttribute('data-texto3');
      delete hook.dataset.paso;
      delete canvas.dataset.frame;
      delete canvas.dataset.step;
      delete canvas.dataset.total;
      steps.forEach((li) => { li.inert = false; li.toggleAttribute('data-activo', li === steps[0]); });
    }
    return desmontar;
  }
})();
