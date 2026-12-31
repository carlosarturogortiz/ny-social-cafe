/**
 * NY WORKCAFE — Brunch privados, "Nuestro espacio": Entrar al café (2026-12-30).
 * El dueño: "usa las imágenes de nuestro local y nos lleves en diferentes tomas en inmersión a sentirnos dentro del café,
 * mientras sacas algunas frases brutales que caracterizan el concepto". Cinco fotos reales del local, en el orden en que se
 * camina (la entrada, los arcos, la barra, las mesas, la ventana, y el salón otra vez), una frase por toma.
 * Lo pide cotiza.js después del load, nunca con movimiento reducido (queda la lista de fotos con su frase del HTML).
 *  1. El HTML pone .con-recorrido antes de pintar: reserva el alto y deja a la vista la primera toma. Aquí las fotos del
 *     HTML se turnan con el scroll (fundido y un acercamiento leve): es lo que se ve mientras carga o si no hay WebGL.
 *  2. Al acercarse (1,5 pantallas) pide lo que falta de cada toma (tools/media/recorrido-export.py): el mapa de cercanía y
 *     el fondo sin lo cercano. Cada foto se vuelve una malla con su relieve y otra detrás para lo que se destapa al
 *     moverse; las celdas que cruzan un borde se quitan (con un filo que se desvanece), para que nada se estire. Dos lienzos (tomas pares e impares) que
 *     se funden con opacity. Cuando están todas, .is-viva.
 *  3. La cámara avanza con el scroll (TAU lo suaviza) y nunca se detiene entre tomas; con ratón, además mira un poco hacia
 *     el cursor. El rAF solo corre mientras algo se mueve. En la primera toma se encienden las luces del salón.
 * NYWRecorrido.estado() y NYWRecorrido.forzar(s | null) (s: 0 a 6, la toma con su avance) son para las pruebas.
 */
(function () {
  'use strict';
  if (window.NYWRecorrido) return;
  const sec = document.getElementById('espacio');
  const escena = sec && sec.querySelector('.recorrido');
  const est = { estado: 'lejos', s: 0, toma: 0, quieto: true, variante: null, celdas: 0, forzado: null };
  let pedir = () => {};
  window.NYWRecorrido = {
    estado: () => ({ ...est }),
    forzar(s) { est.forzado = s == null ? null : +s; pedir(); },
  };
  if (!escena || !sec.classList.contains('con-recorrido')) { est.estado = 'quieto'; return; }

  const script = document.currentScript;
  const base = (script && script.src ? script.src.replace(/js\/recorrido\.js(\?.*)?$/, '') : 'assets/') + 'img/recorrido/';
  const mqM = window.matchMedia('(max-aspect-ratio: 1/1)');
  const fino = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mezcla = (a, b, t) => a + (b - a) * t;
  const suave = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const TAU = 0.12;        // s: lo que se ve alcanza al scroll
  const FUNDE = 0.13;      // medio fundido entre dos tomas, en tomas
  const LEJOS = 0.12;      // cercanía de lo más lejano (1 = lo más cercano): el fondo del salón, unas 8 veces más lejos
  const FOCO = 0.75;       // distancia focal, en anchos de foto (gran angular de celular)
  const CORTE = [0.07, 0.11, 0.08, 0.07, 0.2]; // por foto: salto de cercanía entre vértices vecinos que ya es un borde
  // Cada toma: hacia dónde camina la cámara (punto de la foto que queda quieto), cuánto avanza (1 = hasta lo más cercano),
  // el acercamiento y el centro del encuadre, al empezar y al terminar.
  const CAMARA = {
    d: [
      { foto: 1, hacia: [0.52, 0.4], t: [0, 0.42], z: [1.04, 1.12], c: [[0.5, 0.5], [0.54, 0.47]] },
      { foto: 2, hacia: [0.72, 0.45], t: [0, 0.36], z: [1.05, 1.22], c: [[0.44, 0.5], [0.6, 0.47]] },
      { foto: 3, hacia: [0.52, 0.52], t: [0, 0.36], z: [1.05, 1.2], c: [[0.5, 0.42], [0.52, 0.56]] },
      { foto: 4, hacia: [0.5, 0.55], t: [0, 0.2], z: [1.02, 1.08], c: [[0.4, 0.5], [0.5, 0.58]] },
      { foto: 5, hacia: [0.56, 0.55], t: [0, 0.2], z: [1.08, 1.02], c: [[0.4, 0.5], [0.46, 0.5]] },
      { foto: 1, hacia: [0.55, 0.42], t: [0.36, 0.02], z: [1.14, 1.04], c: [[0.58, 0.46], [0.5, 0.5]] },
    ],
    m: [
      { foto: 1, hacia: [0.5, 0.42], t: [0, 0.4], z: [1.03, 1.08], c: [[0.3, 0.5], [0.62, 0.5]] },
      { foto: 2, hacia: [0.68, 0.45], t: [0, 0.34], z: [1.03, 1.1], c: [[0.34, 0.5], [0.72, 0.5]] },
      { foto: 3, hacia: [0.55, 0.52], t: [0, 0.3], z: [1.03, 1.1], c: [[0.36, 0.5], [0.6, 0.5]] },
      { foto: 4, hacia: [0.55, 0.35], t: [0, 0.3], z: [1.03, 1.08], c: [[0.36, 0.5], [0.66, 0.5]] },
      { foto: 5, hacia: [0.52, 0.52], t: [0, 0.26], z: [1.03, 1.12], c: [[0.42, 0.5], [0.54, 0.5]] },
      { foto: 1, hacia: [0.55, 0.42], t: [0.34, 0.02], z: [1.1, 1.03], c: [[0.7, 0.5], [0.58, 0.5]] },
    ],
  };
  const N = 6;
  const tomas = [...escena.querySelectorAll('.toma')];
  const fotos = tomas.slice(0, 5).map((li) => li.querySelector('img'));
  // La marcha: una raya por toma (decorativa).
  const marcha = document.createElement('div');
  marcha.className = 'recorrido__marcha';
  marcha.setAttribute('aria-hidden', 'true');
  marcha.innerHTML = '<i></i>'.repeat(N);
  escena.appendChild(marcha);
  const rayas = [...marcha.children];

  /* ── Las tomas del HTML: cuál está a la vista ── */
  function mostrar(i) {
    if (escena.classList.contains('is-lista') && i === est.toma) return;
    est.toma = i;
    tomas.forEach((li, k) => { li.classList.toggle('is-activa', k === i); li.classList.toggle('is-foto', k === i || (k === 0 && i === N - 1)); });
    escena.classList.add('is-lista');
  }

  /* ── WebGL ─────────────────────────────────── */
  const VS = `attribute vec2 a;attribute vec2 d;uniform float asp;uniform vec3 T;uniform vec2 v,esc;varying vec3 q;
void main(){q=vec3(a,d.y);float Z=1./mix(${LEJOS.toFixed(2)},1.,d.x);vec3 P=vec3((a-.5)*vec2(1.,asp)*Z/${FOCO.toFixed(2)},Z)-T;
vec2 p=(P.xy*${FOCO.toFixed(2)}-v*P.z)*esc;gl_Position=vec4(p.x,-p.y,P.z-.08,P.z);}`;
  // luz: 0 el salón apagado (solo un azul de noche), 1 encendido; primero los bombillos y los arcos, después lo demás.
  const FS = `precision mediump float;varying vec3 q;uniform sampler2D f;uniform float luz;
void main(){if(q.z<.03)discard;vec3 c=texture2D(f,q.xy).rgb;float l=dot(c,vec3(.3,.59,.11));float b=smoothstep(.62,.95,l)*smoothstep(0.,.45,luz);
vec3 n=l*vec3(.13,.15,.21);gl_FragColor=vec4(mix(n,c,max(b,smoothstep(.25,1.,luz))),q.z);}`;

  function lienzo(k) {
    const cv = document.createElement('canvas');
    cv.className = 'recorrido__lienzo';
    cv.setAttribute('aria-hidden', 'true');
    const gl = cv.getContext('webgl', { alpha: false, antialias: true, powerPreference: 'high-performance' });
    if (!gl) return null;
    const pr = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
      const sh = gl.createShader(t);
      gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(pr, sh);
    }
    gl.bindAttribLocation(pr, 0, 'a'); gl.bindAttribLocation(pr, 1, 'd');
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    gl.useProgram(pr);
    gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE);
    const u = {};
    for (const n of ['asp', 'T', 'v', 'esc', 'luz']) u[n] = gl.getUniformLocation(pr, n);
    cv.addEventListener('webglcontextlost', () => { if (lienzos && lienzos.some((L) => L.cv === cv)) apagar('sin-webgl'); });
    escena.insertBefore(cv, escena.firstChild.nextSibling);
    cv.style.zIndex = k;
    return { cv, gl, u, mallas: {}, clave: '' };
  }

  function textura(gl, img) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    return t;
  }

  // La malla de una capa: una rejilla con la cercanía de cada vértice; sin las celdas que cruzan un borde (corte).
  function malla(gl, cerca, pw, ph, nx, corte) {
    const ny = Math.round((nx * ph) / pw);
    const fila = nx + 1, n = fila * (ny + 1);
    const pos = new Float32Array(n * 4);
    const c = new Float32Array(n);
    for (let j = 0, k = 0; j <= ny; j++) for (let i = 0; i <= nx; i++, k++) {
      const x = Math.min(pw - 1, Math.round((i / nx) * pw)), y = Math.min(ph - 1, Math.round((j / ny) * ph));
      c[k] = cerca[y * pw + x];
      pos[k * 4] = i / nx; pos[k * 4 + 1] = j / ny; pos[k * 4 + 2] = c[k]; pos[k * 4 + 3] = 1;
    }
    const idx = new Uint16Array(nx * ny * 6);
    const filo = [];
    let m = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = j * fila + i, b = a + 1, d = a + fila, e = d + 1;
      if (corte && Math.max(c[a], c[b], c[d], c[e]) - Math.min(c[a], c[b], c[d], c[e]) > corte) { filo.push(a, b, d, e); continue; }
      idx[m++] = a; idx[m++] = b; idx[m++] = d; idx[m++] = b; idx[m++] = e; idx[m++] = d;
    }
    // El filo: transparente en el corte, a medias en el vértice siguiente.
    for (const k of filo) for (const v of [k - fila - 1, k - fila, k - fila + 1, k - 1, k + 1, k + fila - 1, k + fila, k + fila + 1]) if (v >= 0 && v < n) pos[v * 4 + 3] = Math.min(pos[v * 4 + 3], 0.55);
    for (const k of filo) pos[k * 4 + 3] = 0;
    const vb = gl.createBuffer(), ib = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx.subarray(0, m), gl.STATIC_DRAW);
    return { vb, ib, n: m };
  }

  let man = null, lienzos = null, gen = 0, cerca = false, raf = 0, antes = 0, s = null, W = 0, H = 0;
  const cursor = { x: 0, y: 0, tx: 0, ty: 0 };

  function imagen(src, k) {
    return new Promise((ok, mal) => {
      const img = new Image();
      img.src = src;
      img.decode().then(() => ok(img), () => {
        if (k >= 3) { mal(new Error(src)); return; }
        setTimeout(() => imagen(src, k + 1).then(ok, mal), [1500, 6000, 24000][k]);
      });
    });
  }
  async function foto(img) {
    img.loading = 'eager';
    if (!img.complete) await new Promise((ok) => { img.addEventListener('load', ok, { once: true }); img.addEventListener('error', ok, { once: true }); });
    if (img.naturalWidth) return img;
    return imagen(img.currentSrc || img.src, 0);
  }

  async function preparar() {
    const g = ++gen, v = mqM.matches ? 'm' : 'd';
    est.estado = 'cargando'; est.variante = v;
    escena.classList.remove('is-viva');
    try {
      if (!man) man = await fetch(base + 'manifest.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
      const datos = await Promise.all(man[v].map((_, k) => Promise.all([foto(fotos[k]), imagen(`${base}${v}/${k + 1}-fondo.webp`, 0), imagen(`${base}${v}/${k + 1}-prof.webp`, 0)])));
      if (g !== gen) return;
      if (!lienzos) {
        const L = [lienzo(0), lienzo(1)];
        if (!L[0] || !L[1]) { L.forEach((x) => x && x.cv.remove()); est.estado = 'sin-webgl'; return; }
        lienzos = L;
      }
      medir();
      est.celdas = 0;
      const cx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      for (let k = 0; k < 5; k++) {
        const M = man[v][k], [f, fondo, prof] = datos[k];
        cx.canvas.width = M.pw * 2; cx.canvas.height = M.ph;
        cx.drawImage(prof, 0, 0, M.pw * 2, M.ph);
        const px = cx.getImageData(0, 0, M.pw * 2, M.ph).data;
        const capa = [new Float32Array(M.pw * M.ph), new Float32Array(M.pw * M.ph)];
        let suma = 0;
        for (let y = 0; y < M.ph; y++) for (let x = 0; x < M.pw * 2; x++) {
          const d = px[(y * M.pw * 2 + x) * 4];
          suma += d;
          capa[x < M.pw ? 0 : 1][y * M.pw + (x % M.pw)] = d / 255;
        }
        // Un navegador que falsea la lectura del lienzo (privacidad) daría un relieve sin sentido: quedan las fotos.
        if (Math.abs(suma / (M.pw * 2 * M.ph) - M.media) > 6) { apagar('sin-lectura'); return; }
        const nx = Math.min(224, Math.floor(Math.sqrt((62000 * M.pw) / M.ph)));
        // La toma 1 (foto 1) va en el lienzo par; la 6, que la repite, en el impar.
        for (const L of k === 0 ? lienzos : [lienzos[k % 2]]) {
          const vieja = L.mallas[k + 1];
          if (vieja) { vieja.t.forEach((t) => L.gl.deleteTexture(t)); vieja.m.forEach((m) => { L.gl.deleteBuffer(m.vb); L.gl.deleteBuffer(m.ib); }); }
          const cerca_ = malla(L.gl, capa[0], M.pw, M.ph, nx, CORTE[k]);
          est.celdas += cerca_.n / 6;
          L.mallas[k + 1] = { asp: M.h / M.w, t: [textura(L.gl, fondo), textura(L.gl, f)], m: [malla(L.gl, capa[1].map((d) => Math.max(0, d - 0.012)), M.pw, M.ph, 72, 0), cerca_] };
          L.clave = '';
        }
        await new Promise((ok) => setTimeout(ok, 0)); // una toma por turno: no traba el scroll
        if (g !== gen) return;
      }
      est.estado = 'viva';
      s = null;
      escena.classList.add('is-viva');
      pedir();
    } catch (err) {
      if (g !== gen) return;
      apagar('sin-fotos');
    }
  }
  // Sin la cámara: las fotos del HTML, que se turnan con el scroll.
  function apagar(por) {
    gen++;
    est.estado = por;
    escena.classList.remove('is-viva');
    if (lienzos) { const L = lienzos; lienzos = null; L.forEach((x) => x.cv.remove()); }
  }

  function medir() {
    W = escena.clientWidth; H = escena.clientHeight;
    if (!lienzos) return;
    const k = Math.min(window.devicePixelRatio || 1, 2, 2200 / W);
    for (const L of lienzos) {
      const w = Math.round(W * k), h = Math.round(H * k);
      if (L.cv.width !== w || L.cv.height !== h) { L.cv.width = w; L.cv.height = h; L.gl.viewport(0, 0, w, h); }
      L.clave = '';
    }
  }

  // s: en qué toma va (0 a 6); negativo mientras la escena entra por abajo.
  function progreso() {
    if (est.forzado != null) return est.forzado;
    const r = sec.getBoundingClientRect();
    const arriba = parseFloat(getComputedStyle(escena).top) || 0;
    return clamp((arriba - r.top) / Math.max(1, r.height - H), -1, 1) * N;
  }

  function pintar(L, i, s) {
    const C = CAMARA[est.variante][i], M = L.mallas[C.foto];
    const u = s - i;
    // cada toma ya viene andando cuando aparece y sigue andando cuando se va
    const e = i === 0 ? clamp((u + 1) / 2.2, 0, 1) : i === N - 1 ? 1 - Math.pow(1 - clamp((u + 0.2) / 1.2, 0, 1), 1.6) : clamp((u + 0.2) / 1.4, 0, 1);
    const luz = i === 0 ? suave(-0.75, 0.2, u) : 1;
    const clave = [i, e.toFixed(4), luz.toFixed(3), cursor.x.toFixed(3), cursor.y.toFixed(3), W, H].join();
    if (clave === L.clave) return;
    L.clave = clave;
    const { gl, u: U } = L;
    const t = mezcla(C.t[0], C.t[1], e), z = mezcla(C.z[0], C.z[1], e);
    const va = W / H, asp = M.asp;
    // lo que se ve de la foto, en anchos de foto
    const vw = Math.min(1, asp * va) / z, vh = vw / va;
    const lx = Math.max(0, (1 - vw) / 2), ly = Math.max(0, (asp - vh) / 2);
    const cx = clamp(mezcla(C.c[0][0], C.c[1][0], e) - 0.5, -lx, lx), cy = clamp((mezcla(C.c[0][1], C.c[1][1], e) - 0.5) * asp, -ly, ly);
    gl.uniform1f(U.asp, asp);
    gl.uniform3f(U.T, (t * (C.hacia[0] - 0.5)) / FOCO + cursor.x * 0.022, (t * (C.hacia[1] - 0.5) * asp) / FOCO + cursor.y * 0.014, t);
    gl.uniform2f(U.v, cx, cy);
    gl.uniform2f(U.esc, 2 / vw, 2 / vh);
    gl.uniform1f(U.luz, luz);
    gl.clearColor(0.106, 0.102, 0.094, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    for (let c = 0; c < 2; c++) {
      gl.bindTexture(gl.TEXTURE_2D, M.t[c]);
      gl.bindBuffer(gl.ARRAY_BUFFER, M.m[c].vb);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, M.m[c].ib);
      gl.drawElements(gl.TRIANGLES, M.m[c].n, gl.UNSIGNED_SHORT, 0);
    }
  }

  function cuadro(ahora) {
    raf = 0;
    if (!cerca && est.forzado == null) { antes = 0; return; }
    const meta = progreso();
    const dt = antes ? Math.min(0.1, (ahora - antes) / 1000) : 1 / 60;
    antes = ahora;
    const k = 1 - Math.exp(-dt / TAU);
    if (s === null || est.forzado != null || Math.abs(meta - s) < 6e-4) s = meta; else s += (meta - s) * k;
    let sigue = s !== meta;
    if (fino) {
      const kc = 1 - Math.exp(-dt / 0.35);
      for (const e of ['x', 'y']) {
        const f = cursor['t' + e] - cursor[e];
        if (Math.abs(f) < 0.002) cursor[e] = cursor['t' + e]; else { cursor[e] += f * kc; sigue = true; }
      }
    }
    est.s = s;
    est.quieto = !sigue;
    const i = clamp(Math.floor(s), 0, N - 1);
    mostrar(i);
    rayas.forEach((r, n) => r.style.setProperty('--n', clamp(s - n, 0, 1).toFixed(3)));
    if (lienzos && est.estado === 'viva') {
      // dos tomas a la vez solo durante el fundido; el lienzo impar va encima
      let a = i, b = -1, m = 0;
      const borde = Math.round(s);
      if (borde > 0 && borde < N && Math.abs(s - borde) < FUNDE) { a = borde - 1; b = borde; m = suave(borde - FUNDE, borde + FUNDE, s); }
      pintar(lienzos[a % 2], a, s);
      if (b >= 0) pintar(lienzos[b % 2], b, s);
      const impar = b < 0 ? a % 2 : b % 2 ? m : 1 - m;
      lienzos[1].cv.style.opacity = impar.toFixed(3);
      lienzos[1].cv.style.visibility = impar > 0 ? 'visible' : 'hidden';
    }
    if (sigue) pedir(); else antes = 0;
  }
  pedir = () => { if (!raf) raf = requestAnimationFrame(cuadro); };

  new IntersectionObserver((es) => {
    cerca = es[es.length - 1].isIntersecting;
    if (!cerca) return;
    if (est.estado === 'lejos') { medir(); preparar(); }
    pedir();
  }, { rootMargin: '150% 0px' }).observe(sec);
  window.addEventListener('scroll', () => { if (cerca) pedir(); }, { passive: true });
  window.addEventListener('resize', () => { medir(); if (cerca) pedir(); });
  const girar = () => { if (est.estado !== 'lejos' && est.estado !== 'sin-webgl') preparar(); };
  if (mqM.addEventListener) mqM.addEventListener('change', girar); else mqM.addListener(girar);
  if (fino) {
    escena.addEventListener('pointermove', (e) => {
      const r = escena.getBoundingClientRect();
      cursor.tx = clamp(((e.clientX - r.left) / r.width - 0.5) * 2, -1, 1);
      cursor.ty = clamp(((e.clientY - r.top) / r.height - 0.5) * 2, -1, 1);
      pedir();
    }, { passive: true });
    escena.addEventListener('pointerleave', () => { cursor.tx = cursor.ty = 0; pedir(); });
  }
  // Con teclado: el enlace de la última toma la trae a la vista.
  tomas[N - 1].addEventListener('focusin', () => {
    if (progreso() >= N - 0.9) return;
    const y = window.scrollY + sec.getBoundingClientRect().bottom - H - (parseFloat(getComputedStyle(escena).top) || 0);
    if (window.NYWMotion && NYWMotion.lenis) NYWMotion.lenis.scrollTo(y, { immediate: true }); else window.scrollTo(0, y);
  });
})();
