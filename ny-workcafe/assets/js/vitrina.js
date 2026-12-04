/* NY Workcafe: motor de la vitrina de las cartas (escenario fijo + línea de metro).
   Marcado (lo que lleva cada carta con vitrina):
     main.linea--<página>                   color de la línea, --metro (no se llama --linea: ese es el separador fino del sitio)
     .estacion__linea                       círculo con la letra de la línea (de ahí se toma la letra)
     .carta__lista                          la lista; se envuelve en .vitrina si no lo está
     .vitrina > .vitrina__escenario[aria-hidden="true"][data-producto][data-talla] > .vitrina__pieza > img.vitrina__img
                                            + p.vitrina__rotulo (la primera fila ya va en el HTML: es el LCP; se adopta; si no tiene foto, va ahí su .vitrina__tarjeta)
     li.menu-row[data-img="assets/img/carta/<slug>"][data-img-alt]  (opcionales: data-rotulo = nombre en el escenario,
                                            data-encuadre = factor sobre el encuadre, p. ej. 0.8 para un vaso muy alto)
                                            el motor añade "-480.webp" / "-800.webp"; sin data-img, tarjeta de estación
     li.menu-row > img.menu-row__img[loading=lazy]   la imagen propia de la fila (movimiento reducido y sin JS)
   Con movimiento (html[data-motion] != reduced):
     - la fila activa es la de la lista visible cuyo centro queda más cerca del centro del área de lista
       (bajo el header en escritorio; bajo la franja del escenario en móvil), la que recibe el ratón o el foco
       y la de la talla que se acaba de elegir (evento `nyw:talla` de main.js);
     - el escenario cambia de imagen (~0,4 s: el vaso entra girando unos 10°) y escala por talla 0,78 / 0,885 / 1;
     - .linea une las estaciones de las filas visibles; se redibuja al filtrar.
   Con movimiento reducido el escenario se quita y las filas muestran su propia imagen; sin JS ya es así. */
(function () {
  'use strict';

  const ESCALA = { P: 0.78, M: 0.885, G: 1 }; // las mismas proporciones de la home; una sola talla no escala
  const SIZES = '(min-width: 64rem) 40vw, 62vw';
  const EASE = 'cubic-bezier(.22,1,.36,1)'; // --ease
  const BLOQUEO = 450; // ms: tras elegir una fila (foco, ratón, talla) el desplazamiento que provoca no la cambia
  const ANCHO = window.matchMedia('(min-width: 64rem)');

  function init(root = document) {
    const lista = root.querySelector('.carta__lista');
    if (!lista || lista.dataset.vitrina) return null;
    lista.dataset.vitrina = '1';
    const modo = window.NYWMotion ? window.NYWMotion.mode : window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduced' : 'full';

    // Movimiento reducido: sin escenario ni línea; cada fila ya trae su imagen en el HTML.
    if (modo === 'reduced') {
      root.querySelectorAll('.vitrina__escenario').forEach((e) => e.remove());
      return null;
    }

    let vitrina = lista.closest('.vitrina');
    if (!vitrina) {
      vitrina = document.createElement('div');
      vitrina.className = 'vitrina';
      lista.replaceWith(vitrina);
      vitrina.append(lista);
    }
    let escenario = vitrina.querySelector('.vitrina__escenario');
    if (!escenario) {
      escenario = document.createElement('div');
      escenario.className = 'vitrina__escenario';
      escenario.setAttribute('aria-hidden', 'true');
      escenario.innerHTML = '<div class="vitrina__pieza"></div><p class="vitrina__rotulo"><span class="linea-bullet"></span><span class="vitrina__nombre"></span><span class="vitrina__talla"></span></p>';
      vitrina.prepend(escenario);
    }
    const pieza = escenario.querySelector('.vitrina__pieza');
    const rotulo = escenario.querySelector('.vitrina__rotulo');
    const nombreEl = rotulo.querySelector('.vitrina__nombre');
    const tallaEl = rotulo.querySelector('.vitrina__talla');
    const bullet = rotulo.querySelector('.linea-bullet');
    const letraEl = document.querySelector('.estacion__linea');
    const letra = letraEl ? letraEl.textContent.trim() : '';
    bullet.textContent = letra;
    const cabecera = () => document.querySelector('.site-header');

    const filas = [...lista.querySelectorAll('.menu-row')];
    const animar = typeof Element.prototype.animate === 'function';

    // Estación de cada fila y la línea que las une.
    const estacion = (fila) => fila.querySelector(':scope > .vitrina__estacion');
    filas.forEach((fila) => {
      if (estacion(fila)) return;
      const e = document.createElement('span');
      e.className = 'vitrina__estacion';
      e.setAttribute('aria-hidden', 'true');
      fila.append(e);
    });
    const linea = document.createElement('div');
    linea.className = 'linea';
    linea.setAttribute('aria-hidden', 'true');
    linea.innerHTML = '<span class="linea__recorrido"></span>';
    lista.append(linea);

    const visible = (fila) => fila.offsetParent !== null;
    const visibles = () => filas.filter(visible);

    // Imagen del escenario de cada fila: una sola vez (el mismo elemento se vuelve a usar, sin nuevas peticiones).
    const imagenes = new Map();
    const primera = pieza.querySelector('.vitrina__img');
    function imagenDe(fila) {
      const base = fila.dataset.img;
      if (!base) return null;
      let img = imagenes.get(fila);
      if (img) return img;
      if (primera && fila === filas[0] && (primera.getAttribute('src') || '').indexOf(base) === 0) img = primera;
      else {
        img = new Image();
        img.className = 'vitrina__img';
        img.alt = '';
        img.decoding = 'async';
        img.width = 800;
        img.height = 1000;
        img.sizes = SIZES;
        img.srcset = `${base}-480.webp 480w, ${base}-800.webp 800w`;
        img.src = `${base}-800.webp`;
      }
      imagenes.set(fila, img);
      return img;
    }

    const tallaDe = (fila) => {
      const marcada = fila.querySelector('.size-picker__opt[aria-checked="true"]');
      return marcada ? marcada.dataset.size : null;
    };
    const nombreDe = (fila) => {
      if (fila.dataset.rotulo) return fila.dataset.rotulo; // cuando el título de la fila no basta fuera de su grupo ("En leche")
      const h = fila.querySelector('.menu-row__name');
      return h ? h.textContent.trim() : '';
    };

    // Tarjeta de estación: línea, grupo de la carta, nombre, descripción corta (si la fila la trae) y precio.
    function llenarTarjeta(t, fila) {
      const precio = fila.querySelector('[data-price-out]');
      const grupo = fila.closest('.menu-group');
      const titulo = grupo && grupo.querySelector('h2');
      const desc = fila.querySelector('.menu-row__desc');
      t.innerHTML = '<span class="linea-bullet"></span><span class="vitrina__kicker"></span><span class="vitrina__nombre"></span><span class="vitrina__desc"></span><span class="vitrina__precio"></span>';
      t.querySelector('.linea-bullet').textContent = letra;
      t.querySelector('.vitrina__kicker').textContent = titulo ? titulo.textContent.trim() : '';
      t.querySelector('.vitrina__nombre').textContent = nombreDe(fila);
      const d = t.querySelector('.vitrina__desc');
      if (desc) d.textContent = desc.textContent.trim(); else d.remove();
      t.querySelector('.vitrina__precio').textContent = precio ? precio.textContent : '';
      return t;
    }
    function tarjetaDe(fila) {
      const t = document.createElement('div');
      t.className = 'vitrina__tarjeta';
      return llenarTarjeta(t, fila);
    }

    // Si la primera fila no tiene foto, la tarjeta de estación también viene en el HTML (sin parpadeo al cargar) y se adopta.
    const tarjetaInicial = escenario.querySelector(':scope > .vitrina__tarjeta');
    let adoptada = false;
    let actual = primera || tarjetaInicial; // la pieza (imagen o tarjeta) que se ve
    let secuencia = 0;
    let activa = null;
    let desde = -Infinity; // instante de la última elección explícita (foco, ratón, talla)
    let direccion = 1;

    function entrar(el, dir) {
      el.getAnimations().forEach((a) => a.cancel());
      el.style.opacity = '';
      if (!animar) return;
      el.animate(
        [
          { opacity: 0, transform: `translateY(4%) rotate(${-9 * dir}deg) scale(0.93)` },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 420, easing: EASE, fill: 'backwards' }
      );
    }
    function salir(el, dir) {
      if (!animar) return el.remove();
      el.getAnimations().forEach((a) => a.cancel());
      const a = el.animate(
        [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: `translateY(-2%) rotate(${7 * dir}deg) scale(0.97)` },
        ],
        { duration: 260, easing: EASE, fill: 'forwards' }
      );
      a.finished.then(() => { if (el !== actual) el.remove(); }).catch(() => {});
    }
    function cambiarPieza(nueva, dir) {
      const vieja = actual;
      if (vieja === nueva) return;
      actual = nueva;
      // La tarjeta de estación va en el escenario (no en la pieza): no hereda el encuadre ni la escala de la talla.
      (nueva.classList.contains('vitrina__tarjeta') ? escenario : pieza).append(nueva); // la imagen actual es siempre la última de la pieza
      entrar(nueva, dir);
      if (vieja) salir(vieja, dir);
    }
    function cambiarRotulo(texto) {
      if (nombreEl.textContent !== texto) {
        nombreEl.textContent = texto;
        if (animar) rotulo.animate([{ opacity: 0, transform: 'translateY(0.5rem)' }, { opacity: 1, transform: 'none' }], { duration: 360, easing: EASE });
      }
    }

    // Pone una fila en escena.
    function activar(fila, explicita) {
      if (!fila) return;
      if (explicita) desde = performance.now();
      const talla = tallaDe(fila);
      const sinImagen = !fila.dataset.img;
      pieza.style.setProperty('--escala', String(sinImagen ? 1 : ESCALA[talla] || 1));
      pieza.style.setProperty('--ajuste', fila.dataset.encuadre || '1'); // encuadre propio de una pieza (el vaso alto de 24 oz)
      escenario.dataset.talla = talla || '';
      tallaEl.textContent = talla ? `Talla ${talla}` : '';
      if (fila === activa) {
        // Otra talla en la misma fila: en la tarjeta de estación cambia el precio.
        const precio = actual && actual.querySelector && actual.querySelector('.vitrina__precio');
        const salida = fila.querySelector('[data-price-out]');
        if (precio && salida) precio.textContent = salida.textContent;
        return;
      }
      const previa = activa;
      activa = fila;
      direccion = previa && filas.indexOf(fila) < filas.indexOf(previa) ? -1 : 1;
      filas.forEach((f) => f.classList.toggle('is-activa', f === fila));
      escenario.dataset.producto = fila.querySelector('.add[data-product]') ? fila.querySelector('.add').dataset.product : nombreDe(fila);
      cambiarRotulo(nombreDe(fila));

      const mio = ++secuencia;
      const img = imagenDe(fila);
      if (!img) {
        if (tarjetaInicial && actual === tarjetaInicial && !adoptada && fila === filas[0]) { adoptada = true; llenarTarjeta(tarjetaInicial, fila); }
        else cambiarPieza(tarjetaDe(fila), direccion);
      } else {
        // La imagen se muestra ya decodificada (sin parpadeo); si tarda, no se espera más de 700 ms.
        const lista_ = img.complete && img.naturalWidth ? Promise.resolve() : Promise.race([img.decode ? img.decode() : Promise.resolve(), new Promise((r) => setTimeout(r, 700))]).catch(() => {});
        lista_.then(() => { if (mio === secuencia) cambiarPieza(img, direccion); });
      }
      precargar(fila);
      progreso();
    }

    // Las vecinas visibles se piden antes de llegar a ellas: al seguir el desplazamiento el cambio es inmediato.
    function precargar(fila) {
      const v = visibles();
      const i = v.indexOf(fila);
      [v[i + 1], v[i - 1]].forEach((f) => f && imagenDe(f));
    }

    // Fila activa por posición: la visible más cercana al centro del área de lista (en móvil, bajo la franja
    // del escenario tal como esté; en escritorio, bajo el header). Arriba del todo, la primera fila.
    function porPosicion() {
      if (performance.now() - desde < BLOQUEO) return;
      const v = visibles();
      if (!v.length) return;
      const h = cabecera();
      const tope = ANCHO.matches ? (h ? h.getBoundingClientRect().bottom : 0) : escenario.getBoundingClientRect().bottom;
      const fondo = window.innerHeight;
      if (window.scrollY < 4) return activar(v[0]);
      const foco = (tope + fondo) / 2;
      let mejor = null;
      let dist = Infinity;
      v.forEach((f) => {
        const r = f.getBoundingClientRect();
        if (r.bottom < tope || r.top > fondo) return;
        const d = Math.abs(r.top + r.height / 2 - foco);
        if (d < dist) { dist = d; mejor = f; }
      });
      activar(mejor || v[0]);
    }

    let pendiente = false;
    function pedir() {
      if (pendiente) return;
      pendiente = true;
      requestAnimationFrame(() => { pendiente = false; porPosicion(); });
    }

    // Línea: de la primera a la última estación visible; el tramo recorrido llega hasta la activa.
    function centros() {
      const base = lista.getBoundingClientRect().top;
      return visibles().map((f) => {
        const r = estacion(f).getBoundingClientRect();
        return { fila: f, y: r.top + r.height / 2 - base };
      });
    }
    function dibujar() {
      const c = centros();
      if (c.length < 2) { linea.style.setProperty('--alto', '0px'); return; }
      const y0 = c[0].y;
      linea.style.setProperty('--y0', `${y0}px`);
      linea.style.setProperty('--alto', `${c[c.length - 1].y - y0}px`);
      progreso(c);
    }
    function progreso(c) {
      c = c || centros();
      if (c.length < 2) return;
      const alto = c[c.length - 1].y - c[0].y;
      const a = c.find((x) => x.fila === activa);
      linea.style.setProperty('--prog', a && alto > 0 ? ((a.y - c[0].y) / alto).toFixed(4) : '0');
    }

    // Filtros: cambia el conjunto de filas visibles (main.js oculta grupos): se redibuja y manda la primera visible.
    // Se comprueba al hacer clic en un filtro (main.js ya habrá aplicado el suyo: se registró antes) y también cuando
    // cambia el tamaño de la lista; así vale aunque el filtro cambie un grupo por otro de la misma altura.
    let firma = visibles().map((f) => filas.indexOf(f)).join();
    function revisarFiltro() {
      const nueva = visibles().map((f) => filas.indexOf(f)).join();
      if (nueva !== firma) {
        firma = nueva;
        const v = visibles();
        desde = -Infinity;
        if (v.length) activar(v[0]);
      }
      dibujar();
    }
    new ResizeObserver(revisarFiltro).observe(lista);
    document.querySelectorAll('[data-filter-btn]').forEach((b) => b.addEventListener('click', revisarFiltro));

    // Qué filas están en pantalla (para no medir las demás en cada desplazamiento).
    const io = new IntersectionObserver(pedir, { threshold: [0, 0.5, 1] });
    filas.forEach((f) => io.observe(f));
    window.addEventListener('scroll', pedir, { passive: true });
    window.addEventListener('resize', () => { dibujar(); pedir(); });

    // Elección explícita: ratón (movimiento real, no el que sintetiza el navegador al desplazar), foco y talla.
    let px = -1, py = -1;
    lista.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const mueve = Math.abs(e.clientX - px) + Math.abs(e.clientY - py) > 3;
      px = e.clientX; py = e.clientY;
      if (!mueve) return;
      const fila = e.target.closest && e.target.closest('.menu-row');
      if (fila && fila !== activa) activar(fila, true);
    });
    lista.addEventListener('focusin', (e) => {
      const fila = e.target.closest && e.target.closest('.menu-row');
      if (fila) activar(fila, true);
    });
    lista.addEventListener('nyw:talla', (e) => {
      const fila = e.target.closest && e.target.closest('.menu-row');
      if (fila) activar(fila, true);
    });

    dibujar();
    activar(filas.find(visible) || filas[0]);
    porPosicion();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(dibujar);
    return { activar, dibujar, filas };
  }

  window.NYWVitrina = { init };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => init());
  else init();
})();
