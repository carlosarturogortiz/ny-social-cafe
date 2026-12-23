/**
 * NY WORKCAFE — la home, "Bebidas calientes de 24 oz por $10.000" (section.ritual): el metro elevado de Nueva York al
 * atardecer (2026-12-18, el dueño: "que la inmersión del metro de Nueva York se vea REAL"). Render de Blender
 * (tools/blender/metro.py, exportado por tools/media/metro-export.py a assets/img/metro/). Lo pide un script en línea de
 * index.html después del load; aquí:
 *  1. Cuando el bloque está a ~1,5 pantallas, pide el manifest, la placa de su variante (d desde 64 rem, m por debajo: la
 *     escena sin el tren; la cámara no se mueve) y las capas del tren (alfa, recortadas a su caja): primero una de cada 4
 *     (y la última), luego el resto, dentro de una ventana alrededor del fotograma que toca; las lejanas se sueltan (la
 *     caché HTTP guarda los bytes) y una que falla se reintenta (1,5 s, 6 s, 24 s y luego cada 30 s, y al volver online).
 *  2. En cada rAF mientras está cerca (con o sin Lenis): el tren llega y frena según el scroll, medido contra la pantalla
 *     en svh (la barra del navegador móvil no lo hace saltar): fotograma 0 cuando el centro de la franja del tren parado
 *     llega al borde de abajo de la pantalla, el último cuando llega al 72 %; al subir, retrocede. Scroll corto
 *     (2026-12-23): ~0,28 pantallas de recorrido; antes, del borde de arriba de la franja asomando al centro en el 62 %
 *     (~0,5 pantallas). Se dibuja el fotograma
 *     cargado más cercano (decodificado antes: nunca un hueco), solo si está más cerca del objetivo que el que ya está.
 *     El primer dibujo se comprueba en un punto opaco del tren (sonda, hasta 4 rAF) antes de mostrar el lienzo.
 *  3. Movimiento reducido o sin JS: no corre nada; el <picture> muestra el tren parado (fijo.webp).
 * NYWRitual.estado() y NYWRitual.forzar(p | null) son para las pruebas (tests/ritual.spec.js).
 */
(function () {
  'use strict';
  if (window.NYWRitual) return;
  const sec = document.querySelector('[data-section="ritual"]');
  const bloque = sec && sec.querySelector('.ritual__xl');
  const metro = bloque && bloque.querySelector('.metro');
  const escena = metro && metro.querySelector('.metro__escena');
  const script = document.currentScript;
  const base = (script && script.src ? script.src.replace(/js\/ritual\.js(\?.*)?$/, '') : 'assets/') + 'img/metro/';
  const mqD = window.matchMedia('(min-width: 64rem)');
  const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches; // se lee una vez, como motion.js
  const VENTANA = 14, SUELTA = 22, VUELO = 4;
  const PARA = 0.72; // el tren parado cuando el centro de su franja llega a este alto de la pantalla (0 arriba, 1 abajo)
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const est = { estado: 'lejos', variante: null, n: 0, objetivo: 0, dibujado: -1, p: 0, forzado: null,
    pedidos: 0, fallos: 0, sondas: 0, pintado: false, placa: false };
  let man = null, V = null, ctx = null, lienzo = null, placa = null, raf = 0, cerca = false, gen = 0, svh = 0;
  let cuadros = [];

  window.NYWRitual = {
    estado: () => Object.assign({}, est, {
      reducido,
      cargados: cuadros.map((c, i) => (c && c.listo ? i : -1)).filter((i) => i >= 0),
      retenidos: cuadros.filter((c) => c && c.img).length,
    }),
    forzar: (p) => { est.forzado = p == null ? null : clamp(+p, 0, 1); pedirCuadro(); },
  };
  if (!escena) return;
  if (reducido) { est.estado = 'reducido'; return; }

  // svh: la altura de la pantalla sin la barra del navegador (una caja de 100svh; 100vh donde no hay svh).
  const regla = document.createElement('div');
  regla.setAttribute('aria-hidden', 'true');
  regla.style.cssText = 'position:fixed;left:0;top:0;width:0;height:100vh;height:100svh;visibility:hidden;pointer-events:none';
  document.body.appendChild(regla);
  const medir = () => { svh = regla.offsetHeight || window.innerHeight; };
  medir();

  const variante = () => (mqD.matches ? 'd' : 'm');
  const esperar = (k) => (k < 3 ? [1500, 6000, 24000][k] : 30000);

  function reiniciar() {
    gen++;
    for (const c of cuadros) if (c && c.img && !c.listo) c.img.src = '';
    cuadros = [];
    est.dibujado = -1; est.pintado = false; est.placa = false; est.sondas = 0;
    metro.classList.remove('is-pintado', 'is-placa');
    if (ctx) ctx.clearRect(0, 0, lienzo.width, lienzo.height);
  }

  function preparar() {
    const v = variante();
    if (est.variante === v && V) return;
    reiniciar();
    est.variante = v;
    V = man[v];
    est.n = V.n;
    if (!lienzo) {
      placa = new Image();
      placa.className = 'metro__placa';
      placa.alt = '';
      placa.decoding = 'async';
      lienzo = document.createElement('canvas');
      lienzo.className = 'metro__lienzo';
      escena.append(placa, lienzo);
      ctx = lienzo.getContext('2d');
    }
    lienzo.width = V.w;
    lienzo.height = V.h;
    cargarPlaca(gen, 0);
    bomba();
    pedirCuadro();
  }

  function cargarPlaca(g, k) {
    placa.src = base + est.variante + '/placa.webp';
    est.pedidos++;
    placa.decode().then(() => {
      if (g !== gen) return;
      est.placa = true;
      metro.classList.add('is-placa');
    }).catch(() => {
      if (g !== gen) return;
      est.fallos++;
      setTimeout(() => { if (g === gen) cargarPlaca(g, k + 1); }, esperar(k));
    });
  }

  // ¿Qué fotograma toca? El centro de la franja del tren parado (su caja en el último fotograma, sin la sombra) contra
  // la pantalla: 0 en el borde de abajo, 1 en PARA.
  function objetivo() {
    if (est.forzado != null) return est.forzado;
    const r = escena.getBoundingClientRect();
    const f = V.f[V.n - 1]; // la caja del tren parado, sin su sombra: [.., tx, ty, tw, th]
    const centro = r.top + r.height * ((f[7] + f[9] / 2) / V.h);
    return clamp((svh - centro) / Math.max(1, svh * (1 - PARA)), 0, 1);
  }

  const clave = (i) => i % 4 === 0 || i === est.n - 1;
  const quiere = (i) => clave(i) || Math.abs(i - est.objetivo) <= VENTANA;

  function cargar(i, g) {
    const c = cuadros[i] || (cuadros[i] = { img: null, listo: false, vuelo: false, intentos: 0, hasta: 0 });
    const img = new Image();
    img.decoding = 'async';
    c.img = img; c.vuelo = true;
    img.src = base + est.variante + '/f-' + String(i).padStart(3, '0') + '.webp';
    est.pedidos++;
    img.decode().then(() => {
      if (g !== gen || c.img !== img) return;
      c.vuelo = false; c.listo = true;
      bomba();
      pedirCuadro();
    }).catch(() => {
      if (g !== gen || c.img !== img) return;
      c.vuelo = false; c.img = null;
      est.fallos++;
      const t = esperar(c.intentos++);
      c.hasta = performance.now() + t;
      setTimeout(bomba, t + 20);
    });
  }

  // Pide lo que falta (las claves primero, luego por cercanía al objetivo) y suelta lo lejano.
  function bomba() {
    if (!V || !cerca) return;
    const g = gen, ahora = performance.now();
    let vuelo = 0;
    for (let i = 0; i < est.n; i++) {
      const c = cuadros[i];
      if (!c) continue;
      const d = Math.abs(i - est.objetivo);
      if (!clave(i) && i !== est.dibujado) {
        if (c.vuelo && d > VENTANA + 2) { c.img.src = ''; c.img = null; c.vuelo = false; }
        else if (c.listo && d > SUELTA) { c.img = null; c.listo = false; }
      }
      if (c.vuelo) vuelo++;
    }
    const orden = [];
    for (let i = 0; i < est.n; i++) if (quiere(i)) orden.push(i);
    orden.sort((a, b) => (clave(b) - clave(a)) || (Math.abs(a - est.objetivo) - Math.abs(b - est.objetivo)));
    for (const i of orden) {
      if (vuelo >= VUELO) break;
      const c = cuadros[i];
      if (c && (c.listo || c.vuelo || c.hasta > ahora)) continue;
      cargar(i, g);
      vuelo++;
    }
  }

  function dibujar(i) {
    const f = V.f[i];
    ctx.clearRect(0, 0, lienzo.width, lienzo.height);
    ctx.drawImage(cuadros[i].img, f[0], f[1], f[2], f[3]);
    est.dibujado = i;
    if (!est.pintado) sonda(0);
  }

  // La primera vez: ¿quedó el tren en el lienzo? (Safari a veces no pinta una imagen recién decodificada.)
  function sonda(k) {
    const i = est.dibujado, f = V.f[i];
    est.sondas++;
    let a = 0;
    try {
      const d = ctx.getImageData(f[4] - 2, f[5] - 2, 4, 4).data;
      for (let j = 3; j < d.length; j += 4) a += d[j];
    } catch (e) { a = 1; }
    if (a > 0 || k >= 4) { est.pintado = true; metro.classList.add('is-pintado'); return; }
    const g = gen;
    requestAnimationFrame(() => {
      const j = est.dibujado;
      if (g !== gen || j < 0 || !cuadros[j] || !cuadros[j].listo) return;
      ctx.clearRect(0, 0, lienzo.width, lienzo.height);
      ctx.drawImage(cuadros[j].img, V.f[j][0], V.f[j][1], V.f[j][2], V.f[j][3]);
      sonda(k + 1);
    });
  }

  function cuadro() {
    raf = 0;
    if (!V || !cerca) return;
    est.p = objetivo();
    const t = Math.round(est.p * (est.n - 1));
    if (t !== est.objetivo) { est.objetivo = t; bomba(); }
    let mejor = -1;
    for (let d = 0; d < est.n && mejor < 0; d++) {
      if (t - d >= 0 && cuadros[t - d] && cuadros[t - d].listo) mejor = t - d;
      else if (t + d < est.n && cuadros[t + d] && cuadros[t + d].listo) mejor = t + d;
    }
    const actual = est.dibujado >= 0 && cuadros[est.dibujado] && cuadros[est.dibujado].listo;
    if (mejor >= 0 && mejor !== est.dibujado && (!actual || Math.abs(mejor - t) < Math.abs(est.dibujado - t))) dibujar(mejor);
    pedirCuadro();
  }

  function pedirCuadro() { if (!raf && cerca && V) raf = requestAnimationFrame(cuadro); }

  function traerManifest(k) {
    est.estado = 'cargando';
    fetch(base + 'manifest.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((m) => {
      man = m;
      est.estado = 'lista';
      preparar();
    }).catch(() => {
      est.fallos++;
      if (k < 3) setTimeout(() => traerManifest(k + 1), esperar(k));
      else est.estado = 'error';
    });
  }

  new IntersectionObserver((es) => {
    for (const e of es) {
      cerca = e.isIntersecting;
      if (cerca && !man && est.estado === 'lejos') traerManifest(0);
      if (cerca && V) { bomba(); pedirCuadro(); }
    }
  }, { rootMargin: '150% 0px 150% 0px' }).observe(bloque);

  const alCambiar = () => { if (man) preparar(); };
  if (mqD.addEventListener) mqD.addEventListener('change', alCambiar); else mqD.addListener(alCambiar);
  window.addEventListener('resize', () => { medir(); pedirCuadro(); });
  window.addEventListener('online', () => {
    for (const c of cuadros) if (c) c.hasta = 0;
    if (man && V && !est.placa) cargarPlaca(gen, 0);
    if (!man && est.estado === 'error') traerManifest(0);
    bomba();
  });
})();
