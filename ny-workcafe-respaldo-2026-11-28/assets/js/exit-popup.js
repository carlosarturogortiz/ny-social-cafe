(function () {
  'use strict';

  var SESSION_KEY = 'nyw_exit_shown';
  var triggered = false;

  try { if (sessionStorage.getItem(SESSION_KEY)) return; } catch (e) {}

  /* ─────────────────────────────────────────────
     CSS
  ───────────────────────────────────────────── */
  var CSS = `
  #nyw-ep-overlay {
    display: flex;
    align-items: center;
    justify-content: center;
    position: fixed;
    inset: 0;
    background: rgba(8,3,1,0.72);
    backdrop-filter: blur(7px);
    -webkit-backdrop-filter: blur(7px);
    z-index: 9900;
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.35s ease;
    padding: 1rem;
  }
  #nyw-ep-overlay.nyw-active {
    opacity: 1;
    pointer-events: all;
  }
  #nyw-ep-modal {
    position: relative;
    background: linear-gradient(160deg, #1a0a05 0%, #2b1309 60%, #1f0e07 100%);
    border: 1px solid rgba(197,160,90,0.28);
    border-radius: 24px;
    padding: 2.75rem 2.25rem 2.25rem;
    max-width: 400px;
    width: 100%;
    text-align: center;
    box-shadow:
      0 40px 90px rgba(0,0,0,0.65),
      0 0 0 1px rgba(197,160,90,0.08) inset,
      0 1px 0 rgba(197,160,90,0.2) inset;
    transform: translateY(28px) scale(0.95);
    transition: transform 0.42s cubic-bezier(0.34,1.48,0.64,1), opacity 0.35s ease;
    opacity: 0;
  }
  #nyw-ep-overlay.nyw-active #nyw-ep-modal {
    transform: translateY(0) scale(1);
    opacity: 1;
  }

  /* ── Decorative top bar ── */
  #nyw-ep-modal::before {
    content: '';
    position: absolute;
    top: 0; left: 10%; right: 10%;
    height: 2px;
    background: linear-gradient(90deg, transparent, #c5a05a 40%, #e8c880 60%, transparent);
    border-radius: 9999px;
  }

  /* ── Close button ── */
  #nyw-ep-close {
    position: absolute;
    top: 1rem; right: 1rem;
    width: 30px; height: 30px;
    border-radius: 50%;
    border: 1px solid rgba(197,160,90,0.25);
    background: rgba(197,160,90,0.06);
    color: rgba(244,229,211,0.5);
    cursor: pointer;
    display: flex; align-items: center; justify-content: center;
    font-size: 0.95rem;
    transition: all 0.2s;
    line-height: 1;
  }
  #nyw-ep-close:hover { background: rgba(197,160,90,0.18); color: #f4e5d3; border-color: rgba(197,160,90,0.5); }

  /* ── Icon area ── */
  .nyw-ep-icon-wrap {
    position: relative;
    width: 120px;
    height: 145px;
    margin: 0 auto 1.6rem;
  }
  .nyw-ep-cup-svg {
    width: 120px;
    height: 120px;
    filter: drop-shadow(0 8px 24px rgba(197,160,90,0.22));
  }

  /* ── Steam ── */
  .nyw-ep-steam {
    position: absolute;
    top: -2px;
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    gap: 8px;
    align-items: flex-end;
    height: 36px;
  }
  .nyw-ep-steam span {
    display: block;
    width: 5px;
    border-radius: 10px;
    background: linear-gradient(to top, rgba(244,229,211,0.55), transparent);
    animation: nyw-steam 2.4s ease-in-out infinite;
    transform-origin: bottom center;
  }
  .nyw-ep-steam span:nth-child(1) { height: 22px; animation-delay: 0s; }
  .nyw-ep-steam span:nth-child(2) { height: 30px; animation-delay: 0.6s; }
  .nyw-ep-steam span:nth-child(3) { height: 20px; animation-delay: 1.2s; }
  @keyframes nyw-steam {
    0%   { transform: translateY(0) scaleX(1); opacity: 0; }
    18%  { opacity: 0.75; }
    75%  { opacity: 0.2; }
    100% { transform: translateY(-32px) scaleX(2) skewX(10deg); opacity: 0; }
  }

  /* ── Cup pulse glow ── */
  @keyframes nyw-cup-glow {
    0%,100% { filter: drop-shadow(0 8px 24px rgba(197,160,90,0.22)); }
    50%      { filter: drop-shadow(0 10px 32px rgba(197,160,90,0.42)); }
  }
  .nyw-ep-cup-svg { animation: nyw-cup-glow 3s ease-in-out infinite; }

  /* ── Badge ── */
  .nyw-ep-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.58rem;
    font-weight: 700;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    color: #c5a05a;
    background: rgba(197,160,90,0.1);
    border: 1px solid rgba(197,160,90,0.3);
    padding: 0.3rem 0.9rem;
    border-radius: 9999px;
    margin-bottom: 1rem;
  }

  /* ── Headline ── */
  .nyw-ep-title {
    font-family: 'Cinzel', Georgia, serif;
    font-size: clamp(1.3rem, 5vw, 1.6rem);
    font-weight: 700;
    color: #f4e5d3;
    line-height: 1.2;
    margin-bottom: 0.75rem;
  }
  .nyw-ep-title span { color: #c5a05a; }

  /* ── Body ── */
  .nyw-ep-body {
    font-family: 'DM Sans', sans-serif;
    font-size: 0.88rem;
    color: rgba(244,229,211,0.65);
    line-height: 1.65;
    margin-bottom: 1.75rem;
    max-width: 310px;
    margin-left: auto;
    margin-right: auto;
  }

  /* ── Buttons ── */
  .nyw-ep-actions { display: flex; flex-direction: column; gap: 0.7rem; }
  .nyw-ep-btn-wa {
    display: flex; align-items: center; justify-content: center; gap: 0.6rem;
    padding: 0.95rem 1.5rem;
    border-radius: 9999px;
    background: linear-gradient(135deg, #22c55e 0%, #16a34a 100%);
    color: #fff;
    font-family: 'DM Sans', sans-serif;
    font-weight: 700;
    font-size: 0.9rem;
    letter-spacing: 0.03em;
    text-decoration: none;
    border: none; cursor: pointer;
    box-shadow: 0 6px 20px rgba(34,197,94,0.35);
    transition: filter 0.2s, transform 0.2s, box-shadow 0.2s;
  }
  .nyw-ep-btn-wa:hover { filter: brightness(1.08); transform: translateY(-2px); box-shadow: 0 10px 28px rgba(34,197,94,0.45); }
  .nyw-ep-btn-menu {
    display: flex; align-items: center; justify-content: center; gap: 0.4rem;
    padding: 0.85rem 1.5rem;
    border-radius: 9999px;
    background: transparent;
    color: #c5a05a;
    border: 1.5px solid rgba(197,160,90,0.35);
    font-family: 'DM Sans', sans-serif;
    font-weight: 600;
    font-size: 0.85rem;
    text-decoration: none;
    transition: background 0.2s, border-color 0.2s;
    cursor: pointer;
  }
  .nyw-ep-btn-menu:hover { background: rgba(197,160,90,0.1); border-color: #c5a05a; }

  /* ── Dismiss ── */
  .nyw-ep-dismiss {
    display: block;
    margin: 1.1rem auto 0;
    font-size: 0.7rem;
    color: rgba(244,229,211,0.28);
    cursor: pointer;
    background: none; border: none;
    font-family: 'DM Sans', sans-serif;
    letter-spacing: 0.05em;
    transition: color 0.2s;
  }
  .nyw-ep-dismiss:hover { color: rgba(244,229,211,0.55); }
  `;

  /* ─────────────────────────────────────────────
     SVG LATTE ART CUP
  ───────────────────────────────────────────── */
  var CUP_SVG = `
  <svg class="nyw-ep-cup-svg" viewBox="0 0 140 140" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="nyw-coffee-grad" cx="42%" cy="38%" r="55%">
        <stop offset="0%"   stop-color="#8b4a22"/>
        <stop offset="100%" stop-color="#4d2010"/>
      </radialGradient>
      <radialGradient id="nyw-cream-grad" cx="45%" cy="35%" r="60%">
        <stop offset="0%"   stop-color="#f0d5a8"/>
        <stop offset="100%" stop-color="#c8915a"/>
      </radialGradient>
      <radialGradient id="nyw-saucer-grad" cx="50%" cy="40%" r="55%">
        <stop offset="0%"   stop-color="#5a2c14"/>
        <stop offset="100%" stop-color="#2e1008"/>
      </radialGradient>
      <filter id="nyw-inner-glow">
        <feGaussianBlur stdDeviation="2" result="blur"/>
        <feComposite in="SourceGraphic" in2="blur" operator="over"/>
      </filter>
    </defs>

    <!-- Saucer shadow -->
    <ellipse cx="70" cy="127" rx="46" ry="6" fill="rgba(0,0,0,0.4)"/>
    <!-- Saucer body -->
    <ellipse cx="70" cy="121" rx="46" ry="8" fill="url(#nyw-saucer-grad)"/>
    <ellipse cx="70" cy="119" rx="40" ry="5.5" fill="#3d1a0a"/>
    <!-- Saucer gold rim -->
    <ellipse cx="70" cy="121" rx="46" ry="8" fill="none" stroke="#c5a05a" stroke-width="1.5" opacity="0.6"/>

    <!-- Cup body -->
    <path d="M24 66 Q22 98 70 104 Q118 98 116 66 Z" fill="#3d1a0a"/>

    <!-- Gold stripe on cup body -->
    <path d="M26 82 Q24 90 70 94 Q116 90 114 82" stroke="#c5a05a" stroke-width="1.2" fill="none" opacity="0.4"/>

    <!-- Cup outer rim ellipse -->
    <ellipse cx="70" cy="65" rx="46" ry="10" fill="#351508"/>
    <!-- Gold rim -->
    <ellipse cx="70" cy="65" rx="46" ry="10" fill="none" stroke="#c5a05a" stroke-width="2.2"/>

    <!-- Coffee surface -->
    <ellipse cx="70" cy="64" rx="40" ry="8.5" fill="url(#nyw-coffee-grad)"/>

    <!-- Crema outer ring -->
    <ellipse cx="70" cy="64" rx="40" ry="8.5" fill="none" stroke="#c8945a" stroke-width="6" opacity="0.28"/>
    <ellipse cx="70" cy="64" rx="34" ry="7" fill="none" stroke="#d4a870" stroke-width="2" opacity="0.2"/>

    <!-- Latte art: heart -->
    <path d="
      M70 75
      C52 63, 50 52, 57 46
      C62 42, 70 46, 70 52
      C70 46, 78 42, 83 46
      C90 52, 88 63, 70 75Z"
      fill="url(#nyw-cream-grad)"
      opacity="0.93"/>

    <!-- Heart sheen highlight -->
    <path d="M63 48 C62 46 65 44 67 45" stroke="rgba(255,255,255,0.5)" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    <!-- Second highlight -->
    <path d="M66 50 C65 48 67 47 68 48" stroke="rgba(255,255,255,0.3)" stroke-width="1.2" fill="none" stroke-linecap="round"/>

    <!-- Rim shine (upper left) -->
    <path d="M38 56 Q46 48 58 44" stroke="rgba(255,255,255,0.13)" stroke-width="5" fill="none" stroke-linecap="round"/>

    <!-- Cup handle -->
    <path d="M116 70 Q138 70 138 82 Q138 95 116 95"
          stroke="#3d1a0a" stroke-width="13" fill="none" stroke-linecap="round"/>
    <path d="M116 70 Q130 70 130 82 Q130 95 116 95"
          stroke="#2a1006" stroke-width="6" fill="none" stroke-linecap="round"/>
    <!-- Handle gold highlight -->
    <path d="M117 72 Q128 72 128 82 Q128 92 117 93"
          stroke="#c5a05a" stroke-width="1.3" fill="none" stroke-linecap="round" opacity="0.45"/>

    <!-- NY monogram on cup body (subtle) -->
    <text x="56" y="94" font-family="Georgia,serif" font-size="11" font-weight="700"
          fill="#c5a05a" opacity="0.25" letter-spacing="1">NY</text>
  </svg>`;

  /* ─────────────────────────────────────────────
     HTML
  ───────────────────────────────────────────── */
  var HTML = `
  <div id="nyw-ep-overlay" role="dialog" aria-modal="true" aria-label="Mensaje especial de NY Workcafe">
    <div id="nyw-ep-modal">
      <button id="nyw-ep-close" aria-label="Cerrar popup">&#x2715;</button>

      <div class="nyw-ep-icon-wrap">
        <div class="nyw-ep-steam">
          <span></span><span></span><span></span>
        </div>
        ${CUP_SVG}
      </div>

      <div class="nyw-ep-badge">✦ Un momento antes de irte</div>

      <h2 class="nyw-ep-title">¿Te vas sin tu<br><span>café?</span></h2>

      <p class="nyw-ep-body">
        Tu próxima bebida favorita está a un mensaje de distancia.
        Escríbenos por WhatsApp y la preparamos al instante — recién hecha, solo para ti.
      </p>

      <div class="nyw-ep-actions">
        <a href="https://wa.me/573102017139?text=Hola%2C%20quisiera%20hacer%20un%20pedido"
           target="_blank" rel="noopener" class="nyw-ep-btn-wa" id="nyw-ep-wa">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
            <path d="M12 0C5.373 0 0 5.373 0 12c0 2.119.554 4.107 1.521 5.836L0 24l6.335-1.5C8.04 23.445 9.983 24 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 21.818c-1.878 0-3.629-.507-5.138-1.39l-.368-.219-3.761.891.942-3.669-.241-.378A9.793 9.793 0 0 1 2.182 12c0-5.423 4.395-9.818 9.818-9.818 5.423 0 9.818 4.395 9.818 9.818 0 5.423-4.395 9.818-9.818 9.818z"/>
          </svg>
          Hacer mi pedido ahora
        </a>
        <a href="bebidas-calientes.html" class="nyw-ep-btn-menu">
          Ver el menú completo &rarr;
        </a>
      </div>

      <button class="nyw-ep-dismiss" id="nyw-ep-dismiss">No gracias, me voy</button>
    </div>
  </div>`;

  /* ─────────────────────────────────────────────
     LOGIC
  ───────────────────────────────────────────── */
  function mount() {
    var s = document.createElement('style');
    s.textContent = CSS;
    document.head.appendChild(s);
    document.body.insertAdjacentHTML('beforeend', HTML);

    document.getElementById('nyw-ep-close').addEventListener('click', hide);
    document.getElementById('nyw-ep-dismiss').addEventListener('click', hide);
    document.getElementById('nyw-ep-overlay').addEventListener('click', function (e) {
      if (e.target === this) hide();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') hide();
    });
  }

  function show() {
    if (triggered) return;
    triggered = true;
    try { sessionStorage.setItem(SESSION_KEY, '1'); } catch (e) {}
    var overlay = document.getElementById('nyw-ep-overlay');
    if (!overlay) return;
    overlay.classList.add('nyw-active');
    document.body.style.overflow = 'hidden';
  }

  function hide() {
    var overlay = document.getElementById('nyw-ep-overlay');
    if (!overlay) return;
    overlay.classList.remove('nyw-active');
    document.body.style.overflow = '';
    setTimeout(function () { if (overlay.parentNode) overlay.remove(); }, 400);
  }

  function activate() {
    // Desktop: cursor hacia la barra de navegación del navegador
    document.addEventListener('mouseleave', function (e) {
      if (e.clientY <= 5) show();
    });
    // Móvil / tablet: usuario cambia de pestaña o pone la app en background
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') show();
    });
  }

  function init() {
    mount();
    // Esperar 5s antes de activar (no mostrar si el usuario sale inmediatamente)
    setTimeout(activate, 5000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
