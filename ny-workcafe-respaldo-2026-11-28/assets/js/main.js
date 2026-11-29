/* ============================================
   NY WORKCAFE — MAIN JAVASCRIPT
   ============================================ */

(function () {
  'use strict';

  function init() {

    // ── NAV: Mobile toggle ─────────────────────
    const toggle   = document.getElementById('nav-toggle');
    const mobileNav = document.getElementById('mobile-nav');
    const body     = document.body;

    if (toggle && mobileNav) {
      toggle.addEventListener('click', () => {
        const isOpen = mobileNav.classList.toggle('open');
        toggle.setAttribute('aria-expanded', isOpen);
        body.style.overflow = isOpen ? 'hidden' : '';
      });

      // Close on outside click
      document.addEventListener('click', (e) => {
        if (mobileNav.classList.contains('open') &&
            !mobileNav.contains(e.target) &&
            !toggle.contains(e.target)) {
          mobileNav.classList.remove('open');
          body.style.overflow = '';
        }
      });
    }

    // ── NAV: Mobile dropdown toggles ───────────
    document.querySelectorAll('.mobile-toggle').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const sub = btn.nextElementSibling;
        const icon = btn.querySelector('.dropdown-icon');
        if (sub) sub.classList.toggle('open');
        if (icon) icon.textContent = sub.classList.contains('open') ? 'expand_less' : 'expand_more';
      });
    });

    // ── NAV: Desktop dropdown keyboard ─────────
    document.querySelectorAll('.nav-item').forEach(item => {
      const link = item.querySelector('.nav-link');
      link && link.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          item.classList.toggle('open');
        }
      });
    });

    // ── NAV: Desktop dropdown click (tablet support) ──
    document.querySelectorAll('.has-dropdown').forEach(link => {
      link.addEventListener('click', (e) => {
        const item = link.closest('.nav-item');
        if (!item) return;
        // Only intercept on touch/non-hover devices
        if (window.matchMedia('(hover: none)').matches) {
          e.preventDefault();
          const isOpen = item.classList.toggle('open');
          document.querySelectorAll('.nav-item').forEach(i => {
            if (i !== item) i.classList.remove('open');
          });
        }
      });
    });

    // Close dropdowns on click outside
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.nav-item')) {
        document.querySelectorAll('.nav-item.open').forEach(i => i.classList.remove('open'));
      }
    });

    // ── NAV: Desktop dropdown hover ──────────────
    // Escucha en el botón Y en el dropdown por separado.
    // El timer de 200ms cubre el gap físico entre ambos sin depender de :hover CSS.
    document.querySelectorAll('.nav-item').forEach(navItem => {
      const link     = navItem.querySelector('.nav-link.has-dropdown');
      const dropdown = navItem.querySelector('.nav-dropdown');
      if (!link || !dropdown) return;

      let timer;
      const show = () => {
        clearTimeout(timer);
        document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('open'));
        navItem.classList.add('open');
      };
      const hide = () => {
        timer = setTimeout(() => navItem.classList.remove('open'), 200);
      };

      link.addEventListener('mouseenter', show);
      link.addEventListener('mouseleave', hide);
      dropdown.addEventListener('mouseenter', show);
      dropdown.addEventListener('mouseleave', hide);
    });

    // ── ACTIVE NAV LINK ─────────────────────────
    const currentPage = window.location.pathname.split('/').pop() || 'index.html';
    document.querySelectorAll('.nav-link, .mobile-nav-link').forEach(link => {
      const href = link.getAttribute('href');
      if (href && (href === currentPage || href.endsWith(currentPage))) {
        link.classList.add('active');
        const parent = link.closest('.nav-item');
        if (parent) {
          const parentLink = parent.querySelector(':scope > .nav-link');
          if (parentLink) parentLink.classList.add('active');
        }
      }
    });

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
          const nav = document.getElementById('mobile-nav');
          if (nav && nav.classList.contains('open')) {
            nav.classList.remove('open');
            document.body.style.overflow = '';
          }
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
