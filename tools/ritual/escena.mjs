// Genera la escena de Nueva York de la oferta de 24 oz de la home (section.ritual): el skyline de Manhattan, el puente de
// Brooklyn, la vía elevada y el tren, en línea fina con los tonos de la casa.
//   node tools/ritual/escena.mjs
// Escribe ny-workcafe/assets/img/ritual/escena-d.svg (escritorio, >= 64rem) y escena-m.svg (retrato y tablet).
// Cada archivo es un SVG válido con una <svg data-capa="..."> por capa; ritual.js las separa en su propia caja (cada una
// se compone aparte: el parallax y el tren solo mueven transform). Las capas, de lejos a cerca:
//   fondo   la ciudad lejana, una silueta plana casi del color del lienzo (la que menos se mueve);
//   ciudad  el skyline dibujado: Empire State, una corona escalonada a lo Chrysler, torres genéricas, depósitos de agua
//           en los techos y ventanas que se encienden al final;
//   puente  el puente colgante: torres de piedra con dos arcos ojivales, cables, tirantes en abanico y péndolas;
//   via     la vía elevada (viga de celosía y columnas), delante de todo;
//   tren    los vagones (su propio viewBox): café, con un filete de oro y las ventanas encendidas.
// El dibujo: cada trazo (.t) lleva pathLength="1" y --o (cuándo empieza, 0..1); ritual.css lo dibuja con
// stroke-dashoffset según --D (el avance del scroll). .f = relleno que aparece al cerrar el contorno; .l = una ventana
// que se enciende. Coordenadas: x desde el borde izquierdo del bloque (d) o del centro (m), y hacia arriba
// desde el pie del bloque; aquí se pasan a las del SVG (y hacia abajo).
// Zonas libres (los textos): en d, a la derecha de x = 580 nada pasa de ~290 px (la banda bajo el texto mide 21 rem);
// en m todo queda debajo del texto (el margen de la foto lo reserva). tests/home.spec.js lo mide en píxeles.
import { writeFileSync, mkdirSync } from 'node:fs';

const OUT = new URL('../../ny-workcafe/assets/img/ritual/', import.meta.url);
mkdirSync(OUT, { recursive: true });

// Paleta (sobre el lienzo #f7f2ec): lo lejano más claro, lo cercano más fuerte.
const C = {
  fondo: '#eee5d9',
  ciudadFill: '#ebdfce',
  ciudadTrazo: '#a07f60',
  ciudadDetalle: '#bfa286',
  deposito: '#e2d3bf',
  luz: '#dca453',
  piedra: '#e3d3bd',
  puente: '#5a3a26',
  tirante: '#86654a',
  agua: '#b99c7c',
  via: '#3b2418',
};

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const r1 = (v) => Math.round(v * 10) / 10;
const r3 = (v) => Math.round(v * 1000) / 1000;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function escena(cfg) {
  const { W, H, x0, nombre } = cfg; // x0: la x del bloque que cae en el borde izquierdo del viewBox
  const X = (x) => r1(x - x0);
  const Y = (y) => r1(H - y);
  const P = (pts) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${X(x)} ${Y(y)}`).join('');
  const rand = rng(cfg.semilla);
  // --o según la distancia al origen del dibujo (la foto): se dibuja desde ella hacia fuera.
  const oDe = (x, capa) => {
    const d = clamp(Math.abs(x - cfg.origen) / cfg.alcance, 0, 1);
    const [a, b] = capa === 'puente' ? [0.16, 0.34] : [0.0, 0.42];
    return r3(a + d * b + rand() * 0.04);
  };
  const tapadoPorFoto = cfg.tapado || (() => false);

  const capas = { fondo: [], ciudad: [], luces: Array.from({ length: 12 }, () => []), puente: [], via: [] };
  // clases: t = trazo que se dibuja, f = relleno que aparece al cerrarse, l = ventana que se enciende (+ las de estilo)
  const trazo = (capa, d, o, clases = '') => capas[capa].push(`<path d="${d}" pathLength="1" style="--o:${o}" class="t${clases ? ' ' + clases : ''}"/>`);

  // ---------- fondo: silueta lejana ----------
  {
    const pts = [[cfg.xMin, 0]];
    let x = cfg.xMin;
    while (x < cfg.xMax) {
      const w = 14 + rand() * 30;
      const h = cfg.fondoAlto(x + w / 2) * (0.55 + rand() * 0.45);
      pts.push([x, h], [x + w, h]);
      if (rand() < 0.18) { // una aguja o una torre fina
        const m = x + w * (0.3 + rand() * 0.4);
        pts.splice(pts.length - 1, 0, [m - 2, h], [m - 1, h + 10 + rand() * 18], [m + 1, h + 10 + rand() * 18], [m + 2, h]);
      }
      x += w;
    }
    pts.push([cfg.xMax, 0]);
    capas.fondo.push(`<path d="${P(pts)}Z"/>`);
  }

  // ---------- ciudad ----------
  // Un edificio = tramos [semiancho, altura] de abajo arriba, centrado en cx; corona opcional.
  const edificio = (cx, tramos, op = {}) => {
    const o = oDe(cx, 'ciudad');
    const izq = [], der = [];
    let yPrev = 0;
    for (const [hw, h] of tramos) {
      izq.push([cx - hw, yPrev], [cx - hw, h]);
      der.push([cx + hw, yPrev], [cx + hw, h]);
      yPrev = h;
    }
    const top = yPrev, hwTop = tramos[tramos.length - 1][0];
    const corona = op.piramide ? [[cx, top + op.piramide]] : [];
    // inclinado: el techo sube de derecha a izquierda (la esquina izquierda, más alta)
    const subida = op.inclinado ? [[cx - hwTop, top + op.inclinado]] : [];
    const contorno = [...(op.inclinado ? izq.slice(0, -1) : izq), ...subida, ...corona, ...der.reverse()];
    trazo('ciudad', `${P(contorno)}Z`, o, 'f');
    // detalles: cornisas en cada retranqueo y pilastras en el tramo más alto
    const det = [];
    for (let i = 0; i < tramos.length - 1; i++) {
      const [hw, h] = tramos[i];
      if (hw - tramos[i + 1][0] > 2) det.push(`M${X(cx - hw)} ${Y(h - 3)}H${X(cx + hw)}`);
    }
    if (op.pilastras) {
      const [hw, h] = tramos[op.pilastras.tramo];
      const y0 = op.pilastras.tramo ? tramos[op.pilastras.tramo - 1][1] : 0;
      const n = op.pilastras.n;
      for (let k = 1; k < n; k++) {
        const x = cx - hw + (2 * hw * k) / n;
        det.push(`M${X(x)} ${Y(y0 + 4)}V${Y(h - 4)}`);
      }
    }
    if (op.pisos) {
      const [hw, h] = tramos[0];
      for (let y = op.pisos; y < h - 4; y += op.pisos) det.push(`M${X(cx - hw + 2)} ${Y(y)}H${X(cx + hw - 2)}`);
    }
    if (det.length) trazo('ciudad', det.join(''), r3(o + 0.06), 'det');
    if (op.antena) trazo('ciudad', `M${X(cx + (op.antenaX || 0))} ${Y(op.antenaBase || top)}V${Y((op.antenaBase || top) + op.antena)}`, r3(o + 0.1));
    if (op.deposito) deposito(cx + op.deposito.dx, op.deposito.base ?? top, op.deposito.s || 1, o);
    if (op.luces !== false) luces(cx, tramos, op.luces || 0.045, o);
    return top;
  };
  // El depósito de agua de madera sobre el techo: barril con bandas, techo cónico y patas.
  const deposito = (cx, base, s, o) => {
    const w = 7 * s, hp = 6 * s, hb = 13 * s, hc = 7 * s;
    const yb = base + hp;
    trazo('ciudad', `${P([[cx - w, yb], [cx - w, yb + hb], [cx, yb + hb + hc], [cx + w, yb + hb], [cx + w, yb]])}Z`, r3(o + 0.08), 'f dep');
    trazo('ciudad', `M${X(cx - w)} ${Y(yb + hb * 0.33)}H${X(cx + w)}M${X(cx - w)} ${Y(yb + hb * 0.66)}H${X(cx + w)}M${X(cx - w * 0.8)} ${Y(yb)}L${X(cx - w * 0.9)} ${Y(base)}M${X(cx + w * 0.8)} ${Y(yb)}L${X(cx + w * 0.9)} ${Y(base)}M${X(cx)} ${Y(yb)}V${Y(base)}M${X(cx - w * 0.9)} ${Y(base + hp * 0.5)}H${X(cx + w * 0.9)}`, r3(o + 0.12), 'det');
  };
  // Ventanas encendidas: una rejilla de pisos y columnas en los tramos; se enciende una de cada ~14.
  const luces = (cx, tramos, frac, o) => {
    let y0 = 0;
    for (const [hw, h] of tramos) {
      if (hw >= 6) {
        for (let y = y0 + 8; y < h - 6; y += 7.5) {
          for (let x = cx - hw + 4; x < cx + hw - 4; x += 6) {
            if (rand() > frac || tapadoPorFoto(x, y) || cfg.libre(x, y)) continue;
            // en 12 tandas (cada una un solo path) que se encienden una tras otra, repartidas al azar
            capas.luces[Math.floor(rand() * 12)].push(`M${X(x)} ${Y(y + 3.4)}h2.4v3.4h-2.4z`);
          }
        }
      }
      y0 = h;
    }
  };
  // Empire State: base ancha, retranqueos, fuste con pilastras, corona escalonada, mástil y antena.
  const empire = (cx, alto, ancho) => {
    const a = (f) => f * alto, w = (f) => (f * ancho) / 2;
    const tramos = [[w(1), a(0.06)], [w(0.8), a(0.2)], [w(0.7), a(0.26)], [w(0.52), a(0.74)], [w(0.4), a(0.81)], [w(0.3), a(0.87)], [w(0.19), a(0.91)], [w(0.13), a(0.95)]];
    const top = edificio(cx, tramos, { pilastras: { tramo: 3, n: 6 }, luces: 0.06 });
    const o = oDe(cx, 'ciudad');
    // el mástil, que se afina, y la antena
    trazo('ciudad', `${P([[cx - w(0.13), top], [cx - w(0.07), a(1.02)], [cx - w(0.035), a(1.05)], [cx + w(0.035), a(1.05)], [cx + w(0.07), a(1.02)], [cx + w(0.13), top]])}`, r3(o + 0.12), 'f');
    trazo('ciudad', `M${X(cx)} ${Y(a(1.05))}V${Y(a(1.22))}`, r3(o + 0.16));
    // las alas en la base del fuste
    trazo('ciudad', `M${X(cx - w(0.62))} ${Y(a(0.26))}V${Y(a(0.66))}H${X(cx - w(0.52))}M${X(cx + w(0.62))} ${Y(a(0.26))}V${Y(a(0.66))}H${X(cx + w(0.52))}`, r3(o + 0.08), 'det');
  };
  // Corona escalonada de arcos (a lo Chrysler) con sus ventanas triangulares y la aguja.
  const chrysler = (cx, alto, ancho) => {
    const hw = ancho / 2;
    const fuste = alto * 0.74;
    const top = edificio(cx, [[hw * 1.5, alto * 0.18], [hw * 1.2, alto * 0.42], [hw, fuste]], { pilastras: { tramo: 2, n: 4 }, luces: 0.05 });
    const o = r3(oDe(cx, 'ciudad') + 0.1);
    const n = 5;
    const arcos = [];
    const tri = [];
    let y = top;
    for (let i = 0; i < n; i++) {
      const r = hw * (1 - i * 0.17);
      const h = alto * 0.045;
      // cada terraza: un arco de medio punto un poco aplastado
      arcos.push(`M${X(cx - r)} ${Y(y)}V${Y(y + h * 0.4)}A${r1(r)} ${r1(r * 0.9)} 0 0 1 ${X(cx + r)} ${Y(y + h * 0.4)}V${Y(y)}`);
      for (const s of [-0.55, 0, 0.55]) {
        const tx = cx + s * r * 0.8;
        const tb = y + h * 0.45 + (s ? 0 : r * 0.25), tw = Math.max(1.2, r * 0.12);
        tri.push(`M${X(tx - tw)} ${Y(tb)}L${X(tx)} ${Y(tb + tw * 2.2)}L${X(tx + tw)} ${Y(tb)}Z`);
      }
      y += h;
    }
    trazo('ciudad', arcos.join(''), o, 'f');
    trazo('ciudad', tri.join(''), r3(o + 0.06), 'det');
    trazo('ciudad', `M${X(cx)} ${Y(y + hw * 0.4)}V${Y(alto * 1.08)}`, r3(o + 0.12));
  };

  cfg.ciudad({ edificio, empire, chrysler, rand });

  // ---------- puente ----------
  const puente = cfg.puente;
  if (puente) {
    const { torres, tope, tablero, tw, ancla, xFin } = puente;
    const yT0 = tablero, yT1 = tablero + 13; // el tablero: viga de rigidez
    // tablero de lado a lado (dos cordones y la celosía)
    const xa = ancla[0], xb = xFin;
    const oT = oDe(torres[0], 'puente');
    trazo('puente', `M${X(xa)} ${Y(yT0)}H${X(xb)}M${X(xa)} ${Y(yT1)}H${X(xb)}`, r3(oT + 0.04));
    const diag = [];
    for (let x = xa, k = 0; x < xb; x += 13, k++) diag.push(`M${X(x)} ${Y(k % 2 ? yT0 : yT1)}L${X(x + 13)} ${Y(k % 2 ? yT1 : yT0)}`);
    trazo('puente', diag.join(''), r3(oT + 0.1), 'fino');
    // los cables: parábolas entre las torres y hacia los anclajes
    const cable = (xi, yi, xf, yf, ymin, n = 40) => {
      // parábola que pasa por (xi, yi), (xf, yf) con mínimo ymin (o una curva hacia abajo si es un tramo lateral)
      const pts = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const x = xi + (xf - xi) * t;
        const lin = yi + (yf - yi) * t;
        const sag = (ymin) * 4 * t * (1 - t);
        pts.push([x, lin - sag]);
      }
      return pts;
    };
    const tramosCable = [];
    const all = [ancla[0], ...torres, xFin + 200];
    for (let i = 0; i < all.length - 1; i++) {
      const a = all[i], b = all[i + 1];
      const desdeTorre = torres.includes(a), hastaTorre = torres.includes(b);
      const xi = desdeTorre ? a + tw * 0.45 : a, xf = hastaTorre ? b - tw * 0.45 : b;
      const yi = desdeTorre ? tope - 8 : ancla[1], yf = hastaTorre ? tope - 8 : ancla[1];
      const principal = desdeTorre && hastaTorre;
      const sag = principal ? (tope - 8 - (yT1 + 10)) : Math.abs(yi - yf) * 0.18;
      tramosCable.push({ xi, yi, xf, yf, sag, principal, pts: cable(xi, yi, xf, yf, sag) });
    }
    for (const t of tramosCable) {
      const oC = oDe((t.xi + t.xf) / 2, 'puente');
      trazo('puente', P(t.pts), r3(oC + 0.06), 'cable');
      trazo('puente', P(t.pts.map(([x, y]) => [x, y - 2.6])), r3(oC + 0.08), 'cable cable--2');
      // péndolas: del cable al tablero
      const pend = [];
      const paso = puente.paso || 11;
      for (let x = Math.min(t.xi, t.xf) + paso; x < Math.max(t.xi, t.xf) - 4; x += paso) {
        const tt = (x - t.xi) / (t.xf - t.xi);
        const y = t.yi + (t.yf - t.yi) * tt - t.sag * 4 * tt * (1 - tt);
        if (y - yT1 > 2) pend.push(`M${X(x)} ${Y(y - 2)}V${Y(yT1)}`);
      }
      trazo('puente', pend.join(''), r3(oC + 0.14), 'fino');
    }
    // tirantes en abanico desde lo alto de cada torre
    for (const xt of torres) {
      const ab = [];
      const n = puente.tirantes || 9;
      for (let k = 1; k <= n; k++) {
        const d = k * (puente.pasoTirante || 26);
        for (const s of [-1, 1]) {
          const xs = xt + s * tw * 0.45, xe = xt + s * (tw * 0.45 + d);
          if (xe < xa || xe > xb) continue;
          ab.push(`M${X(xs)} ${Y(tope - 14)}L${X(xe)} ${Y(yT1)}`);
        }
      }
      trazo('puente', ab.join(''), r3(oDe(xt, 'puente') + 0.18), 'fino tirante');
    }
    // las torres: piedra, ligeramente ataludadas, con cornisa y dos arcos ojivales
    for (const xt of torres) {
      const o = oDe(xt, 'puente');
      const hb = tw / 2 + 2, ht = tw / 2 - 1; // semiancho abajo y arriba
      const base = puente.base ?? 0;
      const cuerpo = [[xt - hb, base], [xt - ht, tope - 20], [xt - ht - 3, tope - 17], [xt - ht - 3, tope - 11], [xt - ht - 1, tope - 11], [xt - ht - 1, tope],
        [xt + ht + 1, tope], [xt + ht + 1, tope - 11], [xt + ht + 3, tope - 11], [xt + ht + 3, tope - 17], [xt + ht, tope - 20], [xt + hb, base]];
      trazo('puente', `${P(cuerpo)}Z`, o, 'f torre');
      // dos arcos ojivales: el tablero pasa por ellos
      const aw = tw * 0.29, pila = tw * 0.16;
      // arco ojival equilátero: cada arco con centro en el arranque opuesto (radio = luz), clave a 0,87 de la luz
      const arranque = yT0 - 6, imposta = tablero + (tope - tablero) * 0.44, clave = imposta + aw * 0.87;
      const arcos = [];
      for (const s of [-1, 1]) {
        const xi = s < 0 ? xt - pila / 2 - aw : xt + pila / 2;
        const xf = xi + aw;
        const xm = (xi + xf) / 2;
        const rr = aw;
        arcos.push(`M${X(xi)} ${Y(arranque)}V${Y(imposta)}A${r1(rr)} ${r1(rr)} 0 0 1 ${X(xm)} ${Y(clave)}A${r1(rr)} ${r1(rr)} 0 0 1 ${X(xf)} ${Y(imposta)}V${Y(arranque)}Z`);
      }
      trazo('puente', arcos.join(''), r3(o + 0.05), 'f vano');
      // hiladas de piedra y la línea de la cornisa
      const hil = [];
      for (let y = base + 14; y < tope - 22; y += 14) {
        if (y > arranque - 2 && y < clave + 2) {
          hil.push(`M${X(xt - hb + 1)} ${Y(y)}H${X(xt - pila / 2 - aw)}M${X(xt - pila / 2)} ${Y(y)}H${X(xt + pila / 2)}M${X(xt + pila / 2 + aw)} ${Y(y)}H${X(xt + hb - 1)}`);
        } else hil.push(`M${X(xt - hb + 1)} ${Y(y)}H${X(xt + hb - 1)}`);
      }
      trazo('puente', hil.join(''), r3(o + 0.1), 'fino hilada');
    }
    // anclaje: el macizo donde terminan los cables
    if (puente.anclaje) {
      const [x, y] = ancla;
      trazo('puente', `${P([[x - 50, 0], [x - 50, y + 6], [x + 34, y + 6], [x + 40, 0]])}Z`, oDe(x, 'puente'), 'f torre');
    }
    // el río: rayas cortas y horizontales bajo el tablero
    const agua = [];
    for (const [x1, x2, y] of puente.agua) {
      for (let x = x1; x < x2; x += 18 + rand() * 30) {
        const l = 8 + rand() * 22;
        agua.push(`M${X(x)} ${Y(y + rand() * 3)}h${r1(l)}`);
      }
    }
    if (agua.length) trazo('puente', agua.join(''), 0.5, 'agua');
  }

  // ---------- vía elevada ----------
  {
    const v = cfg.via;
    const g0 = v.viga[0], g1 = v.viga[1];
    const o = 0.02;
    const vi = [`M${X(cfg.xMin)} ${Y(g0)}H${X(cfg.xMax)}M${X(cfg.xMin)} ${Y(g1)}H${X(cfg.xMax)}`];
    capas.via.push(`<path d="${vi[0]}" class="cordon"/>`);
    const cel = [];
    const p = v.paso;
    for (let x = cfg.xMin; x < cfg.xMax; x += p) cel.push(`M${X(x)} ${Y(g0)}L${X(x + p / 2)} ${Y(g1)}L${X(x + p)} ${Y(g0)}`);
    capas.via.push(`<path d="${cel.join('')}" class="celosia"/>`);
    // el riel y los durmientes
    capas.via.push(`<path d="M${X(cfg.xMin)} ${Y(g1 + v.riel)}H${X(cfg.xMax)}" class="riel"/>`);
    const dur = [];
    for (let x = cfg.xMin; x < cfg.xMax; x += v.durmiente) dur.push(`M${X(x)} ${Y(g1)}V${Y(g1 + v.riel)}`);
    capas.via.push(`<path d="${dur.join('')}" class="durmiente"/>`);
    // columnas con su capitel
    const col = [];
    for (let x = cfg.xMin + v.colPaso / 2; x < cfg.xMax; x += v.colPaso) {
      col.push(`M${X(x - v.colAncho)} ${Y(0)}V${Y(g0)}M${X(x + v.colAncho)} ${Y(0)}V${Y(g0)}M${X(x - v.colAncho - 4)} ${Y(g0)}L${X(x - v.colAncho)} ${Y(g0 - 5)}M${X(x + v.colAncho + 4)} ${Y(g0)}L${X(x + v.colAncho)} ${Y(g0 - 5)}`);
    }
    capas.via.push(`<path d="${col.join('')}" class="columna"/>`);
    void o;
  }

  const vb = `0 0 ${W} ${H}`;
  const svg = (capa, cont, attrs = '') => `<svg data-capa="${capa}" viewBox="${vb}" preserveAspectRatio="xMidYMax meet"${attrs}>${cont}</svg>`;
  const partes = [
    svg('fondo', `<g fill="${C.fondo}">${capas.fondo.join('')}</g>`),
    svg('ciudad', `<g fill="${C.ciudadFill}" stroke="${C.ciudadTrazo}" stroke-width="${cfg.grosor.ciudad}" stroke-linejoin="round">${capas.ciudad.join('')}</g><g fill="${C.luz}">${capas.luces.map((l, k) => (l.length ? `<path d="${l.join('')}" style="--o:${r3(0.8 + k * 0.016)}" class="l"/>` : '')).join('')}</g>`),
    svg('puente', `<g fill="${C.piedra}" stroke="${C.puente}" stroke-width="${cfg.grosor.puente}" stroke-linejoin="round" stroke-linecap="round">${capas.puente.join('')}</g>`),
    svg('via', `<g fill="none" stroke="${C.via}">${capas.via.join('')}</g>`),
    tren(cfg.tren),
  ];
  const css = `<style>
[data-capa=ciudad] .det{stroke:${C.ciudadDetalle};stroke-width:${cfg.grosor.detalle}px}
[data-capa=ciudad] .dep{fill:${C.deposito}}
[data-capa=puente] .fino{fill:none;stroke:${C.tirante};stroke-width:${cfg.grosor.fino}px}
[data-capa=puente] .cable{fill:none;stroke-width:${cfg.grosor.cable}px}
[data-capa=puente] .cable--2{stroke-width:${cfg.grosor.cable * 0.6}px;opacity:.7}
[data-capa=puente] .vano{fill:#f7f2ec}
[data-capa=puente] .hilada{stroke:${C.puente};opacity:.35}
[data-capa=puente] .agua{fill:none;stroke:${C.agua};stroke-width:${cfg.grosor.fino}px;opacity:.7}
[data-capa=via] .cordon{stroke-width:${cfg.grosor.via}px}
[data-capa=via] .celosia{stroke-width:${cfg.grosor.via * 0.55}px}
[data-capa=via] .riel{stroke-width:${cfg.grosor.via * 1.5}px}
[data-capa=via] .durmiente{stroke-width:${cfg.grosor.via * 0.7}px}
[data-capa=via] .columna{stroke-width:${cfg.grosor.via}px}
</style>`;
  const archivo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H + cfg.tren.alto + 20}" data-escena="${nombre}">${css}${partes.join('')}</svg>\n`;
  writeFileSync(new URL(`escena-${nombre}.svg`, OUT), archivo);
  return archivo.length;
}

// ---------- el tren ----------
// Vista lateral de un vagón del metro de Nueva York, estilizada: techo redondeado con equipos, tres pares de puertas,
// ventanas encendidas (luz cálida y un halo), un filete de oro, faldón, bogies. El primero (a la derecha, va hacia allá)
// lleva el frente con su faro y el círculo de la línea (C, la de Bebidas calientes, en café con aro habano).
function tren({ vagones }) {
  const L = 250, G = 9, Hh = 62; // vagón en unidades propias; se escala con el viewBox
  const total = vagones * L + (vagones - 1) * G;
  const v = [];
  const luz = [];
  for (let i = 0; i < vagones; i++) {
    const x0 = i * (L + G);
    const frente = i === vagones - 1, cola = i === 0;
    // caja
    const nariz = frente ? 8 : 2, culo = cola ? 6 : 2;
    v.push(`<path class="caja" d="M${x0 + culo} 12Q${x0 + culo} 7 ${x0 + culo + 7} 6H${x0 + L - nariz - 8}Q${x0 + L - 2} 6 ${x0 + L - 1} 14V47Q${x0 + L - 1} 50 ${x0 + L - 4} 50H${x0 + culo + 2}Q${x0 + culo} 50 ${x0 + culo} 47Z"/>`);
    // techo y equipos
    v.push(`<path class="techo" d="M${x0 + culo + 3} 9H${x0 + L - nariz - 6}"/>`);
    v.push(`<rect class="equipo" x="${x0 + 62}" y="2.5" width="44" height="4" rx="1.5"/><rect class="equipo" x="${x0 + 150}" y="2.5" width="40" height="4" rx="1.5"/>`);
    // filete de oro y faldón
    v.push(`<path class="filete" d="M${x0 + culo + 1} 37.5H${x0 + L - 1.5}"/>`);
    v.push(`<path class="faldon" d="M${x0 + culo} 44H${x0 + L - 1}V47Q${x0 + L - 1} 50 ${x0 + L - 4} 50H${x0 + culo + 2}Q${x0 + culo} 50 ${x0 + culo} 47Z"/>`);
    // puertas (3 pares) con su ventana alta
    for (const dx of [40, 110, 180]) {
      const xd = x0 + dx;
      v.push(`<rect class="puerta" x="${xd}" y="12" width="30" height="32" rx="1"/><path class="junta" d="M${xd + 15} 12V44"/>`);
      luz.push(`<rect x="${xd + 3.5}" y="15" width="8.5" height="15" rx="1.2"/><rect x="${xd + 18}" y="15" width="8.5" height="15" rx="1.2"/>`);
    }
    // ventanas entre puertas
    const tramos = [[x0 + culo + 8, x0 + 36], [x0 + 74, x0 + 106], [x0 + 144, x0 + 176], [x0 + 214, x0 + L - (frente ? 40 : 8)]];
    for (const [a, b] of tramos) {
      if (b - a < 8) continue; // en el primer vagón, la cabina ocupa el último tramo
      const n = b - a > 26 ? 2 : 1;
      const w = (b - a - (n - 1) * 3) / n;
      for (let k = 0; k < n; k++) luz.push(`<rect x="${r1(a + k * (w + 3))}" y="15" width="${r1(w)}" height="14" rx="2"/>`);
    }
    if (frente) {
      // la cabina: parabrisas, faro y el círculo de la línea
      luz.push(`<path d="M${x0 + L - 19} 15H${x0 + L - 7}Q${x0 + L - 4} 15 ${x0 + L - 3.5} 19V29H${x0 + L - 19}Z"/>`);
      v.push(`<circle class="faro" cx="${x0 + L - 5}" cy="41" r="2"/>`);
      v.push(`<g class="bala"><circle cx="${x0 + L - 29}" cy="22" r="5.4"/><text x="${x0 + L - 29}" y="24.7" text-anchor="middle">C</text></g>`);
    }
    if (cola) v.push(`<rect class="piloto" x="${x0 + culo + 1}" y="39" width="2.5" height="3" rx=".8"/>`);
    // bogies
    for (const bx of [x0 + 42, x0 + L - 42]) {
      v.push(`<path class="bogie" d="M${bx - 20} 51H${bx + 20}V55H${bx - 20}Z"/><circle class="rueda" cx="${bx - 11}" cy="56.5" r="5"/><circle class="rueda" cx="${bx + 11}" cy="56.5" r="5"/><circle class="cubo" cx="${bx - 11}" cy="56.5" r="1.4"/><circle class="cubo" cx="${bx + 11}" cy="56.5" r="1.4"/>`);
    }
    if (i < vagones - 1) v.push(`<rect class="enganche" x="${x0 + L - 1}" y="16" width="${G + 2}" height="26" rx="2"/><path class="bogie" d="M${x0 + L - 2} 47H${x0 + L + G + 2}"/>`);
  }
  const defs = `<defs><linearGradient id="tren-caja" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#55362a"/><stop offset=".55" stop-color="#43291d"/><stop offset="1" stop-color="#2f1d13"/></linearGradient>`
    + `<linearGradient id="tren-luz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9c2"/><stop offset=".6" stop-color="#f6c77d"/><stop offset="1" stop-color="#e2a457"/></linearGradient>`
    + `<filter id="tren-halo" x="-10%" y="-60%" width="120%" height="220%"><feGaussianBlur stdDeviation="2.6"/></filter></defs>`;
  const estilo = `<style>
[data-capa=tren] .caja{fill:url(#tren-caja);stroke:#26170f;stroke-width:.8}
[data-capa=tren] .techo{fill:none;stroke:#6b4a35;stroke-width:.8;opacity:.8}
[data-capa=tren] .equipo{fill:#2a1a12}
[data-capa=tren] .filete{fill:none;stroke:#c5a05a;stroke-width:1.3}
[data-capa=tren] .faldon{fill:#24160e}
[data-capa=tren] .puerta{fill:#3a2419;stroke:#8a6240;stroke-width:.7}
[data-capa=tren] .junta{stroke:#1b120c;stroke-width:.8}
[data-capa=tren] .luz{fill:url(#tren-luz)}
[data-capa=tren] .halo{fill:#ffc777;opacity:.55;filter:url(#tren-halo)}
[data-capa=tren] .faro{fill:#fff1d2}
[data-capa=tren] .piloto{fill:#b4553a}
[data-capa=tren] .bala circle{fill:#3b2418;stroke:#8a6240;stroke-width:1.2}
[data-capa=tren] .bala text{fill:#f4e5d3;font:700 7.4px 'Instrument Sans Variable',system-ui,sans-serif}
[data-capa=tren] .bogie{fill:#1b1a18;stroke:#1b1a18;stroke-width:1.4}
[data-capa=tren] .rueda{fill:#1b1a18}
[data-capa=tren] .cubo{fill:#8a6240}
[data-capa=tren] .enganche{fill:#2a1a12;stroke:#1b1a18;stroke-width:.6}
</style>`;
  // las ventanas una vez (en defs) y dos usos: el halo detrás de la caja y el vidrio encendido delante
  return `<svg data-capa="tren" viewBox="0 -4 ${total} ${Hh + 4}" preserveAspectRatio="xMinYMax meet">${defs.replace('</defs>', `<g id="tren-ventanas">${luz.join('')}</g></defs>`)}${estilo}`
    + `<use href="#tren-ventanas" class="halo"/>${v.join('')}<use href="#tren-ventanas" class="luz"/></svg>`;
}

// ===================== d: escritorio (>= 64rem) =====================
// Unidades = px. Bloque: foto en arco x 0-480 (30 rem), su pie a y 112 (7 rem), su clave a y 712; el texto desde x ~589
// (1024) o ~608 (1440) hacia la derecha, por encima de y 336 (21 rem). La capa ocupa x -720..2080 del bloque.
const D = {
  nombre: 'd', W: 2800, H: 900, x0: -720, xMin: -720, xMax: 2080, semilla: 24,
  origen: 300, alcance: 1500,
  grosor: { ciudad: 1.1, detalle: 0.7, puente: 1.5, fino: 0.75, cable: 1.6, via: 1.3 },
  // detrás del arco no se ve nada: ni ventanas ahí
  tapado: (x, y) => x > 4 && x < 476 && y > 112 && (y < 472 || (x - 240) ** 2 + (y - 472) ** 2 < 236 ** 2),
  // la zona del texto (con margen): nada de ciudad
  libre: (x, y) => x > 570 && y > 290,
  fondoAlto: (x) => x < -200 ? 300 : x < 0 ? 360 : x < 480 ? 600 : x < 572 ? 420 : x < 1100 ? 190 : x < 1500 ? 150 : 200,
  ciudad({ edificio, empire, chrysler, rand }) {
    // izquierda, fuera del contenedor (pantallas anchas): torres medianas que bajan hacia el borde
    let x = -700;
    while (x < -30) {
      const w = 26 + rand() * 34;
      const h = 220 + rand() * 260 * (1 - Math.abs(x + 300) / 700);
      const tramos = [[w / 2, h * 0.7], [w / 2 - 4, h * 0.9], [w / 2 - 8, h]];
      edificio(x + w / 2, rand() < 0.5 ? tramos : [[w / 2, h]], { antena: rand() < 0.3 ? 22 : 0, deposito: rand() < 0.35 ? { dx: (rand() - 0.5) * w * 0.4 } : null, pisos: rand() < 0.3 ? 9 : 0 });
      x += w + 4 + rand() * 10;
    }
    // detrás del arco: las torres que asoman por encima de la foto
    chrysler(58, 720, 44);
    edificio(150, [[30, 560], [24, 640], [18, 690]], { antena: 34 });
    edificio(214, [[26, 700], [20, 730]], { piramide: 26 });
    edificio(288, [[34, 610], [28, 680], [20, 712]], { pilastras: { tramo: 1, n: 4 }, antena: 20 });
    edificio(360, [[24, 744]], { inclinado: 30 });
    edificio(420, [[30, 640], [22, 690]], { antena: 26, antenaX: -6 });
    // entre la foto y el texto, el Empire State (de x 498 a 562 su fuste)
    empire(530, 560, 120);
    // a la derecha, bajo el texto: edificios bajos de ladrillo con depósitos y alguna torre escalonada (<= 250)
    x = 600;
    let k = 0;
    while (x < 2080) {
      const w = 34 + rand() * 46;
      const alto = x < 1100 ? 120 + rand() * 120 : x < 1500 ? 90 + rand() * 90 : 120 + rand() * 120;
      const cx = x + w / 2;
      if (k % 5 === 2) edificio(cx, [[w / 2, alto * 0.75], [w / 2 - 6, alto * 0.92], [w / 2 - 12, alto]], { pilastras: { tramo: 0, n: 3 }, antena: alto < 220 ? 18 : 0 });
      else edificio(cx, [[w / 2, alto]], { deposito: rand() < 0.6 ? { dx: (rand() - 0.5) * w * 0.5 } : null, pisos: rand() < 0.5 ? 10 : 0 });
      x += w + 2 + rand() * 8;
      k++;
    }
  },
  puente: {
    torres: [760, 1640], tope: 272, tablero: 112, tw: 74, base: 22, ancla: [300, 112], xFin: 2080, anclaje: false,
    paso: 11, tirantes: 9, pasoTirante: 26,
    agua: [[560, 2080, 52], [580, 2080, 70], [620, 2080, 88]],
  },
  via: { viga: [20, 34], riel: 3, paso: 14, durmiente: 9, colPaso: 220, colAncho: 4 },
  tren: { vagones: 4, alto: 62 },
};

// ===================== m: retrato (< 64rem) =====================
// Unidades: la foto mide 280 de ancho (CSS: --wp). x desde -400 (el centro de la foto en 0), y desde el pie del bloque.
// Foto: x -140..140, pie a y 84, clave a y 434. Nada pasa de y ~560 (el margen de la foto sobre el texto).
const M = {
  nombre: 'm', W: 800, H: 560, x0: -400, xMin: -400, xMax: 400, semilla: 7,
  origen: 0, alcance: 400,
  grosor: { ciudad: 1, detalle: 0.65, puente: 1.3, fino: 0.6, cable: 1.3, via: 1.1 },
  tapado: (x, y) => Math.abs(x) < 137 && y > 84 && (y < 294 || x ** 2 + (y - 294) ** 2 < 137 ** 2),
  libre: () => false,
  fondoAlto: (x) => Math.abs(x) < 160 ? 440 : Math.abs(x) < 260 ? 330 : 260,
  ciudad({ edificio, empire, chrysler, rand }) {
    // los lados, detrás de las torres del puente
    for (const s of [-1, 1]) {
      let x = 150;
      while (x < 400) {
        const w = 22 + rand() * 26;
        const h = 170 + rand() * 170 * (1 - (x - 150) / 300);
        edificio(s * (x + w / 2), rand() < 0.5 ? [[w / 2, h * 0.8], [w / 2 - 4, h]] : [[w / 2, h]], { deposito: rand() < 0.45 ? { dx: (rand() - 0.5) * w * 0.4, s: 0.85 } : null, antena: rand() < 0.25 ? 16 : 0, pisos: rand() < 0.3 ? 8 : 0 });
        x += w + 3 + rand() * 6;
      }
    }
    // asomando sobre el arco
    edificio(-92, [[22, 400], [16, 446]], { antena: 22 });
    edificio(-40, [[20, 452]], { piramide: 20 });
    edificio(16, [[24, 430], [18, 470]], { pilastras: { tramo: 0, n: 3 }, antena: 16 });
    edificio(74, [[18, 460]], { inclinado: 22 });
    // los dos emblemas, detrás de las torres del puente
    chrysler(-196, 470, 30);
    empire(198, 410, 76);
  },
  puente: {
    torres: [-176, 176], tope: 292, tablero: 98, tw: 46, base: 14, ancla: [-460, 98], xFin: 460, anclaje: false,
    paso: 9, tirantes: 6, pasoTirante: 18,
    agua: [[-400, 400, 40], [-400, 400, 58], [-400, 400, 76]],
  },
  via: { viga: [12, 22], riel: 2.5, paso: 11, durmiente: 7, colPaso: 150, colAncho: 3 },
  tren: { vagones: 3, alto: 46 },
};

for (const cfg of [D, M]) {
  const n = escena(cfg);
  console.log(`escena-${cfg.nombre}.svg: ${(n / 1024).toFixed(1)} KB`);
}
