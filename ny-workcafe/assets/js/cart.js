/**
 * NY WORKCAFE — Cart System
 * Handles: add/remove/update items, drawer UI, WhatsApp checkout
 * Depends on: components.js (must be loaded first so NYW object exists)
 */

const NYWCart = (function () {
  'use strict';

  const STORAGE_KEY = 'nyw_cart';
  const WA_NUMBER   = '573102017139';

  /* ── State ────────────────────────────────── */
  let items = load();

  function load() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
    catch { return []; }
  }

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(items)); } catch (e) {}
  }

  /* ── Public API ───────────────────────────── */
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
    showToast(`✓ ${name} agregado al carrito`);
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

  /* ── WhatsApp Checkout ────────────────────── */
  function checkout() {
    if (items.length === 0) { showToast('Tu carrito está vacío 😌'); return; }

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

  /* ── Drawer HTML ──────────────────────────── */
  function cartHTML() {
    return `
<!-- CART DRAWER OVERLAY -->
<div id="cart-overlay" class="cart-overlay" aria-hidden="true"></div>

<!-- CART DRAWER -->
<aside id="cart-drawer" class="cart-drawer" role="complementary" aria-label="Carrito de compras" aria-hidden="true">
  <div class="cart-drawer-header">
    <div class="cart-drawer-title">
      <span class="material-symbols-outlined">shopping_cart</span>
      <h2>Tu Pedido</h2>
    </div>
    <button id="cart-close" class="cart-close-btn" aria-label="Cerrar carrito">
      <span class="material-symbols-outlined">close</span>
    </button>
  </div>

  <div class="cart-drawer-body" id="cart-body">
    <!-- items rendered by render() -->
  </div>

  <div class="cart-drawer-footer" id="cart-footer">
    <!-- total + checkout rendered by render() -->
  </div>
</aside>

<!-- FLOATING CART BUTTON -->
<button id="cart-fab" class="cart-fab" aria-label="Ver carrito de compras">
  <span class="material-symbols-outlined">shopping_cart</span>
  <span id="cart-badge" class="cart-badge" aria-live="polite">0</span>
</button>

<!-- TOAST NOTIFICATION -->
<div id="cart-toast" class="cart-toast" role="status" aria-live="polite"></div>
`;
  }

  /* ── Render items ─────────────────────────── */
  function render() {
    const body   = document.getElementById('cart-body');
    const footer = document.getElementById('cart-footer');
    const badge  = document.getElementById('cart-badge');
    if (!body || !footer) return;

    // Update badge
    const cnt = count();
    [badge, document.getElementById('cart-nav-badge')].forEach(b => {
      if (!b) return;
      b.textContent = cnt;
      b.classList.toggle('visible', cnt > 0);
    });

    if (items.length === 0) {
      body.innerHTML = `
        <div class="cart-empty">
          <span class="material-symbols-outlined cart-empty-icon">shopping_basket</span>
          <p>Tu carrito está vacío</p>
          <span>Agrega productos desde el menú</span>
        </div>`;
      footer.innerHTML = '';
      return;
    }

    const fmt = (n) => new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n);

    body.innerHTML = items.map(item => `
      <div class="cart-item" data-name="${escHtml(item.name)}">
        <div class="cart-item-info">
          <span class="cart-item-name">${escHtml(item.name)}</span>
          <span class="cart-item-price">${fmt(item.price)} c/u</span>
        </div>
        <div class="cart-item-controls">
          <button class="cart-qty-btn" data-action="dec" data-name="${escHtml(item.name)}" aria-label="Reducir cantidad">
            <span class="material-symbols-outlined">remove</span>
          </button>
          <span class="cart-qty">${item.qty}</span>
          <button class="cart-qty-btn" data-action="inc" data-name="${escHtml(item.name)}" aria-label="Aumentar cantidad">
            <span class="material-symbols-outlined">add</span>
          </button>
          <button class="cart-remove-btn" data-action="del" data-name="${escHtml(item.name)}" aria-label="Eliminar ${escHtml(item.name)}">
            <span class="material-symbols-outlined">delete</span>
          </button>
        </div>
        <div class="cart-item-subtotal">${fmt(item.price * item.qty)}</div>
      </div>
    `).join('');

    footer.innerHTML = `
      <div class="cart-total">
        <span>Total estimado</span>
        <strong>${fmt(total())}</strong>
      </div>
      <p class="cart-total-note">Los precios son orientativos. El negocio confirmará disponibilidad.</p>
      <button id="cart-checkout-btn" class="btn btn-gold cart-checkout-btn">
        <span class="material-symbols-outlined">chat</span>
        Finalizar en WhatsApp
      </button>
      <button id="cart-clear-btn" class="cart-clear-link">Vaciar carrito</button>
    `;

    // Attach footer events
    document.getElementById('cart-checkout-btn')?.addEventListener('click', checkout);
    document.getElementById('cart-clear-btn')?.addEventListener('click', () => {
      items = [];
      save();
      render();
    });

    // Attach item controls
    body.querySelectorAll('[data-action]').forEach(btn => {
      btn.addEventListener('click', () => {
        const name   = btn.dataset.name;
        const action = btn.dataset.action;
        if (action === 'inc') updateQty(name, 1);
        if (action === 'dec') updateQty(name, -1);
        if (action === 'del') remove(name);
      });
    });
  }

  /* ── Drawer open / close ──────────────────── */
  function openDrawer() {
    const drawer  = document.getElementById('cart-drawer');
    const overlay = document.getElementById('cart-overlay');
    drawer?.classList.add('open');
    overlay?.classList.add('open');
    drawer?.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeDrawer() {
    const drawer  = document.getElementById('cart-drawer');
    const overlay = document.getElementById('cart-overlay');
    drawer?.classList.remove('open');
    overlay?.classList.remove('open');
    drawer?.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  /* ── Toast notification ───────────────────── */
  let toastTimer;
  function showToast(msg) {
    const toast = document.getElementById('cart-toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2800);
  }

  /* ── Badge animation ──────────────────────── */
  function animateBadge() {
    const badge = document.getElementById('cart-badge');
    if (!badge) return;
    badge.classList.remove('pop');
    // Force reflow to restart animation
    void badge.offsetWidth;
    badge.classList.add('pop');
  }

  /* ── Helper ───────────────────────────────── */
  function escHtml(str) {
    return String(str).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  /* ── Init ─────────────────────────────────── */
  function init() {
    // Inject cart HTML into body
    const cartContainer = document.createElement('div');
    cartContainer.innerHTML = cartHTML();
    document.body.appendChild(cartContainer);

    // Events
    document.getElementById('cart-fab')?.addEventListener('click', openDrawer);
    document.getElementById('cart-close')?.addEventListener('click', closeDrawer);
    document.getElementById('cart-overlay')?.addEventListener('click', closeDrawer);

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeDrawer();
    });

    // Initial render
    render();
  }

  return { init, add, remove, updateQty, total, count, getItems, checkout, openDrawer, closeDrawer, render };

})();

// Auto-init when DOM ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', NYWCart.init);
} else {
  NYWCart.init();
}
