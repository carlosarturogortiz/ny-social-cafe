/**
 * NY WORKCAFE — Carrito
 * Agregar, quitar y cambiar cantidades; cajón lateral; pedido por WhatsApp.
 * Depende de components.js (NYW.icon y el .float-group del footer), que se carga antes.
 */

const NYWCart = (function () {
  'use strict';

  const STORAGE_KEY = 'nyw_cart';
  const WA_NUMBER   = '573102017139';

  /* ── Estado ───────────────────────────────── */
  let items = load();

  function load() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
    catch { return []; }
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(items)); } catch (e) {}
  }

  /* ── API pública ──────────────────────────── */
  function add(name, price, qty = 1) {
    const existing = items.find(i => i.name === name);
    if (existing) {
      existing.qty += qty;
    } else {
      items.push({ name, price, qty });
    }
    save();
    render();
    animateBadge();
    showToast(`${name} agregado al carrito`, icono('check'));
  }

  function remove(name) {
    items = items.filter(i => i.name !== name);
    save();
    render();
  }

  function updateQty(name, delta) {
    const item = items.find(i => i.name === name);
    if (!item) return;
    item.qty = Math.max(1, item.qty + delta);
    save();
    render();
  }

  function total() {
    return items.reduce((sum, i) => sum + i.price * i.qty, 0);
  }

  function count() {
    return items.reduce((sum, i) => sum + i.qty, 0);
  }

  function getItems() { return items; }

  /* ── Pedido por WhatsApp ──────────────────── */
  function checkout() {
    if (items.length === 0) { showToast('Tu carrito está vacío'); return; }

    const lines = items.map(i => {
      const priceFormatted = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(i.price);
      return `• ${i.qty}x ${i.name} — ${priceFormatted} c/u`;
    });

    const totalFormatted = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(total());

    const msg = [
      'Hola, quiero hacer el siguiente pedido en NY Workcafe:',
      '',
      ...lines,
      '',
      `*Total estimado: ${totalFormatted}*`,
      '',
      '¿Pueden confirmar disponibilidad? 🙏'
    ].join('\n');

    const url = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank', 'noopener');
  }

  /* ── Marcado ──────────────────────────────── */
  const icono = (id) => (typeof NYW !== 'undefined' ? NYW.icon(id) : '');

  function drawerHTML() {
    return `
<div id="cart-overlay" class="cart-overlay" aria-hidden="true"></div>
<div id="cart-drawer" class="cart-drawer" role="dialog" aria-modal="true" aria-labelledby="cart-title" aria-hidden="true">
  <div class="cart-drawer__head">
    <h2 id="cart-title" class="cart-drawer__title">Tu pedido</h2>
    <button id="cart-close" class="icon-btn" type="button" aria-label="Cerrar carrito">${icono('x')}</button>
  </div>
  <div class="cart-drawer__body" id="cart-body"></div>
  <div class="cart-drawer__foot" id="cart-footer"></div>
</div>
<div id="cart-toast" class="cart-toast" role="status" aria-live="polite"></div>`;
  }

  function fabHTML() {
    return `
<button id="cart-fab" class="cart-fab" type="button" aria-label="Ver tu pedido">
  ${icono('shopping-cart')}
  <span id="cart-badge" class="cart-badge">0</span>
</button>`;
  }

  /* ── Pintar el cajón ──────────────────────── */
  const fmt = (n) => new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n);

  function render() {
    const body   = document.getElementById('cart-body');
    const footer = document.getElementById('cart-footer');
    if (!body || !footer) return;

    const cnt = count();
    [document.getElementById('cart-badge'), document.getElementById('cart-nav-badge')].forEach(b => {
      if (!b) return;
      b.textContent = cnt;
      b.classList.toggle('is-visible', cnt > 0);
    });

    if (items.length === 0) {
      body.innerHTML = `
        <div class="cart-empty">
          <p class="cart-empty__title">Tu carrito está vacío</p>
          <p>Elige algo de la carta y aparecerá aquí.</p>
        </div>`;
      footer.innerHTML = '';
      return;
    }

    body.innerHTML = items.map(item => {
      const n = escHtml(item.name);
      return `
      <div class="cart-item" data-name="${n}">
        <div class="cart-item__info">
          <span class="cart-item__name">${n}</span>
          <span class="cart-item__price">${fmt(item.price)} c/u</span>
        </div>
        <span class="cart-item__subtotal">${fmt(item.price * item.qty)}</span>
        <div class="cart-item__controls">
          <button class="qty-btn" type="button" data-action="dec" data-name="${n}" aria-label="Quitar uno: ${n}">${icono('minus')}</button>
          <span class="cart-qty">${item.qty}</span>
          <button class="qty-btn" type="button" data-action="inc" data-name="${n}" aria-label="Agregar uno: ${n}">${icono('plus')}</button>
          <button class="cart-item__remove" type="button" data-action="del" data-name="${n}" aria-label="Eliminar ${n}">${icono('trash-2')}</button>
        </div>
      </div>`;
    }).join('');

    footer.innerHTML = `
      <div class="cart-total">
        <span>Total estimado</span>
        <strong>${fmt(total())}</strong>
      </div>
      <p class="cart-total-note">Los precios son orientativos. Te confirmamos la disponibilidad por WhatsApp.</p>
      <button id="cart-checkout-btn" class="btn btn--primary cart-checkout-btn" type="button">
        ${icono('whatsapp')} Finalizar en WhatsApp
      </button>
      <button id="cart-clear-btn" class="cart-clear-link" type="button">Vaciar carrito</button>
    `;
  }

  /* ── Abrir y cerrar ───────────────────────── */
  let opener = null;
  const isOpen = () => document.getElementById('cart-drawer')?.classList.contains('is-open') ?? false;

  // `origen`: el control que lo abre (un elemento o el evento de clic). Hace falta en Safari, que no
  // enfoca un botón al hacer clic: sin él, al cerrar el foco no sabría a dónde volver.
  function openDrawer(origen) {
    const drawer  = document.getElementById('cart-drawer');
    const overlay = document.getElementById('cart-overlay');
    if (!drawer) return;
    const desde = origen instanceof Element ? origen : (origen && origen.currentTarget instanceof Element ? origen.currentTarget : null);
    if (!isOpen()) opener = desde || document.activeElement;
    drawer.classList.add('is-open');
    overlay?.classList.add('is-open');
    drawer.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    if (typeof NYW !== 'undefined') NYW.fondoInerte(true);
    document.getElementById('cart-close')?.focus();
  }

  function closeDrawer() {
    const drawer  = document.getElementById('cart-drawer');
    const overlay = document.getElementById('cart-overlay');
    if (!drawer || !isOpen()) return;
    drawer.classList.remove('is-open');
    overlay?.classList.remove('is-open');
    drawer.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    if (typeof NYW !== 'undefined') NYW.fondoInerte(false);
    if (opener && document.contains(opener)) opener.focus();
    opener = null;
  }

  // Tab no sale del cajón mientras está abierto.
  function keepFocusInside(e) {
    const drawer = document.getElementById('cart-drawer');
    const focusables = [...drawer.querySelectorAll('button, a[href]')];
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  /* ── Aviso al agregar ─────────────────────── */
  // #cart-toast es una región role="status" siempre presente: se llena, se muestra y,
  // al ocultarse, se vacía para que no quede un aviso viejo para el lector de pantalla.
  let toastTimer;
  let clearTimer;
  function showToast(msg, iconHTML = '') {
    const toast = document.getElementById('cart-toast');
    if (!toast) return;
    clearTimeout(toastTimer);
    clearTimeout(clearTimer);
    toast.innerHTML = `${iconHTML}<span>${escHtml(msg)}</span>`;
    toast.classList.add('is-visible');
    toastTimer = setTimeout(() => {
      toast.classList.remove('is-visible');
      clearTimer = setTimeout(() => { toast.textContent = ''; }, 600);
    }, 2800);
  }

  function animateBadge() {
    [document.getElementById('cart-badge'), document.getElementById('cart-nav-badge')].forEach(b => {
      if (!b) return;
      b.classList.remove('pop');
      void b.offsetWidth; // reinicia la animación
      b.classList.add('pop');
    });
  }

  /* ── Utilidad ─────────────────────────────── */
  function escHtml(str) {
    return String(str).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  /* ── Inicio ───────────────────────────────── */
  function init() {
    const wrap = document.createElement('div');
    wrap.innerHTML = drawerHTML();
    document.body.append(...wrap.children);

    // El botón del carrito vive en el grupo flotante del footer, junto a WhatsApp.
    wrap.innerHTML = fabHTML();
    const fab = wrap.firstElementChild;
    (document.querySelector('.float-group') || document.body).append(fab);

    fab.addEventListener('click', openDrawer);
    document.getElementById('cart-nav-btn')?.addEventListener('click', openDrawer);
    document.getElementById('cart-close')?.addEventListener('click', closeDrawer);
    document.getElementById('cart-overlay')?.addEventListener('click', closeDrawer);

    document.getElementById('cart-body')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const { name, action } = btn.dataset;
      if (action === 'inc') updateQty(name, 1);
      if (action === 'dec') updateQty(name, -1);
      if (action === 'del') remove(name);
      // Al repintar se pierde el foco: vuelve al mismo control o, si la fila ya no está, a Cerrar.
      const same = [...document.querySelectorAll('#cart-body [data-action]')]
        .find(b => b.dataset.action === action && b.dataset.name === name);
      (same || document.getElementById('cart-close'))?.focus();
    });

    document.getElementById('cart-footer')?.addEventListener('click', e => {
      if (e.target.closest('#cart-checkout-btn')) checkout();
      if (e.target.closest('#cart-clear-btn')) {
        items = [];
        save();
        render();
        document.getElementById('cart-close')?.focus();
      }
    });

    document.addEventListener('keydown', e => {
      if (!isOpen()) return;
      if (e.key === 'Escape') closeDrawer();
      if (e.key === 'Tab') keepFocusInside(e);
    });

    render();
  }

  return { init, add, remove, updateQty, total, count, getItems, checkout, openDrawer, closeDrawer, render };

})();

// Arranca cuando el DOM está listo
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', NYWCart.init);
} else {
  NYWCart.init();
}
