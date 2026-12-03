/* ============================================
   NY WORKCAFE — MAIN JAVASCRIPT
   ============================================ */

(function () {
  'use strict';

  // ── NAV: menú lateral en móvil ───────────────
  // Abre con #nav-toggle; se cierra con #nav-close, Escape, un enlace o un clic fuera.
  // Mientras está abierto, Tab no sale del panel y el resto de la página es inerte (NYW.fondoInerte);
  // al cerrar, el foco vuelve al botón.
  function initMobileNav() {
    const toggle = document.getElementById('nav-toggle');
    const panel  = document.getElementById('mobile-nav');
    if (!toggle || !panel) return null;

    const isOpen = () => panel.classList.contains('is-open');

    function open() {
      panel.classList.add('is-open');
      toggle.setAttribute('aria-expanded', 'true');
      document.body.style.overflow = 'hidden';
      if (typeof NYW !== 'undefined') NYW.fondoInerte(true);
      panel.querySelector('a[href], button')?.focus();
    }

    function close({ restoreFocus = true } = {}) {
      if (!isOpen()) return;
      panel.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
      document.body.style.overflow = '';
      if (typeof NYW !== 'undefined') NYW.fondoInerte(false);
      if (restoreFocus) toggle.focus();
    }

    toggle.addEventListener('click', () => (isOpen() ? close() : open()));
    document.getElementById('nav-close')?.addEventListener('click', () => close());
    panel.addEventListener('click', (e) => { if (e.target.closest('a[href]')) close({ restoreFocus: false }); });

    document.addEventListener('click', (e) => {
      if (isOpen() && !panel.contains(e.target) && !toggle.contains(e.target)) close({ restoreFocus: false });
    });

    document.addEventListener('keydown', (e) => {
      if (!isOpen()) return;
      if (e.key === 'Escape') { close(); return; }
      if (e.key !== 'Tab') return;
      const focusables = [...panel.querySelectorAll('a[href], button')];
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });

    // Si la ventana crece hasta escritorio con el panel abierto, se cierra.
    window.matchMedia('(min-width: 48rem)').addEventListener('change', (m) => { if (m.matches) close({ restoreFocus: false }); });

    return { close };
  }

  // ── NAV: "Carta" en escritorio ───────────────
  // Botón con aria-expanded. Con ratón se abre al pasar y se cierra al salir (200 ms de gracia).
  // Un clic de ratón sobre el menú abierto al pasar lo fija: ya no se cierra al salir, solo con
  // otro clic en el botón, un clic fuera, Escape o al sacar el foco. Con teclado (Enter o Espacio,
  // un clic con detail 0) el botón siempre abre y cierra, aunque el ratón lo haya abierto antes.
  function initCartaMenu() {
    const item = document.querySelector('.nav__item--carta');
    const btn  = document.getElementById('nav-carta-btn');
    if (!item || !btn) return;

    let fijado = false; // abierto por clic o fijado: no se cierra al sacar el ratón
    let timer;
    const abierto = () => item.classList.contains('is-open');
    const set = (open, fijar = false) => {
      clearTimeout(timer);
      item.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', String(open));
      fijado = open && fijar;
    };

    btn.addEventListener('click', (e) => {
      const conTeclado = e.detail === 0;
      if (abierto() && !fijado && !conTeclado) { set(true, true); return; } // abierto al pasar: se fija
      set(!abierto(), true);
    });

    if (window.matchMedia('(hover: hover)').matches) {
      item.addEventListener('mouseenter', () => {
        clearTimeout(timer);
        if (!abierto()) set(true);
      });
      item.addEventListener('mouseleave', () => {
        if (fijado) return;
        timer = setTimeout(() => set(false), 200);
      });
    }

    // En el documento y no solo en el menú: Safari no enfoca un botón al hacer clic, así que tras
    // abrirlo con el ratón el foco puede no estar dentro. El foco vuelve al botón si estaba dentro.
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !abierto()) return;
      const dentro = item.contains(document.activeElement);
      set(false);
      if (dentro) btn.focus();
    });
    item.addEventListener('focusout', (e) => {
      if (!item.contains(e.relatedTarget)) set(false);
    });
    document.addEventListener('click', (e) => {
      if (!item.contains(e.target)) set(false);
    });
  }

  // ── NAV: página actual y header con scroll ───
  function markCurrentPage() {
    const current = window.location.pathname.split('/').pop() || 'index.html';
    document.querySelectorAll('#site-header a[href], #mobile-nav a[href]').forEach((a) => {
      if (a.getAttribute('href') !== current || a.classList.contains('site-logo')) return;
      a.setAttribute('aria-current', 'page');
      // El botón "Carta" no es un enlace: dice con texto oculto que la página actual está en su menú.
      const carta = a.closest('.nav__item--carta')?.querySelector('.nav__carta-btn');
      if (carta && !carta.classList.contains('is-current')) {
        carta.classList.add('is-current');
        carta.insertAdjacentHTML('beforeend', '<span class="sr-only"> (sección actual)</span>');
      }
    });
  }

  function initHeaderScroll() {
    const header = document.getElementById('site-header');
    if (!header) return;
    let ticking = false;
    const update = () => { header.classList.toggle('is-scrolled', window.scrollY > 8); ticking = false; };
    window.addEventListener('scroll', () => {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }

  // ── CARTA: control "Agregar" con selector de tamaño ──
  // Marcado (igual en las 8 cartas):
  //   <div class="add" data-product="Americano" data-sizes='{"P":4500,"M":5500}'>
  //     <span class="add__price precio" data-price-out>$4.500</span>
  //     <button class="btn-add" type="button">…Agregar</button>
  //   </div>
  //   <div class="add" data-product="Espresso" data-price="4500" [data-open-drawer]>…</div>
  // Con data-sizes se pone delante del precio un radiogroup (una talla por botón, la primera
  // elegida) y al carrito llega `${product} (${talla})` con el precio de esa talla.
  const precioCO = (n) => '$' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  function initAddControls(root = document) {
    root.querySelectorAll('.add[data-product]').forEach((add) => {
      // Ya listo, o ya avisado como roto: no se repite en llamadas posteriores.
      if (add.dataset.addReady || add.dataset.addError) return;
      const producto = add.dataset.product;
      const boton = add.querySelector('.btn-add');
      if (!boton) return;

      // Datos de la fila: si están mal se avisa y se salta solo esta fila; las demás siguen.
      let tallas = null;
      try {
        if (add.dataset.sizes) {
          tallas = Object.entries(JSON.parse(add.dataset.sizes));
          if (!tallas.length || tallas.some(([, v]) => !Number.isFinite(Number(v)))) throw new Error('tallas sin precio');
        } else if (!Number.isFinite(Number(add.dataset.price)) || add.dataset.price === '') {
          throw new Error('data-price no es un número');
        }
      } catch (err) {
        console.warn(`NYW carta: "${producto}" no se inicializa (${err.message})`);
        add.dataset.addError = '1';
        return;
      }
      add.dataset.addReady = '1';

      let out = add.querySelector('[data-price-out]');
      if (!out) {
        out = document.createElement('span');
        out.className = 'add__price precio';
        out.setAttribute('data-price-out', '');
        add.insertBefore(out, boton);
      }

      let elegido; // { nombre, precio } que llegará al carrito
      const fijar = (nombre, precio) => {
        elegido = { nombre, precio };
        const texto = precioCO(precio);
        // Solo se escribe si cambia: al cargar no se anuncia nada.
        if (out.textContent !== texto) out.textContent = texto;
        boton.setAttribute('aria-label', `Agregar ${nombre}, ${texto}`);
      };

      if (tallas) {
        const grupo = document.createElement('div');
        grupo.className = 'size-picker';
        grupo.setAttribute('role', 'radiogroup');
        grupo.setAttribute('aria-label', `Tamaño de ${producto}`);
        const radios = tallas.map(([talla, precio]) => {
          const r = document.createElement('button');
          r.type = 'button';
          r.className = 'size-picker__opt';
          r.setAttribute('role', 'radio');
          r.setAttribute('aria-label', `${producto}, tamaño ${talla}, ${precioCO(precio)}`);
          r.textContent = talla;
          r.dataset.size = talla;
          r.dataset.price = precio;
          grupo.appendChild(r);
          return r;
        });
        // Foco itinerante: solo la talla elegida entra en el orden de tabulación.
        // `nyw:talla` avisa a la vitrina (vitrina.js) de qué talla se eligió; no se envía al fijar la primera.
        let inicial = true;
        const elegir = (i, enfocar) => {
          radios.forEach((r, j) => {
            r.setAttribute('aria-checked', String(i === j));
            r.tabIndex = i === j ? 0 : -1;
          });
          fijar(`${producto} (${radios[i].dataset.size})`, Number(radios[i].dataset.price));
          if (enfocar) radios[i].focus();
          if (!inicial) add.dispatchEvent(new CustomEvent('nyw:talla', { bubbles: true, detail: { talla: radios[i].dataset.size } }));
        };
        radios.forEach((r, i) => r.addEventListener('click', () => elegir(i, false)));
        grupo.addEventListener('keydown', (e) => {
          const i = radios.indexOf(document.activeElement);
          if (i < 0) return;
          const n = radios.length;
          const destino = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: n - 1 }[e.key];
          if (destino === undefined) return;
          e.preventDefault();
          elegir((destino + n) % n, true);
        });
        add.insertBefore(grupo, add.firstChild);
        elegir(0, false);
        inicial = false;
      } else {
        fijar(producto, Number(add.dataset.price));
      }
      // El precio es una región polite: quien toca una talla (ratón o táctil) oye el precio nuevo.
      // Se marca después del primer precio para no anunciar nada al cargar.
      out.setAttribute('aria-live', 'polite');
      out.setAttribute('aria-atomic', 'true');

      boton.addEventListener('click', () => {
        if (typeof NYWCart === 'undefined') return;
        NYWCart.add(elegido.nombre, elegido.precio);
        // Confirmación visible en el propio botón (el "+" pasa a check un momento);
        // el aviso del carrito, role="status", la anuncia a los lectores de pantalla.
        const uso = boton.querySelector('use');
        const original = uso && uso.getAttribute('href');
        boton.classList.add('is-added');
        if (uso) uso.setAttribute('href', original.replace(/#.*$/, '#check'));
        clearTimeout(boton._nywAdded);
        boton._nywAdded = setTimeout(() => {
          boton.classList.remove('is-added');
          if (uso) uso.setAttribute('href', original.replace(/#.*$/, '#plus'));
        }, 1400);
        if (add.hasAttribute('data-open-drawer')) NYWCart.openDrawer(boton);
      });
    });

    // Todas las listas reservan el ancho del selector más largo de la página: los precios alinean.
    // Se cuenta sobre todos los selectores del documento (no solo los de esta llamada), para que
    // un initAddControls(nodo) posterior no deje listas con anchos distintos.
    const maxTallas = Math.max(0, ...[...document.querySelectorAll('.add .size-picker')].map((g) => g.children.length));
    if (maxTallas) {
      document.querySelectorAll('.menu-list').forEach((l) => l.style.setProperty('--tallas', maxTallas));
    }
  }

  // ── CARTA: filtros por categoría ─────────────
  // [data-filter-group] > button[data-filter-btn="cafes"|"all"] deja ver solo los [data-category]
  // de esa categoría dentro de la misma sección; aria-pressed marca el filtro activo.
  // data-category admite varias categorías separadas por espacios (Brunch completo: "completo combos").
  function initFilters() {
    document.querySelectorAll('[data-filter-btn]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.classList.contains('active')));
      btn.addEventListener('click', () => {
        const group = btn.closest('[data-filter-group]');
        if (!group) return;
        group.querySelectorAll('[data-filter-btn]').forEach(b => { b.classList.remove('active'); b.setAttribute('aria-pressed', 'false'); });
        btn.classList.add('active');
        btn.setAttribute('aria-pressed', 'true');

        const filter = btn.dataset.filterBtn;
        group.closest('section, main, .menu-container')
             .querySelectorAll('[data-category]').forEach(item => {
          if (filter === 'all' || item.dataset.category.split(/\s+/).includes(filter)) {
            item.style.display = '';
          } else {
            item.style.display = 'none';
          }
        });
      });
    });
  }

  // ── PREGUNTAS FRECUENTES ─────────────────────
  // .faq__item > h3.faq__q > button[aria-expanded][aria-controls] + .faq__a#id
  // Cada pregunta abre y cierra la suya; el botón nativo ya responde a Enter y Espacio.
  function initFaq() {
    if (document.querySelector('.faq__q button[aria-controls]')) document.documentElement.classList.add('js-faq');
    document.querySelectorAll('.faq__q button[aria-controls]').forEach((btn) => {
      const item = btn.closest('.faq__item');
      btn.addEventListener('click', () => {
        const abrir = btn.getAttribute('aria-expanded') !== 'true';
        btn.setAttribute('aria-expanded', String(abrir));
        item.classList.toggle('is-open', abrir);
      });
    });
  }

  function init() {

    initMobileNav();
    initCartaMenu();
    markCurrentPage();
    initHeaderScroll();
    initFilters();
    initAddControls();
    initFaq();

    // Botones que abren el carrito (p. ej. "Ver mi pedido" al final de una carta).
    document.querySelectorAll('[data-open-cart]').forEach((b) => {
      b.addEventListener('click', () => { if (typeof NYWCart !== 'undefined') NYWCart.openDrawer(b); });
    });

    // ── COPY PHONE NUMBER ───────────────────────
    document.querySelectorAll('[data-copy-phone]').forEach(el => {
      el.addEventListener('click', () => {
        navigator.clipboard && navigator.clipboard.writeText('3102017139').then(() => {
          const original = el.textContent;
          el.textContent = '¡Copiado!';
          setTimeout(() => { el.textContent = original; }, 1800);
        });
      });
    });

  }

  // Para contenido que se pinte después de la carga (no hace falta en las cartas estáticas).
  window.NYWCarta = { initAddControls };

  // Run after header/footer have been injected
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
