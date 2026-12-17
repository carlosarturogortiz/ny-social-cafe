/**
 * NY WORKCAFE — Brunch privados: lo que llega después del load, también con movimiento reducido (2026-12-15).
 * Lo pide cotiza.js en el load. Fuera del HTML y del CSS iniciales para no quitarle ancho de banda a la foto del letrero
 * (el LCP): primero añade assets/css/privados-capas.css y, cuando carga,
 *  1. la ventana de la finca (#incluye, [data-ventana] .ventana__marco): la penumbra, los dos postigos (cada uno con su
 *     frente y su dorso) y, encima, el marco con el alféizar y la matera (renders de tools/blender/privados.py, alt="").
 *     Quedan abiertos (--abre 1); privados.js, si se carga, los mueve con el scroll.
 *  2. "En todos los paquetes": cada icono pasa a span.incluye__taza (con el café que la llena y el chorro) y el texto a
 *     span.incluye__txt, para el hover (privados-capas.css). Los gestos de los iconos son de privados.js.
 * Al terminar: <html data-capas="listas">. Si el CSS no carga, no añade nada (la foto y los iconos siguen como estaban).
 */
(function () {
  'use strict';
  if (window.NYWCapas) return;
  window.NYWCapas = true;
  const script = document.currentScript;
  const base = script && script.src ? script.src.replace(/js\/privados-capas\.js(\?.*)?$/, '') : 'assets/';

  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = base + 'css/privados-capas.css';
  css.onload = () => {
    try {
      ventana();
      tazas();
    } catch (err) {
      if (window.console) console.warn('NYWCapas:', err);
    }
    document.documentElement.dataset.capas = 'listas';
  };
  css.onerror = () => { document.documentElement.dataset.capas = 'sin-css'; };
  document.head.appendChild(css);

  function ventana() {
    const m = document.querySelector('[data-ventana] .ventana__marco');
    if (!m || m.querySelector('.ventana__madera')) return;
    const img = (clase, archivo, w, h) => `<img class="${clase}" src="${base}img/privados/${archivo}" width="${w}" height="${h}" alt="" decoding="async">`;
    const postigo = (k) => `<span class="ventana__postigo ventana__postigo--${k}" aria-hidden="true"><span class="ventana__hoja">`
      + img('ventana__cara', `postigo-${k}-frente.webp`, 266, 725)
      + img('ventana__cara ventana__cara--dorso', `postigo-${k}-dorso.webp`, 266, 725) + '</span></span>';
    m.insertAdjacentHTML('beforeend', '<span class="ventana__sombra" aria-hidden="true"></span>' + postigo('i') + postigo('d')
      + img('ventana__madera', 'ventana-marco.webp', 840, 1006) + img('ventana__planta', 'ventana-planta.webp', 128, 282));
  }

  function tazas() {
    for (const li of document.querySelectorAll('#incluye .incluye li')) {
      const svg = li.querySelector('svg.icon');
      if (!svg || li.querySelector('.incluye__taza')) continue;
      const taza = document.createElement('span');
      taza.className = 'incluye__taza';
      taza.setAttribute('aria-hidden', 'true');
      taza.innerHTML = '<span class="incluye__cafe"></span><span class="incluye__chorro"></span>';
      li.insertBefore(taza, svg);
      taza.appendChild(svg);
      const txt = document.createElement('span');
      txt.className = 'incluye__txt';
      while (taza.nextSibling) txt.appendChild(taza.nextSibling);
      li.appendChild(txt);
    }
  }
})();
