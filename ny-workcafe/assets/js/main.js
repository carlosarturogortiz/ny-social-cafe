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

  function init() {

    const mobileNav = initMobileNav();
    initCartaMenu();
    markCurrentPage();
    initHeaderScroll();

    // ── REVEAL ON SCROLL ────────────────────────
    const revealEls = document.querySelectorAll('.reveal');
    if (revealEls.length && 'IntersectionObserver' in window) {
      const obs = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            obs.unobserve(entry.target);
          }
        });
      }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });
      revealEls.forEach(el => obs.observe(el));
    } else {
      revealEls.forEach(el => el.classList.add('visible'));
    }

    // ── MENU FILTER TABS ────────────────────────
    document.querySelectorAll('[data-filter-btn]').forEach(btn => {
      btn.addEventListener('click', () => {
        const group = btn.closest('[data-filter-group]');
        if (!group) return;
        group.querySelectorAll('[data-filter-btn]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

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

    // ── SMOOTH ANCHOR SCROLL + mobile menu close ─
    document.querySelectorAll('a[href^="#"]').forEach(a => {
      a.addEventListener('click', (e) => {
        const id = a.getAttribute('href').slice(1);
        const target = document.getElementById(id);
        if (target) {
          e.preventDefault();
          mobileNav?.close({ restoreFocus: false });
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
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

  // Run after header/footer have been injected
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
