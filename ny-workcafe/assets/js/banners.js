/* NY Workcafe: la animación de la home (un Latte Frío que se prepara) avanza con el scroll tras tres banners
   y termina con el vaso posado al final del banner 03.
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

   Fotograma = tramo del banner que está bajo el centro del escenario, con una pausa corta en su reposo (el banner
   centrado en el escenario, acotado al recorrido: el 01 arranca quieto en el fotograma 0, el LCP; el 03, el último, reposa a
   mitad de su tramo, con el título legible, y el vaso se posa en los ATERRIZA escenarios siguientes: el último fotograma
   llega justo cuando se suelta el escenario). El 02 mide 0,7 escenarios y el 03 0,85 más el aterrizaje (home.css), y
   desde el scroll corto (2026-12-23) cada uno sube sobre el anterior (--bn-solapa-*): los reposos quedan a ~0,4
   escenarios. Con banners solapados, la frontera entre dos tramos es la mitad del solape (zonas()).
   La secuencia tiene fondo transparente: cada fotograma se pinta sobre el lienzo limpio, y con un fotograma ya pintado
   la imagen LCP se esconde (.is-pintado en el escenario) para no verse debajo.
   Carga: el fotograma 0 es la imagen LCP del HTML; tras `load` se piden el 0 y los fijos y luego los fotogramas
   en una ventana alrededor del actual, más larga hacia donde va el scroll: 48 fotogramas de referencia adelante y 8
   atrás (proporcional en m; antes ±24: con el scroll corto la animación pide el doble de fotogramas por px y la
   ventana de adelante se dobló para mirar igual de lejos en px), el más cercano primero; los de fuera se sueltan (el
   caché HTTP guarda los bytes): así solo hay unas 80 imágenes retenidas y decodificadas en d (unas 45 en m), no 162
   (memoria en móviles). Mientras falta el fotograma exacto se dibuja el más cercano ya cargado (de los de atrás, si
   hay uno en la ventana: el vaso no se adelanta al scroll), y si no hay ninguno se ve la imagen LCP: el escenario nunca
   queda en blanco. Con reduced motion no se pide nada: cada
   banner lleva su fotograma fijo en el HTML (el JS solo mantiene el header claro).
   También mantiene la variante clara del header (.is-claro) mientras los banners (crema) están bajo él.
   Capas (capas()): según la distancia de cada banner a su reposo, el título Didone (con su velo) se funde y se
   desplaza un poco (va algo más lento que el scroll), y el texto pequeño aparece al llegar
   y se va enseguida al pasar (uno tras otro: nunca dos a la vez, nunca sobre la acción del fotograma m, arriba).
   Fotos de Nueva York (fotos*): detrás de todo, un segundo canvas sticky (.banners__ciudad, mismo alto que el escenario)
   pinta la foto de cada banner (los archivos se leen de su <picture class="banner__foto">, que con movimiento no se
   pide: su <source> pasa a un GIF vacío). Se piden tras `load` (la del banner a la vista primero, de una en una) y el
   tamaño según el canvas; entran con un fundido, se funden entre sí entre dos reposos y hacen un zoom lento con el
   scroll (Ken Burns), con los bordes de arriba y abajo fundidos en el crema. Son sepia con negros: la legibilidad la da
   un velo crema local detrás de cada título (velo(): un degradado por líneas, más denso detrás de la caramelo) y del
   texto pequeño (CSS). Un canvas no es candidato a LCP: una foto
   a pantalla completa (<img> o background) le ganaba al fotograma 0. Con reduced motion no hay canvas: cada banner
   muestra su foto quieta (CSS). */
(function () {
  'use strict';

  const ANCHO = '(min-width: 48rem) and (min-aspect-ratio: 1/1)'; // la misma query de los <picture>/preloads del HTML; todo lo demás (m) es su complemento exacto (`not all and ...`)
  const POOL = 6; // peticiones de fotogramas a la vez
  // En fotogramas de referencia (d); empezar() los pasa a la secuencia activa (m puede tener menos fotogramas).
  // Fotogramas que se piden hacia donde va el scroll (adelante) y hacia atrás (más el 0 y los fijos): acotan la memoria
  // decodificada. Se sueltan los de más allá de la ventana + HOLGURA (histéresis: sin idas y vueltas al borde).
  const VENTANA = 48, VENTANA_ATRAS = 8, HOLGURA = 8;
  const PAUSA = 0.05; // media pausa alrededor del reposo, en fracción del alto del banner: el fotograma casi no se mueve (0,1 con los reposos a 0,7-0,85 escenarios)
  const PAUSA_P = 0.03; // lo que avanza el tramo (0-1) en media pausa (el 01, nada)
  // El último banner (03) reposa a mitad de su tramo (el vaso aún no tapa el título) y el vaso se posa en los últimos
  // ATERRIZA escenarios antes de soltarse el escenario (el mismo --bn-aterriza de home.css, el relleno de abajo del 03).
  const ATERRIZA = 0.18; // 0,35 antes del scroll corto
  // Velo del título (::before del h1): un bloque crema casi uniforme detrás de todo el título, con esta opacidad detrás
  // de las líneas de tinta y de la caramelo, calculada contra la sombra más oscura de las fotos (home.css); fundidos de
  // FUNDE_VELO em fuera del bloque. Antes 0,5 / 0,9 por línea: se veían franjas y la foto competía con las letras
  // (dueño, 2026-12-12: "intenta que todo se lea mejor y sea claro").
  const VELO_TINTA = 0.84, VELO_ACENTO = 0.94, FUNDE_VELO = 0.55, VELO_SOBRA = 0.8; // VELO_SOBRA: el inset vertical del ::before (em, home.css): cabe el fundido entero
  const VELO_LADO = 0.35; // em de velo entero a la derecha del renglón más largo (luego el fundido de la máscara, 1 em)
  const VELO_TILDE = 0.2; // em de la línea: el tramo plano sube sobre la caja (line-height 0,9) y cubre las tildes (É, Ú)
  const ALTO_FUNDIDO = '(min-height: 30rem)'; // en pantallas más bajas (móvil apaisado) nada se funde ni se desplaza
  // Distancia al reposo d = (scrollY - reposo) / alto del escenario: < 0 el banner aún sube hacia su reposo, > 0 ya pasó.
  const TEXTO_ENTRA = [-0.2, -0.05]; // el texto pequeño aparece cuando su banner ya casi llega (más pronto, en vertical, pasaba bajo el grupo flotante)...
  // El último (03) acaba al pie del escenario y su texto va al pie: aparece ya en el reposo (en vertical queda a ~29 px
  // del grupo flotante: a media opacidad, 0,03 escenarios antes del reposo, aún no lo pisa; con -0,08 lo pisaba).
  const TEXTO_ENTRA_ULT = [-0.05, -0.01];
  const TEXTO_SALE = [0.04, 0.14]; // ...y se va enseguida al pasar: nunca sube sobre la acción ni coincide con el siguiente
  // El título entero cerca del reposo, invisible desde 0,2 escenarios (antes [0,22, 0,46], con los reposos a 0,7-0,85:
  // con el scroll corto están a ~0,4 y el título que se va ya no está cuando llega el siguiente).
  const TITULO = [0.1, 0.2];
  // En 16:9 el vaso del tramo 2 y su cuerda pasan por el centro (x 0,35-0,8 del escenario) a la altura de la segunda
  // línea del título del 02, y tapaban "SIN PRISA." (dueño, 2026-12-12: "que se pueda leer bien … café con leche, sin
  // prisa"). Sin volver a renderizar: el canvas del escenario se desplaza a la derecha DESPLAZA_02 de su ancho alrededor
  // del reposo del 02 (entero en su pausa, suave desde el reposo del 01 y de vuelta a 0 en el del 03, así los reposos
  // 01 y 03 no cambian). Fondo transparente: lo que sale por la derecha se recorta y a la izquierda no queda nada.
  const DESPLAZA_02 = 0.24;
  const LENTO_T = 0.12; // el título va un 12 % más lento que el scroll
  const SONDA_MAX = 4; // rAF que se reintenta un primer dibujo que no pintó antes de darlo por bueno
  // Las fotos de fondo.
  const FOTO_RES = 1.5; // densidad máxima del canvas de las fotos (son suaves: más no se nota y pesa)
  const FOTO_ZOOM = 0.06; // el zoom lento de cada foto entre el reposo anterior y el siguiente (de 1 a 1,06)
  const FOTO_FUNDE = [0.3, 0.7]; // el fundido entre dos fotos, en fracción del camino entre sus reposos
  const FOTO_ENTRA = 700; // ms del fundido de entrada cuando llega una foto
  const FOTO_BORDE = { d: [0.06, 0.24], m: [0.05, 0.42] }; // alto (fracción del canvas) del fundido en el crema arriba y abajo; en vertical el texto pequeño ocupa la parte de abajo (bajo su velo) y por debajo de un banner corto no debe asomar el borde de la foto

  const S = {
    seccion: null, canvas: null, ctx: null, escenario: null, lcp: null, header: null,
    url: '', base: '', M: null, modo: 'inicio',
    seq: 'd', n: 0, gen: 0, frames: [], est: [], vuelo: 0, cargaLista: false,
    objetivo: 0, dir: 1, dibujado: -1, prot: new Set(), max: 0, fallos: [], reintentos: new Map(), imgs: [], pos: [0.5, 0.5], geo: null, raf: 0, cw: 0, ch: 0,
    textos: [], titulos: [], fundible: false, focoT: -1e9, lcpVisto: false, sondaCtx: null, sondaIntentos: 0, sondasRendidas: 0,
  };

  // Fotos: el canvas, una entrada por banner ({ d, m: [[ancho, url]…], ar, pos, velo, img, url, t0 }), su tamaño en
  // píxeles y la clave del último pintado (no se repinta si nada cambió).
  const F = { canvas: null, ctx: null, fotos: [], cw: 0, ch: 0, crema: '#f1e2d0', cremaRgb: '241, 226, 208', listo: false, clave: '', pintado: [] };

  const NYWBanners = { init, frame, estado };
  window.NYWBanners = NYWBanners;

  const pad3 = (i) => String(i).padStart(3, '0');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rampa = (x, a, b) => clamp((x - a) / (b - a), 0, 1);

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
    addEventListener('focusin', () => { S.focoT = performance.now(); if (S.modo !== 'fijos') capas(); pedir(); }); // ya, sin esperar al rAF: el foco nunca queda un fotograma en un texto fundido
    addEventListener('focusout', pedir);
    addEventListener('resize', () => { medir(); pedir(); });
    if (window.ResizeObserver) new ResizeObserver(() => { medir(); pedir(); }).observe(S.seccion);
    // Llega la Didone: los velos de los títulos se vuelven a medir (un respaldo sin ajustar, p. ej. en Android, puede
    // cambiar renglones sin cambiar el alto de la sección; revisión final M-2). ready puede estar ya resuelta si la
    // fuente aún no empezó a cargar: también cada loadingdone.
    if (document.fonts) {
      const remedir = () => { medir(); pedir(); };
      if (document.fonts.ready) document.fonts.ready.then(remedir);
      if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', remedir);
    }
    // La imagen LCP no se esconde (.is-pintado) hasta que se haya pintado al menos una vez: si el canvas dibujaba el
    // fotograma 0 en el mismo cuadro en que la imagen terminaba de cargar, nunca llegaba a pintarse y el LCP pasaba a
    // ser el título (se vio con la máquina cargada).
    const visto = () => requestAnimationFrame(() => requestAnimationFrame(() => { S.lcpVisto = true; pedir(); }));
    if (!S.lcp || S.lcp.complete) visto();
    else { S.lcp.addEventListener('load', visto, { once: true }); S.lcp.addEventListener('error', visto, { once: true }); }
    S.ctx = !reducido && S.canvas ? S.canvas.getContext('2d') : null;
    if (reducido || !S.ctx) { S.modo = 'fijos'; tick(); return; }
    S.modo = 'animado';

    const mq = matchMedia(ANCHO);
    S.seq = mq.matches ? 'd' : 'm';
    iniciarFotos();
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
    const els = [...S.seccion.querySelectorAll('.banner')];
    S.textos = els.map((b) => b.querySelector('.banner__texto'));
    S.titulos = els.map((b) => [...b.querySelectorAll('.banner__titulo > *')]); // cada línea: el h1 no es un contexto de apilamiento
    S.fundible = matchMedia(ALTO_FUNDIDO).matches;
    const top = est ? parseFloat(est.top) || 0 : 0; // el `top` del sticky: el alto del header
    const alto = S.escenario ? S.escenario.clientHeight : 0;
    // Reposo de cada banner (en scrollY): su centro en el centro del escenario, acotado al recorrido del sticky (así el
    // 01 reposa arriba del todo); el último, ATERRIZA escenarios antes de que se suelte (su contenido entero a la vista y
    // el vaso aún en el aire; se posa en ese último tramo).
    const desde = bs.length ? Math.max(0, bs[0].top - top) : 0;
    const hasta = Math.max(desde, sr.bottom + sy - top - alto);
    S.geo = {
      banners: bs,
      reposo: bs.map((b, i) => clamp(b.top + b.h / 2 - top - alto / 2, desde, i === bs.length - 1 ? Math.max(desde, hasta - ATERRIZA * alto) : hasta)),
      suelta: hasta + top + alto / 2, // donde se suelta el escenario, en la coordenada del centro del escenario
      fin: sr.bottom + sy,
      top,
      alto,
      hh: S.header ? S.header.offsetHeight : 0,
    };
    S.titulosH = els.map((b) => b.querySelector('.banner__titulo'));
    S.titulosH.forEach(velo);
    if (S.modo === 'animado' || S.modo === 'sin-manifest') { ajustarLienzo(); ajustarFotos(); }
  }

  // El velo crema del título: un bloque del alto de todas sus líneas y del ancho del renglón más largo (--bn-velo-w, más
  // VELO_LADO em; sin JS, todo el ancho del h1), con un degradado vertical medido en el diseño real (sin las
  // transformaciones de capas()): VELO_TINTA detrás de las líneas de tinta, VELO_ACENTO detrás de la caramelo (desde
  // VELO_TILDE em sobre su caja: las tildes asoman por encima con line-height 0,9; revisión final M-1), y fundidos de
  // FUNDE_VELO em por fuera (arriba de la primera, abajo de la última, y del paso de tinta a caramelo, del lado de la
  // tinta). Las líneas fuera del flujo (la coletilla en vertical, con su propio velo) no cuentan.
  function velo(h) {
    if (!h) return;
    const em = parseFloat(getComputedStyle(h).fontSize) || 16;
    const sobra = VELO_SOBRA * em, f = FUNDE_VELO * em;
    const els = [...h.children].filter((l) => getComputedStyle(l).position !== 'absolute' && l.offsetHeight > 0);
    const ls = els
      .map((l) => ({ a: l.offsetTop + sobra - VELO_TILDE * (parseFloat(getComputedStyle(l).fontSize) || em), z: l.offsetTop + l.offsetHeight + sobra, v: l.classList.contains('banner__acento') ? VELO_ACENTO : VELO_TINTA }));
    if (!ls.length || !h.offsetHeight) return;
    // Opacidad en y: la mayor de los trapecios de cada línea (su valor en la caja, con 1 px de margen por el redondeo de
    // offsetTop, y una rampa a 0 de f px por fuera). Así el paso de tinta a caramelo se funde sobre la línea de tinta y
    // la caja caramelo queda entera a VELO_ACENTO. Se muestrea en los quiebres y cada 6 px (los tramos planos, exactos).
    const alfa = (y) => Math.max(0, ...ls.map((l) => l.v * clamp(1 - Math.max(l.a - 1 - y, y - l.z - 1, 0) / f, 0, 1)));
    const ys = new Set();
    for (const l of ls) for (const y of [l.a - 1 - f, l.a - 1, l.z + 1, l.z + 1 + f]) ys.add(Math.round(y * 10) / 10);
    const y0 = Math.min(...ys), y1 = Math.max(...ys);
    for (let y = y0; y < y1; y += 6) ys.add(Math.round(y * 10) / 10);
    const paradas = [...ys].filter((y) => y >= 0).sort((x, w) => x - w).map((y) => `rgb(241 226 208 / ${alfa(y).toFixed(3)}) ${y}px`);
    if (paradas.length) h.style.setProperty('--bn-velo', `linear-gradient(to bottom, ${paradas.join(', ')})`);
    // Ancho: hasta el final del renglón más largo (los renglones de texto, no las cajas de bloque de las líneas).
    const x0 = h.getBoundingClientRect().left;
    let der = 0;
    for (const l of els) {
      const rg = document.createRange();
      rg.selectNodeContents(l);
      for (const r of rg.getClientRects()) if (r.width > 0) der = Math.max(der, r.right - x0);
    }
    if (der > 0) h.style.setProperty('--bn-velo-w', `${Math.round(der + VELO_LADO * em)}px`);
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
      vaciado();
    }
  }

  /* ---- Fotos de Nueva York (canvas .banners__ciudad, detrás de los títulos y sus velos) ---- */
  function iniciarFotos() {
    F.canvas = S.seccion.querySelector('.banners__ciudad');
    F.ctx = F.canvas ? F.canvas.getContext('2d') : null;
    if (!F.ctx) return;
    F.crema = getComputedStyle(S.seccion).getPropertyValue('--bn-fondo').trim() || F.crema;
    const hx = /^#([0-9a-f]{6})$/i.exec(F.crema);
    F.cremaRgb = hx ? [0, 2, 4].map((j) => parseInt(hx[1].slice(j, j + 2), 16)).join(', ') : '241, 226, 208';
    const lista = (el) => (el && el.getAttribute('srcset') || '').split(',')
      .map((x) => x.trim().split(/\s+/)).filter((x) => x[0])
      .map(([u, w]) => [parseInt(w, 10) || 0, new URL(u, document.baseURI).href])
      .sort((a, b) => a[0] - b[0]);
    const ar = (el) => (el && +el.getAttribute('width') && +el.getAttribute('height') ? +el.getAttribute('width') / +el.getAttribute('height') : 16 / 9);
    F.fotos = [...S.seccion.querySelectorAll('.banner')].map((b) => {
      const pic = b.querySelector('.banner__foto');
      const img = pic && pic.querySelector('img');
      if (!img) return null;
      const m = pic.querySelector('source[srcset]:not([srcset^="data:"])');
      return { pic, el: img, d: lista(img), m: lista(m), ar: { d: ar(img), m: ar(m) }, pos: [0.5, 0.5], velo: 0, img: null, url: '', t0: 0, cargando: false, esperando: false, fallos: 0 };
    });
    ajustarFotos();
    // Tras `load` (y dos cuadros): las fotos nunca compiten con el fotograma 0, el LCP.
    const empezar = () => requestAnimationFrame(() => requestAnimationFrame(() => { F.listo = true; cargarFotos(); }));
    if (document.readyState === 'complete') empezar();
    else addEventListener('load', empezar, { once: true });
    addEventListener('online', () => { F.fotos.forEach((f) => { if (f) f.fallos = 0; }); cargarFotos(); });
  }

  // Tamaño del canvas y, de la CSS, el encuadre (object-position) y el velo (--velo) de cada foto.
  function ajustarFotos() {
    if (!F.ctx) return;
    const k = Math.min(window.devicePixelRatio || 1, FOTO_RES);
    const w = Math.round(F.canvas.clientWidth * k), h = Math.round(F.canvas.clientHeight * k);
    for (const f of F.fotos) {
      if (!f) continue;
      const p = (getComputedStyle(f.el).objectPosition || '50% 50%').split(' ').map((v) => parseFloat(v) / 100);
      f.pos = [Number.isFinite(p[0]) ? p[0] : 0.5, Number.isFinite(p[1]) ? p[1] : 0.5];
      f.velo = clamp(parseFloat(getComputedStyle(f.pic).getPropertyValue('--velo')) || 0, 0, 1);
    }
    if (w && h && (w !== F.cw || h !== F.ch)) {
      F.cw = F.canvas.width = w;
      F.ch = F.canvas.height = h;
      F.clave = '';
      cargarFotos(); // un canvas más grande puede pedir un archivo mayor
    }
  }

  // El archivo para el canvas de ahora: el más pequeño que cubre el canvas con el zoom (con un 15 % de margen: son
  // suaves), o el mayor que haya. Uno mayor ya cargado vale (no se baja a uno menor).
  function elegirFoto(f) {
    const seq = S.seq === 'm' && f.m.length ? 'm' : 'd';
    const l = f[seq];
    if (!l.length) return '';
    const hace = Math.max(F.cw, F.ch * f.ar[seq]) * (1 + FOTO_ZOOM) * 0.85;
    const cargada = l.find(([, u]) => u === f.url);
    if (f.img && cargada && cargada[0] >= hace) return f.url;
    const e = l.find(([w]) => w >= hace) || l[l.length - 1];
    return e[1];
  }

  // De una en una: primero la del banner más cercano al scroll, luego las demás.
  function cargarFotos() {
    if (!F.listo || !F.ctx || !F.cw || F.fotos.some((f) => f && f.cargando)) return;
    const R = S.geo ? S.geo.reposo : [];
    const sy = window.scrollY;
    const orden = F.fotos.map((f, i) => i).sort((a, b) => Math.abs((R[a] || 0) - sy) - Math.abs((R[b] || 0) - sy));
    for (const i of orden) {
      const f = F.fotos[i];
      if (!f || f.esperando) continue;
      const url = elegirFoto(f);
      if (url && url !== f.url) { pedirFoto(f, url); return; }
    }
  }

  function pedirFoto(f, url) {
    const img = new Image();
    f.cargando = true;
    img.onload = () => {
      (img.decode ? img.decode() : Promise.resolve()).catch(() => {}).then(() => {
        f.cargando = false;
        if (!f.img) f.t0 = performance.now(); // la primera vez entra con un fundido; un cambio de archivo, directo
        f.img = img; f.url = url; f.fallos = 0;
        F.clave = '';
        pedir();
        cargarFotos();
      });
    };
    img.onerror = () => {
      f.cargando = false;
      f.esperando = true; // reintento con espera creciente, como los fotogramas
      setTimeout(() => { f.esperando = false; cargarFotos(); }, Math.min(30000, 1500 * Math.pow(4, f.fallos++)));
      cargarFotos();
    };
    img.src = url;
  }

  const suave = (t) => t * t * (3 - 2 * t);

  function pintarFotos() {
    if (!F.ctx || !F.cw || !S.geo) return;
    const R = S.geo.reposo, n = R.length, sy = window.scrollY, ahora = performance.now();
    if (!n) return;
    // Qué fotos y con qué peso: la del reposo anterior entera y, entre dos reposos, la siguiente encima con un fundido.
    let k = 0, t = 0;
    if (sy >= R[n - 1]) k = n - 1;
    else if (sy > R[0]) {
      while (k < n - 2 && sy >= R[k + 1]) k++;
      t = suave(rampa((sy - R[k]) / Math.max(1, R[k + 1] - R[k]), FOTO_FUNDE[0], FOTO_FUNDE[1]));
      if (t >= 1) { k++; t = 0; } // ya entera: la de debajo no se pinta
    }
    const paso = n > 1 ? (R[n - 1] - R[0]) / (n - 1) : 1;
    let animando = false;
    const capasF = [];
    for (const [i, w] of [[k, 1], [k + 1, t]]) {
      const f = F.fotos[i];
      if (!f || !f.img || w <= 0) continue;
      const entra = clamp((ahora - f.t0) / FOTO_ENTRA, 0, 1);
      if (entra < 1) animando = true;
      // Zoom lento: de 1 a 1 + FOTO_ZOOM entre el reposo anterior y el siguiente de esta foto.
      const a = i > 0 ? R[i - 1] : R[0] - paso, b = i < n - 1 ? R[i + 1] : R[n - 1] + paso;
      capasF.push([i, w * suave(entra), 1 + FOTO_ZOOM * clamp((sy - a) / Math.max(1, b - a), 0, 1)]);
    }
    if (animando) pedir();
    const clave = S.seq + F.cw + 'x' + F.ch + '|' + capasF.map((c) => c[0] + ':' + c[1].toFixed(3) + ':' + c[2].toFixed(4) + ':' + F.fotos[c[0]].url).join('|');
    if (clave === F.clave) return;
    F.clave = clave;
    const x = F.ctx, cw = F.cw, ch = F.ch;
    x.clearRect(0, 0, cw, ch);
    for (const [i, a, z] of capasF) {
      const f = F.fotos[i], img = f.img;
      const esc = Math.max(cw / img.naturalWidth, ch / img.naturalHeight) * z; // cover, con el zoom alrededor del encuadre
      const w = img.naturalWidth * esc, h = img.naturalHeight * esc;
      x.globalAlpha = a;
      x.drawImage(img, (cw - w) * f.pos[0], (ch - h) * f.pos[1], w, h);
      if (f.velo) { x.globalAlpha = a * f.velo; x.fillStyle = F.crema; x.fillRect(0, 0, cw, ch); }
    }
    x.globalAlpha = 1;
    F.pintado = capasF.map(([i, a, z]) => [i, +a.toFixed(3), +z.toFixed(4)]);
    if (!capasF.length) return;
    // Bordes fundidos en el crema: arriba (bajo el header claro) y abajo (el "suelo" donde se posa el vaso y la costura
    // con la intro cuando se suelta el escenario).
    // (de crema transparente a crema, con curva suave: un degradado desde 'transparent' = negro transparente pasaría por
    // grises)
    const borde = (y0, y1, sube) => {
      const g = x.createLinearGradient(0, y0, 0, y1);
      // Crema entero en el último 30 % del fundido: con la foto sepia (negros de verdad) un 80 % ya dejaba ver el borde.
      for (const u of [0, 0.2, 0.4, 0.55, 0.7, 1]) { const w = sube ? u : 1 - u; g.addColorStop(u, `rgba(${F.cremaRgb}, ${suave(Math.min(1, w / 0.7)).toFixed(3)})`); }
      return g;
    };
    const [fa, fb] = FOTO_BORDE[S.seq] || FOTO_BORDE.d;
    const arriba = ch * fa, abajo = ch * fb;
    x.fillStyle = borde(0, arriba, false); x.fillRect(0, 0, cw, arriba);
    x.fillStyle = borde(ch - abajo, ch, true); x.fillRect(0, ch - abajo, cw, abajo);
  }

  /* ---- Fotograma según el scroll ---- */
  // La zona de cada banner (en la coordenada del centro del escenario): del borde de arriba del banner al de abajo; si
  // un banner sube sobre el anterior (el scroll corto), la frontera entre los dos es la mitad del solape. El último
  // termina justo cuando se suelta el escenario (no al final del banner).
  function zonas() {
    const G = S.geo, bs = G.banners, ult = bs.length - 1;
    // Sin solape (el banner empieza donde acaba el anterior) la frontera es ese borde, como antes.
    const frontera = (k) => (bs[k].top + bs[k].h + Math.min(bs[k].top + bs[k].h, bs[k + 1].top)) / 2;
    return bs.map((b, k) => [k === 0 ? b.top : frontera(k - 1), k === ult ? Math.min(b.top + b.h, G.suelta) : frontera(k)]);
  }

  // Progreso (0-1) dentro del tramo del banner k con el centro del escenario en `pos` (coordenadas del documento): del
  // principio de su zona al reposo (menos media pausa) llega a p0, en la pausa casi no se mueve y del reposo al final de
  // su zona llega a 1. p0 = 0 en el 01 (arranca en el fotograma 0), 1 en el último banner (termina en el último fotograma), 0,5 en los demás.
  function progreso(k, pos, z) {
    const G = S.geo, b = G.banners[k];
    const R = G.reposo[k] + G.top + G.alto / 2; // el reposo, en la misma coordenada que pos
    const H = PAUSA * b.h;
    const p0 = k === 0 ? 0 : 0.5;
    const dp = k === 0 ? 0 : PAUSA_P;
    const [ini, fin] = z[k];
    if (pos < R - H) return rampa(pos, ini, Math.max(ini + 1, R - H)) * (p0 - dp);
    if (pos <= R + H) return p0 - dp + (H > 0 ? (pos - (R - H)) / (2 * H) : 0) * 2 * dp;
    return p0 + dp + rampa(pos, R + H, Math.max(R + H + 1, fin)) * (1 - p0 - dp);
  }

  function calcular() {
    const G = S.geo;
    const tramos = S.M && S.M.tramos;
    if (!tramos || !G.banners.length) return 0;
    const pos = window.scrollY + G.top + G.alto / 2; // el centro del escenario
    const zs = G.zonas || (G.zonas = zonas());
    let k = G.banners.length - 1;
    for (let i = 0; i < G.banners.length; i++) {
      if (pos < zs[i][1]) { k = i; break; }
    }
    const [a, z] = tramos[String(k + 1)];
    return Math.round(a + clamp(progreso(k, pos, zs), 0, 1) * (z - a));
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
    if (S.modo !== 'fijos') {
      capas();
      // Las capas ya tienen su opacidad: home.css deja de esconder el 02 y el 03 (que con el solape asoman en la
      // primera pantalla) mientras se esperaba al script.
      if (!S.seccion.classList.contains('is-capas')) S.seccion.classList.add('is-capas');
      pintarFotos();
    }
    if (!S.n) return;
    const obj = clamp(aSeq(calcular()), 0, S.n - 1);
    if (obj !== S.objetivo) S.dir = obj > S.objetivo ? 1 : -1; // hacia dónde va el scroll (la ventana mira más lejos hacia allí)
    if (obj === 0 || obj === S.n - 1) S.dir = obj === 0 ? 1 : -1; // en un extremo solo se puede ir hacia el otro
    S.objetivo = obj;
    if (recortar()) bombear();
    asegurar();
    dibujar();
    if (S.dibujado >= 0 && S.lcpVisto && S.escenario && !S.escenario.classList.contains('is-pintado')) S.escenario.classList.add('is-pintado');
  }

  // Fundido y desplazamiento de las capas de cada banner según su distancia al reposo (geometría en caché, sin layout).
  // La referencia es el escenario (100svh), no innerHeight: en iOS/Android la barra del navegador que se esconde
  // agranda innerHeight y el texto quedaba medio fundido justo en reposo.
  function capas() {
    const G = S.geo, sy = window.scrollY, A = G.alto || 1, ult = G.banners.length - 1;
    // Con el foco del teclado en un texto cuyo banner está sobre el escenario, ese texto se ve entero y los demás no:
    // el foco nunca queda en un texto fundido y nunca hay dos textos a la vez. Justo tras el focusin vale aunque el
    // banner aún no esté: WebKit desplaza al foco después del evento y el texto quedaba oculto (sin clics) un momento.
    // Solo el foco del teclado (:focus-visible): el que deja un clic de ratón (p. ej. en "Agregar") escondía el texto de
    // los demás banners al volver a ellos.
    const foco = document.activeElement;
    let iFoco = -1;
    if (S.fundible && foco && foco !== document.body && deTeclado(foco)) {
      const reciente = performance.now() - S.focoT < 800;
      iFoco = S.textos.findIndex((t, i) => {
        if (!t || !t.contains(foco)) return false;
        const arriba = G.banners[i].top - sy;
        return reciente || (arriba < G.top + A && arriba + G.banners[i].h > G.top);
      });
    }
    G.banners.forEach((b, i) => {
      let d = (sy - G.reposo[i]) / A;
      if (i === 0) d = Math.max(0, d); // el 01 no tiene "antes"; el último se funde al pasar su reposo, mientras el vaso se posa
      let oT = 1, oL = 1, yL = 0;
      if (S.fundible) {
        const entra = i === ult ? TEXTO_ENTRA_ULT : TEXTO_ENTRA;
        oT = d < 0 ? rampa(d, entra[0], entra[1]) : 1 - rampa(d, TEXTO_SALE[0], TEXTO_SALE[1]);
        if (iFoco >= 0) oT = i === iFoco ? 1 : 0;
        oL = 1 - rampa(Math.abs(d), TITULO[0], TITULO[1]);
        yL = Math.round(d * LENTO_T * A);
      }
      poner(S.textos[i], oT);
      if (S.textos[i]) S.textos[i].classList.toggle('is-oculto', oT < 0.05);
      S.titulos[i].forEach((l) => poner(l, oL, yL));
      const h = S.titulosH && S.titulosH[i]; // su velo, con ellas
      if (h) {
        const o = oL >= 1 ? '' : oL.toFixed(3), y = yL ? yL + 'px' : '';
        if (h.style.getPropertyValue('--bn-o') !== o) { if (o) h.style.setProperty('--bn-o', o); else h.style.removeProperty('--bn-o'); }
        if (h.style.getPropertyValue('--bn-y') !== y) { if (y) h.style.setProperty('--bn-y', y); else h.style.removeProperty('--bn-y'); }
      }
    });
    desplazar(sy, A);
  }

  // El desplazamiento del escenario alrededor del reposo del 02 (solo en d; ver DESPLAZA_02). Un transform del canvas:
  // no repinta el fotograma ni mueve el diseño.
  function desplazar(sy, A) {
    if (!S.canvas) return;
    const R = S.geo.reposo;
    let dx = 0;
    if (S.seq === 'd' && R.length >= 3 && S.escenario) {
      const h = PAUSA * A; // la pausa del reposo, entera
      const t = sy <= R[1] ? rampa(sy, R[0], R[1] - h) : 1 - rampa(sy, R[1] + h, R[2]);
      dx = Math.round(DESPLAZA_02 * suave(t) * S.escenario.clientWidth);
    }
    S.dx = dx;
    const v = dx ? `translate3d(${dx}px, 0, 0)` : '';
    if (S.canvas.style.transform !== v) S.canvas.style.transform = v;
  }

  function deTeclado(el) {
    try { return el.matches(':focus-visible'); } catch (e) { return true; } // sin :focus-visible, como antes
  }

  function poner(el, o, y) {
    if (!el) return;
    const v = o >= 1 ? '' : o.toFixed(3);
    if (el.style.opacity !== v) el.style.opacity = v;
    if (y === undefined) return;
    const t = y ? `translate3d(0, ${y}px, 0)` : '';
    if (el.style.transform !== t) el.style.transform = t;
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
    S.atras = Math.max(2, aSeq(VENTANA_ATRAS));
    S.suelta = S.ventana + Math.max(2, aSeq(HOLGURA));
    S.sueltaAtras = S.atras + Math.max(2, aSeq(HOLGURA));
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
    vaciado();
    S.cw = S.ch = 0;
    if (S.M) empezar();
    medir();
    cargarFotos(); // el recorte 2:3 (m) o el encuadre completo (d)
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
      if (!S.prot.has(i) && fuera(i, S.suelta, S.sueltaAtras)) { S.est[i] = 0; img.onload = img.onerror = null; } // llegó tarde: ya no hace falta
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

  // ¿El fotograma i queda fuera de la ventana (adelante hasta `ad`, atrás hasta `at`, según hacia dónde va el scroll)?
  function fuera(i, ad, at) {
    const d = (i - S.objetivo) * S.dir;
    return d >= 0 ? d > ad : -d > at;
  }

  // Suelta los fotogramas lejos del objetivo (menos el 0, el último y los fijos) y cancela las peticiones en vuelo
  // que ya quedaron fuera de la ventana: así no ocupan el POOL tras un salto largo. Devuelve si liberó plazas.
  function recortar() {
    let libre = false;
    for (let i = 0; i < S.n; i++) {
      if (S.prot.has(i) || !fuera(i, S.suelta, S.sueltaAtras)) continue;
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
      const fueraV = fuera(i, S.ventana, S.atras);
      if (!S.prot.has(i) && fueraV) continue;
      const clave = S.prot.has(i) && fueraV ? 1000 + i : d + ((i - S.objetivo) * S.dir < 0 ? 0.5 : 0); // dentro de la ventana, el más cercano (a igual distancia, el de adelante); los fijos de fuera, después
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
    // El más cercano de atrás (por donde ya pasó el scroll) y el de adelante. Con la red lenta el vaso se queda un poco
    // atrás en vez de adelantarse (p. ej. al fijo del banner siguiente) y volver: uno de adelante solo si está a 3
    // fotogramas o menos y más cerca, o si atrás no hay ninguno en la ventana.
    let at = -1, ad = -1;
    for (let d = 1; d < S.n && (at < 0 || ad < 0); d++) {
      const j = f - d * S.dir, k = f + d * S.dir;
      const jOk = j >= 0 && j < S.n, kOk = k >= 0 && k < S.n;
      if (!jOk && !kOk) break;
      if (at < 0 && jOk && S.est[j] === 2) at = j;
      if (ad < 0 && kOk && S.est[k] === 2) ad = k;
    }
    if (at < 0 || ad < 0) return at < 0 ? ad : at;
    const dAt = Math.abs(at - f), dAd = Math.abs(ad - f);
    if (dAd < dAt && (dAd <= 3 || dAt > S.ventana)) return ad;
    return at;
  }

  // El lienzo quedó vacío (tamaño nuevo, otra secuencia): se vuelve a ver la imagen LCP hasta el próximo dibujo.
  function vaciado() {
    S.dibujado = -1;
    if (S.escenario) S.escenario.classList.remove('is-pintado');
  }

  // Un punto (en fracción del lienzo) donde el fotograma, dibujado en el rectángulo (fx, fy, fw, fh) del lienzo, tiene
  // alfa: con fondo transparente el centro puede estar vacío. Se mira en un lienzo de 16x16; null si no hay ninguno (en
  // Safari, una imagen que aún no pinta tampoco pinta aquí).
  function sonda(img, fx, fy, fw, fh) {
    try {
      if (!S.sondaCtx) {
        const c = document.createElement('canvas');
        c.width = c.height = 16;
        S.sondaCtx = c.getContext('2d', { willReadFrequently: true });
      }
      const x = S.sondaCtx;
      x.clearRect(0, 0, 16, 16);
      x.drawImage(img, fx * 16, fy * 16, fw * 16, fh * 16);
      const d = x.getImageData(0, 0, 16, 16).data;
      let mejor = -1, a = 96;
      for (let k = 3; k < d.length; k += 4) if (d[k] > a) { a = d[k]; mejor = (k - 3) / 4; }
      return mejor < 0 ? null : [((mejor % 16) + 0.5) / 16, (Math.floor(mejor / 16) + 0.5) / 16];
    } catch (e) {
      return null;
    }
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
    const x0 = (cw - w) * S.pos[0], y0 = (ch - h) * S.pos[1];
    const limpio = S.dibujado < 0;
    // Fondo transparente: cada fotograma va sobre el lienzo limpio (si no, se acumularían).
    S.ctx.clearRect(0, 0, cw, ch);
    S.ctx.drawImage(img, x0, y0, w, h);
    // Safari, en los primeros instantes de la página, a veces no pinta nada con el fotograma 0 (el mismo archivo que la
    // imagen LCP, que aún está procesando): el fotograma quedaba "dibujado" con el lienzo vacío. Sobre un lienzo
    // recién limpio se comprueba un punto donde el fotograma tiene alfa (una lectura solo tras limpiar) y, si no pintó,
    // se reintenta en el próximo rAF (hasta SONDA_MAX; luego se da por bueno y se cuenta en sondasRendidas); mientras,
    // se ve la imagen LCP bajo el lienzo transparente.
    if (limpio) {
      const p = sonda(img, x0 / cw, y0 / ch, w / cw, h / ch);
      const pinto = !!p && S.ctx.getImageData(Math.min(cw - 1, Math.floor(p[0] * cw)), Math.min(ch - 1, Math.floor(p[1] * ch)), 1, 1).data[3] > 0;
      if (!pinto && S.sondaIntentos < SONDA_MAX) { S.sondaIntentos++; S.ctx.clearRect(0, 0, cw, ch); pedir(); return; }
      if (!pinto) S.sondasRendidas++;
      S.sondaIntentos = 0;
    }
    S.dibujado = i;
  }

  function estado() {
    return {
      modo: S.modo, seq: S.seq, manifest: S.url, n: S.n,
      frame: frame(), objetivo: S.objetivo, dibujado: S.dibujado,
      cargados: S.est.filter((v) => v === 2).length, retenidos: retenidos(), maxRetenidos: S.max, limite: S.suelta + S.sueltaAtras + 1 + S.prot.size, enVuelo: S.vuelo,
      manifestListo: !!S.M, sondasRendidas: S.sondasRendidas,
      fotos: F.fotos.map((f) => (f && f.img ? f.url : null)), // la foto cargada de cada banner (null: aún no)
      fotosPintadas: F.pintado.slice(), // [banner (0-), alfa, zoom] de lo que hay ahora en el canvas de las fotos
      reposos: S.geo ? S.geo.reposo.slice() : [], // scrollY del reposo de cada banner
      zonas: S.geo && S.geo.banners.length ? zonas().map((z) => z.map((v) => v - S.geo.top - S.geo.alto / 2)) : [], // [desde, hasta] en scrollY del tramo de cada banner
      desplazamiento: S.dx || 0, // px que el canvas del escenario va a la derecha (alrededor del reposo del 02, en d)
    };
  }
})();
