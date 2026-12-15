import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Prueba sin navegador: lee tokens.css del disco y calcula la razón de contraste WCAG 2.x.
const TOKENS = new URL('../ny-workcafe/assets/css/tokens.css', import.meta.url);

// Propiedades personalizadas de los bloques `:root` de primer nivel (no las de dentro de @media).
function tokensRaiz(css) {
  const tokens = {};
  let nivel = 0;
  let desde = 0;
  let selector = '';
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{') {
      if (nivel++ === 0) {
        selector = css.slice(desde, i).trim();
        desde = i + 1;
      }
    } else if (css[i] === '}' && --nivel === 0) {
      if (selector === ':root') {
        for (const [, nombre, valor] of css.slice(desde, i).matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)) tokens[nombre] = valor.trim();
      }
      desde = i + 1;
    }
  }
  return tokens;
}

let tokens;
function hex(nombre) {
  tokens ??= tokensRaiz(readFileSync(TOKENS, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''));
  const valor = tokens[nombre];
  if (valor === undefined) throw new Error(`${nombre} no está en :root de tokens.css`);
  if (!/^#[0-9a-f]{6}$/i.test(valor)) throw new Error(`${nombre} debe ser un hex de 6 dígitos, es "${valor}"`);
  return valor;
}

// Luminancia relativa de WCAG 2.x a partir de un hex sRGB.
function luminancia(h) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(texto, fondo) {
  const [a, b] = [luminancia(hex(texto)), luminancia(hex(fondo))].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

// Los 12 pares de la tabla "Contrastes medidos" del brief de estilo
// (docs/superpowers/specs/2026-11-28-brief-estilo.md): todos son texto de cualquier tamaño, así que
// todos deben llegar a 4,5:1 (AA). La razón anotada en el brief también se comprueba (±0,02).
const PARES = [
  ['--c-tinta', '--c-lienzo', 15.36],
  ['--c-tinta-suave', '--c-lienzo', 5.71],
  ['--c-crema', '--c-carbon', 14.07],
  ['--c-oro', '--c-carbon', 7.08],
  ['--c-tinta', '--c-oro', 6.96],
  ['--c-cafe', '--c-lienzo', 10.94],
  ['--c-tinta', '--c-crema', 13.84],
  ['--c-tinta-suave', '--c-crema', 5.14],
  ['--c-crema', '--c-carbon-2', 12.53],
  ['--c-oro', '--c-carbon-2', 6.30],
  ['--c-crema', '--c-cafe', 9.85],
  ['--c-oro', '--c-cafe', 4.96],
];

for (const [texto, fondo, brief] of PARES) {
  test(`${texto} sobre ${fondo} cumple AA (4,5:1)`, () => {
    const r = ratio(texto, fondo);
    expect(r).toBeGreaterThanOrEqual(4.5);
    expect(Math.abs(r - brief), `razón del brief: ${brief}`).toBeLessThan(0.02);
  });
}

// Las líneas de metro (metro.css), en la paleta de la casa: café, negro, habano, blanco y, poco, el oro. Cada línea fija
// --metro (el trazo), --metro-fondo (el círculo), --metro-letra y --metro-aro (filete del círculo), todos como tokens
// de tokens.css (o transparent para el aro). Se exige:
// - el trazo (línea de la vitrina, estaciones, franjas y bordes) es un gráfico: >= 3:1 sobre el lienzo y la crema
//   (WCAG 1.4.11);
// - la letra del círculo >= 4,5:1 sobre su relleno;
// - el círculo se distingue sobre los fondos claros (lienzo) y oscuros (carbón) donde aparece: por su relleno o por su
//   aro, >= 3:1 contra cada uno.
const METRO = new URL('../ny-workcafe/assets/css/metro.css', import.meta.url);
const valor = (cuerpo, prop) => {
  const m = cuerpo.match(new RegExp(`${prop}:\\s*([^;]+);`));
  if (!m) throw new Error(`falta ${prop}`);
  const v = m[1].trim();
  if (v === 'transparent') return null;
  const t = v.match(/^var\((--c-[\w-]+)\)$/);
  if (!t) throw new Error(`${prop} debe ser var(--c-…) de tokens.css o transparent, es "${v}"`);
  return hex(t[1]);
};
const lineas = [...readFileSync(METRO, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\.linea--(\w+)\s*\{([^}]*)\}/g)]
  .map(([, nombre, cuerpo]) => ({ nombre, cuerpo }));
const razon = (a, b) => {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
// Ninguno de los colores de línea de antes (verde, rojo, morado, azul, naranja…) queda en las hojas.
const ARCOIRIS = ['#2f7a3d', '#8a4b2a', '#468030', '#c77a26', '#c23b4a', '#b4832e', '#a23b6b', '#3a5f8f', '#1d7a78', '#5d4a9c', '#a87d2c', '#b8862f'];

test('metro.css define las 8 líneas de la carta y las 5 de los interiores, sin los colores de antes', () => {
  expect(lineas.map((l) => l.nombre).sort()).toEqual(
    ['frias', 'calientes', 'saludables', 'jugos', 'sodas', 'panaderia', 'reposteria', 'brunch', 'cafe', 'bienestar', 'productividad', 'cultura', 'nosotros'].sort());
  for (const hoja of ['metro.css', 'carta.css', 'carta-pagina.css', 'interiores.css', 'styles.css']) {
    const css = readFileSync(new URL(`../ny-workcafe/assets/css/${hoja}`, import.meta.url), 'utf8').toLowerCase();
    for (const c of ARCOIRIS) expect(css, `${hoja} ${c}`).not.toContain(c);
  }
});
for (const nombre of ['frias', 'calientes', 'saludables', 'jugos', 'sodas', 'panaderia', 'reposteria', 'brunch', 'cafe', 'bienestar', 'productividad', 'cultura', 'nosotros']) {
  test(`línea ${nombre}: trazo >= 3:1 sobre lienzo y crema, letra >= 4,5:1, círculo >= 3:1 sobre lienzo y carbón`, () => {
    const l = lineas.find((x) => x.nombre === nombre);
    expect(l, 'la línea existe').toBeTruthy();
    const trazo = valor(l.cuerpo, '--metro');
    const fondo = valor(l.cuerpo, '--metro-fondo');
    const letra = valor(l.cuerpo, '--metro-letra');
    const aro = valor(l.cuerpo, '--metro-aro');
    expect(trazo && fondo && letra, 'trazo, relleno y letra son colores').toBeTruthy();
    expect(razon(trazo, hex('--c-lienzo')), 'trazo / lienzo').toBeGreaterThanOrEqual(3);
    expect(razon(trazo, hex('--c-crema')), 'trazo / crema').toBeGreaterThanOrEqual(3);
    expect(razon(letra, fondo), 'letra / círculo').toBeGreaterThanOrEqual(4.5);
    for (const sup of ['--c-lienzo', '--c-carbon']) {
      const mejor = Math.max(razon(fondo, hex(sup)), aro ? razon(aro, hex(sup)) : 0);
      expect(mejor, `círculo (relleno o aro) / ${sup}`).toBeGreaterThanOrEqual(3);
    }
  });
}

// La franja bajo el letrero de estación va sobre el carbón: >= 3:1 ahí en todas las líneas (el dueño pidió que se vea).
for (const nombre of ['frias', 'calientes', 'saludables', 'jugos', 'sodas', 'panaderia', 'reposteria', 'brunch', 'cafe', 'bienestar', 'productividad', 'cultura', 'nosotros']) {
  test(`línea ${nombre}: la franja del letrero >= 3:1 sobre el carbón`, () => {
    const l = lineas.find((x) => x.nombre === nombre);
    expect(razon(valor(l.cuerpo, '--metro-franja'), hex('--c-carbon'))).toBeGreaterThanOrEqual(3);
  });
}

// Nosotros: su línea cruza secciones de lienzo, crema y carbón, así que su trazo llega a 3:1 también sobre el carbón.
test('línea nosotros: trazo >= 3:1 también sobre el carbón', () => {
  const l = lineas.find((x) => x.nombre === 'nosotros');
  expect(razon(valor(l.cuerpo, '--metro'), hex('--c-carbon'))).toBeGreaterThanOrEqual(3);
});
