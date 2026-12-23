/* NY Workcafe: la intro de la home ("Para trabajar, reunirse o tomar un café sin afán"). Tres fotos reales a sangre
   en un escenario sticky; el scroll guía dos transiciones con granos de café renderizados en Blender, una secuencia
   WebP con alfa que se dibuja en un <canvas aria-hidden> sobre las fotos:
     foto 1 → T1 "la foto se vuelve granos" → foto 2 → T2 "el grano portal" → foto 3.
   El fotograma sale de la posición real del scroll, leída en rAF: sin bloqueo del scroll y con o sin Lenis.

   NYWGranos.init({ seccion, canvas, manifest })
     seccion   section.intro (.intro__escenario > .intro__texto + .intro__marco > img.intro__foto[data-foto] ×3 + canvas)
     canvas    el <canvas> de los granos
     manifest  URL del manifest.json: { d: {n,w,h,bytes}, m: {...}, fps, t1: [a,b], t2: [a,b], impacto,
               fotos: { d: {1: object-position, 2, 3}, m: {...} }, camara: { d: [{s,ax,ay}…], m },
               portal: { d: [{cx,cy,w,h,rot,s,dx,dy}… por fotograma de T2], m } }.
               Los fotogramas están junto al manifest: <carpeta>/d/f-000.webp (16:9) y <carpeta>/m/f-000.webp (2:3).
   NYWGranos.estado()  { modo, seq, fase, n, objetivo, dibujado, cargados, retenidos, maxRetenidos, limite, enVuelo,
                         manifestListo, ... } (diagnóstico y pruebas). objetivo/dibujado = -1 con una foto quieta.

   Geometría: fotos y canvas llenan la misma caja (16:9 o 2:3) que cubre el escenario (home.css), así un píxel del
   render cae sobre el mismo píxel de la foto. Lo que se ve bajo el canvas sigue al fotograma DIBUJADO (no al objetivo):
     T1  antes del impacto la foto 1 (el render solo trae el grano que entra); desde el impacto la foto 2 debajo, con
         el empuje de cámara del render (camara[f]: escala s alrededor del ancla ax, ay de la caja).
     T2  la foto 2 con la cámara; la foto 3 por la abertura del grano (una lente de dos arcos, portal[f]) con su propia
         escala/desplazamiento y luego la cámara. La abertura es una máscara (mask-image: un SVG de lentes concéntricas
         con alfa creciente, en las coordenadas propias de la foto 3) con el borde suave: la línea del 50 % es la lente
         del manifest y el difuminado va unos px hacia dentro y hacia fuera. Mientras se abre, la foto 3 sale "de dentro
         del grano": algo más cerca (escala extra), más oscura y un poco desenfocada, con un borde de luz cálida
         (.intro__borde, un anillo que sigue la lente); todo eso se va con una curva suave (lento, acelera, se posa) y
         desaparece cuando la lente cubre la caja: desde ahí la foto 3 va sin máscara ni filtro, idéntica a la foto 3
         quieta. Solo se escriben transform, filter, mask-image y opacity (nada que mueva el layout).
   Carga: nada (ni el manifest ni las fotos: data-lejos en la sección las esconde con display: none, y una <img> perezosa
   escondida no se pide) hasta que la sección está a ~0,9 pantallas (CERCA); entonces se quita data-lejos y las fotos se piden ya
   (loading = eager); antes de `load` solo el fotograma que hace
   falta; después una ventana de 28 fotogramas adelante (hacia donde va el scroll) y 6 atrás alrededor del objetivo (el
   más cercano primero; se sueltan los de más de 34 / 12: memoria acotada en móviles), las peticiones que quedan fuera se cancelan, un fotograma que falla se reintenta
   con espera creciente (y al volver la red). Se da por cargado tras decode(). Mientras falta un fotograma se dibuja el
   más cercano ya cargado de la misma transición, y si no hay ninguno se ve la foto quieta que toca: nunca un hueco.
   Una foto que aún no cargó no se muestra: se queda la anterior (y se repinta al llegar).
   Con reduced motion no hace nada (home.css muestra el texto y las tres fotos; no se pide la secuencia). En pantallas
   de menos de 36,5rem de alto (ALTO, la misma query que home.css) tampoco: maqueta estática, sin canvas ni secuencia;
   solo se quita data-lejos al acercarse. Al girar o redimensionar se pasa de un modo al otro. */
(function () {
  'use strict';

  const ANCHO = '(min-width: 48rem) and (min-aspect-ratio: 1/1)'; // como los banners; m es el complemento exacto
  const POOL = 6; // peticiones de fotogramas a la vez
  // Fotogramas que se piden alrededor del objetivo: más hacia donde va el scroll (adelante) que hacia atrás. Con el scroll
  // corto la secuencia pasa el doble de rápido por px y la ventana de adelante se dobló (antes ±14): mira igual de lejos.
  const VENTANA = 28, VENTANA_ATRAS = 6;
  const SUELTA = 34, SUELTA_ATRAS = 12; // se sueltan los de más allá (histéresis)
  // Pantallas antes de la sección desde las que se pide el manifest y la secuencia. Con el scroll corto la sección
  // empieza a ~0,95 pantallas del final de la primera: con 0,9 se pide con el primer scroll (~0,05 pantallas), nunca
  // al cargar (no compite con el LCP), y quedan ~2 pantallas de scroll hasta T1 (antes 1,5, con ~2,9 pantallas).
  const CERCA = 0.9;
  // Tramos del recorrido (pantallas de scroll, se reparten sobre el recorrido real de la sección): foto 1, T1, foto 2,
  // T2, foto 3. Scroll corto (2026-12-23, el dueño: "que todos los efectos de inmersión necesiten menos scroll"): la
  // mitad de antes, 2,1 pantallas (antes 4,15: [0,5, 1,3, 0,4, 1,35, 0,6]); home.css da a la sección 1 + 2,1
  // escenarios. Las transiciones siguen siendo lo más largo (~9 px de scroll por fotograma); la foto 2, la única que se
  // ve entera fuera de las costuras, conserva 0,3. Las pausas de arriba y abajo cubren las costuras (los degradados
  // crema y carbón de home.css, --costura: 0,32 escenarios, antes 0,42) con un margen: T1 empieza con la costura de
  // arriba ya fuera del escenario y T2 termina antes de que entre la de abajo.
  const TRAMOS = [0.34, 0.55, 0.3, 0.55, 0.36];
  // Costuras (los degradados crema y carbón de home.css, encima del escenario): un texto se vela (se funde fuera) si la
  // costura lo cubre con más alfa que esto en su borde: con más, tiñe el texto y el fondo y el contraste baja de AA.
  // El h2 es texto grande (AA 3:1) y aguanta más.
  const VELO_TEXTO = 0.06;
  const VELO_GRANDE = 0.2;
  const SONDA_MAX = 4; // reintentos del primer dibujo (Safari) antes de darlo por bueno
  // Como en home.css: más bajo, el escenario (mín. 32rem) y el header (4,5rem) no caben y el texto, centrado o abajo en
  // el escenario, quedaría fuera de la pantalla todo el recorrido: maqueta estática (sin escenario ni canvas).
  const ALTO = '(min-height: 36.5rem)';
  // El portal (T2) "natural": la foto 3 sale de dentro del grano. q = 1 al abrirse la lente y 0 cuando cubre la caja,
  // con una curva suave (smootherstep): escala extra CERCA_P alrededor del centro de la lente, brillo 1 - SOMBRA_P,
  // desenfoque BLUR_P px de pantalla, borde de luz BORDE_P de opacidad. El borde de la máscara: PLUMA px de pantalla
  // como máximo a cada lado de la lente (menos en una ranura fina), en CAPAS lentes concéntricas.
  const CERCA_P = 0.1;
  const SOMBRA_P = 0.25;
  const BLUR_P = 2.5;
  const BORDE_P = 0.7;
  const PLUMA = 8;
  const CAPAS = 7;

  const S = {
    seccion: null, escenario: null, marco: null, canvas: null, ctx: null, fotos: {}, puntos: [],
    url: '', base: '', M: null, modo: 'inicio', seq: 'd', n: 0, gen: 0,
    frames: [], est: [], sondas: [], fallos: [], imgs: [], reintentos: new Map(), vuelo: 0, max: 0, pedidos: 0,
    cargaLista: false, cerca: false, bajo: false, fotoBase: 1, manifestPedido: false, manifestFallos: 0, manifestEspera: 0,
    textos: [], sondaIntentos: 0, sondasRendidas: 0,
    fase: 'foto1', u: 0, objetivo: -1, centro: 0, dir: 1, dibujado: -1, pintado: false,
    geo: { top: 0, D: 1, stTop: 0, alto: 0 }, caja: { w: 0, h: 0 }, vista: '', raf: 0, sondaCtx: null,
    borde: null, abre: null, portal: null,
  };

  const NYWGranos = { init, estado };
  window.NYWGranos = NYWGranos;

  const pad3 = (i) => String(i).padStart(3, '0');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function init(o) {
    S.seccion = o.seccion;
    S.canvas = o.canvas;
    if (!S.seccion) return;
    S.escenario = S.seccion.querySelector('.intro__escenario');
    S.marco = S.seccion.querySelector('.intro__marco');
    S.seccion.querySelectorAll('.intro__foto').forEach((f) => { S.fotos[f.dataset.foto] = f; });
    S.puntos = [...S.seccion.querySelectorAll('.intro__puntos > span')];
    S.borde = S.seccion.querySelector('.intro__borde');
    S.url = new URL(o.manifest, document.baseURI).href;
    S.base = S.url.slice(0, S.url.lastIndexOf('/') + 1);
    const reducido = document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    S.ctx = !reducido && S.canvas ? S.canvas.getContext('2d') : null;
    if (reducido || !S.ctx) { // home.css: texto y las tres fotos, sin escenario; se piden al acercarse, no al cargar
      S.modo = 'fijo';
      const abrir = () => { S.seccion.removeAttribute('data-lejos'); Object.values(S.fotos).forEach((f) => { f.loading = 'eager'; }); };
      if (!('IntersectionObserver' in window)) { abrir(); return; }
      const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); abrir(); } }, { rootMargin: '150% 0px' });
      io.observe(S.seccion);
      return;
    }
    S.modo = 'animado';
    S.seq = matchMedia(ANCHO).matches ? 'd' : 'm';
    const alto = matchMedia(ALTO);
    S.bajo = !alto.matches;
    alto.addEventListener('change', (e) => { cambiarAlto(e.matches); });
    // Una foto que llega se muestra en el próximo rAF (hasta entonces se veía la anterior).
    Object.values(S.fotos).forEach((f) => f.addEventListener('load', () => { S.vista = ''; pedir(); }));

    medir();
    addEventListener('scroll', pedir, { passive: true });
    addEventListener('resize', () => { medir(); pedir(); });
    // La geometría también cambia si algo de la página crece sin cambiar el tamaño de la ventana: se vuelve a medir con
    // las fuentes, en `load` y cuando cambia el alto de la sección, de su caja, del texto o del documento.
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => { medir(); pedir(); });
      ro.observe(S.seccion);
      if (S.marco) ro.observe(S.marco);
      const t = S.seccion.querySelector('.intro__texto');
      if (t) ro.observe(t); // el alto del texto cambia con las fuentes
      ro.observe(document.body); // lo de arriba de la sección (los banners) cambia de alto: cambia el `top` de la sección
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { medir(); pedir(); });
    addEventListener('focusin', (e) => { if (e.target.closest && e.target.closest('.intro__texto')) setTimeout(() => despejar(e.target), 0); });
    matchMedia(ANCHO).addEventListener('change', (e) => { cambiarSeq(e.matches ? 'd' : 'm'); });
    addEventListener('online', () => { // vuelve la red: los fallidos se piden ya
      S.reintentos.forEach((id) => clearTimeout(id));
      S.reintentos.clear();
      for (let i = 0; i < S.est.length; i++) if (S.est[i] === 3) { S.est[i] = 0; S.fallos[i] = 0; }
      if (S.cerca && !S.M) { clearTimeout(S.manifestEspera); S.manifestPedido = false; cargarManifest(); }
      pedir(); bombear();
    });
    if (document.readyState === 'complete') S.cargaLista = true;
    else addEventListener('load', () => { S.cargaLista = true; medir(); bombear(); pedir(); }, { once: true });
    tick();
  }

  /* ---- Geometría (en coordenadas del documento; se mide al cambiar de tamaño, no en cada fotograma) ---- */
  function medir() {
    if (!S.escenario) return;
    const sy = window.scrollY;
    const r = S.seccion.getBoundingClientRect();
    const est = getComputedStyle(S.escenario);
    const alto = S.escenario.offsetHeight;
    S.geo = {
      top: r.top + sy,
      D: Math.max(1, r.height - alto), // recorrido del sticky
      stTop: parseFloat(est.top) || 0, // el `top` del sticky: el alto del header
      alto,
    };
    if (S.marco) S.caja = { w: S.marco.offsetWidth, h: S.marco.offsetHeight };
    S.geo.secH = r.height;
    // La costura de arriba (::before) empieza --in-funde antes de la sección (top negativo): su curva va de top + alto.
    const cos = getComputedStyle(S.seccion, '::before');
    S.geo.costura = Math.max(0, (parseFloat(cos.height) || 0) + Math.min(0, parseFloat(cos.top) || 0));
    // Cada bloque de texto en px del escenario (offsetTop no cuenta la translación de la entrada data-reveal).
    const caja = S.seccion.querySelector('.intro__texto');
    S.textos = caja ? [...caja.children].map((el) => ({
      el,
      top: caja.offsetTop + el.offsetTop,
      bot: caja.offsetTop + el.offsetTop + el.offsetHeight,
      limite: el.tagName === 'H2' ? VELO_GRANDE : VELO_TEXTO,
      velado: el.classList.contains('is-velado'),
    })) : [];
    S.vista = ''; // las transformaciones dependen del tamaño de la caja: se recalculan
  }

  /* ---- Fase y fotograma según el scroll ---- */
  function calcular() {
    const G = S.geo;
    const total = TRAMOS.reduce((a, b) => a + b, 0);
    const x = clamp((window.scrollY + G.stTop - G.top) / G.D, 0, 1) * total;
    let acc = 0, k = 0;
    for (; k < TRAMOS.length - 1; k++) {
      if (x < acc + TRAMOS[k]) break;
      acc += TRAMOS[k];
    }
    const u = clamp((x - acc) / TRAMOS[k], 0, 1);
    S.fase = ['foto1', 't1', 'foto2', 't2', 'foto3'][k];
    S.u = u;
    const M = S.M;
    if (!M || !S.n) { S.objetivo = -1; return; }
    const [a, b] = S.fase === 't1' ? M.t1 : S.fase === 't2' ? M.t2 : [0, 0];
    S.objetivo = S.fase === 't1' || S.fase === 't2' ? clamp(Math.round(a + u * (b - a)), 0, S.n - 1) : -1;
    // Centro de la ventana de carga: en las pausas, el borde de la transición siguiente/anterior.
    const centro = S.objetivo >= 0 ? S.objetivo : S.fase === 'foto1' ? M.t1[0] : S.fase === 'foto2' ? M.t1[1] : M.t2[1];
    if (centro !== S.centro) S.dir = centro > S.centro ? 1 : -1; // hacia dónde va el scroll
    if (centro === 0 || centro === S.n - 1) S.dir = centro === 0 ? 1 : -1; // en un extremo solo se puede ir hacia el otro
    S.centro = centro;
  }

  function rango(f) {
    const M = S.M;
    if (f >= M.t1[0] && f <= M.t1[1]) return M.t1;
    if (f >= M.t2[0] && f <= M.t2[1]) return M.t2;
    return null;
  }

  /* ---- rAF ---- */
  function pedir() {
    if (!S.raf) S.raf = requestAnimationFrame(tick);
  }

  function tick() {
    S.raf = 0;
    if (S.modo === 'fijo') return;
    const G = S.geo;
    // ¿Cerca? Desde CERCA pantallas antes de la sección (y en adelante) se pide el manifest y la secuencia.
    // (En la maqueta estática el "escenario" mide toda la sección: la distancia se cuenta en pantallas.)
    const pantalla = S.bajo ? window.innerHeight : G.alto || window.innerHeight;
    if (!S.cerca && window.scrollY + window.innerHeight >= G.top - CERCA * pantalla) {
      S.cerca = true;
      // Las fotos se piden ya (no a la distancia de carga perezosa del navegador, que depende de la red). Llegando desde
      // arriba, primero la foto 1 (prioridad alta) y las otras dos cuando llega (data-espera las esconde, y una <img>
      // escondida no se pide): en una red lenta la foto 1 no compite con las otras y el escenario no queda vacío.
      // Si la página abre ya dentro de la sección (#hash, scroll restaurado), las tres a la vez.
      const dentro = window.scrollY + window.innerHeight / 2 > G.top;
      const pedirFoto = (f, prio) => {
        f.removeAttribute('data-espera');
        f.loading = 'eager';
        if (prio) f.fetchPriority = prio;
        if (f.decode) f.decode().catch(() => {}); // listas para la primera transición
      };
      const resto = Object.keys(S.fotos).filter((k) => k !== '1').map((k) => S.fotos[k]);
      if (!dentro && S.fotos['1']) {
        resto.forEach((f) => f.setAttribute('data-espera', ''));
        S.seccion.removeAttribute('data-lejos');
        const f1 = S.fotos['1'];
        let soltado = false;
        const soltar = () => { if (soltado) return; soltado = true; resto.forEach((f) => pedirFoto(f, 'low')); };
        f1.addEventListener('load', soltar, { once: true });
        f1.addEventListener('error', soltar, { once: true });
        setTimeout(soltar, 6000); // por si la foto 1 no termina nunca
        pedirFoto(f1, 'high');
        if (f1.complete && f1.naturalWidth) soltar();
      } else {
        S.seccion.removeAttribute('data-lejos');
        Object.values(S.fotos).forEach((f) => pedirFoto(f));
      }
    }
    if (S.bajo) return; // maqueta estática: nada más
    if (S.cerca) cargarManifest();
    calcular();
    // La fase en el HTML: en las fotos quietas home.css esconde el canvas (además de vaciarlo), así ni un residuo de
    // alfa del último fotograma de una transición queda sobre la foto.
    if (S.seccion.dataset.fase !== S.fase) S.seccion.dataset.fase = S.fase;
    velar();
    if (S.n && S.cerca) {
      if (recortar()) bombear();
      asegurar();
    }
    dibujar();
  }

  /* ---- Costuras y texto ---- */
  // Arriba del escenario en coordenadas de la sección (0 al empezar el sticky, D al soltarse).
  function arribaEscenario() {
    const G = S.geo;
    return clamp(window.scrollY + G.stTop - G.top, 0, G.D);
  }

  // Alfa de las costuras en un borde del texto (curva (1 - t)^1.5 de home.css).
  function alfaCostura(y0, y1) {
    const C = S.geo.costura, H = S.geo.secH;
    if (!C) return 0;
    const a = y0 < C ? Math.pow(1 - Math.max(0, y0) / C, 1.5) : 0;
    const b = y1 > H - C ? Math.pow(1 - Math.max(0, H - y1) / C, 1.5) : 0;
    return Math.max(a, b);
  }

  function velar() {
    const e = arribaEscenario();
    for (const t of S.textos) {
      const v = alfaCostura(e + t.top, e + t.bot) > t.limite;
      if (v !== t.velado) { t.velado = v; t.el.classList.toggle('is-velado', v); }
    }
  }

  // El foco del teclado en un texto velado por una costura: se desplaza lo justo para que quede fuera de ella.
  function despejar(el) {
    if (S.modo === 'fijo' || S.bajo) return;
    medir();
    const t = S.textos.find((x) => x.el.contains(el));
    if (!t || alfaCostura(arribaEscenario() + t.top, arribaEscenario() + t.bot) <= t.limite) return;
    const G = S.geo, k = G.costura * (1 - Math.pow(t.limite, 2 / 3));
    const lo = Math.max(0, k - t.top), hi = Math.min(G.D, G.secH - k - t.bot);
    if (lo > hi) return;
    const y = G.top - G.stTop + clamp(arribaEscenario(), lo + 1, hi - 1);
    if (window.NYWMotion && NYWMotion.lenis) NYWMotion.lenis.scrollTo(y, { immediate: true, force: true });
    else window.scrollTo(0, y);
    pedir();
  }

  function cargarManifest() {
    if (S.manifestPedido || S.bajo) return;
    S.manifestPedido = true;
    fetch(S.url).then((r) => (r.ok ? r.json() : Promise.reject(new Error('manifest ' + r.status)))).then((M) => {
      S.M = M;
      S.modo = 'animado';
      empezar();
    }).catch(() => {
      // Sin manifest se ven las fotos quietas por fase; se reintenta con espera creciente (y al volver la red).
      S.modo = 'sin-manifest';
      const espera = Math.min(30000, 1500 * Math.pow(4, S.manifestFallos++));
      S.manifestEspera = setTimeout(() => { S.manifestPedido = false; cargarManifest(); }, espera);
      pedir();
    });
  }

  /* ---- Carga ---- */
  function empezar() {
    const M = S.M;
    S.n = M[S.seq].n;
    S.frames = new Array(S.n).fill(null);
    S.est = new Array(S.n).fill(0); // 0 sin pedir (o soltado), 1 en vuelo, 2 cargado, 3 falló
    S.sondas = new Array(S.n).fill(null);
    S.fallos = new Array(S.n).fill(0);
    S.imgs = new Array(S.n).fill(null);
    S.vuelo = 0;
    S.max = 0;
    S.dibujado = -1;
    S.pintado = false; // cambiar el tamaño del lienzo lo borra
    // El lienzo a la resolución del fotograma: el navegador lo escala a la caja (la misma proporción).
    S.canvas.width = M[S.seq].w;
    S.canvas.height = M[S.seq].h;
    // El punto de foco de cada foto, el del render (home.css trae los mismos valores; una prueba los compara).
    S.abre = tramoPortal();
    const pos = M.fotos && M.fotos[S.seq];
    if (pos) Object.keys(S.fotos).forEach((k) => { if (pos[k]) S.fotos[k].style.objectPosition = pos[k]; });
    S.vista = '';
    medir();
    tick();
    bombear();
  }

  // Pantalla baja ↔ alta (girar el teléfono, zoom, redimensionar): en la baja, maqueta estática; se suelta todo (los
  // fotogramas, el lienzo, las transformaciones de las fotos y los velos) y se rehace al volver.
  function cambiarAlto(alto) {
    if (S.bajo === !alto) return;
    S.bajo = !alto;
    cancelarTodo();
    S.gen++;
    S.n = 0;
    limpiar();
    if (S.bajo) {
      for (const f of Object.values(S.fotos)) { f.style.transform = ''; f.style.filter = ''; f.style.willChange = ''; ponerMascara(f, ''); }
      if (S.borde) { S.borde.style.opacity = ''; S.borde.style.backgroundImage = ''; }
      S.portal = null;
      for (const t of S.textos) { t.velado = false; t.el.classList.remove('is-velado'); }
      delete S.seccion.dataset.fase;
    }
    S.vista = '';
    if (S.M) empezar();
    medir();
    pedir();
  }

  function cambiarSeq(seq) {
    if (S.modo === 'fijo' || seq === S.seq) return; // también sin manifest: al llegar, empieza con el encuadre de ahora
    S.seq = seq;
    cancelarTodo();
    S.gen++; // las respuestas de la secuencia anterior se ignoran
    S.n = 0;
    if (S.ctx) limpiar(); // se ve la foto quieta hasta que llegue el fotograma
    if (S.M) empezar();
    medir();
    pedir();
  }

  function cancelarTodo() {
    for (let i = 0; i < S.imgs.length; i++) {
      const img = S.imgs[i];
      if (img) { img.onload = img.onerror = null; img.removeAttribute('src'); }
    }
    S.reintentos.forEach((id) => clearTimeout(id));
    S.reintentos.clear();
  }

  function url(i) { return S.base + S.seq + '/f-' + pad3(i) + '.webp'; }

  function pedirImg(i) {
    const gen = S.gen;
    const img = new Image();
    S.est[i] = 1;
    S.imgs[i] = img;
    S.vuelo++;
    S.pedidos++;
    // Cargado = decodificado: Safari no pinta en el canvas una imagen aún sin decodificar (drawImage no dibuja nada).
    img.onload = () => {
      if (gen !== S.gen || S.imgs[i] !== img) return;
      (img.decode ? img.decode() : Promise.resolve()).catch(() => {}).then(() => listo());
    };
    const listo = () => {
      if (gen !== S.gen || S.imgs[i] !== img) return; // cancelada mientras se decodificaba
      S.vuelo--; S.imgs[i] = null;
      if (fuera(i, SUELTA, SUELTA_ATRAS)) { S.est[i] = 0; img.onload = img.onerror = null; } // llegó tarde
      else { S.est[i] = 2; S.frames[i] = img; S.sondas[i] = sonda(img); S.max = Math.max(S.max, retenidos()); }
      pedir(); bombear();
    };
    img.onerror = () => {
      if (gen !== S.gen || S.imgs[i] !== img) return;
      S.vuelo--; S.imgs[i] = null;
      // Reintento con espera creciente (1,5 s, 6 s, 24 s, luego cada 30 s) mientras siga en la ventana.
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

  // Un punto del fotograma con alfa (en fracción), para comprobar que el dibujo sobre un lienzo limpio pintó de verdad;
  // null si el fotograma está vacío (los últimos de cada transición).
  function sonda(img) {
    try {
      if (!S.sondaCtx) {
        const c = document.createElement('canvas');
        c.width = c.height = 16;
        S.sondaCtx = c.getContext('2d', { willReadFrequently: true });
      }
      const x = S.sondaCtx;
      x.clearRect(0, 0, 16, 16);
      x.drawImage(img, 0, 0, 16, 16);
      const d = x.getImageData(0, 0, 16, 16).data;
      let mejor = -1, a = 96;
      for (let k = 3; k < d.length; k += 4) if (d[k] > a) { a = d[k]; mejor = (k - 3) / 4; }
      return mejor < 0 ? null : [((mejor % 16) + 0.5) / 16, (Math.floor(mejor / 16) + 0.5) / 16];
    } catch (e) {
      return null;
    }
  }

  function retenidos() {
    let c = 0;
    for (let i = 0; i < S.n; i++) if (S.frames[i]) c++;
    return c;
  }

  // Suelta los fotogramas lejos del centro y cancela las peticiones en vuelo que quedaron fuera de la ventana.
  function recortar() {
    let libre = false;
    for (let i = 0; i < S.n; i++) {
      if (!fuera(i, SUELTA, SUELTA_ATRAS) || i === S.dibujado) continue;
      if (S.est[i] === 2) {
        const img = S.frames[i];
        S.frames[i] = null;
        S.sondas[i] = null;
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

  // Antes de `load` solo el fotograma que hace falta (llegada a mitad de la sección); después, por cercanía.
  function asegurar() {
    if (S.bajo) return;
    if (S.cargaLista) { bombear(); return; }
    if (S.objetivo >= 0 && S.est[S.objetivo] === 0 && S.vuelo < 2) pedirImg(S.objetivo);
  }

  // ¿El fotograma i queda fuera de la ventana (adelante hasta `ad`, atrás hasta `at`, según hacia dónde va el scroll)?
  function fuera(i, ad, at) {
    const d = (i - S.centro) * S.dir;
    return d >= 0 ? d > ad : -d > at;
  }

  function siguiente() {
    let mejor = -1, md = Infinity;
    const [ad, at] = S.dir > 0 ? [VENTANA, VENTANA_ATRAS] : [VENTANA_ATRAS, VENTANA];
    const lo = Math.max(0, S.centro - at), hi = Math.min(S.n - 1, S.centro + ad);
    for (let i = lo; i <= hi; i++) {
      if (S.est[i] !== 0) continue;
      const d = Math.abs(i - S.centro) + ((i - S.centro) * S.dir < 0 ? 0.5 : 0); // a igual distancia, primero hacia adelante
      if (d < md) { md = d; mejor = i; }
    }
    return mejor;
  }

  function bombear() {
    if (!S.cargaLista || !S.cerca || !S.n || S.bajo) return;
    while (S.vuelo < POOL) {
      const i = S.objetivo >= 0 && S.est[S.objetivo] === 0 ? S.objetivo : siguiente();
      if (i < 0) break;
      pedirImg(i);
    }
  }

  /* ---- Dibujo ---- */
  // El fotograma cargado más cercano al objetivo, dentro de su misma transición (nunca uno de T1 sobre la foto 3).
  function masCercano(f) {
    const r = rango(f);
    if (!r) return -1;
    if (S.est[f] === 2) return f;
    for (let d = 1; d <= r[1] - r[0]; d++) {
      if (f - d >= r[0] && S.est[f - d] === 2) return f - d;
      if (f + d <= r[1] && S.est[f + d] === 2) return f + d;
    }
    return -1;
  }

  // La foto quieta de la fase (o de la mitad de la transición): lo que se ve sin fotograma.
  function fotoQuieta() {
    if (S.fase === 'foto1') return 1;
    if (S.fase === 'foto2') return 2;
    if (S.fase === 'foto3') return 3;
    return S.fase === 't1' ? (S.u < 0.5 ? 1 : 2) : (S.u < 0.5 ? 2 : 3);
  }

  function limpiar() {
    if (S.pintado) { S.ctx.clearRect(0, 0, S.canvas.width, S.canvas.height); S.pintado = false; }
    S.dibujado = -1;
  }

  function dibujar() {
    if (!S.ctx) return;
    const i = S.objetivo >= 0 && S.n ? masCercano(S.objetivo) : -1;
    if (i < 0) { limpiar(); return mostrar({ foto: fotoQuieta() }); } // en reposo (o sin fotogramas): la foto, sin canvas
    // Solo se repinta con un fotograma más cercano al objetivo que el del canvas (si es de la misma transición): tras un
    // salto largo no se salta a uno lejano y se mantiene lo pintado hasta que llegue uno mejor.
    const d = S.dibujado;
    if (d >= 0 && (i === d || (rango(d) === rango(i) && Math.abs(i - S.objetivo) >= Math.abs(d - S.objetivo)))) return mostrarFotograma(d);
    const cw = S.canvas.width, ch = S.canvas.height;
    const vacio = !S.pintado;
    S.ctx.clearRect(0, 0, cw, ch);
    S.ctx.drawImage(S.frames[i], 0, 0, cw, ch);
    S.pintado = true;
    // Safari a veces no pinta nada en el primer dibujo: sobre un lienzo que estaba vacío se comprueba un punto con alfa
    // del fotograma (una sola lectura) y, si no pintó, se reintenta en el próximo rAF; mientras, la foto quieta.
    const p = S.sondas[i];
    if (vacio && p && S.sondaIntentos < SONDA_MAX && S.ctx.getImageData(Math.floor(p[0] * cw), Math.floor(p[1] * ch), 1, 1).data[3] === 0) {
      // Tope: si el punto de la sonda fuera transparente a resolución completa (la sonda mira 16x16), no se reintenta
      // para siempre; tras SONDA_MAX rAF se da por dibujado (queda contado en estado().sondasRendidas).
      S.sondaIntentos++;
      limpiar();
      mostrar({ foto: fotoQuieta() });
      pedir();
      return;
    }
    if (S.sondaIntentos >= SONDA_MAX) S.sondasRendidas++;
    S.sondaIntentos = 0;
    S.dibujado = i;
    mostrarFotograma(i);
  }

  // Las fotos bajo el fotograma i: la que toca, con la cámara del render, y en T2 la foto 3 por la lente.
  function mostrarFotograma(i) {
    const M = S.M;
    const cam = M.camara && M.camara[S.seq] && M.camara[S.seq][i];
    if (i <= M.t1[1]) return mostrar({ foto: i < M.impacto ? 1 : 2, cam });
    const k = i - M.t2[0];
    const lente = M.portal && M.portal[S.seq] && M.portal[S.seq][k];
    return mostrar({ foto: 2, cam, lente, k });
  }

  /* ---- El portal: la lente, su máscara suave y la foto 3 que sale del grano ---- */
  // La lente en px de un espacio de W x H (cx, cy relativos; w, h en anchos de caja; rot en grados, horario): centro,
  // media cuerda w2, sagita sg (media altura), radio R de los arcos y la dirección de la cuerda.
  function geoLente(L, W, H) {
    const w2 = (L.w * W) / 2, sg = (Math.min(L.h, L.w) * W) / 2;
    const rot = (L.rot * Math.PI) / 180;
    return { cx: L.cx * W, cy: L.cy * H, w2, sg, R: (w2 * w2 + sg * sg) / (2 * sg), c: Math.cos(rot), s: Math.sin(rot) };
  }

  // ¿La lente (achicada m px) cubre las cuatro esquinas de la caja? La lente es la intersección de dos círculos de
  // radio R con el centro a R - sg de la cuerda, uno a cada lado.
  function cubre(g, W, H, m) {
    const d = g.R - g.sg, nx = -g.s * d, ny = g.c * d, r2 = (g.R - m) * (g.R - m);
    for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H]]) {
      for (const k of [1, -1]) {
        const dx = x - (g.cx + k * nx), dy = y - (g.cy + k * ny);
        if (dx * dx + dy * dy > r2) return false;
      }
    }
    return true;
  }

  // El tramo de T2 en que la lente se abre: del primer fotograma con lente (a) al primero en que cubre la caja (b),
  // en índices de portal[]. Las sensaciones de profundidad van de a (q = 1) a b (q = 0).
  function tramoPortal() {
    const M = S.M, P = M && M.portal && M.portal[S.seq];
    if (!P) return null;
    const W = M[S.seq].w, H = M[S.seq].h;
    let a = -1;
    for (let k = 0; k < P.length; k++) {
      const L = P[k];
      if (!(L.w > 0 && L.h > 0)) continue;
      if (a < 0) a = k;
      if (cubre(geoLente(L, W, H), W, H, 0)) return { a, b: k };
    }
    return a < 0 ? null : { a, b: P.length - 1 };
  }

  // Lento al empezar, acelera y se posa (smootherstep).
  const suave = (p) => p * p * p * (p * (p * 6 - 15) + 10);

  // El contorno de la lente desplazado t px hacia fuera (t < 0: hacia dentro): los mismos centros, radio R + t.
  function lentePath(g, t) {
    const d = g.R - g.sg, Rt = g.R + t, w = Math.sqrt(Math.max(0, Rt * Rt - d * d));
    const n = (v) => v.toFixed(2);
    const x0 = g.cx - w * g.c, y0 = g.cy - w * g.s, x1 = g.cx + w * g.c, y1 = g.cy + w * g.s;
    return `M ${n(x0)} ${n(y0)} A ${n(Rt)} ${n(Rt)} 0 0 1 ${n(x1)} ${n(y1)} A ${n(Rt)} ${n(Rt)} 0 0 1 ${n(x0)} ${n(y0)} Z`;
  }

  const svgUrl = (W, H, cuerpo) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${W.toFixed(2)}" height="${H.toFixed(2)}" viewBox="0 0 ${W.toFixed(2)} ${H.toFixed(2)}">${cuerpo}</svg>`)}")`;

  // La máscara de la foto 3 (en sus coordenadas): CAPAS lentes de +p a -p; cada una suma alfa hasta 1 en la de dentro,
  // así el alfa sube en rampa a través del borde y es 0,5 justo en la lente del manifest (la capa del medio).
  function mascaraLente(g, p, W, H) {
    let cuerpo = '', prev = 0;
    for (let k = 0; k < CAPAS; k++) {
      const c = (k + 1) / CAPAS;
      const a = k === CAPAS - 1 ? 1 : (c - prev) / (1 - prev);
      prev = c;
      cuerpo += `<path fill="#fff" fill-opacity="${a.toFixed(4)}" d="${lentePath(g, p * (1 - (2 * k) / (CAPAS - 1)))}"/>`;
    }
    return svgUrl(W, H, cuerpo);
  }

  // El borde de luz (en px de la caja): trazos cálidos de la lente, recortados por dentro, más intensos en el borde.
  function bordeLuz(g, W, H) {
    const b = clamp(0.12 * g.sg, 5, 26);
    const d = lentePath(g, 0);
    let cuerpo = `<clipPath id="l"><path d="${d}"/></clipPath><g clip-path="url(#l)" fill="none" stroke="#ffc489">`;
    for (const [w, o] of [[2, 0.18], [1.2, 0.24], [0.6, 0.34], [0.2, 0.5]]) cuerpo += `<path stroke-width="${(w * b).toFixed(2)}" stroke-opacity="${o}" d="${d}"/>`;
    return svgUrl(W, H, cuerpo + '</g>');
  }

  function ponerMascara(el, m) {
    if (el.style.maskImage !== undefined) el.style.maskImage = m;
    if (el.style.webkitMaskImage !== undefined) el.style.webkitMaskImage = m;
  }

  const lista = (k) => { const f = S.fotos[k]; return !!f && f.complete && f.naturalWidth > 0; };

  function mostrar(v) {
    // Una foto que todavía no cargó (red lenta) no se muestra: se queda la que se veía, si está cargada (sin hueco ni
    // foto a medias); el `load` de la foto repinta.
    if (!lista(v.foto) && v.foto !== S.fotoBase && lista(S.fotoBase)) v = { foto: S.fotoBase, cam: v.cam };
    S.fotoBase = v.foto;
    const W = S.caja.w, H = S.caja.h;
    const cam = v.cam || { s: 1, ax: 0.5, ay: 0.5 };
    // Cámara: P = A + s (L - A), con A el ancla en px de la caja.
    const cs = cam.s, axp = cam.ax * W, ayp = cam.ay * H;
    const base = cs === 1 ? 'none' : `matrix(${cs},0,0,${cs},${(axp * (1 - cs)).toFixed(2)},${(ayp * (1 - cs)).toFixed(2)})`;
    let f3 = { vista: false, transform: 'none', mascara: '', filtro: '', borde: '', bordeA: 0 };
    const L = v.lente;
    if (L && L.w > 0 && L.h > 0 && lista('3') && W > 0) {
      // Cuánto falta para que la lente cubra la caja: q = 1 al abrirse, 0 desde que la cubre (curva suave).
      const A = S.abre, k = v.k;
      const p = A && k < A.b ? clamp((k - A.a) / Math.max(1, A.b - A.a), 0, 1) : 1;
      const q = p >= 1 ? 0 : 1 - suave(p);
      // Foto 3: primero su escala ps alrededor del centro desplazado (dx, dy), luego la cámara, y encima la escala
      // extra E (más cerca al abrirse) alrededor del centro de la lente, que así no se mueve.
      const ps = L.s, E = 1 + CERCA_P * q;
      const tx0 = axp * (1 - cs) + cs * ((0.5 + L.dx) * W - ps * 0.5 * W);
      const ty0 = ayp * (1 - cs) + cs * ((0.5 + L.dy) * H - ps * 0.5 * H);
      const g = geoLente(L, W, H); // en px de la caja (ya incluye la cámara)
      const K = E * cs * ps, tx = g.cx + E * (tx0 - g.cx), ty = g.cy + E * (ty0 - g.cy);
      // El difuminado del borde (px de pantalla a cada lado): pocos px, menos en una ranura fina.
      const pl = Math.min(PLUMA, 0.3 * g.sg, 2.5 + 0.02 * g.sg);
      // La lente en las coordenadas propias de la foto 3 (la máscara se aplica antes de su transform).
      const gl = { cx: (g.cx - tx) / K, cy: (g.cy - ty) / K, w2: g.w2 / K, sg: g.sg / K, R: g.R / K, c: g.c, s: g.s };
      const n = (v) => v.toFixed(2);
      const blur = (BLUR_P * q) / K;
      f3 = {
        vista: true,
        transform: `matrix(${K},0,0,${K},${n(tx)},${n(ty)})`,
        // Cuando la lente (achicada por el difuminado) cubre toda la caja, sin máscara: la foto 3 tal cual.
        mascara: cubre(g, W, H, pl + 1) ? '' : mascaraLente(gl, pl / K, W, H),
        filtro: q > 0.002 ? `brightness(${(1 - SOMBRA_P * q).toFixed(3)})${blur >= 0.05 ? ` blur(${blur.toFixed(2)}px)` : ''}` : '',
        borde: q > 0.002 ? bordeLuz(g, W, H) : '',
        // El borde de luz entra en el primer fotograma y medio de la abertura (sin destello) y se va con q.
        bordeA: q > 0.002 ? BORDE_P * q * clamp((k - (A ? A.a : 0) + 1) / 2, 0, 1) : 0,
      };
      S.portal = { k, p, q, cerca: E, brillo: 1 - SOMBRA_P * q, blur: BLUR_P * q, borde: f3.bordeA, pluma: f3.mascara ? pl : 0, mascara: !!f3.mascara };
    } else S.portal = null;
    const clave = `${v.foto}|${base}|${f3.vista}|${f3.transform}|${f3.mascara}|${f3.filtro}|${f3.borde}|${f3.bordeA}`;
    if (clave === S.vista) return;
    S.vista = clave;
    for (const k of ['1', '2', '3']) {
      const el = S.fotos[k];
      if (!el) continue;
      const esBase = String(v.foto) === k;
      const vista = esBase || (k === '3' && f3.vista);
      el.classList.toggle('is-vista', vista);
      const t = esBase ? base : k === '3' && f3.vista ? f3.transform : 'none';
      el.style.transform = t === 'none' ? '' : t;
      if (k === '3') {
        const lente = f3.vista && !esBase;
        ponerMascara(el, lente ? f3.mascara : '');
        el.style.filter = lente ? f3.filtro : '';
        // Con filtro, la foto 3 va en su propia capa: sin ella WebKit pinta el desenfoque en CPU (60-110 ms por
        // fotograma a 1440×900). Solo mientras dura el filtro: compuesta, Chromium la remuestrea un poco distinto y el
        // final de T2 ya no casaría píxel a píxel con la foto 3 quieta.
        el.style.willChange = lente && f3.filtro ? 'transform, filter' : '';
      }
    }
    if (S.borde) {
      S.borde.style.backgroundImage = f3.borde ? f3.borde : '';
      S.borde.style.opacity = f3.bordeA ? f3.bordeA.toFixed(3) : '';
    }
    // Indicador: la foto que domina (la de la lente cuando ya cubre casi todo).
    const activo = f3.vista && L.s >= 0.9 ? 3 : v.foto;
    S.puntos.forEach((p, j) => p.classList.toggle('is-activo', j + 1 === activo));
  }

  function estado() {
    const vista = Object.keys(S.fotos).filter((k) => S.fotos[k].classList.contains('is-vista')).map(Number);
    return {
      modo: S.modo, bajo: S.bajo, lejos: !!S.seccion && S.seccion.hasAttribute('data-lejos'), seq: S.seq, fase: S.fase, n: S.n, manifest: S.url,
      objetivo: S.objetivo, dibujado: S.dibujado, centro: S.centro, cerca: S.cerca,
      cargados: S.est.filter((v) => v === 2).length, retenidos: retenidos(), maxRetenidos: S.max,
      limite: SUELTA + SUELTA_ATRAS + 2, enVuelo: S.vuelo, pedidos: S.pedidos, manifestListo: !!S.M,
      manifestFallos: S.manifestFallos, sondasRendidas: S.sondasRendidas, velados: S.textos.filter((t) => t.velado).length,
      fotos: vista, caja: { w: S.caja.w, h: S.caja.h }, tramos: TRAMOS.slice(),
      abre: S.abre && { a: S.abre.a, b: S.abre.b }, portal: S.portal && { ...S.portal },
    };
  }
})();
