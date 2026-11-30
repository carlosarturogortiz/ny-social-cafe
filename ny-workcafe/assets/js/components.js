/**
 * NY WORKCAFE — Componentes HTML compartidos
 * Cárgalo antes que cart.js y main.js.
 * Uso: document.getElementById('header-placeholder').innerHTML = NYW.header();
 */

const NYW = (function () {

  const WA = 'https://wa.me/573102017139';
  const MAPA = 'https://www.google.com/maps/search/?api=1&query=NY+Workcafe+Manizales';

  // La carta: las ocho páginas de producto, en el orden de siempre.
  const CARTA = [
    { label: 'Bebidas calientes',  href: 'bebidas-calientes.html' },
    { label: 'Bebidas frías',      href: 'bebidas-frias.html' },
    { label: 'Bebidas saludables', href: 'bebidas-saludables.html' },
    { label: 'Sodas saborizadas',  href: 'sodas-saborizadas.html' },
    { label: 'Jugos naturales',    href: 'jugos-naturales.html' },
    { label: 'Brunch',             href: 'brunch.html' },
    { label: 'Panadería',          href: 'panaderia.html' },
    { label: 'Repostería',         href: 'reposteria.html' },
  ];

  const CASA = [
    { label: 'Brunch privados', href: 'brunch-privados.html' },
    { label: 'Nosotros',        href: 'nosotros.html' },
    { label: 'Blog',            href: 'blog.html' },
  ];

  // Icono del sprite local (Lucide y marcas). Siempre decorativo: lo nombra el texto o el aria-label del control.
  function icon(id) {
    return `<svg class="icon" aria-hidden="true"><use href="#${id}"></use></svg>`;
  }

  // El logo es café sobre transparente; sobre la pared oscura se tiñe de crema (#f4e5d3) con este filtro.
  const FILTRO_LOGO = `
<svg class="svg-defs" aria-hidden="true" focusable="false" width="0" height="0">
  <filter id="logo-crema" color-interpolation-filters="sRGB">
    <feColorMatrix type="matrix" values="0 0 0 0 0.957  0 0 0 0 0.898  0 0 0 0 0.827  0 0 0 1 0"/>
  </filter>
</svg>`;

  const enlaces = (lista, clase) =>
    lista.map(i => `<li><a class="${clase}" href="${i.href}">${i.label}</a></li>`).join('');

  function header() {
    return `${FILTRO_LOGO}
<header class="site-header" id="site-header">
  <a class="skip-link" href="#main-content">Saltar al contenido</a>
  <div class="site-header__inner">
    <a href="index.html" class="site-logo" aria-label="NY Workcafe, inicio">
      <img src="assets/img/logo-400.webp" alt="" width="66" height="48">
    </a>

    <nav class="nav" aria-label="Principal">
      <ul class="nav__list">
        <li class="nav__item nav__item--carta">
          <button class="nav__link nav__carta-btn" id="nav-carta-btn" type="button" aria-expanded="false" aria-controls="nav-carta">
            Carta ${icon('chevron-down')}
          </button>
          <div class="nav__panel" id="nav-carta">
            <ul class="nav__panel-list">${enlaces(CARTA, 'nav__panel-link')}</ul>
          </div>
        </li>
        ${enlaces(CASA, 'nav__link link-u')}
      </ul>
    </nav>

    <div class="site-header__actions">
      <button id="cart-nav-btn" class="icon-btn cart-nav-btn" type="button" aria-label="Ver tu pedido">
        ${icon('shopping-cart')}
        <span id="cart-nav-badge" class="cart-badge"></span>
      </button>
      <button class="icon-btn nav-toggle" id="nav-toggle" type="button" aria-label="Abrir menú" aria-expanded="false" aria-controls="mobile-nav">
        ${icon('menu')}
      </button>
    </div>
  </div>
</header>

<div class="mobile-nav" id="mobile-nav" role="dialog" aria-modal="true" aria-label="Menú">
  <div class="mobile-nav__top">
    <a href="index.html" class="site-logo" aria-label="NY Workcafe, inicio">
      <img src="assets/img/logo-400.webp" alt="" width="55" height="40">
    </a>
    <button class="icon-btn" id="nav-close" type="button" aria-label="Cerrar menú">${icon('x')}</button>
  </div>
  <nav class="mobile-nav__body" aria-label="Menú móvil">
    <p class="mobile-nav__label">La carta</p>
    <ul class="mobile-nav__carta">${enlaces(CARTA, 'mobile-nav__sublink')}</ul>
    <ul class="mobile-nav__casa">${enlaces(CASA, 'mobile-nav__link')}</ul>
  </nav>
  <a class="btn btn--primary mobile-nav__cta" href="${WA}?text=Hola%2C%20quisiera%20hacer%20un%20pedido" target="_blank" rel="noopener">
    ${icon('whatsapp')} Pedir por WhatsApp
  </a>
</div>`;
  }

  function footer() {
    return `
<footer class="site-footer">
  <div class="container site-footer__grid">
    <div class="site-footer__col">
      <a href="index.html" class="site-logo site-logo--footer" aria-label="NY Workcafe, inicio">
        <img src="assets/img/logo-400.webp" alt="" width="99" height="72">
      </a>
      <p class="site-footer__lema">Nueva York en el centro de Manizales: café de especialidad, brunch y mesas para trabajar.</p>
      <ul class="site-footer__links">
        ${enlaces(CASA, 'link-u')}
        <li><a class="link-u" href="${WA}" target="_blank" rel="noopener">Reservar un espacio</a></li>
      </ul>
    </div>

    <div class="site-footer__col">
      <h2 class="site-footer__title">La carta</h2>
      <ul class="site-footer__links">${enlaces(CARTA, 'link-u')}</ul>
    </div>

    <div class="site-footer__col">
      <h2 class="site-footer__title">Visítanos</h2>
      <address class="site-footer__datos">
        <p><a class="link-u" href="${MAPA}" target="_blank" rel="noopener">Calle 22 # 23-23<br>Edificio Concha López, Local 102</a></p>
        <p>Lun – Vie: 7:30 am – 6:30 pm<br>Sábados: 7:30 am – 1:00 pm</p>
        <p><a class="link-u" href="tel:+573102017139">310 201 7139</a></p>
      </address>
      <ul class="site-footer__social" aria-label="Redes sociales">
        <li><a class="link-u" href="https://instagram.com/nyworkcafe" target="_blank" rel="noopener">Instagram</a></li>
        <li><a class="link-u" href="https://www.facebook.com/people/Ny-WorkCaf%C3%A9/61584900791807/" target="_blank" rel="noopener">Facebook</a></li>
        <li><a class="link-u" href="https://tiktok.com/@ny.workcafe" target="_blank" rel="noopener">TikTok</a></li>
      </ul>
    </div>
  </div>

  <div class="container site-footer__bottom">
    <p>© ${new Date().getFullYear()} NY Workcafe · Manizales, Caldas</p>
  </div>
</footer>

<div class="float-group" role="group" aria-label="Tu pedido y WhatsApp">
  <a class="float-wa" href="${WA}?text=Hola%2C%20quiero%20obtener%20información%20sobre%20NY%20Workcafe" target="_blank" rel="noopener" aria-label="Escribir por WhatsApp">
    ${icon('whatsapp')}
  </a>
</div>`;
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

  // Mientras un diálogo modal (cajón del carrito o menú móvil) está abierto, el resto de la página
  // es inerte: sin foco con Tab, sin clics y fuera del árbol accesible. Los diálogos viven fuera de
  // estos nodos (#mobile-nav va junto al header, el cajón al final del body).
  const FONDO = ['#site-header', '#main-content', '.site-footer', '.float-group'];
  function fondoInerte(on) {
    FONDO.forEach((sel) => document.querySelectorAll(sel).forEach((el) => { el.inert = on; }));
  }

  return { header, footer, schemaScript, icon, fondoInerte };

})();
