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
 *  2. La bajada sigue el scroll, medido en svh: 0 cuando el borde de arriba de la escena llega al 90 % de la pantalla,
 *     1 cuando llega al 10 % (0,8 pantallas, sin fijar el scroll; al subir, retrocede). Lo que se ve persigue al scroll
 *     con un suavizado exponencial (TAU, igual a cualquier frecuencia de pantalla: un tirón del dedo o un paso de la
 *     rueda no se ven como salto). Al soltar el scroll sigue, en el mismo sentido, hasta el fotograma más cercano (menos
 *     de uno: entre dos, las torres altas quedarían con un fantasma) y ahí el rAF se detiene hasta el siguiente scroll.
 *     Entre dos fotogramas no se funden dos imágenes corridas: el lienzo WebGL lleva cada una a la cámara intermedia
 *     (las cámaras van en el manifest; el suelo es un plano a SUELO m, el horizonte queda quieto) y mezcla las dos ya
 *     alineadas. Sin WebGL, el fundido simple en 2D. Al final entra poco a poco el fijo nítido (la misma cámara). Las
 *     etiquetas (letreros verdes de las calles, referencias, el café) siguen sus anclas proyectadas por la cámara de
 *     cada fotograma (manifest) y aparecen en el último tramo.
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
  const TAU = 0.13;                    // s: constante de tiempo con que lo que se ve alcanza al scroll
  const QUIETO = 4e-4;                 // a menos de esto (0,3 px de scroll) se asienta y el rAF se detiene
  const PAUSA = 140;                   // ms sin scroll para posarse en un fotograma entero
  const TAU_POSAR = 0.22;              // s: más lento que TAU, como la inercia de la cámara
  const SUELO = 8;                     // m: altura del plano con que se alinean los fotogramas (azoteas bajas del centro)
  const ETIQUETAS = [0.64, 0.9];       // las etiquetas aparecen en este tramo de la bajada
  const FIJO = [0.9, 0.98];            // el fijo nítido entra en este (la cámara ya casi no se mueve)
  const FINAL = 0.98;
  const VUELO = 4;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const tramo = (p, [a, b]) => { const x = clamp((p - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const esperar = (k) => (k < 3 ? [1500, 6000, 24000][k] : 30000);

  const est = { estado: 'lejos', variante: null, n: 0, p: 0, meta: 0, destino: 0, quieto: true, pintor: null, dibujado: -1, forzado: null, pedidos: 0, fallos: 0,
    pintado: false, fijo: false, final: false };
  let man = null, V = null, pintor = null, lienzo = null, raf = 0, antes = 0, movido = 0, sentido = 1, posado = false, saltar = true, cerca = false, gen = 0, svh = 0, fijoImg = null;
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
    saltar = true;
    caja.classList.remove('is-pintado', 'is-final');
    escena.style.removeProperty('--fijo');
    fijoImg = null;
    if (pintor) pintor.limpiar();
  }

  // El lienzo y su pintor: WebGL (alinea los dos fotogramas) o, si no hay o se pierde el contexto, el fundido 2D.
  function montar(soloDos) {
    if (lienzo) lienzo.remove();
    lienzo = document.createElement('canvas');
    lienzo.className = 'ubicacion__lienzo';
    lienzo.setAttribute('aria-hidden', 'true');
    escena.insertBefore(lienzo, escena.querySelector('.ubicacion__etiquetas'));
    pintor = (!soloDos && pintorGL(lienzo)) || pintor2D(lienzo);
    est.pintor = pintor.tipo;
    est.dibujado = -1;
  }

  function pintor2D(cv) {
    const ctx = cv.getContext('2d');
    return {
      tipo: '2d',
      medir(w, h) { cv.width = w; cv.height = h; },
      limpiar() { ctx.clearRect(0, 0, cv.width, cv.height); },
      pintar(a, b, fr) {
        ctx.globalAlpha = 1;
        ctx.drawImage(cuadros[a].img, 0, 0, cv.width, cv.height);
        if (b < 0 || fr < 0.004) return;
        ctx.globalAlpha = fr;
        ctx.drawImage(cuadros[b].img, 0, 0, cv.width, cv.height);
        ctx.globalAlpha = 1;
      },
    };
  }

  // Para cada píxel de la cámara intermedia: su rayo toca el plano del suelo (o, por encima del horizonte, se va al
  // infinito: k = 0) y ese punto se busca en las dos fotos. La de adelante se acaba antes que el cuadro: ahí, la de atrás.
  const VS = 'attribute vec2 a;varying vec2 q;void main(){q=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
  const FS = `precision highp float;varying vec2 q;uniform sampler2D A,B;uniform mat3 M,MA,MB;uniform vec3 dA,dB,fA,fB,f;
uniform float alto,m;
vec2 en(vec3 d,mat3 R,vec3 g){vec3 c=d*R;return vec2(.5+c.x/c.z*g.x,.5-c.y/c.z*g.y);}
void main(){vec3 r=M*vec3((q.x-.5)/f.x,(q.y-.5)/f.y,1.);float k=max(0.,-r.z)/alto;
vec2 ua=en(r+k*dA,MA,fA),ub=en(r+k*dB,MB,fB);vec2 o=min(ub,1.-ub);
float w=m*mix(smoothstep(0.,.05,min(o.x,o.y)),1.,smoothstep(.9,1.,m));
gl_FragColor=vec4(mix(texture2D(A,ua).rgb,texture2D(B,ub).rgb,w),1.);}`;

  function pintorGL(cv) {
    if (!V.cam) return null;
    const gl = cv.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (!gl) return null;
    const pr = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
      const sh = gl.createShader(t);
      gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(pr, sh);
    }
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = {};
    for (const k of ['A', 'B', 'M', 'MA', 'MB', 'dA', 'dB', 'fA', 'fB', 'f', 'alto', 'm']) u[k] = gl.getUniformLocation(pr, k);
    gl.uniform1i(u.A, 0); gl.uniform1i(u.B, 1);
    // cuatro texturas en rotación: al bajar solo se sube la que entra
    const tex = [0, 1, 2, 3].map(() => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      return { t, i: -1, uso: 0 };
    });
    let reloj = 0;
    function poner(unidad, i) {
      gl.activeTexture(gl.TEXTURE0 + unidad);
      let x = tex.find((y) => y.i === i);
      if (!x) {
        x = tex.reduce((p, y) => (y.uso < p.uso ? y : p));
        gl.bindTexture(gl.TEXTURE_2D, x.t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, cuadros[i].img);
        x.i = i;
      } else gl.bindTexture(gl.TEXTURE_2D, x.t);
      x.uso = ++reloj;
    }
    // columnas: derecha, arriba, adelante (x al este, y al norte, z arriba)
    const base3 = (r, i) => {
      const sr = Math.sin(r), cr = Math.cos(r), si = Math.sin(i), ci = Math.cos(i);
      return [cr, -sr, 0, -sr * si, -cr * si, ci, sr * ci, cr * ci, si];
    };
    cv.addEventListener('webglcontextlost', () => {
      if (cv !== lienzo) return;
      montar(true); pintor.medir(V.w, V.h); pedirCuadro();
    });
    return {
      tipo: 'webgl',
      medir(w, h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); },
      limpiar() { for (const x of tex) x.i = -1; },
      pintar(a, b, fr) {
        if (b < 0) { b = a; fr = 0; }
        const A = V.cam[a], B = V.cam[b];
        // la altura sobre el suelo cambia en proporción constante (como entre fotogramas): el paso, en esa medida
        const z = (B[2] - SUELO) / (A[2] - SUELO);
        const g = Math.abs(z - 1) < 1e-3 ? fr : (1 - Math.pow(z, fr)) / (1 - z);
        const C = A.map((v, k) => v + (B[k] - v) * (k < 3 ? g : fr));
        const [sw, sh] = V.sensor;
        const foco = (c) => [c[5] / sw, c[5] / sh, 0];
        poner(0, a); poner(1, b);
        gl.uniformMatrix3fv(u.M, false, base3(C[3], C[4]));
        gl.uniformMatrix3fv(u.MA, false, base3(A[3], A[4]));
        gl.uniformMatrix3fv(u.MB, false, base3(B[3], B[4]));
        gl.uniform3f(u.dA, C[0] - A[0], C[1] - A[1], C[2] - A[2]);
        gl.uniform3f(u.dB, C[0] - B[0], C[1] - B[1], C[2] - B[2]);
        gl.uniform3fv(u.fA, foco(A)); gl.uniform3fv(u.fB, foco(B)); gl.uniform3fv(u.f, foco(C));
        gl.uniform1f(u.alto, C[2] - SUELO);
        gl.uniform1f(u.m, fr);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    };
  }

  function preparar() {
    const v = variante();
    if (est.variante === v && V) return;
    reiniciar();
    est.variante = v;
    V = man[v];
    est.n = V.n;
    if (!pintor) montar(false);
    pintor.medir(V.w, V.h);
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
    const g = gen, ahora = performance.now(), t = Math.round(est.meta * (est.n - 1));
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
    if (!fijoImg && (faltan === 0 || est.meta > 0.6)) cargarFijo(g, 0);
  }

  // p: el borde de arriba de la escena contra la pantalla (svh), de DESDE a HASTA.
  function progreso() {
    if (est.forzado != null) return est.forzado;
    const r = escena.getBoundingClientRect();
    return clamp((svh * DESDE - r.top) / (svh * (DESDE - HASTA)), 0, 1);
  }

  const listo = (i) => i >= 0 && i < est.n && cuadros[i] && cuadros[i].listo;
  // Los dos cargados a los lados de f (mientras llegan los demás, el salto entre ellos puede ser de varios).
  function dibujar(f) {
    let a = Math.floor(f), b = a + 1;
    while (a >= 0 && !listo(a)) a--;
    while (b < est.n && !listo(b)) b++;
    if (b >= est.n) b = -1;
    if (a < 0) { a = b; b = -1; }
    if (a < 0) return;
    const fr = b < 0 ? 0 : clamp((f - a) / (b - a), 0, 1);
    const clave_ = a + ':' + b + ':' + fr.toFixed(4);
    if (clave_ === est.dibujado) return;
    pintor.pintar(a, b, fr);
    est.dibujado = clave_;
    if (!est.pintado) { est.pintado = true; caja.classList.add('is-pintado'); }
  }

  // Las etiquetas: su ancla en el fotograma (interpolada entre los dos vecinos) y su opacidad (tramo final y visible).
  function etiquetar(f) {
    const a = Math.floor(f), b = Math.min(est.n - 1, a + 1), fr = f - a;
    const vis = tramo(est.p, ETIQUETAS);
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

  // A dónde va la imagen: con el scroll en marcha, a su sitio; en pausa, al fotograma entero que sigue en ese sentido
  // (o al que acaba de pasar, si está a menos de 0,15). Si al posarse quedó adelante del scroll, lo espera ahí: seguir
  // bajando nunca la hace retroceder.
  function destino(meta, posar) {
    const n = est.n - 1, x = meta * n;
    if (posar) { posado = true; return clamp(sentido > 0 ? Math.ceil(x - 0.15) : Math.floor(x + 0.15), 0, n) / n; }
    const adelante = (est.p - meta) * sentido * n;
    if (posado && adelante > 0 && adelante <= 1) return est.p;
    posado = false;
    return meta;
  }

  function cuadro(ahora) {
    raf = 0;
    if (!V || !cerca) { antes = 0; return; }
    const meta = progreso();
    const dt = antes ? Math.min(0.1, Math.max(0, (ahora - antes) / 1000)) : 1 / 60;
    antes = ahora;
    if (Math.abs(meta - est.meta) > 1e-4) { sentido = meta > est.meta ? 1 : -1; movido = ahora; est.meta = meta; bomba(); }
    est.meta = meta;
    const posar = est.forzado == null && ahora - movido >= PAUSA;
    est.destino = est.forzado != null ? meta : destino(meta, posar);
    // forzado (pruebas), el primer cuadro o tras cambiar de variante: directo; si no, lo persigue
    est.p = est.forzado != null || saltar || Math.abs(est.destino - est.p) < QUIETO ? est.destino
      : est.p + (est.destino - est.p) * (1 - Math.exp(-dt / (posar ? TAU_POSAR : TAU)));
    est.quieto = est.p === est.destino && (posar || est.forzado != null);
    const f = est.p * (est.n - 1);
    dibujar(f);
    if (est.pintado) { saltar = false; etiquetar(f); }
    if (est.fijo) escena.style.setProperty('--fijo', tramo(est.p, FIJO).toFixed(3));
    const fin = est.fijo && est.p >= FINAL;
    if (fin !== est.final) { est.final = fin; caja.classList.toggle('is-final', fin); }
    if (est.quieto) antes = 0; else pedirCuadro();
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
  window.addEventListener('scroll', pedirCuadro, { passive: true });
  if (window.ResizeObserver) new ResizeObserver(pedirCuadro).observe(document.body); // algo de arriba cambió de alto
  window.addEventListener('online', () => {
    for (const c of cuadros) if (c) c.hasta = 0;
    if (!man && est.estado === 'error') { caja.classList.remove('sin-capas'); traerManifest(0); }
    bomba();
  });
})();
