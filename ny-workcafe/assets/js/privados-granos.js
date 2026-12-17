/**
 * NY WORKCAFE — Brunch privados: granos de café que flotan sobre el crema (2026-12-17).
 * El dueño: "quita el saco de la imagen. Deja los granos de café con inmersión, pero que el diseño sea más atractivo, y
 * ponlos sobre el fondo … cambia el fondo a uno de nuestros tonos que los haga resaltar. Lo mismo en 'Nuestro espacio':
 * más granos". Los sprites son renders de Blender (tools/blender/granos_crema.py → tools/media/granos-crema-export.sh):
 * un solo atlas WebP con 8 granos tostados en ángulos distintos, una cereza, un par de cerezas, una hoja y una ramita.
 *
 * Lo pide cotiza.js después del load, SIEMPRE (también con movimiento reducido: entonces la composición queda quieta).
 * Añade assets/css/privados-granos.css, decodifica el atlas y arma dos escenas:
 *   cab      el letrero: una corriente de granos que sale de detrás de la foto (arriba a la izquierda del arco en
 *            escritorio; de la esquina de abajo de la tarjeta en tableta y teléfono) y cruza el crema enmarcando el texto.
 *   espacio  "Nuestro espacio": granos en los huecos del collage, unos detrás de las fotos y otros delante.
 * Cada pieza tiene una profundidad z (0 lejos … 1 cerca): tamaño, desenfoque (los cercanos), sombra de contacto sobre el
 * crema (los lejanos casi apoyados: sombra corta y oscura; los cercanos en el aire: larga, suave y clara), parallax de
 * scroll (los cercanos suben más rápido que la página, los lejanos más despacio), respuesta al cursor (solo puntero
 * fino: los cercanos se mueven más) y una flotación lenta. Al llegar se asientan: salen de la foto hacia su sitio.
 * Una pieza no se pone si todo su recorrido posible (parallax, cursor, entrada y flotación, acotados) tocara un texto
 * (h1-h3 y p por líneas; li, a, botones y el círculo de la línea por su caja) o una persona de la foto del letrero
 * (PERSONAS, en fracciones de cafe4-banda) o la foto con personas del collage (.galeria__c). Se rearma al cambiar el ancho.
 * Sin JS: nada (el crema y las fotos solos). Movimiento reducido: la misma composición, quieta.
 * NYWGranosCrema.estado() → { listo, reducido, formato, cab, espacio (piezas puestas por escena), rangos: { cab, espacio }
 * ([p mínimo, p máximo] de cada escena) };
 * NYWGranosCrema.forzar({ p: −1..1, cx: −1..1, cy: −1..1, entrada }) fija el parallax, el cursor o la entrada en un
 * extremo (pruebas); forzar(null) lo suelta.
 */
(function () {
  'use strict';
  if (window.NYWGranosCrema) return;
  const mq = (q) => window.matchMedia(q).matches;
  const reducido = mq('(prefers-reduced-motion: reduce)');
  const fino = !reducido && mq('(hover: hover) and (pointer: fine)');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mezcla = (a, b, t) => a + (b - a) * t;
  const script = document.currentScript;
  const base = script && script.src ? script.src.replace(/js\/privados-granos\.js(\?.*)?$/, '') : 'assets/';
  const estado = { listo: false, reducido, formato: null, cab: 0, espacio: 0, rangos: {} };
  let forzado = null;
  let escenas = [];
  window.NYWGranosCrema = {
    estado: () => JSON.parse(JSON.stringify(estado)),
    forzar(f) { forzado = f; escenas.forEach((e) => e.capas.forEach((c) => c.classList.toggle('is-forzado', !!f))); entrada(!!(f && f.entrada)); pintar(); },
  };

  // El atlas (tools/media/granos-crema-export.sh): [x, y, ancho, alto] de cada sprite, en el orden de PIEZAS de
  // tools/blender/granos_crema.py. 0-7 granos (0, 1, 4, 6, 7 con la ranura; 2, 5 de espaldas; 3 de canto),
  // 8 cereza, 9 par de cerezas, 10 hoja, 11 ramita con hojas y un racimo.
  const ATLAS = [1312, 984];
  const SPRITES = [[4, 4, 320, 261], [332, 4, 320, 285], [660, 4, 289, 320], [988, 4, 320, 190], [4, 332, 254, 320], [332, 332, 262, 320],
    [660, 332, 320, 282], [988, 332, 320, 231], [4, 660, 312, 320], [332, 660, 320, 263], [660, 660, 320, 193], [988, 660, 130, 320]];

  // Personas de la foto del letrero, en fracciones de cafe4-banda (x0, y0, x1, y1): las mismas que mide la prueba.
  const PERSONAS = [
    [0, 0.4, 0.245, 1], [0.235, 0.41, 0.48, 0.86], [0.44, 0.38, 0.56, 0.78], [0.52, 0.36, 1, 0.665], [0.79, 0.5, 1, 1],
  ];
  // cafe4-banda = Y 717-1997 del original (1920x2560); cafe4-banda-m (teléfono) = Y 489-2109.
  const BANDA = [717, 1280];
  const BANDA_M = [489, 1620];

  /* Composiciones. Cada pieza: s sprite; t ancho en rem; z profundidad; g giro (°); posición del centro en fracciones
     de un ancla (ax/x y ay/y; a = las dos) más ox/oy en rem; atras: detrás de la foto (o de las fotos del collage); alt:
     variantes (cambios sobre la pieza) que se prueban en orden si la pieza no cabe.
     Anclas del letrero: cab (el letrero), foto (el marco), ciudad, h1, lede, datos, btn, cotiza. Del espacio: sec (la
     sección), head (el título y su texto), gal (el collage), fa, fb, fc (las tres fotos). En orden de preferencia: si una
     no cabe, se salta. desde: el ancla y el punto de donde salen al asentarse. */
  const COMPOSICION = {
    cab: {
      ancho: { // ≥ 64 rem: la foto en arco a la derecha; la corriente sale del hombro izquierdo del arco
        desde: ['foto', 0.05, 0.18],
        piezas: [
          { s: 11, t: 6.5, z: 0.3, g: -38, a: 'foto', x: 0.05, y: 0.1, atras: 1 },
          { s: 10, t: 5.8, z: 0.35, g: 32, a: 'foto', x: 0.97, y: 0.07, atras: 1 },
          { s: 2, t: 2.1, z: 0.08, g: 30, a: 'foto', x: -0.07, y: 0.04 },
          { s: 0, t: 2.6, z: 0.18, g: -18, a: 'foto', x: -0.11, y: 0.2, atras: 1 },
          { s: 4, t: 3.6, z: 0.42, g: 14, a: 'foto', x: -0.21, y: 0.36 },
          { s: 6, t: 4.4, z: 0.55, g: -42, a: 'foto', x: -0.13, y: 0.55 },
          { s: 3, t: 3, z: 0.3, g: 64, a: 'foto', x: -0.04, y: 0.74, atras: 1 },
          { s: 1, t: 6, z: 0.78, g: 28, a: 'foto', x: -0.24, y: 0.84 },
          { s: 0, t: 9.5, z: 1, g: -24, ax: 'cab', x: 0.4, ay: 'cab', y: 1.03 },
          { s: 7, t: 7, z: 0.95, g: 200, ax: 'cab', x: 0.025, ay: 'cab', y: -0.01 },
          { s: 9, t: 3.8, z: 0.6, g: -12, ax: 'cab', x: 0.3, ay: 'cab', y: 0.93 },
          { s: 7, t: 3, z: 0.4, g: 150, ax: 'cab', x: 0.2, ay: 'cab', y: 0.95 },
          { s: 5, t: 2.2, z: 0.12, g: -70, ax: 'cab', x: 0.36, ay: 'cab', y: 0.11 },
          { s: 4, t: 1.8, z: 0.05, g: 40, ax: 'cab', x: 0.21, ay: 'cab', y: 0.07 },
          { s: 6, t: 3.2, z: 0.38, g: 120, ax: 'cab', x: 0.37, ay: 'h1', y: 0.3 },
        ],
      },
      medio: { // 48-64 rem: la foto arriba, el texto en una columna; los granos bajan por la derecha
        desde: ['foto', 0.96, 1],
        piezas: [
          { s: 11, t: 6, z: 0.3, g: 150, a: 'foto', x: 0.95, y: 1.06, atras: 1 },
          { s: 2, t: 2.4, z: 0.12, g: 20, ax: 'cab', x: 0.86, ay: 'h1', y: 0.1 },
          { s: 0, t: 3.4, z: 0.4, g: -30, ax: 'cab', x: 0.78, ay: 'lede', y: 0.4 },
          { s: 6, t: 4.4, z: 0.6, g: 34, ax: 'cab', x: 0.9, ay: 'datos', y: 0.2 },
          { s: 9, t: 3.8, z: 0.55, g: -16, ax: 'cab', x: 0.73, ay: 'btn', y: 0.4 },
          { s: 1, t: 7, z: 0.95, g: -20, ax: 'cab', x: 0.92, ay: 'cab', y: 0.98 },
          { s: 3, t: 2.6, z: 0.25, g: 70, ax: 'cab', x: 0.64, ay: 'cab', y: 0.975 },
          { s: 4, t: 2, z: 0.06, g: -40, ax: 'cab', x: 0.95, ay: 'ciudad', y: 0.2 },
        ],
      },
      estrecho: { // teléfono: la tarjeta arriba; una cascada en diagonal desde su esquina de abajo a la derecha, junto a
        // las líneas cortas (el final del texto, "Espacio privado", los botones) hasta el borde de abajo
        desde: ['foto', 0.9, 1],
        piezas: [
          { s: 10, t: 4.4, z: 0.3, g: 200, a: 'foto', x: 0.96, y: 1.0, atras: 1 },
          { s: 4, t: 3.2, z: 0.55, g: 30, a: 'foto', x: 0.92, y: 0.05 },
          { s: 7, t: 5.2, z: 0.95, g: -150, a: 'foto', x: 0.03, y: 0.0 },
          { s: 0, t: 2.6, z: 0.25, g: -20, a: 'foto', x: 0.78, y: 1.01, atras: 1 },
          { s: 2, t: 2, z: 0.15, g: 24, ax: 'cab', x: 0.85, ay: 'lede', y: 1.02 },
          { s: 6, t: 3.4, z: 0.5, g: -30, ax: 'cab', x: 0.83, ay: 'datos', y: 0.8, alt: [{ t: 2.6, x: 0.86 }] },
          { s: 9, t: 3.6, z: 0.6, g: -14, ax: 'cab', x: 0.8, ay: 'btn', y: 0.62 },
          { s: 1, t: 5.2, z: 0.95, g: 28, ax: 'cab', x: 0.92, ay: 'cab', y: 0.97 },
          { s: 5, t: 1.8, z: 0.08, g: -60, ax: 'cab', x: 0.6, ay: 'cotiza', y: 0.5 },
          { s: 3, t: 2.6, z: 0.35, g: 50, ax: 'cab', x: 0.52, ay: 'cab', y: 0.975 },
        ],
      },
    },
    espacio: {
      ancho: { // ≥ 48 rem: collage en espejo (la ancha a la derecha, la vertical a la izquierda, la del medio con personas)
        desde: ['fa', 0, 0.35],
        piezas: [
          { s: 11, t: 7, z: 0.35, g: 24, a: 'fa', x: 1.0, y: 0.12, atras: 1 },
          { s: 2, t: 2.2, z: 0.06, g: -30, ax: 'fa', x: 0.55, ay: 'head', y: 0.35 },
          { s: 4, t: 2.8, z: 0.14, g: 50, ax: 'fa', x: 0.8, ay: 'head', y: 0.7 },
          { s: 1, t: 3.6, z: 0.4, g: -150, ax: 'fa', x: 0.33, ay: 'head', y: 0.88 },
          { s: 0, t: 3.4, z: 0.3, g: -12, ax: 'fa', x: -0.11, ay: 'fa', y: 0.22 },
          { s: 6, t: 4.8, z: 0.5, g: 36, ax: 'gal', x: 0.28, ay: 'fa', y: 0.34 },
          { s: 3, t: 3.2, z: 0.25, g: -64, ax: 'gal', x: 0.12, ay: 'fa', y: 0.12 },
          { s: 9, t: 5, z: 0.62, g: 10, ax: 'gal', x: 0.16, ay: 'fa', y: 0.55 },
          { s: 1, t: 7, z: 0.85, g: -30, ax: 'gal', x: 0.34, ay: 'fa', y: 0.68 },
          { s: 7, t: 8, z: 0.97, g: 60, ax: 'gal', x: -0.03, ay: 'fa', y: 0.36 },
          { s: 5, t: 3, z: 0.25, g: 80, a: 'fa', x: 1.0, y: 1.03, atras: 1 },
          { s: 4, t: 2.6, z: 0.2, g: -20, a: 'fb', x: 0.98, y: 0.04, atras: 1 },
          { s: 7, t: 4, z: 0.45, g: -150, ax: 'fc', x: 1.12, ay: 'fc', y: 0.35 },
          { s: 10, t: 6.5, z: 0.7, g: -20, ax: 'fc', x: 1.17, ay: 'fc', y: 0.78 },
          { s: 0, t: 8.5, z: 1, g: 160, ax: 'gal', x: 0.94, ay: 'sec', y: 0.99 },
          { s: 2, t: 2.4, z: 0.1, g: 10, ax: 'gal', x: 0.6, ay: 'sec', y: 0.965 },
          { s: 6, t: 3.6, z: 0.45, g: -40, ax: 'gal', x: 0.2, ay: 'sec', y: 0.96 },
        ],
      },
      estrecho: { // teléfono: arriba a la derecha (junto al título y el enlace), detrás de las esquinas de las fotos y abajo
        desde: ['fa', 1, 0],
        piezas: [
          { s: 11, t: 4.6, z: 0.3, g: -60, a: 'fa', x: 0.9, y: -0.03, atras: 1 },
          { s: 6, t: 5, z: 0.9, g: -30, ax: 'sec', x: 0.94, ay: 'sec', y: 0.06 },
          { s: 4, t: 2.4, z: 0.2, g: 40, ax: 'sec', x: 0.4, ay: 'sec', y: 0.045 },
          { s: 2, t: 2.2, z: 0.12, g: -24, ax: 'sec', x: 0.74, ay: 'head', y: 0.08 },
          { s: 0, t: 3, z: 0.45, g: 20, ax: 'sec', x: 0.86, ay: 'head', y: 0.95, alt: [{ t: 2.3, x: 0.89 }] },
          { s: 9, t: 3.6, z: 0.6, g: -10, ax: 'fc', x: 0.55, ay: 'fc', y: 1.25 },
          { s: 3, t: 2.4, z: 0.3, g: 60, a: 'fb', x: 1.0, y: 0.97, atras: 1 },
          { s: 1, t: 5.4, z: 0.95, g: 40, ax: 'sec', x: 0.1, ay: 'sec', y: 0.985 },
          { s: 5, t: 2, z: 0.1, g: -50, ax: 'sec', x: 0.48, ay: 'sec', y: 0.965 },
          { s: 10, t: 4, z: 0.55, g: 160, ax: 'sec', x: 0.82, ay: 'sec', y: 0.955 },
        ],
      },
    },
  };

  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = base + 'css/privados-granos.css';
  css.onload = () => {
    const atlas = new Image();
    atlas.src = base + 'img/granos-crema/granos.webp';
    const listo = () => {
      try { armar(); } catch (err) { if (window.console) console.warn('NYWGranosCrema:', err); }
    };
    (atlas.decode ? atlas.decode() : new Promise((r) => { atlas.onload = r; })).then(listo, () => {});
  };
  document.head.appendChild(css);

  /* ── Medidas ───────────────────────────────── */
  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  // Lo que mueve un [data-reveal] al entrar (GSAP): se descuenta, para medir dónde quedará.
  function sinEntrada(el, r) {
    const rev = el.closest('[data-reveal]');
    if (!rev) return r;
    const t = getComputedStyle(rev).transform;
    if (!t || t === 'none') return r;
    const m = new DOMMatrix(t);
    return { left: r.left - m.e, right: r.right - m.e, top: r.top - m.f, bottom: r.bottom - m.f };
  }
  const plano = (r) => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
  // Los textos de una raíz: líneas de los bloques de texto y cajas de los controles, en coordenadas de la raíz.
  function textos(raiz, o) {
    const out = [];
    const dentro = (el) => !el.closest('.granos') && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
    for (const el of raiz.querySelectorAll('h1, h2, h3, p')) {
      if (!dentro(el)) continue;
      const rg = document.createRange();
      rg.selectNodeContents(el);
      for (const r of rg.getClientRects()) if (r.width > 1 && r.height > 1) out.push(rel(sinEntrada(el, plano(r)), o));
    }
    for (const el of raiz.querySelectorAll('li, a, label, .btn, .estacion__linea')) {
      if (!dentro(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width && r.height) out.push(rel(sinEntrada(el, plano(r)), o));
    }
    return out;
  }
  const rel = (r, o) => ({ left: r.left - o.left, right: r.right - o.left, top: r.top - o.top, bottom: r.bottom - o.top });
  const toca = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

  // Personas de la foto del letrero en coordenadas de la raíz (object-fit: cover con su object-position, y el zoom lento
  // de la foto, hasta 1,07, alrededor de su centro).
  function personas(foto, o) {
    const img = foto && foto.querySelector('img');
    if (!img || !img.naturalWidth) return foto ? [rel(plano(foto.getBoundingClientRect()), o)] : [];
    const caja = foto.getBoundingClientRect();
    const bw = img.offsetWidth, bh = img.offsetHeight;
    const nw = img.naturalWidth, nh = img.naturalHeight;
    const k = Math.max(bw / nw, bh / nh);
    const W = nw * k, H = nh * k;
    const [px, py] = getComputedStyle(img).objectPosition.split(' ').map((v) => parseFloat(v) / 100);
    const L = (bw - W) * px, T = (bh - H) * py;
    const movil = /banda-m/.test(img.currentSrc || img.src);
    const z = 1.07;
    return PERSONAS.map(([a, b, c, d]) => {
      let y0 = b, y1 = d;
      if (movil) { y0 = (BANDA[0] + b * BANDA[1] - BANDA_M[0]) / BANDA_M[1]; y1 = (BANDA[0] + d * BANDA[1] - BANDA_M[0]) / BANDA_M[1]; }
      const r = { left: L + a * W, right: L + c * W, top: T + y0 * H, bottom: T + y1 * H };
      // el zoom (centro de la caja) y la caja del marco (recorta)
      const cx = bw / 2, cy = bh / 2;
      const zr = { left: cx + (r.left - cx) * z, right: cx + (r.right - cx) * z, top: cy + (r.top - cy) * z, bottom: cy + (r.bottom - cy) * z };
      return rel({ left: caja.left + Math.max(0, zr.left), right: caja.left + Math.min(bw, zr.right), top: caja.top + Math.max(0, zr.top), bottom: caja.top + Math.min(bh, zr.bottom) }, o);
    }).filter((r) => r.right > r.left && r.bottom > r.top);
  }

  /* ── Escenas ───────────────────────────────── */
  function formatoDe(nombre) {
    if (nombre === 'espacio') return mq('(min-width: 48rem)') ? 'ancho' : 'estrecho';
    return mq('(min-width: 64rem)') ? 'ancho' : mq('(min-width: 48rem)') ? 'medio' : 'estrecho';
  }

  function escena(nombre, raiz, anclas, protegidos, delanteFotos) {
    const formato = formatoDe(nombre);
    const C = COMPOSICION[nombre][formato];
    const o = raiz.getBoundingClientRect();
    const A = {};
    for (const [k, el] of Object.entries(anclas)) if (el) A[k] = rel(plano(k === 'cab' || k === 'sec' ? o : sinEntrada(el, el.getBoundingClientRect())), o);
    const capa = (extra) => {
      const c = document.createElement('div');
      c.className = `granos granos--${nombre} granos--${extra}`;
      c.setAttribute('aria-hidden', 'true');
      return c;
    };
    const atras = capa('atras');
    const frente = capa('frente');
    raiz.prepend(atras);
    raiz.appendChild(frente);
    const ts = textos(raiz, o);
    // Rango de p (posición de la escena respecto al centro de la pantalla, −1..1): el letrero no baja de su sitio arriba
    // del todo; la sección del collage pasa por todo el rango.
    const vh = window.innerHeight;
    const P = nombre === 'cab' ? [-1, clamp((o.top + window.scrollY + o.height / 2 - vh / 2) / vh, -1, 1)] : [-1, 1];
    const prot = protegidos(o);
    const R = rem();
    const [dk, dx, dy] = C.desde;
    const D = A[dk] ? { x: A[dk].left + dx * (A[dk].right - A[dk].left), y: A[dk].top + dy * (A[dk].bottom - A[dk].top) } : { x: 0, y: 0 };
    const piezas = [];
    // Cada pieza, o la primera de sus variantes (alt: cambios sobre ella, p. ej. más chica) que quepa.
    for (const c of C.piezas.flatMap((c) => [c, ...(c.alt || []).map((v) => ({ ...c, ...v, alt: null, de: c }))])) {
      if (c.de && piezas.some((p) => p.c === c.de)) continue;
      const ax = A[c.ax || c.a], ay = A[c.ay || c.a];
      if (!ax || !ay) continue;
      const [sx, sy, sw, sh] = SPRITES[c.s];
      const w = c.t * R, h = (w * sh) / sw;
      const cx = ax.left + c.x * (ax.right - ax.left) + (c.ox || 0) * R;
      const cy = ay.top + c.y * (ay.bottom - ay.top) + (c.oy || 0) * R;
      // Profundidad: parallax (px a p = ±1), cursor (px), entrada (px), flotación (px).
      const z = c.z;
      const par = reducido ? 0 : mezcla(-16, 44, z) * (formato === 'estrecho' ? 0.6 : formato === 'medio' ? 0.8 : 1);
      const cur = fino ? mezcla(3, 14, z) : 0;
      const ent = reducido ? 0 : mezcla(8, 18, z) * (formato === 'estrecho' ? 0.6 : 1);
      const flo = reducido ? 0 : mezcla(2, 5, z);
      // La caja girada del sprite y su sombra (abajo a la derecha, más lejos cuanto más cerca está el grano).
      const gr = (c.g * Math.PI) / 180;
      const bw = Math.abs(w * Math.cos(gr)) + Math.abs(h * Math.sin(gr));
      const bh = Math.abs(w * Math.sin(gr)) + Math.abs(h * Math.cos(gr));
      const som = { x: mezcla(0.04, 0.16, z) * w, y: mezcla(0.14, 0.5, z) * h, w: mezcla(0.8, 1.05, z) * Math.max(bw, w * 0.9), h: mezcla(0.4, 0.55, z) * bh };
      const caja = {
        left: Math.min(cx - bw / 2, cx + som.x - som.w / 2),
        right: Math.max(cx + bw / 2, cx + som.x + som.w / 2),
        top: cy - bh / 2,
        bottom: Math.max(cy + bh / 2, cy + som.y + som.h / 2),
      };
      // Parallax en el rango de p de la escena (el letrero solo sube: p de su valor arriba del todo a −1).
      const d0 = Math.min(P[0] * par, P[1] * par), d1 = Math.max(P[0] * par, P[1] * par);
      const mx = cur + ent + 4, my = cur * 0.7 + ent + flo + 4;
      const zona = { left: caja.left - mx, right: caja.right + mx, top: caja.top + d0 - my, bottom: caja.bottom + d1 + my };
      if (ts.some((t) => toca(zona, t))) continue;
      if (!c.atras && prot.some((p) => toca(zona, p))) continue;
      if (!c.atras && delanteFotos && delanteFotos(o).some((p) => toca(zona, p))) continue;
      const el = document.createElement('span');
      el.className = `grano${z >= 0.85 ? ' grano--cerca' : z >= 0.65 ? ' grano--medio' : z <= 0.15 ? ' grano--lejos' : ''}`;
      const st = el.style;
      st.width = `${w.toFixed(1)}px`;
      st.height = `${h.toFixed(1)}px`;
      st.setProperty('--z', z);
      st.setProperty('--g', `${c.g}deg`);
      st.setProperty('--flo', `${flo.toFixed(1)}px`);
      st.setProperty('--dur', `${(6.5 + ((piezas.length * 1.37) % 3)).toFixed(2)}s`);
      st.setProperty('--fase', `${(-piezas.length * 1.9).toFixed(2)}s`);
      // La entrada: desde la foto hacia su sitio (ent px), escalonada por la distancia al punto de salida.
      const vx = cx - D.x, vy = cy - D.y, vd = Math.hypot(vx, vy) || 1;
      st.setProperty('--ex', `${((-vx / vd) * ent).toFixed(1)}px`);
      st.setProperty('--ey', `${((-vy / vd) * ent).toFixed(1)}px`);
      st.setProperty('--retraso', `${Math.min(1.4, vd / 900).toFixed(2)}s`);
      st.setProperty('--sx', `${som.x.toFixed(1)}px`);
      st.setProperty('--sy', `${som.y.toFixed(1)}px`);
      st.setProperty('--sw', `${som.w.toFixed(1)}px`);
      st.setProperty('--sh', `${som.h.toFixed(1)}px`);
      st.setProperty('--so', mezcla(0.4, 0.16, z).toFixed(2));
      el.innerHTML = '<span class="grano__sombra"></span><span class="grano__vuelo"><span class="grano__img"></span></span>';
      const img = el.lastChild.firstChild.style;
      img.backgroundSize = `${((ATLAS[0] / sw) * 100).toFixed(3)}% ${((ATLAS[1] / sh) * 100).toFixed(3)}%`;
      img.backgroundPosition = `${((sx / (ATLAS[0] - sw)) * 100).toFixed(3)}% ${((sy / (ATLAS[1] - sh)) * 100).toFixed(3)}%`;
      (c.atras ? atras : frente).appendChild(el);
      piezas.push({ el, c: c.de || c, x: cx - w / 2, y: cy - h / 2, par, cur, zona });
    }
    if (location.search.includes('granos=zonas')) dibujarZonas(frente, piezas, ts, prot);
    return { nombre, raiz, capas: [atras, frente], piezas, visible: true, formato, rango: P };
  }

  function dibujarZonas(capa, piezas, ts, prot) {
    const caja = (r, color) => {
      const d = document.createElement('i');
      d.style.cssText = `position:absolute;left:${r.left}px;top:${r.top}px;width:${r.right - r.left}px;height:${r.bottom - r.top}px;outline:1px solid ${color};`;
      capa.appendChild(d);
    };
    ts.forEach((r) => caja(r, 'blue'));
    prot.forEach((r) => caja(r, 'red'));
    piezas.forEach((p) => caja(p.zona, 'green'));
  }

  function armar() {
    escenas.forEach((e) => e.capas.forEach((c) => c.remove()));
    escenas = [];
    const cab = document.querySelector('.estacion--privados');
    if (cab) {
      const foto = cab.querySelector('.privados__foto');
      escenas.push(escena('cab', cab, {
        cab, foto, ciudad: cab.querySelector('.estacion__ciudad'), h1: cab.querySelector('h1'), lede: cab.querySelector('.lede'),
        datos: cab.querySelector('.privados__datos'), btn: cab.querySelector('.btn--primary'), cotiza: cab.querySelector('.acciones .cta-link'),
      }, (o) => personas(foto, o)));
    }
    const gal = document.querySelector('.galeria--espejo');
    const sec = gal && gal.closest('section');
    if (sec) {
      escenas.push(escena('espacio', sec, {
        sec, head: sec.querySelector('.section__head'), gal,
        fa: gal.querySelector('.galeria__a'), fb: gal.querySelector('.galeria__b'), fc: gal.querySelector('.galeria__c'),
      }, (o) => [rel(plano(gal.querySelector('.galeria__c').getBoundingClientRect()), o)]));
    }
    estado.formato = escenas.length ? escenas[0].formato : null;
    for (const e of escenas) { estado[e.nombre] = e.piezas.length; estado.rangos[e.nombre] = e.rango.map((v) => +v.toFixed(4)); }
    // Se asientan: fuera (sin transición) → a su sitio (con transición), en el cuadro siguiente.
    if (!reducido) {
      entrada(true, true);
      requestAnimationFrame(() => requestAnimationFrame(() => entrada(false)));
    }
    escenas.forEach((e) => e.capas.forEach((c) => c.classList.add('is-lista')));
    observar();
    pintar();
    estado.listo = true;
  }

  function entrada(fuera, sinTransicion) {
    for (const e of escenas) for (const c of e.capas) {
      c.classList.toggle('sin-transicion', !!sinTransicion || !!(forzado && forzado.entrada));
      c.classList.toggle('is-fuera', fuera);
    }
  }

  /* ── Movimiento: parallax de scroll y cursor, en rAF solo mientras hace falta ── */
  const cursor = { x: 0, y: 0, tx: 0, ty: 0 };
  let io = null;
  function observar() {
    if (io) io.disconnect();
    if (reducido || !('IntersectionObserver' in window)) return;
    io = new IntersectionObserver((ent) => {
      for (const e of ent) { const s = escenas.find((x) => x.raiz === e.target); if (s) s.visible = e.isIntersecting; }
      pedir();
    }, { rootMargin: '15% 0px' });
    escenas.forEach((e) => io.observe(e.raiz));
  }
  function pintar() {
    const vh = window.innerHeight;
    let sigue = false;
    if (!forzado) {
      cursor.x += (cursor.tx - cursor.x) * 0.08;
      cursor.y += (cursor.ty - cursor.y) * 0.08;
      sigue = Math.abs(cursor.tx - cursor.x) + Math.abs(cursor.ty - cursor.y) > 0.002;
    }
    for (const e of escenas) {
      if (!e.visible && !forzado) continue;
      let p = 0;
      if (!reducido) {
        const r = e.raiz.getBoundingClientRect();
        p = clamp((r.top + r.height / 2 - vh / 2) / vh, -1, 1);
      }
      const cx = forzado && forzado.cx !== undefined ? forzado.cx : cursor.x;
      const cy = forzado && forzado.cy !== undefined ? forzado.cy : cursor.y;
      if (forzado && forzado.p !== undefined) p = forzado.p;
      for (const b of e.piezas) {
        const x = b.x - cx * b.cur;
        const y = b.y + p * b.par - cy * b.cur * 0.7;
        b.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      }
    }
    return sigue;
  }
  let raf = 0;
  function pedir() { if (!raf && !reducido) raf = requestAnimationFrame(bucle); }
  function bucle() { raf = 0; if (pintar()) pedir(); }
  if (!reducido) {
    window.addEventListener('scroll', pedir, { passive: true });
    if (fino) {
      window.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch') return;
        cursor.tx = clamp((e.clientX / window.innerWidth - 0.5) * 2, -1, 1);
        cursor.ty = clamp((e.clientY / window.innerHeight - 0.5) * 2, -1, 1);
        pedir();
      }, { passive: true });
    }
  }
  let reloj = 0;
  let ancho = window.innerWidth;
  window.addEventListener('resize', () => {
    clearTimeout(reloj);
    reloj = setTimeout(() => {
      if (window.innerWidth === ancho || !estado.listo) return;
      ancho = window.innerWidth;
      armar();
    }, 200);
  });
})();
