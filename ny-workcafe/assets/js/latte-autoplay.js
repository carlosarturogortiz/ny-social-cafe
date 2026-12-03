/* NY Workcafe: la historia del Latte Frío en la sección hook de la home, como un vídeo corto (7,1 s) que se
   reproduce solo con el primer gesto de scroll.
   NYWLatte.init({ section, video, steps, marcas: [t02, t03], duracion })
   NYWLatte.saltar()       → al final de inmediato
   NYWLatte.verDeNuevo()   → vuelve arriba y reproduce otra vez
   NYWLatte.ANCHO          → la media query de la maqueta ancha (la misma del <style> y de los <picture> de la home)
   NYWLatte.estado()       → { estado, t } (diagnóstico)
   section.dataset.estado:
     inicio         K0 (la máquina de espresso) y el h1 (paso 01). Escucha el primer gesto de scroll
                    (rueda hacia abajo, arrastre hacia arriba con el dedo, ↓ / AvPág / Espacio / Fin) con la
                    página arriba del todo: no la mueve y arranca el vídeo.
     reproduciendo  La página queda bloqueada (html.latte-bloqueo: overflow hidden, y Lenis parado), nunca más
                    de duracion + 1 s. Los pasos 02 y 03 se activan por video.currentTime contra marcas.
                    Un segundo gesto (otro, no la inercia del primero), Esc o el botón "Saltar animación" van al
                    final; Tab nunca queda atrapado (si el foco sale del hook, la página se libera).
     final          Vídeo parado, K5 (con los tres pitillos), precios y CTA. La página sigue normal; el mismo botón
                    pasa a "Ver de nuevo". Volver arriba no la repite.
   Se va directo al final, sin bloqueo, con reduced motion, con un # en la dirección, con la página ya
   desplazada (posición restaurada), si el vídeo falla, si se pasa del tiempo o si la pestaña se oculta.
   Sin JS la maqueta estática de la home ya muestra el final (K5, los tres textos apilados, precios).
   Va después de motion.js, sin depender de GSAP; con Lenis (modo full) lo para mientras bloquea. */
(function () {
  'use strict';

  // Igual que las media queries del <style> de la home y de los <picture>: pantalla apaisada, con ratón.
  const ANCHO = '(min-width: 48rem) and (min-aspect-ratio: 1/1) and (not ((hover: none) and (pointer: coarse)))';
  const UMBRAL_DEDO = 10;     // px que debe subir el dedo para contar como gesto
  const SILENCIO_RUEDA = 200; // ms sin ruedas: el siguiente evento ya es otro gesto (la inercia no deja huecos así)

  const el = document.documentElement;
  let S = null; // estado interno de la única instancia

  const NYWLatte = {
    init,
    saltar: () => S && saltar(),
    verDeNuevo: () => S && verDeNuevo(),
    ANCHO,
    estado: () => (S ? { estado: S.estado, t: S.video ? S.video.currentTime : 0 } : { estado: null, t: 0 }),
  };
  window.NYWLatte = NYWLatte;

  function init(opts) {
    opts = opts || {};
    const section = opts.section;
    if (!section || S) return;
    const video = opts.video || section.querySelector('video');
    const pasos = [...(opts.steps || section.querySelectorAll('.latte-pasos > li'))];
    S = {
      section, video, pasos,
      marcas: opts.marcas || [2.0, 4.8],
      duracion: opts.duracion || 7.1,
      ctl: section.querySelector('.latte-ctl'),
      estado: null,
      sinVideo: false,
      armado: false,
      cargado: false,
      timer: 0, raf: 0,
      ultimaRueda: 0, gesto: 0, gestoInicial: -1, dedoY: 0, dedoLista: false,
      lockY: 0, movida: false,
    };
    headerClaro();
    marco();

    const modo = el.dataset.motion || (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduced' : 'full');
    if (modo === 'reduced' || !video) { // maqueta estática de CSS: ni pasos inertes ni botón
      S.sinVideo = true;
      return ponerEstado('final');
    }

    video.muted = true;
    video.playsInline = true;
    video.addEventListener('error', () => { S.sinVideo = true; if (S.estado !== 'final') final(); else controles(); });
    video.addEventListener('ended', () => { if (S.estado === 'reproduciendo') final(); });
    video.addEventListener('playing', () => section.classList.add('hay-video'));
    if (S.ctl) S.ctl.addEventListener('click', () => (S.estado === 'reproduciendo' ? saltar() : verDeNuevo()));
    matchMedia(ANCHO).addEventListener('change', () => {
      if (S.estado === 'reproduciendo') final();
      if (S.cargado) { video.src = fuente(); video.load(); }
      marco();
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden && S.estado === 'reproduciendo') final(); });
    addEventListener('pagehide', () => { if (S.estado === 'reproduciendo') final(); });

    // El vídeo se pide después del load: el póster (LCP) va primero.
    if (document.readyState === 'complete') cargar();
    else addEventListener('load', () => { cargar(); if (S.estado === 'inicio' && hayRestauracion()) directo(); }, { once: true });

    // Hash, o la página ya desplazada (posición restaurada): directo al final.
    if (location.hash || hayRestauracion()) return directo();
    activarPaso(1);
    ponerEstado('inicio');
    armar();
  }

  const hayRestauracion = () => window.scrollY > 2;
  const fuente = () => (matchMedia(ANCHO).matches ? S.video.dataset.srcEscritorio : S.video.dataset.srcMovil);

  function cargar() {
    if (S.cargado || !S.video) return;
    const src = fuente();
    if (!src) { S.sinVideo = true; return; }
    S.cargado = true;
    S.video.preload = 'auto';
    S.video.src = src;
  }

  /* ---- Estados ---- */
  function ponerEstado(e) {
    S.estado = e;
    S.section.dataset.estado = e;
    controles();
  }

  function controles() {
    const b = S.ctl;
    if (!b) return;
    const jugando = S.estado === 'reproduciendo';
    const repetible = S.estado === 'final' && !S.sinVideo;
    b.hidden = !(jugando || repetible);
    const texto = jugando ? 'Saltar animación' : 'Ver de nuevo';
    const t = b.querySelector('span');
    if (t && t.textContent !== texto) t.textContent = texto;
    const uso = b.querySelector('use');
    if (uso) uso.setAttribute('href', jugando ? '#arrow-right' : '#play');
  }

  function activarPaso(n) {
    if (S.paso === n) return;
    // Si el foco está en un paso que va a quedar inert, el navegador lo suelta al body: se pasa antes.
    const foco = document.activeElement;
    const pierde = !!foco && S.pasos.some((li, i) => i + 1 !== n && li.contains(foco));
    S.paso = n;
    S.section.dataset.paso = String(n);
    S.pasos.forEach((li, i) => {
      const on = i + 1 === n;
      li.toggleAttribute('data-activo', on);
      li.inert = !on;
    });
    if (pierde) {
      const destino = (S.ctl && !S.ctl.hidden && S.ctl) || S.pasos[n - 1].querySelector('a[href], button');
      if (destino) destino.focus({ preventScroll: true });
    }
  }

  function iniciar() {
    if (S.estado !== 'inicio') return;
    ponerEstado('reproduciendo');
    S.lockY = window.scrollY;
    S.gestoInicial = S.gesto;
    bloquear();
    cargar();
    const v = S.video;
    S.section.classList.remove('hay-video');
    activarPaso(1);
    clearTimeout(S.timer);
    // Tope duro: pase lo que pase con el vídeo, la página se libera pasado duracion + 1 s.
    S.timer = setTimeout(() => { if (S.estado === 'reproduciendo') final(); }, (S.duracion + 1) * 1000);
    // play() va ya, dentro del gesto del usuario: iOS Safari y el ahorro de datos de Android no cargan el
    // vídeo hasta que se llama a play() (y nunca disparan canplay antes), y fuera del gesto lo rechazan.
    // Mientras llega, el póster; los pasos empiezan a seguir el reloj cuando suena (playing).
    try { v.currentTime = 0; } catch (e) { /* aún sin metadatos: ya está en 0 */ }
    v.addEventListener('loadedmetadata', () => { if (S.estado === 'reproduciendo' && v.paused && v.currentTime > 0) { try { v.currentTime = 0; } catch (e) { /* nada */ } } }, { once: true });
    v.addEventListener('playing', tick, { once: true });
    const p = v.play();
    if (p && p.catch) p.catch(() => { if (S.estado === 'reproduciendo') final(); });
  }

  // Los pasos siguen a video.currentTime (mejor que timeupdate, que solo avisa cada ~250 ms).
  function tick() {
    cancelAnimationFrame(S.raf);
    if (S.estado !== 'reproduciendo') return;
    const t = S.video.currentTime;
    activarPaso(t >= S.marcas[1] ? 3 : t >= S.marcas[0] ? 2 : 1);
    S.raf = requestAnimationFrame(tick);
  }

  function final() {
    if (S.estado === 'final') return;
    clearTimeout(S.timer);
    cancelAnimationFrame(S.raf);
    S.video.pause(); // el vídeo se queda a la vista bajo K5: el fundido a K5 no deja ver K0 por debajo
    ponerEstado('final'); // antes que el paso: el foco puede pasar al botón "Ver de nuevo"
    activarPaso(3);
    desarmar();
    liberar();
  }

  // Al final sin haber reproducido nada (hash, posición restaurada, la página se movió por otra vía).
  function directo() {
    clearTimeout(S.timer);
    cancelAnimationFrame(S.raf);
    ponerEstado('final');
    activarPaso(3);
    desarmar();
  }

  function saltar() {
    if (S.estado === 'reproduciendo') final();
    else if (S.estado === 'inicio') directo();
  }

  function verDeNuevo() {
    if (S.sinVideo || el.dataset.motion === 'reduced') return;
    if (S.estado === 'reproduciendo') return;
    window.NYWMotion && NYWMotion.lenis ? NYWMotion.lenis.scrollTo(0, { immediate: true, force: true }) : window.scrollTo(0, 0);
    S.estado = 'inicio';
    S.movida = false;
    S.section.dataset.estado = 'inicio';
    armar();
    iniciar();
  }

  /* ---- Bloqueo del scroll ---- */
  const modalAbierto = () => { const m = document.getElementById('main-content'); return !!(m && m.inert); };

  function bloquear() {
    el.classList.add('latte-bloqueo');
    if (window.NYWMotion && NYWMotion.lenis) NYWMotion.lenis.stop();
  }
  function liberar() {
    el.classList.remove('latte-bloqueo');
    if (window.NYWMotion && NYWMotion.lenis && !modalAbierto()) NYWMotion.lenis.start();
  }

  /* ---- Gestos: solo se escucha mientras la historia no ha terminado ---- */
  const TECLAS = new Set(['ArrowDown', 'PageDown', ' ', 'End']);
  const enTope = () => window.scrollY <= 2;

  function armar() {
    if (S.armado) return;
    S.armado = true;
    addEventListener('wheel', onRueda, { capture: true, passive: false });
    addEventListener('touchstart', onDedoInicio, { capture: true, passive: true });
    addEventListener('touchmove', onDedo, { capture: true, passive: false });
    addEventListener('keydown', onTecla, true);
    addEventListener('scroll', onScroll, { passive: true });
  }
  function desarmar() {
    if (!S.armado) return;
    S.armado = false;
    removeEventListener('wheel', onRueda, true);
    removeEventListener('touchstart', onDedoInicio, true);
    removeEventListener('touchmove', onDedo, true);
    removeEventListener('keydown', onTecla, true);
    removeEventListener('scroll', onScroll);
  }

  function onRueda(e) {
    if (e.ctrlKey || modalAbierto()) return; // zoom con la rueda, o un cajón abierto
    if (S.estado === 'inicio') {
      if (!enTope() || e.deltaY <= 0 || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
      if (S.movida) return directo(); // la página ya se movió (foco): no se reproduce, y el scroll sigue su curso
      e.preventDefault();
      e.stopImmediatePropagation();
      S.ultimaRueda = e.timeStamp;
      return iniciar();
    }
    if (S.estado !== 'reproduciendo') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    // La inercia del primer gesto no deja silencios largos; un evento tras un silencio es otro gesto.
    const hueco = e.timeStamp - S.ultimaRueda;
    S.ultimaRueda = e.timeStamp;
    if (hueco > SILENCIO_RUEDA && Math.abs(e.deltaY) >= 1) saltar();
  }

  function onDedoInicio(e) {
    S.gesto++;
    S.dedoY = e.touches[0].clientY;
    S.dedoLista = true;
  }
  function onDedo(e) {
    if (modalAbierto() || !S.dedoLista || !e.touches.length) return;
    const dy = S.dedoY - e.touches[0].clientY; // > 0: el dedo sube (la página bajaría)
    if (S.estado === 'inicio') {
      if (!enTope() || dy <= 0) return;
      if (S.movida) return directo();
      if (e.cancelable) e.preventDefault();
      if (dy > UMBRAL_DEDO) iniciar();
      return;
    }
    if (S.estado !== 'reproduciendo') return;
    if (e.cancelable) e.preventDefault();
    if (S.gesto !== S.gestoInicial && Math.abs(dy) > UMBRAL_DEDO) saltar(); // otro dedo, otro gesto
  }

  function onTecla(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (S.estado === 'reproduciendo' && e.key === 'Escape') return saltar();
    if (!TECLAS.has(e.key) || modalAbierto()) return;
    // Un control con foco usa estas teclas para sí mismo (Espacio pulsa un botón, las flechas mueven un campo).
    const t = e.target;
    if (t && t.closest && t.closest('button, input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="button"], [role="tab"], [role="menuitem"], summary')) return;
    if (S.estado === 'inicio') {
      if (!enTope() || e.repeat) return;
      if (S.movida) return directo();
      e.preventDefault();
      return iniciar();
    }
    if (S.estado !== 'reproduciendo') return;
    e.preventDefault();
    if (!e.repeat) saltar(); // mantener la tecla pulsada es el mismo gesto
  }

  function onScroll() {
    // La página se movió por otra vía (ancla, foco con Tab, restauración tardía): ya no hay nada que reproducir arriba.
    const dy = Math.abs(window.scrollY - (S.estado === 'reproduciendo' ? S.lockY : 0));
    if (dy <= 4) return;
    // Un Tab que enfoca un control del hook (p. ej. un CTA bajo el pliegue) también mueve la página: sin
    // cambiar el contenido bajo sus dedos; eso sí, ya no se reproduce.
    if (S.estado === 'inicio') {
      const enHook = document.activeElement && S.section.contains(document.activeElement);
      if (enHook && window.scrollY < S.section.offsetHeight * 0.6) S.movida = true; else directo();
    }
    else if (S.estado === 'reproduciendo') final();
  }

  /* ---- Marco del fotograma 16:9 dibujado con cover dentro de .hook__media (precios bajo los vasos) ---- */
  function marco() {
    const media = S.section.querySelector('.hook__media');
    if (!media) return;
    const poner = () => {
      const w = media.clientWidth, h = media.clientHeight;
      if (!w || !h) return;
      const dw = Math.max(w, h * (16 / 9)), dh = dw * (9 / 16);
      const st = S.section.style;
      st.setProperty('--marco-x', ((w - dw) / 2).toFixed(1) + 'px');
      st.setProperty('--marco-y', ((h - dh) / 2).toFixed(1) + 'px');
      st.setProperty('--marco-w', dw.toFixed(1) + 'px');
      st.setProperty('--marco-h', dh.toFixed(1) + 'px');
    };
    poner();
    if ('ResizeObserver' in window) new ResizeObserver(poner).observe(media);
    else addEventListener('resize', poner);
  }

  /* ---- Header claro mientras el hook está debajo (todos los modos) ---- */
  function headerClaro() {
    const hook = S.section;
    const header = document.getElementById('site-header');
    if (!header) return;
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
    addEventListener('resize', () => {
      if (pendiente) return;
      pendiente = true;
      requestAnimationFrame(() => { pendiente = false; observar(); });
    });
    observar();
  }
})();
