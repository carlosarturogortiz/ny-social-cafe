/* NY Workcafe: la animación de la home (un Latte Frío que se prepara) avanza con el scroll tras cuatro banners.
   Una secuencia de fotogramas WebP se dibuja en un <canvas> sticky (aria-hidden) y el fotograma sale de la
   posición real del scroll, leída en rAF: sin bloqueo del scroll y con o sin Lenis.

   NYWBanners.init({ seccion, canvas, manifest })
     seccion   section.banners (contiene .banners__escenario > picture > img.banners__lcp + canvas, y los .banner)
     canvas    el <canvas> del escenario
     manifest  URL del manifest.json: { d: {n,w,h,bytes}, m: {...}, tramos: {1:[a,b]…}, fijos: {1:f…} }.
               Los fotogramas están junto al manifest: <carpeta>/d/f-000.webp y <carpeta>/m/f-000.webp
               (d = 16:9 en pantalla apaisada; m = 2:3 en vertical).
   NYWBanners.frame()   fotograma objetivo (en unidades de los tramos) para el scroll de ahora mismo
   NYWBanners.estado()  { modo, seq, manifest, n, frame, objetivo, dibujado, cargados, ... } (diagnóstico)

   Fotograma = tramo del banner que está bajo el centro del escenario, con una pausa corta cuando su texto queda
   centrado: el 01 arranca quieto en el fotograma 0 (el LCP) y el 04 termina quieto en el último.
   Carga: el fotograma 0 es la imagen LCP del HTML; tras `load` se piden el 0 y los fijos y luego los fotogramas
   en una ventana de ±24 fotogramas de referencia (proporcional en m) alrededor del actual (el más cercano primero); los de fuera se sueltan (el caché HTTP
   guarda los bytes): así solo hay unas 70 imágenes retenidas y decodificadas en d (unas 40 en m), no 216 (memoria en móviles). Mientras falta el fotograma exacto se dibuja el más cercano ya cargado, y si no
   hay ninguno se ve la imagen LCP: el escenario nunca queda en blanco. Con reduced motion no se pide nada: cada
   banner lleva su fotograma fijo en el HTML (el JS solo mantiene el header claro).
   También mantiene la variante clara del header (.is-claro) mientras los banners (crema) están bajo él.
   En vertical (m) el texto de cada banner va sticky en la mitad de abajo (home.css) y aquí se funde al entrar y al
   salir, uno tras otro: la acción (arriba en el fotograma m) nunca queda tapada por un texto que sube. */
(function () {
  'use strict';

  const ANCHO = '(min-width: 48rem) and (min-aspect-ratio: 1/1)'; // la misma query de los <picture>/preloads del HTML; todo lo demás (m) es su complemento exacto (`not all and ...`)
  const POOL = 6; // peticiones de fotogramas a la vez
  // En fotogramas de referencia (d); empezar() los pasa a la secuencia activa (m puede tener menos fotogramas).
  const VENTANA = 24; // fotogramas retenidos a cada lado del objetivo (más el 0 y los fijos): acota la memoria decodificada
  const SUELTA = VENTANA + 8; // se sueltan los de más allá (histéresis: sin idas y vueltas al borde)
  const PAUSA = [0.4, 0.6]; // tramo del banner (0-1) en el que el texto está centrado: el fotograma casi no se mueve
  const PAUSA_P = [0.47, 0.53];
  const FUNDIDO = 0.18; // en vertical: fracción de la pantalla de scroll en la que el texto de un banner se funde
  const ALTO_FUNDIDO = '(min-height: 30rem)'; // como en home.css: en pantallas más bajas (móvil apaisado) el texto no va sticky
  const HUECO = 0.2; // en vertical: el texto del banner siguiente empieza a aparecer cuando su borde sube este tanto

  const S = {
    seccion: null, canvas: null, ctx: null, escenario: null, lcp: null, header: null,
    url: '', base: '', M: null, modo: 'inicio',
    seq: 'd', n: 0, gen: 0, frames: [], est: [], vuelo: 0, cargaLista: false,
    objetivo: 0, dibujado: -1, prot: new Set(), max: 0, fallos: [], reintentos: new Map(), imgs: [], pos: [0.5, 0.5], geo: null, raf: 0, cw: 0, ch: 0,
  };

  const NYWBanners = { init, frame, estado };
  window.NYWBanners = NYWBanners;

  const pad3 = (i) => String(i).padStart(3, '0');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function init(o) {
    S.seccion = o.seccion;
    S.canvas = o.canvas;
    S.escenario = S.seccion.querySelector('.banners__escenario');
    S.lcp = S.seccion.querySelector('.banners__lcp');
    S.header = document.getElementById('site-header');
    S.url = new URL(o.manifest, document.baseURI).href;
    S.base = S.url.slice(0, S.url.lastIndexOf('/') + 1);
    const reducido = document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;

    medir();
    addEventListener('scroll', pedir, { passive: true });
    addEventListener('focusin', () => { if (S.modo !== 'fijos') fundir(); pedir(); }); // ya, sin esperar al rAF: el foco nunca queda un fotograma en un texto fundido
    addEventListener('focusout', pedir);
    addEventListener('resize', () => { medir(); pedir(); });
    if (window.ResizeObserver) new ResizeObserver(() => { medir(); pedir(); }).observe(S.seccion);
    S.ctx = !reducido && S.canvas ? S.canvas.getContext('2d') : null;
    if (reducido || !S.ctx) { S.modo = 'fijos'; tick(); return; }
    S.modo = 'animado';

    const mq = matchMedia(ANCHO);
    S.seq = mq.matches ? 'd' : 'm';
    mq.addEventListener('change', (e) => { cambiarSeq(e.matches ? 'd' : 'm'); });
    addEventListener('online', () => { // vuelve la red: los fallidos se pueden pedir ya (y la espera vuelve a empezar)
      S.reintentos.forEach((id) => clearTimeout(id));
      S.reintentos.clear();
      for (let i = 0; i < S.est.length; i++) if (S.est[i] === 3) { S.est[i] = 0; S.fallos[i] = 0; }
      pedir(); bombear();
    });
    fetch(S.url).then((r) => (r.ok ? r.json() : Promise.reject(new Error('manifest ' + r.status)))).then((M) => {
      S.M = M;
      empezar();
    }).catch(() => { S.modo = 'sin-manifest'; });
    tick();
  }

  /* ---- Geometría (en coordenadas del documento) ---- */
  function medir() {
    const sy = window.scrollY;
    const bs = [...S.seccion.querySelectorAll('.banner')].map((b) => {
      const r = b.getBoundingClientRect();
      return { top: r.top + sy, h: r.height };
    });
    const sr = S.seccion.getBoundingClientRect();
    const est = S.escenario ? getComputedStyle(S.escenario) : null;
    S.textos = [...S.seccion.querySelectorAll('.banner')].map((b) => b.querySelector('.banner__texto'));
    S.vertical = !matchMedia(ANCHO).matches && matchMedia(ALTO_FUNDIDO).matches;
    S.geo = {
      banners: bs,
      fin: sr.bottom + sy,
      top: est ? parseFloat(est.top) || 0 : 0, // el `top` del sticky: el alto del header
      alto: S.escenario ? S.escenario.clientHeight : 0,
      hh: S.header ? S.header.offsetHeight : 0,
    };
    if (S.modo === 'animado' || S.modo === 'sin-manifest') ajustarLienzo();
  }

  function ajustarLienzo() {
    if (!S.canvas || !S.escenario) return;
    const k = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(S.escenario.clientWidth * k);
    const h = Math.round(S.escenario.clientHeight * k);
    const p = (getComputedStyle(S.lcp).objectPosition || '50% 50%').split(' ').map((v) => parseFloat(v) / 100);
    S.pos = [Number.isFinite(p[0]) ? p[0] : 0.5, Number.isFinite(p[1]) ? p[1] : 0.5];
    if (w && h && (w !== S.cw || h !== S.ch)) {
      S.cw = S.canvas.width = w;
      S.ch = S.canvas.height = h; // cambiar el tamaño borra el lienzo
      S.dibujado = -1;
    }
  }

  /* ---- Fotograma según el scroll ---- */
  // Progreso (0-1) dentro del tramo de cada banner a partir de u (0-1: dónde está el centro del escenario en él).
  function progreso(k, u) {
    if (k === 0) return u <= PAUSA[1] ? 0 : (u - PAUSA[1]) / (1 - PAUSA[1]); // el 01 arranca en el fotograma 0
    if (k === 3) return u >= PAUSA[0] ? 1 : u / PAUSA[0]; // el 04 termina en el último
    if (u <= PAUSA[0]) return (u / PAUSA[0]) * PAUSA_P[0];
    if (u <= PAUSA[1]) return PAUSA_P[0] + ((u - PAUSA[0]) / (PAUSA[1] - PAUSA[0])) * (PAUSA_P[1] - PAUSA_P[0]);
    return PAUSA_P[1] + ((u - PAUSA[1]) / (1 - PAUSA[1])) * (1 - PAUSA_P[1]);
  }

  function calcular() {
    const G = S.geo;
    const tramos = S.M && S.M.tramos;
    if (!tramos || !G.banners.length) return 0;
    const pos = window.scrollY + G.top + G.alto / 2; // el centro del escenario
    let k = G.banners.length - 1;
    for (let i = 0; i < G.banners.length; i++) {
      if (pos < G.banners[i].top + G.banners[i].h) { k = i; break; }
    }
    const b = G.banners[k];
    const u = clamp((pos - b.top) / b.h, 0, 1);
    const [a, z] = tramos[String(k + 1)];
    return Math.round(a + progreso(k, u) * (z - a));
  }

  function frame() {
    return S.M ? calcular() : 0;
  }

  // El fotograma de la secuencia activa que corresponde a un fotograma "de referencia" (los tramos son de d).
  function aSeq(f) {
    const ref = S.M ? S.M.d.n : S.n;
    return ref > 1 && S.n !== ref ? Math.round((f * (S.n - 1)) / (ref - 1)) : f;
  }

  /* ---- rAF ---- */
  function pedir() {
    if (!S.raf) S.raf = requestAnimationFrame(tick);
  }

  function tick() {
    S.raf = 0;
    const G = S.geo;
    if (S.header) {
      const claro = window.scrollY + G.hh < G.fin; // los banners (crema) siguen bajo el header
      if (S.header.classList.contains('is-claro') !== claro) S.header.classList.toggle('is-claro', claro);
    }
    if (S.modo !== 'fijos') fundir();
    if (!S.n) return;
    S.objetivo = clamp(aSeq(calcular()), 0, S.n - 1);
    if (recortar()) bombear();
    asegurar();
    dibujar();
  }

  // En vertical: opacidad del texto de cada banner según dónde están sus bordes (geometría en caché, sin layout).
  // La referencia es el borde de abajo del escenario (100svh), no innerHeight: en iOS/Android la barra del navegador
  // que se esconde agranda innerHeight y el texto quedaba medio fundido justo en reposo.
  function fundir() {
    const G = S.geo, sy = window.scrollY, ref = G.top + G.alto, f = FUNDIDO * G.alto, ult = G.banners.length - 1;
    // Con el foco del teclado en un texto cuyo banner está sobre el escenario, ese texto se ve entero y los demás no:
    // el foco nunca queda en un texto fundido y nunca hay dos textos a la vez.
    const foco = document.activeElement;
    let iFoco = -1;
    if (S.vertical && foco && foco !== document.body) {
      iFoco = S.textos.findIndex((t, i) => {
        if (!t || !t.contains(foco)) return false;
        const arriba = G.banners[i].top - sy;
        return arriba < ref && arriba + G.banners[i].h > G.top;
      });
    }
    G.banners.forEach((b, i) => {
      const t = S.textos[i];
      if (!t) return;
      let o = 1;
      if (S.vertical) {
        const arriba = b.top - sy, abajo = arriba + b.h;
        const entra = i === 0 ? 1 : clamp((ref - arriba - HUECO * G.alto) / f, 0, 1);
        const sale = i === ult ? 1 : clamp(1 - (ref - abajo) / f, 0, 1); // el 04 se va con el escenario
        o = iFoco < 0 ? Math.min(entra, sale) : i === iFoco ? 1 : 0;
      }
      const v = o >= 1 ? '' : o.toFixed(3);
      if (t.style.opacity !== v) {
        t.style.opacity = v;
        t.classList.toggle('is-oculto', o < 0.05);
      }
    });
  }

  /* ---- Carga ---- */
  function empezar() {
    S.n = S.M[S.seq].n;
    S.frames = new Array(S.n);
    S.est = new Array(S.n).fill(0); // 0 sin pedir (o soltado), 1 en vuelo, 2 cargado, 3 falló
    S.fallos = new Array(S.n).fill(0);
    S.imgs = new Array(S.n).fill(null); // las imágenes en vuelo (para cancelarlas)
    S.max = 0;
    S.ventana = Math.max(4, aSeq(VENTANA));
    S.suelta = Math.max(S.ventana + 2, aSeq(SUELTA));
    S.prot = new Set([0, S.n - 1, ...Object.values(S.M.fijos).map(aSeq)]);
    S.vuelo = 0;
    S.dibujado = -1;
    const gen = S.gen;
    if (document.readyState === 'complete') S.cargaLista = true;
    else addEventListener('load', () => { if (gen === S.gen) { S.cargaLista = true; bombear(); } }, { once: true });
    medir();
    tick();
  }

  function cambiarSeq(seq) {
    if (S.modo !== 'animado' || seq === S.seq) return;
    S.seq = seq;
    for (let i = 0; i < S.imgs.length; i++) { // las peticiones en vuelo de la secuencia anterior no siguen ocupando conexiones
      const img = S.imgs[i];
      if (img) { img.onload = img.onerror = null; img.removeAttribute('src'); }
    }
    S.gen++; // las respuestas de la secuencia anterior se ignoran
    S.n = 0;
    if (S.ctx) S.ctx.clearRect(0, 0, S.canvas.width, S.canvas.height); // se ve la imagen LCP (la del nuevo encuadre) hasta que llegue el fotograma
    S.cw = S.ch = 0;
    if (S.M) empezar();
    medir();
    pedir();
  }

  function url(i) { return S.base + S.seq + '/f-' + pad3(i) + '.webp'; }

  function pedirImg(i) {
    const gen = S.gen;
    const img = new Image();
    S.est[i] = 1;
    S.imgs[i] = img;
    S.vuelo++;
    // Se da por cargado cuando ya está decodificado: Safari no pinta en el canvas una imagen `decoding=async` aún sin
    // decodificar (drawImage no dibuja nada), y el fotograma quedaba marcado como dibujado con el lienzo vacío o con
    // el anterior. Así además la decodificación no cae en el hilo principal al dibujar.
    img.onload = () => {
      if (gen !== S.gen || S.imgs[i] !== img) return;
      (img.decode ? img.decode() : Promise.resolve()).catch(() => {}).then(() => listo());
    };
    const listo = () => {
      if (gen !== S.gen || S.imgs[i] !== img) return; // cancelada mientras se decodificaba (recortar / cambiarSeq)
      S.vuelo--; S.imgs[i] = null;
      if (!S.prot.has(i) && Math.abs(i - S.objetivo) > S.suelta) { S.est[i] = 0; img.onload = img.onerror = null; } // llegó tarde: ya no hace falta
      else { S.est[i] = 2; S.frames[i] = img; S.max = Math.max(S.max, retenidos()); }
      pedir(); bombear();
    };
    img.onerror = () => {
      if (gen !== S.gen) return;
      S.vuelo--; S.imgs[i] = null;
      // Reintento con espera creciente (1,5 s, 6 s, 24 s, luego cada 30 s): una red que se cae un rato no deja el
      // fotograma perdido el resto de la visita. Al volver, solo se pide si sigue dentro de la ventana.
      S.est[i] = 3;
      const espera = Math.min(30000, 1500 * Math.pow(4, S.fallos[i]++));
      S.reintentos.set(i, setTimeout(() => {
        S.reintentos.delete(i);
        if (gen === S.gen && S.est[i] === 3) { S.est[i] = 0; pedir(); bombear(); }
      }, espera));
      bombear();
    };
    img.src = url(i);
  }

  function retenidos() {
    let c = 0;
    for (let i = 0; i < S.n; i++) if (S.frames[i]) c++;
    return c;
  }

  // Suelta los fotogramas lejos del objetivo (menos el 0, el último y los fijos) y cancela las peticiones en vuelo
  // que ya quedaron fuera de la ventana: así no ocupan el POOL tras un salto largo. Devuelve si liberó plazas.
  function recortar() {
    let libre = false;
    for (let i = 0; i < S.n; i++) {
      if (S.prot.has(i) || Math.abs(i - S.objetivo) <= S.suelta) continue;
      if (S.est[i] === 2) {
        const img = S.frames[i];
        S.frames[i] = null;
        S.est[i] = 0;
        if (img) { img.onload = img.onerror = null; img.src = ''; }
      } else if (S.est[i] === 1) {
        const img = S.imgs[i];
        S.imgs[i] = null;
        S.est[i] = 0;
        S.vuelo--;
        libre = true;
        if (img) { img.onload = img.onerror = null; img.removeAttribute('src'); }
      }
    }
    return libre;
  }

  // Antes de `load` solo el fotograma que hace falta (si no es el 0: una carga a mitad de página, con #hash o
  // scroll restaurado); después, el que hace falta primero y el resto por cercanía.
  function asegurar() {
    if (S.est[S.objetivo] === 0 && (S.cargaLista || S.objetivo !== 0)) {
      if (S.cargaLista) bombear();
      else if (S.vuelo < 2) pedirImg(S.objetivo); // sin pasar por el POOL, pero sin amontonar peticiones mientras la página sigue cargando
    }
  }

  function siguiente() {
    let mejor = -1, md = Infinity;
    for (let i = 0; i < S.n; i++) {
      if (S.est[i] !== 0) continue;
      const d = Math.abs(i - S.objetivo);
      if (!S.prot.has(i) && d > S.ventana) continue;
      const clave = S.prot.has(i) && d > S.ventana ? 1000 + i : d; // dentro de la ventana, el más cercano; los fijos de fuera, después
      if (clave < md) { md = clave; mejor = i; }
    }
    return mejor;
  }

  function bombear() {
    if (!S.cargaLista) return;
    while (S.vuelo < POOL) {
      // El fotograma exacto, si falta, va primero.
      const i = S.est[S.objetivo] === 0 ? S.objetivo : siguiente();
      if (i < 0) break;
      pedirImg(i);
    }
  }

  /* ---- Dibujo ---- */
  function masCercano(f) {
    if (S.est[f] === 2) return f;
    for (let d = 1; d < S.n; d++) {
      if (f - d >= 0 && S.est[f - d] === 2) return f - d;
      if (f + d < S.n && S.est[f + d] === 2) return f + d;
    }
    return -1;
  }

  function dibujar() {
    if (!S.ctx) return;
    const i = masCercano(S.objetivo);
    if (i < 0 || i === S.dibujado) return;
    // Solo se repinta con un fotograma más cercano al objetivo que el que ya está en el canvas: tras un salto largo
    // no se salta a uno lejano (el 0, un fijo) y se mantiene lo pintado hasta que llegue uno mejor.
    if (S.dibujado >= 0 && Math.abs(i - S.objetivo) >= Math.abs(S.dibujado - S.objetivo)) return;
    const img = S.frames[i];
    const cw = S.canvas.width, ch = S.canvas.height;
    const esc = Math.max(cw / img.naturalWidth, ch / img.naturalHeight); // cover, igual que el object-fit de la imagen LCP
    const w = img.naturalWidth * esc, h = img.naturalHeight * esc;
    const limpio = S.dibujado < 0;
    S.ctx.drawImage(img, (cw - w) * S.pos[0], (ch - h) * S.pos[1], w, h);
    // Safari, en los primeros instantes de la página, a veces no pinta nada con el fotograma 0 (el mismo archivo que la
    // imagen LCP, que aún está procesando): el fotograma quedaba "dibujado" con el lienzo vacío. Sobre un lienzo
    // recién limpio se comprueba un píxel (una lectura solo tras limpiar) y, si no pintó, se reintenta en el próximo rAF;
    // mientras, se ve la imagen LCP bajo el lienzo transparente.
    if (limpio && S.ctx.getImageData(cw >> 1, ch >> 1, 1, 1).data[3] === 0) { pedir(); return; }
    S.dibujado = i;
  }

  function estado() {
    return {
      modo: S.modo, seq: S.seq, manifest: S.url, n: S.n,
      frame: frame(), objetivo: S.objetivo, dibujado: S.dibujado,
      cargados: S.est.filter((v) => v === 2).length, retenidos: retenidos(), maxRetenidos: S.max, limite: 2 * S.suelta + 1 + S.prot.size, enVuelo: S.vuelo,
      manifestListo: !!S.M,
    };
  }
})();
