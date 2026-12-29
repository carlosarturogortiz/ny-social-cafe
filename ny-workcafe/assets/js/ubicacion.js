/**
 * NY WORKCAFE — la home, "Te esperamos en la Calle 22 # 23-23" (section.invite): Del aire a la esquina (2026-12-28).
 * El dueño: "puede ayudar de guía para que los clientes conozcan nuestra ubicación". Una bajada de Blender
 * (tools/blender/ubicacion.py, con las calles y los edificios de OpenStreetMap y el relieve real; exportada por
 * tools/media/ubicacion-export.py a assets/img/ubicacion/) desde lo alto de Manizales al atardecer, con el Nevado del
 * Ruiz, hasta la Calle 22 frente al café: la esquina con la Carrera 23, la Catedral al frente, la Plaza de Bolívar
 * detrás y el pin dorado de NY Workcafe que aterriza en la puerta. Lo pide un script de index.html después del load:
 *  1. Cuando la escena está a ~1,5 pantallas (IntersectionObserver) pide el manifest y los fotogramas de su variante
 *     (d desde 48 rem, m por debajo; una de cada 3 primero, y la última), decodificados antes de dibujarse; luego el
 *     fijo (el plano final nítido). Un fotograma que falla se reintenta (1,5 s, 6 s, 24 s, luego cada 30 s y al volver
 *     online).
 *  2. En cada rAF mientras está cerca: la bajada sigue el scroll, medido en svh: 0 cuando el borde de arriba de la
 *     escena llega al 90 % de la pantalla, 1 cuando llega al 10 % (0,8 pantallas, sin fijar el scroll; al subir,
 *     retrocede). En el lienzo, el fotograma de abajo y encima el siguiente con la fracción como opacidad (fundido).
 *     Al final se funde el fijo nítido. Las etiquetas (letreros verdes de las calles, referencias, el café) siguen sus
 *     anclas proyectadas por la cámara de cada fotograma (manifest) y aparecen en el último tramo.
 *  3. Movimiento reducido, sin JS o pantallas bajas (< 30 rem de alto): el fijo con las etiquetas en su sitio (CSS).
 * NYWUbicacion.estado() y NYWUbicacion.forzar(p | null) son para las pruebas (tests/home-ubicacion.spec.js).
 */
(function () {
  'use strict';
  if (window.NYWUbicacion) return;
  const sec = document.querySelector('[data-section="invite"]');
  const caja = sec && sec.querySelector('.ubicacion');
  const escena = caja && caja.querySelector('.ubicacion__escena');
  const script = document.currentScript;
  const base = (script && script.src ? script.src.replace(/js\/ubicacion\.js(\?.*)?$/, '') : 'assets/') + 'img/ubicacion/';
  const mqD = window.matchMedia('(min-width: 48rem)');
  const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches; // se lee una vez, como motion.js
  const DESDE = 0.9, HASTA = 0.1;      // el borde de arriba de la escena: de 90 % a 10 % de la pantalla
  const ETIQUETAS = [0.7, 0.88];       // las etiquetas aparecen en este tramo de la bajada
  const FINAL = 0.985;                 // desde aquí, el fijo nítido encima del lienzo
  const VUELO = 4;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const esperar = (k) => (k < 3 ? [1500, 6000, 24000][k] : 30000);

  const est = { estado: 'lejos', variante: null, n: 0, p: 0, dibujado: -1, forzado: null, pedidos: 0, fallos: 0,
    pintado: false, fijo: false, final: false };
  let man = null, V = null, ctx = null, lienzo = null, raf = 0, cerca = false, gen = 0, svh = 0, fijoImg = null;
  let cuadros = [];
  const etiquetas = escena ? Array.from(escena.querySelectorAll('[data-ancla]')) : [];

  window.NYWUbicacion = {
    estado: () => Object.assign({}, est, {
      reducido,
      cargados: cuadros.map((c, i) => (c && c.listo ? i : -1)).filter((i) => i >= 0),
    }),
    forzar: (p) => { est.forzado = p == null ? null : clamp(+p, 0, 1); pedirCuadro(); },
  };
  if (!escena) return;
  if (reducido) { est.estado = 'reducido'; return; }

  const regla = document.createElement('div');
  regla.setAttribute('aria-hidden', 'true');
  regla.style.cssText = 'position:fixed;left:0;top:0;width:0;height:100vh;height:100svh;visibility:hidden;pointer-events:none';
  document.body.appendChild(regla);
  const medir = () => { svh = regla.offsetHeight || window.innerHeight; };
  medir();
  // Pantallas bajas: el fijo (la bajada no se leería entera).
  if (svh < 480) { est.estado = 'bajo'; caja.classList.add('sin-capas'); return; }

  const variante = () => (mqD.matches ? 'd' : 'm');

  function reiniciar() {
    gen++;
    for (const c of cuadros) if (c && c.img && !c.listo) c.img.src = '';
    cuadros = [];
    est.dibujado = -1; est.pintado = false; est.fijo = false; est.final = false;
    caja.classList.remove('is-pintado', 'is-final');
    fijoImg = null;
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
      lienzo = document.createElement('canvas');
      lienzo.className = 'ubicacion__lienzo';
      lienzo.setAttribute('aria-hidden', 'true');
      escena.insertBefore(lienzo, escena.querySelector('.ubicacion__etiquetas'));
      ctx = lienzo.getContext('2d');
    }
    lienzo.width = V.w;
    lienzo.height = V.h;
    bomba();
    pedirCuadro();
  }

  const clave = (i) => i % 3 === 0 || i === est.n - 1;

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

  function cargarFijo(g, k) {
    const img = new Image();
    img.decoding = 'async';
    img.src = base + est.variante + '/fijo.webp';
    fijoImg = img;
    est.pedidos++;
    img.decode().then(() => {
      if (g !== gen) return;
      est.fijo = true;
      pedirCuadro();
    }).catch(() => {
      if (g !== gen) return;
      est.fallos++;
      fijoImg = null;
      setTimeout(() => { if (g === gen && !est.fijo) cargarFijo(g, k + 1); }, esperar(k));
    });
  }

  // Pide lo que falta: las claves primero (0, 3, 6, … y la última), luego por cercanía a lo que toca; al final, el fijo.
  function bomba() {
    if (!V || !cerca) return;
    const g = gen, ahora = performance.now(), t = Math.round(est.p * (est.n - 1));
    let vuelo = 0, faltan = 0;
    for (const c of cuadros) if (c && c.vuelo) vuelo++;
    const orden = [];
    for (let i = 0; i < est.n; i++) orden.push(i);
    orden.sort((a, b) => (clave(b) - clave(a)) || (Math.abs(a - t) - Math.abs(b - t)));
    for (const i of orden) {
      const c = cuadros[i];
      if (c && c.listo) continue;
      faltan++;
      if (vuelo >= VUELO || (c && (c.vuelo || c.hasta > ahora))) continue;
      cargar(i, g);
      vuelo++;
    }
    if (!fijoImg && (faltan === 0 || est.p > 0.6)) cargarFijo(g, 0);
  }

  // p: el borde de arriba de la escena contra la pantalla (svh), de DESDE a HASTA.
  function progreso() {
    if (est.forzado != null) return est.forzado;
    const r = escena.getBoundingClientRect();
    return clamp((svh * DESDE - r.top) / (svh * (DESDE - HASTA)), 0, 1);
  }

  const listo = (i) => i >= 0 && i < est.n && cuadros[i] && cuadros[i].listo;
  // El cargado más cercano a i (hacia atrás primero: nunca se adelanta a lo que aún no toca).
  function cercano(i) {
    for (let d = 0; d < est.n; d++) {
      if (listo(i - d)) return i - d;
      if (listo(i + d)) return i + d;
    }
    return -1;
  }

  function dibujar(f) {
    const a = Math.floor(f), b = Math.min(est.n - 1, a + 1), fr = f - a;
    const ia = cercano(a);
    if (ia < 0) return;
    const ib = listo(b) && b !== ia ? b : -1;
    const clave_ = ia + ':' + ib + ':' + (ib < 0 ? 0 : Math.round(fr * 24));
    if (clave_ === est.dibujado) return;
    ctx.globalAlpha = 1;
    ctx.drawImage(cuadros[ia].img, 0, 0, lienzo.width, lienzo.height);
    if (ib >= 0 && fr > 0.02) {
      ctx.globalAlpha = Math.round(fr * 24) / 24;
      ctx.drawImage(cuadros[ib].img, 0, 0, lienzo.width, lienzo.height);
      ctx.globalAlpha = 1;
    }
    est.dibujado = clave_;
    if (!est.pintado) { est.pintado = true; caja.classList.add('is-pintado'); }
  }

  // Las etiquetas: su ancla en el fotograma (interpolada entre los dos vecinos) y su opacidad (tramo final y visible).
  function etiquetar(f) {
    const a = Math.floor(f), b = Math.min(est.n - 1, a + 1), fr = f - a;
    const vis = clamp((est.p - ETIQUETAS[0]) / (ETIQUETAS[1] - ETIQUETAS[0]), 0, 1);
    for (const e of etiquetas) {
      const k = e.dataset.ancla;
      const A = V.anclas[a][k], B = V.anclas[b][k];
      if (!A || !B) { e.style.opacity = '0'; continue; }
      const x = A[0] + (B[0] - A[0]) * fr, y = A[1] + (B[1] - A[1]) * fr;
      const ve = (A[2] ? 1 - fr : 0) + (B[2] ? fr : 0);
      e.style.setProperty('--x', x.toFixed(4));
      e.style.setProperty('--y', y.toFixed(4));
      e.style.opacity = (vis * ve * (x > 0.02 && x < 0.98 && y > 0.02 && y < 0.98 ? 1 : 0)).toFixed(3);
    }
    // si una etiqueta se saldría de la escena por un lado (en la bajada el pin y la Catedral pasan cerca del borde),
    // se corre su píldora (el palito y el punto siguen en el ancla); se lee después de escribir todas
    if (vis <= 0) return;
    const R = escena.getBoundingClientRect(), m = 8;
    const fuera = etiquetas.map((e) => {
      if (!(+e.style.opacity > 0)) return 0;
      const r = e.getBoundingClientRect();
      return r.left < R.left + m ? R.left + m - r.left : r.right > R.right - m ? R.right - m - r.right : 0;
    });
    etiquetas.forEach((e, k) => e.style.setProperty('--dx', fuera[k].toFixed(1) + 'px'));
  }

  function cuadro() {
    raf = 0;
    if (!V || !cerca) return;
    const p = progreso();
    const cambio = Math.abs(p - est.p) > 1e-4;
    est.p = p;
    if (cambio) bomba();
    const f = p * (est.n - 1);
    dibujar(f);
    if (est.pintado) etiquetar(f);
    const fin = est.fijo && p >= FINAL;
    if (fin !== est.final) { est.final = fin; caja.classList.toggle('is-final', fin); }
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
      else { est.estado = 'error'; caja.classList.add('sin-capas'); }
    });
  }

  new IntersectionObserver((es) => {
    for (const e of es) {
      cerca = e.isIntersecting;
      if (cerca && !man && est.estado === 'lejos') traerManifest(0);
      if (cerca && V) { bomba(); pedirCuadro(); }
    }
  }, { rootMargin: '150% 0px 150% 0px' }).observe(escena);

  const alCambiar = () => { if (man) preparar(); };
  if (mqD.addEventListener) mqD.addEventListener('change', alCambiar); else mqD.addListener(alCambiar);
  window.addEventListener('resize', () => { medir(); pedirCuadro(); });
  window.addEventListener('online', () => {
    for (const c of cuadros) if (c) c.hasta = 0;
    if (!man && est.estado === 'error') { caja.classList.remove('sin-capas'); traerManifest(0); }
    bomba();
  });
})();
