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

test('texto sobre fondo cumple AA', () => {
  expect(ratio('--c-tinta', '--c-lienzo'), 'tinta sobre lienzo').toBeGreaterThanOrEqual(4.5);
  expect(ratio('--c-tinta-suave', '--c-lienzo'), 'tinta suave sobre lienzo').toBeGreaterThanOrEqual(4.5);
  expect(ratio('--c-crema', '--c-carbon'), 'crema sobre carbón').toBeGreaterThanOrEqual(4.5);
  expect(ratio('--c-oro', '--c-carbon'), 'oro sobre carbón').toBeGreaterThanOrEqual(3); // solo texto grande
});
