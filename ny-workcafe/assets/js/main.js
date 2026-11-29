/* ============================================
   NY WORKCAFE — MAIN JAVASCRIPT
   ============================================ */

(function () {
  'use strict';

  // ── NAV: menú lateral en móvil ───────────────
  // Abre con #nav-toggle; se cierra con #nav-close, Escape, un enlace o un clic fuera.
  // Mientras está abierto, Tab no sale del panel; al cerrar, el foco vuelve al botón.
  function initMobileNav() {
    const toggle = document.getElementById('nav-toggle');
    const panel  = document.getElementById('mobile-nav');
    if (!toggle || !panel) return null;

    const isOpen = () => panel.classList.contains('is-open');

    function open() {
      panel.classList.add('is-open');
      toggle.setAttribute('aria-expanded', 'true');
      document.body.style.overflow = 'hidden';
      panel.querySelector('a[href], button')?.focus();
    }

    function close({ restoreFocus = true } = {}) {
      if (!isOpen()) return;
      panel.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
      document.body.style.overflow = '';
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
  // Botón con aria-expanded. Clic o Enter lo abre y lo cierra; con ratón también se abre al pasar.
  // Escape lo cierra y devuelve el foco; se cierra al sacar el foco o al hacer clic fuera.
  function initCartaMenu() {
    const item = document.querySelector('.nav__item--carta');
    const btn  = document.getElementById('nav-carta-btn');
    if (!item || !btn) return;

    let byHover = false;
    let timer;
    const set = (open) => {
      item.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', String(open));
      if (!open) byHover = false;
    };

    btn.addEventListener('click', () => {
      // Si se abrió al pasar el ratón, el clic lo fija en vez de cerrarlo.
      if (byHover) { byHover = false; return; }
      set(!item.classList.contains('is-open'));
    });

    if (window.matchMedia('(hover: hover)').matches) {
      item.addEventListener('mouseenter', () => {
        clearTimeout(timer);
        if (!item.classList.contains('is-open')) { set(true); byHover = true; }
      });
      item.addEventListener('mouseleave', () => {
        timer = setTimeout(() => set(false), 200);
      });
    }

    item.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && item.classList.contains('is-open')) { set(false); btn.focus(); }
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
      a.closest('.nav__item--carta')?.querySelector('.nav__carta-btn')?.classList.add('is-current');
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
    let maxTallas = 0;

    root.querySelectorAll('.add[data-product]').forEach((add) => {
      if (add.dataset.addReady) return;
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
        maxTallas = Math.max(maxTallas, tallas.length);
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
        const elegir = (i, enfocar) => {
          radios.forEach((r, j) => {
            r.setAttribute('aria-checked', String(i === j));
            r.tabIndex = i === j ? 0 : -1;
          });
          fijar(`${producto} (${radios[i].dataset.size})`, Number(radios[i].dataset.price));
          if (enfocar) radios[i].focus();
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
        if (add.hasAttribute('data-open-drawer')) NYWCart.openDrawer();
      });
    });

    // Todas las listas reservan el ancho del selector más largo de la página: los precios alinean.
    if (maxTallas) {
      root.querySelectorAll('.menu-list').forEach((l) => l.style.setProperty('--tallas', maxTallas));
    }
  }

  // ── CARTA: filtros por categoría ─────────────
  // [data-filter-group] > button[data-filter-btn="cafes"|"all"] deja ver solo los [data-category]
  // de esa categoría dentro de la misma sección; aria-pressed marca el filtro activo.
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
          if (filter === 'all' || item.dataset.category === filter) {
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
      b.addEventListener('click', () => { if (typeof NYWCart !== 'undefined') NYWCart.openDrawer(); });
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
