// Animatic de los banners de la home sobre una maqueta de la página (no es la página real: la tipografía y las medidas
// finales son de la home). Capas como en la página: crema -> palabra fantasma gigante -> título Didone en dos colores ->
// fotograma de Blender con alfa -> UI pequeña abajo a la izquierda (d) / abajo (m).
// Simula un scroll a velocidad constante con el mapeo de banners.js (pausa en el centro de cada banner; el 01 arranca
// quieto en el fotograma 0 y el 04 termina quieto en el último).
//
//   node tools/media/banners-animatic.cjs <carpeta-png> <d|m> <carpeta-salida> [--seg 2.4] [--fps 30] [--fijos 0,80,134,215]
//                                         [--solo-fijos]   (solo los 4 fijos)
//                                         [--cuadros 0,82,134]   (c-NNN.png de fotogramas sueltos, para revisar pruebas)
//
// <carpeta-png> tiene f-NNN.png (d: todos; m: los pares). Escribe <salida>/v-NNNN.png (después: ffmpeg) y
// <salida>/fijo-<banner>.png con el fotograma de reposo de cada banner. Letra: la Didone de la página si está en
// ny-workcafe/assets/fonts/ (bodoni-moda-display-600.woff2), si no la Didot del sistema (macOS).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const [, , ENT, ENC, SAL, ...resto] = process.argv;
if (!ENT || !ENC || !SAL) { console.error('uso: banners-animatic.cjs <carpeta-png> <d|m> <salida> [--seg S] [--fps N]'); process.exit(2); }
const opt = (k, d) => { const i = resto.indexOf(k); return i >= 0 ? resto[i + 1] : d; };
const SEG = Number(opt('--seg', '2.4'));       // segundos de scroll por banner (~70 svh a un ritmo de lectura normal)
const FPS = Number(opt('--fps', '30'));
const FIJOS = opt('--fijos', '0,80,134,215').split(',').map(Number);
const TRAMOS = [[0, 53], [54, 107], [108, 161], [162, 215]];
const PAUSA = [0.4, 0.6], PAUSA_P = [0.47, 0.53];
const [W, H] = ENC === 'd' ? [1280, 720] : [720, 1080];
fs.mkdirSync(SAL, { recursive: true });

function progreso(k, u) {              // = banners.js
  if (k === 0) return u <= PAUSA[1] ? 0 : (u - PAUSA[1]) / (1 - PAUSA[1]);
  if (k === 3) return u >= PAUSA[0] ? 1 : u / PAUSA[0];
  if (u <= PAUSA[0]) return (u / PAUSA[0]) * PAUSA_P[0];
  if (u <= PAUSA[1]) return PAUSA_P[0] + ((u - PAUSA[0]) / (PAUSA[1] - PAUSA[0])) * (PAUSA_P[1] - PAUSA_P[0]);
  return PAUSA_P[1] + ((u - PAUSA[1]) / (1 - PAUSA[1])) * (1 - PAUSA_P[1]);
}
const existe = f => fs.existsSync(path.join(ENT, `f-${String(f).padStart(3, '0')}.png`));
function cercano(f) {                  // m solo tiene los pares
  for (let d = 0; d < 216; d++) { if (existe(f - d)) return f - d; if (existe(f + d)) return f + d; }
  throw new Error('no hay fotogramas en ' + ENT);
}

const B = [
  { fantasma: 'Ritual', kicker: '01 · El ritual', t: [['Café estilo', 'a'], ['Nueva York', 'b'], ['en el centro de Manizales', 'p']],
    lede: 'Bebidas de café, brunch, panadería y mesas para trabajar.', cta: ['Pedir por WhatsApp', 'Ver la carta'] },
  { fantasma: 'Leche', kicker: '02 · Café y leche', t: [['Café y leche,', 'a'], ['sin prisa.', 'b']],
    lede: 'Leche cremosa, espresso de origen y el tiempo que haga falta.', cta: ['Ver bebidas'] },
  { fantasma: 'Espacio', kicker: '03 · El espacio', t: [['Trabaja, reúnete,', 'a'], ['quédate.', 'b']],
    lede: 'Wifi rápido · enchufes · mesas amplias · lunes a sábado 7:30 am.', cta: ['Cómo llegar'] },
  { fantasma: '', kicker: '04 · Latte Frío', t: [['Latte Frío', 'c']], lede: 'Suave y sedoso sobre hielo.', cta: ['P  M  G', '$7.500  Agregar'] },
];

// la Didone de la página si ya está en el repo (Tarea 3); si no, la Didot del sistema
const FUENTE = path.resolve(__dirname, '../../ny-workcafe/assets/fonts/bodoni-moda-display-600.woff2');
const fuente = fs.existsSync(FUENTE) ? `@font-face{font-family:"Didone maqueta";src:url("file://${FUENTE}") format("woff2");font-weight:100 900}` : '';
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
${fuente}
:root{--crema:#f1e2d0;--cafe:#2b1a12;--caramelo:#a0622d;--fantasma:#e8d3bd}
*{margin:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:var(--crema)}
.capa{position:absolute;inset:0}
.fantasma{font-family:"Didone maqueta",Didot,"Bodoni 72",serif;font-style:italic;color:var(--fantasma);white-space:nowrap;
  font-size:${ENC === 'd' ? 30 : 34}vw;line-height:1;left:${ENC === 'd' ? -2 : -4}vw;top:${ENC === 'd' ? 8 : 12}vh;position:absolute}
.titulo{position:absolute;left:${ENC === 'd' ? 5 : 5}vw;right:${ENC === 'd' ? 4 : 5}vw;top:${ENC === 'd' ? 50 : 38}%;transform:translateY(-50%);
  font-family:"Didone maqueta",Didot,"Bodoni 72",serif;font-weight:600;text-transform:uppercase;letter-spacing:-0.01em;line-height:.9}
.titulo .a{color:var(--cafe);font-size:${ENC === 'd' ? 10.4 : 15}vw;display:block;white-space:nowrap}
.titulo .b{color:var(--caramelo);font-size:${ENC === 'd' ? 10.4 : 15}vw;display:block;white-space:nowrap}
.titulo .p{color:var(--cafe);font-size:${ENC === 'd' ? 3.6 : 5.6}vw;display:block;letter-spacing:.06em;margin-top:.6em;font-weight:400;line-height:1.12}
.titulo .c{color:var(--cafe);font-size:${ENC === 'd' ? 7.5 : 13}vw;display:block;text-transform:none;font-weight:400;font-style:italic}
.ui{position:absolute;font-family:-apple-system,"Helvetica Neue",sans-serif;color:var(--cafe);
  ${ENC === 'd' ? 'left:5vw;bottom:6vh;width:30vw' : 'left:6vw;right:6vw;bottom:4vh'}}
.ui .k{font-size:${ENC === 'd' ? 13 : 22}px;letter-spacing:.14em;text-transform:uppercase;color:var(--caramelo);margin-bottom:8px}
.ui .l{font-size:${ENC === 'd' ? 15 : 24}px;line-height:1.4;margin-bottom:12px;max-width:34ch}
.ui .c{display:flex;gap:10px;flex-wrap:wrap}
.ui .c span{font-size:${ENC === 'd' ? 13 : 21}px;padding:${ENC === 'd' ? '9px 16px' : '14px 22px'};border-radius:999px;border:1.5px solid var(--cafe)}
.ui .c span:first-child{background:var(--cafe);color:var(--crema)}
#lienzo{position:absolute;inset:0;width:100%;height:100%}
.marca{position:absolute;right:10px;top:8px;font:11px -apple-system,sans-serif;color:#2b1a1266}
</style></head><body>
<div class="capa" id="fondo"><div class="fantasma" id="fan"></div><div class="titulo" id="tit"></div></div>
<img id="lienzo">
<div class="ui" id="ui"></div>
<div class="marca">maqueta del animatic · ${ENC === 'd' ? '16:9' : '2:3'}</div>
</body></html>`;

(async () => {
  const pag = path.join(SAL, 'maqueta.html');
  fs.writeFileSync(pag, html);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.resolve(pag));
  await page.evaluate(async () => { await document.fonts.ready; });

  async function pintar(k, u, f, ruta) {
    const b = B[k];
    // entra y sale con fundido + desplazamiento; el 01 arranca visible, el 04 termina visible
    const sube = k === 0 ? 1 : Math.min(1, u / 0.14);
    const baja = k === 3 ? 1 : Math.min(1, (1 - u) / 0.14);
    const op = Math.max(0, Math.min(sube, baja));
    const dy = (0.5 - u) * (ENC === 'd' ? 7 : 5);                 // vh: el título se mueve poco con el scroll
    const dyf = (0.5 - u) * (ENC === 'd' ? 3 : 2.5);              // la palabra fantasma, aún más lento (profundidad)
    await page.evaluate(({ b, op, dy, dyf, src }) => {
      const tit = document.getElementById('tit');
      tit.innerHTML = b.t.map(([s, c]) => `<span class="${c}">${s}</span>`).join('');
      // cada línea grande cabe en el ancho (la maqueta no conoce la medida final de la página)
      const max = tit.clientWidth;
      for (const sp of tit.querySelectorAll('.a,.b,.c')) { sp.style.fontSize = ''; const w = sp.scrollWidth; if (w > max) sp.style.fontSize = (parseFloat(getComputedStyle(sp).fontSize) * max / w) + 'px'; }
      const lineas = [...tit.querySelectorAll('.a,.b')].map(x => parseFloat(getComputedStyle(x).fontSize));
      if (lineas.length) { const m = Math.min(...lineas); tit.querySelectorAll('.a,.b').forEach(x => x.style.fontSize = m + 'px'); }
      tit.style.opacity = op;
      tit.style.transform = `translateY(calc(-50% + ${dy}vh))`;
      // 04 en vertical: los tres vasos van arriba (encuadre de siempre) y el título sobre la UI de abajo
      tit.style.top = (b.kicker.startsWith('04') && innerHeight > innerWidth) ? '66%' : '';
      const fan = document.getElementById('fan');
      fan.textContent = b.fantasma;
      fan.style.opacity = op;
      fan.style.transform = `translateY(${dyf}vh)`;
      const ui = document.getElementById('ui');
      ui.innerHTML = `<div class="k">${b.kicker}</div><div class="l">${b.lede}</div><div class="c">${b.cta.map(c => `<span>${c}</span>`).join('')}</div>`;
      ui.style.opacity = op;
      const img = document.getElementById('lienzo');
      return new Promise(r => { img.onload = r; img.src = src; if (img.complete && img.src === src) r(); });
    }, { b, op, dy, dyf, src: 'file://' + path.resolve(ENT, `f-${String(f).padStart(3, '0')}.png`) });
    await page.screenshot({ path: ruta });
  }

  const cuadros = opt('--cuadros', '');       // revisar fotogramas sueltos: c-NNN.png con el banner de su tramo
  if (cuadros) {
    for (const f of cuadros.split(',').map(Number)) {
      const k = TRAMOS.findIndex(([a, z]) => f >= a && f <= z);
      await pintar(k, 0.5, cercano(f), path.join(SAL, `c-${String(f).padStart(3, '0')}.png`));
    }
    await browser.close();
    return;
  }
  // fijos: el reposo de cada banner (u en el centro de la pausa)
  for (let k = 0; k < 4; k++) {
    const f = cercano(FIJOS[k]);
    await pintar(k, k === 0 ? 0.3 : k === 3 ? 0.9 : 0.5, f, path.join(SAL, `fijo-${k + 1}.png`));
  }
  if (resto.includes('--solo-fijos')) { await browser.close(); console.log('fijos -> ' + SAL); return; }
  // video: hold inicial, 4 banners a velocidad constante, hold final
  let n = 0;
  const hold = Math.round(FPS * 0.6);
  const porBanner = Math.round(FPS * SEG);
  const salida = i => path.join(SAL, `v-${String(i).padStart(4, '0')}.png`);
  for (let i = 0; i < hold; i++) await pintar(0, 0, cercano(0), salida(n++));
  for (let k = 0; k < 4; k++) {
    for (let i = 0; i < porBanner; i++) {
      const u = i / (porBanner - 1);
      const [a, z] = TRAMOS[k];
      const f = cercano(Math.round(a + progreso(k, u) * (z - a)));
      await pintar(k, u, f, salida(n++));
    }
  }
  for (let i = 0; i < hold; i++) await pintar(3, 1, cercano(215), salida(n++));
  await browser.close();
  console.log(`${ENC}: ${n} cuadros de video (${(n / FPS).toFixed(1)} s) + 4 fijos -> ${SAL}`);
})();
