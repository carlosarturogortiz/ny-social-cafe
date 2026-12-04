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

// Las 8 líneas de metro (metro.css): el color de la línea y del punto es un gráfico, así que debe llegar a 3:1 sobre el
// lienzo (WCAG 1.4.11), y la letra del círculo (blanca, o tinta si la línea lo pide) a 4,5:1 sobre el color de la línea.
const METRO = new URL('../ny-workcafe/assets/css/metro.css', import.meta.url);
const lineas = [...readFileSync(METRO, 'utf8').matchAll(/\.linea--(\w+)\s*\{([^}]*)\}/g)]
  .filter(([, , cuerpo]) => /--metro:\s*#[0-9a-f]{6}/i.test(cuerpo))
  .map(([, nombre, cuerpo]) => ({
    nombre,
    color: cuerpo.match(/--metro:\s*(#[0-9a-f]{6})/i)[1],
    tinta: /--metro-letra:\s*var\(--c-tinta\)/.test(cuerpo),
  }));
const razon = (a, b) => {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

test('metro.css define las 8 líneas', () => {
  expect(lineas.length).toBe(8);
});
for (const nombre of ['frias', 'calientes', 'saludables', 'jugos', 'sodas', 'panaderia', 'reposteria', 'brunch']) {
  test(`línea ${nombre}: color sobre el lienzo >= 3:1 (gráfico) y letra del círculo >= 4,5:1`, () => {
    const l = lineas.find((x) => x.nombre === nombre);
    expect(l, 'la línea existe').toBeTruthy();
    expect(razon(l.color, hex('--c-lienzo'))).toBeGreaterThanOrEqual(3);
    expect(razon(l.tinta ? hex('--c-tinta') : '#ffffff', l.color)).toBeGreaterThanOrEqual(4.5);
  });
}
