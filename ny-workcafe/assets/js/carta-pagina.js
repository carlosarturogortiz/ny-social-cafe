/* NY Workcafe: carta.html, el carrusel de "Recomendados de la casa" (sin librerías).
   Las tarjetas ya están en la página (las pinta el script en línea que sigue a la lista de datos #recomendados-datos).
   - La pista (ol.carrusel) se desliza con el dedo, el trackpad o la rueda horizontal; scroll-snap la deja en una tarjeta.
   - Los botones [data-carrusel="-1"|"1"] avanzan una tarjeta; en los extremos quedan aria-disabled (siguen enfocables:
     el foco no se pierde al llegar al final).
   - Con el foco en la pista: flechas izquierda/derecha una tarjeta, Inicio/Fin al principio y al final. Las flechas
     dentro de un selector de tamaño siguen siendo del selector.
   - Con movimiento reducido el desplazamiento es instantáneo. */
(function () {
  'use strict';

  const pista = document.getElementById('recomendados-lista');
  if (!pista) return;
  const botones = [...document.querySelectorAll('[data-carrusel]')];
  const reducido = window.matchMedia('(prefers-reduced-motion: reduce)');

  if (window.NYWCarta) window.NYWCarta.initAddControls(pista);

  // Lo que avanza un paso: el ancho de una tarjeta más el hueco entre tarjetas.
  function paso() {
    const [a, b] = pista.children;
    if (!a) return pista.clientWidth;
    return b ? b.offsetLeft - a.offsetLeft : a.offsetWidth;
  }
  const maximo = () => Math.max(0, pista.scrollWidth - pista.clientWidth);

  function ir(left) {
    pista.scrollTo({ left: Math.max(0, Math.min(maximo(), left)), behavior: reducido.matches ? 'auto' : 'smooth' });
  }
  // Desde la tarjeta encajada más cercana, para que dos clics seguidos no se queden a medio camino.
  function mover(dir) {
    const p = paso();
    const actual = Math.round(pista.scrollLeft / p);
    ir((actual + dir) * p);
  }

  function estado() {
    const x = pista.scrollLeft;
    const max = maximo();
    botones.forEach((b) => {
      const fin = Number(b.dataset.carrusel) < 0 ? x <= 2 : x >= max - 2;
      b.setAttribute('aria-disabled', String(fin));
    });
    pista.closest('.recomendados')?.classList.toggle('is-desplazable', max > 2);
  }

  botones.forEach((b) => b.addEventListener('click', () => {
    if (b.getAttribute('aria-disabled') === 'true') return;
    mover(Number(b.dataset.carrusel));
  }));

  pista.addEventListener('keydown', (e) => {
    if (e.target !== pista || e.altKey || e.ctrlKey || e.metaKey) return;
    const accion = { ArrowRight: () => mover(1), ArrowLeft: () => mover(-1), Home: () => ir(0), End: () => ir(maximo()) }[e.key];
    if (!accion) return;
    e.preventDefault();
    accion();
  });

  // El foco que entra en una tarjeta (Tab) la deja entera a la vista. Se comprueba dos fotogramas después, cuando el
  // navegador ya hizo su propio desplazamiento hacia el foco: ese desplazamiento no cae en un punto de encaje y el
  // scroll-snap podía volver a la tarjeta anterior, con el control enfocado casi fuera. Si ya se ve entera, nada.
  pista.addEventListener('focusin', (e) => {
    const li = e.target.closest('#recomendados-lista > li');
    if (!li) return;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!li.contains(document.activeElement)) return;
      const p = pista.getBoundingClientRect();
      const r = li.getBoundingClientRect();
      if (r.left >= p.left - 1 && r.right <= p.right + 1) return;
      ir(li.offsetLeft - pista.firstElementChild.offsetLeft);
    }));
  });

  let pendiente = false;
  const programar = () => {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => { pendiente = false; estado(); });
  };
  pista.addEventListener('scroll', programar, { passive: true });
  window.addEventListener('resize', programar);
  estado();

  window.NYWCarrusel = { estado: () => ({ x: pista.scrollLeft, max: maximo(), paso: paso() }) };
})();
