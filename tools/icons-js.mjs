// Regenera ny-workcafe/assets/js/icons.js a partir del sprite ny-workcafe/assets/img/icons.svg.
// Uso (desde la raíz del repo): node tools/icons-js.mjs
// icons.js mete los <symbol> en la propia página, así <use href="#id"> funciona también al abrir
// el HTML con doble clic (file://), donde un <use> a un SVG externo no pinta nada.
// tests/fundacion.spec.js comprueba que icons.js y icons.svg tienen los mismos símbolos.
import { readFileSync, writeFileSync } from 'node:fs';

const raiz = new URL('../ny-workcafe/', import.meta.url);
const svg = readFileSync(new URL('assets/img/icons.svg', raiz), 'utf8');
export const simbolos = (texto) => texto.replace(/<!--[\s\S]*?-->/g, '').match(/<symbol[\s\S]*?<\/symbol>/g) ?? [];

const lista = simbolos(svg).map((s) => s.replace(/\s*\n\s*/g, ' ').trim());
if (!lista.length) throw new Error('icons.svg no tiene <symbol>');
const sprite = `<svg xmlns="http://www.w3.org/2000/svg" id="nyw-sprite" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden">${lista.join('')}</svg>`;

const js = `/* NY Workcafe: sprite de iconos en la página. GENERADO por tools/icons-js.mjs a partir de
   assets/img/icons.svg (allí están la licencia de Lucide y las instrucciones); no se edita a mano.
   Cárgalo antes que components.js. NYW.icon('<id>') y el HTML usan <use href="#<id>">. */
(function () {
  'use strict';
  var SPRITE = ${JSON.stringify(sprite)};
  function poner() {
    if (!document.getElementById('nyw-sprite')) document.body.insertAdjacentHTML('afterbegin', SPRITE);
  }
  if (document.body) poner();
  else document.addEventListener('DOMContentLoaded', poner);
})();
`;
writeFileSync(new URL('assets/js/icons.js', raiz), js);
console.log(`icons.js: ${lista.length} símbolos`);
