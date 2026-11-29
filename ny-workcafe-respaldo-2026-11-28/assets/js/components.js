/**
 * NY WORKCAFE — Componentes HTML compartidos
 * Incluir este archivo ANTES de main.js
 * Uso: document.getElementById('site-header').innerHTML = NYW.header('Inicio');
 */

const NYW = (function () {

  const NAV_ITEMS = [
    { label: 'Inicio', href: 'index.html' },
    {
      label: 'Bebidas', href: '#', dropdown: [
        { label: 'Bebidas Calientes',   href: 'bebidas-calientes.html',   icon: 'coffee' },
        { label: 'Bebidas Frías',       href: 'bebidas-frias.html',       icon: 'ac_unit' },
        { label: 'Bebidas Saludables',  href: 'bebidas-saludables.html',  icon: 'spa' },
        { label: 'Sodas Saborizadas',   href: 'sodas-saborizadas.html',   icon: 'local_bar' },
        { label: 'Jugos Naturales',     href: 'jugos-naturales.html',     icon: 'nutrition' },
      ]
    },
    { label: 'Brunch',          href: 'brunch.html' },
    { label: 'Panadería',       href: 'panaderia.html' },
    { label: 'Repostería',      href: 'reposteria.html' },
    { label: 'Brunch Privados', href: 'brunch-privados.html' },
    { label: 'Blog',            href: 'blog.html' },
    { label: 'Nosotros',        href: 'nosotros.html' },
  ];

  function buildDesktopNav() {
    return NAV_ITEMS.map(item => {
      if (item.dropdown) {
        const links = item.dropdown.map(d =>
          `<a href="${d.href}"><span class="material-symbols-outlined">${d.icon}</span>${d.label}</a>`
        ).join('');
        return `
          <li class="nav-item">
            <a href="${item.href}" class="nav-link has-dropdown">
              ${item.label}
              <span class="material-symbols-outlined">expand_more</span>
            </a>
            <div class="nav-dropdown" role="menu">${links}</div>
          </li>`;
      }
      return `<li class="nav-item"><a href="${item.href}" class="nav-link">${item.label}</a></li>`;
    }).join('');
  }

  function buildMobileNav() {
    return NAV_ITEMS.map(item => {
      if (item.dropdown) {
        const links = item.dropdown.map(d =>
          `<a href="${d.href}"><span class="material-symbols-outlined">${d.icon}</span>${d.label}</a>`
        ).join('');
        return `
          <li>
            <a href="#" class="mobile-nav-link mobile-toggle">
              ${item.label}
              <span class="material-symbols-outlined dropdown-icon">expand_more</span>
            </a>
            <div class="mobile-sub">${links}</div>
          </li>`;
      }
      return `<li><a href="${item.href}" class="mobile-nav-link">${item.label}</a></li>`;
    }).join('');
  }

  function header() {
    return `
<header class="site-header" role="banner">
  <div class="container">
    <a href="index.html" class="nav-logo" aria-label="NY Workcafe - Inicio">
      <img src="assets/img/logo.png" alt="NY Workcafe Logo" width="48" height="48">
      <div class="nav-logo-text">
        NY Workcafe
        <span>Specialty Coffee & Workspace</span>
      </div>
    </a>

    <nav class="nav-main" aria-label="Navegación principal">
      <ul class="nav-links">${buildDesktopNav()}</ul>
    </nav>

    <div class="nav-actions">
      <button id="cart-nav-btn" class="cart-nav-btn" aria-label="Ver carrito de compras" onclick="if(typeof NYWCart!=='undefined')NYWCart.openDrawer()" style="position:relative;display:flex;align-items:center;justify-content:center;width:42px;height:42px;border-radius:50%;background:rgba(75,46,43,0.07);border:none;cursor:pointer;transition:all 0.25s;color:var(--color-primary)">
        <span class="material-symbols-outlined" style="font-size:1.3rem">shopping_cart</span>
        <span id="cart-nav-badge" class="cart-badge" style="top:-2px;right:-2px"></span>
      </button>
      <a href="https://wa.me/573102017139" target="_blank" rel="noopener"
         class="btn btn-gold btn-sm" aria-label="Contáctanos por WhatsApp">
        <span class="material-symbols-outlined" style="font-size:1rem">chat</span>
        WhatsApp
      </a>
      <button class="nav-toggle" id="nav-toggle" aria-label="Abrir menú" aria-expanded="false" aria-controls="mobile-nav">
        <span class="material-symbols-outlined">menu</span>
      </button>
    </div>
  </div>
</header>

<nav class="mobile-nav" id="mobile-nav" aria-label="Menú móvil">
  <ul>${buildMobileNav()}</ul>
  <div style="margin-top:2rem;padding:1rem;border-top:1px solid rgba(75,46,43,0.1)">
    <a href="https://wa.me/573102017139" target="_blank" rel="noopener"
       class="btn btn-gold" style="width:100%;justify-content:center">
      <span class="material-symbols-outlined">chat</span>
      Pedir por WhatsApp
    </a>
  </div>
</nav>`;
  }

  function footer() {
    return `
<footer class="site-footer" role="contentinfo">
  <div class="container">
    <div class="footer-grid">
      <div class="footer-logo">
        <img src="assets/img/logo.png" alt="NY Workcafe">
        <p>Tu espacio para trabajar, crear y conectar. Café premium, ambiente inspirador y la mejor selección de bebidas.</p>
        <div class="social-links" aria-label="Redes sociales">
          <a href="https://instagram.com/nyworkcafe" target="_blank" rel="noopener" class="social-link" aria-label="Instagram">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg>
          </a>
          <a href="https://www.facebook.com/people/Ny-WorkCaf%C3%A9/61584900791807/" target="_blank" rel="noopener" class="social-link" aria-label="Facebook">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>
          </a>
          <a href="https://tiktok.com/@ny.workcafe" target="_blank" rel="noopener" class="social-link" aria-label="TikTok">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/></svg>
          </a>
        </div>
      </div>

      <div>
        <h3 class="footer-heading">Menú</h3>
        <ul class="footer-links">
          <li><a href="bebidas-calientes.html">Bebidas Calientes</a></li>
          <li><a href="bebidas-frias.html">Bebidas Frías</a></li>
          <li><a href="bebidas-saludables.html">Bebidas Saludables</a></li>
          <li><a href="sodas-saborizadas.html">Sodas Saborizadas</a></li>
          <li><a href="jugos-naturales.html">Jugos Naturales</a></li>
          <li><a href="brunch.html">Brunch</a></li>
          <li><a href="panaderia.html">Panadería</a></li>
          <li><a href="reposteria.html">Repostería</a></li>
        </ul>
      </div>

      <div>
        <h3 class="footer-heading">Experiencia</h3>
        <ul class="footer-links">
          <li><a href="brunch-privados.html">Brunch Privados</a></li>
          <li><a href="blog.html">Blog del Café</a></li>
          <li><a href="nosotros.html">Nuestra Historia</a></li>
          <li><a href="https://wa.me/573102017139" target="_blank" rel="noopener">Reservar Espacio</a></li>
        </ul>
      </div>

      <div>
        <h3 class="footer-heading">Visítanos</h3>
        <div class="footer-info">
          <div class="footer-info-item">
            <span class="material-symbols-outlined">location_on</span>
            <span>Calle 22 # 23-23<br>Edificio Concha López, Local 102</span>
          </div>
          <div class="footer-info-item">
            <span class="material-symbols-outlined">schedule</span>
            <span>Lun – Vie: 7:30 am – 6:30 pm<br>Sábados: 7:30 am – 1:00 pm</span>
          </div>
          <div class="footer-info-item">
            <span class="material-symbols-outlined">call</span>
            <a href="tel:+573102017139" style="color:inherit">310 201 7139</a>
          </div>
        </div>
      </div>
    </div>

    <div class="footer-bottom">
      <p>© ${new Date().getFullYear()} NY Workcafe. Todos los derechos reservados.</p>
      <div style="display:flex;gap:1.5rem">
        <a href="#">Privacidad</a>
        <a href="#">Términos</a>
      </div>
    </div>
  </div>
</footer>

<a href="https://wa.me/573102017139?text=Hola%2C%20quiero%20obtener%20información%20sobre%20NY%20Workcafe"
   target="_blank" rel="noopener"
   class="whatsapp-float"
   aria-label="Contáctanos por WhatsApp">
  <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
  </svg>
</a>`;
  }

  // Schema.org para el negocio — inyectar en <head> de cada página
  function schemaScript() {
    return `
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "CafeOrCoffeeShop",
  "name": "NY Workcafe",
  "description": "Café premium y espacio de trabajo en Manizales, Colombia. Bebidas artesanales, panadería, repostería y eventos privados.",
  "url": "https://nyworkcafe.com",
  "logo": "https://nyworkcafe.com/assets/img/logo.png",
  "image": "https://nyworkcafe.com/assets/img/hero-bg.webp",
  "telephone": "+573102017139",
  "priceRange": "$$",
  "servesCuisine": ["Café", "Brunch", "Panadería", "Repostería"],
  "address": {
    "@type": "PostalAddress",
    "streetAddress": "Calle 22 # 23-23, Edificio Concha López, Local 102",
    "addressLocality": "Manizales",
    "addressRegion": "Caldas",
    "addressCountry": "CO"
  },
  "geo": {
    "@type": "GeoCoordinates",
    "latitude": 5.0668299,
    "longitude": -75.517433
  },
  "hasMap": "https://maps.google.com/?q=NY+Workcafe+Manizales",
  "openingHoursSpecification": [
    {
      "@type": "OpeningHoursSpecification",
      "dayOfWeek": ["Monday","Tuesday","Wednesday","Thursday","Friday"],
      "opens": "07:30",
      "closes": "18:30"
    },
    {
      "@type": "OpeningHoursSpecification",
      "dayOfWeek": "Saturday",
      "opens": "07:30",
      "closes": "13:00"
    }
  ],
  "sameAs": [
    "https://instagram.com/nyworkcafe",
    "https://www.facebook.com/people/Ny-WorkCaf%C3%A9/61584900791807/",
    "https://tiktok.com/@ny.workcafe"
  ]
}
<\/script>`;
  }

  return { header, footer, schemaScript };

})();
